import * as service from './trustLevel.service.js';
import { ok } from '../../shared/utils/responseHandler.js';
export const list = (_req,res)=>ok(res,service.listTrustLevels(),'Trust levels retrieved successfully');
export const monitoring = async(req,res)=>ok(res,await service.getRepaymentMonitoring(req.user.id),'Trust-level repayment monitoring retrieved successfully');
export const history = async(req,res)=>ok(res,await service.getTrustHistory(req.user.id,req.params.customerId));
export const update = async(req,res)=>ok(res,await service.updateTrustLevel(req.user.id,req.params.customerId,req.body.trustLevel),'Customer trust level updated successfully');
export const setLimit = async(req,res)=>ok(res,await service.setCreditLimit(req.user.id,req.params.customerId,req.body.creditLimit),'Customer credit limit updated successfully');
