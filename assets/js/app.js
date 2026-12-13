/* ============================================================
   وِرد — تطبيق الأذكار
   GSAP · ScrollTrigger · Lenis · Swiper · Fuse.js · three.js · Lucide
   ============================================================ */
'use strict';

const BUILD = '2780';
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/* ---------------- التخزين ---------------- */
const KEY = 'wird.v1';
const DEFAULTS = {
  settings: { theme: 'night', fs: 1, haptics: true, sound: true },
  progress: {},          // { 'YYYY-MM-DD': { chapterId: { itemIdx: count } } }
  favorites: [],         // [{ ch, i }]
  tasbeeh: {},           // { 'YYYY-MM-DD': n }
  streak: { last: '', days: 0 },
  wird: {},            // { 'YYYY-MM-DD': true } عند إتمام وِرد اليوم
  quranDay: {},        // { 'YYYY-MM-DD': true } عند قراءة صفحة
  lastChapter: null
};
let state = JSON.parse(JSON.stringify(DEFAULTS));

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      state = Object.assign({}, DEFAULTS, p);
      state.settings = Object.assign({}, DEFAULTS.settings, p.settings || {});
      state.streak = Object.assign({}, DEFAULTS.streak, p.streak || {});
      if (Array.isArray(state.favorites)) {
        const seen = {};
        state.favorites = state.favorites.filter(f => {
          if (!f || f.ch == null || f.i == null) return false;
          const k = Number(f.ch) + ':' + Number(f.i);
          if (seen[k]) return false;
          seen[k] = 1;
          return true;
        }).map(f => ({ ch: Number(f.ch), i: Number(f.i) }));
      }
    }
  } catch (e) { console.warn('state load', e); }
}
let saveTimer = null;
function save() {
  __stateVer++;                     // أي تغيير في الحالة يُبطل ذاكرة العرض
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('save', e); }
  }, 120);
}

/* ---------------- أدوات ---------------- */
const pad = n => (n < 10 ? '0' + n : '' + n);
function todayKey(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function dayOffsetKey(offset) { const d = new Date(); d.setDate(d.getDate() + offset); return todayKey(d); }
function dayOfYear() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now - start) / 86400000);
}
function haptic(ms = 8) {
  if (!state.settings.haptics) return;
  if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} }
}

/* ---- النغمة: نقرة خفيفة بتقف مع زر الصامت على الآيفون ---- */
let AC = null, MASTER = null;
function audioCtx() {
  if (AC) return AC;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    AC = new Ctx();
    MASTER = AC.createGain();
    MASTER.gain.value = 0.9;
    MASTER.connect(AC.destination);
  } catch (e) { AC = null; }
  return AC;
}
function tick(kind) {
  if (!state.settings.sound) return;
  const ac = audioCtx();
  if (!ac) return;
  if (ac.state === 'suspended') { ac.resume().catch(() => {}); }
  const t = ac.currentTime;
  const notes = kind === 'done' ? [659.25, 987.77] : kind === 'big' ? [523.25, 783.99, 1046.5] : [880];
  notes.forEach((f, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    const st = t + i * 0.065;
    g.gain.setValueAtTime(0.0001, st);
    g.gain.exponentialRampToValueAtTime(kind === 'tap' ? 0.13 : 0.11, st + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.15);
    o.connect(g); g.connect(MASTER);
    o.start(st); o.stop(st + 0.17);
  });
}
/* ---- النبضة البصرية ---- */
function pulse(el, big) {
  if (!el) return;
  el.classList.remove('pulse', 'pulse--big');
  void el.offsetWidth;
  el.classList.add(big ? 'pulse--big' : 'pulse');
  setTimeout(() => el.classList.remove('pulse', 'pulse--big'), 620);
}
document.addEventListener('pointerdown', () => {
  const ac = audioCtx();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}, { once: true });
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function icSvg(name, cls) {
  return (window.lucide && window.lucide.svg) ? window.lucide.svg(name, cls) : '<i data-lucide="' + name + '"></i>';
}
function icons(root) {
  if (!window.lucide) return;
  lucide.createIcons(root && root.querySelectorAll ? { root: root } : undefined);
}

/* ---------------- الثيم ---------------- */
const THEME_COLOR = { night: '#0A0F0E', day: '#F2EDE1', parchment: '#E8DCC2' };
const THEME_LABEL = { night: 'ليل', day: 'نهار', parchment: 'ورق' };
function applyTheme(t, animate = true) {
  state.settings.theme = t;
  document.documentElement.setAttribute('data-theme', t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLOR[t] || '#0A0F0E');
  const m2 = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (m2) m2.setAttribute('content', 'black-translucent');
  if (animate) {
    gsap.fromTo('body', { opacity: .72 }, { opacity: 1, duration: .45, ease: 'power2.out' });
  }
  save();
}
function applyFontScale() {
  document.documentElement.style.setProperty('--fs', state.settings.fs);
}

/* ---------------- البيانات ---------------- */
let __stateVer = 0;
let VIEW_CACHE = {};
let DATA = null;      // فهرس خفيف: { chapters:[{id,title,src,t:[أهداف كل ذكر]}] }
let byId = {};
let SEARCH = null;    // فهرس البحث النصي، يُحمّل عند أول كتابة
const CH_CACHE = {};
let HOME_DHIKR = null;

async function loadData() {
  const res = await fetch('assets/data/athkar-index.json?v=' + encodeURIComponent(BUILD));
  if (!res.ok) throw new Error('data ' + res.status);
  DATA = await res.json();
  DATA.chapters.forEach(c => { byId[c.id] = c; });
}

/* نص الباب يُطلب عند فتحه فقط، ويُحفظ بعد ذلك */
async function loadChapter(id) {
  const key = String(id);
  if (byId[key] && byId[key].items) return byId[key];
  if (!CH_CACHE[key]) {
    CH_CACHE[key] = fetch('assets/data/athkar/' + key + '.json?v=' + encodeURIComponent(BUILD))
      .then(r => { if (!r.ok) throw new Error('chapter ' + r.status); return r.json(); })
      .then(c => { byId[key] = Object.assign({}, byId[key] || {}, c); return byId[key]; })
      .catch(e => { delete CH_CACHE[key]; throw e; });
  }
  return CH_CACHE[key];
}
function chapterLen(ch) { return ch && ch.items ? ch.items.length : (ch && ch.t ? ch.t.length : 0); }
function chapterTargets(ch) { return ch && ch.items ? ch.items.map(i => i.c) : ((ch && ch.t) || []); }

async function loadSearchIndex() {
  if (SEARCH) return SEARCH;
  const r = await fetch('assets/data/athkar-search.json?v=' + encodeURIComponent(BUILD));
  if (!r.ok) throw new Error('search ' + r.status);
  SEARCH = await r.json();
  return SEARCH;
}

/* ما يحتاجه الرئيسية: باب الوِرد وباب ذكر اليوم فقط */
async function preloadHome() {
  const { ch } = wirdChapter();
  await loadChapter(ch.id).catch(() => {});
  if (HOME_DHIKR) return;
  const pick = DATA.chapters[dayOfYear() % DATA.chapters.length];
  const c = await loadChapter(pick.id).catch(() => null);
  if (!c || !c.items || !c.items.length) return;
  let i = c.items.findIndex(it => it.t.length > 90 && it.t.length < 400);
  if (i < 0) i = 0;
  HOME_DHIKR = { ch: c, i };
}

/* المحفوظات قد تشير إلى أبواب غير محمّلة */
async function preloadSaved() {
  const ids = [];
  state.favorites.forEach(f => { const k = String(f.ch); if (ids.indexOf(k) < 0) ids.push(k); });
  await Promise.all(ids.map(id => loadChapter(id).catch(() => {})));
}

/* ---------------- التقدم ---------------- */
function dayProgress(dateKey = todayKey()) { return state.progress[dateKey] || {}; }
function chapterCounts(chId, dateKey = todayKey()) { return dayProgress(dateKey)[chId] || {}; }
function chapterDoneCount(ch) {
  const counts = chapterCounts(ch.id);
  return chapterTargets(ch).reduce((n, c, i) => n + ((counts[i] || 0) >= c ? 1 : 0), 0);
}
function chapterPercent(ch) { const n = chapterLen(ch); return n ? chapterDoneCount(ch) / n : 0; }
function setCount(chId, idx, val) {
  const k = todayKey();
  state.progress[k] = state.progress[k] || {};
  state.progress[k][chId] = state.progress[k][chId] || {};
  state.progress[k][chId][idx] = val;
  // prune older than 40 days
  const keys = Object.keys(state.progress).sort();
  while (keys.length > 40) delete state.progress[keys.shift()];
  save();
}
function totalDoneToday() {
  return DATA.chapters.reduce((n, c) => n + chapterDoneCount(c), 0);
}
function tasbeehToday() { return state.tasbeeh[todayKey()] || 0; }
/* السلسلة واحدة في كل الشاشات: يوم يُحتسب فقط إذا اكتمل وِرد اليوم كاملًا. */
function currentStreak() { return wirdStreak(); }
function streakUnit() { return 'سلسلة الوِرد'; }

/* ---------------- الوِرد اليومي ---------------- */
function wirdChapter() {
  const h = new Date().getHours();
  const morning = DATA.chapters.find(c => /أذكار الصباح/.test(c.title));
  const evening = DATA.chapters.find(c => /أذكار المساء/.test(c.title));
  const isMorning = h >= 4 && h < 16;
  const ch = isMorning ? morning : evening;
  return { ch: ch || DATA.chapters[0], isMorning };
}
function greeting() {
  const h = new Date().getHours();
  if (h >= 4 && h < 12) return 'صباح الخير';
  if (h >= 12 && h < 17) return 'طاب نهارك';
  if (h >= 17 && h < 21) return 'مساء الخير';
  return 'ليلة هادئة';
}

