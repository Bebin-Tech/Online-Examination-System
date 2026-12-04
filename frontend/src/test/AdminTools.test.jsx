import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { canonicalCsv, csvColumns, parseCsv } from '../features/admin/csv';
import {
  questionAnalysis,
  scoreDistribution,
  attemptDays,
  difficultySummary,
} from '../features/admin/metrics';
import { FormattedText } from '../components/shared/FormattedText';
import {
  ExamQuickActions,
  QuestionOrder,
  BankBulkActions,
  questionPayload,
} from '../features/admin/actions';
import { AdminTable } from '../features/admin/ui';
import { AdminExamEditor } from '../pages/admin/Exams';
import { StudentDetailDrawer, AttemptReviewDrawer } from '../pages/admin/Insights';
import { api, get, post } from '../api/client';
import { adminFixtures } from '../features/admin/preview';
import { previewResult } from '../features/student/preview';

vi.mock('../api/client', () => ({
  api: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  client: { defaults: {} },
}));
const mapping = Object.fromEntries(csvColumns.map((key, index) => [key, String(index)]));
const header = csvColumns.join(',');
const row =
  'Accountancy,easy,"Why, exactly?",Asset,Debt,Cost,Income,A,"First line\nSecond ""line""",2,0.25';
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});
function mount(element, path = '/admin') {
  return render(<MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>);
}

