/* NIGHT MUSIC v2 */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const audio = $('#audio');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = t => {
  if (!isFinite(t) || t < 0) return '00:00';
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); };

/* ---------------- 配置 ---------------- */
const DEF = {
  coverSize: 1, lyricSize: 1, coverGap: 14, cover3d: true,
  plMode: 'shelf', navAlpha: 'trans', navStyle: 'round',
  tileSizes: {}, apiBase: '',
  aiOn: false, aiProvider: 'deepseek', aiBase: 'https://api.deepseek.com/v1', aiKey: '', aiModel: 'deepseek-chat',
  plugins: [], playMode: 'list',
};
const CFG = Object.assign({}, DEF, JSON.parse(localStorage.getItem('nm.cfg') || '{}'));
/* AI 服务商：选一个，地址/模型自动带出来，只填 Key */
const AI_PROVIDERS = [
  { id: 'deepseek', name: 'DeepSeek', base: 'https://api.deepseek.com/v1', models: ['deepseek-chat', 'deepseek-reasoner'] },
  { id: 'openai', name: 'OpenAI', base: 'https://api.openai.com/v1', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'] },
  { id: 'kimi', name: 'Kimi', base: 'https://api.moonshot.cn/v1', models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'kimi-k2-0905-preview'] },
  { id: 'qwen', name: '通义千问', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', models: ['qwen-plus', 'qwen-turbo', 'qwen-max'] },
  { id: 'zhipu', name: '智谱 GLM', base: 'https://open.bigmodel.cn/api/paas/v4', models: ['glm-4-flash', 'glm-4-plus', 'glm-4-air'] },
  { id: 'custom', name: '自定义', base: '', models: [] },
];
const aiProv = id => AI_PROVIDERS.find(x => x.id === id) || AI_PROVIDERS[0];
const saveCfg = () => localStorage.setItem('nm.cfg', JSON.stringify(CFG));
(() => {
  const norm = u => String(u || '').replace(/\/+$/, '');
  const hit = AI_PROVIDERS.find(x => x.base && norm(x.base) === norm(CFG.aiBase));
  if (hit) CFG.aiProvider = hit.id;
  else if (norm(CFG.aiBase)) CFG.aiProvider = 'custom';
  saveCfg();
})();
/* 配置迁移：旧版本把导航样式写死成「胶囊」，升级后重置为设计图默认的圆角 */
if (!CFG.cfgv || CFG.cfgv < 3) {
  CFG.navStyle = 'round';
  CFG.cfgv = 3;
  saveCfg();
}
if (!CFG.cfgv || CFG.cfgv < 4) {
  CFG.coverSize = 1; CFG.lyricSize = 1; CFG.coverGap = 10;
  CFG.cfgv = 4;
  saveCfg();
}
if (CFG.navStyle === 'round' || !CFG.navStyle) { CFG.navStyle = 'notch'; saveCfg(); }

const S = {
  tracks: [], queue: [], idx: -1,
  liked: new Set(JSON.parse(localStorage.getItem('nm.likes') || '[]')),
  likedTracks: new Map(), lyricCache: new Map(),
  view: 'home', source: 'local', online: [], lyricIdx: -1,
  roam: [], roamIds: new Set(), roamPage: 0, roamLoading: false, roamCols: 3,
  playMode: (CFG.playMode || 'list'),
  tileOrder: [], plOpen: false, plTracks: [], plIndex: 0,
  accounts: JSON.parse(localStorage.getItem('nm.acc') || '{}'),
};
const saveAcc = () => localStorage.setItem('nm.acc', JSON.stringify(S.accounts));

/* ---------------- 封面生成 ---------------- */
function genCover(seed) {
  const h = hash(seed || 'night'), hue = h % 360, hue2 = (hue + 55) % 360;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, 512, 512);
  lg.addColorStop(0, `hsl(${hue} 50% 18%)`);
  lg.addColorStop(.6, `hsl(${hue2} 42% 10%)`);
  lg.addColorStop(1, `hsl(${hue} 34% 5%)`);
  g.fillStyle = lg; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24; i++) {
    const x = hash(seed + 'x' + i) % 512, y = hash(seed + 'y' + i) % 512, r = 40 + hash(seed + 'r' + i) % 150;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `hsla(${hue2} 80% 62% / .11)`);
    rg.addColorStop(1, 'transparent');
    g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
  }
  const ch = (seed || 'N').trim()[0] || 'N';
  g.font = '900 240px "Helvetica Neue",Arial,sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,.13)';
  g.fillText(ch.toUpperCase(), 256, 268);
  return c.toDataURL('image/jpeg', .86);
}

/* ---------------- ID3 / LRC ---------------- */
const syncsafe = (b, o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
function readStr(bytes, enc) {
  const label = enc === 0 ? 'iso-8859-1' : enc === 1 ? 'utf-16' : enc === 2 ? 'utf-16be' : 'utf-8';
  try { return new TextDecoder(label).decode(bytes).replace(/^\ufeff/, '').replace(/\0+$/, ''); } catch (e) { return ''; }
}
async function parseId3(file) {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (String.fromCharCode(head[0], head[1], head[2]) !== 'ID3') return null;
  const ver = head[3], size = syncsafe(head, 6);
  const buf = new Uint8Array(await file.slice(0, Math.min(10 + size, 4 << 20)).arrayBuffer());
  let p = 10; const out = { title: '', artist: '', album: '', picture: null };
  while (p + 10 < buf.length) {
    const id = String.fromCharCode(buf[p], buf[p + 1], buf[p + 2], buf[p + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const sz = ver === 4 ? syncsafe(buf, p + 4) : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7];
    if (sz <= 0 || p + 10 + sz > buf.length) break;
    const body = buf.subarray(p + 10, p + 10 + sz);
    if (id === 'TIT2') out.title = readStr(body.subarray(1), body[0]);
    else if (id === 'TPE1') out.artist = readStr(body.subarray(1), body[0]);
    else if (id === 'TALB') out.album = readStr(body.subarray(1), body[0]);
    else if (id === 'APIC') {
      const enc = body[0]; let i = 1;
      while (i < body.length && body[i] !== 0) i++;
      const mime = String.fromCharCode(...body.subarray(1, i)) || 'image/jpeg';
      i++; i++;
      if (enc === 1 || enc === 2) { while (i + 1 < body.length && !(body[i] === 0 && body[i + 1] === 0)) i += 2; i += 2; }
      else { while (i < body.length && body[i] !== 0) i++; i++; }
      const img = body.subarray(i);
      if (img.length > 64) { try { out.picture = URL.createObjectURL(new Blob([img], { type: mime.includes('/') ? mime : 'image/jpeg' })); } catch (e) {} }
    }
    p += 10 + sz;
  }
  return out;
}
function parseLrc(txt) {
  const out = [];
  txt.split(/\r?\n/).forEach(line => {
    const m = line.match(/^((?:\[\d+:\d+(?:[.:]\d+)?\])+)(.*)$/);
    if (!m) return;
    const text = m[2].trim();
    (m[1].match(/\d+:\d+(?:[.:]\d+)?/g) || []).forEach(st => {
      const [mm, ss] = st.split(':');
      out.push([parseInt(mm, 10) * 60 + parseFloat(ss), text, '']);
    });
  });
  out.sort((a, b) => a[0] - b[0]);
  return out.length ? out : null;
}
/* 双语歌词按时间戳合并：此前漏了这个函数，带翻译的歌词回调会直接抛错，首曲永远停在“歌词加载中” */
function mergeTlrc(lyrics, tl) {
  if (!lyrics || !lyrics.length || !tl || !tl.length) return lyrics;
  const map = new Map();
  tl.forEach(l => { if (l && l[1]) map.set(Math.round(l[0] * 100), l[1]); });
  lyrics.forEach(l => { const z = map.get(Math.round(l[0] * 100)); if (z) l[2] = z; });
  return lyrics;
}

/* ---------------- 存储 ---------------- */
const store = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('nightmusic', 2);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('tracks')) db.createObjectStore('tracks', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('tracks', mode), os = t.objectStore('tracks');
      let out; try { out = fn(os); } catch (e) { rej(e); return; }
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  };
  return { put: r => run('readwrite', os => os.put(r)), all: () => run('readonly', os => os.getAll()), clear: () => run('readwrite', os => os.clear()) };
})();

/* ---------------- 设置应用 ---------------- */
/* 导航栏贴顶内边距会随样式变，把“导航栏实际下沿”写给 CSS，列表不再从导航栏中间起算 */
function syncNavSpace() {
  const nav = $('#nav'); if (!nav) return;
  const b = Math.ceil(nav.getBoundingClientRect().bottom || 0);
  if (b > 0) document.documentElement.style.setProperty('--nav-bottom', b + 'px');
}
function applyCfg() {
  const r = document.documentElement.style;
  r.setProperty('--cover-size', CFG.coverSize);
  r.setProperty('--lyric-size', CFG.lyricSize);
  r.setProperty('--cover-gap', CFG.coverGap + 'px');
  const nav = $('#nav');
  nav.dataset.style = CFG.navStyle;
  nav.dataset.alpha = CFG.navAlpha;
  syncNavSpace();
  $('#player-left').classList.toggle('cover-3d', !!CFG.cover3d);
  if (!CFG.cover3d) {
    const al = $('#album'); if (al) al.style.transform = '';
    ['#p-title', '#p-artist', '#p-lyrics'].forEach(q => { const e = $(q); if (e) e.style.transform = ''; });
  }
  document.body.classList.toggle('hide-trans', CFG.hideTrans === true);
}

/* ---------------- 3D 姿态 ---------------- */
/* 最大倾角控制在 ±14° / ±12°，只动封面，文字和歌词保持静止 */
const POSE_MAX_Y = 14, POSE_MAX_X = 12;
const pose = { rx: 0, ry: 0 };
let poseTarget = { ry: 0, rx: 0 };
let poseNative = false;
function poseSetTarget(ry, rx, raw) {
  if (!Number.isFinite(ry) || !Number.isFinite(rx)) return;
  const ty = clamp(ry, -POSE_MAX_Y, POSE_MAX_Y), tx = clamp(rx, -POSE_MAX_X, POSE_MAX_X);
  if (raw) {
    poseTarget.ry = ty; poseTarget.rx = tx;
  } else {
    /* 先低通一次传感器噪声，再交给 rAF 阻尼，避免事件一抖封面就弹 */
    poseTarget.ry += (ty - poseTarget.ry) * .32;
    poseTarget.rx += (tx - poseTarget.rx) * .32;
  }
}
function bindPose() {
  /* 桌面鼠标视差：仅 fine pointer 环境启用，最大 ±11° / ±10°，移动端不注册 */
  const MOUSE_MAX_Y = 11, MOUSE_MAX_X = 10;
  let poseDragging = false, mouseIdleTimer = null;
  const armMouseIdle = () => {
    clearTimeout(mouseIdleTimer);
    mouseIdleTimer = setTimeout(() => {
      if (!poseDragging) poseSetTarget(0, 0, false);
    }, 1600);
  };
  /* 文字 / 歌词 / 底部控制台永远不跟随旋转 */
  ['#p-title', '#p-artist', '#p-lyrics'].forEach(q => { const e = $(q); if (e) e.style.transform = ''; });
  addEventListener('deviceorientation', e => {
    if (poseNative || e.gamma == null) return;
    const g = clamp(e.gamma, -90, 90), b = clamp(e.beta == null ? 45 : e.beta - 45, -90, 90);
    poseSetTarget(-g / 4.5, b / 6.5, false);
  }, true);
  /* 原生传感器（Android WebView 不一定发 deviceorientation，走 Java 转一手） */
  window.__gyro = (pitch, roll) => {
    /* pitch/roll 已经是屏幕坐标系的倾角（度）；左右→绕 Y，上下→绕 X */
    poseNative = true;
    poseSetTarget(-roll * .55, pitch * .50, false);
  };
  /* 触摸 / 鼠标拖封面也能转，走同一套目标值 + 阻尼 */
  const stage = $('#cover-stage');
  if (stage) {
    let drag = null;
    stage.addEventListener('pointerdown', e => {
      if (!CFG.cover3d) return;
      poseDragging = true;
      clearTimeout(mouseIdleTimer);
      drag = { x: e.clientX, y: e.clientY, ry: poseTarget.ry, rx: poseTarget.rx, type: e.pointerType || 'mouse' };
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      stage.classList.add('pose-drag');
      e.preventDefault(); e.stopPropagation();
    });
    stage.addEventListener('pointermove', e => {
      if (!drag) return;
      poseSetTarget(drag.ry + (e.clientX - drag.x) * .16, drag.rx - (e.clientY - drag.y) * .10, true);
      e.preventDefault(); e.stopPropagation();
    });
    const up = e => {
      if (!drag) return;
      const wasMouseDrag = drag.type === 'mouse';
      poseDragging = false;
      drag = null; stage.classList.remove('pose-drag');
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
      /* 只有鼠标拖动结束后才启动回正计时；触摸/手滑保持原样 */
      if (wasMouseDrag) armMouseIdle();
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    /* 别让播放器“下拉收起”把封面拖拽抢走 */
    stage.addEventListener('touchstart', e => { if (CFG.cover3d) e.stopPropagation(); }, { passive: true });
  }
  /* 桌面鼠标视差：只在播放器区域移动时生效；移动端没有 hover + fine pointer，不注册 */
  const player = $('#player');
  const finePointer = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (player && finePointer) {
    const resetMousePose = () => {
      clearTimeout(mouseIdleTimer);
      if (!poseDragging) poseSetTarget(0, 0, false);
    };
    player.addEventListener('mousemove', e => {
      if (!CFG.cover3d || poseDragging) return;
      if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;
      const r = player.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1, 1);
      const ny = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
      /* 朝光标方向倾斜：鼠标在右→右缘靠近，鼠标在下→下缘靠近；上限由 poseSetTarget 钳住 */
      poseSetTarget(-nx * MOUSE_MAX_Y, ny * MOUSE_MAX_X, false);
      armMouseIdle();
    });
    player.addEventListener('mouseleave', resetMousePose);
    addEventListener('blur', resetMousePose);
    addEventListener('mouseout', e => { if (!e.relatedTarget) resetMousePose(); });
  }
  (function loop() {
    const k = .14;
    pose.ry += (poseTarget.ry - pose.ry) * k;
    pose.rx += (poseTarget.rx - pose.rx) * k;
    if (Math.abs(poseTarget.ry - pose.ry) < .01) pose.ry = poseTarget.ry;
    if (Math.abs(poseTarget.rx - pose.rx) < .01) pose.rx = poseTarget.rx;
    const al = $('#album'), gl = $('#album-gloss');
    if (CFG.cover3d && al) {
      /* 固定基准环面：每次从同一基准重算，绝不累加 */
      al.style.transform = `rotateZ(-1.2deg) rotateY(${pose.ry.toFixed(2)}deg) rotateX(${pose.rx.toFixed(2)}deg)`;
      if (gl) {
        gl.style.transform = `translate3d(${(pose.ry * 2.2).toFixed(1)}px,${(pose.rx * 1.6).toFixed(1)}px,0)`;
        gl.style.opacity = (0.62 + Math.min(0.28, Math.abs(pose.ry) / 50)).toFixed(2);
      }
    }
    requestAnimationFrame(loop);
  })();
}

