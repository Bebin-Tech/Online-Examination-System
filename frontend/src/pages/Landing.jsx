import { Link } from 'react-router-dom';
import { BookOpenCheck, Clock3, ChartNoAxesCombined, ShieldCheck } from 'lucide-react';
import { Brand } from '../components/UI';
import { subjects } from '../utils/format';
import { useSession } from '../store/session';

export function Landing() {
  const session = useSession((state) => state.session);
  return (
    <>
      <header className="container landing-nav">
        <Brand />
        <nav aria-label="Public navigation">
          {session ? (
            <Link
              className="btn btn-primary"
              to={session.user.role === 'student' ? '/dashboard' : '/admin'}
            >
              My workspace
            </Link>
          ) : (
            <>
              <Link className="btn btn-plain" to="/login">
                Sign in
              </Link>
              <Link className="btn btn-primary" to="/register">
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>
      <main>
        <section className="container hero">
          <div>
            <p className="eyebrow">THE COMMERCE STUDENT'S WORKSPACE</p>
            <h1>
              Put your knowledge
              <br />
              into <em>perspective.</em>
            </h1>
            <p className="hero-copy">
              A focused place to take your commerce exams, understand your results, and see where to
              go next.
            </p>
            <div className="flex flex-wrap gap-3 mt-8">
              <Link className="btn btn-primary btn-large" to={session ? '/exams' : '/register'}>
                Explore your potential
              </Link>
              <a className="btn btn-outline btn-large" href="#how-it-works">
                How it works
              </a>
            </div>
            <div className="hero-note">
              <ShieldCheck size={18} /> Secure sign-in · Server-verified results
            </div>
          </div>
          <div className="hero-art" aria-label="Prepare, examine, reflect">
            <div className="art-grid" />
            <div className="art-heading">YOUR NEXT CHAPTER</div>
            <BookOpenCheck className="art-book" size={100} strokeWidth={1} />
            <div className="art-line" />
            <p>
              Knowledge.
              <br />
              Clarity.
              <br />
              <span>Progress.</span>
            </p>
            <div className="art-stamp">
              COMMERCE
              <br />
              <strong>06</strong>
              <br />
              CORE SUBJECTS
            </div>
          </div>
        </section>
        <section className="subject-strip">
          <div className="container flex flex-wrap gap-x-8 gap-y-3 justify-between">
            {subjects.map((subject) => (
              <span key={subject}>{subject}</span>
            ))}
          </div>
        </section>
        <section className="container section" id="how-it-works">
          <p className="eyebrow">LESS FRICTION. MORE FOCUS.</p>
          <h2 className="section-heading">A clear path from preparation to progress.</h2>
          <div className="feature-grid">
            {[
              [
                BookOpenCheck,
                '01',
                'Find your examination',
                'Browse your available and upcoming exams. Review the schedule, duration, and marking rules before you begin.',
              ],
              [
                Clock3,
                '02',
                'Stay in your flow',
                'Navigate questions, mark answers for review, and keep track of saved work with a timer synced to the server.',
              ],
              [
                ChartNoAxesCombined,
                '03',
                'Learn from every result',
                'See your score, review explanations, and understand your performance across commerce subjects.',
              ],
            ].map(([Icon, step, title, copy]) => (
              <article className="feature" key={step}>
                <div className="feature-top">
                  <Icon size={26} />
                  <span>{step}</span>
                </div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="footer container">
        Commerce Campus<span>Made for a focused learning journey.</span>
      </footer>
    </>
  );
}
