import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  BarChart3,
  UserRound,
  LogOut,
  ListChecks,
  UsersRound,
} from 'lucide-react';
import { Brand } from './UI';
import { useSession } from '../store/session';
import { useEffect } from 'react';

export function Layout() {
  const session = useSession((state) => state.session);
  const navigate = useNavigate();
  const location = useLocation();
  const activeExam = /^\/attempts\/\d+$/.test(location.pathname);
  useEffect(() => {
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [location.pathname]);
  function logout() {
    useSession.getState().clear();
    navigate('/login', { replace: true });
  }
  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="topbar">
        <div className="container topbar-inner">
          <Brand />
          <div className="account">
            <span className="avatar" aria-hidden="true">
              {session.user.name.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{session.user.name}</strong>
              <span className="account-role">
                {session.user.role === 'student' ? 'Student workspace' : 'Administrator'}
              </span>
            </div>
            {!activeExam && (
              <button
                className="icon-button"
                aria-label="Sign out"
                title="Sign out"
                onClick={logout}
              >
                <LogOut size={19} />
              </button>
            )}
          </div>
        </div>
      </header>
      <div className={`app-grid container ${session.user.role === 'admin' ? 'admin-shell' : ''}`}>
        {!activeExam && (
          <aside className="sidebar">
            <p className="eyebrow">YOUR CAMPUS</p>
            <nav aria-label="Main navigation">
              {(session.user.role === 'student'
                ? [
                    ['/dashboard', LayoutDashboard, 'Overview'],
                    ['/exams', BookOpen, 'Examinations'],
                    ['/results', BarChart3, 'My results'],
                    ['/profile', UserRound, 'My profile'],
                  ]
                : [
                    ['/admin', LayoutDashboard, 'Overview'],
                    ['/admin/exams', BookOpen, 'Examinations'],
                    ['/admin/questions', ListChecks, 'Questions'],
                    ['/admin/results', BarChart3, 'Reports'],
                    ['/admin/students', UsersRound, 'Students'],
                    ['/account', UserRound, 'My account'],
                  ]
              ).map(([to, Icon, label]) => (
                <NavLink key={to} to={to} end={to === '/admin'}>
                  <Icon size={19} />
                  {label}
                </NavLink>
              ))}
            </nav>
            <div className="sidebar-note">
              <BookOpen size={24} />
              <strong>
                {session.user.role === 'admin'
                  ? 'A clear view of your campus.'
                  : 'A little progress, every day.'}
              </strong>
              <p>
                {session.user.role === 'admin'
                  ? 'Create in draft, validate the question set, then publish when everything is ready.'
                  : 'Take your time to prepare. Your exam timer starts only when you begin.'}
              </p>
            </div>
          </aside>
        )}
        <main
          id="main"
          tabIndex={-1}
          className={activeExam ? 'workspace exam-workspace' : 'workspace'}
        >
          <Outlet />
        </main>
      </div>
      <footer className="footer container">
        Commerce Campus <span>Learn with purpose. Examine with confidence.</span>
      </footer>
    </>
  );
}