/* ---------------- الشيت ---------------- */
let sheetOpen = false;
function openSheet(html) {
  $('#sheetContent').innerHTML = html;
  const s = $('#sheet');
  s.setAttribute('aria-hidden', 'false');
  sheetOpen = true;
  icons();
  gsap.fromTo('#sheetContent > *', { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: .5, stagger: .05, ease: 'power3.out', delay: .12 });
}
function closeSheet() {
  $('#sheet').setAttribute('aria-hidden', 'true');
  sheetOpen = false;
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) closeSheet();
  const sheetBtn = e.target.closest('[data-sheet-open]');
  if (sheetBtn) {
    const kind = sheetBtn.dataset.sheetOpen;
    if (kind === 'sources') showSources(sheetBtn.dataset.ch);
  }
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) {
    const [ch, i] = favBtn.dataset.fav.split(':');
    toggleFav(ch, i, favBtn);
    const on = isFav(ch, +i);
    favBtn.classList.toggle('is-on', on);
    favBtn.innerHTML = `<i data-lucide="heart"></i> ${on ? 'محفوظ' : 'حفظ'}`;
    icons();
  }
});

function showSources(chId) {
  const ch = byId[chId];
  if (!ch) return;
  const src = ch.src || [];
  openSheet(`
    <h3>مصادر الباب</h3>
    <p class="sub" style="margin:6px 0 0">${esc(ch.title)} — التخريج كما في كتاب «حصن المسلم» للشيخ سعيد بن علي بن وهف القحطاني.</p>
    <div class="srcList">
      ${src.length ? src.map((s, i) => `<div class="srcItem"><b>${i + 1}</b>${esc(s)}</div>`).join('')
        : `<div class="srcItem">لا يوجد تخريج مرفق لهذا الباب في المصدر.</div>`}
    </div>
    <p class="tiny" style="margin-top:14px">النص والتخريج منقولان عن كتاب «حصن المسلم».</p>
  `);
}

/* ---------------- الهيدر المشترك ---------------- */
function topbar(activeNav) {
  return `
  <div class="topbar">
    <div class="brand">
      <div class="brandMark">و</div>
      <div class="brandText"><b>وِرد</b><span>أذكار وأدعية</span></div>
    </div>
    <button class="iconBtn" id="btnTheme" aria-label="تغيير المظهر"><i data-lucide="${state.settings.theme === 'night' ? 'sun' : 'moon'}"></i></button>
  </div>`;
}
function bindTopbar() {
  const b = $('#btnTheme');
  if (!b) return;
  b.addEventListener('click', () => {
    const order = ['night', 'day', 'parchment'];
    const next = order[(order.indexOf(state.settings.theme) + 1) % order.length];
    applyTheme(next);
    haptic(10);
    b.innerHTML = `<i data-lucide="${next === 'night' ? 'sun' : 'moon'}"></i>`;
    icons();
  });
}

/* ---------------- الصفحة: الوِرد ---------------- */
function viewHome() {
  const { ch, isMorning } = wirdChapter();
  const done = chapterDoneCount(ch);
  const total = chapterLen(ch);
  const pct = total ? done / total : 0;
  const mins = Math.max(2, Math.round(total * 0.9));
  const R = 40, C = 2 * Math.PI * R;

  const quick = [
    { t: 'أذكار النوم', m: 'قبل النوم', q: 'أذكار النوم', ic: 'moon' },
    { t: 'بعد الصلاة', m: 'الأذكار بعد السلام', q: 'الأذكار بعد السلام', ic: 'check' },
    { t: 'الهم والحزن', m: 'دعاء الفرج', q: 'دعاء الهم والحزن', ic: 'cloud-rain' },
    { t: 'الاستيقاظ', m: 'عند الاستيقاظ', q: 'أذكار الاستيقاظ', ic: 'sunrise' },
    { t: 'دعاء السفر', m: 'الطريق والركوب', q: 'دعاء السفر', ic: 'navigation' },
    { t: 'الاستغفار', m: 'والتوبة', q: 'الاستغفار', ic: 'feather' }
  ].map(q => {
    const found = DATA.chapters.find(c => c.title.includes(q.q)) || DATA.chapters.find(c => c.title.includes(q.q.slice(0, 8)));
    return Object.assign(q, { id: found ? found.id : null, count: found ? chapterLen(found) : 0 });
  }).filter(q => q.id);

  const dayDhikr = HOME_DHIKR || { ch: { id: 1, title: '' }, i: 0 };

  return `
  ${topbar('home')}
  ${wirdDoneToday() ? '' : `<a class="wirdNudge" href="#/wird">
      <i data-lucide="bell-ring"></i>
      <div class="txt"><b>لم يكتمل وِرد اليوم بعد</b><small>${wirdItems().filter(i => i.done).length} من ${wirdItems().length} · افتح وِرد اليوم</small></div>
      <i data-lucide="chevron-left" class="go"></i>
    </a>`}
  <section class="hero">
    <div class="card heroCard">
      <div class="heroTop">
        <div>
          <div class="heroGreet">${greeting()} · ${isMorning ? 'ورد الصباح' : 'ورد المساء'}</div>
          <div class="heroTitle">${esc(ch.title)}</div>
          <div class="heroMeta">
            <span><b>${done}</b> من ${total} ذكر</span>
            <span>·</span>
            <span>حوالي ${mins} دقيقة</span>
          </div>
        </div>
        <div class="arcWrap">
          <svg viewBox="0 0 96 96">
            <circle class="arcTrack" cx="48" cy="48" r="${R}"></circle>
            <circle class="arcFill" id="heroArc" cx="48" cy="48" r="${R}"
              stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}"></circle>
          </svg>
          <div class="arcLabel">${Math.round(pct * 100)}%<small>اليوم</small></div>
        </div>
      </div>
      <div class="ctaRow">
        <a class="btn btn--gold" href="#/chapter/${ch.id}"><i data-lucide="play"></i> ${done ? 'أكمل الوِرد' : 'ابدأ الوِرد'}</a>
        <a class="btn btn--ghost" href="#/tasbeeh"><i data-lucide="circle-dot"></i></a>
      </div>
    </div>
  </section>

  <div class="stats">
    <div class="stat"><b>${currentStreak()}</b><span>${streakUnit()}</span></div>
    <div class="stat"><b>${totalDoneToday()}</b><span>ذكر اليوم</span></div>
    <div class="stat"><b>${tasbeehToday()}</b><span>تسبيحة</span></div>
  </div>

  <div class="sectionHead"><h2>أبواب قريبة</h2><a href="#/chapters">كل الأبواب</a></div>
  <div class="grid2">
    ${quick.map(q => `
      <a class="quick reveal" href="#/chapter/${q.id}">
        <i data-lucide="${q.ic}"></i>
        <div><b>${esc(q.t)}</b><br><span>${esc(q.m)} · ${q.count} ذكر</span></div>
      </a>`).join('')}
  </div>

  <div class="sectionHead"><h2>ذكر اليوم</h2><span class="badge">${esc(dayDhikr.ch.title)}</span></div>
  <div class="card reveal" style="padding:20px 18px">
    <p class="dhikrText" style="max-height:none; font-size:calc(18px * var(--fs,1)); line-height:1.95; text-align:start">${esc(dayDhikr.ch.items[dayDhikr.i].t)}</p>
    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px">
      <a class="tiny" style="color:var(--gold)" href="#/chapter/${dayDhikr.ch.id}">اقرأ الباب كاملًا</a>
      <button class="ghostBtn" data-fav="${dayDhikr.ch.id}:${dayDhikr.i}"><i data-lucide="heart"></i> حفظ</button>
    </div>
  </div>
  `;
}

/* ---------------- الصفحة: الأبواب ---------------- */
function viewChapters() {
  return `
  ${topbar('chapters')}
  <div class="eyebrow">فهرس الكتاب</div>
  <h1 class="title-lg" style="margin:8px 0 4px">${DATA.chapters.length} بابًا</h1>
  <p class="sub" style="margin-bottom:14px">${DATA.chapters.reduce((n, c) => n + chapterLen(c), 0)} ذكرًا ودعاءً من حصن المسلم.</p>
  <div class="searchWrap">
    <i data-lucide="search"></i>
    <input class="searchInput" id="chSearch" type="search" placeholder="ابحث في الأبواب أو في نص الأذكار" autocomplete="off">
  </div>
  <div class="chapterList" id="chList"></div>
  `;
}

function chapterRowHTML(ch, idx) {
  const done = chapterDoneCount(ch);
  const pct = chapterPercent(ch);
  const n = chapterLen(ch);
  return `
  <a class="chapterRow ${done && done === n ? 'is-done' : ''}" href="#/chapter/${ch.id}">
    <div class="num">${done === n && done > 0 ? '✓' : idx + 1}</div>
    <div class="meta">
      <b>${esc(ch.title)}</b>
      <small>${n} ذكر · ${done} مكتمل</small>
      <div class="progressLine"><i style="width:${Math.round(pct * 100)}%"></i></div>
    </div>
    <div class="chev">${icSvg('chevron-left')}</div>
  </a>`;
}

