import { api } from '../../../shared/services/api.js';

const data = request => request.then(response => response.data);

export const creditsApi = {
  list: params => data(api.get('/credits', { params })),
  history: params => api.get('/credit-transactions', { params }),
  issue: payload => data(api.post('/credits', payload)),
  ledger: params => api.get('/transactions', { params })
};
