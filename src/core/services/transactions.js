const {
  VALID_DIRECTIONS,
  VALID_TRANSACTION_TYPES,
  appError,
  asNumber,
  assertEnum,
  formatTransaction,
  normalizeOptionalText,
  parsePage,
  requireFields
} = require('./common');
const { computeStats } = require('./stats');

function decodeCursor(cursor) {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64').toString('utf8'));
  } catch (error) {
    throw appError('无效的游标', 400);
  }
}

function encodeCursor(transaction) {
  if (!transaction) return null;
  return Buffer.from(JSON.stringify({
    open_time: transaction.open_time,
    id: transaction.id
  })).toString('base64');
}

function createTransactionService(db, dependencies) {
  const { platforms } = dependencies;

  function queryTransactions(whereClause = '', params = [], orderBy = 'ORDER BY t.open_time DESC, t.id DESC') {
    return db.prepare(`
      SELECT t.*, p.name as platform_name, p.currency as platform_currency
      FROM transactions t
      JOIN platforms p ON t.platform_id = p.id
      ${whereClause}
      ${orderBy}
    `).all(...params);
  }

  const service = {
    list(input = {}) {
      if (input.cursor) return this.listByCursor(input);

      const { platform_id } = input;
      const { page, limit, offset } = parsePage(input);
      let where = '';
      const params = [];
      const countParams = [];
      let countQuery = 'SELECT COUNT(*) as total FROM transactions t';

      if (platform_id) {
        where = 'WHERE t.platform_id = ?';
        params.push(platform_id);
        countQuery += ' WHERE t.platform_id = ?';
        countParams.push(platform_id);
      }

      const rows = queryTransactions(where, [...params, limit, offset], 'ORDER BY t.open_time DESC, t.id DESC LIMIT ? OFFSET ?');
      const { total } = db.prepare(countQuery).get(...countParams);
      const lastItem = rows[rows.length - 1];
      return {
        data: rows.map(formatTransaction),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
        cursor_info: {
          next_cursor: encodeCursor(lastItem),
          has_more: offset + rows.length < total
        }
      };
    },

    listByCursor(input = {}) {
      const { cursor, platform_id } = input;
      const { limit } = parsePage(input);
      const cursorData = decodeCursor(cursor);
      const params = [cursorData.open_time, cursorData.open_time, cursorData.id];
      let where = 'WHERE (t.open_time < ? OR (t.open_time = ? AND t.id < ?))';

      if (platform_id) {
        where += ' AND t.platform_id = ?';
        params.push(platform_id);
      }

      const rows = queryTransactions(where, [...params, limit + 1], 'ORDER BY t.open_time DESC, t.id DESC LIMIT ?');
      const hasMore = rows.length > limit;
      if (hasMore) rows.pop();
      const lastItem = rows[rows.length - 1];
      return {
        data: rows.map(formatTransaction),
        cursor_info: {
          next_cursor: hasMore ? encodeCursor(lastItem) : null,
          has_more: hasMore
        }
      };
    },

    get(id) {
      const row = db.prepare(`
        SELECT t.*, p.name as platform_name, p.currency as platform_currency
        FROM transactions t
        JOIN platforms p ON t.platform_id = p.id
        WHERE t.id = ?
      `).get(id);
      if (!row) throw appError('交易记录不存在', 404);
      return formatTransaction(row);
    },

    create(input) {
      requireFields(input, ['platform_id', 'asset_name', 'asset_code', 'type', 'direction', 'open_time']);
      assertEnum(input.type, VALID_TRANSACTION_TYPES, '类型', '类型必须是 合约、现货 或 事件');
      assertEnum(input.direction, VALID_DIRECTIONS, '方向', '方向必须是 开多 或 开空');

      try {
        platforms.get(input.platform_id);
      } catch (error) {
        if (error.status === 404) throw appError('指定的平台不存在', 400);
        throw error;
      }

      const leverage = parseFloat(input.leverage ?? 1) || 1;
      if (leverage < 1) throw appError('杠杆倍数必须大于等于1', 400);

      const result = db.prepare(`
        INSERT INTO transactions (
          platform_id, asset_name, asset_code, type, direction, leverage,
          quantity, open_price, close_price, investment,
          open_time, close_time, total_profit, total_fee, reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        input.platform_id,
        input.asset_name,
        input.asset_code,
        input.type,
        input.direction,
        String(leverage),
        normalizeOptionalText(input.quantity),
        normalizeOptionalText(input.open_price),
        normalizeOptionalText(input.close_price),
        normalizeOptionalText(input.investment),
        input.open_time,
        input.close_time || null,
        String(input.total_profit || 0),
        String(input.total_fee || 0),
        input.reason || null
      );

      return this.get(result.lastInsertRowid);
    },

    update(id, input) {
      const existing = this.get(id);

      if (input.platform_id) {
        try {
          platforms.get(input.platform_id);
        } catch (error) {
          if (error.status === 404) throw appError('指定的平台不存在', 400);
          throw error;
        }
      }
      if (input.type) assertEnum(input.type, VALID_TRANSACTION_TYPES, '类型', '类型必须是 合约、现货 或 事件');
      if (input.direction) assertEnum(input.direction, VALID_DIRECTIONS, '方向', '方向必须是 开多 或 开空');
      if (input.leverage !== undefined && parseFloat(input.leverage) < 1) throw appError('杠杆倍数必须大于等于1', 400);

      db.prepare(`
        UPDATE transactions SET
          platform_id = COALESCE(?, platform_id),
          asset_name = COALESCE(?, asset_name),
          asset_code = COALESCE(?, asset_code),
          type = COALESCE(?, type),
          direction = COALESCE(?, direction),
          leverage = COALESCE(?, leverage),
          quantity = ?,
          open_price = ?,
          close_price = ?,
          investment = ?,
          open_time = COALESCE(?, open_time),
          close_time = ?,
          total_profit = COALESCE(?, total_profit),
          total_fee = COALESCE(?, total_fee),
          reason = ?
        WHERE id = ?
      `).run(
        input.platform_id ?? null,
        input.asset_name ?? null,
        input.asset_code ?? null,
        input.type ?? null,
        input.direction ?? null,
        input.leverage !== undefined ? String(input.leverage) : null,
        input.quantity !== undefined ? normalizeOptionalText(input.quantity) ?? existing.quantity : existing.quantity,
        input.open_price !== undefined ? normalizeOptionalText(input.open_price) ?? existing.open_price : existing.open_price,
        input.close_price !== undefined ? normalizeOptionalText(input.close_price) ?? existing.close_price : existing.close_price,
        input.investment !== undefined ? normalizeOptionalText(input.investment) ?? existing.investment : existing.investment,
        input.open_time ?? null,
        input.close_time !== undefined ? input.close_time : existing.close_time,
        input.total_profit !== undefined ? String(input.total_profit) : null,
        input.total_fee !== undefined ? String(input.total_fee) : null,
        input.reason !== undefined ? input.reason : existing.reason,
        id
      );

      return this.get(id);
    },

    delete(id) {
      const existing = this.get(id);
      db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
      return { message: '交易记录删除成功', deleted: existing };
    },

    batchDelete(ids) {
      if (!Array.isArray(ids) || ids.length === 0) throw appError('请提供要删除的交易记录ID数组', 400);
      const placeholders = ids.map(() => '?').join(',');
      const result = db.prepare(`DELETE FROM transactions WHERE id IN (${placeholders})`).run(...ids);
      return { message: '批量删除成功', deletedCount: result.changes, deleted_count: result.changes };
    },

    stats(input = {}) {
      const params = [];
      let where = '';
      if (input.platform_id) {
        where = 'WHERE t.platform_id = ?';
        params.push(input.platform_id);
      }
      const rows = queryTransactions(where, params, 'ORDER BY t.open_time DESC');
      return computeStats(rows);
    },

    assetCodes(input = {}) {
      const params = [];
      let where = '';
      if (input.platform_id) {
        where = 'WHERE t.platform_id = ?';
        params.push(input.platform_id);
      }
      const data = db.prepare(`
        SELECT
          t.asset_code,
          t.asset_name,
          t.platform_id,
          p.name as platform_name,
          p.currency as platform_currency,
          COUNT(*) as trade_count,
          SUM(CAST(t.total_profit AS REAL) - CAST(t.total_fee AS REAL)) as total_realized_profit
        FROM transactions t
        JOIN platforms p ON t.platform_id = p.id
        ${where}
        GROUP BY t.asset_code, t.platform_id
        ORDER BY trade_count DESC
      `).all(...params).map(asset => ({
        ...asset,
        total_realized_profit: asNumber(asset.total_realized_profit)
      }));
      return { data };
    },

    assetStats(assetCode, input = {}) {
      const params = [assetCode];
      let where = 'WHERE t.asset_code = ?';
      if (input.platform_id) {
        where += ' AND t.platform_id = ?';
        params.push(input.platform_id);
      }

      const rows = queryTransactions(where, params, 'ORDER BY t.open_time DESC');
      if (!rows.length) throw appError('未找到该交易对的交易记录', 404);

      const first = rows[0];
      const stats = computeStats(rows, { includeByAsset: false });
      return {
        asset_code: assetCode,
        asset_name: first.asset_name,
        platform_id: first.platform_id,
        platform_name: first.platform_name,
        platform: {
          id: first.platform_id,
          name: first.platform_name,
          currency: first.platform_currency
        },
        ...stats,
        transactions: rows.map(formatTransaction)
      };
    }
  };

  return service;
}

module.exports = { createTransactionService };
