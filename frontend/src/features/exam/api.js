import { api, get, post } from '../../lib/api';
export const examApi = {
  start: (id) => post(`/exams/${id}/start`),
  resume: (id, signal) => get(`/attempts/${id}`, undefined, signal),
  save: (id, values) => api('PUT', `/attempts/${id}/answer`, values),
  submit: (id) => post(`/attempts/${id}/submit`),
  result: (id, signal) => get(`/attempts/${id}/result`, undefined, signal),
};
