/* =====================================================================
   KTP Pledging section: member accounts, roles and the members-only pages.

   Data and logins live in Supabase (project "ktp-pledging"). The database's
   own rules decide what each role can read and change; this file just shows
   the pages and sends changes. The publishable key below is meant to be
   public — it can't do anything the database rules don't allow.
   ===================================================================== */
(function () {
'use strict';
const SUPABASE_URL = 'https://cyuvfgcsyblpshttniox.supabase.co';
const SUPABASE_KEY = 'sb_publishable_xxWjSeQbbBu9CDfK93y7rg_kfhUtUav';
const AUTH_STORE = 'ktpAuth_v1';      // this browser's login session
const MEMBER_CACHE = 'ktpMember_v1';  // name / role / photo for the site header (js/header.js reads it)
const PAGE = { coffee: 'pledging-coffee-chats', tasks: 'pledging-tasks', projects: 'pledging-projects', directory: 'pledging-directory', flashcards: 'pledging-know-your-pc', pyramid: 'pledging-pyramid', accounts: 'accounts', signin: 'signin', apply: 'apply', home: './' };
const ROLES = ['Exec', 'New Member Educator', 'Brother', 'Alum', 'Pledge'];
const SECTIONS = [
  { key: 'coffee',    title: 'Coffee Chat Logs' },
  { key: 'tasks',     title: 'Pledge Tasks' },
  { key: 'projects',  title: 'Pledge Projects' },
  { key: 'directory', title: 'Pledge Directory' },
  { key: 'flashcards', title: 'Know Your PC Study Tool', parent: 'directory' },
  { key: 'pyramid',   title: 'Pledge Pyramid' },
];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
const safeImg = (src) => /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src || '') ? src : '';

/* ---------- Talking to Supabase (no library needed) ---------- */
let auth = null;
try { auth = JSON.parse(localStorage.getItem(AUTH_STORE)); } catch (e) { auth = null; }
function saveAuth(a) {
  auth = a;
  try { a ? localStorage.setItem(AUTH_STORE, JSON.stringify(a)) : localStorage.removeItem(AUTH_STORE); } catch (e) { /* private mode */ }
}
function setSession(d) {
  saveAuth({ access_token: d.access_token, refresh_token: d.refresh_token, user_id: d.user.id,
             expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) });
}
async function call(path, { method = 'GET', body, headers = {}, token = true } = {}) {
  if (token) await freshToken();
  const h = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...headers };
  if (token && auth) h.Authorization = 'Bearer ' + auth.access_token;
  const res = await fetch(SUPABASE_URL + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
  if (!res.ok) {
    const err = new Error((data && (data.msg || data.message || data.error_description || data.error)) || `Request failed (${res.status})`);
    err.status = res.status; err.code = data && (data.error_code || data.code);
    throw err;
  }
  return data;
}
let refreshing = null;
async function freshToken() {
  if (!auth || auth.expires_at - 60 > Date.now() / 1000) return;
  refreshing = refreshing || (async () => {
    try { setSession(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: auth.refresh_token }, token: false })); }
    catch (e) { saveAuth(null); }
    finally { refreshing = null; }
  })();
  await refreshing;
}
const db = {
  get: (table, q = '') => call(`/rest/v1/${table}?${q}`),
  insert: (table, rows, upsert) => call(`/rest/v1/${table}`, { method: 'POST', body: rows, headers: { Prefer: (upsert ? 'resolution=merge-duplicates,' : '') + 'return=minimal' } }),
  update: (table, q, patch) => call(`/rest/v1/${table}?${q}`, { method: 'PATCH', body: patch, headers: { Prefer: 'return=minimal' } }),
  remove: (table, q) => call(`/rest/v1/${table}?${q}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }),
  rpc: (fn, args = {}) => call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: args }),
};
const idEq = (id) => 'id=eq.' + encodeURIComponent(id);
async function signOut() {
  if (auth) { try { await call('/auth/v1/logout', { method: 'POST' }); } catch (e) { /* already expired */ } }
  saveAuth(null);
  cacheMember(null);
}

/* ---------- Everything the pages show, loaded from the database ---------- */
let S = { users: [], coffee: {}, tasks: [], teams: [], past: [], pyramid: {}, taskWeek: 1, classTerm: '', className: '', pyrWeek: 1, session: null };
function applyTasks(tasks, assigns, st) {
  S.tasks = tasks.map(t => ({ id: t.id, name: t.name, desc: t.description, sort: t.sort, assign: {} }));
  assigns.forEach(a => { const t = S.tasks.find(x => x.id === a.task_id); if (t) (t.assign[a.week] ||= []).push({ id: a.id, pid: a.pledge_id, status: a.status }); });
  S.taskWeek = st.task_week || 1;
}
// Just the Pledge Tasks data, for live updates
async function loadTasks() {
  const [settings, tasks, assigns] = await Promise.all([db.get('settings', 'select=*'), db.get('tasks', 'select=*&order=sort,name'), db.get('task_assignments', 'select=*')]);
  applyTasks(tasks, assigns, settings[0] || {});
}
async function loadAll() {
  const [profiles, settings, coffee, tasks, assigns, teams, members, updates, terms, pteams, ranks] = await Promise.all([
    db.get('profiles', 'select=*&order=full_name'), db.get('settings', 'select=*'), db.get('coffee_logs', 'select=*'),
    db.get('tasks', 'select=*&order=sort,name'), db.get('task_assignments', 'select=*'), db.get('teams', 'select=*&order=sort,name'),
    db.get('team_members', 'select=*'), db.get('team_updates', 'select=*&order=created_at'),
    db.get('past_terms', 'select=*&order=sort,created_at'), db.get('past_teams', 'select=*&order=created_at'), db.get('pyramid_ranks', 'select=*')]);
  const st = settings[0] || {};
  S.session = auth && auth.user_id;
  S.users = profiles.map(p => ({ id: p.id, name: p.full_name || p.email, email: p.email, role: p.role, status: p.status, requested: p.requested_role,
    profile: { phone: p.phone, hometown: p.hometown, majors: p.majors, minors: p.minors, photo: safeImg(p.photo_url) } }));
  S.coffee = {}; coffee.forEach(c => { S.coffee[c.pledge_id] = [c.c1, c.c2, c.c3, c.c4]; });
  applyTasks(tasks, assigns, st);
  S.teams = teams.map(t => ({ id: t.id, name: t.name, members: members.filter(m => m.team_id === t.id).map(m => m.pledge_id),
    updates: updates.filter(u => u.team_id === t.id).map(u => ({ id: u.id, date: u.created_at.slice(0, 10), author: u.author_name, text: u.body })) }));
  S.past = terms.map(t => ({ id: t.id, term: t.term, sort: t.sort, teams: pteams.filter(x => x.term_id === t.id).map(x => ({ id: x.id, title: x.title, members: x.members, desc: x.description })) }));
  S.pyramid = {}; ranks.forEach(r => { (S.pyramid[r.week] ||= {})[r.pledge_id] = r.tier; });
  S.classTerm = st.class_term || ''; S.className = st.class_name || '';
  const saved = +sessionStorage.getItem('ktpPyrWeek');
  const latest = Math.max(1, ...Object.keys(S.pyramid).map(Number));
  S.pyrWeek = saved >= 1 && saved <= 10 ? saved : latest;
  cacheMember(me());
}
// Keep the site header (on every page) in step with who is signed in
function cacheMember(m) {
  try {
    const before = localStorage.getItem(MEMBER_CACHE);
    const after = m ? JSON.stringify({ id: m.id, name: m.name, role: m.role, status: 'approved', profile: { photo: m.profile.photo } }) : null;
    after ? localStorage.setItem(MEMBER_CACHE, after) : localStorage.removeItem(MEMBER_CACHE);
    if (before !== after && window.ktpRefreshMemberArea) window.ktpRefreshMemberArea();
  } catch (e) { /* ignore */ }
}
const timers = {};
function later(key, fn, ms = 600) {
  clearTimeout(timers[key]);
  timers[key] = setTimeout(() => {
    delete timers[key];
    fn().catch(e => toast(e.message)).finally(() => { if (live.pending) liveNotify(); });  // catch up on live changes held back while typing
  }, ms);
}
async function refresh() { const y = window.scrollY; try { await loadAll(); } catch (e) { toast(e.message); } render(); window.scrollTo(0, y); }
async function act(fn, okMsg) {
  try { await fn(); if (okMsg) toast(okMsg); } catch (e) { toast(e.message || 'Something went wrong'); }
  await refresh();
}

/* ---------- Roles & permissions ---------- */
const me = () => (S.session && S.users.find(u => u.id === S.session && u.status === 'approved')) || null;
const pledgesList = () => S.users.filter(u => u.role === 'Pledge' && u.status === 'approved');
const isNME = (u) => u && u.role === 'New Member Educator';
const isPledge = (u) => u && u.role === 'Pledge';
const isExec = (u) => u && u.role === 'Exec';
const className = () => `${S.classTerm} ${S.className || ''}`.trim();
// What each role can EDIT in the Pledging section (everyone signed in can VIEW it)
function can(action, u = me(), target) {
  if (!u) return false;
  if (isNME(u)) return true;                                         // NMEs edit everything
  if (!isPledge(u)) return false;                                    // Exec / Brother / Alum: view only
  switch (action) {                                                  // Pledges
    case 'coffee':        return target === u.id;                    // own row
    case 'taskCheck':     return true;                               // tick weeks off
    case 'taskList':      return false;                              // list itself = NMEs only
    case 'projectUpdate': return S.teams.some(t => t.id === target && t.members.includes(u.id)); // own team
    case 'projectAdmin':  return false;
    case 'taskSignup':    return true;                               // sign up for a task in the current week
    case 'taskStatus':    return target === u.id;                    // own assignment: incomplete <-> turned in
    case 'directory':     return target === u.id;                    // own card
    case 'pyramid':       return false;
  }
  return false;
}
const canPast = (u = me()) => !!u && ['Exec', 'Brother', 'New Member Educator'].includes(u.role);
function permSummary(u) {
  const p = isPledge(u), n = isNME(u);
  return [
    ['Coffee Chat Logs', n ? 'Edit' : p ? 'Edit own row' : 'View'],
    ['Pledge Tasks', n ? 'Edit' : p ? 'Sign up, turn in' : 'View'],
    ['Pledge Projects', n ? 'Edit' : p ? 'Post updates' : canPast(u) ? 'Past projects' : 'View'],
    ['Pledge Directory', n ? 'Edit' : p ? 'Edit own card' : 'View'],
    ['Pledge Pyramid', n ? 'Edit' : 'View'],
  ];
}

/* ---------- Weekly coffee-chat reset: Sunday 8:00 PM Nashville time (done by the database) ---------- */
const CT = 'America/Chicago';
function nextReset() {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: CT, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
  const t = new Date(); t.setMinutes(0, 0, 0);
  for (let i = 0; i < 200; i++) {
    t.setTime(t.getTime() + 36e5);
    const parts = fmt.formatToParts(t);
    if (parts.find(p => p.type === 'weekday').value === 'Sun' && +parts.find(p => p.type === 'hour').value === 20) return new Date(t);
  }
  return t;
}
function countdown() {
  const ms = nextReset() - Date.now(); if (ms <= 0) return 'now';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
  return `${d}d ${h}h ${m}m`;
}
setInterval(() => { const el = document.getElementById('countdown'); if (el) el.textContent = countdown(); }, 30000);

/* ---------- UI helpers ---------- */
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function modal(html, onMount) {
  const root = document.getElementById('modalRoot');
  root.innerHTML = `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const bg = root.firstElementChild;
  bg.addEventListener('click', e => { if (e.target === bg) closeModal(); });
  onMount && onMount(bg.firstElementChild);
}
function closeModal() { document.getElementById('modalRoot').innerHTML = ''; if (typeof live !== 'undefined' && live.pending) setTimeout(liveNotify, 60); }
function confirmBox(title, body, okLabel, onOk, danger) {
  modal(`<h3>${title}</h3><p class="sub">${body}</p><div class="acts"><button class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s ${danger ? 'btn-s--danger' : ''}" data-ok>${okLabel}</button></div>`, m => {
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('[data-ok]').onclick = () => { closeModal(); onOk(); };
  });
}
const avatar = (u) => u.profile.photo ? `<img src="${u.profile.photo}" alt="">` : esc(initials(u.name));

/* ---------- Sign in / apply / new password ---------- */
function authAside() {
  return `<div><span class="ed-kicker">Member accounts</span>
    <h2 class="ed-h2" style="margin-top:14px;max-width:16ch">Brothers, pledges, and alumni sign in here.</h2>
    <ul class="auth-points">
      <li><span>Accounts are reviewed and approved by the executive board before they can sign in.</span></li>
    </ul></div>`;
}
function viewSignIn(query, notice) {
  document.title = 'Sign in | Kappa Theta Pi';
  const app = document.getElementById('pledgingApp');
  const note = notice ? `<div class="notice notice--ok">${esc(notice)}</div>`
    : query.get('pending') ? '<div class="notice">Your account is waiting for approval from the executive board.</div>'
    : query.get('locked') ? '<div class="notice">That page is for signed-in members only.</div>' : '';
  app.innerHTML = `<section class="auth"><div class="ed-wrap">${authAside()}
    <form class="auth-card" id="signinForm" novalidate>
      <h2>Sign in</h2><p class="sub">Use the email you applied with.</p>
      ${note}
      <div id="signinMsg"></div>
      <label class="fld"><span>Vanderbilt email</span><input type="email" name="email" autocomplete="username" required></label>
      <label class="fld"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
      <button class="ed-btn" type="submit">Sign in</button>
      <p class="auth-alt">No account yet? <a href="${PAGE.apply}">Apply for access →</a></p>
      <p class="auth-alt" style="margin-top:8px"><a href="#" id="forgot">Forgot your password?</a></p>
    </form></div></section>`;
  const msg = document.getElementById('signinMsg');
  document.getElementById('signinForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    const f = new FormData(e.target), email = String(f.get('email')).trim().toLowerCase(), password = String(f.get('password'));
    try {
      setSession(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, token: false }));
      const [p] = await db.get('profiles', 'select=status&' + idEq(auth.user_id));
      if (!p || p.status !== 'approved') {
        await signOut();
        msg.innerHTML = p && p.status === 'denied'
          ? '<div class="notice notice--err">This account request was not approved. Reach out to the executive board if that seems wrong.</div>'
          : '<div class="notice">Your account is waiting for approval from the executive board.</div>';
        btn.disabled = false; return;
      }
      location.href = safeNext(query.get('next'));
    } catch (err) {
      msg.innerHTML = `<div class="notice notice--err">${err.code === 'email_not_confirmed' ? 'Confirm your email first. Check your inbox for the link we sent.' : 'Email or password is incorrect.'}</div>`;
      btn.disabled = false;
    }
  };
  document.getElementById('forgot').onclick = (e) => {
    e.preventDefault();
    modal(`<h3>Reset your password</h3><p class="sub">We'll email you a link to set a new one.</p>
      <form id="resetForm"><label class="fld"><span>Vanderbilt email</span><input type="email" name="email" required></label>
      <div class="acts"><button type="button" class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s">Send link</button></div></form>`, m => {
      m.querySelector('[data-x]').onclick = closeModal;
      m.querySelector('#resetForm').onsubmit = async (ev) => {
        ev.preventDefault();
        const email = String(new FormData(ev.target).get('email')).trim();
        const back = location.origin + location.pathname;
        try { await call('/auth/v1/recover?redirect_to=' + encodeURIComponent(back), { method: 'POST', body: { email }, token: false }); } catch (err) { /* same message either way */ }
        closeModal(); toast('If that email has an account, a reset link is on its way.');
      };
    });
  };
}
function viewNewPassword() {
  document.title = 'Set a new password | Kappa Theta Pi';
  document.getElementById('pledgingApp').innerHTML = `<section class="auth"><div class="ed-wrap">${authAside()}
    <form class="auth-card" id="pwForm"><h2>Set a new password</h2><p class="sub">At least 8 characters.</p><div id="pwMsg"></div>
      <label class="fld"><span>New password</span><input type="password" name="pw" minlength="8" autocomplete="new-password" required></label>
      <button class="ed-btn" type="submit">Save password</button></form></div></section>`;
  document.getElementById('pwForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await call('/auth/v1/user', { method: 'PUT', body: { password: String(new FormData(e.target).get('pw')) } });
      await signOut();
      viewSignIn(new URLSearchParams(), 'Password updated. Sign in with your new password.');
    } catch (err) { document.getElementById('pwMsg').innerHTML = `<div class="notice notice--err">${esc(err.message)}</div>`; }
  };
}
function viewApply() {
  document.title = 'Apply for an account | Kappa Theta Pi';
  const app = document.getElementById('pledgingApp');
  app.innerHTML = `<section class="auth"><div class="ed-wrap">${authAside()}
    <form class="auth-card" id="applyForm">
      <h2>Apply for access</h2><p class="sub">The executive board approves every account.</p>
      <div id="applyMsg"></div>
      <label class="fld"><span>Full name</span><input name="name" maxlength="120" required></label>
      <label class="fld"><span>Vanderbilt email</span><input type="email" name="email" required></label>
      <label class="fld"><span>I am a…</span><select name="role"><option>Pledge</option><option>Brother</option><option>Alum</option></select></label>
      <label class="fld"><span>Password</span><input type="password" name="password" minlength="8" autocomplete="new-password" required></label>
      <button class="ed-btn" type="submit">Submit application</button>
      <p class="auth-alt">Already approved? <a href="${PAGE.signin}">Sign in →</a></p>
    </form></div></section>`;
  document.getElementById('applyForm').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); btn.disabled = true;
    const f = new FormData(e.target), name = String(f.get('name')).trim();
    const back = location.origin + location.pathname.replace(/apply(\.html)?$/, PAGE.signin);
    try {
      const d = await call('/auth/v1/signup?redirect_to=' + encodeURIComponent(back), { method: 'POST', token: false,
        body: { email: String(f.get('email')).trim(), password: String(f.get('password')), data: { full_name: name, requested_role: String(f.get('role')) } } });
      const needsConfirm = !d.access_token;
      if (d.access_token) { setSession(d); await signOut(); }   // approval comes first either way
      e.target.innerHTML = `<h2>Application sent</h2><div class="notice notice--ok" style="margin-top:16px">Thanks, ${esc(name)}. ${needsConfirm ? 'Check your email and click the link to confirm your address. ' : ''}The executive board will review your request. You'll be able to sign in once it's approved.</div><a class="ed-btn" href="./" style="text-align:center">Back to home</a>`;
    } catch (err) {
      document.getElementById('applyMsg').innerHTML = `<div class="notice notice--err">${/registered|exists/i.test(err.message) ? 'An account with that email already exists.' : err.code === 'email_address_not_authorized' || err.code === 'over_email_send_rate_limit' ? 'Sign-ups are paused for a moment. Please try again later or let the executive board know.' : esc(err.message)}</div>`;
      btn.disabled = false;
    }
  };
}

