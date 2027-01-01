import type { AuthStore } from "./types.js";

function memoryStore(): AuthStore {
  const mem = new Map<string, string>();
  return {
    getItem: (key) => mem.get(key) ?? null,
    setItem: (key, value) => {
      mem.set(key, value);
    },
    removeItem: (key) => {
      mem.delete(key);
    },
  };
}

/** Browser -> localStorage; anywhere else (Node, SSR, a worker) -> an in-memory
 * fallback, so a session survives page reloads where storage exists and simply
 * doesn't persist across process restarts where it doesn't. Pass `auth.storage`
 * for anything else (React Native's AsyncStorage, a server-side session table). */
export function resolveAuthStore(custom?: AuthStore): AuthStore {
  if (custom) {
    return custom;
  }
  const globalLocalStorage = (globalThis as { localStorage?: AuthStore }).localStorage;
  if (globalLocalStorage) {
    return {
      getItem: (key) => globalLocalStorage.getItem(key),
      setItem: (key, value) => globalLocalStorage.setItem(key, value),
      removeItem: (key) => globalLocalStorage.removeItem(key),
    };
  }
  return memoryStore();
}
