import { z } from 'zod';
export const email = z.string().trim().email('Enter a valid email address.').max(254);
export const name = z
  .string()
  .trim()
  .min(2, 'Use at least 2 characters.')
  .max(120)
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Remove control characters.');
export const password = z
  .string()
  .refine((value) => Array.from(value).length >= 12, 'Use at least 12 characters.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Use at most 72 UTF-8 bytes.')
  .refine((value) => !value.includes('\0'), 'Null characters are not allowed.');
export const credentials = z.object({ email, password: z.string().min(1, 'Enter your password.') });
export function withConfirmation(shape) {
  return z
    .object({ ...shape, password, password_confirmation: z.string() })
    .refine((value) => value.password === value.password_confirmation, {
      path: ['password_confirmation'],
      message: 'Passwords must match.',
    });
}
