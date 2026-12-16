import { fail } from '../utils/responseHandler.js';
import { environment } from '../../config/environment.js';

const unsafe = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function requireTrustedOrigin(req, res, next) {
  if (!unsafe.has(req.method)) return next();
  const origin = req.get('origin');
  const hasAuthCookie = req.headers.cookie?.split(';').some(part => part.trim().startsWith('smartledger-auth='));
  if ((origin && origin !== environment.clientUrl) || (hasAuthCookie && origin !== environment.clientUrl)) return fail(res, 403, 'Request origin is not allowed');
  return next();
}
