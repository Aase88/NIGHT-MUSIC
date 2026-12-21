'use strict';

/*
 * Desktop re-implementation of the Android NMBridge embedded in NIGHT MUSIC.
 * Runs in the Electron main process; every method mirrors one JS interface
 * method and reports back to the page through window.__* callbacks.
 */

const fs = require('fs');
const path = require('path');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const NE = 'https://music.163.com';
const QQ_HOST_CHECK = 'https://u.y.qq.com/';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function now() {
  return Date.now();
}

function normDomain(d) {
  return String(d || '').trim().toLowerCase().replace(/^\./, '');
}

function errText(e) {
  if (!e) return '未知错误';
  if (e.name === 'TimeoutError' || (e.cause && e.cause.name === 'TimeoutError')) return '请求超时';
  const code = e.cause && e.cause.code;
  if (code === 'ENOTFOUND') return '无法解析域名';
  if (code === 'ECONNREFUSED') return '连接被拒绝';
  if (code === 'ECONNRESET') return '连接已重置';
  if (code === 'ETIMEDOUT') return '连接超时';
  if (code === 'CERT_HAS_EXPIRED') return '证书已过期';
  return String((e && e.message) || e);
}

function pathMatch(reqPath, cookiePath) {
  if (reqPath === cookiePath) return true;
  if (!reqPath.startsWith(cookiePath)) return false;
  if (cookiePath.endsWith('/')) return true;
  return reqPath[cookiePath.length] === '/';
}

class CookieJar {
  constructor(file) {
    this.file = file;
    this.cookies = [];
    this._saveTimer = null;
    this._load();
  }

