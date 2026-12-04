import { Link, useRouteError } from 'react-router-dom';
import { Button } from '../components/ui/index.js';
import { Brand, ThemeToggle } from '../components/shared/Navigation';
import { useSession } from '../store/session';

export function StatusPage({ status = 404 }) {
  const session = useSession((state) => state.session);
  const destination = session ? (session.user.role === 'admin' ? '/admin' : '/dashboard') : '/';
  return (
    <div className="cep portal-public">
      <header className="portal-container portal-public-nav">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="portal-status-page">
        <div className="portal-status-card">
          <span className="portal-status-number" aria-hidden="true">
            {status}
          </span>
          <h1>{status === 403 ? 'This space needs different access.' : 'A small detour.'}</h1>
          <p>
            {status === 403
              ? 'Your account doesn’t have access to this page. Return to your workspace to continue.'
              : 'We couldn’t find that page. The address may have changed, or the link may be incomplete.'}
          </p>
          <div className="portal-status-actions">
            <Button asChild>
              <Link to={destination}>{session ? 'Return to my workspace' : 'Return home'}</Link>
            </Button>
            {!session && (
              <Button variant="secondary" asChild>
                <Link to="/login">Sign in</Link>
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
export function RouteError() {
  const error = useRouteError();
  if (error?.status === 404) return <StatusPage />;
  return (
    <div className="cep portal-public">
      <main className="portal-status-page">
        <div className="portal-status-card">
          <span className="portal-eyebrow">LET’S TRY THAT AGAIN</span>
          <h1>This page needs a moment.</h1>
          <p>Reload to try again. Answers already saved to the examination server remain stored.</p>
          <div className="portal-status-actions">
            <Button onClick={() => window.location.reload()}>Reload page</Button>
            <Button asChild variant="secondary">
              <Link to="/">Return home</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
