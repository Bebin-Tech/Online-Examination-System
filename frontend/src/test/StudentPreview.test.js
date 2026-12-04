import { afterEach, expect, it, vi } from 'vitest';
import { client } from '../api/client';
import { installStudentPreview } from '../features/student/preview';
import { useSession } from '../store/session';

vi.mock('../api/client', () => ({ client: { defaults: {} } }));
afterEach(() => {
  vi.unstubAllEnvs();
  client.defaults.adapter = undefined;
  useSession.getState().clear();
});
it('refuses to install sample authentication outside development', () => {
  vi.stubEnv('DEV', false);
  vi.stubEnv('VITE_STUDENT_PREVIEW', 'true');
  expect(() => installStudentPreview()).toThrow('development-only');
  expect(client.defaults.adapter).toBeUndefined();
});
it('intercepts reads and rejects writes or unsupported routes without network fallback', async () => {
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_STUDENT_PREVIEW', 'true');
  useSession.getState().clear();
  installStudentPreview();
  const adapter = client.defaults.adapter;
  const result = await adapter({ method: 'get', url: '/exams', params: {} });
  expect(result.data.data.items.length).toBeGreaterThan(0);
  await expect(adapter({ method: 'post', url: '/exams/1/start' })).rejects.toMatchObject({
    response: { status: 409 },
  });
  await expect(adapter({ method: 'get', url: '/admin/students' })).rejects.toMatchObject({
    response: { status: 404 },
  });
  expect(sessionStorage.getItem('commerce.session.v1')).toBeNull();
});
