import { Link } from 'react-router-dom';
import { get } from '../api/client';
import { useResource } from '../hooks/useResource';
import { useSession } from '../store/session';
import { Alert, Empty, Failure, Loading, PageTitle } from '../components/UI';
import { ExamCard } from '../components/ExamCard';
import { PerformanceChart } from '../components/Charts';
import { number } from '../utils/format';

export function Dashboard() {
  const user = useSession((state) => state.session.user);
  const resource = useResource(async (signal) => {
    const [stats, exams, results] = await Promise.all([
      get('/my-stats', undefined, signal),
      get('/exams', { per_page: 6 }, signal),
      get('/my-results', { per_page: 6 }, signal),
    ]);
    return { stats, exams, results };
  });
  const data = resource.data;
  return (
    <>
      <PageTitle
        eyebrow="YOUR LEARNING, IN FOCUS"
        title={`Good to see you, ${user.name.split(' ')[0]}.`}
      >
        Make room for your next step forward.
      </PageTitle>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <Failure error={resource.error} retry={resource.reload} />
      ) : (
        <>
          {(data.stats.expirations_pending ||
            data.results.expirations_pending ||
            data.exams.expirations_pending) && (
            <Alert
              tone="info"
              action={
                <button className="text-link" onClick={resource.reload}>
                  Refresh summary
                </button>
              }
            >
              Some expired attempts are still being finalized. Your summary may update shortly.
            </Alert>
          )}
          <div className="stat-grid">
            {[
              ['Exams completed', data.stats.completed_attempts, 'Keep building your experience'],
              [
                'Average score',
                data.stats.average_percentage == null
                  ? '—'
                  : `${number(data.stats.average_percentage)}%`,
                'Across completed attempts',
              ],
              [
                'Pass rate',
                data.stats.pass_rate == null ? '—' : `${number(data.stats.pass_rate)}%`,
                `${data.stats.passed_attempts} successful attempts`,
              ],
            ].map(([title, value, hint]) => (
              <article className="stat" key={title}>
                <p>{title}</p>
                <strong>{value}</strong>
                <span>{hint}</span>
              </article>
            ))}
          </div>
          <section className="panel mt-6">
            <div className="section-title">
              <div>
                <h2>Recent performance</h2>
                <p className="muted text-sm">
                  Your latest {data.results.items.length} completed attempts, oldest to newest.
                </p>
              </div>
              <Link className="text-link" to="/results">
                All results
              </Link>
            </div>
            {data.results.items.length ? (
              <PerformanceChart items={[...data.results.items].reverse()} />
            ) : (
              <Empty title="Your progress starts here">
                Complete an examination to see your performance.
              </Empty>
            )}
          </section>
          <div className="section-title mt-8">
            <div>
              <h2>Your examinations</h2>
              <p className="muted">Find your next opportunity to learn.</p>
            </div>
            <Link className="text-link" to="/exams">
              View all
            </Link>
          </div>
          {data.exams.items.length ? (
            <div className="exam-grid">
              {data.exams.items.map((exam) => (
                <ExamCard exam={exam} key={exam.id} />
              ))}
            </div>
          ) : (
            <Empty title="No examinations yet">Your published examinations will appear here.</Empty>
          )}
        </>
      )}
    </>
  );
}
