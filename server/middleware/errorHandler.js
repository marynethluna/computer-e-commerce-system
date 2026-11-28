export function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  console.error('❌', err);
  const status = err.status || (err.name === 'CastError' ? 400 : 500);
  res.status(status).json({ success: false, message: err.expose || status < 500 ? err.message : 'Server error' });
}
