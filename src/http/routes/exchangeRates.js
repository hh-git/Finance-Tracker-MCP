const express = require('express');
const { wrap } = require('./errors');

function createExchangeRateRouter(services) {
  const router = express.Router();

  router.get('/', wrap((req, res) => res.json(services.exchangeRates.list()), '获取汇率失败'));
  router.get('/:from/:to', wrap((req, res) => res.json(services.exchangeRates.get(req.params.from, req.params.to)), '获取汇率失败'));
  router.post('/', wrap((req, res) => res.json(services.exchangeRates.set(req.body.from, req.body.to, req.body.rate)), '设置汇率失败'));
  router.put('/:from/:to', wrap((req, res) => res.json(services.exchangeRates.set(req.params.from, req.params.to, req.body.rate)), '更新汇率失败'));
  router.post('/refresh', wrap((req, res) => res.json(services.exchangeRates.refresh()), '刷新汇率失败'));

  return router;
}

module.exports = { createExchangeRateRouter };
