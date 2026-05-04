const { createPlatformRouter } = require('./platforms');
const { createTransactionRouter } = require('./transactions');
const { createFundRecordRouter } = require('./fundRecords');
const { createExchangeRateRouter } = require('./exchangeRates');
const { createOverviewRouter } = require('./overview');
const { createSettingsRouter } = require('./settings');

function mountApiRoutes(app, services) {
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/platforms', createPlatformRouter(services));
  app.use('/api/transactions', createTransactionRouter(services));
  app.use('/api/fund-records', createFundRecordRouter(services));
  app.use('/api/exchange-rates', createExchangeRateRouter(services));
  app.use('/api/overview', createOverviewRouter(services));
  app.use('/api/settings', createSettingsRouter(services));
}

module.exports = { mountApiRoutes };
