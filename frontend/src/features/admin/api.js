import { api, get, post, client } from '../../lib/api';
export const adminApi = {
  stats: (params, signal) => get('/admin/stats', params, signal),
  exams: (params, signal) => get('/admin/exams', params, signal),
  createExam: (values) => post('/admin/exams', values),
  updateExam: (id, values) => api('PUT', `/admin/exams/${id}`, values),
  questions: (params, signal) => get('/admin/questions', params, signal),
  createQuestion: (values) => post('/admin/questions', values),
  updateQuestion: (id, values) => api('PUT', `/admin/questions/${id}`, values),
  results: (params, signal) => get('/admin/results', params, signal),
  students: (params, signal) => get('/admin/students', params, signal),
  audit: (params, signal) => get('/admin/audit-logs', params, signal),
  importCsv: (formData) =>
    client.post('/admin/questions/import-csv', formData, {
      headers: { 'Content-Type': undefined },
    }),
};