/* ---------- Live updates (Supabase Realtime) ----------
   The Pledge Tasks page listens for changes to tasks, sign-ups/statuses and the current week.
   When anyone changes them, every open copy of the page reloads that data within about a second.
   Realtime applies the same Row Level Security, so only approved members get the notices.
   If the live connection can't be made, the page checks for changes every 5 seconds instead. */
const live = { ws: null, state: 'off', ref: 0, hb: null, poll: null, debounce: null, pending: false, tries: 0, started: false, tables: [], onChange: null, tokenSent: '' };
function liveLabel() { return live.state === 'live' ? 'Live' : live.state === 'polling' ? 'Auto-refreshing' : 'Connecting…'; }
function liveShowState() { const el = document.getElementById('liveDot'); if (el) { el.className = 'live-dot is-' + live.state; el.textContent = liveLabel(); } }
function liveSend(msg) { if (live.ws && live.ws.readyState === 1) live.ws.send(JSON.stringify({ ...msg, ref: String(++live.ref) })); }
function liveNotify() { clearTimeout(live.debounce); live.debounce = setTimeout(() => { if (live.onChange) live.onChange(); }, 300); }
function livePoll() {
  live.state = 'polling'; liveShowState();
  if (!live.poll) live.poll = setInterval(() => { if (!document.hidden) liveNotify(); }, 5000);
}
async function liveStart(tables, onChange) {
  live.tables = tables; live.onChange = onChange;
  await freshToken();
  if (!auth) return;
  live.state = 'connecting'; liveShowState();
  let ws;
  try { ws = new WebSocket(SUPABASE_URL.replace(/^https:/, 'wss:') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(SUPABASE_KEY) + '&vsn=1.0.0'); }
  catch (e) { return livePoll(); }
  live.ws = ws;
  const joinRef = String(++live.ref), topic = 'realtime:pledge-tasks';
  const giveUp = setTimeout(() => { if (live.state !== 'live') { try { ws.close(); } catch (e) { /* already closed */ } } }, 8000);
  ws.onopen = () => {
    live.tokenSent = auth ? auth.access_token : '';
    ws.send(JSON.stringify({ topic, event: 'phx_join', ref: joinRef, join_ref: joinRef, payload: {
      config: { broadcast: { self: false }, presence: { key: '' }, postgres_changes: tables.map(t => ({ event: '*', schema: 'public', table: t })) },
      access_token: live.tokenSent } }));
    live.hb = setInterval(async () => {
      liveSend({ topic: 'phoenix', event: 'heartbeat', payload: {} });
      await freshToken();   // keep the live connection signed in when the hourly token renews
      if (auth && auth.access_token !== live.tokenSent) { live.tokenSent = auth.access_token; liveSend({ topic, event: 'access_token', payload: { access_token: live.tokenSent } }); }
    }, 25000);
  };
  ws.onmessage = (m) => {
    let msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
    if (msg.event === 'phx_reply' && msg.ref === joinRef) {
      clearTimeout(giveUp);
      if (msg.payload && msg.payload.status === 'ok') {
        live.state = 'live'; live.tries = 0;
        if (live.poll) { clearInterval(live.poll); live.poll = null; }
        liveShowState(); liveNotify();   // pick up anything that changed while connecting
      } else ws.close();
    } else if (msg.event === 'postgres_changes') liveNotify();
    else if (msg.event === 'phx_error' || msg.event === 'phx_close' || (msg.event === 'system' && msg.payload && msg.payload.status === 'error')) ws.close();
  };
  ws.onclose = () => {
    clearInterval(live.hb); clearTimeout(giveUp);
    if (live.ws !== ws) return;
    live.ws = null;
    livePoll();                                   // keep the page fresh meanwhile
    if (live.tries < 5) { live.tries += 1; setTimeout(() => { if (!live.ws) liveStart(live.tables, live.onChange); }, 5000 * live.tries); }
  };
}
// Don't redraw under someone who is typing or has a dialog open; catch up as soon as they finish
function busyEditing() {
  const a = document.activeElement, m = document.getElementById('modalRoot');
  return (m && m.innerHTML !== '') || Object.keys(timers).length > 0 || (!!a && !!a.closest && !!a.closest('#pledgingApp') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
document.addEventListener('focusout', () => setTimeout(() => { if (live.pending && !busyEditing()) liveNotify(); }, 60));
function taskSnapshot() {
  const m = new Map();
  S.tasks.forEach(t => Object.entries(t.assign).forEach(([w, list]) => list.forEach(a => m.set(`${t.id}|${w}|${a.pid}`, a.status))));
  return m;
}
async function liveRefreshTasks() {
  if (busyEditing()) { live.pending = true; return; }
  live.pending = false;
  const before = taskSnapshot();
  try { await loadTasks(); } catch (e) { return; }
  if (busyEditing()) { live.pending = true; return; }
  const y = window.scrollY; render(); window.scrollTo(0, y);
  // briefly highlight names that were just added or changed colour
  document.querySelectorAll('#pledgingApp [data-cycle]').forEach(b => {
    const chip = b.closest('.tchip'), status = (chip.className.match(/tchip--(red|yellow|green)/) || [])[1];
    if (before.get(b.dataset.cycle) !== status) chip.classList.add('is-changed');
  });
}

/* ---------- Pledging shell (left sidebar + content) ---------- */
function shell(key, inner) {
  const u = me(), sec = SECTIONS.find(s => s.key === key);
  document.title = `${sec.title} | Pledging | Kappa Theta Pi`;
  return `
  <section class="pl-head"><div class="ed-wrap">
    <span class="ed-kicker">Pledging · ${esc(className())} pledge class</span>
    <h2 class="ed-h2">${sec.title}</h2>
  </div></section>
  <section class="pl-body"><div class="ed-wrap"><div class="pl-grid">
    <aside class="pl-side">
      <span class="ed-kicker">Pledging</span>
      <nav>${SECTIONS.map(s => `<a href="${PAGE[s.key]}" class="${s.key === key ? 'is-current' : ''}${s.parent ? ' is-sub' : ''}">${s.parent ? '<span aria-hidden="true">↳</span>' : ''}${s.title}</a>`).join('')}</nav>
      <div class="pl-perm"><span class="ed-kicker">Your access · ${esc(u.role)}</span>
        <ul>${permSummary(u).map(([t, a]) => `<li><span>${t}</span><span class="${a === 'View' ? 'n' : 'y'}">${a}</span></li>`).join('')}</ul>
        ${isExec(u) ? `<a class="ed-link" href="${PAGE.accounts}" style="margin-top:14px">Manage accounts →</a>` : ''}
      </div>
    </aside>
    <div class="pl-main">${inner}</div>
  </div></div></section>`;
}
function viewPledging(key, query) {
  const app = document.getElementById('pledgingApp');
  const views = { coffee: secCoffee, tasks: secTasks, projects: secProjects, directory: secDirectory, flashcards: secFlashcards, pyramid: secPyramid };
  app.innerHTML = shell(key, views[key].html());
  views[key].bind(app);
  if (key === 'tasks' && !live.started) { live.started = true; liveStart(['task_assignments', 'tasks', 'settings'], liveRefreshTasks); }
  if (key === 'directory' && query.get('edit') === 'me' && isPledge(me())) { history.replaceState(null, '', PAGE.directory); editProfile(me().id); }
}

/* 01 — Coffee chat logs */
const COFFEE_COLS = ['PC Coffee Chat 1', 'PC Coffee Chat 2', 'Brother Coffee Chat 1', 'Brother Coffee Chat 2'];
const secCoffee = {
  html() {
    const u = me(), ps = pledgesList();
    const done = ps.reduce((n, p) => n + (S.coffee[p.id] || []).filter(Boolean).length, 0);
    return `
    <div class="pl-sec-head"><div><h3>This week's coffee chats</h3><p>Log each week who you met with. Try to have this filled out by 3 p.m. each Sunday throughout the pledging process.</p></div></div>
    <div class="reset-box"><div><div class="lbl">Next reset</div><div class="big">${nextReset().toLocaleString([], { timeZone: CT, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} CT</div></div>
      <div><div class="lbl">Time left</div><div class="big" id="countdown">${countdown()}</div></div>
      <div><div class="lbl">Logged this week</div><div class="big">${done} / ${ps.length * 4}</div></div></div>
    <div class="sheet-wrap"><table class="sheet"><thead><tr><th>Pledge</th>${COFFEE_COLS.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>
    ${ps.map(p => { const row = S.coffee[p.id] || ['', '', '', '']; const ed = can('coffee', u, p.id);
      return `<tr class="${u.id === p.id ? 'is-mine' : ''}"><th>${esc(p.name)}</th>${row.map((v, i) => `<td><input type="text" data-p="${p.id}" data-i="${i}" value="${esc(v)}" placeholder="${ed ? 'Who · when' : ''}" ${ed ? '' : 'disabled'}></td>`).join('')}</tr>`; }).join('')}
    </tbody></table></div>
    <div class="sheet-foot"><span>${isPledge(u) ? 'You can fill in your own row (highlighted).' : isNME(u) ? 'As a New Member Educator you can edit every row.' : 'View only for your role.'}</span><span>Changes save automatically.</span></div>`;
  },
  bind(app) {
    app.querySelectorAll('.sheet input[data-p]').forEach(inp => inp.addEventListener('input', () => {
      const pid = inp.dataset.p; if (!can('coffee', me(), pid)) return;
      const row = (S.coffee[pid] ||= ['', '', '', '']); row[+inp.dataset.i] = inp.value;
      later('coffee' + pid, () => db.insert('coffee_logs', { pledge_id: pid, c1: row[0], c2: row[1], c3: row[2], c4: row[3], updated_at: new Date().toISOString() }, true));
    }));
  }
};

/* 02 — Pledge tasks */
const STATUS = { red: 'Incomplete', yellow: 'Turned in', green: 'Completed' };
const secTasks = {
  html() {
    const u = me(), nme = isNME(u), ps = pledgesList();
    const weeks = Array.from({ length: 10 }, (_, i) => i + 1);
    const nameOf = id => (ps.find(x => x.id === id) || {}).name;
    const signedUp = isPledge(u) && S.tasks.some(t => (t.assign[S.taskWeek] || []).some(a => a.pid === u.id));
    const mine = isPledge(u) ? S.tasks.flatMap(t => Object.entries(t.assign).flatMap(([w, list]) => list.filter(a => a.pid === u.id).map(a => ({ t, w: +w, a })))) : [];
    return `
    <div class="pl-sec-head"><div><h3>Pledge Tasks</h3><p>Complete your weekly task by 3 p.m. Sunday, or be ready to perform in Chapter.</p></div>
      <div class="tools"><span class="live-dot is-${live.state}" id="liveDot" role="status">${liveLabel()}</span>${nme ? `<label class="wk-pick">Current week <select id="taskWeek">${weeks.map(w => `<option ${w === S.taskWeek ? 'selected' : ''}>${w}</option>`).join('')}</select></label><button class="btn-s" id="addTask">+ Add task</button>` : `<span class="chip chip--dark">Current week: ${S.taskWeek}</span>`}</div></div>
    <div class="legend"><span class="tchip tchip--red">Incomplete</span><span class="tchip tchip--yellow">Turned in</span><span class="tchip tchip--green">Completed</span>
      <span class="legend-note">${nme ? 'Click a name to change its status. Use + to assign a pledge.' : isPledge(u) ? (signedUp ? 'Click your name to mark it turned in (or undo). Only NMEs can mark it completed.' : `Pick a task in the Week ${S.taskWeek} column to sign up.`) : 'View only for your role.'}</span></div>
    ${mine.length ? `<div class="my-tasks"><span class="ed-kicker">Your assignments</span>${mine.sort((x, y) => x.w - y.w).map(m => `<span class="my-task"><b>Wk ${m.w}</b>${esc(m.t.name)} <span class="tchip tchip--${m.a.status}">${STATUS[m.a.status]}</span></span>`).join('')}</div>` : ''}
    <div class="sheet-wrap"><table class="sheet tasks-sheet"><thead><tr><th>Task</th><th>Description</th>${weeks.map(w => `<th class="${w === S.taskWeek ? 'is-now' : ''}">Week ${w}${w === S.taskWeek ? ' · now' : ''}</th>`).join('')}${nme ? '<th></th>' : ''}</tr></thead><tbody>
    ${S.tasks.map(t => `<tr>
      <th>${nme ? `<input type="text" class="pl-input" style="border:0;padding:0;background:transparent;font-weight:600" data-t="${t.id}" data-f="name" value="${esc(t.name)}">` : esc(t.name)}</th>
      <td style="min-width:240px">${nme ? `<textarea rows="3" data-t="${t.id}" data-f="desc">${esc(t.desc)}</textarea>` : `<div style="padding:10px 12px;font-size:0.86rem;color:#2d3748">${esc(t.desc)}</div>`}</td>
      ${weeks.map(w => { const list = (t.assign[w] || []).filter(a => nameOf(a.pid));
        return `<td class="tcell ${w === S.taskWeek ? 'is-now' : ''}">${list.map(a => { const clickable = nme || (can('taskStatus', u, a.pid) && a.status !== 'green');
          return `<span class="tchip tchip--${a.status} ${a.pid === u.id ? 'is-mine' : ''}"><button ${clickable ? '' : 'disabled'} data-cycle="${t.id}|${w}|${a.pid}" title="${STATUS[a.status]}${clickable ? ' — click to change' : ''}">${esc(nameOf(a.pid))}</button>${nme || (a.pid === u.id && w === S.taskWeek && a.status === 'red') ? `<button class="tx" data-unassign="${t.id}|${w}|${a.pid}" title="Remove">×</button>` : ''}</span>`; }).join('')}
          ${nme ? `<button class="tadd" data-assign="${t.id}|${w}" title="Assign a pledge">+</button>` : (isPledge(u) && w === S.taskWeek && !signedUp) ? `<button class="tsign" data-signup="${t.id}">Sign up</button>` : ''}</td>`; }).join('')}
      ${nme ? `<td class="chk"><button class="btn-x" data-del="${t.id}" title="Delete task">✕</button></td>` : ''}
    </tr>`).join('')}
    </tbody></table></div>
    <div class="sheet-foot"><span>${S.tasks.length} tasks</span><span>Changes save automatically.</span></div>`;
  },
  bind(app) {
    const find = (tid, w, pid) => (S.tasks.find(x => x.id === tid).assign[w] || []).find(a => a.pid === pid);
    app.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => {
      if (!isNME(me())) return;
      const col = el.dataset.f === 'desc' ? 'description' : 'name';
      later('task' + el.dataset.t + col, () => db.update('tasks', idEq(el.dataset.t), { [col]: el.value }));
    }));
    app.querySelectorAll('[data-cycle]').forEach(b => b.onclick = () => {
      const [tid, w, pid] = b.dataset.cycle.split('|'), a = find(tid, w, pid), u = me();
      if (isNME(u)) act(() => db.update('task_assignments', idEq(a.id), { status: { red: 'yellow', yellow: 'green', green: 'red' }[a.status] }));
      else if (can('taskStatus', u, pid) && a.status !== 'green') act(() => db.rpc('task_set_status', { p_id: a.id, p_status: a.status === 'red' ? 'yellow' : 'red' }));
    });
    const wk = app.querySelector('#taskWeek'); if (wk) wk.onchange = () => act(() => db.update('settings', 'id=eq.1', { task_week: +wk.value }), `Current week set to ${wk.value}`);
    app.querySelectorAll('[data-signup]').forEach(b => b.onclick = () => act(() => db.rpc('task_signup', { p_task: b.dataset.signup }), 'Signed up for this week'));
    app.querySelectorAll('[data-unassign]').forEach(b => b.onclick = () => {
      const [tid, w, pid] = b.dataset.unassign.split('|'), a = find(tid, w, pid);
      act(() => isNME(me()) ? db.remove('task_assignments', idEq(a.id)) : db.rpc('task_drop', { p_id: a.id }));
    });
    app.querySelectorAll('[data-assign]').forEach(b => b.onclick = () => {
      const [tid, w] = b.dataset.assign.split('|'), t = S.tasks.find(x => x.id === tid), taken = (t.assign[w] || []).map(a => a.pid);
      const opts = pledgesList().filter(p => !taken.includes(p.id));
      modal(`<h3>Assign to “${esc(t.name)}”</h3><p class="sub">Week ${w}. The pledge starts as Incomplete (red).</p>
        <label class="fld"><span>Pledge</span><select id="asg">${opts.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
        <div class="acts"><button class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s" data-ok ${opts.length ? '' : 'disabled'}>Assign</button></div>`, m => {
        m.querySelector('[data-x]').onclick = closeModal;
        m.querySelector('[data-ok]').onclick = () => { const pid = m.querySelector('#asg').value; closeModal(); act(() => db.insert('task_assignments', { task_id: tid, week: +w, pledge_id: pid, status: 'red' })); };
      });
    });
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmBox('Delete task?', 'This removes the task and all its weekly assignments.', 'Delete', () => act(() => db.remove('tasks', idEq(b.dataset.del))), true));
    const add = app.querySelector('#addTask'); if (add) add.onclick = () => act(() => db.insert('tasks', { name: 'New task', description: '', sort: Math.max(0, ...S.tasks.map(t => t.sort || 0)) + 1 }));
  }
};

