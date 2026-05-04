const http = require('http');
const { Writable } = require('stream');

class MockSocket extends Writable {
  _write(chunk, encoding, callback) {
    callback();
  }

  setTimeout() {
    return this;
  }

  setNoDelay() {
    return this;
  }

  setKeepAlive() {
    return this;
  }
}

function createRequest({ method, path, body, headers }) {
  const socket = new MockSocket();
  const req = new http.IncomingMessage(socket);
  req.method = method;
  req.url = path;
  req.headers = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  req.body = body;
  req.push(null);
  return req;
}

function createResponse(req, resolve) {
  const res = new http.ServerResponse(req);
  const chunks = [];
  res.assignSocket(new MockSocket());

  res.write = function write(chunk, encoding, callback) {
    if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
    if (typeof encoding === 'function') encoding();
    if (callback) callback();
    return true;
  };

  res.end = function end(chunk, encoding, callback) {
    if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
    if (typeof encoding === 'function') encoding();
    if (callback) callback();
    this.finished = true;
    this.writableEnded = true;
    const text = Buffer.concat(chunks).toString('utf8');
    const contentType = this.getHeader('content-type') || '';
    resolve({
      statusCode: this.statusCode,
      headers: this.getHeaders(),
      text,
      body: contentType.includes('json') && text ? JSON.parse(text) : text
    });
    this.emit('finish');
    return this;
  };

  return res;
}

function invokeApp(app, options = {}) {
  return new Promise((resolve, reject) => {
    const req = createRequest({
      method: options.method || 'GET',
      path: options.path || '/',
      body: options.body,
      headers: options.headers || {}
    });
    const res = createResponse(req, resolve);

    app.handle(req, res, error => {
      if (error) {
        reject(error);
      } else if (!res.finished) {
        res.statusCode = 404;
        res.end();
      }
    });
  });
}

module.exports = { invokeApp };
