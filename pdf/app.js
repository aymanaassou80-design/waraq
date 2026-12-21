/* أدوات PDF — كل المعالجة داخل المتصفح */
(function () {
  'use strict';

  var PDFLib = window.PDFLib;
  var pdfjsLib = window.pdfjsLib;
  var JSZip = window.JSZip;

  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', document.baseURI).href;

  /* ---------- أدوات عامة ---------- */

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  function normDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }

  function parseGroups(text, max) {
    var groups = [];
    var parts = normDigits(text || '').split(/[,;،\n]+/);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (!p) continue;
      var m = p.match(/^(\d+)\s*[-\u2013\u2014]\s*(\d+)$/);
      var nums = [];
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (a > b) { var t = a; a = b; b = t; }
        for (var n = a; n <= b; n++) if (n >= 1 && n <= max) nums.push(n);
      } else if (/^\d+$/.test(p)) {
        var v = parseInt(p, 10);
        if (v >= 1 && v <= max) nums.push(v);
      }
      if (nums.length) groups.push(nums);
    }
    return groups;
  }

  function parseRanges(text, max) {
    var groups = parseGroups(text, max), out = [], seen = {};
    groups.forEach(function (g) {
      g.forEach(function (n) { if (!seen[n]) { seen[n] = 1; out.push(n); } });
    });
    return out;
  }

  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' بايت';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1).replace('.0', '') + ' ك.ب';
    return (bytes / (1024 * 1024)).toFixed(1).replace('.0', '') + ' م.ب';
  }

  function baseName(name) { return String(name || 'ملف').replace(/\.pdf$/i, ''); }
  function cleanName(name, fallback) {
    var s = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^[\s.-]+|[\s.]+$/g, '');
    return s || fallback || 'ملف';
  }

  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  var toastEl = $('#toast'), toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 3200);
  }

  function Prog(id) {
    var el = $('#prog-' + id);
    var bar = el.querySelector('.prog-bar');
    var txt = el.querySelector('.prog-text');
    return {
      start: function (t) { el.hidden = false; txt.textContent = t || ''; bar.style.width = '0%'; },
      set: function (t, p) { if (t != null) txt.textContent = t; if (p != null) bar.style.width = Math.max(0, Math.min(100, p)) + '%'; },
      done: function () { el.hidden = true; bar.style.width = '0%'; }
    };
  }

  function resultCard(resEl, blob, name, note) {
    var url = URL.createObjectURL(blob);
    var row = document.createElement('div');
    row.className = 'result';
    var icon = document.createElement('span');
    icon.className = 'result-icon';
    icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0 4-4m-4 4-4-4"/><path d="M5 19h14"/></svg>';
    var meta = document.createElement('span');
    meta.className = 'result-meta';
    var nm = document.createElement('span');
    nm.className = 'result-name'; nm.textContent = name; nm.title = name;
    var sz = document.createElement('span');
    sz.className = 'result-size'; sz.textContent = note || fmtSize(blob.size);
    meta.appendChild(nm); meta.appendChild(sz);
    var a = document.createElement('a');
    a.className = 'result-dl'; a.href = url; a.download = name; a.textContent = 'تحميل';
    row.appendChild(icon); row.appendChild(meta); row.appendChild(a);
    resEl.appendChild(row);
    return row;
  }

  function errorCard(resEl, msg) {
    var row = document.createElement('div');
    row.className = 'result';
    row.style.background = '#fdf3f2';
    row.style.borderColor = '#f0c9c5';
    var meta = document.createElement('span');
    meta.className = 'result-meta';
    var nm = document.createElement('span');
    nm.className = 'result-name'; nm.style.whiteSpace = 'normal'; nm.style.color = 'var(--neg)';
    nm.textContent = msg;
    meta.appendChild(nm);
    row.appendChild(meta);
    resEl.appendChild(row);
  }

  async function zipAndShow(resEl, files, zipName) {
    if (files.length === 1) {
      resultCard(resEl, files[0].blob, files[0].name);
      return;
    }
    var prog = Prog('zip');
    var zip = new JSZip();
    files.forEach(function (f) { zip.file(f.name, f.blob); });
    var blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    resultCard(resEl, blob, zipName, files.length + ' ملفات · ' + fmtSize(blob.size));
  }

  /* ---------- قراءة الملفات ---------- */

  function readBytes(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(new Uint8Array(fr.result)); };
      fr.onerror = function () { reject(new Error('read')); };
      fr.readAsArrayBuffer(file);
    });
  }

  async function openPdfJs(bytes) {
    return pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
  }

  async function openPdfLib(bytes) {
    return PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
  }

  function friendlyError(e, what) {
    var name = (e && e.name) || '';
    var msg = String((e && e.message) || '');
    if (name === 'PasswordException' || /encrypt|password/i.test(msg)) {
      return 'الملف محمي بكلمة سر. أزل الحماية أولاً ثم أعد المحاولة.';
    }
    if (name === 'InvalidPDFException' || /invalid pdf|no pdf header|xref/i.test(msg)) {
      return 'الملف ليس PDF صالحاً، أو أنه تالف.';
    }
    return 'تعذّر إتمام العملية على ' + (what || 'الملف') + '. جرّب ملفاً آخر.';
  }

  /* ---------- الصور المصغّرة ---------- */

  async function thumb(pdfDoc, pageNum, maxW) {
    var page = await pdfDoc.getPage(pageNum);
    var base = page.getViewport({ scale: 1 });
    var scale = Math.max(0.08, maxW / base.width);
    var vp = page.getViewport({ scale: scale });
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    var url = canvas.toDataURL('image/jpeg', 0.8);
    canvas.width = 0; canvas.height = 0;
    page.cleanup();
    return url;
  }

  /* ---------- السحب لإعادة الترتيب ---------- */

  function makeSortable(listEl, onOrder) {
    var dragRow = null;

    listEl.addEventListener('pointerdown', function (e) {
      var handle = e.target.closest('[data-handle]');
      if (!handle) return;
      dragRow = handle.closest('.fitem');
      if (!dragRow) return;
      e.preventDefault();
      dragRow.classList.add('dragging');

      function onMove(ev) {
        var el = document.elementFromPoint(ev.clientX, ev.clientY);
        var row = el && el.closest ? el.closest('.fitem') : null;
        if (!row || row === dragRow || !listEl.contains(row)) return;
        var r = row.getBoundingClientRect();
        var before = ev.clientY < r.top + r.height / 2;
        listEl.insertBefore(dragRow, before ? row : row.nextSibling);
      }
      function onUp() {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        if (dragRow) dragRow.classList.remove('dragging');
        dragRow = null;
        onOrder();
      }
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
    });
  }

  function orderFromDom(listEl) {
    return $$('.fitem', listEl).map(function (el) { return el.getAttribute('data-id'); });
  }

  function moveRow(listEl, id, dir, onOrder) {
    var rows = $$('.fitem', listEl);
    var idx = rows.findIndex(function (el) { return el.getAttribute('data-id') === id; });
    if (idx < 0) return;
    var target = idx + dir;
    if (target < 0 || target >= rows.length) return;
    if (dir < 0) listEl.insertBefore(rows[idx], rows[target]);
    else listEl.insertBefore(rows[target], rows[idx]);
    onOrder();
  }

  /* ---------- تبويبات ---------- */

  var tabs = $$('.tab');
  var panels = $$('.panel');

  function activate(tool, push) {
    tabs.forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tool') === tool); });
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== tool; });
    if (push) { try { history.replaceState(null, '', '#' + tool); } catch (err) {} }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () { activate(t.getAttribute('data-tool'), true); });
  });

  /* ---------- ربط مناطق الإفلات ---------- */

  function bindDrop(zone, input, handler, multiple) {
    zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', function () { zone.classList.remove('over'); });
    zone.addEventListener('drop', function (e) {
      e.preventDefault();
      zone.classList.remove('over');
      var files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) handler(Array.prototype.slice.call(files), multiple);
    });
    input.addEventListener('change', function () {
      var files = Array.prototype.slice.call(input.files || []);
      input.value = '';
      if (files.length) handler(files, multiple);
    });
  }

  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) { e.preventDefault(); });

  function isPdf(file) {
    return /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
  }
  function isImage(file) {
    return /^image\//.test(file.type) || /\.(jpe?g|png|webp)$/i.test(file.name);
  }

  /* ================= 1. دمج ================= */

  var mergeItems = [];
  var mergeSeq = 0;
  var mergeList = $('#list-merge');
  var mergeOpts = $('#opts-merge');
  var mergeRes = $('#res-merge');
  var mergeProg = Prog('merge');

  function renderMerge() {
    mergeList.innerHTML = '';
    mergeItems.forEach(function (it, i) {
      var li = document.createElement('li');
      li.className = 'fitem';
      li.setAttribute('data-id', it.id);
      li.innerHTML =
        '<span class="fhandle" data-handle aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 7h.01M8 12h.01M8 17h.01M16 7h.01M16 12h.01M16 17h.01"/></svg></span>' +
        (it.thumb ? '<img class="fthumb" src="' + it.thumb + '" alt="">' : '<span class="fthumb"></span>') +
        '<span class="fmeta"><span class="fname"></span><span class="fsize"></span></span>' +
        '<span class="forder">' + (i + 1) + '</span>' +
        '<button type="button" class="fdel" aria-label="حذف">×</button>';
      $('.fname', li).textContent = it.name;
      $('.fname', li).title = it.name;
      $('.fsize', li).textContent = it.pages + (it.pages === 1 ? ' صفحة' : ' صفحات') + ' · ' + fmtSize(it.size);
      $('.fdel', li).addEventListener('click', function () {
        mergeItems = mergeItems.filter(function (x) { return x.id !== it.id; });
        renderMerge();
      });
      var handle = $('.fhandle', li);
      handle.addEventListener('dblclick', function () { moveRow(mergeList, it.id, -1, syncMergeOrder); });
      mergeList.appendChild(li);
    });
    mergeOpts.hidden = mergeItems.length < 2;
  }

  function syncMergeOrder() {
    var order = orderFromDom(mergeList);
    mergeItems.sort(function (a, b) { return order.indexOf(a.id) - order.indexOf(b.id); });
    $$('.forder', mergeList).forEach(function (el, i) { el.textContent = i + 1; });
  }

  makeSortable(mergeList, syncMergeOrder);

  async function addMergeFiles(files) {
    var added = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!isPdf(f)) { toast('تجاهلنا ملفاً ليس PDF: ' + f.name); continue; }
      try {
        var bytes = await readBytes(f);
        var doc = await openPdfJs(bytes);
        var item = {
          id: 'm' + (++mergeSeq),
          name: f.name,
          size: f.size,
          bytes: bytes,
          pages: doc.numPages,
          thumb: null
        };
        try { item.thumb = await thumb(doc, 1, 64); } catch (err) {}
        await doc.destroy();
        mergeItems.push(item);
        added++;
      } catch (e) {
        toast(friendlyError(e, f.name));
      }
    }
    renderMerge();
    if (added) mergeRes.innerHTML = '';
  }

  bindDrop($('#drop-merge'), $('#file-merge'), addMergeFiles, true);

  $('#btn-merge').addEventListener('click', async function () {
    var btn = this;
    if (mergeItems.length < 2) { toast('أضف ملفين على الأقل.'); return; }
    btn.disabled = true;
    mergeRes.innerHTML = '';
    mergeProg.start('نبدأ الدمج…');
    try {
      var out = await PDFLib.PDFDocument.create();
      for (var i = 0; i < mergeItems.length; i++) {
        var it = mergeItems[i];
        mergeProg.set('نقرأ: ' + it.name, (i / mergeItems.length) * 80);
        var src = await openPdfLib(it.bytes);
        var pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(function (p) { out.addPage(p); });
        await tick();
      }
      mergeProg.set('نكتب الملف الناتج…', 90);
      var bytes = await out.save({ useObjectStreams: true });
      var name = cleanName($('#merge-name').value, 'ملف-مدموج') + '.pdf';
      var blob = new Blob([bytes], { type: 'application/pdf' });
      mergeProg.set('تم', 100);
      resultCard(mergeRes, blob, name, fmtSize(blob.size) + ' · ' + out.getPageCount() + ' صفحة');
    } catch (e) {
      errorCard(mergeRes, friendlyError(e));
    }
    mergeProg.done();
    btn.disabled = false;
  });

  /* ================= 2. تقسيم ================= */

  var splitState = { name: '', bytes: null, doc: null, total: 0, sel: {} };
  var splitGrid = $('#split-grid');
  var splitRes = $('#res-split');
  var splitProg = Prog('split');
  var splitRange = $('#split-range');
  var syncing = false;

  function splitSelCount() {
    return Object.keys(splitState.sel).filter(function (k) { return splitState.sel[k]; }).length;
  }

  function updateSplitCount() {
    var n = splitSelCount();
    $('#split-count').textContent = n + ' من ' + splitState.total + ' صفحة مختارة';
    $('#btn-split').disabled = n === 0;
  }

  function selToRange() {
    var nums = Object.keys(splitState.sel).filter(function (k) { return splitState.sel[k]; })
      .map(Number).sort(function (a, b) { return a - b; });
    var out = [], start = null, prev = null;
    nums.forEach(function (n) {
      if (start === null) { start = prev = n; return; }
      if (n === prev + 1) { prev = n; return; }
      out.push(start === prev ? String(start) : start + '-' + prev);
      start = prev = n;
    });
    if (start !== null) out.push(start === prev ? String(start) : start + '-' + prev);
    return out.join(', ');
  }

  async function loadSplit(file) {
    if (!isPdf(file)) { toast('هذا ليس ملف PDF.'); return; }
    splitRes.innerHTML = '';
    splitProg.start('نفتح الملف…');
    try {
      var bytes = await readBytes(file);
      var doc = await openPdfJs(bytes);
      if (splitState.doc) { try { await splitState.doc.destroy(); } catch (e) {} }
      splitState = { name: file.name, bytes: bytes, doc: doc, total: doc.numPages, sel: {} };
      for (var i = 1; i <= doc.numPages; i++) splitState.sel[i] = true;
      $('#split-fname').textContent = file.name + ' · ' + doc.numPages + ' صفحة';
      $('#split-body').hidden = false;
      $('#split-range').value = '';
      buildSplitGrid();
    } catch (e) {
      splitProg.done();
      errorCard(splitRes, friendlyError(e));
    }
  }

  function buildSplitGrid() {
    splitGrid.innerHTML = '';
    for (var i = 1; i <= splitState.total; i++) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'pcard' + (splitState.sel[i] ? ' on' : '');
      card.setAttribute('data-page', i);
      card.innerHTML = '<span class="pspin">…</span><span class="pnum">' + i + '</span>';
      card.addEventListener('click', function () {
        var n = Number(this.getAttribute('data-page'));
        splitState.sel[n] = !splitState.sel[n];
        this.classList.toggle('on', !!splitState.sel[n]);
        if (!syncing) { syncing = true; splitRange.value = selToRange(); syncing = false; }
        updateSplitCount();
      });
      splitGrid.appendChild(card);
    }
    updateSplitCount();
    fillSplitThumbs();
  }

  async function fillSplitThumbs() {
    var doc = splitState.doc;
    if (!doc) return;
    var cards = $$('.pcard', splitGrid);
    for (var i = 0; i < cards.length; i++) {
      try {
        var url = await thumb(doc, i + 1, 110);
        var img = document.createElement('img');
        img.src = url;
        img.alt = '';
        var spin = $('.pspin', cards[i]);
        if (spin) spin.remove();
        cards[i].insertBefore(img, cards[i].firstChild);
      } catch (e) {
        var sp = $('.pspin', cards[i]);
        if (sp) sp.textContent = '—';
      }
      if (i % 3 === 0) { splitProg.set('نجهّز الصفحات… ' + (i + 1) + '/' + cards.length, ((i + 1) / cards.length) * 100); await tick(); }
    }
    splitProg.done();
  }

  $$('.chip[data-for="split"]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var mode = chip.getAttribute('data-sel');
      for (var i = 1; i <= splitState.total; i++) {
        if (mode === 'all') splitState.sel[i] = true;
        else if (mode === 'none') splitState.sel[i] = false;
        else if (mode === 'odd') splitState.sel[i] = i % 2 === 1;
        else if (mode === 'even') splitState.sel[i] = i % 2 === 0;
      }
      $$('.pcard', splitGrid).forEach(function (c) {
        c.classList.toggle('on', !!splitState.sel[Number(c.getAttribute('data-page'))]);
      });
      splitRange.value = selToRange();
      updateSplitCount();
    });
  });

  splitRange.addEventListener('input', function () {
    if (syncing) return;
    var pages = parseRanges(splitRange.value, splitState.total);
    var pick = {};
    pages.forEach(function (n) { pick[n] = true; });
    for (var i = 1; i <= splitState.total; i++) splitState.sel[i] = !!pick[i];
    $$('.pcard', splitGrid).forEach(function (c) {
      c.classList.toggle('on', !!splitState.sel[Number(c.getAttribute('data-page'))]);
    });
    updateSplitCount();
  });

  bindDrop($('#drop-split'), $('#file-split'), function (files) { loadSplit(files[0]); }, false);
  $('#split-clear').addEventListener('click', function () {
    splitState = { name: '', bytes: null, doc: null, total: 0, sel: {} };
    $('#split-body').hidden = true;
    splitGrid.innerHTML = '';
    splitRes.innerHTML = '';
  });

  $('#btn-split').addEventListener('click', async function () {
    var btn = this;
    btn.disabled = true;
    splitRes.innerHTML = '';
    splitProg.start('نستخرج الصفحات…');
    try {
      var mode = (document.querySelector('input[name="split-mode"]:checked') || {}).value || 'one';
      var base = baseName(splitState.name);
      var files = [];

      if (mode === 'chunks' && splitRange.value.trim()) {
        var groups = parseGroups(splitRange.value, splitState.total);
        for (var g = 0; g < groups.length; g++) {
          var out = await PDFLib.PDFDocument.create();
          var src = await openPdfLib(splitState.bytes);
          var pages = await out.copyPages(src, groups[g].map(function (n) { return n - 1; }));
          pages.forEach(function (p) { out.addPage(p); });
          var bytes = await out.save({ useObjectStreams: true });
          files.push({
            name: cleanName(base + '-ص' + groups[g][0] + (groups[g].length > 1 ? '-' + groups[g][groups[g].length - 1] : ''), 'مقطع') + '.pdf',
            blob: new Blob([bytes], { type: 'application/pdf' })
          });
          splitProg.set('مقطع ' + (g + 1) + ' من ' + groups.length, ((g + 1) / groups.length) * 100);
          await tick();
        }
      } else {
        var sel = Object.keys(splitState.sel).filter(function (k) { return splitState.sel[k]; })
          .map(Number).sort(function (a, b) { return a - b; });
        if (!sel.length) throw new Error('empty');
        if (mode === 'each') {
          for (var i = 0; i < sel.length; i++) {
            var out1 = await PDFLib.PDFDocument.create();
            var src1 = await openPdfLib(splitState.bytes);
            var pg = await out1.copyPages(src1, [sel[i] - 1]);
            out1.addPage(pg[0]);
            var b1 = await out1.save({ useObjectStreams: true });
            files.push({
              name: cleanName(base + '-ص' + sel[i], 'صفحة') + '.pdf',
              blob: new Blob([b1], { type: 'application/pdf' })
            });
            splitProg.set('صفحة ' + (i + 1) + ' من ' + sel.length, ((i + 1) / sel.length) * 100);
            await tick();
          }
        } else {
          var outAll = await PDFLib.PDFDocument.create();
          var srcAll = await openPdfLib(splitState.bytes);
          var pp = await outAll.copyPages(srcAll, sel.map(function (n) { return n - 1; }));
          pp.forEach(function (p) { outAll.addPage(p); });
          var bAll = await outAll.save({ useObjectStreams: true });
          files.push({
            name: cleanName(base + '-مستخرج', 'مستخرج') + '.pdf',
            blob: new Blob([bAll], { type: 'application/pdf' })
          });
        }
      }

      if (files.length === 1) {
        resultCard(splitRes, files[0].blob, files[0].name);
      } else {
        var zip = new JSZip();
        files.forEach(function (f) { zip.file(f.name, f.blob); });
        splitProg.set('نجمع الملفات في ZIP…', 96);
        var zblob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        resultCard(splitRes, zblob, cleanName(base + '-مقسم', 'مقسم') + '.zip', files.length + ' ملفات · ' + fmtSize(zblob.size));
      }
    } catch (e) {
      if (String(e && e.message) === 'empty') errorCard(splitRes, 'اختر صفحة واحدة على الأقل.');
      else errorCard(splitRes, friendlyError(e));
    }
    splitProg.done();
    btn.disabled = false;
  });

  /* ================= 3. صور إلى PDF ================= */

  var imgItems = [];
  var imgSeq = 0;
  var imgList = $('#list-img2pdf');
  var imgRes = $('#res-img2pdf');
  var imgProg = Prog('img2pdf');

  function renderImgs() {
    imgList.innerHTML = '';
    imgItems.forEach(function (it, i) {
      var li = document.createElement('li');
      li.className = 'fitem';
      li.setAttribute('data-id', it.id);
      li.innerHTML =
        '<span class="fhandle" data-handle aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 7h.01M8 12h.01M8 17h.01M16 7h.01M16 12h.01M16 17h.01"/></svg></span>' +
        '<img class="fthumb" src="' + it.thumb + '" alt="">' +
        '<span class="fmeta"><span class="fname"></span><span class="fsize"></span></span>' +
        '<span class="forder">' + (i + 1) + '</span>' +
        '<button type="button" class="fdel" aria-label="حذف">×</button>';
      $('.fname', li).textContent = it.name;
      $('.fname', li).title = it.name;
      $('.fsize', li).textContent = fmtSize(it.size) + ' · ' + it.w + '×' + it.h;
      $('.fdel', li).addEventListener('click', function () {
        URL.revokeObjectURL(it.thumb);
        imgItems = imgItems.filter(function (x) { return x.id !== it.id; });
        renderImgs();
      });
      imgList.appendChild(li);
    });
    $('#opts-img2pdf').hidden = imgItems.length === 0;
  }

  function syncImgOrder() {
    var order = orderFromDom(imgList);
    imgItems.sort(function (a, b) { return order.indexOf(a.id) - order.indexOf(b.id); });
    $$('.forder', imgList).forEach(function (el, i) { el.textContent = i + 1; });
  }
  makeSortable(imgList, syncImgOrder);

  function imageInfo(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () { resolve({ w: im.naturalWidth, h: im.naturalHeight, url: url }); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('img')); };
      im.src = url;
    });
  }

  async function addImages(files) {
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!isImage(f)) { toast('تجاهلنا ملفاً ليس صورة: ' + f.name); continue; }
      try {
        var info = await imageInfo(f);
        imgItems.push({ id: 'i' + (++imgSeq), name: f.name, size: f.size, file: f, w: info.w, h: info.h, thumb: info.url });
      } catch (e) {
        toast('تعذّر قراءة الصورة: ' + f.name);
      }
    }
    renderImgs();
    imgRes.innerHTML = '';
  }

  bindDrop($('#drop-img2pdf'), $('#file-img2pdf'), addImages, true);

  function canvasToJpeg(file, quality, maxDim) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        var w = im.naturalWidth, h = im.naturalHeight;
        if (maxDim && Math.max(w, h) > maxDim) {
          var k = maxDim / Math.max(w, h);
          w = Math.round(w * k); h = Math.round(h * k);
        }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(im, 0, 0, w, h);
        c.toBlob(function (blob) {
          URL.revokeObjectURL(url);
          c.width = 0; c.height = 0;
          if (!blob) { reject(new Error('encode')); return; }
          blob.arrayBuffer().then(function (buf) { resolve({ bytes: new Uint8Array(buf), w: w, h: h }); }, reject);
        }, 'image/jpeg', quality);
      };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('img')); };
      im.src = url;
    });
  }

  $('#btn-img2pdf').addEventListener('click', async function () {
    var btn = this;
    btn.disabled = true;
    imgRes.innerHTML = '';
    imgProg.start('نبدأ…');
    try {
      var sizeKey = $('#i2p-size').value;
      var orient = $('#i2p-orient').value;
      var margin = parseFloat($('#i2p-margin').value) || 0;
      var A4 = [595.28, 841.89], LETTER = [612, 792];
      var out = await PDFLib.PDFDocument.create();

      for (var i = 0; i < imgItems.length; i++) {
        var it = imgItems[i];
        imgProg.set('نضيف الصورة ' + (i + 1) + ' من ' + imgItems.length, (i / imgItems.length) * 92);
        var bytes = await readBytes(it.file);
        var lower = it.name.toLowerCase();
        var embedded = null, iw = it.w, ih = it.h;
        if (/\.png$/i.test(lower) || it.file.type === 'image/png') {
          try { embedded = await out.embedPng(bytes); } catch (e) { embedded = null; }
        } else if (/\.jpe?g$/i.test(lower) || it.file.type === 'image/jpeg') {
          try { embedded = await out.embedJpg(bytes); } catch (e) { embedded = null; }
        }
        if (!embedded) {
          var conv = await canvasToJpeg(it.file, 0.9, 2400);
          embedded = await out.embedJpg(conv.bytes);
          iw = conv.w; ih = conv.h;
        }

        var pageW, pageH;
        if (sizeKey === 'fit') {
          pageW = Math.max(1, iw * 0.75);
          pageH = Math.max(1, ih * 0.75);
          if (orient === 'portrait' && pageW > pageH) { var tp = pageW; pageW = pageH; pageH = tp; }
          if (orient === 'landscape' && pageH > pageW) { var tl = pageW; pageW = pageH; pageH = tl; }
        } else {
          var base = sizeKey === 'letter' ? LETTER : A4;
          var portrait = base[0] < base[1];
          var landscapeImg = iw > ih;
          var useLandscape = orient === 'landscape' || (orient === 'auto' && landscapeImg);
          pageW = useLandscape ? base[1] : base[0];
          pageH = useLandscape ? base[0] : base[1];
          if (!portrait) { pageW = base[0]; pageH = base[1]; }
        }

        var page = out.addPage([pageW, pageH]);
        var availW = Math.max(1, pageW - margin * 2);
        var availH = Math.max(1, pageH - margin * 2);
        var k = Math.min(availW / iw, availH / ih);
        var dw = iw * k, dh = ih * k;
        page.drawImage(embedded, { x: (pageW - dw) / 2, y: (pageH - dh) / 2, width: dw, height: dh });
        await tick();
      }

      imgProg.set('نكتب الملف…', 96);
      var outBytes = await out.save({ useObjectStreams: true });
      var nm = cleanName($('#i2p-name').value, 'صور') + '.pdf';
      var blob = new Blob([outBytes], { type: 'application/pdf' });
      resultCard(imgRes, blob, nm, fmtSize(blob.size) + ' · ' + imgItems.length + ' صفحة');
    } catch (e) {
      errorCard(imgRes, friendlyError(e, 'الصور'));
    }
    imgProg.done();
    btn.disabled = false;
  });

  /* ================= 4. PDF إلى صور ================= */

  var p2iState = { name: '', bytes: null, doc: null, total: 0 };
  var p2iRes = $('#res-pdf2img');
  var p2iProg = Prog('pdf2img');

  async function loadP2i(file) {
    if (!isPdf(file)) { toast('هذا ليس ملف PDF.'); return; }
    p2iRes.innerHTML = '';
    p2iProg.start('نفتح الملف…');
    try {
      var bytes = await readBytes(file);
      var doc = await openPdfJs(bytes);
      if (p2iState.doc) { try { await p2iState.doc.destroy(); } catch (e) {} }
      p2iState = { name: file.name, bytes: bytes, doc: doc, total: doc.numPages };
      $('#pdf2img-fname').textContent = file.name + ' · ' + doc.numPages + ' صفحة';
      $('#pdf2img-body').hidden = false;
      p2iProg.done();
    } catch (e) {
      p2iProg.done();
      errorCard(p2iRes, friendlyError(e));
    }
  }

  bindDrop($('#drop-pdf2img'), $('#file-pdf2img'), function (files) { loadP2i(files[0]); }, false);
  $('#pdf2img-clear').addEventListener('click', function () {
    if (p2iState.doc) { try { p2iState.doc.destroy(); } catch (e) {} }
    p2iState = { name: '', bytes: null, doc: null, total: 0 };
    $('#pdf2img-body').hidden = true;
    p2iRes.innerHTML = '';
  });

  $('#btn-pdf2img').addEventListener('click', async function () {
    var btn = this;
    btn.disabled = true;
    p2iRes.innerHTML = '';
    p2iProg.start('نبدأ التحويل…');
    try {
      var fmt = $('#p2i-format').value;
      var scale = parseFloat($('#p2i-scale').value) || 2;
      var rangeTxt = $('#p2i-range').value.trim();
      var pages = rangeTxt ? parseRanges(rangeTxt, p2iState.total) : null;
      if (pages && !pages.length) throw new Error('range');
      var list = pages || Array.from({ length: p2iState.total }, function (_, i) { return i + 1; });
      var base = baseName(p2iState.name);
      var mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
      var ext = fmt === 'png' ? '.png' : '.jpg';
      var files = [];

      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        p2iProg.set('نصوّر الصفحة ' + n + ' (' + (i + 1) + ' من ' + list.length + ')', (i / list.length) * 96);
        var page = await p2iState.doc.getPage(n);
        var vp = page.getViewport({ scale: scale });
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        var blob = await new Promise(function (resolve) {
          canvas.toBlob(resolve, mime, fmt === 'jpeg' ? 0.85 : undefined);
        });
        canvas.width = 0; canvas.height = 0;
        page.cleanup();
        if (blob) files.push({ name: cleanName(base, 'صفحة') + '-ص' + n + ext, blob: blob });
        await tick();
      }

      if (!files.length) throw new Error('empty');
      if (files.length === 1) {
        resultCard(p2iRes, files[0].blob, files[0].name);
      } else {
        var zip = new JSZip();
        files.forEach(function (f) { zip.file(f.name, f.blob); });
        p2iProg.set('نجمع في ZIP…', 98);
        var zblob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
        resultCard(p2iRes, zblob, cleanName(base + '-صور', 'صور') + '.zip', files.length + ' صور · ' + fmtSize(zblob.size));
        var grid = document.createElement('div');
        grid.className = 'results-grid';
        files.slice(0, 12).forEach(function (f) {
          var url = URL.createObjectURL(f.blob);
          var cell = document.createElement('div');
          cell.className = 'result';
          cell.innerHTML = '<img alt="" src="' + url + '"><a class="result-dl" download="' + f.name.replace(/"/g, '') + '" href="' + url + '">تحميل</a><span class="result-name"></span>';
          $('.result-name', cell).textContent = f.name;
          grid.appendChild(cell);
        });
        p2iRes.appendChild(grid);
      }
    } catch (e) {
      if (String(e && e.message) === 'range') errorCard(p2iRes, 'النطاق الذي كتبته لا يحتوي صفحات صالحة.');
      else errorCard(p2iRes, friendlyError(e));
    }
    p2iProg.done();
    btn.disabled = false;
  });

  /* ================= 5. تدوير ================= */

  var rotState = { name: '', bytes: null, doc: null, total: 0, sel: {}, rot: {} };
  var rotGrid = $('#rotate-grid');
  var rotRes = $('#res-rotate');
  var rotProg = Prog('rotate');

  async function loadRotate(file) {
    if (!isPdf(file)) { toast('هذا ليس ملف PDF.'); return; }
    rotRes.innerHTML = '';
    rotProg.start('نفتح الملف…');
    try {
      var bytes = await readBytes(file);
      var doc = await openPdfJs(bytes);
      if (rotState.doc) { try { await rotState.doc.destroy(); } catch (e) {} }
      rotState = { name: file.name, bytes: bytes, doc: doc, total: doc.numPages, sel: {}, rot: {} };
      for (var i = 1; i <= doc.numPages; i++) { rotState.sel[i] = true; rotState.rot[i] = 0; }
      $('#rotate-fname').textContent = file.name + ' · ' + doc.numPages + ' صفحة';
      $('#rotate-body').hidden = false;
      buildRotGrid();
    } catch (e) {
      rotProg.done();
      errorCard(rotRes, friendlyError(e));
    }
  }

  function updateRotCount() {
    var n = Object.keys(rotState.sel).filter(function (k) { return rotState.sel[k]; }).length;
    $('#rotate-count').textContent = n + ' من ' + rotState.total + ' صفحة مختارة';
    $('#btn-rotate').disabled = n === 0;
  }

  function rotClass(deg) {
    var d = ((deg % 360) + 360) % 360;
    if (d === 90) return 'rot90';
    if (d === 180) return 'rot180';
    if (d === 270) return 'rot270';
    return '';
  }

  function buildRotGrid() {
    rotGrid.innerHTML = '';
    for (var i = 1; i <= rotState.total; i++) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'pcard' + (rotState.sel[i] ? ' on' : '');
      card.setAttribute('data-page', i);
      card.innerHTML = '<span class="pspin">…</span><span class="pnum">' + i + '</span>';
      card.addEventListener('click', function () {
        var n = Number(this.getAttribute('data-page'));
        rotState.sel[n] = !rotState.sel[n];
        this.classList.toggle('on', !!rotState.sel[n]);
        updateRotCount();
      });
      rotGrid.appendChild(card);
    }
    updateRotCount();
    fillRotThumbs();
  }

  async function fillRotThumbs() {
    var doc = rotState.doc;
    if (!doc) return;
    var cards = $$('.pcard', rotGrid);
    for (var i = 0; i < cards.length; i++) {
      try {
        var url = await thumb(doc, i + 1, 110);
        var img = document.createElement('img');
        img.src = url; img.alt = '';
        var spin = $('.pspin', cards[i]);
        if (spin) spin.remove();
        cards[i].insertBefore(img, cards[i].firstChild);
      } catch (e) {
        var sp = $('.pspin', cards[i]);
        if (sp) sp.textContent = '—';
      }
      if (i % 3 === 0) { rotProg.set('نجهّز الصفحات… ' + (i + 1) + '/' + cards.length, ((i + 1) / cards.length) * 100); await tick(); }
    }
    rotProg.done();
  }

  $$('.chip[data-for="rotate"]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var mode = chip.getAttribute('data-sel');
      for (var i = 1; i <= rotState.total; i++) rotState.sel[i] = mode === 'all';
      $$('.pcard', rotGrid).forEach(function (c) {
        c.classList.toggle('on', !!rotState.sel[Number(c.getAttribute('data-page'))]);
      });
      updateRotCount();
    });
  });

  function applyRotation(delta) {
    var any = false;
    Object.keys(rotState.sel).forEach(function (k) {
      if (!rotState.sel[k]) return;
      any = true;
      rotState.rot[k] = ((rotState.rot[k] || 0) + delta + 360) % 360;
    });
    if (!any) { toast('اختر صفحة واحدة على الأقل.'); return; }
    $$('.pcard', rotGrid).forEach(function (c) {
      var n = Number(c.getAttribute('data-page'));
      var img = $('img', c);
      if (!img) return;
      img.className = rotClass(rotState.rot[n] || 0);
    });
  }

  $('#rot-right').addEventListener('click', function () { applyRotation(90); });
  $('#rot-left').addEventListener('click', function () { applyRotation(270); });
  $('#rot-180').addEventListener('click', function () { applyRotation(180); });

  bindDrop($('#drop-rotate'), $('#file-rotate'), function (files) { loadRotate(files[0]); }, false);
  $('#rotate-clear').addEventListener('click', function () {
    if (rotState.doc) { try { rotState.doc.destroy(); } catch (e) {} }
    rotState = { name: '', bytes: null, doc: null, total: 0, sel: {}, rot: {} };
    $('#rotate-body').hidden = true;
    rotGrid.innerHTML = '';
    rotRes.innerHTML = '';
  });

  $('#btn-rotate').addEventListener('click', async function () {
    var btn = this;
    btn.disabled = true;
    rotRes.innerHTML = '';
    rotProg.start('ندوّر الصفحات…');
    try {
      var out = await openPdfLib(rotState.bytes);
      var pages = out.getPages();
      var changed = 0;
      for (var i = 1; i <= rotState.total; i++) {
        var d = rotState.rot[i] || 0;
        if (!d) continue;
        var p = pages[i - 1];
        var cur = p.getRotation().angle || 0;
        p.setRotation(PDFLib.degrees(((cur + d) % 360 + 360) % 360));
        changed++;
        if (i % 5 === 0) { rotProg.set('صفحة ' + i + ' من ' + rotState.total, (i / rotState.total) * 90); await tick(); }
      }
      rotProg.set('نكتب الملف…', 94);
      var bytes = await out.save({ useObjectStreams: true });
      var blob = new Blob([bytes], { type: 'application/pdf' });
      resultCard(rotRes, blob, cleanName(baseName(rotState.name) + '-مدور', 'مدور') + '.pdf', fmtSize(blob.size) + ' · ' + changed + ' صفحة مدوّرة');
    } catch (e) {
      errorCard(rotRes, friendlyError(e));
    }
    rotProg.done();
    btn.disabled = false;
  });

  /* ================= 6. تصغير الحجم ================= */

  var shrinkState = { name: '', bytes: null, doc: null, total: 0 };
  var shrinkRes = $('#res-shrink');
  var shrinkProg = Prog('shrink');

  async function loadShrink(file) {
    if (!isPdf(file)) { toast('هذا ليس ملف PDF.'); return; }
    shrinkRes.innerHTML = '';
    shrinkProg.start('نفتح الملف…');
    try {
      var bytes = await readBytes(file);
      var doc = await openPdfJs(bytes);
      if (shrinkState.doc) { try { await shrinkState.doc.destroy(); } catch (e) {} }
      shrinkState = { name: file.name, bytes: bytes, doc: doc, total: doc.numPages };
      $('#shrink-fname').textContent = file.name + ' · ' + doc.numPages + ' صفحة · ' + fmtSize(bytes.length);
      $('#shrink-body').hidden = false;
      shrinkProg.done();
    } catch (e) {
      shrinkProg.done();
      errorCard(shrinkRes, friendlyError(e));
    }
  }

  bindDrop($('#drop-shrink'), $('#file-shrink'), function (files) { loadShrink(files[0]); }, false);
  $('#shrink-clear').addEventListener('click', function () {
    if (shrinkState.doc) { try { shrinkState.doc.destroy(); } catch (e) {} }
    shrinkState = { name: '', bytes: null, doc: null, total: 0 };
    $('#shrink-body').hidden = true;
    shrinkRes.innerHTML = '';
  });

  $$('input[name="shrink-mode"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var mode = (document.querySelector('input[name="shrink-mode"]:checked') || {}).value;
      $('#shrink-raster-opts').hidden = mode !== 'raster';
    });
  });

  $('#btn-shrink').addEventListener('click', async function () {
    var btn = this;
    btn.disabled = true;
    shrinkRes.innerHTML = '';
    var before = shrinkState.bytes.length;
    shrinkProg.start('نبدأ…');
    try {
      var mode = (document.querySelector('input[name="shrink-mode"]:checked') || {}).value || 'raster';
      var outBytes, note;

      if (mode === 'meta') {
        var doc = await openPdfLib(shrinkState.bytes);
        doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]);
        doc.setCreator(''); doc.setProducer('');
        outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
        note = 'حذف البيانات الوصفية فقط، والنص بقي كما هو.';
      } else {
        var dpi = parseFloat($('#shrink-dpi').value) || 100;
        var quality = parseFloat($('#shrink-quality').value) || 0.7;
        var out = await PDFLib.PDFDocument.create();
        var scale = dpi / 72;
        for (var i = 1; i <= shrinkState.total; i++) {
          shrinkProg.set('نحوّل الصفحة ' + i + ' من ' + shrinkState.total, ((i - 1) / shrinkState.total) * 94);
          var page = await shrinkState.doc.getPage(i);
          var vp = page.getViewport({ scale: scale });
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          var jpegBlob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', quality); });
          var jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
          canvas.width = 0; canvas.height = 0;
          page.cleanup();
          var embedded = await out.embedJpg(jpegBytes);
          var baseVp = page.getViewport({ scale: 1 });
          var np = out.addPage([baseVp.width, baseVp.height]);
          np.drawImage(embedded, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
          await tick();
        }
        shrinkProg.set('نكتب الملف…', 96);
        outBytes = await out.save({ useObjectStreams: true });
        note = 'الصفحات صارت صوراً (دقة ' + dpi + '، جودة ' + Math.round(quality * 100) + '%).';
      }

      var blob = new Blob([outBytes], { type: 'application/pdf' });
      var saved = before - blob.size;
      var pct = Math.round((saved / before) * 100);
      var msg = 'قبل: ' + fmtSize(before) + ' · بعد: ' + fmtSize(blob.size);
      if (saved > 0) msg += ' · توفير ' + pct + '%';
      else msg += ' · لم يصغر الملف' + (mode === 'meta' ? ' (طبيعي في هذا الخيار)' : '');
      resultCard(shrinkRes, blob, cleanName(baseName(shrinkState.name) + '-مصغر', 'مصغر') + '.pdf', msg);
      var p = document.createElement('p');
      p.className = 'hint';
      p.textContent = note;
      shrinkRes.appendChild(p);
      if (saved <= 0) toast('الملف لم يصغر. جرّب دقة أقل أو جودة أقل.');
    } catch (e) {
      errorCard(shrinkRes, friendlyError(e));
    }
    shrinkProg.done();
    btn.disabled = false;
  });

  /* ---------- واجهة مشتركة للأدوات الإضافية ---------- */

  window.WaraqPdf = {
    PDFLib: PDFLib, pdfjsLib: pdfjsLib,
    $: $, $$: $$,
    readBytes: readBytes, openPdfJs: openPdfJs, openPdfLib: openPdfLib,
    thumb: thumb, toast: toast, Prog: Prog, fmtSize: fmtSize,
    baseName: baseName, cleanName: cleanName, resultCard: resultCard,
    errorCard: errorCard, friendlyError: friendlyError, tick: tick,
    isPdf: isPdf, bindDrop: bindDrop,
    makeSortable: makeSortable, orderFromDom: orderFromDom
  };

  /* ---------- البدء ---------- */

  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace('#', '');
    if (h && document.querySelector('.panel[data-panel="' + h + '"]')) activate(h, false);
  });

  var initial = (location.hash || '').replace('#', '');
  if (initial && document.querySelector('.panel[data-panel="' + initial + '"]')) {
    tabs.forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tool') === initial); });
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== initial; });
  }
})();
