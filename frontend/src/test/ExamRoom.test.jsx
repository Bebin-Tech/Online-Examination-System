import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ExamRoom } from '../pages/ExamRoom';
import { useAttempt } from '../hooks/useAttempt';

const { flushIntegrity } = vi.hoisted(() => ({ flushIntegrity: vi.fn() }));
vi.mock('../hooks/useAttempt', () => ({ useAttempt: vi.fn() }));
vi.mock('../hooks/useIntegrity', () => ({
  useIntegrity: () => ({
    queue: { flush: flushIntegrity },
    counts: {},
    pending: 0,
    warningCount: 0,
    loaded: true,
    supported: false,
  }),
}));
let state, engine;
beforeEach(() => {
  flushIntegrity.mockReset().mockResolvedValue(undefined);
  state = {
    loading: false,
    error: null,
    remaining: 60000,
    dirtyCount: 0,
    conflict: false,
    submitting: false,
    attempt: {
      id: 4,
      attempt_number: 1,
      status: 'in_progress',
      exam: { title: 'Commerce foundations' },
      questions: [
        {
          id: 1,
          subject: 'Accountancy',
          prompt: 'What is an asset?',
          marks: '2.00',
          negative_marks: '0.50',
          selected_option_id: null,
          marked_for_review: false,
          options: [
            { id: 7, text: 'A controlled economic resource' },
            { id: 8, text: 'Only a payment' },
          ],
        },
        {
          id: 2,
          subject: 'Economics',
          prompt: 'What is demand?',
          marks: '2.00',
          negative_marks: '0.00',
          selected_option_id: 9,
          marked_for_review: true,
          options: [{ id: 9, text: 'Willingness and ability to buy' }],
        },
      ],
    },
  };
  engine = {
    edit: vi.fn(),
    flush: vi.fn(async () => {}),
    submit: vi.fn(async () => ({})),
    load: vi.fn(),
    getSnapshot: () => state,
  };
  useAttempt.mockReturnValue([state, engine]);
});
function mount() {
  return render(
    <RouterProvider
      router={createMemoryRouter([{ path: '/attempts/:id', element: <ExamRoom /> }], {
        initialEntries: ['/attempts/4'],
      })}
    />,
  );
}
describe('exam room interactions', () => {
  it('shows restored counts and routes a choice into the save coordinator', () => {
    mount();
    expect(screen.getByText('1 of 2 answered')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: /controlled economic/ }));
    expect(engine.edit).toHaveBeenCalledWith(1, { selected_option_id: 7 });
  });
  it('marks for review and navigates without submitting', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Mark for review' }));
    expect(engine.edit).toHaveBeenCalledWith(1, { marked_for_review: true });
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }));
    expect(screen.getByRole('heading', { name: 'What is demand?' })).toBeInTheDocument();
    expect(engine.submit).not.toHaveBeenCalled();
  });
  it('requires confirmation before manual submission', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Submit examination' }));
    expect(screen.getByRole('dialog', { name: 'Submit your examination?' })).toBeVisible();
    expect(engine.submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save and submit' }));
    await waitFor(() => expect(engine.submit).toHaveBeenCalledTimes(1));
  });
  it('disables answers and automatically submits at the deadline', async () => {
    state.remaining = 0;
    mount();
    expect(screen.getAllByRole('radio')[0]).toBeDisabled();
    await waitFor(() => expect(engine.submit).toHaveBeenCalledWith(true));
  });
  it('does not wait for stalled activity logging before automatic submission', async () => {
    state.remaining = 0;
    flushIntegrity.mockImplementation(() => new Promise(() => {}));
    mount();
    expect(screen.getAllByRole('radio')[0]).toBeDisabled();
    await waitFor(() => expect(engine.submit).toHaveBeenCalledWith(true));
    expect(flushIntegrity).toHaveBeenCalledTimes(1);
  });
  it('keeps failed-save status visible and offers a retry', async () => {
    state.dirtyCount = 1;
    state.saveError = new Error('Offline');
    mount();
    expect(screen.getByRole('alert')).toHaveTextContent('Offline');
    fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
    await waitFor(() => expect(engine.flush).toHaveBeenCalled());
  });
});
