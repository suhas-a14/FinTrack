import { api } from '../../../shared/services/api.js';

const data = request => request.then(response => response.data);

export const paymentsApi = {
  list: params => data(api.get('/payments', { params })),
  record: payload => data(api.post('/payments', payload))
};
