const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { isAllowedCorsOrigin, parseCorsOrigins } = require('../config/runtime');

function sanitizeValue(value) {
  if (typeof value === 'string') {
    return value.replace(/\0/g, '');
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitizeValue(value[key]);
    }
    return clean;
  }
  return value;
}

function sanitizeInput(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }
  next();
}

function createCorsMiddleware() {
  const allowlist = new Set(parseCorsOrigins(process.env.CORS_ORIGINS));

  return cors((req, callback) => {
    const origin = req.header('Origin');
    if (!origin) {
      return callback(null, { origin: false });
    }
    if (isAllowedCorsOrigin(origin, allowlist)) {
      return callback(null, { origin: true, credentials: true });
    }
    return callback(new Error('Origin not allowed by CORS policy'));
  });
}

const isTestMode = () => process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_TEST !== '1';

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestMode,
  message: { message: 'Too many requests. Please try again later.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestMode,
  message: { message: 'Too many authentication attempts. Please wait a few minutes.' }
});

module.exports = {
  sanitizeInput,
  createCorsMiddleware,
  apiLimiter,
  authLimiter
};
