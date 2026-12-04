export function cn(...values) {
  return values.filter(Boolean).join(' ');
}
export function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, Number(value) || 0));
}
