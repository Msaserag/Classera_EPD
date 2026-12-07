/* ============================================================
   GUIDE SCREENSHOTS ("What's new" in the PS Training HUB guide)
   Runs in GitHub Actions after every push that changes learn/ (see .github/workflows/guide-screens.yml).

   What it does
   1. Serves the repo folder locally and opens the Hub in a headless browser.
   2. Fills the Hub with SAMPLE data (no real API call, no real login, no real names or schools).
   3. Takes screenshots of the Training Requests pages.
   4. Adds one entry to learn/guides/changelog.json: date and time, the commit title and the screenshots.
      The guide page (learn/guides/training-requests.html) shows the entries under "What's new".

   You never edit the output by hand. To word an entry yourself, write it in the commit message:
   the first line is the English title; a line starting with "AR:" is the Arabic title.

   Add a page to the screenshots by adding one line to SHOTS below.
   Needs: node 18+, and `npm i --no-save playwright` + `npx playwright install chromium` (the workflow does this).
   ============================================================ */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GUIDES = join(ROOT, 'learn', 'guides');
const LOG = join(GUIDES, 'changelog.json');
const KEEP_IMAGES = 20;   // older entries keep their text but lose their pictures, so the repo stays small

/* ---------- which pages to capture ---------- */
const SHOTS = [
  { name: 'requests', en: 'Training Requests page', ar: 'صفحة طلبات التدريب', run: async (pg) => { await pg.goto(pg.__base + '/learn/index.html#/requests'); await pg.waitForSelector('tbody tr'); await pg.waitForTimeout(500); return pg; } },
  { name: 'new-request', en: 'New request form', ar: 'نموذج طلب جديد', run: async (pg) => { await pg.getByRole('button', { name: '+ New request' }).click(); await pg.waitForSelector('.modal'); await pg.waitForTimeout(300); return pg.locator('.modal .card'); }, after: (pg) => pg.keyboard.press('Escape') },
  { name: 'request-detail', en: 'Request details and session record', ar: 'تفاصيل الطلب وسجل الجلسة', run: async (pg) => { await pg.locator('tbody td', { hasText: 'TR-1003' }).first().click(); await pg.waitForSelector('.modal'); await pg.waitForTimeout(500); return pg.locator('.modal .card'); }, after: (pg) => pg.keyboard.press('Escape') },
  { name: 'trainer-checklist', en: 'Trainer checklist', ar: 'قائمة مراجعة المدرب', run: async (pg) => { await pg.getByRole('button', { name: 'Trainer checklist' }).first().click(); await pg.waitForSelector('.modal'); await pg.waitForTimeout(300); return pg.locator('.modal .card'); }, after: (pg) => pg.keyboard.press('Escape') },
  { name: 'guide', en: 'Guide page', ar: 'صفحة الدليل', run: async (pg) => { await pg.goto(pg.__base + '/learn/index.html#/guide'); await pg.waitForSelector('iframe'); await pg.waitForTimeout(1200); return pg; } }
];

/* ---------- sample data (all invented) ---------- */
const CAIRO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
function dayPlus(n) { const d = new Date(Date.now() + n * 864e5); return CAIRO.format(d); }
function sample() {
  const base = { country: 'Saudi Arabia', platform: 'eLearning', attendees: '30', mode: 'Online', language: 'English', hours: '2', noticeOk: 'Yes', createdAt: dayPlus(-6), exceptionReason: '', canEdit: false };
  const reqs = [
    Object.assign({}, base, { id: 'TR-1001', client: 'Sample School A', audience: 'Teachers', preferredStart: dayPlus(14) + 'T10:00', requestedBy: 'sup1', supervisor: 'Sample Supervisor', status: 'Requested', canEdit: true }),
    Object.assign({}, base, { id: 'TR-1002', client: 'Sample School B', audience: 'School admins', preferredStart: dayPlus(12) + 'T12:00', requestedBy: 'sup2', supervisor: 'Sample Supervisor', status: 'Under review', trainer: 'Sample Trainer', canEdit: true }),
    Object.assign({}, base, { id: 'TR-1003', client: 'Sample School C', audience: 'Teachers', preferredStart: dayPlus(9) + 'T11:00', requestedBy: 'sup1', supervisor: 'Sample Supervisor', status: 'Scheduled', trainer: 'Sample Trainer', meetingLink: 'https://example.com/meeting', inviteSent: 'Yes', recordingNote: '', actualAttendees: '', surveyDone: '' }),
    Object.assign({}, base, { id: 'TR-1004', client: 'Sample School D', audience: 'Students', preferredStart: dayPlus(-2) + 'T09:00', requestedBy: 'sup3', supervisor: 'Sample Supervisor', status: 'Delivered', trainer: 'Sample Trainer', meetingLink: 'https://example.com/meeting', inviteSent: 'Yes', recordingNote: 'Saved in the shared drive, folder TR-1004', actualAttendees: '27', surveyDone: '' }),
    Object.assign({}, base, { id: 'TR-1005', client: 'Sample School E', audience: 'Teachers', preferredStart: dayPlus(-9) + 'T10:00', requestedBy: 'sup2', supervisor: 'Sample Supervisor', status: 'Closed', trainer: 'Sample Trainer', meetingLink: 'https://example.com/meeting', inviteSent: 'Yes', actualAttendees: '31', surveyDone: 'Yes' })
  ];
  const user = { id: 'U1', name: 'Demo Admin', role: 'Super Admin', username: 'demo', mustChange: false };
  return { reqs, user, trainers: ['Sample Trainer', 'Sample Trainer 2', 'Sample Trainer 3'] };
}

