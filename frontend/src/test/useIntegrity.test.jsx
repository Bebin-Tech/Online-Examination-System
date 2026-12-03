import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { useIntegrity } from '../hooks/useIntegrity';
import { useSession } from '../store/session';
import { api as post, get } from '../api/client';

vi.mock('../api/client', () => ({ get: vi.fn(), api: vi.fn() }));
let full = null;
beforeEach(() => {
  sessionStorage.clear();
  full = null;
  useSession.setState({ session: { user: { id: 9 } }, ready: true });
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => full });
  document.documentElement.requestFullscreen = vi.fn(async () => {
    full = document.documentElement;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  document.exitFullscreen = vi.fn(async () => {
    full = null;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  get.mockResolvedValue({ counts: {} });
  post.mockImplementation(async (_method, _path, { events }) => ({
    counts: Object.fromEntries(events.map((event) => [event.event_type, 1])),
    accepted_event_ids: events.map((event) => event.client_event_id),
  }));
});
afterEach(() => {
  useSession.getState().clear();
  vi.clearAllMocks();
});
function Harness({ active = true }) {
  const scope = useRef(null);
  const integrity = useIntegrity(7, active, scope);
  return (
    <>
      <div ref={scope} data-testid="exam">
        <p>Exam text</p>
        <button onClick={integrity.enterFullscreen}>Fullscreen</button>
        <span data-testid="pending">{integrity.pending}</span>
        <span data-testid="warning">{integrity.warningCount}</span>
        <span>{integrity.lastWarning}</span>
        <span>{integrity.fullscreenError}</span>
        <button onClick={() => integrity.queue.flush().catch(() => {})}>Sync</button>
      </div>
      <div data-testid="outside">Outside examination</div>
    </>
  );
}
describe('browser activity listeners', () => {
  it('counts a hidden transition once and records no repeated hidden notification', async () => {
    render(<Harness />);
    act(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0][2].events).toHaveLength(1);
    expect(post.mock.calls[0][2].events[0].event_type).toBe('tab_hidden');
  });
  it('blocks copy/cut/paste/context-menu only inside an active examination', () => {
    render(<Harness />);
    for (const name of ['copy', 'cut', 'paste', 'contextmenu']) {
      const inside = new Event(name, { bubbles: true, cancelable: true });
      fireEvent(screen.getByTestId('exam'), inside);
      expect(inside.defaultPrevented).toBe(true);
      const outside = new Event(name, { bubbles: true, cancelable: true });
      fireEvent(screen.getByTestId('outside'), outside);
      expect(outside.defaultPrevented).toBe(false);
    }
  });
  it('does not restrict interactions when the attempt is inactive', () => {
    render(<Harness active={false} />);
    const event = new Event('copy', { bubbles: true, cancelable: true });
    fireEvent(screen.getByTestId('exam'), event);
    expect(event.defaultPrevented).toBe(false);
  });
  it('records exits only after actual fullscreen entry', async () => {
    render(<Harness />);
    fireEvent(document, new Event('fullscreenchange'));
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen', exact: true }));
    await waitFor(() => expect(document.documentElement.requestFullscreen).toHaveBeenCalled());
    await act(async () => {
      await document.exitFullscreen();
    });
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0][2].events[0].event_type).toBe('fullscreen_exit');
  });
  it('handles denied fullscreen without recording a false exit', async () => {
    document.documentElement.requestFullscreen.mockRejectedValueOnce(new Error('Denied'));
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen', exact: true }));
    expect(await screen.findByText(/Fullscreen could not be opened/)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
  it('records an exit even when the browser entry change event is delayed', async () => {
    document.documentElement.requestFullscreen.mockImplementationOnce(async () => {
      full = document.documentElement;
    });
    render(<Harness />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Fullscreen', exact: true }));
    });
    await act(async () => {
      await document.exitFullscreen();
    });
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post.mock.calls[0][2].events[0].event_type).toBe('fullscreen_exit');
  });
  it('removes listeners and exits owned fullscreen without warning after deactivation', async () => {
    const view = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen', exact: true }));
    await waitFor(() => expect(full).toBe(document.documentElement));
    view.rerender(<Harness active={false} />);
    const event = new Event('paste', { bubbles: true, cancelable: true });
    fireEvent(screen.getByTestId('exam'), event);
    expect(event.defaultPrevented).toBe(false);
    expect(document.exitFullscreen).toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
});