/* ---------------- 首页：播放卡 ---------------- */
/* 全库找一首歌：本地 / 搜索 / 歌单 / 漫游 / 我的喜欢 */
function findTrack(id) {
  if (!id) return null;
  return S.tracks.find(x => x.id === id) || S.online.find(x => x.id === id)
    || S.plTracks.find(x => x.id === id) || S.roam.find(x => x.id === id)
    || S.likedTracks.get(id) || null;
}
function cur() { return findTrack(S.queue[S.idx]); }

function renderPlayerCard() {
  const t = cur() || S.tracks[0];
  const em = $('#empty'); if (em) em.hidden = true;
  $('#pcard').hidden = false;
  $('#home').classList.remove('solo');
  if (!t) {
    $('#hc-art').removeAttribute('src');
    $('#pcard').classList.add('no-art');
    $('#hc-title').textContent = 'NIGHT MUSIC';
    $('#hc-artist').textContent = '还没有歌曲';
    $('#pcard').style.setProperty('--pc-bg', 'none');
    $('#hc-icon').src = 'icons/play_b.png';
    $('#hc-lyrics').innerHTML = '<div class="l-prev">还没有歌曲</div><div class="l-cur en">把音乐放进来</div><div class="l-next">登录平台听喜欢 / 搜歌</div>';
    return;
  }
  $('#pcard').classList.remove('no-art');
  $('#hc-art').src = t.cover;
  $('#hc-title').textContent = t.title;
  $('#hc-artist').textContent = t.artist || 'NIGHT MUSIC';
  $('#pcard').style.setProperty('--pc-bg', `url("${t.cover}")`);
  $('#hc-icon').src = audio.paused ? 'icons/play_b.png' : 'icons/pause_b.png';
  renderCardLyrics(t);
  requestAnimationFrame(fitTiles);
}
function saveLikes() {
  try { localStorage.setItem('nm.likes2', JSON.stringify([...S.likedTracks.values()])); } catch (e) {}
}
function restoreLikes() {
  try {
    const arr = JSON.parse(localStorage.getItem('nm.likes2') || '[]');
    arr.forEach(t => { if (t && t.id) { S.likedTracks.set(t.id, t); S.liked.add(t.id); } });
  } catch (e) {}
}
function toggleLike(t) {
  if (!t) return;
  if (S.liked.has(t.id)) { S.liked.delete(t.id); S.likedTracks.delete(t.id); }
  else { S.liked.add(t.id); S.likedTracks.set(t.id, { ...t, url: t.url || '' }); }
  localStorage.setItem('nm.likes', JSON.stringify([...S.liked]));
  saveLikes();
  const lb = $('#btn-like'); if (lb) lb.classList.toggle('on', S.liked.has(t.id));
  buildTiles();
}

function renderCardLyrics(t) {
  const box = $('#hc-lyrics');
  if (!t.lyrics || !t.lyrics.length) {
    box.innerHTML = `<div class="l-prev">${esc(t.artist || 'NIGHT MUSIC')}</div>
      <div class="l-cur en">${esc(t.title)}</div>
      <div class="l-next">导入同名 .lrc 显示歌词</div>`;
    return;
  }
  let i = 0;
  if (!audio.paused) for (let k = 0; k < t.lyrics.length; k++) if (audio.currentTime >= t.lyrics[k][0]) i = k;
  const pv = t.lyrics[i - 1], cu = t.lyrics[i], nx = t.lyrics[i + 1];
  box.innerHTML = `<div class="l-prev">${pv ? esc(pv[1]) : ''}</div>
    <div class="l-cur en">${esc(cu ? cu[1] : '')}</div>
    ${cu && cu[2] ? `<div class="l-cur zh">${esc(cu[2])}</div>` : ''}
    <div class="l-next">${nx ? esc(nx[1]) : ''}</div>`;
}

/* ---------------- 首页：磁贴瀑布 ---------------- */
const TILE_SIZES = {
  big: { ratio: 1.25, label: '大' },
  medium: { ratio: .95, label: '中等' },
  tall: { ratio: 1.55, label: '高' },
  small: { ratio: .62, label: '小' },
  long: { ratio: .42, label: '长' },
};
const REC_FALLBACK = [13958982044, 14068521790, 4916376433, 2143828855, 5117583399, 2777000249];
async function loadRecPlaylists(tries) {
  tries = tries || 0;
  if (!window.NMBridge || !window.NMBridge.api) return;
  if ((S.recPlaylists || []).length >= 3) return;
  try {
    let list = [];
    if (tries === 0) {
      const d = await apiGet('/api/personalized/playlist', 'limit=8&offset=0');
      list = (d.result || []).map(x => ({
        id: x.id, name: x.name || '推荐歌单',
        cover: x.picUrl ? x.picUrl.replace(/^http:/, 'https:') + '?param=400y400' : '',
      }));
    }
    if (list.length < 3) {
      /* 推荐歌单接口不稳，退回榜单（榜单是稳定的歌单） */
      const t = await apiGet('/api/toplist', '');
      list = (t.list || []).map(x => ({
        id: x.id, name: x.name || '榜单',
        cover: x.coverImgUrl ? x.coverImgUrl.replace(/^http:/, 'https:') + '?param=400y400' : '',
      }));
    }
    if (list.length) {
      const seen = new Set((S.recPlaylists || []).map(x => x.id));
      S.recPlaylists = (S.recPlaylists || []).concat(list.filter(x => !seen.has(x.id)));
      buildTiles();
    }
  } catch (e) {}
  if ((S.recPlaylists || []).length < 3 && tries < 3) setTimeout(() => loadRecPlaylists(tries + 1), 1500);
  else if ((S.recPlaylists || []).length < 3) {
    /* 接口不通就用内置兜底歌单，至少首页不空 */
    const names = ['夜晚电台', '深夜公路', '城市灯火', '雨中漫步', '旧日磁带', '星空独行'];
    S.recPlaylists = REC_FALLBACK.map((id, i) => ({ id, name: names[i % names.length], cover: '' }));
    buildTiles();
  }
}
function buildTiles() {
  const out = [];
  const recs = (S.recPlaylists || []).slice();
  const albums = new Map();
  S.tracks.forEach(t => { const k = t.album || '未分类'; if (!albums.has(k)) albums.set(k, t); });
  const keys = [...albums.keys()].slice(0, 2);
  const plTile = pl => ({
    key: 'pl:' + pl.id, kind: 'pl', name: pl.name,
    cover: pl.cover || genCover(pl.name || '歌单'),
  });
  /* 第一格：推荐歌单（大），我的喜欢在它下面——照设计图排列 */
  if (recs[0]) out.push(Object.assign(plTile(recs[0]), { size: 'big' }));
  else out.push({ key: 'import', kind: 'import', name: '导入音乐', cls: 't-mono', cover: null });
  out.push({ key: 'liked', kind: 'liked', name: '我的喜欢', cls: 't-red', cover: null });
  keys.forEach(k => {
    const t = albums.get(k);
    out.push({ key: 'album:' + k, kind: 'album', name: k, cover: t.cover });
  });
  recs.slice(1).forEach(pl => out.push(plTile(pl)));
  /* 留 5 格，最后一格固定给 AI 歌单（高卡） */
  out.length = Math.min(out.length, 5);
  out.push({ key: 'ai', kind: 'ai', name: S.aiName || 'AI 歌单', cls: 't-ai', cover: null });
  const PAT = ['big', 'medium', 'medium', 'small', 'long', 'tall'];
  out.forEach((o, i) => { o.size = CFG.tileSizes[o.key] || PAT[i] || 'medium'; });
  S.tileOrder = out;
  renderTiles();
}

function tileColCount(n) {
  if ((n || 0) < 6) return 2;
  return innerWidth < 1200 ? 2 : 3;
}
const TILE_COL_PATTERN = [0, 0, 1, 1, 1, 2];
function renderTiles() {
  const box = $('#tiles');
  const order = S.tileOrder || [];
  const N = tileColCount(order.length);
  S._tileN = N;
  box.innerHTML = new Array(N).fill('<div class="tcol"></div>').join('');
  const cols = [...box.children];
  const h = new Array(N).fill(0);
  order.forEach((o, oi) => {
    const size = TILE_SIZES[o.size] || TILE_SIZES.medium;
    const isRed = o.cls === 't-red';
    const mono = o.cls === 't-mono';
    const isAi = o.cls === 't-ai';
    const el = document.createElement('button');
    el.className = 'tile' + (isRed ? ' t-red' : '') + (mono ? ' t-mono' : '') + (isAi ? ' t-ai' : '');
    el.dataset.key = o.key;
    el.dataset.size = o.size;
    el.dataset.ratio = size.ratio;
    el.style.aspectRatio = `1 / ${size.ratio}`;
    el.innerHTML = `${o.cover && !isRed && !isAi ? `<img class="bgc" src="${o.cover}" alt="" loading="lazy" decoding="async">` : ''}
      ${isRed ? '<img class="heart" src="icons/heart_full_w.png" alt="">' : ''}
      ${isAi ? '<img class="spark" src="icons/ai_b.png" alt="">' : ''}
      ${mono ? '<span class="badge">NIGHT</span>' : ''}
      ${isAi && S.aiVariants && S.aiVariants.length > 1 ? `<span class="dots">${S.aiVariants.map((_, k) => `<i class="${k === (S.aiIdx || 0) ? 'on' : ''}"></i>`).join('')}</span>` : ''}
      <span class="cap">${esc(o.name)}</span>`;
    let ci;
    if (N === 3) ci = Math.min(TILE_COL_PATTERN[oi] ?? (oi % 3), N - 1);
    else { ci = 0; for (let k = 1; k < N; k++) if (h[k] < h[ci]) ci = k; }
    cols[ci].appendChild(el);
    h[ci] += size.ratio + .08;
  });
  fitTiles();
  /* 首帧容器可能还没量到真实宽度，稍后再排一次 */
  clearTimeout(S._tileT);
  S._tileT = setTimeout(() => {
    const cur = tileColCount((S.tileOrder || []).length);
    if (cur !== (S._tileN || 0)) { S._tileN = cur; renderTiles(); }
    else fitTiles();
  }, 320);
}
/* 卡片墙自适应：挑列数 + 每列等比缩放到正好和播放卡一样高，不溢出也不留空 */
function fitTiles() {
  const box = $('#tiles');
  if (!box) return;
  const cols = [...box.children];
  const N = cols.length;
  if (!N) return;
  const W = box.clientWidth;
  if (!W) return;
  const gap = 12, colW = (W - gap * (N - 1)) / N;
  const pc = $('#pcard');
  const cardH = pc && !pc.hidden ? pc.offsetHeight : 0;
  const maxH = Math.max(240, cardH || innerHeight * 0.52);
  cols.forEach(col => {
    const items = [...col.children];
    if (!items.length) return;
    const sum = items.reduce((a, el) => a + (parseFloat(el.dataset.ratio) || .95), 0);
    if (sum <= 0) return;
    let k = (maxH - gap * (items.length - 1)) / (colW * sum);
    k = clamp(k, .42, 1.8);
    items.forEach(el => {
      const r = parseFloat(el.dataset.ratio) || .95;
      el.style.aspectRatio = `1 / ${(r * k).toFixed(3)}`;
    });
  });
}
function tileAction(key, el) {
  if (key === 'ai') return openAiPlaylist();
  if (key === 'liked') return openMyLikes();
  if (key === 'import') return pickFiles();
  if (key === 'roam') {
    if (!S.tracks.length) return toast('先导入音乐');
    S.queue = S.tracks.map(t => t.id).sort(() => Math.random() - .5);
    play(S.queue[0]);
    return;
  }
  if (key.startsWith('pl:')) {
    const id = key.slice(3);
    toast('打开歌单…');
    window.NMBridge.api('/api/playlist/detail', 'id=' + id, 'pldetail:' + id);
    return;
  }
  if (key.startsWith('album:')) {
    const name = key.slice(6);
    return openPlaylist(name, S.tracks.filter(t => (t.album || '未分类') === name));
  }
}

/* ---------------- 我的喜欢：本地 + 网易云账号「我喜欢的音乐」 ---------------- */
function neTrack(s) {
  const al = s.al || s.album || {};
  const ar = (s.ar || s.artists || [])[0] || {};
  const pic = (al.picUrl || '').replace(/^http:/, 'https:');
  return {
    id: 'like-' + s.id, nid: s.id, title: s.name || '', artist: ar.name || '',
    album: al.name || '', cover: pic ? pic + '?param=300y300' : genCover((s.name || '') + (ar.name || '')),
    dur: (s.dt || s.duration || 0) / 1000, source: '网易云', url: '', hidden: true,
  };
}
async function neLikedId() {
  if (S.neLikedId) return S.neLikedId;
  let uid = S.neUid;
  if (!uid) {
    try {
      const d = await apiGet('/api/nuser/account/get', '');
      uid = (d.account && d.account.id) || (d.profile && d.profile.userId) || 0;
      S.neUid = uid;
    } catch (e) { return 0; }
  }
  if (!uid) return 0;
  try {
    const d = await apiGet('/api/user/playlist', 'uid=' + uid + '&limit=1000&offset=0');
    const list = d.playlist || [];
    const like = list.find(x => x.specialType === 5) || list.find(x => /喜欢/.test(x.name || ''));
    if (like && like.id) { S.neLikedId = like.id; return like.id; }
  } catch (e) {}
  return 0;
}
async function neLikedTracks() {
  if (S.neLiked && S.neLiked.ts && Date.now() - S.neLiked.ts < 5 * 60 * 1000) return S.neLiked.list;
  const pid = await neLikedId();
  if (!pid) return [];
  let ids = [];
  try {
    const d = await apiGet('/api/v6/playlist/detail', 'id=' + pid + '&n=1000&s=8');
    const pl = d.playlist || {};
    ids = (pl.trackIds || []).map(x => x && x.id).filter(Boolean);
  } catch (e) {}
  let songs = [];
  for (let i = 0; i < ids.length && i < 1500; i += 200) {
    const chunk = ids.slice(i, i + 200);
    try {
      const d = await apiGet('/api/song/detail', 'ids=' + encodeURIComponent('[' + chunk.join(',') + ']') + '&c=' + encodeURIComponent('[]'));
      songs = songs.concat(d.songs || []);
    } catch (e) {}
  }
  if (!songs.length) {
    try {
      const d = await apiGet('/api/playlist/detail', 'id=' + pid);
      songs = (d.playlist && d.playlist.tracks) || [];
    } catch (e) {}
  }
  const list = songs.map(neTrack).filter(t => t.title);
  if (list.length) S.neLiked = { ts: Date.now(), list };
  return list;
}
function localLikedTracks() {
  const out = [];
  S.liked.forEach(id => {
    const t = S.likedTracks.get(id);
    if (t && t.title) out.push(Object.assign({}, t));
  });
  return out;
}
async function openMyLikes() {
  const local = localLikedTracks();
  const acc = S.accounts && S.accounts.netease;
  if (!acc) {
    if (!local.length) return toast('还没有喜欢的歌，点播放器中间的心收藏');
    return openPlaylist('我的喜欢', local, 0);
  }
  toast('同步网易云「我喜欢的音乐」…');
  let remote = [];
  try { remote = await neLikedTracks(); } catch (e) {}
  if (!remote.length) {
    if (!local.length) return toast('没拉到账号里的喜欢，先看看网络或重新登录');
    return openPlaylist('我的喜欢', local, 0);
  }
  const seen = new Set(), all = [];
  [...local, ...remote].forEach(t => {
    const k = t.nid ? 'n' + t.nid : (t.title + '|' + (t.artist || '')).toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    all.push(t);
  });
  openPlaylist('我的喜欢 · ' + (acc.nickname || '网易云'), all, 0);
}