let __chListAnimated = false;
let __chCache = { sig: '', nodes: null };
function renderChapterList(list) {
  const wrap = $('#chList');
  if (!wrap) return;
  if (!list.length) { wrap.innerHTML = `<div class="empty">لا يوجد باب بهذا الاسم. جرّب كلمة أخرى.</div>`; return; }
  const sig = list.length + '|' + (list === DATA.chapters ? 'all' : 'q') + '|' + __stateVer;
  if (__chCache.sig === sig && __chCache.nodes && __chCache.nodes.length === list.length) {
    wrap.replaceChildren.apply(wrap, __chCache.nodes);   // إعادة استخدام نفس العُقد بدل إعادة بنائها
    return;
  }
  wrap.innerHTML = list.map((ch, i) => chapterRowHTML(ch, i)).join('');
  __chCache = { sig: sig, nodes: Array.prototype.slice.call(wrap.children) };
  icons(wrap);
  if (__chListAnimated) return;          // الحركة مرة واحدة فقط في الجلسة
  __chListAnimated = true;
  gsap.fromTo('#chList .chapterRow', { y: 10, opacity: 0 },
    { y: 0, opacity: 1, duration: .26, stagger: Math.min(.006, .5 / Math.max(1, list.length)), ease: 'power2.out' });
}
function bindChapters() {
  renderChapterList(DATA.chapters);
  const input = $('#chSearch');
  if (!input) return;
  let t = null, loading = false;

  const run = async (q) => {
    const nq = normAr(q);
    const byTitle = DATA.chapters.filter(c => normAr(c.title).includes(nq));
    if (!SEARCH && !loading) {
      loading = true;
      const wrap = $('#chList');
      if (wrap) wrap.innerHTML = '<div class="empty">جارٍ البحث في نصوص الأذكار…</div>';
      try { await loadSearchIndex(); } catch (e) { console.warn(e); }
      loading = false;
      if (input.value.trim() !== q) return;
    }
    const words = nq.split(' ').filter(w => w.length >= 2);
    let ids = null;
    if (SEARCH) {
      words.forEach(w => {
        const set = new Set();
        for (const k in SEARCH) { if (k.indexOf(w) === 0) (SEARCH[k] || []).forEach(id => set.add(String(id))); }
        ids = ids === null ? set : new Set(Array.from(ids).filter(x => set.has(x)));
      });
    }
    const byText = ids ? Array.from(ids).map(id => byId[id]).filter(Boolean) : [];
    const out = [], seen = {};
    byTitle.concat(byText).forEach(c => { if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); } });
    renderChapterList(out);
  };

  input.addEventListener('input', () => {
    clearTimeout(t);
    const q = input.value.trim();
    if (!q) { renderChapterList(DATA.chapters); return; }
    t = setTimeout(() => run(q), 140);
  });
}

/* ---------------- الصفحة: باب ---------------- */
let swiper = null;
function viewChapter(id) {
  const ch = byId[id];
  if (!ch || !ch.items) return `<div class="empty">الباب غير موجود.</div>`;
  const counts = chapterCounts(ch.id);
  state.lastChapter = ch.id;
  return `
  <div class="reader">
    <div class="readerTop">
      <a class="back" href="#/chapters"><i data-lucide="arrow-right"></i></a>
      <div class="readerTitle">
        <b>${esc(ch.title)}</b>
        <span>${ch.items.length} ذكر · ${chapterDoneCount(ch)} مكتمل</span>
      </div>
      <button class="iconBtn" id="btnFavAll" aria-label="حفظ"><i data-lucide="bookmark"></i></button>
    </div>
    <div class="swiper" id="deck">
      <div class="swiper-wrapper">
        ${ch.items.map((it, i) => {
          const n = counts[i] || 0;
          const pct = clamp(n / it.c, 0, 1);
          const C = 2 * Math.PI * 34;
          return `
          <div class="swiper-slide">
            <div class="deckCard">
              <div class="deckTop">
                <span class="deckIdx">${i + 1} من ${ch.items.length}</span>
                <span class="deckCount">${it.c > 1 ? 'تُقال ' + it.c + ' مرات' : 'مرة واحدة'}</span>
              </div>
              <div class="dhikrText"><div class="dhikrInner">${esc(it.t)}</div></div>
              <div class="deckFoot">
                <div class="deckNav">
                  <button data-step="-1" aria-label="السابق"><i data-lucide="chevron-down"></i></button>
                  <button data-step="1" aria-label="التالي"><i data-lucide="chevron-up"></i></button>
                </div>
                <div class="hint">${n >= it.c ? 'تم بحمد الله' : 'اضغط على الدائرة مع كل مرة'}</div>
                <button class="counterBtn ${n >= it.c ? 'done' : ''}" data-count="${i}" aria-label="عدّ">
                  <svg viewBox="0 0 78 78">
                    <circle class="track" cx="39" cy="39" r="34"></circle>
                    <circle class="fill" cx="39" cy="39" r="34" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}"></circle>
                  </svg>
                  <span class="val">${n >= it.c ? '✓' : (it.c - n)}<small>${n >= it.c ? 'تم' : 'متبقٍّ'}</small></span>
                </button>
              </div>
            </div>
          </div>`;
        }).join('')}
      </div>
      <div class="swiper-pagination"></div>
    </div>
    <div class="readerFoot">
      <button class="ghostBtn" data-sheet-open="sources" data-ch="${ch.id}"><i data-lucide="book-open"></i> المصادر</button>
      <button class="ghostBtn" id="btnFavCur"><i data-lucide="heart"></i> حفظ الذكر</button>
    </div>
  </div>`;
}

function bindChapter(id) {
  const ch = byId[id];
  if (!ch || !window.Swiper) return;
  const startIndex = (() => {
    const counts = chapterCounts(ch.id);
    const firstUndone = ch.items.findIndex((it, i) => (counts[i] || 0) < it.c);
    return firstUndone < 0 ? 0 : firstUndone;
  })();

  swiper = new Swiper('#deck', {
    direction: 'vertical',
    speed: 420,
    spaceBetween: 14,
    initialSlide: startIndex,
    pagination: { el: '.swiper-pagination', type: 'progressbar' },
    resistanceRatio: .7,
    on: { slideChange() { haptic(4); syncFavBtn(); } }
  });

  const deck = $('#deck');
  // النص الطويل يتسكرول بدل ما يسحب الكارت: السحب يفضل شغّال في النصوص القصيرة بس
  const markOverflow = () => {
    $$('.dhikrText', deck).forEach(t => {
      if (t.scrollHeight > t.clientHeight + 2) t.classList.add('swiper-no-swiping');
      else t.classList.remove('swiper-no-swiping');
    });
  };
  requestAnimationFrame(markOverflow);
  setTimeout(markOverflow, 700);
  window.addEventListener('resize', markOverflow);
  deck.addEventListener('click', e => {
    const step = e.target.closest('[data-step]');
    if (step && swiper) {
      haptic(5);
      if (+step.dataset.step > 0) swiper.slideNext(); else swiper.slidePrev();
      return;
    }
    const btn = e.target.closest('[data-count]');
    if (!btn) return;
    const i = +btn.dataset.count;
    const it = ch.items[i];
    const counts = chapterCounts(ch.id);
    let n = counts[i] || 0;
    if (n >= it.c) { haptic(6); return; }
    n++;
    setCount(ch.id, i, n);
    const pct = clamp(n / it.c, 0, 1);
    const C = 2 * Math.PI * 34;
    const fill = btn.querySelector('.fill');
    fill.setAttribute('stroke-dashoffset', (C * (1 - pct)).toFixed(1));
    const val = btn.querySelector('.val');
    if (n >= it.c) {
      btn.classList.add('done');
      val.innerHTML = '✓<small>تم</small>';
      haptic([12, 40, 18]);
      tick('done');
      pulse(btn, true);
      gsap.fromTo(btn, { scale: .86 }, { scale: 1, duration: .55, ease: 'elastic.out(1,.5)' });
      syncWird();
      const doneNow = chapterDoneCount(ch);
      const span = $('.readerTitle span');
      if (span) span.textContent = `${ch.items.length} ذكر · ${doneNow} مكتمل`;
      if (doneNow === ch.items.length) {
        setTimeout(() => finishChapter(ch), 420);
      } else if (swiper) {
        setTimeout(() => swiper.slideNext(), 480);
      }
    } else {
      val.innerHTML = `${it.c - n}<small>متبقٍّ</small>`;
      haptic(8);
      tick('tap');
      pulse(btn);
      gsap.fromTo(btn, { scale: .93 }, { scale: 1, duration: .3, ease: 'power2.out' });
    }
  });

  const favAll = $('#btnFavAll');
  if (favAll) favAll.addEventListener('click', () => {
    const counts = chapterCounts(ch.id);
    const idx = swiper ? swiper.activeIndex : 0;
    toggleFav(ch.id, idx, favAll);
    syncFavBtn();
  });
  const favCur = $('#btnFavCur');
  if (favCur) favCur.addEventListener('click', () => {
    toggleFav(ch.id, swiper ? swiper.activeIndex : 0, favCur);
    syncFavBtn();
  });
  syncFavBtn();
}

function syncFavBtn() {
  if (!swiper || !state.lastChapter) return;
  const ch = byId[state.lastChapter];
  const idx = swiper.activeIndex;
  const on = isFav(state.lastChapter, idx);
  $$('#btnFavCur, #btnFavAll').forEach(b => {
    b.classList.toggle('is-on', on);
    b.innerHTML = `<i data-lucide="heart"></i> ${b.id === 'btnFavCur' ? (on ? 'محفوظ' : 'حفظ الذكر') : ''}`;
  });
  icons();
}

function finishChapter(ch) {
  syncWird();
  openSheet(`
    <div style="text-align:center; padding:8px 0 4px">
      <div style="width:74px;height:74px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;
        background:linear-gradient(160deg,#EBCF94,#C9A263); color:#171104; font-size:30px; font-weight:700;
        box-shadow:0 18px 36px -18px rgba(190,150,80,.8)">✓</div>
      <h3 style="font-size:20px">تم وِرد ${esc(ch.title)}</h3>
      <p class="sub" style="margin-top:6px">${ch.items.length === 1 ? 'ذكر واحد كامل' : ch.items.length + ' ذكرًا كاملة'}. تقبّل الله.</p>
      <div class="stats" style="margin-top:16px">
        <div class="stat"><b>${currentStreak()}</b><span>${streakUnit()}</span></div>
        <div class="stat"><b>${totalDoneToday()}</b><span>ذكر اليوم</span></div>
      </div>
      <div style="display:flex; gap:10px; margin-top:18px">
        <a class="btn btn--gold" href="#/home" data-close>حسنًا</a>
        <a class="btn btn--ghost" href="#/chapters" data-close>باب آخر</a>
      </div>
    </div>
  `);
}

