// Builds the two live cards in this profile from public APIs:
//   assets/contributions.svg  - last 12 months contribution heatmap (github-contributions-api.jogruber.de)
//   assets/activity.svg       - recent public GitHub activity (api.github.com/users/:user/events/public)
// Run: node scripts/build-stats.mjs   (GITHUB_TOKEN is optional; raises the API rate limit)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USER = process.env.PROFILE_USER || 'LUCIFERO-beep';
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const MONO = "ui-monospace, 'JetBrains Mono', 'SF Mono', Consolas, monospace";
const SANS = "'Segoe UI', 'Inter', Helvetica, Arial, sans-serif";
const BG = '#0a1220', PANEL = '#0d1829', LINE = '#1b3550', CYAN = '#5fd8ff', INK = '#e6f3ff', MUTED = '#7fa7c7';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const dayKey = (d) => d.toISOString().slice(0, 10);

/* ------------------------------ contributions ----------------------------- */
const LEVELS = ['#0c1a2a', '#0e3d5c', '#136a9e', '#1aa7e0', '#7fe6ff'];

async function fetchContributions() {
  const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${USER}?y=last`, { headers: { accept: 'application/json', 'user-agent': 'profile-stats' }, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error('contributions HTTP ' + res.status);
  const j = await res.json();
  if (!Array.isArray(j.contributions)) throw new Error('contributions payload has no contributions[]');
  return { total: Number(j.total && typeof j.total === 'object' ? Object.values(j.total).reduce((a, b) => a + b, 0) : j.total) || j.contributions.reduce((a, b) => a + (b.count || 0), 0), days: j.contributions };
}

function buildContributionsSvg({ total, days }) {
  const byDay = new Map(days.map((d) => [d.date, d]));
  const today = days.length ? new Date(days[days.length - 1].date + 'T00:00:00Z') : new Date();
  const start = new Date(today); start.setUTCDate(start.getUTCDate() - 370);
  // pad so the grid starts on a Sunday
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  const cols = [];
  const cur = new Date(start);
  while (cur <= today) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const k = dayKey(cur);
      col.push(byDay.get(k) || { date: k, count: 0, level: 0 });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    cols.push(col);
  }
  const CELL = 13, GAP = 3, STEP = CELL + GAP, LEFT = 58, TOP = 86, RIGHT = 26, BOTTOM = 46;
  const gridW = cols.length * STEP - GAP;
  const W = LEFT + gridW + RIGHT, H = TOP + 7 * STEP - GAP + BOTTOM;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Contribution heatmap for ${esc(USER)}: ${total} contributions in the last year">`);
  out.push(`<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1b2e"/><stop offset="1" stop-color="#070d18"/></linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${CYAN}"/><stop offset="1" stop-color="#2b6cff"/></linearGradient>
    <radialGradient id="glow" cx="0.12" cy="0" r="0.75"><stop offset="0" stop-color="${CYAN}" stop-opacity="0.16"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0"/></radialGradient>
  </defs>`);
  out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="18" fill="url(#bg)" stroke="${LINE}"/>`);
  out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="80" rx="18" fill="url(#glow)"/>`);
  out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="1" fill="url(#accent)" opacity="0.55"/>`);
  // header
  out.push(`<circle cx="28" cy="30" r="5" fill="${CYAN}"><animate attributeName="opacity" values="1;0.35;1" dur="2.8s" repeatCount="indefinite"/></circle>`);
  out.push(`<text x="42" y="35" font-family="${MONO}" font-size="14" font-weight="700" letter-spacing="2.2" fill="${INK}">CONTRIBUTIONS</text>`);
  out.push(`<text x="196" y="35" font-family="${MONO}" font-size="12" fill="${MUTED}">// last 12 months</text>`);
  out.push(`<text x="${W - RIGHT}" y="35" text-anchor="end" font-family="${MONO}" font-size="13" fill="${CYAN}">${total.toLocaleString('en-US')} total</text>`);
  out.push(`<text x="${W - RIGHT}" y="56" text-anchor="end" font-family="${MONO}" font-size="11" fill="${MUTED}">github.com/${esc(USER)}</text>`);
  out.push(`<line x1="20" y1="68" x2="${W - 20}" y2="68" stroke="${LINE}" stroke-dasharray="3 5" opacity="0.7"/>`);
  // month labels
  let lastMonth = -1;
  cols.forEach((col, ci) => {
    const first = new Date(col[0].date + 'T00:00:00Z');
    const m = first.getUTCMonth();
    if (m !== lastMonth && first.getUTCDate() <= 7 || ci === 0) {
      const label = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m];
      if (ci === 0 || m !== lastMonth) out.push(`<text x="${LEFT + ci * STEP}" y="${TOP - 12}" font-family="${MONO}" font-size="10.5" fill="${MUTED}">${label}</text>`);
      lastMonth = m;
    }
  });
  // weekday labels
  for (const [r, label] of [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]) {
    out.push(`<text x="${LEFT - 10}" y="${TOP + r * STEP + CELL - 2}" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="${MUTED}">${label}</text>`);
  }
  // cells
  cols.forEach((col, ci) => {
    col.forEach((d, r) => {
      const x = LEFT + ci * STEP, y = TOP + r * STEP;
      const lv = Math.max(0, Math.min(4, Number(d.level) || 0));
      const title = `${d.date}: ${d.count || 0} contribution${d.count === 1 ? '' : 's'}`;
      if (d.date > dayKey(today)) {
        out.push(`<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="3" fill="none" stroke="${LINE}" stroke-opacity="0.35" stroke-dasharray="2 2"/>`);
      } else {
        out.push(`<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="3" fill="${LEVELS[lv]}"${lv ? ` stroke="${CYAN}" stroke-opacity="${lv >= 3 ? 0.55 : 0.22}"` : ''}><title>${esc(title)}</title></rect>`);
      }
    });
  });
  // legend
  const ly = H - 26, lx = W - RIGHT - 5 * STEP - 122;
  out.push(`<text x="${lx - 10}" y="${ly + 11}" text-anchor="end" font-family="${MONO}" font-size="10.5" fill="${MUTED}">Less</text>`);
  for (let i = 0; i < 5; i++) out.push(`<rect x="${lx + 14 + i * STEP}" y="${ly}" width="${CELL}" height="${CELL}" rx="3" fill="${LEVELS[i]}" stroke="${CYAN}" stroke-opacity="${i ? 0.25 : 0.08}"/>`);
  out.push(`<text x="${lx + 18 + 5 * STEP}" y="${ly + 11}" font-family="${MONO}" font-size="10.5" fill="${MUTED}">More</text>`);
  out.push(`<text x="${LEFT}" y="${H - 16}" font-family="${MONO}" font-size="10" fill="#4f7ea1" letter-spacing="1.4">LIVE CARD · REFRESHED DAILY BY GITHUB ACTIONS</text>`);
  out.push('</svg>');
  return out.join('\n');
}

