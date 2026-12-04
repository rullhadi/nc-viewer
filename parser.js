/* SPDX-License-Identifier: MIT
 * Original lightweight G-code toolpath parser. All internal coordinates are mm.
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const DEFAULT_PROCESS_CODES = { markOn: 9, markOff: 10, burnOn: 7, burnOff: 8 };
  function parseGCode(text, options = {}) {
    const codes = { ...DEFAULT_PROCESS_CODES, ...options };
    const codeValues = Object.keys(DEFAULT_PROCESS_CODES).map(key => codes[key]);
    if (codeValues.some(n => !Number.isInteger(n) || n < 0 || n > 999 || [2, 30, 98, 99].includes(n)) || new Set(codeValues).size !== 4) {
      throw new Error('Gunakan empat kode M berbeda (0–999), selain M2, M30, M98, dan M99.');
    }
    const lines = String(text).split(/\r?\n/);
    const segments = [], sequences = [], warnings = new Set();
    let process = 'idle', sequence = null;
    let pos = [0, 0, 0], motion = 0, absolute = true, arcAbsolute = false;
    let unit = 1, feed = 300, plane = 17, feedMode = 94, duration = 0, length = 0;
    const bounds = { min: [0, 0, 0], max: [0, 0, 0] };
    const supported = new Set([0, 1, 2, 3, 17, 18, 19, 20, 21, 40, 49, 80, 90, 91, 90.1, 91.1, 94]);
    function add(a, b, line, mode) {
      if (mode === 0) sequence = null;
      const len = distance(a, b);
      if (len < 1e-10) return;
      if (segments.length >= 250000) throw new Error('Terlalu banyak segmen (maksimum 250.000 per file).');
      const seconds = len / (mode === 0 ? 3000 : feed) * 60;
      const kind = mode === 0 ? 'rapid' : process;
      if (kind === 'rapid' || kind === 'idle') sequence = null;
      else if (!sequence) {
        sequence = { id: sequences.length + 1, kind, line, point: [...a], start: duration, end: duration, length: 0 };
        sequences.push(sequence);
      }
      segments.push({ a: [...a], b: [...b], line, mode, kind, sequence: sequence?.id || null, start: duration, end: duration + seconds });
      if (sequence) { sequence.end = duration + seconds; sequence.length += len; }
      duration += seconds; length += len;
      for (let i = 0; i < 3; i++) {
        bounds.min[i] = Math.min(bounds.min[i], a[i], b[i]);
        bounds.max[i] = Math.max(bounds.max[i], a[i], b[i]);
      }
    }
    for (let line = 0; line < lines.length; line++) {
      const clean = lines[line].replace(/\([^)]*\)/g, '').replace(/;.*/, '').toUpperCase().trim();
      if (!clean || clean === '%' || /^O\d+$/.test(clean)) continue;
      if (/[#\[\]]/.test(clean)) { warnings.add(`Baris ${line + 1}: makro/ekspresi tidak didukung; parsing dihentikan.`); break; }
      const tokens = [...clean.matchAll(/([A-Z])\s*([+-]?(?:\d+\.?\d*|\.\d+))/g)];
      const words = {};
      const gs = [], ms = [];
      for (const [, key, value] of tokens) {
        const n = Number(value);
        if (!Number.isFinite(n) || Math.abs(n) > 1e9) throw new Error(`Angka di luar batas pada baris ${line + 1}.`);
        if (key === 'G') gs.push(n); else if (key === 'M') ms.push(n); else words[key] = n;
      }
      const unknown = gs.filter(g => !supported.has(g));
      if (unknown.length) {
        warnings.add(`Baris ${line + 1}: ${unknown.map(g => 'G' + g).join(', ')} tidak didukung; parsing dihentikan agar koordinat tidak menyesatkan.`);
        break;
      }
      if (ms.some(m => [98, 99].includes(m))) { warnings.add(`Baris ${line + 1}: subprogram tidak didukung; parsing dihentikan.`); break; }
      // Process commands apply before motion on the same block.
      // Repeated ON commands explicitly begin a new sequence on the next move.
      for (const m of ms) {
        if (m === codes.markOn || m === codes.burnOn) {
          process = m === codes.markOn ? 'mark' : 'burn'; sequence = null;
        } else if ((m === codes.markOff && process === 'mark') || (m === codes.burnOff && process === 'burn')) {
          process = 'idle'; sequence = null;
        }
      }
      for (const g of gs) {
        if (g >= 0 && g <= 3) motion = g;
        if (g === 0) sequence = null;
        if (g === 20) unit = 25.4;
        if (g === 21) unit = 1;
        if (g === 90) absolute = true;
        if (g === 91) absolute = false;
        if (g === 90.1) arcAbsolute = true;
        if (g === 91.1) arcAbsolute = false;
        if ([17, 18, 19].includes(g)) plane = g;
        if (g === 94) feedMode = g;
      }
      if (words.F !== undefined) {
        if (words.F <= 0) { warnings.add(`Baris ${line + 1}: feed harus positif; parsing dihentikan.`); break; }
        feed = words.F * unit;
      }
      if (gs.includes(80)) {
        motion = null;
        if (ms.some(m => m === 2 || m === 30)) break;
        continue;
      }
      const hasAxis = ['X', 'Y', 'Z'].some(k => words[k] !== undefined);
      const hasArc = (motion === 2 || motion === 3) && ['I', 'J', 'R'].some(k => words[k] !== undefined);
      if (motion !== null && (hasAxis || hasArc)) {
        const end = ['X', 'Y', 'Z'].map((k, i) => words[k] === undefined ? pos[i] : words[k] * unit + (absolute ? 0 : pos[i]));
        if (motion <= 1) add(pos, end, line, motion);
        else {
          if (plane !== 17) { warnings.add(`Baris ${line + 1}: busur G${plane} belum didukung; parsing dihentikan.`); break; }
          let center;
          const cw = motion === 2;
          function sweepFor(c) {
            const start = Math.atan2(pos[1] - c[1], pos[0] - c[0]);
            const finish = Math.atan2(end[1] - c[1], end[0] - c[0]);
            let sweep = cw ? -((start - finish + TAU) % TAU) : (finish - start + TAU) % TAU;
            if (Math.abs(sweep) < 1e-10) sweep = cw ? -TAU : TAU;
            return { start, sweep };
          }
          if (words.R !== undefined) {
            const r = Math.abs(words.R * unit), dx = end[0] - pos[0], dy = end[1] - pos[1], chord = Math.hypot(dx, dy);
            if (chord < 1e-9 || chord > 2 * r + 1e-7) { warnings.add(`Baris ${line + 1}: radius busur tidak valid; parsing dihentikan.`); break; }
            const h = Math.sqrt(Math.max(0, r * r - chord * chord / 4));
            const mid = [(pos[0] + end[0]) / 2, (pos[1] + end[1]) / 2];
            const candidates = [1, -1].map(sign => [mid[0] - sign * dy / chord * h, mid[1] + sign * dx / chord * h]);
            center = candidates.find(c => words.R >= 0 ? Math.abs(sweepFor(c).sweep) <= Math.PI + 1e-8 : Math.abs(sweepFor(c).sweep) >= Math.PI - 1e-8);
          } else if (words.I !== undefined || words.J !== undefined) {
            center = [0, 1].map((i) => {
              const v = words[i === 0 ? 'I' : 'J'];
              return v === undefined ? pos[i] : v * unit + (arcAbsolute ? 0 : pos[i]);
            });
          }
          if (!center) { warnings.add(`Baris ${line + 1}: pusat busur tidak ditemukan; parsing dihentikan.`); break; }
          const r = Math.hypot(pos[0] - center[0], pos[1] - center[1]);
          const endR = Math.hypot(end[0] - center[0], end[1] - center[1]);
          if (r < 1e-9 || Math.abs(r - endR) > Math.max(.05, r * .001)) { warnings.add(`Baris ${line + 1}: radius awal/akhir busur tidak cocok; parsing dihentikan.`); break; }
          const { start, sweep } = sweepFor(center);
          const steps = Math.min(4096, Math.max(8, Math.ceil(Math.abs(sweep) / (Math.PI / 90)), Math.ceil(r * Math.abs(sweep) / 2)));
          let prev = pos;
          for (let j = 1; j <= steps; j++) {
            const t = j / steps, angle = start + sweep * t;
            const next = j === steps ? end : [center[0] + r * Math.cos(angle), center[1] + r * Math.sin(angle), pos[2] + (end[2] - pos[2]) * t];
            add(prev, next, line, motion); prev = next;
          }
        }
        pos = end;
      }
      if (ms.some(m => m === 2 || m === 30)) break;
    }
    if (!segments.length) warnings.add('Tidak ditemukan gerakan yang dapat ditampilkan.');
    if (segments.some(s => s.kind === 'idle')) warnings.add('Ada gerakan feed tanpa status mark/burn. Periksa pengaturan kode M; gerakan ini tidak diberi nomor sequence.');
    warnings.add(`Klasifikasi memakai marking M${codes.markOn}/M${codes.markOff} dan burning M${codes.burnOn}/M${codes.burnOff}; pastikan sesuai controller. Kompensasi tool, offset mesin, dan pengikisan material tidak disimulasikan.`);
    return { lines, segments, sequences, bounds, length, duration, warnings: [...warnings], feedMode };
  }
  root.NCParser = { parseGCode, DEFAULT_PROCESS_CODES };
  if (typeof module !== 'undefined' && module.exports) module.exports = { parseGCode, DEFAULT_PROCESS_CODES };
})(typeof window !== 'undefined' ? window : globalThis);
