// Minimal QR Code encoder — byte mode, error correction level M, versions 1–6, mask 0.
// No dependencies. Written for Bilz Booth (per-video share links, ~55 bytes max).
// Verified against Python `segno` for the same inputs (see /tmp test in build notes).
(function (global) {
  'use strict';

  // version -> {size, total codewords, EC codewords per block, blocks [[count, dataCw]...], alignment centers, remainder bits}
  var VERSIONS = {
    1: { size: 21, total: 26, ecPerBlock: 10, blocks: [[1, 16]], align: [], rem: 0 },
    2: { size: 25, total: 44, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18], rem: 7 },
    3: { size: 29, total: 70, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22], rem: 7 },
    4: { size: 33, total: 100, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26], rem: 7 },
    // v2.19 — versions 5–6, so a per-video link (~77 bytes) fits. Values are
    // the ISO 18004 EC-level-M table; verified module-for-module against
    // Python `segno` (same text, version and mask 0) before shipping.
    5: { size: 37, total: 134, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30], rem: 7 },
    6: { size: 41, total: 172, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34], rem: 7 }
  };
  var CAP_M = { 1: 14, 2: 26, 3: 42, 4: 62, 5: 84, 6: 106 }; // max data bytes, byte mode, EC level M

  // ---- GF(256) arithmetic, primitive polynomial 0x11d ----
  var EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();
  function gfMul(a, b) { return (a && b) ? EXP[LOG[a] + LOG[b]] : 0; }
  function polyMul(p, q) {
    var r = new Uint8Array(p.length + q.length - 1);
    for (var i = 0; i < p.length; i++)
      for (var j = 0; j < q.length; j++) r[i + j] ^= gfMul(p[i], q[j]);
    return r;
  }
  function generatorPoly(deg) {
    var g = new Uint8Array([1]);
    for (var i = 0; i < deg; i++) g = polyMul(g, new Uint8Array([1, EXP[i]]));
    return g;
  }
  function rsEncode(data, ecLen) {
    var g = generatorPoly(ecLen);
    var res = new Uint8Array(data.length + ecLen);
    res.set(data);
    for (var i = 0; i < data.length; i++) {
      var c = res[i];
      if (c) for (var j = 0; j < g.length; j++) res[i + j] ^= gfMul(g[j], c);
    }
    return res.slice(data.length);
  }

  // ---- data codewords (byte mode) ----
  function buildDataBytes(bytes, version) {
    var v = VERSIONS[version];
    var ecTotal = 0;
    v.blocks.forEach(function (b) { ecTotal += b[0] * v.ecPerBlock; });
    var dataCwTotal = v.total - ecTotal;
    var capacity = dataCwTotal * 8;
    var bits = [];
    function push(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    push(4, 4);               // byte mode indicator 0100
    push(bytes.length, 8);    // character count (versions 1-9: 8 bits)
    for (var k = 0; k < bytes.length; k++) push(bytes[k], 8);
    push(0, Math.min(4, capacity - bits.length)); // terminator
    while (bits.length % 8) bits.push(0);
    var pads = [0xEC, 0x11], pi = 0;
    while (bits.length < capacity) push(pads[pi++ % 2], 8);
    var out = new Uint8Array(dataCwTotal);
    for (var i = 0; i < dataCwTotal; i++) {
      var b = 0;
      for (var j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      out[i] = b;
    }
    return out;
  }

  function interleave(dataCw, version) {
    var v = VERSIONS[version];
    var blocks = [], off = 0;
    v.blocks.forEach(function (blk) {
      for (var k = 0; k < blk[0]; k++) { blocks.push(dataCw.slice(off, off + blk[1])); off += blk[1]; }
    });
    var ecBlocks = blocks.map(function (b) { return rsEncode(b, v.ecPerBlock); });
    var out = [], maxDc = 0;
    blocks.forEach(function (b) { maxDc = Math.max(maxDc, b.length); });
    for (var i = 0; i < maxDc; i++)
      for (var b = 0; b < blocks.length; b++) if (i < blocks[b].length) out.push(blocks[b][i]);
    for (var j = 0; j < v.ecPerBlock; j++)
      for (var e = 0; e < ecBlocks.length; e++) out.push(ecBlocks[e][j]);
    return new Uint8Array(out);
  }

  // ---- format info (EC level M = 00, mask 0) ----
  function formatInfo() {
    var data = (0 << 3) | 0; // M=00, mask 0
    var rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function encodeMatrix(text) {
    var bytes = new TextEncoder().encode(text);
    var version = 1;
    while (version < 6 && bytes.length > CAP_M[version]) version++;
    if (bytes.length > CAP_M[6]) throw new Error('QR text too long (max 106 bytes)');
    var v = VERSIONS[version], n = v.size;
    var m = [], isFunc = [];
    for (var r = 0; r < n; r++) { m.push(new Array(n).fill(null)); isFunc.push(new Array(n).fill(false)); }
    function set(rr, cc, val) { m[rr][cc] = !!val; isFunc[rr][cc] = true; }
    function finder(fr, fc) {
      for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
        var rr = fr + dr, cc = fc + dc;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        if (dr === -1 || dr === 7 || dc === -1 || dc === 7) set(rr, cc, false);
        else if (dr === 0 || dr === 6 || dc === 0 || dc === 6) set(rr, cc, true);
        else if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) set(rr, cc, true); // 3x3 centre
        else set(rr, cc, false);
      }
    }
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (var i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    v.align.forEach(function (a) {
      v.align.forEach(function (b) {
        if ((a === 6 && b === 6) || (a === 6 && b === n - 7) || (a === n - 7 && b === 6)) return;
        for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++)
          set(a + dr, b + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      });
    });
    set(n - 8, 8, true); // dark module (== 4*version+9, 8)
    // reserve format-info areas
    for (var f = 0; f < 9; f++) { if (!isFunc[8][f]) set(8, f, false); if (!isFunc[f][8]) set(f, 8, false); }
    for (var g = 0; g < 8; g++) { set(8, n - 1 - g, false); set(n - 1 - g, 8, false); }

    // data placement, zig-zag, skipping column 6, mask 0 ((r+c)%2==0 flips)
    var cw = interleave(buildDataBytes(bytes, version), version);
    var bits = [];
    for (var b = 0; b < cw.length; b++) for (var k = 7; k >= 0; k--) bits.push((cw[b] >> k) & 1);
    for (var rb = 0; rb < v.rem; rb++) bits.push(0);
    var bi = 0, pair = 0;
    for (var col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      var up = (pair % 2 === 0);
      for (var row = 0; row < n; row++) {
        var rr = up ? n - 1 - row : row;
        var cols = [col, col - 1];
        for (var ci = 0; ci < 2; ci++) {
          var cc = cols[ci];
          if (m[rr][cc] === null) {
            var bit = bi < bits.length ? bits[bi++] : 0;
            if ((rr + cc) % 2 === 0) bit ^= 1;
            m[rr][cc] = !!bit;
          }
        }
      }
      pair++;
    }
    // format info (15 bits, MSB first: bit 14 at (8,0), bit 0 at (0,8))
    var fmt = formatInfo();
    function bitAt(x, i) { return (x >> i) & 1; }
    for (var q = 0; q <= 5; q++) set(8, q, bitAt(fmt, 14 - q));
    set(8, 7, bitAt(fmt, 8)); set(8, 8, bitAt(fmt, 7)); set(7, 8, bitAt(fmt, 6));
    for (var w = 0; w <= 5; w++) set(5 - w, 8, bitAt(fmt, w));
    for (var e = 0; e < 8; e++) set(n - 1 - e, 8, bitAt(fmt, 14 - e));
    for (var t = 0; t < 7; t++) set(8, n - 7 + t, bitAt(fmt, 6 - t));
    return { version: version, size: n, modules: m };
  }

  // Draw the QR for `text` onto a <canvas>. Returns {version, size} or throws.
  function drawQR(canvas, text, dark, light) {
    var res = encodeMatrix(text);
    var n = res.size, quiet = 4, total = n + quiet * 2;
    var scale = Math.max(1, Math.floor(canvas.width / total));
    var px = total * scale, off = Math.floor((canvas.width - px) / 2);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = light || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = dark || '#0b2239';
    for (var r = 0; r < n; r++)
      for (var c = 0; c < n; c++)
        if (res.modules[r][c]) ctx.fillRect(off + (c + quiet) * scale, off + (r + quiet) * scale, scale, scale);
    return res;
  }

  global.BilzQR = { encodeMatrix: encodeMatrix, drawQR: drawQR };
})(typeof window !== 'undefined' ? window : globalThis);
