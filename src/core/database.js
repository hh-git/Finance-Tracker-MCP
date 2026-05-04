const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

function resolveDataDir(options = {}) {
  return options.dataDir || process.env.DATA_DIR || path.join(__dirname, '..', '..', 'database');
}

function resolveDbPath(options = {}) {
  if (options.dbPath) return options.dbPath;
  return path.join(resolveDataDir(options), 'finance.db');
}

function openDatabase(options = {}) {
  const dbPath = resolveDbPath(options);
  const dataDir = path.dirname(dbPath);
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.dbPath = dbPath;
  return db;
}

function initializeDatabase(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS platforms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      currency TEXT NOT NULL CHECK(currency IN ('CNY', 'HKD', 'USD')),
      initial_capital REAL NOT NULL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform_id INTEGER NOT NULL,
      asset_name TEXT NOT NULL,
      asset_code TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('合约', '现货', '事件')),
      direction TEXT NOT NULL CHECK(direction IN ('开多', '开空')),
      leverage TEXT NOT NULL DEFAULT '1',
      quantity TEXT,
      open_price TEXT,
      close_price TEXT,
      investment TEXT,
      open_time TEXT NOT NULL,
      close_time TEXT,
      total_profit TEXT NOT NULL DEFAULT '0',
      total_fee TEXT NOT NULL DEFAULT '0',
      reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS fund_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('存入', '取出')),
      amount TEXT NOT NULL,
      record_time TEXT NOT NULL,
      note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (platform_id) REFERENCES platforms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exchange_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_currency TEXT NOT NULL,
      to_currency TEXT NOT NULL,
      rate REAL NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(from_currency, to_currency)
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_platform_id ON transactions(platform_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_open_time ON transactions(open_time DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_platform_time ON transactions(platform_id, open_time DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_asset_code ON transactions(asset_code);
    CREATE INDEX IF NOT EXISTS idx_transactions_close_time ON transactions(close_time);
    CREATE INDEX IF NOT EXISTS idx_fund_records_platform_id ON fund_records(platform_id);
    CREATE INDEX IF NOT EXISTS idx_fund_records_record_time ON fund_records(record_time DESC);
    CREATE INDEX IF NOT EXISTS idx_fund_records_platform_time ON fund_records(platform_id, record_time DESC);

    CREATE TRIGGER IF NOT EXISTS update_platforms_timestamp
    AFTER UPDATE ON platforms
    BEGIN
      UPDATE platforms SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;

    CREATE TRIGGER IF NOT EXISTS update_transactions_timestamp
    AFTER UPDATE ON transactions
    BEGIN
      UPDATE transactions SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;

    CREATE TRIGGER IF NOT EXISTS update_fund_records_timestamp
    AFTER UPDATE ON fund_records
    BEGIN
      UPDATE fund_records SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;
  `);

  const insertPlatform = db.prepare('INSERT OR IGNORE INTO platforms (name, currency, initial_capital) VALUES (?, ?, ?)');
  const insertPlatforms = db.transaction(() => {
    [['A股','CNY',0], ['港股','HKD',0], ['美股','USD',0], ['虚拟币','USD',0]].forEach(p => insertPlatform.run(...p));
  });
  insertPlatforms();

  const insertRate = db.prepare('INSERT OR REPLACE INTO exchange_rates (from_currency, to_currency, rate, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)');
  const rates = [
    ['CNY','CNY',1], ['CNY','HKD',1.09], ['CNY','USD',0.14],
    ['HKD','CNY',0.92], ['HKD','HKD',1], ['HKD','USD',0.13],
    ['USD','CNY',7.24], ['USD','HKD',7.80], ['USD','USD',1]
  ];
  const insertRates = db.transaction(() => rates.forEach(r => insertRate.run(...r)));
  insertRates();

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  const insertSettings = db.transaction(() => {
    insertSetting.run('exchange_rate_update_interval', '3600000');
    insertSetting.run('display_currency', 'CNY');
  });
  insertSettings();
}

function createFinanceDb(options = {}) {
  const db = openDatabase(options);
  if (options.initialize !== false) initializeDatabase(db);
  return db;
}

module.exports = { createFinanceDb, initializeDatabase, openDatabase, resolveDbPath, resolveDataDir };
