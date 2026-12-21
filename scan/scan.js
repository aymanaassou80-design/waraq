/* ورق — سكانير المستندات
   كلشي كيتم داخل المتصفح: كاميرا (getUserMedia)، تصحيح المنظور على canvas،
   تحسين الصورة، وتجميع PDF بـ pdf-lib. حتى بايت ما كيتصيفط لأي خادم. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var MAX_WORK = 2400;   // أقصى بعد للصورة الأصلية باش المعالجة تبقى خفيفة
  var MAX_CORRECT = 1750; // أقصى بعد بعد تصحيح المنظور
  var MAX_EXPORT = 1650;  // أقصى بعد فـ PDF

  var state = {
    pages: [],            // {id, canvas, w, h, jpegPreview}
    mode: 'color',
    brightness: 0,
    contrast: 0,
    selected: null,
    busy: false
  };
  var pageSeq = 0;

  /* ---------- أدوات صغيرة ---------- */
  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }
  function setProgress(pct, text) {
    var box = $('progress');
    if (pct == null) { box.hidden = true; return; }
    box.hidden = false;
    $('progress-fill').style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (text) $('progress-text').textContent = text;
  }
  function nextFrame() {
    return new Promise(function (r) { requestAnimationFrame(function () { setTimeout(r, 0); }); });
  }
  function pagesWord(n) {
    if (n === 1) return 'صفحة واحدة';
    if (n === 2) return 'صفحتان';
    if (n <= 10) return n + ' صفحات';
    return n + ' صفحة';
  }
  function imagesWord(n) {
    if (n === 1) return 'صورة واحدة';
    if (n === 2) return 'صورتان';
    if (n <= 10) return n + ' صور';
    return n + ' صورة';
  }
  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' بايت';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' كيلوبايت';
    return (bytes / (1024 * 1024)).toFixed(1) + ' ميغابايت';
  }
  function todayStamp() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /* ---------- تحميل صورة من ملف ---------- */
  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('تعذر قراءة الصورة')); };
      img.src = url;
    });
  }

  // ترسم الصورة على canvas، مع تصغير إلا كانت كبيرة، وتصحح دوران EXIF
  function imageToCanvas(img, maxSide) {
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('صورة فارغة');
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var c = makeCanvas(w * scale, h * scale);
    var ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  /* ---------- الكاميرا ---------- */
  var cam = { stream: null, facing: 'environment', shots: 0 };

  function cameraSupported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  async function openCamera() {
    if (!cameraSupported()) { openFilePicker(true); return; }
    $('cam-overlay').hidden = false;
    $('cam-count').textContent = String(cam.shots);
    $('cam-hint').textContent = 'صوّر الورقة كاملة، الضو من الفوق، والورقة على خلفية غامقة إلا قدرت.';
    try {
      await startStream();
    } catch (err) {
      closeCamera();
      toast('المتصفح ما سمحش بالكاميرا. غادي نفتح ليك اختيار الصور.');
      openFilePicker(true);
    }
  }

  async function startStream() {
    stopStream();
    var constraints = {
      audio: false,
      video: {
        facingMode: { ideal: cam.facing },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    };
    var stream = await navigator.mediaDevices.getUserMedia(constraints);
    cam.stream = stream;
    var v = $('cam-video');
    v.srcObject = stream;
    v.setAttribute('playsinline', '');
    await v.play().catch(function () {});
    $('cam-shutter').disabled = false;
  }

  function stopStream() {
    if (cam.stream) {
      cam.stream.getTracks().forEach(function (t) { t.stop(); });
      cam.stream = null;
    }
    $('cam-video').srcObject = null;
  }

  function closeCamera() {
    stopStream();
    $('cam-overlay').hidden = true;
    cam.shots = 0;
  }

  async function takeShot() {
    var v = $('cam-video');
    if (!v.videoWidth) { toast('الكاميرا مازال ما واجداش، عاود جرّب.'); return; }
    $('cam-shutter').disabled = true;
    var c = makeCanvas(v.videoWidth, v.videoHeight);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    cam.shots += 1;
    $('cam-count').textContent = String(cam.shots);
    await addPageFromCanvas(c, true);
    $('cam-shutter').disabled = false;
  }

  /* ---------- اختيار الصور ---------- */
  function openFilePicker(useCapture) {
    var input = useCapture ? $('file-input-capture') : $('file-input');
    input.value = '';
    input.click();
  }

  async function handleFiles(files) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    for (var i = 0; i < list.length; i++) {
      try {
        var img = await loadImageFromFile(list[i]);
        var canvas = imageToCanvas(img, MAX_WORK);
        await addPageFromCanvas(canvas, list.length > 1);
      } catch (e) {
        toast('ما قدرتش نقرا شي صورة. جرّب صورة JPG ولا PNG.');
      }
    }
  }

  /* ---------- كشف حدود الورقة ---------- */
  // كيرجع 4 نقط [x,y] بترتيب: فوق-يسار، فوق-يمين، تحت-يمين، تحت-يسار (إحداثيات الصورة)
  function detectCorners(srcCanvas) {
    var scale = Math.min(1, 340 / Math.max(srcCanvas.width, srcCanvas.height));
    var w = Math.max(24, Math.round(srcCanvas.width * scale));
    var h = Math.max(24, Math.round(srcCanvas.height * scale));
    var small = makeCanvas(w, h);
    var sctx = small.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(srcCanvas, 0, 0, w, h);
    var data = sctx.getImageData(0, 0, w, h).data;

    var n = w * h;
    var gray = new Float32Array(n);
    for (var i = 0, p = 0; i < n; i++, p += 4) {
      gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    }
    var blur = boxBlur(gray, w, h, 1);
    var grad = sobel(blur, w, h);
    // عتبات متعددة: العتبة اللي كتفصل الورقة على الخلفية ماشي دايماً هي عتبة Otsu
    var cands = thresholds(blur, w, h);
    var best = null;
    var masks = [];
    for (var ci = 0; ci < cands.length; ci++) {
      var mk = new Uint8Array(n);
      var thr = cands[ci][0], bright0 = cands[ci][1];
      for (var k = 0; k < n; k++) mk[k] = bright0 ? (blur[k] > thr ? 1 : 0) : (blur[k] < thr ? 1 : 0);
      masks.push(mk);
    }
    masks.push(adaptiveMask(blur, w, h, true, 1.04));
    masks.push(adaptiveMask(blur, w, h, false, 0.96));

    for (var mi = 0; mi < masks.length; mi++) {
      var mask = masks[mi];
      var frac = 0;
      for (var f2 = 0; f2 < n; f2++) frac += mask[f2];
      if (frac < n * 0.05 || frac > n * 0.97) continue;
      var mm = morph(mask, w, h);
      var cand = candidate(mm, w, h, grad);
      if (cand && (!best || cand.score > best.score)) best = cand;
    }
    if (!best) return insetQuad(srcCanvas.width, srcCanvas.height);

    var pts = best.quad;
    var refined = refineQuad(pts, grad, w, h);
    if (refined && quadArea(refined) > quadArea(pts) * 0.7 && quadArea(refined) < quadArea(pts) * 1.35) pts = refined;

    var inv = 1 / scale;
    return pts.map(function (q) {
      return [
        Math.min(srcCanvas.width, Math.max(0, q[0] * inv)),
        Math.min(srcCanvas.height, Math.max(0, q[1] * inv))
      ];
    });
  }

  // عتبة محلية: كتعالج الضو اللي كيتبدل من فوق لتحت فالتصويرة
  function adaptiveMask(blur, w, h, bright, k) {
    var integral = new Float64Array((w + 1) * (h + 1));
    for (var y = 1; y <= h; y++) {
      var rowSum = 0;
      for (var x = 1; x <= w; x++) {
        rowSum += blur[(y - 1) * w + (x - 1)];
        integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + rowSum;
      }
    }
    var r = Math.max(8, Math.round(Math.min(w, h) / 6));
    var mask = new Uint8Array(w * h);
    for (var yy = 0; yy < h; yy++) {
      var y0 = Math.max(0, yy - r), y1 = Math.min(h, yy + r + 1);
      for (var xx = 0; xx < w; xx++) {
        var x0 = Math.max(0, xx - r), x1 = Math.min(w, xx + r + 1);
        var sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1]
                - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
        var mean = sum / ((y1 - y0) * (x1 - x0));
        var v = blur[yy * w + xx];
        mask[yy * w + xx] = bright ? (v > mean * k ? 1 : 0) : (v < mean * k ? 1 : 0);
      }
    }
    return mask;
  }

  function thresholds(blur, w, h) {
    var hist = new Float64Array(256);
    var n = w * h;
    for (var i = 0; i < n; i++) hist[Math.min(255, Math.max(0, blur[i] | 0))]++;
    function pct(q) {
      var acc = 0, target = n * q;
      for (var t = 0; t < 256; t++) { acc += hist[t]; if (acc >= target) return t; }
      return 255;
    }
    // وسيط حدود الصورة = مستوى الخلفية
    var band = Math.max(2, Math.round(Math.min(w, h) * 0.04));
    var bh = new Float64Array(256), bn = 0;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (x < band || y < band || x >= w - band || y >= h - band) {
          bh[Math.min(255, Math.max(0, blur[y * w + x] | 0))]++; bn++;
        }
      }
    }
    var med = 128, acc2 = 0;
    for (var t2 = 0; t2 < 256; t2++) { acc2 += bh[t2]; if (acc2 >= bn / 2) { med = t2; break; } }
    var tOtsu = otsu(blur);
    var tBright = Math.round((med + pct(0.995)) / 2);
    var tDark = Math.round((med + pct(0.005)) / 2);
    var out = [[tBright, true], [tDark, false], [tOtsu, true], [tOtsu, false]];
    var seen = {}, uniq = [];
    out.forEach(function (c) {
      var key = c[0] + ':' + c[1];
      if (seen[key]) return;
      seen[key] = 1; uniq.push(c);
    });
    return uniq;
  }

  // مكوّن واحد كبير + تقييم: قوة الحدود على الأضلاع وكمية التعبئة داخل الشكل
  function candidate(mask, w, h, grad) {
    var comp = largestComponent(mask, w, h);
    var n = w * h;
    if (!comp || comp.count < n * 0.06) return null;
    var quad = extremeQuad(comp.pixels, w);
    if (!quad) return null;
    var area = quadArea(quad);
    if (area < n * 0.06) return null;
    var fill = Math.min(1, comp.count / area);
    if (fill < 0.55) return null;
    var edge = edgeScore(quad, grad, w, h);
    if (edge < 6) return null;
    var framePenalty = area > n * 0.97 ? 0.5 : 1;
    return { quad: quad, score: edge * (0.4 + 0.6 * fill) * framePenalty };
  }

  function edgeScore(quad, grad, w, h) {
    var total = 0, cnt = 0;
    for (var s = 0; s < 4; s++) {
      var p1 = quad[s], p2 = quad[(s + 1) % 4];
      for (var t = 0.1; t <= 0.9001; t += 0.1) {
        var x = Math.round(p1[0] + (p2[0] - p1[0]) * t);
        var y = Math.round(p1[1] + (p2[1] - p1[1]) * t);
        var m = 0;
        for (var dy = -2; dy <= 2; dy++) {
          for (var dx = -2; dx <= 2; dx++) {
            var xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            var g = grad[yy * w + xx];
            if (g > m) m = g;
          }
        }
        total += m; cnt++;
      }
    }
    return cnt ? total / cnt : 0;
  }

  function insetQuad(W, H) {
    var mx = W * 0.08, my = H * 0.08;
    return [[mx, my], [W - mx, my], [W - mx, H - my], [mx, H - my]];
  }

  function boxBlur(src, w, h, r) {
    var out = new Float32Array(src.length);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var s = 0, c = 0;
        for (var dy = -r; dy <= r; dy++) {
          var yy = y + dy; if (yy < 0 || yy >= h) continue;
          for (var dx = -r; dx <= r; dx++) {
            var xx = x + dx; if (xx < 0 || xx >= w) continue;
            s += src[yy * w + xx]; c++;
          }
        }
        out[y * w + x] = s / c;
      }
    }
    return out;
  }

  function otsu(gray) {
    var hist = new Float64Array(256);
    for (var i = 0; i < gray.length; i++) hist[Math.min(255, Math.max(0, gray[i] | 0))]++;
    var total = gray.length, sum = 0;
    for (var t = 0; t < 256; t++) sum += t * hist[t];
    var sumB = 0, wB = 0, best = 0, bestT = 128;
    for (var tt = 0; tt < 256; tt++) {
      wB += hist[tt]; if (!wB) continue;
      var wF = total - wB; if (!wF) break;
      sumB += tt * hist[tt];
      var mB = sumB / wB, mF = (sum - sumB) / wF;
      var between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; bestT = tt; }
    }
    return bestT;
  }

  // إغلاق صغير باش نمسحو النقط والثقوب
  function morph(mask, w, h) {
    var out = new Uint8Array(mask.length);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var on = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < h && xx >= 0 && xx < w && mask[yy * w + xx]) on++;
      }
      out[y * w + x] = on >= 5 ? 1 : 0;
    }
    return out;
  }

  function largestComponent(mask, w, h) {
    var seen = new Uint8Array(mask.length);
    var stack = new Int32Array(mask.length);
    var best = null;
    for (var i = 0; i < mask.length; i++) {
      if (!mask[i] || seen[i]) continue;
      var sp = 0, count = 0, pixels = [];
      stack[sp++] = i; seen[i] = 1;
      while (sp > 0) {
        var idx = stack[--sp];
        count++; pixels.push(idx);
        var x = idx % w, y = (idx - x) / w;
        if (x > 0 && mask[idx - 1] && !seen[idx - 1]) { seen[idx - 1] = 1; stack[sp++] = idx - 1; }
        if (x < w - 1 && mask[idx + 1] && !seen[idx + 1]) { seen[idx + 1] = 1; stack[sp++] = idx + 1; }
        if (y > 0 && mask[idx - w] && !seen[idx - w]) { seen[idx - w] = 1; stack[sp++] = idx - w; }
        if (y < h - 1 && mask[idx + w] && !seen[idx + w]) { seen[idx + w] = 1; stack[sp++] = idx + w; }
      }
      if (!best || count > best.count) best = { count: count, pixels: pixels };
    }
    return best;
  }

  function extremeQuad(pixels, w) {
    var a = null, b = null, c = null, d = null;
    var v1 = -Infinity, v2 = -Infinity, v3 = Infinity, v4 = Infinity;
    for (var i = 0; i < pixels.length; i++) {
      var idx = pixels[i];
      var x = idx % w, y = (idx - x) / w;
      var s1 = x + y, s2 = x - y;
      if (s1 > v1) { v1 = s1; a = [x, y]; }   // تحت-يمين (صورة)
      if (s1 < v3) { v3 = s1; c = [x, y]; }   // فوق-يسار
      if (s2 > v2) { v2 = s2; b = [x, y]; }   // فوق-يمين
      if (s2 < v4) { v4 = s2; d = [x, y]; }   // تحت-يسار
    }
    if (!a || !b || !c || !d) return null;
    var quad = [c, b, a, d]; // TL, TR, BR, BL
    // إلا تلاصقو ركنين، ما كايناش ورقة واضحة
    for (var j = 0; j < 4; j++) {
      var q1 = quad[j], q2 = quad[(j + 1) % 4];
      if (Math.abs(q1[0] - q2[0]) < 2 && Math.abs(q1[1] - q2[1]) < 2) return null;
    }
    return quad;
  }

  function quadArea(q) {
    var s = 0;
    for (var i = 0; i < 4; i++) {
      var p = q[i], n = q[(i + 1) % 4];
      s += p[0] * n[1] - n[0] * p[1];
    }
    return Math.abs(s) / 2;
  }

  function sobel(gray, w, h) {
    var g = new Float32Array(gray.length);
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x;
        var gx = -gray[i - w - 1] - 2 * gray[i - 1] - gray[i + w - 1] + gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1];
        var gy = -gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1] + gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1];
        g[i] = Math.sqrt(gx * gx + gy * gy);
      }
    }
    return g;
  }

  // كيصلح كل ضلع: كيقلب على أقوى تغير فالصورة قريب من الضلع، ومن بعد كيقطع الخطوط
  function refineQuad(quad, grad, w, h) {
    var lines = [];
    for (var s = 0; s < 4; s++) {
      var p1 = quad[s], p2 = quad[(s + 1) % 4];
      var dx = p2[0] - p1[0], dy = p2[1] - p1[1];
      var len = Math.hypot(dx, dy);
      if (len < 8) return null;
      var nx = -dy / len, ny = dx / len;
      var pts = [];
      for (var t = 0.08; t <= 0.92; t += 0.042) {
        var bx = p1[0] + dx * t, by = p1[1] + dy * t;
        var best = 0, bestOff = 0;
        for (var o = -10; o <= 10; o += 0.5) {
          var sx = Math.round(bx + nx * o), sy = Math.round(by + ny * o);
          if (sx < 1 || sy < 1 || sx >= w - 1 || sy >= h - 1) continue;
          var g = grad[sy * w + sx];
          if (g > best) { best = g; bestOff = o; }
        }
        if (best > 12) pts.push([bx + nx * bestOff, by + ny * bestOff]);
      }
      if (pts.length < 10) return null;
      lines.push(fitLine(pts));
    }
    var out = [];
    for (var i = 0; i < 4; i++) {
      var a = lines[(i + 3) % 4], b = lines[i];
      var p = intersect(a, b);
      if (!p) return null;
      out.push(p);
    }
    // out[i] = تقاطع الضلع i-1 مع الضلع i → TL, TR, BR, BL
    return out;
  }

  function fitLine(pts) {
    var mx = 0, my = 0;
    for (var i = 0; i < pts.length; i++) { mx += pts[i][0]; my += pts[i][1]; }
    mx /= pts.length; my /= pts.length;
    var sxx = 0, syy = 0, sxy = 0;
    for (var j = 0; j < pts.length; j++) {
      var dx = pts[j][0] - mx, dy = pts[j][1] - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    var ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return { px: mx, py: my, dx: Math.cos(ang), dy: Math.sin(ang) };
  }

  function intersect(a, b) {
    var det = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(det) < 1e-6) return null;
    var t = ((b.px - a.px) * b.dy - (b.py - a.py) * b.dx) / det;
    return [a.px + a.dx * t, a.py + a.dy * t];
  }

  /* ---------- محرر الحدود ---------- */
  var edit = null; // {src, quad, onApply, fromCamera}

  function openEditor(srcCanvas, quad, fromCamera) {
    edit = { src: srcCanvas, quad: quad, fromCamera: !!fromCamera };
    $('crop-overlay').hidden = false;
    layoutEditor();
  }

  function closeEditor() {
    edit = null;
    $('crop-overlay').hidden = true;
  }

  function layoutEditor() {
    if (!edit) return;
    var stage = $('crop-stage');
    var pad = 8;
    var availW = stage.clientWidth - pad * 2;
    var availH = stage.clientHeight - pad * 2;
    var s = Math.min(availW / edit.src.width, availH / edit.src.height);
    s = Math.max(0.05, Math.min(s, 1));
    var cv = $('crop-canvas');
    cv.width = Math.round(edit.src.width * s);
    cv.height = Math.round(edit.src.height * s);
    edit.dispScale = s;
    drawEditor();
    positionHandles();
  }

  function drawEditor() {
    var cv = $('crop-canvas');
    var ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(edit.src, 0, 0, cv.width, cv.height);

    var s = edit.dispScale;
    var pts = edit.quad.map(function (p) { return [p[0] * s, p[1] * s]; });

    // تعتيم اللي برا الورقة
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cv.width, cv.height);
    for (var i = 0; i < 4; i++) {
      var p = pts[i];
      if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(6,18,16,.55)';
    ctx.fill('evenodd');
    ctx.restore();

    // خطوط الحدود
    ctx.beginPath();
    for (var j = 0; j < 4; j++) {
      var q = pts[j];
      if (j === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
    }
    ctx.closePath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#7ee0d2';
    ctx.stroke();
  }

  function positionHandles() {
    var cv = $('crop-canvas');
    var stageRect = $('crop-stage').getBoundingClientRect();
    var r = cv.getBoundingClientRect();
    var s = edit.dispScale;
    var handles = $('crop-handles').children;
    for (var i = 0; i < 4; i++) {
      var p = edit.quad[i];
      var x = (r.left - stageRect.left) + p[0] * s;
      var y = (r.top - stageRect.top) + p[1] * s;
      handles[i].style.left = x + 'px';
      handles[i].style.top = y + 'px';
    }
  }

  function bindHandleDrag() {
    var handles = $('crop-handles').children;
    var active = null;
    for (var i = 0; i < 4; i++) {
      (function (idx) {
        var h = handles[idx];
        h.addEventListener('pointerdown', function (ev) {
          ev.preventDefault();
          active = idx;
          h.setPointerCapture(ev.pointerId);
          h.style.cursor = 'grabbing';
        });
        h.addEventListener('pointermove', function (ev) {
          if (active !== idx || !edit) return;
          ev.preventDefault();
          var r = $('crop-canvas').getBoundingClientRect();
          var s = edit.dispScale;
          var x = (ev.clientX - r.left) / s;
          var y = (ev.clientY - r.top) / s;
          x = Math.max(0, Math.min(edit.src.width, x));
          y = Math.max(0, Math.min(edit.src.height, y));
          edit.quad[idx] = [x, y];
          drawEditor();
          positionHandles();
        });
        function end(ev) {
          if (active !== idx) return;
          active = null;
          h.style.cursor = 'grab';
          try { h.releasePointerCapture(ev.pointerId); } catch (e) {}
        }
        h.addEventListener('pointerup', end);
        h.addEventListener('pointercancel', end);
      })(i);
    }
  }

  function rotateCanvas90(src) {
    var c = makeCanvas(src.height, src.width);
    var ctx = c.getContext('2d');
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }

  /* ---------- تصحيح المنظور ---------- */
  // حل معادلات التحويل الإسقاطي: (u,v) → (x,y) فالصورة الأصلية
  function homography(dst, src) {
    var A = [], b = [];
    for (var i = 0; i < 4; i++) {
      var u = dst[i][0], v = dst[i][1], x = src[i][0], y = src[i][1];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
    }
    for (var col = 0; col < 8; col++) {
      var piv = col;
      for (var r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      if (Math.abs(A[piv][col]) < 1e-9) return null;
      var tmp = A[col]; A[col] = A[piv]; A[piv] = tmp;
      var tb = b[col]; b[col] = b[piv]; b[piv] = tb;
      var d = A[col][col];
      for (var c2 = col; c2 < 8; c2++) A[col][c2] /= d;
      b[col] /= d;
      for (var r2 = 0; r2 < 8; r2++) {
        if (r2 === col) continue;
        var f = A[r2][col];
        if (!f) continue;
        for (var c3 = col; c3 < 8; c3++) A[r2][c3] -= f * A[col][c3];
        b[r2] -= f * b[col];
      }
    }
    return b;
  }

  function warp(srcCanvas, quad) {
    var p0 = quad[0], p1 = quad[1], p2 = quad[2], p3 = quad[3]; // TL TR BR BL
    var wTop = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    var wBot = Math.hypot(p2[0] - p3[0], p2[1] - p3[1]);
    var hRight = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    var hLeft = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
    var outW = Math.max(wTop, wBot), outH = Math.max(hRight, hLeft);
    if (!(outW > 20 && outH > 20)) return null;

    var scale = Math.min(1, MAX_CORRECT / Math.max(outW, outH));
    outW = Math.max(120, Math.round(outW * scale));
    outH = Math.max(120, Math.round(outH * scale));

    var H = homography([[0, 0], [outW, 0], [outW, outH], [0, outH]], quad);
    if (!H) return null;

    var sw = srcCanvas.width, sh = srcCanvas.height;
    var srcData = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
    var out = makeCanvas(outW, outH);
    var octx = out.getContext('2d');
    var img = octx.createImageData(outW, outH);
    var od = img.data;
    var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    var o = 0;
    for (var v = 0; v < outH; v++) {
      var gv = h * v + 1;
      for (var u = 0; u < outW; u++) {
        var den = gv + g * u;
        var sx = (a * u + b * v + c) / den;
        var sy = (d * u + e * v + f) / den;
        if (sx < 0) sx = 0; else if (sx > sw - 1.001) sx = sw - 1.001;
        if (sy < 0) sy = 0; else if (sy > sh - 1.001) sy = sh - 1.001;
        var x0 = sx | 0, y0 = sy | 0;
        var fx = sx - x0, fy = sy - y0;
        var i00 = (y0 * sw + x0) * 4;
        var i10 = i00 + 4;
        var i01 = i00 + sw * 4;
        var i11 = i01 + 4;
        var w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
        od[o] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
        od[o + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
        od[o + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
        od[o + 3] = 255;
        o += 4;
      }
    }
    octx.putImageData(img, 0, 0);
    return out;
  }

  /* ---------- التحسين ---------- */
  function enhance(srcCanvas, maxSide, mode, bright, contr) {
    var scale = Math.min(1, maxSide / Math.max(srcCanvas.width, srcCanvas.height));
    var w = Math.max(1, Math.round(srcCanvas.width * scale));
    var h = Math.max(1, Math.round(srcCanvas.height * scale));
    var cv = makeCanvas(w, h);
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, 0, 0, w, h);
    var img = ctx.getImageData(0, 0, w, h);
    var d = img.data;
    var n = w * h;
    var C = Math.max(-99, Math.min(99, contr));
    var F = (259 * (C + 255)) / (255 * (259 - C));
    var B = bright;

    if (mode === 'doc') {
      var luma = new Float32Array(n);
      for (var i = 0, p = 0; i < n; i++, p += 4) {
        luma[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
      }
      var integral = new Float64Array((w + 1) * (h + 1));
      for (var y = 1; y <= h; y++) {
        var rowSum = 0;
        for (var x = 1; x <= w; x++) {
          rowSum += luma[(y - 1) * w + (x - 1)];
          integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + rowSum;
        }
      }
      // كنقسمو على متوسط الضو المحلي: كيمسح الظل والتدرج، ومن بعد عتبة ناعمة
      var r = Math.max(6, Math.round(Math.min(w, h) / 22));
      var t = 180 + B * 0.6;
      var ramp = Math.max(8, 46 / Math.max(0.4, F));
      for (var yy = 0; yy < h; yy++) {
        var y0 = Math.max(0, yy - r), y1 = Math.min(h, yy + r + 1);
        for (var xx = 0; xx < w; xx++) {
          var x0 = Math.max(0, xx - r), x1 = Math.min(w, xx + r + 1);
          var sum = integral[y1 * (w + 1) + x1] - integral[y0 * (w + 1) + x1]
                  - integral[y1 * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
          var mean = sum / ((y1 - y0) * (x1 - x0));
          var v = luma[yy * w + xx];
          var norm = 255 * v / (mean > 1 ? mean : 1);
          var val = 255 * ((norm - t) / ramp + 0.5);
          val = val < 0 ? 0 : (val > 255 ? 255 : val);
          var o = (yy * w + xx) * 4;
          d[o] = d[o + 1] = d[o + 2] = val;
          d[o + 3] = 255;
        }
      }
    } else {
      for (var j = 0, q = 0; j < n; j++, q += 4) {
        var r0 = d[q], g0 = d[q + 1], b0 = d[q + 2];
        if (mode === 'gray') {
          var l = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
          var gv2 = (l - 128) * F + 128 + B;
          gv2 = gv2 < 0 ? 0 : (gv2 > 255 ? 255 : gv2);
          d[q] = d[q + 1] = d[q + 2] = gv2;
        } else {
          var rr = (r0 - 128) * F + 128 + B;
          var gg = (g0 - 128) * F + 128 + B;
          var bb = (b0 - 128) * F + 128 + B;
          d[q] = rr < 0 ? 0 : (rr > 255 ? 255 : rr);
          d[q + 1] = gg < 0 ? 0 : (gg > 255 ? 255 : gg);
          d[q + 2] = bb < 0 ? 0 : (bb > 255 ? 255 : bb);
        }
        d[q + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function previewURL(page, maxSide) {
    var cv = enhance(page.out, maxSide, state.mode, state.brightness, state.contrast);
    return cv.toDataURL('image/jpeg', 0.72);
  }

  /* ---------- قائمة الصفحات ---------- */
  function renderList() {
    var list = $('page-list');
    list.innerHTML = '';
    var count = state.pages.length;
    $('page-count').textContent = String(count);
    $('empty-state').hidden = count > 0;
    $('btn-pdf').disabled = count === 0;
    $('btn-zip').disabled = count === 0;

    state.pages.forEach(function (page, idx) {
      var li = document.createElement('li');
      li.className = 'page-item';

      var thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.className = 'page-thumb';
      thumb.setAttribute('aria-label', 'عدّل حدود الصفحة ' + (idx + 1));
      var img = document.createElement('img');
      img.alt = '';
      img.src = page.thumb;
      thumb.appendChild(img);
      thumb.addEventListener('click', function () {
        openEditor(page.src, page.quad.map(function (p) { return [p[0], p[1]]; }), false);
        edit.target = page;
      });

      var meta = document.createElement('div');
      meta.className = 'page-meta';
      var t = document.createElement('p');
      t.className = 'page-title';
      t.textContent = 'صفحة ' + (idx + 1);
      var sub = document.createElement('p');
      sub.className = 'page-sub';
      sub.innerHTML = '<span dir="ltr">' + page.out.width + ' × ' + page.out.height + '</span>';
      meta.appendChild(t);
      meta.appendChild(sub);

      var tools = document.createElement('div');
      tools.className = 'page-tools';
      tools.appendChild(iconBtn('up', 'قدّم', idx === 0, function () { movePage(idx, -1); }));
      tools.appendChild(iconBtn('down', 'أخّر', idx === count - 1, function () { movePage(idx, 1); }));
      tools.appendChild(iconBtn('trash', 'حيد', false, function () { removePage(idx); }));

      li.appendChild(thumb);
      li.appendChild(meta);
      li.appendChild(tools);
      list.appendChild(li);
    });
  }

  function iconBtn(kind, label, disabled, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.disabled = !!disabled;
    var paths = {
      up: '<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>',
      down: '<path d="M12 5v14"/><path d="M6 13l6 6 6-6"/>',
      trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 12.5h9L17 7"/><path d="M10.5 10.5v6M13.5 10.5v6"/>'
    };
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[kind] + '</svg>';
    b.addEventListener('click', onClick);
    return b;
  }

  function movePage(idx, dir) {
    var to = idx + dir;
    if (to < 0 || to >= state.pages.length) return;
    var tmp = state.pages[idx];
    state.pages[idx] = state.pages[to];
    state.pages[to] = tmp;
    renderList();
  }

  function removePage(idx) {
    state.pages.splice(idx, 1);
    renderList();
    if (!state.pages.length) toast('تحيدت آخر صفحة.');
  }

  var refreshTimer = null;
  function refreshThumbs() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () {
      state.pages.forEach(function (page) { page.thumb = previewURL(page, 120); });
      renderList();
    }, 120);
  }

  /* ---------- زيادة صفحة ---------- */
  async function addPageFromCanvas(canvas, fromCamera) {
    var quad = detectCorners(canvas);
    openEditor(canvas, quad, fromCamera);
  }

  // كندخلو الحدود شوية لداخل باش ما يبانش طرف من الخلفية فـ PDF
  function insetQuad(quad, frac) {
    var cx = 0, cy = 0;
    for (var i = 0; i < 4; i++) { cx += quad[i][0]; cy += quad[i][1]; }
    cx /= 4; cy /= 4;
    return quad.map(function (p) {
      return [p[0] + (cx - p[0]) * frac, p[1] + (cy - p[1]) * frac];
    });
  }

  function commitEdit() {
    if (!edit) return;
    var target = edit.target;
    var out = warp(edit.src, insetQuad(edit.quad, 0.009));
    if (!out) { toast('الحدود ما صلحاش. عاود جرّب.'); return; }
    if (target) {
      target.out = out;
      target.quad = edit.quad.map(function (p) { return [p[0], p[1]]; });
      target.thumb = previewURL(target, 120);
    } else {
      state.pages.push({
        id: ++pageSeq,
        src: edit.src,
        quad: edit.quad.map(function (p) { return [p[0], p[1]]; }),
        out: out,
        thumb: previewURL({ out: out }, 120)
      });
    }
    var wasCamera = edit.fromCamera;
    closeEditor();
    renderList();
    if (wasCamera && !$('cam-overlay').hidden) {
      toast('تزادت الصفحة ' + state.pages.length + '. كمل التصوير ولا سد الكاميرا.');
    } else {
      toast('تزادت الصفحة ' + state.pages.length + '.');
    }
  }

  /* ---------- تحميل PDF ---------- */
  function canvasToBlob(cv, type, quality) {
    return new Promise(function (resolve, reject) {
      cv.toBlob(function (b) { b ? resolve(b) : reject(new Error('فشل الترميز')); }, type, quality);
    });
  }

  async function exportPdf() {
    if (!state.pages.length || state.busy) return;
    state.busy = true;
    $('btn-pdf').disabled = $('btn-zip').disabled = true;
    $('done').hidden = true;
    setProgress(3, 'كنوجد الصفحات…');
    try {
      var PDFLib = window.PDFLib;
      var doc = await PDFLib.PDFDocument.create();
      var A4W = 595.28, A4H = 841.89, margin = 28.35;
      for (var i = 0; i < state.pages.length; i++) {
        setProgress(5 + 88 * (i / state.pages.length), 'كنعالج الصفحة ' + (i + 1) + ' من ' + state.pages.length + '…');
        await nextFrame();
        var cv = enhance(state.pages[i].out, MAX_EXPORT, state.mode, state.brightness, state.contrast);
        var blob = await canvasToBlob(cv, 'image/jpeg', 0.8);
        var jpg = await doc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        var page = doc.addPage([A4W, A4H]);
        var s = Math.min((A4W - 2 * margin) / jpg.width, (A4H - 2 * margin) / jpg.height);
        var dw = jpg.width * s, dh = jpg.height * s;
        page.drawImage(jpg, { x: (A4W - dw) / 2, y: (A4H - dh) / 2, width: dw, height: dh });
      }
      doc.setCreator('waraq');
      doc.setProducer('waraq scanner');
      doc.setCreationDate(new Date());
      setProgress(96, 'كنجمع الملف…');
      await nextFrame();
      var bytes = await doc.save();
      var out = new Blob([bytes], { type: 'application/pdf' });
      var name = 'ورق-مسح-' + todayStamp() + '.pdf';
      downloadBlob(out, name);
      setProgress(100, 'تم');
      $('done').hidden = false;
      $('done').innerHTML = 'تحمّل: <span class="fname" dir="ltr">' + name + '</span> · ' + pagesWord(state.pages.length) + ' · ' + fmtSize(out.size);
      setTimeout(function () { setProgress(null); }, 1400);
    } catch (e) {
      console.error(e);
      setProgress(null);
      toast('ما قدرتش نوجد PDF. جرّب شي صفحات أقل ولا عاود.');
      $('done').hidden = false;
      $('done').textContent = 'خطأ: ' + (e && e.message ? e.message : 'غير متوقع');
    } finally {
      state.busy = false;
      $('btn-pdf').disabled = $('btn-zip').disabled = state.pages.length === 0;
    }
  }

  /* ---------- ZIP بسيط (بلا ضغط، JPEG ما كيتضغطش) ---------- */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(buf) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function zipStore(files) {
    var enc = new TextEncoder();
    var chunks = [], central = [], offset = 0;
    var d = new Date();
    var dosTime = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() / 2)) & 0xFFFF;
    var dosDate = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;

    files.forEach(function (f) {
      var name = enc.encode(f.name);
      var crc = crc32(f.data);
      var size = f.data.length;
      var local = new Uint8Array(30 + name.length);
      var dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true); // أسماء UTF-8 (العربية)
      dv.setUint16(8, 0, true);
      dv.setUint16(10, dosTime, true);
      dv.setUint16(12, dosDate, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, size, true);
      dv.setUint32(22, size, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      local.set(name, 30);

      var cen = new Uint8Array(46 + name.length);
      var cv2 = new DataView(cen.buffer);
      cv2.setUint32(0, 0x02014b50, true);
      cv2.setUint16(4, 20, true);
      cv2.setUint16(6, 20, true);
      cv2.setUint16(8, 0x0800, true);
      cv2.setUint16(10, 0, true);
      cv2.setUint16(12, dosTime, true);
      cv2.setUint16(14, dosDate, true);
      cv2.setUint32(16, crc, true);
      cv2.setUint32(20, size, true);
      cv2.setUint32(24, size, true);
      cv2.setUint16(28, name.length, true);
      cv2.setUint32(42, offset, true);
      cen.set(name, 46);

      chunks.push(local, f.data);
      central.push(cen);
      offset += local.length + size;
    });

    var centralSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    return new Blob(chunks.concat(central, [end]), { type: 'application/zip' });
  }

  async function exportZip() {
    if (!state.pages.length || state.busy) return;
    state.busy = true;
    $('btn-pdf').disabled = $('btn-zip').disabled = true;
    $('done').hidden = true;
    setProgress(3, 'كنوجد الصور…');
    try {
      var files = [];
      for (var i = 0; i < state.pages.length; i++) {
        setProgress(5 + 88 * (i / state.pages.length), 'كنعالج الصورة ' + (i + 1) + ' من ' + state.pages.length + '…');
        await nextFrame();
        var cv = enhance(state.pages[i].out, MAX_EXPORT, state.mode, state.brightness, state.contrast);
        var blob = await canvasToBlob(cv, 'image/jpeg', 0.86);
        var num = (i + 1 < 10 ? '0' : '') + (i + 1);
        files.push({ name: 'صفحة-' + num + '.jpg', data: new Uint8Array(await blob.arrayBuffer()) });
      }
      setProgress(96, 'كنجمع الملف…');
      var zip = zipStore(files);
      var name = 'ورق-صور-' + todayStamp() + '.zip';
      downloadBlob(zip, name);
      setProgress(100, 'تم');
      $('done').hidden = false;
      $('done').innerHTML = 'تحمّل: <span class="fname" dir="ltr">' + name + '</span> · ' + imagesWord(files.length) + ' · ' + fmtSize(zip.size);
      setTimeout(function () { setProgress(null); }, 1400);
    } catch (e) {
      console.error(e);
      setProgress(null);
      toast('ما قدرتش نوجد الصور. عاود جرّب.');
    } finally {
      state.busy = false;
      $('btn-pdf').disabled = $('btn-zip').disabled = state.pages.length === 0;
    }
  }

  /* ---------- الربط ---------- */
  function setMode(mode) {
    state.mode = mode;
    Array.prototype.forEach.call(document.querySelectorAll('.seg'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-mode') === mode);
    });
    refreshThumbs();
  }

  function bindUI() {
    $('btn-camera').addEventListener('click', openCamera);
    $('btn-files').addEventListener('click', function () { openFilePicker(false); });
    $('file-input').addEventListener('change', function (e) { handleFiles(e.target.files); });
    $('file-input-capture').addEventListener('change', function (e) { handleFiles(e.target.files); });

    $('cam-close').addEventListener('click', closeCamera);
    $('cam-shutter').addEventListener('click', takeShot);
    $('cam-switch').addEventListener('click', async function () {
      cam.facing = cam.facing === 'environment' ? 'user' : 'environment';
      try { await startStream(); } catch (e) { toast('ما قدرتش نبدل الكاميرا.'); }
    });

    $('crop-cancel').addEventListener('click', function () {
      var wasCam = edit && edit.fromCamera;
      closeEditor();
      if (!wasCam) toast('تلغى التعديل.');
    });
    $('crop-apply').addEventListener('click', commitEdit);
    $('crop-auto').addEventListener('click', function () {
      if (!edit) return;
      edit.quad = detectCorners(edit.src);
      drawEditor();
      positionHandles();
      toast('تعاود كشف الحدود.');
    });
    $('crop-rotate').addEventListener('click', function () {
      if (!edit) return;
      edit.src = rotateCanvas90(edit.src);
      edit.quad = detectCorners(edit.src);
      layoutEditor();
    });

    Array.prototype.forEach.call(document.querySelectorAll('.seg'), function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });

    ['brightness', 'contrast'].forEach(function (name) {
      var el = $('range-' + name);
      var out = $('out-' + name);
      el.addEventListener('input', function () {
        state[name] = parseInt(el.value, 10) || 0;
        out.textContent = (state[name] > 0 ? '+' : '') + state[name];
        refreshThumbs();
      });
    });

    $('btn-reset').addEventListener('click', function () {
      state.brightness = 0;
      state.contrast = 0;
      $('range-brightness').value = '0';
      $('range-contrast').value = '0';
      $('out-brightness').textContent = '0';
      $('out-contrast').textContent = '0';
      setMode('color');
    });

    $('btn-pdf').addEventListener('click', exportPdf);
    $('btn-zip').addEventListener('click', exportZip);

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (!edit) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(layoutEditor, 150);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('crop-overlay').hidden) { closeEditor(); return; }
      if (!$('cam-overlay').hidden) closeCamera();
    });

    bindHandleDrag();
    renderList();

    if (!cameraSupported()) {
      $('capture-note').textContent = 'هاد المتصفح ما كيعطيش الكاميرا للويب. استعمل «اختر صور» وتقدر تصوّر من كاميرا الهاتف.';
      $('camera-label').textContent = 'صوّر من كاميرا الهاتف';
    }
  }

  // للاختبار الآلي: قراءة الحالة بلا ما نبدلها
  window.__waraqScan = { state: state, edit: function () { return edit; }, detect: detectCorners, enhance: enhance };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindUI);
  } else {
    bindUI();
  }
})();
