import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileText,
  Flag,
  Home,
  LayoutDashboard,
  MoreHorizontal,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  CircularProgress,
  ConfirmDialog,
  DatePicker,
  DateTime,
  Dialog,
  Drawer,
  Input,
  LoadingSkeleton,
  ProgressBar,
  RadioCard,
  Select,
  StatCard,
  Stepper,
  Tabs,
  Textarea,
  Tooltip,
} from '../components/ui/index.js';
import {
  BarChartCard,
  Breadcrumbs,
  CountdownTimer,
  DataTable,
  DonutChartCard,
  EmptyState,
  ErrorState,
  FileDropzone,
  FilterBar,
  LineChartCard,
  MobileBottomNav,
  QuestionNavigator,
  RadarChartCard,
  Reveal,
  SearchBar,
  Sidebar,
  ThemePreference,
  Topbar,
} from '../components/shared';
import { DesignSystemLayout } from '../layouts/DesignSystemLayout';
import { demoQuestions, demoResults, demoSubjects, demoTrend } from '../features/student/demoData';
import { useToasts } from '../store/toasts';

const formSchema = z.object({
  email: z.email('Enter a valid email address.'),
  name: z.string().trim().min(2, 'Use at least two characters.'),
});
const notify = (message, tone) => useToasts.getState().add(message, tone);
function Panel({ title, description, children, className = '' }) {
  return (
    <Card className={`ds-panel ${className}`}>
      <header>
        <h3>{title}</h3>
        {description && <p className="ui-description">{description}</p>}
      </header>
      {children}
    </Card>
  );
}
function Foundations() {
  return (
    <div className="ds-stack">
      <div className="ds-section-intro">
        <div>
          <span className="ds-eyebrow">A CLEAR VISUAL LANGUAGE</span>
          <h2>Room to think. Confidence to act.</h2>
        </div>
        <p>
          Indigo gives actions a clear priority. Teal marks steady progress. Neutral surfaces let
          the learning lead.
        </p>
      </div>
      <div className="ds-token-grid">
        {[
          ['Primary', 'Indigo', 'var(--primary)', 'var(--primary-foreground)'],
          ['Accent', 'Teal', 'var(--accent)', 'var(--accent-foreground)'],
          ['Canvas', 'Slate', 'var(--background)', 'var(--foreground)'],
          ['Surface', 'Card', 'var(--card)', 'var(--foreground)'],
        ].map(([label, name, bg, fg]) => (
          <div className="ds-swatch" key={label}>
            <div style={{ background: `hsl(${bg})`, color: `hsl(${fg})` }}>
              <span>Aa</span>
              <ShieldCheck size={20} />
            </div>
            <p>
              {label}
              <strong>{name}</strong>
            </p>
          </div>
        ))}
      </div>
      <div className="ds-grid-2">
        <Panel
          title="A measured type scale"
          description="Inter, hosted with the application. Clear hierarchy at every size."
        >
          <div className="ds-type-samples">
            <div>
              <span>48 / Display</span>
              <strong>Make progress.</strong>
            </div>
            <div>
              <span>32 / Heading</span>
              <h2>Your next chapter</h2>
            </div>
            <div>
              <span>20 / Section</span>
              <h3>Knowledge that adds up.</h3>
            </div>
            <div>
              <span>16 / Body</span>
              <p>A focused place to learn, examine, and reflect.</p>
            </div>
            <div>
              <span>14 / Supporting</span>
              <p className="ui-description">Everything saved. You’re ready to continue.</p>
            </div>
            <div>
              <span>12 / Metadata</span>
              <small>ACCOUNTANCY · 30 MINUTES</small>
            </div>
          </div>
        </Panel>
        <Panel
          title="Semantic, never decorative"
          description="Use both a label and a visual cue to communicate state."
        >
          <div className="ds-badge-row">
            <Badge tone="success" icon={CheckCircle2}>
              Passed
            </Badge>
            <Badge tone="danger">Not passed</Badge>
            <Badge tone="warning" icon={Flag}>
              Marked for review
            </Badge>
            <Badge tone="primary">Available</Badge>
            <Badge>Upcoming</Badge>
          </div>
          <div className="ds-divider" />
          <ThemePreference />
          <div className="ds-divider" />
          <div className="ds-principles">
            <p>
              <ShieldCheck size={18} />
              Visible focus, readable contrast, honest states.
            </p>
            <p>
              <SlidersHorizontal size={18} />
              An 8px rhythm. 12px controls. 16px surfaces.
            </p>
            <p>
              <Clock3 size={18} />
              Quiet 200ms transitions. Reduced motion respected.
            </p>
          </div>
        </Panel>
      </div>
      <Panel
        title="An eight-point rhythm"
        description="Spacing belongs to a shared system, rather than a different guess on every page."
      >
        <div className="ds-spacing">
          {[8, 16, 24, 32, 48, 64].map((size) => (
            <div key={size}>
              <span style={{ width: size, height: size }} />
              <small>{size}px</small>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
function FormsAndOverlays() {
  const [choice, setChoice] = useState('resource');
  const [file, setFile] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { name: '', email: '' },
  });
  function demonstrateLoading() {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      notify('The example action is complete.');
    }, 800);
  }
  return (
    <div className="ds-stack">
      <Panel
        title="Actions with a clear hierarchy"
        description="One primary action per context. Loading preserves the button’s label and layout."
      >
        <div className="ds-button-row">
          <Button onClick={() => notify('Your changes are saved.')}>
            <CheckCircle2 size={16} />
            Save changes
          </Button>
          <Button variant="accent" onClick={() => setModal(true)}>
            View instructions
          </Button>
          <Button variant="secondary" onClick={() => setDrawer(true)}>
            Open details
          </Button>
          <Button variant="ghost" onClick={() => notify('You can keep reviewing.', 'info')}>
            Keep reviewing
          </Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Remove example
          </Button>
          <Button loading={busy} onClick={demonstrateLoading}>
            {busy ? 'Saving changes' : 'Try loading state'}
          </Button>
          <Tooltip content="More examination actions">
            <Button
              variant="secondary"
              size="icon"
              aria-label="More actions"
              onClick={() => notify('This is the component preview.', 'info')}
            >
              <MoreHorizontal size={20} />
            </Button>
          </Tooltip>
        </div>
      </Panel>
      <div className="ds-grid-2">
        <Panel
          title="Thoughtful form controls"
          description="Labels stay visible. Errors appear beside the field that needs attention."
        >
          <form
            className="ds-form"
            noValidate
            onSubmit={form.handleSubmit(() =>
              notify('The demonstration form is valid. No account data was sent.'),
            )}
          >
            <Input
              label="Full name"
              placeholder="Your full name"
              autoComplete="name"
              error={form.formState.errors.name}
              {...form.register('name')}
            />
            <Input
              label="Email address"
              type="email"
              placeholder="you@college.edu"
              autoComplete="email"
              error={form.formState.errors.email}
              {...form.register('email')}
            />
            <div className="ds-grid-2">
              <Select label="Subject" defaultValue="Accountancy">
                {[
                  'Accountancy',
                  'Economics',
                  'Business Studies',
                  'Taxation',
                  'Auditing',
                  'Banking',
                ].map((subject) => (
                  <option key={subject}>{subject}</option>
                ))}
              </Select>
              <Select label="Difficulty" defaultValue="medium">
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </div>
            <div className="ds-grid-2">
              <DatePicker label="Examination date" />
              <DateTime label="Opening time" />
            </div>
            <Textarea
              label="Student instructions"
              placeholder="Explain the rules in a few clear sentences."
              hint="Keep instructions brief and easy to understand."
            />
            <Checkbox
              label="I have reviewed the examination rules"
              description="Your timer starts only when you begin the examination."
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <Button type="submit">Validate example form</Button>
          </form>
        </Panel>
        <div className="ds-stack">
          <Panel
            title="Answers deserve room"
            description="Native radio behavior, generous touch targets, and an unmistakable selected state."
          >
            <fieldset className="ds-radio-group">
              <legend>Which best describes an asset?</legend>
              {[
                ['resource', 'A', 'A controlled economic resource'],
                ['liability', 'B', 'An obligation to another party'],
                ['income', 'C', 'Only a cash receipt'],
              ].map(([value, letter, label]) => (
                <RadioCard
                  key={value}
                  label={label}
                  letter={letter}
                  name="demo-answer"
                  value={value}
                  checked={choice === value}
                  onChange={() => setChoice(value)}
                />
              ))}
            </fieldset>
          </Panel>
          <Panel
            title="CSV files, reviewed first"
            description="Choose a file, then validate and preview before any import."
          >
            <FileDropzone file={file} onFileChange={setFile} />
          </Panel>
        </div>
      </div>
      <Dialog
        open={modal}
        onOpenChange={setModal}
        title="Before you begin"
        description="A calm moment to check the essentials."
        footer={<Button onClick={() => setModal(false)}>I understand</Button>}
      >
        <div className="ds-form">
          <p>
            This example uses accessible focus trapping and returns focus to your workspace when it
            closes.
          </p>
          <Checkbox label="I have read the instructions" />
        </div>
      </Dialog>
      <Drawer
        open={drawer}
        onOpenChange={setDrawer}
        title="Accountancy foundations"
        description="Examination details · demonstration only"
      >
        <div className="ds-form">
          <Badge tone="primary">Available</Badge>
          <p>Practise double-entry bookkeeping, adjustments, and financial statements.</p>
          <div className="ds-detail-pairs">
            <span>
              Duration<strong>30 minutes</strong>
            </span>
            <span>
              Questions<strong>20 questions</strong>
            </span>
            <span>
              Pass mark<strong>40%</strong>
            </span>
          </div>
          <Button
            onClick={() => {
              setDrawer(false);
              notify('Preview closed. No examination was started.', 'info');
            }}
          >
            Done reviewing
          </Button>
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove this example?"
        description="This is a component demonstration. Your real examinations and results are unaffected."
        confirmLabel="Remove example"
        destructive
        onConfirm={() => notify('The demonstration action is complete.')}
      />
    </div>
  );
}
function DataAndPatterns() {
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('all');
  const [selected, setSelected] = useState([]);
  const [record, setRecord] = useState(null);
  const [question, setQuestion] = useState(7);
  const [step, setStep] = useState(1);
  const rows = demoResults.filter(
    (row) =>
      row.title.toLowerCase().includes(search.toLowerCase()) &&
      (subject === 'all' || row.subject === subject),
  );
  const columns = [
    {
      key: 'title',
      label: 'Examination',
      sortable: true,
      render: (row) => (
        <div className="ds-table-title">
          <strong>{row.title}</strong>
          <small>{row.subject}</small>
        </div>
      ),
    },
    { key: 'date', label: 'Completed' },
    {
      key: 'percentage',
      label: 'Score',
      sortable: true,
      render: (row) => <strong>{row.percentage}%</strong>,
    },
    {
      key: 'status',
      label: 'Outcome',
      render: (row) => (
        <Badge tone={row.status === 'Passed' ? 'success' : 'danger'}>{row.status}</Badge>
      ),
    },
  ];
  return (
    <div className="ds-stack">
      <div className="ds-section-intro">
        <div>
          <span className="ds-eyebrow">BUILT FOR REAL WORK</span>
          <h2>Clarity in every state.</h2>
        </div>
        <p>
          Useful controls, readable charts, and clear next steps—even when there’s nothing to show
          yet.
        </p>
      </div>
      <div className="ds-stack">
        <FilterBar
          count={rows.length}
          onReset={() => {
            setSearch('');
            setSubject('all');
          }}
        >
          <SearchBar
            value={search}
            onChange={setSearch}
            label="Search demonstration results"
            placeholder="Find an examination…"
          />
          <Select
            label="Filter subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          >
            <option value="all">All subjects</option>
            {demoResults.map((row) => (
              <option key={row.subject}>{row.subject}</option>
            ))}
          </Select>
        </FilterBar>
        <DataTable
          caption="Demonstration examination results"
          rows={rows}
          columns={columns}
          preferenceKey="showcase.results"
          selectable
          selectedIds={selected}
          onSelectionChange={setSelected}
          onRowClick={setRecord}
          pageSize={4}
          emptyDescription="Try a different examination title or subject."
        />
      </div>
      <div className="ds-grid-2">
        <LineChartCard
          title="A little better, every month"
          description="Performance trend · illustrative data"
          data={demoTrend}
          unit="%"
        />
        <RadarChartCard
          title="Strength across subjects"
          description="Six commerce disciplines · illustrative data"
          data={demoSubjects}
          unit="%"
        />
      </div>
      <div className="ds-grid-2">
        <BarChartCard
          title="Subject performance"
          description="Exact values are always available below the chart."
          data={demoSubjects.slice(0, 4)}
          unit="%"
        />
        <DonutChartCard
          title="Outcomes at a glance"
          description="Illustrative completed attempts"
          data={[
            { name: 'Passed', value: 20 },
            { name: 'Not passed', value: 4 },
          ]}
        />
      </div>
      <div className="ds-grid-2">
        <Panel
          title="Progress, without distraction"
          description="The exam timer receives server-synced remaining time; it does not invent its own deadline."
        >
          <div className="ds-timer-row">
            <CountdownTimer remainingMs={1542000} />
            <CountdownTimer remainingMs={173000} />
            <CountdownTimer remainingMs={42000} />
          </div>
          <ProgressBar value={7} max={12} label="Questions answered" showValue />
          <div className="ds-divider" />
          <QuestionNavigator
            questions={demoQuestions}
            currentIndex={question}
            onSelect={setQuestion}
          />
        </Panel>
        <Panel
          title="A clear path through complex forms"
          description="Completed and current steps have distinct, labeled states."
        >
          <Stepper
            steps={['Basics', 'Schedule', 'Rules', 'Review']}
            current={step}
            onStepChange={setStep}
          />
          <div className="ds-divider" />
          <ProgressBar value={step + 1} max={4} label="Examination setup" showValue />
          <div className="ds-button-row">
            <Button
              variant="secondary"
              disabled={step === 0}
              onClick={() => setStep((value) => value - 1)}
            >
              Previous
            </Button>
            <Button disabled={step === 3} onClick={() => setStep((value) => value + 1)}>
              Continue
            </Button>
          </div>
          <div className="ds-divider" />
          <div className="ds-avatar-row">
            <Avatar name="Maya Raman" size="lg" />
            <div>
              <strong>Maya Raman</strong>
              <p className="ui-description">Student · illustrative profile</p>
            </div>
          </div>
        </Panel>
      </div>
      <div className="ds-grid-2">
        <Card>
          <EmptyState
            title="Your progress starts here"
            description="Complete your first examination to see your strengths take shape."
            action={
              <Button
                variant="secondary"
                onClick={() =>
                  notify('Examination discovery is introduced in the Student phase.', 'info')
                }
              >
                Explore examinations
              </Button>
            }
          />
        </Card>
        <Panel
          title="Loading, with less uncertainty"
          description="Skeletons preserve the shape of the incoming content."
        >
          <LoadingSkeleton rows={3} />
        </Panel>
      </div>
      <ErrorState
        title="The connection needs a moment"
        error={{
          message: 'Your saved answers are safe. Reconnect and try again when you’re ready.',
        }}
        onRetry={() =>
          notify('Retry interaction confirmed. This is a demonstration state.', 'info')
        }
      />
      <Drawer
        open={!!record}
        onOpenChange={(open) => {
          if (!open) setRecord(null);
        }}
        title={record?.title || 'Examination result'}
        description="Demonstration result; no real Student data."
      >
        {record && (
          <div className="ds-result-preview">
            <CircularProgress value={record.percentage} label="Score" />
            <Badge tone={record.status === 'Passed' ? 'success' : 'danger'}>{record.status}</Badge>
            <p>
              {record.subject} · {record.date}
            </p>
          </div>
        )}
      </Drawer>
    </div>
  );
}
function NavigationPatterns() {
  const [active, setActive] = useState('/dashboard');
  const studentItems = [
    { to: '/dashboard', label: 'Overview', icon: Home },
    { to: '/exams', label: 'Exams', icon: BookOpen },
    { to: '/results', label: 'Results', icon: TrendingUp },
    { to: '/profile', label: 'Profile', icon: Users },
  ];
  const adminItems = [
    { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/admin/exams', label: 'Examinations', icon: BookOpen },
    { to: '/admin/questions', label: 'Question bank', icon: FileText },
    { to: '/admin/results', label: 'Results', icon: TrendingUp },
    { to: '/admin/students', label: 'Students', icon: Users },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];
  return (
    <div className="ds-stack">
      <Panel
        title="Orientation, at every screen size"
        description="Navigation patterns accept role-specific links and real user data. Full layouts follow in Phase 2."
      >
        <Breadcrumbs
          items={[{ label: 'Workspace', href: '/design-system' }, { label: 'Design foundations' }]}
        />
      </Panel>
      <div className="ds-navigation-demo">
        <Sidebar
          items={adminItems}
          activePath={active}
          onNavigate={setActive}
          footer={<span className="ui-hint">A focused place to manage learning.</span>}
        />
        <div className="ds-navigation-main">
          <Topbar
            breadcrumbs={[{ label: 'Administration' }, { label: 'Overview' }]}
            onNotifications={() => notify('No new notifications in this preview.', 'info')}
          />
          <div className="ds-navigation-content">
            <Badge tone="primary">Navigation preview</Badge>
            <h3>Your workspace, in focus.</h3>
            <p>
              The sidebar can collapse. Active destinations stay clear. Mobile navigation keeps the
              most frequent actions close.
            </p>
            <div className="ds-inline-avatars">
              <Avatar name="Maya Raman" />
              <Avatar name="Arjun Patel" />
              <Avatar name="Nila Shah" />
            </div>
          </div>
          <MobileBottomNav items={studentItems} activePath={active} onNavigate={setActive} />
        </div>
      </div>
    </div>
  );
}
export function DesignSystem() {
  return (
    <DesignSystemLayout>
      <Reveal>
        <div className="ds-hero">
          <div className="ds-hero-copy">
            <div className="ds-hero-label">
              <span />
              COMMERCE EXAM PORTAL · DESIGN SYSTEM
            </div>
            <h1>Clarity, by design.</h1>
            <p>
              A calm, considered workspace for your next chapter. Built around the moments that
              matter—from the first question to the final result.
            </p>
            <div className="ds-hero-tags">
              <Badge icon={ShieldCheck}>Accessible by intention</Badge>
              <Badge icon={BookOpen}>Six commerce subjects</Badge>
            </div>
          </div>
          <Card className="ds-hero-preview">
            <header>
              <span className="ds-eyebrow">YOUR PROGRESS, IN PERSPECTIVE</span>
              <Badge tone="success" icon={CheckCircle2}>
                On track
              </Badge>
            </header>
            <div className="ds-hero-score">
              <CircularProgress value={86} size={116} label="Average score" />
              <div>
                <span className="ui-description">Accountancy foundations</span>
                <h3>A stronger understanding.</h3>
                <p>Small steps. Lasting confidence.</p>
              </div>
            </div>
            <div className="ds-divider" />
            <div className="ds-preview-foot">
              <span>
                <span className="ds-status-icon">
                  <CheckCircle2 size={16} />
                </span>
                All answers saved
              </span>
              <small>Illustrative preview</small>
            </div>
          </Card>
        </div>
      </Reveal>
      <div className="ds-stats">
        <StatCard label="Exams completed" value="24" note="Across six subjects" icon={BookOpen} />
        <StatCard
          label="Average score"
          value="78.5%"
          change={{ label: '+6.2 pts' }}
          note="This semester"
          icon={TrendingUp}
          tone="accent"
        />
        <StatCard label="Best performance" value="92%" note="Business Studies" icon={Award} />
        <StatCard
          label="Ready for your next step"
          value="3 exams"
          note="Available to explore"
          icon={Clock3}
          tone="accent"
        />
      </div>
      <div className="ds-showcase-heading">
        <div>
          <span className="ds-eyebrow">ONE SYSTEM. EVERY EXPERIENCE.</span>
          <h2>The building blocks of better learning.</h2>
        </div>
        <p>Development preview · all records on this page are synthetic.</p>
      </div>
      <Tabs
        label="Design system sections"
        defaultValue="foundations"
        items={[
          { value: 'foundations', label: 'Foundations', content: <Foundations /> },
          { value: 'components', label: 'Forms & actions', content: <FormsAndOverlays /> },
          { value: 'patterns', label: 'Data & exam patterns', content: <DataAndPatterns /> },
          { value: 'navigation', label: 'Navigation', content: <NavigationPatterns /> },
        ]}
      />
    </DesignSystemLayout>
  );
}
