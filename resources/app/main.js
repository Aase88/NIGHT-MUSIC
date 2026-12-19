'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  protocol,
  session,
  dialog,
  shell,
  Menu,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { Bridge, UA } = require('./bridge');

const APP_NAME = 'NIGHT MUSIC';
const APP_ORIGIN = 'app://nightmusic';

/* ------------------------------ arguments ------------------------------ */

function argValue(name) {
  const prefix = name + '=';
  const hit = process.argv.find((a) => a === name || a.startsWith(prefix));
  if (!hit) return null;
  if (hit === name) return true;
  return hit.slice(prefix.length);
}

const SMOKE_DIR = process.env.NM_SMOKE_DIR || (typeof argValue('--smoke-dir') === 'string' ? argValue('--smoke-dir') : '');
const DATA_DIR_OVERRIDE =
  process.env.NM_DATA_DIR || (typeof argValue('--data-dir') === 'string' ? argValue('--data-dir') : '');
const IS_SMOKE = !!SMOKE_DIR;
const IS_PACKAGED = app.isPackaged;

app.setName(APP_NAME);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (IS_SMOKE) app.disableHardwareAcceleration();

// Local assets are exposed under a stable, secure custom origin so that
// localStorage / IndexedDB settings survive restarts.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
      codeCache: true,
    },
  },
]);

/* ------------------------------ paths ------------------------------ */

const APP_DIR = __dirname;
const ASSETS_ROOT = path.resolve(APP_DIR, 'assets', 'www');
const ICON_PATH = path.join(APP_DIR, 'assets', 'icon.ico');

function userDataDir() {
  if (DATA_DIR_OVERRIDE) return path.resolve(DATA_DIR_OVERRIDE);
  try {
    return path.join(app.getPath('appData'), APP_NAME);
  } catch (_) {
    return path.join(APP_DIR, '..', 'data');
  }
}

try {
  const dir = userDataDir();
  fs.mkdirSync(dir, { recursive: true });
  app.setPath('userData', dir);
  if (IS_SMOKE) {
    app.setPath('logs', path.join(dir, 'logs'));
    app.setPath('crashDumps', path.join(dir, 'crashDumps'));
  }
} catch (_) {}

/* --------------------------- gated startup --------------------------- */

let mainWindow = null;
let bridge = null;
let loginWindow = null;
let loginPoller = null;
let loginTimeout = null;
let smokeLogs = [];
let smokeDone = false;
let canStart = true;

if (!IS_SMOKE) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    canStart = false;
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });
  }
}

