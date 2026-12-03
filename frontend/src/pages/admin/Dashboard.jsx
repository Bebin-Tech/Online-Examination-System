import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { get } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import { Empty, Field, PageTitle, Select } from '../../components/UI';
import { ExamPicker, PendingNotice, ResourceState } from '../../components/admin/AdminUI';
import { nonempty } from '../../utils/admin';
import { number } from '../../utils/format';

function Bars({ items, metric, title, percent = false, labelKey = 'exam_title' }) {
  const data = items.map((item, index) => ({
    ...item,
    label: `#${index + 1}`,
    value: Number(item[metric]),
  }));
  return (
    <div
      className="chart"
      role="img"
      aria-label={`${title}. Exact values are in the data table below.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: -15, top: 10, right: 10, bottom: 10 }}>
          <CartesianGrid vertical={false} stroke="#e2e9ee" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis
            domain={percent ? [0, 100] : [0, 'auto']}
            allowDecimals={percent}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            labelFormatter={(_, entries) => entries[0]?.payload[labelKey]}
            formatter={(value) => [`${number(value)}${percent ? '%' : ''}`, title]}
          />
          <Bar
            dataKey="value"
            fill="#087e80"
            radius={[5, 5, 0, 0]}
            maxBarSize={42}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function AdminDashboard() {
  const [draft, setDraft] = useState({ exam_id: '', date_from: '', date_to: '' });
  const [filters, setFilters] = useState({});
  const [metric, setMetric] = useState('average_percentage');
  const key = JSON.stringify(filters);
  const resource = useResource((signal) => get('/admin/stats', filters, signal), [key]);
  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRATION · INSIGHTS"
        title="Examination overview"
        action={
          <Link className="btn btn-primary" to="/admin/exams/new">
            Create examination
          </Link>
        }
      >
        A clear view of participation and performance.
      </PageTitle>
      <form
        className="filter-row"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters(nonempty(draft));
        }}
      >
        <ExamPicker value={draft.exam_id} onChange={(exam_id) => setDraft({ ...draft, exam_id })} />
        <Field
          label="From date (UTC)"
          type="date"
          value={draft.date_from}
          onChange={(event) => setDraft({ ...draft, date_from: event.target.value })}
        />
        <Field
          label="Through date (UTC)"
          type="date"
          value={draft.date_to}
          onChange={(event) => setDraft({ ...draft, date_to: event.target.value })}
        />
        <button className="btn btn-primary">Apply filters</button>
      </form>
      <ResourceState resource={resource}>
        {(data) => (
          <>
            <PendingNotice pending={data.expirations_pending} reload={resource.reload} />
            <div className="stat-grid admin-stats">
              {[
                [
                  'Completed attempts',
                  data.completed_attempts,
                  `${data.participating_students} participating Students`,
                ],
                [
                  'Average score',
                  data.average_score == null ? '—' : number(data.average_score),
                  data.average_percentage == null
                    ? 'No completed attempts yet'
                    : `${number(data.average_percentage)}% average percentage`,
                ],
                [
                  'Pass rate',
                  data.pass_rate == null ? '—' : `${number(data.pass_rate)}%`,
                  `${data.passed_attempts} passed · ${data.failed_attempts} not passed`,
                ],
              ].map(([title, value, hint]) => (
                <article className="stat" key={title}>
                  <p>{title}</p>
                  <strong>{value}</strong>
                  <span>{hint}</span>
                </article>
              ))}
            </div>
            {data.completed_attempts === 0 ? (
              <section className="mt-6">
                <Empty title="No completed attempts in this period">
                  Results and charts will appear once Students submit their examinations.
                </Empty>
              </section>
            ) : (
              <>
                <div className="admin-chart-grid mt-6">
                  <section className="panel">
                    <div className="section-title">
                      <h2>Scores and pass rates</h2>
                      <Select
                        label="Metric"
                        value={metric}
                        onChange={(event) => setMetric(event.target.value)}
                      >
                        <option value="average_percentage">Average score (%)</option>
                        <option value="pass_rate">Pass rate (%)</option>
                      </Select>
                    </div>
                    <Bars
                      items={data.attempts_per_exam}
                      metric={metric}
                      title={metric === 'pass_rate' ? 'Pass rate' : 'Average score'}
                      percent
                    />
                  </section>
                  <section className="panel">
                    <h2>Outcomes</h2>
                    <div
                      className="chart"
                      role="img"
                      aria-label={`${data.passed_attempts} passed; ${data.failed_attempts} not passed.`}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            isAnimationActive={false}
                            data={[
                              { name: 'Passed', value: data.passed_attempts },
                              { name: 'Not passed', value: data.failed_attempts },
                            ]}
                            dataKey="value"
                            innerRadius="55%"
                            outerRadius="80%"
                          >
                            <Cell fill="#087e80" />
                            <Cell fill="#bc8735" />
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="muted text-center text-sm">
                      {data.passed_attempts} passed · {data.failed_attempts} not passed
                    </p>
                  </section>
                </div>
                <section className="panel mt-6">
                  <h2>Attempts by examination</h2>
                  <p className="muted text-sm mt-2">
                    Up to the 100 examinations with the most completed attempts.
                  </p>
                  <Bars
                    items={data.attempts_per_exam}
                    metric="attempts"
                    title="Completed attempts"
                  />
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Chart # / examination</th>
                          <th>Attempts</th>
                          <th>Average score</th>
                          <th>Pass rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.attempts_per_exam.map((exam, index) => (
                          <tr key={exam.exam_id}>
                            <td>
                              #{index + 1} · {exam.exam_title}
                            </td>
                            <td>{exam.attempts}</td>
                            <td>{number(exam.average_percentage)}%</td>
                            <td>{number(exam.pass_rate)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
                <section className="panel mt-6">
                  <div className="section-title">
                    <h2>Top performers</h2>
                    <Link className="text-link" to="/admin/results">
                      View results
                    </Link>
                  </div>
                  <Bars
                    items={data.top_performers}
                    metric="average_percentage"
                    title="Average percentage"
                    labelKey="student_name"
                    percent
                  />
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Rank / Student</th>
                          <th>Attempts</th>
                          <th>Average</th>
                          <th>Best</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.top_performers.map((student, index) => (
                          <tr key={student.student_id}>
                            <td>
                              #{index + 1} · {student.student_name}
                            </td>
                            <td>{student.attempts}</td>
                            <td>{number(student.average_percentage)}%</td>
                            <td>{number(student.best_percentage)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </ResourceState>
    </>
  );
}
