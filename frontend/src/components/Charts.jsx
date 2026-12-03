import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { number } from '../utils/format';

export function PerformanceChart({ items, subject = false }) {
  const data = items.map((item, index) => ({
    name: subject ? item.subject : `#${index + 1}`,
    percentage: Number(item.percentage),
    label: subject ? item.subject : item.exam_title,
  }));
  return (
    <>
      <div
        className="chart"
        role="img"
        aria-label={
          subject
            ? 'Percentage by subject; exact values in the table below.'
            : 'Recent exam percentages; exact values in the table below.'
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 4, bottom: 10, left: -18 }}>
            <CartesianGrid vertical={false} stroke="#e2e9ee" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              interval={0}
            />
            <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
            <Tooltip
              formatter={(value) => [`${number(value)}%`, 'Percentage']}
              labelFormatter={(_, entries) => entries[0]?.payload.label}
            />
            <Bar dataKey="percentage" fill="#087e80" radius={[5, 5, 0, 0]} maxBarSize={50} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{subject ? 'Subject performance' : 'Recent results'}</caption>
        <thead>
          <tr>
            <th>Exam / subject</th>
            <th>Percentage</th>
          </tr>
        </thead>
        <tbody>
          {data.map((item, index) => (
            <tr key={index}>
              <th>{item.label}</th>
              <td>{number(item.percentage)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