describe('CSV mapping boundary', () => {
  it('round-trips quoted multiline questions and escaped quotes into canonical columns', () => {
    const parsed = parseCsv('\uFEFF' + header + '\r\n' + row + '\r\n');
    expect(parsed.rows[0][2]).toBe('Why, exactly?');
    expect(parsed.rows[0][8]).toBe('First line\nSecond "line"');
    expect(parseCsv(canonicalCsv(parsed, mapping))).toEqual(parsed);
  });
  it('maps reordered source columns and permits omitted optional columns', () => {
    const parsed = parseCsv(
      'level,topic,prompt,A,B,C,D,correct\nmedium,Banking,Reserve?,Cash,Loan,Cost,Tax,A',
    );
    const custom = {
      ...Object.fromEntries(csvColumns.map((key) => [key, ''])),
      subject: '1',
      difficulty: '0',
      question: '2',
      option_a: '3',
      option_b: '4',
      option_c: '5',
      option_d: '6',
      correct_option: '7',
    };
    const result = parseCsv(canonicalCsv(parsed, custom));
    expect(result.headers).toEqual(csvColumns);
    expect(result.rows[0]).toEqual([
      'Banking',
      'medium',
      'Reserve?',
      'Cash',
      'Loan',
      'Cost',
      'Tax',
      'A',
      '',
      '',
      '',
    ]);
  });
  it.each(['a,b\n"unfinished,b', 'a,b\n"closed"x,b', 'a,b\none', 'a,b\na"b,c'])(
    'rejects malformed input %s',
    (value) => expect(() => parseCsv(value)).toThrow(),
  );
  it('rejects more than 500 rows, duplicate mappings and invalid source indexes', () => {
    expect(() => parseCsv('a\n' + Array(501).fill('b').join('\n'))).toThrow(/500/);
    const parsed = parseCsv(header + '\n' + row);
    expect(() => canonicalCsv(parsed, { ...mapping, subject: '' })).toThrow(/required/);
    expect(() => canonicalCsv(parsed, { ...mapping, subject: '1' })).toThrow(/at most once/);
    expect(() => canonicalCsv(parsed, { ...mapping, subject: '99' })).toThrow(/valid source/);
  });
});
describe('scoped administrator metrics', () => {
  it('includes 100 percent in the final histogram bin', () => {
    const bins = scoreDistribution([
      { percentage: '0' },
      { percentage: '9.99' },
      { percentage: '10' },
      { percentage: '100' },
    ]);
    expect(bins[0].value).toBe(2);
    expect(bins[1].value).toBe(1);
    expect(bins[9].value).toBe(1);
  });
  it('separates historical question wording and sorts UTC submission days', () => {
    const question = { question_id: 1, prompt: 'Asset?', difficulty: 'easy', state: 'correct' };
    const items = questionAnalysis([
      { review: [question] },
      { review: [{ ...question, state: 'wrong' }] },
      { review: [{ ...question, prompt: 'New wording' }] },
    ]);
    expect(items.map((item) => item.value)).toEqual([50, 100]);
    expect(
      difficultySummary([{ review: [question, { ...question, state: 'unanswered' }] }]),
    ).toEqual([{ name: 'easy', value: 50 }]);
    expect(
      attemptDays([
        { submitted_at: '2026-12-02T01:00:00Z' },
        { submitted_at: '2026-12-01T23:00:00Z' },
        { submitted_at: '2026-12-02T02:00:00Z' },
      ]),
    ).toEqual([
      { name: '2026-12-01', value: 1 },
      { name: '2026-12-02', value: 2 },
    ]);
  });
});
it('renders formatting while keeping HTML and executable URLs as literal text', () => {
  const { container } = render(
    <FormattedText>
      {'**Asset** *benefit* `cash`\n<img src=x onerror=alert(1)> [bad](javascript:alert(1))'}
    </FormattedText>,
  );
  expect(container.querySelector('strong')).toHaveTextContent('Asset');
  expect(container.querySelector('em')).toHaveTextContent('benefit');
  expect(container.querySelector('code')).toHaveTextContent('cash');
  expect(container.querySelector('img, a, script')).toBeNull();
  expect(container).toHaveTextContent('<img src=x onerror=alert(1)>');
});
describe('exam copy and reorder safety', () => {
  it('copies a question without source identifiers or position', () => {
    const source = adminFixtures().questions[0];
    const body = questionPayload(source, 25);
    expect(body.exam_id).toBe(25);
    expect(body.id).toBeUndefined();
    expect(body.position).toBeUndefined();
    expect(body.options[0]).toEqual({ text: source.options[0].text, is_correct: true });
  });
  it('creates a draft then stops on an uncertain question copy without automatic replay', async () => {
    const fixtures = adminFixtures();
    get.mockResolvedValue({ items: fixtures.questions.slice(0, 2), pagination: { total: 2 } });
    post
      .mockResolvedValueOnce({ exam: { id: 80 } })
      .mockRejectedValueOnce(new Error('Connection lost'));
    const user = userEvent.setup();
    mount(<ExamQuickActions exam={fixtures.exams[0]} onSaved={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Duplicate' }));
    await user.click(screen.getByRole('button', { name: 'Create draft copy' }));
    expect(await screen.findByRole('link', { name: 'Review draft #80' })).toHaveAttribute(
      'href',
      '/admin/exams/80/edit',
    );
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][1]).toMatchObject({ status: 'draft' });
    expect(screen.getByRole('button', { name: 'Create draft copy' })).toBeDisabled();
  });
  it('reorders with keyboard buttons and sends only changed position values', async () => {
    api.mockResolvedValue({});
    const onSaved = vi.fn();
    const user = userEvent.setup();
    mount(
      <QuestionOrder
        items={[
          { id: 1, position: 3, prompt: 'Asset' },
          { id: 2, position: 7, prompt: 'Debt' },
        ]}
        onSaved={onSaved}
      />,
    );
    await user.click(screen.getByText('Arrange displayed questions'));
    await user.click(screen.getByRole('button', { name: 'Move question 2 up' }));
    await user.click(screen.getByRole('button', { name: 'Save question order' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(api.mock.calls).toEqual([
      ['PUT', '/admin/questions/2', { position: 3 }],
      ['PUT', '/admin/questions/1', { position: 7 }],
    ]);
  });
});
it('validates wizard steps and submits a full draft through the existing endpoint', async () => {
  post.mockResolvedValue({ exam: { id: 88 } });
  const user = userEvent.setup();
  mount(
    <Routes>
      <Route path="/admin/exams/new" element={<AdminExamEditor />} />
      <Route path="/admin/exams/88/edit" element={<h1>Draft saved</h1>} />
    </Routes>,
    '/admin/exams/new',
  );
  await user.click(await screen.findByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('This field is required.')).toBeVisible();
  expect(post).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText('Title'), 'Banking readiness');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await user.clear(screen.getByLabelText('Duration (minutes)'));
  await user.type(screen.getByLabelText('Duration (minutes)'), '0');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByRole('heading', { name: 'Schedule' })).toBeVisible();
  await user.clear(screen.getByLabelText('Duration (minutes)'));
  await user.type(screen.getByLabelText('Duration (minutes)'), '25');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByRole('heading', { name: 'Review and publish' })).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Save examination' }));
  await screen.findByRole('heading', { name: 'Draft saved' });
  expect(post).toHaveBeenCalledWith(
    '/admin/exams',
    expect.objectContaining({
      title: 'Banking readiness',
      duration_minutes: 25,
      status: 'draft',
      negative_marks: '0.00',
    }),
  );
});
it('shows student detail errors with retry instead of an endless skeleton', async () => {
  get.mockRejectedValue(new Error('Directory unavailable'));
  mount(
    <StudentDetailDrawer
      student={{ id: 10, name: 'Test student', email: 'student@example.test' }}
      onClose={vi.fn()}
    />,
  );
  expect(await screen.findByText('Directory unavailable')).toBeVisible();
  expect(screen.getByRole('button', { name: /Try again|Retry/i })).toBeVisible();
});
it('loads an attempt review with stored timing and activity counts', async () => {
  get.mockResolvedValue({
    ...previewResult(101),
    student: { id: 999, name: 'Maya', email: 'maya@example.test' },
    integrity_events: [{ event_type: 'tab_hidden', count: 2 }],
  });
  mount(<AttemptReviewDrawer id={101} onClose={vi.fn()} />);
  expect(await screen.findByRole('list', { name: 'Attempt timeline' })).toBeVisible();
  expect(get).toHaveBeenCalledWith('/admin/results/101', undefined, expect.any(AbortSignal));
  expect(screen.getByText('Tab left / hidden')).toBeVisible();
});

