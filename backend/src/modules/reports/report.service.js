import mongoose from 'mongoose';
import Sale from '../sales/sale.model.js';
import Payment from '../payments/payment.model.js';
import CreditTransaction from '../credit-management/creditTransaction.model.js';
import Customer from '../customers/customer.model.js';
import { pagination, paginationMeta } from '../../shared/utils/responseHandler.js';
export async function getReport(userId, query={}) {
  const now=new Date(), kind=query.kind||'daily';
  const { page, limit, skip } = pagination(query);
  const start=query.startDate?new Date(query.startDate):kind==='weekly'?new Date(now.getTime()-6*86400000):kind==='monthly'?new Date(now.getFullYear(),now.getMonth(),1):new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const end=query.endDate?new Date(query.endDate):now, uid=new mongoose.Types.ObjectId(String(userId));
  const [sales,payments,creditSummary,overdueSummary,credits,overdue,dailySales]=await Promise.all([
    Sale.aggregate([{$match:{userId:uid,saleDate:{$gte:start,$lte:end}}},{$group:{_id:null,total:{$sum:'$amount'},count:{$sum:1}}}]),
    Payment.aggregate([{$match:{userId:uid,paymentDate:{$gte:start,$lte:end}}},{$group:{_id:null,total:{$sum:'$amount'},count:{$sum:1}}}]),
    CreditTransaction.aggregate([{$match:{userId:uid,remainingBalance:{$gt:0}}},{$group:{_id:null,total:{$sum:'$remainingBalance'},count:{$sum:1}}}]),
    CreditTransaction.aggregate([{$match:{userId:uid,remainingBalance:{$gt:0},dueDate:{$lt:now}}},{$group:{_id:null,total:{$sum:'$remainingBalance'},count:{$sum:1}}}]),
    CreditTransaction.find({userId:uid,remainingBalance:{$gt:0}}).populate('customerId','name').sort({transactionDate:-1,_id:-1}).skip(skip).limit(limit),
    CreditTransaction.find({userId:uid,remainingBalance:{$gt:0},dueDate:{$lt:now}}).populate('customerId','name').sort({dueDate:1,_id:1}).skip(skip).limit(limit),
    Sale.aggregate([{$match:{userId:uid,saleDate:{$gte:start,$lte:end}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$saleDate'}},total:{$sum:'$amount'}}},{$sort:{_id:1}}])
  ]);
  const open=creditSummary[0]?.total||0, late=overdueSummary[0]?.total||0;
  const total=kind==='overdue'?late:kind==='outstanding'?open:(sales[0]?.total||0);
  const selectedTotal=kind==='overdue'?(overdueSummary[0]?.count||0):(creditSummary[0]?.count||0);
  return {total,startDate:start,endDate:end,days:dailySales.map(x=>({date:x._id,total:x.total})),transactions:kind==='overdue'?overdue:kind==='outstanding'?credits:[],sales:sales[0]||{total:0,count:0},payments:payments[0]||{total:0,count:0},credits,overdue,outstanding:open,pagination:{...paginationMeta(page,limit,selectedTotal),openCreditRecords:creditSummary[0]?.count||0,overdueRecords:overdueSummary[0]?.count||0}};
}

const utcDayAfter = date => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1));
const aggregateTotal = rows => rows[0] || { total: 0, count: 0 };
const customerWisePipeline = (field, period, uid, amountField, skip = 0, limit = 100) => [
  { $match: { userId: uid, [field]: period, customerId: { $ne: null } } },
  { $lookup: { from: Customer.collection.name, localField: 'customerId', foreignField: '_id', as: 'customer' } },
  { $unwind: '$customer' }, { $match: { 'customer.userId': uid } },
  { $group: { _id: '$customerId', customerName: { $first: '$customer.name' }, phone: { $first: '$customer.phone' }, total: { $sum: `$${amountField}` }, count: { $sum: 1 } } },
  { $sort: { total: -1, _id: 1 } }, { $skip: skip }, { $limit: limit }
];

export async function getCustomRangeReport(userId, startDate, endDate, query = {}) {
  const { page, limit, skip } = pagination(query);
  const timezone = 'Asia/Kolkata';
  const start = new Date(`${startDate}T00:00:00.000+05:30`);
  const endExclusive = utcDayAfter(new Date(`${endDate}T00:00:00.000+05:30`));
  const uid = new mongoose.Types.ObjectId(String(userId));
  const period = { $gte: start, $lt: endExclusive };
  const today = new Date();
  const todayParts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(today).map(part => [part.type, part.value]));
  const businessToday = `${todayParts.year}-${todayParts.month}-${todayParts.day}`;
  const todayStart = new Date(`${businessToday}T00:00:00.000+05:30`);
  const dayCount = Math.round((endExclusive - start) / 86400000);

  const [
    salesSummaryRows, creditSummaryRows, paymentSummaryRows, dailyRows,
    sales, credits, payments, outstanding, salesCustomers, creditCustomers, paymentCustomers, customerCount, servedCount, salesCustomerCount, creditCustomerCount, paymentCustomerCount
  ] = await Promise.all([
    Sale.aggregate([{ $match: { userId: uid, saleDate: period } }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    CreditTransaction.aggregate([{ $match: { userId: uid, transactionDate: period } }, { $group: { _id: null, total: { $sum: '$creditAmount' }, count: { $sum: 1 } } }]),
    Payment.aggregate([{ $match: { userId: uid, paymentDate: period } }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    Sale.aggregate([
      { $match: { userId: uid, saleDate: period } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$saleDate', timezone } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    Sale.find({ userId: uid, saleDate: period }).populate('customerId', 'name phone').sort({ saleDate: 1, _id: 1 }).skip(skip).limit(limit).lean(),
    CreditTransaction.find({ userId: uid, transactionDate: period }).populate('customerId', 'name phone trustLevel').sort({ transactionDate: 1, _id: 1 }).skip(skip).limit(limit).lean(),
    Payment.find({ userId: uid, paymentDate: period }).populate('customerId', 'name phone').populate('creditTransactionId', 'creditAmount remainingBalance dueDate transactionDate').sort({ paymentDate: 1, _id: 1 }).skip(skip).limit(limit).lean(),
    CreditTransaction.aggregate([
      { $match: { userId: uid, remainingBalance: { $gt: 0 } } },
      { $lookup: { from: Customer.collection.name, localField: 'customerId', foreignField: '_id', as: 'customer' } },
      { $unwind: '$customer' },
      { $match: { 'customer.userId': uid } },
      { $facet: {
        totals: [{ $group: { _id: null, total: { $sum: '$remainingBalance' }, createdDuringPeriod: { $sum: { $cond: [{ $and: [{ $gte: ['$transactionDate', start] }, { $lt: ['$transactionDate', endExclusive] }] }, '$remainingBalance', 0] } }, overdue: { $sum: { $cond: [{ $lt: ['$dueDate', todayStart] }, '$remainingBalance', 0] } }, upcoming: { $sum: { $cond: [{ $gte: ['$dueDate', todayStart] }, '$remainingBalance', 0] } }, count: { $sum: 1 } } }],
        customers: [{ $group: { _id: '$customerId', customerName: { $first: '$customer.name' }, phone: { $first: '$customer.phone' }, trustLevel: { $first: '$customer.trustLevel' }, totalOutstanding: { $sum: '$remainingBalance' }, overdueAmount: { $sum: { $cond: [{ $lt: ['$dueDate', todayStart] }, '$remainingBalance', 0] } }, upcomingAmount: { $sum: { $cond: [{ $gte: ['$dueDate', todayStart] }, '$remainingBalance', 0] } }, transactionCount: { $sum: 1 } } }, { $sort: { totalOutstanding: -1, _id: 1 } }, { $skip: skip }, { $limit: limit }],
        customerCount: [{ $group: { _id: '$customerId' } }, { $count: 'value' }],
        details: [{ $project: { customerId: '$customer._id', customerName: '$customer.name', phone: '$customer.phone', trustLevel: '$customer.trustLevel', transactionId: '$_id', remainingBalance: 1, dueDate: 1, transactionDate: 1, trustLevelAtIssuance: 1 } }, { $sort: { dueDate: 1, transactionId: 1 } }, { $facet: { items: [{ $skip: skip }, { $limit: limit }], total: [{ $count: 'value' }], overdue: [{ $match: { dueDate: { $lt: todayStart } } }, { $count: 'value' }], upcoming: [{ $match: { dueDate: { $gte: todayStart } } }, { $count: 'value' }] } }]
      } }
    ]),
    Sale.aggregate(customerWisePipeline('saleDate', period, uid, 'amount', skip, limit)),
    CreditTransaction.aggregate(customerWisePipeline('transactionDate', period, uid, 'creditAmount', skip, limit)),
    Payment.aggregate(customerWisePipeline('paymentDate', period, uid, 'amount', skip, limit)),
    CreditTransaction.aggregate([{ $match: { userId: uid, remainingBalance: { $gt: 0 } } }, { $lookup: { from: Customer.collection.name, localField: 'customerId', foreignField: '_id', as: 'customer' } }, { $unwind: '$customer' }, { $match: { 'customer.userId': uid } }, { $group: { _id: '$customerId' } }, { $count: 'value' }]),
    Sale.aggregate([{ $match: { userId: uid, saleDate: period } }, { $project: { customerId: 1 } }, { $unionWith: { coll: CreditTransaction.collection.name, pipeline: [{ $match: { userId: uid, transactionDate: period } }, { $project: { customerId: 1 } }] } }, { $unionWith: { coll: Payment.collection.name, pipeline: [{ $match: { userId: uid, paymentDate: period } }, { $project: { customerId: 1 } }] } }, { $match: { customerId: { $ne: null } } }, { $group: { _id: '$customerId' } }, { $count: 'value' }]),
    Sale.aggregate([...customerWisePipeline('saleDate', period, uid, 'amount').slice(0, -2), { $count: 'value' }]),
    CreditTransaction.aggregate([...customerWisePipeline('transactionDate', period, uid, 'creditAmount').slice(0, -2), { $count: 'value' }]),
    Payment.aggregate([...customerWisePipeline('paymentDate', period, uid, 'amount').slice(0, -2), { $count: 'value' }])
  ]);

  const salesSummary = aggregateTotal(salesSummaryRows);
  const creditSummary = aggregateTotal(creditSummaryRows);
  const paymentSummary = aggregateTotal(paymentSummaryRows);
  const dailySalesMap = new Map(dailyRows.map(row => [row._id, row]));
  const dailySales = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(Date.UTC(Number(startDate.slice(0, 4)), Number(startDate.slice(5, 7)) - 1, Number(startDate.slice(8, 10)) + index)).toISOString().slice(0, 10);
    const row = dailySalesMap.get(date);
    return { date, total: row?.total || 0, count: row?.count || 0 };
  });
  const highestSalesDay = dailySales.reduce((highest, day) => day.total > (highest?.total || 0) ? day : highest, null);
  const outstandingResult = outstanding[0] || {};
  const outstandingTotals = outstandingResult.totals?.[0] || { total: 0, createdDuringPeriod: 0, overdue: 0, upcoming: 0, count: 0 };
  const detailFacet = outstandingResult.details?.[0] || { items: [], total: [], overdue: [], upcoming: [] };
  const outstandingRows = detailFacet.items || [];
  const overdueRows = outstandingRows.filter(row => row.dueDate < todayStart);
  const upcomingRows = outstandingRows.filter(row => row.dueDate >= todayStart);
  const outstandingTotal = outstandingTotals.total;
  const customerPage = outstandingResult.customers || [];
  const customerCountTotal = outstandingResult.customerCount?.[0]?.value || 0;
  const salesCustomerCountTotal = salesCustomerCount[0]?.value || 0;
  const creditCustomerCountTotal = creditCustomerCount[0]?.value || 0;
  const paymentCustomerCountTotal = paymentCustomerCount[0]?.value || 0;
  const servedCustomerCount = servedCount[0]?.value || 0;
  const totalRecords = salesSummary.count + creditSummary.count + paymentSummary.count + (detailFacet.total?.[0]?.value || 0);
  const totalPages = Math.max(1, Math.ceil(Math.max(salesSummary.count, creditSummary.count, paymentSummary.count, detailFacet.total?.[0]?.value || 0, customerCountTotal, salesCustomerCountTotal, creditCustomerCountTotal, paymentCustomerCountTotal) / limit));
  const customerSummary = rows => rows.map(row => ({ customerId: String(row._id), customerName: row.customerName, phone: row.phone || '', total: row.total, count: row.count }));

  return {
    period: { startDate, endDate, timezone },
    hasPeriodData: salesSummary.count + creditSummary.count + paymentSummary.count > 0,
    summary: {
      totalSales: salesSummary.total,
      totalCreditIssued: creditSummary.total,
      totalPaymentsCollected: paymentSummary.total,
      totalOutstandingCredit: outstandingTotal,
      outstandingCreatedDuringPeriod: outstandingTotals.createdDuringPeriod,
      transactionCount: salesSummary.count + creditSummary.count + paymentSummary.count,
      customersServed: servedCustomerCount
    },
    sales: {
      total: salesSummary.total, count: salesSummary.count,
      customerWise: customerSummary(salesCustomers),
      transactions: sales.map(row => ({ transactionId: String(row._id), saleDate: row.saleDate, customerId: row.customerId?._id || null, customerName: row.customerId?.name || 'Walk-in customer', phone: row.customerId?.phone || '', saleType: row.saleType, amount: row.amount, description: row.description, creditTransactionId: row.creditTransactionId })),
      dailyBreakdown: dailySales,
      highestSalesDay,
      averageDailySales: dayCount ? salesSummary.total / dayCount : 0
    },
    credits: {
      total: creditSummary.total, count: creditSummary.count,
      customerWise: customerSummary(creditCustomers),
      transactions: credits.map(row => ({ transactionId: String(row._id), transactionDate: row.transactionDate, customerId: String(row.customerId?._id || ''), customerName: row.customerId?.name || 'Customer', phone: row.customerId?.phone || '', creditAmount: row.creditAmount, amountPaid: row.amountPaid, remainingBalance: row.remainingBalance, dueDate: row.dueDate, trustLevel: row.customerId?.trustLevel, trustLevelAtIssuance: row.trustLevelAtIssuance, description: row.description }))
    },
    payments: {
      total: paymentSummary.total, count: paymentSummary.count,
      customerWise: customerSummary(paymentCustomers),
      transactions: payments.map(row => ({ paymentId: String(row._id), paymentDate: row.paymentDate, customerId: String(row.customerId?._id || ''), customerName: row.customerId?.name || 'Customer', phone: row.customerId?.phone || '', amount: row.amount, paymentMethod: row.paymentMethod, description: row.description, creditTransaction: row.creditTransactionId ? { transactionId: String(row.creditTransactionId._id), creditAmount: row.creditTransactionId.creditAmount, remainingBalance: row.creditTransactionId.remainingBalance, dueDate: row.creditTransactionId.dueDate } : null }))
    },
    outstanding: {
      asOf: businessToday,
      total: outstandingTotal,
      createdDuringPeriod: outstandingTotals.createdDuringPeriod,
      overdueTotal: outstandingTotals.overdue,
      upcomingTotal: outstandingTotals.upcoming,
      overdueTransactions: overdueRows.map(row => ({ transactionId: String(row.transactionId), customerName: row.customerName, phone: row.phone, remainingBalance: row.remainingBalance, dueDate: row.dueDate, trustLevel: row.trustLevel })),
      upcomingTransactions: upcomingRows.map(row => ({ transactionId: String(row.transactionId), customerName: row.customerName, phone: row.phone, remainingBalance: row.remainingBalance, dueDate: row.dueDate, trustLevel: row.trustLevel })),
      customerWise: customerPage.map(row => ({ customerId: String(row._id), customerName: row.customerName, phone: row.phone || '', trustLevel: row.trustLevel, totalOutstanding: row.totalOutstanding, overdueAmount: row.overdueAmount, upcomingAmount: row.upcomingAmount, transactionCount: row.transactionCount }))
    },
    pagination: { currentPage: page, pageSize: limit, totalRecords, totalPages, hasNextPage: page < totalPages, hasPreviousPage: page > 1 && page <= totalPages, detailCounts: { sales: salesSummary.count, credits: creditSummary.count, payments: paymentSummary.count, outstanding: detailFacet.total?.[0]?.value || 0, salesCustomers: salesCustomerCountTotal, creditCustomers: creditCustomerCountTotal, paymentCustomers: paymentCustomerCountTotal, outstandingCustomers: customerCountTotal } }
  };
}
