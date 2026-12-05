import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock3,
  Grid2X2,
  List,
  Monitor,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { get, post } from '../api/client';
import { useResource } from '../hooks/useResource';
import { usePreference } from '../hooks/usePreference';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  Drawer,
  LoadingSkeleton,
  Select,
} from '../components/ui/index.js';
import { EmptyState, ErrorState, FilterBar, SearchBar } from '../components/shared/Patterns';
import { Pagination } from '../components/shared/DataTable';
import {
  PageHeading,
  PendingNotice,
  ResourceState,
  StudentExamCard,
  ExamSubjectTags,
  availabilityLabels,
} from '../features/student/components';
import { date, number, subjects } from '../utils/format';
import { useSession } from '../store/session';
import { useToasts } from '../store/toasts';

function ExamFacts({ exam }) {
  return (
    <>
      <ExamSubjectTags exam={exam} />
      <dl className="student-facts">
        {[
          ['Duration', `${exam.duration_minutes} minutes`],
          ['Questions', exam.question_count],
          ['Maximum marks', number(exam.max_score)],
          ['Pass mark', `${number(exam.pass_percentage)}%`],
          ['Marks per question', `${number(exam.marks_per_question)} unless overridden`],
          [
            'Negative marking',
            exam.negative_marking_enabled
              ? `${number(exam.negative_marks)} per wrong answer`
              : 'None',
          ],
          ['Opens', date(exam.starts_at)],
          ['Closes', date(exam.ends_at)],
          ['Attempts remaining', `${exam.attempts_remaining} of ${exam.attempt_limit}`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
function DetailDrawer({ id, onClose }) {
  const resource = useResource(
    (signal) => (id ? get(`/exams/${id}`, undefined, signal) : null),
    [id],
  );
  const exam = resource.data?.exam;
  return (
    <Drawer
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={exam?.title || 'Exam details'}
      description="Review the schedule and marking rules before you start."
    >
      {resource.loading ? (
        <LoadingSkeleton rows={5} />
      ) : resource.error ? (
        <ErrorState error={resource.error} onRetry={resource.reload} />
      ) : (
        exam && (
          <>
            <Badge tone={exam.can_start ? 'success' : exam.can_resume ? 'warning' : 'neutral'}>
              {availabilityLabels[exam.availability]}
            </Badge>
            <p className="student-description student-spaced">{exam.description}</p>
            <ExamFacts exam={exam} />
            <div className="student-drawer-instructions">
              <h3>Instructions</h3>
              <p>{exam.instructions || 'Read each question carefully and select one answer.'}</p>
            </div>
            <Button asChild className="student-full-width">
              <Link to={`/exams/${exam.id}`}>Read full instructions</Link>
            </Button>
          </>
        )
      )}
    </Drawer>
  );
}
export function Exams() {
  const [params, setParams] = useSearchParams();
  const page = Math.min(10000, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
  const subject = subjects.includes(params.get('subject')) ? params.get('subject') : '';
  const availability = Object.hasOwn(availabilityLabels, params.get('availability'))
    ? params.get('availability')
    : '';
  const search = (params.get('search') || '').slice(0, 100);
  const [draft, setDraft] = useState(search);
  const [selected, setSelected] = useState(null);
  const [view, setView] = usePreference('student.exams.view', 'grid', (value) =>
    ['grid', 'list'].includes(value),
  );
  useEffect(() => setDraft(search), [search]);
  const resource = useResource(
    (signal) =>
      get(
        '/exams',
        {
          page,
          per_page: 9,
          ...(subject && { subject }),
          ...(availability && { availability }),
          ...(search && { search }),
        },
        signal,
      ),
    [page, subject, availability, search],
  );
  function update(key, value) {
    const next = new URLSearchParams(params);
    if (key !== 'page') next.delete('page');
    value ? next.set(key, String(value)) : next.delete(key);
    setParams(next);
  }
  return (
    <div className="student-page">
      <PageHeading
        eyebrow="PREPARE. PARTICIPATE. PROGRESS."
        title="Find your next challenge."
        description="Choose your focus. Review the rules. Begin with confidence."
      />
      <FilterBar
        count={resource.data?.pagination.total}
        onReset={() => {
          setDraft('');
          setParams({});
        }}
      >
        <SearchBar
          value={draft}
          onChange={(value) => setDraft(value.slice(0, 100))}
          onSearch={(value) => update('search', value.trim())}
          label="Search exams"
          placeholder="Search by exam title…"
        />
        <Select label="Subject" value={subject} onChange={(e) => update('subject', e.target.value)}>
          <option value="">All subjects</option>
          {subjects.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
        <Select
          label="Availability"
          value={availability}
          onChange={(e) => update('availability', e.target.value)}
        >
          <option value="">All exams</option>
          {Object.entries(availabilityLabels).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </Select>
      </FilterBar>
      <div className="student-list-toolbar">
        <p>Read the exam brief before starting your timer.</p>
        <div role="group" aria-label="Exam view">
          <Button
            variant={view === 'grid' ? 'secondary' : 'ghost'}
            size="icon"
            aria-label="Grid view"
            aria-pressed={view === 'grid'}
            onClick={() => setView('grid')}
          >
            <Grid2X2 size={18} />
          </Button>
          <Button
            variant={view === 'list' ? 'secondary' : 'ghost'}
            size="icon"
            aria-label="List view"
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            <List size={18} />
          </Button>
        </div>
      </div>
      <ResourceState resource={resource}>
        {resource.data && (
          <>
            <PendingNotice
              pending={resource.data.expirations_pending}
              onRefresh={resource.reload}
            />
            {resource.data.items.length ? (
              <div className={view === 'list' ? 'student-exam-list' : 'student-exam-grid'}>
                {resource.data.items.map((exam) => (
                  <StudentExamCard
                    key={exam.id}
                    exam={exam}
                    subject={subject}
                    serverNow={resource.data.server_now}
                    list={view === 'list'}
                    onDetails={setSelected}
                  />
                ))}
              </div>
            ) : (
              <Card>
                <EmptyState
                  title="No matching exams"
                  description="Try another subject, clear your search or check back for new schedules."
                  action={
                    <Button variant="secondary" onClick={() => setParams({})}>
                      Clear filters
                    </Button>
                  }
                />
              </Card>
            )}
            <Pagination
              page={resource.data.pagination.page}
              pageSize={resource.data.pagination.per_page}
              total={resource.data.pagination.total}
              onPageChange={(value) => update('page', value)}
            />
          </>
        )}
      </ResourceState>
      <DetailDrawer id={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
function useConnection() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}
export function ExamDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const online = useConnection();
  const [agreed, setAgreed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const resource = useResource((signal) => get(`/exams/${id}`, undefined, signal), [id]);
  const exam = resource.data?.exam;
  useEffect(() => {
    setAgreed(false);
    setConfirm(false);
  }, [id]);
  async function start() {
    try {
      const data = await post(`/exams/${id}/start`);
      useSession.getState().mergeSession(data.session);
      useToasts.getState().add('Exam ready. Your timer is running.');
      navigate(`/attempts/${data.attempt.id}`, { state: { initialAttempt: data.attempt } });
    } catch (error) {
      useToasts.getState().add(error.message, 'error');
      throw error;
    }
  }
  return (
    <div className="student-page">
      <Link className="portal-text-link" to="/exams">
        All exams
      </Link>
      <PageHeading
        eyebrow="A MOMENT TO PREPARE"
        title={exam?.title || 'Exam instructions'}
        description={exam?.description || 'Understand the rules before you begin.'}
      />
      <ResourceState resource={resource}>
        {exam && (
          <>
            <PendingNotice
              pending={resource.data.expirations_pending}
              onRefresh={resource.reload}
            />
            <div className="student-instructions-grid">
              <div className="student-instructions-content">
                <Card>
                  <div className="student-section-heading">
                    <h2>Before you begin</h2>
                    <ShieldCheck size={24} />
                  </div>
                  <p className="student-instruction-text">
                    {exam.instructions || 'Read each question carefully and select one answer.'}
                  </p>
                  <h3 className="student-spaced">A few things to keep in mind</h3>
                  <ul className="student-rules">
                    {[
                      'The server keeps the official time. Your timer continues after refresh or closing this page.',
                      'Answers autosave every 10 seconds and when you move between questions. Check the save status.',
                      'At the deadline, answering stops. Only answers received by the server can be graded.',
                      'Use one tab per attempt. If saves conflict, reload the server’s saved version.',
                      'Your question and option order may be shuffled. An active attempt resumes in its original order.',
                      'Tab changes, fullscreen exits and blocked clipboard actions are recorded for review; they do not automatically change your grade.',
                    ].map((rule) => (
                      <li key={rule}>
                        <CheckCircle2 size={18} />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
                <Card>
                  <h2>Your system check</h2>
                  <p className="student-description">
                    A quick browser check; it does not guarantee uninterrupted connectivity.
                  </p>
                  <ul className="student-system-check">
                    <li>
                      {online ? <Wifi size={20} /> : <WifiOff size={20} />}
                      <span>Connection</span>
                      <Badge tone={online ? 'success' : 'danger'}>
                        {online ? 'Online' : 'Offline'}
                      </Badge>
                    </li>
                    <li>
                      <Monitor size={20} />
                      <span>Browser</span>
                      <Badge tone="success">JavaScript available</Badge>
                    </li>
                    <li>
                      <Clock3 size={20} />
                      <span>Fullscreen</span>
                      <Badge tone="neutral">Optional · browser dependent</Badge>
                    </li>
                  </ul>
                </Card>
              </div>
              <Card className="student-start-card">
                <Badge tone={exam.can_start ? 'success' : exam.can_resume ? 'warning' : 'neutral'}>
                  {availabilityLabels[exam.availability]}
                </Badge>
                <h2>At a glance</h2>
                <ExamFacts exam={exam} />
                {exam.can_resume ? (
                  <>
                    <p className="student-description">
                      An attempt is already in progress. Resume it to see your remaining time.
                    </p>
                    <Button asChild className="student-full-width">
                      <Link to={`/attempts/${exam.active_attempt_id}`}>Resume exam</Link>
                    </Button>
                  </>
                ) : (
                  <>
                    <Checkbox
                      label="I agree to the exam rules"
                      description="The timer starts when you confirm Begin exam."
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                    />
                    <Button
                      className="student-full-width"
                      disabled={!agreed || !exam.can_start || !online}
                      onClick={() => setConfirm(true)}
                    >
                      {exam.can_start
                        ? 'Start exam'
                        : exam.availability === 'upcoming'
                          ? 'Not open yet'
                          : 'Currently unavailable'}
                    </Button>
                    {!exam.can_start && (
                      <Button
                        variant="ghost"
                        className="student-full-width"
                        onClick={resource.reload}
                      >
                        Refresh availability
                      </Button>
                    )}
                  </>
                )}
              </Card>
            </div>
          </>
        )}
      </ResourceState>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Ready to begin?"
        description={`Your timer starts immediately and continues while you are away. The closing time may shorten the ${exam?.duration_minutes || 0}-minute duration.`}
        confirmLabel="Begin exam"
        onConfirm={start}
      />
    </div>
  );
}
