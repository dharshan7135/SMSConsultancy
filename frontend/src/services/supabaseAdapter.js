import { SUPABASE_FUNCTION_URL, SUPABASE_PUBLISHABLE_KEY, supabase } from './supabaseClient.js';
import {
  TEMP_OWNER_BYPASS_ENABLED,
  TEMP_OWNER_TOKEN,
  isOwnerIdentifier,
} from './tempOwnerBypass.js';

let initialized = false;
let lastSnapshotAt = 0;
let inflightSnapshot = null;
let pendingSave = null;
let queueTail = Promise.resolve();
let syncChannel = null;
let mockBackendPromise = null;
const SYNC_TAB_ID = Math.random().toString(36).slice(2, 10);
const SNAPSHOT_TTL_MS = 10000;
const NOTIFICATIONS_UPDATED_EVENT = 'smartmart:notifications-updated';
const NOTIFICATION_SYNC_DEBOUNCE_MS = 300;
let notificationSyncTimer = null;
let notificationSyncContext = null;
let notificationSyncRunning = false;
let notificationSyncRetries = 0;

async function loadMockBackend() {
  if (!mockBackendPromise) {
    mockBackendPromise = import('./mockBackend.js').then((mb) => {
      mb.configureExternalDb({
        disableStorage: true,
        hook: (db, meta) => {
          pendingSave = { db, forceReplaceAll: Boolean(meta?.forceReplaceAll) };
        },
      });
      return mb;
    });
  }
  return mockBackendPromise;
}

function normalizePath(config) {
  const raw = String(config.url || '');
  const [pathPart] = raw.split('?');
  let cleanPath = pathPart;
  if (cleanPath.startsWith('http')) {
    try {
      cleanPath = new URL(cleanPath).pathname;
    } catch {
      // ignore
    }
  }
  if (cleanPath.startsWith('/api/')) cleanPath = cleanPath.slice(4);
  else if (cleanPath === '/api') cleanPath = '/';
  if (!cleanPath.startsWith('/')) cleanPath = `/${cleanPath}`;
  return { path: cleanPath };
}

function parseBody(config) {
  if (!config.data) return {};
  if (typeof config.data === 'string') {
    try {
      return JSON.parse(config.data);
    } catch {
      return {};
    }
  }
  return config.data;
}

function dispatchLocalSyncEvents(source = 'local') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('smartmart:db-updated', { detail: { source } }));
  window.dispatchEvent(new CustomEvent('smartmart:notifications-updated'));
}

function broadcastSyncPulse() {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('smartmart_sync_pulse', `${Date.now()}:${SYNC_TAB_ID}`);
    } catch {
      // ignore storage quota
    }
    dispatchLocalSyncEvents('local');
  }
  if (syncChannel) {
    try {
      syncChannel.send({
        type: 'broadcast',
        event: 'db-updated',
        payload: { tabId: SYNC_TAB_ID, ts: Date.now() },
      });
    } catch {
      // ignore realtime send errors
    }
  }
}

function scheduleNotificationSync(token, config, delay = NOTIFICATION_SYNC_DEBOUNCE_MS, resetRetry = false) {
  notificationSyncContext = { token, config };
  if (resetRetry) notificationSyncRetries = 0;
  if (notificationSyncTimer) clearTimeout(notificationSyncTimer);
  notificationSyncTimer = setTimeout(() => {
    notificationSyncTimer = null;
    flushNotificationSync();
  }, delay);
}

async function flushNotificationSync() {
  if (notificationSyncRunning || !pendingSave) return;
  notificationSyncRunning = true;
  const savePayload = pendingSave;
  pendingSave = null;
  const ctx = notificationSyncContext || {};
  const token = ctx.token || (typeof localStorage !== 'undefined' ? localStorage.getItem('smartmart_staff_token') : '');
  try {
    if (!token) throw new Error('Missing staff token for sync');
    const syncRes = await callEdge(
      'POST',
      '/sync',
      { data: savePayload.db, forceReplaceAll: savePayload.forceReplaceAll },
      token,
      ctx.config || {}
    );
    if (syncRes?.data) {
      const mb = await loadMockBackend();
      mb.setDbCache(syncRes.data);
      lastSnapshotAt = Date.now();
    }
    notificationSyncRetries = 0;
    // One quiet refresh after a burst of task edits (header unread count etc.).
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    }
  } catch (err) {
    // Keep the newest local state so the next edit/pulse retries persistence.
    if (!pendingSave) pendingSave = savePayload;
    notificationSyncRetries += 1;
    if (notificationSyncRetries <= 5) {
      console.warn(`Notifications sync will retry (${notificationSyncRetries}/5):`, err?.message || err);
    } else {
      console.error('Notifications could not be persisted; next edit will retry.', err);
    }
  } finally {
    notificationSyncRunning = false;
    if (pendingSave && !notificationSyncTimer && notificationSyncRetries <= 5) {
      scheduleNotificationSync(token, ctx.config, NOTIFICATION_SYNC_DEBOUNCE_MS * 2 ** notificationSyncRetries);
    }
  }
}