/* ------------------------------ helpers ------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.lrc': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

function registerAssetProtocol() {
  protocol.handle('app', async (request) => {
    try {
      const u = new URL(request.url);
      if (u.host !== 'nightmusic') return new Response('Not Found', { status: 404 });
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405 });
      }
      let rel = decodeURIComponent(u.pathname || '/');
      if (rel === '/' || rel === '') rel = '/index.html';
      if (rel === '/favicon.ico') {
        const iconFile = path.join(ASSETS_ROOT, 'icons', 'logo_night.png');
        try {
          const iconBuf = await fs.promises.readFile(iconFile);
          return new Response(iconBuf, {
            status: 200,
            headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' },
          });
        } catch (_) {}
      }
      const root = path.resolve(ASSETS_ROOT);
      const file = path.resolve(root, '.' + rel);
      if (file !== root && !file.startsWith(root + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      let st;
      try {
        st = await fs.promises.stat(file);
      } catch (_) {
        return new Response('Not Found', { status: 404 });
      }
      if (!st.isFile()) return new Response('Not Found', { status: 404 });
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const headers = {
        'Content-Type': type,
        'Content-Length': String(st.size),
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
      };
      if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
      const buf = await fs.promises.readFile(file);
      return new Response(buf, { status: 200, headers });
    } catch (e) {
      return new Response('Error', { status: 500 });
    }
  });
}

function closeLoginWindow() {
  if (loginPoller) {
    clearInterval(loginPoller);
    loginPoller = null;
  }
  if (loginTimeout) {
    clearTimeout(loginTimeout);
    loginTimeout = null;
  }
  const w = loginWindow;
  loginWindow = null;
  if (w && !w.isDestroyed()) {
    try {
      w.close();
    } catch (_) {}
  }
}

function openLoginWindow(platform) {
  const cfgMap = {
    netease: {
      url: 'https://music.163.com/#/login',
      title: '网易云音乐 · 登录',
      check: (c) => c.some((x) => x.name === 'MUSIC_U'),
    },
    qq: {
      url: 'https://y.qq.com/',
      title: 'QQ 音乐 · 登录',
      check: (c) => c.some((x) => x.name === 'qm_keyst' || x.name === 'qqmusic_key'),
    },
    kugou: {
      url: 'https://www.kugou.com/',
      title: '酷狗音乐 · 登录',
      check: (c) => c.some((x) => x.name === 'KuGoo' || x.name === 'kg_mid'),
    },
  };
  const cfg = cfgMap[platform] || cfgMap.netease;
  closeLoginWindow();

  const win = new BrowserWindow({
    parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
    width: 620,
    height: 820,
    minWidth: 460,
    minHeight: 600,
    title: cfg.title,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    webPreferences: {
      partition: 'persist:nightmusic-login',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  loginWindow = win;
  try {
    win.setMenuBarVisibility(false);
    win.webContents.setUserAgent(UA);
  } catch (_) {}
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) {
      try {
        win.loadURL(url);
      } catch (_) {}
    }
    return { action: 'deny' };
  });
  win.on('closed', () => {
    if (loginWindow === win) loginWindow = null;
    if (loginPoller) {
      clearInterval(loginPoller);
      loginPoller = null;
    }
    if (loginTimeout) {
      clearTimeout(loginTimeout);
      loginTimeout = null;
    }
  });

  win.loadURL(cfg.url).catch(() => {});

  loginPoller = setInterval(async () => {
    if (!loginWindow || loginWindow.isDestroyed()) return;
    let cookies = [];
    try {
      cookies = await loginWindow.webContents.session.cookies.get({});
    } catch (_) {
      return;
    }
    let ok = false;
    try {
      ok = cfg.check(cookies);
    } catch (_) {}
    if (!ok) return;
    if (loginPoller) {
      clearInterval(loginPoller);
      loginPoller = null;
    }
    if (loginTimeout) {
      clearTimeout(loginTimeout);
      loginTimeout = null;
    }
    if (bridge) {
      try {
        bridge.acceptWebLogin(platform, cookies);
      } catch (_) {}
    }
    const w = loginWindow;
    loginWindow = null;
    if (w && !w.isDestroyed()) {
      try {
        w.close();
      } catch (_) {}
    }
  }, 1200);

  loginTimeout = setTimeout(() => {
    closeLoginWindow();
  }, 5 * 60 * 1000);
}

async function openExternalUrl(url, referer) {
  let target = String(url || '');
  if (!target) return;
  if (/^mqqapi:/i.test(target)) {
    try {
      await shell.openExternal(target);
      return;
    } catch (_) {}
    target = /^https?:/i.test(String(referer || '')) ? String(referer) : 'https://qm.qq.com/';
  }
  if (/^https?:/i.test(target)) {
    try {
      await shell.openExternal(target);
    } catch (_) {}
  }
}

async function pickSource() {
  try {
    const opts = {
      title: '导入本地音源脚本 (.js)',
      properties: ['openFile'],
      filters: [
        { name: 'JavaScript 音源脚本', extensions: ['js'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    };
    const res = mainWindow
      ? await dialog.showOpenDialog(mainWindow, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || !res.filePaths || !res.filePaths[0]) return;
    const file = res.filePaths[0];
    let code;
    try {
      const st = await fs.promises.stat(file);
      if (st.size > 4 * 1024 * 1024) throw new Error('脚本过大（超过 4MB）');
      code = await fs.promises.readFile(file, 'utf8');
    } catch (e) {
      if (bridge) bridge.emit('__onSrcError', e.message || String(e));
      return;
    }
    if (bridge) bridge.emit('__onSourceScript', path.basename(file), code);
  } catch (e) {
    if (bridge) {
      try {
        bridge.emit('__onSrcError', e.message || String(e));
      } catch (_) {}
    }
  }
}

/* ------------------------------ window ------------------------------ */

function attachSessionHeaders() {
  try {
    session.defaultSession.setUserAgent(UA);
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
      try {
        const u = new URL(details.url);
        const h = details.requestHeaders;
        if (!h.Referer && !h.referer) {
          const host = u.hostname.toLowerCase();
          if (/(^|\.)music\.126\.net$/.test(host) || /(^|\.)music\.163\.com$/.test(host)) {
            h.Referer = 'https://music.163.com/';
          } else if (
            /(^|\.)qqmusic\.qq\.com$/.test(host) ||
            /(^|\.)gtimg\.cn$/.test(host) ||
            /(^|\.)y\.qq\.com$/.test(host) ||
            /(^|\.)qq\.com$/.test(host)
          ) {
            h.Referer = 'https://y.qq.com/';
          } else if (/(^|\.)kugou\.com$/.test(host)) {
            h.Referer = 'https://www.kugou.com/';
          }
        }
      } catch (_) {}
      callback({ requestHeaders: details.requestHeaders });
    });
  } catch (_) {}
}

