const {
  VALID_CURRENCIES,
  asNumber,
  assertEnum,
  createRateMap
} = require('./common');

function createOverviewService(db, dependencies) {
  const { platforms, fundRecords, exchangeRates } = dependencies;

  return {
    get(input = {}) {
      const targetCurrency = String(input.currency || 'CNY').toUpperCase();
      assertEnum(targetCurrency, VALID_CURRENCIES, '币种', '币种必须是 CNY、HKD 或 USD');

      const platformRows = platforms.list();
      const rateMap = createRateMap(exchangeRates.list().raw);
      const flowsByPlatform = fundRecords.summaryByPlatform().summary.reduce((map, flow) => {
        map[flow.platform_id] = flow;
        return map;
      }, {});

      let totalInitialCapital = 0;
      let totalRealizedProfit = 0;
      let totalCapital = 0;
      let totalFundIn = 0;
      let totalFundOut = 0;
      let totalTransactions = 0;

      const platformDetails = platformRows.map(platform => {
        const rate = rateMap[platform.currency]?.[targetCurrency] || 1;
        const flow = flowsByPlatform[platform.id] || { total_inflow: 0, total_outflow: 0, net_flow: 0 };
        const transactionCount = db.prepare('SELECT COUNT(*) as count FROM transactions WHERE platform_id = ?').get(platform.id).count;
        const initialCapital = platform.initial_capital * rate;
        const realizedProfit = platform.total_realized_profit * rate;
        const fundNetFlow = flow.net_flow * rate;
        const capital = initialCapital + realizedProfit + fundNetFlow;

        totalInitialCapital += initialCapital;
        totalRealizedProfit += realizedProfit;
        totalCapital += capital;
        totalFundIn += flow.total_inflow * rate;
        totalFundOut += flow.total_outflow * rate;
        totalTransactions += transactionCount;

        return {
          id: platform.id,
          name: platform.name,
          original_currency: platform.currency,
          display_currency: targetCurrency,
          exchange_rate: rate,
          initial_capital: {
            original: platform.initial_capital,
            converted: initialCapital
          },
          total_realized_profit: {
            original: platform.total_realized_profit,
            converted: realizedProfit
          },
          fund_flow: {
            total_in: flow.total_inflow,
            total_out: flow.total_outflow,
            net_flow: flow.net_flow,
            converted_net_flow: fundNetFlow
          },
          total_capital: {
            original: platform.initial_capital + platform.total_realized_profit + flow.net_flow,
            converted: capital
          },
          change_percent: platform.initial_capital > 0
            ? ((platform.total_realized_profit / platform.initial_capital) * 100).toFixed(2)
            : '0.00',
          transaction_count: transactionCount
        };
      });

      return {
        display_currency: targetCurrency,
        summary: {
          total_initial_capital: totalInitialCapital,
          total_realized_profit: totalRealizedProfit,
          total_fund_in: totalFundIn,
          total_fund_out: totalFundOut,
          total_fund_net_flow: totalFundIn - totalFundOut,
          total_capital: totalCapital,
          total_change_percent: totalInitialCapital > 0
            ? ((totalRealizedProfit / totalInitialCapital) * 100).toFixed(2)
            : '0.00',
          platform_count: platformRows.length,
          total_transactions: totalTransactions
        },
        platforms: platformDetails,
        exchange_rates: rateMap
      };
    },

    distribution(input = {}) {
      const overview = this.get(input);
      const distribution = overview.platforms.map(platform => ({
        name: platform.name,
        value: Math.max(0, platform.total_capital.converted),
        currency: overview.display_currency
      }));
      const total = distribution.reduce((sum, item) => sum + item.value, 0);
      return {
        display_currency: overview.display_currency,
        total,
        distribution: distribution.map(item => ({
          ...item,
          percent: total > 0 ? ((item.value / total) * 100).toFixed(2) : '0.00'
        }))
      };
    },

    trend(input = {}) {
      const targetCurrency = String(input.currency || 'CNY').toUpperCase();
      assertEnum(targetCurrency, VALID_CURRENCIES, '币种', '币种必须是 CNY、HKD 或 USD');
      const months = parseInt(input.months, 10) || 12;
      const rateMap = createRateMap(exchangeRates.list().raw);
      const rows = db.prepare(`
        SELECT
          t.*,
          p.currency as platform_currency,
          strftime('%Y-%m', t.close_time) as month
        FROM transactions t
        JOIN platforms p ON t.platform_id = p.id
        WHERE t.close_time IS NOT NULL
          AND t.close_time >= date('now', ?)
        ORDER BY t.close_time
      `).all(`-${months} months`);

      const monthlyData = {};
      rows.forEach(transaction => {
        if (!transaction.month) return;
        const rate = rateMap[transaction.platform_currency]?.[targetCurrency] || 1;
        const realizedProfit = (asNumber(transaction.total_profit) - asNumber(transaction.total_fee)) * rate;
        monthlyData[transaction.month] ||= {
          month: transaction.month,
          profit: 0,
          loss: 0,
          net: 0,
          count: 0
        };

        if (realizedProfit >= 0) monthlyData[transaction.month].profit += realizedProfit;
        else monthlyData[transaction.month].loss += Math.abs(realizedProfit);
        monthlyData[transaction.month].net += realizedProfit;
        monthlyData[transaction.month].count++;
      });

      return {
        display_currency: targetCurrency,
        months,
        trend: Object.values(monthlyData).sort((a, b) => a.month.localeCompare(b.month))
      };
    }
  };
}

module.exports = { createOverviewService };
