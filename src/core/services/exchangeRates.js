const {
  VALID_CURRENCIES,
  appError,
  assertEnum
} = require('./common');

function toRateMap(rows) {
  const rates = {};
  rows.forEach(row => {
    rates[row.from_currency] ||= {};
    rates[row.from_currency][row.to_currency] = {
      rate: row.rate,
      updated_at: row.updated_at
    };
  });
  return rates;
}

function createExchangeRateService(db) {
  return {
    list() {
      const raw = db.prepare('SELECT * FROM exchange_rates ORDER BY from_currency, to_currency').all();
      return { rates: toRateMap(raw), raw };
    },

    get(from, to) {
      const row = db.prepare(`
        SELECT * FROM exchange_rates
        WHERE from_currency = ? AND to_currency = ?
      `).get(String(from).toUpperCase(), String(to).toUpperCase());
      if (!row) throw appError('汇率不存在', 404);
      return row;
    },

    set(from, to, rate) {
      const fromCurrency = String(from).toUpperCase();
      const toCurrency = String(to).toUpperCase();
      assertEnum(fromCurrency, VALID_CURRENCIES, '币种', '币种必须是 CNY、HKD 或 USD');
      assertEnum(toCurrency, VALID_CURRENCIES, '币种', '币种必须是 CNY、HKD 或 USD');
      if (typeof rate !== 'number' || rate <= 0) throw appError('汇率必须是大于0的数字', 400);

      db.prepare(`
        INSERT OR REPLACE INTO exchange_rates (from_currency, to_currency, rate, updated_at)
        VALUES (?, ?, ?, datetime('now'))
      `).run(fromCurrency, toCurrency, rate);
      return this.get(fromCurrency, toCurrency);
    },

    refresh() {
      const { raw } = this.list();
      return {
        message: 'MCP 重构版保留手动设置汇率；自动刷新请继续使用 npm run fetch-rates。',
        rates: raw,
        raw
      };
    }
  };
}

module.exports = { createExchangeRateService };
