import { api } from '../../../shared/services/api.js';
const data=p=>p.then(r=>r.data);
export const register = payload => data(api.post('/auth/register', payload));
export const login = payload => data(api.post('/auth/login', payload));
export const profile = () => data(api.get('/auth/me'));
export const logout = () => data(api.post('/auth/logout'));
