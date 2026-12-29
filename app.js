// Workout — one exercise a day, log sets, fixed 60 s rest. Data stays on this device.
export const REST = 60;
const STORE = 'workout.v1';
const PRESETS = ['Squat','Bench press','Deadlift','Overhead press','Row','Pull-up','Lunge','Dips','Curl','Plank'];
const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ---------- pure logic (tested by check.mjs) ----------
export const dateKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const fromKey = k => { const [a,b,c] = k.split('-').map(Number); return new Date(a, b-1, c); };
export const mss = s => `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
export const mmss = s => `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
export const setsLabel = n => `${n} set${n === 1 ? '' : 's'}`;

/** Exercise after the most recently recorded one; first item if none or it was removed. */
export function nextExercise(routine, hist) {
  if (!routine.length) return null;
  const keys = Object.keys(hist).sort();
  const last = keys.length ? hist[keys[keys.length-1]].ex : null;
  return routine[(routine.indexOf(last) + 1) % routine.length];
}
/** What the home button does: resume the open session, resume today's record, or start. */
export function homeAction(data, todayK, pick) {
  if (data.session) return { label: 'Resume', ex: data.session.ex, kind: 'session' };
  if (data.hist[todayK]) return { label: 'Resume', ex: data.hist[todayK].ex, kind: 'record' };
  return { label: 'Start', ex: pick || nextExercise(data.routine, data.hist), kind: 'start' };
}
export const restLeft = (end, now) => Math.ceil((end - now) / 1000);
/** Seconds actually rested when the rest ends at `now` (60 on time, <60 skipped early, >60 overtime). */
export const restTaken = (end, now) => Math.max(0, REST - restLeft(end, now));
export const fmtRest = v => v > REST ? '+' + mss(v - REST) : mss(v);
export function perWeek(hist, today) {
  const keys = Object.keys(hist).sort();
  if (!keys.length) return '0x';
  const wk = Math.max(1, (today - fromKey(keys[0])) / 6048e5);
  return Math.round(keys.length / wk * 10) / 10 + 'x';
}
export const newSession = (ex, key, now) => ({ ex, key, n: 0, rests: [], start: now, rest: null });
export function resumeRecord(rec, key, now) {
  const s = { ex: rec.ex, key, n: rec.sets, rests: [...(rec.rests || [])], start: now - rec.dur * 1000, rest: null };
  if (rec.lifts) s.lifts = rec.lifts;
  return s;
}
export function endRest(s, now) {
  if (s.rest) { s.rests[s.rest.i] = restTaken(s.rest.end, now); s.rest = null; }
  return s;
}
export function logSet(s, now) {
  endRest(s, now);
  s.n++;
  s.rest = { end: now + REST * 1000, i: s.n - 1 };
  return s;
}
export const toRecord = (s, now) => s.n ? { ex: s.ex, sets: s.n, rests: [...s.rests], dur: Math.floor((now - s.start) / 1000), ...(s.lifts && { lifts: s.lifts }) } : null;

// v1–v2 kept data in IndexedDB 'WorkoutTrackerDB' (Dexie). Imported once; the old database is left untouched.
const OLD_ROTATION = ['Chest','Shoulders','Deadlift','Abs','Back','Squat','Arms'];
/** Map v1–v2 rows to { routine, hist }; completed sessions only, weight×reps kept as `lifts`. */
export function fromLegacy({ settings = [], sessions = [], sets = [] }) {
  const custom = settings.find(r => r.key === 'customRotation')?.value;
  const done = sessions.filter(s => s.status === 'completed' && s.date).sort((a, b) => a.startedAt - b.startedAt);
  if (!Array.isArray(custom) && !done.length) return null;
  const routine = Array.isArray(custom) && custom.length ? custom : OLD_ROTATION, hist = {};
  for (const s of done) {
    const ss = sets.filter(x => x.sessionId === s.id && (x.weight || x.reps)).sort((a, b) => a.setNumber - b.setNumber);
    const r = hist[s.date] ||= { ex: routine[s.workoutType] ?? routine[0], sets: 0, rests: [], dur: 0, lifts: [] };
    r.sets += ss.length;
    r.dur += Math.max(0, Math.floor((s.accumulatedTime || (s.finishedAt - s.startedAt) || 0) / 1000));
    r.lifts.push(...ss.map(x => [x.weight || 0, x.reps || 0]));
  }
  return { routine, hist, session: null };
}
/** Heaviest set as "135 lbs × 8", like v2's day stats; '' when no weight was logged. */
export function topSet(lifts) {
  const [w, r] = (lifts || []).reduce((m, x) => x[0] > m[0] ? x : m, [0, 0]);
  return w ? `${w} lbs × ${r}` : '';
}
/** Parse stored JSON without ever throwing; `bad` means keep the raw text as a backup. */
export function parseStore(raw) {
  const empty = { routine: [], hist: {}, session: null };
  if (raw == null) return { data: empty, bad: false };
  try {
    const d = JSON.parse(raw);
    if (!d || !Array.isArray(d.routine) || typeof d.hist !== 'object' || !d.hist) throw 0;
    return { data: { routine: d.routine, hist: d.hist, session: d.session || null }, bad: false };
  } catch { return { data: empty, bad: true }; }
}

