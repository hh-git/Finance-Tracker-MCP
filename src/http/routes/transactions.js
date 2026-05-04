const express = require('express');
const { wrap } = require('./errors');

function createTransactionRouter(services) {
  const router = express.Router();

  router.get('/', wrap((req, res) => res.json(services.transactions.list(req.query)), '获取交易记录失败'));
  router.get('/stats', wrap((req, res) => res.json(services.transactions.stats(req.query)), '获取统计数据失败'));
  router.get('/asset-codes', wrap((req, res) => res.json(services.transactions.assetCodes(req.query)), '获取交易对列表失败'));
  router.get('/asset/:assetCode/stats', wrap((req, res) => res.json(services.transactions.assetStats(req.params.assetCode, req.query)), '获取交易对统计失败'));
  router.get('/asset-stats/:asset_code', wrap((req, res) => res.json(services.transactions.assetStats(req.params.asset_code, req.query)), '获取交易对统计失败'));
  router.get('/:id', wrap((req, res) => res.json(services.transactions.get(req.params.id)), '获取交易详情失败'));
  router.post('/', wrap((req, res) => res.status(201).json(services.transactions.create(req.body)), '创建交易记录失败'));
  router.put('/:id', wrap((req, res) => res.json(services.transactions.update(req.params.id, req.body)), '更新交易记录失败'));
  router.post('/batch-delete', wrap((req, res) => res.json(services.transactions.batchDelete(req.body.ids)), '批量删除失败'));
  router.delete('/batch', wrap((req, res) => res.json(services.transactions.batchDelete(req.body.ids)), '批量删除失败'));
  router.delete('/:id', wrap((req, res) => res.json(services.transactions.delete(req.params.id)), '删除交易记录失败'));

  return router;
}

module.exports = { createTransactionRouter };
