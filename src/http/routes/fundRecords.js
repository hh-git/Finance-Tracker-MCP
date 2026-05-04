const express = require('express');
const { wrap } = require('./errors');

function createFundRecordRouter(services) {
  const router = express.Router();

  router.get('/', wrap((req, res) => res.json(services.fundRecords.list(req.query)), '获取资金记录失败'));
  router.get('/summary/by-platform', wrap((req, res) => res.json(services.fundRecords.summaryByPlatform()), '获取资金流动汇总失败'));
  router.get('/platform-status/:platformId', wrap((req, res) => res.json(services.fundRecords.platformStatus(req.params.platformId)), '获取平台资金状态失败'));
  router.get('/:id', wrap((req, res) => res.json(services.fundRecords.get(req.params.id)), '获取资金记录详情失败'));
  router.post('/', wrap((req, res) => res.status(201).json(services.fundRecords.create(req.body)), '创建资金记录失败'));
  router.put('/:id', wrap((req, res) => res.json(services.fundRecords.update(req.params.id, req.body)), '更新资金记录失败'));
  router.delete('/:id', wrap((req, res) => res.json(services.fundRecords.delete(req.params.id)), '删除资金记录失败'));

  return router;
}

module.exports = { createFundRecordRouter };