/* ---------------- المحفوظ ---------------- */
function isFav(chId, idx) {
  const c = Number(chId), i = Number(idx);
  return state.favorites.some(f => Number(f.ch) === c && Number(f.i) === i);
}
function toggleFav(chId, idx, el) {
  const c = Number(chId), i = Number(idx);
  const at = state.favorites.findIndex(f => Number(f.ch) === c && Number(f.i) === i);
  if (at >= 0) state.favorites.splice(at, 1);
  else state.favorites.unshift({ ch: c, i: i });
  save();
  haptic(12);
  if (sheetOpen) return;
  // نبضة على الزر نفسه فقط، لا على الصفحة
  if (el && el.classList && window.gsap) {
    gsap.fromTo(el, { scale: .92 }, { scale: 1, duration: .32, ease: 'back.out(2)' });
  }
}

function viewSaved() {
  const items = state.favorites.map(f => ({ f, ch: byId[f.ch], it: byId[f.ch] ? byId[f.ch].items[f.i] : null })).filter(x => x.ch && x.it);
  return `
  ${topbar('saved')}
  <div class="eyebrow">محفوظاتك</div>
  <h1 class="title-lg" style="margin:8px 0 4px">${items.length} ذكر محفوظ</h1>
  <p class="sub" style="margin-bottom:16px">ما تحفظه يبقى هنا، داخل التطبيق وعلى جهازك.</p>
  ${items.length ? `<div class="chapterList">${items.map(({ f, ch, it }) => `
    <div class="card reveal" style="padding:16px 15px">
      <div class="deckTop" style="margin-bottom:10px">
        <span class="deckIdx">${esc(ch.title)}</span>
        <button class="ghostBtn" data-unfav="${f.ch}:${f.i}"><i data-lucide="heart"></i></button>
      </div>
      <p style="font-family:var(--font-dhikr); font-size:calc(17px*var(--fs,1)); line-height:1.95; margin:0">${esc(it.t.length > 260 ? it.t.slice(0, 260) + '…' : it.t)}</p>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px">
        <a class="tiny" style="color:var(--gold)" href="#/chapter/${ch.id}">افتح الباب ←</a>
        <span class="badge">${it.c > 1 ? it.c + ' مرات' : 'مرة'}</span>
      </div>
    </div>`).join('')}</div>` : `<div class="empty">لم تحفظ شيئًا بعد.<br>من داخل أي باب، اضغط على القلب.</div>`}
  `;
}
function bindSaved() {
  $$('[data-unfav]').forEach(b => b.addEventListener('click', () => {
    const [ch, i] = b.dataset.unfav.split(':');
    toggleFav(ch, +i);
    route();
  }));
}

/* ---------------- المسبحة ---------------- */
const PRESETS = [
  { id: 'subhan', phrase: 'سُبْحَانَ اللَّهِ', target: 33 },
  { id: 'hamd', phrase: 'الْحَمْدُ لِلَّهِ', target: 33 },
  { id: 'akbar', phrase: 'اللَّهُ أَكْبَرُ', target: 34 },
  { id: 'tahlil', phrase: 'لَا إِلَٰهَ إِلَّا اللَّهُ', target: 100 },
  { id: 'istighfar', phrase: 'أَسْتَغْفِرُ اللَّهَ', target: 100 },
  { id: 'salawat', phrase: 'اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ', target: 100 }
];
let tasbeehState = { preset: 'subhan', count: 0 };

function viewTasbeeh() {
  const p = PRESETS.find(x => x.id === tasbeehState.preset) || PRESETS[0];
  return `
  ${topbar('tasbeeh')}
  <div class="tasbeehPhrase">${p.phrase}</div>
  <div class="orbStage" id="orbStage">
    <canvas id="orbCanvas"></canvas>
    <div class="orbCenter">
      <div class="orbCount" id="orbCount">${tasbeehState.count}</div>
      <div class="orbTarget">من ${p.target} · اليوم ${tasbeehToday()}</div>
    </div>
  </div>
  <div class="tasbeehPresets">
    ${PRESETS.map(x => `<button class="preset ${x.id === p.id ? 'is-on' : ''}" data-preset="${x.id}">${x.phrase}</button>`).join('')}
  </div>
  <div class="tasbeehFoot">
    <button class="btn btn--ghost" id="btnReset" style="flex:1"><i data-lucide="rotate-ccw"></i> تصفير</button>
    <button class="btn btn--gold" id="btnTap" style="flex:2"><i data-lucide="plus"></i> سبّح</button>
  </div>`;
}
function bindTasbeeh() {
  const p = () => PRESETS.find(x => x.id === tasbeehState.preset) || PRESETS[0];
  const stage = $('#orbStage');
  const out = $('#orbCount');
  const target = $('.orbTarget');

  const tap = (e) => {
    if (e && e.target.closest('.preset, #btnReset')) return;
    tasbeehState.count++;
    state.tasbeeh[todayKey()] = (state.tasbeeh[todayKey()] || 0) + 1;
    save();
    out.textContent = tasbeehState.count;
    haptic(9);
    tick(tasbeehState.count === p().target ? 'big' : 'tap');
    pulse(out, tasbeehState.count === p().target);
    if (window.__orbPulse) window.__orbPulse();
    gsap.fromTo(out, { scale: 1.16 }, { scale: 1, duration: .38, ease: 'power3.out' });
    if (tasbeehState.count === p().target) {
      haptic([16, 50, 16, 50, 24]);
      syncWird();
      gsap.fromTo(stage, { filter: 'brightness(1)' }, { filter: 'brightness(1.45)', duration: .35, yoyo: true, repeat: 1 });
    }
    if (target) target.textContent = `من ${p().target} · اليوم ${tasbeehToday()}`;
  };
  if (stage) stage.addEventListener('click', tap);
  const b = $('#btnTap');
  if (b) b.addEventListener('click', tap);
  const r = $('#btnReset');
  if (r) r.addEventListener('click', () => {
    tasbeehState.count = 0; out.textContent = 0; haptic(14);
    gsap.fromTo(out, { scale: .85 }, { scale: 1, duration: .4, ease: 'back.out(2)' });
  });
  $$('[data-preset]').forEach(el => el.addEventListener('click', () => {
    tasbeehState.preset = el.dataset.preset;
    tasbeehState.count = 0;
    $$('[data-preset]').forEach(x => x.classList.toggle('is-on', x === el));
    $('.tasbeehPhrase').textContent = p().phrase;
    out.textContent = '0';
    if (target) target.textContent = `من ${p().target} · اليوم ${tasbeehToday()}`;
    haptic(10);
    gsap.fromTo('.tasbeehPhrase', { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: .45, ease: 'power3.out' });
    ensureThree().then(() => initOrb(true)).catch(e => console.warn('three', e));
  }));
  ensureThree().then(() => initOrb()).catch(e => console.warn('three', e));
}

/* ---------------- الإعدادات ---------------- */
function viewSettings() {
  const s = state.settings;
  return `
  ${topbar('settings')}
  <div class="eyebrow">الإعدادات</div>
  <h1 class="title-lg" style="margin:8px 0 16px">على ما يناسبك</h1>

  <div class="settingGroup">
    <h3>المظهر</h3>
    <div class="themeRow">
      ${['night', 'day', 'parchment'].map(t => `
        <button class="swatch ${s.theme === t ? 'on' : ''}" data-theme-opt="${t}"><i></i>${THEME_LABEL[t]}</button>`).join('')}
    </div>
  </div>

  <div class="settingGroup">
    <h3>حجم خط الأذكار</h3>
    <div class="settingRow" style="flex-direction:column; align-items:stretch; gap:12px">
      <div style="display:flex; align-items:baseline; justify-content:space-between">
        <b>حجم نص الأذكار</b>
        <span class="tiny" id="fsVal">${Math.round(s.fs * 100)}%</span>
      </div>
      <input class="sizeSlider" id="fsSlider" type="range" min="0.85" max="1.45" step="0.05" value="${s.fs}">
    </div>
  </div>

  <div class="settingGroup">
    <h3>التفاعل</h3>
    <div class="settingRow">
      <i data-lucide="volume-2"></i>
      <div class="txt"><b>نغمة العد</b><small>نقرة خفيفة مع كل تسبيحة، تتوقف مع زر الصامت</small></div>
      <button class="switch ${s.sound ? 'on' : ''}" id="swSound" aria-label="نغمة"><i></i></button>
    </div>
    <div class="settingRow">
      <i data-lucide="smartphone"></i>
      <div class="txt"><b>اهتزاز — أندرويد فقط</b><small>لا يدعم الآيفون الاهتزاز في الويب، فيأخذ نبضة ونغمة بدلًا منه</small></div>
      <button class="switch ${s.haptics ? 'on' : ''}" id="swHaptics" aria-label="اهتزاز"><i></i></button>
    </div>
  </div>

  <div class="settingGroup">
    <h3>على الآيفون</h3>
    <div class="settingRow" id="installRow">
      <i data-lucide="smartphone"></i>
      <div class="txt"><b>إضافة إلى الشاشة الرئيسية</b><small>سفاري ← مشاركة ← إضافة إلى الشاشة الرئيسية</small></div>
    </div>
  </div>

  <div class="settingGroup">
    <h3>عن التطبيق</h3>
    <a class="settingRow" href="#/developer">
      <i data-lucide="code-2"></i>
      <div class="txt"><b>صفحة المطور</b><small>من أنشأ وِرد</small></div>
    </a>
    <a class="settingRow" href="#/terms">
      <i data-lucide="file-text"></i>
      <div class="txt"><b>الأحكام والشروط</b><small>الاستخدام والخصوصية والحقوق</small></div>
    </a>
    <div class="settingRow" data-sheet-open="about">
      <i data-lucide="book-open"></i>
      <div class="txt"><b>المصادر والكتاب</b><small>حصن المسلم · تخريج الأحاديث</small></div>
    </div>
    <div class="settingRow">
      <i data-lucide="info"></i>
      <div class="txt"><b>الإصدار</b><small>${BUILD}</small></div>
    </div>
  </div>

  <div class="settingGroup">
    <div class="settingRow" id="resetRow" style="border-color:rgba(200,90,70,.3)">
      <i data-lucide="rotate-ccw"></i>
      <div class="txt"><b>مسح التقدم</b><small>يمسح عدادات اليوم والمحفوظات</small></div>
    </div>
  </div>
  <p class="tiny" style="text-align:center; margin-top:18px">وِرد · كل شيء محفوظ على جهازك فقط</p>
  `;
}
/* ---------------- الوثائق: الأحكام · المطور ---------------- */
const CONTACT_EMAIL = 'ah5131555@gmail.com';

