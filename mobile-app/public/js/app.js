import { MaximoClient, MaximoError } from './api.js';
import { DemoClient } from './demo.js';
import { MODULES, MODULE_ORDER } from './modules.js';
import { esc, fmtDate, fmtMoney, fmtValue, badge, icon, toast, initials } from './ui.js';

const app = document.getElementById('app');
const LAST = 'mm.last';      // localStorage: last URL / user name / settings (no secrets)
const SESSION = 'mm.session'; // sessionStorage: current sign-in (cleared when the tab closes)

const state = {
  client: null,
  records: new Map(),   // "<mod>:<href>" -> record from the last list
  list: null,           // { mod, search, status, page, items, total, hasMore }
  counts: {},
};

// Served by our app server (which has the /proxy route)? Then offer the proxy.
// On static hosting (GitHub Pages, a native shell) there is no proxy.
// In the native iOS/Android app, Capacitor's native HTTP sends requests straight
// to Maximo with no CORS limits, so the proxy is not needed there.
const isNative = !!window.Capacitor?.isNativePlatform?.();
let servedByAppServer = false;
const proxyCheck = isNative ? Promise.resolve() : fetch('/proxy/ping', { cache: 'no-store' })
  .then((r) => r.ok && r.json()).then((j) => { servedByAppServer = !!j?.ok; })
  .catch(() => {});

/* ------------------------------------------------------------------ */
/* Session                                                             */
/* ------------------------------------------------------------------ */

function restoreSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION) || 'null');
    if (!s) return;
    state.client = s.demo ? new DemoClient() : new MaximoClient(s.config);
    state.client.user = s.user;
  } catch { sessionStorage.removeItem(SESSION); }
}

function saveSession(config) {
  const c = state.client;
  sessionStorage.setItem(SESSION, JSON.stringify({ demo: !!c.demo, config, user: c.user }));
}

