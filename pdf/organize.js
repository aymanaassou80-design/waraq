/* تنظيم الصفحات — إعادة ترتيب، حذف، أرقام صفحات وعلامة مائية.
   كل شيء داخل المتصفح: الملف ما كيخرجش من الجهاز. */
(function () {
  'use strict';
  var W = window.WaraqPdf;
  if (!W) return;
  var PDFLib = W.PDFLib, $ = W.$, $$ = W.$$;

  var body = $('#organize-body'), grid = $('#organize-grid');
  var countEl = $('#organize-count'), fnameEl = $('#organize-fname');
  var resEl = $('#res-organize'), prog = W.Prog('organize');
  var btn = $('#btn-organize');

  var st = { name: '', bytes: null, doc: null, pages: [], removed: [], seq: 0 };

  /* ---------- الحالة والعدّاد ---------- */

  function renumber() {
    $$('.ocard', grid).forEach(function (c, i) {
      $('.onum', c).textContent = i + 1;
    });
    var n = st.pages.length;
    var t = n + (n === 1 ? ' صفحة' : ' صفحات');
    if (st.removed.length) t += ' · حُذفت ' + st.removed.length;
    countEl.textContent = t;
    btn.disabled = n === 0;
  }

  function syncOrder() {
    var ids = $$('.ocard', grid).map(function (c) { return c.getAttribute('data-id'); });
    st.pages.sort(function (a, b) { return ids.indexOf(a.id) - ids.indexOf(b.id); });
    renumber();
  }

  /* ---------- الصور المصغّرة (بالكسل: تترسم غير ملي كتظهر) ---------- */

  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { io.unobserve(en.target); loadThumb(en.target); }
    });
  }, { rootMargin: '200px' }) : null;

  async function loadThumb(card) {
    var idx = parseInt(card.getAttribute('data-src'), 10);
    var img = $('img', card);
    if (!img || img.getAttribute('src')) return;
    try {
      var url = await W.thumb(st.doc, idx + 1, 180);
      img.src = url;
      card.classList.add('loaded');
    } catch (e) { /* نترك المكان فارغاً */ }
  }

  /* ---------- بناء الشبكة ---------- */

  function makeCard(page) {
    var card = document.createElement('div');
    card.className = 'ocard';
    card.setAttribute('data-id', page.id);
    card.setAttribute('data-src', page.src);
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'listitem');
    card.innerHTML =
      '<button type="button" class="odel" aria-label="حذف الصفحة">×</button>' +
      '<span class="oplace">' + (page.src + 1) + '</span>' +
      '<img alt="" hidden>' +
      '<span class="onum"></span>';
    $('.odel', card).addEventListener('click', function (e) {
      e.stopPropagation();
      removePage(page.id);
    });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removePage(page.id); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        var sib = e.key === 'ArrowRight' ? card.previousElementSibling : card.nextElementSibling;
        if (sib) { grid.insertBefore(card, e.key === 'ArrowRight' ? sib : sib.nextSibling); syncOrder(); card.focus(); }
      }
    });
    return card;
  }

  function renderAll() {
    grid.innerHTML = '';
    st.pages.forEach(function (p) {
      var c = makeCard(p);
      grid.appendChild(c);
      if (io) io.observe(c); else loadThumb(c);
    });
    renumber();
  }

  function removePage(id) {
    var i = st.pages.findIndex(function (p) { return p.id === id; });
    if (i < 0) return;
    st.removed.push({ page: st.pages[i], index: i });
    st.pages.splice(i, 1);
    var card = grid.querySelector('.ocard[data-id="' + id + '"]');
    if (card) { if (io) io.unobserve(card); card.remove(); }
    renumber();
  }

  function undo() {
    var last = st.removed.pop();
    if (!last) { W.toast('ما كاين ما نتراجع عليه'); return; }
    var at = Math.min(last.index, st.pages.length);
    st.pages.splice(at, 0, last.page);
    renderAll();
    W.toast('رجعت الصفحة ' + (last.page.src + 1));
  }

  function resetAll() {
    st.pages = [];
    var n = st.doc.numPages;
    for (var i = 0; i < n; i++) st.pages.push({ id: 'p' + (++st.seq), src: i });
    st.removed = [];
    renderAll();
  }

  /* ---------- السحب لإعادة الترتيب ---------- */

  grid.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.odel')) return;
    var card = e.target.closest('.ocard');
    if (!card) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var startX = e.clientX, startY = e.clientY, moved = false;
    card.classList.add('dragging');

    function onMove(ev) {
      if (!moved && Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < 6) return;
      moved = true;
      ev.preventDefault();
      var el = document.elementFromPoint(ev.clientX, ev.clientY);
      var over = el && el.closest ? el.closest('.ocard') : null;
      if (!over || over === card || !grid.contains(over)) return;
      var r = over.getBoundingClientRect();
      var before = ev.clientX > r.left + r.width / 2;
      grid.insertBefore(card, before ? over : over.nextSibling);
    }
    function onUp() {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      card.classList.remove('dragging');
      if (moved) syncOrder();
    }
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  });

  /* ---------- إظهار خيارات كل إضافة ---------- */

  $('#org-num-on').addEventListener('change', function () { $('#org-num-opts').hidden = !this.checked; });
  $('#org-wm-on').addEventListener('change', function () { $('#org-wm-opts').hidden = !this.checked; });
  var opv = $('#org-wm-opacity'), opvLabel = $('#org-wm-opv');
  opv.addEventListener('input', function () { opvLabel.textContent = Math.round(opv.value * 100) + '%'; });

  /* ---------- تحميل الملف ---------- */

  async function openFile(file) {
    if (!W.isPdf(file)) { W.toast('هاد الملف ماشي PDF'); return; }
    resEl.innerHTML = '';
    grid.innerHTML = '';
    st.pages = [];
    st.removed = [];
    st.bytes = null;
    btn.disabled = true;
    countEl.textContent = '';
    prog.start('نقرا الملف…');
    try {
      var bytes = await W.readBytes(file);
      var doc = await W.openPdfJs(bytes);
      st.name = file.name;
      st.bytes = bytes;
      st.doc = doc;
      st.seq = 0;
      st.removed = [];
      fnameEl.textContent = file.name + ' · ' + W.fmtSize(file.size);
      resetAll();
      body.hidden = false;
      prog.done();
      if (doc.numPages > 60) W.toast('الملف فيه ' + doc.numPages + ' صفحة — الصور المصغّرة كتترسم بالتدريج');
    } catch (e) {
      prog.done();
      W.errorCard(resEl, W.friendlyError(e, 'الملف'));
    }
  }

  W.bindDrop($('#drop-organize'), $('#file-organize'), function (files) { openFile(files[0]); }, false);
  $('#organize-clear').addEventListener('click', function () {
    body.hidden = true; resEl.innerHTML = ''; st.doc = null; st.bytes = null; st.pages = []; st.removed = [];
    $('#file-organize').click();
  });
  $('#org-undo').addEventListener('click', undo);
  $('#org-reset').addEventListener('click', function () { if (st.doc) resetAll(); });

  /* ---------- العلامة المائية كنص مرسوم ---------- */

  function textPng(text, size) {
    var scale = 4;
    var font = '700 ' + (size * scale) + 'px "Segoe UI", Tahoma, "Noto Naskh Arabic", "Geeza Pro", sans-serif';
    var c = document.createElement('canvas');
    var ctx = c.getContext('2d');
    ctx.font = font;
    var wpx = Math.ceil(ctx.measureText(text).width) + 16 * scale;
    var hpx = Math.ceil(size * scale * 1.5);
    c.width = Math.max(2, wpx);
    c.height = Math.max(2, hpx);
    ctx = c.getContext('2d');
    ctx.font = font;
    ctx.fillStyle = '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, c.height / 2);
    return new Promise(function (resolve, reject) {
      c.toBlob(function (b) {
        if (!b) { reject(new Error('png')); return; }
        b.arrayBuffer().then(function (ab) {
          resolve({ bytes: new Uint8Array(ab), w: c.width / scale, h: c.height / scale });
        });
      }, 'image/png');
    });
  }

  function place(cx, cy, w, h, deg) {
    var t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    return { x: cx - (w / 2) * c + (h / 2) * s, y: cy - (w / 2) * s - (h / 2) * c };
  }

  /* ---------- التطبيق ---------- */

  btn.addEventListener('click', async function () {
    if (!st.pages.length || !st.bytes) return;
    btn.disabled = true;
    resEl.innerHTML = '';
    prog.start('نجهّز الملف…');
    try {
      var src = await PDFLib.PDFDocument.load(st.bytes, { updateMetadata: false });
      var out = await PDFLib.PDFDocument.create();
      out.setProducer('waraq');
      out.setCreator('waraq — أدوات تعمل داخل المتصفح');
      var copied = await out.copyPages(src, st.pages.map(function (p) { return p.src; }));
      for (var i = 0; i < copied.length; i++) {
        out.addPage(copied[i]);
        if (i % 8 === 0) { prog.set('ننسخ الصفحات…', 8 + (i / copied.length) * 45); await W.tick(); }
      }

      // حذف حقول النماذج من الصفحات المنسوخة: مراجعها تبقى في الملف الأصلي فقط
      var PDFName = PDFLib.PDFName;
      out.getPages().forEach(function (p) {
        var annots = p.node.Annots();
        if (!annots) return;
        for (var k = annots.size() - 1; k >= 0; k--) {
          var dict = out.context.lookup(annots.get(k));
          var sub = dict && dict.get ? dict.get(PDFName.of('Subtype')) : null;
          if (sub && String(sub) === '/Widget') annots.remove(k);
        }
        if (annots.size() === 0) p.node.delete(PDFName.of('Annots'));
      });

      prog.set('نضيف الخيارات…', 60);
      var notes = [];
      var pages = out.getPages();

      // أرقام الصفحات
      if ($('#org-num-on').checked) {
        var pos = $('#org-num-pos').value;
        var fmt = $('#org-num-fmt').value;
        var size = Math.max(6, Math.min(36, parseInt($('#org-num-size').value, 10) || 11));
        var start = Math.max(1, parseInt($('#org-num-start').value, 10) || 1);
        var skip = $('#org-num-skip').checked;
        var font = await out.embedFont(PDFLib.StandardFonts.Helvetica);
        var first = skip ? 1 : 0;
        var last = start + (pages.length - first) - 1;
        pages.forEach(function (p, i) {
          if (i < first) return;
          var n = start + (i - first);
          var label = fmt === 'of' ? n + ' / ' + last : String(n);
          var s = p.getSize(), m = 24;
          var tw = font.widthOfTextAtSize(label, size);
          var x = pos.indexOf('right') >= 0 ? s.width - m - tw : pos.indexOf('left') >= 0 ? m : (s.width - tw) / 2;
          var y = pos.indexOf('top') >= 0 ? s.height - m - size : m;
          p.drawText(label, { x: x, y: y, size: size, font: font, color: PDFLib.rgb(0.25, 0.31, 0.3) });
        });
        notes.push('أرقام الصفحات: ' + (fmt === 'of' ? 'n / المجموع' : 'رقم فقط'));
      }

      // علامة مائية
      if ($('#org-wm-on').checked) {
        var text = ($('#org-wm-text').value || '').trim() || 'مسودة';
        var opacity = Math.max(0.03, Math.min(0.6, parseFloat($('#org-wm-opacity').value) || 0.15));
        var wmSize = Math.max(12, Math.min(160, parseInt($('#org-wm-size').value, 10) || 48));
        var angle = parseInt($('#org-wm-angle').value, 10) || 0;
        var tile = $('#org-wm-tile').checked;
        var png = await textPng(text, wmSize);
        var img = await out.embedPng(png.bytes);
        pages.forEach(function (p) {
          var s = p.getSize();
          if (!tile) {
            var pt = place(s.width / 2, s.height / 2, png.w, png.h, angle);
            p.drawImage(img, { x: pt.x, y: pt.y, width: png.w, height: png.h, rotate: PDFLib.degrees(angle), opacity: opacity });
          } else {
            var stepX = png.w * 1.2, stepY = png.h * 2.4;
            for (var y = -png.h; y < s.height + png.h; y += stepY) {
              for (var x = -png.w; x < s.width + png.w; x += stepX) {
                var q = place(x, y, png.w, png.h, angle);
                p.drawImage(img, { x: q.x, y: q.y, width: png.w, height: png.h, rotate: PDFLib.degrees(angle), opacity: opacity });
              }
            }
          }
        });
        notes.push('علامة مائية: «' + text + '»');
      }

      prog.set('نكتب الملف…', 92);
      var bytes = await out.save({ useObjectStreams: true });
      var blob = new Blob([bytes], { type: 'application/pdf' });
      var name = W.cleanName(W.baseName(st.name) + '-منظم', 'منظم') + '.pdf';
      var info = pages.length + (pages.length === 1 ? ' صفحة' : ' صفحات') + ' · ' + W.fmtSize(blob.size);
      if (st.removed.length) info += ' · حذفت ' + st.removed.length;
      W.resultCard(resEl, blob, name, info);
      if (notes.length) {
        var p = document.createElement('p');
        p.className = 'hint';
        p.textContent = notes.join(' · ');
        resEl.appendChild(p);
      }
    } catch (e) {
      W.errorCard(resEl, W.friendlyError(e, 'الملف'));
    }
    prog.done();
    btn.disabled = st.pages.length === 0;
  });
})();
