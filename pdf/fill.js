/* تعبئة نماذج PDF — الحقول كتظهر فبلاصتها فوق الصفحة، والكتابة كتتسجل فملف PDF مسطّح.
   كل شيء داخل المتصفح. */
(function () {
  'use strict';
  var W = window.WaraqPdf;
  if (!W) return;
  var PDFLib = W.PDFLib, $ = W.$, $$ = W.$$;

  var body = $('#fill-body'), pagesEl = $('#fill-pages'), resEl = $('#res-fill');
  var prog = W.Prog('fill'), btn = $('#btn-fill'), statusEl = $('#fill-status');
  var noFields = $('#fill-nofields'), fnameEl = $('#fill-fname');

  var st = { name: '', bytes: null, doc: null, fields: {}, count: 0, sigs: 0, zoom: 1, vp: {} };

  function encodable(s) { return /^[\t\n\r\x20-\x7E\xA0-\xFF]*$/.test(String(s)); }
  function isRtl(s) { return /[\u0600-\u06FF\u0750-\u077F]/.test(String(s)); }

  /* ---------- قراءة الحقول ---------- */

  async function scan() {
    st.fields = {}; st.count = 0; st.sigs = 0; st.vp = {};
    for (var pn = 1; pn <= st.doc.numPages; pn++) {
      var page = await st.doc.getPage(pn);
      var vp1 = page.getViewport({ scale: 1 });
      st.vp[pn] = vp1;
      var anns = await page.getAnnotations({ intent: 'display' });
      anns.forEach(function (a) {
        if (a.subtype !== 'Widget' || !a.fieldName) return;
        var f = st.fields[a.fieldName];
        if (!f) {
          var da = String(a.defaultAppearance || '');
          var daM = da.match(/([\d.]+)\s+Tf/);
          f = st.fields[a.fieldName] = {
            name: a.fieldName, type: a.fieldType, value: null, widgets: [],
            readOnly: !!a.readOnly, multiline: !!a.multiLine, maxLen: a.maxLen || 0,
            options: a.options || [], kind: '', hidden: false,
            fontSize: daM ? parseFloat(daM[1]) || 0 : 0
          };
          st.count++;
          if (a.fieldType === 'Btn') f.kind = a.radioButton ? 'radio' : (a.checkBox ? 'check' : 'push');
          if (a.fieldType === 'Sig') st.sigs++;
        }
        f.widgets.push({ page: pn, rect: a.rect.slice(), buttonValue: a.buttonValue, ann: a });
        if (a.hidden) f.hidden = true;
      });
    }
    Object.keys(st.fields).forEach(function (k) {
      var f = st.fields[k], a = f.widgets[0].ann;
      if (f.type === 'Tx') f.value = a.fieldValue || '';
      else if (f.type === 'Btn' && f.kind === 'check') f.value = a.fieldValue !== 'Off' && a.fieldValue != null;
      else if (f.type === 'Btn' && f.kind === 'radio') {
        f.value = null;
        f.widgets.forEach(function (w, i) { if (w.ann.fieldValue != null && w.ann.fieldValue === w.buttonValue) f.value = i; });
      } else if (f.type === 'Ch') {
        var v = a.fieldValue;
        f.value = Array.isArray(v) ? (v[0] || '') : (v || '');
      }
    });
  }

  /* ---------- رسم الصفحات والحقول ---------- */

  function pct(v, total) { return (v / total) * 100; }

  async function render() {
    pagesEl.innerHTML = '';
    var pages = {};
    Object.keys(st.fields).forEach(function (k) {
      st.fields[k].widgets.forEach(function (w) { pages[w.page] = true; });
    });
    var list = Object.keys(pages).map(Number).sort(function (a, b) { return a - b; });
    for (var i = 0; i < list.length; i++) {
      var pn = list[i];
      var page = await st.doc.getPage(pn);
      var vp1 = st.vp[pn];
      var scale = Math.min(2.2, 1500 / vp1.width);
      var vp = page.getViewport({ scale: scale });
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

      var box = document.createElement('div');
      box.className = 'fpage';
      box.setAttribute('data-page', pn);
      box.appendChild(canvas);
      var layer = document.createElement('div');
      layer.className = 'flayer';
      box.appendChild(layer);
      pagesEl.appendChild(box);

      Object.keys(st.fields).forEach(function (k) {
        var f = st.fields[k];
        f.widgets.forEach(function (w, wi) {
          if (w.page !== pn || f.hidden) return;
          var r = vp1.convertToViewportRectangle(w.rect);
          var x1 = Math.min(r[0], r[2]), x2 = Math.max(r[0], r[2]);
          var y1 = Math.min(r[1], r[3]), y2 = Math.max(r[1], r[3]);
          var el = makeInput(f, wi);
          el.style.left = pct(x1, vp1.width) + '%';
          el.style.top = pct(y1, vp1.height) + '%';
          el.style.width = pct(x2 - x1, vp1.width) + '%';
          el.style.height = pct(y2 - y1, vp1.height) + '%';
          el.dataset.h = (y2 - y1);
          layer.appendChild(el);
        });
      });
      if (i % 3 === 2) await W.tick();
    }
    fitFonts();
  }

  function makeInput(f, wi) {
    var el;
    if (f.type === 'Tx') {
      if (f.multiline) { el = document.createElement('textarea'); el.rows = 2; }
      else { el = document.createElement('input'); el.type = 'text'; }
      el.value = f.value || '';
      if (f.maxLen) el.maxLength = f.maxLen;
      el.addEventListener('input', function () { f.value = el.value; });
    } else if (f.type === 'Btn' && f.kind === 'check') {
      el = document.createElement('input');
      el.type = 'checkbox';
      el.checked = !!f.value;
      el.addEventListener('change', function () { f.value = el.checked; });
    } else if (f.type === 'Btn' && f.kind === 'radio') {
      el = document.createElement('input');
      el.type = 'radio';
      el.name = 'rf-' + f.name;
      el.checked = f.value === wi;
      el.setAttribute('aria-label', f.name + ' — خيار ' + (wi + 1));
      el.addEventListener('change', function () { if (el.checked) f.value = wi; });
    } else if (f.type === 'Ch') {
      el = document.createElement('select');
      var empty = document.createElement('option');
      empty.value = ''; empty.textContent = '—';
      el.appendChild(empty);
      f.options.forEach(function (o) {
        var op = document.createElement('option');
        op.value = o.exportValue;
        op.textContent = o.displayValue || o.exportValue;
        el.appendChild(op);
      });
      el.value = f.value || '';
      el.addEventListener('change', function () { f.value = el.value; });
    } else {
      el = document.createElement('input');
      el.type = 'text';
      el.disabled = true;
      el.placeholder = '—';
    }
    el.className = 'finput';
    if (f.type === 'Btn') el.className += (f.kind === 'check' ? ' fcheck' : ' fradio');
    if (f.type === 'Ch') el.className += ' fsel';
    if (f.readOnly) { el.readOnly = true; el.disabled = true; el.title = 'حقل للقراءة فقط'; }
    if (f.type !== 'Btn') el.dir = 'auto';
    if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', f.name);
    return el;
  }

  function fitFonts() {
    $$('.fpage', pagesEl).forEach(function (box) {
      var w = box.clientWidth || 1;
      $$('.finput', box).forEach(function (el) {
        if (el.classList.contains('fcheck') || el.classList.contains('fradio')) return;
        var hp = parseFloat(el.dataset.h || '12');
        var px = (hp / 100) * w;
        el.style.fontSize = Math.max(7, Math.min(28, px * 0.62)) + 'px';
      });
    });
  }

  /* ---------- التكبير ---------- */

  function setZoom(z) {
    st.zoom = Math.max(1, Math.min(3, z));
    pagesEl.style.setProperty('--zw', st.zoom);
    fitFonts();
  }
  $('#fill-zoom-in').addEventListener('click', function () { setZoom(st.zoom + 0.25); });
  $('#fill-zoom-out').addEventListener('click', function () { setZoom(st.zoom - 0.25); });
  $('#fill-zoom-fit').addEventListener('click', function () { setZoom(1); });
  window.addEventListener('resize', function () { clearTimeout(fitFonts._t); fitFonts._t = setTimeout(fitFonts, 150); });

  /* ---------- نص كصورة: باش العربية تخرج مشبوكة وبترتيب صحيح ---------- */

  function textImage(text, boxW, boxH, align, hintPt, multiline) {
    var scale = 4;
    var lines = String(text).split(/\r?\n/);
    var c = document.createElement('canvas'), ctx = c.getContext('2d');
    function fontPx(s) { return '400 ' + s + 'px "Segoe UI", Tahoma, "Noto Naskh Arabic", "Geeza Pro", sans-serif'; }
    var autoPt = multiline ? Math.min(boxH * 0.62, 11) : boxH * 0.62;
    var basePt = hintPt > 0 ? hintPt : autoPt;
    var fs = Math.max(4, Math.min(basePt, boxH * 0.8) * scale);
    var maxW = Math.max(2, boxW * scale * 0.97), maxH = Math.max(2, boxH * scale * 0.95);
    function measure() {
      ctx.font = fontPx(fs);
      var w = 0;
      lines.forEach(function (l) { w = Math.max(w, ctx.measureText(l).width); });
      return w;
    }
    var w = measure();
    for (var pass = 0; pass < 14; pass++) {
      var needH = fs * lines.length * 1.18;
      if (w <= maxW && needH <= maxH) break;
      var ratio = Math.min(maxW / (w || 1), maxH / (needH || 1)) * 0.97;
      fs = Math.max(2.5, fs * Math.max(0.2, ratio));
      w = measure();
    }
    c.width = Math.max(2, Math.ceil(w + 8 * scale));
    c.height = Math.max(2, Math.ceil(fs * lines.length * 1.18 + 4 * scale));
    ctx = c.getContext('2d');
    ctx.font = fontPx(fs);
    ctx.fillStyle = '#111111';
    ctx.textBaseline = 'middle';
    ctx.textAlign = align === 'right' ? 'right' : 'left';
    var lh = fs * 1.18;
    var y0 = (c.height - (lines.length - 1) * lh) / 2;
    lines.forEach(function (l, i) {
      ctx.fillText(l, align === 'right' ? c.width - 4 * scale : 4 * scale, y0 + i * lh);
    });
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) {
        if (!b) { reject(new Error('png')); return; }
        b.arrayBuffer().then(function (ab) {
          resolve({ bytes: new Uint8Array(ab), w: c.width / scale, h: c.height / scale });
        });
      }, 'image/png');
    });
  }

  function rectToPdf(rect) {
    var x1 = Math.min(rect[0], rect[2]), x2 = Math.max(rect[0], rect[2]);
    var y1 = Math.min(rect[1], rect[3]), y2 = Math.max(rect[1], rect[3]);
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }

  /* ---------- تحميل الملف ---------- */

  async function openFile(file) {
    if (!W.isPdf(file)) { W.toast('هاد الملف ماشي PDF'); return; }
    resEl.innerHTML = '';
    noFields.hidden = true;
    prog.start('نفتح الملف…');
    try {
      var bytes = await W.readBytes(file);
      var doc = await W.openPdfJs(bytes);
      st.name = file.name; st.bytes = bytes; st.doc = doc; st.zoom = 1;
      pagesEl.style.setProperty('--zw', 1);
      await scan();
      if (!st.count) {
        prog.done();
        body.hidden = true;
        noFields.hidden = false;
        $('#nofields-name').textContent = file.name;
        return;
      }
      var editable = Object.keys(st.fields).filter(function (k) { return !st.fields[k].readOnly; }).length;
      fnameEl.textContent = file.name + ' · ' + W.fmtSize(file.size);
      prog.set('نرسم الصفحات…', 30);
      await render();
      statusEl.textContent = st.count + (st.count === 1 ? ' حقل' : ' حقول') + ' · ' + editable + ' قابل للتعبئة' +
        (st.sigs ? ' · ' + st.sigs + ' حقل توقيع (غير مدعوم)' : '');
      body.hidden = false;
      prog.done();
    } catch (e) {
      prog.done();
      W.errorCard(resEl, W.friendlyError(e, 'الملف'));
    }
  }

  W.bindDrop($('#drop-fill'), $('#file-fill'), function (files) { openFile(files[0]); }, false);
  $('#fill-clear').addEventListener('click', function () {
    body.hidden = true; noFields.hidden = true; resEl.innerHTML = '';
    st.doc = null; st.bytes = null; st.fields = {}; st.count = 0;
    $('#file-fill').click();
  });
  $('#fill-reset').addEventListener('click', function () {
    Object.keys(st.fields).forEach(function (k) {
      var f = st.fields[k];
      if (f.type === 'Tx' || f.type === 'Ch') f.value = '';
      else if (f.type === 'Btn' && f.kind === 'check') f.value = false;
      else f.value = null;
    });
    render();
    W.toast('مسحت الحقول');
  });

  /* ---------- اسم خيار زر الاختيار (بالموقع، ماشي بالترتيب) ---------- */

  function optionNameFor(rg, w) {
    try {
      var ws = rg.acroField.getWidgets();
      var best = null, bestD = 1e9;
      var mx = (w.rect[0] + w.rect[2]) / 2, my = (w.rect[1] + w.rect[3]) / 2;
      ws.forEach(function (widget) {
        var wr = widget.getRectangle();
        var d = Math.hypot(wr.x + wr.width / 2 - mx, wr.y + wr.height / 2 - my);
        if (d < bestD) { bestD = d; best = widget; }
      });
      if (!best) return null;
      var idx = ws.indexOf(best);
      var opts = [];
      try { opts = rg.getOptions(); } catch (e2) { opts = []; }
      if (opts && opts[idx] != null) return opts[idx];
      var on = best.getOnValue();
      return on ? String(on).replace(/^\//, '') : null;
    } catch (e) { return null; }
  }

  /* ---------- الحفظ ---------- */

  btn.addEventListener('click', async function () {
    if (!st.bytes) return;
    btn.disabled = true;
    resEl.innerHTML = '';
    prog.start('نحفظ القيم…');
    var nativeCount = 0, drawnCount = 0, failedCount = 0, flattened = true;
    try {
      var doc = await PDFLib.PDFDocument.load(st.bytes, { updateMetadata: false });
      var form = doc.getForm();
      var raster = [];

      Object.keys(st.fields).forEach(function (name) {
        var f = st.fields[name];
        if (f.readOnly || f.hidden || f.type === 'Sig') return;
        try {
          if (f.type === 'Tx') {
            if (!f.value) return;
            if (encodable(f.value)) {
              form.getTextField(name).setText(f.value);
              nativeCount++;
            } else {
              f.widgets.forEach(function (w) {
                raster.push({ page: w.page, rect: w.rect, vp: st.vp[w.page], text: f.value, size: f.fontSize, multiline: f.multiline });
              });
            }
          } else if (f.type === 'Btn' && f.kind === 'check') {
            var cb = form.getCheckBox(name);
            if (f.value) cb.check(); else cb.uncheck();
            nativeCount++;
          } else if (f.type === 'Btn' && f.kind === 'radio') {
            if (f.value == null) return;
            var rg = form.getRadioGroup(name);
            var opt = optionNameFor(rg, f.widgets[f.value]);
            if (opt) { rg.select(opt); nativeCount++; } else { failedCount++; }
          } else if (f.type === 'Ch') {
            if (!f.value) return;
            if (encodable(f.value)) {
              var dd;
              try { dd = form.getDropdown(name); } catch (e1) { dd = form.getOptionList(name); }
              dd.select(f.value);
              nativeCount++;
            } else {
              f.widgets.forEach(function (w) {
                raster.push({ page: w.page, rect: w.rect, vp: st.vp[w.page], text: f.value, size: f.fontSize, multiline: false });
              });
            }
          }
        } catch (e) { failedCount++; if (window.console) console.warn('field failed: ' + name + ' — ' + (e && e.message)); }
      });

      prog.set('نسطّح النموذج…', 55);
      try { form.flatten(); } catch (e) { flattened = false; }
      try {
        var PN = PDFLib.PDFName;
        doc.getPages().forEach(function (pg) {
          var an = pg.node.Annots();
          if (!an) return;
          for (var k = an.size() - 1; k >= 0; k--) {
            var d = doc.context.lookupMaybe(an.get(k), PDFLib.PDFDict);
            if (!d) { an.remove(k); continue; }
            var sub = d.get(PN.of('Subtype'));
            if (sub && String(sub) === '/Widget') an.remove(k);
          }
          if (an.size() === 0) pg.node.delete(PN.of('Annots'));
        });
      } catch (e) {}

      if (raster.length) {
        prog.set('نكتب النصوص العربية…', 70);
        var cache = {};
        var pages = doc.getPages();
        for (var i = 0; i < raster.length; i++) {
          var it = raster[i];
          var geo = rectToPdf(it.rect);
          var key = Math.round(geo.w) + 'x' + Math.round(geo.h) + '|' + it.text + '|' + (it.size || 0);
          var png = cache[key];
          if (!png) {
            png = await textImage(it.text, geo.w, geo.h, isRtl(it.text) ? 'right' : 'left', it.size, it.multiline);
            cache[key] = png;
          }
          var img = await doc.embedPng(png.bytes);
          var inset = 2;
          var dx = isRtl(it.text) ? Math.max(inset, geo.w - png.w - inset) : inset;
          var dy = geo.y + Math.max(0, (geo.h - png.h) / 2);
          pages[it.page - 1].drawImage(img, {
            x: geo.x + dx,
            y: dy,
            width: png.w,
            height: png.h
          });
          drawnCount++;
          if (i % 4 === 3) await W.tick();
        }
      }

      prog.set('نكتب الملف…', 92);
      var bytes = await doc.save({ useObjectStreams: true });
      var blob = new Blob([bytes], { type: 'application/pdf' });
      var name = W.cleanName(W.baseName(st.name) + '-معبأ', 'معبأ') + '.pdf';
      W.resultCard(resEl, blob, name, W.fmtSize(blob.size) + (flattened ? ' · نموذج مسطّح' : ' · النموذج بقي قابلاً للتعديل'));
      var notes = [];
      if (nativeCount) notes.push(nativeCount + ' حقل بحروف لاتينية أو أرقام');
      if (drawnCount) notes.push(drawnCount + ' حقل بنص عربي مرسوم');
      if (failedCount) notes.push(failedCount + ' حقل تعذّر حفظه');
      if (!flattened) notes.push('تعذّر تسطيح النموذج، الحقول بقات تفاعلية');
      if (notes.length) {
        var p = document.createElement('p');
        p.className = 'hint';
        p.textContent = notes.join(' · ');
        resEl.appendChild(p);
      }
    } catch (e) {
      if (window.console) console.error('fill: ' + (e && e.message) + ' @ ' + (e && e.stack));
      W.errorCard(resEl, W.friendlyError(e, 'النموذج'));
    }
    prog.done();
    btn.disabled = false;
  });
})();
