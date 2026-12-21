/* ورق — ضغط الصور: العامل (Web Worker).
   كل التقيل كيدوز هنا: فك الترميز، التصغير، حيدان الخلفية، وإعادة الترميز.
   الصفحة كتبقى سلسة حتى مع صورة 12 ميغابيكسل. */

'use strict';

var SUPPORTED = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function extFor(type) { return SUPPORTED[type] || 'jpg'; }

async function decode(file) {
  // imageOrientation: 'from-image' كتحترم اتجاه الكاميرا (EXIF) بلا ما نقلبو بيدينا
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (e1) {
    try {
      return await createImageBitmap(file);
    } catch (e2) {
      var err = new Error('decode');
      err.code = 'decode';
      throw err;
    }
  }
}

function fit(w, h, maxDim) {
  if (!maxDim) return { w: w, h: h, scaled: false };
  var longest = Math.max(w, h);
  if (longest <= maxDim) return { w: w, h: h, scaled: false };
  var k = maxDim / longest;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), scaled: true };
}

/* حيدان خلفية موحّدة: كناخدو متوسط لون الحواف، وكنشيلو كل بيكسل موصول بالحواف
   وقريب من هاد اللون. كنخففو الحواف باش ما يبقاش خط قاطع. ماشي قصّ للموضوع. */
function removeBackground(ctx, w, h, tol) {
  var img = ctx.getImageData(0, 0, w, h);
  var d = img.data, i, x, y;
  var rs = 0, gs = 0, bs = 0, n = 0;

  for (x = 0; x < w; x++) {
    [0, h - 1].forEach(function (yy) {
      var p = (yy * w + x) * 4;
      rs += d[p]; gs += d[p + 1]; bs += d[p + 2]; n++;
    });
  }
  for (y = 0; y < h; y++) {
    [0, w - 1].forEach(function (xx) {
      var p = (y * w + xx) * 4;
      rs += d[p]; gs += d[p + 1]; bs += d[p + 2]; n++;
    });
  }
  var br = rs / n, bg = gs / n, bb = bs / n;

  var tol2 = tol * tol * 3;
  var mask = new Uint8Array(w * h);      // 1 = خلفية
  var stack = new Int32Array(w * h);
  var sp = 0, idx;

  function near(p) {
    var dr = d[p] - br, dg = d[p + 1] - bg, db = d[p + 2] - bb;
    return (dr * dr + dg * dg + db * db) <= tol2;
  }

  for (x = 0; x < w; x++) {
    idx = x; if (!mask[idx] && near(idx * 4)) { mask[idx] = 1; stack[sp++] = idx; }
    idx = (h - 1) * w + x; if (!mask[idx] && near(idx * 4)) { mask[idx] = 1; stack[sp++] = idx; }
  }
  for (y = 0; y < h; y++) {
    idx = y * w; if (!mask[idx] && near(idx * 4)) { mask[idx] = 1; stack[sp++] = idx; }
    idx = y * w + w - 1; if (!mask[idx] && near(idx * 4)) { mask[idx] = 1; stack[sp++] = idx; }
  }

  while (sp > 0) {
    idx = stack[--sp];
    var cx = idx % w, cy = (idx - cx) / w;
    var neigh = [];
    if (cx > 0) neigh.push(idx - 1);
    if (cx < w - 1) neigh.push(idx + 1);
    if (cy > 0) neigh.push(idx - w);
    if (cy < h - 1) neigh.push(idx + w);
    for (i = 0; i < neigh.length; i++) {
      var nb = neigh[i];
      if (!mask[nb] && near(nb * 4)) { mask[nb] = 1; stack[sp++] = nb; }
    }
  }

  var soft = Math.max(1, tol * 0.55);
  for (idx = 0; idx < w * h; idx++) {
    var p = idx * 4;
    if (mask[idx]) { d[p + 3] = 0; continue; }
    var cx2 = idx % w, cy2 = (idx - cx2) / w;
    var edge = (cx2 > 0 && mask[idx - 1]) || (cx2 < w - 1 && mask[idx + 1]) ||
               (cy2 > 0 && mask[idx - w]) || (cy2 < h - 1 && mask[idx + w]);
    if (edge) {
      var dr2 = d[p] - br, dg2 = d[p + 1] - bg, db2 = d[p + 2] - bb;
      var dist = Math.sqrt((dr2 * dr2 + dg2 * dg2 + db2 * db2) / 3);
      var a = Math.min(1, Math.max(0, (dist - tol) / soft));
      d[p + 3] = Math.round(d[p + 3] * a);
    }
  }

  ctx.putImageData(img, 0, 0);
  return { seed: [Math.round(br), Math.round(bg), Math.round(bb)] };
}

async function encode(canvas, type, quality) {
  var blob;
  if (canvas.convertToBlob) {
    blob = await canvas.convertToBlob({ type: type, quality: quality });
  } else {
    blob = await new Promise(function (res) { canvas.toBlob(res, type, quality); });
  }
  if (!blob) throw Object.assign(new Error('encode'), { code: 'encode' });
  return blob;
}

