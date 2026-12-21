'use strict';

/*
 * Renderer bridge.  Runs before the local page scripts with Node available,
 * and publishes the same window.NMBridge surface the Android WebView app
 * injects, so app.js works unchanged.
 */

const { ipcRenderer } = require('electron');

const PAGE_CALLBACKS = new Set([
  '__apiResult',
  '__httpCb',
  '__qrKey',
  '__qrState',
  '__qqQrImg',
  '__qqQrState',
  '__onWebLogin',
  '__onSourceScript',
  '__onSrcError',
  '__media',
]);

function invokePage(fn, args) {
  if (!PAGE_CALLBACKS.has(fn)) return;
  const f = window[fn];
  if (typeof f === 'function') {
    try {
      f(...(Array.isArray(args) ? args : []));
    } catch (e) {
      console.error('[NIGHT MUSIC] callback ' + fn + ' failed', e);
    }
  }
  // The web-login window is a separate BrowserWindow; once it succeeds the
  // app's QR modal must be dismissed as well.  (closeLogin lives inside the
  // page's IIFE, so mirror only the modal-hiding part of it.)
  if (fn === '__onWebLogin') {
    try {
      const loginEl = document.getElementById('login');
      if (loginEl && !loginEl.hidden) {
        loginEl.hidden = true;
        ipcRenderer.send('nm:qrStop');
      }
    } catch (_) {}
  }
}

ipcRenderer.on('nm:call', (_event, payload) => {
  if (!payload || typeof payload !== 'object') return;
  invokePage(payload.fn, payload.args);
});

/* ---------------- Windows media controls (SMTC / media keys) ---------------- */

function setMediaHandler(name, fn) {
  try {
    if (navigator.mediaSession && typeof navigator.mediaSession.setActionHandler === 'function') {
      navigator.mediaSession.setActionHandler(name, fn);
    }
  } catch (_) {}
}

function ensureMediaHandlers() {
  if (!('mediaSession' in navigator)) return;
  if (window.__nmMediaHandlers) return;
  window.__nmMediaHandlers = true;
  const act = (name) => () => {
    try {
      if (typeof window.__media === 'function') window.__media(name);
    } catch (_) {}
  };
  setMediaHandler('play', act('play'));
  setMediaHandler('pause', act('pause'));
  setMediaHandler('previoustrack', act('prev'));
  setMediaHandler('nexttrack', act('next'));
  setMediaHandler('seekto', (details) => {
    const audio = document.getElementById('audio');
    if (audio && details && typeof details.seekTime === 'number') {
      try {
        audio.currentTime = details.seekTime;
      } catch (_) {}
    }
  });
}

function updateMedia(title, artist, cover, playing, positionMs) {
  if (!('mediaSession' in navigator)) return;
  try {
    ensureMediaHandlers();
    const prev = window.__nmMediaState || {};
    const nextTitle = String(title || '');
    const nextArtist = String(artist || '');
    const nextCover = String(cover || '');
    if (
      prev.title !== nextTitle ||
      prev.artist !== nextArtist ||
      prev.cover !== nextCover ||
      !navigator.mediaSession.metadata
    ) {
      const artwork = nextCover ? [{ src: nextCover, sizes: '512x512', type: 'image/jpeg' }] : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: nextTitle || 'NIGHT MUSIC',
        artist: nextArtist || '',
        album: 'NIGHT MUSIC',
        artwork,
      });
      window.__nmMediaState = { title: nextTitle, artist: nextArtist, cover: nextCover };
    }
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    const audio = document.getElementById('audio');
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      const pos = Math.max(0, Math.min(Number(positionMs || 0) / 1000, audio.duration));
      try {
        navigator.mediaSession.setPositionState({ duration: audio.duration, position: pos, playbackRate: 1 });
      } catch (_) {}
    }
  } catch (_) {}
}

ensureMediaHandlers();

/* ---------------- NMBridge ---------------- */

window.NMBridge = {
  api: (path, query, cb) =>
    ipcRenderer.send('nm:api', {
      path: String(path == null ? '' : path),
      query: String(query == null ? '' : query),
      cb: String(cb == null ? '' : cb),
    }),
  req: (url, data, referer, cb) =>
    ipcRenderer.send('nm:req', {
      url: String(url == null ? '' : url),
      data: String(data == null ? '' : data),
      referer: String(referer == null ? '' : referer),
      cb: String(cb == null ? '' : cb),
    }),
  httpFetch: (url, method, headersJson, body, id) =>
    ipcRenderer.send('nm:httpFetch', {
      url: String(url == null ? '' : url),
      method: String(method == null ? 'GET' : method),
      headersJson: String(headersJson == null ? '{}' : headersJson),
      body: String(body == null ? '' : body),
      id: String(id == null ? '' : id),
    }),
  kgSearch: (kw, cb) =>
    ipcRenderer.send('nm:kgSearch', {
      kw: String(kw == null ? '' : kw),
      cb: String(cb == null ? '' : cb),
    }),
  kgUrl: (hash, cb) =>
    ipcRenderer.send('nm:kgUrl', {
      hash: String(hash == null ? '' : hash),
      cb: String(cb == null ? '' : cb),
    }),
  kgLyric: (hash, cb) =>
    ipcRenderer.send('nm:kgLyric', {
      hash: String(hash == null ? '' : hash),
      cb: String(cb == null ? '' : cb),
    }),
  qrStart: (plat) => ipcRenderer.send('nm:qrStart', { plat: String(plat == null ? 'netease' : plat) }),
  qqQrStart: () => ipcRenderer.send('nm:qqQrStart'),
  qrStop: () => ipcRenderer.send('nm:qrStop'),
  login: (plat) => ipcRenderer.send('nm:login', { plat: String(plat == null ? 'netease' : plat) }),
  pickSource: () => ipcRenderer.send('nm:pickSource'),
  openUrl: (url, referer) =>
    ipcRenderer.send('nm:openUrl', {
      url: String(url == null ? '' : url),
      referer: String(referer == null ? '' : referer),
    }),
  mediaUpdate: (title, artist, cover, playing, positionMs) => {
    updateMedia(title, artist, cover, playing, positionMs);
  },
};
