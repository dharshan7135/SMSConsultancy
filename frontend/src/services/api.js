import axios from 'axios';
import { IS_SUPABASE_ENABLED } from './supabaseClient.js';

export const IS_BACKEND_DISCONNECTED = import.meta.env.VITE_ENABLE_BACKEND !== 'true';
export const BACKEND_MODE = import.meta.env.VITE_ENABLE_BACKEND === 'true'
  ? 'express'
  : IS_SUPABASE_ENABLED
  ? 'supabase'
  : 'standalone';

const baseURL = import.meta.env.VITE_API_URL || '/api';

let supabaseAdapterPromise = null;
let mockAdapterPromise = null;

const selectedAdapter =
  BACKEND_MODE === 'express'
    ? undefined
    : BACKEND_MODE === 'supabase'
    ? async (config) => {
        if (!supabaseAdapterPromise) {
          supabaseAdapterPromise = import('./supabaseAdapter.js').then((m) => m.supabaseApiAdapter);
        }
        const adapter = await supabaseAdapterPromise;
        return adapter(config);
      }
    : async (config) => {
        if (!mockAdapterPromise) {
          mockAdapterPromise = import('./mockBackend.js').then((m) => m.mockApiAdapter);
        }
        const adapter = await mockAdapterPromise;
        return adapter(config);
      };

export const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  adapter: selectedAdapter,
});

export const NOTIFICATIONS_UPDATED_EVENT = 'smartmart:notifications-updated';
export const DB_UPDATED_EVENT = 'smartmart:db-updated';

export function emitNotificationsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export function emitDbUpdated(detail = {}) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DB_UPDATED_EVENT, { detail }));
  }
}

function isMutatingMethod(method) {
  return ['post', 'put', 'patch', 'delete'].includes(String(method || '').toLowerCase());
}

// Notification/task edits update the inbox locally and persist in a debounced
// background sync (see supabaseAdapter.js). Broadcasting events here would
// make the inbox and the layout refetch several times per checkbox click.
function isNotificationUrl(url) {
  return /(?:^|\/)notifications(?:\/|\?|$)/.test(String(url || ''));
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartmart_staff_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (isMutatingMethod(response.config?.method) && !isNotificationUrl(response.config?.url)) {
      emitNotificationsUpdated();
      emitDbUpdated({ method: response.config?.method, url: response.config?.url });
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('smartmart_staff_token');
      localStorage.removeItem('smartmart_staff_user');
      const p = window.location.pathname;
      const isPublicStorefront = p === '/' || p.startsWith('/product/') || p.startsWith('/shop');
      if (!isPublicStorefront) {
        window.location.href = '/';
      }
    }
    return Promise.reject(error);
  }
);

export const shopApi = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
  adapter: selectedAdapter,
});

shopApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartmart_customer_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

shopApi.interceptors.response.use((response) => {
  if (isMutatingMethod(response.config?.method)) {
    emitNotificationsUpdated();
    emitDbUpdated({ method: response.config?.method, url: response.config?.url });
  }
  return response;
});

export function getErrorMessage(err, fallback = 'Something went wrong') {
  const status = err?.response?.status;
  const data = err?.response?.data;
  if (data?.errors && Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map((e) => `${e.field ? `${e.field}: ` : ''}${e.message}`).join(' | ');
  }
  if (data && typeof data === 'object' && data.message) {
    return data.message;
  }
  if (status === 500) {
    return 'Backend API server is unreachable or encountered a server error (HTTP 500). Please ensure PostgreSQL and "npm run dev:server" are running.';
  }
  return err?.message || fallback;
}