// ---------- app ----------
const I = {
  left:'<path d="m15 18-6-6 6-6"/>',right:'<path d="m9 18 6-6-6-6"/>',down:'<path d="m6 9 6 6 6-6"/>',up:'<path d="m18 15-6-6-6 6"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',check:'<path d="M20 6 9 17l-5-5"/>',circle:'<circle cx="12" cy="12" r="10"/>'
};
const ic = (n, s='s4', w) => `<svg class="${s}" viewBox="0 0 24 24" aria-hidden="true"${w ? ` style="stroke-width:${w}"` : ''}>${I[n]}</svg>`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const $ = id => document.getElementById(id);
const todayDate = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const tKey = () => dateKey(new Date());

let D, U;

function load() {
  let raw = null;
  try { raw = localStorage.getItem(STORE); } catch {}
  const { data, bad } = parseStore(raw);
  D = data;
  const t = todayDate();
  U = { screen: D.session ? 'workout' : D.routine.length ? 'home' : 'setup', draft: [], adding: false,
        view: [t.getFullYear(), t.getMonth()], sel: null, pick: null, menu: false, err: '' };
  if (bad) {
    try { localStorage.setItem(`${STORE}.backup.${Date.now()}`, raw); } catch {}
    U.err = "Saved data couldn't be read. A backup copy was kept on this device.";
  }
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(D)); U.err = ''; return true; }
  catch { U.err = "Couldn't save on this device. Free up storage and try again."; return false; }
}
function saveRecord() { const r = toRecord(D.session, Date.now()); if (r) D.hist[D.session.key] = r; }

function readLegacy() {
  return new Promise(res => {
    let q; try { q = indexedDB.open('WorkoutTrackerDB'); } catch { return res(null); }
    q.onupgradeneeded = () => q.transaction.abort(); // no old database: don't create one
    q.onerror = () => res(null);
    q.onsuccess = () => {
      const db = q.result, names = ['settings','sessions','sets'].filter(n => db.objectStoreNames.contains(n)), out = {};
      if (!names.length) { db.close(); return res(null); }
      try {
        const tx = db.transaction(names);
        for (const n of names) tx.objectStore(n).getAll().onsuccess = e => { out[n] = e.target.result; };
        tx.oncomplete = () => { db.close(); res(out); };
        tx.onerror = tx.onabort = () => { db.close(); res(null); };
      } catch { db.close(); res(null); }
    };
  });
}
async function migrate() {
  try { if (localStorage.getItem(STORE) != null || !globalThis.indexedDB) return; } catch { return; }
  const d = fromLegacy((await readLegacy()) || {});
  if (d) try { localStorage.setItem(STORE, JSON.stringify(d)); } catch {}
}