/* 03 — Pledge projects */
const secProjects = {
  html() {
    const u = me(), admin = isNME(u), ps = pledgesList(), past = canPast(u);
    const nameOf = id => (S.users.find(x => x.id === id) || {}).name || 'Unknown';
    return `
    <div class="pl-sec-head"><div><h3>Pledge Projects</h3></div></div>
    <div class="teams">${S.teams.map(t => { const canPost = can('projectUpdate', u, t.id); const members = t.members.filter(id => ps.some(p => p.id === id));
      return `<article class="team">
        <div class="team-top"><span class="ed-kicker">Team</span>
          <h4>${admin ? `<input data-team="${t.id}" value="${esc(t.name)}" aria-label="Team name">` : esc(t.name)}</h4>
          <div class="members">${members.length ? members.map(id => `<span class="member">${esc(nameOf(id))}</span>`).join('') : '<span class="member member--empty">No pledges assigned</span>'}</div></div>
        <div class="updates">${t.updates.length ? t.updates.slice().reverse().map(up => `<div class="upd"><span class="when">${esc(up.date)} · ${esc(up.author)}</span>${esc(up.text)}${admin ? ` <button class="btn-x" data-delupd="${t.id}|${up.id}" title="Delete">✕</button>` : ''}</div>`).join('') : '<div class="upd-empty">No progress updates yet.</div>'}</div>
        ${canPost ? `<form class="upd-form" data-post="${t.id}"><input placeholder="Post a progress update…" required><button class="btn-s" type="submit">Post</button></form>` : ''}
      </article>`; }).join('')}</div>

    ${admin ? `<div class="assign"><div class="pl-sec-head" style="margin-top:40px"><div><h3>Team assignments</h3><p>Assign each pledge to one team.</p></div></div>
      <div class="sheet-wrap"><table class="sheet"><thead><tr><th>Pledge</th><th>Team</th></tr></thead><tbody>
      ${ps.map(p => { const cur = S.teams.find(t => t.members.includes(p.id)); return `<tr><th>${esc(p.name)}</th><td style="padding:6px 10px"><select data-assign="${p.id}"><option value="">Unassigned</option>${S.teams.map(t => `<option value="${t.id}" ${cur && cur.id === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></td></tr>`; }).join('')}
      </tbody></table></div></div>` : ''}

    <div class="pl-sec-head" style="margin-top:48px"><div><h3>Previous pledge projects</h3>${past ? '<p>Brothers, Exec, and NMEs can add their old team\'s project under their semester.</p>' : ''}</div>
      <div class="tools">${past ? '<button class="btn-s btn-s--ghost" id="addTerm">+ Add semester</button>' : ''}</div></div>
    ${S.past.map(term => `<section class="past-term">
      <div class="past-term-head"><h4>${esc(term.term)}</h4>${past ? `<div style="display:flex;gap:8px"><button class="btn-s btn-s--ghost" data-addteam="${term.id}">+ Add team</button><button class="btn-x" data-delterm="${term.id}" title="Remove semester">✕</button></div>` : ''}</div>
      <div class="past">${term.teams.length ? term.teams.map(tm => `<div class="past-card filled"><div><span class="ed-kicker">Team</span><h5>${esc(tm.title || 'Untitled team')}</h5>${tm.members ? `<p style="margin-bottom:6px"><strong>${esc(tm.members)}</strong></p>` : ''}<p>${tm.desc ? esc(tm.desc) : 'No summary yet.'}</p></div>
        ${past ? `<div style="display:flex;gap:8px;margin-top:12px"><button class="btn-s btn-s--ghost" data-editteam="${term.id}|${tm.id}">Edit</button><button class="btn-x" data-delteam="${term.id}|${tm.id}" title="Remove">✕</button></div>` : ''}</div>`).join('')
        : `<div class="past-card"><div><h5>No teams added yet</h5><p>Projects from this semester will show up here.</p></div></div>`}</div>
    </section>`).join('')}`;
  },
  bind(app) {
    app.querySelectorAll('[data-team]').forEach(inp => inp.addEventListener('input', () => later('team' + inp.dataset.team, () => db.update('teams', idEq(inp.dataset.team), { name: inp.value.trim() || 'Untitled team' }))));
    app.querySelectorAll('[data-post]').forEach(f => f.onsubmit = (e) => {
      e.preventDefault(); const tid = f.dataset.post, u = me(); if (!can('projectUpdate', u, tid)) return;
      const text = f.querySelector('input').value.trim(); if (!text) return;
      act(() => db.insert('team_updates', { team_id: tid, author_id: u.id, author_name: u.name, body: text.slice(0, 2000) }), 'Update posted');
    });
    app.querySelectorAll('[data-delupd]').forEach(b => b.onclick = () => { const id = b.dataset.delupd.split('|')[1]; act(() => db.remove('team_updates', idEq(id))); });
    app.querySelectorAll('[data-assign]').forEach(sel => sel.onchange = () => {
      const pid = sel.dataset.assign;
      act(() => sel.value ? db.insert('team_members', { pledge_id: pid, team_id: sel.value }, true) : db.remove('team_members', 'pledge_id=eq.' + encodeURIComponent(pid)));
    });
    const addTerm = app.querySelector('#addTerm'); if (addTerm) addTerm.onclick = () => editTerm();
    app.querySelectorAll('[data-addteam]').forEach(b => b.onclick = () => editPastTeam(b.dataset.addteam));
    app.querySelectorAll('[data-editteam]').forEach(b => { const [tid, id] = b.dataset.editteam.split('|'); b.onclick = () => editPastTeam(tid, id); });
    app.querySelectorAll('[data-delteam]').forEach(b => b.onclick = () => { const id = b.dataset.delteam.split('|')[1]; confirmBox('Remove this team?', 'It will be removed from this semester.', 'Remove', () => act(() => db.remove('past_teams', idEq(id))), true); });
    app.querySelectorAll('[data-delterm]').forEach(b => b.onclick = () => confirmBox('Remove this semester?', 'The semester and all of its teams will be removed.', 'Remove', () => act(() => db.remove('past_terms', idEq(b.dataset.delterm))), true));
  }
};
function editTerm() {
  if (!canPast()) return;
  modal(`<h3>Add semester</h3><p class="sub">You can add teams to it after.</p><form id="termForm"><label class="fld"><span>Semester</span><input name="term" placeholder="Spring 2025" required></label>
    <div class="acts"><button type="button" class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s">Add</button></div></form>`, m => {
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('#termForm').onsubmit = (e) => { e.preventDefault(); const term = String(new FormData(e.target).get('term')).trim(); closeModal(); act(() => db.insert('past_terms', { term, sort: Math.max(0, ...S.past.map(p => p.sort || 0)) + 1 })); };
  });
}
function editPastTeam(termId, id) {
  if (!canPast()) return;
  const term = S.past.find(x => x.id === termId), tm = id ? term.teams.find(x => x.id === id) : { title: '', members: '', desc: '' };
  modal(`<h3>${id ? 'Edit' : 'Add'} team · ${esc(term.term)}</h3><p class="sub">Shows under Previous pledge projects.</p>
    <form id="ptForm"><label class="fld"><span>Team / project name</span><input name="title" value="${esc(tm.title)}" required></label>
    <label class="fld"><span>Team members</span><input name="members" value="${esc(tm.members)}" placeholder="Names, separated by commas"></label>
    <label class="fld"><span>What you built</span><textarea name="desc" rows="4">${esc(tm.desc)}</textarea></label>
    <div class="acts"><button type="button" class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s">Save</button></div></form>`, m => {
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('#ptForm').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target);
      const v = { title: String(f.get('title')), members: String(f.get('members')), description: String(f.get('desc')) };
      closeModal(); act(() => id ? db.update('past_teams', idEq(id), v) : db.insert('past_teams', { term_id: termId, ...v }), 'Saved'); };
  });
}

