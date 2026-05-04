const fs = require('fs');
const { appError, formatBytes } = require('./common');

function createSettingsService(db, dependencies) {
  const { transactions, fundRecords } = dependencies;

  return {
    list() {
      const rows = db.prepare('SELECT * FROM settings').all();
      return rows.reduce((map, setting) => {
        map[setting.key] = setting.value;
        return map;
      }, {});
    },

    get(key) {
      const row = db.prepare('SELECT * FROM settings WHERE key = ?').get(key);
      if (!row) throw appError('设置项不存在', 404);
      return row;
    },

    set(key, value) {
      if (value === undefined) throw appError('请提供设置值', 400);
      db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, String(value));
      return this.get(key);
    },

    updateMany(values) {
      if (!values || typeof values !== 'object' || Array.isArray(values)) throw appError('请提供设置对象', 400);
      const run = db.transaction(() => {
        Object.entries(values).forEach(([key, value]) => this.set(key, value));
      });
      run();
      return this.list();
    },

    delete(key) {
      const existing = this.get(key);
      db.prepare('DELETE FROM settings WHERE key = ?').run(key);
      return { message: '设置删除成功', deleted: existing };
    },

    exportAll() {
      return {
        version: '1.2',
        exportTime: new Date().toISOString(),
        data: {
          platforms: db.prepare('SELECT * FROM platforms').all(),
          transactions: db.prepare('SELECT * FROM transactions ORDER BY id').all(),
          fundRecords: db.prepare('SELECT * FROM fund_records ORDER BY id').all(),
          settings: db.prepare('SELECT * FROM settings').all()
        }
      };
    },

    importAll(payload = {}) {
      const data = payload.data || payload;
      if (!data) throw appError('请提供导入数据', 400);
      const options = payload.options || {};
      const keepExisting = options.keepExisting === true;
      const result = {
        platforms: { imported: 0, skipped: 0 },
        transactions: { imported: 0, skipped: 0 },
        fundRecords: { imported: 0, skipped: 0 },
        settings: { imported: 0, skipped: 0 }
      };

      const run = db.transaction(() => {
        if (!keepExisting) {
          db.prepare('DELETE FROM transactions').run();
          db.prepare('DELETE FROM fund_records').run();
        }

        const validPlatformIds = new Set(db.prepare('SELECT id FROM platforms').all().map(platform => platform.id));

        (data.platforms || []).forEach(platform => {
          if (validPlatformIds.has(platform.id)) {
            db.prepare('UPDATE platforms SET initial_capital = ? WHERE id = ?')
              .run(platform.initial_capital || 0, platform.id);
            result.platforms.imported++;
          } else {
            result.platforms.skipped++;
          }
        });

        (data.transactions || []).forEach(transaction => {
          try {
            if (!validPlatformIds.has(transaction.platform_id)) {
              result.transactions.skipped++;
              return;
            }
            transactions.create(transaction);
            result.transactions.imported++;
          } catch (error) {
            result.transactions.skipped++;
          }
        });

        (data.fundRecords || []).forEach(record => {
          try {
            if (!validPlatformIds.has(record.platform_id)) {
              result.fundRecords.skipped++;
              return;
            }
            fundRecords.create(record);
            result.fundRecords.imported++;
          } catch (error) {
            result.fundRecords.skipped++;
          }
        });

        (data.settings || []).forEach(setting => {
          try {
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
              .run(setting.key, setting.value);
            result.settings.imported++;
          } catch (error) {
            result.settings.skipped++;
          }
        });
      });

      run();
      try {
        db.exec('ANALYZE');
      } catch (error) {
        // ANALYZE is opportunistic after import and should not fail the import itself.
      }
      return { message: '数据导入成功', result };
    },

    databaseStatus() {
      let databaseSize = 0;
      try {
        databaseSize = fs.statSync(db.dbPath).size;
      } catch (error) {
        databaseSize = 0;
      }

      const tables = {
        transactions: db.prepare('SELECT COUNT(*) as count FROM transactions').get().count,
        platforms: db.prepare('SELECT COUNT(*) as count FROM platforms').get().count,
        fundRecords: db.prepare('SELECT COUNT(*) as count FROM fund_records').get().count,
        settings: db.prepare('SELECT COUNT(*) as count FROM settings').get().count
      };
      const indexes = db.prepare(`
        SELECT name, tbl_name
        FROM sqlite_master
        WHERE type = 'index' AND sql IS NOT NULL
        ORDER BY tbl_name, name
      `).all().map(index => ({
        name: index.name,
        table: index.tbl_name
      }));

      return {
        tables,
        indexes,
        database_size: databaseSize,
        database_size_formatted: formatBytes(databaseSize),
        path: db.dbPath
      };
    },

    optimizeDatabase() {
      db.exec('ANALYZE; VACUUM;');
      return {
        message: '数据库优化完成',
        operations: ['ANALYZE', 'VACUUM']
      };
    }
  };
}

module.exports = { createSettingsService };
