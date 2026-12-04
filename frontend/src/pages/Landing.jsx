import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Landmark,
  LineChart,
  ListChecks,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Button, Badge, CircularProgress, ProgressBar } from '../components/ui/index.js';
import { Reveal } from '../components/shared/Reveal';
import { useSession } from '../store/session';

const subjects = [
  ['Accountancy', 'The story behind the numbers.', BookOpen],
  ['Economics', 'Understand the bigger picture.', TrendingUp],
  ['Business Studies', 'Ideas with real-world impact.', Landmark],
  ['Taxation', 'Build clarity around the rules.', Wallet],
  ['Auditing', 'Confidence in every detail.', ListChecks],
  ['Banking', 'Explore how money moves.', Scale],
];
const faqs = [
  [
    'When does my exam timer start?',
    'Your timer starts when you begin an examination. Read the instructions, check the duration and pass mark, then start when you’re ready. The server keeps the official time.',
  ],
  [
    'Can I continue after refreshing the page?',
    'Yes. Sign in to the same account and reopen the active attempt. Answers already saved to the server are restored. Your timer keeps running while the page is closed.',
  ],
  [
    'When can I see my results?',
    'Results are graded by the server after submission. You can review your score and the answers made available by your examination settings.',
  ],
  [
    'What happens if my connection drops?',
    'The exam shows a connection warning. Reconnect before the deadline and check the save indicator. Only answers received by the server can be included in your result.',
  ],
  [
    'How do I recover my account?',
    'Choose “Forgot password?” on the sign-in page. The portal will show whether email recovery is available or an administrator needs to verify your identity.',
  ],
];
export function Landing() {
  const session = useSession((state) => state.session);
  const destination = session ? (session.user.role === 'admin' ? '/admin' : '/exams') : '/register';
  return (
    <>
      <section className="portal-container portal-hero">
        <Reveal className="portal-hero-copy">
          <span className="portal-eyebrow">
            <span className="portal-live-dot" /> BUILT FOR YOUR NEXT CHAPTER
          </span>
          <h1>
            Make knowledge
            <br />
            your <span>advantage.</span>
          </h1>
          <p>
            A focused space for commerce students to take exams, find clarity in their results, and
            move forward with confidence.
          </p>
          <div className="portal-hero-actions">
            <Button asChild size="lg">
              <Link to={destination}>
                {session ? 'Open my workspace' : 'Start your journey'}
                <ArrowUpRight size={18} />
              </Link>
            </Button>
            <Button asChild variant="secondary" size="lg">
              <a href="#how-it-works">See how it works</a>
            </Button>
          </div>
          <div className="portal-hero-proof">
            <span>
              <ShieldCheck size={17} /> Server-verified results
            </span>
            <span>
              <Check size={17} /> Six commerce subjects
            </span>
          </div>
        </Reveal>
        <Reveal className="portal-hero-visual">
          <div className="portal-visual-grid" />
          <div className="portal-preview-label">
            <Sparkles size={15} /> A LITTLE PROGRESS, EVERY DAY
          </div>
          <div className="portal-hero-report">
            <div className="portal-report-heading">
              <span className="portal-report-icon">
                <BookOpenCheck size={22} />
              </span>
              <div>
                <span>YOUR LEARNING, IN PERSPECTIVE</span>
                <strong>Ready for what’s next.</strong>
              </div>
            </div>
            <div className="portal-report-score">
              <CircularProgress value={86} label="Illustrative score">
                <>
                  <strong>
                    86<small>%</small>
                  </strong>
                  <span>Score</span>
                </>
              </CircularProgress>
              <div>
                <Badge tone="success">
                  <CheckCircle2 size={13} /> On track
                </Badge>
                <h2>
                  Understanding
                  <br />
                  that adds up.
                </h2>
                <p>One concept. One step forward.</p>
              </div>
            </div>
            <div className="portal-report-subject">
              <div>
                <span>Accountancy foundations</span>
                <strong>86%</strong>
              </div>
              <ProgressBar
                value={86}
                showValue={false}
                label="Illustrative Accountancy performance"
                tone="accent"
              />
            </div>
            <div className="portal-report-bottom">
              <span>
                <CheckCircle2 size={15} /> Clear results. Useful insights.
              </span>
              <span>Illustrative preview</span>
            </div>
          </div>
          <div className="portal-floating-note">
            <span>
              <LineChart size={22} />
            </span>
            <div>
              <strong>See your strengths.</strong>
              <p>Know where to grow next.</p>
            </div>
          </div>
          <span className="portal-visual-caption">Less distraction. More understanding.</span>
        </Reveal>
      </section>
      <section className="portal-subject-strip" aria-label="Six commerce disciplines">
        <div className="portal-container">
          <span>A FOUNDATION FOR EVERY AMBITION</span>
          <div>
            {subjects.map(([name, , Icon]) => (
              <a href="#subjects" key={name}>
                <Icon size={17} />
                {name}
              </a>
            ))}
          </div>
        </div>
      </section>
      <section className="portal-container portal-section" id="features">
        <div className="portal-section-heading">
          <span className="portal-eyebrow">THOUGHTFULLY BUILT</span>
          <h2>
            Everything you need.
            <br />
            Room to focus.
          </h2>
          <p>
            From a calm exam experience to a clearer view of your progress, every detail has a
            purpose.
          </p>
        </div>
        <div className="portal-feature-grid">
          {[
            [
              Clock3,
              'Time, on your side.',
              'A clear countdown and saved answers help you stay focused on the question in front of you.',
            ],
            [
              CheckCircle2,
              'Clarity after every exam.',
              'Get your score after submission, review your answers, and understand what to revisit.',
            ],
            [
              LineChart,
              'Progress you can see.',
              'Look back at your results, recognize your strengths and give your next study session direction.',
            ],
            [
              ShieldCheck,
              'Confidence in the process.',
              'Secure account access, server-side timing and grading keep the examination process consistent.',
            ],
          ].map(([Icon, title, description], index) => (
            <Reveal key={title} delay={index * 0.03} className="portal-feature">
              <span className="portal-feature-icon">
                <Icon size={23} strokeWidth={1.7} />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="portal-feature-number">0{index + 1}</span>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="portal-subject-section" id="subjects">
        <div className="portal-container">
          <div className="portal-section-heading portal-heading-row">
            <div>
              <span className="portal-eyebrow">YOUR FIELD. YOUR FUTURE.</span>
              <h2>
                Six subjects.
                <br />A world of possibility.
              </h2>
            </div>
            <p>
              Build a well-rounded understanding of commerce, from the fundamentals to the finer
              details.
            </p>
          </div>
          <div className="portal-subject-grid">
            {subjects.map(([name, description, Icon], index) => (
              <Link
                key={name}
                to={destination}
                className={`portal-subject-card portal-subject-${index}`}
              >
                <span className="portal-subject-icon">
                  <Icon size={23} />
                </span>
                <span>
                  <h3>{name}</h3>
                  <p>{description}</p>
                </span>
                <ArrowUpRight size={18} />
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="portal-container portal-section" id="how-it-works">
        <div className="portal-section-heading">
          <span className="portal-eyebrow">A CLEAR PATH FORWARD</span>
          <h2>
            Three steps to
            <br />
            your next breakthrough.
          </h2>
        </div>
        <ol className="portal-step-grid">
          {[
            [
              'Find your focus',
              'Create your account and explore available examinations across your commerce subjects.',
            ],
            [
              'Put it into practice',
              'Read the instructions, begin when you’re ready, and work through each question at your pace.',
            ],
            [
              'Learn from the result',
              'Submit your answers, review your performance and plan what comes next.',
            ],
          ].map(([title, text], i) => (
            <li key={title}>
              <span>0{i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="portal-container portal-faq-section" id="faq">
        <div className="portal-section-heading">
          <span className="portal-eyebrow">A FEW THINGS TO KNOW</span>
          <h2>
            Clarity starts
            <br />
            with a question.
          </h2>
          <p>Good questions deserve straightforward answers.</p>
        </div>
        <div className="portal-faq-list">
          {faqs.map(([question, answer]) => (
            <details key={question}>
              <summary>
                {question}
                <ChevronDown size={19} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="portal-container portal-cta">
        <div>
          <span className="portal-eyebrow">YOUR NEXT STEP IS A SMALL ONE.</span>
          <h2>
            Bring your ambition.
            <br />
            We’ll bring the focus.
          </h2>
          <p>A little practice today. A clearer perspective tomorrow.</p>
        </div>
        <Button asChild size="lg">
          <Link to={destination}>
            {session ? 'Go to my workspace' : 'Create your account'}
            <ArrowUpRight size={18} />
          </Link>
        </Button>
      </section>
    </>
  );
}