function signOut() {
  sessionStorage.removeItem(SESSION);
  state.client = null;
  state.records.clear();
  state.list = null;
  state.counts = {};
  closeSheet();
  document.getElementById('toast').className = 'toast';
  go('#/login');
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

function route() {
  closeSheet();
  const [, page, a, b] = (location.hash || '#/').split('/');
  if (!state.client && page !== 'login') return go('#/login');
  window.scrollTo(0, 0);
  switch (page) {
    case 'login': return renderLogin();
    case 'list': return MODULES[a] ? renderList(MODULES[a]) : go('#/home');
    case 'view': return MODULES[a] ? renderDetail(MODULES[a], decodeURIComponent(b || '')) : go('#/home');
    case 'new': return MODULES[a]?.canCreate ? renderNewSR(MODULES[a]) : go('#/home');
    default: return state.client ? renderHome() : go('#/login');
  }
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */

function renderLogin() {
  if (state.client) return go('#/home');
  const last = JSON.parse(localStorage.getItem(LAST) || '{}');
  let authType = last.authType || 'apikey';

  app.innerHTML = `
    <div class="login">
      <div class="login-hero">
        <div class="logo"><img src="icons/icon.svg" alt=""><div>Maximo Mobile<small>Asset &amp; work management</small></div></div>
        <h1>Welcome back</h1>
        <p>Sign in to your Maximo server to manage requests, work, assets and purchasing on the go.</p>
      </div>
      <form class="login-card" id="loginForm" novalidate>
        <div id="loginError"></div>
        <label class="field"><span>Maximo URL</span>
          <div class="input">${icon('server')}<input id="url" type="url" inputmode="url" autocomplete="url" placeholder="https://maximo.company.com/maximo" value="${esc(last.baseUrl || '')}" required></div>
          <div class="hint">For MAS 8 use the Manage URL, e.g. https://main.manage.mas.company.com/maximo</div>
        </label>
        <div class="segmented" role="tablist">
          <button type="button" data-auth="apikey">API key</button>
          <button type="button" data-auth="password">User &amp; password</button>
        </div>
        <div id="pwFields">
          <label class="field"><span>User name</span>
            <div class="input">${icon('user')}<input id="user" autocomplete="username" autocapitalize="none" value="${esc(last.username || '')}"></div>
          </label>
          <label class="field"><span>Password</span>
            <div class="input">${icon('lock')}<input id="pass" type="password" autocomplete="current-password"><button type="button" class="peek" data-peek="pass" aria-label="Show password">${icon('eye')}</button></div>
            <div class="hint">Works with Maximo 7.6 native sign-in. MAS 8 and 9 single sign-on needs an API key.</div>
          </label>
        </div>
        <div id="keyFields">
          <label class="field"><span>API key</span>
            <div class="input">${icon('key')}<input id="apikey" type="password" autocomplete="off"><button type="button" class="peek" data-peek="apikey" aria-label="Show API key">${icon('eye')}</button></div>
            <div class="hint">Needed for MAS 8 and 9. Create one in Manage with the API Keys application (search for &quot;API Keys&quot; in the menu).</div>
          </label>
        </div>
        ${servedByAppServer || isNative ? '' : '<div class="hint" style="margin:-6px 0 16px">Your Maximo server must allow this site (CORS), or run the app with <code>npm start</code> to use its proxy.</div>'}
        <label class="check ${servedByAppServer ? '' : 'hidden'}"><input id="proxy" type="checkbox" ${last.useProxy ?? true ? 'checked' : ''}>
          <span>Connect through the app server<small>Use this if Maximo blocks the browser (CORS).</small></span></label>
        <button class="btn" id="signIn" type="submit">Sign in</button>
        <div class="or">or</div>
        <button class="btn ghost" id="demo" type="button">Explore with demo data</button>
      </form>
    </div>`;

  const setAuth = (t) => {
    authType = t;
    app.querySelectorAll('[data-auth]').forEach((b) => b.classList.toggle('on', b.dataset.auth === t));
    app.querySelector('#pwFields').classList.toggle('hidden', t !== 'password');
    app.querySelector('#keyFields').classList.toggle('hidden', t !== 'apikey');
  };
  setAuth(authType);
  app.querySelectorAll('[data-auth]').forEach((b) => b.addEventListener('click', () => setAuth(b.dataset.auth)));
  app.querySelectorAll('[data-peek]').forEach((b) => b.addEventListener('click', () => {
    const i = app.querySelector('#' + b.dataset.peek);
    i.type = i.type === 'password' ? 'text' : 'password';
  }));

  const showError = (msg) => {
    app.querySelector('#loginError').innerHTML = msg ? `<div class="alert">${esc(msg)}</div>` : '';
  };
  const busy = (btn, on, label) => {
    btn.disabled = on;
    btn.innerHTML = on ? `<span class="spinner ${btn.classList.contains('ghost') ? 'dark' : ''}"></span> Connecting…` : label;
  };

  app.querySelector('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    const config = {
      baseUrl: app.querySelector('#url').value,
      authType,
      username: app.querySelector('#user').value.trim(),
      password: app.querySelector('#pass').value,
      apikey: app.querySelector('#apikey').value.trim(),
      useProxy: servedByAppServer && app.querySelector('#proxy').checked,
    };
    if (authType === 'password' && (!config.username || !config.password)) return showError('Enter your user name and password.');
    if (authType === 'apikey' && !config.apikey) return showError('Enter your API key.');
    const btn = app.querySelector('#signIn');
    busy(btn, true);
    try {
      const client = new MaximoClient(config);
      await client.login();
      state.client = client;
      config.baseUrl = client.baseUrl;
      config.route = client.route;
      localStorage.setItem(LAST, JSON.stringify({ baseUrl: client.baseUrl, authType, username: config.username, useProxy: config.useProxy }));
      saveSession(config);
      go('#/home');
    } catch (err) {
      showError(err instanceof MaximoError ? err.message : `Could not sign in: ${err.message}`);
      busy(btn, false, 'Sign in');
    }
  });

  app.querySelector('#demo').addEventListener('click', async (e) => {
    busy(e.currentTarget, true);
    const client = new DemoClient();
    await client.login();
    state.client = client;
    saveSession(null);
    go('#/home');
  });
}

/* ------------------------------------------------------------------ */
/* Shell pieces                                                        */
/* ------------------------------------------------------------------ */

