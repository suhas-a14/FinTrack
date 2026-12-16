import { Router } from 'express';
import * as controller from './sale.controller.js';
import { saleRules } from './sale.validation.js';
import { validateRequest } from '../../shared/middleware/validateRequest.js';
import { wrapRouteHandlers } from '../../shared/utils/routeHandlers.js';
const router=Router(); const handlers=wrapRouteHandlers(controller); router.get('/',handlers.list); router.get('/analytics',handlers.analytics); router.post('/',saleRules,validateRequest,handlers.create); export default router;