// Device extras: all optional, all failure-safe.
let ctx, wl;
function prepAudio() {
  try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); } catch {}
}
function signal() {
  try {
    if (ctx) for (const at of [0, .25]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.frequency.value = 880; g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .18);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .2);
    }
  } catch {}
  try { navigator.vibrate?.([200, 100, 200]); } catch {}
}
async function wake() {
  if (!D.session || wl || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  try { wl = await navigator.wakeLock.request('screen'); wl.addEventListener('release', () => { wl = null; }); } catch {}
}
function sleep() { try { wl?.release(); } catch {} wl = null; }

// ---------- views ----------
function home() {
  const [y, m] = U.view, first = new Date(y, m, 1), len = new Date(y, m+1, 0).getDate(), tk = tKey();
  let cells = ''; for (let i = 0; i < first.getDay(); i++) cells += '<div></div>';
  let count = 0;
  for (let d = 1; d <= len; d++) {
    const k = dateKey(new Date(y, m, d)), r = D.hist[k], isSel = U.sel === k;
    if (r) count++;
    const cls = ['day', k === tk && !isSel && 'today', r && !isSel && 'worked', isSel && 'sel'].filter(Boolean).join(' ');
    const lab = `${MON[m]} ${d}${k === tk ? ', today' : ''}${r ? `, ${r.ex}, ${setsLabel(r.sets)}` : ''}`;
    cells += r ? `<button class="${cls}" data-day="${k}" aria-pressed="${isSel}" aria-label="${esc(lab)}">${d}</button>`
               : `<div class="${cls}" aria-label="${esc(lab)}">${d}</div>`;
  }
  let summary;
  if (U.sel && D.hist[U.sel]) { const r = D.hist[U.sel], d = fromKey(U.sel);
    summary = `${MON[d.getMonth()].slice(0,3)} ${d.getDate()} · <b>${esc(r.ex)}</b> · ${setsLabel(r.sets)}${topSet(r.lifts) ? ` · <span class="num">${esc(topSet(r.lifts))}</span>` : ''}`;
  } else if (count) summary = `<b class="num">${count}</b> workout${count === 1 ? '' : 's'} · <span class="num">${perWeek(D.hist, todayDate())}</span>/week`;
  else summary = 'No workouts this month';
  const a = homeAction(D, tk, U.pick), doneToday = a.label === 'Resume', nx = nextExercise(D.routine, D.hist), cur = U.pick || nx;
  const menu = U.menu ? `<div class="menu" role="menu">
      ${D.routine.map(ex => `<button role="menuitem" data-pick="${esc(ex)}" class="${!doneToday && ex === cur ? 'cur' : ''} ${!doneToday && ex === nx ? 'nx' : ''}" ${doneToday ? 'disabled' : ''}><span>${esc(ex)}</span>${ex === nx && !doneToday ? '<span class="tag">next</span>' : ''}</button>`).join('')}
      <hr>
      <button role="menuitem" class="quiet" data-act="edit">Edit Routine</button>
    </div>` : '';
  return `<main class="page">
    <div class="cal-head">
      <button class="arrow" data-act="prev" aria-label="Previous month">${ic('left','s5')}</button>
      <h2 class="cal-title" aria-live="polite">${MON[m]} ${y}</h2>
      <button class="arrow" data-act="nextm" aria-label="Next month">${ic('right','s5')}</button>
    </div>
    <div class="dow" aria-hidden="true">${['S','M','T','W','T','F','S'].map(x => `<div>${x}</div>`).join('')}</div>
    <div class="days">${cells}</div>
    <p class="summary" aria-live="polite">${summary}</p>
  </main>
  <div class="bar"><div class="split">
    ${menu}
    <button class="btn lg main" data-act="go">${a.label} — ${esc(a.ex)}</button>
    <button class="btn lg chev" data-act="menu" aria-label="More options" aria-haspopup="menu" aria-expanded="${U.menu}">${ic('down')}</button>
  </div></div>`;
}

function setup() {
  const d = U.draft;
  return `<main class="page">
    <div class="intro"><h1>Your Routine</h1><p class="sub">Pick your workout days and reorder</p></div>
    <div class="chips">${[...PRESETS, ...d.filter(x => !PRESETS.includes(x))].map(p => `<button class="chip" data-chip="${esc(p)}" aria-pressed="${d.includes(p)}">${esc(p)}</button>`).join('')}</div>
    ${d.length ? `<h3 id="ord">Order</h3><ol class="order" aria-labelledby="ord">${d.map((x, i) => `<li>
      <span class="n num">${i+1}</span><span class="nm">${esc(x)}</span>
      <span class="ctl">
        <button class="ib" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${esc(x)} up">${ic('up')}</button>
        <button class="ib" data-dn="${i}" ${i === d.length-1 ? 'disabled' : ''} aria-label="Move ${esc(x)} down">${ic('down')}</button>
        <button class="ib" data-rm="${i}" aria-label="Remove ${esc(x)}">${ic('x')}</button>
      </span></li>`).join('')}</ol>` : ''}
    ${U.adding ? `<div class="addrow"><input id="custom" aria-label="Exercise name" placeholder="Exercise name" autocomplete="off" maxlength="60"><button class="btn" data-act="addc">Add</button><button class="x" data-act="cancelc" aria-label="Cancel">${ic('x','s5')}</button></div>`
      : `<button class="add" data-act="custom">${ic('plus')} Add Custom</button>`}
  </main>
  <div class="bar"><button class="btn lg" data-act="save" ${d.length ? '' : 'disabled'}>${d.length ? `Start (${d.length} day${d.length === 1 ? '' : 's'})` : 'Select workouts'}</button></div>`;
}

function restFmt(i) {
  const s = D.session;
  if (s.rest && s.rest.i === i) { const l = restLeft(s.rest.end, Date.now()); return [l < 0 ? '+' + mss(-l) : mss(l), l < 0 ? 'ov live' : 'live']; }
  const v = s.rests[i]; if (v == null) return ['—', 'open'];
  return [fmtRest(v), v > REST ? 'ov' : ''];
}
function restCell(i, done) {
  const [t, c] = done ? restFmt(i) : ['—', 'open'], live = D.session.rest && D.session.rest.i === i;
  return `<span class="cell num ${c}" ${live ? 'id="rc"' : ''} aria-label="Rest after set ${i+1}: ${t === '—' ? 'none' : t}">${t}</span>`;
}
function restView() {
  const left = restLeft(D.session.rest.end, Date.now()), over = left < 0, warn = !over && left <= 10, c = over ? 'over' : warn ? 'warn' : '';
  return `<div class="rest" role="dialog" aria-label="Rest timer">
    <div class="lbl">Rest Timer</div>
    <div class="t num ${c}" id="rt" role="timer">${mss(Math.abs(left))}</div>
    <div class="ro" id="ro" ${over ? '' : 'hidden'}>+${mss(-left)} over</div>
    <div class="track"><div class="fill ${c}" id="rf" style="width:${over ? 0 : left / REST * 100}%"></div></div>
    <button class="btn" data-act="skiprest">Skip</button>
  </div>`;
}
function workout() {
  const s = D.session, el = Math.floor((Date.now() - s.start) / 1000);
  let rows = '';
  for (let i = 0; i <= s.n; i++) { const d = i < s.n;
    rows += `<div class="grid row${d ? ' done' : ''}"><span class="sn num">${i+1}</span>${restCell(i, d)}
      <button class="ck" data-set="${i}" ${d ? `disabled aria-label="Set ${i+1} logged"` : `aria-label="Log set ${i+1}"`}>${d ? ic('check','s5',3) : ic('circle','s5')}</button></div>`;
  }
  return `<main class="wpage">
    <div class="whead"><div class="elapsed num" id="el" aria-label="Elapsed time">${mmss(el)}</div>
      <button class="btn" data-act="finish">Finish</button></div>
    <section class="card" aria-labelledby="exn">
      <h2 class="card-h" id="exn">${esc(s.ex)}</h2>
      <div class="card-b">
        <div class="grid cols" aria-hidden="true"><span>SET</span><span>REST</span><span>${ic('check','s4')}</span></div>
        ${rows}
      </div>
    </section>
  </main>${s.rest ? restView() : ''}`;
}

function render() {
  const f = document.activeElement, fk = f && f.closest('#app') ? [...f.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '';
  const app = $('app');
  if (U.screen === 'workout' && !D.session) U.screen = 'home';
  app.className = 'app' + (U.screen === 'workout' && D.session.rest ? ' resting' : '');
  app.innerHTML = (U.err ? `<p class="err" role="alert">${esc(U.err)}</p>` : '') +
    (U.screen === 'home' ? home() : U.screen === 'setup' ? setup() : workout());
  if (fk) { const n = app.querySelector(fk); if (n && !n.disabled) n.focus(); }
  if (U.adding) $('custom')?.focus();
}

function tick() {
  if (U.screen !== 'workout' || !D.session) return;
  const s = D.session, now = Date.now();
  const el = $('el'); if (el) el.textContent = mmss(Math.floor((now - s.start) / 1000));
  if (!s.rest) return;
  const left = restLeft(s.rest.end, now), over = left < 0, warn = !over && left <= 10, c = over ? 'over' : warn ? 'warn' : '';
  if (left <= 0 && !s.rest.alerted) { s.rest.alerted = true; if (now - s.rest.end < 2000) signal(); }
  const t = $('rt'), fl = $('rf'), o = $('ro'); if (!t) return;
  t.textContent = mss(Math.abs(left)); t.className = 't num ' + c;
  o.hidden = !over; o.textContent = `+${mss(-left)} over`;
  fl.className = 'fill ' + c; fl.style.width = (over ? 0 : left / REST * 100) + '%';
  const rc = $('rc'); if (rc) { const [x, k] = restFmt(s.rest.i); rc.textContent = x; rc.className = 'cell num ' + k; }
}

function go() {
  const a = homeAction(D, tKey(), U.pick), now = Date.now();
  prepAudio();
  if (a.kind === 'record') D.session = resumeRecord(D.hist[tKey()], tKey(), now);
  else if (a.kind === 'start') D.session = newSession(a.ex, tKey(), now);
  U.pick = null; U.menu = false; U.sel = null; U.screen = 'workout';
  save(); wake();
}
function finish() {
  const now = Date.now();
  endRest(D.session, now);
  const r = toRecord(D.session, now); if (r) D.hist[D.session.key] = r;
  D.session = null; save(); sleep();
  const t = todayDate(); U.screen = 'home'; U.view = [t.getFullYear(), t.getMonth()];
}

async function init() {
  await migrate();
  load();
  render(); wake();
  setInterval(tick, 250);
  const back = () => { if (document.visibilityState !== 'visible') return; if (U.screen === 'workout') { tick(); wake(); } else if (U.screen === 'home') render(); };
  document.addEventListener('visibilitychange', back);
  addEventListener('pageshow', back);

  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (U.menu && !e.target.closest('.split')) { U.menu = false; render(); if (!b) return; }
    if (!b || b.disabled) return;
    const t = b.dataset;
    if (t.day) { U.sel = U.sel === t.day ? null : t.day; render(); return; }
    if (t.pick) { U.pick = t.pick; U.menu = false; render(); document.querySelector('[data-act=go]').focus(); return; }
    if (t.chip) { const i = U.draft.indexOf(t.chip); i < 0 ? U.draft.push(t.chip) : U.draft.splice(i, 1); render(); return; }
    if (t.up) { const i = +t.up; [U.draft[i-1], U.draft[i]] = [U.draft[i], U.draft[i-1]]; render(); return; }
    if (t.dn) { const i = +t.dn; [U.draft[i+1], U.draft[i]] = [U.draft[i], U.draft[i+1]]; render(); return; }
    if (t.rm) { U.draft.splice(+t.rm, 1); render(); return; }
    if (t.set) {
      prepAudio();
      logSet(D.session, Date.now()); saveRecord(); save();
      render(); document.querySelector('[data-act=skiprest]')?.focus(); return;
    }
    switch (t.act) {
      case 'prev': case 'nextm': { let [y, m] = U.view; m += t.act === 'prev' ? -1 : 1; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } U.view = [y, m]; U.sel = null; break; }
      case 'go': go(); break;
      case 'menu': U.menu = !U.menu; break;
      case 'edit': U.draft = [...D.routine]; U.adding = false; U.menu = false; U.screen = 'setup'; break;
      case 'custom': U.adding = true; break;
      case 'cancelc': U.adding = false; break;
      case 'addc': { const v = $('custom').value.trim(); if (v && !U.draft.includes(v)) U.draft.push(v); U.adding = false; break; }
      case 'save': { const prev = D.routine; D.routine = [...U.draft];
        if (save()) { U.adding = false; U.pick = null; U.screen = 'home'; } else D.routine = prev; break; }
      case 'skiprest': endRest(D.session, Date.now()); saveRecord(); save(); break;
      case 'finish': finish(); break;
      default: return;
    }
    render();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && U.menu) { U.menu = false; render(); document.querySelector('[data-act=menu]').focus(); }
    if (e.target.id === 'custom') {
      if (e.key === 'Enter') { e.preventDefault(); document.querySelector('[data-act=addc]').click(); }
      if (e.key === 'Escape') { U.adding = false; render(); }
    }
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

if (globalThis.document) init();
