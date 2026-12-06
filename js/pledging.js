/* =====================================================================
   KTP Pledging section — accounts, roles and the members-only pages.

   DEMO DATA LAYER: accounts and pledging data are kept in this browser
   (localStorage) so the pages can be reviewed before a real backend
   (e.g. Supabase) is connected. This is NOT secure login: before going
   live, swap the store + auth functions for real ones.
   ===================================================================== */
(function () {
'use strict';
const DEMO = true; // shows the demo control panel; set false (or remove) once real accounts exist
const PAGE = { coffee: 'pledging-coffee-chats', tasks: 'pledging-tasks', projects: 'pledging-projects', directory: 'pledging-directory', pyramid: 'pledging-pyramid', accounts: 'accounts', signin: 'signin', apply: 'apply', home: './' };
const ROLES = ['Exec', 'New Member Educator', 'Brother', 'Alum', 'Pledge'];
const SECTIONS = [
  { key: 'coffee',    num: '01', title: 'Coffee Chat Logs' },
  { key: 'tasks',     num: '02', title: 'Pledge Tasks' },
  { key: 'projects',  num: '03', title: 'Pledge Projects' },
  { key: 'directory', num: '04', title: 'Pledge Directory' },
  { key: 'pyramid',   num: '05', title: 'Pledge Pyramid' },
];
const STORE = 'ktpPledging_v1';   // demo storage key — header.js reads the same key
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

function seed() {
  const P = (name, email, phone, hometown, majors, minors) => ({ id: uid(), name, email, password: 'ktp', role: 'Pledge', status: 'approved', profile: { phone, hometown, majors, minors, photo: '' } });
  const pledges = [
    P('Jordan Ellis', 'jordan.ellis@vanderbilt.edu', '(615) 555-0142', 'Atlanta, GA', 'Computer Science', 'Mathematics'),
    P('Priya Raman', 'priya.raman@vanderbilt.edu', '(615) 555-0178', 'Plano, TX', 'Economics, Computer Science', ''),
    P('Marcus Chen', 'marcus.chen@vanderbilt.edu', '(615) 555-0119', 'San Jose, CA', 'Electrical Engineering', 'Engineering Management'),
    P('Sofia Delgado', 'sofia.delgado@vanderbilt.edu', '(615) 555-0163', 'Miami, FL', 'Human & Organizational Development', 'Data Science'),
    P('Ethan Brooks', 'ethan.brooks@vanderbilt.edu', '', 'Chicago, IL', 'Mathematics', ''),
    P('Ava Thompson', 'ava.thompson@vanderbilt.edu', '(615) 555-0107', 'Nashville, TN', 'Computer Science', 'Business'),
    P('Noah Patel', 'noah.patel@vanderbilt.edu', '(615) 555-0191', 'Edison, NJ', 'Biomedical Engineering', 'Computer Science'),
    P('Lily Nguyen', 'lily.nguyen@vanderbilt.edu', '(615) 555-0155', 'Houston, TX', 'Cognitive Studies', 'Digital Fabrication'),
  ];
  const U = (name, email, role, status = 'approved') => ({ id: uid(), name, email, password: 'ktp', role, status, profile: { phone: '', hometown: '', majors: '', minors: '', photo: '' } });
  const users = [
    U('AJ', 'aj@vanderbilt.edu', 'Exec'),
    U('Taylor Morgan', 'taylor.morgan@vanderbilt.edu', 'New Member Educator'),
    U('Chris Alvarez', 'chris.alvarez@vanderbilt.edu', 'New Member Educator'),
    U('Sam Whitaker', 'sam.whitaker@vanderbilt.edu', 'Brother'),
    U('Dana Kim', 'dana.kim@vanderbilt.edu', 'Alum'),
    ...pledges,
    U('Riley Jensen', 'riley.jensen@vanderbilt.edu', 'Pledge', 'pending'),
    U('Morgan Lee', 'morgan.lee@vanderbilt.edu', 'Brother', 'pending'),
  ];
  const coffee = {};
  pledges.forEach((p, i) => { coffee[p.id] = i < 4 ? ['Taylor M. · Sun', i % 2 ? '' : 'Chris A. · Tue', i === 0 ? 'Sam W. · Mon' : '', ''] : ['', '', '', '']; });
  const taskNames = [
    ['Learn the Greek alphabet', 'Recite all 24 letters in order to an NME.'],
    ['Chapter history quiz', 'Founding of KTP nationally and the Rho Chapter at Vanderbilt.'],
    ['Resume review', 'Submit your resume in the chapter template for brother feedback.'],
    ['LinkedIn refresh', 'Update headline and photo; connect with 10 brothers.'],
    ['Meeting notes', 'Take and post notes for this week\'s chapter meeting.'],
    ['Interview a brother', 'Write a short paragraph about their career path.'],
    ['Event setup', 'Help set up and break down this week\'s chapter event.'],
    ['Instagram post', 'Draft a post for @ktpvandy and send it to the social chair.'],
    ['Tech talk summary', 'Watch an assigned tech talk and write a one-page summary.'],
    ['Alumni outreach', 'Message an alum and set up a 15-minute call.'],
    ['Coding challenge', 'Solve the assigned problem and present your approach.'],
    ['Brother bios', 'Memorize names, years, and majors of 10 brothers.'],
    ['Study hall', 'Log 3 hours at pledge study hall.'],
    ['Professional headshot', 'Get a headshot taken for the website.'],
    ['Philanthropy shift', 'Volunteer one shift at the chapter philanthropy event.'],
    ['Nationals research', 'Pick a KTP chapter and present one thing they do well.'],
    ['Case practice', 'Do a mock consulting case with a brother.'],
    ['Mock interview', 'Complete a behavioral mock interview with a brother.'],
    ['Pledge class bonding', 'Plan an activity for the whole pledge class.'],
    ['Project check-in', 'Present your team\'s project progress to the NMEs.'],
  ];
  const tasks = taskNames.map(([name, desc]) => ({ id: uid(), name, desc, assign: {} }));
  // weeks 1–3: each pledge assigned one task per week
  [[2, 'green'], [2, 'yellow'], [3, 'red']].forEach(([w, base], wi) => {
    pledges.forEach((pl, i) => {
      if (wi === 2 && i % 2) return; // week 3 (current): half the class hasn't signed up yet
      const t = tasks[(i * 2 + wi * 5) % tasks.length];
      const status = wi === 0 ? 'green' : wi === 1 ? (i % 3 === 0 ? 'green' : 'yellow') : (i % 4 === 0 ? 'yellow' : 'red');
      (t.assign[wi + 1] ||= []).push({ pid: pl.id, status });
    });
  });
  const teams = ['Civic Group', 'Pledge Process Web Design', 'Wearable', 'Simulated AI Economy', 'Last group (placeholder)'].map(name => ({ id: uid(), name, members: [], updates: [] }));
  pledges.forEach((p, i) => teams[i % 5].members.push(p.id));
  teams[0].updates.push({ id: uid(), date: '2026-11-16', author: 'Jordan Ellis', text: 'Met with two Nashville nonprofits; picking one to partner with by next Sunday.' });
  teams[1].updates.push({ id: uid(), date: '2026-11-18', author: 'Priya Raman', text: 'Mapped the current pledging process and sketched the first page layouts.' });
  const pyramid = { 1: {}, 2: {} };
  pledges.forEach((p, i) => { pyramid[1][p.id] = ['green', 'yellow', 'green', 'red', 'yellow', 'green', 'yellow', 'green'][i]; pyramid[2][p.id] = ['green', 'green', 'yellow', 'yellow', 'yellow', 'green', 'red', 'green'][i]; });
  const past = [
    { id: uid(), term: 'Spring 2026', teams: [] },
    { id: uid(), term: 'Fall 2025', teams: [] },
  ];
  return { users, coffee, tasks, teams, pyramid, past, pyrWeek: 2, taskWeek: 3, lastReset: Date.now(), session: null, classTerm: 'Fall 2026', className: 'Eta' };
}

let S;
try { S = JSON.parse(localStorage.getItem(STORE)) || seed(); } catch (e) { S = seed(); }
function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* storage full (photos) — mockup keeps working in memory */ } }

