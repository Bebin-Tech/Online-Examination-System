import axios from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, client, get, post } from '../api/client';

const originalAdapter = client.defaults.adapter;
const response = (config) => ({
  config,
  status: 200,
  statusText: 'OK',
  headers: {},
  data: { success: true, data: { ready: true } },
});
function failure(config, code = 'ECONNABORTED', status, retryAfter) {
  const result = status
    ? {
        config,
        status,
        headers: { 'retry-after': retryAfter },
        data: { message: 'Unavailable.' },
      }
    : undefined;
  return new axios.AxiosError('Transient failure', code, config, undefined, result);
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  client.defaults.adapter = originalAdapter;
  vi.useRealTimers();
});

it('allows a slower read and retries one timeout without changing request inputs', async () => {
  const adapter = vi
    .fn()
    .mockImplementationOnce((config) => Promise.reject(failure(config)))
    .mockImplementationOnce(async (config) => response(config));
  client.defaults.adapter = adapter;
  const result = get('/exams/1', { subject: 'Accountancy' });
  await vi.advanceTimersByTimeAsync(500);
  await expect(result).resolves.toEqual({ ready: true });
  expect(adapter).toHaveBeenCalledTimes(2);
  expect(adapter.mock.calls[1][0]).toMatchObject({
    url: '/exams/1',
    method: 'get',
    timeout: 45000,
    params: { subject: 'Accountancy' },
  });
});

it('bounds a persistent read failure to two requests', async () => {
  const adapter = vi.fn(async (config) => {
    throw failure(config, 'ERR_NETWORK');
  });
  client.defaults.adapter = adapter;
  const result = get('/exams/1');
  const rejected = expect(result).rejects.toMatchObject({ code: 'ERR_NETWORK' });
  await vi.advanceTimersByTimeAsync(500);
  await rejected;
  expect(adapter).toHaveBeenCalledTimes(2);
});

it.each(['POST', 'PUT', 'DELETE'])('never replays an uncertain %s request', async (method) => {
  const adapter = vi.fn(async (config) => {
    throw failure(config);
  });
  client.defaults.adapter = adapter;
  await expect(api(method, '/attempts/1/submit', {})).rejects.toMatchObject({
    code: 'ECONNABORTED',
  });
  await vi.advanceTimersByTimeAsync(1000);
  expect(adapter).toHaveBeenCalledTimes(1);
  expect(adapter.mock.calls[0][0].timeout).toBe(15000);
});

it.each([401, 403, 404, 422, 429])('does not retry HTTP %s', async (status) => {
  const adapter = vi.fn(async (config) => {
    throw failure(config, 'ERR_BAD_REQUEST', status);
  });
  client.defaults.adapter = adapter;
  await expect(get('/exams/1')).rejects.toMatchObject({ status });
  await vi.advanceTimersByTimeAsync(1000);
  expect(adapter).toHaveBeenCalledTimes(1);
});

it('cancels a pending recovery when its page is left', async () => {
  const controller = new AbortController();
  const adapter = vi.fn(async (config) => {
    throw failure(config);
  });
  client.defaults.adapter = adapter;
  const result = get('/exams/1', undefined, controller.signal);
  const rejected = expect(result).rejects.toMatchObject({ code: 'ERR_CANCELED' });
  await vi.advanceTimersByTimeAsync(1);
  controller.abort();
  await vi.advanceTimersByTimeAsync(1000);
  await rejected;
  expect(adapter).toHaveBeenCalledTimes(1);
});

it('honors a short Retry-After and leaves a long delay to explicit retry', async () => {
  const adapter = vi
    .fn()
    .mockImplementationOnce(async (config) => {
      throw failure(config, 'ERR_BAD_RESPONSE', 503, '2');
    })
    .mockImplementationOnce(async (config) => response(config));
  client.defaults.adapter = adapter;
  const result = get('/exams/1');
  await vi.advanceTimersByTimeAsync(1999);
  expect(adapter).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await expect(result).resolves.toEqual({ ready: true });
  adapter.mockImplementation(async (config) => {
    throw failure(config, 'ERR_BAD_RESPONSE', 503, '30');
  });
  await expect(get('/exams/1')).rejects.toMatchObject({ status: 503 });
  expect(adapter).toHaveBeenCalledTimes(3);
});

it('preserves explicit request timeout overrides', async () => {
  const adapter = vi.fn(async (config) => response(config));
  client.defaults.adapter = adapter;
  await api('GET', '/exams/1', undefined, { timeout: 3000 });
  await post('/attempts/1/events', {});
  expect(adapter.mock.calls[0][0].timeout).toBe(3000);
  expect(adapter.mock.calls[1][0].timeout).toBe(15000);
});
