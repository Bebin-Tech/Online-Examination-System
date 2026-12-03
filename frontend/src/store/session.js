import { create } from 'zustand';

const key = 'commerce.session.v1';
function readSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(key));
    return value?.access_token && Date.parse(value.expires_at) > Date.now() ? value : null;
  } catch {
    return null;
  }
}
export const useSession = create((set, get) => ({
  session: readSession(),
  ready: false,
  notice: '',
  setSession: (session) => {
    try {
      sessionStorage.setItem(key, JSON.stringify(session));
    } catch {
      /* Memory-only if storage is unavailable. */
    }
    set({ session, ready: true, notice: '' });
  },
  mergeSession: (replacement) => get().setSession({ ...get().session, ...replacement }),
  clear: (notice = '') => {
    try {
      sessionStorage.removeItem(key);
      for (const storageKey of Object.keys(sessionStorage)) {
        if (storageKey.startsWith('commerce.integrity.v1:')) sessionStorage.removeItem(storageKey);
      }
    } catch {
      /* Storage can be disabled. */
    }
    set({ session: null, ready: true, notice });
  },
  markReady: () => set({ ready: true }),
}));
