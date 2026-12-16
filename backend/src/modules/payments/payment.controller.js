import * as service from './payment.service.js';
import { ok } from '../../shared/utils/responseHandler.js';
export async function create(req,res){return ok(res,await service.recordPayment(req.user.id,{...req.body,amount:Number(req.body.amount),idempotencyKey:req.get('Idempotency-Key')}),'Payment recorded successfully',201);}
export async function list(req,res){return ok(res,await service.listPayments(req.user.id,req.query),'Payments retrieved successfully');}
