import { describe, expect, it } from 'vitest';
import { password, withConfirmation } from '../utils/validation';
import { clock, number, safeReturn } from '../utils/format';

describe('validation and display boundaries', () => {
  it('preserves two-place marking deductions and score percentages', () => {
    expect(number('0.25')).toBe(
      new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(0.25),
    );
    expect(number('39.96')).toBe(
      new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(39.96),
    );
  });
  it('matches PHP password character and byte constraints', () => {
    expect(password.safeParse('a'.repeat(12)).success).toBe(true);
    expect(password.safeParse('a'.repeat(11)).success).toBe(false);
    expect(password.safeParse('🙂'.repeat(12)).success).toBe(true);
    expect(password.safeParse('🙂'.repeat(19)).success).toBe(false);
    expect(password.safeParse('a'.repeat(12) + '\0').success).toBe(false);
  });
  it('rejects mismatched confirmation', () => {
    expect(
      withConfirmation({}).safeParse({
        password: 'long-password-123',
        password_confirmation: 'different-password',
      }).success,
    ).toBe(false);
  });
  it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/\tevil.test'])(
    'rejects external or ambiguous return destination %s',
    (value) => {
      expect(safeReturn(value)).toBe('/dashboard');
    },
  );
  it('retains valid local destination', () =>
    expect(safeReturn('/attempts/4')).toBe('/attempts/4'));
  it('bounds return destinations to known routes and a safe length', () => {
    expect(safeReturn('/not-an-app-route')).toBe('/dashboard');
    expect(safeReturn('/exams?search=' + 'a'.repeat(2048))).toBe('/dashboard');
    expect(safeReturn('/exams?subject=Banking')).toBe('/exams?subject=Banking');
  });
  it('formats deadlines without a negative second or early zero', () => {
    expect(clock(1)).toBe('00:01');
    expect(clock(-100)).toBe('00:00');
    expect(clock(3600000)).toBe('01:00:00');
  });
});
