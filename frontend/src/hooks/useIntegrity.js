import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { api, get } from '../api/client';
import { useSession } from '../store/session';
import { IntegrityQueue } from '../utils/integrityQueue';

const transport = {
  get: (id) => get(`/attempts/${id}/integrity`),
  post: (id, body) => api('POST', `/attempts/${id}/events`, body, { timeout: 2000 }),
};
export function useIntegrity(id, active, scope) {
  const userId = useSession((state) => state.session?.user?.id) || 0;
  const queue = useMemo(() => new IntegrityQueue(userId, id, transport), [userId, id]);
  const state = useSyncExternalStore(queue.subscribe, queue.getSnapshot);
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  const [fullscreenError, setFullscreenError] = useState('');
  const entered = useRef(false);
  const wasFullscreen = useRef(!!document.fullscreenElement);
  const supported =
    !!document.fullscreenEnabled &&
    typeof document.documentElement.requestFullscreen === 'function';
  useEffect(() => {
    if (userId) queue.load();
  }, [queue, userId]);
  useEffect(() => {
    if (!active || !userId) return;
    let hidden = document.hidden;
    wasFullscreen.current = !!document.fullscreenElement;
    setFullscreen(wasFullscreen.current);
    function visibility() {
      if (document.hidden && !hidden)
        queue.record(
          'tab_hidden',
          'You left the examination tab. Please keep this tab visible while answering.',
        );
      hidden = document.hidden;
      queue.flush().catch(() => {});
    }
    function fullChange() {
      const isFull = !!document.fullscreenElement;
      if (wasFullscreen.current && !isFull)
        queue.record(
          'fullscreen_exit',
          'Fullscreen was exited. Return to fullscreen when you are ready.',
        );
      wasFullscreen.current = isFull;
      if (!isFull) entered.current = false;
      setFullscreen(isFull);
      queue.flush().catch(() => {});
    }
    function block(event) {
      const selected = document.getSelection()?.anchorNode;
      if (!scope.current?.contains(event.target) && !scope.current?.contains(selected)) return;
      event.preventDefault();
      const type =
        event.type === 'paste'
          ? 'paste_blocked'
          : event.type === 'contextmenu'
            ? 'context_menu_blocked'
            : 'copy_blocked';
      queue.record(
        type,
        event.type === 'contextmenu'
          ? 'The context menu is disabled during this examination.'
          : 'Copy, cut, and paste are disabled during this examination.',
      );
    }
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', fullChange);
    for (const type of ['copy', 'cut', 'paste', 'contextmenu'])
      document.addEventListener(type, block);
    const timer = setInterval(() => queue.flush().catch(() => {}), 3000);
    const online = () => queue.flush().catch(() => {});
    window.addEventListener('online', online);
    queue.flush().catch(() => {});
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', fullChange);
      for (const type of ['copy', 'cut', 'paste', 'contextmenu'])
        document.removeEventListener(type, block);
      clearInterval(timer);
      window.removeEventListener('online', online);
      // Normal submission/navigation is not a fullscreen-exit warning.
      if (entered.current && document.fullscreenElement === document.documentElement)
        document.exitFullscreen().catch(() => {});
      entered.current = false;
      wasFullscreen.current = false;
    };
  }, [active, queue, scope, userId]);
  const enterFullscreen = useCallback(async () => {
    setFullscreenError('');
    try {
      await document.documentElement.requestFullscreen();
      entered.current = true;
      // An immediate exit can arrive before the browser dispatches the entry change event.
      wasFullscreen.current = true;
      setFullscreen(true);
    } catch {
      setFullscreenError(
        'Fullscreen could not be opened. You can continue answering; your timer keeps running.',
      );
    }
  }, []);
  return { ...state, queue, fullscreen, supported, fullscreenError, enterFullscreen };
}
