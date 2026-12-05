/**
 * The ONE place the frontend talks to the backend.
 *
 * How login stays alive:
 *  - The short-lived ACCESS token (30 min) is kept only in this module's memory, never in
 *    localStorage, so an injected script cannot read it from storage.
 *  - The long-lived REFRESH token is an httpOnly cookie that the browser sends automatically
 *    to /api/auth/*. JavaScript cannot read it at all.
 *  - When a request gets 401 (access token expired), we call /auth/refresh ONCE (even if ten
 *    requests failed at the same moment), get a new access token, and replay the requests.
 *  - If refresh also fails, the session is over: we tell the auth store, which shows the login page.
 */
import axios from 'axios';

export const api = axios.create({
  baseURL: '/api', // same origin: Vite proxy in development, Vercel rewrite in production
  withCredentials: true,
  timeout: 45000, // AI answers can take a while; everything else is fast
});

let accessToken = null;
let refreshPromise = null;
let onSessionExpired = () => {};

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

/** The auth store registers what should happen when the session cannot be renewed. */
export function setSessionExpiredHandler(fn) {
  onSessionExpired = fn;
}

/**
 * Ask the backend for a new access token using the refresh cookie.
 * Single-flight: concurrent callers share the same request.
 * Resolves to the TokenOut payload ({access_token, user, ...}); rejects if the session is over.
 */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = api
      .post('/auth/refresh', null, { _skipAuthRetry: true })
      .then((res) => {
        setAccessToken(res.data.access_token);
        return res.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    const url = config?.url || '';
    // Auth endpoints answer 401 for wrong passwords etc.: never try to refresh for those.
    const isAuthCall = url.startsWith('/auth/');
    if (response?.status === 401 && config && !config._retried && !config._skipAuthRetry && !isAuthCall) {
      config._retried = true;
      try {
        await refreshSession();
      } catch {
        setAccessToken(null);
        onSessionExpired();
        return Promise.reject(error);
      }
      return api(config); // replay the original request with the new token
    }
    return Promise.reject(error);
  },
);

/** Turn any request error into one human-readable sentence for a toast or form. */
export function errorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  if (error.code === 'ECONNABORTED') return 'The server took too long to answer. Please try again.';
  const res = error.response;
  if (!res) return 'Cannot reach the server. Check your connection and try again.';
  if (res.status === 429) return res.data?.detail || 'Too many attempts. Please wait a moment and try again.';
  if (res.status >= 500) {
    const id = res.data?.request_id;
    return `Server error${id ? ` (reference ${id})` : ''}. Please try again later.`;
  }
  const detail = res.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length) {
    // FastAPI validation errors: [{loc: [...,'field'], msg: '...'}]
    const first = detail[0];
    const field = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : null;
    const msg = String(first.msg || '').replace(/^Value error, /, '');
    return field && typeof field === 'string' && field !== 'body' ? `${humanize(field)}: ${msg}` : msg;
  }
  return fallback;
}

function humanize(field) {
  return field.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/** Download a file from an authenticated endpoint (e.g. CSV export). */
export async function downloadFile(url, params, filename) {
  const res = await api.get(url, { params, responseType: 'blob' });
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
