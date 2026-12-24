class Editor extends DCLogic {
  air = (() => { const id = this.props.aircraft || (window.ARTPLANE && window.ARTPLANE.aircraft()) || 'su-25'; AIR = AIRCRAFT[id] || AIRCRAFT['su-25']; return AIRCRAFT[id] ? id : 'su-25'; })();
  /* Each aircraft keeps its own project and its own _n file. */
  slot(k) { return this.air === 'su-25' ? k : k + ':' + this.air; }
  state = { mode: null, layer: null, dialog: null, outlines: true, arming: false, ins: 'first', sel: { Numbers: 'Nose', Insignia: 'Wing tops' }, tick: 0, menu: false, adding: false, solo: '', note: '', side: AIR.side, dark: window.ARTPLANE ? window.ARTPLANE.dark() : true, brush: { tool: 'Brush', tip: 'Round', color: '#d3222a', size: 34, soft: 10, strength: 100, spray: 45, both: true, area: 'Whole aircraft' },
    doc: this.fresh() };
  images = {};
  fresh() { const go = AIR.start, q = SCHEMES.find((c) => c.name === go.scheme && c.side === AIR.side); return { name: '', belly: { on: true, shape: 'Straight', height: 32, depth: 40, length: 100, soft: 0, seed: 1482, cover: false, ...q.belly }, paints: [], weather: { lines: 70, soot: 0, fading: 0, dirt: 0, seed: 310 }, pattern: q.pattern, seeds: { [q.pattern]: 1482 }, colors: { [q.pattern]: [...(go.colors || q.colors)] }, home: { [q.pattern]: go.colors || q.colors }, under: go.under || q.under, size: q.size, area: 'Whole aircraft', paint: AIR.side === 'East' ? '#b09e78' : '#8b9294', text: go.text, face: go.face, outline: go.outline, ink: go.ink, edge: go.edge, order: ['Weathering', 'Insignia', 'Numbers', 'Camouflage'], hidden: {}, opacity: { Camouflage: 100, Numbers: 100, Insignia: 100 },
      Numbers: [this.preset('Numbers', 'Nose')], Insignias: [] }; }
  plain = this.fresh(); past = []; future = []; maps = {}; layers = {}; swatches = {}; refs = {}; els = {}; art = {};
  newImage(name, src, zones) { this.made = (this.made || 0) + 1; return { id: this.made === 1 ? 'first' : 'i' + Date.now().toString(36) + this.made, name, src, shape: 'Original', soft: 0, border: 0, borderColor: '#f4f4f0', flip: false, opacity: 100, hidden: false, places: zones.map((z) => this.preset('Insignia', z)) }; }
  get image() { const l = this.state.doc.Insignias; return l.find((i) => i.id === this.state.ins) || l[0] || null; }
  editImage(o, tag, id) { const t = id || (this.image && this.image.id); this.edit({ Insignias: this.state.doc.Insignias.map((i) => (i.id === t ? { ...i, ...o } : i)) }, tag); }
  marksOf(d, kind) { if (kind === 'Numbers') return d.Numbers; const i = d.Insignias.find((q) => q.id === this.state.ins) || d.Insignias[0]; return i ? i.places : []; }
  setMarks(kind, list, tag) { if (kind === 'Numbers') this.edit({ Numbers: list }, tag); else this.editImage({ places: list }, tag); }
  shift(list, i, by) { const j = i + by; if (i < 0 || j < 0 || j >= list.length) return list; const n = [...list]; [n[i], n[j]] = [n[j], n[i]]; return n; }
  /* Free painting layers. */
  get coat() { return this.state.doc.paints.find((q) => q.id === this.layer) || null; }
  get radius() { return 0.012 * Math.pow(75, this.state.brush.size / 100); }
  addPaint(copy) {
    const d = this.state.doc; if (d.paints.length >= 8) return; const n = 1 + Math.max(0, ...d.paints.map((q) => +(/^Paint (\d+)$/.exec(q.name) || [0, 0])[1])), id = 'p' + Date.now().toString(36) + n, order = [...d.order];
    const top = this.coat || d.paints.find((q) => q.id === order.find((o) => d.paints.some((c) => c.id === o))); order.splice(order.indexOf(copy ? copy.id : top ? top.id : 'Camouflage'), 0, id); this.edit({ paints: [...d.paints, { id, name: copy ? (copy.name + ' copy').slice(0, 40) : 'Paint ' + n, strokes: copy ? copy.strokes : [] }], order, opacity: { ...d.opacity, [id]: copy ? d.opacity[copy.id] ?? 100 : 100 } });
    this.setState({ layer: id, arming: false }); return id;
  }
  dropPaint(id) { const d = this.state.doc, i = d.order.indexOf(id); this.edit({ paints: d.paints.filter((q) => q.id !== id), order: d.order.filter((q) => q !== id) }); this.setState({ layer: d.order[i + 1] || 'Camouflage' }); }
  get under() { const d = this.state.doc, c = this.coat, n = c && d.order[d.order.indexOf(c.id) + 1], b = n && d.paints.find((q) => q.id === n); return b && !d.hidden[b.id] && !d.hidden[c.id] ? b : null; }
  mergePaint() {
    const d = this.state.doc, a = this.coat, b = this.under; if (!b) return; const oa = (d.opacity[a.id] ?? 100) / 100, ob = (d.opacity[b.id] ?? 100) / 100, strokes = [...(ob === 1 ? b.strokes : [{ t: 'group', a: ob, strokes: b.strokes }]), { t: 'group', a: oa, strokes: a.strokes }];
    this.edit({ paints: d.paints.filter((q) => q !== a).map((q) => (q === b ? { ...b, strokes } : q)), order: d.order.filter((q) => q !== a.id), opacity: { ...d.opacity, [b.id]: 100 } }); this.setState({ layer: b.id });
  }
  setCoat(o, tag) { const c = this.coat; if (c) this.edit({ paints: this.state.doc.paints.map((q) => (q.id === c.id ? { ...q, ...o } : q)) }, tag); }
  setBrush(o) { this.setState((s) => ({ brush: { ...s.brush, ...o } })); }
  fill() { const b = this.state.brush, c = this.coat; if (c) this.setCoat({ strokes: [...c.strokes, { t: 'fill', c: b.color, area: b.area, a: b.strength / 100 }] }); }
  /* Painted points of a layer on one map. New strokes are added on top of what is already there; anything else starts over. */
  coatOn(m, c) {
    const kept = (m.coats ??= {}), was = kept[c.id], list = c.strokes; if (was && was.list === list) return was.buf;
    const n = was ? was.list.length : 0, grows = was && n <= list.length && (n === 0 || (was.list[n - 1] === list[n - 1] && was.list[0] === list[0])); const buf = grows ? was.buf : new Uint8ClampedArray(m.n * 4);
    rasterPaint(m, paintPlan(grows ? list.slice(n) : list), buf); kept[c.id] = { list, buf }; return buf;
  }
  /* Old projects had the camouflage fixed at the bottom and no painting. */
  upgrade(d) { const q = { ...d, paints: d.paints || [], belly: { ...this.plain.belly, seed: (d.seeds && d.seeds[d.pattern]) ?? 1482, ...d.belly } }; if (q.outline === undefined) { q.outline = q.face === 'Outlined' ? 50 : 0; } if (!FONTS[q.face]) q.face = 'Condensed'; if (q.order && !q.order.includes('Camouflage')) q.order = [...q.order, 'Camouflage']; return q; }
  tap(m, u, v) { const X = Math.floor(u), Y = Math.floor(v); if (X < 0 || Y < 0 || X >= m.W || Y >= m.H) return null; const i = m.at[Y * m.W + X]; if (i < 0 || m.fix[i]) return null;
    /* Between pixels, so a slow hand draws a smooth line. */
    const q = [0, 1, 2].map((c) => m.p[i * 3 + c]), at = [...q]; for (const [f, d] of [[u - X - 0.5, 1], [v - Y - 0.5, m.W]]) { const j = m.at[Y * m.W + X + (f < 0 ? -d : d)]; if (!(j >= 0)) continue; const g = q.map((a, c) => m.p[j * 3 + c] - a); if (Math.hypot(...g) < m.step * 5) g.forEach((a, c) => (at[c] += a * Math.abs(f))); }
    return { i, X: u, Y: v, x: at[0], y: at[1], z: at[2], ny: m.ny[i], nz: m.nz[i] }; }
  spot(k, e) { const m = this.maps[k], r = e.currentTarget.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * m.W, ((e.clientY - r.top) / r.height) * m.H]; }
  startStroke(k, e, h) {
    const b = this.state.brush, t = { Airbrush: 'air', Eraser: 'erase' }[b.tool] || 'brush', [X, Y] = this.spot(k, e), q = { t, r: this.radius, s: b.soft / 100, a: (b.tool === 'Airbrush' ? b.spray : b.strength) / 100, m: b.both, p: [] }; if (t !== 'erase') q.c = b.color; if (t !== 'air' && b.tip !== 'Round') { q.b = b.tip; q.k = 1 + Math.floor(Math.random() * 99); }
    this.live = { k, id: this.coat.id, q, line: b.tool === 'Line', X, Y, last: null, on: {} }; this.addPoint(h); this.later(k);
  }
  addPoint(h) {
    const L = this.live, p = L.q.p, l = L.last, m = this.maps[L.k]; if (!h) { L.last = null; return; } let fresh = 1;
    if (l) { const d = Math.hypot(h.x - l.x, h.y - l.y, h.z - l.z), px = Math.hypot(h.X - l.X, h.Y - l.Y); if (d < Math.max(0.008, L.q.r * 0.12)) return; fresh = d > px * m.step * 5 + 0.12 ? 1 : 0; }
    const f = (v) => Math.round(v * 1000) / 1000; p.push(f(h.x), f(h.y), f(h.z), f(h.ny), f(h.nz), fresh); L.last = h; if (!L.line) this.grow(p.slice(fresh ? -6 : -12));
  }
  grow(p) {
    const L = this.live, part = p[5] ? p : [...p.slice(0, 5), 1, ...p.slice(6)], segs = segmentsOf({ ...L.q, p: part });
    for (const k of this.keys()) { const m = this.maps[k]; if (!m) continue; const o = (L.on[k] ??= { alpha: new Float32Array(m.n), dirty: [], touched: [], a: L.q.a, color: L.q.c ? rgb(L.q.c) : null }), n = o.dirty.length; growStroke(m, L.q, segs, o.alpha, o.dirty); if (L.line) for (let i = n; i < o.dirty.length; i++) o.touched.push(o.dirty[i]); }
  }
  moveStroke(k, e) {
    const L = this.live, m = this.maps[k], [X, Y] = this.spot(k, e); if (!L.line) { this.addPoint(this.tap(m, X, Y)); return; }
    for (const o of Object.values(L.on)) { for (const i of o.touched) { o.alpha[i] = 0; o.dirty.push(i); } o.touched = []; }
    L.q.p = []; L.last = null; const n = Math.max(1, Math.ceil(Math.hypot(X - L.X, Y - L.Y) / 3)); for (let i = 0; i <= n; i++) this.addPoint(this.tap(m, L.X + ((X - L.X) * i) / n, L.Y + ((Y - L.Y) * i) / n)); const p = L.q.p; for (let t = 0; t < 4; t++) for (let i = 6; i + 11 < p.length; i += 6) if (!p[i + 5] && !p[i + 11]) for (let c = 0; c < 3; c++) p[i + c] = Math.round((p[i - 6 + c] + 2 * p[i + c] + p[i + 6 + c]) * 250) / 1000; if (p.length) this.grow(p);
  }
  endStroke() { const L = this.live; this.live = null; const c = this.state.doc.paints.find((q) => q.id === L.id); if (!c || !L.q.p.length) { this.setState((s) => ({ tick: s.tick + 1 })); return; } this.edit({ paints: this.state.doc.paints.map((q) => (q === c ? { ...q, strokes: [...q.strokes, L.q] } : q)) }); }
  /* Repaints only what the stroke touched, and draws the footprint of the brush on the skin. */
  later(k) { (this.due ??= new Set()).add(k); if (!this.soon) this.soon = requestAnimationFrame(() => { this.soon = 0; const d = this.due; this.due = new Set(); if (this.alive) for (const q of this.live ? this.keys() : d) this.quick(q); }); }
  quick(k) {
    const el = this.els[k], m = this.maps[k]; if (!el || !m || !m.im) return; const x = el.getContext('2d'), o = this.live && this.live.on[k];
    if (o && o.dirty.length) { paintMap(m, this.recipe(k), m.im.data, o.dirty); o.dirty = []; } x.putImageData(m.im, 0, 0);
    const h = this.hover; if (!h || h.k !== k || !this.coat || this.state.brush.tool === 'Pick color' || this.state.brush.tool === 'Fill') return; const r = this.radius, w = m.step * 0.75, d = m.im.data;
    for (let i = 0, j = 0; i < m.n; i++, j += 3) { const a = m.p[j] - h.x; if (a > r + w || a < -r - w) continue; const b = m.p[j + 1] - h.y, c = m.p[j + 2] - h.z, q = Math.sqrt(a * a + b * b + c * c); if (q > r + w || q < r - w || m.ny[i] * h.ny + m.nz[i] * h.nz < -0.15) continue; const t = m.idx[i], l = d[t * 4] * 0.3 + d[t * 4 + 1] * 0.59 + d[t * 4 + 2] * 0.11; x.fillStyle = l > 120 ? '#10151a' : '#ffffff'; x.fillRect(t % m.W, Math.floor(t / m.W), 1, 1); }
  }
  leave(k) { if (this.hover) { this.hover = null; this.later(k); } }
  pickColor(k, h) { const m = this.maps[k], i = m.idx[h.i] * 4, d = m.im.data, sh = m.sh[h.i] || 1; this.setBrush({ color: '#' + [0, 1, 2].map((c) => Math.max(0, Math.min(255, Math.round(d[i + c] / sh))).toString(16).padStart(2, '0')).join(''), tool: this.lastTool || 'Brush' }); }
  setTool(tool) { if (this.state.brush.tool !== 'Pick color') this.lastTool = this.state.brush.tool; this.setBrush({ tool }); }
  coatIcon(c) {
    const kept = (this.coatIcons ??= {}); if (kept[c.id] && kept[c.id].list === c.strokes) return kept[c.id].url; const el = document.createElement('canvas'); el.width = 88; el.height = 64; const x = el.getContext('2d'), flat = (l) => l.flatMap((q) => (q.t === 'group' ? flat(q.strokes) : [q])), all = flat(c.strokes);
    let lo = [9, 9], hi = [-9, -9], top = 0, n = 0; for (const q of all) if (q.p) for (let i = 0; i < q.p.length; i += 6) { n++; if (Math.abs(q.p[i + 3]) > 0.6) top++; } const v = top > n / 2 ? 2 : 1; for (const q of all) if (q.p) for (let i = 0; i < q.p.length; i += 6) { const a = q.p[i], b = q.p[i + v]; lo = [Math.min(lo[0], a - q.r), Math.min(lo[1], b - q.r)]; hi = [Math.max(hi[0], a + q.r), Math.max(hi[1], b + q.r)]; }
    const f = Math.min(80 / Math.max(0.3, hi[0] - lo[0]), 56 / Math.max(0.3, hi[1] - lo[1])), px = (a) => 44 + (a - (lo[0] + hi[0]) / 2) * f, py = (b) => 32 - (b - (lo[1] + hi[1]) / 2) * f; x.lineCap = x.lineJoin = 'round';
    for (const q of all) { x.globalAlpha = Math.max(0.35, q.a); x.globalCompositeOperation = q.t === 'erase' ? 'destination-out' : 'source-over'; x.strokeStyle = x.fillStyle = q.c || '#000000'; if (q.t === 'fill') { x.fillRect(0, 0, 88, 64); continue; } x.lineWidth = Math.max(1.5, q.r * 2 * f); x.beginPath(); for (let i = 0; i < q.p.length; i += 6) { const a = px(q.p[i]), b = py(q.p[i + v]); if (q.p[i + 5]) { x.moveTo(a, b); x.lineTo(a + 0.01, b); } else x.lineTo(a, b); } x.stroke(); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#b9c7d3'; x.fillRect(0, 0, 88, 64); const url = el.toDataURL(); kept[c.id] = { list: c.strokes, url }; return url;
  }
  baseIcon() { const d = this.state.doc, key = d.paint + d.under + d.belly.on; if (this.bi && this.bi.key === key) return this.bi.url; const c = document.createElement('canvas'); c.width = 88; c.height = 64; const x = c.getContext('2d'); x.fillStyle = d.paint; x.fillRect(0, 0, 88, 64); if (d.belly.on) { x.fillStyle = d.under; x.fillRect(0, 42, 88, 22); } this.bi = { key, url: c.toDataURL() }; return this.bi.url; }
  /* What the design canvas shows on its painting screen. */
  sample() {
    const id = this.addPaint(), line = (c, r, m, ...pts) => ({ t: 'brush', c, r, s: 0.05, a: 1, m, p: pts.flatMap(([x, y, z, ny, nz], i) => [x, y, z, ny, nz, i ? 0 : 1]) }), S = [], wing = (z) => [[-1.75, 0.28, z, 1, 0], [-1.1, 0.33, z, 1, 0], [-0.6, 0.32, z, 1, 0], [-0.2, 0.26, z, 1, 0], [0.05, 0.2, z, 1, 0]];
    for (const [c, z] of [['#f4f4f0', 3.0], ['#26292b', 3.2], ['#f4f4f0', 3.4], ['#26292b', 3.6]]) S.push(line(c, 0.11, true, ...wing(z)));
    S.push(line('#d3222a', 0.17, true, [2.2, -0.2, 0.5, 0, 1], [3, -0.24, 0.5, 0, 1], [4, -0.4, 0.5, 0, 1], [4.8, -0.55, 0.5, 0, 1], [5.5, -0.62, 0.47, 0, 1], [6.1, -0.6, 0.34, 0, 1], [6.6, -0.58, 0.2, 0, 1])); S.push(line('#f4f4f0', 0.05, true, [2.2, -0.42, 0.5, 0, 1], [3, -0.46, 0.5, 0, 1], [4, -0.62, 0.5, 0, 1], [4.8, -0.77, 0.5, 0, 1], [5.5, -0.82, 0.47, 0, 1], [6.1, -0.78, 0.34, 0, 1]));
    this.setState((s) => ({ doc: { ...s.doc, paints: s.doc.paints.map((q) => (q.id === id ? { ...q, name: 'Red arrow', strokes: S } : q)) } }));
  }
  moveLayer(name, by) { const o = this.state.doc.order; this.edit({ order: this.shift(o, o.indexOf(name), by) }); }
  dropLayer(name) { const o = this.state.doc.order, from = this.lifted; this.lifted = null; if (!from || from === name || !o.includes(name)) return; const n = o.filter((q) => q !== from); n.splice(o.indexOf(name), 0, from); this.edit({ order: n }); }
  freeZone() { const used = this.state.doc.Insignias.flatMap((i) => i.places.map((p) => p.id)); return ['Wing tops', 'Tail', 'Nose', 'Intake', 'Rear fuselage', 'Under wings'].find((z) => !used.includes(z)) || 'Nose'; }
  /* A scheme sets the camouflage and the underside together. Everything else on the aircraft stays. */
  useScheme(q) { const d = this.state.doc; this.edit({ pattern: q.pattern, seeds: { ...d.seeds, [q.pattern]: this.seedOf(q.pattern) }, colors: { ...d.colors, [q.pattern]: [...q.colors] }, home: { ...d.home, [q.pattern]: q.colors }, under: q.under, size: q.size, area: 'Whole aircraft', hidden: { ...d.hidden, Camouflage: false }, opacity: { ...d.opacity, Camouflage: 100 }, belly: { ...d.belly, on: true, shape: 'Straight', height: 32, depth: 40, length: 100, soft: 0, cover: false, ...q.belly } }); }
  schemeIcon(q) {
    const kept = (this.schemeIcons ??= {}); if (kept[q.name]) return kept[q.name]; const c = document.createElement('canvas'), W = 144, H = 96; c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), f = patternFn(q.pattern, 7), cs = q.colors.map(rgb), u = rgb(q.under), line = edgeLine({ height: 32, depth: 40, length: 100, shape: 'Straight', ...q.belly }, makeNoise(mulberry(12)));
    for (let i = 0; i < W * H; i++) { const X = ((i % W) / W) * 9 - 4.5, Y = Math.floor(i / W) / W, edge = 0.5 - (line(X, 1) + 0.6) * 0.16, v = !q.belly.cover && Y > edge ? u : cs[f((X * 100) / q.size, 0.4, (Y * 900) / q.size + 0.4)]; im.data.set([v[0], v[1], v[2], 255], i * 4); }
    x.putImageData(im, 0, 0); return (kept[q.name] = c.toDataURL());
  }
  addImages(list) { if (!list.length) return; const d = this.state.doc, used = [...d.Insignias]; let first = null; const extra = []; for (const [name, src] of list) { const taken = [...used, ...extra].flatMap((i) => i.places.map((p) => p.id)), zone = ['Wing tops', 'Tail', 'Nose', 'Intake', 'Rear fuselage', 'Under wings'].find((z) => !taken.includes(z)) || 'Nose', it = this.newImage(name, src, [zone]); extra.push(it); first = first || it; } this.edit({ Insignias: [...extra, ...d.Insignias] }); this.setState((s) => ({ ins: first.id, arming: false, sel: { ...s.sel, Insignia: first.places[0].id } })); }
  async keepFiles(files, replace) {
    const ready = []; let bad = '';
    for (const f of files) try {
      const raw = await createImageBitmap(f), k = Math.min(1, 768 / Math.max(raw.width, raw.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(raw.width * k)); c.height = Math.max(1, Math.round(raw.height * k)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(raw, 0, 0, c.width, c.height);
      const id = 'img:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); this.images[id] = c; const plain = f.name.replace(/\.[^.]+$/, ''), name = /^[0-9a-f-]{20,}$/i.test(plain) ? 'Image ' + (this.state.doc.Insignias.length + ready.length + 1) : plain.slice(0, 40); ready.push([name, id]);
      if (window.ARTPLANE) c.toBlob((b) => window.ARTPLANE.put(id, b), 'image/png');
    } catch (e) { bad = f.name + ' is not an image this browser can read.'; }
    this.setState({ imageMsg: bad }); if (!ready.length) return; if (replace) this.editImage({ src: ready[0][1], name: ready[0][0] }); else this.addImages(ready);
  }
  preset(kind, zone) {
    const [axis, x, y, z, num, ins] = AIR.zones[zone];
    const n = kind === 'Numbers', move = !n && zone === 'Nose' ? AIR.shift.Nose : [0, 0], dx = move[0], dy = zone === 'Tail' ? (n ? AIR.shift.tailNumber : AIR.shift.tailImage) : move[1];
    return { id: zone, name: zone, axis, x: x + dx, y: y + dy, z, size: kind === 'Numbers' ? num : ins, rot: 0, both: true, mirror: false };
  }
  get mode() { return this.state.mode ?? this.props.startMode ?? '3D'; }
  get layer() { return this.state.layer ?? this.props.startLayer ?? 'Camouflage'; }
  edit(o, tag) {
    const now = Date.now();
    if (!tag || tag !== this.tag || now - this.at > 900) { this.past.push(this.state.doc); if (this.past.length > 60) this.past.shift(); }
    this.tag = tag; this.at = now; this.future = [];
    this.setState((s) => ({ doc: { ...s.doc, ...o } }));
  }
  step(from, to) { if (!from.length) return; to.push(this.state.doc); this.tag = null; const doc = from.pop(); this.setState({ doc }); }
  seed() { return 1 + Math.floor(Math.random() * 9998); }
  editMark(id, o, tag) { const k = this.layer; this.setMarks(k, this.marksOf(this.state.doc, k).map((m) => (m.id === id ? { ...m, ...o } : m)), tag); }
  componentDidMount() {
    if (window.ARTPLANE) this.restore().then(() => { const f = window.ARTPLANE.pending; window.ARTPLANE.pending = null; if (f) this.openProject(f); }); else this.setState((s) => ({ doc: { ...s.doc, name: 'Desert 07' } }));
    this.onKey = (e) => this.key(e); window.addEventListener('keydown', this.onKey);
    if (this.props.startLayer === 'Weathering') this.setState((s) => ({ doc: { ...s.doc, weather: { ...s.doc.weather, soot: 60, fading: 45, dirt: 40 } } }));
    if (this.props.startLayer === 'Paint') this.sample();
    this.alive = true; this.paint();
    const redo = () => { this.art = {}; if (this.alive) this.setState((s) => ({ tick: s.tick + 1 })); };
    if (document.fonts) document.fonts.ready.then(redo, () => {});
  }
  componentDidUpdate() { if (window.ARTPLANE && this.saved !== this.state.doc) { this.saved = this.state.doc; clearTimeout(this.saver); this.saver = setTimeout(() => window.ARTPLANE.put(this.slot('project'), this.state.doc), 400); } if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); }
  componentWillUnmount() { window.removeEventListener('keydown', this.onKey); this.alive = false; if (this.raf) cancelAnimationFrame(this.raf); }
  async restore() {
    try {
      const doc = await window.ARTPLANE.get(this.slot('project')), ln = await window.ARTPLANE.get(this.slot('lines'));
      if (ln) { this.lines = ln.data; this.lineName = ln.name; }
      if (doc && doc.Insignia) { doc.Insignias = [{ ...this.newImage('Roundel', 'sample:roundel', []), id: 'first', places: doc.Insignia }]; delete doc.Insignia; }
      if (doc) for (const i of doc.Insignias || []) if (i.src.startsWith('img:') && !this.images[i.src]) { const b = await window.ARTPLANE.get(i.src); if (b) { const m = await createImageBitmap(b), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').drawImage(m, 0, 0); this.images[i.src] = c; } }
      if (!doc) { this.setState((s) => ({ tick: s.tick + 1 })); return; } Object.assign(doc, this.upgrade(doc));
      this.setState((s) => ({ tick: s.tick + 1, ins: doc && doc.Insignias && doc.Insignias[0] ? doc.Insignias[0].id : s.ins, sel: { Numbers: doc && doc.Numbers && doc.Numbers[0] ? doc.Numbers[0].id : '', Insignia: doc && doc.Insignias && doc.Insignias[0] && doc.Insignias[0].places[0] ? doc.Insignias[0].places[0].id : '' }, doc: doc ? { ...s.doc, ...doc } : s.doc }));
    } catch (e) { console.warn('Nothing restored', e); }
  }
  key(e) {
    const t = e.target, typing = /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName), text = typing && /^(text|search|number)$/.test(t.type || ''), k = e.key.toLowerCase(), hit = (f) => { e.preventDefault(); f(); };
    if (e.ctrlKey || e.metaKey) {
      if (k === 'e') return hit(() => this.download()); if (k === 's') return hit(() => this.saveProject()); if (text || this.state.dialog) return;
      if (k === 'z' && !e.shiftKey) return hit(() => this.step(this.past, this.future)); if (k === 'y' || k === 'z') return hit(() => this.step(this.future, this.past)); return;
    }
    if (k === 'escape') { if (this.state.dialog === 'busy') return; this.setState({ arming: false, menu: false, dialog: '' }); return; }
    if (typing || e.altKey || this.state.dialog) return; const layer = this.layer, d = this.state.doc;
    if (k === 'r' && layer === 'Camouflage') return hit(() => this.edit({ seeds: { ...d.seeds, [d.pattern]: this.seed() } }));
    if (k === 'r' && layer === 'Weathering') return hit(() => this.edit({ weather: { ...d.weather, seed: this.seed() } }));
    if (this.coat) { const tool = { b: 'Brush', a: 'Airbrush', l: 'Line', e: 'Eraser', f: 'Fill', i: 'Pick color' }[k]; if (tool) return hit(() => this.setTool(tool)); if (e.key === '[' || e.key === ']') return hit(() => { this.setBrush({ size: Math.max(0, Math.min(100, this.state.brush.size + (e.key === '[' ? -5 : 5))) }); if (this.hover) this.later(this.hover.k); }); return; }
    if (layer !== 'Numbers' && layer !== 'Insignia') return; const m = this.marksOf(d, layer).find((q) => q.id === this.state.sel[layer]); if (!m) return;
    if (k === 'delete' || k === 'backspace') return hit(() => this.setMarks(layer, this.marksOf(d, layer).filter((q) => q !== m)));
    const go = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[k]; if (!go) return; const q = e.shiftKey ? 0.1 : 0.02;
    hit(() => this.editMark(m.id, m.axis === 'side' ? { x: m.x + go[0] * q, y: m.y + go[1] * q } : { x: m.x + go[1] * q, z: m.z + go[0] * q }, 'nudge'));
  }
  /* A project file is a ZIP with project.json and the images. The game's own _n file never goes in. */
  async saveProject() {
    this.setState({ menu: false, note: '' }); if (!window.ARTPLANE) return this.setState({ dialog: 'blocked' });
    try {
      const d = this.state.doc, files = [['project.json', new TextEncoder().encode(JSON.stringify({ artplane: 1, aircraft: this.air, doc: d }, null, 1))]], ids = [...new Set(d.Insignias.map((i) => i.src))].filter((q) => this.images[q]);
      for (const id of ids) { const b = await new Promise((ok) => this.images[id].toBlob(ok, 'image/png')); files.push(['images/' + id.slice(4) + '.png', new Uint8Array(await b.arrayBuffer())]); }
      const save = await window.ARTPLANE.saver(); if (!save) throw new Error('unavailable'); await save((this.skinName() || 'My_skin') + '.wingpainter.zip', await makeZip(files));
    } catch (e) { if (!e || e.code !== 'declined') { console.warn('Save project', e); this.setState({ note: 'The project could not be saved. Try again.' }); } }
  }
  async openProject(f) {
    this.setState({ menu: false, note: '' }); if (!f) return;
    try {
      if (f.size > 1e8) throw new Error('This file is too big to be a WingPainter project.');
      const z = await readZip(await f.arrayBuffer()), raw = z['project.json'] && JSON.parse(new TextDecoder().decode(z['project.json'])); if (!raw || !raw.artplane || !raw.doc) throw new Error('This is not a WingPainter project.');
      if (raw.aircraft !== this.air) throw new Error('This project is for the ' + ((AIRCRAFT[raw.aircraft] || {}).name || 'aircraft ' + String(raw.aircraft).slice(0, 20)) + '. Change aircraft first.');
      if (raw.artplane > 1) throw new Error('This project was made with a newer version of WingPainter.');
      for (const [n, data] of Object.entries(z)) { const id = /^images\/([a-z0-9]+)\.png$/.exec(n); if (!id) continue; const b = new Blob([data], { type: 'image/png' }), m = await createImageBitmap(b), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; c.getContext('2d').drawImage(m, 0, 0); this.images['img:' + id[1]] = c; if (window.ARTPLANE) window.ARTPLANE.put('img:' + id[1], b); }
      this.start(this.clean(this.upgrade(raw.doc)));
    } catch (e) { console.warn('Open project', e); this.setState({ note: /project/i.test(e.message) ? e.message : 'This file could not be opened.' }); }
  }
  /* Keeps only what this version understands, with every value inside its limits. */
  clean(q) {
    const f = this.fresh(), num = (v, a, b, or) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or), hex = (v, or) => (/^#[0-9a-f]{6}$/i.test(v) ? v : or), coat = (l, deep) => list2(l, 5000).map(o).map((q) => (q.t === 'group' && deep < 9 ? { t: 'group', a: num(q.a, 0, 1, 1), strokes: coat(q.strokes, deep + 1) } : q.t === 'fill' ? { t: 'fill', c: hex(q.c, '#000000'), area: one(q.area, Object.keys(AREAS), 'Whole aircraft'), a: num(q.a, 0, 1, 1) } : ['brush', 'air', 'erase'].includes(q.t) && Array.isArray(q.p) && q.p.length % 6 === 0 && q.p.length < 60000 && q.p.every((v) => Number.isFinite(v) && Math.abs(v) <= 10) ? { t: q.t, ...(q.t === 'erase' ? {} : { c: hex(q.c, '#000000') }), r: num(q.r, 0.005, 1, 0.1), s: num(q.s, 0, 1, 0), a: num(q.a, 0, 1, 1), m: !!q.m, ...(TIPS[q.b] ? { b: q.b, k: num(q.k, 0, 255, 0) } : {}), p: q.p } : null)).filter(Boolean), list2 = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []), one = (v, l, or) => (l.includes(v) ? v : or), str = (v, n, or) => (typeof v === 'string' ? v.slice(0, n) : or), o = (v) => (v && typeof v === 'object' ? v : {}), list = (v) => (Array.isArray(v) ? v.slice(0, 60) : []);
    const spot = (m, i) => ({ id: str(m.id, 40, 'Free ' + (i + 1)), name: str(m.name, 40, 'Free ' + (i + 1)), axis: one(m.axis, ['side', 'top', 'bottom'], 'side'), x: num(m.x, -10, 10, 0), y: num(m.y, -10, 10, 0), z: num(m.z, -10, 10, 0), size: num(m.size, 0.2, 5, 1), rot: num(m.rot, -180, 180, 0), both: m.both !== false, mirror: !!m.mirror }), names = Object.keys(PATTERNS), paints = list(q.paints).slice(0, 8).map(o).map((c, i) => ({ id: 'p' + i + (/^p[a-z0-9]+$/.test(c.id) ? c.id.slice(1) : 'x'), was: c.id, name: str(c.name, 40, 'Paint ' + (i + 1)), strokes: coat(c.strokes, 0) })), renamed = (n) => (paints.find((c) => c.was === n) || { id: n }).id, layersNow = [...f.order, ...paints.map((c) => c.id)], order = list(q.order).map(renamed).filter((n, i, l) => layersNow.includes(n) && l.indexOf(n) === i);
    return { name: str(q.name, 40, ''), pattern: one(q.pattern, names, f.pattern), under: hex(q.under, f.under), size: num(q.size, 40, 250, 100), area: one(q.area, Object.keys(AREAS), f.area), paint: hex(q.paint, f.paint), text: str(q.text, 6, f.text), face: one(q.face, Object.keys(FONTS), f.face), outline: num(q.outline, 0, 100, 0), ink: hex(q.ink, f.ink), edge: hex(q.edge, f.edge),
      belly: { on: o(q.belly).on !== false, cover: !!o(q.belly).cover, shape: one(o(q.belly).shape, EDGES, 'Straight'), ...Object.fromEntries([['height', 0, 100], ['depth', 0, 100], ['length', 30, 300], ['soft', 0, 100], ['seed', 0, 99999]].map(([k, a, b]) => [k, num(o(q.belly)[k], a, b, f.belly[k])])) },
      weather: Object.fromEntries([['lines', 150], ['soot', 100], ['fading', 100], ['dirt', 100], ['seed', 99999]].map(([k, b]) => [k, num(o(q.weather)[k], 0, b, f.weather[k])])),
      seeds: Object.fromEntries(names.filter((n) => Number.isFinite(o(q.seeds)[n])).map((n) => [n, num(q.seeds[n], 0, 99999, 1)])), colors: Object.fromEntries(names.filter((n) => Array.isArray(o(q.colors)[n])).map((n) => [n, PATTERNS[n].colors.map((c, i) => hex(q.colors[n][i], c))])),
      paints: paints.map(({ was, ...c }) => c), order: [...paints.filter((c) => !order.includes(c.id)).map((c) => c.id), ...order, ...f.order.filter((n) => !order.includes(n))], hidden: Object.fromEntries([...f.order.map((n) => [n, n]), ...paints.map((c) => [c.id, c.was])].map(([n, w]) => [n, !!o(q.hidden)[w]])), opacity: Object.fromEntries([...Object.keys(f.opacity).map((n) => [n, n]), ...paints.map((c) => [c.id, c.was])].map(([n, w]) => [n, num(o(q.opacity)[w], 0, 100, 100)])), keepCamo: !!q.keepCamo, variants: list(q.variants).filter((v) => AIR.variants.some((k) => k.id === v)), Numbers: list(q.Numbers).map((m, i) => spot(o(m), i)),
      Insignias: list(q.Insignias).map(o).map((i, n) => ({ id: 'o' + Date.now().toString(36) + n, name: str(i.name, 40, 'Image ' + (n + 1)), ...(i.src === 'text' ? { text: str(i.text, 160, 'Text'), font: one(i.font, Object.keys(FONTS), 'Condensed'), ink: hex(i.ink, '#f4f4f0'), edge: hex(i.edge, '#1e2224'), outline: num(i.outline, 0, 100, 0) } : {}), src: i.src === 'text' || /^sample:(roundel|star|chevron|hazard)$/.test(i.src) || this.images[i.src] ? i.src : 'sample:roundel', shape: one(i.shape, ['Original', 'Square', 'Circle'], 'Original'), soft: num(i.soft, 0, 100, 0), border: num(i.border, 0, 30, 0), borderColor: hex(i.borderColor, '#f4f4f0'), flip: !!i.flip, opacity: num(i.opacity, 0, 100, 100), hidden: !!i.hidden, places: list(i.places).map((m, k) => spot(o(m), k)) })) };
  }
  /* Swaps the whole project. It is one step in the history, so Undo brings the last one back. */
  start(doc) { const i = doc.Insignias[0]; this.edit(doc); this.setState({ menu: false, note: '', arming: false, zoom: {}, ins: i ? i.id : '', sel: { Numbers: doc.Numbers[0] ? doc.Numbers[0].id : '', Insignia: i && i.places[0] ? i.places[0].id : '' } }); }
  canvasRef(k) { return (this.refs[k] ??= (el) => { this.els[k] = el; }); }
  mapUrl(k, id) { return window.ARTPLANE ? window.ARTPLANE.map(AIR.maps + k) : '/_blob/' + id; }
  world() {
    const seed = this.state.doc.weather.seed; if (this.lines && !this.lines.joints && !this.sheet) { if (this.maps.texture) this.lines.joints = findJoints(this.maps.texture, this.lines); else if (this.maps.texture === undefined) { this.maps.texture = null; this.load('texture'); } }
    const joints = (this.lines && this.lines.joints) || null; if (!this.wd || this.wd.seed !== seed || this.wj !== joints) { this.wd = makeWeather(seed, joints); this.wj = joints; } return this.wd;
  }
  async load(k) {
    const id = '';
    const sheet = this.sheet;
    try {
      const b = await createImageBitmap(await (await fetch(this.mapUrl(k === 'texture' && sheet ? 'texture-' + (sheet + 1) : k, id))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0);
      if (k === 'texture' && sheet !== this.sheet) return; this.maps[k] = decodeMap(x.getImageData(0, 0, b.width, b.height).data, b.width, b.height / (k === 'texture' ? 3 : 4), k === 'texture' ? 3 : 4, AIR.step[k] || AIR.step.view);
      if (this.alive) this.setState((s) => ({ tick: s.tick + 1 }));
    } catch (e) { console.warn('Map not loaded', k, e); }
  }
  drawSample(x, name) {
    const poly = (f, p) => { x.fillStyle = f; x.beginPath(); p.forEach((q) => x.lineTo(...q)); x.closePath(); x.fill(); }, disc = (r, f) => { x.fillStyle = f; x.beginPath(); x.arc(200, 200, r, 0, 7); x.fill(); };
    if (name === 'star') { const p = (R, r) => Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r : R; return [200 + Math.cos(a) * q, 214 + Math.sin(a) * q]; }); poly('#f4f4f0', p(200, 80)); poly('#b3242b', p(168, 67)); }
    else if (name === 'chevron') for (const y of [40, 150, 260]) poly('#f5c400', [[200, y - 30], [360, y + 70], [360, y + 130], [200, y + 30], [40, y + 130], [40, y + 70]]);
    else if (name === 'hazard') { x.save(); x.beginPath(); x.rect(0, 130, 400, 140); x.clip(); x.fillStyle = '#f5c400'; x.fillRect(0, 130, 400, 140); for (let i = -2; i < 7; i++) poly('#26292b', [[i * 80, 270], [i * 80 + 40, 270], [i * 80 + 140, 130], [i * 80 + 100, 130]]); x.restore(); }
    else { disc(195, '#c6cbca'); disc(164, '#566167'); poly('#c6cbca', [[200, 80], [300, 290], [200, 240], [100, 290]]); }
  }
  imageArt(i) {
    const text = i.src === 'text', key = text ? ['text', i.text, i.font, i.ink, i.edge, i.outline, this.wantFont(i.font, i.text)].join('|') : [i.src, i.shape, i.soft, i.border, i.borderColor, i.flip, !!this.images[i.src]].join('|'), had = (this.arts ??= {})[i.id]; if (had && had.key === key) return had;
    if (text) { const { c } = letterArt(i.text, i.font, i.ink, i.edge, i.outline), t = document.createElement('canvas'), f = 66 / Math.max(c.width, c.height); t.width = t.height = 72; const y = t.getContext('2d'); y.fillStyle = rgb(i.ink).reduce((a, v, n) => a + v * [0.3, 0.59, 0.11][n], 0) > 120 ? '#5a6367' : '#cdd2d3'; y.fillRect(0, 0, 72, 72); y.drawImage(c, 36 - (c.width * f) / 2, 36 - (c.height * f) / 2, c.width * f, c.height * f); return (this.arts[i.id] = { key, url: t.toDataURL(), ...makeArt(c, Math.max(c.width, c.height)) }); }
    let src = this.images[i.src]; if (!src) { src = document.createElement('canvas'); src.width = src.height = 400; const x = src.getContext('2d'); if (i.src.startsWith('sample:')) this.drawSample(x, i.src.slice(7)); else { x.fillStyle = '#c9d6e4'; x.fillRect(0, 0, 400, 400); } }
    const crop = i.shape !== 'Original', side = Math.min(src.width, src.height), c = document.createElement('canvas'), W = (c.width = crop ? side : src.width), H = (c.height = crop ? side : src.height), x = c.getContext('2d', { willReadFrequently: true });
    if (i.flip) { x.translate(W, 0); x.scale(-1, 1); } x.drawImage(src, (W - src.width) / 2, (H - src.height) / 2); x.setTransform(1, 0, 0, 1, 0, 0);
    if (crop || i.soft) {
      const im = x.getImageData(0, 0, W, H), d = im.data, half = Math.min(W, H) / 2, fe = Math.max(1.5, (i.soft / 100) * half), bw = crop ? (i.border / 100) * half : 0, bc = rgb(i.borderColor);
      for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { const e = (y * W + q) * 4, u = q + 0.5, v = y + 0.5, dist = i.shape === 'Circle' ? half - Math.hypot(u - W / 2, v - H / 2) : Math.min(u, v, W - u, H - v); if (dist < bw) { d[e] = bc[0]; d[e + 1] = bc[1]; d[e + 2] = bc[2]; d[e + 3] = 255; } const t = Math.max(0, Math.min(1, dist / fe)); d[e + 3] *= t * t * (3 - 2 * t); }
      x.putImageData(im, 0, 0);
    }
    const t = document.createElement('canvas'); t.width = 72; t.height = 72; const f = 72 / Math.max(W, H); t.getContext('2d').drawImage(c, 36 - (W * f) / 2, 36 - (H * f) / 2, W * f, H * f);
    return (this.arts[i.id] = { key, url: t.toDataURL(), ...makeArt(c, Math.max(W, H)) });
  }
  /* Fonts load when they are first used, letter set by letter set; the mark is drawn again once its font is here. */
  wantFont(face, text) {
    if (!document.fonts) return ''; const f = fontAt(face, '40px'), key = f + '|' + [...new Set(text)].sort().join(''), had = (this.fontsAsked ??= {}); if (had[key]) return had[key]; had[key] = 'wait';
    document.fonts.load(f, text || '0').then(() => { had[key] = 'here'; if (this.alive) this.setState((s) => ({ tick: s.tick + 1 })); }, () => { had[key] = 'none'; }); return 'wait';
  }
  addText() { const it = { ...this.newImage('Text', 'text', [this.freeZone()]), text: 'TEXT', font: 'Condensed', ink: '#f4f4f0', edge: '#1e2224', outline: 0 }; this.edit({ Insignias: [it, ...this.state.doc.Insignias] }); this.setState((s) => ({ layer: 'Insignia', ins: it.id, adding: false, arming: false, sel: { ...s.sel, Insignia: it.places[0].id } })); setTimeout(() => { const el = this.els.words; if (el) { el.focus(); el.select(); } }, 60); }
  tipIcon(name) {
    const kept = (this.tipIcons ??= {}); if (kept[name]) return kept[name]; const c = document.createElement('canvas'), W = 116, H = 64; c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), q = { t: 'brush', r: 0.13, s: 0.06, b: name === 'Round' ? '' : name, k: 7 }, seg = [0.14, 0, 0.18, 0.43, 0, 0.13, 1, 0];
    for (let i = 0; i < W * H; i++) { const a = ((i % W) / W) * 0.57, b = (Math.floor(i / W) / W) * 0.57, d = segDistance(seg, 0, a, 0, b), v = d < q.r ? cover(q, 0.005, d, a, 0, b, across, b) : 0; im.data.set([221, 225, 224, 255 * v], i * 4); }
    x.putImageData(im, 0, 0); return (kept[name] = c.toDataURL());
  }
  artFor(kind) {
    if (kind === 'Insignia') return this.image ? this.imageArt(this.image) : null;
    const d = this.state.doc, key = [d.text, d.face, d.ink, d.edge, d.outline, this.wantFont(d.face, d.text)].join('|'); if (this.art.Numbers && this.art.Numbers.key === key) return this.art.Numbers;
    const { c, cap } = letterArt(d.text, d.face, d.ink, d.edge, d.outline);
    return (this.art.Numbers = { key, ...makeArt(c, cap) });
  }
  /* The stack to paint, from the bottom layer up. */
  ops(show, k) {
    const d = this.state.doc, out = [];
    for (const name of [...d.order].reverse()) {
      if (d.hidden[name]) continue; if (name === 'Weathering') { out.push('weather'); continue; }
      if (name === 'Camouflage') { const op = d.opacity.Camouflage / 100, options = { belly: d.belly, pattern: d.pattern, seed: this.seedOf(d.pattern), size: d.size / 100, area: d.area }; out.push(k ? { camo: this.layers[k].v, opacity: op } : { options, opacity: op }); continue; }
      const coat = d.paints.find((q) => q.id === name); if (coat) { const L = this.live; if (k) out.push({ paint: this.coatOn(this.maps[k], coat), opacity: (d.opacity[name] ?? 100) / 100, live: L && L.id === name ? L.on[k] : null }); else if (coat.strokes.length) out.push({ strokes: coat.strokes, opacity: (d.opacity[name] ?? 100) / 100 }); continue; }
      const hot = (id) => show && this.layer === name && this.state.sel[name] === id;
      if (name === 'Numbers') { const art = this.artFor('Numbers'); out.push(d.Numbers.map((q) => ({ ...q, art, opacity: d.opacity.Numbers / 100, hot: hot(q.id) }))); }
      else out.push([...d.Insignias].reverse().filter((i) => !i.hidden).flatMap((i) => { const art = this.imageArt(i), mine = this.image && this.image.id === i.id; return i.places.map((q) => ({ ...q, art, opacity: (i.opacity / 100) * (d.opacity.Insignia / 100), hot: mine && hot(q.id) })); }));
    }
    return out;
  }
  colorsOf(p) { return this.state.doc.colors[p] || PATTERNS[p].colors; }
  seedOf(p) { return this.state.doc.seeds[p] ?? 100 + Object.keys(PATTERNS).indexOf(p) * 37; }
  keys() { return { '3D': ['hero'], Views: ['left', 'right', 'top', 'bottom'], Texture: ['texture'] }[this.mode]; }
  recipe(k) {
    const d = this.state.doc, m = this.maps[k], camoOn = !d.hidden.Camouflage, belly = Object.values(d.belly).join('|'), lk = [d.pattern, this.seedOf(d.pattern), d.size, d.area, belly].join('|');
    if (camoOn && (!this.layers[k] || this.layers[k].lk !== lk)) this.layers[k] = { lk, v: camoLayer(m, { belly: d.belly, pattern: d.pattern, seed: this.seedOf(d.pattern), size: d.size / 100, area: d.area }) };
    if (!m.under || m.under.key !== belly) m.under = { key: belly, v: baseLayer(m, d.belly) };
    const wt = d.weather, on = !d.hidden.Weathering && (wt.soot || wt.fading || wt.dirt || (this.lines && wt.lines)), world = on ? this.world() : null; if (on && (!m.weather || m.weather.seed !== world)) m.weather = weatherLayer(m, world);
    return { belly: m.under.v, camo: this.colorsOf(d.pattern), under: d.under, base: d.paint, ops: this.ops(true, k), weather: on ? m.weather : null, lines: k === 'texture' && this.sheet ? null : this.lines, amounts: { lines: wt.lines / 100, soot: wt.soot / 100, fading: wt.fading / 100, dirt: wt.dirt / 100 } };
  }
  /* Which texture the Texture view shows, for aircraft that have more than one. */
  sheet = 0;
  showSheet(n) { if (n === this.sheet) return; this.sheet = n; delete this.maps.texture; delete this.layers.texture; this.setState((s) => ({ tick: s.tick + 1, zoom: { ...s.zoom, texture: undefined } })); }
  paint() {
    const d = this.state.doc, layer = this.layer;
    for (const k of this.keys()) {
      const el = this.els[k], m = this.maps[k];
      if (!m) { if (m === undefined) { this.maps[k] = null; this.load(k); } continue; }
      if (!el) continue;
      const x = el.getContext('2d'), im = m.im || (m.im = x.createImageData(m.W, m.H)); if (this.live && this.live.on[k]) this.live.on[k].dirty = [];
      paintMap(m, this.recipe(k), im.data);
      x.putImageData(im, 0, 0);
    }
  }
  swatch(p) {
    const cols = this.colorsOf(p), key = p + this.seedOf(p) + cols.join('');
    if (this.swatches[p] && this.swatches[p].key === key) return this.swatches[p].url;
    const c = document.createElement('canvas'), W = 144, H = 96; c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), f = patternFn(p, this.seedOf(p)), q = cols.map(rgb), wide = ['Speckle', 'Digital', 'Hexagon', 'Mottle'].includes(p) ? 4.2 : 8;
    for (let i = 0; i < W * H; i++) { const v = q[f(((i % W) / W) * wide - wide / 2, 0.4, (Math.floor(i / W) / W) * wide + 0.4)]; im.data.set([v[0], v[1], v[2], 255], i * 4); }
    x.putImageData(im, 0, 0); const url = c.toDataURL(); this.swatches[p] = { key, url }; return url;
  }
  zoomOf(k) { return (this.state.zoom && this.state.zoom[k]) || { s: 1, x: 0, y: 0 }; }
  wheel(k, e) {
    const z = this.zoomOf(k), s = Math.max(1, Math.min(8, z.s * Math.exp(-e.deltaY * 0.0016))), r = e.currentTarget.getBoundingClientRect(), px = (e.clientX - r.left) / z.s, py = (e.clientY - r.top) / z.s;
    const n = s === 1 ? { s: 1, x: 0, y: 0 } : { s, x: z.x + px * (z.s - s), y: z.y + py * (z.s - s) }; this.setState((q) => ({ zoom: { ...q.zoom, [k]: n } }));
  }
  hit(k, e) { return this.maps[k] ? this.tap(this.maps[k], ...this.spot(k, e)) : null; }
  /* Tablets: one finger paints or drags, two fingers zoom and move the view. Once a pen is used, fingers only move the view. */
  pinch(k) { const [a, b] = [...this.fingers.values()], z = this.zoomOf(k), q = this.els[k].getBoundingClientRect(), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; this.live = null; this.drag = null; this.hover = null; this.two = { k, far: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: z.s, ox: q.left - z.x, oy: q.top - z.y, px: (x - q.left) / z.s, py: (y - q.top) / z.s }; this.setState((s) => ({ tick: s.tick + 1 })); }
  spread() { const t = this.two, [a, b] = [...this.fingers.values()], s = Math.max(1, Math.min(8, (t.s * Math.hypot(a.x - b.x, a.y - b.y)) / t.far)), n = s === 1 ? { s: 1, x: 0, y: 0 } : { s, x: (a.x + b.x) / 2 - t.ox - t.px * s, y: (a.y + b.y) / 2 - t.oy - t.py * s }; this.setState((q) => ({ zoom: { ...q.zoom, [t.k]: n } })); }
  lift(k, e) { if (this.fingers) this.fingers.delete(e.pointerId); if (this.two) { if (!this.fingers.size) this.two = null; return; } this.drag = null; if (this.live) this.endStroke(); if (e.pointerType === 'touch') this.leave(k); }
  down(k, e) {
    if (e.pointerType === 'pen') this.pen = true;
    if (e.pointerType === 'touch') { const f = (this.fingers ??= new Map()); f.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (f.size === 2) return this.pinch(k); if (f.size > 2 || this.two) return; }
    if (this.coat && e.button === 0 && this.maps[k] && !(this.pen && e.pointerType === 'touch')) {
      const h = this.hit(k, e), t = this.state.brush.tool; if (t === 'Pick color' || t === 'Fill') { if (h) return t === 'Fill' ? this.fill() : this.pickColor(k, h); } else if (!this.state.doc.hidden[this.coat.id]) { e.currentTarget.setPointerCapture(e.pointerId); return this.startStroke(k, e, h); }
    }
    const kind = this.layer, z = this.zoomOf(k), pan = () => { this.drag = { k, pan: true, x: z.x - e.clientX, y: z.y - e.clientY, s: z.s }; e.currentTarget.setPointerCapture(e.pointerId); };
    if (e.button === 2 || (this.pen && e.pointerType === 'touch') || (kind !== 'Numbers' && kind !== 'Insignia')) return pan();
    const h = this.hit(k, e); if (!h) return this.state.arming ? undefined : pan(); const list = this.marksOf(this.state.doc, kind); if (this.state.arming && kind === 'Insignia' && !this.image) return;
    if (this.state.arming) {
      const n = 1 + Math.max(0, ...list.map((m) => +(/^Free (\d+)$/.exec(m.name) || [0, 0])[1])), id = 'Free ' + n;
      const axis = h.ny > 0.6 ? 'top' : h.ny < -0.6 ? 'bottom' : 'side', z = axis === 'side' && h.z * h.nz < 0 ? 0 : h.z;
      this.setMarks(kind, [...list, { id, name: id, axis, x: h.x, y: h.y, z, size: kind === 'Numbers' ? 0.6 : 0.8, rot: 0, both: true, mirror: false }]);
      this.setState((s) => ({ arming: false, sel: { ...s.sel, [kind]: id } })); return;
    }
    let m = null, owner = null; const inside = (l, art) => [...l].reverse().find((q) => decalAt(q, art, h.x, h.y, h.z, h.ny, h.nz));
    if (kind === 'Numbers') m = inside(list, this.artFor(kind)); else for (const i of this.state.doc.Insignias) if (!i.hidden && (m = inside(i.places, this.imageArt(i)))) { owner = i.id; break; }
    if (!m) return pan();
    const s = m.axis !== 'side' ? Math.sign(h.z) * (Math.sign(m.z) || 1) : 1;
    this.drag = { id: m.id, k, s, x: m.x - h.x, y: m.y - h.y, z: m.z - s * h.z, axis: m.axis, tag: 'drag' + Date.now() }; e.currentTarget.setPointerCapture(e.pointerId);
    this.setState((st) => ({ ins: owner || st.ins, sel: { ...st.sel, [kind]: m.id } }));
  }
  move(k, e) {
    if (e.pointerType === 'touch' && this.fingers && this.fingers.has(e.pointerId)) { this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.two) { if (this.fingers.size === 2) this.spread(); return; } }
    if (this.coat && this.maps[k] && !this.drag) { const h = this.hit(k, e); if (h) h.k = k; this.hover = h; if (this.live && this.live.k === k) this.moveStroke(k, e); this.later(k); return; }
    const g = this.drag; if (!g || g.k !== k) return; if (g.pan) { const x = g.x + e.clientX, y = g.y + e.clientY; this.setState((q) => ({ zoom: { ...q.zoom, [k]: { s: g.s, x, y } } })); return; } const h = this.hit(k, e); if (!h) return;
    if (g.axis === 'side') { if (Math.abs(h.nz) < 0.25) return; this.editMark(g.id, { x: h.x + g.x, y: h.y + g.y, z: Math.abs(h.z) < 0.3 ? 0 : h.z }, g.tag); }
    else if (g.axis === 'top' ? h.ny > 0.45 : h.ny < -0.45) this.editMark(g.id, { x: h.x + g.x, y: h.y, z: g.s * h.z + g.z }, g.tag);
  }
  async readLines(f) {
    if (!f) return; this.setState({ lineMsg: 'Reading ' + f.name + '…', lineBad: false });
    try { const b = await f.arrayBuffer(); await new Promise((ok) => setTimeout(ok, 30)); this.lines = linesFromTga(b); this.lineName = f.name; this.setState((s) => ({ lineMsg: '', tick: s.tick + 1 })); }
    catch (e) { this.setState({ lineMsg: e.message, lineBad: true }); return; }
    if (window.ARTPLANE) window.ARTPLANE.put(this.slot('lines'), { name: f.name, data: { lines: this.lines.lines, grime: this.lines.grime, size: this.lines.size, full: this.lines.full, fullGrime: this.lines.fullGrime } });
  }
  /* The folder name is what the game lists, so it keeps the skin's name in plain letters. Empty if there is nothing usable. */
  skinName() { const n = (this.state.doc.name || '').normalize('NFD').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/ +/g, '_').slice(0, 40); return /^(con|nul|prn|aux|com\d|lpt\d)$/i.test(n) ? n + '_skin' : /[A-Za-z0-9]/.test(n) ? n : ''; }
  edgeIcon(shape) { const f = edgeLine({ shape, height: 32, depth: 55, length: 100 }, makeNoise(mulberry(12))), base = -0.616; let p = 'M0 40'; for (let i = 0; i <= 72; i++) { const x = shape === 'Curved' ? (i / 72) * 12.5 - 5.5 : (i / 72) * 4.2 - 2.1, y = 21 - (f(x, 1) - base) * (shape === 'Curved' ? 22 : 34) + (shape === 'Curved' ? 8 : 0); p += 'L' + i + ' ' + y.toFixed(1); } return p + 'L72 40z'; }
  get variants() { const pick = this.state.doc.variants || [], l = AIR.variants.filter((v) => pick.includes(v.id)); return l.length ? l : [AIR.variants[0]]; }
  folders() { const n = this.skinName(), l = this.variants; return l.map((v) => (l.length > 1 ? n + '_' + v.name.replace(/\//g, '').replace(/ /g, '_') : n)); }
  async download(sure) {
    if (this.busy) return; if (!this.skinName() || (AIR.variants.length > 1 && sure !== true)) { this.setState({ dialog: 'name', menu: false }); setTimeout(() => this.els.nameBox && this.els.nameBox.focus(), 50); return; } this.setState({ dialog: 'busy', progress: 0, menu: false });
    if (!window.ARTPLANE) { this.setState({ dialog: 'blocked' }); return; }
    this.busy = true; const name = this.skinName(), all = this.variants, folders = this.folders(), files = [], d = this.state.doc, wt = d.weather;
    try {
      const save = await window.ARTPLANE.saver(); if (!save) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
      const weather = !d.hidden.Weathering && (wt.soot || wt.fading || wt.dirt || (this.lines && wt.lines));
      if (weather && this.lines && !this.lines.joints) { this.showSheet(0); if (!this.maps.texture) await this.load('texture'); }
      /* Variants that share a map get the same picture, so it is painted once. */
      const done = {}, maps = [...new Set(all.flatMap((v) => texturesOf(v).map((t) => t.map)))], first = new Set(all.map((v) => texturesOf(v)[0].map));
      for (const [n, map] of maps.entries()) {
        const sheet = await createImageBitmap(await (await fetch(window.ARTPLANE.map(map))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        done[map] = await paintSheet(sheet, { bellyOptions: d.belly, camo: this.colorsOf(d.pattern), base: d.paint, under: d.under, ops: this.ops(false), world: weather ? this.world() : null, lines: first.has(map) ? this.lines : null, amounts: { lines: wt.lines / 100, soot: wt.soot / 100, fading: wt.fading / 100, dirt: wt.dirt / 100 } }, (q) => this.setState({ progress: (n + q) / maps.length }));
      }
      for (const [n, v] of all.entries()) files.push([folders[n] + '/' + v.file + '.blk', new TextEncoder().encode(skinBlk(v))], ...texturesOf(v).map((t, q) => [folders[n] + '/' + textureFile(v, q), done[t.map]]));
      const zip = await makeZip(files);
      this.setState({ dialog: 'done' }); await save(name + '.zip', zip);
    } catch (e) { console.warn('Download', e); this.setState({ dialog: e && e.code === 'declined' ? 'declined' : 'failed' }); }
    this.busy = false;
  }
  weatherSwatch() {
    if (this.wsw) return this.wsw; const c = document.createElement('canvas'); c.width = 88; c.height = 64; const x = c.getContext('2d'), n = makeNoise(mulberry(4)), im = x.createImageData(88, 64);
    for (let i = 0; i < 88 * 64; i++) { const u = i % 88, v = Math.floor(i / 88), a = Math.max(0, Math.min(1, u / 88 * 1.2 - 0.35 + 0.8 * n(u * 0.03, v * 0.22, 0.5))), l = (u === 30 || u === 31 || v === 40 || v === 41) ? 0.55 : 1; im.data.set([(168 - 140 * a) * l, (172 - 145 * a) * l, (170 - 143 * a) * l, 255], i * 4); }
    x.putImageData(im, 0, 0); return (this.wsw = c.toDataURL());
  }
  renderVals() {
    const s = this.state, d = s.doc, set = (o) => this.setState(o), none = 'M0 0', mode = this.mode, layer = this.layer;
    const dialog = s.dialog ?? (this.props.startDialog ? 'done' : '');
    const edge = (on) => (on ? '2px solid var(--accent)' : '1px solid var(--line2)'), weight = (on) => (on ? 600 : 400);
    const cols = this.colorsOf(d.pattern), isMark = layer === 'Numbers' || layer === 'Insignia', marks = isMark ? this.marksOf(d, layer) : [], image = this.image, mark = marks.find((m) => m.id === s.sel[layer]);
    const paints = [['Sand', '#b09e78'], ['Olive', '#5c6e4e'], ['Earth', '#4a4236'], ['Light blue', '#96b2be'], ['Grey', '#8b9294'], ['Dark grey', '#565d60'], ['White', '#f4f4f0'], ['Black', '#26292b']].map(([name, hex]) => ({ name, hex, on: d.paint === hex, edge: edge(d.paint === hex), pick: () => this.edit({ paint: hex }) }));
    const places = (l) => (l.length === 0 ? 'Not placed' : l.length === 1 ? l[0].name : l.length + ' places');
    const wt = d.weather, wNames = [['lines', 'lines'], ['soot', 'soot'], ['fading', 'fading'], ['dirt', 'dirt']].filter(([k]) => wt[k] && (k !== 'lines' || this.lines)).map((q) => q[1]), wNote = wNames.join(', ');
    const setW = (k) => (e) => this.edit({ weather: { ...d.weather, [k]: +e.target.value } }, 'w' + k);
    const wear = [['soot', 'Soot', 'Behind the engines and the gun'], ['fading', 'Fading', 'Sun-bleached paint, stronger on top'], ['dirt', 'Dirt', this.lines ? 'Streaks, and grime in the joints' : 'Streaks along the airflow']].map(([id, name, tip]) => ({ id: 'wear-' + id, name, tip, value: wt[id], label: wt[id] + '%', change: setW(id) }));
    const label = (i) => (i.src === 'text' ? i.text.trim().split('\n')[0] || 'Text' : i.name);
    const byName = Object.fromEntries([
      ...d.paints.map((q) => ({ name: q.id, title: q.name, note: q.strokes.length ? 'Free painting' : 'Empty', isCamo: true, src: this.coatIcon(q) })),
      { name: 'Weathering', note: wNote ? wNote[0].toUpperCase() + wNote.slice(1) : 'Off', isCamo: true, src: this.weatherSwatch() },
      { name: 'Insignia', title: 'Images, text', note: d.Insignias.length === 1 ? label(d.Insignias[0]) : d.Insignias.length ? d.Insignias.length + ' items' : 'Empty', isCamo: d.Insignias.length > 0, src: d.Insignias.length ? this.imageArt(d.Insignias[0]).url : '', fill: 'var(--btn)', r1: 0, star: none, text: '' },
      { name: 'Numbers', note: d.text + ', ' + places(d.Numbers).toLowerCase(), fill: 'var(--btn)', r1: 0, star: none, text: d.text.slice(0, 3) },
      { name: 'Camouflage', note: d.pattern, isCamo: true, src: this.swatch(d.pattern) },
      { name: 'Base', note: (paints.find((p) => p.on) || { name: d.paint }).name, isCamo: true, src: this.baseIcon() }
    ].map((l) => [l.name, l]));
    const layers = [...d.order, 'Base'].map((name) => {
      const l = byName[name], at = d.order.indexOf(name), free = at >= 0;
      const on = l.name === layer, off = !!d.hidden[l.name], canHide = l.name !== 'Base';
      return { title: name, ...l, on, free, canSort: free && on, first: at === 0, last: at === d.order.length - 1, up: () => this.moveLayer(name, -1), downOne: () => this.moveLayer(name, 1), lift: () => { this.lifted = free ? name : null; }, over: (e) => { if (free && this.lifted) e.preventDefault(); }, land: (e) => { e.preventDefault(); this.dropLayer(name); }, fit: name === 'Insignia' ? 'contain' : 'cover', canHide, isDrawn: !l.isCamo, bg: on ? 'var(--rowsel)' : 'transparent', dim: off ? 0.35 : 1, slash: off ? 'M3 17L17 3' : none, eyeLabel: (off ? 'Show ' : 'Hide ') + (l.title || l.name),
        pick: () => set({ layer: l.name, arming: false }), toggle: () => this.edit({ hidden: { ...d.hidden, [l.name]: !off } }) };
    });
    const modes = ['3D', 'Views', 'Texture'].map((name) => ({ name, on: name === mode, bg: name === mode ? 'var(--sel)' : 'var(--btn)', ink: name === mode ? 'var(--selink)' : 'var(--ink)', pick: () => set({ mode: name }) }));
    const patterns = Object.keys(PATTERNS).map((name) => { const on = d.pattern === name; return { name, src: this.swatch(name), on, edge: edge(on), weight: weight(on), tip: name === 'Solid' ? 'One color' : 'Click again for another one', pick: () => this.edit({ pattern: name, seeds: { ...d.seeds, [name]: this.seed() } }) }; });
    const colors = [...cols.map((hex, i) => ({ id: 'color-' + i, name: cols.length === 1 ? 'Color' : 'Color ' + (i + 1), hex, change: (e) => this.edit({ colors: { ...d.colors, [d.pattern]: cols.map((c, j) => (j === i ? e.target.value : c)) } }, 'color' + i) }))];
    const by = d.belly, setBy = (k) => (e) => this.edit({ belly: { ...by, [k]: +e.target.value } }, 'by' + k), plainColors = cols.join() === ((d.home && d.home[d.pattern]) || PATTERNS[d.pattern].colors).join(), coat = this.coat, br = s.brush, over = coat && d.order.indexOf('Camouflage') < d.order.indexOf(coat.id), plainBelly = d.under === this.plain.under && Object.keys(this.plain.belly).every((k) => ['on', 'seed', 'cover'].includes(k) || by[k] === this.plain.belly[k]), folder = this.skinName(), names = folder ? this.folders() : [], custom = !paints.some((p) => p.on);
    const writing = layer === 'Insignia' && image && image.src === 'text', face = writing ? image.font : d.face, line = writing ? image.outline : d.outline, inkNow = writing ? image.ink : d.ink, edgeNow = writing ? image.edge : d.edge, setLetters = (o, tag) => (writing ? this.editImage({ ...o, ...(o.face ? { font: o.face, face: undefined } : {}) }, tag) : this.edit(o, tag));
    const shown = ((writing ? image.text.trim().split('\n')[0] : d.text) || '07').slice(0, 3), faces = Object.keys(FONTS).map((name) => ({ name, font: fontAt(name, name === 'Cockpit' || name === 'Marker' ? '18px/1' : '24px/1'), stroke: line ? '2px ' + edgeNow : '0', on: face === name, edge: edge(face === name), weight: weight(face === name), pick: () => setLetters({ face: name }) }));
    const pickZone = (m, name) => () => { if (!m) { if (layer === 'Insignia' && !image) return; this.setMarks(layer, [...marks, this.preset(layer, name)]); } set({ arming: false, sel: { ...s.sel, [layer]: name } }); };
    const zones = [...['Nose', 'Intake', 'Rear fuselage', 'Tail', 'Wing tops', 'Under wings'].map((n) => [n, marks.find((m) => m.id === n)]), ...marks.filter((m) => /^Free /.test(m.id)).map((m) => [m.id, m])].map(([name, m]) => {
      const on = !!m && m === mark; return { name, on: !!m, tick: m ? 'M3 7.5l3 3 5.500-7' : none, box: m ? 'var(--sel)' : 'var(--btn)', edge: on ? '2px solid var(--accent)' : '1px solid var(--line2)', bg: m ? 'var(--rowsel)' : 'var(--btn)', weight: weight(on), pick: pickZone(m, name) };
    });
    const canvas = (k, W, H) => ({ ref: this.canvasRef(k), W, H, down: (e) => this.down(k, e), move: (e) => this.move(k, e), up: (e) => this.lift(k, e), leave: () => this.leave(k), cursor: this.coat || s.arming ? 'crosshair' : 'grab', wheel: (e) => this.wheel(k, e), menu: (e) => e.preventDefault(), tf: ((z) => 'translate(' + z.x + 'px, ' + z.y + 'px) scale(' + z.s + ')')(this.zoomOf(k)) });
    const views = [['Left', 'left', 236, 'from the left', 'min(98cqw, 325cqh)'], ['Right', 'right', 236, 'from the right', 'min(98cqw, 325cqh)'], ['Top', 'top', 744, 'from above', 'min(98cqw, 103cqh)'], ['Bottom', 'bottom', 744, 'from below', 'min(98cqw, 103cqh)']].map(([name, k, H, a, w]) => ({ ...canvas(k, 800, H), k, name, w, alt: AIR.name + ' ' + a, aria: s.solo ? 'Show the four views' : 'Enlarge the ' + name.toLowerCase() + ' view', solo: () => set({ solo: s.solo ? '' : k, zoom: {} }), icon: s.solo ? 'M8 2v6H2M12 18v-6h6' : 'M12 2h6v6M8 18H2v-6' })).filter((v) => !s.solo || v.k === s.solo);
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches, hints = (touch ? (coat && !['Pick color', 'Fill'].includes(br.tool) ? [['One finger', br.tool === 'Eraser' ? 'erases' : 'paints'], ['Two fingers', 'zoom and move the view']] : [[isMark ? 'Drag a mark' : 'Drag', isMark ? 'to move it' : 'move the view'], ['Two fingers', 'zoom']]) : s.arming ? [['Click the aircraft', 'to place it there']] : coat ? (br.tool === 'Pick color' ? [['Click the aircraft', 'take that color']] : br.tool === 'Fill' ? [['Click the aircraft', 'fill it']] : [['Drag on the aircraft', br.tool === 'Eraser' ? 'erase' : 'paint'], ['[ and ]', 'brush size'], ['Right drag', 'move the view'], ['Wheel', 'zoom']]) : isMark ? [['Click a mark', 'select it'], ['Drag', 'move it'], ['Arrows', 'nudge it'], ['Wheel', 'zoom']] : { '3D': [['Wheel', 'zoom'], ['Drag', 'move the view']], Views: [['Wheel', 'zoom'], ['Drag', 'move the view']], Texture: [['2048 × 2048', 'the sheet the game loads'], ['Wheel', 'zoom']] }[mode]).map(([key, does]) => ({ key, does }));
    const opacityOf = d.opacity[layer] ?? 100;
    return {
      layers, modes, patterns, faces, paints, colors, views, zones, hints, current: coat ? coat.name : layer === 'Insignia' ? 'Images and text' : layer, baseHex: d.paint, hero: canvas('hero', 1240, 740), tex: canvas('texture', 1024, 1024),
      resetView: () => set({ zoom: {} }),
      menu: s.menu, openMenu: () => set({ menu: !s.menu }), closeMenu: () => set({ menu: false }), newSkin: () => this.start(this.fresh()), saveProject: () => this.saveProject(), openFile: (e) => { const f = e.target.files[0]; e.target.value = ''; this.openProject(f); }, note: s.note, hasNote: !!s.note, noNote: !s.note,
      name: d.name, setName2: (e) => this.edit({ name: e.target.value.slice(0, 40) }, 'name'), nameRef: this.canvasRef('nameBox'), nameKey: (e) => { if (e.key === 'Enter' && folder) this.download(true); }, noFolder: !folder, isNaming: dialog === 'name', isSteps: dialog !== 'name', manyVariants: AIR.variants.length > 1, variants: AIR.variants.map((v) => { const on = this.variants.includes(v); return { id: 'var-' + v.id, name: v.name + (v.test ? ' (to test)' : ''), on, flip: () => { const l = AIR.variants.filter((q) => (q === v ? !on : this.variants.includes(q))).map((q) => q.id); if (l.length) this.edit({ variants: l }); } }; }), canAll: AIR.variants.length > 2, allText: this.variants.length === AIR.variants.length ? 'Clear' : 'Select all', flipAll: () => this.edit({ variants: this.variants.length === AIR.variants.length ? [AIR.variants[0].id] : AIR.variants.map((v) => v.id) }), hasTests: this.variants.some((v) => v.test), goDownload: () => this.download(true), putText: names.length > 2 ? 'Put the ' + names.length + ' folders from the ZIP in War Thunder/UserSkins.' : names.length > 1 ? 'Put the folders ' + names.join(' and ') + ' in War Thunder/UserSkins.' : 'Put the ' + (names[0] || 'your_skin') + ' folder in War Thunder/UserSkins.',
      folderNote: folder ? names.length > 2 ? names.length + ' skins, one for each aircraft: ' + names[0] + ' and so on.' : 'The game will list it as ' + names.join(' and ') + '.' : d.name ? 'Use at least one letter from A to Z, or a number.' : 'This is the name you will look for in the game.', goInk: folder ? 'var(--accent)' : 'var(--line2)',
      resetColors: () => { const c = { ...d.colors }, h = d.home && d.home[d.pattern]; if (h) c[d.pattern] = [...h]; else delete c[d.pattern]; this.edit({ colors: c }); }, plainColors, resetInk: plainColors ? 'var(--off)' : 'var(--ink)', custom, customEdge: edge(custom), setPaint: (e) => this.edit({ paint: e.target.value }, 'paint'),
      bellyOn: by.on, flipBelly: () => this.edit({ belly: { ...by, on: !by.on } }), topHex: d.paint, underHex: d.under, setUnder: (e) => this.edit({ under: e.target.value }, 'under'), plainBelly, bellyInk: plainBelly ? 'var(--off)' : 'var(--ink)', resetBelly: () => this.edit({ under: this.plain.under, belly: { ...this.plain.belly, seed: by.seed, cover: by.cover } }), canCover: by.on, coverBelly: by.cover, flipCover: () => this.edit({ belly: { ...by, cover: !by.cover } }), varied: !['Straight', 'Curved'].includes(by.shape), bellySeed: by.seed, setBellySeed: (e) => this.edit({ belly: { ...by, seed: Math.max(0, Math.min(99999, Math.floor(+e.target.value || 0))) } }, 'bseed'), shuffleBelly: () => this.edit({ belly: { ...by, seed: this.seed() } }), edges: EDGES.map((name) => ({ name, d: (this.icons ??= {})[name] ??= this.edgeIcon(name), on: by.shape === name, edge: edge(by.shape === name), weight: weight(by.shape === name), pick: () => this.edit({ belly: { ...by, shape: name } }) })),
      edgeSliders: [['height', 'Height', 0, 100], ...(by.shape === 'Straight' ? [] : [['depth', by.shape === 'Curved' ? 'Curve' : 'Depth', 0, 100]]), ...(['Straight', 'Curved'].includes(by.shape) ? [] : [['length', 'Length', 30, 300]]), ['soft', 'Soft edge', 0, 100]].map(([k, name, min, max]) => ({ id: 'by-' + k, name, min, max, value: by[k], label: by[k] + '%', change: setBy(k) })),
      addPaint: () => { set({ adding: false }); this.addPaint(); }, fullPaint: d.paints.length >= 8, paintTip: d.paints.length >= 8 ? 'Up to 8 paint layers' : 'Paint layer', addInk: d.paints.length >= 8 ? 'var(--off)' : 'var(--ink)',
      hasTips: ['Brush', 'Line', 'Eraser'].includes(br.tool), tips: ['Round', ...Object.keys(TIPS)].map((name) => ({ name, src: this.tipIcon(name), on: br.tip === name, edge: edge(br.tip === name), weight: weight(br.tip === name), pick: () => this.setBrush({ tip: name, ...(name !== 'Round' && br.tip === 'Round' && br.size < 55 ? { size: 60 } : {}) }) })),
      isPaint: !!coat, coatName: coat ? coat.name : '', setCoatName: (e) => this.setCoat({ name: e.target.value.slice(0, 40) }, 'coat'), copyCoat: () => this.addPaint(coat), noCopy: d.paints.length >= 8, mergeCoat: () => this.mergePaint(), noMerge: !this.under, mergeInk: this.under ? 'var(--ink)' : 'var(--off)', copyInk: d.paints.length >= 8 ? 'var(--off)' : 'var(--ink)', dropCoat: () => this.dropPaint(coat.id),
      coatHidden: !!coat && !!d.hidden[coat.id], showCoat: () => this.edit({ hidden: { ...d.hidden, [coat.id]: false } }),
      camoNote: !!coat && !d.hidden[coat.id] && !d.hidden.Camouflage && (over || !d.keepCamo), camoText: over ? 'Camouflage is above this layer and covers it.' : 'Camouflage is still showing underneath. Hide it to see only your own design.', camoUnder: !over, hideCamo: () => this.edit({ hidden: { ...d.hidden, Camouflage: true } }), keepCamo: () => this.setState((q) => ({ doc: { ...q.doc, keepCamo: true } })),
      tools: [['Brush', 'B', 'M17 3l-8 9M9 12c-3-1-5 1-5 3 0 1-1 2-2 2 3 1 8 0 8-3z'], ['Airbrush', 'A', 'M6 8h7v10H6zM8 8V5h3v3M15 5h.1M17.500 3h.1M17.500 7h.1'], ['Line', 'L', 'M3 17L17 3'], ['Eraser', 'E', 'M8 17l-5-5 9-9 5 5-9 9zM7 8l5 5M8 17h9'], ['Fill', 'F', 'M8 3l8 8-6 6-7-7 7-7M4 10h11M17.500 13c1 2 1 3 0 4-1-1-1-2 0-4'], ['Pick color', 'I', 'M12 5l3 3M10 7l-7 7v3h3l7-7M11 6l3-3c2-1 4 1 3 3l-3 3']].map(([name, key, icon]) => ({ name, icon, tip: name + ' (' + key + ')', on: br.tool === name, bg: br.tool === name ? 'var(--sel)' : 'var(--btn)', ink: br.tool === name ? 'var(--selink)' : 'var(--ink)', pick: () => this.setTool(name) })),
      brushColor: br.color, setBrushColor: (e) => this.setBrush({ color: e.target.value }), hasColor: br.tool !== 'Eraser', quick: [...new Set([...cols, d.paint, d.under, '#d3222a', '#f5c400', '#f4f4f0', '#26292b'])].slice(0, 10).map((hex) => ({ hex, edge: edge(hex === br.color), tip: 'Use ' + hex, pick: () => this.setBrush({ color: hex }) })),
      brushSliders: (br.tool === 'Fill' ? [['strength', 'Strength', 1]] : br.tool === 'Pick color' ? [] : [['size', 'Size', 0], ...(br.tool === 'Airbrush' ? [['spray', 'Strength', 1]] : [...(br.tip === 'Round' ? [['soft', 'Soft edge', 0]] : []), ['strength', 'Strength', 1]])]).map(([k, name, min]) => { const wide = this.radius * 2 * 3.28084; return { id: 'br-' + k, name, min, value: br[k], label: k !== 'size' ? br[k] + '%' : wide < 1 ? Math.max(1, Math.round(wide * 12)) + ' in' : wide.toFixed(1) + ' ft', change: (e) => this.setBrush({ [k]: +e.target.value }) }; }),
      canBoth: !['Fill', 'Pick color'].includes(br.tool), brushBoth: br.both, flipBrushBoth: () => this.setBrush({ both: !br.both }), isFill: br.tool === 'Fill', fillArea: br.area, setFillArea: (e) => this.setBrush({ area: e.target.value }), fillNow: () => this.fill(), emptyCoat: !coat || !coat.strokes.length, clearInk: coat && coat.strokes.length ? 'var(--ink)' : 'var(--off)', clearCoat: () => this.setCoat({ strokes: [] }),
      sides: ['East', 'West'].map((name) => ({ name: name === 'East' ? 'Eastern' : 'Western', on: s.side === name, bg: s.side === name ? 'var(--sel)' : 'var(--btn)', color: s.side === name ? 'var(--selink)' : 'var(--ink)', pick: () => set({ side: name }) })),
      schemes: SCHEMES.filter((q) => q.side === s.side).map((q) => { const on = d.pattern === q.pattern && d.under === q.under && cols.join() === q.colors.join(); return { name: q.name, src: this.schemeIcon(q), on, edge: edge(on), weight: weight(on), pick: () => this.useScheme(q) }; }),
      flipLook: () => { const dark = !s.dark; document.documentElement.dataset.look = dark ? 'dark' : 'light'; if (window.ARTPLANE) window.ARTPLANE.keepLook(dark); set({ dark }); }, lookTip: s.dark ? 'Switch to light' : 'Switch to dark', lookIcon: s.dark ? 'M10 6.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM10 1.500v2M10 16.500v2M1.500 10h2M16.500 10h2M4 4l1.400 1.400M14.600 14.600L16 16M16 4l-1.400 1.400M5.400 14.600L4 16' : 'M16.500 12A7 7 0 018 3.500 7 7 0 1016.500 12z',
      airName: AIR.name, airAbout: AIR.about, airFile: this.variants[0].file, airNormal: this.variants[0].normal || this.variants[0].file + '_n', sheets: texturesOf(AIR.variants[0]).map((t, n) => ({ name: 'Texture ' + (n + 1), on: n === this.sheet, bg: n === this.sheet ? 'var(--sel)' : 'var(--btn)', ink: n === this.sheet ? 'var(--selink)' : 'var(--ink)', pick: () => this.showSheet(n) })), manySheets: texturesOf(AIR.variants[0]).length > 1, heroAlt: AIR.name + ' with your paint, seen from the front right', texAlt: 'Flat texture of the ' + AIR.name + ' with your paint', showLines: s.outlines, linesSrc: (window.ARTPLANE ? window.ARTPLANE.map(AIR.maps + 'outlines' + (this.sheet ? '-' + (this.sheet + 1) : '')) : ''),
      viewCols: s.solo ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
      undo: () => this.step(this.past, this.future), redo: () => this.step(this.future, this.past), noUndo: !this.past.length, noRedo: !this.future.length, undoInk: this.past.length ? 'var(--ink)' : 'var(--off)', redoInk: this.future.length ? 'var(--ink)' : 'var(--off)',
      is3d: mode === '3D', isViews: mode === 'Views', isTex: mode === 'Texture',
      isCamo: layer === 'Camouflage', isNum: layer === 'Numbers', isIns: layer === 'Insignia', isBase: layer === 'Base', notBase: layer !== 'Base' && layer !== 'Weathering' && layer !== 'Insignia', isWear: layer === 'Weathering', wear, hasLines: !!this.lines, noLines: !this.lines, lineName: this.lineName || '', lineMsg: s.lineMsg || '', lineInk: s.lineBad ? 'var(--bad)' : 'var(--muted)', linesValue: wt.lines, linesLabel: wt.lines + '%', setLines: setW('lines'),
      pickLines: (e) => this.readLines(e.target.files && e.target.files[0]), dragLines: (e) => { e.preventDefault(); if (!s.over) set({ over: true }); }, leaveLines: () => set({ over: false }), dropLines: (e) => { e.preventDefault(); set({ over: false }); this.readLines(e.dataTransfer.files[0]); }, dropBg: s.over ? 'var(--rowsel)' : 'var(--tint)', removeLines: () => { this.lines = null; if (window.ARTPLANE) window.ARTPLANE.put(this.slot('lines'), null); set({ tick: s.tick + 1 }); },
      inkColors: [['num-ink', 'Color', inkNow, 'ink'], ...(line ? [['num-edge', 'Outline', edgeNow, 'edge']] : [])].map(([id, name, hex, key]) => ({ id, name, hex, change: (e) => setLetters({ [key]: e.target.value }, key) })), outline: line, outlineLabel: line + '%', setOutline: (e) => setLetters({ outline: +e.target.value }, 'outline'), shown, ink: inkNow, chipBg: rgb(inkNow).reduce((a, v, i) => a + v * [0.3, 0.59, 0.11][i], 0) > 120 ? '#5a6367' : '#cdd2d3',
      wearSeed: wt.seed, setWearSeed: (e) => this.edit({ weather: { ...wt, seed: Math.max(0, Math.min(99999, Math.floor(+e.target.value || 0))) } }, 'wseed'), shuffleWear: () => this.edit({ weather: { ...wt, seed: this.seed() } }), isMark,
      size: d.size, sizeLabel: d.size + '%', setSize: (e) => this.edit({ size: +e.target.value }, 'size'), seed: this.seedOf(d.pattern), setSeed: (e) => this.edit({ seeds: { ...d.seeds, [d.pattern]: Math.max(0, Math.min(99999, Math.floor(+e.target.value || 0))) } }, 'seed'), shuffle: () => this.edit({ seeds: { ...d.seeds, [d.pattern]: this.seed() } }),
      area: d.area, setArea: (e) => this.edit({ area: e.target.value }), text: d.text, setText: (e) => this.edit({ text: e.target.value.slice(0, 6) }, 'text'),
      opacity: opacityOf, opacityLabel: opacityOf + '%', setOpacity: (e) => this.edit({ opacity: { ...d.opacity, [layer]: +e.target.value } }, 'opacity'),
      armText: s.arming ? 'Click the aircraft' : 'Place freely', arming: s.arming, armBg: s.arming ? 'var(--sel)' : 'var(--btn)', armInk: s.arming ? 'var(--selink)' : 'var(--ink)', arm: () => set({ arming: !s.arming }),
      hasMark: !!mark, noMark: isMark && !mark, markName: mark ? mark.name : '', markSize: mark ? mark.size : 1, markSizeLabel: mark ? (mark.size * 3.28084).toFixed(1) + ' ft' : '', setMarkSize: (e) => this.editMark(mark.id, { size: +e.target.value }, 'msize'),
      markRot: mark ? mark.rot : 0, markRotLabel: mark ? mark.rot + '°' : '', setMarkRot: (e) => { const v = +e.target.value, r = Math.round(v / 90) * 90; this.editMark(mark.id, { rot: Math.abs(v - r) < 4 ? r : v }, 'mrot'); }, both: !!mark && mark.both, flipBoth: () => this.editMark(mark.id, { both: !mark.both }),
      removeMark: () => this.setMarks(layer, marks.filter((m) => m.id !== mark.id)), maxSize: layer === 'Numbers' ? 2.5 : 5, canMirror: !!mark && layer === 'Insignia' && mark.both, mirror: !!mark && !!mark.mirror, flipMirror: () => this.editMark(mark.id, { mirror: !mark.mirror }),
      images: d.Insignias.map((i, n) => { const on = image && i.id === image.id; return { id: i.id, name: label(i), note: i.places.length === 0 ? 'Not placed' : i.places.length === 1 ? i.places[0].name : i.places.length + ' places', src: this.imageArt(i).url, on, bg: on ? 'var(--rowsel)' : 'transparent', dim: i.hidden ? 0.35 : 1, slash: i.hidden ? 'M3 17L17 3' : none, eyeLabel: (i.hidden ? 'Show ' : 'Hide ') + label(i), pick: () => this.setState((q) => ({ ins: i.id, arming: false, sel: { ...q.sel, Insignia: i.places[0] ? i.places[0].id : '' } })), toggle: () => this.editImage({ hidden: !i.hidden }, null, i.id), first: n === 0, last: n === d.Insignias.length - 1, up: () => this.edit({ Insignias: this.shift(d.Insignias, n, -1) }), downOne: () => this.edit({ Insignias: this.shift(d.Insignias, n, 1) }) }; }),
      hasImage: layer === 'Insignia' && !!image && !writing, isText: !!writing, isLetters: layer === 'Numbers' || !!writing, words: writing ? image.text : '', wordsRef: this.canvasRef('words'), setWords: (e) => this.editImage({ text: e.target.value.slice(0, 160) }, 'words'), addText: () => this.addText(), adding: s.adding, openAdd: () => set({ adding: !s.adding }), closeAdd: () => set({ adding: false }), addPicture: (e) => { const f = [...e.target.files]; e.target.value = ''; set({ adding: false, layer: 'Insignia' }); this.keepFiles(f); }, noImage: layer === 'Insignia' && !image, showWhere: layer === 'Numbers' || (layer === 'Insignia' && !!image), imageName: image ? image.name : '', setName: (e) => this.editImage({ name: e.target.value.slice(0, 40) }, 'iname'),
      samples: [['Roundel', 'roundel'], ['Star', 'star'], ['Chevrons', 'chevron'], ['Hazard', 'hazard']].map(([name, id]) => ({ name: 'Add ' + name, src: this.imageArt({ id: 'sample-' + id, src: 'sample:' + id, shape: 'Original', soft: 0, border: 0, borderColor: '#ffffff', flip: false }).url, add: () => this.addImages([[name, 'sample:' + id]]) })),
      addFiles: (e) => { const f = [...e.target.files]; e.target.value = ''; this.keepFiles(f); }, dropFiles: (e) => { e.preventDefault(); this.keepFiles([...e.dataTransfer.files]); }, overFiles: (e) => e.preventDefault(), swapFile: (e) => { const f = [...e.target.files].slice(0, 1); e.target.value = ''; this.keepFiles(f, true); }, imageMsg: s.imageMsg || '',
      copyImage: () => { const n = { ...this.newImage(image.name + ' copy', image.src, []), shape: image.shape, soft: image.soft, border: image.border, borderColor: image.borderColor, flip: image.flip, opacity: image.opacity, places: [this.preset('Insignia', this.freeZone())] }; const at = d.Insignias.indexOf(image), l = [...d.Insignias]; l.splice(at, 0, n); this.edit({ Insignias: l }); this.setState((q) => ({ ins: n.id, sel: { ...q.sel, Insignia: n.places[0].id } })); },
      dropImage: () => { const l = d.Insignias.filter((i) => i !== image); this.edit({ Insignias: l }); this.setState((q) => ({ ins: l[0] ? l[0].id : '', arming: false, sel: { ...q.sel, Insignia: l[0] && l[0].places[0] ? l[0].places[0].id : '' } })); },
      shapes: ['Original', 'Square', 'Circle'].map((name) => ({ name, on: !!image && image.shape === name, bg: image && image.shape === name ? 'var(--sel)' : 'var(--btn)', color: image && image.shape === name ? 'var(--selink)' : 'var(--ink)', pick: () => this.editImage({ shape: name }) })),
      soft: image ? image.soft : 0, softLabel: (image ? image.soft : 0) + '%', setSoft: (e) => this.editImage({ soft: +e.target.value }, 'soft'), hasBorder: !!image && image.shape !== 'Original', border: image ? image.border : 0, borderLabel: (image ? image.border : 0) + '%', setBorder: (e) => this.editImage({ border: +e.target.value }, 'border'), borderColor: image ? image.borderColor : '#ffffff', setBorderColor: (e) => this.editImage({ borderColor: e.target.value }, 'bcolor'),
      flip: !!image && image.flip, setFlip: () => this.editImage({ flip: !image.flip }), imageOpacity: image ? image.opacity : 100, imageOpacityLabel: (image ? image.opacity : 100) + '%', setImageOpacity: (e) => this.editImage({ opacity: +e.target.value }, 'iop'),
      outlines: s.outlines, flipOutlines: () => set({ outlines: !s.outlines }),
      dialog: !!dialog, dialogTitle: { name: AIR.variants.length > 1 ? 'Download your skin' : 'Name your skin', help: 'How to install a skin', busy: 'Painting your skin', blocked: 'Downloads are off in this preview', declined: 'Download cancelled', failed: 'The download failed' }[dialog] || 'Your skin is downloading',
      openDone: () => this.download(), againDone: () => this.download(true), skinName: (names.length > 2 ? 'the one for your aircraft, such as ' + names[0] + ',' : names.join(' or ')) || 'your_skin', isBusy: dialog === 'busy', isBlocked: dialog === 'blocked', canAgain: ['done', 'declined', 'failed'].includes(dialog), progress: Math.round((s.progress || 0) * 100), progressText: Math.round((s.progress || 0) * 100) + '%', dialogNote: { declined: 'You cancelled the download. Your skin is still here.', failed: 'The file could not be saved. Try again.' }[dialog] || 'Your project stays saved in this browser.', openHelp: () => set({ dialog: 'help' }), close: () => set({ dialog: '' })
    };
  }
}