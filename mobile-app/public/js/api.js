// Maximo REST (OSLC JSON) client.
// Docs: https://ibm-maximo-dev.github.io/maximo-restapi-documentation/
//
// Auth options:
//   apikey  -> "apikey: <key>" header (recommended for MAS 8)
//   maxauth -> "maxauth: base64(user:password)" header (Maximo native auth only)
//
// Route: MAS 8 protects /maximo/oslc with its single sign-on, so requests there
// without a browser session get the MAS login page (HTML) back. /maximo/api is
// the same REST API without that container check, and is where API keys work.
// We try /api first and fall back to /oslc (older 7.6 systems without /api).
//
// When useProxy is on, requests go to /proxy/... on the dev server, which
// forwards them to the Maximo URL in the X-Maximo-Base header (avoids CORS).

export class MaximoError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function normalizeBaseUrl(input) {
  let url = (input || '').trim();
  if (!url) throw new MaximoError('Enter your Maximo URL');
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const u = new URL(url);
  const first = u.hostname.split('.')[0].toLowerCase();
  if (['home', 'admin', 'auth', 'api'].includes(first) && u.hostname.split('.').length > 2) {
    throw new MaximoError(
      `${u.hostname} looks like the MAS ${first} address, not Manage. Use the Manage URL, for example https://<workspace>.manage.<your domain>/maximo (open Manage from the MAS home page and copy the address up to /maximo).`,
    );
  }
  let path = u.pathname.replace(/\/+$/, '');
  // Accept a pasted UI link like https://host/maximo/ui/?event=loadapp...
  const i = path.toLowerCase().indexOf('/maximo');
  path = i >= 0 ? path.slice(0, i + '/maximo'.length) : path + '/maximo';
  return u.origin + path;
}

