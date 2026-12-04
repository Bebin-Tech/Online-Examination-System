// Synthetic data for the development-only component showcase. API failures never use these fixtures.
export const demoResults = [
  {
    id: 1,
    title: 'Accountancy fundamentals',
    subject: 'Accountancy',
    date: '04 Dec 2026',
    percentage: 88,
    status: 'Passed',
  },
  {
    id: 2,
    title: 'Markets and opportunity',
    subject: 'Economics',
    date: '02 Dec 2026',
    percentage: 76,
    status: 'Passed',
  },
  {
    id: 3,
    title: 'Business organisation',
    subject: 'Business Studies',
    date: '30 Nov 2026',
    percentage: 92,
    status: 'Passed',
  },
  {
    id: 4,
    title: 'Taxation concepts',
    subject: 'Taxation',
    date: '27 Nov 2026',
    percentage: 38,
    status: 'Not passed',
  },
  {
    id: 5,
    title: 'Audit evidence',
    subject: 'Auditing',
    date: '25 Nov 2026',
    percentage: 84,
    status: 'Passed',
  },
  {
    id: 6,
    title: 'Banking essentials',
    subject: 'Banking',
    date: '23 Nov 2026',
    percentage: 80,
    status: 'Passed',
  },
];
export const demoTrend = [
  { name: 'Jul', value: 58 },
  { name: 'Aug', value: 64 },
  { name: 'Sep', value: 61 },
  { name: 'Oct', value: 74 },
  { name: 'Nov', value: 78 },
  { name: 'Dec', value: 88 },
];
export const demoSubjects = [
  { name: 'Accountancy', value: 88 },
  { name: 'Economics', value: 76 },
  { name: 'Business', value: 92 },
  { name: 'Taxation', value: 68 },
  { name: 'Auditing', value: 84 },
  { name: 'Banking', value: 80 },
];
export const demoQuestions = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  answered: index < 7,
  marked_for_review: index === 2 || index === 8,
}));
