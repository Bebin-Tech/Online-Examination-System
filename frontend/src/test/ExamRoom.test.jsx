import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ThemeProvider } from '../components/shared/ThemeProvider';
import { ExamRoom } from '../pages/ExamRoom';
import { api, get, post } from '../api/client';
import { useSession } from '../store/session';
import { useToasts } from '../store/toasts';

vi.mock('../api/client', () => ({ get: vi.fn(), api: vi.fn(), post: vi.fn() }));
let server;
let counts;
const timing = () => ({
  status: server.status,
  answer_revision: server.answer_revision,
  server_now: new Date().toISOString(),
  deadline_at: server.deadline_at,
});
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  useToasts.setState({ items: [] });
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'],
  });
  vi.setSystemTime(new Date('2026-12-04T10:00:00Z'));
  useSession.setState({
    session: { access_token: 'test-only', user: { id: 9, name: 'Test Student', role: 'student' } },
    ready: true,
  });
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  counts = {};
  server = {
    id: 4,
    status: 'in_progress',
    attempt_number: 1,
    answer_revision: 0,
    started_at: new Date().toISOString(),
    server_now: new Date().toISOString(),
    deadline_at: '2026-12-04T10:10:00Z',
    exam: { id: 1, title: 'Accountancy foundations' },
    questions: [
      {
        id: 1,
        prompt: 'Which statement describes an asset?',
        subject: 'Accountancy',
        difficulty: 'easy',
        marks: '2.00',
        negative_marks: '0.25',
        selected_option_id: null,
        marked_for_review: false,
        options: [
          { id: 11, text: 'A controlled economic resource' },
          { id: 12, text: 'An obligation to another party' },
          { id: 13, text: 'A reduction in equity' },
          { id: 14, text: 'Only a cash receipt' },
        ],
      },
      {
        id: 2,
        prompt: 'What is opportunity cost?',
        subject: 'Economics',
        difficulty: 'medium',
        marks: '2.00',
        negative_marks: '0.25',
        selected_option_id: null,
        marked_for_review: false,
        options: [
          { id: 21, text: 'The next best alternative forgone' },
          { id: 22, text: 'The total cost of production' },
        ],
      },
      {
        id: 3,
        prompt: 'Which is a current liability?',
        subject: 'Accountancy',
        difficulty: 'easy',
        marks: '2.00',
        negative_marks: '0.25',
        selected_option_id: null,
        marked_for_review: false,
        options: [
          { id: 31, text: 'Trade payables' },
          { id: 32, text: 'Equipment' },
        ],
      },
    ],
  };
  get.mockImplementation(async (url) =>
    url.endsWith('/integrity')
      ? { counts: { ...counts } }
      : { attempt: { ...structuredClone(server), server_now: new Date().toISOString() } },
  );
  api.mockImplementation(async (method, url, body) => {
    if (method === 'PUT') {
      for (const answer of body.answers) {
        Object.assign(
          server.questions.find((q) => q.id === answer.question_id),
          answer,
        );
      }
      server.answer_revision = body.revision;
      return timing();
    }
    for (const event of body.events) {
      counts[event.event_type] = (counts[event.event_type] || 0) + 1;
    }
    return {
      counts: { ...counts },
      accepted_event_ids: body.events.map((event) => event.client_event_id),
    };
  });
  post.mockResolvedValue({ id: 4, score: '2.00', percentage: '33.33' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
async function mount() {
  const router = createMemoryRouter(
    [
      { path: '/attempts/:id', element: <ExamRoom /> },
      { path: '/attempts/:id/result', element: <h1>Verified result destination</h1> },
      { path: '/results', element: <h1>Result history destination</h1> },
    ],
    { initialEntries: ['/attempts/4'] },
  );
  const view = render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  );
  await act(async () => {});
  return { ...view, router };
}
async function settle() {
  await act(async () => {});
}
function choose() {
  fireEvent.click(screen.getByRole('radio', { name: 'A controlled economic resource' }));
}
function saves() {
  return api.mock.calls.filter((call) => call[0] === 'PUT');
}

describe('Examination UI with the real attempt coordinator', () => {
  it('keeps an unsuccessful save visible and retries the retained revision', async () => {
    api.mockRejectedValueOnce(
      Object.assign(new Error('Save temporarily unavailable'), { status: 503 }),
    );
    await mount();
    choose();
    fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent('Save temporarily unavailable');
    expect(screen.queryByText('Saved', { exact: true })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
    await settle();
    expect(saves()).toHaveLength(2);
    expect(saves()[1][2]).toEqual(saves()[0][2]);
    expect(screen.getByText('Saved', { exact: true })).toBeInTheDocument();
  });
  it('finishes timeout after an already-running manual save fails at the deadline', async () => {
    server.deadline_at = '2026-12-04T10:00:05Z';
    let rejectSave;
    api.mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectSave = reject;
        }),
    );
    await mount();
    choose();
    fireEvent.click(screen.getByRole('button', { name: 'Submit exam', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and submit' }));
    await settle();
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    api.mockRejectedValue(new Error('Save still unavailable'));
    await act(async () => rejectSave(new Error('Manual save failed at deadline')));
    await settle();
    expect(post).toHaveBeenCalledExactlyOnceWith('/attempts/4/submit');
    expect(
      screen.getByRole('heading', { name: 'Verified result destination' }),
    ).toBeInTheDocument();
  });
  it('renders the server timer, readable options and no application navigation', async () => {
    await mount();
    expect(screen.getByRole('timer')).toHaveTextContent('10:00');
    expect(
      screen.getByRole('heading', { name: 'Which statement describes an asset?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).not.toBeChecked();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByText('Saved', { exact: true })).toBeInTheDocument();
  });
  it('autosaves at ten seconds and changes the indicator only after acknowledgement', async () => {
    await mount();
    choose();
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTimeAsync(9999));
    expect(saves()).toHaveLength(0);
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(saves()).toEqual([
      [
        'PUT',
        '/attempts/4/answer',
        {
          revision: 1,
          answers: [{ question_id: 1, selected_option_id: 11, marked_for_review: false }],
        },
      ],
    ]);
    expect(screen.getByText('Saved', { exact: true })).toBeInTheDocument();
  });
  it('supports number/letter shortcuts and ignores text fields and open dialogs', async () => {
    await mount();
    fireEvent.keyDown(window, { key: '2' });
    expect(screen.getByRole('radio', { name: 'An obligation to another party' })).toBeChecked();
    fireEvent.keyDown(window, { key: 'A' });
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).toBeChecked();
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, { key: '2' });
    input.remove();
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Submit exam', exact: true }));
    fireEvent.keyDown(window, { key: '2' });
    expect(
      screen.getByRole('radio', { name: 'A controlled economic resource', hidden: true }),
    ).toBeChecked();
    expect(post).not.toHaveBeenCalled();
  });
  it('marks, clears and preserves the original question order while navigating', async () => {
    await mount();
    choose();
    fireEvent.click(screen.getByRole('button', { name: 'Mark for review' }));
    expect(
      screen.getByRole('button', { name: 'Question 1, answered, marked for review' }),
    ).toHaveAttribute('aria-current', 'step');
    fireEvent.click(screen.getByRole('button', { name: 'Clear answer' }));
    expect(
      screen.getByRole('button', { name: 'Question 1, unanswered, marked for review' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    await settle();
    expect(screen.getByRole('heading', { name: 'What is opportunity cost?' })).toHaveFocus();
    expect(saves()[0][2].answers[0]).toMatchObject({
      selected_option_id: null,
      marked_for_review: true,
    });
  });
  it('uses a labeled question drawer and restores the selected question position', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Questions', exact: true }));
    const dialog = screen.getByRole('dialog', { name: 'Your questions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Question 2, unanswered' }));
    await settle();
    expect(screen.getByRole('heading', { name: 'What is opportunity cost?' })).toBeInTheDocument();
    expect(sessionStorage.getItem('commerce.question.v1:9:4')).toBe('2');
  });
  it('resumes saved choices and question position after a fresh mount', async () => {
    server.questions[1].selected_option_id = 21;
    sessionStorage.setItem('commerce.question.v1:9:4', '2');
    await mount();
    expect(screen.getByRole('heading', { name: 'What is opportunity cost?' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'The next best alternative forgone' })).toBeChecked();
    expect(post).not.toHaveBeenCalled();
  });
  it('requires confirmation, saves pending choices and submits exactly once', async () => {
    await mount();
    choose();
    fireEvent.click(screen.getByRole('button', { name: 'Submit exam', exact: true }));
    expect(post).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Submit your examination?' });
    expect(dialog).toHaveTextContent('Unanswered2');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save and submit' }));
    await settle();
    expect(
      screen.getByRole('heading', { name: 'Verified result destination' }),
    ).toBeInTheDocument();
    expect(saves()).toHaveLength(1);
    expect(post).toHaveBeenCalledExactlyOnceWith('/attempts/4/submit');
    expect(api.mock.invocationCallOrder[0]).toBeLessThan(post.mock.invocationCallOrder[0]);
  });
  it('locks answer changes during a pending submission and prevents double submits', async () => {
    let finish;
    post.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Submit exam', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Save and submit' }));
    await settle();
    expect(screen.getByRole('button', { name: 'Save and submit' })).toBeDisabled();
    expect(
      screen.getByRole('radio', { name: 'A controlled economic resource', hidden: true }),
    ).toBeDisabled();
    expect(post).toHaveBeenCalledTimes(1);
    await act(async () => finish({ id: 4 }));
    expect(
      screen.getByRole('heading', { name: 'Verified result destination' }),
    ).toBeInTheDocument();
  });
  it('automatically closes answering at zero, flushes the final choice and navigates only after grading responds', async () => {
    server.deadline_at = '2026-12-04T10:00:05Z';
    let finish;
    post.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await mount();
    choose();
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByRole('timer')).toHaveTextContent('00:00');
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).toBeDisabled();
    expect(
      screen.queryByRole('heading', { name: 'Verified result destination' }),
    ).not.toBeInTheDocument();
    expect(post).toHaveBeenCalledExactlyOnceWith('/attempts/4/submit');
    expect(saves()[0][2].answers[0].selected_option_id).toBe(11);
    await act(async () => finish({ id: 4, percentage: '33.33' }));
    expect(
      screen.getByRole('heading', { name: 'Verified result destination' }),
    ).toBeInTheDocument();
  });
  it('finalizes timeout even if the final save fails, preserving the lost-save notice', async () => {
    server.deadline_at = '2026-12-04T10:00:05Z';
    api.mockRejectedValue(new Error('Save unavailable'));
    await mount();
    choose();
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(post).toHaveBeenCalledExactlyOnceWith('/attempts/4/submit');
    expect(
      screen.getByRole('heading', { name: 'Verified result destination' }),
    ).toBeInTheDocument();
    expect(
      useToasts
        .getState()
        .items.some((item) => item.message.includes('only answers the server received')),
    ).toBe(true);
  });
  it('keeps timeout failures visible and retries without inventing a result', async () => {
    server.deadline_at = '2026-12-04T10:00:05Z';
    post.mockRejectedValueOnce(new Error('Submission unavailable'));
    await mount();
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByRole('button', { name: 'Retry submission' })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Verified result destination' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry submission' }));
    await settle();
    expect(
      screen.getByRole('heading', { name: 'Verified result destination' }),
    ).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
  });
  it('does not let an unresolved activity request delay timeout submission', async () => {
    server.deadline_at = '2026-12-04T10:00:05Z';
    api.mockImplementation(() => new Promise(() => {}));
    await mount();
    act(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await settle();
    expect(api).toHaveBeenCalledWith('POST', '/attempts/4/events', expect.any(Object), {
      timeout: 2000,
    });
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(
      screen.getByRole('heading', { name: 'Verified result destination' }),
    ).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
  });
  it('requires explicit confirmation before discarding a conflicted local answer', async () => {
    api.mockRejectedValue(Object.assign(new Error('Different revision'), { status: 409 }));
    await mount();
    choose();
    fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
    await settle();
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Reload saved answers' }));
    expect(
      screen.getByRole('dialog', { name: 'Reload the server’s saved answers?' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Discard local changes and reload' }));
    await settle();
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).not.toBeChecked();
    expect(
      screen.getByRole('radio', { name: 'A controlled economic resource' }),
    ).not.toBeDisabled();
  });
  it('shows offline status without discarding a pending selection', async () => {
    await mount();
    choose();
    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByText('You’re offline')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Submit exam', exact: true })).toBeDisabled();
    expect(screen.getByText('1 unsaved change')).toBeInTheDocument();
  });
  it('shows a new focus warning for repeated events with identical messages', async () => {
    await mount();
    for (let i = 0; i < 2; i++) {
      act(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await settle();
      expect(screen.getByRole('dialog', { name: 'Keep your focus here.' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Continue examination' }));
      act(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await settle();
    }
    expect(counts.tab_hidden).toBe(2);
  });
  it('blocks navigation until pending answers are saved or the student stays', async () => {
    const { router } = await mount();
    choose();
    await act(async () => {
      router.navigate('/results');
    });
    expect(screen.getByRole('dialog', { name: 'Leave this examination?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stay here' }));
    expect(screen.getByRole('radio', { name: 'A controlled economic resource' })).toBeChecked();
    await act(async () => {
      router.navigate('/results');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save and leave' }));
    await settle();
    expect(screen.getByRole('heading', { name: 'Result history destination' })).toBeInTheDocument();
    expect(saves()).toHaveLength(1);
  });
});
