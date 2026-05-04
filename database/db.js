const { createFinanceDb } = require('../src/core/database');

module.exports = createFinanceDb({ initialize: false });