/* ---------- tiny static server (no dependencies) ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
function serve() {
  return new Promise(res => {
    const s = createServer((rq, rs) => {
      let p = normalize(decodeURIComponent(rq.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
      let f = join(ROOT, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
      if (!f.startsWith(ROOT) || !existsSync(f)) { rs.writeHead(404); rs.end('not found'); return; }
      rs.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); rs.end(readFileSync(f));
    }).listen(0, '127.0.0.1', () => res({ s, base: 'http://127.0.0.1:' + s.address().port }));
  });
}

/* ---------- commit info ---------- */
function git(c) { try { return execSync(c, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { return ''; } }
function commitInfo() {
  const sha = (process.env.GUIDE_SHA || git('git rev-parse --short=7 HEAD') || 'local').slice(0, 7);
  let subject = process.env.GUIDE_TITLE || git('git log -1 --format=%s'), body = git('git log -1 --format=%b');
  const lines = body.split('\n').map(x => x.trim()).filter(Boolean);
  if (!process.env.GUIDE_TITLE && /^Merge pull request/i.test(subject)) subject = lines.find(x => !/^AR:/i.test(x) && !/^(Co-Authored-By|Claude-Session)/i.test(x)) || subject;
  const ar = (lines.find(x => /^AR:/i.test(x)) || '').replace(/^AR:\s*/i, '');
  const title = subject.replace(/\s*\(needs backend [^)]*\)\s*$/i, '').trim();
  return { sha, title, titleAr: ar || undefined };
}

/* ---------- main ---------- */
async function main() {
  let chromium;
  try { ({ chromium } = await import('playwright')); } catch (e1) { try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch (e) { console.error('Playwright is not installed. Run: npm i --no-save playwright && npx playwright install chromium'); process.exit(2); } }
  const info = commitInfo(), at = new Date();
  const pad = n => String(n).padStart(2, '0');
  const cairo = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(at).reduce((o, p) => (o[p.type] = p.value, o), {});
  const id = cairo.year + cairo.month + cairo.day + '-' + cairo.hour + cairo.minute + '-' + info.sha;
  const dir = join(GUIDES, 'shots', id); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });

  const { s, base } = await serve(), D = sample();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, locale: 'en-US', timezoneId: 'Africa/Cairo' });
  const pg = await ctx.newPage(); pg.__base = base;
  await pg.route('**/macros/s/**', route => {
    const b = JSON.parse(route.request().postData() || '{}'), a = b.action;
    let d = { me: D.user, requests: D.reqs, trainers: D.trainers, ping: { count: 4, minutes: 7, users: [{ name: 'Demo Admin', role: 'Super Admin' }] }, notifications: [], requestHistory: [] }[a];
    if (a === 'hub' || a === 'summary') d = { links: [], summary: { byPath: [], bySupervisor: [], kpi: [] } };
    if (d === undefined) d = [];
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, data: d }) });
  });
  await pg.route('**/learn/config.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(ROOT, 'learn', 'config.js'), 'utf8').replace(/HIDE_TABS:\s*\[[^\]]*\]/, 'HIDE_TABS: []').replace(/RECAPTCHA_SITE_KEY:\s*"[^"]*"/, 'RECAPTCHA_SITE_KEY: ""') }));
  await pg.addInitScript("try{localStorage.setItem('pshub.token','x');localStorage.setItem('pshub.lang','en');localStorage.setItem('pshub.theme','light')}catch(e){}");
  const errors = []; pg.on('pageerror', e => errors.push(String(e.message).slice(0, 200)));

  const files = [];
  for (let i = 0; i < SHOTS.length; i++) {
    const sh = SHOTS[i]; const target = await sh.run(pg); const file = pad(i + 1) + '-' + sh.name + '.jpg';
    await target.screenshot({ path: join(dir, file), type: 'jpeg', quality: 82 });
    files.push({ src: 'shots/' + id + '/' + file, caption: { en: sh.en, ar: sh.ar } });
    if (sh.after) await sh.after(pg); await pg.waitForTimeout(250);
  }
  await browser.close(); s.close();
  if (errors.length) console.warn('Page errors while capturing:', errors.slice(0, 3));

  /* write the entry, newest first, and trim old pictures */
  let log = { entries: [] }; try { log = JSON.parse(readFileSync(LOG, 'utf8')); } catch (e) { /* first run */ }
  log.entries = (log.entries || []).filter(e => e.sha !== info.sha);
  log.entries.unshift({ id, at: at.toISOString(), sha: info.sha, title: info.title, titleAr: info.titleAr, files });
  log.entries.forEach((e, i) => { if (i >= KEEP_IMAGES && e.files && e.files.length) { rmSync(join(GUIDES, 'shots', e.id), { recursive: true, force: true }); e.files = []; } });
  const live = new Set(log.entries.filter(e => e.files && e.files.length).map(e => e.id));
  if (existsSync(join(GUIDES, 'shots'))) readdirSync(join(GUIDES, 'shots')).forEach(d => { if (!live.has(d)) rmSync(join(GUIDES, 'shots', d), { recursive: true, force: true }); });
  writeFileSync(LOG, JSON.stringify(log, null, 1) + '\n');
  console.log('Added entry', id, '-', info.title, '(' + files.length + ' screenshots)');
}
main().catch(e => { console.error(e); process.exit(1); });
