// Site chrome: floating top bar + full-screen menu (injected on every page).
// Bar: logo left, "Rush KTP" + menu button right. Menu: three columns
// (navigation with sub-links, Brotherhood photos, recruitment), like palantir.com.

// Navigation tree. Sub-links point at section ids on each page.
const NAV = [
  { href: './about', label: 'About' },
  { href: './recruitment', label: 'Recruitment', sub: [
    ['./recruitment#rush-schedule', 'Rush schedule'],
    ['./recruitment#network', 'Our network'],
    ['./recruitment#faq', 'FAQ'],
  ]},
  { href: './professional-development', label: 'Professional Development', sub: [
    ['./professional-development#hackathons', 'Hackathons'],
    ['./professional-development#workshops', 'Workshops'],
    ['./professional-development#startups', 'Startups'],
    ['./professional-development#resources', 'Resources'],
  ]},
  { href: './brothers', label: 'Brothers', sub: [
    ['./brothers#actives', 'Actives'],
    ['./brothers#eboard', 'Executive Board'],
    ['./brothers#alumni', 'Alumni'],
  ]},
  // Members only: shown in the menu only when someone is signed in
  { href: './pledging-coffee-chats', label: 'Pledging', membersOnly: true, sub: [
    ['./pledging-coffee-chats', 'Coffee Chat Logs'],
    ['./pledging-tasks', 'Pledge Tasks'],
    ['./pledging-projects', 'Pledge Projects'],
    ['./pledging-directory', 'Pledge Directory'],
    ['./pledging-know-your-pc', 'Know Your PC Study Tool'],
    ['./pledging-pyramid', 'Pledge Pyramid'],
  ]},
  { href: './brotherhood', label: 'Brotherhood' },
  { href: './nationals', label: 'Nationals' },
  { href: './contact', label: 'Contact' },
];

function currentPath() {
  let p = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/');
  if (p.length > 1) p = p.replace(/\/$/, '');
  return p;
}

// Signed-in member, if any. js/pledging.js saves the member's name, role and photo here after
// the database confirms who they are, so every page's header can show it without a network call.
const MEMBER_STORE = 'ktpMember_v1';
function currentMember() {
  try {
    const m = JSON.parse(localStorage.getItem(MEMBER_STORE));
    return m && m.id && m.role && m.status === 'approved' ? m : null;
  } catch (e) { return null; }
}
function escHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function memberAreaHtml(m) {
  if (!m) return `<a href="./signin" class="site-cta site-cta--ghost">Sign in</a>`;
  const initials = escHtml(String(m.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''));
  const photo = m.profile && /^data:image\//.test(m.profile.photo || '') ? `<img src="${m.profile.photo}" alt="">` : initials;
  return `
        <button type="button" class="acct-btn" id="acctBtn" aria-haspopup="true" aria-expanded="false">
          <span class="acct-avatar">${photo}</span>
          <span style="display:flex;flex-direction:column;line-height:1.15;text-align:left">
            <span class="acct-name">${escHtml(m.name)}</span><span class="acct-role">${escHtml(m.role)}</span>
          </span>
        </button>
        <div class="acct-drop" id="acctDrop" hidden>
          <div class="who"><b>${escHtml(m.name)}</b><span>${escHtml(m.role)}</span></div>
          <a href="./pledging-coffee-chats">Pledging</a>
          ${m.role === 'Exec' ? '<a href="./accounts">Manage accounts</a>' : ''}
          ${m.role === 'Pledge' ? '<a href="./pledging-directory?edit=me">Edit my directory card</a>' : ''}
          <button type="button" id="acctSignOut">Sign out</button>
        </div>`;
}

