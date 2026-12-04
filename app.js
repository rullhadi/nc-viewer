/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  const colors = ['#a6ed81', '#72c9ef', '#e9af74', '#c49df3', '#f28cad', '#63ded0'];
  const lightColors = ['#327323', '#086c9b', '#a45b15', '#7650b5', '#ac3a67', '#087c70'];
  const processColors = { mark: '#ffbc57', burn: '#ff6577', rapid: '#68778a' };
  let canvasColors = {};
  const fileColor = file => document.documentElement.dataset.theme === 'light'
    ? lightColors[colors.indexOf(file.color)] : file.color;
  const processNames = { mark: 'MARK', burn: 'BURN', rapid: 'RAPID', idle: 'TANPA STATUS' };
  let processCodes = { ...NCParser.DEFAULT_PROCESS_CODES };
  const files = [];
  let nextId = 1, activeId = null, view = 'xy', playing = false, elapsed = 0, lastTime = 0;
  let width = 1, height = 1, scale = 1, offset = [0, 0], drag = null, highlighted = null;
  let segmentsEndByLine = new Map(), currentSegment = null, animationId = null;
  const active = () => files.find(f => f.id === activeId);
  const format = n => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  const project = p => view === 'xy' ? [p[0], -p[1]] : [(p[0] - p[1]) * .8660254, (p[0] + p[1]) * .5 - p[2]];
  const screen = p => { const q = project(p); return [q[0] * scale + offset[0], q[1] * scale + offset[1]]; };
  function applyTheme(theme, persist = false) {
    document.documentElement.dataset.theme = theme;
    if (persist) {
      document.documentElement.dataset.themeSource = 'manual';
      try { localStorage.setItem('nc-viewer-theme', theme); } catch (_) { /* Keep working without storage. */ }
    }
    const styles = getComputedStyle(document.documentElement);
    for (const kind of ['mark', 'burn', 'rapid']) processColors[kind] = styles.getPropertyValue('--' + kind).trim();
    for (const key of ['grid', 'origin', 'tool', 'tool-halo', 'sequence-bg']) canvasColors[key] = styles.getPropertyValue('--' + key).trim();
    const light = theme === 'light';
    $('theme-toggle').textContent = light ? '☾ Dark mode' : '☀ Light mode';
    $('theme-toggle').setAttribute('aria-label', light ? 'Ganti ke mode gelap' : 'Ganti ke mode terang');
    $('theme-toggle').title = light ? 'Tema saat ini: terang' : 'Tema saat ini: gelap';
    document.querySelector('meta[name="theme-color"]').content = light ? '#edf1f6' : '#0c1017';
    renderFiles(); updatePosition(); draw();
  }
  function status(message) { $('status').textContent = message; }
  function pause() {
    playing = false;
    if (animationId !== null) cancelAnimationFrame(animationId);
    animationId = null; $('play').textContent = '▶ Mulai';
  }
  function seek(seconds) {
    elapsed = Math.max(0, Math.min(seconds, active()?.data.duration || 0));
    updatePosition(); draw();
  }
  function reset() { pause(); seek(0); }
  function selectFile(id) {
    if (id === activeId) return;
    activeId = id; reset(); renderFiles(); renderCode(); updateStats(); updatePosition(); draw();
  }
  function renderFiles() {
    $('files').replaceChildren();
    $('count').textContent = `${files.length} file`;
    if (!files.length) {
      const empty = document.createElement('p'); empty.className = 'empty-list';
      empty.textContent = 'Belum ada file. Tambahkan program atau muat contoh.'; $('files').append(empty);
    }
    for (const file of files) {
      const row = document.createElement('div'); row.className = 'file' + (file.id === activeId ? ' active' : '');
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = file.visible;
      checkbox.setAttribute('aria-label', `Tampilkan ${file.name}`);
      checkbox.onchange = () => { file.visible = checkbox.checked; draw(); };
      const color = document.createElement('span'); color.className = 'file-color'; color.style.background = fileColor(file);
      const button = document.createElement('button'); button.className = 'file-select'; button.title = file.name;
      button.setAttribute('aria-pressed', String(file.id === activeId));
      const name = document.createElement('strong'); name.textContent = file.name;
      const meta = document.createElement('small'); meta.textContent = `${format(file.data.lines.length)} baris · ${format(file.data.length)} mm`;
      button.append(name, meta); button.onclick = () => selectFile(file.id);
      const remove = document.createElement('button'); remove.className = 'remove'; remove.textContent = '×';
      remove.setAttribute('aria-label', `Hapus ${file.name}`);
      remove.onclick = () => {
        const index = files.indexOf(file); files.splice(index, 1);
        if (file.id === activeId) {
          activeId = files[Math.min(index, files.length - 1)]?.id ?? null;
          reset(); renderCode(); updateStats(); updatePosition();
        }
        renderFiles(); fit();
      };
      row.append(checkbox, color, button, remove); $('files').append(row);
    }
    $('empty').hidden = files.length > 0;
  }
  function updateStats() {
    const file = active(), data = file?.data;
    $('stat-lines').textContent = data ? format(data.lines.length) : '—';
    $('stat-length').textContent = data ? `${format(data.length)} mm` : '—';
    $('stat-size').textContent = data ? data.bounds.max.map((n, i) => format(n - data.bounds.min[i])).join(' / ') + ' mm' : '—';
    $('stat-time').textContent = data ? `${format(data.duration / 60)} menit` : '—';
    $('play').disabled = $('progress').disabled = !data?.segments.length;
    $('code-title').textContent = file?.name || 'Tidak ada file aktif';
    $('warning-title').textContent = `Catatan parser${data ? ` (${data.warnings.length})` : ''}`;
    $('warnings').textContent = data?.warnings.join('\n\n') || 'Mendukung G0–G3, G17, G20/G21, G90/G91, G90.1/G91.1, dan feed G94. Busur ditampilkan pada bidang XY.';
    renderSequences();
  }
  function renderSequences() {
    const sequences = active()?.data.sequences || [], select = $('sequence-select');
    select.replaceChildren();
    const placeholder = document.createElement('option'); placeholder.value = '';
    placeholder.textContent = sequences.length ? 'Pilih sequence…' : 'Belum ada sequence mark/burn';
    select.append(placeholder);
    for (const seq of sequences) {
      const option = document.createElement('option'); option.value = seq.id;
      option.textContent = `#${seq.id} · baris ${seq.line + 1} · ${format(seq.length)} mm`;
      select.append(option);
    }
    select.disabled = !sequences.length;
    $('previous-sequence').disabled = $('next-sequence').disabled = !sequences.length;
    $('sequence-summary').textContent = `${sequences.filter(s => s.kind === 'mark').length} mark · ${sequences.filter(s => s.kind === 'burn').length} burn`;
  }
  function renderCode() {
    highlighted = null; segmentsEndByLine = new Map(); $('code').replaceChildren();
    const data = active()?.data;
    if (!data) { const p = document.createElement('p'); p.className = 'empty-list'; p.textContent = 'Kode program akan tampil di sini.'; $('code').append(p); return; }
    const lineProcesses = new Map();
    data.segments.forEach(s => { segmentsEndByLine.set(s.line, s.end); lineProcesses.set(s.line, s); });
    // Keep the DOM bounded; full parsing is unaffected.
    const maxLines = Math.min(data.lines.length, 8000), fragment = document.createDocumentFragment();
    for (let i = 0; i < maxLines; i++) {
      const row = document.createElement('button'); row.className = 'code-line'; row.dataset.line = i;
      const number = document.createElement('span'); number.className = 'number'; number.textContent = i + 1;
      const source = document.createElement('span'); source.className = 'source'; source.textContent = data.lines[i] || ' ';
      const segment = lineProcesses.get(i);
      if (segment) {
        row.dataset.process = segment.kind;
        row.title = `${processNames[segment.kind]}${segment.sequence ? ` · sequence #${segment.sequence}` : ''}`;
      }
      row.append(number, source); row.disabled = !segmentsEndByLine.has(i);
      row.onclick = () => { pause(); seek(segmentsEndByLine.get(i)); };
      fragment.append(row);
    }
    if (data.lines.length > maxLines) {
      const note = document.createElement('p'); note.className = 'empty-list';
      note.textContent = 'Panel kode dibatasi 8.000 baris. Seluruh gerakan tetap diproses.'; fragment.append(note);
    }
    $('code').append(fragment); $('code').scrollTop = 0;
  }
  function updatePosition() {
    const data = active()?.data;
    const segs = data?.segments || [];
    let pos = segs[0]?.a || [0, 0, 0];
    currentSegment = null;
    if (segs.length) {
      let low = 0, high = segs.length - 1;
      while (low < high) { const mid = (low + high) >> 1; if (segs[mid].end <= elapsed) low = mid + 1; else high = mid; }
      currentSegment = segs[low];
      const t = Math.max(0, Math.min(1, (elapsed - currentSegment.start) / (currentSegment.end - currentSegment.start)));
      pos = currentSegment.a.map((v, i) => v + (currentSegment.b[i] - v) * t);
    }
    ['x', 'y', 'z'].forEach((key, i) => { $('dro-' + key).textContent = pos[i].toFixed(3); });
    $('dro-mode').textContent = currentSegment ? 'G' + currentSegment.mode : '—';
    $('dro-line').textContent = currentSegment ? currentSegment.line + 1 : '—';
    $('dro-process').textContent = currentSegment ? processNames[currentSegment.kind] : '—';
    $('dro-process').style.color = processColors[currentSegment?.kind] || '';
    $('dro-sequence').textContent = currentSegment?.sequence ? `#${currentSegment.sequence}` : '—';
    $('sequence-select').value = currentSegment?.sequence || '';
    const ratio = data?.duration ? elapsed / data.duration : 0;
    $('progress').value = Math.round(ratio * 1000); $('percent').textContent = Math.round(ratio * 100) + '%';
    const next = currentSegment ? $('code').querySelector(`[data-line="${currentSegment.line}"]`) : null;
    if (next !== highlighted) {
      highlighted?.classList.remove('current'); next?.classList.add('current'); highlighted = next;
      if (next) {
        const top = next.offsetTop - $('code').offsetTop;
        if (top < $('code').scrollTop || top + next.offsetHeight > $('code').scrollTop + $('code').clientHeight) {
          $('code').scrollTop = Math.max(0, top - $('code').clientHeight / 2);
        }
      }
    }
    return pos;
  }
  function fit() {
    const visible = files.filter(f => f.visible);
    let min = [Infinity, Infinity], max = [-Infinity, -Infinity];
    visible.forEach(f => {
      const b = f.data.bounds;
      for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) {
        const q = project([x, y, z]);
        min = min.map((v, i) => Math.min(v, q[i])); max = max.map((v, i) => Math.max(v, q[i]));
      }
    });
    if (!visible.length) { min = [0, -100]; max = [140, 0]; }
    scale = Math.max(.000001, Math.min((width - 100) / Math.max(max[0] - min[0], 1), (height - 110) / Math.max(max[1] - min[1], 1)));
    offset = [width / 2 - (min[0] + max[0]) * scale / 2, height / 2 - (min[1] + max[1]) * scale / 2];
    draw();
  }
  function grid() {
    const step = Math.pow(10, Math.floor(Math.log10(65 / scale)));
    const spacing = step * scale * (step * scale < 25 ? 5 : 1);
    ctx.strokeStyle = canvasColors.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = ((offset[0] % spacing) + spacing) % spacing; x < width; x += spacing) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
    for (let y = ((offset[1] % spacing) + spacing) % spacing; y < height; y += spacing) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
    ctx.stroke();
    const origin = screen([0, 0, 0]);
    ctx.strokeStyle = canvasColors.origin; ctx.beginPath(); ctx.moveTo(origin[0] - 8, origin[1]); ctx.lineTo(origin[0] + 8, origin[1]); ctx.moveTo(origin[0], origin[1] - 8); ctx.lineTo(origin[0], origin[1] + 8); ctx.stroke();
  }
  function draw() {
    ctx.clearRect(0, 0, width, height); grid();
    const rapid = $('rapid').checked, file = active();
    for (const f of files) {
      if (!f.visible) continue;
      // Batch paths to avoid one canvas stroke per segment on large programs.
      for (const kind of ['rapid', 'idle', 'mark', 'burn']) {
        if (kind === 'rapid' && !rapid) continue;
        ctx.beginPath(); ctx.setLineDash(kind === 'rapid' ? [4, 5] : kind === 'mark' ? [6, 3] : []);
        ctx.strokeStyle = processColors[kind] || fileColor(f);
        ctx.globalAlpha = f.id === activeId ? .82 : .43; ctx.lineWidth = kind === 'rapid' ? 1 : 1.5;
        for (const s of f.data.segments) {
          if (s.kind !== kind) continue;
          const a = screen(s.a), b = screen(s.b); ctx.moveTo(...a); ctx.lineTo(...b);
        }
        ctx.stroke();
      }
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (file?.visible && file.data.segments.length) {
      for (const kind of ['rapid', 'idle', 'mark', 'burn']) {
        if (kind === 'rapid' && !rapid) continue;
        ctx.beginPath(); ctx.lineWidth = 2.4; ctx.strokeStyle = processColors[kind] || fileColor(file);
        ctx.setLineDash(kind === 'rapid' ? [4, 5] : kind === 'mark' ? [6, 3] : []);
        for (const s of file.data.segments) {
          if (s.start >= elapsed) break;
          if (s.kind !== kind) continue;
          const t = Math.min(1, (elapsed - s.start) / (s.end - s.start));
          const b = s.a.map((v, i) => v + (s.b[i] - v) * t);
          ctx.moveTo(...screen(s.a)); ctx.lineTo(...screen(b));
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      const s = currentSegment || file.data.segments[0];
      const t = Math.max(0, Math.min(1, (elapsed - s.start) / (s.end - s.start)));
      const p = screen(s.a.map((v, i) => v + (s.b[i] - v) * t));
      ctx.beginPath(); ctx.arc(...p, 11, 0, Math.PI * 2); ctx.fillStyle = canvasColors['tool-halo']; ctx.fill();
      ctx.beginPath(); ctx.arc(...p, 4, 0, Math.PI * 2); ctx.fillStyle = canvasColors.tool; ctx.fill();
    }
    if (file?.visible && $('show-sequences').checked) {
      ctx.font = 'bold 11px Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (const seq of file.data.sequences) {
        const [x, y] = screen(seq.point);
        if (x < -50 || y < -30 || x > width || y > height) continue;
        const label = String(seq.id), labelWidth = ctx.measureText(label).width + 10;
        ctx.fillStyle = canvasColors['sequence-bg']; ctx.fillRect(x + 5, y - 23, labelWidth, 18);
        ctx.strokeStyle = processColors[seq.kind]; ctx.lineWidth = currentSegment?.sequence === seq.id ? 2 : 1;
        ctx.strokeRect(x + 5, y - 23, labelWidth, 18);
        ctx.fillStyle = processColors[seq.kind]; ctx.fillText(label, x + 10, y - 14);
      }
    }
    const visibleCount = files.filter(f => f.visible).length;
    $('scene-label').textContent = files.length ? `${visibleCount} file terlihat · ${file?.name || 'Tanpa file aktif'}` : 'Workspace kosong';
  }
  function addProgram(name, text) {
    if (files.length >= 20) throw new Error('Maksimum 20 file dalam satu workspace.');
    if (text.includes('\0')) throw new Error('File biner tidak didukung. Gunakan file teks G-code.');
    const data = NCParser.parseGCode(text, processCodes);
    const file = { id: nextId++, name, data, visible: true, color: colors[files.length % colors.length] };
    files.push(file); return file;
  }
  async function loadFiles(input) {
    const errors = [], loaded = [];
    for (const file of input) {
      try {
        if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran maksimum 5 MB per file.');
        loaded.push(addProgram(file.name, await file.text()));
      } catch (error) { errors.push(`${file.name}: ${error.message}`); }
    }
    if (loaded.length) {
      activeId = loaded[0].id; reset(); renderFiles(); renderCode(); updateStats(); updatePosition(); fit();
    }
    const message = `${loaded.length} file dimuat${errors.length ? '. ' + errors.join(' | ') : '. Periksa catatan parser sebelum memakai hasil.'}`;
    status(message);
    if (errors.length) alert(errors.join('\n'));
  }
  function demo() {
    try {
      const first = addProgram('01-pocket.nc', `(CONTOH POCKET - mm)
G21 G17 G90 G94
G0 X10 Y10 Z5
M07 (BURN ON - default dialect)
G1 Z-3 F200
G1 X90 Y10 F650
G1 X90 Y65
G1 X10 Y65
G1 X10 Y10
M08
G0 Z5
G0 X20 Y20
M09 (MARK ON - default dialect)
G1 Z-3 F200
G1 X80 Y20 F650
G1 X80 Y55
G1 X20 Y55
G1 X20 Y20
M10
G0 Z5
M5
M30`);
      addProgram('02-circular.nc', `(CONTOH BUSUR DAN HELIX)
G21 G17 G90 G94
G0 X145 Y35 Z5
M07 (BURN ON - default dialect)
G1 Z-2 F200
G3 X115 Y35 I-15 J0 F500
G3 X145 Y35 I15 J0
G3 X145 Y35 Z-5 I-15 J0
M08
G0 Z8
M5
M30`);
      activeId = first.id; reset(); renderFiles(); renderCode(); updateStats(); updatePosition(); fit();
      status('Dua contoh dimuat (kode default M09/M10 mark, M07/M08 burn). Periksa pengaturan jika warna tidak sesuai.');
    } catch (error) { status(error.message); }
  }
  $('upload').onclick = $('dropzone').onclick = () => $('file-input').click();
  $('file-input').onchange = async event => { await loadFiles([...event.target.files]); event.target.value = ''; };
  $('demo').onclick = $('empty-demo').onclick = demo;
  $('theme-toggle').onclick = () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', true);
  const systemTheme = window.matchMedia('(prefers-color-scheme: light)');
  systemTheme.addEventListener('change', event => {
    if (document.documentElement.dataset.themeSource === 'system') applyTheme(event.matches ? 'light' : 'dark');
  });
  document.addEventListener('dragover', event => { event.preventDefault(); $('dropzone').classList.add('dragging'); });
  document.addEventListener('dragleave', event => { if (!event.relatedTarget) $('dropzone').classList.remove('dragging'); });
  document.addEventListener('drop', event => {
    event.preventDefault(); $('dropzone').classList.remove('dragging');
    if (event.dataTransfer.files.length) loadFiles([...event.dataTransfer.files]);
  });
  $('play').onclick = () => {
    if (playing) { pause(); return; }
    if (!active()?.data.duration) return;
    if (elapsed >= active().data.duration) seek(0);
    playing = true; lastTime = performance.now(); $('play').textContent = 'Ⅱ Jeda'; animationId = requestAnimationFrame(tick);
  };
  function tick(now) {
    if (!playing) return;
    const data = active()?.data;
    if (!data) { pause(); return; }
    elapsed = Math.min(data.duration, elapsed + Math.min((now - lastTime) / 1000, .1) * Number($('speed').value));
    lastTime = now; updatePosition(); draw();
    if (elapsed >= data.duration) { pause(); status('Simulasi selesai.'); } else animationId = requestAnimationFrame(tick);
  }
  $('reset').onclick = reset;
  $('show-sequences').onchange = draw;
  $('sequence-select').onchange = () => {
    const seq = active()?.data.sequences.find(s => s.id === Number($('sequence-select').value));
    if (seq) { pause(); seek(seq.start); }
  };
  function stepSequence(direction) {
    const sequences = active()?.data.sequences || [];
    const index = sequences.findIndex(s => s.id === currentSegment?.sequence);
    const seq = index >= 0 ? sequences[index + direction] : direction > 0
      ? sequences.find(s => s.start >= elapsed)
      : [...sequences].reverse().find(s => s.start < elapsed);
    if (seq) { pause(); seek(seq.start); }
  }
  $('previous-sequence').onclick = () => stepSequence(-1);
  $('next-sequence').onclick = () => stepSequence(1);
  $('process-form').onsubmit = event => {
    event.preventDefault();
    try {
      const codes = {};
      for (const [key, id] of [['markOn', 'mark-on'], ['markOff', 'mark-off'], ['burnOn', 'burn-on'], ['burnOff', 'burn-off']]) {
        const value = $(id).value.trim();
        if (!/^M?\d{1,3}$/i.test(value)) throw new Error('Format kode harus berupa M diikuti 1–3 digit, misalnya M09.');
        codes[key] = Number(value.replace(/^M/i, ''));
      }
      // Validate even with no files, and only commit after all programs parse.
      NCParser.parseGCode('', codes);
      const parsed = files.map(f => NCParser.parseGCode(f.data.lines.join('\n'), codes));
      pause(); processCodes = codes; files.forEach((f, i) => { f.data = parsed[i]; });
      elapsed = 0; renderFiles(); renderCode(); updateStats(); updatePosition(); draw();
      $('process-feedback').textContent = 'Diterapkan ke semua file.';
      status('Klasifikasi mark/burn dan sequence diproses ulang. Isi G-code tidak berubah.');
    } catch (error) { $('process-feedback').textContent = error.message; status(error.message); }
  };
  $('progress').oninput = () => { pause(); seek(Number($('progress').value) / 1000 * (active()?.data.duration || 0)); };
  $('rapid').onchange = draw; $('fit').onclick = fit;
  document.querySelectorAll('[data-view]').forEach(button => {
    button.onclick = () => {
      view = button.dataset.view;
      document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('selected', b === button));
      $('view-label').textContent = view === 'xy' ? '/ XY' : '/ 3D Isometrik'; fit();
    };
  });
  function zoom(factor, x = width / 2, y = height / 2) {
    const next = Math.max(.000001, Math.min(10000, scale * factor));
    const ratio = next / scale;
    offset = [x - (x - offset[0]) * ratio, y - (y - offset[1]) * ratio]; scale = next; draw();
  }
  $('zoom-in').onclick = () => zoom(1.25); $('zoom-out').onclick = () => zoom(.8);
  canvas.addEventListener('wheel', event => {
    event.preventDefault(); const rect = canvas.getBoundingClientRect();
    zoom(Math.exp(-event.deltaY * .001), event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });
  canvas.onpointerdown = event => {
    if (!event.isPrimary) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY }; canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = event => {
    if (!drag || drag.id !== event.pointerId) return;
    offset[0] += event.clientX - drag.x; offset[1] += event.clientY - drag.y;
    drag.x = event.clientX; drag.y = event.clientY; draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  canvas.ondblclick = fit;
  const resize = new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const oldWidth = width, oldHeight = height;
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (oldWidth === 1) fit();
    else { offset[0] += (width - oldWidth) / 2; offset[1] += (height - oldHeight) / 2; draw(); }
  });
  resize.observe($('canvas-wrap'));
  updateStats(); applyTheme(document.documentElement.dataset.theme);
})();
