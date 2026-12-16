import { createHash } from 'node:crypto';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { fail } from '../utils/responseHandler.js';

const reject = (_req, res) => fail(res, 429, 'Too many authentication attempts. Please try again later.');

export function authRateLimit({ limit, windowMs, identifier = false }) {
  const ipLimiter = rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, skipSuccessfulRequests: false, handler: reject });
  const accountLimiter = identifier && rateLimit({
    windowMs,
    limit: identifier,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: req => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return email ? createHash('sha256').update(email).digest('hex') : ipKeyGenerator(req.ip);
    },
    handler: reject
  });
  return (req, res, next) => ipLimiter(req, res, error => {
    if (error || res.headersSent || !accountLimiter) return next(error);
    return accountLimiter(req, res, next);
  });
}
