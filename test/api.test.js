const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { createApp } = require('../app');
const { invokeApp } = require('./helpers/invoke-app');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'finance-tracker-api-'));
  const app = createApp({ dbOptions: { dbPath: path.join(dir, 'finance.db') } });
  return { app, db: app.locals.db };
}

test('Express API uses the shared finance services', async () => {
  const { app, db } = fixture();

  const health = await invokeApp(app, { path: '/api/health' });
  assert.equal(health.statusCode, 200);
  assert.equal(health.body.status, 'ok');

  const platform = await invokeApp(app, {
    method: 'POST',
    path: '/api/platforms',
    body: { name: 'API平台', currency: 'USD', initial_capital: 1000 }
  });
  assert.equal(platform.statusCode, 201);

  const transaction = await invokeApp(app, {
    method: 'POST',
    path: '/api/transactions',
    body: {
      platform_id: platform.body.id,
      asset_name: 'Ethereum',
      asset_code: 'ETH-USDT',
      type: '现货',
      direction: '开多',
      open_time: '2026-02-01 00:00:00',
      close_time: '2026-02-01 01:00:00',
      total_profit: '20',
      total_fee: '1'
    }
  });
  assert.equal(transaction.statusCode, 201);
  assert.equal(transaction.body.realized_profit, 19);

  const stats = await invokeApp(app, { path: '/api/transactions/stats' });
  assert.equal(stats.statusCode, 200);
  assert.equal(stats.body.summary.total_trades, 1);
  assert.equal(stats.body.summary.realized_profit, 19);

  const transactions = await invokeApp(app, { path: '/api/transactions?page=1&limit=10' });
  assert.equal(transactions.statusCode, 200);
  assert.equal(transactions.body.data.length, 1);
  assert.equal(transactions.body.pagination.total, 1);
  assert.equal(typeof transactions.body.cursor_info.has_more, 'boolean');

  db.close();
});

test('compatibility routes keep legacy response shapes and route ordering', async () => {
  const { app, db } = fixture();

  const rates = await invokeApp(app, { path: '/api/exchange-rates' });
  assert.equal(rates.statusCode, 200);
  assert.ok(rates.body.rates.CNY.USD);
  assert.ok(Array.isArray(rates.body.raw));

  const refresh = await invokeApp(app, { method: 'POST', path: '/api/exchange-rates/refresh' });
  assert.equal(refresh.statusCode, 200);
  assert.ok(Array.isArray(refresh.body.rates));

  const databaseStatus = await invokeApp(app, { path: '/api/settings/database/status' });
  assert.equal(databaseStatus.statusCode, 200);
  assert.equal(typeof databaseStatus.body.tables.transactions, 'number');
  assert.ok(Array.isArray(databaseStatus.body.indexes));
  assert.equal(typeof databaseStatus.body.database_size, 'number');

  const exportData = await invokeApp(app, { path: '/api/settings/export/all' });
  assert.equal(exportData.statusCode, 200);
  assert.equal(exportData.body.version, '1.2');

  db.close();
});