/* 04 — Pledge directory */
const secDirectory = {
  html() {
    const u = me(), ps = pledgesList();
    const field = (label, v) => `<dt>${label}</dt><dd class="${v ? '' : 'missing'}">${v ? esc(v) : 'Not added'}</dd>`;
    return `
    <div class="pl-sec-head"><div><h3>Meet the ${esc(className())} Pledge Class</h3></div>
      <div class="tools"><a class="btn-s btn-s--ghost" href="${PAGE.flashcards}">Know Your PC flashcards →</a>${isPledge(u) ? `<button class="btn-s" data-edit="${u.id}">Edit my card</button>` : ''}</div></div>
    <div class="dir">${ps.map(p => `<article class="person ${p.id === u.id ? 'is-mine' : ''}">
      <div class="photo">${p.profile.photo ? `<img src="${p.profile.photo}" alt="${esc(p.name)}">` : `${esc(initials(p.name))}<span class="no-photo">No photo yet</span>`}</div>
      <div class="info"><h4>${esc(p.name)}</h4><dl>
        ${field('Email', p.email)}${field('Phone', p.profile.phone)}${field('Hometown', p.profile.hometown)}${field('Major(s)', p.profile.majors)}${field('Minor(s)', p.profile.minors)}
      </dl>${can('directory', u, p.id) ? `<button class="btn-s btn-s--ghost" data-edit="${p.id}">${p.id === u.id ? 'Edit my card' : 'Edit'}</button>` : ''}</div>
    </article>`).join('') || '<p>No pledges yet.</p>'}</div>`;
  },
  bind(app) { app.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editProfile(b.dataset.edit)); }
};
function editProfile(id) {
  const p = S.users.find(x => x.id === id); if (!can('directory', me(), id)) return;
  let photo = p.profile.photo;
  modal(`<h3>${p.id === me().id ? 'Your directory card' : 'Edit ' + esc(p.name)}</h3><p class="sub">Visible to signed-in members only.</p>
    <form id="profForm">
      <div class="photo-pick"><div class="prev" id="prev">${photo ? `<img src="${photo}" alt="">` : esc(initials(p.name))}</div>
        <label class="btn-s btn-s--ghost" style="cursor:pointer">Upload photo<input type="file" accept="image/*" id="photoIn" hidden></label></div>
      <label class="fld"><span>Full name</span><input name="name" value="${esc(p.name)}" required></label>
      <div class="row2"><label class="fld"><span>Email</span><input name="email" type="email" value="${esc(p.email)}" required></label>
      <label class="fld"><span>Phone</span><input name="phone" value="${esc(p.profile.phone)}"></label></div>
      <label class="fld"><span>Hometown</span><input name="hometown" value="${esc(p.profile.hometown)}"></label>
      <div class="row2"><label class="fld"><span>Major(s)</span><input name="majors" value="${esc(p.profile.majors)}"></label>
      <label class="fld"><span>Minor(s)</span><input name="minors" value="${esc(p.profile.minors)}"></label></div>
      <div class="acts"><button type="button" class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s">Save card</button></div>
    </form>`, m => {
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('#photoIn').onchange = (e) => {
      const file = e.target.files[0]; if (!file) return;
      const img = new Image(), r = new FileReader();
      r.onload = () => { img.onload = () => { // shrink to 400px so it stays light
        const c = document.createElement('canvas'), s = Math.min(1, 400 / Math.max(img.width, img.height)); c.width = img.width * s; c.height = img.height * s;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); photo = c.toDataURL('image/jpeg', 0.82);
        m.querySelector('#prev').innerHTML = `<img src="${photo}" alt="">`; }; img.src = r.result; };
      r.readAsDataURL(file);
    };
    m.querySelector('#profForm').onsubmit = (e) => { e.preventDefault(); const f = new FormData(e.target);
      const patch = { full_name: String(f.get('name')).trim(), email: String(f.get('email')).trim(), phone: String(f.get('phone')), hometown: String(f.get('hometown')),
                      majors: String(f.get('majors')), minors: String(f.get('minors')), photo_url: photo || '' };
      closeModal(); history.replaceState(null, '', PAGE.directory); act(() => db.update('profiles', idEq(id), patch), 'Card saved'); };
  });
}

