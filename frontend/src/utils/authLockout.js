const LOCKOUT_STORAGE_KEY = 'smartmart_security_lockout';
export const MAX_LOGIN_ATTEMPTS = 3;
export const LOCKOUT_EVENT = 'smartmart:lockout-changed';

// Clear any legacy persisted lockout on page load/refresh so refreshing always unlocks credentials
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem(LOCKOUT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

let inMemoryLockState = {
  failedAttempts: 0,
  locked: false,
  lockedAt: null,
};

function emitLockoutChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCKOUT_EVENT));
  }
}

export function getLockoutState() {
  return { ...inMemoryLockState };
}

export function recordFailedLoginAttempt() {
  const nextCount = inMemoryLockState.failedAttempts + 1;
  const shouldLock = nextCount >= MAX_LOGIN_ATTEMPTS;
  inMemoryLockState = {
    failedAttempts: nextCount,
    locked: shouldLock || inMemoryLockState.locked,
    lockedAt: inMemoryLockState.lockedAt || (shouldLock ? new Date().toISOString() : null),
  };
  emitLockoutChanged();
  return getLockoutState();
}

export function resetLoginLockout() {
  inMemoryLockState = {
    failedAttempts: 0,
    locked: false,
    lockedAt: null,
  };
  emitLockoutChanged();
}

export function getRemainingAttempts(state = getLockoutState()) {
  return Math.max(0, MAX_LOGIN_ATTEMPTS - Number(state.failedAttempts || 0));
}
