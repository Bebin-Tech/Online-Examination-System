"""Build the exact 80-page as-built report from reviewed prose and repository sources.

Run with Python + reportlab + pypdf. No network, application database or secrets
are read. All content must fit at its normal font size; overflow fails the build.
"""
from pathlib import Path
import html
import json
import re
import subprocess
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, Table, TableStyle, Spacer, Preformatted, Flowable
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/pdf'
OUT.mkdir(parents=True, exist_ok=True)
PDF = OUT / 'Commerce-Exam-Portal-Project-Documentation.pdf'
W, H = 595.276, 841.89
M, BODY = 48, 499.276
INK, MUTED, INDIGO, TEAL = map(HexColor, ['#17243c', '#526078', '#2b28cd', '#087f80'])
LIGHT, BORDER = HexColor('#f3f5fa'), HexColor('#dce2ef')
font_dir = Path('C:/Windows/Fonts')
if (font_dir/'arial.ttf').exists():
    pdfmetrics.registerFont(TTFont('Body', str(font_dir/'arial.ttf')))
    pdfmetrics.registerFont(TTFont('BodyBold', str(font_dir/'arialbd.ttf')))
else:
    raise SystemExit('Arial TTF required for deterministic report typography.')
styles = {
    'body': ParagraphStyle('body', fontName='Body', fontSize=10.2, leading=15.1, textColor=INK, spaceAfter=9),
    'small': ParagraphStyle('small', fontName='Body', fontSize=8.5, leading=12, textColor=MUTED, spaceAfter=6),
    'head': ParagraphStyle('head', fontName='BodyBold', fontSize=12, leading=16, textColor=TEAL, spaceAfter=9),
    'cell': ParagraphStyle('cell', fontName='Body', fontSize=8.2, leading=11.4, textColor=INK),
    'cellhead': ParagraphStyle('cellhead', fontName='BodyBold', fontSize=8.3, leading=11.4, textColor=white),
    'title': ParagraphStyle('title', fontName='BodyBold', fontSize=25, leading=30, textColor=INK, spaceAfter=16),
    'code': ParagraphStyle('code',fontName='Courier',fontSize=8.1,leading=11.5,textColor=INK,backColor=LIGHT,borderPadding=10),
}

def plain(value):
    value=value.replace('\u2011','-').replace('\u2013','-').replace('\u2014',' - ').replace('\u2192',' -> ')
    value=value.replace('\u2019',"'").replace('\u2018',"'").replace('\u201c','"').replace('\u201d','"')
    value=re.sub(r'\[([^\]]+)\]\(([^)]+)\)',r'\1 (\2)',value)
    # Preserve identifier underscores and arithmetic operators. Only Markdown
    # code/emphasis delimiters are removed from prose.
    value=value.replace('`','').replace('**','')
    return value

def p(value, kind='body'):
    return Paragraph(html.escape(plain(value)).replace('\n','<br/>'), styles[kind])