function createWindow() {
  const icon = fs.existsSync(ICON_PATH)
    ? ICON_PATH
    : path.join(ASSETS_ROOT, 'icons', 'night_logo.png');
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 800,
    minWidth: 420,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: '#0d0d0d',
    icon,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.js'),
      contextIsolation: false,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      webSecurity: true,
      offscreen: IS_SMOKE,
    },
  });
  try {
    mainWindow.setMenuBarVisibility(false);
  } catch (_) {}

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) openExternalUrl(url, '');
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!String(url).startsWith(APP_ORIGIN + '/')) {
      event.preventDefault();
      if (/^https?:/i.test(url)) openExternalUrl(url, '');
    }
  });
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (!input || input.type !== 'keyDown') return;
    const key = input.key;
    if (key === 'Escape' || key === 'BrowserBack' || (input.alt && key === 'ArrowLeft')) {
      event.preventDefault();
      mainWindow.webContents
        .executeJavaScript('(function(){try{return !!(window.__back&&window.__back());}catch(e){return false;}})()')
        .catch(() => {});
      return;
    }
    if (key === 'F5' || ((input.control || input.meta) && String(key).toLowerCase() === 'r')) {
      event.preventDefault();
      mainWindow.webContents.reload();
      return;
    }
    if (key === 'F12' || ((input.control || input.meta) && input.shift && String(key).toLowerCase() === 'i')) {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
      return;
    }
    if (key === 'F11') {
      event.preventDefault();
      try {
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
      } catch (_) {}
    }
  });

  if (IS_SMOKE) {
    mainWindow.webContents.on('console-message', (...args) => {
      let msg;
      const second = args[1];
      if (second && typeof second === 'object') {
        msg = '[' + (second.level || '?') + '] ' + (second.message || '') + ' @' + (second.sourceId || '') + ':' + (second.lineNumber || '');
      } else {
        msg = '[' + args[1] + '] ' + args[2] + ' @' + (args[4] || '') + ':' + (args[3] || '');
      }
      smokeLogs.push(msg);
    });
    mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
      smokeLogs.push('DID_FAIL_LOAD ' + code + ' ' + desc + ' ' + url);
    });
    mainWindow.webContents.on('render-process-gone', (_e, details) => {
      smokeLogs.push('RENDER_GONE ' + JSON.stringify(details));
    });
  }

  mainWindow.once('ready-to-show', () => {
    if (!IS_SMOKE) mainWindow.show();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.webContents.on('did-finish-load', () => {
    if (IS_SMOKE) setTimeout(runSmoke, 500);
    else if (mainWindow && !mainWindow.isVisible()) mainWindow.show();
  });
  mainWindow.loadURL(APP_ORIGIN + '/index.html').catch((e) => {
    if (IS_SMOKE) {
      smokeLogs.push('LOAD_ERROR ' + String(e && e.message ? e.message : e));
      writeSmoke({ error: String(e) });
      setTimeout(() => app.quit(), 500);
    } else {
      dialog.showErrorBox('启动失败', String(e && e.message ? e.message : e));
      app.quit();
    }
  });
}

/* ------------------------------ smoke test ------------------------------ */

function writeSmoke(obj) {
  if (!SMOKE_DIR) return;
  try {
    fs.mkdirSync(SMOKE_DIR, { recursive: true });
    fs.writeFileSync(path.join(SMOKE_DIR, 'smoke.json'), JSON.stringify(obj, null, 2), 'utf8');
  } catch (_) {}
  try {
    console.log('SMOKE_RESULT ' + JSON.stringify(obj));
  } catch (_) {}
}

async function runSmoke() {
  if (smokeDone) return;
  smokeDone = true;
  const out = { when: new Date().toISOString(), logs: smokeLogs, stats: null, error: null };
  try {
    await new Promise((r) => setTimeout(r, 4500));
    out.stats = await mainWindow.webContents.executeJavaScript(`(async () => {
      const q = (s) => document.querySelector(s);
      let sampleApi = null;
      try {
        const text = await new Promise((resolve, reject) => {
          const orig = window.__apiResult;
          const timer = setTimeout(() => { window.__apiResult = orig; reject(new Error('api timeout')); }, 14000);
          window.__apiResult = function(cb, json, err) {
            if (cb === 'smoke-probe') {
              clearTimeout(timer);
              window.__apiResult = orig;
              if (err) return reject(new Error(err));
              resolve(json);
            } else {
              return orig.apply(this, arguments);
            }
          };
          window.NMBridge.api('/api/personalized/playlist', 'limit=3&offset=0', 'smoke-probe');
        });
        const j = JSON.parse(text);
        sampleApi = { code: j.code, count: (j.result || []).length };
      } catch (e) { sampleApi = { error: String((e && e.message) || e) }; }
      let sampleFetch = null;
      try { sampleFetch = (await (await fetch('src-sample.js')).text()).slice(0, 24); }
      catch (e) { sampleFetch = 'ERR ' + String((e && e.message) || e); }
      let storage = null;
      try {
        localStorage.setItem('nm.smoke', '1');
        storage = { local: localStorage.getItem('nm.smoke') === '1' };
      } catch (e) { storage = { local: false, err: String((e && e.message) || e) }; }
      let idb = null;
      try {
        idb = await new Promise((resolve) => {
          const req = indexedDB.open('nm-smoke', 1);
          req.onupgradeneeded = () => { try { req.result.createObjectStore('t'); } catch (_) {} };
          req.onsuccess = () => { try { req.result.close(); } catch (_) {} resolve(true); };
          req.onerror = () => resolve(false);
          setTimeout(() => resolve(false), 1500);
        });
      } catch (e) { idb = false; }
      return {
        title: document.title,
        url: location.href,
        origin: location.origin,
        bridge: Object.keys(window.NMBridge || {}),
        hasAudio: !!q('#audio'),
        activeView: (q('.view.is-on') || {}).id || null,
        tiles: document.querySelectorAll('#tiles > *').length,
        splashHidden: q('#splash') ? q('#splash').hidden : null,
        toast: q('#toast') ? q('#toast').textContent : null,
        sampleApi,
        sampleFetch,
        storage,
        indexedDB: idb,
        mediaSession: typeof navigator.mediaSession,
        size: [innerWidth, innerHeight],
        userAgent: navigator.userAgent,
      };
    })()`);
    try {
      const img = await mainWindow.webContents.capturePage();
      fs.mkdirSync(SMOKE_DIR, { recursive: true });
      const shot = path.join(SMOKE_DIR, 'smoke.png');
      fs.writeFileSync(shot, img.toPNG());
      out.screenshot = shot;
      out.imageSize = img.getSize();
    } catch (e) {
      out.screenshotError = String((e && e.message) || e);
    }
  } catch (e) {
    out.error = String((e && e.message) || e);
  }
  out.logs = smokeLogs;
  writeSmoke(out);
  setTimeout(() => app.quit(), 400);
}

/* ------------------------------ app lifecycle ------------------------------ */

async function start() {
  Menu.setApplicationMenu(null);
  registerAssetProtocol();
  attachSessionHeaders();

  const dataDir = userDataDir();
  bridge = new Bridge({
    dataDir,
    send: (channel, payload) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(channel, payload);
      }
    },
    onOpenLogin: (platform) => openLoginWindow(platform),
    onCloseLogin: () => closeLoginWindow(),
  });

  const fromMain = (event) => mainWindow && event.sender === mainWindow.webContents;
  const on = (channel, handler) => {
    ipcMain.on(channel, (event, payload) => {
      if (!fromMain(event)) return;
      try {
        handler(payload && typeof payload === 'object' ? payload : {});
      } catch (e) {
        console.error('[NIGHT MUSIC] ' + channel, e);
      }
    });
  };

  on('nm:api', (p) => bridge.handleApi(p));
  on('nm:req', (p) => bridge.handleReq(p));
  on('nm:httpFetch', (p) => bridge.handleHttpFetch(p));
  on('nm:kgSearch', (p) => bridge.handleKgSearch(p));
  on('nm:kgUrl', (p) => bridge.handleKgUrl(p));
  on('nm:kgLyric', (p) => bridge.handleKgLyric(p));
  on('nm:qrStart', (p) => bridge.startQr(String(p.plat || 'netease')));
  on('nm:qqQrStart', () => bridge.startQqQr());
  on('nm:qrStop', () => bridge.stopQr());
  on('nm:login', (p) => bridge.login(String(p.plat || 'netease')));
  on('nm:pickSource', () => pickSource());
  on('nm:openUrl', (p) => openExternalUrl(p.url, p.referer));
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

if (canStart) app.whenReady().then(start).catch((e) => {
  console.error('startup failed', e);
  try {
    if (IS_SMOKE) writeSmoke({ error: String(e && e.stack ? e.stack : e), logs: smokeLogs });
  } catch (_) {}
  if (IS_SMOKE) app.quit();
  else dialog.showErrorBox('NIGHT MUSIC 启动失败', String(e && e.message ? e.message : e));
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('before-quit', () => {
  try {
    closeLoginWindow();
  } catch (_) {}
  try {
    if (bridge) bridge.dispose();
  } catch (_) {}
});
