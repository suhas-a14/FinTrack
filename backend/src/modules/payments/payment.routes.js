import { Router } from 'express';
import * as controller from './payment.controller.js';
import { paymentRules } from './payment.validation.js';
import { validateRequest } from '../../shared/middleware/validateRequest.js';
import { wrapRouteHandlers } from '../../shared/utils/routeHandlers.js';
const router=Router(); const handlers=wrapRouteHandlers(controller); router.get('/',handlers.list); router.post('/',paymentRules,validateRequest,handlers.create); export default router;
