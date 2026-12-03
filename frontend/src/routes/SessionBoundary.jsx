import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { get } from '../api/client';
import { useSession } from '../store/session';
import { Failure, Loading } from '../components/UI';
import { useState } from 'react';

export function SessionBoundary() {
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const ready = useSession((state) => state.ready);
  useEffect(() => {
    let live = true;
    const original = useSession.getState().session;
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
  return <Outlet />;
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
