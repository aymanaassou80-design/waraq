/* ورق — ضغط الصور: منطق الصفحة.
   كل شي محلي: الملفات كتبقى فالمتصفح، والعامل (worker.js) كيدير التقيل. */

(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var el = {
    drop: $('drop'), file: $('file'), settings: $('settings'), queue: $('queue'),
    list: $('list'), status: $('status'), toast: $('toast'),
    zip: $('btn-zip'), clear: $('btn-clear'),
    modeSeg: $('mode-seg'), quality: $('quality'), qualityOut: $('quality-out'),
    maxdim: $('maxdim'), maxdimOut: $('maxdim-out'),
    targetkb: $('targetkb'), targetkbOut: $('targetkb-out'),
    format: $('format'), bgField: $('bg-field'), bgOn: $('bg-on'),
    bgControls: $('bg-controls'), bgTol: $('bg-tol'), bgTolOut: $('bg-tol-out')
  };

  var items = [];
  var seq = 0;
  var worker = null;
  var jobs = {};
  var running = false;
  var webpOK = null;

  var ACCEPT = /^image\//;
  var HEIC = /\.(heic|heif)$/i;

  /* ---------- مساعدات ---------- */

  var LRI = '\u2066', PDI = '\u2069';
  function iso(s) { return LRI + s + PDI; }

  function fmtSize(b) {
    if (b == null) return '—';
    if (b >= 1048576) return iso((b / 1048576).toFixed(2).replace('.', ',') + ' MB');
    return iso(Math.max(1, Math.round(b / 1024)) + ' KB');
  }

  function fmtDim(w, h) { return iso(w + '×' + h); }

  function pct(before, after) {
    if (!before) return 0;
    return Math.round((1 - after / before) * 100);
  }

  function extOf(type) {
    if (type === 'image/jpeg') return 'jpg';
    if (type === 'image/png') return 'png';
    if (type === 'image/webp') return 'webp';
    return 'jpg';
  }

  function baseName(name) {
    return name.replace(/\.[^.]+$/, '');
  }

  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('on'); }, 4200);
  }

  function supportWebp() {
    if (webpOK !== null) return Promise.resolve(webpOK);
    var c = document.createElement('canvas');
    c.width = c.height = 1;
    return new Promise(function (res) {
      c.toBlob(function (b) {
        webpOK = !!b && b.type === 'image/webp';
        res(webpOK);
      }, 'image/webp', 0.8);
    });
  }

  /* ---------- الإعدادات ---------- */

  function currentMode() {
    var on = el.modeSeg.querySelector('button.on');
    return on ? on.dataset.mode : 'quality';
  }

  function globalPlan() {
    var mode = currentMode();
    return {
      mode: mode,
      quality: +el.quality.value / 100,
      maxDim: +el.maxdim.value,
      targetBytes: +el.targetkb.value * 1024,
      format: el.format.value === 'same' ? null : el.format.value,
      bg: el.bgOn.checked,
      bgTolerance: +el.bgTol.value
    };
  }

  function planSummary(plan) {
    if (plan.mode === 'size') return 'أقل من ' + iso(Math.round(plan.targetBytes / 1024) + ' KB');
    if (plan.mode === 'dim') return 'أقصى ' + iso(plan.maxDim + 'px');
    return 'جودة ' + iso(Math.round(plan.quality * 100) + '%');
  }

  function syncModePanels() {
    var mode = currentMode();
    document.querySelectorAll('#settings .mode-panel').forEach(function (p) {
      p.hidden = p.dataset.panel !== mode;
    });
    el.qualityOut.textContent = el.quality.value;
    el.maxdimOut.textContent = el.maxdim.value;
    el.targetkbOut.textContent = el.targetkb.value;
    el.bgTolOut.textContent = el.bgTol.value;

    var fmt = el.format.value;
    el.bgField.hidden = fmt !== 'image/png';
    el.bgControls.hidden = !el.bgOn.checked;
  }

  /* ---------- إضافة الصور ---------- */

  function addFiles(fileList) {
    if (!supported()) { showUnsupported(); toast('المتصفح ما كيدعمش المعالجة داخل الصفحة. حدّثو وعاود جرّب.'); return; }
    var added = 0, skipped = 0;

    Array.prototype.forEach.call(fileList, function (f) {
      var isImg = ACCEPT.test(f.type) || HEIC.test(f.name);
      if (!isImg) { skipped++; return; }
      if (f.size === 0) { skipped++; return; }
      if (items.length >= 40) { toast('حد أقصى 40 صورة فمرة وحدة.'); return; }

      var item = {
        id: ++seq,
        file: f,
        name: f.name,
        size: f.size,
        type: f.type || (HEIC.test(f.name) ? 'image/heic' : ''),
        beforeURL: null,
        afterURL: null,
        plan: globalPlan(),
        custom: false,
        status: 'waiting',
        result: null,
        error: null
      };
      items.push(item);
      added++;
    });

    if (skipped) toast(skipped + ' ملف تخطيناه: ماشي صورة.');
    if (added) {
      el.settings.hidden = false;
      el.queue.hidden = false;
      render();
      drain();
    }
  }

  /* ---------- العرض ---------- */

  function badgeFor(item) {
    if (item.status === 'waiting') return '<span class="badge badge--flat">فالانتظار</span>';
    if (item.status === 'working') return '<span class="badge badge--flat"><span class="spinner"></span>كيضغط</span>';
    if (item.status === 'error') return '<span class="badge badge--bad">ما قدرناش</span>';
    if (!item.result) return '';
    if (item.result.passthrough) return '<span class="badge badge--flat">بلا تبديل</span>';
    var p = pct(item.size, item.result.blob.size);
    if (p >= 1) return '<span class="badge">' + iso('−' + p + '%') + '</span>';
    return '<span class="badge badge--bad">' + iso('+' + Math.abs(p) + '%') + '</span>';
  }

  function subFor(item) {
    if (item.status === 'error') {
      if (item.error === 'noworker') return 'المتصفح ما قدرش يشغّل المعالجة. حدّث المتصفح وعاود جرّب.';
      return item.error === 'decode'
        ? 'المتصفح ما قدرش يقرا هاد الملف. إلا كانت HEIC، حوّلها لـJPG من الهاتف ولا من أداة تحويل.'
        : 'وقع مشكل فالمعالجة. جرّب صورة أخرى.';
    }
    if (item.status === 'working' && item.stage === 'bg') return 'كيحيد الخلفية…';
    if (item.status === 'waiting') return 'فالانتظار…';
    if (!item.result) return '';
    if (item.result.passthrough) {
      if (item.result.reason === 'already-under') return 'الصورة أصلًا تحت الهدف، ما عاودناش ضغطناها.';
      if (item.result.reason === 'bigger') return 'إعادة الضغط كبرات الملف، خلّينا النسخة الأصلية.';
      if (item.result.reason === 'png') return 'PNG ما كيتضغطش بالجودة: صغّر المقاس ولا حوّلها لـJPG/WebP باش تنقص الحجم.';
      return 'ما كان حتى تبديل مطلوب، الملف خرج بحال ما هو.';
    }
    var r = item.result;
    var bits = [fmtSize(r.blob.size)];
    if (r.width && r.height) bits.push(fmtDim(r.width, r.height));
    if (r.quality) bits.push('جودة ' + iso(Math.round(r.quality * 100) + '%'));
    if (r.over) bits.push('ما وصلناش للهدف');
    if (r.blob.type === 'image/png') bits.push('PNG ما كيستافدش من الجودة');
    if (r.transparent) bits.push('خلفية شفافة');
    if (r.fromHeic) bits.push('HEIC → JPG');
    return bits.join(' · ');
  }

  function figHTML(item, which) {
    if (which === 'before') {
      var inner = item.beforeURL
        ? '<img src="' + item.beforeURL + '" alt="الصورة الأصلية" loading="lazy" decoding="async">'
        : '<span class="nofile">' + (item.status === 'error' ? 'ما قدرناش نعرضوها' : '…') + '</span>';
      return '<figure><div class="thumb">' + inner + '</div>' +
        '<figcaption><b>' + fmtSize(item.size) + '</b>' +
        (item.result && item.result.srcWidth ? fmtDim(item.result.srcWidth, item.result.srcHeight) : 'الأصل') +
        '</figcaption></figure>';
    }
    var r = item.result;
    var after = r && r.blob
      ? '<img src="' + item.afterURL + '" alt="الصورة بعد الضغط" loading="lazy" decoding="async">'
      : '<span class="nofile">' + (item.status === 'working' ? 'كيضغط…' : '—') + '</span>';
    var cap = r && r.blob
      ? '<b>' + fmtSize(r.blob.size) + '</b>' + fmtDim(r.width, r.height)
      : '<b>—</b>' + (item.status === 'error' ? 'فشل' : 'بعد');
    return '<figure><div class="thumb' + (r && r.transparent ? ' alpha-grid' : '') + '">' +
      after + '</div><figcaption>' + cap + '</figcaption></figure>';
  }

  function itemHTML(item) {
    var ready = item.status === 'done' && item.result && item.result.blob;
    var dl = ready ? ' download="' + escapeAttr(outName(item)) + '" href="' + item.afterURL + '"' : ' aria-disabled="true"';

    return '' +
      '<article class="item" data-id="' + item.id + '">' +
        '<div class="item-head">' +
          '<div>' +
            '<p class="item-name">' + escapeHTML(bidiName(item.name)) + '</p>' +
            '<p class="item-sub">' + escapeHTML(subFor(item)) + '</p>' +
          '</div>' +
          badgeFor(item) +
        '</div>' +
        '<div class="compare">' + figHTML(item, 'before') + figHTML(item, 'after') + '</div>' +
        '<div class="item-actions">' +
          '<a class="btn btn--ghost" id="dl-' + item.id + '"' + dl + '>تحميل</a>' +
          '<button type="button" class="link" data-act="remove">حذف</button>' +
        '</div>' +
        '<details class="item-more"><summary>إعدادات هاد الصورة</summary>' +
          '<div class="seg" data-per-mode="' + item.id + '">' +
            '<button type="button" data-mode="quality"' + (item.plan.mode === 'quality' ? ' class="on"' : '') + '>جودة</button>' +
            '<button type="button" data-mode="dim"' + (item.plan.mode === 'dim' ? ' class="on"' : '') + '>مقاس</button>' +
            '<button type="button" data-mode="size"' + (item.plan.mode === 'size' ? ' class="on"' : '') + '>حجم</button>' +
          '</div>' +
          '<div class="field"><label for="pv-' + item.id + '">الهدف: ' + escapeHTML(planSummary(item.plan)) + '</label>' +
            '<input type="range" id="pv-' + item.id + '" data-per-value="' + item.id + '" ' + rangeAttrs(item.plan) + '>' +
          '</div>' +
        '</details>' +
      '</article>';
  }

  function rangeAttrs(plan) {
    if (plan.mode === 'size') return 'min="20" max="2000" step="10" value="' + Math.round(plan.targetBytes / 1024) + '"';
    if (plan.mode === 'dim') return 'min="640" max="4096" step="64" value="' + plan.maxDim + '"';
    return 'min="30" max="95" step="5" value="' + Math.round(plan.quality * 100) + '"';
  }

  /* الاسم فالاتجاه RTL: كنحطو علامة LRM قبل النقطة باش الامتداد يبان فبلاصتو */
  function bidiName(name) {
    return String(name).replace(/\.([A-Za-z0-9]{1,6})$/, '\u200E.$1');
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function escapeAttr(s) { return escapeHTML(s); }

  function outName(item) {
    var r = item.result;
    var ext = r && r.blob ? extOf(r.blob.type) : extOf(item.type);
    return baseName(item.name) + '-min.' + ext;
  }

  function render() {
    var html = '';
    for (var i = 0; i < items.length; i++) html += itemHTML(items[i]);
    el.list.innerHTML = html;
    updateStatus();
  }

  function updateStatus() {
    var done = items.filter(function (i) { return i.status === 'done'; }).length;
    var failed = items.filter(function (i) { return i.status === 'error'; }).length;
    var total = items.length;
    var before = 0, after = 0;

    items.forEach(function (i) {
      if (i.status === 'done') {
        before += i.size;
        after += i.result && i.result.blob ? i.result.blob.size : i.size;
      }
    });

    if (running) {
      el.status.textContent = 'كيضغط… ' + (done + failed) + '/' + total;
    } else if (done || failed) {
      var saved = before ? Math.round((1 - after / before) * 100) : 0;
      el.status.textContent = done + ' صورة واجدة · ' + fmtSize(before) + ' ← ' + fmtSize(after) +
        ' (' + iso('−' + saved + '%') + ')' + (failed ? ' · ' + failed + ' فشلو' : '');
    } else {
      el.status.textContent = '';
    }
    el.zip.disabled = !items.some(function (i) { return i.status === 'done' && i.result && i.result.blob; });
  }

  window.__waraq = { items: function () { return items; } };

  /* ---------- العامل (worker) ---------- */

  var jobSeq = 0;

  function getWorker() {
    if (worker) return worker;
    try {
      worker = new Worker('worker.js');
      worker.onmessage = onWorkerMessage;
      worker.onerror = function () {
        Object.keys(jobs).forEach(function (id) {
          jobs[id].resolve({ error: 'worker' });
          delete jobs[id];
        });
      };
    } catch (e) {
      worker = null;
    }
    return worker;
  }

  function onWorkerMessage(ev) {
    var m = ev.data;
    var job = jobs[m.id];
    if (!job) return;
    if (m.stage) { job.item.stage = m.stage; patchItem(job.item); return; }
    delete jobs[m.id];
    job.resolve(m);
  }

  function runJob(item) {
    var w = getWorker();
    if (!w) return Promise.resolve({ error: 'noworker' });
    var id = item.id + '-' + (++jobSeq);
    var plan = item.plan;

    return new Promise(function (resolve) {
      jobs[id] = { item: item, resolve: resolve };
      w.postMessage({
        id: id,
        file: item.file,
        originalType: item.type,
        originalSize: item.size,
        plan: {
          mode: plan.mode,
          quality: plan.quality,
          maxDim: plan.maxDim,
          targetBytes: plan.targetBytes,
          format: plan.format,
          bg: plan.bg,
          bgTolerance: plan.bgTolerance
        }
      });
    });
  }

  /* ---------- المعالجة ---------- */

  function processItem(item) {
    item.status = 'working';
    item.stage = '';
    item.error = null;
    if (!item.beforeURL) item.beforeURL = URL.createObjectURL(item.file);
    patchItem(item);
    updateStatus();

    return runJob(item).then(function (m) {
      if (m.error) {
        item.status = 'error';
        item.error = m.error;
        item.result = null;
      } else if (m.passthrough) {
        item.status = 'done';
        if (item.afterURL && item.afterURL !== item.beforeURL) URL.revokeObjectURL(item.afterURL);
        item.afterURL = item.beforeURL;
        item.result = {
          passthrough: true, reason: m.reason, blob: item.file,
          width: m.width, height: m.height, srcWidth: m.width, srcHeight: m.height,
          quality: m.quality || null
        };
      } else {
        if (item.afterURL && item.afterURL !== item.beforeURL) URL.revokeObjectURL(item.afterURL);
        item.afterURL = URL.createObjectURL(m.blob);
        item.status = 'done';
        item.result = {
          blob: m.blob, width: m.width, height: m.height,
          srcWidth: m.srcWidth, srcHeight: m.srcHeight,
          quality: m.quality, over: m.over, type: m.type,
          transparent: !!m.transparent,
          fromHeic: /heic|heif/i.test(item.type || '') && m.type === 'image/jpeg'
        };
      }
      patchItem(item);
      updateStatus();
    });
  }

  function drain() {
    if (running) return;
    running = true;
    updateStatus();

    function step() {
      var next = null;
      for (var i = 0; i < items.length; i++) {
        if (items[i].status === 'waiting') { next = items[i]; break; }
      }
      if (!next) { running = false; updateStatus(); return; }
      processItem(next).then(step, step);
    }
    step();
  }

  function patchItem(item) {
    var node = el.list.querySelector('.item[data-id="' + item.id + '"]');
    if (!node) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = itemHTML(item);
    var fresh = tmp.firstElementChild;
    if (fresh) node.replaceWith(fresh);
  }

  /* ---------- التحميل ---------- */

  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  function uniqueName(item, used) {
    var base = outName(item);
    var name = base, n = 2;
    while (used[name]) {
      name = base.replace(/(\.[^.]+)$/, '-' + n + '$1');
      n++;
    }
    used[name] = true;
    return name;
  }

  function downloadZip() {
    var ready = items.filter(function (i) {
      return i.status === 'done' && i.result && i.result.blob;
    });
    if (!ready.length) { toast('ما كاين حتى صورة واجدة.'); return; }

    var used = {};
    var entries = ready.map(function (i) {
      return { name: uniqueName(i, used), blob: i.result.blob };
    });

    el.zip.disabled = true;
    el.zip.textContent = 'كيتصاوب ZIP…';

    WaraqZip.create(entries).then(function (blob) {
      var d = new Date();
      var stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      saveBlob(blob, 'waraq-sowar-' + stamp + '.zip');
      el.zip.textContent = 'تحميل الكل (ZIP)';
      updateStatus();
      toast('ZIP واجد: ' + entries.length + ' صورة · ' + fmtSize(blob.size));
    }).catch(function () {
      el.zip.textContent = 'تحميل الكل (ZIP)';
      updateStatus();
      toast('ما قدرناش نصاوبو ZIP.');
    });
  }

  /* ---------- الأحداث ---------- */

  function applyGlobal() {
    var plan = globalPlan();
    items.forEach(function (i) {
      if (!i.custom) {
        i.plan = plan;
        if (i.status !== 'working') i.status = 'waiting';
      }
    });
    render();
    drain();
  }

  var applyTimer = null;
  function applyGlobalSoon() {
    clearTimeout(applyTimer);
    applyTimer = setTimeout(applyGlobal, 220);
  }

  el.drop.addEventListener('click', function () { el.file.click(); });
  el.drop.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.file.click(); }
  });
  el.file.addEventListener('change', function () {
    if (el.file.files && el.file.files.length) addFiles(el.file.files);
    el.file.value = '';
  });

  ['dragenter', 'dragover'].forEach(function (ev) {
    el.drop.addEventListener(ev, function (e) {
      e.preventDefault();
      el.drop.classList.add('is-over');
    });
  });
  ['dragleave', 'dragend'].forEach(function (ev) {
    el.drop.addEventListener(ev, function () { el.drop.classList.remove('is-over'); });
  });
  el.drop.addEventListener('drop', function (e) {
    e.preventDefault();
    el.drop.classList.remove('is-over');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      addFiles(e.dataTransfer.files);
    }
  });
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) { e.preventDefault(); });

  el.modeSeg.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-mode]');
    if (!b) return;
    el.modeSeg.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); });
    b.classList.add('on');
    syncModePanels();
    applyGlobal();
  });

  [el.quality, el.maxdim, el.targetkb].forEach(function (input) {
    input.addEventListener('input', function () { syncModePanels(); applyGlobalSoon(); });
  });

  el.format.addEventListener('change', function () {
    if (el.format.value === 'image/png') {
      toast('PNG ماشي مناسب للصور الفوتوغرافية: الحجم غالبًا كيكبر. استعمل JPG ولا WebP.');
    }
    syncModePanels();
    applyGlobal();
  });

  el.bgOn.addEventListener('change', function () { syncModePanels(); applyGlobal(); });
  el.bgTol.addEventListener('input', function () { syncModePanels(); applyGlobalSoon(); });

  el.zip.addEventListener('click', downloadZip);
  el.clear.addEventListener('click', function () {
    items.forEach(function (i) {
      if (i.beforeURL) URL.revokeObjectURL(i.beforeURL);
      if (i.afterURL && i.afterURL !== i.beforeURL) URL.revokeObjectURL(i.afterURL);
    });
    items = [];
    el.list.innerHTML = '';
    el.settings.hidden = true;
    el.queue.hidden = true;
    el.status.textContent = '';
  });

  /* إعدادات كل صورة على حدة */
  el.list.addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-act="remove"]');
    if (btn) {
      var art = btn.closest('.item');
      var id = +art.dataset.id;
      var item = items.filter(function (i) { return i.id === id; })[0];
      if (item) {
        if (item.beforeURL) URL.revokeObjectURL(item.beforeURL);
        if (item.afterURL && item.afterURL !== item.beforeURL) URL.revokeObjectURL(item.afterURL);
        items = items.filter(function (i) { return i.id !== id; });
        art.remove();
        updateStatus();
      }
      return;
    }

    var modeBtn = e.target.closest('.item .seg button[data-mode]');
    if (modeBtn) {
      var card = modeBtn.closest('.item');
      var it = items.filter(function (i) { return i.id === +card.dataset.id; })[0];
      if (!it) return;
      it.custom = true;
      it.plan = Object.assign({}, it.plan, { mode: modeBtn.dataset.mode });
      it.status = 'waiting';
      patchItem(it);
      drain();
    }
  });

  el.list.addEventListener('input', function (e) {
    var range = e.target.closest('input[data-per-value]');
    if (!range) return;
    var card = range.closest('.item');
    var it = items.filter(function (i) { return i.id === +card.dataset.id; })[0];
    if (!it) return;
    it.custom = true;
    var v = +range.value;
    if (it.plan.mode === 'size') it.plan.targetBytes = v * 1024;
    else if (it.plan.mode === 'dim') it.plan.maxDim = v;
    else it.plan.quality = v / 100;

    var label = card.querySelector('.item-more .field label');
    if (label) label.textContent = 'الهدف: ' + planSummary(it.plan);

    clearTimeout(it.t);
    it.t = setTimeout(function () {
      it.status = 'waiting';
      drain();
    }, 300);
  });

  /* صور ما قدرش المتصفح يعرضها (HEIC فكروم مثلًا) */
  el.list.addEventListener('error', function (e) {
    var img = e.target;
    if (img.tagName !== 'IMG') return;
    var holder = img.parentElement;
    if (!holder) return;
    holder.innerHTML = '<span class="nofile">المتصفح ما كيديش يعرض هاد الصيغة</span>';
  }, true);

  /* ---------- دعم المتصفح ---------- */

  function supported() {
    try {
      return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' &&
        typeof createImageBitmap === 'function';
    } catch (e) { return false; }
  }

  function showUnsupported() {
    var card = document.getElementById('drop-card');
    if (!card || card.dataset.blocked) return;
    card.dataset.blocked = '1';
    var p = document.createElement('p');
    p.className = 'note unsupported';
    p.setAttribute('role', 'alert');
    p.textContent = 'المتصفح ديالك قديم شوية: الأداة كتحتاج كروم 69 ولا أحدث، ولا سفاري 16.4 ولا أحدث. حدّث المتصفح وعاود جرّب.';
    card.appendChild(p);
    el.drop.style.opacity = '.55';
    el.drop.style.pointerEvents = 'none';
  }

  /* ---------- البداية ---------- */

  if (!supported()) showUnsupported();
  syncModePanels();
  supportWebp().then(function (ok) {
    if (!ok) {
      var opt = el.format.querySelector('option[value="image/webp"]');
      if (opt) { opt.disabled = true; opt.textContent = 'WebP (ماشي مدعوم فهاد المتصفح)'; }
    }
  });

  window.__waraq = {
    items: function () { return items; },
    plan: globalPlan,
    addFiles: addFiles
  };
})();