/* ---------- Roles & permissions ---------- */
const me = () => S.users.find(u => u.id === S.session && u.status === 'approved') || null;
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

/* ---------- Weekly coffee-chat reset: every Sunday at 8:00 PM ---------- */
function nextReset(from) {
  const d = new Date(from); d.setHours(20, 0, 0, 0);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  if (d.getTime() <= from) d.setDate(d.getDate() + 7);
  return d;
}
function clearCoffee() { pledgesList().forEach(p => S.coffee[p.id] = ['', '', '', '']); S.lastReset = Date.now(); save(); }
function checkReset() { if (Date.now() >= nextReset(S.lastReset).getTime()) clearCoffee(); }
checkReset(); setInterval(() => { checkReset(); const el = document.getElementById('countdown'); if (el) el.textContent = countdown(); }, 30000);
function countdown() {
  const ms = nextReset(S.lastReset) - Date.now(); if (ms <= 0) return 'now';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
  return `${d}d ${h}h ${m}m`;
}

/* ---------- UI helpers ---------- */
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function modal(html, onMount) {
  const root = document.getElementById('modalRoot');
  root.innerHTML = `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  const bg = root.firstElementChild;
  bg.addEventListener('click', e => { if (e.target === bg) closeModal(); });
  onMount && onMount(bg.firstElementChild);
}
function closeModal() { document.getElementById('modalRoot').innerHTML = ''; }
function confirmBox(title, body, okLabel, onOk, danger) {
  modal(`<h3>${title}</h3><p class="sub">${body}</p><div class="acts"><button class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s ${danger ? 'btn-s--danger' : ''}" data-ok>${okLabel}</button></div>`, m => {
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('[data-ok]').onclick = () => { closeModal(); onOk(); };
  });
}
const avatar = (u) => u.profile.photo ? `<img src="${u.profile.photo}" alt="">` : esc(initials(u.name));

