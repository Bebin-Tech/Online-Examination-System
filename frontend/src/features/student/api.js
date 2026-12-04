import { get } from '../../lib/api';
export const studentApi = {
  stats: (signal) => get('/my-stats', undefined, signal),
  exams: (params, signal) => get('/exams', params, signal),
  exam: (id, signal) => get(`/exams/${id}`, undefined, signal),
  results: (params, signal) => get('/my-results', params, signal),
};
