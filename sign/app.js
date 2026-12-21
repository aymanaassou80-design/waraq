/* ورق — أداة توقيع PDF. كلشي كيدور فالمتصفح: pdf.js كيعرض، pdf-lib كيكتب. */
'use strict';

(function () {
  const $ = (s) => document.querySelector(s);
  const LS_KEY = 'waraq.sign.v1';

  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';

  const S = {
    bytes: null,      // نسخة أصلية من الملف (pdf-lib)
    doc: null,        // مستند pdf.js
    num: 0,
    page: 1,
    pageW: 0, pageH: 0,
    pxPerPt: 1,
    cssW: 0,
    placements: [],   // {id, page, cx, cy, w, h, rot, src, aspect}
    selId: null,
    block: null,      // {dataUrl, aspect}
    saved: null,
    font: 'script',
    photo: null,      // {img, w, h, data}
    renderToken: 0,
    fileName: 'document'
  };

  const uid = () => Math.random().toString(36).slice(2, 9);

  /* =========================================================
     1. تحميل الملف والعرض
     ========================================================= */

  function showErr(msg) {
    const el = $('#load-err');
    el.textContent = msg;
    el.hidden = false;
  }

  async function loadFile(file) {
    if (!file) return;
    $('#load-err').hidden = true;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      showErr('هاد الملف ماشي PDF. اختار ملف بينتهي بـ .pdf');
      return;
    }
    if (file.size > 120 * 1024 * 1024) {
      showErr('الملف كبير بزاف (فوق 120 ميغا).');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      S.bytes = bytes;
      S.doc = doc;
      S.num = doc.numPages;
      S.page = 1;
      S.placements = [];
      S.selId = null;
      S.fileName = (file.name || 'document').replace(/\.pdf$/i, '');
      $('#pagecount').textContent = String(S.num);
      $('#pageno').value = '1';
      $('#pageno').max = String(S.num);
      $('#work').hidden = false;
      $('#load-card').classList.add('is-loaded');
      await renderPage(1);
      updateSelBar();
      updateSaveState();
      $('#work').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      console.error(err);
      showErr(err && err.name === 'PasswordException'
        ? 'الملف محمي بكلمة سر. حلّو عاد حمّلو.'
        : 'ما قدرناش نقراو هاد الـPDF. واش الملف صحيح؟');
    }
  }

  function stageWidth() {
    const stage = $('#stage');
    const cs = getComputedStyle(stage);
    const pad = parseFloat(cs.paddingInlineStart) + parseFloat(cs.paddingInlineEnd);
    return Math.max(200, stage.clientWidth - pad);
  }

  async function renderPage(n) {
    if (!S.doc) return;
    n = Math.min(Math.max(1, n | 0), S.num);
    S.page = n;
    $('#pageno').value = String(n);
    const token = ++S.renderToken;
    const loading = $('#page-loading');
    loading.hidden = false;
    try {
      const page = await S.doc.getPage(n);
      if (token !== S.renderToken) return;
      const base = page.getViewport({ scale: 1 });
      S.pageW = base.width;
      S.pageH = base.height;

      const cssW = stageWidth();
      S.cssW = cssW;
      S.pxPerPt = cssW / S.pageW;

      const ratio = Math.min(2, window.devicePixelRatio || 1);
      let scale = (cssW * ratio) / S.pageW;
      // سقف للبكسلات باش الهاتف ما يتقلش
      const maxPx = 2400;
      if (S.pageW * scale > maxPx) scale = maxPx / S.pageW;

      const vp = page.getViewport({ scale });
      const canvas = $('#page');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      canvas.style.width = cssW + 'px';
      canvas.style.height = (cssW * S.pageH / S.pageW) + 'px';
      const holder = $('#page-holder');
      holder.style.width = cssW + 'px';
      holder.style.height = (cssW * S.pageH / S.pageW) + 'px';

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      if (token !== S.renderToken) return;
      layoutOverlay();
    } catch (err) {
      console.error(err);
      showErr('ما قدرناش نعرضو هاد الصفحة.');
    } finally {
      if (token === S.renderToken) loading.hidden = true;
    }
  }

  /* =========================================================
     2. التوقيعات فوق الصفحة: عرض، سحب، تحجيم، دوران
     ========================================================= */

  function placementById(id) {
    return S.placements.find((p) => p.id === id) || null;
  }

  function layoutOverlay() {
    const ov = $('#overlay');
    ov.innerHTML = '';
    S.placements.filter((p) => p.page === S.page).forEach((p) => {
      const el = document.createElement('div');
      el.className = 'sign-block' + (p.id === S.selId ? ' is-sel' : '');
      el.dataset.id = p.id;
      el.style.left = ((p.cx - p.w / 2) * S.pxPerPt) + 'px';
      el.style.top = ((p.cy - p.h / 2) * S.pxPerPt) + 'px';
      el.style.width = (p.w * S.pxPerPt) + 'px';
      el.style.height = (p.h * S.pxPerPt) + 'px';
      el.style.transform = 'rotate(' + p.rot + 'deg)';

      const img = document.createElement('img');
      img.src = p.src;
      img.alt = 'توقيع';
      el.appendChild(img);

      const hs = document.createElement('span');
      hs.className = 'h h--size';
      hs.setAttribute('aria-hidden', 'true');
      el.appendChild(hs);

      const hr = document.createElement('span');
      hr.className = 'h h--rot';
      hr.setAttribute('aria-hidden', 'true');
      el.appendChild(hr);

      ov.appendChild(el);
      bindBlock(el, p);
    });
  }

  function selectPlacement(id) {
    S.selId = id;
    document.querySelectorAll('.sign-block').forEach((el) => {
      el.classList.toggle('is-sel', el.dataset.id === id);
    });
    updateSelBar();
  }

  function updateSelBar() {
    const p = S.selId ? placementById(S.selId) : null;
    $('#sel-bar').hidden = !p;
    if (p) {
      $('#stage-hint').textContent = 'اسحب التوقيع باش تحرّكو، الزاوية لتحت باش تكبّرو، والدائرة فوق باش تدوّرو.';
    }
  }

  function bindBlock(el, p) {
    const sizeH = el.querySelector('.h--size');
    const rotH = el.querySelector('.h--rot');

    el.addEventListener('pointerdown', (e) => {
      if (e.target === sizeH || e.target === rotH) return;
      e.preventDefault();
      selectPlacement(p.id);
      const rect = el.getBoundingClientRect();
      const startX = e.clientX, startY = e.clientY;
      const cx0 = p.cx, cy0 = p.cy;
      el.setPointerCapture(e.pointerId);
      el.style.cursor = 'grabbing';
      const move = (ev) => {
        p.cx = cx0 + (ev.clientX - startX) / S.pxPerPt;
        p.cy = cy0 + (ev.clientY - startY) / S.pxPerPt;
        p.cx = Math.min(Math.max(p.cx, 0), S.pageW);
        p.cy = Math.min(Math.max(p.cy, 0), S.pageH);
        el.style.left = ((p.cx - p.w / 2) * S.pxPerPt) + 'px';
        el.style.top = ((p.cy - p.h / 2) * S.pxPerPt) + 'px';
      };
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.style.cursor = '';
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      void rect;
    });

    sizeH.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectPlacement(p.id);
      const holder = $('#page-holder').getBoundingClientRect();
      const centerX = holder.left + p.cx * S.pxPerPt;
      const centerY = holder.top + p.cy * S.pxPerPt;
      const d0 = Math.hypot(e.clientX - centerX, e.clientY - centerY);
      const w0 = p.w;
      sizeH.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const d = Math.hypot(ev.clientX - centerX, ev.clientY - centerY);
        if (d0 < 8) return;
        let w = w0 * (d / d0);
        w = Math.min(Math.max(w, 12), S.pageW * 1.4);
        p.w = w;
        p.h = w / p.aspect;
        el.style.width = (p.w * S.pxPerPt) + 'px';
        el.style.height = (p.h * S.pxPerPt) + 'px';
        el.style.left = ((p.cx - p.w / 2) * S.pxPerPt) + 'px';
        el.style.top = ((p.cy - p.h / 2) * S.pxPerPt) + 'px';
      };
      const up = () => {
        sizeH.removeEventListener('pointermove', move);
        sizeH.removeEventListener('pointerup', up);
        sizeH.removeEventListener('pointercancel', up);
      };
      sizeH.addEventListener('pointermove', move);
      sizeH.addEventListener('pointerup', up);
      sizeH.addEventListener('pointercancel', up);
    });

    rotH.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectPlacement(p.id);
      const holder = $('#page-holder').getBoundingClientRect();
      const centerX = holder.left + p.cx * S.pxPerPt;
      const centerY = holder.top + p.cy * S.pxPerPt;
      const a0 = Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180 / Math.PI;
      const r0 = p.rot;
      rotH.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const a = Math.atan2(ev.clientY - centerY, ev.clientX - centerX) * 180 / Math.PI;
        let r = r0 + (a - a0);
        if (ev.shiftKey) r = Math.round(r / 15) * 15;
        p.rot = r;
        el.style.transform = 'rotate(' + r + 'deg)';
      };
      const up = () => {
        rotH.removeEventListener('pointermove', move);
        rotH.removeEventListener('pointerup', up);
        rotH.removeEventListener('pointercancel', up);
        // تنعيم للزوايا القريبة من المضاعفات
        const near = Math.round(p.rot / 15) * 15;
        if (Math.abs(p.rot - near) < 3) {
          p.rot = near;
          el.style.transform = 'rotate(' + near + 'deg)';
        }
      };
      rotH.addEventListener('pointermove', move);
      rotH.addEventListener('pointerup', up);
      rotH.addEventListener('pointercancel', up);
    });
  }

  function addPlacement(pageNum, src, aspect) {
    const w = Math.min(S.pageW * 0.34, 220);
    const h = w / aspect;
    const p = {
      id: uid(),
      page: pageNum,
      cx: S.pageW * 0.5,
      cy: S.pageH - h / 2 - S.pageH * 0.12,
      w: w,
      h: h,
      rot: 0,
      src: src,
      aspect: aspect
    };
    S.placements.push(p);
    if (pageNum !== S.page) {
      renderPage(pageNum).then(() => selectPlacement(p.id));
    } else {
      layoutOverlay();
      selectPlacement(p.id);
      const el = document.querySelector('.sign-block[data-id="' + p.id + '"]');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    updateSaveState();
    return p;
  }

  function updateSaveState() {
    const n = S.placements.length;
    const btn = $('#save');
    btn.disabled = n === 0;
    const pages = new Set(S.placements.map((p) => p.page));
    $('#save-note').textContent = n === 0
      ? 'بلا توقيع حتى دابا.'
      : (n === 1 ? 'توقيع واحد' : n + ' توقيعات') + ' فـ' + pages.size + ' صفحة.';
  }

  /* =========================================================
     3. صناعة التوقيع: رسم، كتابة، صورة
     ========================================================= */

  const FONT_STACKS = {
    script: { family: 'WaraqScript', weight: 700, fallback: 'cursive' },
    vibes: { family: 'WaraqVibes', weight: 400, fallback: 'cursive' },
    arabic: { family: 'WaraqAmiri', weight: 700, fallback: 'serif' }
  };

  function canvasFont(key, size) {
    const f = FONT_STACKS[key] || FONT_STACKS.script;
    return f.weight + ' ' + size + 'px "' + f.family + '", ' + f.fallback;
  }

  /* --- تقليم canvas على حدود الحبر --- */
  function trimCanvas(src, pad) {
    pad = pad || 6;
    const w = src.width, h = src.height;
    const ctx = src.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad);
    maxY = Math.min(h - 1, maxY + pad);
    const out = document.createElement('canvas');
    out.width = maxX - minX + 1;
    out.height = maxY - minY + 1;
    out.getContext('2d').drawImage(src, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  /* --- لوحة الرسم --- */
  const draw = {
    canvas: null, ctx: null, ink: false, dpr: 3, pen: 3
  };

  function initDraw() {
    const c = $('#draw');
    draw.canvas = c;
    draw.ctx = c.getContext('2d');
    const setup = () => {
      const cssW = c.clientWidth || 320;
      const cssH = c.clientHeight || 170;
      // نحافظ على الحبر إلا كان
      let keep = null;
      if (draw.ink) {
        keep = document.createElement('canvas');
        keep.width = c.width; keep.height = c.height;
        keep.getContext('2d').drawImage(c, 0, 0);
      }
      c.width = Math.round(cssW * draw.dpr);
      c.height = Math.round(cssH * draw.dpr);
      const ctx = draw.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#101820';
      if (keep && draw.ink) {
        const sx = c.width / keep.width, sy = c.height / keep.height;
        ctx.save();
        ctx.setTransform(sx, 0, 0, sy, 0, 0);
        ctx.drawImage(keep, 0, 0);
        ctx.restore();
      }
    };
    setup();
    window.addEventListener('resize', debounce(setup, 250));

    let drawing = false, last = null;

    const pos = (e) => {
      const r = c.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
    };

    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      drawing = true;
      last = pos(e);
      const ctx = draw.ctx;
      ctx.lineWidth = draw.pen * draw.dpr;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(last.x + 0.01, last.y + 0.01);
      ctx.stroke();
    });

    c.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = pos(e);
      const ctx = draw.ctx;
      const mid = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
      ctx.quadraticCurveTo(last.x, last.y, mid.x, mid.y);
      ctx.stroke();
      last = p;
      if (!draw.ink) {
        draw.ink = true;
        c.parentElement.classList.add('has-ink');
      }
    });

    const end = () => {
      if (!drawing) return;
      drawing = false;
      if (draw.ink) scheduleRefresh();
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', end);

    $('#pen').addEventListener('input', (e) => { draw.pen = parseFloat(e.target.value) || 3; });
    $('#draw-clear').addEventListener('click', () => {
      draw.ctx.clearRect(0, 0, c.width, c.height);
      draw.ink = false;
      c.parentElement.classList.remove('has-ink');
      S.block = null;
      updatePreview();
    });
  }

  /* --- الكتابة --- */
  async function renderTyped(text, key) {
    if (!text.trim()) return null;
    const fam = FONT_STACKS[key] || FONT_STACKS.script;
    try { await document.fonts.load(canvasFont(key, 40)); } catch (e) { /* الخط الافتراضي */ }
    const size = 200;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    ctx.font = canvasFont(key, size);
    const m = ctx.measureText(text);
    const w = Math.ceil(m.width) + 60;
    const h = Math.ceil(size * 1.9);
    c.width = w; c.height = h;
    const ctx2 = c.getContext('2d');
    ctx2.font = canvasFont(key, size);
    ctx2.fillStyle = '#101820';
    ctx2.textBaseline = 'alphabetic';
    ctx2.fillText(text, 30, h * 0.72);
    return trimCanvas(c, 10);
  }

  /* --- صورة التوقيع: حيّد الخلفية --- */
  function loadPhoto(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('صورة ما قراتش')); };
      img.src = url;
    });
  }

  function photoToData(img) {
    const maxW = 1600;
    const sc = Math.min(1, maxW / img.naturalWidth);
    const w = Math.max(2, Math.round(img.naturalWidth * sc));
    const h = Math.max(2, Math.round(img.naturalHeight * sc));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    return { w: w, h: h, data: ctx.getImageData(0, 0, w, h) };
  }

  /* خلفية الورقة كتتقدّر محلياً (box blur على الإضاءة)، والحبر كيتقاس بالفرق.
     هادشي كيخدم مع الظلال والضوء غير المتساوي، ماشي غير مع أبيض صافي. */
  function cutBackground(src, cut) {
    const { w, h, data } = src;
    const px = data.data;
    const n = w * h;
    const lum = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      lum[i] = 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];
    }
    // integral image
    const W1 = w + 1;
    const I = new Float64Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      for (let x = 0; x < w; x++) {
        rowSum += lum[y * w + x];
        I[(y + 1) * W1 + (x + 1)] = I[y * W1 + (x + 1)] + rowSum;
      }
    }
    const r = Math.max(6, Math.round(Math.min(w, h) * 0.07));
    const t0 = 0.10 + (cut / 100) * 0.42;
    const t1 = Math.min(0.92, t0 + 0.22);
    const out = new Uint8ClampedArray(px.length);

    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sum = I[(y1 + 1) * W1 + (x1 + 1)] - I[y0 * W1 + (x1 + 1)] - I[(y1 + 1) * W1 + x0] + I[y0 * W1 + x0];
        let bg = sum / area;
        if (bg < 24) bg = 24;
        const i = y * w + x;
        const d = (bg - lum[i]) / bg;           // قداش الحبر غامق بالنسبة للورق
        let a;
        if (d <= t0) a = 0;
        else if (d >= t1) a = 1;
        else { const t = (d - t0) / (t1 - t0); a = t * t * (3 - 2 * t); }
        const j = i * 4;
        out[j] = px[j];
        out[j + 1] = px[j + 1];
        out[j + 2] = px[j + 2];
        out[j + 3] = Math.round(a * 255);
      }
    }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const id = ctx.createImageData(w, h);
    id.data.set(out);
    ctx.putImageData(id, 0, 0);
    return c;
  }

  async function setPhoto(file) {
    const img = await loadPhoto(file);
    S.photo = photoToData(img);
    renderPhotoCut();
  }

  function renderPhotoCut() {
    if (!S.photo) return;
    const cut = parseFloat($('#bg-cut').value) || 58;
    const full = cutBackground(S.photo, cut);
    const trimmed = trimCanvas(full, 8);
    if (!trimmed) {
      $('#photo-out').hidden = true;
      return;
    }
    S.photoCut = trimmed;
    $('#photo-img').src = trimmed.toDataURL('image/png');
    $('#photo-out').hidden = false;
    scheduleRefresh();
  }

  /* =========================================================
     4. تجميع البلوك (توقيع + سطر + تاريخ) وحفظو
     ========================================================= */

  function todayStr() {
    const d = new Date();
    const p = (x) => String(x).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function composeBlock(sig, opts) {
    const pad = Math.round(Math.max(8, sig.height * 0.06));
    const textSize = Math.round(Math.min(46, Math.max(15, sig.height * 0.19)));
    const dateSize = Math.round(textSize * 0.85);
    const tmp = document.createElement('canvas');
    const tctx = tmp.getContext('2d');
    const nameText = opts.showLine ? ('وقّعو: ' + (opts.name || '').trim()) : '';
    const dateText = opts.showDate ? todayStr() : '';

    tctx.font = '600 ' + textSize + 'px "Segoe UI",Tahoma,sans-serif';
    const nameW = nameText ? tctx.measureText(nameText).width : 0;
    tctx.font = '400 ' + Math.round(textSize * 0.92) + 'px "Segoe UI",Tahoma,sans-serif';
    const dateW = dateText ? tctx.measureText(dateText).width : 0;

    const contentW = Math.max(sig.width, nameW, dateW);
    const w = Math.ceil(contentW + pad * 2);
    const gap1 = nameText ? Math.max(8, Math.round(textSize * 0.45)) : 0;
    const gap2 = dateText ? Math.max(6, Math.round(dateSize * 0.45)) : 0;
    let h = pad + sig.height + pad;
    if (nameText) h += gap1 + textSize;
    if (dateText) h += gap2 + dateSize;

    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    let y = pad;

    ctx.drawImage(sig, Math.round((w - sig.width) / 2), y);
    y += sig.height;

    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    if (nameText) {
      y += gap1 + textSize * 0.78;
      ctx.font = '600 ' + textSize + 'px "Segoe UI",Tahoma,sans-serif';
      ctx.fillStyle = '#1b2a33';
      ctx.fillText(nameText, w / 2, y);
      y += textSize * 0.22;
    }
    if (dateText) {
      y += gap2 + dateSize * 0.78;
      ctx.font = '400 ' + dateSize + 'px "Segoe UI",Tahoma,sans-serif';
      ctx.fillStyle = '#54666d';
      ctx.direction = 'ltr';
      ctx.fillText(dateText, w / 2, y);
    }
    return c;
  }

  function currentTab() {
    const on = document.querySelector('.tab.on');
    return on ? on.dataset.tab : 'draw';
  }

  async function buildSignature() {
    const tab = currentTab();
    if (tab === 'draw') {
      if (!draw.ink) return null;
      return trimCanvas(draw.canvas, 10);
    }
    if (tab === 'type') {
      return renderTyped($('#type-text').value, S.font);
    }
    if (tab === 'upload') {
      return S.photoCut || null;
    }
    return null;
  }

  let refreshTimer = null;
  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshBlock, 180);
  }

  async function refreshBlock() {
    const sig = await buildSignature();
    if (!sig) {
      S.block = null;
      updatePreview();
      return;
    }
    const opts = {
      showLine: $('#opt-line').checked,
      name: $('#line-name').value,
      showDate: $('#opt-date').checked
    };
    const block = composeBlock(sig, opts);
    S.block = { dataUrl: block.toDataURL('image/png'), aspect: block.width / block.height };
    updatePreview();
    saveSignatureLocal();
  }

  function updatePreview() {
    const wrap = $('#preview-wrap');
    if (!S.block) {
      wrap.hidden = true;
    } else {
      $('#preview-img').src = S.block.dataUrl;
      wrap.hidden = false;
    }
    const on = !!S.block;
    $('#place').disabled = !on || !S.doc;
    $('#place-all').disabled = !on || !S.doc;
  }

  /* =========================================================
     5. التخزين فالجهاز
     ========================================================= */

  function saveSignatureLocal() {
    if (!S.block) return;
    try {
      let dataUrl = S.block.dataUrl;
      if (dataUrl.length > 2200000) return; // ما نعمروش localStorage
      localStorage.setItem(LS_KEY, JSON.stringify({ v: 1, png: dataUrl, at: Date.now() }));
    } catch (e) {
      console.warn('ما قدرناش نحفظو التوقيع فهاد الجهاز', e);
    }
  }

  function loadSignatureLocal() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !obj.png) return null;
      return obj;
    } catch (e) {
      return null;
    }
  }

  function clearSignatureLocal() {
    try { localStorage.removeItem(LS_KEY); } catch (e) { /* لا شي */ }
  }

  async function showSaved(obj) {
    S.saved = obj;
    const img = new Image();
    img.src = obj.png;
    await new Promise((res) => { img.onload = res; img.onerror = res; });
    $('#saved-img').src = obj.png;
    $('#saved').hidden = false;
    $('#sig-maker').hidden = true;
    $('#sig-reset').hidden = false;
    S.block = { dataUrl: obj.png, aspect: (img.naturalWidth || 4) / (img.naturalHeight || 1) };
    updatePreview();
  }

  function useSaved() {
    if (!S.saved) return;
    S.block = { dataUrl: S.saved.png, aspect: S.block ? S.block.aspect : 4 };
    const img = new Image();
    img.onload = () => {
      S.block.aspect = img.naturalWidth / img.naturalHeight;
      updatePreview();
    };
    img.src = S.saved.png;
    updatePreview();
    $('#saved').hidden = true;
    $('#sig-reset').hidden = false;
    $('#maker-hint').textContent = 'التوقيع المحفوظ جاهز. حطّه فالصفحة اللي بغيت.';
  }

  function deleteSaved() {
    if (!confirm('تمسح التوقيع المحفوظ من هاد الجهاز؟ ما غاديش تقدر ترجعو.')) return;
    clearSignatureLocal();
    S.saved = null;
    $('#saved').hidden = true;
    $('#sig-maker').hidden = false;
    $('#sig-reset').hidden = true;
    S.block = null;
    updatePreview();
    $('#maker-hint').textContent = 'تحفظ التوقيع فهاد الجهاز باش ما تعاودش من الأول.';
  }

  /* =========================================================
     6. تطبيق على عدة صفحات
     ========================================================= */

  function openPagesModal() {
    const p = S.selId ? placementById(S.selId) : null;
    if (!p) return;
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML =
      '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="m-title">' +
        '<h3 id="m-title">طبّق التوقيع على صفحات</h3>' +
        '<label class="check"><input type="radio" name="scope" value="all" checked><span>كل الصفحات (' + S.num + ')</span></label>' +
        '<label class="check"><input type="radio" name="scope" value="range"><span>صفحات من</span></label>' +
        '<div class="row range-row">' +
          '<input id="m-from" type="number" min="1" max="' + S.num + '" value="' + S.page + '" inputmode="numeric" aria-label="من صفحة">' +
          '<span>إلى</span>' +
          '<input id="m-to" type="number" min="1" max="' + S.num + '" value="' + S.num + '" inputmode="numeric" aria-label="إلى صفحة">' +
        '</div>' +
        '<div class="maker-actions">' +
          '<button class="btn" id="m-ok" type="button">طبّق</button>' +
          '<button class="btn btn--ghost" id="m-cancel" type="button">إلغاء</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(back);
    const close = () => back.remove();
    back.addEventListener('click', (e) => { if (e.target === back) close(); });
    back.querySelector('#m-cancel').addEventListener('click', close);
    back.querySelectorAll('input[name=scope]').forEach((r) => {
      r.addEventListener('change', () => {
        back.querySelector('.range-row').classList.toggle('is-off', r.value !== 'range' || !r.checked);
      });
    });
    back.querySelector('#m-ok').addEventListener('click', () => {
      const scope = back.querySelector('input[name=scope]:checked').value;
      let from = 1, to = S.num;
      if (scope === 'range') {
        from = Math.min(Math.max(1, parseInt(back.querySelector('#m-from').value, 10) || 1), S.num);
        to = Math.min(Math.max(from, parseInt(back.querySelector('#m-to').value, 10) || S.num), S.num);
      }
      const base = placementById(S.selId);
      for (let i = from; i <= to; i++) {
        if (i === p.page && base) continue;
        S.placements.push({
          id: uid(), page: i, cx: base.cx, cy: base.cy, w: base.w, h: base.h,
          rot: base.rot, src: base.src, aspect: base.aspect
        });
      }
      close();
      layoutOverlay();
      updateSaveState();
      $('#stage-hint').textContent = 'تطبّق التوقيع على ' + (to - from + 1) + ' صفحة.';
    });
  }

  /* =========================================================
     7. حفظ الـPDF
     ========================================================= */

  function dataUrlToBytes(dataUrl) {
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function savePdf() {
    if (!S.placements.length) return;
    const btn = $('#save');
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'كنحضّر الملف…';
    try {
      const { PDFDocument, degrees } = PDFLib;
      const doc = await PDFDocument.load(S.bytes, { updateMetadata: false });
      const pages = doc.getPages();
      const cache = new Map();

      for (const p of S.placements) {
        let img = cache.get(p.src);
        if (!img) {
          img = await doc.embedPng(dataUrlToBytes(p.src));
          cache.set(p.src, img);
        }
        const page = pages[p.page - 1];
        if (!page) continue;
        const W = page.getWidth(), H = page.getHeight();
        // الصفحة ممكن تكون مدوّرة (/Rotate) فالعرض؛ كنحوّلو من إحداثيات العرض للأصل
        const R = (((page.getRotation().angle % 360) + 360) % 360);
        let Cx, Cy;
        if (R === 90) { Cx = p.cy; Cy = p.cx; }
        else if (R === 180) { Cx = W - p.cx; Cy = p.cy; }
        else if (R === 270) { Cx = W - p.cy; Cy = H - p.cx; }
        else { Cx = p.cx; Cy = H - p.cy; }
        const phi = (R - p.rot) * Math.PI / 180;
        const x = Cx - (p.w / 2 * Math.cos(phi) - p.h / 2 * Math.sin(phi));
        const y = Cy - (p.w / 2 * Math.sin(phi) + p.h / 2 * Math.cos(phi));
        page.drawImage(img, { x: x, y: y, width: p.w, height: p.h, rotate: degrees(R - p.rot) });
      }

      const out = await doc.save();
      download(new Blob([out], { type: 'application/pdf' }), S.fileName + '-موقّع.pdf');
      $('#save-note').textContent = 'تحمّل الملف. شوفو فالتنزيلات.';
    } catch (err) {
      console.error(err);
      alert('ما قدرناش نحفظو الملف: ' + (err && err.message ? err.message : 'خطأ غير متوقع'));
    } finally {
      btn.innerHTML = label;
      btn.disabled = false;
    }
  }

  /* =========================================================
     8. الربط
     ========================================================= */

  function debounce(fn, ms) {
    let t = null;
    return function () {
      clearTimeout(t);
      const args = arguments, self = this;
      t = setTimeout(() => fn.apply(self, args), ms);
    };
  }

  function initTabs() {
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((t) => {
          t.classList.toggle('on', t === tab);
          t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        });
        ['draw', 'type', 'upload'].forEach((k) => {
          $('#tab-' + k).hidden = k !== tab.dataset.tab;
        });
        S.block = null;
        updatePreview();
        refreshBlock();
      });
    });
    document.querySelectorAll('.font-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.font-chip').forEach((c) => c.classList.toggle('on', c === chip));
        S.font = chip.dataset.font;
        const prev = $('#type-preview');
        prev.style.fontFamily = '"' + FONT_STACKS[S.font].family + '", ' + FONT_STACKS[S.font].fallback;
        refreshBlock();
      });
    });
  }

  function initInputs() {
    $('#file').addEventListener('change', (e) => loadFile(e.target.files[0]));

    const drop = $('#drop');
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => {
      e.preventDefault(); drop.classList.add('is-over');
    }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => {
      e.preventDefault(); drop.classList.remove('is-over');
    }));
    drop.addEventListener('drop', (e) => {
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadFile(f);
    });

    $('#type-text').addEventListener('input', (e) => {
      const v = e.target.value.trim();
      const prev = $('#type-preview');
      prev.textContent = v || '';
      prev.classList.toggle('ph', !v);
      if (!v) prev.textContent = 'الاسم غادي يبان هنا بخط التوقيع';
      prev.style.fontFamily = '"' + FONT_STACKS[S.font].family + '", ' + FONT_STACKS[S.font].fallback;
      scheduleRefresh();
    });

    $('#photo').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { await setPhoto(f); }
      catch (err) { alert('ما قدرناش نقراو الصورة. جرّب JPG ولا PNG.'); }
    });
    $('#bg-cut').addEventListener('input', debounce(renderPhotoCut, 120));

    $('#opt-line').addEventListener('change', (e) => {
      $('#line-name-field').hidden = !e.target.checked;
      refreshBlock();
    });
    $('#opt-date').addEventListener('change', refreshBlock);
    $('#line-name').addEventListener('input', debounce(refreshBlock, 250));

    $('#place').addEventListener('click', () => {
      if (!S.block) return;
      addPlacement(S.page, S.block.dataUrl, S.block.aspect);
    });
    $('#place-all').addEventListener('click', () => {
      if (!S.block) return;
      const base = { src: S.block.dataUrl, aspect: S.block.aspect };
      for (let i = 1; i <= S.num; i++) {
        const w = Math.min(S.pageW * 0.34, 220);
        const h = w / base.aspect;
        S.placements.push({
          id: uid(), page: i, cx: S.pageW * 0.5, cy: S.pageH - h / 2 - S.pageH * 0.12,
          w: w, h: h, rot: 0, src: base.src, aspect: base.aspect
        });
      }
      layoutOverlay();
      updateSaveState();
      $('#stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('#stage-hint').textContent = 'تطبّق التوقيع على ' + S.num + ' صفحة.';
    });

    $('#sel-del').addEventListener('click', () => {
      if (!S.selId) return;
      S.placements = S.placements.filter((p) => p.id !== S.selId);
      S.selId = null;
      layoutOverlay();
      updateSelBar();
      updateSaveState();
    });
    $('#sel-center').addEventListener('click', () => {
      const p = S.selId && placementById(S.selId);
      if (!p) return;
      p.cx = S.pageW / 2;
      p.cy = S.pageH / 2;
      layoutOverlay();
    });
    $('#sel-pages').addEventListener('click', openPagesModal);

    $('#prev').addEventListener('click', () => { if (S.page > 1) renderPage(S.page - 1); });
    $('#next').addEventListener('click', () => { if (S.page < S.num) renderPage(S.page + 1); });
    $('#pageno').addEventListener('change', (e) => renderPage(parseInt(e.target.value, 10) || 1));

    $('#save').addEventListener('click', savePdf);

    $('#saved-use').addEventListener('click', useSaved);
    $('#saved-del').addEventListener('click', deleteSaved);
    $('#sig-reset').addEventListener('click', () => {
      $('#saved').hidden = true;
      $('#sig-maker').hidden = false;
      $('#sig-reset').hidden = true;
      S.block = null;
      updatePreview();
    });

    window.addEventListener('resize', debounce(() => { if (S.doc) renderPage(S.page); }, 250));

    document.addEventListener('keydown', (e) => {
      if (!S.selId) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const p = placementById(S.selId);
      if (!p) return;
      const step = e.shiftKey ? 10 : 1;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        $('#sel-del').click();
      } else if (e.key === 'ArrowLeft') { p.cx -= step; layoutOverlay(); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { p.cx += step; layoutOverlay(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { p.cy -= step; layoutOverlay(); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { p.cy += step; layoutOverlay(); e.preventDefault(); }
    });
  }

  function init() {
    initTabs();
    initDraw();
    initInputs();
    const saved = loadSignatureLocal();
    if (saved) showSaved(saved);
    updatePreview();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
