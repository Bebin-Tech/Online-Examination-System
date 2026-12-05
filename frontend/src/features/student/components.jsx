import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileQuestion,
  Play,
  RefreshCw,
} from 'lucide-react';
import { Badge, Button, Card, LoadingSkeleton } from '../../components/ui/index.js';
import { ErrorState } from '../../components/shared/Patterns';
import { date, number } from '../../utils/format';

export const availabilityLabels = {
  available: 'Open',
  upcoming: 'Upcoming',
  in_progress: 'In progress',
  expired: 'Closed',
  exhausted: 'Attempts used',
};
export function PageHeading({ eyebrow, title, description, action }) {
  return (
    <header className="student-page-heading">
      <div>
        <span className="portal-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function ResourceState({ resource, children, label = 'Loading your exams' }) {
  if (resource.loading)
    return (
      <Card>
        <LoadingSkeleton label={label} rows={4} />
      </Card>
    );
  if (resource.error) return <ErrorState error={resource.error} onRetry={resource.reload} />;
  return children;
}
export function PendingNotice({ pending, onRefresh }) {
  return pending ? (
    <div className="student-notice" role="status">
      <RefreshCw size={18} />
      <p>Some expired attempts are being finalized. Your summary may update shortly.</p>
      <Button variant="ghost" size="sm" onClick={onRefresh}>
        Refresh
      </Button>
    </div>
  ) : null;
}
export function SubjectTag({ subject }) {
  return (
    <Badge
      className={`student-subject-${(subject || 'Commerce').toLowerCase().replaceAll(' ', '-')}`}
      tone={['Economics', 'Taxation', 'Banking'].includes(subject) ? 'accent' : 'primary'}
    >
      <BookOpen size={13} />
      {subject || 'Commerce'}
    </Badge>
  );
}
export function ExamSubjectTags({ exam, fallback }) {
  const subjects = [
    ...new Set(exam.subjects?.length ? exam.subjects : [fallback || exam.subject || 'Commerce']),
  ];
  return (
    <div className="flex flex-wrap gap-2" aria-label="Exam subjects">
      {subjects.map((subject) => (
        <SubjectTag key={subject} subject={subject} />
      ))}
    </div>
  );
}
export function OpensIn({ startsAt, serverNow }) {
  const [sample, setSample] = useState(() => ({ source: serverNow, at: performance.now() }));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setSample({ source: serverNow, at: performance.now() });
  }, [serverNow]);
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 30000);
    return () => clearInterval(timer);
  }, []);
  const remaining =
    Date.parse(startsAt) - (Date.parse(sample.source) + performance.now() - sample.at);
  void tick;
  if (!Number.isFinite(remaining)) return <span>Opens {date(startsAt)}</span>;
  if (remaining <= 0) return <span>Opening time reached · refresh availability</span>;
  const minutes = Math.ceil(remaining / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return (
    <span>
      Opens in {days ? `${days}d ` : ''}
      {hours ? `${hours}h ` : ''}
      {minutes % 60 || (!hours && !days) ? `${minutes % 60}m` : ''}
    </span>
  );
}
export function StudentExamCard({ exam, subject, onDetails, serverNow, list = false }) {
  return (
    <Card className={`student-exam-card ${list ? 'student-exam-row' : ''}`}>
      <div className="student-exam-card-top">
        <ExamSubjectTags exam={exam} fallback={subject} />
        <Badge tone={exam.can_resume ? 'warning' : exam.can_start ? 'success' : 'neutral'}>
          {availabilityLabels[exam.availability] || 'Unavailable'}
        </Badge>
      </div>
      <div className="student-exam-card-content">
        <h3>
          <Link to={`/exams/${exam.id}`}>{exam.title}</Link>
        </h3>
        <p>{exam.description || 'Read the instructions and marking rules before you begin.'}</p>
      </div>
      <dl className="student-exam-meta">
        <div>
          <dt>
            <Clock3 size={15} /> Duration
          </dt>
          <dd>{exam.duration_minutes} min</dd>
        </div>
        <div>
          <dt>
            <FileQuestion size={15} /> Questions
          </dt>
          <dd>{exam.question_count}</dd>
        </div>
        <div>
          <dt>
            <CheckCircle2 size={15} /> Pass mark
          </dt>
          <dd>{number(exam.pass_percentage)}%</dd>
        </div>
      </dl>
      <div className="student-exam-schedule">
        <CalendarDays size={15} />
        {exam.availability === 'upcoming' ? (
          <OpensIn startsAt={exam.starts_at} serverNow={serverNow} />
        ) : (
          <span>{exam.ends_at ? `Closes ${date(exam.ends_at)}` : 'Flexible schedule'}</span>
        )}
      </div>
      <footer>
        <span>
          {exam.attempts_remaining} attempt{exam.attempts_remaining !== 1 ? 's' : ''} left
        </span>
        {exam.can_resume ? (
          <Button asChild size="sm">
            <Link to={`/attempts/${exam.active_attempt_id}`}>
              <Play size={14} />
              Resume
            </Link>
          </Button>
        ) : onDetails ? (
          <Button size="sm" variant="secondary" onClick={() => onDetails(exam.id)}>
            View details
          </Button>
        ) : (
          <Button asChild size="sm" variant="secondary">
            <Link to={`/exams/${exam.id}`}>View instructions</Link>
          </Button>
        )}
      </footer>
    </Card>
  );
}