/* --------------------------------- activity -------------------------------- */
function relTime(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d >= 1) return d === 1 ? '1 day ago' : `${d} days ago`;
  if (h >= 1) return h === 1 ? '1 hour ago' : `${h} hours ago`;
  if (m >= 1) return `${m} min ago`;
  return 'just now';
}

function describeEvent(e) {
  const repo = (e.repo && e.repo.name) || 'unknown/repo';
  const p = e.payload || {};
  switch (e.type) {
    case 'PushEvent': {
      const n = p.distinct_size ?? (Array.isArray(p.commits) ? p.commits.length : 1) ?? 1;
      const branch = String(p.ref || '').replace(/^refs\/heads\//, '') || 'main';
      return { title: `Pushed ${n} commit${n === 1 ? '' : 's'} to ${repo}`, meta: `branch ${clip(branch, 40)}`, kind: 'push' };
    }
    case 'ReleaseEvent':
      return { title: `Released ${p.release?.tag_name || 'a version'} in ${repo}`, meta: clip(p.release?.name || 'GitHub release', 70), kind: 'release' };
    case 'CreateEvent':
      return { title: `Created ${p.ref_type || 'repository'}${p.ref ? ' ' + clip(p.ref, 28) : ''} in ${repo}`, meta: 'repository event', kind: 'create' };
    case 'DeleteEvent':
      return { title: `Deleted ${p.ref_type || 'ref'} ${clip(p.ref || '', 28)} in ${repo}`, meta: 'repository event', kind: 'delete' };
    case 'PullRequestEvent':
      return { title: `${p.action === 'closed' && p.pull_request?.merged ? 'Merged' : 'Pull request'} #${p.number || '?'} in ${repo}`, meta: clip(p.pull_request?.title || '', 76), kind: 'pr' };
    case 'IssuesEvent':
      return { title: `${String(p.action || 'Updated')} issue #${p.issue?.number || '?'} in ${repo}`, meta: clip(p.issue?.title || '', 76), kind: 'issue' };
    case 'WatchEvent':
      return { title: `Starred ${repo}`, meta: 'repository', kind: 'star' };
    case 'ForkEvent':
      return { title: `Forked ${repo}`, meta: `to ${p.forkee?.full_name || 'a new repository'}`, kind: 'fork' };
    case 'PublicEvent':
      return { title: `Made ${repo} public`, meta: 'visibility change', kind: 'public' };
    case 'MemberEvent':
      return { title: `Added a collaborator to ${repo}`, meta: 'repository event', kind: 'member' };
    default:
      return null;
  }
}

async function fetchActivity() {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'profile-stats', 'x-github-api-version': '2022-11-28' };
  if (TOKEN) headers.authorization = 'Bearer ' + TOKEN;
  const res = await fetch(`https://api.github.com/users/${USER}/events/public?per_page=50`, { headers, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error('events HTTP ' + res.status);
  const evts = await res.json();
  const items = [];
  const seen = new Set();
  for (const e of evts) {
    const d = describeEvent(e);
    if (!d) continue;
    const sig = e.type + '|' + (e.repo?.name || '') + '|' + (e.payload?.ref || e.payload?.number || e.payload?.release?.tag_name || '');
    if (seen.has(sig)) continue;
    seen.add(sig);
    items.push({ ...d, at: e.created_at });
    if (items.length >= 6) break;
  }
  return items;
}

const KIND_COLOR = { push: CYAN, release: '#8be9a8', create: '#5fd8ff', delete: '#ff8a8a', pr: '#b69cff', issue: '#ffd27f', star: '#ffd27f', fork: '#7fe6ff', public: '#8be9a8', member: '#b69cff' };

function buildActivitySvg(items) {
  const W = 1000, ROW = 44, TOP = 88;
  const list = items.length ? items : [{ title: 'No public activity in the last 90 days', meta: 'Push code, open a release or star a repository and it appears here', at: null, kind: 'push' }];
  const H = TOP + list.length * ROW + 30;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Recent public GitHub activity for ${esc(USER)}">`);
  out.push(`<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1b2e"/><stop offset="1" stop-color="#070d18"/></linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${CYAN}"/><stop offset="1" stop-color="#2b6cff"/></linearGradient>
    <radialGradient id="glow" cx="0.12" cy="0" r="0.75"><stop offset="0" stop-color="${CYAN}" stop-opacity="0.14"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0"/></radialGradient>
  </defs>`);
  out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="18" fill="url(#bg)" stroke="${LINE}"/>`);
  out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="78" rx="18" fill="url(#glow)"/>`);
  out.push(`<rect x="0.5" y="0.5" width="${W - 1}" height="1" fill="url(#accent)" opacity="0.55"/>`);
  out.push(`<circle cx="28" cy="30" r="5" fill="${CYAN}"><animate attributeName="opacity" values="1;0.35;1" dur="2.4s" repeatCount="indefinite"/></circle>`);
  out.push(`<text x="42" y="35" font-family="${MONO}" font-size="14" font-weight="700" letter-spacing="2.2" fill="${INK}">RECENT ACTIVITY</text>`);
  out.push(`<text x="230" y="35" font-family="${MONO}" font-size="12" fill="${MUTED}">// public events feed</text>`);
  out.push(`<text x="${W - 26}" y="35" text-anchor="end" font-family="${MONO}" font-size="13" fill="${CYAN}">${esc(USER)}</text>`);
  out.push(`<text x="${W - 26}" y="55" text-anchor="end" font-family="${MONO}" font-size="11" fill="${MUTED}">github.com/${esc(USER)}?tab=overview</text>`);
  out.push(`<line x1="20" y1="70" x2="${W - 20}" y2="70" stroke="${LINE}" stroke-dasharray="3 5" opacity="0.7"/>`);
  out.push(`<line x1="34" y1="${TOP + 8}" x2="34" y2="${TOP + list.length * ROW - 14}" stroke="${LINE}" stroke-width="2"/>`);
  list.forEach((it, i) => {
    const y = TOP + i * ROW;
    const col = KIND_COLOR[it.kind] || CYAN;
    out.push(`<circle cx="34" cy="${y + 12}" r="5" fill="#0a1220" stroke="${col}" stroke-width="2.4"/>`);
    out.push(`<text x="56" y="${y + 16}" font-family="${SANS}" font-size="15" font-weight="600" fill="${INK}">${esc(clip(it.title, 82))}</text>`);
    const meta = it.at ? `${clip(it.meta, 62)} · ${relTime(it.at)}` : it.meta;
    out.push(`<text x="56" y="${y + 34}" font-family="${MONO}" font-size="11.5" fill="${MUTED}">${esc(clip(meta, 100))}</text>`);
    out.push(`<rect x="${W - 86}" y="${y + 5}" width="60" height="20" rx="10" fill="${col}" fill-opacity="0.1" stroke="${col}" stroke-opacity="0.45"/>`);
    out.push(`<text x="${W - 56}" y="${y + 19}" text-anchor="middle" font-family="${MONO}" font-size="10" letter-spacing="1.1" fill="${col}">${esc(String(it.kind).toUpperCase())}</text>`);
    if (i < list.length - 1) out.push(`<line x1="56" y1="${y + ROW - 5}" x2="${W - 26}" y2="${y + ROW - 5}" stroke="${LINE}" stroke-opacity="0.55" stroke-dasharray="2 6"/>`);
  });
  out.push('</svg>');
  return out.join('\n');
}

/* ----------------------------------- run ---------------------------------- */
const assets = path.join(ROOT, 'assets');
fs.mkdirSync(assets, { recursive: true });

try {
  const data = await fetchContributions();
  fs.writeFileSync(path.join(assets, 'contributions.svg'), buildContributionsSvg(data));
  console.log(`contributions.svg: ${data.days.length} days, ${data.total} contributions`);
  const st = streakOf(data.days);
  const uh = { accept: 'application/vnd.github+json', 'user-agent': 'profile-stats', 'x-github-api-version': '2022-11-28' };
  if (TOKEN) uh.authorization = 'Bearer ' + TOKEN;
  const ur = await fetch(`https://api.github.com/users/${USER}`, { headers: uh, signal: AbortSignal.timeout(20000) });
  let user = { public_repos: 0, followers: 0 };
  if (ur.ok) { const u = await ur.json(); user = { public_repos: u.public_repos ?? 0, followers: u.followers ?? 0 }; }
  else console.warn('user lookup HTTP', ur.status, '- repos/followers shown as 0');
  fs.writeFileSync(path.join(assets, 'stats.svg'), buildStatsSvg({ total: data.total, activeDays: st.activeDays, user }));
  fs.writeFileSync(path.join(assets, 'streak.svg'), buildStreakSvg({ ...st, days: data.days }));
  console.log(`stats.svg + streak.svg: ${user.public_repos} repos, ${user.followers} followers, streak ${st.current}/${st.longest}, active ${st.activeDays}`);
} catch (e) {
  console.error('contributions skipped:', e.message);
  if (!fs.existsSync(path.join(assets, 'contributions.svg'))) process.exitCode = 1;
}

try {
  const items = await fetchActivity();
  fs.writeFileSync(path.join(assets, 'activity.svg'), buildActivitySvg(items));
  console.log(`activity.svg: ${items.length} events` + (items[0] ? ' (' + items.map((i) => i.kind).join(', ') + ')' : ' (none, placeholder)'));
} catch (e) {
  console.error('activity skipped:', e.message);
  if (!fs.existsSync(path.join(assets, 'activity.svg'))) fs.writeFileSync(path.join(assets, 'activity.svg'), buildActivitySvg([]));
}

/* ------------------------- self-hosted stats + streak --------------------- */
function streakOf(days) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let longest = 0, run = 0, prev = null;
  for (const d of sorted) {
    if ((d.count || 0) > 0) {
      if (prev && (new Date(d.date) - new Date(prev)) === 86400000) run += 1; else run = 1;
      if (run > longest) longest = run;
      prev = d.date;
    } else { run = 0; prev = null; }
  }
  let cur = 0;
  let i = sorted.length - 1;
  if (i >= 0 && !(sorted[i].count > 0)) i -= 1;
  for (; i >= 0 && sorted[i].count > 0; i--) cur += 1;
  return { longest, current: cur, activeDays: sorted.filter(d => d.count > 0).length };
}