function docTop() {
  return `
  <div class="docTop">
    <a class="back" href="#/settings" aria-label="رجوع"><i data-lucide="arrow-right"></i></a>
    <div class="docTopTxt"><b>وِرد</b><span>أذكار وأدعية</span></div>
  </div>`;
}

function viewTerms() {
  return `
  ${docTop()}
  <h1 class="display" style="margin:6px 0 18px; font-size:clamp(26px,7.6vw,34px)">الأحكام والشروط</h1>

  <div class="sumCard reveal">
    <div class="sumItem"><i data-lucide="badge-check"></i><div><b>مجاني بالكامل</b><small>لا إعلانات، ولا اشتراك، ولا حساب.</small></div></div>
    <div class="sumItem"><i data-lucide="shield-check"></i><div><b>بياناتك عندك</b><small>كل شيء يُحفظ على جهازك، ولا يوجد خادم ولا تتبّع.</small></div></div>
    <div class="sumItem"><i data-lucide="book-open"></i><div><b>المحتوى من حصن المسلم</b><small>مع التخريج كما في الكتاب.</small></div></div>
  </div>

  <div class="docFoot"><span class="tiny">وِرد · نسخة ${BUILD}</span><span class="tiny">كل شيء على جهازك</span></div>`;
}

function viewDeveloper() {
  return `
  ${docTop()}
  <div class="devHero">
    <div class="devPhotoWrap"><img class="devPhoto" src="assets/img/dev-ahmed.jpg" alt="صورة المطوّر" width="132" height="132"></div>
    <div class="devName">الباشمهندس أحمد حسام محمد</div>
    <div class="devRole">مطوّر تطبيقات ومواقع</div>
  </div>

  <p class="devText">وِرد من تطويري. أُحبّ أن أصنع تطبيقات ومواقع بسيطة وسريعة، تعمل دون حساب ولا إعلانات.</p>

  ${CONTACT_EMAIL ? `<a class="linkRow" href="mailto:${CONTACT_EMAIL}">
    <i data-lucide="mail"></i>
    <div class="txt"><b>البريد الإلكتروني</b><small>${esc(CONTACT_EMAIL)}</small></div>
    <i data-lucide="arrow-up-left" class="go"></i>
  </a>` : ''}

  <div class="docFoot"><span class="tiny">وِرد · نسخة ${BUILD}</span></div>`;
}

function bindSettings() {
  $$('[data-theme-opt]').forEach(b => b.addEventListener('click', () => {
    applyTheme(b.dataset.themeOpt);
    $$('[data-theme-opt]').forEach(x => x.classList.toggle('on', x === b));
    haptic(10);
  }));
  const fs = $('#fsSlider');
  if (fs) fs.addEventListener('input', () => {
    state.settings.fs = +fs.value;
    applyFontScale(); save();
    const lbl = $('#fsVal');
    if (lbl) lbl.textContent = Math.round(state.settings.fs * 100) + '%';
  });
  const sw = $('#swHaptics');
  if (sw) sw.addEventListener('click', () => {
    state.settings.haptics = !state.settings.haptics;
    sw.classList.toggle('on', state.settings.haptics);
    save(); haptic(12);
  });
  const swS = $('#swSound');
  if (swS) swS.addEventListener('click', () => {
    state.settings.sound = !state.settings.sound;
    swS.classList.toggle('on', state.settings.sound);
    save();
    if (state.settings.sound) tick('tap');
  });
  const reset = $('#resetRow');
  if (reset) reset.addEventListener('click', () => {
    openSheet(`
      <h3>مسح التقدم؟</h3>
      <p class="sub" style="margin:6px 0 16px">سيمسح عدادات اليوم والمحفوظات والتسبيح، ويبقى المظهر والإعدادات كما هو.</p>
      <div style="display:flex; gap:10px">
        <button class="btn btn--gold" id="doReset">امسح</button>
        <button class="btn btn--ghost" data-close style="flex:1">إلغاء</button>
      </div>`);
    $('#doReset').addEventListener('click', () => {
      state.progress = {}; state.favorites = []; state.tasbeeh = {}; state.streak = { last: '', days: 0 };
      save(); closeSheet(); route();
    });
  });
  $$('[data-sheet-open="about"]').forEach(el => el.addEventListener('click', () => {
    openSheet(`
      <h3>المصادر</h3>
      <p class="sub" style="margin:6px 0 14px">الأذكار والأدعية من كتاب <b>«حصن المسلم من أذكار الكتاب والسنة»</b> للشيخ سعيد بن علي بن وهف القحطاني، مع تخريج الأحاديث كما ورد في الكتاب.</p>
      <div class="srcList">
        <div class="srcItem"><b>النص والتخريج</b>حصن المسلم — 132 بابًا، 267 ذكرًا، مع التخريج لكل باب.</div>
        <div class="srcItem"><b>ملاحظة</b>التخريج معروض على مستوى الباب كما في الكتاب، غير مربوط بكل ذكر على حدة، حتى لا ننسب حديثًا إلى غير موضعه.</div>
      </div>`);
  }));
}

/* ---------------- خلفية الجزيئات ---------------- */
let THREE = null;
let ambient = null;
let orb = null;

async function ensureThree() {
  if (THREE) return THREE;
  THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
  return THREE;
}

function makeField(canvas, opts) {
  const T = THREE;
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(58, w / h, 1, 3000);
  cam.position.z = opts.z || 460;

  const N = opts.count || 650;
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = opts.radius * (0.35 + Math.random() * 0.65);
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * (opts.flat ? 0.55 : 1);
    pos[i * 3 + 2] = r * Math.cos(ph) * (opts.flat ? 0.5 : 1);
    seed[i] = Math.random() * Math.PI * 2;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const mat = new T.PointsMaterial({
    size: opts.size || 2.4,
    color: new T.Color(opts.color || 0xD9B978),
    transparent: true,
    opacity: opts.opacity == null ? .55 : opts.opacity,
    blending: T.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });
  const pts = new T.Points(geo, mat);
  scene.add(pts);
  return { renderer, scene, cam, pts, geo, mat, seed, N, base: pos.slice(0) };
}

