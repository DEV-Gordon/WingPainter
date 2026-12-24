/* Runs the design's own screens on React: reads each <template>, fills its {{ holes }} and handles sc-if and sc-for. */
const NAMES = { class: 'className', for: 'htmlFor', maxlength: 'maxLength', onclick: 'onClick', onchange: 'onChange', onpointerdown: 'onPointerDown', onpointermove: 'onPointerMove', onpointerup: 'onPointerUp', onpointercancel: 'onPointerCancel', onpointerleave: 'onPointerLeave', onwheel: 'onWheel', onkeydown: 'onKeyDown', oncontextmenu: 'onContextMenu', ondragover: 'onDragOver', ondragstart: 'onDragStart', ondragleave: 'onDragLeave', ondrop: 'onDrop', readonly: 'readOnly' };
const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g, WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/;
const look = (path, scope) => path === 'true' ? true : path === 'false' ? false : path.split('.').reduce((v, k) => (v == null ? v : v[k]), scope);
const reader = (text) => { const w = WHOLE.exec(text); if (w) return (s) => look(w[1], s); return text.includes('{{') ? (s) => text.replace(HOLE, (_, p) => look(p, s) ?? '') : () => text; };
const styleOf = (css) => { const o = {}; let depth = 0, part = ''; for (const c of css + ';') { if (c === '(') depth++; if (c === ')') depth--; if (c === ';' && !depth) { const i = part.indexOf(':'); if (i > 0) { const k = part.slice(0, i).trim(); o[k.startsWith('--') ? k : k.replace(/^-/, '').replace(/^(webkit)/, 'Webkit').replace(/-([a-z])/g, (_, x) => x.toUpperCase())] = part.slice(i + 1).trim(); } part = ''; } else part += c; } return o; };
const compile = (node) => {
  if (node.nodeType === 3) { if (!node.data.trim() && node.data.includes('\n')) return null; const f = reader(node.data); return (s) => { const v = f(s); return v == null || typeof v === 'boolean' ? '' : String(v); }; }
  if (node.nodeType !== 1) return null;
  const tag = node.localName, kids = [...node.childNodes].map(compile).filter(Boolean), children = (s) => kids.map((k) => k(s));
  if (tag === 'sc-if') { const f = reader(node.getAttribute('value')); return (s) => (f(s) ? React.createElement(React.Fragment, null, ...children(s)) : null); }
  if (tag === 'sc-for') { const f = reader(node.getAttribute('list')), as = node.getAttribute('as'); return (s) => React.createElement(React.Fragment, null, ...(f(s) || []).map((item) => React.createElement(React.Fragment, null, ...children(Object.assign(Object.create(s), { [as]: item }))))); }
  const attrs = [...node.attributes].map((a) => [a.name === 'style' ? 'style' : NAMES[a.name] || (/^(aria-|data-)/.test(a.name) ? a.name : a.name.replace(/-([a-z])/g, (_, x) => x.toUpperCase())), reader(a.value)]);
  return (s) => { const p = {}; for (const [k, f] of attrs) { const v = f(s); p[k] = k === 'style' ? styleOf(v) : v; } return React.createElement(tag, p, ...children(s)); };
};
const screens = {};
class DCLogic extends React.Component { render() { return screens[this.constructor.screen](this.renderVals()); } }
const screen = (name, Logic) => { const root = [...document.getElementById(name).content.childNodes].map(compile).filter(Boolean); screens[name] = (s) => React.createElement(React.Fragment, null, ...root.map((r) => r(s))); Logic.screen = name; return Logic; };
/* What the editor needs from the page: its maps, a place to remember the project, and permission to save files. */
const box = new Promise((ok) => { try { const q = indexedDB.open('artplane', 1); q.onupgradeneeded = () => q.result.createObjectStore('kept'); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch (e) { ok(null); } });
const PLATFORMS = '../../public/platforms/';
window.ARTPLANE = {
  dark: () => document.documentElement.dataset.look !== 'light',
  keepLook: (dark) => { try { localStorage.setItem('artplane-look', dark ? 'dark' : 'light'); } catch (e) { /* only for this visit */ } },
  aircraft: () => location.hash.split('/')[1] || 'su-25',
  /* Opens a project from the first screen, on the aircraft it was made for. */
  bring: async (f) => { let id = 'su-25'; try { id = JSON.parse(new TextDecoder().decode((await readZip(await f.arrayBuffer()))['project.json'])).aircraft || id; } catch (e) { /* the editor explains what is wrong */ } window.ARTPLANE.pending = f; location.hash = AIRCRAFT[id] ? 'editor/' + id : 'editor'; },
  map: (k) => PLATFORMS + k + '.webp',
  get: async (k) => { const db = await box; return db && new Promise((ok) => { const q = db.transaction('kept').objectStore('kept').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); },
  put: async (k, v) => { const db = await box; if (!db) return; try { db.transaction('kept', 'readwrite').objectStore('kept').put(v, k); } catch (e) { console.warn('Not remembered', e); } },
  /* Forgets a started skin and the images only it used. Panel lines stay: they belong to the aircraft, not to the skin. */
  forget: async (slot, others) => { const { get } = window.ARTPLANE, used = (d) => ((d && d.Insignias) || []).map((i) => i.src).filter((k) => k.startsWith('img:')), mine = used(await get(slot)), kept = (await Promise.all(others.map(get))).flatMap(used), db = await box; return db && new Promise((ok, no) => { const t = db.transaction('kept', 'readwrite'), st = t.objectStore('kept'); st.delete(slot); for (const k of mine) if (!kept.includes(k)) st.delete(k); t.oncomplete = () => ok(true); t.onerror = t.onabort = () => no(t.error); }); },
  saver: async () => { const d = window.claude && window.claude.use ? await window.claude.use('downloads') : null; return d ? (filename, data) => d.save({ filename, data }) : (filename, data) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }; }
};