/* 04b — Know Your PC Study Tool: flashcards built from the Pledge Directory */
const fc = { order: [], i: 0, flipped: false, front: 'name' };
function fcDeck() {
  const ps = pledgesList();
  const ids = ps.map(p => p.id);
  // keep the current order if the class hasn't changed; otherwise start in directory order
  if (fc.order.length !== ids.length || !fc.order.every(id => ids.includes(id))) { fc.order = ids; fc.i = 0; fc.flipped = false; }
  return fc.order.map(id => ps.find(p => p.id === id));
}
function fcFaces(p) {
  const name = `<span class="fc-label">Name</span><span class="fc-name">${esc(p.name)}</span>`;
  const info = (label, v) => `<div class="fc-row"><span class="fc-label">${label}</span><span class="fc-val${v ? '' : ' fc-missing'}">${v ? esc(v) : 'Not added yet'}</span></div>`;
  const details = `${info('Major(s)', p.profile.majors)}${info('Hometown', p.profile.hometown)}`;
  return fc.front === 'name' ? [name, details] : [details, name];
}
const secFlashcards = {
  html() {
    const deck = fcDeck();
    if (!deck.length) return `<div class="pl-sec-head"><div><h3>Know Your PC</h3><p>Cards appear here once pledges are in the directory.</p></div></div>`;
    const p = deck[fc.i], [front, back] = fcFaces(p);
    return `
    <div class="pl-sec-head"><div><h3>Know Your PC</h3><p>Flashcards made from the Pledge Directory. Click the card (or press space) to flip it. Use the arrow keys to move through the deck.</p></div>
      <div class="tools"><div class="fc-mode" role="group" aria-label="Show first">
        <button type="button" data-front="name" class="${fc.front === 'name' ? 'is-on' : ''}">Name first</button>
        <button type="button" data-front="details" class="${fc.front === 'details' ? 'is-on' : ''}">Major &amp; hometown first</button>
      </div></div></div>
    <div class="fc-stage">
      <button type="button" class="fc-card${fc.flipped ? ' is-flipped' : ''}" id="fcCard" aria-label="Flashcard ${fc.i + 1} of ${deck.length}. Click to flip.">
        <span class="fc-inner"><span class="fc-face fc-front">${front}</span><span class="fc-face fc-back">${back}</span></span>
      </button>
      <div class="fc-controls">
        <button type="button" class="btn-s btn-s--ghost" id="fcPrev" ${fc.i === 0 ? 'disabled' : ''}>← Previous</button>
        <span class="fc-count">${fc.i + 1} / ${deck.length}</span>
        <button type="button" class="btn-s btn-s--ghost" id="fcNext" ${fc.i === deck.length - 1 ? 'disabled' : ''}>Next →</button>
      </div>
      <div class="fc-controls fc-controls--small">
        <button type="button" class="btn-s btn-s--ghost" id="fcFlip">Flip</button>
        <button type="button" class="btn-s btn-s--ghost" id="fcShuffle">Shuffle</button>
        <button type="button" class="btn-s btn-s--ghost" id="fcRestart">Start over</button>
      </div>
    </div>`;
  },
  bind(app) {
    const card = app.querySelector('#fcCard'); if (!card) return;
    const redraw = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
    const flip = () => { fc.flipped = !fc.flipped; card.classList.toggle('is-flipped', fc.flipped); };
    const go = (d) => { const n = fc.i + d; if (n < 0 || n >= fc.order.length) return; fc.i = n; fc.flipped = false; redraw(); };
    card.onclick = flip;
    app.querySelector('#fcFlip').onclick = flip;
    app.querySelector('#fcPrev').onclick = () => go(-1);
    app.querySelector('#fcNext').onclick = () => go(1);
    app.querySelector('#fcShuffle').onclick = () => {
      const a = fc.order.slice();
      for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
      fc.order = a; fc.i = 0; fc.flipped = false; redraw(); toast('Deck shuffled');
    };
    app.querySelector('#fcRestart').onclick = () => { fc.order = pledgesList().map(p => p.id); fc.i = 0; fc.flipped = false; redraw(); };
    app.querySelectorAll('[data-front]').forEach(b => b.onclick = () => { fc.front = b.dataset.front; fc.flipped = false; redraw(); });
    if (!secFlashcards.keys) {
      secFlashcards.keys = true;
      document.addEventListener('keydown', (e) => {
        if (PAGE_KEY !== 'flashcards' || document.getElementById('modalRoot').innerHTML || /input|textarea|select/i.test((e.target.tagName || ''))) return;
        if (e.target.closest && e.target.closest('.kchat')) return;
        if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
        else if (e.key === ' ' || e.key === 'Enter') { if (e.target.id === 'fcCard') return; e.preventDefault(); const c = document.getElementById('fcCard'); if (c) { fc.flipped = !fc.flipped; c.classList.toggle('is-flipped', fc.flipped); } }
      });
    }
  }
};

