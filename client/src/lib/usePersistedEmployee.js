import { useState, useCallback } from 'react';

function readStorage(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    if (raw == null || raw === '') return fallback;
    return raw;
  } catch {
    return fallback;
  }
}

function writeStorage(storage, key, value) {
  try {
    if (value == null || value === '') storage.removeItem(key);
    else storage.setItem(key, value);
  } catch {
    // ignore
  }
}

/** Persist selected employee ID across page refreshes (localStorage). */
export function usePersistedEmployee(storageKey) {
  const [selectedUser, setSelectedUser] = useState(() => readStorage(localStorage, storageKey, ''));

  const selectUser = useCallback((id) => {
    const next = id || '';
    setSelectedUser(next);
    writeStorage(localStorage, storageKey, next);
  }, [storageKey]);

  return [selectedUser, selectUser];
}

/** Persist JSON-serializable state across refreshes (sessionStorage). */
export function usePersistedState(storageKey, initialValue) {
  const [state, setState] = useState(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw != null ? JSON.parse(raw) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const setPersisted = useCallback((value) => {
    setState((prev) => {
      const next = typeof value === 'function' ? value(prev) : value;
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [storageKey]);

  return [state, setPersisted];
}

/** Persist a boolean flag across refreshes (sessionStorage). */
export function usePersistedFlag(storageKey, defaultValue = false) {
  const [flag, setFlag] = usePersistedState(storageKey, defaultValue);
  const setPersistedFlag = useCallback((value) => {
    setFlag((prev) => (typeof value === 'function' ? value(!!prev) : !!value));
  }, [setFlag]);
  return [!!flag, setPersistedFlag];
}