/* ---------- Sign in / apply ---------- */
function authAside() {
  return `<div><span class="ed-kicker">Member accounts</span>
    <h2 class="ed-h2" style="margin-top:14px;max-width:16ch">Brothers, pledges, and alumni sign in here.</h2>
    <ul class="auth-points">
      <li><span>Accounts are reviewed and approved by the executive board before they can sign in.</span></li>
    </ul></div>`;
}
function viewSignIn(query) {
  document.title = 'Sign in | Kappa Theta Pi';
  const app = document.getElementById('pledgingApp');
  app.innerHTML = `<section class="auth"><div class="ed-wrap">${authAside()}
    <form class="auth-card" id="signinForm" novalidate>
      <h2>Sign in</h2><p class="sub">Use the email you applied with.</p>
      ${query.get('locked') ? '<div class="notice">That page is for signed-in members only.</div>' : ''}
      <div id="signinMsg"></div>
      <label class="fld"><span>Vanderbilt email</span><input type="email" name="email" autocomplete="username" required></label>
      <label class="fld"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
      <button class="ed-btn" type="submit">Sign in</button>
      <p class="auth-alt">No account yet? <a href="${PAGE.apply}">Apply for access →</a></p>
    </form></div></section>`;
  document.getElementById('signinForm').onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target), email = String(f.get('email')).trim().toLowerCase(), pw = String(f.get('password'));
    const u = S.users.find(x => x.email.toLowerCase() === email);
    const msg = document.getElementById('signinMsg');
    if (!u || u.password !== pw) { msg.innerHTML = '<div class="notice notice--err">Email or password is incorrect.</div>'; return; }
    if (u.status === 'pending') { msg.innerHTML = '<div class="notice">Your account is waiting for approval from the executive board.</div>'; return; }
    S.session = u.id; save();
    location.href = safeNext(query.get('next'));
  };
}
function viewApply() {
  document.title = 'Apply for an account | Kappa Theta Pi';
  const app = document.getElementById('pledgingApp');
  app.innerHTML = `<section class="auth"><div class="ed-wrap">${authAside()}
    <form class="auth-card" id="applyForm">
      <h2>Apply for access</h2><p class="sub">The executive board approves every account.</p>
      <div id="applyMsg"></div>
      <label class="fld"><span>Full name</span><input name="name" required></label>
      <label class="fld"><span>Vanderbilt email</span><input type="email" name="email" required></label>
      <label class="fld"><span>I am a…</span><select name="role"><option>Pledge</option><option>Brother</option><option>Alum</option></select></label>
      <label class="fld"><span>Password</span><input type="password" name="password" minlength="3" required></label>
      <button class="ed-btn" type="submit">Submit application</button>
      <p class="auth-alt">Already approved? <a href="${PAGE.signin}">Sign in →</a></p>
    </form></div></section>`;
  document.getElementById('applyForm').onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target), email = String(f.get('email')).trim().toLowerCase();
    const msg = document.getElementById('applyMsg');
    if (S.users.some(x => x.email.toLowerCase() === email)) { msg.innerHTML = '<div class="notice notice--err">An account with that email already exists.</div>'; return; }
    S.users.push({ id: uid(), name: String(f.get('name')).trim(), email, password: String(f.get('password')), role: String(f.get('role')), status: 'pending', profile: { phone: '', hometown: '', majors: '', minors: '', photo: '' } });
    save(); if (DEMO) renderMock();
    e.target.innerHTML = `<h2>Application sent</h2><div class="notice notice--ok" style="margin-top:16px">Thanks, ${esc(f.get('name'))}. The executive board will review your request. You'll be able to sign in once it's approved.</div><a class="ed-btn" href="./" style="text-align:center">Back to home</a>`;
  };
}

