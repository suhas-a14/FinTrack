import mongoose from 'mongoose';
import Payment from './payment.model.js';
import { assertCustomerOwnership } from '../customers/index.js';
import { applyRepaymentInTransaction } from '../credit-management/index.js';
export async function recordPayment(userId, input) {
  if (!mongoose.isValidObjectId(input.customerId) || !mongoose.isValidObjectId(input.creditTransactionId)) throw Object.assign(new Error('Invalid customer or credit transaction identifier'), { status: 400 });
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) throw Object.assign(new Error('Payment amount must be positive and use no more than two decimal places'), { status: 400 });
  const allowedMethods = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Other'];
  if (input.paymentMethod && !allowedMethods.includes(input.paymentMethod)) throw Object.assign(new Error('Unsupported payment method'), { status: 400 });
  if (input.idempotencyKey !== undefined && (typeof input.idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(input.idempotencyKey))) throw Object.assign(new Error('Invalid Idempotency-Key'), { status: 400 });
  const session = await mongoose.startSession(); let payment;
  try {
    await session.withTransaction(async () => {
      if (input.idempotencyKey) {
        const existing = await Payment.findOne({ userId, idempotencyKey: input.idempotencyKey }).session(session);
        if (existing) {
          const sameRequest = String(existing.customerId) === String(input.customerId) && String(existing.creditTransactionId) === String(input.creditTransactionId) && existing.amount === amount && existing.paymentMethod === (input.paymentMethod || 'Cash');
          if (!sameRequest) throw Object.assign(new Error('Idempotency-Key was already used for a different payment'), { status: 409 });
          payment = existing;
          return;
        }
      }
      const customer = await assertCustomerOwnership(userId, input.customerId, session);
      const credit = await applyRepaymentInTransaction(userId, customer._id, input.creditTransactionId, amount, session);
      [payment] = await Payment.create([{ userId, customerId: customer._id, creditTransactionId: credit._id, amount, paymentMethod: input.paymentMethod || 'Cash', ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}), description: input.description || '' }], { session });
    });
    return payment;
  } finally { await session.endSession(); }
}
export async function listPayments(userId, query = {}) { const rows = await Payment.find({ userId, ...(query.customerId ? { customerId: query.customerId } : {}) }).populate('customerId', 'name').sort({ paymentDate: -1 }).limit(Math.min(100,Number(query.limit)||100)); return rows.map(p => ({ ...p.toObject(), id: String(p._id), customer_name: p.customerId?.name || 'Customer', type: 'repayment', created_at: p.paymentDate, amount: p.amount*100 })); }
export async function paymentSummary(userId, range = {}) { const [summary] = await Payment.aggregate([{ $match: { userId: new mongoose.Types.ObjectId(String(userId)), ...(range.start || range.end ? { paymentDate: { ...(range.start ? { $gte: range.start } : {}), ...(range.end ? { $lte: range.end } : {}) } } : {}) } }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]); return summary || { total: 0, count: 0 }; }