/* ---------------- AI 歌单 ---------------- */
const AI_TITLES = [
  [5, 9, 'AI 歌单 · 清晨微光'],
  [9, 12, 'AI 歌单 · 上午清亮'],
  [12, 14, 'AI 歌单 · 午后小憩'],
  [14, 18, 'AI 歌单 · 下午漫步'],
  [18, 22, 'AI 歌单 · 夜色降临'],
  [22, 24, 'AI 歌单 · 深夜电波'],
  [0, 5, 'AI 歌单 · 凌晨独行'],
];
async function aiCandidates() {
  const likedArtists = new Set();
  S.liked.forEach(id => {
    const t = S.likedTracks.get(id) || findTrack(id);
    if (t && t.artist) likedArtists.add(t.artist);
  });
  const pool = new Map();
  const push = t => { if (t && t.title && !pool.has(t.id)) pool.set(t.id, t); };
  [...S.likedTracks.values()].forEach(push);
  try {
    const d = await apiGet('/api/personalized/newsong', 'limit=40');
    (d.result || []).forEach(o => {
      const x = o.song || o;
      if (!x || !x.id) return;
      const ar = (x.artists || x.ar || [])[0] || {};
      const al = x.album || x.al || {};
      push({
        id: 'on-' + x.id, nid: x.id, title: x.name || '',
        artist: ar.name || '', album: al.name || '',
        cover: (x.picUrl || al.picUrl || '').replace(/^http:/, 'https:') || genCover((x.name || '') + (ar.name || '')),
        dur: (x.duration || x.dt || 0) / 1000, url: '', source: '网易云', hidden: true,
      });
    });
  } catch (e) {}
  return { pool: [...pool.values()], likedArtists };
}
function aiLocalPick(list, likedArtists, n) {
  const scored = list.map(t => {
    let sc = Math.random() * 1.2;
    if (t.artist && likedArtists.has(t.artist)) sc += 3;
    if (S.liked.has(t.id)) sc += 2.5;
    return { t, sc };
  }).sort((a, b) => b.sc - a.sc);
  const out = [], seen = new Set();
  for (const { t } of scored) {
    const dk = (t.title + '|' + (t.artist || '')).toLowerCase();
    if (seen.has(dk)) continue;
    seen.add(dk); out.push(t);
    if (out.length >= n) break;
  }
  return out;
}
function aiTitleByHour() {
  const h = new Date().getHours();
  const row = AI_TITLES.find(r => h >= r[0] && h < r[1]);
  return row ? row[2] : 'AI 歌单 · 今夜';
}
function aiEndpoint() {
  let b = String(CFG.aiBase || '').trim().replace(/\/+$/, '');
  if (!b) b = 'https://api.deepseek.com/v1';
  if (!/\/chat\/completions$/.test(b)) b += '/chat/completions';
  return b;
}
async function aiChat(messages, maxTokens) {
  const payload = { model: CFG.aiModel || 'deepseek-chat', messages, stream: false };
  if (maxTokens) payload.max_tokens = maxTokens;
  const txt = await withTimeout(apiHttp(aiEndpoint(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + CFG.aiKey },
    body: JSON.stringify(payload),
  }), 25000);
  let j;
  try { j = JSON.parse(txt); } catch (e) { throw new Error('返回不是 JSON：' + String(txt).slice(0, 90)); }
  if (j.error) throw new Error(j.error.message || String(JSON.stringify(j.error)).slice(0, 90));
  const c = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!c) throw new Error('模型没有返回内容');
  return String(c);
}
async function aiModelPick(pool, likedArtists) {
  const brief = pool.slice(0, 32).map((t, i) => `${i + 1}. ${t.title} - ${t.artist}`).join('\n');
  const txt = await aiChat([
    { role: 'system', content: '你在给暗色系音乐 App 挑歌单。只输出 JSON：{"title":"歌单名，8字内中文","picks":[序号,...]}' },
    { role: 'user', content: '口味歌手：' + ([...likedArtists].join('、') || '暂无') + '\n候选：\n' + brief + '\n挑 10-14 首，序号必须来自候选。' },
  ], 400);
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) return null;
  const o = JSON.parse(m[0]);
  const picked = [];
  (o.picks || []).map(n => +n).forEach(n => {
    const t = pool[n - 1];
    if (t && picked.indexOf(t) < 0) picked.push(t);
  });
  if (picked.length < 5) return null;
  return { title: o.title ? 'AI 歌单 · ' + String(o.title).slice(0, 10) : '', tracks: picked.slice(0, 16) };
}
const AI_MOODS = ['深夜电波', '城市夜行', '清晨微光', '午后漫步'];
async function aiEnsure() {
  if (S.aiVariants && S.aiVariants.length) return true;
  toast('AI 正在挑歌…');
  const { pool, likedArtists } = await aiCandidates();
  if (!pool.length) { toast('还没拿到候选歌，检查一下网络'); return false; }
  S.aiPool = pool; S.aiLikedArtists = likedArtists;
  S.aiVariants = AI_MOODS.map((m, i) => {
    const off = Math.floor(i * pool.length / AI_MOODS.length);
    const rot = pool.slice(off).concat(pool.slice(0, off));
    return { title: 'AI 歌单 · ' + m, tracks: aiLocalPick(rot, likedArtists, 14) };
  });
  S.aiIdx = clamp(S.aiIdx | 0, 0, S.aiVariants.length - 1);
  S.aiName = S.aiVariants[S.aiIdx].title;
  buildTiles();
  return true;
}
function aiArmPlay() {
  clearTimeout(S.aiTimer);
  S.aiTimer = setTimeout(() => {
    const v = S.aiVariants && S.aiVariants[S.aiIdx];
    const t = v && v.tracks[0];
    if (t) fetchAndPlay(t);
  }, 3000);
}
async function aiStep(dir) {
  const ok = await aiEnsure(); if (!ok) return;
  const n = S.aiVariants.length;
  S.aiIdx = ((S.aiIdx + dir) % n + n) % n;
  S.aiName = S.aiVariants[S.aiIdx].title;
  buildTiles();
  aiArmPlay();
  toast(S.aiName.replace('AI 歌单 · ', '') + ' · 停 3 秒自动播放');
}
async function openAiPlaylist() {
  if (S.aiBusy) return toast('AI 正在挑歌，等一下');
  S.aiBusy = true;
  try {
    const ok = await aiEnsure(); if (!ok) return;
    clearTimeout(S.aiTimer);
    const v = S.aiVariants[S.aiIdx];
    if (CFG.aiOn && CFG.aiKey && CFG.aiBase && !v._model) {
      toast('AI 排歌单…');
      try {
        const r = await aiModelPick(S.aiPool, S.aiLikedArtists);
        if (r) { v.title = r.title || v.title; v.tracks = r.tracks; v._model = true; S.aiName = v.title; buildTiles(); }
      } catch (e) {}
    }
    openPlaylist(v.title, v.tracks, 0);
  } finally {
    S.aiBusy = false;
  }
}

/* 长按换档位 */
let pressTimer = null, longFired = false, dragX0 = 0, dragMoved = false;
function bindTilePress() {
  const box = $('#tiles');
  box.addEventListener('pointerdown', e => {
    const tile = e.target.closest('.tile');
    if (!tile) return;
    longFired = false; dragMoved = false; dragX0 = e.clientX;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { longFired = true; showSizeMenu(tile); }, 460);
  });
  box.addEventListener('pointerup', e => {
    clearTimeout(pressTimer);
    const tile = e.target.closest('.tile');
    if (!tile) return;
    const dx = e.clientX - dragX0;
    if (tile.dataset.key === 'ai' && Math.abs(dx) > 40) { aiStep(dx > 0 ? -1 : 1); return; }
    if (!longFired && !dragMoved) tileAction(tile.dataset.key, tile);
  });
  box.addEventListener('pointermove', e => {
    if (Math.abs(e.clientX - dragX0) > 12) { dragMoved = true; clearTimeout(pressTimer); }
  });
  box.addEventListener('pointercancel', () => clearTimeout(pressTimer));
}
function showSizeMenu(tile) {
  const key = tile.dataset.key;
  const curSize = tile.dataset.size;
  const html = Object.entries(TILE_SIZES).map(([k, v]) =>
    `<button class="opt${k === curSize ? ' is-on' : ''}" data-size="${k}"><div class="prev" style="display:grid;place-items:center;font-size:20px;color:#888">${v.label}</div><span class="name">${v.label}</span></button>`).join('');
  const sheet = document.createElement('div');
  sheet.className = 'modal';
  sheet.innerHTML = `<div class="modal-mask"></div><div class="modal-card">
    <div class="modal-head"><b>卡片大小</b><button class="x">✕</button></div>
    <div class="opt-grid three" id="sizemenu">${html}</div></div>`;
  document.body.appendChild(sheet);
  const close = () => sheet.remove();
  sheet.querySelector('.modal-mask').onclick = close;
  sheet.querySelector('.x').onclick = close;
  sheet.querySelector('#sizemenu').onclick = e => {
    const b = e.target.closest('.opt');
    if (!b) return;
    CFG.tileSizes[key] = b.dataset.size;
    saveCfg();
    tile.dataset.size = b.dataset.size;
    renderTiles();
    close();
  };
}