function initAmbient2D() {
  const canvas = $('#ambient');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const N = 84;
  let W = 0, H = 0, pts = null;
  const seed = () => {
    pts = [];
    for (let i = 0; i < N; i++) {
      pts.push({
        a: Math.random() * 6.2832,
        r: 0.30 + Math.random() * 0.85,
        s: 0.5 + Math.random() * 1.5,
        o: 0.10 + Math.random() * 0.42,
        sp: (0.006 + Math.random() * 0.018) * (Math.random() < 0.5 ? -1 : 1),
        gold: Math.random() < 0.62
      });
    }
  };
  const size = () => {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  size(); seed();
  const t0 = performance.now();
  const loop = (now) => {
    if (!document.hidden) {
      const t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const cx = W * 0.5, cy = H * 0.40, R = Math.max(W, H) * 0.62;
      for (let i = 0; i < N; i++) {
        const p = pts[i];
        const a = p.a + (reduce ? 0 : t * p.sp);
        const x = cx + Math.cos(a) * R * p.r * 0.58;
        const y = cy + Math.sin(a) * R * p.r * 0.44 + (reduce ? 0 : Math.sin(t * 0.35 + p.a) * 7);
        ctx.beginPath();
        ctx.fillStyle = p.gold ? 'rgba(217,185,120,' + p.o + ')' : 'rgba(111,192,167,' + (p.o * 0.8) + ')';
        ctx.arc(x, y, p.s, 0, 6.2832);
        ctx.fill();
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.addEventListener('resize', size);
}

function initAmbient() {
  const canvas = $('#ambient');
  if (!canvas || !THREE) return;
  if (ambient) { try { ambient.renderer.dispose(); } catch (e) {} }
  const f = makeField(canvas, { count: 520, radius: 620, size: 2.1, opacity: .42, flat: true, z: 520 });
  ambient = f;
  let t0 = performance.now();
  const loop = (now) => {
    if (document.hidden) { requestAnimationFrame(loop); return; }
    const t = (now - t0) / 1000;
    f.pts.rotation.y = t * 0.035;
    f.pts.rotation.x = Math.sin(t * 0.08) * 0.09;
    f.renderer.render(f.scene, f.cam);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.addEventListener('resize', () => {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    f.renderer.setSize(w, h, false);
    f.cam.aspect = w / h; f.cam.updateProjectionMatrix();
  });
}

function initOrb(recreate) {
  const canvas = $('#orbCanvas');
  if (!canvas || !THREE) return;
  if (orb && !recreate) return;
  if (orb) { try { orb.renderer.dispose(); } catch (e) {} }
  const f = makeField(canvas, { count: 1100, radius: 190, size: 2.6, opacity: .75, z: 520 });
  orb = f;
  let pulse = 1, target = 1;
  window.__orbPulse = () => { target = 1.22; };
  let t0 = performance.now();
  const loop = (now) => {
    if (document.hidden) { requestAnimationFrame(loop); return; }
    const t = (now - t0) / 1000;
    pulse += (target - pulse) * 0.08;
    target += (1 - target) * 0.05;
    f.pts.scale.setScalar(pulse);
    f.pts.rotation.y = t * 0.12;
    f.pts.rotation.x = Math.sin(t * 0.22) * 0.22;
    const pos = f.geo.attributes.position.array;
    for (let i = 0; i < f.N; i += 1) {
      const k = i * 3;
      const s = f.seed[i];
      pos[k] = f.base[k] * (1 + Math.sin(t * 0.9 + s) * 0.03);
      pos[k + 1] = f.base[k + 1] * (1 + Math.cos(t * 0.8 + s) * 0.03);
    }
    f.geo.attributes.position.needsUpdate = true;
    f.renderer.render(f.scene, f.cam);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const size = () => {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    f.renderer.setSize(w, h, false);
    f.cam.aspect = w / h; f.cam.updateProjectionMatrix();
  };
  size();
  window.addEventListener('resize', size);
}

/* ---------------- الراوتر ---------------- */
let lenis = null;
const NAV_MAP = { '': 'home', home: 'home', chapters: 'chapters', chapter: 'chapters', wird: 'home', quran: 'quran', mushaf: 'quran', surah: 'quran', tasbeeh: 'tasbeeh', saved: 'saved', settings: 'settings', terms: 'settings', developer: 'settings' };

function parseRoute() {
  const raw = (location.hash || '').replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  return { name: parts[0] || 'home', param: parts[1] || null };
}

function movePill() {
  const nav = NAV_MAP[parseRoute().name] || 'home';  $$('.dockItem').forEach(a => a.classList.toggle('is-on', a.dataset.nav === nav));
  const active = $(`.dockItem[data-nav="${nav}"]`);
  const pill = $('#dockPill');
  if (!active || !pill) return;
  const rect = active.getBoundingClientRect();
  const dockRect = $('#dock').getBoundingClientRect();
  const width = Math.min(72, rect.width - 6);
  const left = rect.left - dockRect.left + (rect.width - width) / 2;
  gsap.to(pill, { x: left, width, duration: .16, ease: 'power3.out' });
}

async function route() {
  const r = parseRoute();
  try { movePill(); } catch (e) {}      // الشريط يستجيب في نفس الإطار
  try {
    if (r.name === 'chapter') await loadChapter(r.param);
    else if (r.name === 'home') await preloadHome();
    else if (r.name === 'saved') await preloadSaved();
  } catch (e) { console.warn('prefetch', e); }
  const view = $('#view');
  view.classList.remove('view--reader', 'view--orb', 'view--doc');

  if (swiper) { try { swiper.destroy(true, false); } catch (e) {} swiper = null; }
  if (lenis) { try { lenis.destroy(); } catch (e) {} lenis = null; }
  if (window.ScrollTrigger) ScrollTrigger.getAll().forEach(t => t.kill());

  let html = '';
  const sig = r.name + '|' + (r.param || '') + '|' + __stateVer + '|' + state.settings.theme;
  if (VIEW_CACHE[sig] != null && r.name !== 'chapter' && r.name !== 'mushaf' && r.name !== 'surah') {
    html = VIEW_CACHE[sig];
  } else {
  if (r.name === 'home') html = viewHome();
  else if (r.name === 'chapters') html = viewChapters();
  else if (r.name === 'chapter') { html = viewChapter(r.param); view.classList.add('view--reader'); }
  else if (r.name === 'wird') html = viewWird();
  else if (r.name === 'quran') html = viewQuran();
  else if (r.name === 'mushaf') { html = viewMushaf(r.param); view.classList.add('view--mushaf'); }
  else if (r.name === 'surah') { html = viewMushaf(r.param); view.classList.add('view--mushaf'); }
  else if (r.name === 'tasbeeh') { html = viewTasbeeh(); view.classList.add('view--orb'); }
  else if (r.name === 'saved') html = viewSaved();
  else if (r.name === 'settings') html = viewSettings();
  else if (r.name === 'terms') { html = viewTerms(); view.classList.add('view--doc'); }
  else if (r.name === 'developer') { html = viewDeveloper(); view.classList.add('view--doc'); }
  else html = viewHome();
  if (r.name !== 'chapter' && r.name !== 'mushaf' && r.name !== 'surah') {
    if (Object.keys(VIEW_CACHE).length > 24) VIEW_CACHE = {};
    VIEW_CACHE[sig] = html;
  }
  }

  view.innerHTML = html;
  icons(view);

  const run = () => {
    bindTopbar();
    if (r.name === 'chapters') bindChapters();
    if (r.name === 'chapter') bindChapter(r.param);
    if (r.name === 'wird') bindWird();
    if (r.name === 'quran') bindQuran();
    if (r.name === 'mushaf' || r.name === 'surah') bindMushaf(r.param);
    if (r.name === 'tasbeeh') bindTasbeeh();
    if (r.name === 'saved') bindSaved();
    if (r.name === 'settings') bindSettings();
    movePill();
  };
  run();

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    /* لا حركة دخول بين اللمس والمحتوى */
    if (r.name !== 'chapter' && r.name !== 'tasbeeh' && window.Lenis) {
      lenis = new Lenis({ duration: .9, smoothWheel: true, wheelMultiplier: .9 });
      const raf = (time) => { if (lenis) lenis.raf(time); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
    if (window.ScrollTrigger) {
      $$('.reveal').forEach(el => {
        if (el.closest && el.closest('#chList')) { el.style.opacity = 1; el.style.transform = 'none'; return; }
        gsap.to(el, {
          opacity: 1, y: 0, duration: .2, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 96%', once: true }
        });
      });
    } else {
      $$('.reveal').forEach(el => { el.style.opacity = 1; el.style.transform = 'none'; });
    }
  } else {
    $$('.reveal').forEach(el => { el.style.opacity = 1; el.style.transform = 'none'; });
  }
  window.scrollTo(0, 0);
}


/* ---------------- وِرد اليوم والتذكير ---------------- */
function quranDayDone() { return !!(state.quranDay && state.quranDay[todayKey()]); }
function markQuranDay() { state.quranDay = state.quranDay || {}; state.quranDay[todayKey()] = true; save(); syncWird(); }

function wirdItems() {
  const { ch } = wirdChapter();
  return [
    { id: 'athkar', t: 'أذكار الصباح والمساء', s: chapterPercent(ch) >= 1 ? 'تمّت بحمد الله' : `${chapterDoneCount(ch)} من ${chapterLen(ch)}`, href: `#/chapter/${ch.id}`, done: chapterPercent(ch) >= 1 },
    { id: 'tasbih', t: 'مئة تسبيحة', s: `${tasbeehToday()} من 100`, href: '#/tasbeeh', done: tasbeehToday() >= 100 },
    { id: 'quran', t: 'صفحة من القرآن الكريم', s: quranDayDone() ? 'تمّت القراءة' : 'لم تُقرأ بعد', href: '#/quran', done: quranDayDone(), mark: true }
  ];
}
function wirdAllDone() { return wirdItems().every(i => i.done); }
function wirdDoneToday() { return !!(state.wird && state.wird[todayKey()]); }
function syncWird() {
  if (wirdAllDone() && !wirdDoneToday()) {
    state.wird = state.wird || {};
    state.wird[todayKey()] = true;
    save();
  }
}
function wirdStreak() {
  let n = 0;
  const w = state.wird || {};
  for (let i = 0; i < 400; i++) {
    const k = dayOffsetKey(-i);
    if (w[k]) n++;
    else if (i === 0) continue;
    else break;
  }
  return n;
}

function viewWird() {
  const items = wirdItems();
  const done = items.filter(i => i.done).length;
  return `
  ${docTop()}
  <div class="eyebrow">وِرد اليوم</div>
  <h1 class="display" style="margin:10px 0 6px; font-size:clamp(24px,7vw,32px)">${done} من ${items.length}</h1>
  <p class="sub" style="margin-bottom:16px">${wirdDoneToday() ? 'تمّ وِرد اليوم بحمد الله.' : 'أتمِم بنود اليوم ليُحتسب يومك في السلسلة.'} · ${streakUnit()} ${wirdStreak()} يومًا</p>
  <div class="wirdList">
    ${items.map(it => `
      <div class="wirdRow ${it.done ? 'is-done' : ''}">
        <i data-lucide="${it.done ? 'circle-check' : 'circle'}" class="wirdIc"></i>
        <div class="txt"><b>${esc(it.t)}</b><small>${esc(it.s)}</small></div>
        ${it.mark && !it.done
          ? `<button class="ghostBtn" id="markQuran">تمّت القراءة</button>`
          : `<a class="ghostBtn" href="${it.href}">${it.done ? 'عرض' : 'افتح'}</a>`}
      </div>`).join('')}
  </div>
`;
}

function bindWird() {
  const m = $('#markQuran');
  if (m) m.addEventListener('click', () => { markQuranDay(); route(); });
  syncWird();
}


/* ---------------- المصحف: صفحات ---------------- */
let QMETA = null;
let PAGES = null;
const QCACHE = {};
const AR_DIGITS = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
function arNum(n) { return String(n).split('').map(d => AR_DIGITS[+d] || d).join(''); }

async function loadMeta() {
  if (QMETA) return QMETA;
  const res = await fetch('assets/data/quran-meta.json?v=' + encodeURIComponent(BUILD));
  if (!res.ok) throw new Error('meta ' + res.status);
  QMETA = await res.json();
  return QMETA;
}
async function loadPages() {
  if (PAGES) return PAGES;
  const res = await fetch('assets/data/pages.json?v=' + encodeURIComponent(BUILD));
  if (!res.ok) throw new Error('pages ' + res.status);
  PAGES = await res.json();
  return PAGES;
}
async function loadSurah(n) {
  if (QCACHE[n]) return QCACHE[n];
  try {
    const ls = localStorage.getItem('wird.q' + n);
    if (ls) { QCACHE[n] = JSON.parse(ls); return QCACHE[n]; }
  } catch (e) {}
  const res = await fetch('assets/data/q/' + n + '.json?v=' + encodeURIComponent(BUILD));
  if (!res.ok) throw new Error('surah ' + res.status);
  const v = await res.json();
  QCACHE[n] = v;
  try { localStorage.setItem('wird.q' + n, JSON.stringify(v)); } catch (e) {}
  return v;
}
function offsets(meta) {
  const off = {}; let acc = 0;
  for (let n = 1; n <= 114; n++) { off[n] = acc; acc += meta.surahs[n - 1].ayahs; }
  return off;
}
function surahAtAbs(meta, abs) {
  let s = 1;
  for (let n = 1; n <= 114; n++) {
    if (offsets(meta)[n] <= abs) s = n; else break;
  }
  return { s: s, a: abs - offsets(meta)[s] + 1 };
}
function pageOfAyah(meta, pages, surah, ayah) {
  const abs = offsets(meta)[surah] + ayah - 1;
  let lo = 0, hi = pages.length - 1, found = 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const st = offsets(meta)[pages[mid].s] + pages[mid].a - 1;
    if (st <= abs) { found = pages[mid].p; lo = mid + 1; } else { hi = mid - 1; }
  }
  return found;
}

function viewMushaf() {
  return `
  <div class="mushafShell">
    <div class="mushafTop">
      <a class="back" href="#/quran" aria-label="رجوع"><i data-lucide="arrow-right"></i></a>
      <div class="mushafMeta" id="msMeta">المصحف</div>
      <button class="iconBtn" id="msList" aria-label="فهرس السور"><i data-lucide="menu"></i></button>
    </div>
    <div class="mushafStage" id="msStage"><div class="empty">جارٍ التحميل…</div></div>
    <div class="mushafFoot">
      <button class="msNav" id="msPrev" aria-label="الصفحة السابقة"><i data-lucide="chevron-right"></i></button>
      <div class="msNum" id="msNum">—</div>
      <button class="msNav" id="msNext" aria-label="الصفحة التالية"><i data-lucide="chevron-left"></i></button>
    </div>
  </div>`;
}

let MS = { page: 1, total: 604, busy: false };

async function bindMushaf(startPage) {
  MS.page = Math.min(604, Math.max(1, parseInt(startPage, 10) || 1));
  MS.busy = false;
  MS.pending = 0;
  const stage = $('#msStage');
  let meta, pages;
  try { meta = await loadMeta(); pages = await loadPages(); }
  catch (e) {
    if (stage) stage.innerHTML = '<div class="empty">تعذّر تحميل المصحف. تحقّق من الاتصال ثم أعد المحاولة.</div>';
    return;
  }
  MS.total = pages.length;
  const OFF = offsets(meta);

  const pageInfo = (num) => {
    const m = pages[num - 1];
    const startAbs = OFF[m.s] + m.a - 1;
    const endAbs = m.e;
    const from = { s: m.s, a: m.a };
    const to = surahAtAbs(meta, endAbs);
    return { m: m, startAbs: startAbs, endAbs: endAbs, from: from, to: to };
  };

  const headFor = (num) => {
    const info = pageInfo(num);
    const names = [];
    for (let s = info.from.s; s <= info.to.s; s++) names.push(meta.surahs[s - 1].name);
    return names.length > 2 ? `${names[0]} — ${names[names.length - 1]}` : names.join(' · ');
  };

  const pageNode = (num) => {
    const info = pageInfo(num);
    const el = document.createElement('div');
    el.className = 'mushafPage';
    el.innerHTML = `
      <div class="msHead"><span class="msSura">${esc(headFor(num))}</span></div>
      <div class="msText"><span class="msWait">جارٍ تحميل الصفحة…</span></div>
      <div class="msLine"><span>جزء ${arNum(info.m.j)}</span><span>${arNum(num)}</span></div>
      <div class="msShade"></div>`;
    return el;
  };

  const fit = (node) => {
    const txt = node.querySelector('.msText');
    if (!txt) return;
    if (!txt.querySelector('.msAyah')) return;
    const fits = () => txt.scrollHeight <= txt.clientHeight + 1;
    txt.style.lineHeight = '1.95';
    let size = 23;
    txt.style.fontSize = size + 'px';
    let guard = 0;
    while (!fits() && size > 11 && guard < 40) { size -= 0.6; txt.style.fontSize = size + 'px'; guard++; }
    guard = 0;
    while (fits() && size < 33 && guard < 60) { size += 0.5; txt.style.fontSize = size + 'px'; guard++; }
    if (!fits()) { size -= 0.5; txt.style.fontSize = size + 'px'; }
    if (size < 17) {
      txt.style.lineHeight = '1.72';
      guard = 0;
      while (fits() && size < 26 && guard < 60) { size += 0.5; txt.style.fontSize = size + 'px'; guard++; }
      if (!fits()) { size -= 0.5; txt.style.fontSize = size + 'px'; }
    }
  };

  const fill = async (node, num) => {
    const info = pageInfo(num);
    const need = [];
    for (let s = info.from.s; s <= info.to.s; s++) need.push(s);
    try {
      const lists = await Promise.all(need.map(loadSurah));
      const parts = [];
      need.forEach((s, i) => {
        const verses = lists[i];
        const a1 = s === info.from.s ? info.from.a : 1;
        const a2 = s === info.to.s ? info.to.a : verses.length;
        for (let a = a1; a <= a2; a++) {
          parts.push(`${esc(verses[a - 1])}<span class="msAyah">${arNum(a)}</span>`);
        }
      });
      const txt = node.querySelector('.msText');
      if (!txt) return;
      txt.innerHTML = parts.join(' ');
      fit(node);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => { if (node.isConnected) fit(node); }).catch(() => {});
      }
    } catch (e) {
      const txt = node.querySelector('.msText');
      if (txt) txt.innerHTML = '<span class="msWait">تعذّر تحميل هذه الصفحة. تحقّق من الاتصال.</span>';
    }
  };

  const setMeta = (num) => {
    const m = $('#msMeta'); if (m) m.textContent = `صفحة ${arNum(num)} من ${arNum(MS.total)}`;
    const nEl = $('#msNum'); if (nEl) nEl.textContent = arNum(num);
  };

  const paint = (num) => {
    stage.innerHTML = '';
    const node = pageNode(num);
    node.classList.add('is-current');
    stage.appendChild(node);
    setMeta(num);
    icons();
    fill(node, num);
    // تحميل الصفحتين المجاورتين مسبقًا ليكون التقليب فوريًا
    [num - 1, num + 1].forEach(n => {
      if (n >= 1 && n <= MS.total) {
        const info = pageInfo(n);
        for (let s = info.from.s; s <= info.to.s; s++) loadSurah(s).catch(() => {});
      }
    });
  };

  paint(MS.page);

  /* ---- تقليب الصفحة ---- */
  let anim = null;

  const turn = (dir, progress) => {
    const target = MS.page + dir;
    if (target < 1 || target > MS.total) return null;
    const current = stage.querySelector('.mushafPage.is-current');
    if (!current) return null;
    let incoming = stage.querySelector('.mushafPage.is-incoming');
    if (!incoming) {
      incoming = pageNode(target);
      incoming.classList.add('is-incoming');
      stage.insertBefore(incoming, current);
      fill(incoming, target);
    }
    const p = Math.max(0, Math.min(1, progress));
    const deg = p * 158;
    current.style.transformOrigin = dir > 0 ? '0% 100%' : '100% 0%';
    current.style.transform = dir > 0
      ? `perspective(1500px) rotate3d(1, 1, 0, ${deg}deg)`
      : `perspective(1500px) rotate3d(-1, -1, 0, ${deg}deg)`;
    current.style.boxShadow = `0 ${18 * p}px ${34 * p}px rgba(0,0,0,${0.45 * p})`;
    const shade = current.querySelector('.msShade');
    if (shade) shade.style.opacity = String(0.55 * p);
    return { current, incoming, target, p };
  };

  const commit = (state) => {
    state.current.remove();
    state.incoming.classList.remove('is-incoming');
    state.incoming.classList.add('is-current');
    MS.page = state.target;
    setMeta(MS.page);
    try { history.replaceState(null, '', '#/mushaf/' + MS.page); } catch (e) {}
  };

  const cancel = (state) => {
    state.incoming.remove();
    state.current.style.transform = '';
    state.current.style.boxShadow = '';
    const shade = state.current.querySelector('.msShade');
    if (shade) shade.style.opacity = '0';
  };

  const animateTo = (state, to, dir, done) => {
    if (!window.gsap) { if (to > 0.5) commit(state); else cancel(state); if (done) done(); return; }
    const obj = { p: state.p };
    const quick = pending !== 0;
    anim = gsap.to(obj, {
      p: to, duration: (quick ? 0.18 : 0.3) + (quick ? 0.08 : 0.18) * Math.abs(to - state.p), ease: 'power2.out',
      onUpdate: () => { const s = turn(dir, obj.p); if (s) state.p = s.p; },
      onComplete: () => { anim = null; if (to > 0.5) commit(state); else cancel(state); if (done) done(); }
    });
  };

  /* تقليب الورق: الصفحة الحالية تُقنَّع بقوس متحرك وتُرسم حافة الانثناء على canvas */
  const curlFlip = (dir, target) => {
    const current = stage.querySelector('.mushafPage.is-current');
    if (!current) return false;
    let incoming = stage.querySelector('.mushafPage.is-incoming');
    if (!incoming) {
      incoming = pageNode(target);
      incoming.classList.add('is-incoming');
      stage.insertBefore(incoming, current);
      fill(incoming, target);
    }
    const w = stage.clientWidth, h = stage.clientHeight;
    const corner = dir > 0 ? { x: 0.16 * w, y: 0.94 * h } : { x: 0.84 * w, y: 0.06 * h };
    const ctrl = WirdCurl.start(stage, current, corner);
    if (!ctrl) { incoming.remove(); return false; }
    const finish = () => {
      ctrl.destroy();
      current.remove();
      incoming.classList.remove('is-incoming');
      incoming.classList.add('is-current');
      MS.page = target;
      setMeta(target);
      try { history.replaceState(null, '', '#/mushaf/' + target); } catch (e) {}
      MS.busy = false;
      drain();
    };
    if (!window.gsap) { ctrl.set(1); setTimeout(finish, 80); return true; }
    const state = { p: 0 };
    gsap.to(state, {
      p: 1, duration: 0.30, ease: 'power2.inOut',
      onUpdate: () => ctrl.set(state.p),
      onComplete: finish
    });
    return true;
  };

  let pending = MS.pending || 0;
  const drain = () => {
    if (pending && !MS.busy) { const d = pending > 0 ? 1 : -1; pending -= d; MS.pending = pending; flip(d); }
  };
  const flip = (dir) => {
    if (MS.busy) { if (Math.abs(pending + dir) <= 6) { pending += dir; MS.pending = pending; } return; }
    const target = MS.page + dir;
    if (target < 1 || target > MS.total) { pending = 0; return; }
    MS.busy = true;
    if (window.WirdCurl && curlFlip(dir, target)) return;
    const s = turn(dir, 0.001);
    if (!s) { MS.busy = false; pending = 0; return; }
    animateTo(s, 1, dir, () => {
      MS.busy = false;
      if (pending) { const d = pending > 0 ? 1 : -1; pending -= d; MS.pending = pending; flip(d); }
    });
  };

  /* سحب الإصبع يقود نفس تقليب الورق */
  let dragState = null;
  const dragStart = (d) => {
    const target = MS.page + d;
    if (target < 1 || target > MS.total) return null;
    const current = stage.querySelector('.mushafPage.is-current');
    if (!current) return null;
    let incoming = stage.querySelector('.mushafPage.is-incoming');
    if (!incoming) {
      incoming = pageNode(target);
      incoming.classList.add('is-incoming');
      stage.insertBefore(incoming, current);
      fill(incoming, target);
    }
    const w = stage.clientWidth, h = stage.clientHeight;
    const corner = d > 0 ? { x: 0.16 * w, y: 0.94 * h } : { x: 0.84 * w, y: 0.06 * h };
    const ctrl = WirdCurl.start(stage, current, corner);
    if (!ctrl) { incoming.remove(); return null; }
    return { ctrl: ctrl, current: current, incoming: incoming, target: target, p: 0 };
  };
  const dragFinish = (st, commitIt) => {
    if (!st) return;
    st.ctrl.set(commitIt ? 1 : 0);
    st.ctrl.destroy();
    if (commitIt) {
      st.current.remove();
      st.incoming.classList.remove('is-incoming');
      st.incoming.classList.add('is-current');
      MS.page = st.target;
      setMeta(st.target);
      try { history.replaceState(null, '', '#/mushaf/' + st.target); } catch (e) {}
    } else {
      st.incoming.remove();
    }
  };

  let x0 = null, y0 = null, active = null, dir = 0, decided = false;
  const W = () => stage.clientWidth || 320;

  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || MS.busy) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    active = null; decided = false;
  }, { passive: true });

  stage.addEventListener('touchmove', (e) => {
    if (x0 === null || MS.busy) return;
    const dx = e.touches[0].clientX - x0;
    const dy = e.touches[0].clientY - y0;
    if (!decided) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      decided = true;
      dir = dx > 0 ? 1 : -1;
      if (window.WirdCurl) {
        dragState = dragStart(dir);
        if (dragState) return;
      }
      active = turn(dir, 0.001);
      if (!active) { x0 = null; return; }
    }
    const p = Math.min(1, Math.abs(dx) / (W() * 0.85));
    if (dragState) { dragState.p = p; dragState.ctrl.set(p); return; }
    if (!active) return;
    const s = turn(dir, p);
    if (s) active.p = s.p;
  }, { passive: true });

  stage.addEventListener('touchend', () => {
    if (x0 === null) return;
    const state = active, d = dir, ds = dragState;
    x0 = null; active = null; dragState = null;
    if (ds) { dragFinish(ds, ds.p > 0.32); return; }
    if (!state) return;
    animateTo(state, state.p > 0.32 ? 1 : 0, d, () => {});
  });

  const prev = $('#msPrev'), next = $('#msNext'), list = $('#msList');
  if (prev) prev.addEventListener('click', () => flip(-1));
  if (next) next.addEventListener('click', () => flip(1));
  if (list) list.addEventListener('click', () => { location.hash = '#/quran'; });
}

