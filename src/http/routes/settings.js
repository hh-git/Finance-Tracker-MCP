const express = require('express');
const { wrap } = require('./errors');

function createSettingsRouter(services) {
  const router = express.Router();

  router.get('/', wrap((req, res) => res.json(services.settings.list()), '获取设置失败'));
  router.put('/', wrap((req, res) => res.json(services.settings.updateMany(req.body)), '批量更新设置失败'));
  router.get('/export/all', wrap((req, res) => res.json(services.settings.exportAll()), '导出失败'));
  router.get('/export', wrap((req, res) => res.json(services.settings.exportAll()), '导出失败'));
  router.post('/import/all', wrap((req, res) => res.json(services.settings.importAll(req.body)), '导入失败'));
  router.post('/import', wrap((req, res) => res.json(services.settings.importAll(req.body)), '导入失败'));
  router.get('/database/status', wrap((req, res) => res.json(services.settings.databaseStatus()), '获取数据库状态失败'));
  router.post('/database/optimize', wrap((req, res) => res.json(services.settings.optimizeDatabase()), '数据库优化失败'));
  router.get('/:key', wrap((req, res) => res.json(services.settings.get(req.params.key)), '获取设置失败'));
  router.put('/:key', wrap((req, res) => res.json(services.settings.set(req.params.key, req.body.value)), '更新设置失败'));
  router.delete('/:key', wrap((req, res) => res.json(services.settings.delete(req.params.key)), '删除设置失败'));

  return router;
}

module.exports = { createSettingsRouter };
