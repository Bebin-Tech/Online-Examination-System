import { beforeEach, expect, it, vi } from 'vitest';
import { api, get, post } from '../api/client';
import { authApi } from '../features/auth/api';
import { examApi } from '../features/exam/api';
import { adminApi } from '../features/admin/api';

vi.mock('../api/client', () => ({
  api: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  client: { post: vi.fn() },
}));
beforeEach(() => vi.clearAllMocks());
it('preserves existing profile and examination mutation contracts', () => {
  authApi.updateProfile({ name: 'Test Student' });
  expect(api).toHaveBeenCalledWith('PATCH', '/auth/me', { name: 'Test Student' });
  examApi.save(3, { revision: 2, answers: [] });
  expect(api).toHaveBeenCalledWith('PUT', '/attempts/3/answer', { revision: 2, answers: [] });
  examApi.submit(3);
  expect(post).toHaveBeenCalledWith('/attempts/3/submit');
});
it('forwards filtering and cancellation to the existing Admin API', () => {
  const controller = new AbortController();
  adminApi.audit({ page: 2 }, controller.signal);
  expect(get).toHaveBeenCalledWith('/admin/audit-logs', { page: 2 }, controller.signal);
});
