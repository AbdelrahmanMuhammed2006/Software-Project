class AppError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({ message: 'API endpoint not found.' });
}

function globalErrorHandler(err, req, res, next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON request body.' });
  }
  if (err && err.message === 'Origin not allowed by CORS policy') {
    return res.status(403).json({ message: err.message });
  }
  if (err && err.name === 'MulterError') {
    return res.status(400).json({ message: err.message });
  }
  if (err && err.code === 11000) {
    return res.status(409).json({ message: 'Duplicate record conflict.' });
  }
  if (err && err.name === 'ValidationError') {
    return res.status(400).json({ message: err.message });
  }
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      message: err.message,
      ...(err.details ? { details: err.details } : {})
    });
  }
  const status = err && err.statusCode ? err.statusCode : 500;
  const message =
    status < 500 && err && err.message ? err.message : 'Internal server error.';
  return res.status(status).json({ message });
}

module.exports = {
  AppError,
  notFoundHandler,
  globalErrorHandler
};
