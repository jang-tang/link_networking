// 작은 QR 코드 생성기(바이트 모드, 오류 정정 M, 버전 1~9 ≈ 180바이트까지). 외부 의존성 없음.
// 사용: LinkQR.svg('https://...') → <svg> 문자열. 구현은 ISO/IEC 18004 절차를 그대로 따른다.
(function (root) {
  const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22]; // 블록당 오류 정정 코드워드(M)
  const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5];
  const RAW = [26, 44, 70, 100, 134, 172, 196, 242, 292]; // 전체 코드워드
  const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]];

  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  function divisor(degree) {
    const r = new Array(degree).fill(0); r[degree - 1] = 1; let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) { r[j] = mul(r[j], root); if (j + 1 < degree) r[j] ^= r[j + 1]; }
      root = mul(root, 2);
    }
    return r;
  }
  function remainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((d, i) => { r[i] ^= mul(d, f); }); }
    return r;
  }

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 0;
    while (v < 9 && RAW[v] - EC[v] * BLOCKS[v] < Math.ceil((12 + bytes.length * 8) / 8)) v++;
    if (v === 9) throw new Error('QR: 내용이 너무 길어요');
    const cap = RAW[v] - EC[v] * BLOCKS[v];
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(4, 4); push(bytes.length, 8); bytes.forEach((b) => push(b, 8));
    push(0, Math.min(4, cap * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad);

    // 블록 나누기 → 블록별 RS → 인터리브
    const n = BLOCKS[v]; const ec = EC[v]; const shortLen = Math.floor(RAW[v] / n); const shorts = n - (RAW[v] % n);
    const div = divisor(ec); const blocks = []; let k = 0;
    for (let i = 0; i < n; i++) {
      const len = shortLen - ec + (i < shorts ? 0 : 1);
      const d = data.slice(k, k + len); k += len;
      blocks.push({ d, e: remainder(d, div) });
    }
    const out = [];
    for (let i = 0; i <= shortLen - ec; i++) blocks.forEach((b) => { if (i < b.d.length) out.push(b.d[i]); });
    for (let i = 0; i < ec; i++) blocks.forEach((b) => out.push(b.e[i]));
    return { version: v + 1, codewords: out };
  }

  function build(text) {
    const { version, codewords } = encode(text);
    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, dark) => { grid[y][x] = dark; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx; const y = cy + dy; const dist = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, dist !== 2 && dist !== 4);
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const al = ALIGN[version - 1];
    al.forEach((ax, i) => al.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const format = (mask) => {
      const d = (0 << 3) | mask; let r = d; // M = 0
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412; const bit = (i) => ((b >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
      set(8, size - 8, true);
    };
    format(0);
    if (version >= 7) {
      let r = version; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (version << 12) | r;
      for (let i = 0; i < 18; i++) { const dark = ((b >>> i) & 1) === 1; const a = size - 11 + (i % 3); const c = Math.floor(i / 3); set(a, c, dark); set(c, a, dark); }
    }
    // 데이터 배치(오른쪽 아래부터 지그재그)
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j; const y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
        if (!fn[y][x] && i < codewords.length * 8) { grid[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
    const masks = [
      (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
      (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
    ];
    const applyMask = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && masks[m](x, y)) grid[y][x] = !grid[y][x]; };
    const penalty = () => {
      let p = 0; let dark = 0;
      const line = (get) => {
        for (let a = 0; a < size; a++) {
          let run = 1; const seq = [];
          for (let b = 0; b < size; b++) {
            const c = get(a, b); seq.push(c ? 1 : 0);
            if (b > 0) { if (c === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p += 1; } else run = 1; }
          }
          const s = seq.join('');
          for (const pat of ['10111010000', '00001011101']) { let at = s.indexOf(pat); while (at !== -1) { p += 40; at = s.indexOf(pat, at + 1); } }
        }
      };
      line((a, b) => grid[a][b]); line((a, b) => grid[b][a]);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (grid[y][x]) dark++;
        if (x < size - 1 && y < size - 1) { const c = grid[y][x]; if (c === grid[y][x + 1] && c === grid[y + 1][x] && c === grid[y + 1][x + 1]) p += 3; }
      }
      return p + Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5) * 10;
    };
    let best = 0; let bestScore = Infinity;
    for (let m = 0; m < 8; m++) { applyMask(m); format(m); const s = penalty(); if (s < bestScore) { bestScore = s; best = m; } applyMask(m); }
    applyMask(best); format(best);
    return grid;
  }

  function svg(text, { color = '#131316', background = '#ffffff', quiet = 4 } = {}) {
    const grid = build(text); const size = grid.length; const full = size + quiet * 2;
    let d = '';
    grid.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + quiet} ${y + quiet}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges" role="img" aria-label="QR 코드"><rect width="${full}" height="${full}" fill="${background}"/><path d="${d}" fill="${color}"/></svg>`;
  }

  root.LinkQR = { svg, build };
})(typeof window !== 'undefined' ? window : globalThis);
