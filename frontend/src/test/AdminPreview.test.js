import { afterEach, expect, it, vi } from 'vitest';
import { client } from '../api/client';
import { installAdminPreview } from '../features/admin/preview';
import { useSession } from '../store/session';

vi.mock('../api/client', () => ({ client: { defaults: {} } }));
afterEach(() => {
  vi.unstubAllEnvs();
  client.defaults.adapter = undefined;
  useSession.getState().clear();
});
it('does not install sample administrator authentication in production', () => {
  vi.stubEnv('DEV', false);
  vi.stubEnv('VITE_ADMIN_PREVIEW', 'true');
  installAdminPreview();
  expect(client.defaults.adapter).toBeUndefined();
});
it('requires the explicit administrator preview flag', () => {
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_ADMIN_PREVIEW', 'false');
  installAdminPreview();
  expect(client.defaults.adapter).toBeUndefined();
});
it('isolates sample reads, honors filters, and blocks all writes without network fallback', async () => {
  vi.stubEnv('DEV', true);
  vi.stubEnv('VITE_ADMIN_PREVIEW', 'true');
  installAdminPreview();
  const adapter = client.defaults.adapter;
  const response = await adapter({
    method: 'get',
    url: '/admin/questions',
    params: { exam_id: 2, per_page: 2 },
  });
  expect(response.data.data.pagination.total).toBe(8);
  expect(response.data.data.items).toHaveLength(2);
  expect(response.data.data.items.every((item) => item.exam_id === 2)).toBe(true);
  await expect(adapter({ method: 'put', url: '/admin/exams/1' })).rejects.toMatchObject({
    response: { status: 409 },
  });
  await expect(adapter({ method: 'get', url: '/unsupported' })).rejects.toMatchObject({
    response: { status: 404 },
  });
  expect(useSession.getState().session.user.role).toBe('admin');
  expect(sessionStorage.getItem('commerce.session.v1')).toBeNull();
});
