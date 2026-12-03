import { describe, expect, it } from 'vitest';
import { examBody, examSchema, questionBody, questionSchema, toLocalInput } from '../utils/admin';

const exam = {
  title: 'Commerce practice',
  description: '',
  instructions: '',
  starts_at: '2026-12-03T10:00:00',
  ends_at: '2026-12-03T11:00:00',
  duration_minutes: '30',
  attempt_limit: '2',
  pass_percentage: '40.00',
  marks_per_question: '2.00',
  negative_marks: '0.25',
  negative_marking_enabled: true,
  shuffle_questions: true,
  shuffle_options: true,
  is_active: true,
  status: 'draft',
};
const question = {
  exam_id: '1',
  subject: 'Accountancy',
  difficulty: 'easy',
  prompt: 'Which statement reports financial position?',
  explanation: 'A balance sheet reports assets, liabilities, and equity.',
  position: '',
  marks_override: '',
  negative_marks_override: '',
  is_active: true,
  correct_index: '0',
  options: [
    { text: 'Balance sheet' },
    { text: 'Sales journal' },
    { text: 'Cash book' },
    { text: 'Trial balance' },
  ],
};
describe('Admin authoring contracts', () => {
  it('coerces integers but retains exact decimal strings', () => {
    const data = examBody(examSchema.parse(exam));
    expect(data.duration_minutes).toBe(30);
    expect(data.attempt_limit).toBe(2);
    expect(data.negative_marks).toBe('0.25');
    expect(data.starts_at).toBe(new Date(exam.starts_at).toISOString());
  });
  it('round trips local time with seconds and an explicit UTC API timestamp', () => {
    const iso = '2026-12-03T10:42:19Z';
    expect(new Date(toLocalInput(iso)).toISOString()).toBe(new Date(iso).toISOString());
  });
  it('rejects inverted schedules and penalties above marks', () => {
    expect(examSchema.safeParse({ ...exam, ends_at: exam.starts_at }).success).toBe(false);
    expect(examSchema.safeParse({ ...exam, negative_marks: '2.01' }).success).toBe(false);
  });
  it('requires a zero penalty when negative marking is off', () =>
    expect(examSchema.safeParse({ ...exam, negative_marking_enabled: false }).success).toBe(false));
  it('rejects fractional durations and excess decimal places', () => {
    expect(examSchema.safeParse({ ...exam, duration_minutes: '1.5' }).success).toBe(false);
    expect(examSchema.safeParse({ ...exam, pass_percentage: '40.001' }).success).toBe(false);
  });
  it('deactivates archived examinations and strips read-only fields', () => {
    const data = examBody(examSchema.parse({ ...exam, status: 'archived', id: 1 }));
    expect(data.is_active).toBe(false);
    expect(data).not.toHaveProperty('id');
  });
  it('builds exactly four options with a single correct answer and no database IDs', () => {
    const data = questionBody(
      questionSchema.parse({
        ...question,
        options: question.options.map((option) => ({ ...option, id: 99, position: 1 })),
      }),
    );
    expect(data.options.filter((option) => option.is_correct)).toHaveLength(1);
    expect(data.options[0]).toEqual({ text: 'Balance sheet', is_correct: true });
    expect(data).not.toHaveProperty('correct_index');
    expect(data).not.toHaveProperty('position');
    expect(data.marks_override).toBeNull();
    expect(data.negative_marks_override).toBeNull();
  });
  it('rejects duplicate trimmed options and invalid correct answer indices', () => {
    expect(
      questionSchema.safeParse({
        ...question,
        options: question.options.map(() => ({ text: ' Same ' })),
      }).success,
    ).toBe(false);
    expect(questionSchema.safeParse({ ...question, correct_index: '4' }).success).toBe(false);
  });
  it('rejects invalid subjects and marking override relationships', () => {
    expect(questionSchema.safeParse({ ...question, subject: 'Physics' }).success).toBe(false);
    expect(
      questionSchema.safeParse({
        ...question,
        marks_override: '1.00',
        negative_marks_override: '1.25',
      }).success,
    ).toBe(false);
  });
  it('preserves a deliberately zero penalty override', () => {
    const data = questionBody(
      questionSchema.parse({ ...question, negative_marks_override: '0.00', position: '3' }),
    );
    expect(data.negative_marks_override).toBe('0.00');
    expect(data.position).toBe(3);
  });
});