/* ---------------- 漫游 ---------------- */
function buildRoam() {
  /* 已经在加载时不要再初始化第二轮，否则列会被重建、内容翻倍 */
  if (!S.roam.length && !S.roamLoading) roamReset();
}
function roamCols() {
  const grid = $('#roam-grid'); if (!grid) return;
  grid.innerHTML = '';
  /* 固定列宽 + 比屏幕更宽，这样左右也能拖出更多音乐 */
  S.roamCols = Math.max(6, Math.ceil(innerWidth / 240) + 3);
  for (let c = 0; c < S.roamCols; c++) {
    const col = document.createElement('div');
    col.className = 'roam-col';
    col.style.transform = `translateZ(${c % 2 ? -30 : 0}px)`;
    grid.appendChild(col);
  }
  roamApply();
}
function roamBounds() {
  const v = $('#view-roam'), g = $('#roam-grid');
  if (!v || !g) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  const vw = v.clientWidth, vh = v.clientHeight;
  const gw = g.scrollWidth, gh = g.scrollHeight;
  return { minX: Math.min(0, vw - gw - 24), maxX: 0, minY: Math.min(0, vh - gh - 24), maxY: 0 };
}
function roamClamp() {
  const b = roamBounds();
  S.roamX = clamp(S.roamX || 0, b.minX, b.maxX);
  S.roamY = clamp(S.roamY || 0, b.minY, b.maxY);
}
function roamApply() {
  const g = $('#roam-grid'); if (!g) return;
  /* 只移动，不做全局 rotateX / scale；透视造成的“越往下越大”随之消失 */
  g.style.transform = `translate3d(${Math.round(S.roamX || 0)}px,${Math.round(S.roamY || 0)}px,0)`;
}
function roamPan(dx, dy) {
  S.roamX = (S.roamX || 0) + dx;
  S.roamY = (S.roamY || 0) + dy;
  roamClamp();
  roamApply();
  const b = roamBounds();
  /* 快到底部就继续加载，越拖越长 */
  if (S.roamY < b.minY + 700 && S.roamY - (S.roamY - dy || 0) <= 0) roamMore();
}
var roamBound = false;
(function bindRoamPan() {
  if (roamBound) return;
  const stage = $('#roam-stage');
  if (!stage) return;
  roamBound = true;
  let drag = false, sx = 0, sy = 0, ox = 0, oy = 0, moved = 0;
  stage.addEventListener('pointerdown', e => {
    drag = true; moved = 0; sx = e.clientX; sy = e.clientY; ox = S.roamX || 0; oy = S.roamY || 0;
    stage.classList.add('dragging');
  });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    S.roamX = ox + dx; S.roamY = oy + dy;
    roamClamp(); roamApply();
    const b = roamBounds();
    if (S.roamY < b.minY + 800) roamMore();
  });
  const up = e => {
    if (!drag) return;
    drag = false; stage.classList.remove('dragging');
    if (moved > 10) { roamSuppress = true; setTimeout(() => { roamSuppress = false; }, 80); }
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => {
    roamPan(-(e.deltaX || 0), -(e.deltaY || 0));
    e.preventDefault();
  }, { passive: false });
})();
var roamSuppress = false;
function roamReset() {
  S.roam = []; S.roamIds = new Set(); S.roamPage = 0; S.roamLoading = false;
  S.roamX = null; S.roamY = 0;
  roamCols();
  roamMore();
  setTimeout(roamMore, 700);
}
function apiGet(path, query) {
  return new Promise((res, rej) => {
    if (!window.NMBridge || !window.NMBridge.api) return rej(new Error('需要 App 内运行'));
    const id = 'g' + (++httpSeq);
    httpPending[id] = { res: t => { try { res(JSON.parse(t)); } catch (e) { rej(e); } }, rej };
    window.NMBridge.api(path, query, id);
    setTimeout(() => { if (httpPending[id]) { delete httpPending[id]; rej(new Error('超时')); } }, 15000);
  });
}
async function roamMore() {
  if (S.roamLoading || !window.NMBridge || !window.NMBridge.api) return;
  S.roamLoading = true;
  let added = 0;
  try {
    let list = [];
    if (S.roamPage === 0) {
      const d = await apiGet('/api/personalized/newsong', 'limit=60');
      list = (d.result || []).map(x => ({
        nid: (x.song || {}).id || x.id,
        title: x.name || (x.song || {}).name || '',
        artist: (((x.song || {}).artists) || []).map(a => a.name).join(' / '),
        cover: (x.picUrl || '').replace(/^http:/, 'https:'),
        dur: (((x.song || {}).duration) || 0) / 1000,
      }));
    } else {
      const p = await apiGet('/api/personalized/playlist', 'limit=8&offset=' + (Math.random() * 30 | 0));
      const pls = (p.result || []).filter(x => x && x.id);
      const pick = pls[Math.floor(Math.random() * pls.length)];
      if (pick) {
        const d = await apiGet('/api/v6/playlist/detail', 'id=' + pick.id);
        const pl = d.playlist || {};
        list = (pl.tracks || []).map(t => ({
          nid: t.id, title: t.name,
          artist: (((t.ar || [])[0]) || {}).name || '',
          cover: ((((t.al || {}).picUrl) || '').replace(/^http:/, 'https:')) + '?param=300y300',
          dur: (t.dt || 0) / 1000,
        }));
      }
    }
    list.filter(x => x.nid && x.title).forEach(x => {
      if (S.roamIds.has(x.nid)) return;
      S.roamIds.add(x.nid);
      const id = 'rm-' + x.nid;
      const t = {
        id, nid: x.nid, title: x.title, artist: x.artist, album: '',
        cover: x.cover || genCover(x.title + ' ' + x.artist), dur: x.dur || 0, url: '', source: '网易云', hidden: true,
      };
      S.roam.push(t); S.online.push(t);
      roamCard(t); added++;
    });
    S.roamPage++;
  } catch (e) {
    if (S.roamPage === 0) toast('推荐加载失败：' + e.message);
  }
  if (S.roamX == null) {
    const v = $('#view-roam'), g = $('#roam-grid');
    if (v && g) { S.roamX = Math.round((v.clientWidth - g.scrollWidth) / 2); S.roamY = 0; roamClamp(); roamApply(); }
  }
  S.roamLoading = false;
  if (!added && S.roamPage < 6) setTimeout(roamMore, 400);
}
function roamCard(t) {
  const grid = $('#roam-grid'); if (!grid) return;
  if (!grid.children.length) roamCols();
  const el = document.createElement('button');
  el.className = 'rcard';
  const ratios = [.9, 1.25, 1.0, .72, 1.15, .85];
  el.style.aspectRatio = `1 / ${ratios[(S.roam.length - 1) % ratios.length]}`;
  el.innerHTML = `<img src="${t.cover}" alt=""><span class="sub">${esc(t.artist || '')}</span><span class="cap">${esc(t.title)}</span>`;
  el.onclick = () => {
    if (roamSuppress) return;
    grid.querySelectorAll('.rcard.is-on').forEach(x => x.classList.remove('is-on'));
    el.classList.add('is-on');
    roamPlay(t.id);
  };
  const cols = [...grid.children].sort((a, b) => a.offsetHeight - b.offsetHeight);
  cols[0].appendChild(el);
}
function roamPlay(id) {
  const t = S.online.find(x => x.id === id) || S.roam.find(x => x.id === id);
  if (!t) return;
  if (t.url) return play(id);
  if (!t.nid) return toast('这首没有音源');
  toast('获取播放地址…');
  window.NMBridge.api('/api/song/enhance/player/url',
    'ids=' + encodeURIComponent('[' + t.nid + ']') + '&br=128000', 'url:' + id);
}
/* ---------------- 搜索 ---------------- */
const SRC_COLOR = {
  '网易云': '#c62f2f', 'QQ': '#12b7a6', '酷狗': '#1f9bf0', '本地': '#5b5b5b',
};
function srcBadge(t) {
  const name = t.source || '';
  if (!name) return '';
  const c = SRC_COLOR[name] || '#7a7a7a';
  return `<span class="src-badge" style="color:${c};border-color:${c}">${esc(name)}</span>`;
}
function srcPriority(t) {
  const src = t.source || '';
  if (src === '本地') return 0;
  if (src === '网易云') return S.accounts && S.accounts.netease ? 1 : 4;
  if (src === 'QQ') return S.accounts && S.accounts.qq ? 1 : 5;
  if (src === '酷狗') return 6;
  return 7;
}
function renderResults() {
  const list = S.online.filter(t => !t.hidden).slice().sort((a, b) => srcPriority(a) - srcPriority(b));
  const box = $('#results');
  box.innerHTML = list.slice(0, 80).map((t, i) => `
    <div class="rrow${cur() && cur().id === t.id ? ' is-playing' : ''}" data-id="${t.id}" style="--i:${i}">
      <img class="cv" src="${t.cover}" alt="">
      <div><div class="tt">${esc(t.title)}${t.vip ? '<span class="vip">VIP</span>' : ''}${srcBadge(t)}</div><div class="sub">${esc(t.album || '')}</div></div>
      <div class="ar">${esc(t.artist || '')}</div>
      <div class="du">${t.dur ? fmt(t.dur) : '--:--'}</div>
    </div>`).join('');
  $('#empty-search').hidden = list.length > 0;
}
async function doSearch() {
  const kw = ($('#q').value || '').trim();
  if (!kw) return toast('输入点什么再搜');
  S.online = [];
  S.searchPending = 0;
  /* 本地先出结果 */
  S.tracks.filter(t => (t.title + ' ' + (t.artist || '') + ' ' + (t.album || '')).toLowerCase().includes(kw.toLowerCase()))
    .forEach(t => S.online.push(Object.assign({}, t, { source: '本地' })));
  renderResults();
  if (!window.NMBridge) return toast('请到 App 内搜索');
  toast('搜索中…');
  const add = (list, src) => {
    list.forEach(t => { if (!S.online.find(x => x.id === t.id)) S.online.push(t); });
    renderResults();
  };
  window.__addOnline = add;

  /* 网易云 */
  if (window.NMBridge.api) window.NMBridge.api('/api/search/get/web',
    's=' + encodeURIComponent(kw) + '&type=1&limit=20&offset=0', 'search');
  /* QQ */
  if (window.NMBridge.req) window.NMBridge.req('https://u.y.qq.com/cgi-bin/musicu.fcg',
    JSON.stringify({ comm: { ct: 19, cv: 1859, uin: '0' }, req: { method: 'DoSearchForQQMusicDesktop', module: 'music.search.SearchCgiService', param: { grp: 1, num_per_page: 20, page_num: 1, query: kw, search_type: 0 } } }),
    'https://y.qq.com/', 'qqsearch');
  /* 酷狗 */
  if (window.NMBridge.kgSearch) window.NMBridge.kgSearch(kw, 'kgsearch');
  /* 本地脚本音源 */
  (CFG.plugins || []).forEach(p => pluginSearch(p.id, kw, true));
}
window.__apiResult = (cb, json, err) => {
  if (httpPending[cb]) {
    const p = httpPending[cb]; delete httpPending[cb];
    if (err || !json) p.rej(new Error(err || '请求失败')); else p.res(json);
    return;
  }
  if (err || !json) {
    const m = /^(lyric|kglyric|qqlyric):(.+)$/.exec(cb);
    if (m) {
      const t = findTrack(m[2]);
      if (t) lyricFail(t);
      return;
    }
    toast('请求失败' + (err ? '：' + err : '')); return;
  }
  let d; try { d = JSON.parse(json); } catch (e) { toast('返回解析失败'); return; }
  if (cb === 'search') {
    const songs = (d.result && d.result.songs) || [];
    window.__addOnline(songs.map(x => ({
      id: 'on-' + x.id,
      nid: x.id,
      title: x.name,
      artist: ((x.artists || []).map(a => a.name).join(' / ')) || '',
      album: (x.album && x.album.name) || '',
      cover: genCover(x.name + ((x.album && x.album.name) || '')),
      dur: (x.duration || 0) / 1000,
      vip: x.fee === 1 || x.fee === 4,
      source: '网易云',
    })).slice(0, 40), 'netease');
    if (songs.length) {
      const ids = songs.slice(0, 30).map(x => x.id);
      window.NMBridge.api('/api/song/detail', 'ids=' + encodeURIComponent(JSON.stringify(ids)), 'cover');
    }
    return;
  }
  if (cb === 'qqsearch') {
    const list = (((d.req || {}).data || {}).body || {}).song?.list || [];
    window.__addOnline(list.map(x => ({
      id: 'qq-' + x.mid,
      mid: x.mid,
      title: x.name,
      artist: (x.singer || []).map(a => a.name).join(' / '),
      album: (x.album && x.album.name) || '',
      cover: 'https://y.gtimg.cn/music/photo_new/T002R300x300M000' + ((x.album && x.album.mid) || '') + '.jpg',
      dur: x.interval || 0,
      vip: !!(x.action && x.action.msgpay === 6),
      source: 'QQ',
    })).slice(0, 40), 'qq');
    return;
  }
  if (cb === 'kgsearch') {
    const list = ((d.data || {}).lists) || [];
    const clean = (v) => String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    window.__addOnline(list.map(x => ({
      id: 'kg-' + x.FileHash,
      hash: x.FileHash,
      albumId: x.AlbumID || '',
      title: clean(x.SongName),
      artist: clean(x.SingerName),
      album: clean(x.AlbumName),
      cover: (x.Image || '').replace('{size}', '240').replace(/^http:/, 'https:') || genCover(clean(x.SongName) + clean(x.AlbumName)),
      dur: x.Duration || 0,
      vip: (x.PayType || 0) > 0 || (x.Privilege || 0) >= 10,
      source: '酷狗',
    })).slice(0, 40), 'kugou');
    return;
  }
  if (cb.indexOf('kgurl:') === 0) {
    const id = cb.slice(6);
    const t = findTrack(id);
    if (!t) return;
    const u = d && d.url ? String(d.url).replace(/^http:/, 'https:') : '';
    if (!u) { toast('酷狗这首需要会员或没有版权'); return; }
    t.url = u;
    play(id);
    if (t.hash) window.NMBridge.kgLyric(t.hash, 'kglyric:' + id);
    return;
  }
  if (cb.indexOf('kglyric:') === 0) {
    const id = cb.slice(8);
    const t = findTrack(id);
    if (t) {
      if (d.content) t.lyrics = parseLrc(d.content);
      lyricDone(t);
    }
    return;
  }
  if (cb.indexOf('qqurl:') === 0) {
    const id = cb.slice(6);
    const t = findTrack(id);
    const info = ((((d.req_0 || {}).data || {}).midurlinfo) || [])[0] || {};
    const purl = info.purl || '';
    if (!purl) { toast('QQ 音乐这首没有版权或需要会员'); return; }
    t.url = 'https://ws.stream.qqmusic.qq.com/' + purl;
    play(id);
    if (t.mid) window.NMBridge.req('https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=' + t.mid + '&format=json&nobase64=1', '', 'https://y.qq.com/portal/player.html', 'qqlyric:' + id);
    return;
  }
  if (cb.indexOf('qqlyric:') === 0) {
    const id = cb.slice(8);
    const t = findTrack(id);
    if (t) {
      if (d.lyric) t.lyrics = parseLrc(d.lyric);
      lyricDone(t);
    }
    return;
  }
  if (cb.indexOf('pldetail:') === 0) {
    const pl = d.playlist || d.result || {};
    const tracks = (pl.tracks || []).map(t => {
      const al = t.al || t.album || {};
      const ar = (t.ar || t.artists || [])[0] || {};
      const pic = (al.picUrl || '').replace(/^http:/, 'https:');
      return {
        id: 'rm-' + t.id, nid: t.id, title: t.name || '',
        artist: ar.name || '',
        album: al.name || '',
        cover: pic ? pic + '?param=300y300' : genCover((t.name || '') + (ar.name || '')),
        dur: (t.dt || t.duration || 0) / 1000,
        url: '', source: '网易云', hidden: true,
      };
    });
    if (!tracks.length) { toast('这个歌单没有可播放的歌'); return; }
    tracks.forEach(t => { if (!S.online.find(x => x.id === t.id)) S.online.push(t); });
    openPlaylist(pl.name || '歌单', tracks, 0);
    return;
  }
  if (cb === 'cover') {
    (d.songs || []).forEach(x => {
      const t = S.online.find(y => y.nid === x.id);
      if (t && x.album && x.album.picUrl) t.cover = x.album.picUrl.replace(/^http:/, 'https:') + '?param=240y240';
    });
    renderResults();
    return;
  }
  if (cb.indexOf('url:') === 0) {
    const id = cb.slice(4);
    const it = (d.data || [])[0];
    const t = findTrack(id);
    if (it && it.url && t) {
      t.url = String(it.url).replace(/^http:/, 'https:');
      play(id);
    } else {
      toast(it && it.code === 404 ? '这首没有版权或需要会员' : '拿不到播放地址');
    }
    return;
  }
  if (cb.indexOf('lyric:') === 0) {
    const id = cb.slice(6);
    const t = findTrack(id);
    if (t) {
      try {
        t.lyrics = t.lyrics || [];
        if (d && d.lrc && d.lrc.lyric) {
          t.lyrics = parseLrc(d.lrc.lyric);
          if (d.tlyric && d.tlyric.lyric) mergeTlrc(t.lyrics, parseLrc(d.tlyric.lyric));
        }
      } catch (e) {
        t.lyrics = t.lyrics || [];
      }
      lyricDone(t);
    }
    return;
  }
};
function normalize(d) {
  const arr = d.result?.songs || d.data?.body?.song?.list || d.data || d.songs || [];
  return (Array.isArray(arr) ? arr : []).map(o => ({
    id: 'on-' + (o.id || o.songmid || hash(o.name || '')),
    title: o.name || o.title || o.songname || '',
    artist: o.artists?.[0]?.name || o.ar?.[0]?.name || o.singer?.[0]?.name || '',
    album: o.album?.name || o.al?.name || '',
    cover: o.picUrl || o.al?.picUrl || genCover(o.name || 'x'),
    dur: (o.dt || 0) / 1000 || 0,
    vip: !!(o.fee === 1 || o.vip),
  })).filter(x => x.title).slice(0, 40);
}
function playOnline(t) { if (t.url) play(t.id); else fetchAndPlay(t); }
function fetchAndPlay(t) {
  if (!t) return;
  if (t.url) return play(t.id);
  if (t.nid && window.NMBridge && window.NMBridge.api) {
    toast('获取播放地址…');
    window.NMBridge.api('/api/song/enhance/player/url',
      'ids=' + encodeURIComponent('[' + t.nid + ']') + '&br=128000', 'url:' + t.id);
    return;
  }
  if (t.hash && window.NMBridge && window.NMBridge.kgUrl) { toast('获取播放地址…'); window.NMBridge.kgUrl(t.hash, 'kgurl:' + t.id); return; }
  if (t.mid && window.NMBridge && window.NMBridge.req) {
    toast('获取播放地址…');
    window.NMBridge.req('https://u.y.qq.com/cgi-bin/musicu.fcg',
      JSON.stringify({ req_0: { module: 'vkey.GetVkeyServer', method: 'CgiGetVkey', param: { guid: '10000', songmid: [t.mid], songtype: [0], uin: '0', loginflag: 1, platform: '20' } }, comm: { uin: 0, format: 'json', ct: 24, cv: 0 } }),
      'https://y.qq.com/', 'qqurl:' + t.id);
    return;
  }
  if (t.pl) return pluginPlay(t.id);
  toast('没有可播放的地址');
}

/* ---------------- 歌词请求：缓存 / 超时重试 / 切歌取消 ---------------- */
function lyricKey(t) {
  if (!t) return '';
  if (t.nid) return 'n' + t.nid;
  if (t.mid) return 'q' + t.mid;
  if (t.hash) return 'k' + t.hash;
  return '';
}
function lyricSender(t) {
  if (!t) return null;
  if (t.nid && window.NMBridge && window.NMBridge.api)
    return () => window.NMBridge.api('/api/song/lyric', 'id=' + t.nid + '&lv=1&kv=0&tv=-1', 'lyric:' + t.id);
  if (t.mid && window.NMBridge && window.NMBridge.req)
    return () => window.NMBridge.req('https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=' + t.mid + '&format=json&nobase64=1', '', 'https://y.qq.com/portal/player.html', 'qqlyric:' + t.id);
  if (t.hash && window.NMBridge && window.NMBridge.kgLyric)
    return () => window.NMBridge.kgLyric(t.hash, 'kglyric:' + t.id);
  return null;
}
function lyricIsCurrent(t) { const c = cur(); return !!(c && t && c.id === t.id); }
function lyricStore(t) {
  const k = lyricKey(t);
  if (k && t.lyrics && t.lyrics.length) S.lyricCache.set(k, t.lyrics.map(l => l.slice()));
}
function lyricApplyCache(t) {
  const k = lyricKey(t); if (!k) return false;
  const c = S.lyricCache.get(k);
  if (c && c.length) { t.lyrics = c.map(l => l.slice()); return true; }
  return false;
}
function lyricPaint(t) { if (lyricIsCurrent(t)) { renderLyrics(t); renderCardLyrics(t); } }
function cancelLyric(t) {
  if (!t) return;
  clearTimeout(t._lyrT); t._lyrT = 0; t._lyrBusy = false; t._lyrPending = false;
}
function lyricFail(t) {
  if (!t) return;
  t._lyrBusy = false;
  clearTimeout(t._lyrT); t._lyrT = 0;
  if (!t._lyrPending) return;
  if (t.lyrics && t.lyrics.length) { t._lyrPending = false; lyricPaint(t); return; }
  if (lyricApplyCache(t)) { t._lyrPending = false; lyricPaint(t); return; }
  const n = (t._lyrTries || 0) + 1;
  if (n > 3) { t._lyrTries = n; t._lyrPending = false; lyricPaint(t); return; }
  t._lyrTries = n;
  ensureLyrics(t, false);
}
function lyricDone(t) {
  if (!t) return;
  clearTimeout(t._lyrT); t._lyrT = 0;
  t._lyrBusy = false; t._lyrPending = false; t._lyrTries = 0;
  lyricStore(t);
  lyricPaint(t);
}
function ensureLyrics(t, reset) {
  if (!t) return;
  if (!t.lyrics || !t.lyrics.length) lyricApplyCache(t);
  if (t.lyrics && t.lyrics.length) {
    clearTimeout(t._lyrT); t._lyrT = 0; t._lyrBusy = false; t._lyrPending = false;
    if (lyricIsCurrent(t)) lyricPaint(t);
    return;
  }
  const send = lyricSender(t);
  if (!send) {
    clearTimeout(t._lyrT); t._lyrT = 0; t._lyrBusy = false; t._lyrPending = false;
    if (lyricIsCurrent(t)) lyricPaint(t);
    return;
  }
  if (t._lyrBusy) return;
  if (reset) t._lyrTries = 0;
  t._lyrPending = true; t._lyrBusy = true;
  clearTimeout(t._lyrT);
  if (lyricIsCurrent(t)) lyricPaint(t);
  send();
  t._lyrT = setTimeout(() => lyricFail(t), 4000);
}

