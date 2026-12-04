import axios from 'axios';
import { client } from '../../api/client';
import { previewResult } from '../student/preview';

function failure(config, status, message) {
  return new axios.AxiosError(message, 'ERR_BAD_REQUEST', config, undefined, {
    status,
    data: { message },
    headers: {},
  });
}
export function installExamPreview() {
  if (!import.meta.env.DEV || import.meta.env.VITE_EXAM_PREVIEW !== 'true')
    throw new Error('Exam preview is development-only.');
  const fallback = client.defaults.adapter;
  if (typeof fallback !== 'function')
    throw new Error('Install the isolated student preview first.');
  const params = new URLSearchParams(window.location.search);
  let scenario = params.get('exam_case') || 'standard';
  let run = (params.get('run') || '1').slice(0, 40);
  let key = `commerce.exam-preview.v1:${scenario}:${run}`;
  let saved;
  try {
    if (window.location.pathname.endsWith('/result') && !params.has('exam_case'))
      key = sessionStorage.getItem('commerce.exam-preview.current') || key;
    saved = JSON.parse(sessionStorage.getItem(key));
  } catch {
    /* Memory-only when storage is restricted. */
  }
  const sample = previewResult(102);
  const duration = scenario === 'timeout' ? 12000 : scenario === 'expired' ? 0 : 30 * 60000;
  let state =
    saved?.id === 202
      ? saved
      : {
          id: 202,
          status: 'in_progress',
          answer_revision: 0,
          started_at: new Date().toISOString(),
          deadline_at: new Date(Date.now() + duration).toISOString(),
          scenario,
          questions: sample.review.map((question, index) => ({
            id: question.question_id,
            subject: question.subject,
            difficulty: question.difficulty,
            prompt: question.prompt,
            marks: '1.00',
            negative_marks: '0.25',
            selected_option_id: index < 2 ? question.question_id * 10 + 1 : null,
            marked_for_review: index === 2,
            options: question.options.map((option, position) => ({
              id: question.question_id * 10 + position + 1,
              text: option.text,
            })),
          })),
          counts: {},
          accepted: [],
          saveFailed: false,
          submitFailed: false,
          lastPayload: null,
        };
  scenario = state.scenario;
  function persist() {
    try {
      sessionStorage.setItem(key, JSON.stringify(state));
      sessionStorage.setItem('commerce.exam-preview.current', key);
    } catch {
      /* Preview remains usable in memory. */
    }
  }
  function timing() {
    return {
      status: state.status,
      answer_revision: state.answer_revision,
      started_at: state.started_at,
      deadline_at: state.deadline_at,
      server_now: new Date().toISOString(),
      submitted_at: state.submitted_at || null,
      answer_grace_seconds: 2,
    };
  }
  function safe() {
    return {
      ...timing(),
      id: 202,
      attempt_number: 2,
      exam: {
        id: 2,
        title: 'Markets & opportunity',
        duration_minutes: 30,
        pass_percentage: '40.00',
      },
      max_score: '8.00',
      questions: structuredClone(state.questions),
    };
  }
  function grade() {
    const review = state.questions.map((question, index) => {
      const correct = question.id * 10 + 1;
      const selected = question.selected_option_id;
      const answerState =
        selected == null ? 'unanswered' : selected === correct ? 'correct' : 'wrong';
      return {
        ...question,
        question_id: question.id,
        correct_option_id: correct,
        state: answerState,
        awarded_marks:
          answerState === 'correct' ? '1.00' : answerState === 'wrong' ? '-0.25' : '0.00',
        explanation: sample.review[index].explanation,
      };
    });
    const raw = review.reduce((sum, row) => sum + Number(row.awarded_marks), 0);
    const score = Math.max(0, raw);
    const percentage = Number(((score / 8) * 100).toFixed(2));
    const correct = review.filter((row) => row.state === 'correct').length;
    const wrong = review.filter((row) => row.state === 'wrong').length;
    const unanswered = 8 - correct - wrong;
    return {
      ...timing(),
      id: 202,
      attempt_number: 2,
      exam: safe().exam,
      score: score.toFixed(2),
      raw_score: raw.toFixed(2),
      max_score: '8.00',
      percentage: percentage.toFixed(2),
      passed: percentage >= 40,
      correct,
      wrong,
      unanswered,
      subjects: [
        {
          subject: 'Economics',
          score: raw.toFixed(2),
          max_score: '8.00',
          percentage: percentage.toFixed(2),
          correct,
          wrong,
          unanswered,
        },
      ],
      review,
    };
  }
  function finish() {
    if (state.status === 'in_progress') {
      state.status = Date.now() >= Date.parse(state.deadline_at) ? 'expired' : 'submitted';
      state.submitted_at = new Date().toISOString();
      persist();
    }
  }
  function response(config, data) {
    return {
      data: { success: true, data, message: 'Sample examination response.', errors: null },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    };
  }
  persist();
  client.defaults.adapter = async (config) => {
    const method = (config.method || 'get').toLowerCase();
    const path = config.url;
    if (method === 'get' && path === '/exams/2' && state.status !== 'in_progress') {
      const value = await fallback(config);
      value.data.data.exam = {
        ...value.data.data.exam,
        availability: 'available',
        active_attempt_id: null,
        can_resume: false,
        can_start: true,
        attempts_remaining: 1,
        attempts_used: 2,
      };
      return value;
    }
    if (!/^\/attempts\/202(?:\/|$)/.test(path)) return fallback(config);
    let body = config.data || {};
    if (typeof body === 'string') body = JSON.parse(body);
    if (method === 'get' && path === '/attempts/202') {
      if (Date.now() > Date.parse(state.deadline_at) + 2000) finish();
      return response(config, { attempt: safe() });
    }
    if (method === 'get' && path === '/attempts/202/integrity')
      return response(config, { counts: { ...state.counts } });
    if (method === 'post' && path === '/attempts/202/events') {
      for (const event of body.events || []) {
        if (!state.accepted.includes(event.client_event_id)) {
          state.accepted.push(event.client_event_id);
          state.counts[event.event_type] = (state.counts[event.event_type] || 0) + 1;
        }
      }
      persist();
      if (scenario === 'slow-activity') await new Promise((resolve) => setTimeout(resolve, 5000));
      return response(config, {
        counts: { ...state.counts },
        accepted_event_ids: (body.events || []).map((row) => row.client_event_id),
      });
    }
    if (method === 'put' && path === '/attempts/202/answer') {
      if (state.status !== 'in_progress' || Date.now() > Date.parse(state.deadline_at) + 2000)
        throw failure(config, 409, 'The sample answer deadline has passed.');
      if (scenario === 'save-error' && !state.saveFailed) {
        state.saveFailed = true;
        persist();
        throw failure(config, 503, 'Sample save failed once. Keep this tab open and retry.');
      }
      if (scenario === 'conflict' && !state.saveFailed) {
        state.saveFailed = true;
        state.answer_revision += 1;
        persist();
        throw failure(config, 409, 'Another sample tab saved a different answer revision.');
      }
      const payload = JSON.stringify(body);
      if (body.revision === state.answer_revision && payload === state.lastPayload)
        return response(config, timing());
      if (body.revision !== state.answer_revision + 1)
        throw failure(config, 409, 'The sample answer revision is out of date.');
      for (const answer of body.answers || []) {
        const question = state.questions.find((row) => row.id === answer.question_id);
        if (
          !question ||
          (answer.selected_option_id !== null &&
            !question.options.some((option) => option.id === answer.selected_option_id))
        )
          throw failure(config, 422, 'Invalid sample answer.');
        question.selected_option_id = answer.selected_option_id;
        question.marked_for_review = answer.marked_for_review;
      }
      state.answer_revision = body.revision;
      state.lastPayload = payload;
      persist();
      return response(config, timing());
    }
    if (method === 'post' && path === '/attempts/202/submit') {
      if (scenario === 'submit-error' && !state.submitFailed) {
        state.submitFailed = true;
        persist();
        throw failure(config, 503, 'Sample submission failed once. Retry to receive your result.');
      }
      finish();
      return response(config, grade());
    }
    if (method === 'get' && path === '/attempts/202/result') {
      if (state.status === 'in_progress')
        throw failure(config, 409, 'Submit the sample examination before reviewing answers.');
      return response(config, grade());
    }
    throw failure(config, 404, 'This request is outside the sample examination.');
  };
}