  _load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      const list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.cookies) ? raw.cookies : [];
      this.cookies = list.filter((c) => c && c.name && c.domain);
    } catch (_) {
      this.cookies = [];
    }
  }

  _scheduleSave() {
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.flush();
    }, 300);
  }

  flush() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify({ version: 1, cookies: this.cookies }), 'utf8');
    } catch (_) {}
  }

  _remove(name, domain, cookiePath) {
    const d = normDomain(domain);
    const before = this.cookies.length;
    this.cookies = this.cookies.filter(
      (c) => !(c.name === name && c.domain === d && c.path === (cookiePath || '/'))
    );
    if (this.cookies.length !== before) this._scheduleSave();
  }

  add(c) {
    if (!c || !c.name) return;
    const domain = normDomain(c.domain);
    if (!domain) return;
    const cookiePath = c.path || '/';
    const expires = c.expires || null;
    if (expires && expires <= now()) {
      this._remove(c.name, domain, cookiePath);
      return;
    }
    const rec = {
      name: String(c.name),
      value: String(c.value == null ? '' : c.value),
      domain,
      path: cookiePath,
      secure: !!c.secure,
      hostOnly: c.hostOnly !== undefined ? !!c.hostOnly : false,
      expires,
    };
    const idx = this.cookies.findIndex(
      (x) => x.name === rec.name && x.domain === rec.domain && x.path === rec.path
    );
    if (idx >= 0) this.cookies[idx] = rec;
    else this.cookies.push(rec);
    this._scheduleSave();
  }

  addSetCookie(line, requestUrl) {
    if (!line) return;
    let u;
    try {
      u = new URL(requestUrl);
    } catch (_) {
      return;
    }
    const parts = String(line).split(';');
    const first = parts.shift() || '';
    const eq = first.indexOf('=');
    if (eq <= 0) return;
    const name = first.slice(0, eq).trim();
    const value = first.slice(eq + 1).trim();
    let domain = '';
    let cookiePath = '/';
    let expires = null;
    let maxAge = null;
    let secure = false;
    for (const seg of parts) {
      const i = seg.indexOf('=');
      const k = (i >= 0 ? seg.slice(0, i) : seg).trim().toLowerCase();
      const v = i >= 0 ? seg.slice(i + 1).trim() : '';
      if (k === 'domain') domain = normDomain(v);
      else if (k === 'path') cookiePath = v || '/';
      else if (k === 'expires') {
        const t = Date.parse(v);
        if (!Number.isNaN(t)) expires = t;
      } else if (k === 'max-age') {
        const n = parseInt(v, 10);
        if (Number.isFinite(n)) maxAge = n;
      } else if (k === 'secure') secure = true;
    }
    if (maxAge != null) expires = now() + maxAge * 1000;
    const hostOnly = !domain;
    if (!domain) domain = u.hostname.toLowerCase();
    if (!name) return;
    this.add({ name, value, domain, path: cookiePath, secure, hostOnly, expires });
  }

  /** Parse a plain "a=b; c=d" cookie string (e.g. NetEase's qr login response). */
  setCookieString(str, requestUrl) {
    let u;
    try {
      u = new URL(requestUrl);
    } catch (_) {
      return;
    }
    const host = u.hostname.toLowerCase();
    for (const seg of String(str || '').split(';')) {
      const s = seg.trim();
      if (!s) continue;
      const eq = s.indexOf('=');
      if (eq <= 0) continue;
      const name = s.slice(0, eq).trim();
      const value = s.slice(eq + 1).trim();
      if (/^(domain|path|expires|max-age|samesite|secure|httponly|priority|partitioned)$/i.test(name)) continue;
      this.add({ name, value, domain: host, path: '/', secure: u.protocol === 'https:', hostOnly: true, expires: null });
    }
  }

  /** Import a cookie record coming from an Electron session (login window). */
  importRecord(c) {
    if (!c || !c.name) return;
    const expires =
      c.expirationDate && Number.isFinite(c.expirationDate) ? Math.round(c.expirationDate * 1000) : null;
    this.add({
      name: c.name,
      value: c.value,
      domain: c.domain || '',
      path: c.path || '/',
      secure: !!c.secure,
      hostOnly: c.hostOnly !== undefined ? c.hostOnly : !String(c.domain || '').startsWith('.'),
      expires,
    });
  }

  getHeader(url) {
    let u;
    try {
      u = new URL(url);
    } catch (_) {
      return '';
    }
    const host = u.hostname.toLowerCase();
    const reqPath = u.pathname || '/';
    const t = now();
    const list = this.cookies.filter((c) => {
      if (!c || !c.name) return false;
      if (c.expires && c.expires <= t) return false;
      const dom = normDomain(c.domain);
      const match = c.hostOnly ? host === dom : host === dom || host.endsWith('.' + dom);
      if (!match) return false;
      if (c.secure && u.protocol !== 'https:') return false;
      return pathMatch(reqPath, c.path || '/');
    });
    list.sort((a, b) => (b.path || '/').length - (a.path || '/').length);
    return list.map((c) => `${c.name}=${c.value}`).join('; ');
  }

  getCookie(name, hostOrUrl) {
    let host = hostOrUrl;
    try {
      if (String(hostOrUrl).includes('://')) host = new URL(hostOrUrl).hostname;
    } catch (_) {}
    host = String(host || '').toLowerCase();
    const t = now();
    const hit = this.cookies.find((c) => {
      if (c.name !== name) return false;
      if (c.expires && c.expires <= t) return false;
      const dom = normDomain(c.domain);
      return c.hostOnly ? host === dom : host === dom || host.endsWith('.' + dom);
    });
    return hit ? hit.value : '';
  }

  findByHost(hostOrUrl) {
    let host = hostOrUrl;
    try {
      if (String(hostOrUrl).includes('://')) host = new URL(hostOrUrl).hostname;
    } catch (_) {}
    host = String(host || '').toLowerCase();
    const t = now();
    return this.cookies.filter((c) => {
      if (c.expires && c.expires <= t) return false;
      const dom = normDomain(c.domain);
      return c.hostOnly ? host === dom : host === dom || host.endsWith('.' + dom);
    });
  }
}