/* 05 — Pledge pyramid */
const TIERS = [['green', 'Green'], ['yellow', 'Yellow'], ['red', 'Red']];
const secPyramid = {
  html() {
    const u = me(), edit = isNME(u), w = S.pyrWeek, ps = pledgesList(), ranks = S.pyramid[w] || {};
    const inTier = t => ps.filter(p => ranks[p.id] === t);
    const unr = ps.filter(p => !ranks[p.id]);
    return `
    <div class="pl-sec-head"><div><h3>Week ${w} standings</h3><p>Each week the New Member Educators place every pledge in a tier: green, yellow, or red.</p></div></div>
    <div class="weeks">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<button data-week="${n}" class="${n === w ? 'is-current' : ''} ${S.pyramid[n] && Object.keys(S.pyramid[n]).length ? 'has-data' : ''}">Week ${n}</button>`).join('')}</div>
    <div class="pyr">${TIERS.map(([t, label]) => `<div class="tier tier--${t}"><div class="tier-label">${label} · ${inTier(t).length}</div>${inTier(t).map(p => `<span class="p">${esc(p.name)}</span>`).join('') || '<span class="none">No one this week</span>'}</div>`).join('')}</div>
    ${unr.length ? `<p class="unranked"><strong>Not ranked for week ${w}:</strong> ${unr.map(p => esc(p.name)).join(', ')}</p>` : ''}
    ${edit ? `<div class="pl-sec-head" style="margin-top:40px"><div><h3>Rank week ${w}</h3><p>Pick a tier for each pledge. The pyramid updates as you go.</p></div>
        <div class="tools"><button class="btn-s btn-s--ghost" id="copyPrev" ${w === 1 ? 'disabled' : ''}>Copy week ${w - 1 || 1}</button></div></div>
      <div class="sheet-wrap"><table class="sheet rank-table"><thead><tr><th>Pledge</th><th style="text-align:center">Green</th><th style="text-align:center">Yellow</th><th style="text-align:center">Red</th></tr></thead><tbody>
      ${ps.map(p => `<tr><th>${esc(p.name)}</th>${TIERS.map(([t], i) => `<td class="r chk"><input type="radio" class="${['g', 'yl', 'rd'][i]}" name="r_${p.id}" value="${t}" data-p="${p.id}" ${ranks[p.id] === t ? 'checked' : ''} aria-label="${esc(p.name)} ${t}"></td>`).join('')}</tr>`).join('')}
      </tbody></table></div>` : ''}`;
  },
  bind(app) {
    app.querySelectorAll('[data-week]').forEach(b => b.onclick = () => { S.pyrWeek = +b.dataset.week; try { sessionStorage.setItem('ktpPyrWeek', S.pyrWeek); } catch (e) { /* ignore */ } render(); });
    app.querySelectorAll('.rank-table input').forEach(r => r.onchange = () => { if (!isNME(me())) return; act(() => db.insert('pyramid_ranks', { week: S.pyrWeek, pledge_id: r.dataset.p, tier: r.value }, true)); });
    const cp = app.querySelector('#copyPrev'); if (cp) cp.onclick = () => {
      const prev = S.pyramid[S.pyrWeek - 1] || {}, rows = Object.entries(prev).map(([pid, tier]) => ({ week: S.pyrWeek, pledge_id: pid, tier }));
      if (rows.length) act(() => db.insert('pyramid_ranks', rows, true), `Copied week ${S.pyrWeek - 1}`);
    };
  }
};

/* ---------- Exec: accounts, roles, resign, initiation ---------- */
function viewAccounts() {
  document.title = 'Manage accounts | Kappa Theta Pi';
  const u = me(), pending = S.users.filter(x => x.status === 'pending'), active = S.users.filter(x => x.status === 'approved');
  const roleSel = (x, attr) => `<select class="role-sel" ${attr}>${ROLES.map(r => `<option ${x.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select>`;
  const app = document.getElementById('pledgingApp');
  app.innerHTML = `
  <section class="pl-head"><div class="ed-wrap"><span class="ed-kicker">Executive board</span><h2 class="ed-h2">Manage accounts</h2>
    <p>Approve new accounts, set roles, and run initiation. Exec members can view the Pledging section but don't edit it.</p>
</div></section>
  <section class="pl-body"><div class="ed-wrap">
    <div class="adm-block"><div class="pl-sec-head"><div><h3>Pending applications</h3><p>Choose a role, then approve. Nobody can sign in until they're approved.</p></div></div>
      <div class="sheet-wrap"><table class="sheet"><thead><tr><th>Name</th><th>Email</th><th>Asked to join as</th><th>Approve as</th><th></th></tr></thead><tbody>
      ${pending.length ? pending.map(x => `<tr><th>${esc(x.name)} <span class="status status--pending">Pending</span></th><td class="cell-ro">${esc(x.email)}</td><td class="cell-ro">${esc(x.role)}</td><td style="padding:6px 10px">${roleSel(x, `data-prole="${x.id}"`)}</td>
        <td style="padding:6px 10px;white-space:nowrap"><button class="btn-s" data-approve="${x.id}">Approve</button> <button class="btn-s btn-s--ghost" data-deny="${x.id}">Deny</button></td></tr>`).join('') : '<tr><td colspan="5" class="cell-ro" style="padding:18px">No pending applications.</td></tr>'}
      </tbody></table></div></div>

    <div class="adm-block"><div class="pl-sec-head"><div><h3>Members &amp; roles</h3><p>Change anyone's role. Roles: Exec, New Member Educator, Brother, Alum, Pledge.</p></div></div>
      <div class="sheet-wrap"><table class="sheet"><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead><tbody>
      ${active.map(x => `<tr class="${x.id === u.id ? 'is-mine' : ''}"><th>${esc(x.name)}${x.id === u.id ? ' (you)' : ''}</th><td class="cell-ro">${esc(x.email)}</td>
        <td style="padding:6px 10px">${x.id === u.id ? '<span class="cell-ro">Exec · use “Resign” below</span>' : roleSel(x, `data-role="${x.id}"`)}</td></tr>`).join('')}
      </tbody></table></div></div>

    <div class="adm-block"><div class="pl-sec-head"><div><h3>Chapter actions</h3></div></div>
      <div class="danger-zone">
        <div><div><h4>Initiate the ${esc(className())} pledge class</h4><p>Every Pledge account becomes a Brother. The Pledging section resets: coffee chats, task checkmarks, team rosters and updates, and the pyramid are cleared. This class's projects are saved to Previous pledge projects. The task list stays.</p></div>
          <button class="btn-s btn-s--danger" id="initiate" ${pledgesList().length ? '' : 'disabled'}>Initiate ${pledgesList().length} pledges</button></div>
        <div><div><h4>Resign from Exec</h4><p>Your role changes to Brother and you lose access to this page.${S.users.filter(x => x.role === 'Exec' && x.status === 'approved').length === 1 ? ' <strong>You are the only Exec</strong> — make someone else Exec first or nobody will be able to approve accounts.' : ''}</p></div>
          <button class="btn-s btn-s--ghost" id="resign">Resign</button></div>
      </div></div>
  </div></section>`;

  app.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => { const x = S.users.find(y => y.id === b.dataset.approve), role = app.querySelector(`[data-prole="${x.id}"]`).value; act(() => db.rpc('approve_member', { p_id: x.id, p_role: role }), `${x.name} approved as ${role}`); });
  app.querySelectorAll('[data-deny]').forEach(b => b.onclick = () => { const x = S.users.find(y => y.id === b.dataset.deny); confirmBox('Deny this application?', `${esc(x.name)} won't be able to sign in.`, 'Deny', () => act(() => db.rpc('deny_member', { p_id: x.id })), true); });
  app.querySelectorAll('[data-role]').forEach(sel => sel.onchange = () => { const x = S.users.find(y => y.id === sel.dataset.role); act(() => db.rpc('set_member_role', { p_id: x.id, p_role: sel.value }), `${x.name} is now ${sel.value}`); });
  app.querySelector('#resign').onclick = () => confirmBox('Resign from Exec?', 'Your account becomes a Brother account.', 'Resign', async () => {
    try { await db.rpc('resign_exec'); await loadAll(); toast('You are now a Brother'); setTimeout(() => { location.href = PAGE.coffee; }, 700); } catch (e) { toast(e.message); }
  });
  const ini = app.querySelector('#initiate'); if (ini) ini.onclick = () => confirmBox('Initiate the pledge class?', `${pledgesList().length} Pledge accounts become Brothers and the Pledging section resets for the next class. This can't be undone.`, 'Initiate', () => act(() => db.rpc('initiate_class'), `${className()} pledge class initiated`), true);
}

