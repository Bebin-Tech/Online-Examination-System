import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import { usePreference } from '../../hooks/usePreference';
import { ResourceState } from './components';
import { EmptyState } from '../../components/shared/Patterns';
import { date } from '../../utils/format';
import { counted } from '../../utils/presentation';

export function useExamNotifications(userId, open) {
  const [version, setVersion] = useState(0);
  const [seen, setSeen] = usePreference(
    `exam-notices.${userId}`,
    {},
    (value) => value && typeof value === 'object' && !Array.isArray(value),
  );
  const resource = useResource(
    (signal) => get('/exams', { availability: 'available', per_page: 100 }, signal),
    [userId, version],
  );
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'hidden' && navigator.onLine !== false)
        setVersion((value) => value + 1);
    };
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    if (open && resource.data)
      setSeen((previous) => ({
        ...previous,
        ...Object.fromEntries(resource.data.items.map((item) => [item.id, item.starts_at])),
      }));
  }, [open, resource.data, setSeen]);
  return {
    resource,
    unread: (resource.data?.items || []).filter((item) => seen[item.id] !== item.starts_at).length,
  };
}
export function ExamNotifications({ resource, onNavigate }) {
  return (
    <ResourceState resource={resource} label="Loading exam notifications">
      {resource.data &&
        (resource.data.items.length ? (
          <>
            <p className="student-description">
              Open exams from the current catalogue. Checked every minute while the portal is open.
            </p>
            <ul className="student-exam-notifications">
              {resource.data.items.map((exam) => (
                <li key={exam.id}>
                  <Link to={`/exams/${exam.id}`} onClick={onNavigate}>
                    {exam.title}
                  </Link>
                  <span>
                    Opened {date(exam.starts_at)} · {counted(exam.attempts_remaining, 'attempt')}{' '}
                    left
                  </span>
                </li>
              ))}
            </ul>
            <Link to="/exams" onClick={onNavigate}>
              View all exams
            </Link>
          </>
        ) : (
          <EmptyState
            title="No exams open right now"
            description="New openings will appear here while you use the portal."
            action={
              <Link to="/exams?availability=upcoming" onClick={onNavigate}>
                See upcoming exams
              </Link>
            }
          />
        ))}
    </ResourceState>
  );
}
