import axios from 'axios';
import { client } from '../../api/client';
import { useSession } from '../../store/session';

const names = [
  'Accountancy foundations',
  'Markets & opportunity',
  'Business organisation',
  'Taxation essentials',
  'Audit principles',
  'Banking fundamentals',
];
const subjects = [
  'Accountancy',
  'Economics',
  'Business Studies',
  'Taxation',
  'Auditing',
  'Banking',
];
const now = () => new Date().toISOString();
const relative = (hours) => new Date(Date.now() + hours * 3600000).toISOString();
export const previewUser = {
  id: 999,
  name: 'Maya Raman',
  email: 'maya@example.test',
  role: 'student',
  created_at: '2026-08-01T09:00:00Z',
};
export function previewExams() {
  return names.map((title, index) => ({
    id: index + 1,
    title,
    subjects: [subjects[index]],
    description: `Build a clearer understanding of ${subjects[index].toLowerCase()} with a focused exam.`,
    instructions:
      'Read every question carefully. Select one answer per question. Review your choices before submitting.',
    duration_minutes: 30,
    pass_percentage: '40.00',
    marks_per_question: '1.00',
    negative_marking_enabled: true,
    negative_marks: '0.25',
    question_count: 8,
    max_score: '8.00',
    attempt_limit: 3,
    attempts_remaining: index === 3 ? 0 : 2,
    attempts_used: 1,
    shuffle_questions: true,
    shuffle_options: true,
    starts_at: index === 4 ? relative(28) : relative(-48),
    ends_at: relative(168),
    availability:
      index === 1
        ? 'in_progress'
        : index === 4
          ? 'upcoming'
          : index === 3
            ? 'exhausted'
            : 'available',
    active_attempt_id: index === 1 ? 202 : null,
    can_start: ![1, 3, 4].includes(index),
    can_resume: index === 1,
  }));
}
export function previewResults() {
  return names.map((exam_title, index) => ({
    id: 101 + index,
    exam_id: index + 1,
    exam_title,
    attempt_number: 1,
    status: 'submitted',
    started_at: relative(-24 * (index + 1) - 0.4),
    submitted_at: relative(-24 * (index + 1)),
    deadline_at: relative(-24 * (index + 1) + 0.1),
    score: '5.75',
    max_score: '8.00',
    percentage: '71.88',
    passed: true,
  }));
}
export function previewResult(id) {
  const index = Math.max(0, Number(id) - 101) % 6;
  const exam = previewExams()[index];
  const summary = previewResults()[index];
  return {
    ...summary,
    id: Number(id),
    exam: { id: exam.id, title: exam.title, pass_percentage: exam.pass_percentage },
    raw_score: '5.75',
    correct: 6,
    wrong: 1,
    unanswered: 1,
    server_now: now(),
    subjects: [
      {
        subject: subjects[index],
        score: '5.75',
        max_score: '8.00',
        percentage: '71.88',
        correct: 6,
        wrong: 1,
        unanswered: 1,
      },
    ],
    review: Array.from({ length: 8 }, (_, position) => ({
      question_id: position + 1,
      prompt:
        position === 0
          ? 'Which statement best describes an asset?'
          : `Choose the most accurate statement about ${subjects[index].toLowerCase()} principle ${position + 1}.`,
      subject: subjects[index],
      difficulty: position % 2 ? 'medium' : 'easy',
      state: position === 6 ? 'wrong' : position === 7 ? 'unanswered' : 'correct',
      awarded_marks: position === 6 ? '-0.25' : position === 7 ? '0.00' : '1.00',
      selected_option_id: position === 6 ? 2 : position === 7 ? null : 1,
      correct_option_id: 1,
      explanation:
        'Apply the underlying principle to the information given. The first statement expresses the relevant concept.',
      options: [
        {
          id: 1,
          text:
            position === 0
              ? 'A controlled economic resource with expected future benefits.'
              : 'The statement that correctly applies the relevant principle.',
        },
        { id: 2, text: 'An obligation owed to another party.' },
        { id: 3, text: 'A claim that disregards the information provided.' },
        { id: 4, text: 'None of the stated principles apply.' },
      ],
    })),
  };
}
function envelope(data, config) {
  return {
    data: { success: true, data, message: 'Sample preview data.', errors: null },
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  };
}
export function installStudentPreview() {
  if (!import.meta.env.DEV || import.meta.env.VITE_STUDENT_PREVIEW !== 'true')
    throw new Error('Student preview is development-only.');
  // Adapter interception prevents every Axios request from reaching a real service.
  client.defaults.adapter = async (config) => {
    const path = config.url;
    const method = (config.method || 'get').toLowerCase();
    if (method !== 'get')
      throw new axios.AxiosError(
        'Preview changes are not saved. Use your real workspace to make changes.',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          status: 409,
          data: {
            message: 'Preview changes are not saved. Use your real workspace to make changes.',
          },
          headers: {},
        },
      );
    if (path === '/auth/me') return envelope({ user: previewUser }, config);
    const mode = new URLSearchParams(window.location.search).get('demo');
    if (mode === 'error')
      throw new axios.AxiosError(
        'This is a sample connection error. Try again after removing demo=error from the address.',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          status: 500,
          data: {
            message:
              'Sample connection error. Remove demo=error from the address to restore the preview.',
          },
          headers: {},
        },
      );
    if (path === '/my-stats')
      return envelope(
        mode === 'empty'
          ? {
              completed_attempts: 0,
              passed_attempts: 0,
              average_percentage: null,
              best_percentage: null,
              pass_rate: null,
            }
          : {
              completed_attempts: 6,
              passed_attempts: 6,
              average_percentage: '71.88',
              best_percentage: '71.88',
              pass_rate: '100.00',
            },
        config,
      );
    const params = config.params || {};
    if (path === '/leaderboard')
      return envelope(
        {
          items: [],
          pagination: { page: 1, per_page: 20, total: 0, total_pages: 0 },
          opted_in: false,
          your_rank: null,
        },
        config,
      );
    if (path === '/exams' || path === '/my-results') {
      let items = mode === 'empty' ? [] : path === '/exams' ? previewExams() : previewResults();
      if (params.availability)
        items = items.filter((item) => item.availability === params.availability);
      if (params.search)
        items = items.filter((item) =>
          item.title.toLowerCase().includes(params.search.toLowerCase()),
        );
      if (params.subject)
        items = items.filter(
          (item) => subjects[item.exam_id ? item.exam_id - 1 : item.id - 1] === params.subject,
        );
      if (params.passed) items = items.filter((item) => item.passed === (params.passed === 'true'));
      const page = Number(params.page) || 1;
      const size = Number(params.per_page) || 20;
      const total = items.length;
      return envelope(
        {
          items: items.slice((page - 1) * size, page * size),
          pagination: { page, per_page: size, total, total_pages: Math.ceil(total / size) },
          server_now: now(),
          expirations_pending: false,
        },
        config,
      );
    }
    if (/^\/exams\/\d+$/.test(path)) {
      const exam = previewExams().find((item) => item.id === Number(path.split('/').pop()));
      if (exam) return envelope({ exam, server_now: now() }, config);
    }
    if (/^\/attempts\/\d+\/result$/.test(path))
      return envelope(previewResult(path.split('/')[2]), config);
    throw new axios.AxiosError(
      'This page is outside the student preview.',
      'ERR_BAD_REQUEST',
      config,
      undefined,
      { status: 404, data: { message: 'This page is outside the student preview.' }, headers: {} },
    );
  };
  useSession.setState({
    session: {
      access_token: 'development-preview-only',
      expires_at: relative(24),
      user: previewUser,
    },
    ready: true,
    notice: '',
  });
}
