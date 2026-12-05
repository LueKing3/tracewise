// One log line per request: method, path, status and duration. Request bodies
// (which hold learner messages), query strings and headers are never logged.

export function requestLogger(logger) {
  return (req, res, next) => {
    const started = process.hrtime.bigint();
    // originalUrl is captured now: req.path/req.url are rewritten by mounted routers.
    const path = req.originalUrl.split('?')[0];
    res.on('finish', () => {
      const ms = Math.round(Number(process.hrtime.bigint() - started) / 1e6);
      logger.info('request', { method: req.method, path, status: res.statusCode, ms });
    });
    next();
  };
}