function createChrome() {
  const here = currentPath();
  const member = currentMember();
  const navHtml = NAV.filter((item) => !item.membersOnly || member).map((item) => {
    const cur = item.href === here ? ' is-current' : '';
    const subs = (item.sub || []).map(([href, label]) =>
      `<li><a class="menu-sub" href="${href}"><span class="menu-arrow" aria-hidden="true">&#8627;</span>${label}</a></li>`).join('');
    return `<li><a class="menu-top${cur}" href="${item.href}"${cur ? ' aria-current="page"' : ''}>${item.label}${item.membersOnly ? '<span class="menu-lock">Members only</span>' : ''}</a>${subs ? `<ul class="menu-subs">${subs}</ul>` : ''}</li>`;
  }).join('');

  return `
    <div class="site-bar" id="siteBar">
      <a href="./" class="site-logo" aria-label="Kappa Theta Pi, Rho Chapter home">
        <span class="site-letters">ΚΘΠ</span>
        <span class="site-chapter">Rho Chapter</span>
      </a>
      <div class="site-bar-right">
        <a href="./recruitment" class="site-cta">Rush KTP</a><span id="siteMember" style="display:contents">${memberAreaHtml(member)}</span>
        <button type="button" class="site-menu-btn" id="siteMenuBtn" aria-label="Open menu" aria-expanded="false" aria-controls="siteMenu">
          <span class="site-menu-icon" aria-hidden="true"><span></span><span></span><span></span></span>
        </button>
      </div>
    </div>

    <div class="site-menu" id="siteMenu" aria-hidden="true">
      <div class="site-menu-inner">
        <div class="menu-col menu-col--nav">
          <div class="menu-head"><span>Navigation</span></div>
          <ul class="menu-nav">${navHtml}</ul>
        </div>

        <div class="menu-col menu-col--photos">
          <div class="menu-head"><span>Brotherhood</span><a href="./brotherhood">View gallery <span aria-hidden="true">&#8599;</span></a></div>
          <div class="menu-photos">
            <a class="menu-photo" href="./brotherhood">
              <span class="menu-photo-label">Spring Formal &middot; April 2026</span>
              <img src="images/menu/formal.jpg" alt="Brothers at spring formal" loading="lazy">
              <span class="menu-photo-title">The chapter, off the clock.</span>
              <span class="menu-link"><span class="menu-arrow" aria-hidden="true">&#8627;</span>See the photos</span>
            </a>
            <a class="menu-photo" href="./professional-development#hackathons">
              <span class="menu-photo-label">Dry Dock Hackathon &middot; May 2026</span>
              <img src="images/menu/hackathon.jpg" alt="KTP team on stage at the Dry Dock Venture Studio Hackathon" loading="lazy">
              <span class="menu-photo-title">First place, $50K, and a trip to NYC Tech Week.</span>
              <span class="menu-link"><span class="menu-arrow" aria-hidden="true">&#8627;</span>Hackathon results</span>
            </a>
          </div>
        </div>

        <div class="menu-col menu-col--rush">
          <div class="menu-head"><span>Recruitment</span><a href="./recruitment#rush-schedule">Rush schedule <span aria-hidden="true">&#8599;</span></a></div>
          <p class="menu-blurb">We recruit at the start of every fall and spring semester. Any major, any year with three semesters left. Come to an info session, meet the brothers, and apply.</p>
          <a class="menu-link menu-link--lg" href="./recruitment"><span class="menu-arrow" aria-hidden="true">&#8627;</span>Learn more about rush</a>
          <a class="menu-link menu-link--lg" href="./recruitment#faq"><span class="menu-arrow" aria-hidden="true">&#8627;</span>Read the FAQ</a>
          <div class="menu-foot">
            <a href="./about">About KTP</a>${member ? '' : '<a href="./signin" class="menu-signin">Member sign in</a>'}
            <div class="menu-social">
              <a href="https://www.instagram.com/ktpvandy" target="_blank" rel="noopener noreferrer">Instagram <span aria-hidden="true">&#8599;</span></a>
              <a href="https://www.linkedin.com/company/kappa-theta-pi-rho/" target="_blank" rel="noopener noreferrer">LinkedIn <span aria-hidden="true">&#8599;</span></a>
              <a href="https://anchorlink.vanderbilt.edu/organization/kappathetapi" target="_blank" rel="noopener noreferrer">AnchorLink <span aria-hidden="true">&#8599;</span></a>
              <a href="mailto:ktp@vanderbilt.edu">ktp@vanderbilt.edu</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function enableMenu() {
  const btn = document.getElementById('siteMenuBtn');
  const menu = document.getElementById('siteMenu');
  const bar = document.getElementById('siteBar');
  if (!btn || !menu || !bar) return;

  let scrollY = 0;
  const open = () => {
    scrollY = window.scrollY;
    document.documentElement.classList.add('menu-open');
    menu.setAttribute('aria-hidden', 'false');
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-label', 'Close menu');
    document.body.style.top = `-${scrollY}px`;
  };
  const close = () => {
    document.documentElement.classList.remove('menu-open');
    menu.setAttribute('aria-hidden', 'true');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Open menu');
    document.body.style.top = '';
    window.scrollTo(0, scrollY);
  };
  btn.addEventListener('click', () => {
    document.documentElement.classList.contains('menu-open') ? close() : open();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.documentElement.classList.contains('menu-open')) close();
  });
  // Same-page anchor links should close the menu and jump
  menu.querySelectorAll('a[href]').forEach((a) => {
    a.addEventListener('click', () => {
      const url = new URL(a.getAttribute('href'), location.href);
      if (url.pathname === location.pathname && url.hash) {
        const sameHash = url.hash === location.hash;
        close();
        // let the hash navigation happen after the scroll lock is released
        setTimeout(() => {
          if (!sameHash) { location.hash = url.hash; return; }
          // Same hash as the address bar: the browser will not jump or fire hashchange, so do both
          const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
          if (target) target.scrollIntoView({ block: 'start' });
          window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: location.href, newURL: location.href }));
        }, 0);
      }
    });
  });

  // Bar picks up a solid ground once the page is scrolled a bit
  const onScroll = () => bar.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}

function injectHeader() {
  if (!document.querySelector('#header-css-link')) {
    const linkTag = document.createElement('link');
    linkTag.id = 'header-css-link';
    linkTag.rel = 'stylesheet';
    linkTag.href = 'css/header-styles/header.css';
    document.head.appendChild(linkTag);
  }
  document.body.insertAdjacentHTML('afterbegin', createChrome());
  enableMenu();
  enableAccountMenu();
  syncChat();
}

// Pledge Chat (js/chat.js): only loaded for signed-in Pledges and New Member Educators
function syncChat() {
  const m = currentMember();
  const inChat = !!m && (m.role === 'Pledge' || m.role === 'New Member Educator');
  if (window.ktpChatSync) { window.ktpChatSync(); return; }
  if (!inChat || document.getElementById('ktpChatScript')) return;
  const s = document.createElement('script');
  s.id = 'ktpChatScript';
  s.src = 'js/chat.js';
  document.body.appendChild(s);
}

// Called by js/pledging.js when the signed-in member changes (sign in, name/photo/role update)
window.ktpRefreshMemberArea = function () {
  const area = document.getElementById('siteMember');
  const nav = document.querySelector('#siteMenu .menu-nav');
  if (!area || !nav) return;
  const fresh = document.createElement('div');
  fresh.innerHTML = createChrome();
  area.replaceWith(fresh.querySelector('#siteMember'));
  nav.replaceWith(fresh.querySelector('.menu-nav'));
  const foot = document.querySelector('#siteMenu .menu-foot');
  if (foot) foot.replaceWith(fresh.querySelector('.menu-foot'));
  enableAccountMenu();
  syncChat();
};

function enableAccountMenu() {
  const btn = document.getElementById('acctBtn');
  const drop = document.getElementById('acctDrop');
  if (!btn || !drop) return;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    drop.hidden = !drop.hidden;
    btn.setAttribute('aria-expanded', String(!drop.hidden));
  });
  document.addEventListener('click', (e) => { if (!drop.hidden && !drop.contains(e.target)) drop.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') drop.hidden = true; });
  // Signing out happens on the sign-in page so the login session is ended on the server too
  document.getElementById('acctSignOut').addEventListener('click', () => { location.href = './signin?signout=1'; });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectHeader);
} else {
  injectHeader();
}