const NAV = [
  ['home', 'Home', '#/home'],
  ['sr', 'Requests', '#/list/sr'],
  ['wo', 'Work', '#/list/wo'],
  ['asset', 'Assets', '#/list/asset'],
  ['more', 'More', null],
];

function nav(active) {
  return `<nav class="nav">${NAV.map(([k, label, href]) => `
    <button data-nav="${k}" ${href ? `data-href="${href}"` : ''} class="${k === active || (k === 'more' && ['location', 'pr', 'po'].includes(active)) ? 'on' : ''}">
      ${icon(k)}<span>${label}</span></button>`).join('')}</nav>`;
}

function bindNav() {
  app.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.href) go(b.dataset.href);
    else openMoreSheet();
  }));
}

function openSheet(html) {
  closeSheet();
  const back = document.createElement('div');
  back.className = 'backdrop';
  back.addEventListener('click', closeSheet);
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.innerHTML = `<div class="grip"></div>${html}`;
  document.body.append(back, sheet);
  return sheet;
}

function closeSheet() {
  document.querySelectorAll('.backdrop, .sheet').forEach((el) => el.remove());
}

function openMoreSheet() {
  const u = state.client.user || {};
  const sheet = openSheet(`
    <h3>More</h3>
    ${['location', 'pr', 'po'].map((k) => {
      const m = MODULES[k];
      return `<button class="option" data-go="#/list/${k}"><span class="tile-ico" style="background:${m.color}">${icon(m.icon)}</span>${m.title}</button>`;
    }).join('')}
    <div class="option" style="cursor:default"><span class="tile-ico" style="background:#4d5358">${icon('user')}</span>
      <div>${esc(u.displayname)}<div class="hint" style="margin:0">${esc(state.client.baseUrl)}</div></div></div>
    <button class="option" id="signOut" style="color:#da1e28"><span class="tile-ico" style="background:#da1e28">${icon('logout')}</span>Sign out</button>`);
  sheet.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  sheet.querySelector('#signOut').addEventListener('click', signOut);
}

/* ------------------------------------------------------------------ */
/* Home                                                                */
/* ------------------------------------------------------------------ */

function renderHome() {
  const u = state.client.user || {};
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const first = String(u.displayname || '').split(' ')[0];

  app.innerHTML = `
    <div class="screen">
      <header class="home-hero">
        <div class="row">
          <div class="logo"><img src="icons/icon.svg" alt="" style="width:34px;height:34px;border-radius:9px">Maximo Mobile</div>
          <button class="avatar" id="me" aria-label="Account">${esc(initials(u.displayname))}</button>
        </div>
        <h1>${greet}${first ? ', ' + esc(first) : ''}</h1>
        <p>${u.defsite ? `<span class="pill">Site ${esc(u.defsite)}</span>` : ''}${state.client.demo ? '<span class="pill">Demo mode</span>' : ''}</p>
      </header>
      <div class="section-title">Applications</div>
      <div class="tiles">
        ${MODULE_ORDER.map((k) => {
          const m = MODULES[k];
          return `<button class="tile" data-go="#/list/${k}">
            <span class="tile-ico" style="background:${m.color}">${icon(m.icon)}</span>
            <span><div class="tile-name">${m.title}</div><div class="tile-count" data-count="${k}">${countLabel(k)}</div></span>
          </button>`;
        }).join('')}
      </div>
      <div class="section-title">Quick actions</div>
      <div class="quick">
        <button class="btn" data-go="#/new/sr">${icon('plus')} New service request</button>
      </div>
    </div>
    ${nav('home')}`;

  app.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  app.querySelector('#me').addEventListener('click', openMoreSheet);
  bindNav();
  loadCounts();
}

function countLabel(k) {
  const c = state.counts[k];
  if (c === undefined) return '&nbsp;';
  if (c === null) return 'Open list';
  return `${c.toLocaleString()} record${c === 1 ? '' : 's'}`;
}

