export function displayName(value = '') {
  return value
    .trim()
    .replace(/(^|[\s-])(\p{L})/gu, (_, boundary, letter) => boundary + letter.toLocaleUpperCase());
}
export function counted(value, singular, plural = `${singular}s`) {
  return `${value} ${Number(value) === 1 ? singular : plural}`;
}
// Zero marks alone do not mean that a student skipped the exam: negative marking may floor a score.
export function noAnswersSubmitted(result) {
  if (Array.isArray(result.review) && result.review.length)
    return result.review.every((question) => question.selected_option_id == null);
  return (
    result.correct != null &&
    result.wrong != null &&
    result.unanswered > 0 &&
    Number(result.correct) + Number(result.wrong) === 0
  );
}
export function scoreChange(results) {
  const latest = [...results].sort(
    (a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at) || b.id - a.id,
  );
  if (latest.length < 2) return 'Complete two exams to compare scores';
  const change = Number(latest[0].percentage) - Number(latest[1].percentage);
  if (!Number.isFinite(change)) return 'Compare your recent results';
  return `${change > 0 ? '+' : ''}${Math.round(change * 100) / 100} percentage points vs previous attempt`;
}
