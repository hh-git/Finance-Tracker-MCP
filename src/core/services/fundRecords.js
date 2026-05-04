const {
  VALID_FUND_TYPES,
  appError,
  asNumber,
  assertEnum,
  parsePage,
  requireFields
} = require('./common');

function formatFundRecord(record) {
  return { ...record, amount: asNumber(record.amount) };
}

function createFundRecordService(db, dependencies) {
  const { platforms } = dependencies;

  function getPlatformFundStatus(platformId) {
    const result = db.prepare(`
      SELECT
        p.initial_capital,
        COALESCE(SUM(CAST(t.total_profit AS REAL) - CAST(t.total_fee AS REAL)), 0) as total_profit
      FROM platforms p
      LEFT JOIN transactions t ON p.id = t.platform_id
      WHERE p.id = ?
      GROUP BY p.id
    `).get(platformId);

    if (!result) throw appError('平台不存在', 404);
    const initialCapital = asNumber(result.initial_capital);
    const totalProfit = asNumber(result.total_profit);
    return {
      initial_capital: initialCapital,
      total_profit: totalProfit,
      total_capital: initialCapital + totalProfit
    };
  }

  function updatePlatformInitialCapital(platformId, amount) {
    db.prepare('UPDATE platforms SET initial_capital = ? WHERE id = ?').run(String(amount), platformId);
  }

  const service = {
    list(input = {}) {
      const { page, limit, offset } = parsePage(input);
      const params = [];
      const countParams = [];
      let where = '';
      let countQuery = 'SELECT COUNT(*) as total FROM fund_records f';

      if (input.platform_id) {
        where = 'WHERE f.platform_id = ?';
        params.push(input.platform_id);
        countQuery += ' WHERE f.platform_id = ?';
        countParams.push(input.platform_id);
      }

      const records = db.prepare(`
        SELECT f.*, p.name as platform_name, p.currency as platform_currency
        FROM fund_records f
        JOIN platforms p ON f.platform_id = p.id
        ${where}
        ORDER BY f.record_time DESC, f.id DESC
        LIMIT ? OFFSET ?
      `).all(...params, limit, offset).map(formatFundRecord);
      const { total } = db.prepare(countQuery).get(...countParams);

      return {
        data: records,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
      };
    },

    get(id) {
      const record = db.prepare(`
        SELECT f.*, p.name as platform_name, p.currency as platform_currency
        FROM fund_records f
        JOIN platforms p ON f.platform_id = p.id
        WHERE f.id = ?
      `).get(id);
      if (!record) throw appError('资金记录不存在', 404);
      return formatFundRecord(record);
    },

    platformStatus: getPlatformFundStatus,

    summaryByPlatform() {
      const summary = db.prepare(`
        SELECT
          p.id as platform_id,
          p.name as platform_name,
          p.currency,
          COALESCE(SUM(CASE WHEN f.type = '存入' THEN ABS(CAST(f.amount AS REAL)) ELSE 0 END), 0) as total_inflow,
          COALESCE(SUM(CASE WHEN f.type = '取出' THEN ABS(CAST(f.amount AS REAL)) ELSE 0 END), 0) as total_outflow,
          COUNT(f.id) as record_count
        FROM platforms p
        LEFT JOIN fund_records f ON p.id = f.platform_id
        GROUP BY p.id
        ORDER BY p.id
      `).all();
      return {
        summary: summary.map(item => ({
          ...item,
          net_flow: item.total_inflow - item.total_outflow
        }))
      };
    },

    create(input) {
      requireFields(input, ['platform_id', 'type', 'amount', 'record_time']);
      assertEnum(input.type, VALID_FUND_TYPES, '类型');

      try {
        platforms.get(input.platform_id);
      } catch (error) {
        if (error.status === 404) throw appError('指定的平台不存在', 400);
        throw error;
      }

      const amount = asNumber(input.amount, NaN);
      if (!Number.isFinite(amount) || amount <= 0) throw appError('金额必须是大于0的有效数字', 400);

      const status = getPlatformFundStatus(input.platform_id);
      let newInitialCapital = status.initial_capital;
      if (input.type === '存入') {
        newInitialCapital += amount;
      } else {
        if (amount > status.total_capital) throw appError('取出金额超过可用资金', 400);
        newInitialCapital = amount <= status.initial_capital ? status.initial_capital - amount : 0;
      }

      const run = db.transaction(() => {
        const result = db.prepare(`
          INSERT INTO fund_records (platform_id, type, amount, record_time, note)
          VALUES (?, ?, ?, ?, ?)
        `).run(input.platform_id, input.type, String(amount), input.record_time, input.note || null);
        updatePlatformInitialCapital(input.platform_id, newInitialCapital);
        return result.lastInsertRowid;
      });

      const id = run();
      return {
        ...this.get(id),
        platform_fund_status: getPlatformFundStatus(input.platform_id)
      };
    },

    update(id, input) {
      const existing = this.get(id);
      const next = {
        ...existing,
        ...input,
        platform_id: input.platform_id ?? existing.platform_id,
        type: input.type ?? existing.type,
        amount: input.amount ?? existing.amount,
        record_time: input.record_time ?? existing.record_time
      };
      this.delete(id);
      try {
        return this.create(next);
      } catch (error) {
        this.create(existing);
        throw error;
      }
    },

    delete(id) {
      const existing = this.get(id);
      const status = getPlatformFundStatus(existing.platform_id);
      const amount = asNumber(existing.amount);
      const newInitialCapital = existing.type === '存入'
        ? status.initial_capital - amount
        : status.initial_capital + amount;

      const run = db.transaction(() => {
        db.prepare('DELETE FROM fund_records WHERE id = ?').run(id);
        updatePlatformInitialCapital(existing.platform_id, newInitialCapital);
      });
      run();

      return {
        message: '资金记录删除成功',
        deleted: existing,
        platform_fund_status: getPlatformFundStatus(existing.platform_id)
      };
    }
  };

  return service;
}

module.exports = { createFundRecordService, formatFundRecord };