/* ---------- Pledging shell (left sidebar + content) ---------- */
function shell(key, inner) {
  const u = me(), sec = SECTIONS.find(s => s.key === key);
  const editable = permSummary(u).find(r => r[0] === sec.title)[1];
  document.title = `${sec.title} | Pledging | Kappa Theta Pi`;
  return `
  <section class="pl-head"><div class="ed-wrap">
    <span class="ed-kicker">Pledging · ${esc(className())} pledge class</span>
    <h2 class="ed-h2">${sec.title}</h2>
  </div></section>
  <section class="pl-body"><div class="ed-wrap"><div class="pl-grid">
    <aside class="pl-side">
      <span class="ed-kicker">Pledging</span>
      <nav>${SECTIONS.map(s => `<a href="${PAGE[s.key]}" class="${s.key === key ? 'is-current' : ''}">${s.title}</a>`).join('')}</nav>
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
  const views = { coffee: secCoffee, tasks: secTasks, projects: secProjects, directory: secDirectory, pyramid: secPyramid };
  app.innerHTML = shell(key, views[key].html());
  views[key].bind(app);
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
    <div class="reset-box"><div><div class="lbl">Next reset</div><div class="big">${nextReset(S.lastReset).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div></div>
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
      if (!can('coffee', me(), inp.dataset.p)) return;
      (S.coffee[inp.dataset.p] ||= ['', '', '', ''])[+inp.dataset.i] = inp.value; save();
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
      <div class="tools">${nme ? `<label class="wk-pick">Current week <select id="taskWeek">${weeks.map(w => `<option ${w === S.taskWeek ? 'selected' : ''}>${w}</option>`).join('')}</select></label><button class="btn-s" id="addTask">+ Add task</button>` : `<span class="chip chip--dark">Current week: ${S.taskWeek}</span>`}</div></div>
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
    app.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => { if (!isNME(me())) return; S.tasks.find(x => x.id === el.dataset.t)[el.dataset.f] = el.value; save(); }));
    app.querySelectorAll('[data-cycle]').forEach(b => b.onclick = () => {
      const [tid, w, pid] = b.dataset.cycle.split('|'), a = find(tid, w, pid), u = me();
      if (isNME(u)) a.status = { red: 'yellow', yellow: 'green', green: 'red' }[a.status];
      else if (can('taskStatus', u, pid) && a.status !== 'green') a.status = a.status === 'red' ? 'yellow' : 'red';
      else return;
      save(); const y = window.scrollY; render(); window.scrollTo(0, y);
    });
    const wk = app.querySelector('#taskWeek'); if (wk) wk.onchange = () => { S.taskWeek = +wk.value; save(); render(); };
    app.querySelectorAll('[data-signup]').forEach(b => b.onclick = () => { const u = me(), w = S.taskWeek; if (!can('taskSignup', u) || S.tasks.some(t => (t.assign[w] || []).some(a => a.pid === u.id))) return;
      (S.tasks.find(x => x.id === b.dataset.signup).assign[w] ||= []).push({ pid: u.id, status: 'red' }); save(); const y = window.scrollY; render(); window.scrollTo(0, y); toast('Signed up for this week'); });
    app.querySelectorAll('[data-unassign]').forEach(b => b.onclick = () => { const [tid, w, pid] = b.dataset.unassign.split('|'); const t = S.tasks.find(x => x.id === tid); const u = me(); if (!isNME(u) && !(pid === u.id && +w === S.taskWeek)) return; t.assign[w] = t.assign[w].filter(a => a.pid !== pid); save(); const y = window.scrollY; render(); window.scrollTo(0, y); });
    app.querySelectorAll('[data-assign]').forEach(b => b.onclick = () => {
      const [tid, w] = b.dataset.assign.split('|'), t = S.tasks.find(x => x.id === tid), taken = (t.assign[w] || []).map(a => a.pid);
      const opts = pledgesList().filter(p => !taken.includes(p.id));
      modal(`<h3>Assign to “${esc(t.name)}”</h3><p class="sub">Week ${w}. The pledge starts as Incomplete (red).</p>
        <label class="fld"><span>Pledge</span><select id="asg">${opts.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
        <div class="acts"><button class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s" data-ok ${opts.length ? '' : 'disabled'}>Assign</button></div>`, m => {
        m.querySelector('[data-x]').onclick = closeModal;
        m.querySelector('[data-ok]').onclick = () => { (t.assign[w] ||= []).push({ pid: m.querySelector('#asg').value, status: 'red' }); save(); closeModal(); const y = window.scrollY; render(); window.scrollTo(0, y); };
      });
    });
    app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmBox('Delete task?', 'This removes the task and all its weekly assignments.', 'Delete', () => { S.tasks = S.tasks.filter(t => t.id !== b.dataset.del); save(); render(); }, true));
    const add = app.querySelector('#addTask'); if (add) add.onclick = () => { S.tasks.push({ id: uid(), name: 'New task', desc: '', assign: {} }); save(); render(); };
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
    app.querySelectorAll('[data-team]').forEach(inp => inp.addEventListener('input', () => { S.teams.find(t => t.id === inp.dataset.team).name = inp.value; save(); }));
    app.querySelectorAll('[data-post]').forEach(f => f.onsubmit = (e) => {
      e.preventDefault(); const t = S.teams.find(x => x.id === f.dataset.post); if (!can('projectUpdate', me(), t.id)) return;
      const text = f.querySelector('input').value.trim(); if (!text) return;
      t.updates.push({ id: uid(), date: new Date().toISOString().slice(0, 10), author: me().name, text }); save(); render();
    });
    app.querySelectorAll('[data-delupd]').forEach(b => b.onclick = () => { const [tid, id] = b.dataset.delupd.split('|'); const t = S.teams.find(x => x.id === tid); t.updates = t.updates.filter(x => x.id !== id); save(); render(); });
    app.querySelectorAll('[data-assign]').forEach(sel => sel.onchange = () => { const pid = sel.dataset.assign; S.teams.forEach(t => t.members = t.members.filter(m => m !== pid)); if (sel.value) S.teams.find(t => t.id === sel.value).members.push(pid); save(); render(); });
    const addTerm = app.querySelector('#addTerm'); if (addTerm) addTerm.onclick = () => editTerm();
    app.querySelectorAll('[data-addteam]').forEach(b => b.onclick = () => editPastTeam(b.dataset.addteam));
    app.querySelectorAll('[data-editteam]').forEach(b => { const [tid, id] = b.dataset.editteam.split('|'); b.onclick = () => editPastTeam(tid, id); });
    app.querySelectorAll('[data-delteam]').forEach(b => b.onclick = () => { const [tid, id] = b.dataset.delteam.split('|'); confirmBox('Remove this team?', 'It will be removed from this semester.', 'Remove', () => { const term = S.past.find(x => x.id === tid); term.teams = term.teams.filter(x => x.id !== id); save(); render(); }, true); });
    app.querySelectorAll('[data-delterm]').forEach(b => b.onclick = () => confirmBox('Remove this semester?', 'The semester and all of its teams will be removed.', 'Remove', () => { S.past = S.past.filter(x => x.id !== b.dataset.delterm); save(); render(); }, true));
  }
};
function editTerm() {
  if (!canPast()) return;
  modal(`<h3>Add semester</h3><p class="sub">You can add teams to it after.</p><form id="termForm"><label class="fld"><span>Semester</span><input name="term" placeholder="Spring 2025" required></label>
    <div class="acts"><button type="button" class="btn-s btn-s--ghost" data-x>Cancel</button><button class="btn-s">Add</button></div></form>`, m => {
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('#termForm').onsubmit = (e) => { e.preventDefault(); S.past.push({ id: uid(), term: new FormData(e.target).get('term').trim(), teams: [] }); save(); closeModal(); render(); };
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
      const v = { title: f.get('title'), members: f.get('members'), desc: f.get('desc') };
      if (id) Object.assign(tm, v); else term.teams.push({ id: uid(), ...v }); save(); closeModal(); render(); };
  });
}

