const {
  asNumber,
  calculateHoldingTimeMs,
  formatHoldingTimeMs
} = require('./common');

function toDistribution(map, totalTrades) {
  const distribution = {};
  map.forEach((data, key) => {
    distribution[key] = {
      count: data.count,
      percent: (data.count / totalTrades * 100).toFixed(1),
      profit: data.profit,
      fee: data.fee,
      realized_profit: data.profit - data.fee
    };
  });
  return distribution;
}

function emptyStats() {
  return {
    summary: {
      total_trades: 0,
      profit_trades: 0,
      loss_trades: 0,
      total_profit: 0,
      total_fee: 0,
      realized_profit: 0,
      win_rate: 0,
      max_profit: 0,
      max_loss: 0,
      avg_profit: 0,
      profit_loss_ratio: 0,
      total_investment: 0,
      roi: 0,
      total_holding_time_formatted: '0',
      avg_holding_time_formatted: '0',
      first_trade: null,
      last_trade: null,
      asset_count: 0
    },
    by_asset: [],
    type_distribution: {},
    direction_distribution: {}
  };
}

function computeStats(rows, options = {}) {
  if (!rows.length) return emptyStats();

  let totalProfit = 0;
  let totalFee = 0;
  let totalInvestment = 0;
  let profitTrades = 0;
  let lossTrades = 0;
  let maxProfit = 0;
  let maxLoss = 0;
  let totalHoldingTime = 0;
  let closedTrades = 0;
  let profitSum = 0;
  let lossSum = 0;
  const assetMap = new Map();
  const typeMap = new Map();
  const directionMap = new Map();

  rows.forEach(transaction => {
    const profit = asNumber(transaction.total_profit);
    const fee = asNumber(transaction.total_fee);
    const realized = profit - fee;
    const investment = asNumber(transaction.investment);

    totalProfit += profit;
    totalFee += fee;
    totalInvestment += investment;

    if (realized > 0) {
      profitTrades++;
      profitSum += realized;
      if (realized > maxProfit) maxProfit = realized;
    } else if (realized < 0) {
      lossTrades++;
      lossSum += Math.abs(realized);
      if (realized < maxLoss) maxLoss = realized;
    }

    if (transaction.close_time) {
      totalHoldingTime += calculateHoldingTimeMs(transaction.open_time, transaction.close_time);
      closedTrades++;
    }

    if (options.includeByAsset !== false) {
      const assetKey = `${transaction.asset_code}|${transaction.platform_id}`;
      if (!assetMap.has(assetKey)) {
        assetMap.set(assetKey, {
          asset_code: transaction.asset_code,
          asset_name: transaction.asset_name,
          platform_id: transaction.platform_id,
          platform_name: transaction.platform_name,
          platform_currency: transaction.platform_currency,
          count: 0,
          profit_count: 0,
          loss_count: 0,
          total_profit: 0,
          total_fee: 0,
          realized_profit: 0
        });
      }
      const asset = assetMap.get(assetKey);
      asset.count++;
      asset.total_profit += profit;
      asset.total_fee += fee;
      asset.realized_profit += realized;
      if (realized > 0) asset.profit_count++;
      else if (realized < 0) asset.loss_count++;
    }

    for (const [map, key] of [[typeMap, transaction.type || '未知'], [directionMap, transaction.direction || '未知']]) {
      if (!map.has(key)) map.set(key, { count: 0, profit: 0, fee: 0 });
      const data = map.get(key);
      data.count++;
      data.profit += profit;
      data.fee += fee;
    }
  });

  const totalTrades = rows.length;
  const realizedProfit = totalProfit - totalFee;
  const avgHoldingTime = closedTrades ? totalHoldingTime / closedTrades : 0;
  const sortedByTime = [...rows].sort((a, b) => new Date(a.open_time) - new Date(b.open_time));
  const avgWin = profitTrades ? profitSum / profitTrades : 0;
  const avgLossAbs = lossTrades ? lossSum / lossTrades : 0;
  const profitLossRatio = avgLossAbs > 0 ? avgWin / avgLossAbs : (avgWin > 0 ? Infinity : 0);

  return {
    summary: {
      total_trades: totalTrades,
      profit_trades: profitTrades,
      loss_trades: lossTrades,
      total_profit: totalProfit,
      total_fee: totalFee,
      realized_profit: realizedProfit,
      win_rate: parseFloat((profitTrades / totalTrades * 100).toFixed(2)),
      max_profit: maxProfit,
      max_loss: maxLoss,
      avg_profit: parseFloat((realizedProfit / totalTrades).toFixed(2)),
      profit_loss_ratio: profitLossRatio === Infinity ? '∞' : parseFloat(profitLossRatio.toFixed(2)),
      total_investment: totalInvestment,
      roi: totalInvestment > 0 ? parseFloat((realizedProfit / totalInvestment * 100).toFixed(2)) : 0,
      total_holding_time_ms: totalHoldingTime,
      total_holding_time_formatted: formatHoldingTimeMs(totalHoldingTime),
      avg_holding_time_ms: avgHoldingTime,
      avg_holding_time_formatted: formatHoldingTimeMs(avgHoldingTime),
      first_trade: sortedByTime[0]?.open_time || null,
      last_trade: sortedByTime[sortedByTime.length - 1]?.open_time || null,
      asset_count: assetMap.size
    },
    by_asset: Array.from(assetMap.values())
      .map(asset => ({
        ...asset,
        win_rate: asset.count ? ((asset.profit_count / asset.count) * 100).toFixed(1) : '0.0'
      }))
      .sort((a, b) => b.realized_profit - a.realized_profit),
    type_distribution: toDistribution(typeMap, totalTrades),
    direction_distribution: toDistribution(directionMap, totalTrades)
  };
}

module.exports = { computeStats };
