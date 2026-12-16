import Customer from '../customers/customer.model.js';
import CreditTransaction from '../credit-management/creditTransaction.model.js';
import TrustLevelHistory from './trustLevelHistory.model.js';
import { TRUST_LEVELS, TRUST_LEVEL_NAMES } from './trustLevel.config.js';
import { assertCustomerOwnership, customerCreditLimit } from '../customers/index.js';
export function listTrustLevels() { return TRUST_LEVEL_NAMES.map(name => ({ name, ...TRUST_LEVELS[name] })); }
export async function getRepaymentMonitoring(userId) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const transactions = await CreditTransaction.find({ userId, remainingBalance: { $gt: 0 } })
    .populate('customerId', 'name phone trustLevel creditLimitOverride')
    .sort({ dueDate: 1, transactionDate: 1 })
    .lean();

  const customers = Object.fromEntries(TRUST_LEVEL_NAMES.map(level => [level, []]));
  for (const transaction of transactions) {
    const customer = transaction.customerId;
    if (!customer || !customers[customer.trustLevel]) continue;
    const dueDate = new Date(transaction.dueDate);
    const dueDay = new Date(dueDate);
    dueDay.setHours(0, 0, 0, 0);
    const daysUntilDue = Math.floor((dueDay - today) / 86400000);
    const paymentStatus = daysUntilDue < 0 ? 'Overdue' : daysUntilDue === 0 ? 'Due Today' : 'Due Soon';
    customers[customer.trustLevel].push({
      transactionId: String(transaction._id),
      customerId: String(customer._id),
      customerName: customer.name,
      phone: customer.phone,
      outstandingAmount: transaction.remainingBalance,
      originalDueDate: transaction.dueDate,
      overdueDays: Math.max(0, -daysUntilDue),
      paymentStatus
    });
  }

  return TRUST_LEVEL_NAMES.map(name => ({
    name,
    creditLimit: TRUST_LEVELS[name].creditLimit,
    repaymentDays: TRUST_LEVELS[name].repaymentDays,
    customers: customers[name]
  }));
}
export async function updateTrustLevel(userId, customerId, trustLevel) { if (!TRUST_LEVEL_NAMES.includes(trustLevel)) throw Object.assign(new Error('Invalid trust level'), { status: 400 }); const session = await Customer.startSession(); let customer; try { await session.withTransaction(async () => { customer = await assertCustomerOwnership(userId, customerId, session); const previousLevel = customer.trustLevel; customer.trustLevel = trustLevel; await customer.save({ session }); if (previousLevel !== trustLevel) await TrustLevelHistory.create([{ userId, customerId, previousLevel, newLevel: trustLevel }], { session }); }); return customer; } finally { await session.endSession(); } }
export async function setCreditLimit(userId, customerId, creditLimit) { const customer = await assertCustomerOwnership(userId, customerId); if (!Number.isFinite(Number(creditLimit)) || Number(creditLimit) < 0) throw Object.assign(new Error('Credit limit must be a non-negative amount'), { status: 400 }); customer.creditLimitOverride = Number(creditLimit); await customer.save(); return { customer, creditLimit: customerCreditLimit(customer) }; }
export async function getTrustHistory(userId, customerId) { await assertCustomerOwnership(userId, customerId); return TrustLevelHistory.find({ userId, customerId }).sort({ changedAt: -1 }); }
