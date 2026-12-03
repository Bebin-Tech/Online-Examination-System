import { z } from 'zod';
import { subjects } from './format';

const plain = (maximum, required = false) =>
  z
    .string()
    .trim()
    .max(maximum)
    .refine(
      (value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value),
      'Remove control characters.',
    )
    .refine((value) => !required || value.length > 0, 'This field is required.');
const decimal = (minimum = 0, maximum = 99999.99) =>
  z
    .string()
    .regex(/^\d{1,5}(?:\.\d{1,2})?$/, 'Use a decimal with at most two places.')
    .refine(
      (value) => Number(value) >= minimum && Number(value) <= maximum,
      `Use a value between ${minimum} and ${maximum}.`,
    );
const localDate = z
  .string()
  .min(1, 'Choose a date and time.')
  .refine((value) => Number.isFinite(new Date(value).getTime()), 'Choose a valid date and time.');
export function toLocalInput(iso) {
  if (!iso) return '';
  const value = new Date(iso);
  if (!Number.isFinite(value.getTime())) return '';
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}
export const examSchema = z
  .object({
    title: plain(200, true),
    description: plain(4000),
    instructions: plain(8000),
    starts_at: localDate,
    ends_at: localDate,
    duration_minutes: z.coerce.number().int().min(1).max(480),
    attempt_limit: z.coerce.number().int().min(1).max(65535),
    pass_percentage: decimal(0, 100),
    marks_per_question: decimal(0.01),
    negative_marks: decimal(),
    negative_marking_enabled: z.boolean(),
    shuffle_questions: z.boolean(),
    shuffle_options: z.boolean(),
    is_active: z.boolean(),
    status: z.enum(['draft', 'published', 'archived']),
  })
  .superRefine((value, ctx) => {
    if (new Date(value.ends_at) <= new Date(value.starts_at))
      ctx.addIssue({
        code: 'custom',
        path: ['ends_at'],
        message: 'Closing time must follow opening time.',
      });
    if (
      Number(value.negative_marks) > Number(value.marks_per_question) ||
      (!value.negative_marking_enabled && Number(value.negative_marks) !== 0)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['negative_marks'],
        message: 'Penalty cannot exceed marks and must be zero when disabled.',
      });
  });
export function examBody(value) {
  return {
    ...value,
    starts_at: new Date(value.starts_at).toISOString(),
    ends_at: new Date(value.ends_at).toISOString(),
    is_active: value.status === 'archived' ? false : value.is_active,
  };
}
const optionalDecimal = (min) => z.union([z.literal(''), decimal(min)]);
export const questionSchema = z
  .object({
    exam_id: z.coerce.number().int().positive().max(999999999),
    subject: z.enum(subjects),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    prompt: plain(10000, true),
    explanation: plain(10000),
    position: z.union([z.literal(''), z.coerce.number().int().min(1).max(65535)]),
    marks_override: optionalDecimal(0.01),
    negative_marks_override: optionalDecimal(0),
    is_active: z.boolean(),
    options: z.array(z.object({ text: plain(1000, true) })).length(4),
    correct_index: z.coerce.number().int().min(0).max(3),
  })
  .superRefine((value, ctx) => {
    if (new Set(value.options.map((option) => option.text)).size !== 4)
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'All four options must be distinct.',
      });
    if (
      value.marks_override !== '' &&
      value.negative_marks_override !== '' &&
      Number(value.negative_marks_override) > Number(value.marks_override)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['negative_marks_override'],
        message: 'Penalty cannot exceed marks.',
      });
  });
export function questionBody(value) {
  const { correct_index, position, ...rest } = value;
  return {
    ...rest,
    ...(position !== '' && { position }),
    marks_override: value.marks_override === '' ? null : value.marks_override,
    negative_marks_override:
      value.negative_marks_override === '' ? null : value.negative_marks_override,
    options: value.options.map((option, index) => ({
      text: option.text,
      is_correct: index === correct_index,
    })),
  };
}
export function nonempty(values) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== '' && value != null),
  );
}
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const csvTemplate =
  'subject,difficulty,question,option_a,option_b,option_c,option_d,correct_option,explanation,marks,negative_marks\r\nAccountancy,easy,Which statement reports financial position?,Balance sheet,Trial balance,Cash book,Sales journal,A,A balance sheet reports assets liabilities and equity.,,\r\n';
