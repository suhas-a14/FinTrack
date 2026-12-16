import * as service from './sale.service.js';
import { issueCredit } from '../credit-management/index.js';
import { ok } from '../../shared/utils/responseHandler.js';
export async function create(req,res){const input={...req.body,amount:Number(req.body.amount)};if(input.saleType==='Credit')return ok(res,await issueCredit(req.user.id,input),'Credit sale recorded successfully',201);return ok(res,await service.createSale(req.user.id,input),'Cash sale recorded successfully',201);}
export async function list(req,res){const rows=await service.listSales(req.user.id,req.query);return ok(res,rows.map(x=>({...x.toObject(),amount:x.amount*100})),'Sales retrieved successfully');}
export async function analytics(req,res){const rows=await service.listSales(req.user.id,{});const byType=['Cash','Credit'].map(type=>({type,total:rows.filter(x=>x.saleType===type).reduce((sum,x)=>sum+x.amount,0)*100,count:rows.filter(x=>x.saleType===type).length}));return ok(res,{byType});}