function draw(bitmap, w, h) {
  var canvas = new OffscreenCanvas(w, h);
  var ctx = canvas.getContext('2d', { alpha: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return { canvas: canvas, ctx: ctx };
}

/* كتقلب على أعلى جودة كتخلي الملف تحت الهدف. */
async function fitUnder(canvas, type, targetBytes) {
  var lo = 0.35, hi = 0.92, best = null, i, q, blob;

  blob = await encode(canvas, type, hi);
  if (blob.size <= targetBytes) return { blob: blob, quality: hi };

  for (i = 0; i < 6; i++) {
    q = (lo + hi) / 2;
    blob = await encode(canvas, type, q);
    if (blob.size <= targetBytes) { best = { blob: blob, quality: q }; lo = q; }
    else { hi = q; }
    if (hi - lo < 0.04) break;
  }
  if (best) return best;

  blob = await encode(canvas, type, lo);
  return { blob: blob, quality: lo, over: blob.size > targetBytes };
}

self.onmessage = async function (ev) {
  var job = ev.data;
  var plan = job.plan;
  var outType = plan.format || job.originalType || 'image/jpeg';
  if (!SUPPORTED[outType]) outType = 'image/jpeg';

  try {
    var bitmap = await decode(job.file);
    var srcW = bitmap.width, srcH = bitmap.height;

    var wantResize = plan.mode === 'dim' && plan.maxDim;
    var size = fit(srcW, srcH, wantResize ? plan.maxDim : 0);
    var w = size.w, h = size.h;

    var wantBg = plan.bg && outType === 'image/png';

    // 0) PNG ما كيتضغطش بالجودة: بلا تبديل، ما كنعاودوش نرمّزوها
    if (!size.scaled && !wantBg && outType === 'image/png' && job.originalType === 'image/png') {
      bitmap.close && bitmap.close();
      var already = plan.mode === 'size' && job.originalSize <= plan.targetBytes;
      self.postMessage({ id: job.id, passthrough: true, reason: already ? 'already-under' : 'png',
                         width: srcW, height: srcH, type: outType });
      return;
    }

    // 1) الحالة لي ما فيها حتى تبديل: ما كنعاودوش نضغطو
    if (!size.scaled && !wantBg && outType === job.originalType &&
        ((plan.mode === 'quality' && plan.quality >= 0.99) || plan.mode === 'dim')) {
      bitmap.close && bitmap.close();
      self.postMessage({ id: job.id, passthrough: true, reason: 'nochange',
                         width: srcW, height: srcH, type: outType });
      return;
    }

    var drawn = draw(bitmap, w, h);
    var canvas = drawn.canvas;

    if (wantBg) {
      self.postMessage({ id: job.id, stage: 'bg' });
      removeBackground(drawn.ctx, w, h, plan.bgTolerance || 18);
    }

    var result, qualityUsed;
    var baseQuality = plan.mode === 'dim' ? 0.88 : (plan.quality || 0.8);

    if (plan.mode === 'size' && plan.targetBytes > 0) {
      var prefs = 0;
      result = await fitUnder(canvas, outType, plan.targetBytes);
      qualityUsed = result.quality;

      // إلا الجودة هبطت بزاف باش نوصلو للهدف، كنصغرو الأبعاد: نفس الحجم بجودة أحسن
      while (!result.over && result.quality < 0.6 && prefs < 2) {
        prefs++;
        w = Math.max(320, Math.round(w * 0.85));
        h = Math.max(240, Math.round(h * 0.85));
        drawn = draw(bitmap, w, h);
        if (wantBg) removeBackground(drawn.ctx, w, h, plan.bgTolerance || 18);
        var better = await fitUnder(drawn.canvas, outType, plan.targetBytes);
        if (better.over) break;
        result = better;
        qualityUsed = better.quality;
        if (better.quality >= 0.6) break;
      }

      // مازال فوق الهدف؟ كنصغرو أكثر، بخطوة محسوبة على نسبة الحجم
      var rounds = 0;
      while (result.over && rounds < 6) {
        rounds++;
        var ratio = Math.sqrt(plan.targetBytes / Math.max(1, result.blob.size));
        var step = Math.min(0.9, Math.max(0.55, ratio));
        w = Math.max(160, Math.round(w * step));
        h = Math.max(120, Math.round(h * step));
        drawn = draw(bitmap, w, h);
        if (wantBg) removeBackground(drawn.ctx, w, h, plan.bgTolerance || 18);
        result = await fitUnder(drawn.canvas, outType, plan.targetBytes);
        qualityUsed = result.quality;
      }
    } else {
      var blob = await encode(canvas, outType, baseQuality);
      result = { blob: blob, quality: baseQuality };
      qualityUsed = baseQuality;
    }

    var finalBlob = result.blob;
    bitmap.close && bitmap.close();

    // 2) إلا خرج الملف أكبر من الأصل بلا ما يكون تبديل مطلوب: كنخلّيو الأصل
    var formatChanged = outType !== job.originalType;
    if (!wantBg && !formatChanged && !size.scaled &&
        plan.mode !== 'size' && finalBlob.size >= job.originalSize) {
      self.postMessage({ id: job.id, passthrough: true, reason: 'bigger',
                         width: srcW, height: srcH, type: job.originalType, quality: qualityUsed });
      return;
    }
    if (plan.mode === 'size' && !formatChanged && !wantBg &&
        job.originalSize <= plan.targetBytes && !size.scaled) {
      self.postMessage({ id: job.id, passthrough: true, reason: 'already-under',
                         width: srcW, height: srcH, type: job.originalType });
      return;
    }

    self.postMessage({
      id: job.id,
      blob: finalBlob,
      width: w,
      height: h,
      srcWidth: srcW,
      srcHeight: srcH,
      type: finalBlob.type || outType,
      quality: qualityUsed,
      over: !!result.over,
      scaled: size.scaled,
      transparent: wantBg
    });
  } catch (err) {
    self.postMessage({ id: job.id, error: (err && err.code) || 'fail' });
  }
};
