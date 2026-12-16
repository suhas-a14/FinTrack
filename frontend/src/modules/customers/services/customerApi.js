import { api } from '../../../shared/services/api.js';
const data=p=>p.then(r=>r.data);
export const customersApi={list:params=>data(api.get('/customers',{params})),create:payload=>data(api.post('/customers',payload)),update:(id,payload)=>data(api.patch(`/customers/${id}`,payload)),remove:id=>data(api.delete(`/customers/${id}`)),ledger:id=>data(api.get(`/customers/${id}/ledger`))};