let __qCache = { sig: '', nodes: null };
function viewQuran() {
  return `
  <div class="eyebrow">المصحف</div>
  <h1 class="title-lg" style="margin:8px 0 4px">${arNum(114)} سورة</h1>
  <p class="sub" style="margin-bottom:14px">القرآن الكريم كاملًا على ${arNum(604)} صفحة، بترتيب المصحف.</p>
  <input class="searchInput" id="qSearch" type="search" placeholder="ابحث باسم السورة أو برقمها" autocomplete="off">
  <div id="qList" style="margin-top:14px"><div class="empty">جارٍ التحميل…</div></div>`;
}

/* تطبيع النص العربي: بلا تشكيل ولا تطويل، وحدات الألف والياء والتاء موحّدة */
const AR_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
function normAr(v) {
  if (v == null) return '';
  let t = String(v).replace(AR_MARKS, '');
  t = t.replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
       .replace(/\u0649/g, '\u064A')
       .replace(/\u0629/g, '\u0647')
       .replace(/\u0624/g, '\u0648')
       .replace(/\u0626/g, '\u064A')
       .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
       .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0));
  t = t.replace(/\s+/g, ' ').trim();
  t = t.replace(/^\u0633\u0648\u0631\u0647\s+/, '').replace(/^\u0633\u0648\u0631\u0629\s+/, '');
  return t;
}
function normBare(v) { return normAr(v).replace(/^\u0627\u0644/, ''); }

