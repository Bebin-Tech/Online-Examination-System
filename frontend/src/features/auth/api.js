import { api, get, post } from '../../lib/api';
export const authApi = {
  login: (values) => post('/auth/login', values),
  register: (values) => post('/auth/register', values),
  me: (signal) => get('/auth/me', undefined, signal),
  forgotPassword: (values) => post('/auth/forgot-password', values),
  resetPassword: (values) => post('/auth/reset-password', values),
  changePassword: (values) => post('/auth/change-password', values),
  updateProfile: (values) => api('PATCH', '/auth/me', values),
};