function shell(W, H, title, sub, right, eyebrow) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(eyebrow)} for ${esc(USER)}">`,
    `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1b2e"/><stop offset="1" stop-color="#070d18"/></linearGradient>
      <radialGradient id="glow" cx="0.15" cy="0" r="0.8"><stop offset="0" stop-color="${CYAN}" stop-opacity="0.16"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0"/></radialGradient>
    </defs>`,
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="18" fill="url(#bg)" stroke="${LINE}"/>`,
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="18" fill="url(#glow)"/>`,
    `<rect x="0.5" y="0.5" width="${W - 1}" height="1" fill="${CYAN}" opacity="0.55"/>`,
    `<circle cx="28" cy="31" r="5" fill="${CYAN}"><animate attributeName="opacity" values="1;0.35;1" dur="2.6s" repeatCount="indefinite"/></circle>`,
    `<text x="42" y="36" font-family="${MONO}" font-size="14" font-weight="700" letter-spacing="2.2" fill="${INK}">${esc(title)}</text>`,
    `<text x="${42 + title.length * 11 + 14}" y="36" font-family="${MONO}" font-size="12" fill="${MUTED}">${esc(sub)}</text>`,
    `<text x="${W - 26}" y="36" text-anchor="end" font-family="${MONO}" font-size="12.5" fill="${CYAN}">${esc(right)}</text>`,
    `<line x1="20" y1="54" x2="${W - 20}" y2="54" stroke="${LINE}" stroke-dasharray="3 5" opacity="0.7"/>`,
  ];
}

