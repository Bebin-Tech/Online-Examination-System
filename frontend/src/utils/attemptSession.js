/** One coordinator per mounted exam. The server owns deadlines, order, revisions, and grading. */
export class AttemptSession {
  constructor(id, transport, now = () => performance.now()) {
    this.id = id;
    this.transport = transport;
    this.now = now;
    this.listeners = new Set();
    this.dirty = new Map();
    this.version = 0;
    this.pending = null;
    this.anchor = null;
    this.snapshot = {
      attempt: null,
      loading: true,
      error: null,
      saveError: null,
      saving: false,
      dirtyCount: 0,
      conflict: false,
      remaining: null,
      submitting: false,
      result: null,
      lostUnsaved: false,
      retryAt: 0,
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
  timing(value, requestStart) {
    // A monotonic clock survives wall-clock changes. Half the RTT errs toward an earlier stop.
    const received = this.now();
    let remaining = Math.max(
      0,
      Date.parse(value.deadline_at) - Date.parse(value.server_now) - (received - requestStart) / 2,
    );
    if (this.anchor)
      remaining = Math.min(
        remaining,
        Math.max(0, this.anchor.remaining - (received - this.anchor.at)),
      );
    this.anchor = { remaining, at: received };
    this.emit({ remaining });
  }
  tick() {
    if (this.anchor)
      this.emit({ remaining: Math.max(0, this.anchor.remaining - (this.now() - this.anchor.at)) });
  }
  async load() {
    if (this.loadingPromise) return this.loadingPromise;
    this.emit({ loading: true, error: null });
    this.loadingPromise = (async () => {
      const start = this.now();
      try {
        const { attempt } = await this.transport.get(this.id);
        this.timing(attempt, start);
        this.emit({ attempt, loading: false });
      } catch (error) {
        this.emit({ error, loading: false });
      }
    })().finally(() => {
      this.loadingPromise = null;
    });
    return this.loadingPromise;
  }
  edit(questionId, changes) {
    const state = this.snapshot;
    if (
      !state.attempt ||
      state.attempt.status !== 'in_progress' ||
      state.conflict ||
      state.submitting ||
      state.remaining <= 0
    )
      return;
    const questions = state.attempt.questions.map((question) =>
      question.id === questionId ? { ...question, ...changes } : question,
    );
    const question = questions.find((value) => value.id === questionId);
    this.dirty.set(questionId, {
      version: ++this.version,
      answer: {
        question_id: questionId,
        selected_option_id: question.selected_option_id,
        marked_for_review: question.marked_for_review,
      },
    });
    this.emit({ attempt: { ...state.attempt, questions }, dirtyCount: this.dirty.size });
  }
  async flush() {
    if (this.flushPromise) return this.flushPromise;
    if (this.snapshot.conflict)
      throw new Error('Another tab changed this attempt. Reload the saved version to continue.');
    if (this.now() < this.snapshot.retryAt)
      throw new Error('Please wait before retrying the save.');
    this.flushPromise = this.saveLoop().finally(() => {
      this.flushPromise = null;
    });
    return this.flushPromise;
  }
  async saveLoop() {
    this.emit({ saving: true, saveError: null });
    try {
      while (this.pending || this.dirty.size) {
        if (!this.pending) {
          const entries = [...this.dirty.entries()].slice(0, 100);
          this.pending = {
            revision: this.snapshot.attempt.answer_revision + 1,
            entries,
            answers: entries.map(([, value]) => value.answer),
          };
        }
        const batch = this.pending;
        const start = this.now();
        const saved = await this.transport.save(this.id, {
          revision: batch.revision,
          answers: batch.answers,
        });
        this.timing(saved, start);
        for (const [id, value] of batch.entries) {
          // Preserve selections changed while the previous version was in flight.
          if (this.dirty.get(id)?.version === value.version) this.dirty.delete(id);
        }
        this.pending = null;
        this.emit({
          attempt: { ...this.snapshot.attempt, ...saved },
          dirtyCount: this.dirty.size,
          retryAt: 0,
        });
      }
    } catch (error) {
      this.emit({
        saveError: error,
        conflict: error.status === 409,
        retryAt: this.now() + (error.retryAfter || 0) * 1000,
      });
      // Keep the exact failed payload: a lost response may already have committed this revision.
      throw error;
    } finally {
      this.emit({ saving: false });
    }
  }
  async refresh() {
    if (
      this.refreshing ||
      this.flushPromise ||
      this.loadingPromise ||
      !this.snapshot.attempt ||
      this.snapshot.submitting
    )
      return;
    if (this.dirty.size || this.pending) return;
    this.refreshing = true;
    const start = this.now();
    const revision = this.snapshot.attempt.answer_revision;
    try {
      const { attempt } = await this.transport.get(this.id);
      this.timing(attempt, start);
      // An earlier GET can finish after a later PUT. Never roll the acknowledged revision back.
      if (this.flushPromise || this.snapshot.attempt.answer_revision !== revision) return;
      if (attempt.status !== 'in_progress') this.emit({ attempt });
      else if (
        this.dirty.size &&
        attempt.answer_revision !== this.snapshot.attempt.answer_revision
      ) {
        this.emit({
          conflict: true,
          saveError: new Error('Another tab saved answers while you were editing.'),
        });
      } else if (!this.dirty.size) this.emit({ attempt, saveError: null });
    } catch (error) {
      this.emit({ saveError: error });
    } finally {
      this.refreshing = false;
    }
  }
  async reloadSaved() {
    if (this.flushPromise || this.snapshot.submitting) return;
    // Explicitly acknowledged by the UI: discard unsaved local choices and uncertain batches.
    this.dirty.clear();
    this.pending = null;
    this.emit({ conflict: false, saveError: null, dirtyCount: 0 });
    await this.load();
  }
  async submit(automatic = false) {
    if (this.submitPromise) return this.submitPromise;
    if (this.snapshot.result) return this.snapshot.result;
    this.emit({ submitting: true, saveError: null });
    this.submitPromise = (async () => {
      let lostUnsaved = false;
      try {
        try {
          await this.flush();
        } catch (error) {
          if (!automatic) throw error;
          // At timeout, finalization still needs to happen even if the last save was unreachable.
          lostUnsaved = this.dirty.size > 0;
        }
        const result = await this.transport.submit(this.id);
        this.dirty.clear();
        this.pending = null;
        this.emit({ result, dirtyCount: 0, lostUnsaved });
        return result;
      } catch (error) {
        this.emit({ saveError: error });
        throw error;
      } finally {
        this.emit({ submitting: false });
      }
    })().finally(() => {
      this.submitPromise = null;
    });
    return this.submitPromise;
  }
}
