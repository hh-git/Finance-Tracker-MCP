const express = require('express');
const { wrap } = require('./errors');

function createOverviewRouter(services) {
  const router = express.Router();

  router.get('/', wrap((req, res) => res.json(services.overview.get(req.query)), '获取总览失败'));
  router.get('/distribution', wrap((req, res) => res.json(services.overview.distribution(req.query)), '获取分布失败'));
  router.get('/trend', wrap((req, res) => res.json(services.overview.trend(req.query)), '获取趋势失败'));

  return router;
}

module.exports = { createOverviewRouter };
