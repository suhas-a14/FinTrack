import { body } from 'express-validator';
export const saleRules=[body('amount').isFloat({gt:0}),body('saleType').optional().isIn(['Cash','Credit']),body('customerId').optional({values:'falsy'}).isMongoId(),body('description').optional().isString()];
