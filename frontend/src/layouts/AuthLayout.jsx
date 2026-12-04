import { Link } from 'react-router-dom';
import { BookOpen, Check, ShieldCheck, Sparkles } from 'lucide-react';
import { Brand, ThemeToggle } from '../components/shared/Navigation';

export function AuthLayout({ children }) {
  return (
    <div className="cep portal-auth">
      <a href="#auth-main" className="skip-link">
        Skip to form
      </a>
      <aside className="portal-auth-story">
        <Brand />
        <div className="portal-auth-story-content">
          <span className="portal-eyebrow">A LITTLE CLEARER, EVERY DAY</span>
          <h2>
            Knowledge that
            <br />
            opens doors.
          </h2>
          <p>
            A focused space to put your commerce knowledge into practice—and understand where to
            grow.
          </p>
          <div className="portal-study-art" aria-hidden="true">
            <div className="portal-study-book">
              <BookOpen size={48} strokeWidth={1.25} />
              <span>YOUR NEXT CHAPTER</span>
              <strong>
                Start with
                <br />
                understanding.
              </strong>
              <div className="portal-book-lines">
                <i />
                <i />
                <i />
              </div>
            </div>
            <div className="portal-study-note">
              <Check size={18} />
              <span>One step closer.</span>
            </div>
            <Sparkles className="portal-study-spark" size={28} />
          </div>
          <div className="portal-auth-subjects">
            Accountancy · Economics · Business Studies
            <br />
            Taxation · Auditing · Banking
          </div>
        </div>
        <p className="portal-auth-trust">
          <ShieldCheck size={17} /> Secure access. A calmer experience.
        </p>
      </aside>
      <div className="portal-auth-content">
        <header className="portal-auth-top">
          <Link to="/" className="portal-back-link">
            Back to home
          </Link>
          <ThemeToggle />
        </header>
        <div className="portal-auth-mobile-brand">
          <Brand />
        </div>
        <main id="auth-main" tabIndex={-1} className="portal-auth-form">
          {children}
        </main>
        <footer className="portal-auth-bottom">Commerce Exam Portal · Learn with purpose.</footer>
      </div>
    </div>
  );
}