function cleanHeaders(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    if (!/^[A-Za-z0-9!#$%&'*+\-.^_`|~]+$/.test(k)) continue;
    if (v == null) continue;
    out[k] = Array.isArray(v) ? v.map(String).join(', ') : String(v);
  }
  return out;
}

function hash33(s) {
  let e = 0;
  for (let i = 0; i < s.length; i++) e = (e + ((e << 5) + s.charCodeAt(i))) & 0x7fffffff;
  return e;
}

class Bridge {
  constructor(opts) {
    this.dataDir = opts.dataDir;
    this.send = opts.send;
    this.fetchImpl = opts.fetchImpl || globalThis.fetch.bind(globalThis);
    this.jar = new CookieJar(path.join(this.dataDir, 'cookies.json'));
    this.onOpenLogin = opts.onOpenLogin || (() => {});
    this.onCloseLogin = opts.onCloseLogin || (() => {});
    this.netQr = null;
    this.qqQr = null;
    this.qqWebOpened = false;
    this.qqUin = '';
  }

  /** Try to recover the logged-in QQ number from the persisted cookies. */
  getQQNumericUin() {
    if (this.qqUin) return this.qqUin;
    for (const c of this.jar.cookies) {
      if (!c || !/qq\.com$/i.test(normDomain(c.domain))) continue;
      if (!/^(uin|p_uin|luin|l_uin)$/i.test(c.name)) continue;
      const m = String(c.value || '').match(/\d{5,}/);
      if (m) {
        this.qqUin = m[0].replace(/^0+/, '') || m[0];
        return this.qqUin;
      }
    }
    return '';
  }

  /** QQ Music now expects the logged-in uin in request bodies, not just cookies. */
  rewriteQQBody(data) {
    if (typeof data !== 'string' || !data.trim().startsWith('{')) return data;
    const uin = this.getQQNumericUin();
    if (!uin) return data;
    try {
      const j = JSON.parse(data);
      let changed = false;
      const walk = (o) => {
        if (!o || typeof o !== 'object') return;
        if (Array.isArray(o)) {
          for (const x of o) walk(x);
          return;
        }
        for (const k of Object.keys(o)) {
          if (k === 'uin' && (o[k] === 0 || o[k] === '0' || o[k] === '')) {
            o[k] = uin;
            changed = true;
          } else {
            walk(o[k]);
          }
        }
      };
      walk(j);
      return changed ? JSON.stringify(j) : data;
    } catch (_) {
      return data;
    }
  }

  emit(fn, ...args) {
    try {
      this.send('nm:call', { fn, args });
    } catch (_) {}
  }

  /* ---------------------------- HTTP core ---------------------------- */

  async request(url, opts = {}) {
    const maxRedirects = opts.followRedirects === false ? 0 : 6;
    let currentUrl = String(url);
    let method = String(opts.method || 'GET').toUpperCase();
    let body = opts.body;
    const headers = {
      'User-Agent': opts.userAgent || UA,
      Accept: '*/*',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      ...cleanHeaders(opts.headers),
    };
    const timeout = opts.timeout || 15000;
    if (body != null && typeof body !== 'string' && !Buffer.isBuffer(body)) body = String(body);

    for (let hop = 0; hop <= maxRedirects; hop++) {
      let u;
      try {
        u = new URL(currentUrl);
      } catch (_) {
        throw new Error('无效的地址');
      }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('仅支持 http/https');

      const reqHeaders = { ...headers };
      const cookie = this.jar.getHeader(currentUrl);
      if (cookie) {
        reqHeaders.Cookie = reqHeaders.Cookie ? reqHeaders.Cookie + '; ' + cookie : cookie;
      }
      const init = {
        method,
        headers: reqHeaders,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeout),
      };
      if (body != null && method !== 'GET' && method !== 'HEAD') init.body = body;
      const res = await this.fetchImpl(currentUrl, init);

      let setCookies = [];
      try {
        if (typeof res.headers.getSetCookie === 'function') setCookies = res.headers.getSetCookie();
        else {
          const single = res.headers.get('set-cookie');
          if (single) setCookies = [single];
        }
      } catch (_) {}
      for (const line of setCookies) this.jar.addSetCookie(line, currentUrl);

      const loc = res.headers.get('location');
      if (loc && [301, 302, 303, 307, 308].includes(res.status) && hop < maxRedirects) {
        let next;
        try {
          next = new URL(loc, currentUrl).href;
        } catch (_) {
          next = loc;
        }
        if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
          method = 'GET';
          body = undefined;
          for (const k of Object.keys(reqHeaders)) {
            if (k.toLowerCase() === 'content-type' || k.toLowerCase() === 'content-length') delete reqHeaders[k];
          }
        }
        headers.Referer = currentUrl;
        try {
          await res.arrayBuffer();
        } catch (_) {}
        currentUrl = next;
        continue;
      }

      let text = null;
      let buffer = null;
      if (opts.binary) buffer = Buffer.from(await res.arrayBuffer());
      else text = await res.text();
      return { status: res.status, ok: res.status >= 200 && res.status < 300, headers: res.headers, text, buffer, url: currentUrl };
    }
    throw new Error('重定向次数过多');
  }

  async requestOk(url, opts) {
    const res = await this.request(url, opts);
    if (res.status >= 400) throw new Error('HTTP ' + res.status);
    return res;
  }

  async apiCall(apiPath, query, timeout = 15000) {
    const res = await this.requestOk(NE + apiPath, {
      method: 'POST',
      headers: { Referer: NE + '/', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: query || '',
      timeout,
    });
    return res.text;
  }

  async kgGet(url, timeout = 15000) {
    return this.requestOk(url, {
      method: 'GET',
      headers: { Referer: 'https://www.kugou.com/' },
      timeout,
    });
  }

  async qqGet(url, timeout = 15000) {
    return this.requestOk(url, {
      method: 'GET',
      headers: { Referer: 'https://y.qq.com/' },
      timeout,
    });
  }

  async qqPost(url, body, timeout = 15000) {
    return this.requestOk(url, {
      method: 'POST',
      headers: { Referer: 'https://y.qq.com/', Origin: 'https://y.qq.com', 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      timeout,
    });
  }

  /* ---------------------------- NMBridge.api ---------------------------- */

  async handleApi({ path: apiPath, query, cb }) {
    try {
      if (typeof apiPath !== 'string' || !apiPath.startsWith('/')) throw new Error('接口路径无效');
      const text = await this.apiCall(apiPath, typeof query === 'string' ? query : String(query == null ? '' : query));
      this.emit('__apiResult', cb, text, null);
    } catch (e) {
      this.emit('__apiResult', cb, '', errText(e));
    }
  }

  /* ---------------------------- NMBridge.req ---------------------------- */

  async handleReq({ url, data, referer, cb }) {
    try {
      if (typeof url !== 'string') throw new Error('地址无效');
      const method = data && String(data).length ? 'POST' : 'GET';
      const headers = {};
      if (referer) headers.Referer = String(referer);
      if (method === 'POST') headers['Content-Type'] = 'application/x-www-form-urlencoded';
      if (/^https?:\/\/([^/]+\.)?qq\.com\//i.test(url)) headers.Origin = 'https://y.qq.com';
      let sendBody = method === 'POST' ? String(data) : undefined;
      if (method === 'POST' && /^https?:\/\/([^/]+\.)?qq\.com\//i.test(url)) {
        sendBody = this.rewriteQQBody(sendBody);
      }
      const res = await this.request(url, {
        method,
        headers,
        body: sendBody,
        timeout: 15000,
      });

      if (cb === 'qqsearch') {
        let out = res.text || '';
        let list = [];
        try {
          const j = JSON.parse(out);
          const req = j.req || j.req_1 || {};
          list = (((req.data || {}).body || {}).song || {}).list || [];
        } catch (_) {}
        if (!list.length) {
          let kw = '';
          try {
            const j = JSON.parse(String(data));
            const req = j.req || j.req_1 || {};
            kw = (req.param && req.param.query) || '';
          } catch (_) {}
          if (!kw) {
            const m = /["']query["']\s*:\s*["']([^"']+)["']/.exec(String(data));
            if (m) kw = m[1];
          }
          if (kw) {
            try {
              const fb = await this.qqSmartSearch(kw);
              if (fb && fb.length) {
                out = JSON.stringify({ code: 0, req: { data: { body: { song: { list: fb } } } } });
              }
            } catch (_) {}
          }
        }
        this.emit('__apiResult', cb, out, null);
        return;
      }

      if (res.status >= 400) throw new Error('HTTP ' + res.status);
      this.emit('__apiResult', cb, res.text || '', null);
    } catch (e) {
      this.emit('__apiResult', cb, '', errText(e));
    }
  }

  async qqSmartSearch(keyword) {
    const url =
      'https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?key=' +
      encodeURIComponent(keyword) +
      '&format=json&inCharset=utf8&outCharset=utf-8&platform=yqq';
    const res = await this.qqGet(url, 12000);
    let j;
    try {
      j = JSON.parse(res.text);
    } catch (_) {
      return [];
    }
    const items = (((j.data || {}).song || {}).itemlist || []).slice(0, 10);
    return Promise.all(
      items.map(async (x) => {
        const base = {
          mid: x.mid,
          id: x.id ? Number(x.id) || x.id : undefined,
          name: x.name || '',
          singer: [{ name: x.singer || '' }],
          album: { mid: '', name: '' },
          interval: 0,
          action: {},
        };
        try {
          const d = await this.qqGet(
            'https://c.y.qq.com/v8/fcg-bin/fcg_play_single_song.fcg?songmid=' +
              encodeURIComponent(x.mid) +
              '&format=json&platform=yqq&needNewCode=1',
            10000
          );
          const song = ((JSON.parse(d.text).data || [])[0]) || {};
          if (song.name) base.name = song.name;
          if (Array.isArray(song.singer) && song.singer.length) {
            base.singer = song.singer.map((s) => ({ name: s.name || '' }));
          }
          if (song.album) base.album = { mid: song.album.mid || '', name: song.album.name || '' };
          if (song.interval) base.interval = song.interval;
          if (song.id) base.id = song.id;
          if (song.action) base.action = song.action;
        } catch (_) {}
        return base;
      })
    );
  }

  /* ------------------------- NMBridge.httpFetch ------------------------- */

  async handleHttpFetch({ url, method, headersJson, body, id }) {
    try {
      if (typeof url !== 'string') throw new Error('地址无效');
      let headers = {};
      try {
        headers = JSON.parse(String(headersJson || '{}')) || {};
      } catch (_) {
        headers = {};
      }
      const m = String(method || 'GET').toUpperCase();
      const res = await this.request(url, {
        method: m,
        headers: cleanHeaders(headers),
        body: m === 'GET' || m === 'HEAD' ? undefined : body == null ? '' : String(body),
        timeout: 20000,
      });
      if (res.status >= 400) throw new Error('HTTP ' + res.status);
      this.emit('__httpCb', id, res.text || '', null);
    } catch (e) {
      this.emit('__httpCb', id, '', errText(e));
    }
  }

  /* ---------------------------- Kugou bridge ---------------------------- */

  async handleKgSearch({ keyword, kw, cb }) {
    try {
      const k = String(keyword != null ? keyword : kw != null ? kw : '');
      const url =
        'https://songsearch.kugou.com/song_search_v2?keyword=' +
        encodeURIComponent(k) +
        '&page=1&pagesize=20&platform=WebFilter&userid=-1&clientver=2000&iscorrection=1&privilege_filter=0&filter=10&token=&appid=1014';
      const res = await this.kgGet(url, 15000);
      this.emit('__apiResult', cb, res.text || '', null);
    } catch (e) {
      this.emit('__apiResult', cb, '', errText(e));
    }
  }

  async handleKgUrl({ hash, cb }) {
    try {
      if (!hash) throw new Error('缺少歌曲哈希');
      const url = 'https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=' + encodeURIComponent(hash);
      const res = await this.kgGet(url, 15000);
      this.emit('__apiResult', cb, res.text || '', null);
    } catch (e) {
      this.emit('__apiResult', cb, '', errText(e));
    }
  }

  async handleKgLyric({ hash, cb }) {
    try {
      if (!hash) throw new Error('缺少歌曲哈希');
      const s = await this.kgGet(
        'https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=&duration=&hash=' + encodeURIComponent(hash),
        12000
      );
      let candidates = [];
      try {
        candidates = JSON.parse(s.text).candidates || [];
      } catch (_) {}
      const c = candidates[0];
      if (!c) {
        this.emit('__apiResult', cb, JSON.stringify({ content: '' }), null);
        return;
      }
      const d = await this.kgGet(
        'https://lyrics.kugou.com/download?ver=1&client=pc&id=' +
          encodeURIComponent(c.id) +
          '&accesskey=' +
          encodeURIComponent(c.accesskey) +
          '&fmt=lrc&charset=utf8',
        12000
      );
      let content = '';
      try {
        const j = JSON.parse(d.text);
        content = j.content || '';
        if (content) content = Buffer.from(content, 'base64').toString('utf8');
      } catch (_) {}
      this.emit('__apiResult', cb, JSON.stringify({ content }), null);
    } catch (e) {
      this.emit('__apiResult', cb, '', errText(e));
    }
  }

  /* ----------------------------- QR login ----------------------------- */

  stopQr() {
    if (this.netQr) {
      this.netQr.stopped = true;
      if (this.netQr.timer) clearTimeout(this.netQr.timer);
      this.netQr = null;
    }
    if (this.qqQr) {
      this.qqQr.stopped = true;
      if (this.qqQr.timer) clearTimeout(this.qqQr.timer);
      this.qqQr = null;
    }
    this.qqWebOpened = false;
    try {
      this.onCloseLogin();
    } catch (_) {}
  }

  startQr(plat) {
    this.stopQr();
    const job = { stopped: false, timer: null, lastCode: null, errors: 0, plat };
    this.netQr = job;
    this.runNetQr(plat, job).catch((e) => {
      if (job.stopped) return;
      job.stopped = true;
      this.netQr = null;
      this.emit('__qrState', plat, 0, '申请二维码失败：' + errText(e), '', '', '');
    });
  }

  async runNetQr(plat, job) {
    const res = await this.request(NE + '/api/login/qrcode/unikey', {
      method: 'POST',
      headers: { Referer: NE + '/', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'type=1',
      timeout: 12000,
    });
    if (job.stopped) return;
    if (res.status >= 400) throw new Error('HTTP ' + res.status);
    let j;
    try {
      j = JSON.parse(res.text);
    } catch (_) {
      throw new Error('接口返回异常');
    }
    const key = j.unikey || (j.data && j.data.unikey) || '';
    if (!key) throw new Error(j.message || j.msg || '申请二维码失败');
    this.emit('__qrKey', plat, key, NE + '/login?codekey=' + encodeURIComponent(key));
    this.pollNetQr(plat, job, key);
  }

  pollNetQr(plat, job, key) {
    const tick = async () => {
      if (job.stopped) return;
      try {
        const res = await this.request(
          NE + '/api/login/qrcode/client/login?type=1&key=' + encodeURIComponent(key),
          { method: 'GET', headers: { Referer: NE + '/' }, timeout: 12000 }
        );
        if (job.stopped) return;
        let j;
        try {
          j = JSON.parse(res.text);
        } catch (_) {
          throw new Error('查询接口返回异常');
        }
        const code = Number(j.code);
        const msg = j.message || j.msg || '';
        job.errors = 0;

        if (code === 803) {
          const cookie = j.cookie || (j.data && j.data.cookie) || this.jar.getHeader(NE + '/');
          if (cookie) this.jar.setCookieString(cookie, NE + '/');
          let nickname = '';
          let avatar = '';
          try {
            const p = await this.apiCall('/api/nuser/account/get', '', 12000);
            const pj = JSON.parse(p);
            const prof = pj.profile || (pj.data && pj.data.profile) || {};
            nickname = prof.nickname || '';
            avatar = prof.avatarUrl || '';
          } catch (_) {}
          if (job.stopped) return;
          job.stopped = true;
          if (this.netQr === job) this.netQr = null;
          this.emit('__qrState', plat, 803, msg || '授权登录成功', cookie || this.jar.getHeader(NE + '/'), nickname, avatar);
          return;
        }

        if (code === 801 || code === 802) {
          if (code !== job.lastCode) {
            job.lastCode = code;
            this.emit('__qrState', plat, code, msg, '', '', '');
          }
          job.timer = setTimeout(tick, 2000);
          return;
        }

        job.stopped = true;
        if (this.netQr === job) this.netQr = null;
        this.emit('__qrState', plat, Number.isFinite(code) ? code : 0, msg || '二维码登录失败', '', '', '');
      } catch (e) {
        if (job.stopped) return;
        job.errors++;
        if (job.errors >= 3) {
          job.stopped = true;
          if (this.netQr === job) this.netQr = null;
          this.emit('__qrState', plat, 0, '二维码状态查询失败：' + errText(e), '', '', '');
        } else {
          job.timer = setTimeout(tick, 2000);
        }
      }
    };
    job.timer = setTimeout(tick, 1500);
  }

  startQqQr() {
    this.stopQr();
    const job = { stopped: false, timer: null, lastCode: null, errors: 0 };
    this.qqQr = job;
    this.qqWebOpened = false;
    this.runQqQr(job).catch((e) => {
      if (job.stopped) return;
      this.qqFail(job, errText(e), true);
    });
  }

  async runQqQr(job) {
    const res = await this.request(
      'https://ptlogin2.y.qq.com/ptqrshow?appid=716027609&e=2&l=M&s=3&d=72&v=4&t=' + now(),
      { method: 'GET', binary: true, headers: { Referer: 'https://xui.ptlogin2.qq.com/' }, timeout: 12000 }
    );
    if (job.stopped) return;
    if (res.status >= 400) throw new Error('HTTP ' + res.status);
    const buf = res.buffer;
    if (!buf || buf.length < 100) throw new Error('二维码图片获取失败');
    let qrsig = '';
    try {
      const found = this.jar.cookies.find((c) => c.name === 'qrsig' && c.value);
      if (found) qrsig = found.value;
    } catch (_) {}
    if (!qrsig) throw new Error('二维码凭证缺失');
    // Make the qrsig cookie usable for the polling host explicitly.
    this.jar.add({ name: 'qrsig', value: qrsig, domain: 'ptlogin2.qq.com', path: '/', secure: true, hostOnly: true, expires: now() + 180000 });
    this.emit('__qqQrImg', buf.toString('base64'));

    const tick = async () => {
      if (job.stopped) return;
      try {
        const url =
          'https://ptlogin2.qq.com/ptqrlogin?u1=' +
          encodeURIComponent('https://graph.qq.com/oauth2.0/login') +
          '&ptqrtoken=' +
          hash33(qrsig) +
          '&ptredirect=1&h=1&t=1&g=1&from_ui=1&ptlang=2052&action=0-0-' +
          now() +
          '&js_ver=20102616&js_type=1&login_sig=&pt_uistyle=40&aid=716027609&daid=383&pt_3rd_aid=0&has_onekey=1';
        const res = await this.request(url, {
          method: 'GET',
          headers: { Referer: 'https://xui.ptlogin2.qq.com/' },
          timeout: 12000,
        });
        if (job.stopped) return;
        if (res.status === 403) throw new Error('QQ 扫码接口受限（HTTP 403）');
        const text = res.text || '';
        const m = /ptuiCB\('(-?\d+)','\d+','([^']*)','[^']*','([^']*)'(?:,'([^']*)')?\)/.exec(text);
        if (!m) throw new Error('QQ 扫码返回异常');
        job.errors = 0;
        const code = Number(m[1]);
        const redirect = m[2] || '';
        const msg = m[3] || '';
        const uin = m[4] || '';
        if (code === 66 || code === 67) {
          if (code !== job.lastCode) {
            job.lastCode = code;
            this.emit('__qqQrState', code, msg, uin);
          }
          job.timer = setTimeout(tick, 2000);
          return;
        }
        if (code === 0) {
          if (redirect) {
            try {
              await this.request(redirect, {
                method: 'GET',
                headers: { Referer: 'https://xui.ptlogin2.qq.com/' },
                timeout: 12000,
              });
            } catch (_) {}
          }
          if (job.stopped) return;
          job.stopped = true;
          if (this.qqQr === job) this.qqQr = null;
          if (uin) {
            const um = String(uin).match(/\d{5,}/);
            if (um) this.qqUin = um[0].replace(/^0+/, '') || um[0];
          }
          this.emit('__qqQrState', 0, msg || '登录成功', uin);
          return;
        }
        if (code === 65) {
          job.stopped = true;
          if (this.qqQr === job) this.qqQr = null;
          this.emit('__qqQrState', 65, msg || '二维码已过期，请重新打开', uin);
          return;
        }
        // "提交参数错误" etc. means the endpoint rejected the desktop QR flow.
        this.qqFail(job, msg || 'QQ 扫码失败（' + code + '）', true);
      } catch (e) {
        if (job.stopped) return;
        job.errors++;
        if (job.errors >= 2) this.qqFail(job, errText(e), true);
        else job.timer = setTimeout(tick, 1500);
      }
    };
    job.timer = setTimeout(tick, 1800);
  }

  qqFail(job, msg, fallbackToWeb) {
    if (job.stopped) return;
    job.stopped = true;
    if (this.qqQr === job) this.qqQr = null;
    this.emit('__qqQrState', -1, msg, '');
    if (fallbackToWeb && !this.qqWebOpened) {
      this.qqWebOpened = true;
      try {
        this.onOpenLogin('qq');
      } catch (_) {}
    }
  }

  login(plat) {
    this.stopQr();
    try {
      this.onOpenLogin(String(plat || 'netease'));
    } catch (_) {}
  }

  /** Called by the main process after the web-login window produced cookies. */
  acceptWebLogin(plat, cookieRecords) {
    for (const c of cookieRecords || []) {
      try {
        this.jar.importRecord(c);
      } catch (_) {}
    }
    if (plat === 'qq') {
      this.qqUin = '';
      this.getQQNumericUin();
    }
    const url = plat === 'qq' ? 'https://y.qq.com/' : plat === 'netease' ? NE + '/' : 'https://www.kugou.com/';
    const cookie = this.jar.getHeader(url);
    this.emit('__onWebLogin', plat, cookie);
  }

  dispose() {
    this.stopQr();
    try {
      this.jar.flush();
    } catch (_) {}
  }
}

module.exports = { Bridge, CookieJar, UA, hash33, cleanHeaders };
