import { body, header } from 'express-validator';
export const paymentRules=[header('Idempotency-Key').matches(/^[A-Za-z0-9._:-]{8,128}$/).withMessage('A valid Idempotency-Key header is required'),body('customerId').isMongoId(),body('creditTransactionId').isMongoId(),body('amount').isFloat({gt:0}),body('paymentMethod').optional().isIn(['Cash','UPI','Bank Transfer','Card','Other'])];
