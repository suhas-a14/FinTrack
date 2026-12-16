import { api } from '../../../shared/services/api.js';

const data = request => request.then(response => response.data);

export const dashboardApi = {
  get: () => data(api.get('/dashboard')),
  summary: () => data(api.get('/dashboard/summary')),
  salesTrends: days => data(api.get('/dashboard/sales-trends', { params: { days } })),
  paymentPriorities: () => data(api.get('/dashboard/payment-priorities')),
  analytics: () => data(api.get('/analytics'))
};
