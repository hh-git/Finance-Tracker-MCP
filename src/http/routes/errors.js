function sendError(res, error, fallback = '请求失败') {
  const status = error.status || 500;
  const body = {
    error: status >= 500 ? fallback : error.message,
    message: error.message
  };

  if (error.details && error.details.required) body.required = error.details.required;
  res.status(status).json(body);
}

function wrap(handler, fallback) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      sendError(res, error, fallback);
    }
  };
}

module.exports = { sendError, wrap };