/* ---------------- 播放 ---------------- */
function play(id) {
  const t = findTrack(id);
  if (!t || !t.url) { toast('没有可播放的地址'); return; }
  const prev = cur();
  if (prev && prev !== t) cancelLyric(prev);
  let i = S.queue.indexOf(id);
  if (i < 0) { S.queue.push(id); i = S.queue.length - 1; }
  S.idx = i;
  /* 本地曲只有带 .lrc 才有词，不要假装在加载 */
  if (!t.lyrics || !t.lyrics.length) lyricApplyCache(t);
  t._lyrPending = (!t.lyrics || !t.lyrics.length) && !!(t.nid || t.mid || t.pl);
  audio.src = t.url;
  audio.play().catch(() => {});
  paint(t);
  openPlayer();
  /* 播放页打开后再兜底一次：没有进行中的请求就立刻发歌词，不会把 loading 锁死 */
  ensureLyrics(t, true);
  renderPlayerCard(); renderResults();
}
function pushMedia() {
  if (!window.NMBridge || !window.NMBridge.mediaUpdate) return;
  const t = cur();
  window.NMBridge.mediaUpdate(t ? (t.title || '') : '', t ? (t.artist || '') : '',
    t ? (t.cover || '') : '', !audio.paused, Math.round((audio.currentTime || 0) * 1000));
}
function paint(t) {
  $('#p-art').src = t.cover;
  const st = $('#cover-stage');
  if (st) {
    if (t.cover) { st.style.setProperty('--cover-img', `url("${t.cover}")`); st.classList.remove('no-art'); }
    else { st.style.removeProperty('--cover-img'); st.classList.add('no-art'); }
  }
  $('#p-title').textContent = t.title;
  $('#p-artist').textContent = t.artist || 'NIGHT MUSIC';
  $('#player-bg').style.backgroundImage = `url("${t.cover}")`;
  const lb = $('#btn-like'); if (lb) lb.classList.toggle('on', S.liked.has(t.id));
  renderLyrics(t);
  pushMedia();
}
function toggle() {
  if (!audio.src) { const f = cur() || S.tracks[0]; if (f) play(f.id); return; }
  audio.paused ? audio.play().catch(() => {}) : audio.pause();
}
function next(d = 1) {
  if (!S.queue.length) return;
  if (S.playMode === 'shuffle' && S.queue.length > 1 && d === 1) {
    let i = S.idx;
    while (i === S.idx) i = Math.floor(Math.random() * S.queue.length);
    S.idx = i;
  } else {
    S.idx = (S.idx + d + S.queue.length) % S.queue.length;
  }
  play(S.queue[S.idx]);
}
/* 浮层打开时导航栏不高亮任何项 */
function navDim(on) {
  if (on) { $$('.tab').forEach(x => x.classList.remove('is-on')); return; }
  $$('.tab').forEach(x => x.classList.toggle('is-on', x.dataset.view === S.view));
}
function openPlayer() {
  const c = cur();
  if (!c) { toast('先放一首歌'); return; }
  const pl = $('#playlist');
  if (pl && !pl.hidden) { pl.hidden = true; S.plOpen = false; clearTimeout(S.plTimer); }
  $('#player').hidden = false; $('#player').classList.remove('is-out'); navDim(true);
  /* 播放页初始化完成：仍在 loading 且没有在途请求时，主动补一次 */
  requestAnimationFrame(() => {
    const t = cur();
    if (t && (!t.lyrics || !t.lyrics.length) && t._lyrPending && !t._lyrBusy) ensureLyrics(t, false);
  });
}
function closePlayer() { $('#player').hidden = true; navDim(false); }

/* 歌词：渐变切换 */
function renderLyrics(t) {
  S.lyricIdx = -1;
  const box = $('#p-lyrics');
  if (!t.lyrics || !t.lyrics.length) {
    const pend = t._lyrPending;
    box.innerHTML = pend
      ? '<div class="ln cur"><div class="en">歌词加载中…</div><div class="zh">' + esc(t.title) + '</div></div>'
      : '<div class="ln cur"><div class="en">暂无歌词</div><div class="zh">这首可能没有歌词</div></div>';
    return;
  }
  box.innerHTML = t.lyrics.map(l => `<div class="ln"><div class="en">${esc(l[1])}</div><div class="zh">${esc(l[2] || '')}</div></div>`).join('');
  /* 上下各留半屏，保证第一句/最后一句也能滚到容器正中 */
  const h = box.clientHeight || innerHeight * .6;
  box.style.paddingTop = (h * .5) + 'px';
  box.style.paddingBottom = (h * .5) + 'px';
  syncLyrics(audio.currentTime || 0);
  S.lyricIdx = -1;
}
function syncLyrics(time) {
  const t = cur();
  if (!t || !t.lyrics || !t.lyrics.length) return;
  let i = -1;
  for (let k = 0; k < t.lyrics.length; k++) { if (time >= t.lyrics[k][0]) i = k; else break; }
  if (i === S.lyricIdx) return;
  const nodes = $('#p-lyrics').children;
  [...nodes].forEach((n, k) => {
    n.classList.toggle('cur', k === i);
    n.classList.toggle('past', k < i);
  });
  S.lyricIdx = i;
  if (i >= 0 && nodes[i]) {
    const box = $('#p-lyrics');
    const seq = (S.lyricCenterSeq = (S.lyricCenterSeq || 0) + 1);
    const center = () => {
      if (S.lyricCenterSeq !== seq || !nodes[i]) return;
      /* 用实际 offsetHeight（含两行换行）把当前行的中心对齐容器 50% */
      const target = Math.max(0, nodes[i].offsetTop - box.clientHeight / 2 + nodes[i].offsetHeight / 2);
      box.scrollTo({ top: target, behavior: 'smooth' });
    };
    /* 等 .cur 字号/换行完成布局后再定一次，避免按动前旧高度计算 */
    requestAnimationFrame(center);
    clearTimeout(S.lyricCenterT);
    S.lyricCenterT = setTimeout(center, 520);
  }
  renderCardLyrics(t);
}

