import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Brand, ThemeToggle } from '../components/shared/Navigation';
import { Button, Drawer } from '../components/ui/index.js';
import { useSession } from '../store/session';

export function PublicFooter() {
  return (
    <footer className="portal-footer">
      <div className="portal-container portal-footer-grid">
        <div>
          <Brand />
          <p>
            A clearer view of what you know.
            <br />A confident next step.
          </p>
        </div>
        <nav aria-label="Footer navigation">
          <Link to="/#subjects">Subjects</Link>
          <Link to="/#how-it-works">How it works</Link>
          <Link to="/#faq">Common questions</Link>
        </nav>
        <div>
          <span>COMMERCE EXAM PORTAL</span>
          <p>Built for focused learning.</p>
          <Link to="/login">Student & administrator sign in</Link>
        </div>
      </div>
    </footer>
  );
}
export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const session = useSession((state) => state.session);
  const destination = session?.user.role === 'admin' ? '/admin' : '/dashboard';
  return (
    <div className="cep portal-public">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="portal-public-header">
        <div className="portal-container portal-public-nav">
          <Brand />
          <nav className="portal-desktop-links" aria-label="Public navigation">
            <a href="/#subjects">Subjects</a>
            <a href="/#how-it-works">How it works</a>
            <a href="/#faq">FAQ</a>
          </nav>
          <div className="portal-nav-actions">
            <ThemeToggle />
            {session ? (
              <Button asChild>
                <Link to={destination}>My workspace</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="portal-desktop-signin">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register">Get started</Link>
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="portal-menu-button"
              aria-label="Open public navigation"
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </Button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <PublicFooter />
      <Drawer
        open={open}
        onOpenChange={setOpen}
        title="Explore the portal"
        description="Everything you need to get started."
      >
        <nav className="portal-drawer-links" aria-label="Public mobile navigation">
          {[
            ['/#subjects', 'Subjects'],
            ['/#how-it-works', 'How it works'],
            ['/#faq', 'Common questions'],
            ...(session
              ? [[destination, 'My workspace']]
              : [
                  ['/login', 'Sign in'],
                  ['/register', 'Create account'],
                ]),
          ].map(([to, label]) => (
            <Link key={to} to={to} onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="portal-drawer-theme">
          <span>Appearance</span>
          <ThemeToggle />
        </div>
      </Drawer>
    </div>
  );
}
