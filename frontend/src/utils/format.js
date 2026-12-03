export const subjects = [
  'Accountancy',
  'Economics',
  'Business Studies',
  'Taxation',
  'Auditing',
  'Banking',
];
export const number = (value, places = 2) =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: places }).format(Number(value || 0));
export const date = (value) =>
  value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value),
      )
    : 'No schedule limit';
export function clock(milliseconds) {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(total / 3600) ? `${String(Math.floor(total / 3600)).padStart(2, '0')}:` : ''}${String(Math.floor(total / 60) % 60).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
export function safeReturn(value) {
  return typeof value === 'string' &&
    value.length <= 2048 &&
    /^\/(?:dashboard|exams(?:\/[1-9]\d*)?|attempts\/[1-9]\d*(?:\/result)?|results|profile)(?:\?[^#]*)?$/.test(
      value,
    ) &&
    !value.includes('\\') &&
    !/[\u0000-\u001f]/.test(value)
    ? value
    : '/dashboard';
}
export function formError(error, setError) {
  Object.entries(error.fields || {}).forEach(([field, messages]) => {
    setError(field, {
      type: 'server',
      message: Array.isArray(messages) ? messages.join(' ') : String(messages),
    });
  });
  setError('root', {
    message:
      error.message +
      (error.retryAfter ? ` Wait ${error.retryAfter} seconds before retrying.` : ''),
  });
}