function initSupabaseBridge() {
  if (initialized) return;
  initialized = true;

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key === 'smartmart_sync_pulse') {
        lastSnapshotAt = 0;
        dispatchLocalSyncEvents('storage');
      }
    });
  }

  if (supabase) {
    try {
      syncChannel = supabase.channel('smartmart-db-sync');
      syncChannel
        .on('broadcast', { event: 'db-updated' }, ({ payload }) => {
          if (payload?.tabId === SYNC_TAB_ID) return;
          lastSnapshotAt = 0;
          dispatchLocalSyncEvents('realtime');
        })
        .subscribe();
    } catch {
      syncChannel = null;
    }
  }
}

function enqueue(task) {
  const next = queueTail.then(task, task);
  queueTail = next.catch(() => {});
  return next;
}

function getBearerToken(config) {
  const headers = config?.headers || {};
  const raw =
    (typeof headers.get === 'function' ? headers.get('Authorization') || headers.get('authorization') : null) ||
    headers.Authorization ||
    headers.authorization ||
    '';
  if (typeof raw === 'string' && raw.startsWith('Bearer ')) {
    return raw.slice(7).trim();
  }
  return '';
}

function buildAxiosError(status, message, config, errors = null) {
  const err = new Error(message || 'Supabase API error');
  err.config = config;
  err.isAxiosError = true;
  err.response = {
    status: status || 500,
    statusText: message || 'Error',
    headers: {},
    config,
    data: {
      success: false,
      message: message || 'Error',
      ...(errors ? { errors } : {}),
    },
  };
  return err;
}

async function callEdge(method, pathAndQuery, body, token, config) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_PUBLISHABLE_KEY,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers['x-smartmart-token'] = token;
  }

  let res;
  try {
    res = await fetch(`${SUPABASE_FUNCTION_URL}${pathAndQuery}`, {
      method,
      headers,
      body: ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (netErr) {
    throw buildAxiosError(503, `Unable to reach Supabase backend: ${netErr?.message || 'Network error'}`, config);
  }

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { success: false, message: text || `HTTP ${res.status}` };
  }

  if (!res.ok || json?.success === false) {
    throw buildAxiosError(res.status, json?.message || `HTTP ${res.status}`, config, json?.errors);
  }
  return json;
}

async function refreshSnapshot(token, config, force = false) {
  if (!token) {
    throw buildAxiosError(401, 'Authentication required. Please sign in.', config);
  }
  const mb = await loadMockBackend();
  const now = Date.now();
  if (!force && mb.getDbCache() && lastSnapshotAt > 0 && now - lastSnapshotAt < SNAPSHOT_TTL_MS) {
    return mb.getDbCache();
  }
  if (!inflightSnapshot) {
    inflightSnapshot = callEdge('GET', '/snapshot', undefined, token, config)
      .then((res) => {
        mb.setDbCache(res.data);
        lastSnapshotAt = Date.now();
        return mb.getDbCache();
      })
      .finally(() => {
        inflightSnapshot = null;
      });
  }
  return inflightSnapshot;
}

function wrapSuccess(data, config) {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  };
}