export class MaximoClient {
  constructor({ baseUrl, authType, apikey, username, password, useProxy, route }) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.authType = authType;
    this.apikey = apikey;
    this.username = username;
    this.password = password;
    this.useProxy = !!useProxy;
    this.route = route || 'api';
    this.user = null;
    this.site = '';      // chosen site: lists and new records use it ('' = all the user's sites)
    this.sites = [];     // [{ siteid, description, orgid }] the user may work in
  }

  url(path, params) {
    const root = this.useProxy ? '/proxy' : this.baseUrl;
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return `${root}/${this.route}/${path.replace(/^\//, '')}${qs}`;
  }

  // Turn a resource href from Maximo into a path we can call (direct or proxied).
  hrefPath(href) {
    const m = /\/(?:oslc|api)\/(os\/.+)$/.exec(href || '');
    if (!m) throw new MaximoError('This record has no link to open');
    return m[1].split('?')[0];
  }

  headers(extra = {}) {
    const h = { Accept: 'application/json', ...extra };
    if (this.authType === 'apikey') h.apikey = this.apikey;
    else h.maxauth = btoa(unescape(encodeURIComponent(`${this.username}:${this.password}`)));
    if (this.useProxy) h['X-Maximo-Base'] = this.baseUrl;
    return h;
  }

  // URL shown in error messages: no API key or password in it.
  shownUrl(path) {
    return `${this.baseUrl}/${this.route}/${path.replace(/^\//, '')}`;
  }

  async request(path, { method = 'GET', params, body, headers } = {}) {
    let res;
    try {
      res = await fetch(this.url(path, params), {
        method,
        headers: this.headers({ ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }),
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'omit',
      });
    } catch {
      throw new MaximoError(
        this.useProxy
          ? 'Cannot reach the app server. Is it still running?'
          : `Cannot reach ${this.baseUrl}. Check the URL and your network or VPN${location.protocol.startsWith('http') && !window.Capacitor?.isNativePlatform?.() ? ', or the server may block this site (CORS)' : ''}.`,
        0,
      );
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    const where = `${method} ${this.shownUrl(path)} → HTTP ${res.status}`;
    if (text && data === null) {
      // An HTML page: almost always the MAS / Maximo sign-in page.
      const e = new MaximoError(`Maximo sent a web page instead of data (${where}). This is usually the sign-in page.`, res.status);
      e.html = true;
      throw e;
    }
    if (!res.ok) {
      const err = data?.Error || data?.['oslc:Error'] || {};
      let msg = err.message || err['oslc:message'] || 'Request failed';
      if (res.status === 401) msg = `Sign-in was refused${err.message ? `: ${err.message}` : ''}. ${this.authType === 'apikey' ? 'Check that the API key is correct and active.' : 'Check your user name and password.'}`;
      throw new MaximoError(`${msg} (${where})`, res.status);
    }
    return data;
  }

  async login() {
    // Try /api first (works with API keys on MAS 8/9 and Maximo 7.6.1+), then /oslc.
    const routes = this.route === 'oslc' ? ['oslc', 'api'] : ['api', 'oslc'];
    let first;
    let who;
    for (const route of routes) {
      this.route = route;
      try {
        who = await this.request('whoami', { params: { lean: 1 } });
        break;
      } catch (e) {
        first ||= e;
        // Only another route can help with a sign-in page or a missing route.
        if (!(e.html || e.status === 404)) throw e;
      }
    }
    if (!who) {
      if (first.html && this.authType === 'password') {
        throw new MaximoError(
          'This server uses MAS single sign-on, which does not accept a user name and password from apps. '
          + 'Switch to "API key": create a key in Manage with the API Keys application and paste it here.',
        );
      }
      if (first.html) {
        throw new MaximoError(`${first.message} The API key was not accepted on /maximo/api or /maximo/oslc. Check that the key is active and that the URL is the Manage URL ending in /maximo.`);
      }
      throw first;
    }
    this.user = {
      personid: who.personid || who.userid || this.username,
      displayname: who.displayname || who.personid || this.username,
      defsite: who.defsite || who.insertSite || '',
      email: who.primaryemail || '',
    };
    return this.user;
  }

  listParams(mod, { search, status, page, pageSize = 20, countOnly } = {}) {
    const where = [mod.where, status && `status="${status}"`, this.site && `siteid="${this.site}"`].filter(Boolean);
    const p = {
      lean: 1,
      'oslc.select': mod.select.join(','),
      'oslc.pageSize': countOnly ? 1 : pageSize,
      'oslc.orderBy': mod.orderBy,
      collectioncount: 1,
    };
    if (page > 1) p.pageno = page;
    if (search) p['oslc.searchTerms'] = `"${search.replace(/"/g, '')}"`;
    if (where.length) p['oslc.where'] = where.join(' and ');
    return p;
  }

  async list(mod, opts = {}) {
    let data;
    try {
      data = await this.request(`os/${mod.os}`, { params: this.listParams(mod, opts) });
    } catch (e) {
      // Some object structures have no search attributes: fall back to a "like" on the key.
      if (!opts.search || e.status === 401) throw e;
      const s = opts.search.replace(/"/g, '');
      const p = this.listParams(mod, { ...opts, search: '' });
      p['oslc.where'] = [p['oslc.where'], `${mod.id}="%${s}%"`].filter(Boolean).join(' and ');
      data = await this.request(`os/${mod.os}`, { params: p });
    }
    const info = data?.responseInfo || {};
    return {
      items: data?.member || [],
      total: info.totalCount ?? null,
      hasMore: !!info.nextPage,
    };
  }

  async count(mod, status) {
    const r = await this.list(mod, { status, countOnly: true });
    return r.total ?? r.items.length;
  }

  async get(mod, record) {
    return this.request(this.hrefPath(record.href), { params: { lean: 1, 'oslc.select': '*' } });
  }

  async create(mod, data) {
    return this.request(`os/${mod.os}`, {
      method: 'POST',
      params: { lean: 1 },
      body: data,
      headers: { properties: [mod.id, 'status', 'href'].join(',') },
    });
  }

  async changeStatus(mod, record, status, memo) {
    await this.request(this.hrefPath(record.href), {
      method: 'POST',
      params: { lean: 1, action: 'wsmethod:changeStatus' },
      body: { status, memo: memo || '' },
      headers: { 'x-method-override': 'PATCH' },
    });
  }
}

/* ------------------------------------------------------------------ */
/* Shared admin key: users sign in by user ID                          */
/* ------------------------------------------------------------------ */
//
// The admin API key is used only to create a short-lived API key for the
// user who signs in (MXAPIAPIKEY, Maximo 7.6.1.1+ / MAS). Every other call
// then runs as that user, so Maximo applies the user's own security and site
// access, and records show the real user. The key is deleted at sign-out.
// Maximo has no API that checks a user's password with an API key, so the
// user ID itself is not proven: see docs/SHARED-ADMIN-KEY.md.

const USER_KEY_MINUTES = 720; // 12 hours

export async function verifyAdminKey(setup) {
  const admin = new MaximoClient({ ...setup, authType: 'apikey', apikey: setup.adminKey });
  await admin.login();
  return admin;
}

export async function signInWithUserId(setup, userid) {
  const uid = String(userid || '').trim().toUpperCase();
  if (!uid) throw new MaximoError('Enter your Maximo user ID.');
  if (!/^[A-Z0-9_.@\-]+$/.test(uid)) throw new MaximoError('That user ID has characters Maximo does not allow.');
  const admin = new MaximoClient({ ...setup, authType: 'apikey', apikey: setup.adminKey });

  // 1. Create a key for the user. If Maximo refuses (most often because the
  //    user already has a key), reuse the user's existing key instead.
  let key;
  let keyHref = '';
  let reused = false;
  try {
    const created = await admin.request('os/mxapiapikey', {
      method: 'POST',
      params: { lean: 1 },
      body: { userid: uid, expiration: USER_KEY_MINUTES },
      headers: { properties: '*' },
    });
    key = created?.apikey;
    keyHref = created?.href || '';
  } catch (e) {
    if (e.status === 401 || e.html) {
      throw new MaximoError('The admin API key in Server settings was not accepted. Ask your administrator to check it.');
    }
    const found = await admin.request('os/mxapiapikey', {
      params: { lean: 1, 'oslc.select': 'apikey,userid,expiration', 'oslc.where': `userid="${uid}"` },
    }).catch(() => null);
    key = found?.member?.[0]?.apikey;
    reused = !!key;
    if (!key) {
      throw new MaximoError(/BMXAA\d+E/.test(e.message)
        ? `Could not sign in as ${uid}: ${e.message}`
        : `${uid} is not a Maximo user, or the admin key cannot create API keys.`);
    }
  }
  if (!key) throw new MaximoError('Maximo did not return a key for this user. Make sure the APIKEY attribute is readable in the MXAPIAPIKEY object structure.');

  // 2. From here on, act as the user.
  const user = new MaximoClient({ ...setup, authType: 'apikey', apikey: key, route: admin.route });
  try {
    await user.login();
  } catch (e) {
    throw new MaximoError(`${uid} cannot sign in: ${e.message} The user may be inactive or blocked.`);
  }
  user.username = uid;
  user.keyInfo = { href: keyHref, reused };
  await user.loadSites();
  return user;
}

export async function revokeUserKey(setup, keyInfo) {
  if (!keyInfo?.href || keyInfo.reused) return;
  const admin = new MaximoClient({ ...setup, authType: 'apikey', apikey: setup.adminKey });
  await admin.request(admin.hrefPath(keyInfo.href), { method: 'DELETE' }).catch(() => {});
}

// Sites the user may work in. Uses the MXMOBILE_PROFILE automation script
// (docs/maximo/MXMOBILE_PROFILE.py) when it is installed; otherwise falls back
// to the user's default site.
MaximoClient.prototype.loadSites = async function loadSites() {
  let sites = [];
  try {
    const p = await this.request('script/MXMOBILE_PROFILE', { method: 'POST', params: { lean: 1 } });
    sites = (p?.sites || []).filter((x) => x?.siteid);
    if (p?.defsite && !this.user.defsite) this.user.defsite = p.defsite;
  } catch { /* script not installed */ }
  if (!sites.length && this.user.defsite) sites = [{ siteid: this.user.defsite, description: '', orgid: '' }];
  this.sites = sites;
  this.sitesFromScript = sites.length > 1 || (sites.length === 1 && sites[0].description !== '');
  this.site = sites.find((x) => x.siteid === this.user.defsite)?.siteid || sites[0]?.siteid || '';
  return sites;
};
