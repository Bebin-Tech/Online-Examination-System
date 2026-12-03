import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useAttempt } from '../hooks/useAttempt';
import { clock } from '../utils/format';
import { api, get, post } from '../api/client';

vi.mock('../api/client', () => ({ api: vi.fn(), get: vi.fn(), post: vi.fn() }));
const attempt = {
  id: 4,
  status: 'in_progress',
  answer_revision: 0,
  server_now: '2026-12-03T10:00:00Z',
  deadline_at: '2026-12-03T10:00:12Z',
  questions: [{ id: 1, selected_option_id: null, marked_for_review: false }],
};
beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
  get.mockResolvedValue({ attempt: structuredClone(attempt) });
  api.mockImplementation(async (_method, _url, payload) => ({
    status: 'in_progress',
    server_now: '2026-12-03T10:00:10Z',
    deadline_at: attempt.deadline_at,
    answer_revision: payload.revision,
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});
function Harness() {
  const [state, engine] = useAttempt(4);
  return (
    <>
      <output aria-label="Countdown">{state.loading ? 'Loading' : clock(state.remaining)}</output>
      <button
        disabled={state.loading || state.remaining <= 0}
        onClick={() => engine.edit(1, { selected_option_id: 7 })}
      >
        Choose answer
      </button>
      <output aria-label="Unsaved changes">{state.dirtyCount}</output>
      <output aria-label="Selected option">
        {state.attempt?.questions[0].selected_option_id ?? 'None'}
      </output>
    </>
  );
}
async function mount() {
  const view = render(<Harness />);
  await act(async () => {});
  return view;
}
describe('server-synced timer and autosave lifecycle', () => {
  it('renders elapsed monotonic time and ignores a browser wall-clock jump', async () => {
    await mount();
    expect(screen.getByLabelText('Countdown')).toHaveTextContent('00:12');
    await act(async () => vi.advanceTimersByTimeAsync(3250));
    expect(screen.getByLabelText('Countdown')).toHaveTextContent('00:09');
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByLabelText('Countdown')).toHaveTextContent('00:09');
  });
  it('catches up on focus after missed background ticks without extending the deadline', async () => {
    await mount();
    vi.spyOn(performance, 'now').mockReturnValue(9000);
    await act(async () => fireEvent(window, new Event('focus')));
    expect(screen.getByLabelText('Countdown')).toHaveTextContent('00:03');
    expect(get).toHaveBeenCalledTimes(2);
  });
  it('autosaves at ten seconds, preserving the answer revision contract', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Choose answer' }));
    await act(async () => vi.advanceTimersByTimeAsync(9999));
    expect(api).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(api).toHaveBeenCalledWith('PUT', '/attempts/4/answer', {
      revision: 1,
      answers: [{ question_id: 1, selected_option_id: 7, marked_for_review: false }],
    });
    expect(screen.getByLabelText('Unsaved changes')).toHaveTextContent('0');
  });
  it('does not overwrite pending choices with a focus-triggered GET', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Choose answer' }));
    await act(async () => fireEvent(window, new Event('focus')));
    expect(get).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Selected option')).toHaveTextContent('7');
    expect(screen.getByLabelText('Unsaved changes')).toHaveTextContent('1');
  });
  it('clamps an expired countdown to zero and closes answer selection', async () => {
    await mount();
    await act(async () => vi.advanceTimersByTimeAsync(13000));
    expect(screen.getByLabelText('Countdown')).toHaveTextContent('00:00');
    expect(screen.getByRole('button', { name: 'Choose answer' })).toBeDisabled();
    expect(post).not.toHaveBeenCalled(); // ExamRoom owns submission; the timer hook does not invent a grade.
  });
  it('resyncs a clean attempt every thirty seconds', async () => {
    get.mockResolvedValue({
      attempt: { ...structuredClone(attempt), deadline_at: '2026-12-03T10:05:00Z' },
    });
    await mount();
    await act(async () => vi.advanceTimersByTimeAsync(30000));
    expect(get).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Countdown')).toHaveTextContent('04:30');
  });
  it('removes all timer and online/focus listeners on unmount', async () => {
    const view = await mount();
    expect(vi.getTimerCount()).toBe(3);
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    fireEvent(window, new Event('focus'));
    fireEvent(window, new Event('online'));
    await act(async () => vi.advanceTimersByTimeAsync(30000));
    expect(get).toHaveBeenCalledTimes(1);
  });
});