/* 04 — Pledge directory */
const secDirectory = {
  html() {
    const u = me(), ps = pledgesList();
    const field = (label, v) => `<dt>${label}</dt><dd class="${v ? '' : 'missing'}">${v ? esc(v) : 'Not added'}</dd>`;
    return `
    <div class="pl-sec-head"><div><h3>Meet the ${esc(className())} Pledge Class</h3></div>
      <div class="tools">${isPledge(u) ? `<button class="btn-s" data-edit="${u.id}">Edit my card</button>` : ''}</div></div>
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
      p.name = String(f.get('name')).trim(); p.email = String(f.get('email')).trim();
      Object.assign(p.profile, { phone: f.get('phone'), hometown: f.get('hometown'), majors: f.get('majors'), minors: f.get('minors'), photo });
      save(); closeModal(); history.replaceState(null, '', PAGE.directory); render(); toast('Card saved'); };
  });
}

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
    app.querySelectorAll('[data-week]').forEach(b => b.onclick = () => { S.pyrWeek = +b.dataset.week; save(); render(); });
    app.querySelectorAll('.rank-table input').forEach(r => r.onchange = () => { if (!isNME(me())) return; (S.pyramid[S.pyrWeek] ||= {})[r.dataset.p] = r.value; save(); const y = window.scrollY; render(); window.scrollTo(0, y); });
    const cp = app.querySelector('#copyPrev'); if (cp) cp.onclick = () => { S.pyramid[S.pyrWeek] = { ...(S.pyramid[S.pyrWeek - 1] || {}) }; save(); render(); };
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

  app.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => { const x = S.users.find(y => y.id === b.dataset.approve); x.role = app.querySelector(`[data-prole="${x.id}"]`).value; x.status = 'approved'; if (x.role === 'Pledge') S.coffee[x.id] = ['', '', '', '']; save(); toast(`${x.name} approved as ${x.role}`); render(); });
  app.querySelectorAll('[data-deny]').forEach(b => b.onclick = () => { const x = S.users.find(y => y.id === b.dataset.deny); confirmBox('Deny this application?', `${esc(x.name)}'s request will be deleted.`, 'Deny', () => { S.users = S.users.filter(y => y.id !== x.id); save(); render(); }, true); });
  app.querySelectorAll('[data-role]').forEach(sel => sel.onchange = () => { const x = S.users.find(y => y.id === sel.dataset.role); x.role = sel.value; if (x.role === 'Pledge') S.coffee[x.id] ||= ['', '', '', '']; save(); toast(`${x.name} is now ${x.role}`); render(); });
  app.querySelector('#resign').onclick = () => confirmBox('Resign from Exec?', 'Your account becomes a Brother account.', 'Resign', () => { me().role = 'Brother'; save(); toast('You are now a Brother'); setTimeout(() => { location.href = PAGE.coffee; }, 700); });
  const ini = app.querySelector('#initiate'); if (ini) ini.onclick = () => confirmBox('Initiate the pledge class?', `${pledgesList().length} Pledge accounts become Brothers and the Pledging section resets for the next class. This can't be undone.`, 'Initiate', initiate, true);
}
function initiate() {
  const term = className();
  const nameOf = id => (S.users.find(x => x.id === id) || {}).name || '';
  S.past.unshift({ id: uid(), term, teams: S.teams.map(t => ({ id: uid(), title: t.name, members: t.members.map(nameOf).filter(Boolean).join(', '), desc: t.updates.length ? t.updates[t.updates.length - 1].text : '' })) });
  pledgesList().forEach(p => p.role = 'Brother');
  S.coffee = {}; S.pyramid = {}; S.pyrWeek = 1;
  S.tasks.forEach(t => t.assign = {});
  S.teams.forEach(t => { t.members = []; t.updates = []; });
  S.classTerm = 'Next'; S.className = ''; S.taskWeek = 1; save(); toast(`${term} pledge class initiated`); render();
}

/* ---------- Mockup-only control panel ---------- */
let mockMin = false;
function renderMock() {
  const el = document.getElementById('mock'), u = me();
  el.className = 'mock' + (mockMin ? ' min' : '');
  if (mockMin) { el.innerHTML = `<div class="mh"><span>Demo controls</span><button id="mockToggle">+</button></div>`; }
  else {
    const approved = S.users.filter(x => x.status === 'approved');
    el.innerHTML = `<div class="mh"><span>Demo controls</span><button id="mockToggle" title="Minimize">–</button></div>
    <div class="mb"><p>For testing only, remove before launch. Switch accounts to see each role. Demo password for all accounts: <b>ktp</b></p>
      <select id="mockAs"><option value="">Viewing as: Guest (signed out)</option>
        ${ROLES.map(r => { const list = approved.filter(x => x.role === r); return list.length ? `<optgroup label="${r}">${list.map(x => `<option value="${x.id}" ${u && u.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}
      </select>
      <button class="mbtn" id="mockReset">Simulate Sunday 8 PM reset now</button>
      <button class="mbtn" id="mockWipe">Restore demo data</button></div>`;
    el.querySelector('#mockAs').onchange = (e) => { S.session = e.target.value || null; save(); if (!S.session && GUARDED.includes(PAGE_KEY)) location.href = PAGE.signin; else if (S.session && ['signin', 'apply'].includes(PAGE_KEY)) location.href = PAGE.coffee; else location.reload(); };
    el.querySelector('#mockReset').onclick = () => { clearCoffee(); toast('Coffee chat logs cleared (weekly reset)'); render(); };
    el.querySelector('#mockWipe').onclick = () => { S = seed(); S.session = null; save(); location.href = PAGE.signin; };
  }
  el.querySelector('#mockToggle').onclick = () => { mockMin = !mockMin; renderMock(); };
}

/* ---------- Page bootstrap (each page sets <main id="pledgingApp" data-page="...">) ---------- */
const APP = document.getElementById('pledgingApp');
const PAGE_KEY = APP ? APP.dataset.page : '';
const GUARDED = ['coffee', 'tasks', 'projects', 'directory', 'pyramid', 'accounts'];
function safeNext(n) { return Object.values(PAGE).includes(n) && n !== PAGE.signin ? n : PAGE.coffee; }
function render() {
  if (!APP) return;
  const u = me(), query = new URLSearchParams(location.search);
  if (DEMO) renderMock();
  if (PAGE_KEY === 'signin') return u ? (location.href = PAGE.coffee) : viewSignIn(query);
  if (PAGE_KEY === 'apply') return viewApply();
  // Members-only: guests are sent to sign in before anything renders
  if (!u) { location.replace(PAGE.signin + '?locked=1&next=' + encodeURIComponent(PAGE[PAGE_KEY] || PAGE.coffee)); return; }
  if (PAGE_KEY === 'accounts') return isExec(u) ? viewAccounts() : location.replace(PAGE.coffee);
  if (SECTIONS.some(s => s.key === PAGE_KEY)) return viewPledging(PAGE_KEY, query);
}
if (APP) {
  if (!document.getElementById('modalRoot')) document.body.insertAdjacentHTML('beforeend', '<div id="modalRoot"></div>');
  if (DEMO && !document.getElementById('mock')) document.body.insertAdjacentHTML('beforeend', '<div class="mock" id="mock"></div>');
  save();
  render();
}
})();
