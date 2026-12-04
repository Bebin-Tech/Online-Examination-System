import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { client } from '../api/client';
import { installExamPreview } from '../features/exam/preview';

vi.mock('../api/client', () => ({ client: { defaults: {} } }));
beforeEach(() => {
  sessionStorage.clear();
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_EXAM_PREVIEW', 'true');
  window.history.replaceState({}, '', '/attempts/202?run=test');
  client.defaults.adapter = vi.fn(async () => ({
    data: { success: true, data: { items: [] } },
    status: 200,
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  client.defaults.adapter = undefined;
  window.history.replaceState({}, '', '/');
});
it('refuses to install the examination simulator in production', () => {
  vi.stubEnv('DEV', false);
  expect(() => installExamPreview()).toThrow('development-only');
});
it('returns only safe question fields before submission and rejects early result access', async () => {
  installExamPreview();
  const adapter = client.defaults.adapter;
  const response = await adapter({ method: 'get', url: '/attempts/202' });
  const question = response.data.data.attempt.questions[0];
  expect(question).not.toHaveProperty('correct_option_id');
  expect(question).not.toHaveProperty('explanation');
  await expect(adapter({ method: 'get', url: '/attempts/202/result' })).rejects.toMatchObject({
    response: { status: 409 },
  });
});
it('persists acknowledged answers, supports revision replay, and grades negative marking locally', async () => {
  installExamPreview();
  const adapter = client.defaults.adapter;
  const payload = {
    revision: 1,
    answers: [{ question_id: 3, selected_option_id: 32, marked_for_review: true }],
  };
  await adapter({ method: 'put', url: '/attempts/202/answer', data: JSON.stringify(payload) });
  const replay = await adapter({
    method: 'put',
    url: '/attempts/202/answer',
    data: JSON.stringify(payload),
  });
  expect(replay.data.data.answer_revision).toBe(1);
  installExamPreview();
  const resumed = await client.defaults.adapter({ method: 'get', url: '/attempts/202' });
  expect(resumed.data.data.attempt.questions[2]).toMatchObject({
    selected_option_id: 32,
    marked_for_review: true,
  });
  const result = await client.defaults.adapter({ method: 'post', url: '/attempts/202/submit' });
  expect(result.data.data).toMatchObject({
    correct: 2,
    wrong: 1,
    unanswered: 5,
    score: '1.75',
    percentage: '21.88',
    passed: false,
  });
  const again = await client.defaults.adapter({ method: 'post', url: '/attempts/202/submit' });
  expect(again.data.data.score).toBe('1.75');
  expect(again.data.data.submitted_at).toBe(result.data.data.submitted_at);
});
it('allows only the scoped sample attempt mutations and keeps other writes on the isolated adapter', async () => {
  const fallback = client.defaults.adapter;
  installExamPreview();
  await client.defaults.adapter({ method: 'post', url: '/admin/exams', data: {} });
  expect(fallback).toHaveBeenCalledWith({ method: 'post', url: '/admin/exams', data: {} });
  await expect(
    client.defaults.adapter({ method: 'delete', url: '/attempts/202' }),
  ).rejects.toMatchObject({ response: { status: 404 } });
});