function buildStatsSvg({ total, activeDays, user }) {
  const W = 520, H = 195;
  const out = shell(W, H, 'GITHUB STATS', '// live snapshot', `@${USER}`, 'GitHub stats');
  const tiles = [
    ['TOTAL CONTRIBUTIONS', total.toLocaleString('en-US'), CYAN],
    ['REPOSITORIES', String(user.public_repos ?? 0), '#8be9a8'],
    ['ACTIVE DAYS', String(activeDays), '#b69cff'],
    ['FOLLOWERS', String(user.followers ?? 0), '#ffd27f'],
  ];
  tiles.forEach(([label, val, col], i) => {
    const x = 24 + (i % 2) * 244, y = 66 + Math.floor(i / 2) * 62;
    out.push(`<rect x="${x}" y="${y}" width="228" height="52" rx="9" fill="#091321" stroke="${LINE}" stroke-opacity="0.85"/>`);
    out.push(`<rect x="${x}" y="${y + 11}" width="3" height="30" rx="1.5" fill="${col}"/>`);
    out.push(`<text x="${x + 16}" y="${y + 21}" font-family="${MONO}" font-size="9.5" letter-spacing="1.4" fill="${MUTED}">${esc(label)}</text>`);
    out.push(`<text x="${x + 16}" y="${y + 42}" font-family="${MONO}" font-size="21" font-weight="700" fill="${col}">${esc(val)}</text>`);
    out.push(`<circle cx="${x + 210}" cy="${y + 14}" r="2.6" fill="${col}" opacity="0.75"/>`);
  });
  out.push(`<text x="24" y="${H - 8}" font-family="${MONO}" font-size="8.5" letter-spacing="1.3" fill="#4f7ea1">SELF-HOSTED SVG · REBUILT DAILY BY GITHUB ACTIONS</text>`);
  out.push('</svg>');
  return out.join('\n');
}

