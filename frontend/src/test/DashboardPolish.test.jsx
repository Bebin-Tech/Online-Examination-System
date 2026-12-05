import { beforeEach, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { get } from '../api/client';
import { Dashboard } from '../pages/Dashboard';
import { useSession } from '../store/session';
import { previewExams, previewResults, previewResult } from '../features/student/preview';
import { useExamNotifications } from '../features/student/ExamNotifications';
import { SubmissionNote } from '../features/student/SubmissionNote';
import { counted, displayName, noAnswersSubmitted, scoreChange } from '../utils/presentation';

vi.mock('../api/client', () => ({ get: vi.fn(), client: { defaults: {} } }));
vi.mock('../components/shared/ChartCard', () => ({
  ChartCard: ({ title, series = [], data = [] }) => (
    <section>
      <h3>{title}</h3>
      <p>{series.map((item) => item.name).join(', ')}</p>
      <span>{data.map((item) => item.passMark).join(',')}</span>
    </section>
  ),
}));
const list = (items) => ({
  items,
  pagination: { page: 1, total: items.length, per_page: 100 },
  server_now: new Date().toISOString(),
});
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useSession.setState({ session: { user: { id: 20, name: 'bebin', role: 'student' } } });
  get.mockImplementation(async (path, params) => {
    if (path === '/my-stats')
      return {
        completed_attempts: 2,
        passed_attempts: 1,
        average_percentage: '21.88',
        best_percentage: '43.75',
        pass_rate: '50',
      };
    if (path === '/my-results') return list(previewResults().slice(0, 2));
    if (path === '/exams')
      return list(
        previewExams().filter(
          (item) => !params?.availability || item.availability === params.availability,
        ),
      );
    if (path.match(/^\/attempts\/\d+\/result$/)) return previewResult(path.split('/')[2]);
    throw Error('Unexpected request');
  });
});
function mount(node) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}
it('capitalizes display names, keeps deliberate internal casing and pluralizes correctly', () => {
  expect(displayName('bebin')).toBe('Bebin');
  expect(displayName('anna-marie McDonald')).toBe('Anna-Marie McDonald');
  expect(counted(1, 'passed attempt')).toBe('1 passed attempt');
  expect(counted(2, 'passed attempt')).toBe('2 passed attempts');
});
it('does not label a zero from wrong answers as an empty submission', () => {
  expect(noAnswersSubmitted({ score: 0 })).toBe(false);
  expect(noAnswersSubmitted({ correct: 0, wrong: 2, unanswered: 0 })).toBe(false);
  expect(noAnswersSubmitted({ correct: 0, wrong: 0, unanswered: 2 })).toBe(true);
  expect(
    scoreChange([
      { id: 1, submitted_at: '2026-12-01', percentage: 20 },
      { id: 2, submitted_at: '2026-12-02', percentage: 32 },
    ]),
  ).toBe('+12 percentage points vs previous attempt');
});
it('puts resume above clickable metrics and shows actual pass-mark data', async () => {
  mount(<Dashboard />);
  expect(await screen.findByRole('heading', { name: 'Good to see you, Bebin.' })).toBeVisible();
  const resume = await screen.findByRole('link', { name: 'Continue exam' });
  const stats = screen.getByRole('link', { name: 'Exams completed: 2. View results' });
  expect(resume.compareDocumentPosition(stats) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(stats).toHaveAttribute('href', '/results');
  expect(screen.getByText('1 passed attempt · View results')).toBeVisible();
  expect(await screen.findByText('Score, Pass mark')).toBeVisible();
});
it('offers a real next exam above metrics when there is no active attempt', async () => {
  const original = get.getMockImplementation();
  get.mockImplementation((path, params, ...rest) =>
    path === '/exams' && params.availability === 'in_progress'
      ? Promise.resolve(list([]))
      : original(path, params, ...rest),
  );
  mount(<Dashboard />);
  const start = await screen.findByRole('link', { name: 'Start exam' });
  expect(start).toHaveAttribute('href', '/exams/1');
  expect(
    start.compareDocumentPosition(
      screen.getByRole('link', { name: 'Exams completed: 2. View results' }),
    ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
it('confirms empty-answer metadata before flagging a zero-score result', async () => {
  get.mockResolvedValue({
    ...previewResult(1),
    review: [{ selected_option_id: null }, { selected_option_id: null }],
  });
  mount(<SubmissionNote item={{ id: 1, score: 0 }} />);
  expect(await screen.findByText('No answers submitted')).toBeVisible();
  expect(get).toHaveBeenCalledWith('/attempts/1/result', undefined, expect.any(AbortSignal));
});
it('acknowledges real open-exam notices and detects an updated opening time', async () => {
  let exams = [previewExams()[0]];
  get.mockImplementation(async () => list(exams));
  function Example() {
    const [open, setOpen] = useState(false);
    const notices = useExamNotifications(20, open);
    return (
      <>
        <output aria-label="Unread">{notices.unread}</output>
        <button onClick={() => setOpen(true)}>Read notices</button>
        <button onClick={() => setOpen(false)}>Close notices</button>
      </>
    );
  }
  mount(<Example />);
  await waitFor(() => expect(screen.getByLabelText('Unread')).toHaveTextContent('1'));
  await userEvent.click(screen.getByRole('button', { name: 'Read notices' }));
  await waitFor(() => expect(screen.getByLabelText('Unread')).toHaveTextContent('0'));
  await userEvent.click(screen.getByRole('button', { name: 'Close notices' }));
  exams = [{ ...exams[0], starts_at: '2026-12-07T00:00:00Z' }];
  act(() => window.dispatchEvent(new Event('focus')));
  await waitFor(() => expect(screen.getByLabelText('Unread')).toHaveTextContent('1'));
});
