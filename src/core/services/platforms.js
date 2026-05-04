const {
  VALID_CURRENCIES,
  appError,
  asNumber,
  assertEnum,
  requireFields
} = require('./common');

function formatPlatform(platform) {
  const initial = asNumber(platform.initial_capital);
  const profit = asNumber(platform.total_realized_profit);
  return {
    ...platform,
    initial_capital: initial,
    total_realized_profit: profit,
    total_capital: initial + profit,
    change_amount: profit,
    change_percent: initial > 0 ? ((profit / initial) * 100).toFixed(2) : 0
  };
}

function createPlatformService(db) {
  return {
    list() {
      const rows = db.prepare(`
        SELECT
          p.*,
          COALESCE(SUM(CAST(t.total_profit AS REAL) - CAST(t.total_fee AS REAL)), 0) as total_realized_profit
        FROM platforms p
        LEFT JOIN transactions t ON p.id = t.platform_id
        GROUP BY p.id
        ORDER BY p.id
      `).all();
      return rows.map(formatPlatform);
    },

    get(id) {
      const row = this.list().find(platform => String(platform.id) === String(id));
      if (!row) throw appError('平台不存在', 404);
      return row;
    },

    create(input) {
      requireFields(input, ['name', 'currency']);
      assertEnum(input.currency, VALID_CURRENCIES, '币种', '币种必须是 CNY、HKD 或 USD');
      try {
        const result = db.prepare('INSERT INTO platforms (name, currency, initial_capital) VALUES (?, ?, ?)')
          .run(input.name, input.currency, input.initial_capital || 0);
        return db.prepare('SELECT * FROM platforms WHERE id = ?').get(result.lastInsertRowid);
      } catch (error) {
        if (error.message.includes('UNIQUE constraint failed')) throw appError('平台名称已存在', 400);
        throw error;
      }
    },

    update(id, input) {
      this.get(id);
      if (input.currency) assertEnum(input.currency, VALID_CURRENCIES, '币种', '币种必须是 CNY、HKD 或 USD');
      try {
        db.prepare(`
          UPDATE platforms
          SET name = COALESCE(?, name),
              currency = COALESCE(?, currency),
              initial_capital = COALESCE(?, initial_capital)
          WHERE id = ?
        `).run(input.name ?? null, input.currency ?? null, input.initial_capital ?? null, id);
        return db.prepare('SELECT * FROM platforms WHERE id = ?').get(id);
      } catch (error) {
        if (error.message.includes('UNIQUE constraint failed')) throw appError('平台名称已存在', 400);
        throw error;
      }
    },

    delete(id) {
      const existing = this.get(id);
      db.prepare('DELETE FROM platforms WHERE id = ?').run(id);
      return { message: '平台删除成功', deleted: existing };
    }
  };
}

module.exports = { createPlatformService, formatPlatform };
