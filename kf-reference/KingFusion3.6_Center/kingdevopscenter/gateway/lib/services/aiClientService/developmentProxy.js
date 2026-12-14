// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
const http = require('http');

module.exports = function createDevelopmentProxy(port) {
  return function forwardDevelopment(req, res) {
    const headers = {};
    for (const name of ['authorization', 'accept', 'content-type', 'content-length', 'content-encoding', 'accept-encoding']) {
      if (req.headers[name] !== undefined) headers[name] = req.headers[name];
    }
    const upstream = http.request({
      hostname: '127.0.0.1',
      port,
      method: req.method,
      path: '/api/ai-client' + req.url,
      headers,
    }, reply => {
      res.statusCode = reply.statusCode;
      for (const name of ['content-type', 'content-length', 'content-encoding', 'cache-control',
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        'content-security-policy', 'x-content-type-options', 'x-accel-buffering', 'x-kf-edit-task', 'location']) {
        // end
        if (reply.headers[name] !== undefined) res.setHeader(name, reply.headers[name]);
      }
      res.flushHeaders();
      reply.on('error', () => res.destroy());
      reply.pipe(res);
    });
    upstream.on('error', () => {
      if (res.destroyed) return;
      if (res.headersSent) return res.destroy();
      res.writeHead(502, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
      res.end(JSON.stringify({error: '暂时无法连接智能客户端开发服务。'}));
    });
    req.on('error', () => upstream.destroy());
    res.on('close', () => { if (!res.writableFinished) upstream.destroy(); });
    req.pipe(upstream);
  };
};
// end
