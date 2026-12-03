import axios from 'axios';
import { useSession } from '../store/session';

export const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeout: 15000,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  withCredentials: false,
});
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
  const response = await client.request({ method, url, data, ...config });
  if (!response.data?.success)
    throw new Error(response.data?.message || 'Unexpected server response.');
  return response.data.data;
}
export const get = (url, params, signal) => api('GET', url, undefined, { params, signal });
export const post = (url, data = {}) => api('POST', url, data);
