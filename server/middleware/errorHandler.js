export function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const status =
    err.status ||
    (err.name === 'UploadError' || err.constructor?.name === 'UploadError' || err.name === 'ValidationError' ? 422 : 0) ||
    (err.type === 'entity.too.large' ? 413 : 0) ||
    (err.name === 'CastError' ? 400 : 500);
  if (status >= 500) console.error('❌', err);
  if (status === 413) err.message = req.originalUrl.startsWith('/api/chat/ask') ? 'Your message is too long.' : 'The upload is too large (max 3 MB per image).';
  res.status(status).json({ success: false, message: err.expose || status < 500 ? err.message : 'Server error' });
}
