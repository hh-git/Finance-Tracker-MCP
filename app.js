const path = require('path');
const express = require('express');
const cors = require('cors');
const { createFinanceDb } = require('./src/core/database');
const { createServices } = require('./src/core/services');
const { mountApiRoutes } = require('./src/http/routes');
const { sendError } = require('./src/http/routes/errors');

function createApp(options = {}) {
  const app = express();
  const db = options.db || createFinanceDb(options.dbOptions || {});
  const services = options.services || createServices(db);

  app.locals.db = db;
  app.locals.services = services;

  app.use(cors());
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  mountApiRoutes(app, services);

  app.use((err, req, res, next) => sendError(res, err, '服务器内部错误'));
  return app;
}

module.exports = { createApp };
