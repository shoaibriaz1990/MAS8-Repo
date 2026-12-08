// Maximo REST (OSLC JSON) client.
// Docs: https://ibm-maximo-dev.github.io/maximo-restapi-documentation/
//
// Auth options:
//   apikey  -> "apikey: <key>" header (recommended for MAS 8)
//   maxauth -> "maxauth: base64(user:password)" header (Maximo native auth only)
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
  let path = u.pathname.replace(/\/+$/, '');
  // Accept a pasted UI link like https://host/maximo/ui/?event=loadapp...
  const i = path.toLowerCase().indexOf('/maximo');
  path = i >= 0 ? path.slice(0, i + '/maximo'.length) : path + '/maximo';
  return u.origin + path;
}

export class MaximoClient {
  constructor({ baseUrl, authType, apikey, username, password, useProxy }) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.authType = authType;
    this.apikey = apikey;
    this.username = username;
    this.password = password;
    this.useProxy = !!useProxy;
    this.user = null;
  }

  url(path, params) {
    const root = this.useProxy ? '/proxy' : this.baseUrl;
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return `${root}/${path.replace(/^\//, '')}${qs}`;
  }

  // Turn a resource href from Maximo into a path we can call (direct or proxied).
  hrefPath(href) {
    const m = /\/(?:oslc|api)\/(os\/.+)$/.exec(href || '');
    if (!m) throw new MaximoError('This record has no link to open');
    return 'oslc/' + m[1].split('?')[0];
  }

  headers(extra = {}) {
    const h = { Accept: 'application/json', ...extra };
    if (this.authType === 'apikey') h.apikey = this.apikey;
    else h.maxauth = btoa(unescape(encodeURIComponent(`${this.username}:${this.password}`)));
    if (this.useProxy) h['X-Maximo-Base'] = this.baseUrl;
    return h;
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
          : 'Cannot reach Maximo. Check the URL, your network/VPN, or turn on "Use proxy" (CORS).',
        0,
      );
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    if (!res.ok) {
      const err = data?.Error || data?.['oslc:Error'] || {};
      let msg = err.message || err['oslc:message'] || `Maximo returned HTTP ${res.status}`;
      if (res.status === 401) msg = 'Sign-in failed. Check your user name, password or API key.';
      throw new MaximoError(msg, res.status);
    }
    if (text && data === null) {
      throw new MaximoError('Maximo returned a page instead of data. The URL may point to a login page; check it ends in /maximo.');
    }
    return data;
  }

  async login() {
    const who = await this.request('oslc/whoami', { params: { lean: 1 } });
    this.user = {
      personid: who.personid || who.userid || this.username,
      displayname: who.displayname || who.personid || this.username,
      defsite: who.defsite || who.insertSite || '',
      email: who.primaryemail || '',
    };
    return this.user;
  }

  listParams(mod, { search, status, page, pageSize = 20, countOnly } = {}) {
    const where = [mod.where, status && `status="${status}"`].filter(Boolean);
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
      data = await this.request(`oslc/os/${mod.os}`, { params: this.listParams(mod, opts) });
    } catch (e) {
      // Some object structures have no search attributes: fall back to a "like" on the key.
      if (!opts.search || e.status === 401) throw e;
      const s = opts.search.replace(/"/g, '');
      const p = this.listParams(mod, { ...opts, search: '' });
      p['oslc.where'] = [p['oslc.where'], `${mod.id}="%${s}%"`].filter(Boolean).join(' and ');
      data = await this.request(`oslc/os/${mod.os}`, { params: p });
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
    return this.request(`oslc/os/${mod.os}`, {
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
