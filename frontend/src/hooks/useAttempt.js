import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { api, get, post } from '../api/client';
import { AttemptSession } from '../utils/attemptSession';

const transport = {
  get: (id) => get(`/attempts/${id}`),
  save: (id, data) => api('PUT', `/attempts/${id}/answer`, data),
  submit: (id) => post(`/attempts/${id}/submit`),
};
export function useAttempt(id) {
  const engine = useMemo(() => new AttemptSession(id, transport), [id]);
  const state = useSyncExternalStore(engine.subscribe, engine.getSnapshot);
  useEffect(() => {
    engine.load();
    const tick = setInterval(() => engine.tick(), 250);
    const save = setInterval(() => {
      const current = engine.getSnapshot();
      if (current.dirtyCount && !current.conflict && !current.submitting && current.remaining > 0)
        engine.flush().catch(() => {});
    }, 10000);
    const sync = setInterval(() => engine.refresh(), 30000);
    const onFocus = () => {
      engine.tick();
      engine.refresh();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    return () => {
      clearInterval(tick);
      clearInterval(save);
      clearInterval(sync);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
    };
  }, [engine]);
  return [state, engine];
}