function buildStreakSvg({ current, longest, activeDays, days }) {
  const W = 495, H = 195;
  const out = shell(W, H, 'STREAK', '// consistency', `${days.length} days tracked`, 'Contribution streak');
  out.push(`<text x="30" y="88" font-family="${MONO}" font-size="10.5" letter-spacing="1.6" fill="${MUTED}">CURRENT STREAK</text>`);
  out.push(`<text x="28" y="134" font-family="${SANS}" font-size="46" font-weight="800" fill="${CYAN}">${current}</text>`);
  out.push(`<text x="30" y="134" font-family="${MONO}" font-size="14" fill="${MUTED}" dx="${String(current).length * 27 + 8}" dy="-2">day${current === 1 ? '' : 's'}</text>`);
  out.push(`<text x="30" y="160" font-family="${MONO}" font-size="10.5" fill="${MUTED}">${current ? 'keep the chain alive' : 'ship something today'}</text>`);
  out.push(`<circle cx="${W - 130}" cy="108" r="36" fill="none" stroke="${LINE}" stroke-width="2"/>`);
  const arc = Math.max(4, Math.min(1, current / 7) * 226);
  out.push(`<circle cx="${W - 130}" cy="108" r="36" fill="none" stroke="${CYAN}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${arc} 226" transform="rotate(-90 ${W - 130} 108)"/>`);
  out.push(`<path d="M${W - 130} 90 q10 11 2 22 q-3 5 -2 9 q-8 -5 -7 -15 q1 -9 7 -16 z" fill="${CYAN}" opacity="0.92"/>`);
  out.push(`<text x="${W - 62}" y="98" text-anchor="end" font-family="${MONO}" font-size="10" letter-spacing="1.3" fill="${MUTED}">LONGEST</text>`);
  out.push(`<text x="${W - 62}" y="122" text-anchor="end" font-family="${MONO}" font-size="21" font-weight="700" fill="${INK}">${longest} days</text>`);
  out.push(`<text x="${W - 62}" y="142" text-anchor="end" font-family="${MONO}" font-size="10" letter-spacing="1.3" fill="${MUTED}">ACTIVE</text>`);
  out.push(`<text x="${W - 62}" y="162" text-anchor="end" font-family="${MONO}" font-size="15" font-weight="600" fill="#8be9a8">${activeDays} days</text>`);
  const last = days.slice(-30);
  last.forEach((d, i) => {
    const h = 3 + Math.min(16, (d.count || 0) * 4);
    out.push(`<rect x="${30 + i * 14.4}" y="${H - 16 - h}" width="8.4" height="${h}" rx="2" fill="${d.count ? CYAN : LINE}" opacity="${d.count ? 0.9 : 0.7}"><title>${esc(d.date)}: ${d.count || 0}</title></rect>`);
  });
  out.push('</svg>');
  return out.join('\n');
}

