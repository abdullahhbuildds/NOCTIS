/* ════════════════════════════════════════════════════════════
   NOCTIS — Wear the Night
   Vanilla JS · optimised scroll engine, catalogue, cart,
   quick view, promo codes, countdown & passcode-locked Studio
   ════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  /* ───────────── 0. Helpers ───────────── */
  const html = document.documentElement;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const pad2 = (n) => String(n).padStart(2, '0');
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const debounce = (fn, wait = 120) => {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
  };
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
  const numWord = (n) => ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][n] || String(n);

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
  let reduce = mqReduce.matches;

  /* ───────────── 1. Catalogue data, storage & defaults ───────────── */
  const CATALOG_KEY = 'noctis-catalog-v1';
  const CART_KEY = 'noctis-cart-v1';
  const PROMO_KEY = 'noctis-promo-v1';
  const AUTH_KEY = 'noctis-studio-auth-v1';
  const SESSION_KEY = 'noctis-studio-session';
  const MAX_QTY = 10;
  const DEFAULT_PASS = 'noctis-studio';
  const DEFAULT_PASS_HASH = '12604d6157e70e382f8326fc12b1ac1aefcb0f0f4a49514b699013d680fdf90d';

  const PLACEHOLDER_IMG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 875"><rect width="700" height="875" fill="#18181c"/>' +
    '<rect x="28" y="28" width="644" height="819" rx="10" fill="none" stroke="#2c2c33" stroke-dasharray="10 12"/>' +
    '<text x="50%" y="47%" fill="#d8ff3e" font-family="Arial Black,Arial,sans-serif" font-size="58" font-weight="900" text-anchor="middle" letter-spacing="4">NOCTIS</text>' +
    '<text x="50%" y="53%" fill="#a3a096" font-family="Arial,sans-serif" font-size="20" letter-spacing="5" text-anchor="middle">AWAITING PHOTO</text></svg>'
  );

  function slugify(str) {
    return String(str || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'piece';
  }

  function normalizeImg(value, fallback) {
    const s = String(value || '').trim();
    if (!s) return fallback || '';
    if (/^https?:\/\/\S+$/i.test(s)) return s;
    if (/^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml)[;,]/i.test(s)) return s;
    return fallback || '';
  }

  function deriveThumb(url) {
    if (!url) return PLACEHOLDER_IMG;
    if (url.indexOf('images.unsplash.com') !== -1) {
      return url
        .replace(/([?&])w=700\b/, '$1w=160')
        .replace(/([?&])h=875\b/, '$1h=200')
        .replace(/([?&])q=78\b/, '$1q=70');
    }
    return url;
  }

  const DEFAULT_SETTINGS = {
    announcement: 'Drop 04 — After Hours is live',
    freeShip: 150,
    promoCode: 'NIGHT10',
    promoPercent: 10,
    featuredId: 'bomber',
    dropEndsAt: '2027-01-15T23:59'
  };

  function readDefaultCatalog() {
    const el = document.getElementById('catalog-data');
    if (!el) return { settings: DEFAULT_SETTINGS, products: [] };
    try {
      const parsed = JSON.parse(el.textContent);
      return { settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {}), products: Array.isArray(parsed.products) ? parsed.products : [] };
    } catch (error) {
      return { settings: DEFAULT_SETTINGS, products: [] };
    }
  }

  function normalizeProduct(raw, index, seen) {
    if (!raw || typeof raw !== 'object') return null;
    let id = String(raw.id || '').trim();
    if (!/^[a-z0-9][a-z0-9-]{0,47}$/i.test(id)) id = slugify(raw.name || ('piece-' + (index + 1)));
    const base = slugify(id);
    let unique = base;
    let n = 2;
    while (seen.has(unique)) unique = base + '-' + (n++);
    id = unique;
    seen.add(id);

    const name = String(raw.name || 'Untitled piece').trim().replace(/\s+/g, ' ').slice(0, 60) || 'Untitled piece';
    const price = clamp(Math.round(Number(raw.price) || 0), 0, 100000);
    let compareAt = clamp(Math.round(Number(raw.compareAt) || 0), 0, 100000);
    if (compareAt <= price) compareAt = 0;

    let sizes = Array.isArray(raw.sizes) ? raw.sizes.map((s) => String(s).trim()).filter(Boolean) : [];
    sizes = Array.from(new Set(sizes.map((s) => s.slice(0, 12)))).slice(0, 14);
    if (!sizes.length) sizes = ['One size'];

    const img = normalizeImg(raw.img, PLACEHOLDER_IMG);
    const thumb = normalizeImg(raw.thumb, '') || deriveThumb(img);

    return {
      id: id,
      name: name,
      price: price,
      compareAt: compareAt,
      cat: String(raw.cat || 'Limited edition').trim().replace(/\s+/g, ' ').slice(0, 64) || 'Limited edition',
      tag: String(raw.tag || '').trim().slice(0, 18),
      hot: !!raw.hot,
      sizes: sizes,
      color: String(raw.color || 'Black').trim().slice(0, 48) || 'Black',
      desc: String(raw.desc || '').trim().slice(0, 900) || (name + ' — part of the NOCTIS drop.'),
      alt: String(raw.alt || '').trim().slice(0, 220) || (name + ' — NOCTIS product photo'),
      img: img,
      thumb: thumb,
      visible: raw.visible !== false
    };
  }

  function normalizeCatalog(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const s = src.settings && typeof src.settings === 'object' ? src.settings : {};
    const settings = {
      announcement: String(s.announcement || DEFAULT_SETTINGS.announcement).trim().replace(/\s+/g, ' ').slice(0, 90) || DEFAULT_SETTINGS.announcement,
      freeShip: clamp(Math.round(Number(s.freeShip == null ? DEFAULT_SETTINGS.freeShip : s.freeShip) || 0), 0, 100000),
      promoCode: String(s.promoCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24),
      promoPercent: clamp(Math.round(Number(s.promoPercent == null ? DEFAULT_SETTINGS.promoPercent : s.promoPercent) || 0), 0, 90),
      featuredId: String(s.featuredId || ''),
      dropEndsAt: String(s.dropEndsAt || '')
    };
    const seen = new Set();
    const products = (Array.isArray(src.products) ? src.products : [])
      .map((p, i) => normalizeProduct(p, i, seen))
      .filter(Boolean);
    if (!products.some((p) => p.id === settings.featuredId)) {
      const pick = products.find((p) => p.visible) || products[0];
      settings.featuredId = pick ? pick.id : '';
    }
    return { settings: settings, products: products };
  }

  const DEFAULT_CATALOG = normalizeCatalog(readDefaultCatalog());
  let catalog = normalizeCatalog(readDefaultCatalog());
  let productMap = new Map();

  function loadStoredCatalog() {
    try {
      const raw = localStorage.getItem(CATALOG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.products)) return normalizeCatalog(parsed);
      }
    } catch (error) { /* fall back to defaults */ }
    return normalizeCatalog(readDefaultCatalog());
  }
  catalog = loadStoredCatalog();

  function reindex() {
    productMap = new Map(catalog.products.map((p) => [p.id, p]));
  }
  reindex();

  const getProduct = (id) => productMap.get(id) || null;
  const visibleProducts = (cat) => (cat || catalog).products.filter((p) => p.visible);

  function persistCatalog(draft) {
    try {
      localStorage.setItem(CATALOG_KEY, JSON.stringify(draft || catalog));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: 'Browser storage is full or unavailable. Try a smaller image or export a backup first.' };
    }
  }

  function ensureFeatured(cat) {
    const c = cat || catalog;
    const s = c.settings;
    const cur = c.products.find((p) => p.id === s.featuredId);
    if (cur && cur.visible) return;
    const pick = c.products.find((p) => p.visible);
    s.featuredId = pick ? pick.id : '';
  }

  function newId(base, products) {
    const list = products || catalog.products;
    const root = slugify(base || 'piece');
    if (!list.some((p) => p.id === root)) return root;
    let i = 2;
    while (list.some((p) => p.id === root + '-' + i)) i++;
    return root + '-' + i;
  }

  /* ───────────── 1b. Studio passcode helpers ───────────── */
  function fnv1a(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  async function sha256Hex(text) {
    try {
      if (window.crypto && window.crypto.subtle) {
        const data = new TextEncoder().encode(text);
        const buf = await window.crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (error) { /* fall through to fallback digest */ }
    return null;
  }

  function readAuth() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (!raw) return null;
      const rec = JSON.parse(raw);
      if (rec && typeof rec === 'object' && (typeof rec.hash === 'string' || typeof rec.fallback === 'string')) return rec;
    } catch (error) { /* ignore */ }
    return null;
  }

  async function verifyPasscode(input) {
    const code = String(input);
    const hex = await sha256Hex(code);
    const rec = readAuth();
    if (rec) {
      if (hex && typeof rec.hash === 'string' && rec.hash) return hex === rec.hash;
      return typeof rec.fallback === 'string' && rec.fallback === fnv1a(code);
    }
    if (hex) return hex === DEFAULT_PASS_HASH;
    return code === DEFAULT_PASS;
  }

  async function makeAuthRecord(code) {
    const hex = await sha256Hex(code);
    return { hash: hex || '', fallback: fnv1a(code) };
  }

  /* ───────────── 2. DOM references ───────────── */
  const preloader = $('#preloader');
  const prePct = $('#preloaderPct');
  const preBar = $('#preloaderBar');

  const header = $('#siteHeader');
  const scrollBar = $('#scrollBar');
  const navLinks = $$('.nav-links a[data-nav]');
  const hero = $('#top');
  const heroCopy = $('.hero-copy');
  const heroCopyBottom = $('.hero-copy-bottom');
  const heroGlow = $('#heroGlow');
  const heroVisual = $('#heroVisualScroll');
  const heroTilt = $('#heroTilt');
  const heroLines = $$('.hero-line');
  const heroTag = $('#heroTag');
  const heroTagImg = $('#heroTagImg');
  const heroTagName = $('#heroTagName');
  const heroTagPrice = $('#heroTagPrice');
  const heroCountdown = $('#heroCountdown');
  const heroPieces = $('#heroPieces');
  const announceText = $('#announceText');
  const announceShip = $('#announceShip');
  const footerLiveText = $('#footerLiveText');

  const drop = $('#drop');
  const dropPin = $('#dropPin');
  const dropViewport = $('#dropViewport');
  const dropTrack = $('#dropTrack');
  const dropBar = $('#dropBar');
  const dropCount = $('#dropCount');
  const dropTotal = $('#dropTotal');
  const dropSub = $('#dropSub');
  const bigMarquee = $('.big-marquee');
  const bigTrack = $('#bigTrack');
  const wordsEl = $('[data-words]');
  let wordEls = [];

  const parallaxItems = $$('[data-parallax]').map((el) => ({
    el: el,
    speed: parseFloat(el.dataset.parallax) || 0,
    max: parseFloat(el.dataset.parallaxMax) || 130,
    center: 0,
    half: 0,
    off: NaN,
    active: false
  }));

  const toast = $('#toast');
  const quickShell = $('#quickShell');
  const quickDialog = $('#quickDialog');
  const quickBackdrop = $('#quickBackdrop');
  const quickClose = $('#quickClose');
  const quickBody = $('#quickBody');

  const cartShell = $('#cartShell');
  const cartPanel = $('#cartPanel');
  const cartBackdrop = $('#cartBackdrop');
  const cartClose = $('#cartClose');
  const cartItems = $('#cartItems');
  const cartEmpty = $('#cartEmpty');
  const cartFoot = $('#cartFoot');
  const bagBtn = $('#bagBtn');
  const bagCount = $('#bagCount');
  const cartCountLabel = $('#cartCountLabel');
  const cartSubtotal = $('#cartSubtotal');
  const shipMsg = $('#shipMsg');
  const shipBar = $('#shipBar');
  const checkoutBtn = $('#checkoutBtn');
  const checkoutLabel = $('#checkoutLabel');
  const cartContinue = $('#cartContinue');
  const cartShopBtn = $('#cartShopBtn');
  const promoForm = $('#promoForm');
  const promoInput = $('#promoInput');
  const promoMsg = $('#promoMsg');
  const cartDiscountRow = $('#cartDiscountRow');
  const promoCodeLabel = $('#promoCodeLabel');
  const promoRemove = $('#promoRemove');
  const cartDiscount = $('#cartDiscount');

  const mobileMenu = $('#mobileMenu');
  const menuBtn = $('#menuBtn');
  const menuClose = $('#menuClose');
  const newsForm = $('#newsForm');
  const newsEmail = $('#newsEmail');
  const newsField = $('#newsField');
  const newsMsg = $('#newsMsg');
  const newsBtn = $('#newsBtn');
  const newsBtnLabel = $('#newsBtnLabel');
  const toTop = $('#toTop');
  const yearEl = $('#year');

  const adminOpenBtn = $('#adminOpen');
  const adminShell = $('#adminShell');
  const adminBackdrop = $('#adminBackdrop');
  const adminPanel = $('#adminPanel');

  let cartReturnFocus = null;
  let quickReturnFocus = null;
  let menuReturnFocus = null;

  /* ───────────── 3. State ───────────── */
  let cart = [];
  let appliedPromo = '';
  let toastTimer = 0;
  let quickState = { id: null, size: null, qty: 1 };

  let adminOpen = false;
  let adminAuthed = false;
  let adminTab = 'products';
  let adminSelectedId = catalog.products[0] ? catalog.products[0].id : null;
  let adminReturnFocus = null;
  let adminLoginBusy = false;
  let pendingImage = null;
  let deleteArmedId = null;
  let deleteArmTimer = 0;
  let resetArmed = false;
  let resetArmTimer = 0;
  let adminScroll = { list: 0, editor: 0, pane: 0 };
  function blankFlash() {
    return { editor: '', editorErr: false, settings: '', settingsErr: false, data: '', dataErr: false, pass: '', passErr: false };
  }
  let flash = blankFlash();

  const metrics = {
    measured: false, vh: 0, docMax: 0,
    heroH: 0, heroMax: 0, heroLeft: 0, heroWidth: 0, heroHeight: 0, heroDocCenterY: 0,
    dropTop: 0, dropMaxX: 0, dropN: 0,
    bigTop: 0, bigH: 0, bigMaxX: 0,
    wordsTop: 0, wordsH: 0,
    lastDropP: -1, lastDropIdx: -1, lastBigRaw: -1, lastWordsT: -1
  };

  /* ───────────── 4. Cart & promo persistence ───────────── */
  const cartKey = (item) => item.id + '__' + item.size;

  function loadCart() {
    cart = [];
    try {
      const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      if (Array.isArray(raw)) {
        raw.forEach((entry) => {
          if (!entry) return;
          const product = getProduct(entry.id);
          if (!product) return;
          const size = product.sizes.includes(entry.size) ? entry.size : product.sizes[0];
          const qty = clamp(Math.round(Number(entry.qty)) || 1, 1, MAX_QTY);
          const existing = cart.find((item) => item.id === entry.id && item.size === size);
          if (existing) existing.qty = clamp(existing.qty + qty, 1, MAX_QTY);
          else cart.push({ id: entry.id, size: size, qty: qty });
        });
      }
    } catch (error) { cart = []; }
  }

  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (error) { /* storage may be unavailable */ }
  }

  function promoIsValid(code) {
    const s = catalog.settings;
    return !!(code && s.promoCode && s.promoPercent > 0 && String(code).toUpperCase() === s.promoCode.toUpperCase());
  }

  function loadPromo() {
    appliedPromo = '';
    try {
      const raw = localStorage.getItem(PROMO_KEY) || '';
      if (promoIsValid(raw)) appliedPromo = raw.toUpperCase();
    } catch (error) { /* ignore */ }
  }

  function savePromo() {
    try {
      if (appliedPromo) localStorage.setItem(PROMO_KEY, appliedPromo);
      else localStorage.removeItem(PROMO_KEY);
    } catch (error) { /* ignore */ }
  }

  function reconcileCart() {
    let changed = false;
    const next = [];
    cart.forEach((item) => {
      const product = getProduct(item.id);
      if (!product) { changed = true; return; }
      let size = item.size;
      if (!product.sizes.includes(size)) { size = product.sizes[0]; changed = true; }
      let qty = clamp(Math.round(Number(item.qty)) || 1, 1, MAX_QTY);
      if (qty !== item.qty) changed = true;
      const existing = next.find((x) => x.id === item.id && x.size === size);
      if (existing) { existing.qty = clamp(existing.qty + qty, 1, MAX_QTY); changed = true; }
      else next.push({ id: item.id, size: size, qty: qty });
    });
    cart = next;
    if (appliedPromo && !promoIsValid(appliedPromo)) { appliedPromo = ''; savePromo(); changed = true; }
    if (changed) saveCart();
  }

  loadCart();
  loadPromo();

  /* ───────────── 5. Preloader (fast fail-safe curtain) ───────────── */
  let preDone = false;
  function finishPreloader() {
    if (preDone) return;
    preDone = true;
    if (preloader) {
      preloader.classList.add('done');
      setTimeout(() => { if (preloader && preloader.parentNode) preloader.remove(); }, 900);
    }
    html.classList.add('is-loaded');
    html.classList.remove('is-loading');
    scheduleMeasure();
  }

  if (preloader) {
    if (reduce) {
      if (preloader.parentNode) preloader.remove();
      html.classList.add('is-loaded');
    } else {
      html.classList.add('is-loading');
      const start = performance.now();
      const duration = 900;
      const easeOut = (t) => 1 - Math.pow(1 - t, 3);
      const tick = (now) => {
        const t = clamp((now - start) / duration, 0, 1);
        const v = easeOut(t);
        if (prePct) prePct.textContent = pad2(Math.round(v * 100));
        if (preBar) preBar.style.transform = 'scaleX(' + v.toFixed(4) + ')';
        if (t < 1) requestAnimationFrame(tick);
        else setTimeout(finishPreloader, 110);
      };
      requestAnimationFrame(tick);
      setTimeout(finishPreloader, 2400);
    }
  } else {
    html.classList.add('is-loaded');
  }

  /* ───────────── 6. Marquees, word highlight, reveal & counters ───────────── */
  function initMarquees() {
    if (reduce) return;
    $$('.marquee-track').forEach((track) => {
      const group = track.querySelector('.marquee-group');
      if (!group || track.children.length > 1) return;
      const copy = group.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      track.appendChild(copy);
    });
  }
  initMarquees();

  if (wordsEl) {
    const words = wordsEl.textContent.trim().split(/\s+/);
    wordsEl.textContent = '';
    words.forEach((word, i) => {
      const span = document.createElement('span');
      span.className = 'w';
      span.textContent = word;
      wordsEl.appendChild(span);
      if (i < words.length - 1) wordsEl.appendChild(document.createTextNode(' '));
    });
    wordEls = $$('.w', wordsEl);
    if (reduce) wordEls.forEach((w) => { w.style.opacity = '1'; });
  }

  const revealEls = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduce) {
    const revealIO = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });
    revealEls.forEach((el) => revealIO.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  const counterEls = $$('[data-count]');
  function formatCount(el, value) {
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const suffix = el.dataset.suffix || '';
    const fixed = value.toFixed(decimals);
    const parts = fixed.split('.');
    const grouped = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (parts[1] ? grouped + '.' + parts[1] : grouped) + suffix;
  }
  function runCounter(el) {
    const target = parseFloat(el.dataset.count);
    if (!Number.isFinite(target)) return;
    const duration = 1700;
    const start = performance.now();
    const tick = (now) => {
      const t = clamp((now - start) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = formatCount(el, target * eased);
      if (t < 1) requestAnimationFrame(tick);
      else el.textContent = formatCount(el, target);
    };
    requestAnimationFrame(tick);
  }
  if (counterEls.length && !reduce && 'IntersectionObserver' in window) {
    counterEls.forEach((el) => { el.textContent = formatCount(el, 0); });
    const counterIO = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          runCounter(entry.target);
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    counterEls.forEach((el) => counterIO.observe(el));
  }

  function initPauseObservers() {
    if (!('IntersectionObserver' in window)) return;
    const targets = $$('.hero, .ticker-stack, .reviews-marquee, .site-footer');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle('anim-paused', !entry.isIntersecting);
      });
    }, { rootMargin: '90px 0px' });
    targets.forEach((el) => io.observe(el));
  }

  /* ───────────── 7. Scroll engine — one rAF, cached metrics, zero layout reads per frame ───────────── */
  let measureRaf = 0;
  let ticking = false;
  let lastHeaderScrolled = null;

  function scheduleMeasure() {
    if (measureRaf) return;
    measureRaf = requestAnimationFrame(() => { measureRaf = 0; measure(); });
  }

  function measure() {
    const vh = window.innerHeight || 1;
    metrics.vh = vh;
    const y = window.scrollY || 0;

    if (reduce) {
      if (drop) drop.style.height = '';
      metrics.docMax = Math.max(0, document.documentElement.scrollHeight - vh);
      metrics.measured = true;
      updateScroll(true);
      return;
    }

    // Batch 1 — writes that affect layout measurement
    if (drop && dropTrack) {
      dropTrack.style.transform = 'translate3d(0, 0, 0)';
      if (!drop.style.height) drop.style.height = '';
    }
    parallaxItems.forEach((p) => { p.el.style.transform = 'none'; p.off = NaN; p.active = false; });

    // Batch 2 — reads (single layout pass)
    if (drop && dropPin && dropViewport && dropTrack) {
      const pinH = dropPin.offsetHeight || vh;
      const trackW = dropTrack.scrollWidth;
      const viewW = dropViewport.clientWidth || window.innerWidth;
      metrics.dropMaxX = Math.max(0, trackW - viewW);
      drop.style.height = Math.round(pinH + metrics.dropMaxX) + 'px';
    } else {
      metrics.dropMaxX = 0;
    }

    metrics.docMax = Math.max(0, document.documentElement.scrollHeight - vh);

    if (hero) {
      const r = hero.getBoundingClientRect();
      metrics.heroH = r.height || vh;
      metrics.heroHeight = r.height || vh;
      metrics.heroWidth = r.width;
      metrics.heroLeft = r.left;
      metrics.heroDocCenterY = r.top + y + r.height / 2;
      metrics.heroMax = Math.max(metrics.heroH * 1.3, vh * 1.35);
    }
    if (drop) {
      const rd = drop.getBoundingClientRect();
      metrics.dropTop = rd.top + y;
      metrics.dropN = visibleProducts().length;
    }
    if (bigMarquee && bigTrack) {
      bigTrack.style.transform = 'translate3d(0, 0, 0)';
      const rb = bigMarquee.getBoundingClientRect();
      metrics.bigTop = rb.top + y;
      metrics.bigH = rb.height;
      metrics.bigMaxX = Math.max(0, bigTrack.scrollWidth - window.innerWidth + 80);
    }
    if (wordsEl) {
      const rw = wordsEl.getBoundingClientRect();
      metrics.wordsTop = rw.top + y;
      metrics.wordsH = rw.height;
    }
    parallaxItems.forEach((p) => {
      if (!p.speed) return;
      const r = p.el.getBoundingClientRect();
      p.center = r.top + y + r.height / 2;
      p.half = r.height / 2;
    });

    metrics.lastDropP = -1;
    metrics.lastDropIdx = -1;
    metrics.lastBigRaw = -1;
    metrics.lastWordsT = -1;
    metrics.measured = true;

    updateScroll(true);
  }

  function setActiveNav(id) {
    navLinks.forEach((a) => {
      const on = a.dataset.nav === id;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }

  function updateScroll(force) {
    ticking = false;
    if (!metrics.measured) return;
    const y = window.scrollY || window.pageYOffset || 0;
    const vh = metrics.vh || window.innerHeight || 1;

    // Header tint
    const scrolled = y > 24;
    if (header && scrolled !== lastHeaderScrolled) {
      lastHeaderScrolled = scrolled;
      header.classList.toggle('is-scrolled', scrolled);
    }

    // Top progress bar
    if (scrollBar) {
      const max = metrics.docMax;
      scrollBar.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max, 0, 1).toFixed(4) : '0') + ')';
    }

    // Nav highlight resets while in the hero
    if (hero && y < metrics.heroH * 0.55) {
      if (navLinks.some((a) => a.classList.contains('is-active'))) setActiveNav('');
    }

    if (reduce) return;

    // Hero parallax (capped at heroMax so offscreen frames are skipped)
    if (hero && (force || y <= metrics.heroMax + 2)) {
      const cy = Math.min(y, metrics.heroMax);
      const p = clamp(cy / metrics.heroH, 0, 1.3);
      const py = Math.min(cy, vh * 1.35);
      const speeds = [-0.1, 0.075, -0.16];
      for (let i = 0; i < heroLines.length; i++) {
        heroLines[i].style.transform = 'translate3d(0, ' + (py * (speeds[i] || 0)).toFixed(2) + 'px, 0)';
      }
      if (heroVisual) heroVisual.style.transform = 'translate3d(0, ' + (py * 0.14).toFixed(2) + 'px, 0) scale(' + (1 - clamp(p, 0, 1) * 0.03).toFixed(4) + ')';
      if (heroCopyBottom) {
        heroCopyBottom.style.transform = 'translate3d(0, ' + (py * 0.07).toFixed(2) + 'px, 0)';
        heroCopyBottom.style.opacity = clamp(1 - p * 1.55, 0, 1).toFixed(3);
      }
      if (heroCopy) heroCopy.style.opacity = clamp(1 - Math.max(0, p - 0.72) * 2.4, 0.15, 1).toFixed(3);
      if (heroGlow) heroGlow.style.transform = 'translate3d(0, ' + (py * 0.26).toFixed(2) + 'px, 0)';
    }

    // Parallax layers — only while visible; writes only when value moved
    if (parallaxItems.length) {
      const scale = vh < 760 ? 0.55 : 1;
      for (let i = 0; i < parallaxItems.length; i++) {
        const it = parallaxItems[i];
        if (!it.speed || (!it.max && !it.half && !it.center)) continue;
        const top = it.center - it.half - y;
        const bottom = it.center + it.half - y;
        const visible = bottom > -it.max - 80 && top < vh + it.max + 80;
        if (visible) {
          const off = clamp((it.center - y - vh / 2) * it.speed * scale, -it.max, it.max);
          if (!it.active || Number.isNaN(it.off) || Math.abs(off - it.off) > 0.08) {
            it.off = off;
            it.active = true;
            it.el.style.transform = 'translate3d(0, ' + off.toFixed(2) + 'px, 0)';
          }
        } else if (it.active) {
          it.active = false;
          it.off = NaN;
          it.el.style.transform = '';
        }
      }
    }

    // Pinned horizontal rail
    if (drop && dropTrack && metrics.dropMaxX > 0) {
      let p;
      if (y <= metrics.dropTop) p = 0;
      else if (y >= metrics.dropTop + metrics.dropMaxX) p = 1;
      else p = clamp((y - metrics.dropTop) / metrics.dropMaxX, 0, 1);
      if (p !== metrics.lastDropP) {
        metrics.lastDropP = p;
        dropTrack.style.transform = 'translate3d(' + (-p * metrics.dropMaxX).toFixed(2) + 'px, 0, 0)';
        if (dropBar) dropBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        const total = metrics.dropN;
        const idx = clamp(Math.ceil(p * total - 0.0001), 0, total);
        if (idx !== metrics.lastDropIdx) {
          metrics.lastDropIdx = idx;
          if (dropCount) dropCount.textContent = pad2(idx);
        }
      }
    }

    // Manifesto word-by-word highlight
    if (wordsEl && wordEls.length && metrics.wordsH > 0) {
      const start = vh * 0.84;
      const end = vh * 0.3;
      const top = metrics.wordsTop - y;
      const t = clamp((start - top) / Math.max(1, metrics.wordsH + (start - end)), 0, 1);
      if (t !== metrics.lastWordsT) {
        metrics.lastWordsT = t;
        const n = wordEls.length;
        const spread = 5;
        for (let i = 0; i < n; i++) {
          const local = clamp((t * (n + spread) - i) / spread, 0, 1);
          wordEls[i].style.opacity = (0.16 + 0.84 * local).toFixed(3);
        }
      }
    }

    // Big outline marquee
    if (bigMarquee && bigTrack && metrics.bigMaxX > 0) {
      const raw = clamp((vh - (metrics.bigTop - y)) / Math.max(1, vh + metrics.bigH), 0, 1);
      if (raw !== metrics.lastBigRaw) {
        metrics.lastBigRaw = raw;
        bigTrack.style.transform = 'translate3d(' + (-raw * metrics.bigMaxX).toFixed(2) + 'px, 0, 0)';
      }
    }
  }

  function requestScrollUpdate() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => updateScroll(false));
  }

  function onMotionChange(e) {
    reduce = e.matches;
    if (reduce) {
      parallaxItems.forEach((it) => { it.el.style.transform = ''; it.active = false; it.off = NaN; });
      [heroCopy, heroCopyBottom, heroVisual, heroGlow].forEach((el) => {
        if (el) { el.style.removeProperty('transform'); el.style.removeProperty('opacity'); }
      });
      if (bigTrack) bigTrack.style.transform = '';
      if (dropTrack) dropTrack.style.transform = '';
      wordEls.forEach((w) => { w.style.opacity = '1'; });
      revealEls.forEach((el) => el.classList.add('in'));
      $$('.anim-paused').forEach((el) => el.classList.remove('anim-paused'));
    } else {
      initMarquees();
    }
    scheduleMeasure();
  }

  /* ───────────── 8. Hero pointer tilt (no layout reads in the loop) ───────────── */
  let tiltTargetX = 0, tiltTargetY = 0, tiltX = 0, tiltY = 0, tiltRaf = 0;
  let tiltPointerX = 0, tiltPointerY = 0;

  function tiltTick() {
    tiltX = lerp(tiltX, tiltTargetX, 0.09);
    tiltY = lerp(tiltY, tiltTargetY, 0.09);
    if (heroTilt) {
      heroTilt.style.setProperty('--mx', tiltX.toFixed(4));
      heroTilt.style.setProperty('--my', tiltY.toFixed(4));
    }
    if (Math.abs(tiltX - tiltTargetX) > 0.001 || Math.abs(tiltY - tiltTargetY) > 0.001) {
      tiltRaf = requestAnimationFrame(tiltTick);
    } else {
      tiltX = tiltTargetX;
      tiltY = tiltTargetY;
      tiltRaf = 0;
    }
  }

  function initHeroTilt() {
    if (!hero || !heroTilt || reduce || !mqFine.matches) return;
    hero.addEventListener('pointermove', (e) => {
      if (!metrics.heroWidth) return;
      tiltPointerX = e.clientX;
      tiltPointerY = e.clientY;
      const cx = metrics.heroLeft + metrics.heroWidth / 2;
      const cy = metrics.heroDocCenterY - (window.scrollY || 0);
      tiltTargetX = clamp((tiltPointerX - cx) / (metrics.heroWidth / 2), -1, 1);
      tiltTargetY = clamp((tiltPointerY - cy) / (Math.max(1, metrics.heroHeight) / 2), -1, 1);
      if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltTick);
    }, { passive: true });
    hero.addEventListener('pointerleave', () => {
      tiltTargetX = 0;
      tiltTargetY = 0;
      if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltTick);
    });
  }

  /* ───────────── 9. Scroll spy for nav links ───────────── */
  if ('IntersectionObserver' in window) {
    const spyIds = ['drop', 'manifesto', 'lookbook', 'reviews'];
    const spySections = spyIds.map((id) => document.getElementById(id)).filter(Boolean);
    const spyIO = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActiveNav(entry.target.id);
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    spySections.forEach((sec) => spyIO.observe(sec));
  }

  /* ───────────── 10. Toast ───────────── */
  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3800);
  }

  /* ───────────── 11. Cart & promo ───────────── */
  function cartTotals() {
    let count = 0;
    let subtotal = 0;
    cart.forEach((item) => {
      const p = getProduct(item.id);
      if (!p) return;
      count += item.qty;
      subtotal += p.price * item.qty;
    });
    const pct = catalog.settings.promoPercent;
    let discount = 0;
    if (appliedPromo && promoIsValid(appliedPromo) && pct > 0) discount = Math.round((subtotal * pct) / 100);
    const total = Math.max(0, subtotal - discount);
    return { count: count, subtotal: subtotal, discount: discount, total: total };
  }

  function bumpBag() {
    if (!bagCount) return;
    bagCount.classList.remove('bump');
    void bagCount.offsetWidth;
    bagCount.classList.add('bump');
  }

  function setPromoMsg(text, isError) {
    if (!promoMsg) return;
    promoMsg.textContent = text || '';
    promoMsg.classList.toggle('is-error', !!isError);
  }

  function renderCart() {
    if (!cartItems) return;
    const s = catalog.settings;
    const totals = cartTotals();
    const isEmpty = cart.length === 0;
    const promoActive = !!(appliedPromo && promoIsValid(appliedPromo) && totals.discount > 0);

    cartItems.innerHTML = cart.map((item) => {
      const product = getProduct(item.id);
      if (!product) return '';
      const key = cartKey(item);
      const name = esc(product.name);
      return `<div class="cart-item" data-key="${esc(key)}">
        <div class="cart-thumb"><img src="${esc(product.thumb || product.img)}" alt="${esc(product.alt)}" width="160" height="200" loading="lazy" decoding="async"></div>
        <div class="cart-item-info">
          <div class="cart-item-top">
            <h3>${name}</h3>
            <button class="cart-remove" type="button" data-action="remove" aria-label="Remove ${name}, size ${esc(item.size)}, from bag"><svg class="ico"><use href="#i-close"/></svg></button>
          </div>
          <p class="cart-item-meta">Size: ${esc(item.size)} · ${esc(product.color)}</p>
          <div class="cart-item-bottom">
            <div class="qty" role="group" aria-label="Quantity for ${name}">
              <button type="button" data-action="dec" aria-label="Decrease quantity of ${name}"><svg class="ico"><use href="#i-minus"/></svg></button>
              <span>${item.qty}</span>
              <button type="button" data-action="inc" aria-label="Increase quantity of ${name}"><svg class="ico"><use href="#i-plus"/></svg></button>
            </div>
            <strong>${money.format(product.price * item.qty)}</strong>
          </div>
        </div>
      </div>`;
    }).join('');

    if (cartEmpty) cartEmpty.hidden = !isEmpty;
    cartItems.hidden = isEmpty;
    if (cartFoot) cartFoot.hidden = isEmpty;

    if (bagCount) bagCount.textContent = String(totals.count);
    if (bagBtn) bagBtn.setAttribute('aria-label', 'Open bag, ' + totals.count + (totals.count === 1 ? ' item' : ' items'));
    if (cartCountLabel) cartCountLabel.textContent = '(' + totals.count + ')';
    if (cartSubtotal) cartSubtotal.textContent = money.format(totals.subtotal);
    if (checkoutLabel) checkoutLabel.textContent = promoActive ? 'Checkout · ' + money.format(totals.total) : 'Checkout';

    if (cartDiscountRow) cartDiscountRow.hidden = !promoActive;
    if (promoCodeLabel) promoCodeLabel.textContent = promoActive ? appliedPromo : '';
    if (cartDiscount) cartDiscount.textContent = promoActive ? '−' + money.format(totals.discount) : '−$0';

    const threshold = s.freeShip;
    if (shipMsg) {
      if (threshold <= 0) shipMsg.innerHTML = 'Free shipping on every order.';
      else if (isEmpty) shipMsg.innerHTML = 'Free shipping on orders over <strong>' + money.format(threshold) + '</strong>.';
      else {
        const remaining = Math.max(0, threshold - totals.total);
        if (remaining > 0) shipMsg.innerHTML = 'You\'re <strong>' + money.format(remaining) + '</strong> away from free shipping.';
        else shipMsg.innerHTML = 'You\'ve unlocked <strong>free shipping</strong>. Nice one.';
      }
    }
    if (shipBar) {
      const ratio = threshold > 0 ? clamp(totals.total / threshold, 0, 1) : 1;
      shipBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }
  }

  function addToCart(id, size, qty) {
    const product = getProduct(id);
    if (!product) return;
    const safeSize = product.sizes.includes(size) ? size : product.sizes[0];
    const add = clamp(Math.round(Number(qty)) || 1, 1, MAX_QTY);
    const existing = cart.find((item) => item.id === id && item.size === safeSize);
    if (existing) existing.qty = clamp(existing.qty + add, 1, MAX_QTY);
    else cart.push({ id: id, size: safeSize, qty: add });
    saveCart();
    renderCart();
    bumpBag();
  }

  function syncLock() {
    const locked =
      (cartShell && cartShell.classList.contains('open')) ||
      (quickShell && quickShell.classList.contains('open')) ||
      (adminShell && adminShell.classList.contains('open')) ||
      (mobileMenu && mobileMenu.classList.contains('open'));
    html.classList.toggle('lock', !!locked);
  }

  function releaseFocus(container) {
    const active = document.activeElement;
    if (active && container && container.contains(active) && typeof active.blur === 'function') active.blur();
  }

  function openCart(returnFocus) {
    if (!cartShell) return;
    if (mobileMenu && mobileMenu.classList.contains('open')) closeMenu(false);
    if (quickShell && quickShell.classList.contains('open')) closeQuick(false);
    cartReturnFocus = returnFocus || cartReturnFocus || document.activeElement;
    if (!appliedPromo) setPromoMsg('', false);
    cartShell.classList.add('open');
    cartShell.setAttribute('aria-hidden', 'false');
    syncLock();
    requestAnimationFrame(() => { if (cartClose) cartClose.focus({ preventScroll: true }); });
  }

  function closeCart(restore) {
    if (restore === undefined) restore = true;
    if (!cartShell || !cartShell.classList.contains('open')) return;
    releaseFocus(cartPanel);
    cartShell.classList.remove('open');
    cartShell.setAttribute('aria-hidden', 'true');
    syncLock();
    if (restore && cartReturnFocus && document.contains(cartReturnFocus) && !cartReturnFocus.closest('.quick-shell')) {
      cartReturnFocus.focus({ preventScroll: true });
    }
    cartReturnFocus = null;
  }

  /* ───────────── 12. Quick view ───────────── */
  function openQuick(id, trigger) {
    const product = getProduct(id);
    if (!product || !quickShell || !quickBody) return;
    if (cartShell && cartShell.classList.contains('open')) closeCart(false);
    if (mobileMenu && mobileMenu.classList.contains('open')) closeMenu(false);

    quickReturnFocus = trigger || document.activeElement;
    const oneSize = product.sizes.length === 1;
    quickState = { id: id, size: oneSize ? product.sizes[0] : null, qty: 1 };

    const safeId = esc(product.id);
    const name = esc(product.name);
    const tag = product.tag ? `<span class="product-tag${product.hot ? ' product-tag--hot' : ''}">${esc(product.tag)}</span>` : '';
    const sale = product.compareAt > product.price;
    const pct = sale ? Math.round(((product.compareAt - product.price) / product.compareAt) * 100) : 0;
    const priceBlock = `<p class="quick-price"><span>${money.format(product.price)}</span>${sale ? `<s>${money.format(product.compareAt)}</s><span class="quick-save">Save ${pct}%</span>` : ''}</p>`;
    const s = catalog.settings;
    const perks = [
      s.freeShip > 0 ? 'Free shipping over ' + money.format(s.freeShip) : 'Free shipping on every order',
      '30-day easy returns',
      '2-year repair promise'
    ];

    quickBody.innerHTML = `<div class="quick-media">
        <img src="${esc(product.img)}" alt="${esc(product.alt)}" width="700" height="875" decoding="async">
        ${tag}
      </div>
      <div class="quick-info">
        <span class="eyebrow"><i class="dot" aria-hidden="true"></i> Drop 04 — After Hours</span>
        <h2 class="quick-name" id="quickTitle">${name}</h2>
        ${priceBlock}
        <p class="quick-desc">${esc(product.desc)}</p>
        <fieldset class="quick-field">
          <legend>Select size <span id="quickSizeHint">${oneSize ? 'One size' : '— pick your fit'}</span></legend>
          <div class="size-row" id="quickSizes" role="group" aria-label="Choose a size">
            ${product.sizes.map((sz) => `<button type="button" class="size-btn${quickState.size === sz ? ' is-selected' : ''}" data-size="${esc(sz)}" aria-pressed="${quickState.size === sz}">${esc(sz)}</button>`).join('')}
          </div>
        </fieldset>
        <div class="quick-buy">
          <div class="qty qty--lg" role="group" aria-label="Quantity">
            <button type="button" data-qty="-1" aria-label="Decrease quantity"><svg class="ico"><use href="#i-minus"/></svg></button>
            <span id="quickQty">1</span>
            <button type="button" data-qty="1" aria-label="Increase quantity"><svg class="ico"><use href="#i-plus"/></svg></button>
          </div>
          <button type="button" class="btn btn--accent quick-add" id="quickAdd" data-quick-add="${safeId}"><span id="quickAddLabel">Add to bag — ${money.format(product.price)}</span><svg class="ico"><use href="#i-arrow"/></svg></button>
        </div>
        <ul class="quick-perks">
          ${perks.map((perk) => `<li>${esc(perk)}</li>`).join('')}
        </ul>
      </div>`;

    quickShell.classList.add('open');
    quickShell.setAttribute('aria-hidden', 'false');
    syncLock();
    requestAnimationFrame(() => { if (quickDialog) quickDialog.focus({ preventScroll: true }); });
  }

  function closeQuick(restore) {
    if (restore === undefined) restore = true;
    if (!quickShell || !quickShell.classList.contains('open')) return;
    releaseFocus(quickDialog);
    quickShell.classList.remove('open');
    quickShell.setAttribute('aria-hidden', 'true');
    syncLock();
    if (restore) {
      if (quickReturnFocus && document.contains(quickReturnFocus) && !quickReturnFocus.closest('.quick-shell')) {
        quickReturnFocus.focus({ preventScroll: true });
      }
      quickReturnFocus = null;
    }
  }

  function handleQuickClick(e) {
    const product = quickState.id ? getProduct(quickState.id) : null;
    if (!product || !quickBody) return;

    const sizeBtn = e.target.closest('[data-size]');
    if (sizeBtn && quickBody.contains(sizeBtn)) {
      quickState.size = sizeBtn.dataset.size;
      $$('.size-btn', quickBody).forEach((btn) => {
        const on = btn.dataset.size === quickState.size;
        btn.classList.toggle('is-selected', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      const hint = $('#quickSizeHint');
      if (hint) {
        hint.classList.remove('is-error');
        hint.textContent = quickState.size === 'One size' ? 'One size' : 'Size ' + quickState.size + ' selected';
      }
      return;
    }

    const qtyBtn = e.target.closest('[data-qty]');
    if (qtyBtn && quickBody.contains(qtyBtn)) {
      quickState.qty = clamp(quickState.qty + Number(qtyBtn.dataset.qty), 1, MAX_QTY);
      const qtyEl = $('#quickQty');
      if (qtyEl) qtyEl.textContent = String(quickState.qty);
      const label = $('#quickAddLabel');
      if (label) label.textContent = 'Add to bag — ' + money.format(product.price * quickState.qty);
      return;
    }

    if (e.target.closest('#quickAdd')) {
      if (!quickState.size) {
        const hint = $('#quickSizeHint');
        if (hint) {
          hint.textContent = 'Please choose a size first';
          hint.classList.add('is-error');
        }
        const firstSize = $('.size-btn', quickBody);
        if (firstSize) firstSize.focus();
        return;
      }
      const origin = quickReturnFocus;
      const pick = { id: quickState.id, size: quickState.size, qty: quickState.qty };
      closeQuick(false);
      addToCart(pick.id, pick.size, pick.qty);
      openCart(origin);
    }
  }

  /* ───────────── 13. Mobile menu ───────────── */
  function openMenu() {
    if (!mobileMenu) return;
    if (cartShell && cartShell.classList.contains('open')) closeCart(false);
    if (quickShell && quickShell.classList.contains('open')) closeQuick(false);
    menuReturnFocus = document.activeElement;
    mobileMenu.classList.add('open');
    mobileMenu.setAttribute('aria-hidden', 'false');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
    syncLock();
    setTimeout(() => { if (menuClose) menuClose.focus({ preventScroll: true }); }, 80);
  }

  function closeMenu(restore) {
    if (restore === undefined) restore = true;
    if (!mobileMenu || !mobileMenu.classList.contains('open')) return;
    releaseFocus(mobileMenu);
    mobileMenu.classList.remove('open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    syncLock();
    if (restore && menuReturnFocus && document.contains(menuReturnFocus)) menuReturnFocus.focus({ preventScroll: true });
    menuReturnFocus = null;
  }

  /* ───────────── 14. Focus trap ───────────── */
  function trapFocus(e, container) {
    if (!container) return;
    const focusables = $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', container)
      .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
    if (!focusables.length) { e.preventDefault(); return; }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (active === container) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    } else if (!container.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  }

  /* ───────────── 15. Storefront rendering (single source of truth = catalog) ───────────── */
  function priceHTML(p) {
    return money.format(p.price) + (p.compareAt > p.price ? ' <s>' + money.format(p.compareAt) + '</s>' : '');
  }

  function savePct(p) {
    return p.compareAt > p.price ? Math.round(((p.compareAt - p.price) / p.compareAt) * 100) : 0;
  }

  function renderStaticText() {
    const s = catalog.settings;
    const items = visibleProducts();
    const n = items.length;
    if (announceText) announceText.textContent = s.announcement;
    if (footerLiveText) footerLiveText.textContent = s.announcement;
    if (announceShip) announceShip.textContent = s.freeShip > 0 ? 'Free worldwide shipping over ' + money.format(s.freeShip) : 'Free worldwide shipping on every order';
    const tickerText = s.freeShip > 0 ? 'Free shipping over ' + money.format(s.freeShip) : 'Free shipping on every order';
    $$('.ticker-ship').forEach((el) => { el.textContent = tickerText; });
    if (heroPieces) heroPieces.textContent = pad2(n);
    if (dropTotal) dropTotal.textContent = pad2(n);
    if (dropSub) {
      dropSub.textContent = n
        ? numWord(n) + ' ' + (n === 1 ? 'piece' : 'pieces') + ', cut in small runs of 120 and never restocked. Keep scrolling — the rail moves with you. Tap any piece for the full story.'
        : 'The rail is being restocked. New pieces drop soon — join the night shift below for first access.';
    }
  }

  function productCardHTML(p, i) {
    const name = esc(p.name);
    const tag = p.tag ? '<span class="product-tag' + (p.hot ? ' product-tag--hot' : '') + '">' + esc(p.tag) + '</span>' : '';
    const label = 'Quick view: ' + name + ', ' + money.format(p.price) + (p.compareAt > p.price ? ' (was ' + money.format(p.compareAt) + ')' : '');
    return `<article class="product-card" data-product="${esc(p.id)}">
      <button class="product-media" type="button" data-quick="${esc(p.id)}" aria-label="${label}">
        <img src="${esc(p.img)}" alt="${esc(p.alt)}" width="700" height="875" decoding="async">
        ${tag}
        <span class="product-index" aria-hidden="true">${pad2(i + 1)}</span>
        <span class="product-quick"><span>Quick view</span><svg class="ico"><use href="#i-plus"/></svg></span>
      </button>
      <div class="product-info">
        <div><h3>${name}</h3><p>${esc(p.cat)}</p></div>
        <span class="price">${priceHTML(p)}</span>
      </div>
    </article>`;
  }

  function renderDrop() {
    if (!dropTrack) return;
    const items = visibleProducts();
    const n = items.length;
    const title = n
      ? numWord(n) + ' ' + (n === 1 ? 'piece' : 'pieces') + '.<br><em>Zero filler.</em>'
      : 'Nothing<br><em>here yet.</em>';
    const copy = n
      ? 'A tight edit for the after-hours. Layer it, strip it back, make it yours — every piece is designed to work with everything else in the drop.'
      : 'The studio is restocking the rail. Check back soon, or join the night shift for first access to the next drop.';
    const intro = `<div class="drop-intro">
        <span class="drop-big" aria-hidden="true">04</span>
        <div class="drop-intro-body">
          <p class="drop-intro-kicker">After Hours</p>
          <h3 class="drop-intro-title">${title}</h3>
          <p class="drop-intro-copy">${copy}</p>
        </div>
        <span class="drop-intro-hint">Keep scrolling <svg class="ico"><use href="#i-arrow"/></svg></span>
      </div>`;
    const cards = items.map(productCardHTML).join('');
    const empty = n ? '' : '<div class="drop-empty"><strong>Restocking soon</strong><p>Every piece in this drop is hidden or removed in the Studio. Publish a piece to bring the rail back to life.</p></div>';
    dropTrack.innerHTML = intro + cards + empty;
    metrics.dropN = n;
    metrics.dropTop = 0;
    metrics.lastDropP = -1;
    metrics.lastDropIdx = -1;
  }

  function renderHeroTag() {
    if (!heroTag) return;
    const s = catalog.settings;
    const wanted = getProduct(s.featuredId);
    const featured = wanted && wanted.visible ? wanted : visibleProducts()[0];
    if (!featured) {
      heroTag.hidden = true;
      return;
    }
    heroTag.hidden = false;
    heroTag.dataset.quick = featured.id;
    heroTag.setAttribute('aria-label', 'Quick view: ' + featured.name + ', ' + money.format(featured.price));
    if (heroTagImg) {
      heroTagImg.src = featured.thumb || featured.img;
      heroTagImg.alt = '';
    }
    if (heroTagName) heroTagName.textContent = featured.name;
    if (heroTagPrice) heroTagPrice.textContent = money.format(featured.price);
  }

  let countdownTimer = 0;
  let countdownTarget = 0;
  let cdCells = null;

  function tickCountdown() {
    const diff = countdownTarget - Date.now();
    if (diff <= 0) {
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = 0; }
      cdCells = null;
      if (heroCountdown) {
        heroCountdown.classList.remove('is-counting');
        heroCountdown.textContent = 'Drop 04 has closed — never restocked';
      }
      return;
    }
    if (!cdCells) return;
    const sec = Math.floor(diff / 1000);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    cdCells.d.textContent = pad2(d);
    cdCells.h.textContent = pad2(h);
    cdCells.m.textContent = pad2(m);
    cdCells.s.textContent = pad2(s);
  }

  function renderCountdown() {
    if (!heroCountdown) return;
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = 0; }
    cdCells = null;
    const raw = catalog.settings.dropEndsAt;
    const target = raw ? new Date(raw).getTime() : NaN;
    if (!raw || !isFinite(target)) {
      heroCountdown.classList.remove('is-counting');
      heroCountdown.textContent = 'New collection · SS/26';
      return;
    }
    countdownTarget = target;
    if (target - Date.now() <= 0) {
      heroCountdown.classList.remove('is-counting');
      heroCountdown.textContent = 'Drop 04 has closed — never restocked';
      return;
    }
    heroCountdown.classList.add('is-counting');
    heroCountdown.innerHTML = '<span class="cd-label">Drop closes in</span><b data-cd="d">00</b><i>d</i><b data-cd="h">00</b><i>h</i><b data-cd="m">00</b><i>m</i><b data-cd="s">00</b><i>s</i>';
    cdCells = {
      d: heroCountdown.querySelector('[data-cd="d"]'),
      h: heroCountdown.querySelector('[data-cd="h"]'),
      m: heroCountdown.querySelector('[data-cd="m"]'),
      s: heroCountdown.querySelector('[data-cd="s"]')
    };
    tickCountdown();
    countdownTimer = setInterval(tickCountdown, 1000);
  }

  function revalidatePromo() {
    if (appliedPromo && !promoIsValid(appliedPromo)) {
      appliedPromo = '';
      savePromo();
      setPromoMsg('Your promo code is no longer available.', true);
    } else if (appliedPromo) {
      setPromoMsg('Code applied — ' + catalog.settings.promoPercent + '% off your bag.', false);
    }
  }

  function applyCatalog() {
    reindex();
    reconcileCart();
    revalidatePromo();
    renderStaticText();
    renderDrop();
    renderHeroTag();
    renderCountdown();
    renderCart();
    if (quickShell && quickShell.classList.contains('open')) closeQuick(false);
    scheduleMeasure();
  }

  /* ───────────── 16. Studio markup builders ───────────── */
  function loginHTML() {
    const customPass = !!readAuth();
    return `<div class="admin-login">
      <button class="icon-btn admin-login-close" id="adminLoginClose" type="button" aria-label="Close studio"><svg class="ico"><use href="#i-close"/></svg></button>
      <span class="admin-lock" aria-hidden="true"><svg class="ico"><use href="#i-lock"/></svg></span>
      <h2 id="adminTitle">Studio <em>access.</em></h2>
      <p>Reserved for NOCTIS staff. Enter the studio passcode to edit products, prices, preview images, merch rules and more.</p>
      <form id="adminLoginForm" novalidate autocomplete="off">
        <div class="field">
          <label for="adminPass">Passcode</label>
          <div class="admin-pass-wrap">
            <input class="admin-input" id="adminPass" type="password" placeholder="Enter studio passcode" autocomplete="current-password" required aria-describedby="adminLoginMsg">
            <button class="admin-pass-toggle" id="adminPassToggle" type="button" aria-label="Show passcode" aria-pressed="false">Show</button>
          </div>
        </div>
        <p class="admin-msg" id="adminLoginMsg" role="status" aria-live="polite"></p>
        <button class="btn btn--accent btn--full" id="adminLoginBtn" type="submit"><span id="adminLoginBtnLabel">Unlock studio</span><svg class="ico"><use href="#i-arrow"/></svg></button>
      </form>
      ${customPass
        ? `<p class="admin-login-hint">A <strong>custom studio passcode</strong> is active on this browser. Enter it to unlock owner mode. Forgot it? Clear this site's local storage to restore the demo code.</p>`
        : `<p class="admin-login-hint">Demo studio code: <code>noctis-studio</code> — change it under <strong>Data &amp; access</strong> once you're in. This is a front-end gate for a static demo; for production-grade staff security, pair it with a real backend.</p>`}
      <span class="admin-login-foot"><svg class="ico" aria-hidden="true"><use href="#i-shield"/></svg> Authorized staff only</span>
    </div>`;
  }

  function appHTML() {
    const tabs = [
      ['products', 'Products', String(catalog.products.length)],
      ['storefront', 'Storefront', ''],
      ['data', 'Data & access', '']
    ];
    const body = adminTab === 'products' ? productsHTML() : adminTab === 'storefront' ? settingsHTML() : dataHTML();
    return `<div class="admin-app">
      <header class="admin-head">
        <span class="admin-brand" id="adminTitle">NOCTIS <em>Studio</em></span>
        <span class="admin-pill">Owner mode</span>
        <nav class="admin-tabs" aria-label="Studio sections">
          ${tabs.map((t) => `<button class="admin-tab${adminTab === t[0] ? ' is-active' : ''}" type="button" data-admin-tab="${t[0]}" ${adminTab === t[0] ? 'aria-current="page"' : ''}>${t[1]}${t[2] ? ' <span aria-hidden="true">' + t[2] + '</span>' : ''}</button>`).join('')}
        </nav>
        <div class="admin-head-actions">
          <button class="btn btn--soft" id="adminLock" type="button" title="Lock the studio (passcode required)"><svg class="ico" aria-hidden="true"><use href="#i-lock"/></svg><span>Lock</span></button>
          <button class="icon-btn" id="adminClose" type="button" aria-label="Close studio"><svg class="ico"><use href="#i-close"/></svg></button>
        </div>
      </header>
      <div class="admin-body" id="adminBody">${body}</div>
    </div>`;
  }

  function productsHTML() {
    const products = catalog.products;
    if (!products.some((p) => p.id === adminSelectedId)) adminSelectedId = products[0] ? products[0].id : null;
    const listHTML = products.length ? products.map((p, i) => {
      const active = p.id === adminSelectedId;
      const compare = p.compareAt > p.price ? ' <s>' + money.format(p.compareAt) + '</s>' : '';
      return `<div class="admin-item${active ? ' is-active' : ''}${p.visible ? '' : ' is-hidden'}" data-id="${esc(p.id)}">
        <button class="admin-item-main" type="button" data-admin-select="${esc(p.id)}" aria-current="${active ? 'true' : 'false'}" aria-label="Edit ${esc(p.name)}">
          <span class="admin-item-thumb"><img src="${esc(p.thumb || p.img)}" alt="" width="160" height="200" loading="lazy" decoding="async"></span>
          <span class="admin-item-copy"><strong>${esc(p.name)}</strong><small>${money.format(p.price)}${compare}${p.visible ? '' : ' <em>Hidden</em>'}</small></span>
        </button>
        <div class="admin-item-moves">
          <button class="admin-move" type="button" data-admin-move="-1" data-id="${esc(p.id)}" aria-label="Move ${esc(p.name)} up" ${i === 0 ? 'disabled' : ''}><svg class="ico"><use href="#i-chev-up"/></svg></button>
          <button class="admin-move" type="button" data-admin-move="1" data-id="${esc(p.id)}" aria-label="Move ${esc(p.name)} down" ${i === products.length - 1 ? 'disabled' : ''}><svg class="ico"><use href="#i-chev-down"/></svg></button>
        </div>
      </div>`;
    }).join('') : '<p class="admin-list-empty">No pieces yet. Add your first product to start building the drop.</p>';
    const sel = getProduct(adminSelectedId);
    return `<div class="admin-products">
      <aside class="admin-list" id="adminList" aria-label="Products">
        <div class="admin-list-head">
          <span>${products.length} ${products.length === 1 ? 'product' : 'products'}</span>
          <button class="admin-add" id="adminAdd" type="button" data-admin-add><svg class="ico" aria-hidden="true"><use href="#i-plus"/></svg>Add</button>
        </div>
        ${listHTML}
      </aside>
      <section class="admin-editor" id="adminEditor" aria-label="Product editor">${sel ? productEditorHTML(sel) : emptyEditorHTML()}</section>
    </div>`;
  }

  function emptyEditorHTML() {
    return `<div class="admin-editor-empty">
      <svg class="ico" aria-hidden="true"><use href="#i-image"/></svg>
      <strong>No piece selected</strong>
      <p>Pick a product from the list to edit its price, copy and preview image — or add a new piece to the drop.</p>
      <button class="btn btn--accent" type="button" data-admin-add><svg class="ico" aria-hidden="true"><use href="#i-plus"/></svg><span>Add a piece</span></button>
    </div>`;
  }

  function productEditorHTML(p) {
    const isData = /^data:/i.test(p.img);
    const shownImg = pendingImage ? pendingImage.img : p.img;
    const imgFieldVal = pendingImage ? '' : (isData ? '' : p.img);
    const imgPlaceholder = isData || pendingImage ? 'Uploaded image — paste a URL to replace' : 'https://images.unsplash.com/…';
    const imgHint = pendingImage
      ? 'Upload queued — save changes to publish this photo as a compact 4:5 WebP.'
      : (isData ? 'Stored locally in this browser. Upload a new file or paste a URL to replace.' : 'Paste a direct image URL, or upload a file — uploads are centre-cropped to 4:5 and compressed for the web.');
    const armed = deleteArmedId === p.id;
    return `<div class="admin-edit-head"><h3>Edit piece</h3><span>ID · ${esc(p.id)}</span></div>
      <form class="admin-form" id="adminProductForm" novalidate>
        <div class="field field--full">
          <label for="pfName">Product name</label>
          <input class="admin-input" id="pfName" type="text" maxlength="60" value="${esc(p.name)}" placeholder="e.g. Midnight Tee" autocomplete="off">
        </div>
        <div class="field">
          <label for="pfPrice">Price <small>USD</small></label>
          <input class="admin-input" id="pfPrice" type="number" min="0" max="100000" step="1" inputmode="numeric" value="${p.price}">
        </div>
        <div class="field">
          <label for="pfCompare">Compare-at price <small>optional · shows a sale strike-through</small></label>
          <input class="admin-input" id="pfCompare" type="number" min="0" max="100000" step="1" inputmode="numeric" value="${p.compareAt}" placeholder="0">
        </div>
        <div class="field">
          <label for="pfCat">Category / fabric</label>
          <input class="admin-input" id="pfCat" type="text" maxlength="64" value="${esc(p.cat)}" placeholder="Heavyweight organic cotton" autocomplete="off">
        </div>
        <div class="field">
          <label for="pfTag">Badge <small>optional · max 18</small></label>
          <input class="admin-input" id="pfTag" type="text" maxlength="18" value="${esc(p.tag)}" placeholder="New, Limited, Sale…" autocomplete="off">
        </div>
        <div class="field">
          <label for="pfSizes">Sizes <small>comma separated</small></label>
          <input class="admin-input" id="pfSizes" type="text" maxlength="120" value="${esc(p.sizes.join(', '))}" placeholder="S, M, L, XL" autocomplete="off">
        </div>
        <div class="field">
          <label for="pfColor">Colourway</label>
          <input class="admin-input" id="pfColor" type="text" maxlength="48" value="${esc(p.color)}" placeholder="Volcanic black" autocomplete="off">
        </div>
        <div class="field field--full">
          <label for="pfDesc">Description</label>
          <textarea class="admin-textarea" id="pfDesc" rows="3" maxlength="900" placeholder="Fabric, fit and story…">${esc(p.desc)}</textarea>
        </div>
        <div class="field field--full">
          <label for="pfAlt">Image alt text <small>for accessibility &amp; search</small></label>
          <input class="admin-input" id="pfAlt" type="text" maxlength="220" value="${esc(p.alt)}" placeholder="Describe the photo" autocomplete="off">
        </div>
        <div class="field field--full">
          <span class="field-label">Preview image <small>portrait 4:5 recommended · upload or paste a URL</small></span>
          <div class="admin-imgrow">
            <div class="admin-imgbox" id="adminImgBox"><img src="${esc(shownImg)}" alt=""></div>
            <div class="admin-img-actions">
              <div class="admin-img-btns">
                <button type="button" class="admin-mini admin-mini--accent" id="adminImgPick"><svg class="ico" aria-hidden="true"><use href="#i-upload"/></svg>Upload image</button>
                <button type="button" class="admin-mini" id="adminImgClear">Use saved</button>
                <input type="file" id="adminImgFile" accept="image/*" hidden>
              </div>
              <label class="sr-only" for="pfImg">Image URL</label>
              <input class="admin-input" id="pfImg" type="url" value="${esc(imgFieldVal)}" placeholder="${esc(imgPlaceholder)}" autocomplete="off" spellcheck="false">
              <p class="admin-hint" id="adminImgHint">${imgHint}</p>
            </div>
          </div>
        </div>
        <div class="field field--full">
          <span class="field-label">Merchandising</span>
          <div class="admin-checks">
            <label class="admin-check"><input type="checkbox" id="pfVisible" ${p.visible ? 'checked' : ''}> Show on storefront</label>
            <label class="admin-check"><input type="checkbox" id="pfHot" ${p.hot ? 'checked' : ''}> Accent badge</label>
            <label class="admin-check"><input type="checkbox" id="pfFeatured" ${catalog.settings.featuredId === p.id ? 'checked' : ''}> Feature in hero card</label>
          </div>
        </div>
      </form>
      <div class="admin-editor-foot">
        <p class="admin-msg${flash.editor ? (flash.editorErr ? ' is-error' : ' is-ok') : ''}" id="adminEditorMsg" role="status" aria-live="polite">${esc(flash.editor)}</p>
        <div class="admin-editor-btns">
          <button class="btn btn--accent" id="adminSaveProduct" type="button"><svg class="ico" aria-hidden="true"><use href="#i-check"/></svg><span>Save changes</span></button>
          <button class="btn btn--soft" id="adminRevertProduct" type="button">Revert</button>
          <button class="btn btn--soft" id="adminDupProduct" type="button">Duplicate</button>
          <button class="btn btn--danger${armed ? ' is-armed' : ''}" id="adminDeleteProduct" type="button"><svg class="ico" aria-hidden="true"><use href="#i-trash"/></svg><span>${armed ? 'Confirm delete' : 'Delete'}</span></button>
        </div>
      </div>`;
  }

  function settingsHTML() {
    const s = catalog.settings;
    const options = catalog.products.filter((p) => p.visible).map((p) => `<option value="${esc(p.id)}" ${p.id === s.featuredId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')
      || '<option value="">No published products</option>';
    return `<div class="admin-pane">
      <div class="admin-pane-inner">
        <h3>Storefront</h3>
        <p class="admin-pane-sub">Announcements, commerce rules and the hero feature. Changes go live the moment you save — and are remembered in this browser.</p>
        <form class="admin-form admin-form--stack" id="adminSettingsForm" novalidate>
          <div class="field field--full">
            <label for="stAnnounce">Announcement <small>header bar &amp; footer status · max 80</small></label>
            <input class="admin-input" id="stAnnounce" type="text" maxlength="80" value="${esc(s.announcement)}" placeholder="Drop 04 — After Hours is live" autocomplete="off">
          </div>
          <div class="field">
            <label for="stFreeShip">Free-shipping threshold <small>USD · 0 = always free</small></label>
            <input class="admin-input" id="stFreeShip" type="number" min="0" max="100000" step="1" inputmode="numeric" value="${s.freeShip}">
          </div>
          <div class="field">
            <label for="stFeatured">Featured hero piece</label>
            <select class="admin-select" id="stFeatured">${options}</select>
          </div>
          <div class="field">
            <label for="stPromoCode">Promo code <small>leave discount at 0 to disable</small></label>
            <input class="admin-input" id="stPromoCode" type="text" maxlength="24" value="${esc(s.promoCode)}" placeholder="NIGHT10" autocomplete="off" spellcheck="false">
          </div>
          <div class="field">
            <label for="stPromoPct">Promo discount <small>% off bag subtotal</small></label>
            <input class="admin-input" id="stPromoPct" type="number" min="0" max="90" step="1" inputmode="numeric" value="${s.promoPercent}">
          </div>
          <div class="field field--full">
            <label for="stDropEnds">Drop countdown <small>hero bar countdown · leave blank to hide</small></label>
            <input class="admin-input" id="stDropEnds" type="datetime-local" value="${esc(s.dropEndsAt)}">
            <p class="admin-hint">Uses the visitor's local time. When it reaches zero the hero switches to a closed message.</p>
          </div>
          <div class="admin-sep"></div>
          <div class="field field--full">
            <p class="admin-hint">The shipping threshold updates the announcement bar, ticker, bag progress and quick-view perks. Promo codes are case-insensitive and apply to the bag subtotal.</p>
          </div>
        </form>
        <p class="admin-msg${flash.settings ? (flash.settingsErr ? ' is-error' : ' is-ok') : ''}" id="adminSettingsMsg" role="status" aria-live="polite">${esc(flash.settings)}</p>
        <div class="btn-row">
          <button class="btn btn--accent" id="adminSaveSettings" type="button"><svg class="ico" aria-hidden="true"><use href="#i-check"/></svg><span>Save settings</span></button>
          <button class="btn btn--soft" id="adminRevertSettings" type="button">Revert</button>
        </div>
      </div>
    </div>`;
  }

  function dataHTML() {
    const products = catalog.products;
    const live = products.filter((p) => p.visible).length;
    const hidden = products.length - live;
    const uploads = products.filter((p) => /^data:/i.test(p.img)).length;
    const chars = products.reduce((n, p) => n + (p.img || '').length + (p.thumb || '').length, 0);
    const kb = Math.max(1, Math.round(chars / 1024));
    const customPass = !!readAuth();
    return `<div class="admin-pane">
      <div class="admin-pane-inner">
        <h3>Data &amp; access</h3>
        <p class="admin-pane-sub">Back up the catalogue, move it between devices, or change the studio passcode. Everything is stored locally in this browser profile.</p>
        <p class="admin-statline">
          <span><b>${products.length}</b> pieces</span>
          <span><b>${live}</b> live${hidden ? ' · <b>' + hidden + '</b> hidden' : ''}</span>
          <span><b>${uploads}</b> uploaded image${uploads === 1 ? '' : 's'}</span>
          <span>≈ <b>${kb} KB</b> local image data</span>
        </p>

        <div class="admin-card">
          <h4>Backup &amp; restore</h4>
          <p>Export a JSON snapshot of every product, price and storefront setting — including uploaded preview images. Import it on another browser or keep it as a backup.</p>
          <div class="btn-row">
            <button class="btn btn--soft" id="adminExport" type="button"><svg class="ico" aria-hidden="true"><use href="#i-download"/></svg><span>Export JSON</span></button>
            <button class="btn btn--soft" id="adminImportPick" type="button"><svg class="ico" aria-hidden="true"><use href="#i-upload"/></svg><span>Import JSON</span></button>
            <input type="file" id="adminImportFile" accept="application/json,.json" hidden>
          </div>
          <p class="admin-msg${flash.data ? (flash.dataErr ? ' is-error' : ' is-ok') : ''}" id="adminDataMsg" role="status" aria-live="polite">${esc(flash.data)}</p>
        </div>

        <div class="admin-card">
          <h4>Studio passcode</h4>
          <p>${customPass ? 'A custom passcode is active on this browser.' : 'The default demo passcode is active on this browser.'} Passcodes are stored as a hash in local storage. Changing it locks out the default code on this device.</p>
          <form id="adminPassForm" class="admin-form" novalidate autocomplete="off">
            <div class="field field--full">
              <label for="pwCurrent">Current passcode</label>
              <input class="admin-input" id="pwCurrent" type="password" autocomplete="current-password" placeholder="Enter current passcode">
            </div>
            <div class="field">
              <label for="pwNext">New passcode <small>6–64 characters</small></label>
              <input class="admin-input" id="pwNext" type="password" autocomplete="new-password" placeholder="Choose a new passcode">
            </div>
            <div class="field">
              <label for="pwConfirm">Confirm new passcode</label>
              <input class="admin-input" id="pwConfirm" type="password" autocomplete="new-password" placeholder="Repeat it">
            </div>
            <div class="admin-sep"></div>
            <div class="field field--full">
              <p class="admin-msg${flash.pass ? (flash.passErr ? ' is-error' : ' is-ok') : ''}" id="adminPassMsg" role="status" aria-live="polite">${esc(flash.pass)}</p>
              <div class="btn-row">
                <button class="btn btn--accent" id="adminPassSave" type="submit"><svg class="ico" aria-hidden="true"><use href="#i-check"/></svg><span>Update passcode</span></button>
              </div>
            </div>
          </form>
        </div>

        <div class="admin-card">
          <h4>Reset catalogue</h4>
          <p>Remove local edits, uploaded images and storefront changes, and restore the original demo drop. Your bag and studio passcode are kept.</p>
          <div class="btn-row">
            <button class="btn btn--danger${resetArmed ? ' is-armed' : ''}" id="adminReset" type="button"><svg class="ico" aria-hidden="true"><use href="#i-trash"/></svg><span>${resetArmed ? 'Confirm reset' : 'Reset to defaults'}</span></button>
          </div>
        </div>

        <div class="admin-card">
          <h4>Security note</h4>
          <p>This Studio is a client-side gate for a single-file demo. The passcode hash and catalogue edits live in this browser's storage, so anyone with access to the file or developer tools can read or bypass them. For real staff-only access, connect a backend (for example a serverless API with authenticated admin routes) and serve product edits and images from a database or CDN.</p>
        </div>
      </div>
    </div>`;
  }

  function renderAdmin(opts) {
    opts = opts || {};
    if (!adminPanel) return;
    const curList = $('#adminList');
    const curEditor = $('#adminEditor');
    const curPane = $('.admin-pane');
    if (curList && opts.listScroll === undefined) adminScroll.list = curList.scrollTop;
    if (curEditor && opts.editorScroll === undefined) adminScroll.editor = curEditor.scrollTop;
    if (curPane && opts.paneScroll === undefined) adminScroll.pane = curPane.scrollTop;

    const listTop = opts.listScroll !== undefined ? opts.listScroll : (adminTab === 'products' ? adminScroll.list : 0);
    const editorTop = opts.editorScroll !== undefined ? opts.editorScroll : adminScroll.editor;
    const paneTop = opts.paneScroll !== undefined ? opts.paneScroll : adminScroll.pane;

    if (!adminAuthed) {
      adminPanel.innerHTML = loginHTML();
      adminPanel.scrollTop = 0;
      return;
    }
    adminPanel.innerHTML = appHTML();
    const nl = $('#adminList');
    const ne = $('#adminEditor');
    const np = $('.admin-pane');
    if (nl) nl.scrollTop = listTop;
    if (ne) ne.scrollTop = editorTop;
    if (np) np.scrollTop = paneTop;
    adminScroll.list = listTop;
    adminScroll.editor = editorTop;
    adminScroll.pane = paneTop;
    // Keep the selected product visible in the list (matters on short screens and after Add / reorder / delete)
    if (nl && adminTab === 'products') {
      const activeItem = $('.admin-item.is-active', nl);
      if (activeItem) {
        const lr = nl.getBoundingClientRect();
        const ar = activeItem.getBoundingClientRect();
        const pad = 8;
        let nextTop = nl.scrollTop;
        if (ar.top < lr.top + pad) nextTop = nl.scrollTop - (lr.top + pad - ar.top);
        else if (ar.bottom > lr.bottom - pad) nextTop = nl.scrollTop + (ar.bottom - (lr.bottom - pad));
        nextTop = clamp(Math.round(nextTop), 0, Math.max(0, nl.scrollHeight - nl.clientHeight));
        if (nextTop !== nl.scrollTop) nl.scrollTop = nextTop;
        adminScroll.list = nl.scrollTop;
      }
    }
    if (opts.focusSel) {
      const f = $(opts.focusSel, adminPanel);
      if (f) f.focus({ preventScroll: true });
    }
  }

  /* ───────────── 17. Studio logic — session, products, settings, data ───────────── */
  function setMsg(el, text, isError) {
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', !!isError && !!text);
    el.classList.toggle('is-ok', !isError && !!text);
  }

  function readAdminSession() {
    try { return sessionStorage.getItem(SESSION_KEY) === '1'; } catch (error) { return false; }
  }

  function ensureAdminSelection() {
    if (!getProduct(adminSelectedId)) adminSelectedId = catalog.products[0] ? catalog.products[0].id : null;
  }

  function openAdmin() {
    if (!adminShell || !adminPanel) return;
    if (adminShell.classList.contains('open')) return;
    if (cartShell && cartShell.classList.contains('open')) closeCart(false);
    if (quickShell && quickShell.classList.contains('open')) closeQuick(false);
    if (mobileMenu && mobileMenu.classList.contains('open')) closeMenu(false);
    adminReturnFocus = document.activeElement && document.activeElement !== document.body ? document.activeElement : adminOpenBtn;
    adminAuthed = readAdminSession();
    if (adminAuthed) ensureAdminSelection();
    adminOpen = true;
    pendingImage = null;
    deleteArmedId = null;
    resetArmed = false;
    flash = blankFlash();
    adminScroll = { list: 0, editor: 0, pane: 0 };
    renderAdmin();
    adminShell.classList.add('open');
    adminShell.setAttribute('aria-hidden', 'false');
    syncLock();
    requestAnimationFrame(() => {
      const first = adminAuthed ? $('.admin-tab.is-active', adminPanel) : $('#adminPass', adminPanel);
      const target = first || adminPanel;
      if (target) target.focus({ preventScroll: true });
    });
  }

  function closeAdmin(restore) {
    if (restore === undefined) restore = true;
    if (!adminShell || !adminShell.classList.contains('open')) return;
    releaseFocus(adminPanel);
    adminShell.classList.remove('open');
    adminShell.setAttribute('aria-hidden', 'true');
    adminOpen = false;
    pendingImage = null;
    deleteArmedId = null;
    resetArmed = false;
    clearTimeout(deleteArmTimer); deleteArmTimer = 0;
    clearTimeout(resetArmTimer); resetArmTimer = 0;
    syncLock();
    if (restore && adminReturnFocus && document.contains(adminReturnFocus) && !adminReturnFocus.closest('.admin-shell')) {
      adminReturnFocus.focus({ preventScroll: true });
    }
    adminReturnFocus = null;
  }

  async function handleLoginSubmit(e) {
    if (e) e.preventDefault();
    if (adminLoginBusy) return;
    const input = $('#adminPass');
    const msg = $('#adminLoginMsg');
    const btn = $('#adminLoginBtn');
    const label = $('#adminLoginBtnLabel');
    const val = input ? input.value : '';
    if (!val) {
      setMsg(msg, 'Enter the studio passcode to continue.', true);
      if (input) input.focus();
      return;
    }
    adminLoginBusy = true;
    if (btn) btn.disabled = true;
    if (label) label.textContent = 'Checking…';
    if (input) input.disabled = true;
    let ok = false;
    try { ok = await verifyPasscode(val); } catch (error) { ok = false; }
    adminLoginBusy = false;
    if (!ok) {
      if (btn) btn.disabled = false;
      if (label) label.textContent = 'Unlock studio';
      if (input) { input.disabled = false; input.value = ''; input.focus(); }
      setMsg(msg, 'That passcode isn\'t right. Check it and try again.', true);
      return;
    }
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (error) { /* session-only flag */ }
    adminAuthed = true;
    adminOpen = true;
    ensureAdminSelection();
    flash = blankFlash();
    renderAdmin({ focusSel: '.admin-tab.is-active' });
    showToast('Studio unlocked — owner mode on.');
  }

  function lockStudio() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch (error) { /* ignore */ }
    adminAuthed = false;
    pendingImage = null;
    deleteArmedId = null;
    resetArmed = false;
    clearTimeout(deleteArmTimer); deleteArmTimer = 0;
    clearTimeout(resetArmTimer); resetArmTimer = 0;
    flash = blankFlash();
    renderAdmin({ focusSel: '#adminPass' });
    showToast('Studio locked — passcode required to re-enter.');
  }

  function setAdminTab(tab) {
    if (tab !== 'products' && tab !== 'storefront' && tab !== 'data') return;
    if (tab === adminTab) return;
    adminTab = tab;
    pendingImage = null;
    deleteArmedId = null;
    resetArmed = false;
    clearTimeout(deleteArmTimer); deleteArmTimer = 0;
    clearTimeout(resetArmTimer); resetArmTimer = 0;
    renderAdmin({ listScroll: 0, editorScroll: 0, paneScroll: 0, focusSel: '.admin-tab[data-admin-tab="' + tab + '"]' });
  }

  function selectProduct(id) {
    if (!getProduct(id)) return;
    if (id !== adminSelectedId) {
      adminSelectedId = id;
      pendingImage = null;
      flash.editor = '';
      flash.editorErr = false;
      resetDeleteArm();
    }
    renderAdmin({ editorScroll: 0, focusSel: '.admin-item-main[data-admin-select="' + id + '"]' });
  }

  function resetDeleteArm() {
    if (deleteArmTimer) { clearTimeout(deleteArmTimer); deleteArmTimer = 0; }
    if (!deleteArmedId) return;
    const hadId = deleteArmedId;
    deleteArmedId = null;
    const btn = $('#adminDeleteProduct');
    if (btn) {
      btn.classList.remove('is-armed');
      const sp = btn.querySelector('span');
      if (sp) sp.textContent = 'Delete';
    }
    const msg = $('#adminEditorMsg');
    if (msg && !flash.editor) setMsg(msg, '', false);
  }

  function deleteClick() {
    const p = getProduct(adminSelectedId);
    if (!p) return;
    const btn = $('#adminDeleteProduct');
    if (deleteArmedId !== p.id) {
      deleteArmedId = p.id;
      if (btn) {
        btn.classList.add('is-armed');
        const sp = btn.querySelector('span');
        if (sp) sp.textContent = 'Confirm delete';
      }
      setMsg($('#adminEditorMsg'), 'Click “Confirm delete” to permanently remove “' + p.name + '”. This can\'t be undone.', true);
      clearTimeout(deleteArmTimer);
      deleteArmTimer = setTimeout(resetDeleteArm, 4500);
      return;
    }
    deleteArmedId = null;
    clearTimeout(deleteArmTimer); deleteArmTimer = 0;
    deleteProduct(p.id);
  }

  function deleteProduct(id) {
    const idx = catalog.products.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const name = catalog.products[idx].name;
    const draft = normalizeCatalog({
      settings: clone(catalog.settings),
      products: catalog.products.filter((p) => p.id !== id)
    });
    const res = persistCatalog(draft);
    if (!res.ok) { setMsg($('#adminEditorMsg'), res.error, true); return; }
    catalog = draft;
    reindex();
    const list = catalog.products;
    adminSelectedId = list.length ? list[Math.min(idx, list.length - 1)].id : null;
    pendingImage = null;
    flash.editor = '';
    flash.editorErr = false;
    applyCatalog();
    renderAdmin({
      editorScroll: 0,
      focusSel: list.length ? '.admin-item-main[data-admin-select="' + adminSelectedId + '"]' : '#adminAdd'
    });
    showToast('Deleted “' + name + '” from the drop.');
  }

  function addProduct() {
    const draft = clone(catalog);
    const id = newId('new-piece', draft.products);
    const blank = normalizeProduct({
      id: id,
      name: 'New Piece',
      price: 0,
      compareAt: 0,
      cat: 'Limited edition',
      tag: 'New',
      hot: false,
      sizes: ['S', 'M', 'L', 'XL'],
      color: 'Black',
      desc: '',
      alt: '',
      img: PLACEHOLDER_IMG,
      thumb: PLACEHOLDER_IMG,
      visible: false
    }, draft.products.length, new Set(draft.products.map((p) => p.id)));
    draft.products.push(blank);
    ensureFeatured(draft);
    const res = persistCatalog(draft);
    if (!res.ok) {
      flash.editor = res.error;
      flash.editorErr = true;
      renderAdmin();
      return;
    }
    catalog = draft;
    adminSelectedId = blank.id;
    pendingImage = null;
    deleteArmedId = null;
    flash.editor = 'New draft added (hidden from the storefront). Fill in the details, tick “Show on storefront”, then Save changes to publish it.';
    flash.editorErr = false;
    applyCatalog();
    renderAdmin({ editorScroll: 0, focusSel: '#pfName' });
    const nameInput = $('#pfName');
    if (nameInput) nameInput.select();
    showToast('Draft added — hidden until you publish it.');
  }

  function duplicateProduct() {
    const p = getProduct(adminSelectedId);
    if (!p) return;
    const draft = clone(catalog);
    const idx = draft.products.findIndex((x) => x.id === p.id);
    if (idx < 0) return;
    const copyName = (p.name + ' Copy').slice(0, 60);
    const copy = clone(draft.products[idx]);
    copy.id = newId(copyName, draft.products);
    copy.name = copyName;
    if (pendingImage) { copy.img = pendingImage.img; copy.thumb = pendingImage.thumb; }
    draft.products.splice(idx + 1, 0, copy);
    const next = normalizeCatalog(draft);
    const res = persistCatalog(next);
    if (!res.ok) { setMsg($('#adminEditorMsg'), res.error, true); return; }
    catalog = next;
    reindex();
    adminSelectedId = copy.id;
    pendingImage = null;
    deleteArmedId = null;
    flash.editor = copy.visible
      ? 'Duplicated — you\'re editing the new copy, already live on the storefront. Rename it and adjust the details.'
      : 'Duplicated — you\'re editing the new copy (still hidden). Rename it, tick “Show on storefront”, then save to publish.';
    flash.editorErr = false;
    applyCatalog();
    renderAdmin({ editorScroll: 0, focusSel: '#pfName' });
    const nameInput = $('#pfName');
    if (nameInput) nameInput.select();
    showToast('Duplicated as “' + copy.name + '”.');
  }

  function moveProduct(id, dir) {
    const idx = catalog.products.findIndex((p) => p.id === id);
    const j = idx + dir;
    if (idx < 0 || j < 0 || j >= catalog.products.length) return;
    const draft = clone(catalog);
    const tmp = draft.products[idx];
    draft.products[idx] = draft.products[j];
    draft.products[j] = tmp;
    const res = persistCatalog(draft);
    if (!res.ok) { showToast(res.error); return; }
    catalog = draft;
    reindex();
    applyCatalog();
    renderAdmin({ focusSel: '.admin-item-main[data-admin-select="' + id + '"]' });
  }

  /* ───────────── 17b. Studio: images, product save, settings, data ───────────── */
  function savedIsUpload(p) {
    return /^data:image\//i.test(p.img) && p.img !== PLACEHOLDER_IMG;
  }

  function savedImgHint(p) {
    if (savedIsUpload(p)) return 'Stored locally in this browser. Upload a new file or paste a URL to replace it.';
    if (p.img === PLACEHOLDER_IMG) return 'No photo yet — upload a file (centre-cropped to 4:5) or paste a direct image URL.';
    return 'Paste a direct image URL, or upload a file — uploads are centre-cropped to 4:5 and compressed for the web.';
  }

  function setImagePreview(src, hint) {
    const box = $('#adminImgBox');
    if (box) {
      const im = box.querySelector('img');
      if (im && src) im.src = src;
    }
    if (hint !== undefined) {
      const h = $('#adminImgHint');
      if (h) h.textContent = hint;
    }
  }

  function encodeCanvas(canvas) {
    const tries = [['image/webp', 0.82], ['image/webp', 0.7], ['image/webp', 0.58], ['image/webp', 0.46], ['image/webp', 0.36], ['image/jpeg', 0.86], ['image/jpeg', 0.72], ['image/jpeg', 0.58]];
    let out = '';
    for (let i = 0; i < tries.length; i++) {
      const data = canvas.toDataURL(tries[i][0], tries[i][1]);
      if (typeof data !== 'string' || data.indexOf('data:image/') !== 0) continue;
      if (i < 5 && data.indexOf('data:image/webp') !== 0) continue; // WebP unsupported → try JPEG next
      out = data;
      if (data.length <= 460000) break;
    }
    return out;
  }

  function handleImageFiles(files) {
    const msg = $('#adminEditorMsg');
    const file = files && files[0];
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) { setMsg(msg, 'Choose an image file — JPG, PNG or WebP work best.', true); return; }
    if (file.size > 20 * 1024 * 1024) { setMsg(msg, 'That image is over 20 MB. Pick a smaller file, or paste an image URL instead.', true); return; }
    setMsg(msg, 'Processing image…', false);
    const reader = new FileReader();
    reader.onerror = () => setMsg(msg, 'Couldn\'t read that file. Try another image.', true);
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error('empty image');
          // Centre-crop to the 4:5 product frame
          let sw = w, sh = h, sx = 0, sy = 0;
          if (w / h > 4 / 5) { sw = h * 4 / 5; sx = (w - sw) / 2; }
          else { sh = w * 5 / 4; sy = (h - sh) / 2; }

          const full = document.createElement('canvas');
          full.width = 700; full.height = 875;
          const fctx = full.getContext('2d');
          fctx.imageSmoothingEnabled = true; fctx.imageSmoothingQuality = 'high';
          fctx.fillStyle = '#141416'; fctx.fillRect(0, 0, 700, 875);
          fctx.drawImage(img, sx, sy, sw, sh, 0, 0, 700, 875);
          const big = encodeCanvas(full);

          const th = document.createElement('canvas');
          th.width = 160; th.height = 200;
          const tctx = th.getContext('2d');
          tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
          tctx.fillStyle = '#141416'; tctx.fillRect(0, 0, 160, 200);
          tctx.drawImage(img, sx, sy, sw, sh, 0, 0, 160, 200);
          const small = th.toDataURL('image/jpeg', 0.8);

          if (!big || big.indexOf('data:image/') !== 0 || small.indexOf('data:image/') !== 0) throw new Error('encode failed');
          pendingImage = { img: big, thumb: small, name: file.name || 'upload' };
          setImagePreview(big, 'Upload queued (' + Math.max(1, Math.round(big.length * 0.75 / 1024)) + ' KB, 700×875) — click Save changes to publish this photo.');
          const field = $('#pfImg');
          if (field) field.value = '';
          setMsg(msg, 'Image ready — click Save changes to publish it on the storefront.', false);
        } catch (error) {
          pendingImage = null;
          setMsg(msg, 'Couldn\'t process that image. Try a JPG, PNG or WebP file.', true);
        }
      };
      img.onerror = () => { pendingImage = null; setMsg(msg, 'Couldn\'t open that image. Try a JPG, PNG or WebP file.', true); };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function updateImgPreview() {
    const field = $('#pfImg');
    const p = getProduct(adminSelectedId);
    if (!field || !p || pendingImage) return;
    const raw = field.value.trim();
    if (!raw) { setImagePreview(p.img, savedImgHint(p)); return; }
    const clean = normalizeImg(raw, '');
    if (clean) setImagePreview(clean, 'Previewing this URL — click Save changes to apply it.');
    else setImagePreview(p.img, 'That doesn\'t look like an image URL yet — paste a full https:// image link or upload a file.');
  }

  function clearPendingImage() {
    const p = getProduct(adminSelectedId);
    if (!p) return;
    pendingImage = null;
    const field = $('#pfImg');
    if (field) field.value = savedIsUpload(p) || p.img === PLACEHOLDER_IMG ? '' : p.img;
    setImagePreview(p.img, savedImgHint(p));
    setMsg($('#adminEditorMsg'), 'Showing the saved image — any pending upload was discarded.', false);
  }

  function saveProduct() {
    const p = getProduct(adminSelectedId);
    const msg = $('#adminEditorMsg');
    if (!p) return;
    const val = (sel) => { const el = $(sel); return el ? el.value : ''; };

    const name = val('#pfName').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!name) { setMsg(msg, 'Give the piece a name first.', true); const el = $('#pfName'); if (el) el.focus(); return; }

    const priceRaw = val('#pfPrice').trim();
    const priceNum = Number(priceRaw);
    if (priceRaw === '' || !isFinite(priceNum) || priceNum < 0) {
      setMsg(msg, 'Enter a price of 0 or more.', true);
      const el = $('#pfPrice'); if (el) { el.focus(); el.select(); }
      return;
    }
    const price = clamp(Math.round(priceNum), 0, 100000);

    let compareAt = 0;
    const cmpRaw = val('#pfCompare').trim();
    if (cmpRaw !== '') {
      const cmpNum = Number(cmpRaw);
      if (!isFinite(cmpNum) || cmpNum < 0) {
        setMsg(msg, 'Compare-at price must be 0 or more.', true);
        const el = $('#pfCompare'); if (el) { el.focus(); el.select(); }
        return;
      }
      compareAt = clamp(Math.round(cmpNum), 0, 100000);
      if (compareAt > 0 && compareAt <= price) {
        setMsg(msg, 'Compare-at price must be higher than the selling price — or leave it at 0.', true);
        const el = $('#pfCompare'); if (el) { el.focus(); el.select(); }
        return;
      }
    }

    let img = p.img;
    let thumb = p.thumb;
    if (pendingImage) {
      img = pendingImage.img;
      thumb = pendingImage.thumb;
    } else {
      const raw = val('#pfImg').trim();
      if (raw) {
        const clean = normalizeImg(raw, '');
        if (!clean) {
          setMsg(msg, 'Image must be a valid http(s) image URL or an uploaded file.', true);
          const el = $('#pfImg'); if (el) el.focus();
          return;
        }
        img = clean;
        thumb = deriveThumb(clean);
      } else if (!savedIsUpload(p)) {
        img = PLACEHOLDER_IMG;
        thumb = PLACEHOLDER_IMG;
      }
    }

    const sizes = Array.from(new Set(val('#pfSizes').split(',').map((s) => s.trim().slice(0, 12)).filter(Boolean))).slice(0, 14);
    if (!sizes.length) sizes.push('One size');

    const visible = !!($('#pfVisible') && $('#pfVisible').checked);
    const hot = !!($('#pfHot') && $('#pfHot').checked);
    const wantFeatured = !!($('#pfFeatured') && $('#pfFeatured').checked);

    const draft = clone(catalog);
    const idx = draft.products.findIndex((x) => x.id === p.id);
    if (idx < 0) return;
    const cur = draft.products[idx];
    Object.assign(cur, {
      name: name,
      price: price,
      compareAt: compareAt,
      cat: val('#pfCat').trim().replace(/\s+/g, ' ').slice(0, 64) || 'Limited edition',
      tag: val('#pfTag').trim().slice(0, 18),
      sizes: sizes,
      color: val('#pfColor').trim().slice(0, 48) || 'Black',
      desc: val('#pfDesc').trim().slice(0, 900) || (name + ' — part of the NOCTIS drop.'),
      alt: val('#pfAlt').trim().slice(0, 220) || (name + ' — NOCTIS product photo'),
      img: img,
      thumb: thumb,
      visible: visible,
      hot: hot
    });
    if (wantFeatured && visible) draft.settings.featuredId = p.id;
    else if (draft.settings.featuredId === p.id && !(wantFeatured && visible)) {
      const other = draft.products.find((x) => x.id !== p.id && x.visible);
      draft.settings.featuredId = other ? other.id : '';
    }

    const next = normalizeCatalog(draft);
    const res = persistCatalog(next);
    if (!res.ok) { setMsg(msg, res.error, true); return; }

    catalog = next;
    reindex();
    pendingImage = null;
    deleteArmedId = null;
    clearTimeout(deleteArmTimer); deleteArmTimer = 0;
    flash.editor = visible
      ? 'Saved — changes are live on the storefront.'
      : 'Saved as hidden — tick “Show on storefront” and save again to publish this piece.';
    flash.editorErr = false;
    applyCatalog();
    renderAdmin({ focusSel: '#adminSaveProduct' });
    showToast(visible ? 'Saved “' + name + '” — live on the storefront.' : 'Saved “' + name + '” — hidden from the storefront.');
  }

  function revertProduct() {
    const p = getProduct(adminSelectedId);
    if (!p) return;
    pendingImage = null;
    deleteArmedId = null;
    clearTimeout(deleteArmTimer); deleteArmTimer = 0;
    flash.editor = '';
    flash.editorErr = false;
    renderAdmin({ focusSel: '#adminRevertProduct' });
    setMsg($('#adminEditorMsg'), 'Reverted to the saved version.', false);
  }

  function saveSettings() {
    const msg = $('#adminSettingsMsg');
    const val = (sel) => { const el = $(sel); return el ? el.value : ''; };

    const announcement = val('#stAnnounce').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!announcement) {
      setMsg(msg, 'Add a short announcement for the top bar (max 80 characters).', true);
      const el = $('#stAnnounce'); if (el) el.focus();
      return;
    }
    const shipRaw = val('#stFreeShip').trim();
    const shipNum = Number(shipRaw);
    if (shipRaw === '' || !isFinite(shipNum) || shipNum < 0) {
      setMsg(msg, 'Free-shipping threshold must be 0 or more (0 = always free).', true);
      const el = $('#stFreeShip'); if (el) { el.focus(); el.select(); }
      return;
    }
    const pctRaw = val('#stPromoPct').trim();
    const pctNum = pctRaw === '' ? 0 : Number(pctRaw);
    if (!isFinite(pctNum) || pctNum < 0 || pctNum > 90) {
      setMsg(msg, 'Promo discount must be between 0% and 90%.', true);
      const el = $('#stPromoPct'); if (el) { el.focus(); el.select(); }
      return;
    }
    const promoPercent = Math.round(pctNum);
    const promoCode = val('#stPromoCode').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
    if (promoPercent > 0 && !promoCode) {
      setMsg(msg, 'Add a promo code, or set the discount to 0 to disable the offer.', true);
      const el = $('#stPromoCode'); if (el) el.focus();
      return;
    }
    let dropEndsAt = val('#stDropEnds').trim();
    if (dropEndsAt && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dropEndsAt)) {
      setMsg(msg, 'Enter a valid countdown date and time, or leave it blank to hide the countdown.', true);
      const el = $('#stDropEnds'); if (el) el.focus();
      return;
    }
    if (dropEndsAt.length > 16) dropEndsAt = dropEndsAt.slice(0, 16);
    let featuredId = val('#stFeatured');
    if (!catalog.products.some((p) => p.id === featuredId && p.visible)) featuredId = '';

    const draft = clone(catalog);
    draft.settings = {
      announcement: announcement,
      freeShip: clamp(Math.round(shipNum), 0, 100000),
      promoCode: promoCode,
      promoPercent: promoPercent,
      featuredId: featuredId,
      dropEndsAt: dropEndsAt
    };
    const next = normalizeCatalog(draft);
    const res = persistCatalog(next);
    if (!res.ok) { setMsg(msg, res.error, true); return; }

    catalog = next;
    reindex();
    flash.settings = 'Settings saved — the storefront is updated.';
    flash.settingsErr = false;
    applyCatalog();
    renderAdmin({ focusSel: '#adminSaveSettings' });
    showToast('Storefront settings saved.');
  }

  function revertSettings() {
    flash.settings = '';
    flash.settingsErr = false;
    renderAdmin({ focusSel: '#adminRevertSettings' });
    setMsg($('#adminSettingsMsg'), 'Reverted to the saved settings.', false);
  }

  function exportCatalog() {
    const msg = $('#adminDataMsg');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const data = JSON.stringify(catalog, null, 2);
    try {
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'noctis-catalog-' + stamp + '.json';
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (error) { /* ignore */ } }, 1500);
      setMsg(msg, 'Backup downloaded (' + catalog.products.length + ' pieces · ' + Math.max(1, Math.round(data.length / 1024)) + ' KB). Keep it somewhere safe.', false);
      showToast('Catalogue exported as JSON.');
    } catch (error) {
      setMsg(msg, 'Couldn\'t export in this browser. Try opening the site in Chrome or Edge.', true);
    }
  }

  function handleImportFile(file) {
    const msg = $('#adminDataMsg');
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setMsg(msg, 'That file is over 6 MB — too large to import. Export a fresh backup and try again.', true);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setMsg(msg, 'Couldn\'t read that file. Try exporting it again.', true);
    reader.onload = () => {
      let parsed;
      try { parsed = JSON.parse(String(reader.result)); }
      catch (error) { setMsg(msg, 'That file isn\'t valid JSON. Choose a NOCTIS backup exported from this studio.', true); return; }
      let source = parsed;
      if (source && !Array.isArray(source) && source.catalog && typeof source.catalog === 'object') source = source.catalog;
      if (Array.isArray(source)) source = { products: source };
      if (!source || typeof source !== 'object' || !Array.isArray(source.products)) {
        setMsg(msg, 'That file doesn\'t look like a NOCTIS catalogue backup — nothing was imported.', true);
        return;
      }
      if (!source.products.length) {
        setMsg(msg, 'That backup contains no products — nothing was imported.', true);
        return;
      }
      const next = normalizeCatalog(source);
      const res = persistCatalog(next);
      if (!res.ok) { setMsg(msg, res.error, true); return; }
      catalog = next;
      reindex();
      adminSelectedId = catalog.products[0].id;
      pendingImage = null;
      deleteArmedId = null;
      resetArmed = false;
      flash = blankFlash();
      flash.data = 'Imported ' + catalog.products.length + ' ' + (catalog.products.length === 1 ? 'piece' : 'pieces') + ' — the storefront is updated.';
      flash.dataErr = false;
      applyCatalog();
      renderAdmin({ focusSel: '#adminImportPick' });
      showToast('Catalogue imported — live on the storefront.');
    };
    reader.readAsText(file);
  }

  function resetClick() {
    const btn = $('#adminReset');
    if (!resetArmed) {
      resetArmed = true;
      if (btn) {
        btn.classList.add('is-armed');
        const sp = btn.querySelector('span');
        if (sp) sp.textContent = 'Confirm reset';
      }
      setMsg($('#adminDataMsg'), 'Click “Confirm reset” to remove all local edits, uploaded photos and settings, and restore the original demo drop.', true);
      clearTimeout(resetArmTimer);
      resetArmTimer = setTimeout(() => {
        resetArmed = false;
        const b = $('#adminReset');
        if (b) {
          b.classList.remove('is-armed');
          const sp = b.querySelector('span');
          if (sp) sp.textContent = 'Reset to defaults';
        }
      }, 4500);
      return;
    }
    resetArmed = false;
    clearTimeout(resetArmTimer); resetArmTimer = 0;
    try { localStorage.removeItem(CATALOG_KEY); } catch (error) { /* ignore */ }
    catalog = normalizeCatalog(readDefaultCatalog());
    reindex();
    adminSelectedId = catalog.products[0] ? catalog.products[0].id : null;
    pendingImage = null;
    deleteArmedId = null;
    flash = blankFlash();
    flash.data = 'Catalogue reset — the original demo drop is back.';
    flash.dataErr = false;
    applyCatalog();
    renderAdmin({ focusSel: '#adminReset' });
    showToast('Catalogue reset to the original demo drop.');
  }

  async function handlePassSubmit(e) {
    if (e) e.preventDefault();
    const msg = $('#adminPassMsg');
    const cur = $('#pwCurrent') ? $('#pwCurrent').value : '';
    const next = $('#pwNext') ? $('#pwNext').value : '';
    const confirm = $('#pwConfirm') ? $('#pwConfirm').value : '';
    if (!cur) { setMsg(msg, 'Enter your current passcode.', true); const el = $('#pwCurrent'); if (el) el.focus(); return; }
    if (next.length < 6 || next.length > 64) { setMsg(msg, 'New passcode must be 6–64 characters.', true); const el = $('#pwNext'); if (el) el.focus(); return; }
    if (next !== confirm) { setMsg(msg, 'The new passcodes don\'t match.', true); const el = $('#pwConfirm'); if (el) el.focus(); return; }
    if (next === cur) { setMsg(msg, 'Choose a new passcode that\'s different from the current one.', true); const el = $('#pwNext'); if (el) el.focus(); return; }
    const btn = $('#adminPassSave');
    if (btn && btn.disabled) return;
    if (btn) { btn.disabled = true; const sp = btn.querySelector('span'); if (sp) sp.textContent = 'Checking…'; }
    let ok = false;
    try { ok = await verifyPasscode(cur); } catch (error) { ok = false; }
    if (!ok) {
      if (btn) { btn.disabled = false; const sp = btn.querySelector('span'); if (sp) sp.textContent = 'Update passcode'; }
      setMsg(msg, 'Current passcode is incorrect.', true);
      const el = $('#pwCurrent'); if (el) { el.focus(); el.select(); }
      return;
    }
    const rec = await makeAuthRecord(next);
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(rec)); }
    catch (error) {
      if (btn) { btn.disabled = false; const sp = btn.querySelector('span'); if (sp) sp.textContent = 'Update passcode'; }
      setMsg(msg, 'Browser storage is unavailable — couldn\'t save the new passcode.', true);
      return;
    }
    flash.pass = 'Passcode updated. Use the new code next time you unlock the studio.';
    flash.passErr = false;
    flash.editor = '';
    flash.editorErr = false;
    renderAdmin({ focusSel: '#pwCurrent' });
    showToast('Studio passcode updated.');
  }

  /* ───────────── 17c. Studio event delegation (survives innerHTML re-renders) ───────────── */
  function handleAdminClick(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#adminLoginClose')) { closeAdmin(); return; }
    const passToggle = t.closest('#adminPassToggle');
    if (passToggle) {
      const input = $('#adminPass');
      if (input) {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        passToggle.setAttribute('aria-pressed', show ? 'true' : 'false');
        passToggle.setAttribute('aria-label', show ? 'Hide passcode' : 'Show passcode');
        passToggle.textContent = show ? 'Hide' : 'Show';
        input.focus({ preventScroll: true });
      }
      return;
    }
    if (t.closest('#adminClose')) { closeAdmin(); return; }
    if (t.closest('#adminLock')) { lockStudio(); return; }
    const tab = t.closest('[data-admin-tab]');
    if (tab) { setAdminTab(tab.dataset.adminTab); return; }
    if (t.closest('[data-admin-add]')) { addProduct(); return; }
    const sel = t.closest('[data-admin-select]');
    if (sel) { selectProduct(sel.dataset.adminSelect); return; }
    const mv = t.closest('[data-admin-move]');
    if (mv) {
      if (!mv.disabled) moveProduct(mv.dataset.id, Number(mv.dataset.adminMove) || 0);
      return;
    }
    if (t.closest('#adminSaveProduct')) { saveProduct(); return; }
    if (t.closest('#adminRevertProduct')) { revertProduct(); return; }
    if (t.closest('#adminDupProduct')) { duplicateProduct(); return; }
    if (t.closest('#adminDeleteProduct')) { deleteClick(); return; }
    if (t.closest('#adminSaveSettings')) { saveSettings(); return; }
    if (t.closest('#adminRevertSettings')) { revertSettings(); return; }
    if (t.closest('#adminExport')) { exportCatalog(); return; }
    if (t.closest('#adminImportPick')) { const f = $('#adminImportFile'); if (f) f.click(); return; }
    if (t.closest('#adminReset')) { resetClick(); return; }
    if (t.closest('#adminImgClear')) { clearPendingImage(); return; }
    if (t.closest('#adminImgPick') || t.closest('#adminImgBox')) {
      const f = $('#adminImgFile');
      if (f) f.click();
      return;
    }
  }

  function handleAdminSubmit(e) {
    const form = e.target;
    if (!form || !form.id) return;
    if (form.id === 'adminLoginForm') { handleLoginSubmit(e); return; }
    if (form.id === 'adminPassForm') { handlePassSubmit(e); return; }
    if (form.id === 'adminProductForm') { e.preventDefault(); saveProduct(); return; }
    if (form.id === 'adminSettingsForm') { e.preventDefault(); saveSettings(); return; }
  }

  function handleAdminChange(e) {
    const t = e.target;
    if (!t) return;
    if (t.id === 'adminImgFile') {
      const files = t.files ? Array.from(t.files) : [];
      t.value = '';
      if (files.length) handleImageFiles(files);
      return;
    }
    if (t.id === 'adminImportFile') {
      const file = t.files && t.files[0];
      t.value = '';
      if (file) handleImportFile(file);
      return;
    }
  }

  function handleAdminInput(e) {
    const t = e.target;
    if (!t) return;
    if (t.id === 'pfImg') { updateImgPreview(); return; }
    if (t.id === 'stPromoCode') {
      const pos = typeof t.selectionStart === 'number' ? t.selectionStart : null;
      const upper = t.value.toUpperCase();
      if (upper !== t.value) {
        t.value = upper;
        if (pos !== null) { try { t.setSelectionRange(pos, pos); } catch (error) { /* ignore */ } }
      }
    }
  }

  if (adminPanel) {
    adminPanel.addEventListener('click', handleAdminClick);
    adminPanel.addEventListener('submit', handleAdminSubmit);
    adminPanel.addEventListener('change', handleAdminChange);
    adminPanel.addEventListener('input', handleAdminInput);
    adminPanel.addEventListener('dragover', (e) => {
      const box = e.target && e.target.closest ? e.target.closest('#adminImgBox') : null;
      if (!box) return;
      e.preventDefault();
      if (e.dataTransfer) { try { e.dataTransfer.dropEffect = 'copy'; } catch (error) { /* ignore */ } }
      box.classList.add('is-drag');
    });
    adminPanel.addEventListener('dragleave', (e) => {
      const box = e.target && e.target.closest ? e.target.closest('#adminImgBox') : null;
      if (!box) return;
      if (!e.relatedTarget || !box.contains(e.relatedTarget)) box.classList.remove('is-drag');
    });
    adminPanel.addEventListener('drop', (e) => {
      const box = e.target && e.target.closest ? e.target.closest('#adminImgBox') : null;
      if (!box) return;
      e.preventDefault();
      box.classList.remove('is-drag');
      const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
      if (files.length) handleImageFiles(files);
    });
  }

  // Stop the browser from navigating away when files are dropped outside the upload box
  window.addEventListener('dragover', (e) => {
    if (adminOpen && e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') !== -1) e.preventDefault();
  });
  window.addEventListener('drop', (e) => {
    if (adminOpen && e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf('Files') !== -1) e.preventDefault();
  });

  /* ───────────── 18. Storefront events ───────────── */
  function goToSection(selector) {
    const target = $(selector);
    if (!target) return;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  if (bagBtn) bagBtn.addEventListener('click', () => openCart(bagBtn));
  if (cartClose) cartClose.addEventListener('click', () => closeCart());
  if (cartBackdrop) cartBackdrop.addEventListener('click', () => closeCart());
  if (cartContinue) cartContinue.addEventListener('click', () => closeCart());
  if (cartShopBtn) cartShopBtn.addEventListener('click', () => { closeCart(false); goToSection('#drop'); });
  if (checkoutBtn) checkoutBtn.addEventListener('click', () => showToast('Checkout is a demo — connect your store to accept real orders.'));
  if (quickClose) quickClose.addEventListener('click', () => closeQuick());
  if (quickBackdrop) quickBackdrop.addEventListener('click', () => closeQuick());
  if (quickBody) quickBody.addEventListener('click', handleQuickClick);
  if (menuBtn) menuBtn.addEventListener('click', openMenu);
  if (menuClose) menuClose.addEventListener('click', () => closeMenu());
  $$('[data-menu-link]').forEach((link) => link.addEventListener('click', () => closeMenu(false)));
  if (adminOpenBtn) adminOpenBtn.addEventListener('click', openAdmin);
  if (adminBackdrop) adminBackdrop.addEventListener('click', () => closeAdmin());

  document.addEventListener('click', (e) => {
    const trigger = e.target && e.target.closest ? e.target.closest('[data-quick]') : null;
    if (!trigger) return;
    e.preventDefault();
    openQuick(trigger.dataset.quick, trigger);
  });

  if (cartItems) {
    cartItems.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const row = btn.closest('.cart-item');
      if (!row) return;
      const key = row.dataset.key;
      const item = cart.find((entry) => cartKey(entry) === key);
      if (!item) return;
      const action = btn.dataset.action;
      if (action === 'inc') item.qty = clamp(item.qty + 1, 1, MAX_QTY);
      else if (action === 'dec') item.qty = clamp(item.qty - 1, 1, MAX_QTY);
      else if (action === 'remove') cart = cart.filter((entry) => entry !== item);
      saveCart();
      renderCart();

      const stillThere = Array.from(cartItems.querySelectorAll('.cart-item')).some((el) => el.dataset.key === key);
      if (stillThere) {
        const nextBtn = Array.from(cartItems.querySelectorAll('.cart-item')).filter((el) => el.dataset.key === key)[0].querySelector('[data-action="' + action + '"]');
        if (nextBtn) nextBtn.focus({ preventScroll: true });
      } else if (cart.length) {
        const fallback = $('.cart-remove', cartItems) || cartClose;
        if (fallback) fallback.focus({ preventScroll: true });
      } else if (cartClose) {
        cartClose.focus({ preventScroll: true });
      }
    });
  }

  /* ───────────── 19. Promo codes in the bag ───────────── */
  if (promoForm) {
    promoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!promoInput) return;
      const raw = promoInput.value.trim().toUpperCase();
      const s = catalog.settings;
      if (!raw) {
        setPromoMsg('Enter a promo code first.', true);
        promoInput.focus();
        return;
      }
      if (!s.promoCode || s.promoPercent <= 0) {
        setPromoMsg('No promo codes are active right now.', true);
        promoInput.select();
        return;
      }
      if (raw === s.promoCode) {
        if (appliedPromo === raw) {
          setPromoMsg('That code is already applied to your bag.', false);
        } else {
          appliedPromo = raw;
          savePromo();
          renderCart();
          setPromoMsg('Code applied — ' + s.promoPercent + '% off your bag.', false);
          showToast('Promo applied — ' + s.promoPercent + '% off.');
        }
        promoInput.value = '';
        return;
      }
      const hadPromo = !!appliedPromo;
      appliedPromo = raw;
      if (promoIsValid(raw)) {
        savePromo();
        renderCart();
        setPromoMsg('Code applied — ' + s.promoPercent + '% off your bag.', false);
        showToast('Promo applied — ' + s.promoPercent + '% off.');
        promoInput.value = '';
      } else {
        appliedPromo = hadPromo ? appliedPromo : '';
        setPromoMsg('“' + raw + '” isn\'t a valid code. Check the spelling and try again.', true);
        promoInput.select();
      }
    });
  }
  if (promoInput) {
    promoInput.addEventListener('input', () => {
      const upper = promoInput.value.toUpperCase();
      if (upper !== promoInput.value) {
        const pos = promoInput.selectionStart;
        promoInput.value = upper;
        try { promoInput.setSelectionRange(pos, pos); } catch (error) { /* ignore */ }
      }
      if (promoMsg && promoMsg.classList.contains('is-error')) setPromoMsg('', false);
    });
  }
  if (promoRemove) {
    promoRemove.addEventListener('click', () => {
      if (!appliedPromo) return;
      appliedPromo = '';
      savePromo();
      renderCart();
      setPromoMsg('Promo code removed.', false);
      if (promoInput) promoInput.focus({ preventScroll: true });
    });
  }

  /* ───────────── 20. Newsletter (front-end demo) ───────────── */
  if (newsForm) {
    newsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!newsEmail || !newsField || !newsMsg) return;
      const value = newsEmail.value.trim();
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
      newsField.classList.remove('is-error');
      newsMsg.classList.remove('is-error');

      if (!valid) {
        void newsField.offsetWidth;
        newsField.classList.add('is-error');
        newsMsg.classList.add('is-error');
        newsMsg.textContent = value ? 'That email doesn\'t look right — mind checking it?' : 'Enter your email to join the list.';
        newsEmail.focus();
        return;
      }
      if (newsBtn && newsBtn.disabled) return;

      if (newsBtn) newsBtn.disabled = true;
      if (newsBtnLabel) newsBtnLabel.textContent = 'Joining…';
      newsMsg.textContent = '';

      setTimeout(() => {
        if (newsBtn) newsBtn.disabled = false;
        if (newsBtnLabel) newsBtnLabel.textContent = 'You\'re in';
        newsMsg.textContent = `Welcome to the night shift. Your 10% welcome code is on its way to ${value}.`;
        newsEmail.value = '';
        showToast('You\'re on the list — 10% off is on its way.');
        setTimeout(() => { if (newsBtnLabel && !newsBtn.disabled) newsBtnLabel.textContent = 'Get early access'; }, 5000);
      }, 800);
    });
    newsEmail.addEventListener('input', () => {
      if (newsField.classList.contains('is-error')) {
        newsField.classList.remove('is-error');
        newsMsg.classList.remove('is-error');
        newsMsg.textContent = '';
      }
    });
  }

  /* ───────────── 21. Misc ───────────── */
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  if (toTop) {
    toTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      const logo = $('.site-header .logo');
      if (logo) logo.focus({ preventScroll: true });
    });
  }

  /* ───────────── 22. Keyboard: studio shortcut, Esc & focus trap ───────────── */
  document.addEventListener('keydown', (e) => {
    const isAdminOpen = !!(adminShell && adminShell.classList.contains('open'));
    if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && (e.code === 'KeyA' || String(e.key || '').toLowerCase() === 'a')) {
      e.preventDefault();
      if (isAdminOpen) closeAdmin();
      else openAdmin();
      return;
    }
    if (e.key === 'Escape') {
      if (isAdminOpen) {
        const ae = document.activeElement;
        const editing = ae && adminPanel.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '');
        if (adminAuthed && editing) { ae.blur(); return; }
        closeAdmin();
        e.preventDefault();
      } else if (quickShell && quickShell.classList.contains('open')) { closeQuick(); e.preventDefault(); }
      else if (cartShell && cartShell.classList.contains('open')) { closeCart(); e.preventDefault(); }
      else if (mobileMenu && mobileMenu.classList.contains('open')) { closeMenu(); e.preventDefault(); }
      return;
    }
    if (e.key !== 'Tab') return;
    if (isAdminOpen) trapFocus(e, adminPanel);
    else if (quickShell && quickShell.classList.contains('open')) trapFocus(e, quickDialog);
    else if (cartShell && cartShell.classList.contains('open')) trapFocus(e, cartPanel);
    else if (mobileMenu && mobileMenu.classList.contains('open')) trapFocus(e, mobileMenu);
  });

  /* ───────────── 23. Cross-tab sync ───────────── */
  window.addEventListener('storage', (e) => {
    if (e.key === CATALOG_KEY || e.key === null) {
      catalog = loadStoredCatalog();
      reindex();
      ensureAdminSelection();
      applyCatalog();
      if (adminOpen && adminPanel && adminShell && adminShell.classList.contains('open')) {
        adminAuthed = readAdminSession() && adminAuthed;
        if (!adminAuthed) renderAdmin();
        else renderAdmin();
      }
    } else if (e.key === CART_KEY) {
      loadCart();
      renderCart();
    } else if (e.key === PROMO_KEY) {
      loadPromo();
      renderCart();
    }
  });

  /* ───────────── 24. Scroll engine listeners & motion preference ───────────── */
  window.addEventListener('scroll', requestScrollUpdate, { passive: true });
  window.addEventListener('resize', debounce(scheduleMeasure, 140), { passive: true });
  window.addEventListener('load', scheduleMeasure);
  if (typeof mqReduce.addEventListener === 'function') mqReduce.addEventListener('change', onMotionChange);
  else if (typeof mqReduce.addListener === 'function') mqReduce.addListener(onMotionChange);

  /* ───────────── 25. Boot ───────────── */
  applyCatalog();
  initHeroTilt();
  initPauseObservers();
  scheduleMeasure();
  requestAnimationFrame(() => scheduleMeasure());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleMeasure).catch(() => {});
  setTimeout(scheduleMeasure, 300);

  let hashStudioTimer = 0;
  function checkStudioHash() {
    if (location.hash !== '#studio') return;
    clearTimeout(hashStudioTimer);
    hashStudioTimer = setTimeout(() => {
      if (location.hash === '#studio' && !(adminShell && adminShell.classList.contains('open'))) openAdmin();
    }, reduce ? 0 : 1150);
  }
  window.addEventListener('hashchange', () => { if (location.hash === '#studio') openAdmin(); });
  checkStudioHash();
})();