def table(rows, widths=None):
    if widths is None: widths=[BODY/len(rows[0])]*len(rows[0])
    cells=[[p(str(v),'cellhead' if i==0 else 'cell') for v in row] for i,row in enumerate(rows)]
    obj=Table(cells,colWidths=widths,hAlign='LEFT')
    obj.setStyle(TableStyle([
        ('BACKGROUND',(0,0),(-1,0),INDIGO),('ROWBACKGROUNDS',(0,1),(-1,-1),[white,LIGHT]),
        ('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),8),
        ('RIGHTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),6),
        ('BOTTOMPADDING',(0,0),(-1,-1),6),('LINEBELOW',(0,-1),(-1,-1),.5,BORDER)
    ]))
    return obj

class Diagram(Flowable):
    def __init__(self, mode):
        super().__init__();self.width=BODY;self.height=205 if mode!='er' else 260;self.mode=mode
    def draw(self):
        c=self.canv
        def box(x,y,w,h,title,detail=''):
            c.setFillColor(LIGHT);c.setStrokeColor(BORDER);c.roundRect(x,y,w,h,7,fill=1,stroke=1)
            c.setFillColor(INDIGO);c.setFont('BodyBold',9);c.drawCentredString(x+w/2,y+h-18,title)
            if detail:
                c.setFillColor(MUTED);c.setFont('Body',7.5)
                for j,line in enumerate(detail.split('|')):c.drawCentredString(x+w/2,y+h-33-j*11,line)
        def line(x,y,a,b,label=''):
            c.setStrokeColor(TEAL);c.setLineWidth(1);c.line(x,y,a,b)
            if abs(y-b)<1:
                s=1 if a>x else -1;c.line(a,b,a-s*5,b+3);c.line(a,b,a-s*5,b-3)
            if label:c.setFillColor(MUTED);c.setFont('Body',7);c.drawCentredString((x+a)/2,(y+b)/2+6,label)
        if self.mode in ['arch','context']:
            box(0,126,115,65,'Student / Admin','React browser client')
            box(190,126,120,65,'PHP REST API','Auth + policy + grading')
            box(385,126,114,65,'MySQL 8','Durable source of truth')
            line(115,158,190,158,'HTTPS / JSON');line(310,158,385,158,'Prepared SQL')
            box(190,15,120,65,'Private workers','Expiry + encrypted mail')
            box(385,15,114,65,'Brevo HTTPS','Recovery delivery')
            line(250,126,250,80);line(310,48,385,48,'TLS')
        elif self.mode=='dfd':
            names=[('1. Authenticate','Current account'),('2. Start attempt','Validate + snapshot'),('3. Save answers','Revision + ownership'),('4. Finalize','Lock + grade'),('5. Review','Authorized result')]
            for i,(name,detail) in enumerate(names):box(i*102,126,91,65,name,detail)
            for i in range(4):line(i*102+91,158,(i+1)*102,158)
            box(90,15,145,62,'Exam / question store','Mutable authored content')
            box(275,15,145,62,'Attempt / answer store','Fixed order + final grades')
            line(150,126,160,77);line(320,126,345,77)
        elif self.mode=='er':
            coords={'users':(0,190),'exams':(185,190),'questions':(370,190),'options':(370,105),'attempts':(185,105),'attempt_answers':(185,20),'audit_logs':(0,105),'password_reset_tokens':(0,20),'attempt_events':(370,20)}
            # Route relationships in the gaps; never draw through entity names.
            line(129,215,185,215,'1:N');line(314,215,370,215,'1:N')
            line(434,190,434,156);line(249,190,249,156)
            line(64,190,64,156);line(249,105,249,71)
            for points in [[(0,215),(-13,215),(-13,45),(0,45)],[(129,199),(151,199),(151,130),(185,130)],[(314,130),(340,130),(340,45),(370,45)]]:
                for (x,y),(a,b) in zip(points,points[1:]):line(x,y,a,b)
            for key,(x,y) in coords.items():box(x,y,129,51,key)
            c.setFont('Body',7.5);c.setFillColor(MUTED);c.drawString(0,0,'Conceptual FK map; auth_rate_limits is an independent bucket store. See data dictionary for deletion rules.')
        elif self.mode=='state':
            box(0,115,135,65,'in_progress','Saved revision n|Server deadline fixed')
            box(330,115,150,65,'submitted','Manual before deadline|Immutable result')
            box(330,15,150,65,'expired','Deadline finalization|Immutable result')
            line(135,148,330,148,'submit + grade');line(135,115,330,48,'timeout + grade')
        elif self.mode=='wire':
            box(0,150,499,42,'Exam title | Timer | Submit','')
            box(0,8,335,130,'Question + four tappable choices','Marks and penalty|Review flag + clear|Saved status|Previous / Next')
            box(350,8,149,130,'Navigator','Answered / unanswered|Marked / current|Phone: bottom sheet')

specs=[]
for line in (ROOT/'docs/report/pages.txt').read_text(encoding='utf8').splitlines():
    title,chapter,source,selector,intro=line.split('|',4)
    specs.append(dict(title=title,chapter=chapter,source=source,selector=selector,intro=intro))
assert len(specs)==80
used=set()

def section_text(path, selector):
    text=(ROOT/path).read_text(encoding='utf8')
    if not selector:return text
    lines=text.splitlines();start=None;level=0
    for i,line in enumerate(lines):
        m=re.match(r'^(#{1,6})\s+(.+)$',line)
        if m and m[2].strip().lstrip('#').strip()==selector:
            start=i+1;level=len(m[1]);break
    if start is None:raise ValueError(f'Section missing: {path}: {selector}')
    end=len(lines)
    for i in range(start,len(lines)):
        m=re.match(r'^(#{1,6})\s+',lines[i])
        if m and len(m[1])<=level:end=i;break
    return '\n'.join(lines[start:end])

def source_units(spec):
    if not spec['source'] or spec['selector'].startswith('TABLE:'):return []
    text=section_text(spec['source'],spec['selector'])
    # The report presents reviewed prose, not historical phase delivery notes or
    # raw source listings. Complete source documents remain in the source map.
    text=re.sub(r'```.*?```','',text,flags=re.S)
    text=re.sub(r'^\|.*$', '',text,flags=re.M)
    units=[]
    for part in re.split(r'\n\s*\n',text):
        lines=[re.sub(r'^\s*(?:[-*]|\d+\.)\s+','',x).strip() for x in part.splitlines() if not x.startswith('#')]
        part=' '.join(x for x in lines if x)
        if len(part)<65:continue
        if re.search(r'not implemented yet|arrive in Phase|remains? Phase|later frontend|SMTP.*required in production|smtp required|existing React Router v6|These changes are local|next phases|not a production release|Phase 0|begins only|TODO',part,re.I):continue
        part=part.replace('The API connection settings will be added in Phase 2.','The backend environment supplies the API database connection settings.')
        part=part.replace('Credential/bootstrap tooling is part of Phase 2; the runtime user will not need CREATE/DROP/ALTER privileges.','The CLI bootstrap is implemented; the runtime user does not need CREATE/DROP/ALTER privileges.')
        part=part.replace('the later UI will display Asia/Kolkata','the UI displays local times')
        part=part.replace('Normal API creation will require an Admin.','Normal API creation requires an Admin.')
        part=re.sub(r'This refines the planning document.*?Phase 2 rather than distributing reusable demo credentials\.','Accounts are created through registration and private Admin bootstrap; no reusable demo credentials are distributed.',part)
        part=part.replace('Administrator sign-in is handled honestly with an account page and Phase 5 notice.','Administrator sign-in opens the implemented Admin workspace.')
        part=part.replace('Those counts are empty until the later anti-cheat event workflow records events.','Counts are empty if the attempt has no recorded events.')
        part=part.replace('Top performers are the ten Students ordered','Top performers are the active consenting Students ordered')
        part=part.replace('PHP 8.2 support ends 2026-12-31.','Plan a reviewed PHP runtime upgrade using the supported dependency matrix.')
        if re.search(r'\bpassword\s*[:=]\s*["\']',part,re.I):continue
        if len(part.split())>190:
            # Long bullet groups become complete sentence units, never fragments.
            sentences=re.split(r'(?<=[.!?])\s+(?=[A-Z0-9])',part)
            group=''
            for sentence in sentences:
                if len((group+' '+sentence).split())>140 and group:units.append(group);group=''
                group=(group+' '+sentence).strip()
            if group:units.append(group)
        else:units.append(part)
    return units

def schema_table(name):
    schema=(ROOT/'database/schema.sql').read_text()
    block=re.search(r'CREATE TABLE '+re.escape(name)+r' \((.*?)\n\) ENGINE',schema,re.S)[1]
    rows=[['Column','Type / nullability','Purpose / constraint']]
    meanings={
        'id':'Primary record identity','email':'Unique normalized login identity','password_hash':'Private password digest',
        'role':'Student or Admin; never public-writable','token_version':'Invalidates prior JWT versions','leaderboard_opt_in':'Default false; explicit Student consent',
        'created_at':'UTC creation timestamp','updated_at':'UTC update timestamp','is_active':'Boolean access or content visibility',
        'started_at':'Original start; never reset on resume','deadline_at':'min(start + duration, exam close)','snapshot':'Private versioned question/order/grading JSON',
        'answer_revision':'Serialized save acknowledgment counter','active_user_id':'Generated nullable uniqueness guard',
        'submitted_at':'Actual finalization time','score':'Final floored awarded total','max_score':'Available marks fixed at start','percentage':'Two-place result display value',
        'passed':'Persisted exact-ratio decision','selected_option_id':'Choice inside immutable snapshot','marked_for_review':'Independent advisory Student flag',
        'is_correct':'Private key or finalized correctness','awarded_marks':'Signed per-question result','deleted_at':'Soft deletion; preserve history',
        'token_hash':'Digest only; never usable reset plaintext','expires_at':'Recovery-token validity boundary','used_at':'One-use consumption time',
        'client_event_id':'UUID replay identity','event_type':'Allowlisted advisory activity signal','occurred_at':'Server receipt time',
        'created_by':'Admin author; null for system seed','title':'Human-readable exam title','description':'Catalog summary text','instructions':'Rules shown before start',
        'pass_percentage':'Inclusive threshold from 0 to 100','duration_minutes':'1 to 480 minutes','starts_at':'Inclusive start-window opening','ends_at':'Exclusive start-window close',
        'marks_per_question':'Positive inherited correct-answer award','negative_marking_enabled':'Boolean; false forces zero penalties','negative_marks':'Default wrong-answer deduction',
        'attempt_limit':'Positive total attempts per Student','shuffle_questions':'Randomize once at attempt creation','shuffle_options':'Randomize once at attempt creation',
        'status':'Publication or attempt lifecycle state','exam_id':'Parent exam identity','question_id':'Question identity within allowed parent',
        'user_id':'Owning account identity','attempt_id':'Parent attempt identity','attempt_number':'Positive sequence per Student/exam',
        'subject':'One of six allowed commerce subjects','difficulty':'easy, medium or hard','prompt':'Plain-text question stem','explanation':'Post-submission learning feedback',
        'marks_override':'Null inherits the exam award','negative_marks_override':'Null inherits the exam penalty','position':'Stable authored display position',
        'option_text':'Plain-text displayed answer choice','correct_question_id':'Generated at-most-one-key uniqueness guard',
        'answer_grace_seconds':'Saved transport grace; 0 to 30 seconds','actor_id':'Acting account; nullable for system','action':'Allowlisted recorded activity name',
        'entity_type':'Affected domain record type','entity_id':'Affected record identity','metadata':'Sanitized JSON context; no credentials',
        'request_id':'Generated HTTP or worker correlation ID','ip_address':'Packed network address where retained',
    }
    for line in block.splitlines():
        m=re.match(r'\s{4}([a-z_]+)\s+((?:BIGINT|INT|SMALLINT|TINYINT|VARCHAR|CHAR|DATETIME|TEXT|JSON|DECIMAL|ENUM)[^,]*(?:\([^)]*\))?[^,]*)',line)
        if not m:continue
        field=m[1];rest=line.strip().rstrip(',')
        typepart=rest[len(field):].strip().split(' DEFAULT')[0].split(' GENERATED')[0]
        rows.append([field,typepart,meanings.get(field,'Validated domain field; see schema and service contract')])
    obj=table(rows,[125,170,BODY-295])
    obj.setStyle(TableStyle([('TOPPADDING',(0,0),(-1,-1),2.5),('BOTTOMPADDING',(0,0),(-1,-1),2.5)]))
    return obj,rows

routes=re.findall(r"\$router->add\('([^']+)', '([^']+)'",(ROOT/'backend/routes/api.php').read_text())
extras={
  3:[('table',[['Edition','As-built technical documentation'],['Date','5 December 2026 / Asia-Kolkata display'],['Source baseline','GitHub main; UI fix 4059334, QA report e66a579'],['Page count','80, including cover, contents and references'],['Evidence','Current live retest + explicitly dated earlier suites'],['Access','No real credentials or private account data included']])],
  7:[('table',[['Criterion','Observable acceptance'],['Time integrity','Original deadline survives refresh'],['Save durability','Acknowledged revision reappears from server'],['Grade integrity','Known answer vector matches signed awards'],['Retry safety','Repeated submit keeps stored timestamp'],['Privacy','Foreign attempt denied; keys withheld before result']])],
  12:[('table',[['Use case','Primary evidence source'],['UC01-03 Account access','Auth tests + live login + Brevo acceptance'],['UC04-05 Discover / prepare','Student UI + catalog HTTP checks'],['UC06-08 Attempt lifecycle','Timer/grading suites + latest live retest'],['UC09-10 Review / profile','Owned result and preference checks'],['UC11-17 Administration / events','Admin, import, report and integrity suites']])],
  16:[('diagram','arch')],18:[('diagram','context')],19:[('diagram','dfd')],21:[('diagram','er')],33:[('diagram','state')],58:[('diagram','wire')],
  29:[('table',[['Rate-limit field','Meaning'],['bucket_key','Hashed key; primary identity'],['failures','Window request/failure count'],['window_started_at','Beginning of active window'],['blocked_until','Temporary lockout boundary'],['updated_at','Cleanup and retention index']])],
  36:[('table',[['Layer','Recovery property'],['HTTP response','Uniform 202 for valid known/unknown addresses'],['Database','Digest + expiry + single-use state'],['Private queue','Encrypted fixed-size jobs; durable volume'],['Delivery','Brevo HTTPS; stable retry key'],['Validation','Provider Delivered and actual Inbox receipt verified'],['Operational limit','Quota, account activation and key expiry monitored']])],
  39:[('table',[['Status','Meaning'],['200 / 201 / 202','Completed / created / accepted recovery'],['401 / 403','Authentication invalid / access denied'],['404','Missing or non-owned resource'],['409','Revision, lifecycle or eligibility conflict'],['422 / 429','Validation / temporary rate limit'],['500 / 503','Sanitized internal failure / unavailable service']])],
  43:[('code','PUT /attempts/6/answer\n{\n  "revision": 1,\n  "answers": [{\n    "question_id": 1,\n    "selected_option_id": 10,\n    "marked_for_review": true\n  }]\n}\n\nIDs above belong to the labelled QA fixture only.')],
  44:[('table',[['Grading input','Award'],['Correct selection','+ effective marks'],['Wrong selection','- effective penalty'],['Unanswered','0.00'],['Overall score','max(0, sum of signed awards)'],['Pass decision','score * 10000 >= maximum * pass percentage in hundredths'],['Subject score','Signed sum; percentage display floored at zero']])],
  52:[('table',[['Token / rule','Usage'],['Primary #2b28cd','Primary action in the light theme'],['Teal accent','Supporting progress and calm emphasis'],['Green / red / amber','Correct or success / wrong or error / marked or warning'],['Spacing','8px rhythm; rounded cards and restrained shadows'],['Motion','Short transitions; reduced-motion support'],['Typography','Readable Inter hierarchy; clear focus and labels']])],
  61:[('table',[['Event','Timing policy'],['Start','starts_at <= database_now < ends_at'],['Deadline','min(started_at + duration, ends_at)'],['Answer grace','Snapshotted 5 seconds in current QA attempts'],['Manual finalize','submitted before deadline; expired at/after'],['Late save','409 after grace or any finalization'],['Resume','Original deadline and order remain fixed']])],
  71:[('table',[['Check','Fresh live result'],['Autosave','Attempt 6: revision 1; wrong choice + review saved'],['Resume','Selection, review, order and deadline survived refresh'],['Manual grade','1.50/4; 37.50%; 1 correct + 1 wrong'],['Timeout','Attempt 7 auto-navigated; expired; 4.00/4'],['Deadline delta','407.052 ms after stored deadline'],['Retry / access','Stable duplicate submit; 409 late save; 403/404 guards']])],
  73:[('code','From a new local checkout:\n\n1. Import database/schema.sql into a NEW empty MySQL database.\n2. cd backend\n   composer install\n   php bin/init-env.php\n3. Configure backend/.env privately, then create the Admin.\n4. Point XAMPP DocumentRoot at backend/public.\n5. cd frontend\n   npm ci\n   npm run dev\n6. Check /api/v1/health before signing in.')],
  75:[('table',[['Variable class','Location / treatment'],['VITE_API_BASE_URL','Public frontend build: real HTTPS /api/v1 URL'],['DB_*','Backend private database connection'],['JWT_SECRET','Backend only; preserve across routine releases'],['CORS_ORIGINS','Exact frontend origin; no wildcard'],['STORAGE_PATH','Private persistent /data on Railway'],['BREVO_API_KEY','Private backend sender credential'],['MAIL_TRANSPORT / RESET_DELIVERY','brevo / queued'],['RUN_WORKERS','Enabled in the existing service']])],
  76:[('code','Private commands from backend/:\n\nphp bin/finalize-expired-attempts.php 100\nphp bin/dispatch-reset-mail.php 10\nphp bin/prune-security-state.php\n\nRun through the existing supervisor or scheduler.\nDo not expose these commands as public HTTP endpoints.')],
  78:[('table',[['Boundary','Current status'],['Production backup / restore','Not yet accepted against live production data'],['Load capacity','Target specified; production baseline unmeasured'],['Accessibility','Responsive/focus checks; full audit pending'],['Anti-cheat','Advisory browser signals only'],['Offline recovery','Only acknowledged answers durable after reload'],['Email','Inbox delivery verified; provider limits still apply']])],
}

# Additional material supplies decision detail where an older source section
# consists mostly of a table or was already covered elsewhere in this edition.
supplements={
6:[('head','Why a dedicated examination workflow is needed'),('body','A generic form can collect selections but does not by itself establish an official start time, a durable answer revision or an immutable grading context. If a student refreshes a timed form, the application must distinguish a resumed attempt from a new assessment. If the instructor edits a key after a start, the application must still reproduce the original assessment. These requirements make the attempt, rather than the current question row, the central business record.'),('body','For commerce teaching, a result also needs interpretation. A wrong numeric distractor can reveal a conceptual misunderstanding, while a skipped item may reflect time management or connectivity. Showing the chosen answer, correct answer, explanation and signed award makes the score reviewable. Administrative exports then reduce transcription work without substituting for academic oversight.')],
8:[('table',[['Capability','Student','Admin'],['Start / answer / submit','Own attempts','No impersonation'],['View final review','Own results','Authorized all results'],['Author / publish','Denied','Allowed'],['Manage Student activation','Denied','Allowed, audited'],['Leaderboard participation','Explicit opt-in','Not eligible'],['Read credential material','Never','Never']]),('body','The API checks role independently of route visibility. A hidden button does not protect a handler from a direct request. Ownership predicates are equally necessary within a valid role: one Student must not be able to read another Student\'s attempt by changing the numeric URL. The latest live negative tests returned 403 for wrong-role routes and 404 for a foreign attempt.')],
11:[('table',[['Quality','Acceptance approach'],['Correctness','Known vectors, boundaries and concurrency tests'],['Reliability','Revision replay, resume and stable submission'],['Security','Current account, ownership, strict input and prepared SQL'],['Responsiveness','Desktop, compact desktop and 320px reviews'],['Accessibility','Labels, keyboard, focus, semantic controls; formal audit pending'],['Performance','Measure baseline and concurrency; do not infer from one user'],['Recovery','Encrypted live backup plus isolated restore; pending']]),('body','Quality attributes can conflict. Aggressive animation might improve a marketing page while distracting a timed examination. Background polling improves clock synchronization but consumes service capacity. Broad exports are convenient but increase exposure and resource use. The implementation therefore keeps exam motion restrained, bounds query and export sizes and separates advisory integrity traffic from answer saving. Capacity claims require measured evidence on the actual hosting configuration.')],
14:[('table',[['Included','Outside current acceptance'],['Six subjects; mixed-subject exams','Multi-tenant institutional administration'],['Four-option single-choice questions','Essay evaluation and arbitrary authored HTML'],['Scheduled attempts and negative marking','Payments or paid subscriptions'],['Recorded browser focus events','Guaranteed remote proctoring'],['Current-plan email recovery','Unlimited sending or perpetual provider eligibility']]),('body','Technical feasibility was demonstrated with a static frontend and a conventional PHP/MySQL backend. Operational feasibility depends on access to existing plan resources, provider activation and a durable private volume. Those resources are not equivalent to an unlimited service commitment. A college demonstration can use isolated sample data; real assessment use additionally needs enrollment policy, reviewed content, backups and support arrangements.')],
15:[('table',[['Risk','Mitigation / remaining boundary'],['Last save races with timeout','Serialized flush plus terminal server locking'],['Two start requests','Transaction + generated unique active key'],['Question edited mid-exam','Immutable content and key snapshot'],['Lost HTTP response','Replay identical revision; stable submit'],['XSS steals bearer token','Text rendering, CSP, dependency review and revocation'],['Provider or credit exhaustion','Monitor current limits; no automatic paid upgrade'],['Data loss','Encrypted backup and restore rehearsal still required']]),('body','A risk register should distinguish an implemented control from residual risk. An encrypted queue protects message contents on disk but cannot force a provider to deliver. A saved server revision protects acknowledged selections but cannot recover an unsent local choice after the tab is destroyed. Identifying these boundaries allows instructions and support policy to match what the software can actually guarantee.')],
17:[('table',[['Repository area','Responsibility'],['frontend/src/pages','Student, auth and Admin page composition'],['frontend/src/components','UI primitives and shared controls'],['frontend/src/features','Feature-specific adapters and helpers'],['frontend/src/utils/attemptSession.js','Revision, timing and submission coordinator'],['backend/src/Controllers','HTTP validation and response mapping'],['backend/src/Services','Policy, transactions, grading, recovery and reports'],['backend/src/Models','Database access'],['database / deploy / testing','Schema, environment packaging and verification']]),('body','Keep policy changes in the shared service or coordinator rather than adding isolated page logic. For example, changing the displayed timer component must not change the backend deadline comparison. A new answer option layout must continue submitting the snapshot option ID. This separation is the reason the redesigned interface can retain the original endpoints and grade model.')],
18:[('table',[['External entity','Inputs','Outputs'],['Student','Identity, consent, selected options','Eligible exams, save status, own result'],['Admin','Settings, question keys, activation','Reports, review and audit context'],['Email provider','Private recovery message','Delivery acknowledgment / failure']]),('body','The context view deliberately omits internal tables and code classes. Its purpose is to identify who supplies or receives information and where policy is enforced. Neither role receives private signing material. The provider receives the recovery message needed for transactional delivery, not a marketing contact import or the Student result database. A downstream acknowledgment alone is insufficient to claim Inbox receipt.')],
19:[('body','Store boundaries explain recovery behavior. The authoring store changes when an Admin edits a future assessment; the attempt store retains the exact version already started. The answer store contains only committed selections and review flags. Finalization reads that state under a lock, not the transient contents of a React component. A result view therefore remains reproducible after later authoring changes.'),('body','Error flows are part of this diagram: an invalid start returns to instructions, a failed save leaves a visible pending/error state, and a revision conflict requires reconciliation. A terminal result cannot transition back to answering. Email queue failure follows the recovery path with a uniform public acknowledgment and sanitized private diagnostic rather than exposing account existence.')],
20:[('table',[['Untrusted input','Enforced boundary'],['Browser clock','Database timestamp and fixed deadline'],['Attempt URL ID','Current Student ownership predicate'],['Question / option ID','Membership in immutable snapshot'],['Client revision','Exact expected revision or identical replay'],['Submitted score','Rejected; server computes awards'],['Forwarded headers','Explicit trusted proxy and edge configuration'],['Event timestamps','Server receipt time; no client enforcement']]),('body','Failures should preserve a truthful UI state. A transport failure is not proof that the server rejected a save, so retry identity matters. A result request after expiry may finalize a record; this is why the live automatic-timeout test avoided external finalization calls until the browser had moved itself. Evidence collection must not accidentally create the behavior it claims to observe.')],
21:[('table',[['Relationship','Cardinality / deletion'],['users -> attempts','One-to-many; RESTRICT'],['exams -> questions / attempts','One-to-many; RESTRICT'],['questions -> options','One-to-many; CASCADE options'],['questions -> attempt_answers','One-to-many; RESTRICT historical question'],['attempts -> answers / events','One-to-many; CASCADE dependents'],['users -> audit_logs','Actor reference; SET NULL'],['users -> password_reset_tokens','One-to-many; CASCADE']])],
40:[('body','New passwords require at least twelve characters and no more than seventy-two UTF-8 bytes, matching the implemented bcrypt boundary. They are not trimmed. Names and email have separate normalization rules. A password change returns a replacement access session; a completed reset revokes prior tokens and asks for fresh login. These distinctions prevent a UI from incorrectly keeping a revoked token after a successful security operation.'),('body','The profile route returns only permitted public fields. For a Student, PATCH /auth/me can persist leaderboard_opt_in as a strict boolean; a string such as "false" is not an accepted substitute. Email, role, password hash and activation are not arbitrary profile attributes. Admin provisioning uses the private CLI and does not silently promote an existing public account.')],
48:[('body','Activation is a state transition with a reason, not a checkbox-only browser preference. A true transition increments token_version and deactivation consumes outstanding reset links. Reactivating a Student does not make their old JWT valid again. Repeating an already-applied state is idempotent and should not manufacture a second audit transition.'),('body','Directory responses are authorized educational administration data and must not be reused as a public leaderboard. The UI can offer search, filtering and details, but the service still limits target roles and writable fields. Any future retention or deletion feature needs a separate policy because current attempt foreign keys intentionally protect history.')],
51:[('table',[['Concern','Client ownership'],['API origin and envelope','Central API client'],['Authenticated identity','Session store and route boundaries'],['Remote resource states','Resource hook and feature adapters'],['Exam revision / retry','AttemptSession coordinator'],['Ten-second autosave','useAttempt hook'],['Theme and preferences','Token provider and persisted preferences'],['Charts and tables','Shared accessible wrappers']]),('body','Feature previews are development tools, not fallback production data. The explicit preview modes intercept requests and label the workspace; the release artifact check rejects their markers. If the API fails in production, show an error with retry rather than substituting a sample grade. Separating fixtures from the real transport keeps visual development useful without compromising academic correctness.')],
58:[('body','Option cards use native radios so the choice remains understandable to assistive technology and keyboard users. The shortcut handler ignores text fields, modified keystrokes, repeats and open dialogs. Because options are shuffled per attempt, the letter is a display shortcut while the saved value is the immutable option ID. Selecting a marked answer still counts toward the final grade.'),('body','The phone layout keeps the timer and progress near the top and navigation near the bottom. Opening the question sheet moves focus into a labelled dialog; selecting or closing returns to the exam. Offline and save-error notices describe the actual condition. Decorative motion is restrained so that time-critical controls do not shift attention or create accidental taps.')],
62:[('table',[['Metric','Interpretation'],['Score','Overall total after zero floor'],['Percentage','Two-place display; ring may use rounded whole text'],['Pass / fail','Exact ratio against fixed pass threshold'],['Correct / wrong / skipped','Mutually exclusive question outcomes'],['Subject awards','Signed totals, including penalties'],['Elapsed time','Through submit or deadline, whichever came first'],['Trend average','Completed attempts, including timeouts']]),('body','The latest deliberate negative-grading example produced Accountancy -0.50 and Economics +2.00, so raw_score and score were both 1.50. With a maximum of 4.00, the percentage was 37.50 and the 40% threshold was not met. A different vector with a negative total would show a zero overall score while preserving signed awards in review. That is a policy distinction rather than an arithmetic inconsistency.')],
63:[('table',[['Dashboard measure','Definition / boundary'],['Attempt count','Terminal attempts, not unique Students'],['Average percentage','Unweighted mean of included stored percentages'],['Pass rate','Passed terminal attempts / all terminal attempts'],['Average by exam','Use matching exam/result filters'],['Top performers','Active consenting Students only'],['Empty aggregate','Null or clear empty state, not invented success'],['Difficulty analysis','Use available finalized answer outcomes']]),('body','The original reporting phase described all-Student top performers; the later privacy feature supersedes that behavior. Both Student and Admin leaderboards now respect explicit consent. Academic result reports remain authorized even after opt-out. Charts must not confuse a missing series with a score of zero, and rank across different exam sets must be presented as an informal portal comparison.')],
65:[('body','The preview should match what the Student will see: prompt, option text, marks, difficulty and theme treatment. It should not expose the correct-key control in a Student response. A settings-only edit can preserve live option IDs; supplying a new option set replaces IDs. This is safe for historical attempts because both selected choices and correct keys are preserved in their snapshot.'),('body','Authoring validation checks all four choices and one key before publication. Numeric questions should also be reviewed by a subject expert: a syntactically valid CSV does not prove the capital calculation or tax rule is academically correct. Taxation material should identify its applicable context and be revised for the relevant syllabus. The software cannot infer those policy details from a difficulty tag.')],
69:[('table',[['Scenario family','Why real MySQL / HTTP matters'],['Concurrent starts','Unique key and lock ordering'],['Revision replay','Persisted values after a lost response'],['Competing finalization','One terminal grade and audit outcome'],['Authoring race','Consistent snapshot after parent exam lock'],['Reset / activation','Current token version and durable expiry state'],['Exports / imports','Actual parsing, transaction and output contracts']]),('body','Keep isolated runners separate from the live service. Disposable databases allow destructive fixture setup and race scenarios without affecting a class. Their generated diagnostics may still contain local test secrets and stay ignored. The live retest used the existing labelled QA exam and preserved two new results rather than recreating the schema or running the full mutation collection against production.')],
79:[('body','The main engineering result is a durable attempt contract. The Student interface can become more polished, the question bank can grow and the hosting arrangement can change, but acknowledged answers, original deadlines and recorded grading rules must remain stable. Future maintainers should keep regression vectors for negative marking, exact pass boundaries, stale saves and finalization races alongside any new feature.'),('body','For academic submission, this report provides the problem analysis, design, implementation explanation and observed validation. It intentionally leaves institution-specific certification and authorship declarations to the actual submitter. For operations, it is a handover baseline: check the current repository and dated acceptance notes before deploying, and complete the listed remaining acceptance work before relying on the portal for institutional assessment.')],
}

def extra_flowables(number):
    flow=[];raw=[]
    for kind,data in extras.get(number,[]):
        if kind=='diagram':flow+=[Diagram(data),Spacer(1,12)];raw.append('[Vector diagram: '+data+']')
        elif kind=='table':flow+=[table(data),Spacer(1,14)];raw.extend(' | '.join(row) for row in data)
        elif kind=='code':flow+=[Preformatted(data,styles['code']),Spacer(1,14)];raw.append(data)
    if 40<=number<=50:
        groups={40:lambda m,u:u.startswith('/auth'),41:lambda m,u:u in ['/exams','/exams/{id}'],42:lambda m,u:u in ['/exams/{id}/start','/attempts/{id}'],43:lambda m,u:u.endswith('/answer'),44:lambda m,u:u.endswith('/submit') or u.endswith('/result'),45:lambda m,u:u.startswith('/admin/exams') or u.startswith('/admin/questions/{'),46:lambda m,u:u.endswith('/import-csv'),47:lambda m,u:u.startswith('/admin/results') or u in ['/my-results','/my-stats','/admin/stats'],48:lambda m,u:u.startswith('/admin/students'),49:lambda m,u:u in ['/leaderboard','/auth/me'],50:lambda m,u:u.endswith('/events') or u.endswith('/integrity')}
        rows=[['Method','Path relative to /api/v1']]+[[m,u] for m,u in routes if groups[number](m,u)]
        if len(rows)>1:flow+=[table(rows,[65,BODY-65]),Spacer(1,14)];raw.extend(' | '.join(row) for row in rows)
    return flow,raw

def header(c,number,spec):
    c.setFillColor(INDIGO);c.rect(0,H-7,W,7,fill=1,stroke=0)
    c.setFont('BodyBold',8);c.setFillColor(INDIGO);c.drawString(M,H-37,'COMMERCE EXAM PORTAL')
    c.setFont('Body',8);c.setFillColor(MUTED);c.drawRightString(W-M,H-37,spec['chapter'].upper())
    c.setStrokeColor(BORDER);c.line(M,46,W-M,46)
    c.setFont('Body',7.8);c.setFillColor(MUTED);c.drawString(M,30,'As-built project documentation | 5 December 2026')
    c.drawRightString(W-M,30,f'{number:02d} / 80')

def draw_list(c,flows,y):
    for f in flows:
        _,height=f.wrap(BODY,y-65)
        if y-height<66:raise ValueError(f'Content overflow: {current_page} {y} {height}')
        f.drawOn(c,M,y-height);y-=height+getattr(f,'spaceAfter',0)
    return y

def fit_height(flows,y):
    total=0
    for f in flows:
        _,h=f.wrap(BODY,1000);total+=h+getattr(f,'spaceAfter',0)
    return total<=y-103

c=canvas.Canvas(str(PDF),pagesize=(W,H),pageCompression=1)
c.setTitle('Commerce Exam Portal - 80-page Project Documentation')
c.setAuthor('Bebin-Tech project documentation')
c.setSubject('As-built architecture, implementation, testing, deployment and operations')
markdown=[];metrics=[]
for number,spec in enumerate(specs,1):
    current_page=number
    c.bookmarkPage(f'page-{number}');c.addOutlineEntry(f'{number:02d}. {spec["title"]}',f'page-{number}',level=0,closed=False)
    if number==1:
        c.setFillColor(INDIGO);c.rect(0,0,W,H,fill=1,stroke=0)
        c.setFillColor(HexColor('#514ee2'));c.circle(W+20,H-80,220,fill=1,stroke=0)
        c.setFillColor(HexColor('#d4d4ff'));c.setFont('BodyBold',11);c.drawString(55,748,'TECHNICAL PROJECT REPORT / 2026')
        c.setFillColor(white);c.setFont('BodyBold',42)
        for j,line in enumerate(['Commerce','Exam Portal']):c.drawString(55,625-j*54,line)
        c.setFont('Body',17);c.drawString(55,477,'Online Examination System')
        c.drawString(55,452,'for Commerce Students')
        c.setFillColor(HexColor('#dfe3ff'));c.setFont('Body',10)
        for j,line in enumerate(['Accountancy / Economics / Business Studies','Taxation / Auditing / Banking']):c.drawString(55,378-j*19,line)
        c.setStrokeColor(HexColor('#7774ef'));c.line(55,302,W-55,302)
        for j,line in enumerate(['React 18 + Vite + React Router v7','PHP 8.2 REST API + MySQL 8','Vercel frontend / Railway backend / Brevo email']):c.drawString(55,271-j*22,line)
        c.setFillColor(white);c.setFont('BodyBold',12);c.drawString(55,125,'80-PAGE AS-BUILT EDITION')
        c.setFont('Body',10);c.drawString(55,103,'5 December 2026 | Bebin-Tech project repository')
        c.setFont('Body',8);c.drawString(55,55,'Implementation, test evidence, user guide and operations')
        metrics.append({'page':1,'words':112,'bottom':55});markdown.append('# Page 1: Cover\n\n'+spec['intro']);c.showPage();continue
    header(c,number,spec)
    flows=[p(spec['title'],'title'),p(spec['intro'])]
    raw=[spec['intro']]
    y=H-77
    if number in [4,5]:
        a,b=(6,43) if number==4 else (43,81)
        rows=[['Page','Topic']]+[[str(i),specs[i-1]['title']] for i in range(a,b)]
        toc=table(rows,[37,BODY-37])
        toc.setStyle(TableStyle([('TOPPADDING',(0,0),(-1,-1),2),('BOTTOMPADDING',(0,0),(-1,-1),2)]))
        flows.append(toc);raw.extend(' | '.join(row) for row in rows)
    elif spec['selector'].startswith('TABLE:'):
        obj,rows=schema_table(spec['selector'].split(':')[1]);flows.extend([obj,Spacer(1,12)])
        raw.extend(' | '.join(row) for row in rows)
        if number==29:
            add,extra_raw=extra_flowables(number);flows+=add;raw+=extra_raw
        # Datatype table is a compact field map, not a replacement for constraints.
        flows.append(p('Integrity note: application services validate cross-field policy and authorize every write. The authoritative DDL also defines indexes, generated keys, checks and foreign-key actions; preserve these during migration or restore.','small'))
    else:
        add,extra_raw=extra_flowables(number);flows+=add;raw+=extra_raw
        for kind,value in supplements.get(number,[]):
            if kind=='table':
                flows.extend([table(value),Spacer(1,12)]);raw.extend(' | '.join(row) for row in value)
            else:
                flows.append(p(value,kind));raw.append(value)
        if number==2:
            add=[p('Implemented baseline','head'),p('Six subjects; two roles; single-choice assessment; stored shuffle order; server-side time and grading; revisioned autosave; privacy-aware results; email recovery; responsive light and dark interfaces.')]
            flows+=add;raw.append(' '.join(['Implemented baseline','Six subjects; two roles; single-choice assessment; stored shuffle order; server-side time and grading; revisioned autosave; privacy-aware results; email recovery; responsive light and dark interfaces.']))
        units=source_units(spec)
        added=0
        for unit in units:
            signature=re.sub(r'\W+','',unit.lower())
            if signature in used:continue
            item=p(unit)
            candidate=flows+([p('Implementation detail','head')] if added==0 else [])+[item]
            if not fit_height(candidate,y):continue
            flows=candidate;raw.append(plain(unit));used.add(signature);added+=1
            if sum(len(x.split()) for x in raw)>505:break
        if number==79:
            handover=[['Handover check','Required owner action'],['Assessment preparation','Review content, keys and publication window'],['Before each exam period','Check readiness, quotas, workers and user access'],['Recovery readiness','Verify encrypted backup and isolated restore'],['Release discipline','Audit, test, deploy outside active exams and smoke check'],['Incident response','Revoke sessions, retain audit evidence and investigate']]
            flows.extend([table(handover,[140,BODY-140]),Spacer(1,14)]);raw.extend(' | '.join(row) for row in handover)
        if number==80:
            refs=[
                'Source repository: https://github.com/Bebin-Tech/Online-Examination-System',
                'Live frontend: https://online-examination-system-black-gamma.vercel.app',
                'API readiness: https://commerce-exam-api-production.up.railway.app/api/v1/health',
                'Implementation: database/schema.sql; backend/routes/api.php; backend/src/Services/AttemptService.php; GradingService.php; AttemptTimer.php; frontend/src/utils/attemptSession.js.',
                'Evidence: docs/LIVE-RETEST-2026-12-05.md; docs/UI-THEME-LAYOUT-ACCEPTANCE-2026-12-05.md; docs/BREVO-EMAIL.md; testing/TEST-MATRIX.md.',
                'Operations: docs/DEPLOYMENT.md; docs/VERCEL.md; docs/RAILWAY.md; docs/OPERATIONS.md.',
                'Background: React https://react.dev/; Vite https://vite.dev/guide/; React Router https://reactrouter.com/; Tailwind https://tailwindcss.com/docs/; PHP https://www.php.net/manual/en/; MySQL https://dev.mysql.com/doc/refman/8.0/en/; Brevo https://developers.brevo.com/; Vercel https://vercel.com/docs; Railway https://docs.railway.com/.',
                'Rebuild: docs/report/pages.txt is the reviewed editorial plan. Run docs/report/build_report.py with ReportLab and pypdf; render the resulting PDF with Poppler and inspect every page before delivery.'
            ]
            flows.extend(p(x,'small') for x in refs);raw+=refs
    if spec['source']:
        cite='Repository source: '+spec['source']+(' / '+spec['selector'] if spec['selector'] else '')
        flows.append(p(cite,'small'));raw.append(cite)
    bottom=draw_list(c,flows,y)
    metrics.append({'page':number,'title':spec['title'],'words':sum(len(x.split()) for x in raw),'bottom':round(bottom,1)})
    markdown.append(f'# Page {number}: {spec["title"]}\n\n'+'\n\n'.join(raw))
    c.showPage()
c.save()
reader=PdfReader(PDF)
assert len(reader.pages)==80
assert all(page.extract_text().strip() for page in reader.pages)
all_text='\n'.join(page.extract_text() for page in reader.pages)
for forbidden in ['Adm-5pE','Stu-CHwc','eyJhbGci','bbebinr+student-test@gmail.com']:
    assert forbidden not in all_text,'Private data found in PDF'
(OUT/'Commerce-Exam-Portal-Project-Documentation.md').write_text('\n\n---\n\n'.join(markdown),encoding='utf8')
(ROOT/'tmp/pdfs/report-metrics.json').write_text(json.dumps(metrics,indent=2))
print(json.dumps({'pdf':str(PDF),'pages':len(reader.pages),'words':sum(x['words'] for x in metrics),'smallest_content_pages':sorted(metrics[5:],key=lambda x:x['words'])[:8],'minimum_bottom':min(x['bottom'] for x in metrics)},indent=2))
