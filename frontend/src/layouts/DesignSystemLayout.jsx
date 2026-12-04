import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/index.js';
import { Brand, ThemeToggle } from '../components/shared';

export function DesignSystemLayout({ children }) {
  return (
    <div className="cep cep-page">
      <a className="ui-skip-link" href="#design-main">
        Skip to content
      </a>
      <header className="ds-header">
        <div className="ds-header-inner">
          <Brand />
          <div className="ds-header-right">
            <span className="ds-header-label">Design foundations</span>
            <Badge tone="accent">Phase 01</Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="design-main" className="ds-main" tabIndex={-1}>
        {children}
      </main>
      <footer className="ds-footer">
        <Brand />
        <p>A little more clarity. A lot more confidence.</p>
        <Link to="/">Return to the portal</Link>
      </footer>
    </div>
  );
}
