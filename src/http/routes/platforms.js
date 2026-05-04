const express = require('express');
const { wrap } = require('./errors');

function createPlatformRouter(services) {
  const router = express.Router();

  router.get('/', wrap((req, res) => res.json(services.platforms.list()), '获取平台列表失败'));
  router.get('/:id', wrap((req, res) => res.json(services.platforms.get(req.params.id)), '获取平台详情失败'));
  router.post('/', wrap((req, res) => res.status(201).json(services.platforms.create(req.body)), '创建平台失败'));
  router.put('/:id', wrap((req, res) => res.json(services.platforms.update(req.params.id, req.body)), '更新平台失败'));
  router.delete('/:id', wrap((req, res) => res.json(services.platforms.delete(req.params.id)), '删除平台失败'));

  return router;
}

module.exports = { createPlatformRouter };
