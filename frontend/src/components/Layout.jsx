import { useLocation } from 'react-router-dom';
import { useSession } from '../store/session';
import { AdminLayout, ExamLayout, StudentLayout } from '../layouts/WorkspaceLayouts';

export function Layout() {
  const { pathname } = useLocation();
  const role = useSession((state) => state.session?.user.role);
  // Preserve the route hierarchy and existing attempt coordinator.
  if (/^\/attempts\/\d+$/.test(pathname)) return <ExamLayout />;
  return role === 'admin' ? <AdminLayout /> : <StudentLayout />;
}