/* ---------- Page bootstrap (each page sets <main id="pledgingApp" data-page="...">) ---------- */
const APP = document.getElementById('pledgingApp');
const PAGE_KEY = APP ? APP.dataset.page : '';
function safeNext(n) { return Object.values(PAGE).includes(n) && n !== PAGE.signin ? n : PAGE.coffee; }
function render() {
  if (!APP || !me()) return;
  if (PAGE_KEY === 'accounts') return isExec(me()) ? viewAccounts() : location.replace(PAGE.coffee);
  if (SECTIONS.some(s => s.key === PAGE_KEY)) return viewPledging(PAGE_KEY, new URLSearchParams(location.search));
}
async function boot() {
  const query = new URLSearchParams(location.search);
  if (PAGE_KEY === 'signin') {
    if (query.get('signout')) { await signOut(); history.replaceState(null, '', PAGE.signin); }
    // Links from Supabase emails come back with details after the "#"
    const hash = new URLSearchParams(location.hash.slice(1));
    if (hash.get('access_token')) {
      history.replaceState(null, '', PAGE.signin);
      if (hash.get('type') === 'recovery') {
        setSession({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token'), expires_in: +hash.get('expires_in') || 3600, user: { id: '' } });
        return viewNewPassword();
      }
      return viewSignIn(query, 'Email confirmed. You can sign in once the executive board approves your account.');
    }
    if (hash.get('error_description')) { history.replaceState(null, '', PAGE.signin); return viewSignIn(query, hash.get('error_description')); }
    if (auth) { try { await loadAll(); if (me()) return location.replace(safeNext(query.get('next'))); } catch (e) { /* fall through to the form */ } }
    return viewSignIn(query);
  }
  if (PAGE_KEY === 'apply') return viewApply();
  // Members-only pages: nothing renders until the database confirms an approved member
  const toSignIn = (extra) => location.replace(PAGE.signin + '?' + (extra || 'locked=1') + '&next=' + encodeURIComponent(PAGE[PAGE_KEY] || PAGE.coffee));
  if (!auth) return toSignIn();
  try { await loadAll(); }
  catch (e) {
    if (e.status === 401 || e.status === 403) { saveAuth(null); return toSignIn(); }
    APP.innerHTML = `<section class="auth"><div class="ed-wrap"><div class="auth-card"><h2>Couldn't load</h2><p class="sub">${esc(e.message)}</p><a class="ed-btn" href="${PAGE[PAGE_KEY]}">Try again</a></div></div></section>`;
    return;
  }
  if (!me()) { await signOut(); return toSignIn('pending=1'); }
  render();
}
if (APP) {
  if (!document.getElementById('modalRoot')) document.body.insertAdjacentHTML('beforeend', '<div id="modalRoot"></div>');
  boot();
}
})();