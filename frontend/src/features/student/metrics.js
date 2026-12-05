export function subjectPerformance(results) {
  const sums = new Map();
  for (const result of results) {
    for (const item of result.subjects || []) {
      const current = sums.get(item.subject) || { subject: item.subject, score: 0, max: 0 };
      current.score += Number(item.score);
      current.max += Number(item.max_score);
      sums.set(item.subject, current);
    }
  }
  // Weight by possible marks, retain negative deductions, floor only the displayed percentage.
  return [...sums.values()].map((item) => ({
    ...item,
    value: item.max > 0 ? Math.round((Math.max(0, item.score) / item.max) * 10000) / 100 : 0,
  }));
}
export function performanceTrend(results) {
  return [...results]
    .sort((a, b) => Date.parse(a.submitted_at) - Date.parse(b.submitted_at) || a.id - b.id)
    .map((item) => ({
      id: item.id,
      name: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
        new Date(item.submitted_at),
      ),
      value: Number(item.percentage),
      passMark: item.pass_percentage == null ? null : Number(item.pass_percentage),
    }));
}
export function elapsedTime(result) {
  const start = Date.parse(result.started_at);
  const finish = Math.min(Date.parse(result.submitted_at), Date.parse(result.deadline_at));
  if (!Number.isFinite(start) || !Number.isFinite(finish)) return 'Unavailable';
  const seconds = Math.max(0, Math.floor((finish - start) / 1000));
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}
