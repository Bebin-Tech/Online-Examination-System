import { describe, expect, it, vi } from 'vitest';
import { AttemptSession } from '../utils/attemptSession';

function fixture(questionCount = 2) {
  let time = 0;
  const attempt = {
    id: 4,
    status: 'in_progress',
    answer_revision: 0,
    server_now: '2026-12-03T10:00:00Z',
    deadline_at: '2026-12-03T10:01:00Z',
    questions: Array.from({ length: questionCount }, (_, index) => ({
      id: index + 1,
      selected_option_id: null,
      marked_for_review: false,
    })),
  };
  const transport = {
    get: vi.fn(async () => ({ attempt })),
    save: vi.fn(async (_id, batch) => ({
      ...attempt,
      questions: undefined,
      answer_revision: batch.revision,
    })),
    submit: vi.fn(async () => ({ id: 4, percentage: '50.00' })),
  };
  // Real API save responses contain timing only, never an undefined questions field.
  transport.save.mockImplementation(async (_id, batch) => ({
    status: 'in_progress',
    server_now: attempt.server_now,
    deadline_at: attempt.deadline_at,
    answer_revision: batch.revision,
  }));
  const engine = new AttemptSession(4, transport, () => time);
  return {
    engine,
    transport,
    attempt,
    advance: (delta) => {
      time += delta;
      engine.tick();
    },
  };
}
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
describe('attempt save coordinator', () => {
  it('restores saved selections and server deadline', async () => {
    const { engine, attempt } = fixture();
    attempt.questions[0].selected_option_id = 7;
    await engine.load();
    expect(engine.getSnapshot().attempt.questions[0].selected_option_id).toBe(7);
    expect(engine.getSnapshot().remaining).toBe(60000);
  });
  it('uses elapsed monotonic time and never extends a timer on resync', async () => {
    const { engine, advance } = fixture();
    await engine.load();
    advance(10000);
    expect(engine.getSnapshot().remaining).toBe(50000);
    await engine.refresh();
    expect(engine.getSnapshot().remaining).toBe(50000);
    advance(60000);
    engine.edit(1, { selected_option_id: 7 });
    expect(engine.getSnapshot().dirtyCount).toBe(0);
  });
  it('saves answer selection and review flag in one revision', async () => {
    const { engine, transport } = fixture();
    await engine.load();
    engine.edit(1, { selected_option_id: 8 });
    engine.edit(1, { marked_for_review: true });
    await engine.flush();
    expect(transport.save).toHaveBeenCalledWith(4, {
      revision: 1,
      answers: [{ question_id: 1, selected_option_id: 8, marked_for_review: true }],
    });
    expect(engine.getSnapshot().dirtyCount).toBe(0);
  });
  it('serializes requests and preserves edits made during a save', async () => {
    const { engine, transport, attempt } = fixture();
    await engine.load();
    const first = deferred();
    transport.save.mockImplementationOnce(() => first.promise);
    engine.edit(1, { selected_option_id: 7 });
    const saving = engine.flush();
    engine.edit(1, { selected_option_id: 8 });
    const duplicate = engine.flush();
    expect(transport.save).toHaveBeenCalledTimes(1);
    first.resolve({
      status: 'in_progress',
      server_now: attempt.server_now,
      deadline_at: attempt.deadline_at,
      answer_revision: 1,
    });
    await Promise.all([saving, duplicate]);
    expect(transport.save.mock.calls[1][1]).toEqual({
      revision: 2,
      answers: [{ question_id: 1, selected_option_id: 8, marked_for_review: false }],
    });
    expect(engine.getSnapshot().attempt.questions[0].selected_option_id).toBe(8);
  });
  it('retries an uncertain response with exactly the same revision and payload', async () => {
    const { engine, transport } = fixture();
    await engine.load();
    engine.edit(1, { selected_option_id: 7 });
    transport.save.mockRejectedValueOnce(new Error('Network lost'));
    await expect(engine.flush()).rejects.toThrow('Network lost');
    engine.edit(1, { selected_option_id: 8 });
    await engine.flush();
    expect(transport.save.mock.calls[0]).toEqual(transport.save.mock.calls[1]);
    expect(transport.save.mock.calls[2][1].revision).toBe(2);
  });
  it('splits 205 answers into atomic batches of at most 100', async () => {
    const { engine, transport } = fixture(205);
    await engine.load();
    for (let id = 1; id <= 205; id++) engine.edit(id, { selected_option_id: 7 });
    await engine.flush();
    expect(transport.save.mock.calls.map(([, batch]) => batch.answers.length)).toEqual([
      100, 100, 5,
    ]);
  });
  it('pauses conflicting edits until explicitly discarding local changes', async () => {
    const { engine, transport } = fixture();
    await engine.load();
    engine.edit(1, { selected_option_id: 7 });
    transport.save.mockRejectedValueOnce(Object.assign(new Error('Conflict'), { status: 409 }));
    await expect(engine.flush()).rejects.toThrow();
    engine.edit(1, { selected_option_id: 8 });
    expect(engine.getSnapshot().attempt.questions[0].selected_option_id).toBe(7);
    await engine.reloadSaved();
    expect(engine.getSnapshot().conflict).toBe(false);
    expect(engine.getSnapshot().attempt.questions[0].selected_option_id).toBe(null);
  });
  it('does not submit manually when a pending save fails', async () => {
    const { engine, transport } = fixture();
    await engine.load();
    engine.edit(1, { selected_option_id: 7 });
    transport.save.mockRejectedValueOnce(new Error('Offline'));
    await expect(engine.submit()).rejects.toThrow('Offline');
    expect(transport.submit).not.toHaveBeenCalled();
    expect(engine.getSnapshot().dirtyCount).toBe(1);
  });
  it('finalizes server-saved answers at timeout even after a failed final save', async () => {
    const { engine, transport, advance } = fixture();
    await engine.load();
    engine.edit(1, { selected_option_id: 7 });
    advance(60000);
    transport.save.mockRejectedValueOnce(new Error('Offline'));
    await engine.submit(true);
    expect(transport.submit).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().lostUnsaved).toBe(true);
  });
  it('allows an explicit retry after an automatic submission loses its response', async () => {
    const { engine, transport, advance } = fixture();
    await engine.load();
    engine.edit(1, { selected_option_id: 7 });
    await engine.flush();
    advance(60000);
    transport.submit.mockRejectedValueOnce(new Error('Submission response lost'));
    await expect(engine.submit(true)).rejects.toThrow('Submission response lost');
    expect(engine.getSnapshot().submitting).toBe(false);
    expect(engine.getSnapshot().dirtyCount).toBe(0);
    expect(engine.getSnapshot().saveError.message).toBe('Submission response lost');
    await engine.submit(true);
    expect(transport.submit).toHaveBeenCalledTimes(2);
    expect(transport.save).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().result).toEqual({ id: 4, percentage: '50.00' });
  });
  it('deduplicates double submit and locks further edits while submitting', async () => {
    const { engine, transport } = fixture();
    await engine.load();
    const waiting = deferred();
    transport.submit.mockImplementation(() => waiting.promise);
    const first = engine.submit();
    const second = engine.submit();
    engine.edit(1, { selected_option_id: 7 });
    await vi.waitFor(() => expect(transport.submit).toHaveBeenCalledTimes(1));
    expect(engine.getSnapshot().dirtyCount).toBe(0);
    waiting.resolve({ id: 4 });
    await Promise.all([first, second]);
  });
  it('does not roll back revision when an earlier refresh finishes after a save', async () => {
    const { engine, transport, attempt } = fixture();
    await engine.load();
    const refresh = deferred();
    transport.get.mockImplementationOnce(() => refresh.promise);
    const refreshing = engine.refresh();
    engine.edit(1, { selected_option_id: 7 });
    await engine.flush();
    refresh.resolve({ attempt });
    await refreshing;
    expect(engine.getSnapshot().attempt.answer_revision).toBe(1);
  });
  it('respects Retry-After before another save request', async () => {
    const { engine, transport, advance } = fixture();
    await engine.load();
    engine.edit(1, { selected_option_id: 7 });
    transport.save.mockRejectedValueOnce(
      Object.assign(new Error('Rate limited'), { retryAfter: 30 }),
    );
    await expect(engine.flush()).rejects.toThrow();
    await expect(engine.flush()).rejects.toThrow('wait');
    expect(transport.save).toHaveBeenCalledTimes(1);
    advance(30000);
    await engine.flush();
    expect(transport.save).toHaveBeenCalledTimes(2);
  });
});
