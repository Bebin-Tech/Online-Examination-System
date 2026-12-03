import { Link } from 'react-router-dom';
import { Clock3, FileQuestion, CalendarDays } from 'lucide-react';
import { Badge } from './UI';
import { date, number } from '../utils/format';

const labels = {
  available: 'Available now',
  upcoming: 'Upcoming',
  in_progress: 'In progress',
  expired: 'Closed',
  exhausted: 'Attempts used',
};
export function ExamCard({ exam }) {
  return (
    <article className="exam-card">
      <div className="flex justify-between gap-2">
        <Badge tone={exam.can_start || exam.can_resume ? 'teal' : ''}>
          {labels[exam.availability] || exam.availability}
        </Badge>
        <span className="muted text-sm">
          {exam.attempts_remaining} attempt{exam.attempts_remaining !== 1 ? 's' : ''} left
        </span>
      </div>
      <h3>
        <Link to={`/exams/${exam.id}`}>{exam.title}</Link>
      </h3>
      <p className="muted line-clamp-2">
        {exam.description || 'Review the instructions and marking rules before starting.'}
      </p>
      <div className="exam-meta">
        <span>
          <Clock3 size={16} />
          {exam.duration_minutes} min
        </span>
        <span>
          <FileQuestion size={16} />
          {exam.question_count} questions
        </span>
        <span>{number(exam.max_score)} marks</span>
      </div>
      <p className="schedule">
        <CalendarDays size={16} />
        {exam.availability === 'upcoming'
          ? `Opens ${date(exam.starts_at)}`
          : exam.ends_at
            ? `Closes ${date(exam.ends_at)}`
            : 'Flexible schedule'}
      </p>
      <Link
        className={`btn ${exam.can_resume ? 'btn-primary' : 'btn-outline'} w-full mt-4`}
        to={exam.can_resume ? `/attempts/${exam.active_attempt_id}` : `/exams/${exam.id}`}
      >
        {exam.can_resume ? 'Resume examination' : 'View examination'}
      </Link>
    </article>
  );
}
