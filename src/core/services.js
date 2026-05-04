const {
  asNumber,
  calculateHoldingTime,
  formatTransaction
} = require('./services/common');
const { createPlatformService } = require('./services/platforms');
const { createTransactionService } = require('./services/transactions');
const { createFundRecordService } = require('./services/fundRecords');
const { createExchangeRateService } = require('./services/exchangeRates');
const { createOverviewService } = require('./services/overview');
const { createSettingsService } = require('./services/settings');

function createServices(db) {
  const services = {};
  services.platforms = createPlatformService(db);
  services.transactions = createTransactionService(db, services);
  services.fundRecords = createFundRecordService(db, services);
  services.exchangeRates = createExchangeRateService(db);
  services.overview = createOverviewService(db, services);
  services.settings = createSettingsService(db, services);
  return services;
}

module.exports = {
  createServices,
  asNumber,
  calculateHoldingTime,
  formatTransaction
};
