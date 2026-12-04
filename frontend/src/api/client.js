import axios from 'axios';
import { useSession } from '../store/session';

export const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeout: 15000,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  withCredentials: false,
});
const readTimeout = 45000;

function waitForReadRetry(signal, delay) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new axios.CanceledError());
      return;
    }
    const cancel = () => {
      clearTimeout(timer);
      reject(new axios.CanceledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, delay);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}
client.interceptors.request.use((config) => {
  const token = useSession.getState().session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.sessionToken = token;
  return config;
});
client.interceptors.response.use(undefined, (error) => {
  // A stale response must never clear a replacement token issued during an exam or password change.
  if (
    error.response?.status === 401 &&
    error.config?.sessionToken &&
    error.config.sessionToken === useSession.getState().session?.access_token
  ) {
    useSession.getState().clear('Your session ended. Sign in again to continue.');
  }
  error.status = error.response?.status;
  error.fields = error.response?.data?.errors || {};
  error.retryAfter = Math.max(0, Number(error.response?.headers?.['retry-after']) || 0);
  error.message =
    error.response?.data?.message ||
    (error.code === 'ECONNABORTED'
      ? 'The request timed out. Check your connection and retry.'
      : 'Could not reach the examination server. Check your connection and retry.');
  return Promise.reject(error);
});
export async function api(method, url, data, config = {}) {
  const request = { method, url, data, ...config };
  const read = ['GET', 'HEAD'].includes(request.method.toUpperCase());
  if (read && request.timeout === undefined) request.timeout = readTimeout;
  let response;
  try {
    response = await client.request(request);
  } catch (error) {
    const transient =
      ['ECONNABORTED', 'ETIMEDOUT', 'ERR_NETWORK'].includes(error.code) ||
      [502, 503, 504].includes(error.status);
    // Retry only safe reads once. Never replay an uncertain create/save/submit.
    // Respect cancellation and long Retry-After responses instead of keeping pages alive.
    if (
      !read ||
      !transient ||
      axios.isCancel(error) ||
      request.signal?.aborted ||
      error.retryAfter > 2
    ) {
      throw error;
    }
    await waitForReadRetry(request.signal, Math.max(500, error.retryAfter * 1000 || 0));
    response = await client.request(request);
  }
  if (!response.data?.success)
    throw new Error(response.data?.message || 'Unexpected server response.');
  return response.data.data;
}
export const get = (url, params, signal) => api('GET', url, undefined, { params, signal });
export const post = (url, data = {}) => api('POST', url, data);