async function bindQuran() {
  const list = $('#qList');
  let meta, pages;
  try { meta = await loadMeta(); pages = await loadPages(); }
  catch (e) { if (list) list.innerHTML = '<div class="empty">تعذّر تحميل المصحف. تحقّق من الاتصال ثم أعد المحاولة.</div>'; return; }
  const draw = (term) => {
    const raw = (term || '').trim();
    const t = normAr(raw);
    const tb = normBare(raw);
    let rows = meta.surahs;
    if (t) {
      const num = String(t).replace(/[^0-9]/g, '');
      const byNum = num && /^[0-9]+$/.test(t) ? meta.surahs.filter(s => String(s.n) === num) : [];
      const exact = meta.surahs.filter(s => normAr(s.name) === t || normBare(s.name) === tb);
      const near = meta.surahs.filter(s => {
        const a = normAr(s.name), b = normBare(s.name);
        return a.includes(t) || (tb && b.includes(tb));
      });
      rows = byNum.length ? byNum : (exact.length ? exact : near);
    }
    if (!rows.length) { list.innerHTML = '<div class="empty">لا توجد سورة بهذا الاسم.</div>'; return; }
    const qsig = rows.length + '|' + (rows === meta.surahs ? 'all' : 'q');
    if (__qCache.sig === qsig && __qCache.nodes) { list.replaceChildren.apply(list, __qCache.nodes); return; }
    list.innerHTML = rows.map(s => {
      const p = pageOfAyah(meta, pages, s.n, 1);
      return `
      <a class="settingRow" href="#/mushaf/${p}" style="margin-bottom:8px">
        <span class="qNum">${arNum(s.n)}</span>
        <div class="txt"><b>${esc(s.name)}</b><small>${s.type} · ${arNum(s.ayahs)} آية · صفحة ${arNum(p)}</small></div>
        ${icSvg('chevron-left', 'qGo')}
      </a>`;
    }).join('');
    __qCache = { sig: qsig, nodes: Array.prototype.slice.call(list.children) };
    icons(list);
  };
  draw('');
  const inp = $('#qSearch');
  if (inp) inp.addEventListener('input', () => draw(inp.value));
}

/* ---------------- الإقلاع ---------------- */
function boot() {
  const arc = $('#bootArc');
  if (arc && window.gsap) {
    gsap.to(arc, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' });
    gsap.fromTo('.bootWord', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .8, delay: .15, ease: 'power2.out' });
  }
}

function ready() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  loadState();
  applyTheme(state.settings.theme, false);
  applyFontScale();
  boot();
  icons();                 // أيقونات الشريط السفلي الثابتة في الصفحة

  const done = () => {
    syncWird();   // يحتاج بيانات الأذكار، لذا بعد تحميلها
    route();
    setTimeout(() => {
      const b = $('#boot');
      if (b) { b.classList.add('gone'); setTimeout(() => b.remove(), 700); }

    }, 320);
  };

  loadData().then(done).catch(err => {
    console.error(err);
    $('#boot').classList.add('gone');
    $('#view').innerHTML = `<div class="empty">تعذّر تحميل بيانات الأذكار.<br><span class="tiny">${esc(String(err.message || err))}</span><br><br><button class="btn btn--gold" onclick="location.reload()">حاول مرة أخرى</button></div>`;
  });

  // خلفية الجزيئات بدون three.js — تحميل المكتبة يتم فقط عند فتح المسبحة
  try { initAmbient2D(); } catch (e) { console.warn('ambient', e); }

  window.addEventListener('hashchange', () => {
    closeSheet();
    route();
  });

  // عند تغيّر اليوم (منتصف الليل) تُعاد كل الحسابات فورًا حتى لا تختلف الأرقام بين الشاشات
  let __day = todayKey();
  const dayCheck = () => {
    const t = todayKey();
    if (t !== __day) { __day = t; syncWird(); route(); }
  };
  setInterval(dayCheck, 15000);

  // تحديث الودجت عند العودة للتطبيق
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { dayCheck(); if (state.settings.theme) applyTheme(state.settings.theme, false); }
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(reg => reg.update().catch(() => {})).catch(() => {});
    });
  }
}

/* منع الزوم: إيماءة السفاري (pinch) والقائمة السريعة */
['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
  document.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false });
});
document.addEventListener('touchmove', function (e) {
  if (e.touches && e.touches.length > 1) e.preventDefault();
}, { passive: false });

document.addEventListener('DOMContentLoaded', ready);
