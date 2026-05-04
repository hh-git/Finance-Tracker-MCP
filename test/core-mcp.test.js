const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { createFinanceDb } = require('../src/core/database');
const { createServices } = require('../src/core/services');
const { createMcpTools } = require('../src/mcp/tools');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'finance-tracker-test-'));
  const db = createFinanceDb({ dbPath: path.join(dir, 'finance.db') });
  return { dir, db, services: createServices(db) };
}

test('core services create, list, and summarize transactions', () => {
  const { db, services } = fixture();
  const platform = services.platforms.create({ name: '测试平台', currency: 'USD', initial_capital: 1000 });
  const tx = services.transactions.create({
    platform_id: platform.id,
    asset_name: 'Bitcoin',
    asset_code: 'BTC-USDT',
    type: '现货',
    direction: '开多',
    open_time: '2026-01-01 00:00:00',
    close_time: '2026-01-02 00:00:00',
    total_profit: '120',
    total_fee: '5',
    investment: '500'
  });
  assert.equal(tx.realized_profit, 115);
  assert.equal(tx.holding_time, '1天');
  const stats = services.transactions.stats({ platform_id: platform.id });
  assert.equal(stats.summary.total_trades, 1);
  assert.equal(stats.summary.realized_profit, 115);
  assert.equal(stats.by_asset[0].asset_code, 'BTC-USDT');
  db.close();
});

test('fund records update platform capital with withdrawal validation', () => {
  const { db, services } = fixture();
  const platform = services.platforms.create({ name: '资金平台', currency: 'CNY', initial_capital: 100 });
  services.fundRecords.create({ platform_id: platform.id, type: '存入', amount: 50, record_time: '2026-01-01 00:00:00' });
  assert.equal(services.fundRecords.platformStatus(platform.id).initial_capital, 150);
  services.fundRecords.create({ platform_id: platform.id, type: '取出', amount: 25, record_time: '2026-01-02 00:00:00' });
  assert.equal(services.fundRecords.platformStatus(platform.id).initial_capital, 125);
  assert.throws(() => services.fundRecords.create({ platform_id: platform.id, type: '取出', amount: 9999, record_time: '2026-01-03 00:00:00' }), /取出金额超过可用资金/);
  db.close();
});

test('MCP tool descriptors expose agent-callable handlers', () => {
  const { db, services } = fixture();
  const tools = createMcpTools(services);
  const listPlatforms = tools.find(t => t.name === 'list_platforms');
  const createTx = tools.find(t => t.name === 'create_transaction');
  assert.ok(listPlatforms);
  assert.ok(createTx.inputSchema.required.includes('asset_code'));
  const result = listPlatforms.handler({});
  assert.ok(Array.isArray(result));
  assert.ok(result.length >= 4);
  db.close();
});
