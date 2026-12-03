import { describe, expect, it, vi } from 'vitest';
import { IntegrityQueue, eventTypes } from '../utils/integrityQueue';

function fixture() {
  let time = 0;
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const counts = Object.fromEntries(eventTypes.map((type) => [type, 0]));
  const transport = {
    get: vi.fn(async () => ({ counts })),
    post: vi.fn(async (_id, { events }) => {
      for (const event of events) counts[event.event_type]++;
      return {
        counts: { ...counts },
        accepted_event_ids: events.map((event) => event.client_event_id),
      };
    }),
  };
  const queue = new IntegrityQueue(1, 7, transport, storage, () => time);
  return {
    queue,
    transport,
    storage,
    advance: (delta) => {
      time += delta;
    },
  };
}
describe('retry-safe examination activity queue', () => {
  it('records only event IDs/types and restores unconfirmed events after refresh', () => {
    const { queue, transport, storage } = fixture();
    queue.record('tab_hidden', 'Return to the exam.');
    const restored = new IntegrityQueue(1, 7, transport, storage);
    expect(restored.getSnapshot().pending).toBe(1);
    expect(Object.keys([...restored.pending.values()][0])).toEqual([
      'client_event_id',
      'event_type',
    ]);
    expect(new IntegrityQueue(2, 7, transport, storage).getSnapshot().pending).toBe(0);
  });
  it('separates confirmed focus warnings from blocked action counts', async () => {
    const { queue } = fixture();
    for (const type of eventTypes) queue.record(type, type);
    await queue.flush();
    expect(queue.getSnapshot().warningCount).toBe(2);
    expect(queue.getSnapshot().counts.copy_blocked).toBe(1);
    expect(queue.getSnapshot().pending).toBe(0);
  });
  it('retries identical IDs after a lost response and respects Retry-After', async () => {
    const { queue, transport, advance } = fixture();
    queue.record('tab_hidden', 'Warning');
    transport.post.mockRejectedValueOnce(Object.assign(new Error('Offline'), { retryAfter: 30 }));
    await expect(queue.flush()).rejects.toThrow('Offline');
    await expect(queue.flush()).rejects.toThrow('waiting');
    expect(transport.post).toHaveBeenCalledTimes(1);
    advance(30000);
    await queue.flush();
    expect(transport.post.mock.calls[0][1]).toEqual(transport.post.mock.calls[1][1]);
  });
  it('serializes batches of at most 25 without dropping activity queued during delivery', async () => {
    const { queue, transport } = fixture();
    for (let i = 0; i < 26; i++) queue.record('copy_blocked', 'Copy blocked');
    let release;
    transport.post.mockImplementationOnce(
      (_id, { events }) =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              counts: { copy_blocked: 25 },
              accepted_event_ids: events.map((event) => event.client_event_id),
            });
        }),
    );
    const first = queue.flush();
    queue.record('paste_blocked', 'Paste blocked');
    const second = queue.flush();
    expect(transport.post).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([first, second]);
    expect(transport.post.mock.calls.map(([, data]) => data.events.length)).toEqual([25, 2]);
    expect(queue.getSnapshot().pending).toBe(0);
  });
  it('never rolls confirmed counts back when a stale summary arrives', () => {
    const { queue } = fixture();
    queue.summary({ counts: { tab_hidden: 3, fullscreen_exit: 2 } });
    queue.summary({ counts: { tab_hidden: 1 } });
    expect(queue.getSnapshot().warningCount).toBe(5);
  });
  it('bounds offline storage and reports a full queue', () => {
    const { queue } = fixture();
    for (let i = 0; i < 201; i++) queue.record('copy_blocked', 'Blocked');
    expect(queue.getSnapshot().pending).toBe(200);
    expect(queue.getSnapshot().full).toBe(true);
  });
  it('stops retrying permanent rejection without breaking the exam', async () => {
    const { queue, transport, advance } = fixture();
    queue.record('tab_hidden', 'Warning');
    transport.post.mockRejectedValueOnce(Object.assign(new Error('Finalized'), { status: 409 }));
    await expect(queue.flush()).rejects.toThrow('Finalized');
    advance(30000);
    await queue.flush();
    expect(transport.post).toHaveBeenCalledTimes(1);
    expect(queue.getSnapshot().stopped).toBe(true);
  });
  it('continues in memory when storage fails and ignores invalid event types', () => {
    const { transport } = fixture();
    const bad = {
      getItem: () => {
        throw new Error('Denied');
      },
      setItem: () => {
        throw new Error('Denied');
      },
    };
    const queue = new IntegrityQueue(1, 7, transport, bad);
    queue.record('unknown', 'Invalid');
    expect(queue.getSnapshot().pending).toBe(0);
    queue.record('tab_hidden', 'Warning');
    expect(queue.getSnapshot().pending).toBe(1);
    expect(queue.getSnapshot().storageError).toBe(true);
  });
});