it('uses controlled server sorting without locally reordering result rows', async () => {
  const onSort = vi.fn();
  const user = userEvent.setup();
  mount(
    <AdminTable
      columnKeys={['student_name', 'percentage']}
      sort={{ key: 'percentage', direction: 'desc' }}
      onSort={onSort}
    >
      <thead>
        <tr>
          <th>Student</th>
          <th>Score</th>
        </tr>
      </thead>
      <tbody>
        <tr key="1">
          <td>Zoe</td>
          <td>90</td>
        </tr>
        <tr key="2">
          <td>Alex</td>
          <td>60</td>
        </tr>
      </tbody>
    </AdminTable>,
  );
  await user.click(screen.getByRole('button', { name: 'Student', exact: true }));
  expect(onSort).toHaveBeenCalledWith({ key: 'student_name', direction: 'asc' });
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Zoe');
});

it('requires confirmation and copies only selected bank questions to the chosen examination', async () => {
  const source = adminFixtures().questions[0];
  const onComplete = vi.fn();
  const user = userEvent.setup();
  get.mockImplementation((path) =>
    Promise.resolve(
      path === '/admin/exams'
        ? { items: adminFixtures().exams, pagination: { page: 1, per_page: 20, total: 6 } }
        : { question: source },
    ),
  );
  post.mockResolvedValue({ question: { id: 70 } });
  mount(<BankBulkActions selected={[1]} onComplete={onComplete} />);
  await waitFor(() => expect(screen.getByLabelText('Add to examination')).toBeEnabled());
  await user.selectOptions(screen.getByLabelText('Add to examination'), '2');
  await user.click(screen.getByRole('button', { name: 'Add selected questions' }));
  expect(post).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Confirm question copies' }));
  await waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
  expect(post).toHaveBeenCalledWith(
    '/admin/questions',
    expect.objectContaining({ exam_id: 2, prompt: source.prompt }),
  );
});