async function loadCounts() {
  const client = state.client;
  await Promise.all(MODULE_ORDER.map(async (k) => {
    try { state.counts[k] = await client.count(MODULES[k]); } catch { state.counts[k] = null; }
    const el = app.querySelector(`[data-count="${k}"]`);
    if (el && state.client === client) el.innerHTML = countLabel(k);
  }));
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

function renderList(mod) {
  const keep = state.list?.mod === mod.key ? state.list : null;
  const L = state.list = { mod: mod.key, search: keep?.search || '', status: keep?.status || '', page: 1, items: [], total: null, hasMore: false };

  app.innerHTML = `
    <div class="screen" style="--accent:${mod.color}">
      <div class="topbar">
        <button class="icon-btn" id="back" aria-label="Back">${icon('back')}</button>
        <h2>${mod.title}</h2>
        <button class="icon-btn" id="refresh" aria-label="Refresh">${icon('refresh')}</button>
      </div>
      <div class="search"><div class="input">${icon('search')}<input id="q" type="search" placeholder="Search ${mod.title.toLowerCase()}" value="${esc(L.search)}" enterkeyhint="search"></div></div>
      <div class="chips">
        <button class="chip ${L.status ? '' : 'on'}" data-status="">All</button>
        ${mod.statuses.map((s) => `<button class="chip ${L.status === s ? 'on' : ''}" data-status="${esc(s)}">${esc(s)}</button>`).join('')}
      </div>
      <div class="count-line" id="countLine"></div>
      <div class="list" id="list"></div>
      <div id="more"></div>
    </div>
    ${mod.canCreate ? `<button class="fab" data-go="#/new/${mod.key}" aria-label="New ${mod.short}">${icon('plus')}</button>` : ''}
    ${nav(mod.key)}`;

  app.querySelector('#back').addEventListener('click', () => go('#/home'));
  app.querySelector('#refresh').addEventListener('click', () => load(true));
  app.querySelector('.fab')?.addEventListener('click', () => go(`#/new/${mod.key}`));
  bindNav();

  let timer;
  app.querySelector('#q').addEventListener('input', (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { L.search = e.target.value.trim(); load(true); }, 400);
  });
  app.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => {
    L.status = b.dataset.status;
    app.querySelectorAll('[data-status]').forEach((c) => c.classList.toggle('on', c === b));
    load(true);
  }));

  let seq = 0;
  async function load(reset) {
    const my = ++seq;
    if (reset) { L.page = 1; L.items = []; }
    const listEl = app.querySelector('#list');
    const moreEl = app.querySelector('#more');
    if (reset) listEl.innerHTML = '<div class="skeleton"></div>'.repeat(4);
    else moreEl.innerHTML = '<div class="loading"><span class="spinner dark"></span></div>';
    try {
      const r = await state.client.list(mod, { search: L.search, status: L.status, page: L.page });
      if (my !== seq || state.list !== L) return;
      L.items.push(...r.items);
      L.total = r.total;
      L.hasMore = r.hasMore;
      drawList();
    } catch (err) {
      if (my !== seq) return;
      if (err.status === 401) { toast('Your session has expired. Please sign in again.', 'err'); return signOut(); }
      listEl.innerHTML = `<div class="alert">${esc(err.message)}</div>`;
      moreEl.innerHTML = '';
    }
  }

  function drawList() {
    const listEl = app.querySelector('#list');
    app.querySelector('#countLine').textContent = L.total != null
      ? `${L.total.toLocaleString()} result${L.total === 1 ? '' : 's'}` : '';
    if (!L.items.length) {
      listEl.innerHTML = `<div class="empty">${icon(mod.icon)}<div>No ${mod.title.toLowerCase()} found</div></div>`;
    } else {
      listEl.innerHTML = L.items.map((r) => {
        state.records.set(`${mod.key}:${r.href}`, r);
        const amount = mod.amount?.(r);
        const meta = mod.meta(r);
        return `<button class="item" data-href="${esc(r.href)}">
          <div class="item-main">
            <div class="item-top"><span class="item-id">${esc(r[mod.id])}</span>${badge(r.status)}</div>
            <div class="item-desc">${esc(r.description || '(no description)')}</div>
            <div class="item-sub"><span>${esc(mod.sub(r))}</span>
              ${amount != null && amount !== '' ? `<span class="amt">${fmtMoney(amount, r.currencycode)}</span>` : `<span>${/\d{4}-\d\d-\d\d/.test(meta) ? fmtDate(meta) : esc(meta)}</span>`}</div>
          </div>${icon('chevron')}
        </button>`;
      }).join('');
      listEl.querySelectorAll('[data-href]').forEach((b) => b.addEventListener('click', () => {
        go(`#/view/${mod.key}/${encodeURIComponent(b.dataset.href)}`);
      }));
    }
    const moreEl = app.querySelector('#more');
    moreEl.innerHTML = L.hasMore ? '<button class="btn secondary more-btn" id="loadMore">Load more</button>' : '';
    moreEl.querySelector('#loadMore')?.addEventListener('click', () => { L.page += 1; load(false); });
  }

  load(true);
}

