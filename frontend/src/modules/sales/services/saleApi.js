import { api } from '../../../shared/services/api.js';

const data = request => request.then(response => response.data);

export const salesApi = {
  list: params => data(api.get('/sales', { params })),
  create: payload => data(api.post('/sales', payload)),
  analytics: () => data(api.get('/sales/analytics'))
};
