/* ورق — كاتب ZIP صغير، بلا مكتبات خارجية.
   كنستعملو طريقة "store" (بلا ضغط) حيت الصور المضغوطة (JPG/WebP/PNG) ما كتربحش من ضغط تاني.
   الأسماء كتبقى UTF-8 (bit 11) باش الأسماء العربية توصل بحال ما هي. */

(function () {
  'use strict';

  var TABLE = (function () {
    var t = new Uint32Array(256), c, n, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function dosTime(d) {
    var time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31);
    var date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time: time & 0xFFFF, date: date & 0xFFFF };
  }

  function writer(size) {
    var buf = new Uint8Array(size), p = 0;
    return {
      u16: function (v) { buf[p++] = v & 0xFF; buf[p++] = (v >>> 8) & 0xFF; },
      u32: function (v) { buf[p++] = v & 0xFF; buf[p++] = (v >>> 8) & 0xFF; buf[p++] = (v >>> 16) & 0xFF; buf[p++] = (v >>> 24) & 0xFF; },
      raw: function (b) { buf.set(b, p); p += b.length; },
      bytes: function () { return buf; },
      pos: function () { return p; }
    };
  }

  /* entries: [{ name: 'ملف.jpg', blob: Blob }] -> Promise<Blob> */
  function create(entries) {
    var enc = new TextEncoder();
    var stamp = dosTime(new Date());

    return Promise.all(entries.map(function (e) {
      return e.blob.arrayBuffer().then(function (ab) {
        var data = new Uint8Array(ab);
        return {
          nameBytes: enc.encode(e.name),
          data: data,
          crc: crc32(data),
          size: data.length
        };
      });
    })).then(function (items) {
      var offset = 0, i, it;
      var locals = [], centrals = [];

      for (i = 0; i < items.length; i++) {
        it = items[i];
        var lh = writer(30 + it.nameBytes.length);
        lh.u32(0x04034b50);
        lh.u16(20);            // version needed
        lh.u16(0x0800);        // UTF-8 names
        lh.u16(0);             // store
        lh.u16(stamp.time);
        lh.u16(stamp.date);
        lh.u32(it.crc);
        lh.u32(it.size);
        lh.u32(it.size);
        lh.u16(it.nameBytes.length);
        lh.u16(0);
        lh.raw(it.nameBytes);
        locals.push(lh.bytes());

        var ch = writer(46 + it.nameBytes.length);
        ch.u32(0x02014b50);
        ch.u16(20);            // made by
        ch.u16(20);            // needed
        ch.u16(0x0800);
        ch.u16(0);
        ch.u16(stamp.time);
        ch.u16(stamp.date);
        ch.u32(it.crc);
        ch.u32(it.size);
        ch.u32(it.size);
        ch.u16(it.nameBytes.length);
        ch.u16(0);             // extra
        ch.u16(0);             // comment
        ch.u16(0);             // disk
        ch.u16(0);             // internal attrs
        ch.u32(0);             // external attrs
        ch.u32(offset);
        ch.raw(it.nameBytes);
        centrals.push(ch.bytes());

        offset += 30 + it.nameBytes.length + it.size;
      }

      var cdStart = offset, cdSize = 0;
      for (i = 0; i < centrals.length; i++) cdSize += centrals[i].length;

      var end = writer(22);
      end.u32(0x06054b50);
      end.u16(0);
      end.u16(0);
      end.u16(items.length);
      end.u16(items.length);
      end.u32(cdSize);
      end.u32(cdStart);
      end.u16(0);

      var parts = [];
      for (i = 0; i < locals.length; i++) {
        parts.push(locals[i]);
        parts.push(items[i].data);
      }
      for (i = 0; i < centrals.length; i++) parts.push(centrals[i]);
      parts.push(end.bytes());

      return new Blob(parts, { type: 'application/zip' });
    });
  }

  window.WaraqZip = { create: create, crc32: crc32 };
})();
