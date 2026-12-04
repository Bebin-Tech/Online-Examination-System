import { useEffect } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { get } from '../api/client';
import { useSession } from '../store/session';
import { Failure, Loading } from '../components/UI';
import { useState } from 'react';
import { Button, Dialog } from '../components/ui/index.js';
import { usePageTitle } from '../hooks/usePageTitle';

export function SessionBoundary() {
  usePageTitle();
  const notice = useSession((state) => state.notice);
  const [dismissedNotice, setDismissedNotice] = useState('');
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const ready = useSession((state) => state.ready);
  useEffect(() => {
    let live = true;
    const original = useSession.getState().session;
    if (import.meta.env.DEV && import.meta.env.VITE_STUDENT_PREVIEW === 'true') {
      useSession.getState().markReady();
      return;
    }
    if (!original) {
      useSession.getState().markReady();
      return;
    }
    get('/auth/me')
      .then(({ user }) => {
        if (live && original.access_token === useSession.getState().session?.access_token) {
          useSession.getState().mergeSession({ user });
        }
      })
      .catch((err) => {
        if (live && err.status !== 401) setError(err);
      });
    return () => {
      live = false;
    };
  }, [retry]);
  if (!ready)
    return (
      <main className="container py-12">
        {error ? (
          <>
            <Failure
              error={error}
              retry={() => {
                setError(null);
                setRetry((v) => v + 1);
              }}
            />
            <button className="btn btn-outline" onClick={() => useSession.getState().clear()}>
              Clear session and return to sign in
            </button>
          </>
        ) : (
          <Loading />
        )}
      </main>
    );
  return (
    <>
      <Outlet />
      <Dialog
        open={!!notice && dismissedNotice !== notice}
        onOpenChange={(open) => {
          if (!open) setDismissedNotice(notice);
        }}
        title="Your session has ended"
        description="Sign in again to continue with secure access."
        footer={
          <Button asChild onClick={() => setDismissedNotice(notice)}>
            <Link to="/login">Continue to sign in</Link>
          </Button>
        }
      >
        <p>
          Answers already saved to the server are preserved. Your exam timer continues to follow its
          original deadline.
        </p>
      </Dialog>
    </>
  );
}
export function Protected() {
  const session = useSession((state) => state.session);
  const location = useLocation();
  return session ? (
    <Outlet />
  ) : (
    <Navigate to="/login" replace state={{ returnTo: `${location.pathname}${location.search}` }} />
  );
}
export function StudentOnly() {
  const session = useSession((state) => state.session);
  return session?.user?.role === 'student' ? <Outlet /> : <Navigate to="/account" replace />;
}
export function AdminOnly() {
  const session = useSession((state) => state.session);
  return session?.user?.role === 'admin' ? <Outlet /> : <Navigate to="/dashboard" replace />;
}
