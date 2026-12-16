import { validationResult } from 'express-validator';
import { fail } from '../utils/responseHandler.js';
export function validateRequest(req, res, next) { const result = validationResult(req); if (!result.isEmpty()) return fail(res, 400, 'Validation failed', result.array().map(({ path, msg }) => ({ field: path, message: msg }))); next(); }