/* ------------------------------------------------------------------ */
/* Detail                                                              */
/* ------------------------------------------------------------------ */

async function renderDetail(mod, href) {
  const cached = state.records.get(`${mod.key}:${href}`);
  if (!cached) return go(`#/list/${mod.key}`);

  const draw = (r, loadingFull) => {
    const amount = mod.amount?.(r);
    const shown = new Set(mod.fields.map((f) => f[0]));
    const extra = Object.entries(r).filter(([k, v]) =>
      !shown.has(k) && !k.startsWith('_') && !k.includes('href') && v !== null && typeof v !== 'object' && v !== '');
    app.innerHTML = `
      <div class="screen" style="--accent:${mod.color}">
        <div class="topbar">
          <button class="icon-btn" id="back" aria-label="Back">${icon('back')}</button>
          <h2>${mod.short} ${esc(r[mod.id])}</h2>
          ${loadingFull ? '<span class="spinner dark" style="margin-right:12px"></span>' : ''}
        </div>
        <div class="detail-head">
          <div class="kicker">${mod.title}${r.siteid ? ' · ' + esc(r.siteid) : ''}</div>
          <h3>${esc(r.description || '(no description)')}</h3>
          <div class="row">${badge(r.status)}${amount != null && amount !== '' ? `<span class="amt">${fmtMoney(amount, r.currencycode)}</span>` : ''}</div>
        </div>
        ${mod.nextStatuses ? `<div class="actions"><button class="btn" id="changeStatus">${icon('check')} Change status</button></div>` : ''}
        ${mod.key === 'asset' || mod.key === 'location' ? `<div class="actions"><button class="btn secondary" id="report">${icon('sr')} Report a problem here</button></div>` : ''}
        <div class="card"><h4>Details</h4><dl style="margin:0">
          ${mod.fields.filter(([k]) => k !== 'description' && r[k] !== undefined && r[k] !== '').map(([k, label, type]) =>
            `<div class="kv"><dt>${label}</dt><dd>${k === 'status' ? badge(r[k]) : fmtValue(r[k], type, r) || '—'}</dd></div>`).join('')}
        </dl></div>
        ${extra.length ? `<details class="card"><summary>All fields (${extra.length})</summary><dl style="margin:0">
          ${extra.sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) =>
            `<div class="kv"><dt>${esc(k)}</dt><dd>${/^\d{4}-\d\d-\d\dT/.test(v) ? fmtDate(v) : esc(v)}</dd></div>`).join('')}
        </dl></details>` : ''}
      </div>
      ${nav(mod.key)}`;
    app.querySelector('#back').addEventListener('click', () => history.length > 1 ? history.back() : go(`#/list/${mod.key}`));
    app.querySelector('#changeStatus')?.addEventListener('click', () => openStatusSheet(mod, r, (s) => {
      r.status = s; cached.status = s; draw(r, false);
    }));
    app.querySelector('#report')?.addEventListener('click', () => {
      state.prefill = { assetnum: mod.key === 'asset' ? r.assetnum : '', location: r.location || '', siteid: r.siteid || '' };
      go('#/new/sr');
    });
    bindNav();
  };

  draw(cached, true);
  try {
    const full = await state.client.get(mod, cached);
    if (location.hash.startsWith(`#/view/${mod.key}/`)) draw({ ...cached, ...full, href: cached.href }, false);
  } catch (err) {
    if (location.hash.startsWith(`#/view/${mod.key}/`)) draw(cached, false);
    toast(err.message, 'err');
  }
}

