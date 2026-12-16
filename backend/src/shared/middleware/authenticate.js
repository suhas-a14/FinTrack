import jwt from 'jsonwebtoken';
import { fail } from '../utils/responseHandler.js';
import { environment } from '../../config/environment.js';
export function authenticate(req, res, next) { const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, ''); const cookie = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith('smartledger-auth='))?.slice('smartledger-auth='.length); if (!bearer && !cookie) return fail(res, 401, 'Authentication required'); try { const token = bearer || decodeURIComponent(cookie); req.user = jwt.verify(token, environment.jwtSecret, { algorithms: ['HS256'] }); req.authenticatedByCookie = !bearer && Boolean(cookie); next(); } catch { return fail(res, 401, 'Your session has expired. Please sign in again.'); } }
