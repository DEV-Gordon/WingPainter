/* Paint engine: every painted pixel knows its 3D point (x forward, y up, z right, in metres). */
const mulberry = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const makeNoise = (rand) => {
  const p = new Uint8Array(512), s = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
  for (let i = 0; i < 512; i++) p[i] = s[i & 255];
  const g = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
  const f = (t) => t * t * t * (t * (t * 6 - 15) + 10), m = (t, a, b) => a + t * (b - a);
  const n = (x, y, z) => {
    let X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; X &= 255; Y &= 255; Z &= 255;
    const u = f(x), v = f(y), w = f(z), A = p[X] + Y, B = p[X + 1] + Y, a = p[A] + Z, b = p[A + 1] + Z, c = p[B] + Z, d = p[B + 1] + Z;
    return m(w, m(v, m(u, g(p[a], x, y, z), g(p[c], x - 1, y, z)), m(u, g(p[b], x, y - 1, z), g(p[d], x - 1, y - 1, z))),
      m(v, m(u, g(p[a + 1], x, y, z - 1), g(p[c + 1], x - 1, y, z - 1)), m(u, g(p[b + 1], x, y - 1, z - 1), g(p[d + 1], x - 1, y - 1, z - 1))));
  };
  n.hash = (x, y, z) => p[p[p[x & 255] + (y & 255)] + (z & 255)];
  return n;
};
const PATTERNS = {
  Solid: { colors: ['#8b9294'], make: () => () => 0 },
  'Two-tone': { colors: ['#b09e78', '#5c6e4e'], make: (n, r) => { const o = r() * 90, w = 4.6 + r() * 1.6, k = r() < 0.5 ? -0.35 : 0.35; return (x, y, z) => Math.floor((x + z * k + o + 2.6 * n(x * 0.3 + o, y * 0.3, z * 0.3)) / w) & 1; } },
  Blotches: { colors: ['#b09e78', '#5c6e4e', '#4a4236'], make: (n, r) => { const o = r() * 90; return (x, y, z) => n(x * 0.42 + o, y * 0.42, z * 0.42) > 0.13 ? 2 : n(x * 0.38, y * 0.38 + o, z * 0.38) > 0.06 ? 1 : 0; } },
  Woodland: { colors: ['#a3966f', '#56683f', '#5b4636', '#23261f'], make: (n, r) => { const o = r() * 90; return (x, y, z) => { const a = x + 0.55 * n(x * 1.3, y * 1.3, z * 1.3 + o), b = z + 0.55 * n(x * 1.3 + o, y * 1.3, z * 1.3); return n(a * 0.62, y * 0.9, b * 1.15 + o) > 0.24 ? 3 : n(a * 0.55 + o, y * 0.7, b * 0.85) > 0.13 ? 2 : n(a * 0.5, y * 0.7 + o, b * 0.8) > -0.03 ? 1 : 0; }; } },
  Stripes: { colors: ['#b09e78', '#5c6e4e', '#4a4236'], make: (n, r) => { const o = r() * 90, k = (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.5); return (x, y, z) => { const v = (((x + Math.abs(z) * k + y * 0.5 + o + 0.7 * n(x * 0.5, y * 0.5, z * 0.5 + o)) % 3.1) + 3.1) % 3.1; return v < 0.95 ? 1 : v > 1.7 && v < 2.3 ? 2 : 0; }; } },
  Tiger: { colors: ['#b79a5e', '#3a3428'], make: (n, r) => { const o = r() * 90; return (x, y, z) => { const w = 0.9 * n(x * 0.5, y * 0.6, z * 0.5 + o), v = n(x * 1.9 + w * 2.2 + o, y * 0.5, z * 0.42 + w); return v > 0.12 ? 1 : 0; }; } },
  Splinter: { colors: ['#8d9a86', '#53614f', '#39423b'], make: (n, r) => { const c = 1.55, o = Math.floor(r() * 200); return (x, y, z) => { x = x / c + z * 0.18; z = z / c - x * 0.12; y = y / (c * 1.4); const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let best = 1e9, id = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const a = X + i + o, b = Y + j, d = Z + k, h = n.hash(a, b, d), dx = X + i + h / 255 - x, dy = Y + j + n.hash(a + 57, b, d) / 255 - y, dz = Z + k + n.hash(a, b, d + 91) / 255 - z, q = dx * dx + dy * dy + dz * dz; if (q < best) { best = q; id = n.hash(a + 13, b + 7, d); } } return id % 3; }; } },
  Digital: { colors: ['#9aa39c', '#6e7a75', '#4b5654', '#2f3836'], make: (n, r) => { const o = r() * 90, q = 0.24; return (x, y, z) => { x = Math.floor(x / q) * q; y = Math.floor(y / q) * q; z = Math.floor(z / q) * q; const v = n(x * 0.55 + o, y * 0.55, z * 0.55) + 0.55 * n(x * 1.7, y * 1.7 + o, z * 1.7); return v > 0.3 ? 3 : v > 0.06 ? 2 : v > -0.2 ? 1 : 0; }; } },
  Speckle: { colors: ['#8a8f63', '#4f6240', '#5a4433', '#22251f'], make: (n, r) => { const o = r() * 90; return (x, y, z) => { const c = 0.35 * n(x * 0.5 + o, y * 0.5, z * 0.5); return n(x * 2.6, y * 2.6, z * 2.6 + o) + c > 0.4 ? 3 : n(x * 2.1 + o, y * 2.1, z * 2.1) - c > 0.3 ? 2 : n(x * 1.8, y * 1.8 + o, z * 1.8) + c > 0.08 ? 1 : 0; }; } },
  Hexagon: { colors: ['#a7b0b5', '#7f8b92', '#59656d'], make: (n, r) => { const o = r() * 90, s = 0.42; return (x, y, z) => { const u = x / s, v = (z + (z < 0 ? -y : y) * 0.9) / s, q = u * 2 / 3, t = -u / 3 + 0.57735 * v; let a = Math.round(q), c = Math.round(t), b = Math.round(-q - t); const da = Math.abs(a - q), dc = Math.abs(c - t), db = Math.abs(b + q + t); if (da > dc && da > db) a = -b - c; else if (dc > db) c = -a - b; const e = n(a * 0.23 + o, c * 0.23, 0.5) * 1.3 + (n.hash(a + 128, c + 128, 3) / 255 - 0.5) * 0.7; return e > 0.17 ? 2 : e > -0.15 ? 1 : 0; }; } },
  Waves: { colors: ['#8fb0c0', '#5d8398', '#365568'], make: (n, r) => { const o = r() * 90, f = 0.8 + r() * 0.5; return (x, y, z) => { const v = (((Math.abs(z) + y * 1.2 + 0.42 * Math.sin(x * f * 1.7 + o) + 0.6 * n(x * 0.4 + o, y * 0.4, z * 0.4) + o) % 2.4) + 2.4) % 2.4; return v < 0.8 ? 0 : v < 1.6 ? 1 : 2; }; } },
  Mottle: { colors: ['#93a0a3', '#4e5a52'], make: (n, r) => { const o = r() * 90; return (x, y, z) => n(x * 1.35 + o, y * 1.35, z * 1.35) + 0.3 * n(x * 3.1, y * 3.1 + o, z * 3.1) > 0.2 ? 1 : 0; } }
};
/* Ready-made schemes. East and West hide aircraft in different ways: hard patches of earth and green over a blue belly, or greys that melt into the sky. Colours are close matches, not paint chips. */
const SCHEMES = [
  ['East', 'Tactical', 'Woodland', ['#b39e78', '#66724f', '#54483a', '#54483a'], '#8fb0be', 150, { shape: 'Wavy', height: 34, depth: 30, length: 170 }],
  ['East', 'Desert', 'Blotches', ['#c4ab7e', '#7c7a55', '#6a5540'], '#9db8c2', 120, { shape: 'Straight', height: 30 }],
  ['East', 'Dark grey', 'Solid', ['#4b5459'], '#86a0ac', 100, { shape: 'Curved', height: 36, depth: 40 }],
  ['East', 'Sky blue', 'Splinter', ['#a7bac3', '#7f9baa', '#5d7888'], '#b2c3ca', 130, { shape: 'Zigzag', height: 34, depth: 35, length: 160 }],
  ['East', 'Digital grey', 'Digital', ['#b6bcbd', '#929b9e', '#6f797e', '#525c62'], '#a9b5ba', 110, { shape: 'Stepped', height: 32, depth: 45, length: 100 }],
  ['East', 'Winter', 'Blotches', ['#dfe2e0', '#8d979a', '#474e50'], '#a3b6bd', 110, { shape: 'Ragged', height: 32, depth: 35, length: 130 }],
  ['West', 'Ghost grey', 'Solid', ['#8a9297'], '#a3abaf', 100, { shape: 'Curved', height: 40, depth: 35, soft: 70 }],
  ['West', 'Two-tone grey', 'Blotches', ['#a3abaf', '#8a9297', '#8a9297'], '#a3abaf', 230, { cover: true }],
  ['West', 'Southeast Asia', 'Woodland', ['#a08665', '#626b49', '#454d3f', '#454d3f'], '#c6c6bd', 160, { shape: 'Wavy', height: 30, depth: 30, length: 200 }],
  ['West', 'European', 'Woodland', ['#5f6848', '#414d45', '#4c5153', '#4c5153'], '#4c5153', 160, { cover: true }],
  ['West', 'Splinter grey', 'Splinter', ['#b3b6b1', '#7f878a', '#5f737f'], '#b3b6b1', 190, { cover: true }],
  ['West', 'Adversary', 'Two-tone', ['#8ea5b1', '#566f80'], '#b4c0c5', 90, { shape: 'Curved', height: 34, depth: 35 }]
].map(([side, name, pattern, colors, under, size, belly]) => ({ side, name, pattern, colors, under, size, belly }));
const patternFn = (name, seed) => { const r = mulberry((seed * 7919 + 17) | 0), n = makeNoise(r); return PATTERNS[name].make(n, r); };
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
/* Everything that changes from one platform to the next. A platform is one shape to paint. Its variants share that shape; each one has the game's file name and its own map of the sheet. Positions are metres measured on the game's mesh: x forward, y up, z right. */
const AIRCRAFT = {};
/* index.html fills the list from public/platforms. The maps say which part is wing and which is tail; curves are lists of [z, x] points. */
let AIR;
/* A value along the span: a formula, or points to join with straight lines. */
const along = (c) => (typeof c === 'function' ? c : (z) => { if (z <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (z <= c[i][0]) { const [a, u] = c[i - 1], [b, v] = c[i]; return u + ((v - u) * (z - a)) / (b - a || 1); } return c[c.length - 1][1]; });
/* A variant marked test borrows the map of a sister aircraft: nobody has checked yet that its texture has the same layout. */
/* The textures of a variant: the name the game gives each one, and the map to paint it. Most aircraft have a single one, named after the file. */
const texturesOf = (v) => v.textures || [{ from: v.file + '_c*', map: v.sheet }];
const textureFile = (v, n) => (n ? texturesOf(v)[n].from.replace(/\*$/, '') : v.file) + '.tga';
const skinBlk = (v) => 'name:t="user"\r\n' + texturesOf(v).map((t, n) => '\r\nreplace_tex{\r\n  from:t="' + t.from + '"\r\n  to:t="' + textureFile(v, n) + '"\r\n}\r\n').join('');
/* Lettering for numbers and text. The last four also write in Cyrillic. */
const FONTS = { Condensed: "800 @ 'Artplane XC'", Slim: "700 @ 'Artplane XC'", Stencil: "400 @ 'Artplane Stencil'", Field: "700 @ 'Artplane Stardos'", Angular: "700 @ 'Artplane Chakra'", Cockpit: '700 @ B612', Marker: "400 @ 'Artplane Marker'", Script: "400 @ 'Artplane Yellowtail'", Highway: "800 @ 'Artplane Overpass'", Eastern: "400 @ 'Artplane Russo'", Poster: "700 @ 'Artplane Oswald'", Slab: "800 @ 'Artplane Slab'" };
const fontAt = (name, px) => (FONTS[name] || FONTS.Condensed).replace('@', px) + ", 'Arial Narrow', sans-serif";
/* Draws lettering on a canvas, one or more lines, centred. */
const letterArt = (text, face, ink, edge, outline) => {
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), lines = (text || ' ').split('\n').slice(0, 6); let px = 200; const size = () => { x.font = fontAt(face, px + 'px'); return Math.max(20, ...lines.map((l) => x.measureText(l || ' ').width)); }; let w = size(); if (w > 1900) { px = Math.max(24, Math.floor((px * 1900) / w)); w = size(); }
  const probe = x.measureText('0HЖ'), cap = x.measureText('0').actualBoundingBoxAscent, line = outline * 0.002 * px, pad = Math.ceil(line / 2 + 14), all = lines.map((l) => x.measureText(l || ' ')), up = Math.max(cap, ...all.map((m) => m.actualBoundingBoxAscent)), low = Math.max(0, ...all.map((m) => m.actualBoundingBoxDescent)), gap = Math.max(probe.actualBoundingBoxAscent * 1.32, up + low + px * 0.06);
  c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(up + low + gap * (lines.length - 1) + pad * 2); x.font = fontAt(face, px + 'px'); x.textAlign = 'center'; x.lineJoin = 'round'; x.fillStyle = ink; x.strokeStyle = edge; x.lineWidth = line;
  lines.forEach((l, i) => { if (outline) x.strokeText(l, c.width / 2, pad + up + gap * i); }); lines.forEach((l, i) => x.fillText(l, c.width / 2, pad + up + gap * i)); return { c, cap };
};
/* a is the part the map gives this point: 0 body, 1 wing, 2 tail. */
const AREAS = { 'Whole aircraft': () => true, Wings: (x, y, z, a) => a === 1, Fuselage: (x, y, z, a) => a === 0, Tail: (x, y, z, a) => a === 2 };
/* A map is one picture with three tiles: high bits of the point, low bits, and shade + normal + coverage. */
/* Points painted on a second texture have no panel lines: those come from the file of the first one. */
const ELSEWHERE = 1 << 20;
const decodeMap = (d, W, H, tiles, step) => {
  const idx = [], N = W * H, R = AIR.range || 10;
  for (let i = 0; i < N; i++) if (d[(i + 2 * N) * 4 + 2]) idx.push(i);
  const m = { W, H, step, belly: new Uint8Array(idx.length), area: new Uint8Array(idx.length), n: idx.length, idx: Int32Array.from(idx), p: new Float32Array(idx.length * 3), ny: new Float32Array(idx.length), nz: new Float32Array(idx.length), sh: new Float32Array(idx.length), al: new Uint8Array(idx.length), fix: new Uint8Array(idx.length), at: new Int32Array(N).fill(-1), uv: new Int32Array(idx.length), weather: null };
  for (let k = 0; k < idx.length; k++) {
    const h = idx[k] * 4, l = h + N * 4, a = l + N * 4; m.at[idx[k]] = k; m.belly[k] = d[l] & 8 ? 1 : d[l] & 4 ? 2 : 0; m.area[k] = d[l + 2] & 3; m.fix[k] = d[h] === 255 ? 1 : 0;
    for (let c = 0; c < 3; c++) m.p[k * 3 + c] = ((d[h + c] * 16 + (d[l + c] >> 4)) / 4095) * 2 * R - R;
    m.sh[k] = d[a] / 200; m.ny[k] = (d[a + 1] >> 4) / 7.5 - 1; m.nz[k] = (d[a + 1] & 15) / 7.5 - 1; m.al[k] = d[a + 2];
    if (tiles > 3) { const u = a + N * 4; m.uv[k] = d[l + 1] & 8 ? ELSEWHERE : Math.min(1023, ((d[u + 1] << 4) | (d[u + 2] & 15)) >> 2) * 1024 + Math.min(1023, ((d[u] << 4) | (d[u + 2] >> 4)) >> 2); }
    else m.uv[k] = Math.floor((idx[k] % W) * 1024 / W) + Math.floor(Math.floor(idx[k] / W) * 1024 / H) * 1024;
  }
  return m;
};
/* Weathering. Every mark starts somewhere real (a hinge, a panel joint, the gun muzzle, a nozzle) and trails back with the airflow. */
const SURFACE = (ny, nz) => (ny > 0.55 ? 0 : ny < -0.55 ? 1 : nz > 0 ? 2 : 3);
const makeWeather = (seed, joints) => {
  const r = mulberry((seed * 104729 + 5) | 0), n = makeNoise(r), bins = [new Map(), new Map(), new Map(), new Map()], drips = [new Map(), new Map()], CELL = 0.12;
  const between = (a, b) => a + r() * (b - a), pick = (a) => a[Math.floor(r() * a.length)];
  const put = (map, lo, hi, s) => { for (let c = Math.floor(lo / CELL); c <= Math.floor(hi / CELL); c++) { const l = map.get(c); if (l) l.push(s); else map.set(c, [s]); } };
  /* face: 0 top, 1 bottom, 2 right side, 3 left side. c is z on top and bottom, y on the sides; other is the remaining coordinate. */
  const streak = (face, x, c, other, len, w0, w1, power) => { const drift = between(-0.05, 0.05) * len, m = Math.max(w0, w1) * 1.8 + Math.abs(drift); put(bins[face], c - m, c + m, { x, c, other, len, w0, w1, power, drift, k: r() * 90 }); };
  const drip = (side, x, y, len, w, power) => put(drips[side], x - w * 2, x + w * 2, { x, y, len, w, power, k: r() * 90 });
  const A = { ...AIR.wear, hinge: along(AIR.wear.hinge), slat: along(AIR.wear.slat) };
  for (let i = 0; i < 150; i++) {
    const s = r() < 0.5 ? -1 : 1, d = between(...A.span), z = s * d, q = r(), top = r() < 0.6 ? 0 : 1;
    if (q < 0.45) streak(top, A.hinge(d), z, A.wingY, between(0.12, 0.5), between(0.006, 0.016), between(0.012, 0.035), between(0.35, 0.95));
    else streak(top, A.slat(d), z, A.wingY, between(0.2, 1.1), between(0.005, 0.012), between(0.015, 0.05), between(0.2, 0.6));
  }
  for (let i = 0; i < 90; i++) { const f = r() < 0.5 ? 2 : 3, s = f === 2 ? 1 : -1, b = r() < 0.55 ? A.body : A.pod; streak(f, pick(b.x) + between(-0.03, 0.03), between(...b.y), s * b.z, between(0.12, 0.8), between(0.005, 0.013), between(0.012, 0.04), between(0.3, 0.85)); }
  /* Oil under the engine bays and hydraulic fluid behind the gear. */
  for (let i = 0; i < 16; i++) { const s = r() < 0.5 ? -1 : 1; streak(1, between(A.oil[0], A.oil[1]), s * between(A.oil[2], A.oil[3]), A.oil[4], between(0.5, 1.9), between(0.008, 0.02), between(0.02, 0.06), between(0.8, 1.25)); }
  for (let i = 0; i < 5; i++) streak(1, between(A.keel[0], A.keel[1]), between(-A.keel[2], A.keel[2]), A.keel[3], between(0.4, 1.5), between(0.008, 0.016), between(0.02, 0.05), between(0.7, 1.1));
  for (let i = 0; i < 70; i++) drip(r() < 0.5 ? 0 : 1, between(...pick(A.drips)), between(-0.45, 0.45), between(0.06, 0.34), between(0.004, 0.012), between(0.3, 0.8));
  /* With the game's file loaded, most streaks start on real joints and rivets. */
  if (joints) for (let i = 0; i < Math.min(420, joints.length / 5); i++) {
    const j = Math.floor(r() * (joints.length / 5)) * 5, x = joints[j], y = joints[j + 1], z = joints[j + 2], f = SURFACE(joints[j + 3], joints[j + 4]), long = r() < 0.12 ? 2.4 : 1;
    if (f < 2) streak(f, x, z, y, between(0.08, 0.42) * long, between(0.005, 0.012), between(0.01, 0.03), between(0.35, 1)); else if (r() < 0.65) streak(f, x, y, z, between(0.08, 0.42) * long, between(0.005, 0.012), between(0.01, 0.028), between(0.35, 1)); else drip(f - 2, x, y, between(0.05, 0.28), between(0.004, 0.01), between(0.35, 0.9));
  }
  return { seed, n, bins, drips, CELL, jets: [].concat(AIR.jet || []), gun: AIR.gun, wear: AIR.wear, phase: r() * 90 };
};
const weatherLayer = (m, W) => {
  const { n, bins, drips, CELL, jets, gun, wear: A, phase } = W, soot = new Uint8Array(m.n), fade = new Uint8Array(m.n), dirt = new Uint8Array(m.n);
  const st = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, G = (v) => Math.exp(-v * v);
  /* One possible droplet per cell, stretched along the airflow. */
  const drop = (x, z, c, chance, size) => { const X = Math.floor(x / c / 1.6), Z = Math.floor(z / c); if (n.hash(X, Z, 7) / 255 > chance) return 0; const a = n.hash(X, Z, 19) / 255, b = n.hash(X, Z, 31) / 255, w = size * (0.45 + 0.75 * a), dx = (x / c / 1.6 - X - 0.3 - 0.4 * a) * 1.15, dz = z / c - Z - 0.3 - 0.4 * b; return st(w, w * 0.55, Math.hypot(dx, dz)); };
  for (let k = 0; k < m.n; k++) {
    if (m.fix[k]) continue;
    const x = m.p[k * 3], y = m.p[k * 3 + 1], z = m.p[k * 3 + 2], az = Math.abs(z), ny = m.ny[k], nz = m.nz[k], face = SURFACE(ny, nz), cross = face < 2 ? z : y;
    let s = 0, d = 0;
    /* Exhaust. Each nozzle throws a cone of gas straight back: the skin gets dirty where that cone touches it, from the lip on, in streaks that open with the cone. */
    for (const J of jets) if (x < J.x + 0.6 && x > J.x - 4) {
      const back = J.x - x, dy = y - J.y, dz = az - J.z, rad = Math.hypot(dy, dz), way = Math.atan2(dy, dz), side = z > 0 ? 3 : 8;
      if (back > 0.004) {
        const reach = J.r + 0.12 + 0.13 * back, plume = Math.exp(-Math.pow(rad / reach, 4)) * st(-0.01, 0.05, back) * Math.exp(-back / 1.5);
        if (plume > 0.01) s = Math.max(s, plume * Math.max(0, 0.95 + 0.6 * n(way * 7 + phase, back * 0.45, side) + 0.5 * n(way * 21, back * 0.8 + phase, side) + 0.3 * n(way * 60, back * 1.6, side)) * 1.35);
      } else if (rad < J.r + 0.2) {
        const d = -back, streak = Math.max(0, 0.8 + 0.8 * n(way * 9, d * 1.5, side) + 0.5 * n(way * 27, d * 3, side));
        s = Math.max(s, rad < J.r - 0.015 ? 0.9 : Math.max(Math.exp(-d / 0.035) * 0.95, Math.exp(-d / 0.17) * 0.6 * streak));
      }
    }
    /* Gun gas: a dark core at the muzzle that breaks into streaks along the belly. */
    if (gun && x < gun.x + 0.1 && x > gun.x - 2.8 && (gun.up ? ny > 0.1 : y < -0.35 && z < 0.35)) {
      const back = gun.x - x, r = Math.hypot(y - gun.y, z - gun.z), a = z < gun.z ? -r : r, w = 0.055 + Math.max(0, back) * 0.075;
      const fil = 0.6 + 0.85 * n(x * 0.8, a * 24 + phase, 20) + 0.6 * n(x * 2, a * 58, 30 + phase);
      s = Math.max(s, st(-0.06, 0.03, back) * Math.max(G(r / w) * Math.exp(-back / 1.05) * Math.max(0, fil) * 2.1, 1.3 * G(r / 0.1) * Math.exp(-Math.max(0, back) / 0.32)));
    }
    /* Streaks that trail back from hinges, joints and leaks. */
    const near = bins[face].get(Math.floor(cross / CELL));
    if (near) for (const q of near) {
      const t = (q.x - x) / q.len; if (t < -0.02 || t > 1) continue; if (Math.abs((face < 2 ? y : z) - q.other) > (face < 2 ? 0.9 : 0.55)) continue;
      const w = q.w0 + (q.w1 - q.w0) * t, e = (cross - q.c - q.drift * t + 0.006 * n(x * 7, q.k, 1)) / w; if (e > 2.2 || e < -2.2) continue;
      const v = q.power * Math.pow(1 - Math.max(0, t), 1.25) * G(e) * (0.62 + 0.75 * n(x * 9, cross * 70, q.k)); if (v > d) d = v;
    }
    if (face > 1) { const l = drips[face - 2].get(Math.floor(x / CELL)); if (l) for (const q of l) { const t = (q.y - y) / q.len; if (t < 0 || t > 1) continue; const e = (x - q.x - 0.008 * n(y * 11, q.k, 2)) / q.w; if (e > 2 || e < -2) continue; const v = q.power * (1 - t * 0.75) * G(e); if (v > d) d = v; } }
    /* Mud thrown by the wheels: separate specks that thin out with distance. */
    if (face === 1 || (y < A.mud.y && az < 1.5)) {
      const nose = az < 0.55 && x < A.mud.nose ? st(A.mud.nose, A.mud.nose - 0.2, x) * Math.exp(-(A.mud.nose - x) / 0.9) : 0, main = az > 0.15 && az < 1.45 && x < A.mud.main ? st(A.mud.main, A.mud.main - 0.15, x) * Math.exp((x - A.mud.main) / 1.1) * G((az - A.mud.z) / 0.6) : 0, q = Math.max(nose, main);
      if (q > 0.03) { const v = Math.max(drop(x, z, 0.045, q * 0.34, 0.24), drop(x + 0.37, z, 0.017, q * 0.42, 0.3) * 0.8) * (0.5 + 0.4 * q) + q * 0.1 * Math.max(0, n(x * 5, 0, z * 7)); if (v > d) d = v; }
    }
    /* Boot scuffs on the wing roots and by the ladder. */
    if (face === 0 && az > A.boots[0] && az < A.boots[1] && x > A.boots[2] && x < A.boots[3]) d = Math.max(d, st(0.05, 0.45, n(x * 3 + phase, 0, z * 2.2)) * st(0.05, 0.4, n(x * 55, 0, z * 21)) * 0.3 * st(A.boots[1], A.boots[1] - 0.4, az));
    /* A thin film of grain, a little heavier below and toward the tail. */
    const film = 0.055 + 0.05 * n(x * 1.6, y * 14, z * 14) + 0.06 * n(x * 38, y * 38, z * 38) + (face === 1 ? 0.05 : 0) + (x < -3 ? 0.03 : 0);
    d = Math.max(0, Math.min(1, d + Math.max(0, film) * (1 - d)));
    soot[k] = 255 * Math.max(0, Math.min(1, s)); dirt[k] = 255 * d;
    fade[k] = 255 * Math.max(0, Math.min(1, (0.3 + 0.7 * Math.max(0, ny)) * (0.72 + 0.8 * n(x * 0.8, y * 0.8, z * 0.8 + 40))));
  }
  return { seed: W, soot, fade, dirt };
};
/* Reads the game's normal map (32-bit uncompressed TGA) and keeps only how dark each joint and rivet should be, at 1024 x 1024. */
const linesFromTga = (buf) => {
  const h = new Uint8Array(buf, 0, 18), W = h[12] | (h[13] << 8), H = h[14] | (h[15] << 8), N = W * H;
  if (h[2] !== 2 || h[16] !== 32 || W !== H || W < 1024 || W % 1024 || buf.byteLength < 18 + h[0] + N * 4) throw new Error('Use the file that ends in _n.tga, as the game wrote it: 32-bit and square.');
  const d = new Uint8Array(buf, 18 + h[0], N * 4), flip = !(h[17] & 32), A = new Float32Array(N), B = new Float32Array(N), smooth = new Float32Array(N);
  let sum = 0, sq = 0;
  for (let i = 0; i < N; i++) { const v = d[(flip ? (H - 1 - Math.floor(i / W)) * W + (i % W) : i) * 4 + 2]; smooth[i] = v; sum += v; sq += v * v; }
  if (sq / N - (sum / N) ** 2 < 9) throw new Error('That is the color file. Look for the one that ends in _n.tga, in the same folder.');
  const blur = (src, dst, tmp, R) => {
    const w = 1 / (2 * R + 1);
    for (let y = 0; y < H; y++) { const o = y * W; let a = 0; for (let x = -R; x <= R; x++) a += src[o + Math.max(0, Math.min(W - 1, x))]; for (let x = 0; x < W; x++) { tmp[o + x] = a * w; a += src[o + Math.min(W - 1, x + R + 1)] - src[o + Math.max(0, x - R)]; } }
    for (let x = 0; x < W; x++) { let a = 0; for (let y = -R; y <= R; y++) a += tmp[Math.max(0, Math.min(H - 1, y)) * W + x]; for (let y = 0; y < H; y++) { dst[y * W + x] = a * w; a += tmp[Math.min(H - 1, y + R + 1) * W + x] - tmp[Math.max(0, y - R) * W + x]; } }
  };
  blur(smooth, A, B, 6); const wide = new Float32Array(N); blur(A, wide, B, 30);
  const f = W / 1024, full = new Uint8Array(N), fullGrime = new Uint8Array(N), lines = new Uint8Array(1048576), grime = new Uint8Array(1048576), at = (x, y, c) => d[((flip ? H - 1 - y : y) * W + x) * 4 + c], cl = (v) => Math.max(0, Math.min(1, v));
  for (let Y = 0; Y < 1024; Y++) for (let X = 0; X < 1024; X++) {
    let a = 0, g = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) {
      const x = Math.max(1, Math.min(W - 2, X * f + i)), y = Math.max(1, Math.min(H - 2, Y * f + j)), q = y * W + x;
      const rel = Math.hypot(at(x + 1, y, 3) - at(x - 1, y, 3), at(x, y + 1, 1) - at(x, y - 1, 1)) * 4;
      const la = cl(cl((A[q] - smooth[q] - 5) / 38) * 0.62 + cl((rel - 10) / 70) * 0.3), gr = cl((wide[q] - A[q]) / 45);
      full[q] = la * 255; fullGrime[q] = gr * 255; a += la; g += gr;
    }
    lines[Y * 1024 + X] = 255 * cl(a / f / f); grime[Y * 1024 + X] = 255 * cl(g / f / f);
  }
  return { lines, grime, size: W, full, fullGrime };
};
/* Points of the sheet that sit on a strong joint: streaks start there. */
const findJoints = (m, ln) => { const out = []; for (let k = 0; k < m.n; k += 3) if (!m.fix[k] && m.uv[k] < ELSEWHERE && ln.lines[m.uv[k]] > 120) out.push(m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2], m.ny[k], m.nz[k]); return out; };
/* The real thing: paints the 2048 x 2048 sheet in bands and packs the ZIP the game expects. */
const paintSheet = async (bitmap, o, tick) => {
  const S = 2048, BAND = 128, tga = new Uint8Array(18 + S * S * 4); tga[2] = 2; tga[13] = 8; tga[15] = 8; tga[16] = 32; tga[17] = 8;
  const c = document.createElement('canvas'); c.width = S; c.height = BAND + 2; const x = c.getContext('2d', { willReadFrequently: true }), ROWS = BAND + 2, data = new Uint8ClampedArray(S * ROWS * 12), rgba = new Uint8ClampedArray(S * ROWS * 4);
  const plans = o.ops.map((op) => (op.strokes ? paintPlan(op.strokes) : null));
  const ln = o.lines && o.lines.size === S ? { lines: o.lines.full, grime: o.lines.fullGrime, k: 2048 } : o.lines ? { lines: o.lines.lines, grime: o.lines.grime, k: 1024 } : null;
  for (let y = 0; y < S; y += BAND) {
    for (let t = 0; t < 3; t++) { x.clearRect(0, 0, S, ROWS); x.drawImage(bitmap, 0, t * S - y + 1 - 2 * t * S); data.set(x.getImageData(0, 0, S, ROWS).data, t * S * ROWS * 4); }
    const m = decodeMap(data, S, ROWS, 3, AIR.step.sheet);
    if (ln) { const f = S / ln.k; for (let k = 0; k < m.n; k++) { const i = m.idx[k]; m.uv[k] = Math.floor(Math.max(0, Math.min(S - 1, y - 1 + Math.floor(i / S))) / f) * ln.k + Math.floor((i % S) / f); } }
    paintMap(m, { ...o, belly: baseLayer(m, o.bellyOptions), ops: o.ops.map((op, n) => (op.strokes ? { ...op, paint: rasterPaint(m, plans[n], new Uint8ClampedArray(m.n * 4)) } : op.options ? { ...op, camo: camoLayer(m, op.options) } : op)), weather: o.world ? weatherLayer(m, o.world) : null, lines: ln }, rgba);
    for (let j = 0; j < BAND; j++) { let q = 18 + (S - 1 - y - j) * S * 4; for (let i = 0; i < S; i++, q += 4) { const e = ((j + 1) * S + i) * 4; tga[q] = rgba[e + 2]; tga[q + 1] = rgba[e + 1]; tga[q + 2] = rgba[e]; tga[q + 3] = 255; } }
    tick((y + BAND) / S); await new Promise((ok) => setTimeout(ok, 0));
  }
  return tga;
};
/* Reads back a project file that makeZip wrote. */
const readZip = async (buf) => {
  const v = new DataView(buf), u = new Uint8Array(buf), out = {}, bad = () => new Error('This is not a WingPainter project.'); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  let p = v.getUint32(e + 16, true); const count = Math.min(200, v.getUint16(e + 10, true));
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw bad(); const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + n)), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u.slice(from, from + size);
    out[name] = how === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
};
const crc32 = (d) => { const t = crc32.t || (crc32.t = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; })); let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = t[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const makeZip = async (files) => {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0; const now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const [name, data] of files) {
    const n = enc.encode(name), crc = crc32(data), z = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const head = (sig, extra) => { const b = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0; const u2 = (v) => { b.setUint16(p, v, true); p += 2; }, u4 = (v) => { b.setUint32(p, v >>> 0, true); p += 4; }; u4(sig); if (extra) u2(20); u2(20); u2(0x800); u2(8); u2(time); u2(date); u4(crc); u4(z.length); u4(data.length); u2(n.length); u2(0); if (extra) { u2(0); u2(0); u2(0); u4(0); u4(at); } return new Uint8Array(b.buffer); };
    dir.push(head(0x02014b50, true), n); parts.push(head(0x04034b50, false), n, z); at += 30 + n.length + z.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
};
/* Where the underside colour stops on the sides of the body: the height of that edge for each point along the aircraft. */
const EDGES = ['Straight', 'Curved', 'Wavy', 'Zigzag', 'Stepped', 'Ragged'];
const edgeLine = (b, n) => {
  const E = AIR.edge, base = E.low + E.span * b.height, a = (b.depth / 100) * 0.4, L = 1.7 * (b.length / 100), o = 37.3;
  return {
    Straight: () => base,
    Curved: (x) => base + a * (x < E.curve[0] ? E.curve[1] : E.curve[2]) * ((x - E.curve[0]) / E.curve[3]) ** 2,
    Wavy: (x) => base + a * (0.85 * Math.sin((x * 6.2832) / L) + 0.5 * n(x / L + o, 0.3, 0.7)),
    Zigzag: (x) => base + a * (4 * Math.abs((((x / L) % 1) + 1) % 1 - 0.5) - 1),
    Stepped: (x) => base + a * (Math.round((n.hash(Math.floor((x * 3.2) / L), 5, 9) / 255) * 4) / 2 - 1),
    Ragged: (x, z) => { const s = z < 0 ? 3.1 : 8.7; return base + a * (1.5 * n((x * 1.3) / L + o, s, 0.4) + 0.9 * n((x * 3.7) / L, s, 5.2) + 0.5 * n((x * 9.1) / L, s, 9.6)); }
  }[b.shape];
};
/* The underside colour goes only where the aircraft is really seen from below, so it never shows as thin lines on top. Pieces whose place is not known for certain (belly 2) never take it. */
const belowFn = (m, b) => {
  const grain = makeNoise(mulberry((b.seed * 31 + 11) | 0)), line = edgeLine(b, grain), soft = b.soft * 0.006, half = AIR.edge.half;
  const wing = AIR.edge.wing;
  /* The sides of what hangs under the wing go with the underside too. */
  return (k, x, y, z) => b.on && (m.belly[k] === 1 || (wing && m.belly[k] === 0 && m.ny[k] < 0.45 && wing(x, y, Math.abs(z))) || (m.belly[k] === 0 && y < 0.7 && Math.abs(z) < half && m.ny[k] < 0.45 && y < line(x, z) + (soft ? (grain.hash(Math.floor(x * 125), Math.floor(y * 125), Math.floor(z * 125)) / 255 - 0.5) * soft : 0)));
};
/* Asks "which colour?" for every point. Smooth edges: a pixel on the border between two colours takes four samples and keeps their mix. */
const sampleLayer = (m, at) => {
  const N = m.n, one = new Uint8Array(N), quad = new Uint32Array(N), W = m.W, p = m.p;
  for (let k = 0; k < N; k++) one[k] = at(k, p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
  const next = (k, d) => { const j = m.idx[k] + d; const q = j < 0 || j >= m.at.length ? -1 : m.at[j]; if (q < 0) return -1; const a = p[q * 3] - p[k * 3], b = p[q * 3 + 1] - p[k * 3 + 1], c = p[q * 3 + 2] - p[k * 3 + 2]; return a * a + b * b + c * c < m.step * m.step * 9 ? q : -1; };
  for (let k = 0; k < N; k++) {
    const c = one[k], l = next(k, -1), g = next(k, 1), u = next(k, -W), d = next(k, W);
    if ((l < 0 || one[l] === c) && (g < 0 || one[g] === c) && (u < 0 || one[u] === c) && (d < 0 || one[d] === c)) { quad[k] = c * 0x01010101; continue; }
    const v = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 3; i++) { const h = p[k * 3 + i]; v[i] = g >= 0 ? p[g * 3 + i] - h : l >= 0 ? h - p[l * 3 + i] : 0; v[i + 3] = d >= 0 ? p[d * 3 + i] - h : u >= 0 ? h - p[u * 3 + i] : 0; }
    let q = 0; for (let j = 0; j < 4; j++) { const a = j & 1 ? 0.27 : -0.27, b = j & 2 ? 0.27 : -0.27; q |= at(k, p[k * 3] + a * v[0] + b * v[3], p[k * 3 + 1] + a * v[1] + b * v[4], p[k * 3 + 2] + a * v[2] + b * v[5]) << (j * 8); } quad[k] = q;
  }
  return quad;
};
/* Colour codes: 0 to 3 are the camouflage colours, 254 the underside, 255 nothing (what is below shows). */
const baseLayer = (m, belly) => { const below = belowFn(m, belly); return sampleLayer(m, (k, x, y, z) => (below(k, x, y, z) ? 254 : 255)); };
const camoLayer = (m, o) => { const f = patternFn(o.pattern, o.seed), s = 1 / o.size, inArea = AREAS[o.area], below = o.belly.cover ? () => false : belowFn(m, o.belly); return sampleLayer(m, (k, x, y, z) => (!inArea(x, y, z, m.area[k]) ? 255 : below(k, x, y, z) ? 254 : f(x * s, y * s, z * s))); };
/* Free painting. A stroke is a tool, a colour and a path of points on the skin: { t: 'brush' | 'air' | 'erase', c, r, s: soft edge 0 to 1, a: strength 0 to 1, m: both sides, p: [x, y, z, ny, nz, starts a new line, ...] }.
   A 'fill' covers an area, and a 'group' is a whole layer merged into this one. Strokes keep their shape at any resolution and cross from one part to the next. */
const PAINT_CELL = 0.25, paintCell = (x, y, z) => ((Math.floor(x / PAINT_CELL) + 64) << 14) | ((Math.floor(y / PAINT_CELL) + 64) << 7) | (Math.floor(z / PAINT_CELL) + 64);
const sprayGrain = makeNoise(mulberry(99));
/* Brush tips. Each one is a mask that lives on the skin itself, so its marks keep their real size in every view. e is 1 on the path and 0 at the rim, v runs across the stroke and w across the airflow. */
const TIPS = (() => {
  const n = makeNoise(mulberry(41)), st = (a, b, q) => { q = Math.max(0, Math.min(1, (q - a) / (b - a))); return q * q * (3 - 2 * q); }, lim = (a, b, q) => Math.max(a, Math.min(b, q));
  const drops = (x, w, c, k, e) => { const X = Math.floor(x / c), W = Math.floor(w / c); if (n.hash(X + k, W, 5) / 255 > 0.08 + 0.6 * e * e) return 0; const h = (i) => n.hash(X + k + i, W + i * 3, i) / 255, q = h(11), rad = c * (0.1 + 0.32 * q * q), stretch = 0.75 + 0.5 * h(61); return st(rad, rad * 0.65, Math.hypot((x - (X + 0.36 + 0.28 * h(23)) * c) * stretch, w - (W + 0.36 + 0.28 * h(37)) * c)); };
  return {
    'Dry brush': (x, y, z, e, v, w, r, k) => { const f = lim(28, 125, 9 / r); return st(-0.02, 0.2, n(v * f, (x + z) * 1.6, k) + 0.45 * n(v * f * 2.2, (x + z) * 3.5, k + 5) + (e - 0.42) * 0.55); },
    Sponge: (x, y, z, e, v, w, r, k) => { const a = lim(12, 42, 2.4 / r); return st(0.02, 0.2, n(x * a + k, y * a, z * a) + 0.65 * n(x * a * 2.7, y * a * 2.7 + k, z * a * 2.7) + (e - 0.42) * 0.8); },
    Splatter: (x, y, z, e, v, w, r, k) => { const c = lim(0.03, 0.12, r * 0.36); return Math.max(drops(x, w, c, k, e), drops(x + 0.4, w, c * 0.55, k + 9, e), drops(x + 0.9, w, c * 0.3, k + 21, e * 0.9)); },
    Chips: (x, y, z, e, v, w, r, k) => { const a = lim(22, 62, 4 / r), t = 0.5 - 0.42 * e; return st(t, t + 0.07, n(x * a + k, y * a, z * a) + 0.55 * Math.abs(n(x * a * 2.1, y * a * 2.1 + k, z * a * 2.1)) + 0.25 * n(x * 6, y * 6, z * 6 + k)); },
    Scratches: (x, y, z, e, v, w, r, k) => { const one = (g, h) => (1 - st(0.015, 0.06, Math.abs(n(x * 2.4 + k, w * g + x * h, k + g)))) * st(0, 0.2, n(x * 5 + g, w * 20, k) + (e - 0.45) * 0.7); return Math.max(one(34, 1.5), one(52, -4)); },
    Streaks: (x, y, z, e, v, w, r, k) => st(-0.05, 0.55, n(x * 0.9 + k, w * 46, 7) + 0.5 * n(x * 2.2, w * 105, k) + (e - 0.38) * 0.75),
    Grime: (x, y, z, e, v, w, r, k) => e * e * (3 - 2 * e) * lim(0, 1, 0.5 + 1.1 * n(x * 7 + k, y * 7, z * 7) + 0.7 * n(x * 21, y * 21 + k, z * 21))
  };
})();
const tipEdge = (e) => { const q = Math.min(1, e / 0.14); return q * q * (3 - 2 * q); };
/* How much one stroke covers a point at distance d from its path. */
const cover = (q, step, d, x, y, z, v, w) => {
  const r = q.r; if (d >= r) return 0; if (q.t === 'air') { const f = 1 - d / r; return Math.min(1, f * f * (3 - 2 * f) * (0.75 + 0.5 * (sprayGrain.hash(Math.floor(x * 110), Math.floor(y * 110), Math.floor(z * 110)) / 255))); }
  const tip = q.b && TIPS[q.b]; if (tip) { const e = 1 - d / r; return tip(x, y, z, e, v, w, r, q.k || 0) * tipEdge(e); }
  const f = Math.min(1, (r - d) / Math.max(r * q.s, Math.min(step, r))); return f * f * (3 - 2 * f);
};
/* Distance to a segment; across keeps how far to one side the point lies. */
let across = 0;
const segDistance = (S, e, x, y, z) => { const ax = S[e], ay = S[e + 1], az = S[e + 2], bx = S[e + 3] - ax, by = S[e + 4] - ay, bz = S[e + 5] - az, l = bx * bx + by * by + bz * bz, t = l ? Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / l)) : 0, ex = x - ax - t * bx, ey = y - ay - t * by, ez = z - az - t * bz, ny = S[e + 6], nz = S[e + 7]; across = l > 1e-9 ? ((by * nz - bz * ny) * ex - bx * nz * ey + bx * ny * ez) / Math.sqrt(l) : Math.abs(ny) > Math.abs(nz) ? ez : ey; return Math.hypot(ex, ey, ez); };
/* Path of a stroke as segments: start, end, normal. With m, each one has its twin on the other side. */
const segmentsOf = (q) => {
  const out = [], p = q.p; for (let i = 0; i < p.length; i += 6) { const lone = p[i + 5] && (i + 6 >= p.length || p[i + 11]); if (p[i + 5] && !lone) continue; const j = p[i + 5] ? i : i - 6; out.push(p[j], p[j + 1], p[j + 2], p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4]); if (q.m) out.push(p[j], p[j + 1], -p[j + 2], p[i], p[i + 1], -p[i + 2], p[i + 3], -p[i + 4]); }
  return out;
};
const strokeIndex = (strokes) => {
  const S = [], own = [], cells = new Map(), fills = [];
  strokes.forEach((q, n) => {
    if (q.t === 'fill') { fills.push(n); return; } const g = segmentsOf(q);
    for (let e = 0; e < g.length; e += 8) {
      const id = own.length; own.push(n); for (let i = 0; i < 8; i++) S.push(g[e + i]); const lo = (i) => Math.floor((Math.min(g[e + i], g[e + i + 3]) - q.r) / PAINT_CELL) * PAINT_CELL + 0.01, hi = (i) => Math.max(g[e + i], g[e + i + 3]) + q.r;
      for (let x = lo(0); x <= hi(0) + PAINT_CELL; x += PAINT_CELL) for (let y = lo(1); y <= hi(1) + PAINT_CELL; y += PAINT_CELL) for (let z = lo(2); z <= hi(2) + PAINT_CELL; z += PAINT_CELL) { const c = paintCell(x, y, z), l = cells.get(c); if (l) l.push(id); else cells.set(c, [id]); }
    }
  });
  return { S: Float32Array.from(S), own, cells, fills, colors: strokes.map((q) => (q.c ? rgb(q.c) : [0, 0, 0])), strokes };
};
/* Splits a list where a merged layer sits, and indexes each run once. */
const paintPlan = (strokes) => { const out = []; let run = []; const flush = () => { if (run.length) out.push(strokeIndex(run)); run = []; }; for (const q of strokes) if (q.t === 'group') { flush(); out.push({ group: paintPlan(q.strokes), a: q.a }); } else run.push(q); flush(); return out; };
/* Adds the plan to buf, four bytes per point, colour already multiplied by its coverage. */
const rasterPaint = (m, plan, buf) => {
  for (const g of plan) {
    if (g.group) { const sub = rasterPaint(m, g.group, new Uint8ClampedArray(m.n * 4)); for (let i = 0; i < sub.length; i += 4) { if (!sub[i + 3]) continue; const f = 1 - (sub[i + 3] / 255) * g.a; for (let c = 0; c < 4; c++) buf[i + c] = buf[i + c] * f + sub[i + c] * g.a; } continue; }
    const { S, own, cells, fills, colors, strokes } = g, areas = fills.map((n) => AREAS[strokes[n].area] || AREAS['Whole aircraft']);
    for (let k = 0; k < m.n; k++) {
      if (m.fix[k]) continue; const x = m.p[k * 3], y = m.p[k * 3 + 1], z = m.p[k * 3 + 2], list = cells.get(paintCell(x, y, z)); if (!list && !fills.length) continue;
      const i = k * 4; let R = buf[i], G = buf[i + 1], B = buf[i + 2], A = buf[i + 3], f = 0, now = -1, a = 0;
      const lay = (n, v) => { const q = strokes[n], w = 1 - v; if (q.t === 'erase') { R *= w; G *= w; B *= w; A *= w; } else { const c = colors[n]; R = R * w + c[0] * v; G = G * w + c[1] * v; B = B * w + c[2] * v; A = A * w + 255 * v; } };
      const fillTo = (n) => { while (f < fills.length && fills[f] < n) { if (areas[f](x, y, z, m.area[k])) lay(fills[f], strokes[fills[f]].a); f++; } };
      if (list) for (const id of list) {
        const n = own[id]; if (n !== now) { if (now >= 0 && a) lay(now, a * strokes[now].a); fillTo(n); now = n; a = 0; }
        const e = id * 8; if (m.ny[k] * S[e + 6] + m.nz[k] * S[e + 7] < -0.15) continue; const q = strokes[n], d = segDistance(S, e, x, y, z); if (d >= q.r) continue; const v = cover(q, m.step, d, x, y, z, across, Math.abs(m.ny[k]) > Math.abs(m.nz[k]) ? z : y); if (v > a) a = v;
      }
      if (now >= 0 && a) lay(now, a * strokes[now].a); fillTo(1e9); buf[i] = R; buf[i + 1] = G; buf[i + 2] = B; buf[i + 3] = A;
    }
  }
  return buf;
};
/* The stroke being drawn right now: adds new segments to its coverage and lists the points that changed. */
const growStroke = (m, q, segs, alpha, changed) => {
  for (let e = 0; e < segs.length; e += 8) {
    const lo = [0, 1, 2].map((i) => Math.min(segs[e + i], segs[e + i + 3]) - q.r), hi = [0, 1, 2].map((i) => Math.max(segs[e + i], segs[e + i + 3]) + q.r), p = m.p;
    for (let k = 0, j = 0; k < m.n; k++, j += 3) { const x = p[j]; if (x < lo[0] || x > hi[0]) continue; const z = p[j + 2]; if (z < lo[2] || z > hi[2]) continue; const y = p[j + 1]; if (y < lo[1] || y > hi[1] || m.fix[k] || m.ny[k] * segs[e + 6] + m.nz[k] * segs[e + 7] < -0.15) continue; const d = segDistance(segs, e, x, y, z); if (d >= q.r) continue; const v = cover(q, m.step, d, x, y, z, across, Math.abs(m.ny[k]) > Math.abs(m.nz[k]) ? z : y); if (v > alpha[k]) { alpha[k] = v; changed.push(k); } }
  }
};
/* Decal: art = {W,H,cap,mips}; q = {axis,x,y,z,size,rot,both,mirror}. Returns the art coordinate for a point, or null. */
const decalAt = (q, art, x, y, z, ny, nz) => {
  const lone = Math.abs(q.z) < 0.3 && q.axis !== 'side', c = Math.cos((q.rot * Math.PI) / 180), t = Math.sin((q.rot * Math.PI) / 180), u0 = art.cap / q.size, side = q.axis === 'side';
  const reach = 0.38 + Math.max(0, Math.min(0.5, (q.size - 1.2) * 0.45)), home = q.z < 0 ? -1 : 1;
  for (let i = 0; i < (q.both && !lone ? 2 : 1); i++) {
    const s = i ? -home : home, z0 = s * Math.abs(q.z); let du, dv;
    if (side) { if (nz * s < 0.12 || Math.abs(z - z0) > reach) continue; du = s * (x - q.x); dv = y - q.y; }
    else { if (Math.abs(y - q.y) > 0.8 || (q.axis === 'top' ? ny < 0.45 : ny > -0.45)) continue; du = (q.axis === 'top' ? 1 : -1) * (z - z0); dv = x - q.x; }
    let a = (du * c - dv * t) * u0 + art.W / 2; const b = (-du * t - dv * c) * u0 + art.H / 2; if (i && q.mirror) a = art.W - a;
    if (a > -1 && b > -1 && a < art.W + 1 && b < art.H + 1) return [a, b];
  }
  return null;
};
/* Smaller copies of an image, so it stays clean when many of its pixels fall on one pixel of the sheet. */
const makeArt = (canvas, cap) => {
  const W = canvas.width, H = canvas.height, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data; let l = { W, H, d: new Uint8ClampedArray(W * H * 4) }; const mips = [l];
  for (let i = 0; i < W * H * 4; i += 4) { const a = d[i + 3] / 255; l.d[i] = d[i] * a; l.d[i + 1] = d[i + 1] * a; l.d[i + 2] = d[i + 2] * a; l.d[i + 3] = d[i + 3]; }
  while (l.W > 8 && l.H > 8) { const w = l.W >> 1, h = l.H >> 1, n = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { const i = (y * 2 * l.W + x * 2) * 4 + c; n[(y * w + x) * 4 + c] = (l.d[i] + l.d[i + 4] + l.d[i + l.W * 4] + l.d[i + l.W * 4 + 4]) / 4; } l = { W: w, H: h, d: n }; mips.push(l); }
  return { W, H, cap, mips };
};
const pickArt = (l, a, b, out) => {
  a -= 0.5; b -= 0.5; const X = Math.floor(a), Y = Math.floor(b), fx = a - X, fy = b - Y; out[0] = out[1] = out[2] = out[3] = 0;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= l.W || y >= l.H) continue; const w = (i ? fx : 1 - fx) * (j ? fy : 1 - fy), e = (y * l.W + x) * 4; out[0] += l.d[e] * w; out[1] += l.d[e + 1] * w; out[2] += l.d[e + 2] * w; out[3] += l.d[e + 3] * w; }
};
/* ops run from the bottom layer to the top: 'weather', { camo }, { paint } or a list of decals. With only, repaints just those points. */
const paintMap = (m, o, out, only) => {
  const camo = o.camo.map(rgb), base = rgb(o.base), under = rgb(o.under), hot = [236, 190, 84], w = o.weather, wa = o.amounts, ln = o.lines, px = [0, 0, 0, 0];
  const ops = o.ops.map((op) => (!Array.isArray(op) ? op : op.map((q) => { const u0 = q.art.cap / q.size, lv = Math.max(0, Math.min(q.art.mips.length - 1, Math.round(Math.log2(Math.max(1, u0 * m.step))))); return { q, level: q.art.mips[lv], k: q.art.mips[lv].W / q.art.W, kh: q.art.mips[lv].H / q.art.H, r: Math.hypot(q.art.W, q.art.H) / 2 / u0 + 0.05, edge: (0.028 * q.art.cap) / q.size }; })));
  for (let e = 0, end = only ? only.length : m.n; e < end; e++) {
    const k = only ? only[e] : e, i = m.idx[k] * 4, sh = m.sh[k]; out[i + 3] = m.al[k];
    if (m.fix[k]) { const v = sh * 255; out[i] = v * 0.94; out[i + 1] = v * 0.98; out[i + 2] = v; continue; }
    let R = base[0], G = base[1], B = base[2]; const h = o.belly[k]; if (h !== 0xffffffff) { let n = 0; for (let t = 0; t < 32; t += 8) if (((h >>> t) & 255) === 254) n += 0.25; R += (under[0] - R) * n; G += (under[1] - G) * n; B += (under[2] - B) * n; }
    const x = m.p[k * 3], y = m.p[k * 3 + 1], z = m.p[k * 3 + 2]; let hotEdge = false;
    for (const op of ops) {
      if (op.camo) {
        const u = op.camo[k], j = u & 255, ca = op.opacity; if (u === j * 0x01010101) { if (j < 254) { const c = camo[j]; R += (c[0] - R) * ca; G += (c[1] - G) * ca; B += (c[2] - B) * ca; } continue; }
        let r = 0, g = 0, b = 0; for (let t = 0; t < 32; t += 8) { const q = (u >>> t) & 255, c = q < 254 ? camo[q] : q === 254 ? under : null; r += c ? c[0] : R; g += c ? c[1] : G; b += c ? c[2] : B; } R += (r / 4 - R) * ca; G += (g / 4 - G) * ca; B += (b / 4 - B) * ca; continue;
      }
      if (op.paint) {
        const e = k * 4; let r = op.paint[e], g = op.paint[e + 1], b = op.paint[e + 2], a = op.paint[e + 3]; if (op.live && op.live.alpha[k]) { const v = op.live.alpha[k] * op.live.a, f = 1 - v, c = op.live.color; r *= f; g *= f; b *= f; a *= f; if (c) { r += c[0] * v; g += c[1] * v; b += c[2] * v; a += 255 * v; } }
        if (a) { const f = 1 - (a / 255) * op.opacity; R = R * f + r * op.opacity; G = G * f + g * op.opacity; B = B * f + b * op.opacity; } continue;
      }
      if (op !== 'weather') {
        for (const { q, level, k: kw, kh, r, edge } of op) {
          if (x - q.x > r || q.x - x > r) continue; const h = decalAt(q, q.art, x, y, z, m.ny[k], m.nz[k]); if (!h) continue;
          pickArt(level, h[0] * kw, h[1] * kh, px); const a = 1 - (px[3] / 255) * q.opacity; R = R * a + px[0] * q.opacity; G = G * a + px[1] * q.opacity; B = B * a + px[2] * q.opacity;
          if (q.hot && (h[0] < edge || h[1] < edge || h[0] > q.art.W - edge || h[1] > q.art.H - edge)) hotEdge = true;
        }
      } else if (w) {
        const fa = (w.fade[k] / 255) * wa.fading * 0.5, l = 0.3 * R + 0.59 * G + 0.11 * B; R += (l * 0.45 + R * 0.55 + (232 - l) * 0.38 - R) * fa; G += (l * 0.45 + G * 0.55 + (230 - l) * 0.38 - G) * fa; B += (l * 0.45 + B * 0.55 + (224 - l) * 0.38 - B) * fa;
        const j2 = ln ? (ln.grime[m.uv[k]] || 0) / 255 : 0, di = Math.min(0.85, ((w.dirt[k] / 255) * 0.95 + j2 * 0.4) * wa.dirt); R += (50 - R) * di; G += (43 - G) * di; B += (34 - B) * di;
        if (ln) { const v = 1 - 0.75 * Math.min(1, ((ln.lines[m.uv[k]] || 0) / 255) * wa.lines); R *= v; G *= v; B *= v; }
        const so = (w.soot[k] / 255) * wa.soot * 0.88; R += (24 - R) * so; G += (23 - G) * so; B += (23 - B) * so;
      }
    }
    if (hotEdge) [R, G, B] = hot;
    out[i] = R * sh; out[i + 1] = G * sh; out[i + 2] = B * sh;
  }
};
