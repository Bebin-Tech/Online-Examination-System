export const eventTypes = [
  'tab_hidden',
  'fullscreen_exit',
  'copy_blocked',
  'paste_blocked',
  'context_menu_blocked',
];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export class IntegrityQueue {
  constructor(
    userId,
    attemptId,
    transport,
    storage = sessionStorage,
    now = () => performance.now(),
  ) {
    this.id = attemptId;
    this.transport = transport;
    this.storage = storage;
    this.now = now;
    this.key = `commerce.integrity.v1:${userId}:${attemptId}`;
    this.pending = new Map();
    this.listeners = new Set();
    this.retryAt = 0;
    try {
      const rows = JSON.parse(storage.getItem(this.key) || '[]');
      if (Array.isArray(rows))
        for (const row of rows.slice(0, 200))
          if (uuid.test(row?.client_event_id) && eventTypes.includes(row.event_type))
            this.pending.set(row.client_event_id, {
              client_event_id: row.client_event_id,
              event_type: row.event_type,
            });
    } catch {
      /* Unavailable or invalid storage must not prevent exam answering. */
    }
    this.snapshot = {
      counts: Object.fromEntries(eventTypes.map((type) => [type, 0])),
      pending: this.pending.size,
      warningCount: 0,
      syncing: false,
      loaded: false,
      error: null,
      lastWarning: '',
      warningSequence: 0,
      lastEventType: null,
      storageError: false,
      full: false,
      stopped: false,
    };
  }
  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;
  emit(change) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
  persist() {
    try {
      if (this.pending.size)
        this.storage.setItem(this.key, JSON.stringify([...this.pending.values()]));
      else this.storage.removeItem(this.key);
    } catch {
      this.emit({ storageError: true });
    }
  }
  summary(data) {
    // Append-only server counts must not go backwards when GET and POST responses cross.
    const counts = Object.fromEntries(
      eventTypes.map((type) => [
        type,
        Math.max(this.snapshot.counts[type], Number(data.counts[type]) || 0),
      ]),
    );
    this.emit({ counts, warningCount: counts.tab_hidden + counts.fullscreen_exit, loaded: true });
  }
  async load() {
    if (this.loading) return this.loading;
    this.loading = this.transport
      .get(this.id)
      .then((data) => {
        this.summary(data);
        this.emit({ error: this.pending.size ? this.snapshot.error : null });
      })
      .catch((error) => this.emit({ error }))
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }
  record(type, message) {
    if (!eventTypes.includes(type) || this.snapshot.stopped) return;
    this.emit({
      lastWarning: message,
      lastEventType: type,
      warningSequence: this.snapshot.warningSequence + 1,
    });
    if (this.pending.size >= 200) {
      this.emit({ full: true });
      return;
    }
    const id = crypto.randomUUID();
    this.pending.set(id, { client_event_id: id, event_type: type });
    this.persist();
    this.emit({ pending: this.pending.size });
  }
  async flush() {
    if (this.saving) return this.saving;
    if (!this.pending.size || this.snapshot.stopped) return;
    if (this.now() < this.retryAt) throw new Error('Activity logging is waiting before retry.');
    this.saving = this.send().finally(() => {
      this.saving = null;
    });
    return this.saving;
  }
  async send() {
    this.emit({ syncing: true });
    try {
      while (this.pending.size) {
        const events = [...this.pending.values()].slice(0, 25);
        const data = await this.transport.post(this.id, { events });
        this.summary(data);
        // Retrying these UUIDs is idempotent, including a lost response after a successful commit.
        for (const id of data.accepted_event_ids) this.pending.delete(id);
        this.persist();
        this.emit({ pending: this.pending.size, error: null });
      }
    } catch (error) {
      this.retryAt = this.now() + Math.max(10, error.retryAfter || 0) * 1000;
      this.emit({ error, stopped: [401, 403, 404, 409, 422].includes(error.status) });
      throw error;
    } finally {
      this.emit({ syncing: false });
    }
  }
}