export async function supabaseApiAdapter(config) {
  initSupabaseBridge();

  const method = (config.method || 'GET').toUpperCase();
  const { path } = normalizePath(config);
  const body = parseBody(config);
  const token = getBearerToken(config);

  // Direct Edge Function Endpoints (Auth, Storefront, Staff Creation)
  if (method === 'POST' && path === '/auth/login') {
    // TEMPORARY OWNER BYPASS: allow the owner account in with any password.
    if (TEMP_OWNER_BYPASS_ENABLED && isOwnerIdentifier(body.email)) {
      const profileRes = await callEdge('GET', '/auth/me', undefined, TEMP_OWNER_TOKEN, config);
      refreshSnapshot(TEMP_OWNER_TOKEN, config, true).catch(() => {});
      return wrapSuccess(
        { success: true, data: { token: TEMP_OWNER_TOKEN, user: profileRes.data } },
        config
      );
    }
    const res = await callEdge('POST', '/auth/login', body, '', config);
    const jwt = res?.data?.token;
    if (jwt) {
      refreshSnapshot(jwt, config, true).catch(() => {});
    }
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/auth/me') {
    const res = await callEdge('GET', '/auth/me', undefined, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/auth/logout') {
    if (mockBackendPromise) {
      const mb = await loadMockBackend();
      mb.setDbCache(null);
    }
    lastSnapshotAt = 0;
    return wrapSuccess({ success: true, message: 'Signed out' }, config);
  }

  if (method === 'POST' && path === '/auth/change-password') {
    const res = await callEdge('POST', '/auth/change-password', body, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/employees') {
    const res = await callEdge('POST', '/employees', body, token, config);
    lastSnapshotAt = 0;
    refreshSnapshot(token, config, true).catch(() => {});
    return wrapSuccess(res, config);
  }

  const empUpdateMatch = path.match(/^\/employees\/(\d+)$/);
  if (method === 'PUT' && empUpdateMatch) {
    const res = await callEdge('PUT', path, body, token, config);
    const updatedEmp = res?.data;
    if (mockBackendPromise && updatedEmp) {
      const mb = await loadMockBackend();
      const cache = mb.getDbCache();
      if (cache) {
        const empId = Number(empUpdateMatch[1]);
        const nextEmployees = (cache.employees || []).map((e) =>
          Number(e.id) === empId
            ? {
                ...e,
                designation: updatedEmp.designation ?? e.designation,
                department: updatedEmp.department ?? e.department,
                salary: updatedEmp.salary ?? e.salary,
                status: updatedEmp.status ?? e.status,
              }
            : e
        );
        const nextUsers = (cache.users || []).map((u) =>
          Number(u.id) === Number(updatedEmp.userId)
            ? {
                ...u,
                roleId: updatedEmp.user?.roleId ?? u.roleId,
                roleName: updatedEmp.user?.role?.name ?? u.roleName,
                roleDisplayName: updatedEmp.user?.role?.displayName ?? u.roleDisplayName,
                isActive: updatedEmp.user?.isActive ?? u.isActive,
              }
            : u
        );
        mb.setDbCache({ ...cache, employees: nextEmployees, users: nextUsers });
        lastSnapshotAt = Date.now();
      }
    } else {
      lastSnapshotAt = 0;
    }
    broadcastSyncPulse();
    return wrapSuccess(res, config);
  }

  const rolePermMatch = path.match(/^\/employees\/roles\/(\d+)\/permissions$/);
  if (method === 'PUT' && rolePermMatch) {
    const res = await callEdge('PUT', path, body, token, config);
    if (mockBackendPromise && res?.data?.roles) {
      const mb = await loadMockBackend();
      const cache = mb.getDbCache();
      if (cache) {
        mb.setDbCache({ ...cache, roles: res.data.roles });
        lastSnapshotAt = Date.now();
      }
    } else {
      lastSnapshotAt = 0;
    }
    broadcastSyncPulse();
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/storefront/catalog') {
    const res = await callEdge('GET', '/storefront/catalog', undefined, '', config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/login') {
    const res = await callEdge('POST', '/storefront/login', body, '', config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/register') {
    const res = await callEdge('POST', '/storefront/register', body, '', config);
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/storefront/me') {
    const res = await callEdge('GET', '/storefront/me', undefined, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/addresses') {
    const res = await callEdge('POST', '/storefront/addresses', body, token, config);
    lastSnapshotAt = 0;
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/storefront/orders') {
    const res = await callEdge('GET', '/storefront/orders', undefined, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/orders') {
    const res = await callEdge('POST', '/storefront/orders', body, token, config);
    lastSnapshotAt = 0;
    broadcastSyncPulse();
    return wrapSuccess(res, config);
  }

  const cancelOrderMatch = path.match(/^\/storefront\/orders\/(\d+)\/cancel$/);
  if (method === 'POST' && cancelOrderMatch) {
    const res = await callEdge('POST', path, body, token, config);
    lastSnapshotAt = 0;
    broadcastSyncPulse();
    return wrapSuccess(res, config);
  }

  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  // Parallel fast-path for GET reads (shares inflightSnapshot without serial queuing)
  if (!isMutating) {
    await queueTail.catch(() => {});
    const mb = await loadMockBackend();
    await refreshSnapshot(token, config, false);
    try {
      const result = await mb.dispatchRequest(config);
      return wrapSuccess(result, config);
    } catch (err) {
      if (err instanceof mb.HttpError) {
        throw buildAxiosError(err.status, err.message, config, err.errors);
      }
      throw buildAxiosError(500, err?.message || 'Client adapter error', config);
    }
  }

  // Serialized ERP Mutations -> Business Logic -> Relational Postgres Sync
  return enqueue(async () => {
    const mb = await loadMockBackend();
    await refreshSnapshot(token, config, !mb.getDbCache() || lastSnapshotAt === 0);

    pendingSave = null;
    let result;
    try {
      result = await mb.dispatchRequest(config);
    } catch (err) {
      if (!pendingSave) {
        lastSnapshotAt = 0;
      }
      if (err instanceof mb.HttpError) {
        throw buildAxiosError(err.status, err.message, config, err.errors);
      }
      throw buildAxiosError(500, err?.message || 'Client adapter error', config);
    }

    if (pendingSave) {
      if (path.startsWith('/notifications')) {
        // Task ticks/read states are applied locally and persisted once for the
        // whole burst, instead of a full DB sync per click.
        scheduleNotificationSync(token, config, NOTIFICATION_SYNC_DEBOUNCE_MS, true);
      } else {
        const savePayload = pendingSave;
        pendingSave = null;
        const syncRes = await callEdge(
          'POST',
          '/sync',
          {
            data: savePayload.db,
            forceReplaceAll: savePayload.forceReplaceAll,
          },
          token,
          config
        );
        if (syncRes?.data) {
          mb.setDbCache(syncRes.data);
          lastSnapshotAt = Date.now();
          broadcastSyncPulse();
        }
      }
    }

    return wrapSuccess(result, config);
  });
}
