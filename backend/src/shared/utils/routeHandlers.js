import { asyncHandler } from '../middleware/asyncHandler.js';

export function wrapRouteHandlers(handlers) {
  return Object.fromEntries(
    Object.entries(handlers).map(([name, handler]) => [name, asyncHandler(handler)])
  );
}
