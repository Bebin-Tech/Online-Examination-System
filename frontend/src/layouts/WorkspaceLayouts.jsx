import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  History,
  LineChart,
  ListChecks,
  Settings,
  UserRound,
  UsersRound,
  Trophy,
} from 'lucide-react';
import { Sidebar, Topbar, MobileBottomNav } from '../components/shared/Navigation';
import { EmptyState } from '../components/shared/Patterns';
import { Drawer } from '../components/ui/index.js';
import { useSession } from '../store/session';
import { displayName } from '../utils/presentation';
import { ExamNotifications, useExamNotifications } from '../features/student/ExamNotifications';

const studentItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/exams', label: 'Exams', icon: BookOpen },
  { to: '/results', label: 'My results', icon: BarChart3 },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/profile', label: 'Profile', icon: UserRound },
];
const adminItems = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard },
  { to: '/admin/exams', label: 'Exams', icon: BookOpen },
  { to: '/admin/questions', label: 'Question bank', icon: ListChecks },
  { to: '/admin/results', label: 'Results', icon: BarChart3 },
  { to: '/admin/students', label: 'Students', icon: UsersRound },
  { to: '/admin/analytics', label: 'Analytics', icon: LineChart },
  { to: '/admin/audit-logs', label: 'Audit log', icon: History },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];
function FocusMain() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.scrollingElement?.scrollTo?.({ top: 0, left: 0, behavior: 'instant' });
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}
function useWorkspace() {
  const session = useSession((state) => state.session);
  const navigate = useNavigate();
  return {
    user: session?.user ? { ...session.user, name: displayName(session.user.name) } : null,
    signOut: () => {
      useSession.getState().clear();
      navigate('/login', { replace: true });
    },
  };
}
export function StudentLayout() {
  const { user, signOut } = useWorkspace();
  const [notifications, setNotifications] = useState(false);
  const notices = useExamNotifications(user?.id, notifications);
  return (
    <div className="cep portal-workspace portal-student">
      <FocusMain />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Topbar
        showBrand
        user={user}
        onSignOut={signOut}
        onNotifications={() => setNotifications(true)}
        notificationCount={notices.unread}
      />
      <nav className="portal-student-nav portal-container" aria-label="Student navigation">
        {studentItems.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to}>
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>
      <main id="main" tabIndex={-1} className="portal-container portal-workspace-main">
        <Outlet />
      </main>
      <MobileBottomNav items={studentItems} />
      <Drawer
        open={notifications}
        onOpenChange={setNotifications}
        title="Notifications"
        description="Exam announcements and updates."
      >
        <ExamNotifications resource={notices.resource} onNavigate={() => setNotifications(false)} />
      </Drawer>
    </div>
  );
}
export function AdminLayout() {
  const { user, signOut } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState(null);
  const active = adminItems.find((item) =>
    item.to === '/admin' ? location.pathname === '/admin' : location.pathname.startsWith(item.to),
  );
  const matches = adminItems.filter((item) =>
    item.label.toLowerCase().includes((query || '').toLowerCase()),
  );
  return (
    <div className="cep portal-workspace portal-admin">
      <FocusMain />
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="portal-admin-rail">
        <Sidebar
          items={adminItems}
          activePath={active?.to}
          footer={<p>Make room for better learning.</p>}
        />
      </div>
      <div className="portal-admin-body">
        <Topbar
          breadcrumbs={[
            { label: 'Workspace', href: '/admin' },
            { label: active?.label || 'Administration' },
          ]}
          user={{ ...user, profilePath: '/account', settingsPath: '/admin/settings' }}
          onSignOut={signOut}
          onMenuClick={() => setMobile(true)}
          onSearch={(value) => setQuery(value.trim())}
        />
        <main id="main" tabIndex={-1} className="portal-workspace-main">
          <Outlet />
        </main>
      </div>
      <Drawer
        open={mobile}
        onOpenChange={setMobile}
        title="Administration"
        description="Manage your exam workspace."
      >
        <nav className="portal-drawer-links" aria-label="Administrator mobile navigation">
          {adminItems.map(({ to, label }) => (
            <NavLink key={to} to={to} onClick={() => setMobile(false)}>
              {label}
            </NavLink>
          ))}
        </nav>
      </Drawer>
      <Drawer
        open={query !== null}
        onOpenChange={(open) => {
          if (!open) setQuery(null);
        }}
        title="Workspace search"
        description={`Navigation matching “${query || 'all pages'}”.`}
      >
        <nav className="portal-drawer-links" aria-label="Workspace search results">
          {matches.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => {
                setQuery(null);
                navigate(item.to);
              }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        {!matches.length && (
          <EmptyState
            title="No matching pages"
            description="Try exams, results, students or settings."
          />
        )}
      </Drawer>
    </div>
  );
}
export function ExamLayout() {
  return (
    <div className="cep portal-workspace portal-exam">
      <FocusMain />
      <a className="skip-link" href="#main">
        Skip to exam
      </a>
      <main id="main" tabIndex={-1} className="portal-exam-main">
        <Outlet />
      </main>
    </div>
  );
}
