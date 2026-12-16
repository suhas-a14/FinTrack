import { api } from '../../../shared/services/api.js';

export const reportApi = {
  customRange: (startDate, endDate, page = 1) => api.get('/reports/custom-range', { params: { startDate, endDate, page, limit: 20 } }).then(response => response.data)
};
