/* =====================================================================
   Pledge Chat: a small chat box in the bottom-right corner.
   Only Pledges and New Member Educators see it (the database enforces
   this too). NME messages show in red. header.js loads this file on
   every page when the signed-in member is a Pledge or an NME.
   New messages are checked every few seconds while the box is open.
   ===================================================================== */
(function () {
  'use strict';
  if (window.__ktpChat) return;
  window.__ktpChat = true;

  const SUPABASE_URL = 'https://cyuvfgcsyblpshttniox.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_xxWjSeQbbBu9CDfK93y7rg_kfhUtUav';
  const AUTH_STORE = 'ktpAuth_v1';      // same login session js/pledging.js uses
  const MEMBER_CACHE = 'ktpMember_v1';
  const OPEN_KEY = 'ktpChatOpen';       // remembers whether the box was open, across pages
  const SEEN_KEY = 'ktpChatSeen';       // newest message this browser has seen (for the unread dot)
  const NME = 'New Member Educator';
  const OPEN_POLL = 4000, CLOSED_POLL = 30000;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  const member = () => { try { return JSON.parse(store.get(MEMBER_CACHE)); } catch (e) { return null; } };
  const auth = () => { try { return JSON.parse(store.get(AUTH_STORE)); } catch (e) { return null; } };
  const allowed = (m) => !!m && (m.role === 'Pledge' || m.role === NME);

  /* ---------- Supabase calls ---------- */
  async function token() {
    let a = auth();
    if (!a) return null;
    if (a.expires_at - 60 <= Date.now() / 1000) {
      const res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: a.refresh_token }) });
      if (!res.ok) return null;
      const d = await res.json();
      a = { access_token: d.access_token, refresh_token: d.refresh_token, user_id: d.user.id,
            expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) };
      store.set(AUTH_STORE, JSON.stringify(a));
    }
    return a.access_token;
  }
  async function api(path, opts = {}) {
    const t = await token();
    if (!t) throw Object.assign(new Error('Signed out'), { status: 401 });
    const res = await fetch(SUPABASE_URL + path, { ...opts, headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    if (!res.ok) { const d = await res.json().catch(() => ({})); throw Object.assign(new Error(d.message || 'Could not reach the chat'), { status: res.status }); }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  /* ---------- Box ---------- */
  let root, list, form, input, dot, statusEl, messages = [], pollTimer = null, sending = false;
  const isOpen = () => root && root.classList.contains('is-open');

  function build() {
    root = document.createElement('div');
    root.className = 'kchat';
    root.innerHTML = `
      <section class="kchat-panel" role="dialog" aria-label="Pledge Chat">
        <header class="kchat-head">
          <div><b>Pledge Chat</b><span>Pledges &amp; New Member Educators</span></div>
          <button type="button" class="kchat-x" aria-label="Close chat">×</button>
        </header>
        <div class="kchat-list" aria-live="polite"></div>
        <div class="kchat-status"></div>
        <form class="kchat-form">
          <textarea rows="1" maxlength="1000" placeholder="Message the pledge class…" aria-label="Message"></textarea>
          <button type="submit" aria-label="Send">Send</button>
        </form>
      </section>
      <button type="button" class="kchat-toggle" aria-label="Open Pledge Chat" aria-expanded="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v10H8l-4 4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
        <span class="kchat-dot" hidden></span>
      </button>`;
    document.body.appendChild(root);
    list = root.querySelector('.kchat-list');
    form = root.querySelector('.kchat-form');
    input = form.querySelector('textarea');
    dot = root.querySelector('.kchat-dot');
    statusEl = root.querySelector('.kchat-status');

    root.querySelector('.kchat-toggle').addEventListener('click', () => setOpen(!isOpen()));
    root.querySelector('.kchat-x').addEventListener('click', () => setOpen(false));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px'; });
    form.addEventListener('submit', send);
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) remove(b.dataset.del); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  }

  function setOpen(open) {
    root.classList.toggle('is-open', open);
    root.querySelector('.kchat-toggle').setAttribute('aria-expanded', String(open));
    store.set(OPEN_KEY, open ? '1' : '0');
    if (open) { markSeen(); scrollDown(); setTimeout(() => input.focus(), 50); }
    schedule(0);
  }

  function schedule(ms) {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, ms == null ? (isOpen() ? OPEN_POLL : CLOSED_POLL) : ms);
  }

  let polling = false;
  async function poll() {
    if (!root) return;
    if (document.hidden || polling) return schedule();
    polling = true;
    try {
      const newest = messages.length ? messages[messages.length - 1].created_at : null;
      const q = newest
        ? 'select=*&order=created_at.asc&created_at=gt.' + encodeURIComponent(newest)
        : 'select=*&order=created_at.desc&limit=100';
      let rows = await api('/rest/v1/chat_messages?' + q);
      if (!newest) rows = rows.reverse();
      const known = new Set(messages.map((m) => m.id));
      rows = rows.filter((r) => !known.has(r.id));
      if (rows.length) { messages = messages.concat(rows).slice(-200); draw(); }
      else if (!messages.length) draw();
      statusEl.textContent = '';
    } catch (e) {
      if (e.status === 401 || e.status === 403) { polling = false; return teardown(); }
      statusEl.textContent = 'Reconnecting…';
    } finally { polling = false; }
    schedule();
  }

  function draw() {
    const me = member(), nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    const canDelete = me && me.role === NME;
    list.innerHTML = messages.length ? messages.map((m) => {
      const mine = me && m.author_id === me.id, nme = m.author_role === NME;
      const when = new Date(m.created_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
      return `<div class="kmsg${mine ? ' is-mine' : ''}${nme ? ' is-nme' : ''}">
        <div class="kmsg-meta">${esc(mine ? 'You' : m.author_name || 'Member')}${nme ? ' <em>NME</em>' : ''} · ${esc(when)}${canDelete ? ` <button type="button" data-del="${esc(m.id)}" title="Delete message" aria-label="Delete message">×</button>` : ''}</div>
        <div class="kmsg-body">${esc(m.body)}</div></div>`;
    }).join('') : '<p class="kchat-empty">No messages yet. Say hi to the pledge class.</p>';
    if (isOpen()) { markSeen(); if (nearBottom) scrollDown(); }
    else updateDot();
  }

  function scrollDown() { list.scrollTop = list.scrollHeight; }
  function latestOthers() { const me = member(); const o = messages.filter((m) => !me || m.author_id !== me.id); return o.length ? o[o.length - 1].created_at : ''; }
  function markSeen() { if (messages.length) store.set(SEEN_KEY, messages[messages.length - 1].created_at); updateDot(); }
  function updateDot() { const seen = store.get(SEEN_KEY) || ''; const latest = latestOthers(); dot.hidden = isOpen() || !latest || latest <= seen; }

  async function send(e) {
    e.preventDefault();
    const body = input.value.trim();
    if (!body || sending) return;
    sending = true; form.querySelector('button').disabled = true;
    try {
      await api('/rest/v1/chat_messages', { method: 'POST', body: JSON.stringify({ body }), headers: { Prefer: 'return=minimal' } });
      input.value = ''; input.style.height = 'auto';
      statusEl.textContent = '';
      clearTimeout(pollTimer); await poll(); scrollDown();
    } catch (err) {
      statusEl.textContent = err.status === 401 ? 'You were signed out.' : 'Message didn’t send. Try again.';
    } finally { sending = false; form.querySelector('button').disabled = false; input.focus(); }
  }

  async function remove(id) {
    try {
      await api('/rest/v1/chat_messages?id=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      messages = messages.filter((m) => m.id !== id); draw();
    } catch (e) { statusEl.textContent = 'Couldn’t delete that message.'; }
  }

  function teardown() { clearTimeout(pollTimer); if (root) root.remove(); root = null; messages = []; }

  // header.js calls this when someone signs in or out, or their role changes
  window.ktpChatSync = function () {
    const m = member();
    if (!allowed(m) || !auth()) return teardown();
    if (!root) { build(); messages = []; setOpen(store.get(OPEN_KEY) === '1'); }  // setOpen starts checking for messages
  };
  window.ktpChatSync();
})();
