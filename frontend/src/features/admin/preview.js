import axios from 'axios';
import { client } from '../../api/client';
import { useSession } from '../../store/session';
import { previewExams, previewResults, previewResult } from '../student/preview';

export function adminFixtures() {
  const exams = previewExams().map((exam, index) => ({
    ...exam,
    status: index === 4 ? 'draft' : 'published',
    is_active: true,
  }));
  const students = ['Maya Raman', 'Arjun Shah', 'Leah Thomas'].map((name, i) => ({
    id: 999 + i,
    name,
    email: `student${i + 1}@example.test`,
    is_active: i !== 2,
    created_at: '2026-08-01T09:00:00Z',
  }));
  const results = previewResults().map((item, i) => ({
    ...item,
    student_id: students[i % 3].id,
    student_name: students[i % 3].name,
    student_email: students[i % 3].email,
  }));
  const questions = exams.flatMap((exam) =>
    previewResult(100 + exam.id).review.map((question, i) => ({
      ...question,
      id: (exam.id - 1) * 8 + i + 1,
      exam_id: exam.id,
      exam_title: exam.title,
      position: i + 1,
      is_active: true,
      marks_override: null,
      negative_marks_override: null,
      options: question.options.map((option) => ({
        ...option,
        is_correct: option.id === question.correct_option_id,
      })),
    })),
  );
  const audit = exams.map((exam, i) => ({
    id: i + 1,
    action: i % 2 ? 'exam.updated' : 'exam.created',
    actor_id: 900,
    entity_type: 'exam',
    entity_id: exam.id,
    request_id: `sample-request-${i + 1}`,
    created_at: new Date(Date.now() - i * 3600000).toISOString(),
    metadata: { title: exam.title, status: exam.status },
  }));
  return { exams, students, results, questions, audit };
}
export function installAdminPreview() {
  if (!import.meta.env.DEV || import.meta.env.VITE_ADMIN_PREVIEW !== 'true') return;
  const fixtures = adminFixtures();
  const fail = (config, status, message) => {
    throw new axios.AxiosError(message, 'ERR_BAD_REQUEST', config, undefined, {
      status,
      data: { message },
      headers: {},
    });
  };
  client.defaults.adapter = async (config) => {
    const path = config.url.split('?')[0];
    const params = config.params || {};
    const wrap = (data) => ({
      data: { success: true, data, message: 'Sample administrator workspace.', errors: null },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    if ((config.method || 'get').toLowerCase() !== 'get')
      return fail(config, 409, 'This sample workspace is read-only. Changes are not saved.');
    if (path === '/auth/me') return wrap({ user: useSession.getState().session.user });
    const matches = (items) =>
      items.filter(
        (item) =>
          (!params.exam_id || String(item.exam_id) === String(params.exam_id)) &&
          (!params.student_id || String(item.student_id) === String(params.student_id)) &&
          (!params.actor_id || String(item.actor_id) === String(params.actor_id)) &&
          (!params.status || item.status === params.status) &&
          (!params.is_active || item.is_active === (params.is_active === 'true')) &&
          (!params.passed || item.passed === (params.passed === 'true')) &&
          (!params.subject || item.subject === params.subject) &&
          (!params.difficulty || item.difficulty === params.difficulty) &&
          (!params.date_from || item.submitted_at?.slice(0, 10) >= params.date_from) &&
          (!params.date_to || item.submitted_at?.slice(0, 10) <= params.date_to) &&
          (!params.search ||
            [
              item.name,
              item.email,
              item.title,
              item.prompt,
              item.student_name,
              item.exam_title,
            ].some((value) => value?.toLowerCase().includes(params.search.toLowerCase()))),
      );
    if (path === '/admin/stats') {
      const results = matches(fixtures.results);
      const passed = results.filter((item) => item.passed).length;
      return wrap({
        completed_attempts: results.length,
        passed_attempts: passed,
        failed_attempts: results.length - passed,
        participating_students: new Set(results.map((item) => item.student_id)).size,
        average_score: results.length ? '5.75' : null,
        average_percentage: results.length ? '71.88' : null,
        pass_rate: results.length ? '100.00' : null,
        expirations_pending: false,
        server_now: new Date().toISOString(),
        attempts_per_exam: fixtures.exams
          .filter((exam) => results.some((item) => item.exam_id === exam.id))
          .map((exam) => ({
            exam_id: exam.id,
            exam_title: exam.title,
            attempts: 1,
            average_percentage: '71.88',
            passed_attempts: 1,
            pass_rate: '100.00',
          })),
        top_performers: fixtures.students
          .filter((student) => results.some((item) => item.student_id === student.id))
          .map((student) => ({
            student_id: student.id,
            student_name: student.name,
            attempts: results.filter((item) => item.student_id === student.id).length,
            average_percentage: '71.88',
            best_percentage: '71.88',
          })),
      });
    }
    const directory = {
      '/admin/exams': fixtures.exams,
      '/admin/questions': fixtures.questions,
      '/admin/results': fixtures.results,
      '/admin/students': fixtures.students,
      '/admin/audit-logs': fixtures.audit,
    };
    if (directory[path]) {
      let items = matches(directory[path]);
      if (params.sort)
        items = [...items].sort(
          (a, b) =>
            String(a[params.sort]).localeCompare(String(b[params.sort]), undefined, {
              numeric: true,
            }) * (params.direction === 'desc' ? -1 : 1),
        );
      const page = Number(params.page) || 1;
      const size = Number(params.per_page) || 20;
      return wrap({
        items: items.slice((page - 1) * size, page * size),
        pagination: {
          page,
          per_page: size,
          total: items.length,
          total_pages: Math.ceil(items.length / size),
        },
        expirations_pending: false,
      });
    }
    const detail = path.match(/^\/admin\/(exams|questions|results)\/(\d+)$/);
    if (detail) {
      const [, kind, id] = detail;
      const item = fixtures[kind].find((value) => value.id === Number(id));
      if (!item) return fail(config, 404, 'This sample record was not found.');
      if (kind === 'results')
        return wrap({
          ...previewResult(id),
          student: fixtures.students.find((value) => value.id === item.student_id),
          integrity_events: [
            { event_type: 'tab_hidden', count: 2 },
            { event_type: 'fullscreen_exit', count: 1 },
          ],
        });
      return wrap({ [kind === 'exams' ? 'exam' : 'question']: item });
    }
    return fail(config, 404, 'This action is outside the read-only administrator preview.');
  };
  useSession.setState({
    session: {
      access_token: 'development-admin-preview-only',
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      user: {
        id: 900,
        name: 'Alex Morgan',
        email: 'admin@example.test',
        role: 'admin',
        created_at: '2026-08-01T09:00:00Z',
      },
    },
    ready: true,
    notice: '',
  });
}
