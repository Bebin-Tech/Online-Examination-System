import { Link } from 'react-router-dom';
import { Award, BookOpenCheck, CheckCircle2, Play, TrendingUp } from 'lucide-react';
import { get } from '../api/client';
import { useResource } from '../hooks/useResource';
import { useSession } from '../store/session';
import { Badge, Button, Card, LoadingSkeleton, StatCard } from '../components/ui/index.js';
import { EmptyState, ErrorState } from '../components/shared/Patterns';
import { ChartCard } from '../components/shared/ChartCard';
import {
  PageHeading,
  PendingNotice,
  ResourceState,
  StudentExamCard,
} from '../features/student/components';
import { performanceTrend, subjectPerformance } from '../features/student/metrics';
import { date, number } from '../utils/format';

function SubjectInsights({ items }) {
  const ids = items.map((item) => item.id).join(',');
  const resource = useResource(
    async (signal) =>
      items.length
        ? Promise.all(items.map((item) => get(`/attempts/${item.id}/result`, undefined, signal)))
        : [],
    [ids],
  );
  if (resource.loading)
    return (
      <Card>
        <LoadingSkeleton rows={4} label="Loading subject insights" />
      </Card>
    );
  if (resource.error)
    return (
      <Card>
        <ErrorState
          title="Subject insights need a moment"
          error={resource.error}
          onRetry={resource.reload}
        />
      </Card>
    );
  return (
    <ChartCard
      title="Strength across subjects"
      description={`Weighted by possible marks across your latest ${items.length} completed attempts.`}
      kind="bar"
      data={subjectPerformance(resource.data)}
      xKey="subject"
      unit="%"
      series={[{ key: 'value', name: 'Score' }]}
    />
  );
}
export function Dashboard() {
  const user = useSession((state) => state.session.user);
  const resource = useResource(async (signal) => {
    const [stats, available, upcoming, active, results] = await Promise.all([
      get('/my-stats', undefined, signal),
      get('/exams', { per_page: 4, availability: 'available' }, signal),
      get('/exams', { per_page: 2, availability: 'upcoming' }, signal),
      get('/exams', { per_page: 4, availability: 'in_progress' }, signal),
      get('/my-results', { per_page: 6 }, signal),
    ]);
    return { stats, available, upcoming, active, results };
  });
  const data = resource.data;
  return (
    <div className="student-page">
      <PageHeading
        eyebrow="YOUR LEARNING, IN FOCUS"
        title={`Good to see you, ${user.name.split(' ')[0]}.`}
        description="A clear view of your progress. A confident next step."
        action={
          <Button asChild>
            <Link to="/exams">Explore examinations</Link>
          </Button>
        }
      />
      <ResourceState resource={resource} label="Loading your dashboard">
        {data && (
          <>
            <PendingNotice
              pending={
                data.stats.expirations_pending ||
                data.available.expirations_pending ||
                data.upcoming.expirations_pending ||
                data.active.expirations_pending ||
                data.results.expirations_pending
              }
              onRefresh={resource.reload}
            />
            <div className="student-stats">
              {[
                [
                  'Exams completed',
                  data.stats.completed_attempts,
                  'Every attempt moves you forward',
                  BookOpenCheck,
                ],
                [
                  'Average score',
                  data.stats.average_percentage == null
                    ? '—'
                    : `${number(data.stats.average_percentage)}%`,
                  'Across all completed attempts',
                  TrendingUp,
                ],
                [
                  'Best score',
                  data.stats.best_percentage == null
                    ? '—'
                    : `${number(data.stats.best_percentage)}%`,
                  'Your highest completed score',
                  Award,
                ],
                [
                  'Pass rate',
                  data.stats.pass_rate == null ? '—' : `${number(data.stats.pass_rate)}%`,
                  `${data.stats.passed_attempts} passed attempts`,
                  CheckCircle2,
                ],
              ].map(([label, value, note, icon]) => (
                <StatCard key={label} label={label} value={value} note={note} icon={icon} />
              ))}
            </div>
            {data.active.items.map((exam) => (
              <section key={exam.id} className="student-resume">
                <span className="student-resume-icon">
                  <Play size={22} />
                </span>
                <div>
                  <Badge tone="warning">In progress</Badge>
                  <h2>{exam.title}</h2>
                  <p>Continue your active attempt. Your original timer is still running.</p>
                </div>
                <Button asChild>
                  <Link to={`/attempts/${exam.active_attempt_id}`}>Continue exam</Link>
                </Button>
              </section>
            ))}
            {data.active.pagination.total > data.active.items.length && (
              <Link to="/exams?availability=in_progress" className="portal-text-link">
                View all active attempts
              </Link>
            )}
            <div className="student-dashboard-grid">
              <section className="student-dashboard-exams">
                <div className="student-section-heading">
                  <div>
                    <span className="portal-eyebrow">YOUR NEXT OPPORTUNITY</span>
                    <h2>Ready when you are.</h2>
                  </div>
                  <Link to="/exams" className="portal-text-link">
                    View all exams
                  </Link>
                </div>
                {data.available.items.length ? (
                  <div className="student-exam-grid student-exam-grid-two">
                    {data.available.items.map((exam) => (
                      <StudentExamCard
                        key={exam.id}
                        exam={exam}
                        serverNow={data.available.server_now}
                      />
                    ))}
                  </div>
                ) : (
                  <Card>
                    <EmptyState
                      title="A little room to prepare"
                      description="No examinations are available to start right now. Browse upcoming schedules."
                      action={
                        <Button asChild variant="secondary">
                          <Link to="/exams">Browse examinations</Link>
                        </Button>
                      }
                    />
                  </Card>
                )}
                {data.upcoming.items.length > 0 && (
                  <>
                    <div className="student-section-heading">
                      <h2>On the horizon</h2>
                      <Link to="/exams?availability=upcoming" className="portal-text-link">
                        Upcoming exams
                      </Link>
                    </div>
                    <div className="student-exam-grid student-exam-grid-two">
                      {data.upcoming.items.map((exam) => (
                        <StudentExamCard
                          key={exam.id}
                          exam={exam}
                          serverNow={data.upcoming.server_now}
                        />
                      ))}
                    </div>
                  </>
                )}
              </section>
              <aside className="student-insights">
                <ChartCard
                  title="Your progress, in perspective"
                  description={`Latest ${data.results.items.length} completed attempts, oldest to newest.`}
                  data={performanceTrend(data.results.items)}
                  kind="line"
                  unit="%"
                  series={[{ key: 'value', name: 'Score' }]}
                />
                <SubjectInsights items={data.results.items} />
              </aside>
            </div>
            <Card>
              <div className="student-section-heading">
                <div>
                  <h2>Recent results</h2>
                  <p>A moment to reflect on what you’ve learned.</p>
                </div>
                <Link to="/results" className="portal-text-link">
                  All results
                </Link>
              </div>
              {data.results.items.length ? (
                <ul className="student-recent-results">
                  {data.results.items.map((item) => (
                    <li key={item.id}>
                      <span className={`student-result-symbol ${item.passed ? 'is-passed' : ''}`}>
                        <CheckCircle2 size={20} />
                      </span>
                      <div>
                        <Link to={`/attempts/${item.id}/result`}>{item.exam_title}</Link>
                        <span>
                          Attempt {item.attempt_number} · {date(item.submitted_at)}
                        </span>
                      </div>
                      <strong>{number(item.percentage)}%</strong>
                      <Badge tone={item.passed ? 'success' : 'danger'}>
                        {item.passed ? 'Passed' : 'Not passed'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  title="Your progress starts here"
                  description="Complete your first examination to see your results and subject strengths."
                  action={
                    <Button asChild variant="secondary">
                      <Link to="/exams">Find an examination</Link>
                    </Button>
                  }
                />
              )}
            </Card>
          </>
        )}
      </ResourceState>
    </div>
  );
}