/* ---------------- 歌单页 ---------------- */
function openPlaylist(title, tracks, startIdx) {
  navDim(true);
  /* 首页点歌单后，抬手事件可能补一个 click 落到刚出现的卡片上；100ms 内忽略选择 */
  plSuppress = true;
  clearTimeout(S.plGuard);
  S.plGuard = setTimeout(() => { plSuppress = false; }, 100);
  S.plTracks = tracks.slice();
  S.plIndex = Math.min(Math.max(0, startIdx | 0), Math.max(0, tracks.length - 1));
  S.plW = 0;
  $('#pl-title').textContent = title || '歌单';
  const stage = $('#pl-stage');
  stage.dataset.mode = CFG.plMode;
  stage.scrollLeft = 0;
  const card = (t, i) => `<div class="pl-card${i === S.plIndex ? ' is-on' : ''}" data-i="${i}" style="--i:${Math.min(i, 14)}">
        <img src="${t.cover}" alt="" loading="lazy" decoding="async">
        <span class="clip"></span>
        <span class="corner tl"></span><span class="corner br"></span>
        <span class="cname">${esc(t.title)}</span>
      </div>`;
  stage.innerHTML = CFG.plMode === 'shelf'
    ? `<div class="pl-rail">${tracks.map(card).join('')}</div>`
    : `<div class="pl-wall">${tracks.map(card).join('')}</div>`;
  const st = $('#pl-shelf-title');
  if (st) {
    if (CFG.plMode === 'shelf') { st.hidden = false; st.textContent = title || '歌单'; }
    else st.hidden = true;
  }
  const h1 = $('#pl-title');
  if (h1) h1.style.visibility = CFG.plMode === 'shelf' ? 'hidden' : '';
  $('#playlist').hidden = false;
  S.plOpen = true;
  requestAnimationFrame(() => {
    if (CFG.plMode === 'shelf') layoutShelf();
    else {
      const c = $('.pl-wall') && $('.pl-wall').children[S.plIndex];
      if (c) {
        const st = $('#pl-stage');
        st.scrollLeft = c.offsetLeft - (st.clientWidth - c.offsetWidth) / 2;
      }
    }
  });
}
function shelfCenter(i) {
  const rail = $('.pl-rail');
  if (!rail) return 0;
  const cards = rail.children;
  const c = cards[clamp(i, 0, Math.max(0, cards.length - 1))];
  if (!c) return 0;
  if (!S.plW) S.plW = cards[0].offsetWidth || 200;
  const stageW = rail.parentElement ? rail.parentElement.clientWidth : innerWidth;
  return c.offsetLeft - (stageW - S.plW) / 2;
}
/* 只算视口附近 ±7 张，远处的不参与逐帧计算 */
function layoutShelf() {
  const rail = $('.pl-rail');
  if (!rail) return;
  const cards = rail.children;
  if (!cards.length) return;
  if (!S.plW) S.plW = cards[0].offsetWidth || 200;
  if (cards.length > 1) S.plStep = cards[1].offsetLeft - cards[0].offsetLeft;
  const win = 7;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const d = i - S.plIndex, ad = Math.abs(d);
    if (ad > win) {
      if (c.dataset.off !== '1') { c.dataset.off = '1'; c.style.transform = 'translateZ(-700px)'; c.style.opacity = '0'; }
      continue;
    }
    if (c.dataset.off === '1') { delete c.dataset.off; c.style.opacity = ''; }
    c.style.transform = `rotateY(${-d * 24}deg) translateZ(${-ad * 80}px) scale(${1 - ad * .055})`;
    c.style.zIndex = String(60 - ad);
    if (ad === 0) c.classList.add('is-on'); else c.classList.remove('is-on');
  }
  /* 让选中的那张正好落在舞台正中 */
  rail.style.transform = `translateY(-50%) translateX(${-shelfCenter(S.plIndex)}px)`;
}
/* 滑动选中后停 3 秒自动播放 */
function plArm() {
  clearTimeout(S.plTimer);
  S.plTimer = setTimeout(() => {
    if (!S.plOpen) return;
    const t = S.plTracks[S.plIndex];
    if (t) fetchAndPlay(t);
  }, 1000);
}
function plSelect(i) {
  S.plIndex = clamp(i, 0, S.plTracks.length - 1);
  if (CFG.plMode === 'shelf') layoutShelf();
  else {
    [...$('.pl-wall').children].forEach((c, k) => c.classList.toggle('is-on', k === S.plIndex));
    const c = $('.pl-wall').children[S.plIndex];
    if (c) {
      const stage = $('#pl-stage');
      stage.scrollTo({ left: c.offsetLeft - (stage.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' });
    }
  }
}

/* 设置页播放器预览：用真实当前歌曲 */
function renderPlayPrev() {
  const cur = S.idx >= 0 ? S.tracks.find(t => t.id === S.queue[S.idx]) : null;
  const cv = $('#pp-cover');
  if (cv) {
    if (cur && cur.cover) { cv.style.background = '#111'; cv.innerHTML = `<img src="${cur.cover}" alt="">`; }
    else { cv.style.background = 'linear-gradient(140deg,#7a7a7a,#3d3d3d)'; cv.innerHTML = ''; }
  }
  const ly = $('#pp-lyr');
  if (ly) {
    if (cur && cur.lyrics && cur.lyrics.length) {
      let i = 0;
      for (let k = 0; k < cur.lyrics.length; k++) if (audio.currentTime >= cur.lyrics[k][0]) i = k;
      const rows = [cur.lyrics[i - 1], cur.lyrics[i], cur.lyrics[i + 1], cur.lyrics[i + 2]].filter(Boolean);
      ly.innerHTML = rows.map((l, k) => `<i class="${k === 1 ? 'on' : ''}">${esc(l[1] || '')}</i>`).join('');
    } else if (cur) {
      /* 预览以当前播放的歌为主：没歌词就显示歌名/歌手 */
      ly.innerHTML = `<i>${esc(cur.artist || '')}</i><i class="on">${esc(cur.title || '')}</i><i>${esc(cur.album || '')}</i><i>${cur._lyrPending ? '歌词加载中…' : '暂无歌词'}</i>`;
    } else {
      ly.innerHTML = '<i>还没有在播放的歌曲</i><i class="on">先放一首歌</i><i>这里会显示它的歌词</i>';
    }
  }
  const mt = $('#pp-meta');
  if (mt) mt.innerHTML = `<b>${esc(cur ? cur.title : '没有正在播放的歌曲')}</b><span>${esc(cur ? (cur.artist || '') : '')}</span>`;
  const fill = document.querySelector('.pp-fill');
  if (fill) fill.style.width = ((audio.duration ? audio.currentTime / audio.duration : 0) * 100).toFixed(1) + '%';
}

/* ---------------- 设置面板 ---------------- */
function setPanel(name) {
  const p = $('#set-panel');
  if (name === 'platform') {
    const plats = [
      { id: 'netease', name: '网易云音乐', icon: 'icons/netease.png' },
      { id: 'qq', name: 'QQ音乐', icon: 'icons/qqmusic.png' },
      { id: 'kugou', name: '酷狗音乐', icon: 'icons/kugou.png' },
    ];
    p.innerHTML = plats.map(x => {
      const acc = S.accounts[x.id];
      return `<div class="plat-row">
        <img class="pico" src="${x.icon}" alt="">
        <span class="pname">${x.name}</span>
        ${x.id === 'kugou'
          ? `<span class="pstate muted">免登录 · 免费曲库</span>`
          : acc
          ? `<span class="avatar"${acc.avatar ? ` style="background-image:url('${esc(acc.avatar)}')"` : ''}></span>
             <span class="pstate">${esc(acc.nickname || '已登录')}</span>
             <button data-logout="${x.id}">退出</button>`
          : `<span class="pstate muted">未登录</span>
             <button class="primary" data-login="${x.id}">登录</button>`}
      </div>`;
    }).join('') + `
      <p class="adv-hint plat-note">酷狗走官方免登录曲库：免费歌曲能直接搜、直接播；VIP 或版权受限的曲目只能在酷狗 App 里听，扫码登录接口被官方签名拦住，所以这里不提供登录。</p>
      <div class="set-sec src-sec">
        <h3>本地音源（JS）</h3>
        <p class="adv-hint">导入自己写的 <code>.js</code> 音源脚本，它就会在搜索页多出一个音源。脚本里导出 <code>search()</code>，可选 <code>getUrl()</code>、<code>getLyric()</code>，请求用 <code>api.http()</code>。点「载入示例」看现成写法。</p>
        <div class="src-actions">
          <button class="btn" id="src-import">导入 .js 文件</button>
          <button class="btn ghost" id="src-sample">载入示例</button>
        </div>
        <div class="src-list" id="src-list"></div>
      </div>`;
    p.querySelectorAll('[data-login]').forEach(b => b.onclick = () => openLogin(b.dataset.login));
    p.querySelectorAll('[data-logout]').forEach(b => b.onclick = () => {
      delete S.accounts[b.dataset.logout]; saveAcc(); setPanel('platform'); toast('已退出');
    });
    const imp = $('#src-import');
    if (imp) imp.onclick = () => {
      if (!window.NMBridge || !window.NMBridge.pickSource) return toast('网页预览模式不能导入，请到 App 内操作');
      window.NMBridge.pickSource();
    };
    const smp = $('#src-sample');
    if (smp) smp.onclick = () => loadSampleSource();
    renderSrcList();
    return;
  }
  if (name === 'ui') {
    p.innerHTML = `
      <div class="set-sec">
        <h3>播放器设置</h3>
        <div class="ui-grid">
          <div class="ui-prev">
            <div class="playprev" id="playprev">
              <div class="pp-nav"><img class="pp-logo" src="icons/night_logo.png" alt=""><span class="pp-tabs"><i>首页</i><i class="on">漫游</i><i>搜索</i></span><span class="pp-gear"></span></div>
              <div class="pp-main">
                <div class="pp-cover" id="pp-cover"></div>
                <div class="pp-lyr" id="pp-lyr"></div>
              </div>
              <div class="pp-meta" id="pp-meta"><b>Closer</b><span>The Chainsmokers / Halsey</span></div>
              <div class="pp-bar"><i class="pp-fill"></i></div>
            </div>
          </div>
          <div class="ui-ctrl">
            <div class="slider-row">
              <div class="sline"><span class="k">歌曲封面大小</span><span class="v" id="v-cover">${Math.round(CFG.coverSize * 100)}%</span></div>
              <input type="range" id="s-cover" min="70" max="140" value="${Math.round(CFG.coverSize * 100)}">
            </div>
            <div class="slider-row">
              <div class="sline"><span class="k">歌词大小</span><span class="v" id="v-lyric">${Math.round(CFG.lyricSize * 100)}%</span></div>
              <input type="range" id="s-lyric" min="70" max="140" value="${Math.round(CFG.lyricSize * 100)}">
            </div>
            <div class="slider-row">
              <div class="sline"><span class="k">封面与歌词间距</span><span class="v" id="v-gap">${CFG.coverGap}px</span></div>
              <input type="range" id="s-gap" min="0" max="60" value="${CFG.coverGap}">
            </div>
            <div class="set-row"><span class="k">3D 歌曲封面<div class="hint">封面、歌名与歌词随设备倾角立体转动</div></span>
              <label class="toggle"><input type="checkbox" id="c-3d" ${CFG.cover3d ? 'checked' : ''}><span class="tr"></span></label></div>
          </div>
        </div>
      </div>
      <div class="set-sec">
        <h3>歌单界面样式</h3>
        <div class="opt-grid two" id="opt-pl">
          <button class="opt${CFG.plMode === 'shelf' ? ' is-on' : ''}" data-v="shelf">
            <div class="prev shot"><img src="prev/shelf.png" alt=""></div>
            <span class="name">旋转歌单架</span></button>
          <button class="opt${CFG.plMode === 'wall' ? ' is-on' : ''}" data-v="wall">
            <div class="prev shot"><img src="prev/wall.png" alt=""></div>
            <span class="name">歌单墙</span></button>
        </div>
      </div>
      <div class="set-sec">
        <h3>导航栏半透明样式</h3>
        <div class="opt-grid two" id="opt-alpha">
          <button class="opt${CFG.navAlpha === 'trans' ? ' is-on' : ''}" data-v="trans">
            <div class="prev shot"><img src="prev/trans.png" alt=""></div>
            <span class="name">半透明</span></button>
          <button class="opt${CFG.navAlpha === 'frost' ? ' is-on' : ''}" data-v="frost">
            <div class="prev shot"><img src="prev/frost.png" alt=""></div>
            <span class="name">磨砂玻璃</span></button>
        </div>
      </div>
      <div class="set-sec">
        <h3>导航栏样式</h3>
        <div class="opt-grid two" id="opt-nav">
          <button class="opt${CFG.navStyle === 'notch' ? ' is-on' : ''}" data-v="notch">
            <div class="prev shot"><img src="prev/notch.png" alt=""></div>
            <span class="name">刘海</span></button>
          <button class="opt${CFG.navStyle === 'cap' ? ' is-on' : ''}" data-v="cap">
            <div class="prev shot"><img src="prev/cap.png" alt=""></div>
            <span class="name">胶囊</span></button>
          <button class="opt${CFG.navStyle === 'full' ? ' is-on' : ''}" data-v="full">
            <div class="prev shot"><img src="prev/full.png" alt=""></div>
            <span class="name">全屏</span></button>
        </div>
      </div>`;
    const bindSlider = (id, key, vid, fmtFn, applyFn) => {
      const el = $('#' + id), v = $('#' + vid);
      el.oninput = () => {
        CFG[key] = id === 's-gap' ? +el.value : el.value / 100;
        v.textContent = fmtFn(CFG[key]);
        applyFn && applyFn();
        saveCfg();
      };
    };
    bindSlider('s-cover', 'coverSize', 'v-cover', x => Math.round(x * 100) + '%', () => document.documentElement.style.setProperty('--cover-size', CFG.coverSize));
    bindSlider('s-lyric', 'lyricSize', 'v-lyric', x => Math.round(x * 100) + '%', () => document.documentElement.style.setProperty('--lyric-size', CFG.lyricSize));
    bindSlider('s-gap', 'coverGap', 'v-gap', x => x + 'px', () => document.documentElement.style.setProperty('--cover-gap', CFG.coverGap + 'px'));
    $('#c-3d').onchange = e => { CFG.cover3d = e.target.checked; applyCfg(); saveCfg(); };
    const optBind = (id, key) => {
      const box = $('#' + id);
      box.onclick = e => {
        const b = e.target.closest('.opt'); if (!b) return;
        [...box.children].forEach(x => x.classList.toggle('is-on', x === b));
        CFG[key] = b.dataset.v;
        applyCfg(); saveCfg();
        if (key === 'plMode' && S.plOpen) openPlaylist($('#pl-title').textContent, S.plTracks);
      };
    };
    optBind('opt-pl', 'plMode'); optBind('opt-alpha', 'navAlpha'); optBind('opt-nav', 'navStyle');
    renderPlayPrev();
    return;
  }
  if (name === 'ai') {
    const curProv = aiProv(CFG.aiProvider);
    p.innerHTML = `
      <div class="set-sec">
        <h3>AI 歌单</h3>
        <div class="set-row"><span class="k">首页「AI 歌单」磁贴<div class="hint">点一下按当前口味现场生成，长按可改卡片大小</div></span></div>
        <div class="ai-field"><span class="k">口味来源</span>
          <span class="v">我的喜欢 · 漫游候选 · 每日推荐</span></div>
        <button class="btn wide" id="ai-gen" style="margin-top:12px">现在生成一份</button>
      </div>
      <div class="set-sec">
        <h3>漫游排序</h3>
        <div class="set-row"><span class="k">启用 AI 排序<div class="hint">按「我的喜欢」给漫游排序，越听越准</div></span>
          <label class="toggle"><input type="checkbox" id="ai-on" ${CFG.aiOn ? 'checked' : ''}><span class="tr"></span></label></div>
        <div class="ai-field"><span class="k">服务商</span>
          <div class="ai-chips" id="ai-prov">${AI_PROVIDERS.map(x => `<button class="chip${x.id === curProv.id ? ' is-on' : ''}" data-id="${x.id}">${x.name}</button>`).join('')}</div></div>
        <div class="ai-field"><span class="k">模型</span>
          ${curProv.models.length
            ? `<div class="ai-chips" id="ai-models">${curProv.models.map(m => `<button class="chip${m === CFG.aiModel ? ' is-on' : ''}" data-m="${m}">${m}</button>`).join('')}</div>`
            : `<input type="text" id="ai-model" placeholder="模型名，例如 deepseek-chat" value="${esc(CFG.aiModel)}">`}</div>
        <div class="ai-field"><span class="k">API Key</span>
          <input type="password" id="ai-key" placeholder="只填这里，地址和模型自动带出" value="${esc(CFG.aiKey)}"></div>
        ${curProv.id === 'custom' ? `<div class="ai-field"><span class="k">接口地址</span>
          <input type="text" id="ai-base" placeholder="https://example.com/v1" value="${esc(CFG.aiBase)}"></div>` : ''}
        <div style="display:flex;gap:10px;margin-top:14px">
          <button class="btn" id="ai-test" style="flex:1">测试连接</button>
        </div>
        <p class="ai-hint" id="ai-hint">${CFG.aiOn && CFG.aiKey ? '已启用 · ' + curProv.name + ' / ' + esc(CFG.aiModel) : '未启用 · 本地口味规则，不上传任何数据'}</p>
      </div>
      <div class="set-sec">
        <h3>本地口味规则</h3>
        <div class="ai-note">不接 AI 时，漫游按「我的喜欢」的歌手、专辑、时长偏好加权打散，不上传任何数据。</div>
      </div>`;
    $('#ai-on').onchange = e => {
      CFG.aiOn = e.target.checked; saveCfg();
      $('#ai-hint').textContent = CFG.aiOn && CFG.aiKey ? ('已启用 · ' + curProv.name + ' / ' + (CFG.aiModel || '默认模型')) : (CFG.aiOn ? '已开启，但还没填 API Key' : '未启用 · 本地口味规则，不上传任何数据');
    };
    const bind = (id, key, msg) => {
      const el = $('#' + id); if (!el) return;
      el.onchange = () => { CFG[key] = el.value.trim(); saveCfg(); toast(msg); };
    };
    bind('ai-base', 'aiBase', '接口已保存');
    bind('ai-key', 'aiKey', 'Key 已保存');
    bind('ai-model', 'aiModel', '模型已保存');
    $('#ai-prov').onclick = e => {
      const b = e.target.closest('.chip'); if (!b) return;
      const pr = aiProv(b.dataset.id);
      CFG.aiProvider = pr.id;
      if (pr.base) CFG.aiBase = pr.base;
      if (pr.models.length && pr.models.indexOf(CFG.aiModel) < 0) CFG.aiModel = pr.models[0];
      saveCfg();
      setPanel('ai');
    };
    const mrow = $('#ai-models');
    if (mrow) mrow.onclick = e => {
      const b = e.target.closest('.chip'); if (!b) return;
      CFG.aiModel = b.dataset.m;
      saveCfg();
      [...mrow.children].forEach(x => x.classList.toggle('is-on', x === b));
    };
    $('#ai-test').onclick = () => testAI();
    $('#ai-gen').onclick = () => { $('#settings').hidden = true; navDim(false); openAiPlaylist(); };
    return;
  }
  p.innerHTML = `
    <div class="about-row"><span>版本</span><span class="v">M beta1</span></div>
    <div class="about-row"><span>QQ群</span><span class="v"><button class="qq-link" id="qq-link">729920329</button></span></div>
    <div class="about-foot">9版极夜之光工作室出品</div>`;
  const ql = $('#qq-link');
  if (ql) ql.onclick = () => {
    const url = 'mqqapi://card/show_pslcard?src_type=internal&version=1&uin=729920329&card_type=group&source=qrcode';
    if (window.NMBridge && window.NMBridge.openUrl) window.NMBridge.openUrl(url, 'https://qm.qq.com/');
    else location.href = 'https://qm.qq.com/';
  };
}
async function testAI() {
  const hint = $('#ai-hint');
  if (!hint) return;
  if (!CFG.aiKey) { hint.textContent = '先填 API Key'; return; }
  hint.textContent = '连接中…';
  try {
    const t = await aiChat([{ role: 'user', content: '只回复 ok' }], 8);
    hint.textContent = '连接正常 · ' + t.trim().slice(0, 24);
  } catch (e) {
    hint.textContent = '连接失败 · ' + e.message;
  }
}
function moveIndicator() {
  const on = $('#set-menu .set-item.is-on');
  const ind = $('#set-indicator');
  if (!on || !ind) return;
  ind.style.top = on.offsetTop + 'px';
  ind.style.height = on.offsetHeight + 'px';
}
function openSettings(panel) {
  panel = panel || 'platform';
  navDim(true);
  $('#settings').hidden = false;
  $$('#set-menu .set-item').forEach(x => x.classList.toggle('is-on', x.dataset.panel === panel));
  setPanel(panel);
  requestAnimationFrame(moveIndicator);
}
$('#btn-settings').onclick = () => openSettings('platform');
$('#set-close').onclick = () => { $('#settings').hidden = true; navDim(false); };
$('#set-menu').onclick = e => {
  const b = e.target.closest('.set-item'); if (!b) return;
  $$('#set-menu .set-item').forEach(x => x.classList.toggle('is-on', x === b));
  moveIndicator();
  setPanel(b.dataset.panel);
};

/* ---------------- 导入 / 恢复 ---------------- */
function pickFiles() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true;
  inp.accept = 'audio/*,.lrc,.mp3,.flac,.m4a,.ogg,.wav,.aac';
  inp.onchange = () => { if (inp.files.length) importFiles(inp.files); };
  inp.click();
}
async function importFiles(files) {
  const arr = [...files];
  const audios = arr.filter(f => /^audio\//.test(f.type) || /\.(mp3|flac|m4a|aac|ogg|wav|opus)$/i.test(f.name));
  const lrcs = arr.filter(f => /\.lrc$/i.test(f.name));
  const lrcMap = new Map();
  for (const f of lrcs) lrcMap.set(f.name.replace(/\.lrc$/i, '').toLowerCase(), parseLrc(await f.text()));
  for (const f of audios) {
    let meta = null;
    try { meta = await parseId3(f); } catch (e) {}
    const base = f.name.replace(/\.[^.]+$/, '');
    const parts = base.split(/\s*[-–]\s*/);
    const title = (meta && meta.title) || (parts.length > 1 ? parts.slice(1).join(' - ') : base);
    const artist = (meta && meta.artist) || (parts.length > 1 ? parts[0] : '本地音乐');
    const id = uid(), url = URL.createObjectURL(f);
    const dur = await new Promise(r => {
      const a = new Audio(); a.preload = 'metadata';
      a.onloadedmetadata = () => { r(isFinite(a.duration) ? a.duration : 0); a.src = ''; };
      a.onerror = () => r(0); a.src = url; setTimeout(() => r(0), 5000);
    });
    const t = { id, title, artist, album: (meta && meta.album) || '未分类', dur, cover: (meta && meta.picture) || genCover(title + artist), url, lyrics: lrcMap.get(base.toLowerCase()) || null, source: 'local' };
    S.tracks.push(t); S.queue.push(id);
    try {
      const buf = await f.arrayBuffer();
      await store.put({ id, name: f.name, type: f.type || 'audio/mpeg', blob: buf, meta: { title, artist, album: t.album, cover: t.cover, lyrics: t.lyrics } });
    } catch (e) {}
  }
  afterLibraryChange();
}
async function restore() {
  let recs = [];
  try { recs = await store.all() || []; } catch (e) { return; }
  for (const r of recs) {
    try {
      const url = URL.createObjectURL(new Blob([r.blob], { type: r.type }));
      const m = r.meta || {};
      const t = { id: r.id, title: m.title || r.name, artist: m.artist || '本地音乐', album: m.album || '未分类', dur: 0, cover: m.cover || genCover(r.name), url, lyrics: m.lyrics || null, source: 'local' };
      await new Promise(res => {
        const a = new Audio(); a.preload = 'metadata';
        a.onloadedmetadata = () => { t.dur = isFinite(a.duration) ? a.duration : 0; res(); };
        a.onerror = res; a.src = url; setTimeout(res, 2500);
      });
      S.tracks.push(t); S.queue.push(t.id);
    } catch (e) {}
  }
  afterLibraryChange();
}
function afterLibraryChange() {
  renderPlayerCard(); buildTiles(); renderResults();
  const fab = $('#btn-import'); if (fab) fab.hidden = S.view !== 'home';
  if (S.view === 'roam') buildRoam();
  if (S.view === 'home') loadRecPlaylists();
}

/* ---------------- 内置小样 ---------------- */
function wav(buf) {
  const ch = buf.numberOfChannels, len = buf.length;
  const dv = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); dv.setUint32(4, 36 + len * ch * 2, true); ws(8, 'WAVEfmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
  dv.setUint32(24, buf.sampleRate, true); dv.setUint32(28, buf.sampleRate * ch * 2, true);
  dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); ws(36, 'data');
  dv.setUint32(40, len * ch * 2, true);
  const chans = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) {
    const v = clamp(chans[c][i], -1, 1);
    dv.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2;
  }
  return new Blob([dv], { type: 'audio/wav' });
}
/* ---------------- 登录 ---------------- */
const MODE_SVG = {
  list: '<svg viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>',
  one: '<svg viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/><path d="M11.4 11.6l1.4-1.2v6"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>',
};
const MODE_NAME = { list: '列表循环', one: '单曲循环', shuffle: '随机播放' };
function paintMode() {
  const b = $('#btn-mode'); if (!b) return;
  b.innerHTML = MODE_SVG[S.playMode] || MODE_SVG.list;
  b.classList.toggle('is-one', S.playMode === 'one');
  b.classList.toggle('is-shuffle', S.playMode === 'shuffle');
  b.title = MODE_NAME[S.playMode] || '播放模式';
}
function cycleMode() {
  const order = ['list', 'one', 'shuffle'];
  S.playMode = order[(order.indexOf(S.playMode) + 1) % order.length];
  CFG.playMode = S.playMode; saveCfg(); paintMode();
  toast(MODE_NAME[S.playMode]);
}
const PLAT = { netease: '网易云音乐', qq: 'QQ 音乐', kugou: '酷狗音乐' };
let loginPlat = 'netease';
let qrTimer = null, qrKey = null;
function drawQR(text) {
  const cv = $('#qr'); if (!cv) return;
  const g = cv.getContext('2d'), size = cv.width;
  g.clearRect(0, 0, size, size);
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), cell = size / n;
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
  g.fillStyle = '#0d0d0d';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) {
    g.fillRect(Math.round(c * cell), Math.round(r * cell), Math.ceil(cell), Math.ceil(cell));
  }
}
function qrPlaceholder(msg) {
  const cv = $('#qr'); if (!cv) return;
  const g = cv.getContext('2d'), size = cv.width;
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, size, size);
  g.fillStyle = '#9a9a9a';
  g.font = '22px "HarmonyOS Sans SC",sans-serif';
  g.textAlign = 'center';
  const lines = String(msg).split('\n');
  lines.forEach((l, i) => g.fillText(l, size / 2, size / 2 + (i - (lines.length - 1) / 2) * 34));
}
async function renderQR() {
  clearInterval(qrTimer);
  const note = $('#qr-note'), tip = $('#qr-tip');
  const cv = $('#qr');
  if (cv) { const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); }
  if (!CFG.apiBase) {
    qrPlaceholder('未接入音源接口\n无法生成真实二维码');
    if (tip) tip.textContent = '扫码登录需要真实接口';
    if (note) note.textContent = '先到 设置 → 平台 填入自建音源接口地址，再回来扫码';
    return;
  }
  if (loginPlat !== 'netease') {
    qrPlaceholder('该平台暂不支持扫码');
    if (tip) tip.textContent = PLAT[loginPlat] + ' 扫码接口尚未接入';
    if (note) note.textContent = '当前仅网易云支持扫码登录';
    return;
  }
  const base = CFG.apiBase.replace(/\/+$/, '');
  if (tip) tip.textContent = '正在向接口申请二维码…';
  if (note) note.textContent = '';
  try {
    const k = await (await fetch(base + '/login/qr/key?timestamp=' + Date.now())).json();
    qrKey = k?.data?.unikey || k?.unikey;
    if (!qrKey) throw new Error('接口未返回 key');
    const c = await (await fetch(base + '/login/qr/create?key=' + encodeURIComponent(qrKey) + '&qrimg=true&timestamp=' + Date.now())).json();
    const url = c?.data?.qrurl || c?.qrurl;
    if (!url) throw new Error('接口未返回二维码内容');
    drawQR(url);
    if (tip) tip.textContent = '打开' + PLAT[loginPlat] + ' App → 扫一扫，确认后自动登录';
    if (note) note.textContent = '等待扫码…（有效期约 3 分钟）';
    pollQR(base);
  } catch (e) {
    qrPlaceholder('二维码获取失败\n' + e.message);
    if (tip) tip.textContent = '接口请求失败';
    if (note) note.textContent = base + ' · ' + e.message;
  }
}
function pollQR(base) {
  clearInterval(qrTimer);
  let n = 0;
  qrTimer = setInterval(async () => {
    if (++n > 90 || !qrKey) { clearInterval(qrTimer); return; }
    try {
      const r = await (await fetch(base + '/login/qr/check?key=' + encodeURIComponent(qrKey) + '&timestamp=' + Date.now())).json();
      const code = r.code ?? r?.data?.code;
      const note = $('#qr-note');
      if (code === 800) { clearInterval(qrTimer); if (note) note.textContent = '二维码已过期，请重新打开'; }
      else if (code === 801) { if (note) note.textContent = '等待扫码…'; }
      else if (code === 802) { if (note) note.textContent = '已扫码，请在手机上确认'; }
      else if (code === 803) {
        clearInterval(qrTimer);
        const cookie = r.cookie || r?.data?.cookie || '';
        try {
          const p = await (await fetch(base + '/login/status?cookie=' + encodeURIComponent(cookie))).json();
          const prof = p?.data?.profile || p?.profile || {};
          S.accounts.netease = { nickname: prof.nickname || '网易云用户', avatar: prof.avatarUrl || '', cookie };
          saveAcc();
          if (note) note.textContent = '登录成功：' + S.accounts.netease.nickname;
          setTimeout(() => { closeLogin(); setPanel('platform'); }, 800);
        } catch (e2) {
          S.accounts.netease = { nickname: '网易云用户', avatar: '', cookie };
          saveAcc();
          setTimeout(() => { closeLogin(); setPanel('platform'); }, 600);
        }
      }
    } catch (e) {}
  }, 2000);
}
function openLogin(p) {
  const plat = p || 'netease';
  loginPlat = plat;
  $$('#login-tabs .chip').forEach(x => x.classList.toggle('is-on', x.dataset.p === plat));
  if (plat === 'qq') {
    $('#login').hidden = false;
    const wrap = $('#qr-wrap'); if (wrap) wrap.classList.add('qq');
    const img = $('#qr-img'); if (img) img.removeAttribute('src');
    $('#qr-tip').textContent = '正在申请二维码…';
    $('#qr-note').textContent = '';
    const lg = $('#qr-log'); if (lg) lg.textContent = '';
    if (window.NMBridge && window.NMBridge.qqQrStart) window.NMBridge.qqQrStart();
    else $('#qr-tip').textContent = '请到 App 内操作';
    return;
  }
  const wrap3 = $('#qr-wrap'); if (wrap3) wrap3.classList.remove('qq');
  $('#login').hidden = false;
  const cv = $('#qr');
  if (cv) { const g = cv.getContext('2d'); g.fillStyle = '#f6f6f6'; g.fillRect(0, 0, cv.width, cv.height); }
  $('#qr-tip').textContent = '正在申请二维码…';
  $('#qr-note').textContent = '';
  if (window.NMBridge && window.NMBridge.qrStart) window.NMBridge.qrStart(plat);
  else { $('#qr-tip').textContent = '网页预览模式无法扫码，请到 App 内操作'; }
}
function qrLog(msg) {
  const el = $('#qr-log'); if (!el) return;
  const line = '[' + new Date().toTimeString().slice(0, 8) + '] ' + msg;
  el.textContent = [line, el.textContent].join('\n').split('\n').slice(0, 8).join('\n');
}
window.__qqQrImg = (b64) => {
  const img = $('#qr-img');
  if (img) img.src = 'data:image/png;base64,' + b64;
  qrLog('QQ 二维码已获取');
  const tip = $('#qr-tip'), note = $('#qr-note');
  if (tip) tip.textContent = '打开 QQ 或 QQ音乐 App → 扫一扫';
  if (note) note.textContent = '等待扫码…';
};
window.__qqQrState = (code, msg, uin) => {
  qrLog('QQ code=' + code + ' ' + (msg || '') + (uin ? ' uin=' + uin : ''));
  const note = $('#qr-note'), tip = $('#qr-tip');
  if (code === 66) { if (note) note.textContent = '等待扫码…'; }
  else if (code === 67) { if (note) note.textContent = '已扫码，请在手机上确认'; }
  else if (code === 0) {
    S.accounts.qq = { nickname: 'QQ ' + (uin || ''), uin: uin || '', ts: Date.now() };
    saveAcc();
    if (note) note.textContent = '登录成功';
    if (tip) tip.textContent = '已登录';
    setTimeout(() => {
      closeLogin();
      if ($('#settings') && !$('#settings').hidden) setPanel('platform');
      toast('QQ 已登录');
    }, 700);
  }
  else if (code === 65) { if (note) note.textContent = '二维码已过期，退出重开一次'; }
  else if (code === -1) { if (note) note.textContent = msg || '申请失败'; }
};
window.__qrKey = (plat, key, url) => {
  qrLog('unikey ' + String(key).slice(0, 8) + '… 已获取');
  drawQR(url);
  const tip = $('#qr-tip'), note = $('#qr-note');
  if (tip) tip.textContent = '打开' + (PLAT[plat] || plat) + ' App → 扫一扫';
  if (note) note.textContent = '等待扫码…';
};
window.__qrState = (plat, code, msg, cookie, nickname, avatar) => {
  qrLog('code=' + code + ' ' + (msg || '') + (cookie ? ' cookie:' + cookie.length + 'B' : ''));
  const note = $('#qr-note'), tip = $('#qr-tip');
  if (code === 801) { if (note) note.textContent = '等待扫码…'; }
  else if (code === 802) { if (note) note.textContent = '已扫码，请在手机上确认'; }
  else if (code === 803) {
    S.accounts[plat] = { nickname: nickname || ((PLAT[plat] || plat) + ' 账号'), avatar: avatar || '', cookie: cookie || '', ts: Date.now() };
    saveAcc();
    if (note) note.textContent = '登录成功';
    if (tip) tip.textContent = '已登录';
    setTimeout(() => {
      closeLogin();
      if ($('#settings') && !$('#settings').hidden) setPanel('platform');
      toast('已登录 · ' + (PLAT[plat] || plat));
    }, 700);
  }
  else if (code === 800) { if (note) note.textContent = '二维码已过期，退出重开一次'; }
  else if (code === 8821) {
    if (note) note.textContent = '扫码被网易云限制，正在改用网页登录…';
    if (tip) tip.textContent = '接口拒绝，切换方式';
    setTimeout(() => {
      closeLogin();
      if (window.NMBridge && window.NMBridge.login) window.NMBridge.login(plat);
    }, 900);
  }
  else if (code === 0) { if (note) note.textContent = msg || '申请失败'; }
};
window.__onWebLogin = (plat, cookie) => {
  const name = PLAT[plat] || plat;
  S.accounts[plat] = { nickname: name + ' 账号', cookie: cookie || '', ts: Date.now() };
  saveAcc();
  if ($('#settings') && !$('#settings').hidden) setPanel('platform');
  toast('已登录 · ' + name);
};
function closeLogin() {
  if (window.NMBridge && window.NMBridge.qrStop) window.NMBridge.qrStop();
  const el = $('#login'); if (el) el.hidden = true;
}
const lt = $('#login-tabs'); if (lt) lt.onclick = e => { const b = e.target.closest('.chip'); if (b) openLogin(b.dataset.p); };
const lm = $('#login-mask'); if (lm) lm.onclick = closeLogin;
const lc = $('#login-close'); if (lc) lc.onclick = closeLogin;
const lk = $('#login-cancel'); if (lk) lk.onclick = closeLogin;

