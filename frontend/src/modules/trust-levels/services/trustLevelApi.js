import { api } from '../../../shared/services/api.js';
const data=p=>p.then(r=>r.data);
export const trustLevelApi={list:()=>data(api.get('/trust-levels')),monitoring:()=>data(api.get('/trust-levels/monitoring')),history:id=>data(api.get(`/trust-levels/customers/${id}/history`)),updateCustomer:(id,trustLevel)=>data(api.patch(`/trust-levels/customers/${id}`,{trustLevel})),setLimit:(id,creditLimit)=>data(api.patch(`/trust-levels/customers/${id}/credit-limit`,{creditLimit}))};
