export function attemptDays(items) {
  const groups = new Map();
  for (const item of items) {
    const name = item.submitted_at.slice(0, 10);
    groups.set(name, (groups.get(name) || 0) + 1);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => ({ name, value }));
}
export function scoreDistribution(items) {
  return Array.from({ length: 10 }, (_, index) => ({
    name: `${index * 10}–${index === 9 ? 100 : index * 10 + 9}%`,
    value: items.filter((item) => Math.min(9, Math.floor(Number(item.percentage) / 10)) === index)
      .length,
  }));
}
export function questionAnalysis(reviews) {
  const groups = new Map();
  for (const result of reviews)
    for (const question of result.review) {
      const key = `${question.question_id}:${question.prompt}`;
      const value = groups.get(key) || {
        id: key,
        name: question.prompt,
        difficulty: question.difficulty,
        seen: 0,
        correct: 0,
      };
      value.seen += 1;
      value.correct += Number(question.state === 'correct');
      groups.set(key, value);
    }
  return [...groups.values()].map((item) => ({
    ...item,
    value: Math.round((item.correct / item.seen) * 10000) / 100,
  }));
}
export function difficultySummary(reviews) {
  const questions = questionAnalysis(reviews);
  return ['easy', 'medium', 'hard'].flatMap((name) => {
    const selected = questions.filter((item) => item.difficulty === name);
    const seen = selected.reduce((sum, item) => sum + item.seen, 0);
    return seen
      ? [
          {
            name,
            value:
              Math.round((selected.reduce((sum, item) => sum + item.correct, 0) / seen) * 10000) /
              100,
          },
        ]
      : [];
  });
}
