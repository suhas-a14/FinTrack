import mongoose from 'mongoose';
import Customer from '../customers/customer.model.js';
import CreditTransaction from '../credit-management/creditTransaction.model.js';
import Payment from '../payments/payment.model.js';
import Sale from '../sales/sale.model.js';
import { startOfDay, addDays } from '../../shared/utils/dateUtils.js';

const sum = rows => rows[0]?.total || 0;
const totalQuery = (Model, userId, field, from) => Model.aggregate([
  { $match: { userId, [field]: { $gte: from } } },
  { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
]);

export async function getDashboard(userId) {
  const uid = new mongoose.Types.ObjectId(String(userId));
  const now = new Date();
  const today = startOfDay(now);
  const week = addDays(today, -6);
  const month = new Date(now.getFullYear(), now.getMonth(), 1);
  const [customerCount, openCredits, salesToday, salesWeek, salesMonth, paymentsToday, paymentsWeek, paymentsMonth, trends, priorities, recent] = await Promise.all([
    Customer.countDocuments({ userId: uid }),
    CreditTransaction.aggregate([{ $match: { userId: uid, remainingBalance: { $gt: 0 } } }, { $group: { _id: '$customerId', balance: { $sum: '$remainingBalance' }, earliestDue: { $min: '$dueDate' } } }]),
    totalQuery(Sale, uid, 'saleDate', today), totalQuery(Sale, uid, 'saleDate', week), totalQuery(Sale, uid, 'saleDate', month),
    totalQuery(Payment, uid, 'paymentDate', today), totalQuery(Payment, uid, 'paymentDate', week), totalQuery(Payment, uid, 'paymentDate', month),
    Sale.aggregate([{ $match: { userId: uid, saleDate: { $gte: week } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$saleDate' } }, sales: { $sum: '$amount' } } }]),
    CreditTransaction.aggregate([
      { $match: { userId: uid, remainingBalance: { $gt: 0 } } },
      { $group: { _id: '$customerId', balance: { $sum: '$remainingBalance' }, earliestDue: { $min: '$dueDate' } } },
      { $lookup: { from: 'customers', localField: '_id', foreignField: '_id', as: 'customer' } },
      { $unwind: '$customer' }, { $sort: { earliestDue: 1 } }, { $limit: 8 }
    ]),
    CreditTransaction.find({ userId: uid }).populate('customerId', 'name').sort({ transactionDate: -1 }).limit(6)
  ]);
  const paymentDays = await Payment.aggregate([{ $match: { userId: uid, paymentDate: { $gte: week } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paymentDate' } }, total: { $sum: '$amount' } } }]);
  const trend = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(week, i);
    const date = day.toISOString().slice(0, 10);
    return { date, sales: trends.find(row => row._id === date)?.sales || 0, repayments: paymentDays.find(row => row._id === date)?.total || 0 };
  });
  const outstanding = openCredits.reduce((total, row) => total + row.balance, 0);
  const paymentPriorities = priorities.map(row => ({ customerId: String(row._id), name: row.customer.name, balance: row.balance * 100, earliestDue: row.earliestDue, overdue: row.earliestDue < today }));
  return {
    totals: { customers: customerCount, outstanding: outstanding * 100 },
    today: { sales: sum(salesToday) * 100, count: salesToday[0]?.count || 0, repayments: sum(paymentsToday) * 100 },
    week: { sales: sum(salesWeek) * 100, repayments: sum(paymentsWeek) * 100 },
    month: { sales: sum(salesMonth) * 100, repayments: sum(paymentsMonth) * 100 },
    trend: trend.map(row => ({ ...row, sales: row.sales * 100 })), paymentPriorities, recent: recent.map(row => ({ ...row.toObject(), creditAmount: row.creditAmount * 100, amountPaid: row.amountPaid * 100, remainingBalance: row.remainingBalance * 100 }))
  };
}
