const VALID_CURRENCIES = ['CNY', 'HKD', 'USD'];
const VALID_TRANSACTION_TYPES = ['合约', '现货', '事件'];
const VALID_DIRECTIONS = ['开多', '开空'];
const VALID_FUND_TYPES = ['存入', '取出'];

function appError(message, status = 500, details) {
  const error = new Error(message);
  error.status = status;
  if (details !== undefined) error.details = details;
  return error;
}

function asNumber(value, fallback = 0) {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

function requireFields(input, fields) {
  const missing = fields.filter(field => input[field] === undefined || input[field] === null || input[field] === '');
  if (missing.length) {
    throw appError('缺少必填字段', 400, { required: fields, missing });
  }
}

function assertEnum(value, allowed, label, message) {
  if (!allowed.includes(value)) {
    throw appError(message || `${label}必须是以下之一: ${allowed.join(', ')}`, 400);
  }
}

function parsePage(input = {}) {
  const page = parseInt(input.page, 10) || 1;
  const limit = Math.min(parseInt(input.limit, 10) || 50, 100);
  return { page, limit, offset: (page - 1) * limit };
}

function normalizeOptionalText(value) {
  return value !== undefined && value !== null && value !== '' ? String(value) : null;
}

function calculateHoldingTime(openTime, closeTime) {
  if (!closeTime) return null;
  const diffMs = new Date(closeTime) - new Date(openTime);
  if (diffMs < 0 || Number.isNaN(diffMs)) return null;
  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);
  const minutes = Math.floor((diffMs % 3600000) / 60000);
  const seconds = Math.floor((diffMs % 60000) / 1000);
  let result = '';
  if (days > 0) result += `${days}天`;
  if (hours > 0) result += `${hours}小时`;
  if (minutes > 0) result += `${minutes}分钟`;
  if (seconds > 0 && days === 0) result += `${seconds}秒`;
  return result || '0秒';
}

function formatHoldingTimeMs(ms) {
  if (!ms || ms <= 0) return '0秒';
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  const minutes = Math.floor((ms % 3600000) / 60000);
  let result = '';
  if (days > 0) result += `${days}天`;
  if (hours > 0) result += `${hours}小时`;
  if (minutes > 0 && days === 0) result += `${minutes}分钟`;
  return result || '0分钟';
}

function calculateHoldingTimeMs(openTime, closeTime) {
  if (!openTime || !closeTime) return 0;
  const diffMs = new Date(closeTime) - new Date(openTime);
  return diffMs > 0 ? diffMs : 0;
}

function formatTransaction(transaction) {
  return {
    ...transaction,
    holding_time: calculateHoldingTime(transaction.open_time, transaction.close_time),
    realized_profit: asNumber(transaction.total_profit) - asNumber(transaction.total_fee)
  };
}

function createRateMap(rates) {
  const rateMap = {};
  rates.forEach(rate => {
    rateMap[rate.from_currency] ||= {};
    rateMap[rate.from_currency][rate.to_currency] = rate.rate;
  });
  return rateMap;
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

module.exports = {
  VALID_CURRENCIES,
  VALID_TRANSACTION_TYPES,
  VALID_DIRECTIONS,
  VALID_FUND_TYPES,
  appError,
  asNumber,
  requireFields,
  assertEnum,
  parsePage,
  normalizeOptionalText,
  calculateHoldingTime,
  formatHoldingTimeMs,
  calculateHoldingTimeMs,
  formatTransaction,
  createRateMap,
  formatBytes
};
