import * as service from './report.service.js'; import { ok } from '../../shared/utils/responseHandler.js';
export const report=async(req,res)=>ok(res,await service.getReport(req.user.id,{...req.query,kind:req.query.kind||req.params.kind}),'Report generated successfully');
export const customRange=async(req,res)=>ok(res,await service.getCustomRangeReport(req.user.id,req.query.startDate,req.query.endDate,req.query),'Custom date range report generated successfully');