function openStatusSheet(mod, record, onDone) {
  let picked = '';
  const sheet = openSheet(`
    <h3>Change status</h3>
    <div class="hint" style="margin:-8px 0 14px">${mod.short} ${esc(record[mod.id])} is now ${badge(record.status)}</div>
    <div class="status-grid">${mod.nextStatuses.filter((s) => s !== record.status)
      .map((s) => `<button class="chip" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <label class="field"><span>Memo (optional)</span><div class="input"><input id="memo" maxlength="50"></div></label>
    <button class="btn" id="apply" disabled>Apply</button>`);
  sheet.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
    picked = b.dataset.s;
    sheet.querySelectorAll('[data-s]').forEach((c) => c.classList.toggle('on', c === b));
    sheet.querySelector('#apply').disabled = false;
  }));
  sheet.querySelector('#apply').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Saving…';
    try {
      await state.client.changeStatus(mod, record, picked, sheet.querySelector('#memo').value);
      closeSheet();
      toast(`Status changed to ${picked}`, 'ok');
      onDone(picked);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Apply';
      toast(err.message, 'err');
    }
  });
}

/* ------------------------------------------------------------------ */
/* New service request                                                 */
/* ------------------------------------------------------------------ */

function renderNewSR(mod) {
  const pre = state.prefill || {};
  state.prefill = null;
  let priority = 3;
  const site = pre.siteid || state.client.user?.defsite || '';

  app.innerHTML = `
    <div class="screen">
      <div class="topbar">
        <button class="icon-btn" id="back" aria-label="Back">${icon('back')}</button>
        <h2>New service request</h2>
      </div>
      <form class="form" id="srForm" novalidate>
        <div id="formError"></div>
        <label class="field"><span>Summary *</span><div class="input"><input id="desc" maxlength="100" placeholder="What's the problem?" required></div></label>
        <label class="field"><span>Details</span><div class="input"><textarea id="long" placeholder="Add more details for the technician"></textarea></div></label>
        <div class="field"><span>Priority</span>
          <div class="priority">${[[1, 'Urgent'], [2, 'High'], [3, 'Medium'], [4, 'Low']].map(([v, l]) =>
            `<button type="button" data-p="${v}" class="${v === priority ? 'on' : ''}">${l}</button>`).join('')}</div>
        </div>
        <label class="field"><span>Asset</span><div class="input">${icon('asset')}<input id="asset" autocapitalize="characters" value="${esc(pre.assetnum || '')}"></div></label>
        <label class="field"><span>Location</span><div class="input">${icon('location')}<input id="loc" autocapitalize="characters" value="${esc(pre.location || '')}"></div></label>
        <label class="field"><span>Site</span><div class="input"><input id="site" autocapitalize="characters" value="${esc(site)}"></div></label>
        <button class="btn" id="submit" type="submit">Submit request</button>
      </form>
    </div>`;

  app.querySelector('#back').addEventListener('click', () => history.length > 1 ? history.back() : go('#/list/sr'));
  app.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
    priority = Number(b.dataset.p);
    app.querySelectorAll('[data-p]').forEach((c) => c.classList.toggle('on', c === b));
  }));

  app.querySelector('#srForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = (id) => app.querySelector(id).value.trim();
    const err = app.querySelector('#formError');
    if (!v('#desc')) { err.innerHTML = '<div class="alert">Add a short summary of the problem.</div>'; return; }
    const body = { description: v('#desc'), reportedpriority: priority };
    if (v('#long')) body.description_longdescription = v('#long');
    if (v('#asset')) body.assetnum = v('#asset').toUpperCase();
    if (v('#loc')) body.location = v('#loc').toUpperCase();
    if (v('#site')) body.siteid = v('#site').toUpperCase();
    const btn = app.querySelector('#submit');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Submitting…';
    try {
      const created = await state.client.create(mod, body);
      toast(`Service request ${created?.[mod.id] || ''} created`, 'ok');
      state.list = null;
      state.counts = {};
      go('#/list/sr');
    } catch (ex) {
      err.innerHTML = `<div class="alert">${esc(ex.message)}</div>`;
      btn.disabled = false;
      btn.textContent = 'Submit request';
    }
  });
}

/* ------------------------------------------------------------------ */

restoreSession();
window.addEventListener('hashchange', route);
proxyCheck.finally(route);

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !isNative) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