/* ---------------- 交互绑定 ---------------- */
function closeOverlays() {
  const set = $('#settings'), pl = $('#player'), list = $('#playlist'), sh = $('#sheet');
  if (set) set.hidden = true;
  if (pl) pl.hidden = true;
  if (list) list.hidden = true;
  if (sh) sh.hidden = true;
}
$$('.tab').forEach(b => b.onclick = () => {
  closeOverlays();
  S.view = b.dataset.view;
  $$('.tab').forEach(x => x.classList.toggle('is-on', x === b));
  $$('.view').forEach(v => v.classList.toggle('is-on', v.id === 'view-' + S.view));
  const fab = $('#btn-import'); if (fab) fab.hidden = S.view !== 'home';
  if (S.view === 'roam') buildRoam();
  if (S.view === 'home') requestAnimationFrame(() => { renderTiles(); });
});
$('#q').oninput = () => {};
$('#q').onkeydown = e => { if (e.key === 'Enter') doSearch(); };
$('#btn-search').onclick = doSearch;
$('#results').onclick = e => {
  const r = e.target.closest('.rrow');
  if (!r) return;
  const t = findTrack(r.dataset.id);
  if (!t) return;
  fetchAndPlay(t);
};

(() => {
  const p = $('#player'); if (!p) return;
  let y0 = null, dy = 0, on = false;
  const start = y => { y0 = y; dy = 0; on = true; p.classList.add('dragging'); };
  const move = y => {
    if (!on) return;
    dy = Math.max(0, y - y0);
    const down = Math.min(dy, 140);
    const shrink = Math.max(0, dy - 140) / 260;
    const sc = Math.max(0.55, 1 - shrink * 0.45);
    p.style.transform = `translateY(${down + shrink * 60}px) scale(${sc.toFixed(3)})`;
    p.style.opacity = String(Math.max(0.4, 1 - shrink * 0.6));
  };
  const settle = () => {
    /* 收回到首页播放器卡片的位置：算好平移和缩放再飞过去 */
    const card = $('#pcard'); const pr = p.getBoundingClientRect();
    if (card && !$('#home').hidden) {
      const cr = card.getBoundingClientRect();
      const sc = Math.min(cr.width / pr.width, cr.height / pr.height) * 0.98;
      const tx = (cr.left + cr.width / 2) - (pr.left + pr.width / 2);
      const ty = (cr.top + cr.height / 2) - (pr.top + pr.height / 2);
      p.style.transition = 'transform .34s cubic-bezier(.22,.9,.24,1),opacity .34s';
      p.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${sc.toFixed(3)})`;
      p.style.opacity = '0';
    }
    setTimeout(() => {
      p.style.transition = ''; p.style.transform = ''; p.style.opacity = '';
      p.classList.remove('dragging');
      closePlayer();
    }, 350);
  };
  const end = () => {
    if (!on) return;
    on = false;
    if (dy > 90) { settle(); return; }
    p.classList.remove('dragging');
    p.style.transform = ''; p.style.opacity = '';
    dy = 0;
  };
  p.addEventListener('touchstart', e => {
    if (e.target.closest('.p-bar,.p-lyrics,.seeker,.p-back')) return;
    start(e.touches[0].clientY);
  }, { passive: true });
  p.addEventListener('touchmove', e => {
    if (!on) return;
    move(e.touches[0].clientY);
  }, { passive: true });
  p.addEventListener('touchend', end);
})();

/* ---------------- 播放控制（6.x 丢失，补回） ---------------- */
$('#pcard').onclick = e => { if (!e.target.closest('.pcard-play')) openPlayer(); };
$('#hc-play').onclick = e => { e.stopPropagation(); toggle(); };
$('#btn-play').onclick = () => toggle();
$('#btn-prev').onclick = () => { if (audio.currentTime > 3) audio.currentTime = 0; else next(-1); };
$('#btn-next').onclick = () => next(1);
$('#btn-close').onclick = () => closePlayer();
if ($('#btn-like')) $('#btn-like').onclick = () => { const t = cur(); if (!t) return toast('先放一首歌'); toggleLike(t); };
if ($('#btn-queue')) $('#btn-queue').onclick = () => {
  const tracks = S.queue.map(id => findTrack(id)).filter(Boolean);
  if (!tracks.length) return toast('播放列表还是空的');
  const c = cur();
  const start = Math.max(0, tracks.findIndex(t => c && t.id === c.id));
  openPlaylist('播放列表', tracks, start);
};
if ($('#btn-mode')) $('#btn-mode').onclick = () => cycleMode();
$('#sheet-close').onclick = () => { $('#sheet').hidden = true; navDim(false); };
$('#sheet-body').onclick = e => {
  const r = e.target.closest('.qrow'); if (!r) return;
  const t = findTrack(r.dataset.id);
  $('#sheet').hidden = true;
  if (t) fetchAndPlay(t);
};

if ($('#btn-import')) $('#btn-import').onclick = pickFiles;
$('#pl-close').onclick = () => { clearTimeout(S.plTimer); $('#playlist').hidden = true; S.plOpen = false; navDim(false); };
let plSuppress = false;
$('#pl-stage').onclick = e => {
  if (plSuppress) return;
  const c = e.target.closest('.pl-card'); if (!c) return;
  const i = +c.dataset.i;
  plSelect(i);
  clearTimeout(S.plTimer);
  const t = S.plTracks[i];
  if (t) fetchAndPlay(t);
};
$('#pl-stage').addEventListener('pointerdown', e => {
  const stage = e.currentTarget;
  const shelf = CFG.plMode === 'shelf';
  const sx = e.clientX;
  const startIdx = S.plIndex, startSL = stage.scrollLeft;
  let moved = false, raf = 0;
  const move = ev => {
    const dx = ev.clientX - sx;
    if (!moved) {
      if (Math.abs(dx) < 7) return;
      moved = true;
      stage.classList.add('dragging');
    }
    if (shelf) {
      const step = S.plStep || (S.plW || 200) * .84;
      const idx = clamp(startIdx - Math.round(dx / step), 0, S.plTracks.length - 1);
      const rail = $('.pl-rail');
      if (rail) {
        const base = shelfCenter(startIdx);
        rail.style.transform = `translateY(-50%) translateX(${-(base - dx)}px)`;
      }
      if (idx !== S.plIndex) S.plIndex = idx;
    } else {
      stage.scrollLeft = startSL - dx;
    }
    if (ev.cancelable) ev.preventDefault();
  };
  const up = () => {
    stage.classList.remove('dragging');
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (moved) {
      if (shelf) {
        const rail = $('.pl-rail');
        if (rail) { rail.style.transition = ''; }
        layoutShelf();
      }
      plSuppress = true;
      setTimeout(() => { plSuppress = false; }, 80);
      if (shelf) plArm();
    }
  };
  addEventListener('pointermove', move, { passive: false });
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}, { passive: true });
$('#pl-stage').addEventListener('wheel', e => {
  const stage = e.currentTarget;
  if (CFG.plMode === 'shelf') {
    const n = S.plTracks.length; if (!n) return;
    plSelect(clamp(S.plIndex + ((e.deltaY || e.deltaX) > 0 ? 1 : -1), 0, n - 1));
    plArm();
  } else {
    stage.scrollLeft += (e.deltaY || e.deltaX);
  }
  e.preventDefault();
}, { passive: false });
let _plRz = 0;
addEventListener('resize', () => {
  clearTimeout(_plRz);
  _plRz = setTimeout(() => { S.plW = 0; if (S.plOpen && CFG.plMode === 'shelf') layoutShelf(); }, 180);
});

audio.addEventListener('play', () => {
  document.body.classList.add('is-playing');
  pushMedia();
  $('#ic-play').src = 'icons/pause_w.png';
  $('#hc-icon').src = 'icons/pause_b.png';
});
audio.addEventListener('pause', () => {
  document.body.classList.remove('is-playing');
  pushMedia();
  $('#ic-play').src = 'icons/play_w.png';
  $('#hc-icon').src = 'icons/play_b.png';
});
audio.addEventListener('ended', () => {
  if (S.playMode === 'one' && audio.src) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
  next(1);
});
audio.addEventListener('timeupdate', () => {
  const d = audio.duration || 0, p = d ? audio.currentTime / d : 0;
  $('#fill').style.width = (p * 100) + '%';
  $('#t-cur').textContent = fmt(audio.currentTime);
  $('#t-total').textContent = fmt(d);
  syncLyrics(audio.currentTime);
  if (document.querySelector('#playprev')) renderPlayPrev();
});
(() => {
  const el = $('#seeker'); let drag = false;
  const go = e => {
    const r = el.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const p = clamp(x / r.width, 0, 1);
    if (audio.duration) { audio.currentTime = p * audio.duration; $('#fill').style.width = (p * 100) + '%'; }
  };
  el.addEventListener('pointerdown', e => { drag = true; go(e); el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (drag) go(e); });
  el.addEventListener('pointerup', () => drag = false);
})();

let _rzT = 0;
addEventListener('resize', () => {
  syncNavSpace();
  clearTimeout(_rzT); _rzT = setTimeout(() => { if (S.view === 'home') renderTiles(); }, 160);
});
/* 控制中心 / 通知栏按钮回调 */
window.__media = (act) => {
  if (act === 'play') { if (!audio.src) { const f = cur() || S.tracks[0]; if (f) play(f.id); } else audio.play().catch(() => {}); }
  else if (act === 'pause') audio.pause();
  else if (act === 'next') next(1);
  else if (act === 'prev') { if (audio.currentTime > 3) audio.currentTime = 0; else next(-1); }
};
window.__back = () => {
  if (!$('#login').hidden) { closeLogin(); return true; }
  if (!$('#sheet').hidden) { $('#sheet').hidden = true; navDim(false); return true; }
  if (!$('#playlist').hidden) { $('#playlist').hidden = true; S.plOpen = false; navDim(false); return true; }
  if (!$('#settings').hidden) { $('#settings').hidden = true; navDim(false); return true; }
  if (!$('#player').hidden) { closePlayer(); return true; }
  return false;
};
addEventListener('resize', () => {
  const fab = $('#btn-import'); if (fab) fab.hidden = S.view !== 'home';
  if (S.view === 'roam') buildRoam();
});

/* ---------------- 启动 ---------------- */
(function splash() {
  const el = $('#splash');
  let done = false;
  const finish = () => { if (done) return; done = true; el.classList.add('is-out'); setTimeout(() => el.hidden = true, 540); };
  if (document.readyState === 'complete') setTimeout(finish, 1000);
  else addEventListener('load', () => setTimeout(finish, 1000));
  setTimeout(finish, 2800);
})();

/* ---------------- 本地音源（JS 插件） ---------------- */
let httpSeq = 0;
const httpPending = {};
window.__httpCb = (id, body, err) => {
  const p = httpPending[id]; if (!p) return; delete httpPending[id];
  if (err) p.rej(new Error(err)); else p.res(body);
};
function apiHttp(url, opt) {
  opt = opt || {};
  return new Promise((res, rej) => {
    if (!window.NMBridge || !window.NMBridge.httpFetch) return rej(new Error('需要在 App 内运行脚本'));
    const id = 'h' + (++httpSeq);
    httpPending[id] = { res, rej };
    try {
      window.NMBridge.httpFetch(String(url), String(opt.method || 'GET'),
        JSON.stringify(opt.headers || {}), String(opt.body == null ? '' : opt.body), id);
    } catch (e) { delete httpPending[id]; rej(e); }
    setTimeout(() => { if (httpPending[id]) { delete httpPending[id]; rej(new Error('请求超时')); } }, 20000);
  });
}
const PLUGIN_CACHE = {};
function pluginById(id) { return (CFG.plugins || []).find(p => p.id === id); }
function pluginInstance(id) {
  if (PLUGIN_CACHE[id]) return PLUGIN_CACHE[id];
  const p = pluginById(id); if (!p) return null;
  try {
    const module = { exports: {} };
    const api = { http: apiHttp };
    const run = new Function('module', 'exports', 'api', p.code + '\n;return module.exports;');
    let ex = run.call(module.exports, module, module.exports, api);
    if (typeof ex === 'function') ex = ex();
    if (!ex || typeof ex.search !== 'function') throw new Error('脚本没有导出 search()');
    ex.name = ex.name || p.name;
    PLUGIN_CACHE[id] = ex;
    return ex;
  } catch (e) {
    toast('音源脚本出错：' + e.message);
    return null;
  }
}
function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('超时')), ms || 20000))]);
}
async function pluginSearch(pid, kw, append) {
  const ex = pluginInstance(pid);
  if (!ex) return;
  const p = pluginById(pid);
  try {
    const list = await withTimeout(Promise.resolve(ex.search(kw)));
    const mapped = (list || []).slice(0, 40).map((x, i) => ({
      id: 'pl-' + pid + '-' + i,
      pl: pid,
      raw: x,
      title: x.title || x.name || '未命名',
      artist: x.artist || x.singer || '',
      album: x.album || '',
      cover: x.cover || (x.pic ? String(x.pic).replace(/^http:/, 'https:') : genCover((x.title || '') + (x.artist || ''))),
      dur: Number(x.dur || x.duration || 0) || 0,
      url: x.url ? String(x.url).replace(/^http:/, 'https:') : '',
      source: (p && p.name) || '本地音源',
    }));
    if (append && window.__addOnline) { window.__addOnline(mapped, 'pl'); return; }
    S.online = mapped;
    renderResults();
  } catch (e) {
    toast('音源出错：' + e.message);
  }
}
async function pluginPlay(id) {
  const t = findTrack(id);
  if (!t) return;
  if (t.url) { play(id); return; }
  const ex = pluginInstance(t.pl);
  if (!ex || !ex.getUrl) return toast('这个音源没有提供 getUrl()');
  toast('获取播放地址…');
  try {
    const u = await withTimeout(Promise.resolve(ex.getUrl(t.raw, t)));
    if (!u) return toast('音源没返回播放地址');
    t.url = String(u).replace(/^http:/, 'https:');
    play(id);
    if (ex.getLyric) {
      try {
        const lrc = await withTimeout(Promise.resolve(ex.getLyric(t.raw, t)));
        if (lrc) {
          const tr = S.tracks.find(x => x.id === id) || t;
          tr.lyrics = parseLrc(String(lrc));
          if (cur() && cur().id === id) { renderLyrics(tr); renderCardLyrics(tr); }
        }
      } catch (e) {}
    }
  } catch (e) {
    toast('播放失败：' + e.message);
  }
}
function renderSrcList() {
  const box = $('#src-list'); if (!box) return;
  const list = CFG.plugins || [];
  box.innerHTML = list.length ? list.map(p => `
    <div class="plat-row">
      <span class="pname">${esc(p.name)}</span>
      <span class="pstate muted">${(String(p.code).length / 1024).toFixed(1)} KB</span>
      <button data-src-del="${esc(p.id)}">删除</button>
    </div>`).join('') : '<p class="adv-hint">还没有导入任何脚本。导入后网络搜索页会多出一个音源芯片。</p>';
  box.querySelectorAll('[data-src-del]').forEach(b => b.onclick = () => {
    CFG.plugins = (CFG.plugins || []).filter(x => x.id !== b.dataset.srcDel);
    delete PLUGIN_CACHE[b.dataset.srcDel];
    if (String(S.source) === 'pl:' + b.dataset.srcDel) S.source = 'local';
    saveCfg(); renderChips(); setPanel('platform'); toast('已删除该音源');
  });
}
function renderChips() {
  return;
}
function renderChipsOff() {
  const box = $('#src-chips'); if (!box) return;
  const base = [['local', '本地'], ['netease', '网易云'], ['qq', 'QQ'], ['kugou', '酷狗']];
  const extra = (CFG.plugins || []).map(p => ['pl:' + p.id, p.name]);
  box.innerHTML = base.concat(extra).map(([v, n]) =>
    `<button class="chip${S.source === v ? ' is-on' : ''}" data-src="${esc(v)}">${esc(n)}</button>`).join('');
}
window.__onSrcError = (msg) => { toast('读取脚本失败' + (msg ? '：' + msg : '')); };
window.__onSourceScript = (name, code) => {
  const nm = String(name || '').replace(/\.js$/i, '') || '本地音源';
  if (!String(code || '').trim()) return toast('脚本是空的');
  CFG.plugins = (CFG.plugins || []).filter(p => p.name !== nm);
  CFG.plugins.push({ id: uid(), name: nm, code: String(code), ts: Date.now() });
  delete PLUGIN_CACHE[`${nm}`];
  saveCfg();
  renderChips();
  if ($('#settings') && !$('#settings').hidden) setPanel('platform');
  toast('已导入音源：' + nm);
};
async function loadSampleSource() {
  try {
    const txt = await (await fetch('src-sample.js')).text();
    window.__onSourceScript('示例音源', txt);
  } catch (e) { toast('示例脚本读取失败'); }
}

window.addEventListener('error', e => {
  try { toast('脚本出错：' + (e.message || 'unknown')); } catch (_) {}
});
applyCfg();
requestAnimationFrame(syncNavSpace); setTimeout(syncNavSpace, 120);
bindPose();
bindTilePress();
renderPlayerCard();
restoreLikes();
buildTiles();
loadRecPlaylists();
renderChips();
paintMode();
renderResults();
restore();

function toast(msg) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2400);
}
})();
