"""Gives an own shape the texture coordinates of the game's sheet, so paint lands in its place.
The shape itself is not touched: the guide (a mesh taken from the game) is only asked where each point is on the sheet."""
from pathlib import Path
import sys, json, struct, importlib, numpy as np, cv2, trimesh
from collections import defaultdict
from scipy.spatial import cKDTree
from solid import within
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
SIZE = 2048; NW = .25; EDGE = .045; PIXELS = 4.


def guide(path):
    s = trimesh.load(path, process=False); V = []; U = []; L = []; k = 0
    for n, g in s.geometry.items():
        T = np.asarray(g.vertices)[g.faces]; a = np.linalg.norm(np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]), axis=1); ok = a > 1e-9
        if n.startswith('paint'):
            u = np.asarray(g.visual.uv).copy(); u[:, 1] = 1 - u[:, 1]; u *= SIZE; uv = u[g.faces]
            key = np.round(np.c_[np.asarray(g.vertices)*2e3, u*8]).astype(int); inv = np.unique(key, axis=0, return_inverse=True)[1].ravel(); F = inv[g.faces]; m = inv.max()+1
            sg = np.sign((uv[:, 1, 0]-uv[:, 0, 0])*(uv[:, 2, 1]-uv[:, 0, 1])-(uv[:, 2, 0]-uv[:, 0, 0])*(uv[:, 1, 1]-uv[:, 0, 1])).astype(int); lab = np.zeros(len(F), int)
            for w in (1, -1, 0):
                f = F[sg == w]
                if len(f):
                    c = connected_components(coo_matrix((np.ones(len(f)*2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (m, m)))[1][f[:, 0]]; lab[sg == w] = k + np.unique(c, return_inverse=True)[1]; k = lab.max()+1
        else: uv = np.zeros((len(T), 3, 2)); lab = np.full(len(T), -1 if n.startswith('glass') else -2)
        V.append(T[ok]); U.append(uv[ok]); L.append(lab[ok])
    V, U, L = map(np.concatenate, (V, U, L)); N = np.cross(V[:, 1]-V[:, 0], V[:, 2]-V[:, 0]); A = np.linalg.norm(N, axis=1); return V, U, L, N/A[:, None], A/2


def visible(T, px=70, dirs=90):
    """Triangles that can be seen from some direction, and the ones next to them."""
    from raster import raster, axes
    s = np.zeros(len(T), bool); i = np.arange(dirs)+.5; ph, th = np.arccos(1-2*i/dirs), np.pi*(1+5**.5)*i; c = T.reshape(-1, 3).mean(0)
    for a, b in zip(ph, th):
        r, u, d = axes((np.cos(b)*np.sin(a), np.cos(a), np.sin(b)*np.sin(a))); q = (T-c)@np.stack([r, -u, d], 1); q[..., :2] = q[..., :2]*px+[700, 700]; k = raster(q.astype(np.float32), 1400, 1400)[1]; s[k[k >= 0]] = True
    g = T.mean(1); return s | (cKDTree(g[s]).query(g)[0] < .05)


def cut(T, n, c, d):
    """Splits the triangles that the plane n.p = d goes through."""
    s = T@n - d; s[np.abs(s) < 1e-6] = 0; x = (s.max(1) > 0) & (s.min(1) < 0) & c; out = [T[~x]]; who = [np.where(~x)[0]]
    for i in np.where(x)[0]:
        t, v = T[i], s[i]
        for sg in (1, -1):
            p = []
            for a in range(3):
                b = (a+1) % 3
                if v[a]*sg >= 0: p.append(t[a])
                if v[a]*v[b] < 0: p.append(t[a] + (t[b]-t[a])*v[a]/(v[a]-v[b]))
            for k in range(1, len(p)-1): out.append(np.array([[p[0], p[k], p[k+1]]])); who.append([i])
    return np.concatenate(out), np.concatenate(who)


def main(name, path, out):
    shape = importlib.import_module(name).s; P = shape.parts; V, U, L, N, A = guide(path); rng = np.random.default_rng(0)
    area = np.bincount(L[L >= 0], A[L >= 0]); good = (L >= 0) & (area[np.maximum(L, 0)] > float(sys.argv[4] if len(sys.argv) > 4 else .06)); V, U, L, N, A = V[good], U[good], L[good], N[good], A[good]
    k = np.repeat(np.arange(len(A)), np.maximum(1, (A*4000).astype(int))); q = np.sqrt(rng.random(len(k))); r = rng.random(len(k)); W = np.c_[1-q, q*(1-r), q*r]
    X = (V[k]*W[..., None]).sum(1); XU = (U[k]*W[..., None]).sum(1); XN = N[k]; XL = L[k]; tree = cKDTree(np.c_[X, XN*NW]); sub = {}
    print(name, 'islands', len(np.unique(L)), 'samples', len(X))
    def near(l):
        if l not in sub: m = np.where(XL == l)[0]; sub[l] = (cKDTree(np.c_[X[m], XN[m]*NW]), m)
        return sub[l]
    masks = {}
    def snap(l, u):
        """Keeps a point inside its own piece of the sheet."""
        if l not in masks:
            t = U[L == l]; o = np.floor(t.reshape(-1, 2).min(0)).astype(int) - 3; w, h = np.ceil(t.reshape(-1, 2).max(0)).astype(int) - o + 4; im = np.zeros((h, w), np.uint8)
            for x in t: cv2.fillConvexPoly(im, np.round((x-o-.5)*16).astype(np.int32), 1, shift=4)
            e = cv2.erode(im, np.ones((3, 3), np.uint8)); im = e if e.sum() > .5*im.sum() else im
            _, lb = cv2.distanceTransformWithLabels(1-im, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); yx = np.argwhere(im > 0); at = np.zeros(lb.max()+1, int); at[lb[im > 0]] = np.arange(len(yx)); masks[l] = (o, im, lb, yx, at)
        o, im, lb, yx, at = masks[l]; p = np.floor(u-o).astype(int); c = np.clip(p, 0, [im.shape[1]-1, im.shape[0]-1]); bad = (c != p).any(1) | (im[c[:, 1], c[:, 0]] == 0); u = u.copy()
        if bad.any(): u[bad] = yx[at[lb[c[bad, 1], c[bad, 0]]]][:, ::-1] + o + .5
        return u
    def uvat(p, n, l, K=24):
        t, m = near(l); d, j = t.query(np.c_[p, n*NW], k=min(K, len(m))); j = m[j].reshape(len(p), -1); d = d.reshape(len(p), -1); a, b = X[j], XU[j]; w = 1/(d+.015)**2; w /= w.sum(1, keepdims=True)
        ca, cb = (a*w[..., None]).sum(1), (b*w[..., None]).sum(1); a = a-ca[:, None]; b = b-cb[:, None]; H = np.einsum('nk,nki,nkj->nij', w, a, a); H += np.eye(3)*(np.trace(H, axis1=1, axis2=2)*.01+1e-9)[:, None, None]
        return cb + np.einsum('ni,nij->nj', p-ca, np.linalg.solve(H, np.einsum('nk,nki,nkj->nij', w, a, b)))
    q_ = U[L >= 0]; e1, e2 = q_[:, 1]-q_[:, 0], q_[:, 2]-q_[:, 0]; ppm = float(np.median(np.sqrt(np.abs(e1[:, 0]*e2[:, 1]-e1[:, 1]*e2[:, 0])/2/np.maximum(A[L >= 0], 1e-9))))      # pixels per metre
    def one_side(t, n, l):
        """A piece of the sheet can fold back on itself (left and right belly). Every triangle stays on the side of its centre."""
        o = np.zeros((len(t), 3, 2)); c = t.mean(1)
        for i in np.unique(l):
            w = np.where(l == i)[0]; tr, m = near(i); a = m[tr.query(np.c_[c[w], n[w]*NW])[1]]
            for v in range(3):
                p = t[w, v]; d, j = tr.query(np.c_[p, n[w]*NW], k=min(60, len(m))); j = m[j].reshape(len(w), -1); d = d.reshape(len(w), -1); x, y = X[j], XU[j]
                ok = np.linalg.norm(y-XU[a][:, None], axis=2) < 2.2*ppm*np.linalg.norm(x-X[a][:, None], axis=2)+8; q = ok/(d+.015)**2 + 1e-9; q /= q.sum(1, keepdims=True); ca, cb = (x*q[..., None]).sum(1), (y*q[..., None]).sum(1); x = x-ca[:, None]; y = y-cb[:, None]
                H = np.einsum('nk,nki,nkj->nij', q, x, x); H += np.eye(3)*(np.trace(H, axis1=1, axis2=2)*.03+1e-7)[:, None, None]; o[w, v] = cb + np.einsum('ni,nij->nj', p-ca, np.linalg.solve(H, np.einsum('nk,nki,nkj->nij', q, x, y)))
        return o
    def label(p, n, K=12):
        d, j = tree.query(np.c_[p, n*NW], k=K); l = XL[j]; w = 1/(d+.012)**1.5; sc = np.stack([(w*(l == l[:, [i]])).sum(1) for i in range(K)], 1); return l[np.arange(len(l)), sc.argmax(1)]
    def uvs(p, n, l):
        o = np.zeros((len(p), 2))
        for i in np.unique(l):
            if i >= 0: m = l == i; o[m] = uvat(p[m], n[m], i)
        return o
    B = np.array([[1/3, 1/3, 1/3], [.88, .06, .06], [.06, .88, .06], [.06, .06, .88], [.47, .47, .06], [.06, .47, .47], [.47, .06, .47]])
    res = {'paint': [[], [], []], 'glass': [[], [], []], 'dark': [[], [], []]}; stats = []; off = []
    def corner(nm, t):
        """Normals of the volume itself, where the piece is one; the rest are worked out from the faces."""
        if nm not in getattr(shape, 'normals', {}) or not len(t): return np.full(t.shape, np.nan)
        n = shape.normals[nm](t.reshape(-1, 3)).reshape(-1, 3, 3); g = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0]); g /= np.maximum(np.linalg.norm(g, axis=1), 1e-12)[:, None]; n[(n*g[:, None]).sum(2) < .75] = np.nan; return n
    def put(k, nm, t, u): res[k][0].append(t); res[k][1].append(u); res[k][2].append(corner(nm, t))
    for nm, kind, Vp, F in P:
        T = Vp[F]; n = np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]); l = np.linalg.norm(n, axis=1); ok = l > 1e-8; T, n, a = T[ok], n[ok]/l[ok, None], l[ok]/2
        if kind == 'dark': put('dark', nm, T, np.zeros((len(T), 3, 2))); continue
        for g in getattr(shape, 'inside', []):          # the inside of intakes and exhausts, from a clean line behind the lip
            if g['part'] != nm: continue
            for o, d in g['planes']:
                for w in ((1, -1) if abs(d[2]) > 1e-6 else (1,)): e = d*[1, 1, w]; T, who = cut(T, e, (T[..., 2].mean(1)*w >= 0) | (w == 1 and abs(d[2]) < 1e-6), float((o*[1, 1, w])@e)); n = n[who]
            dk = within(g, T.mean(1)); put('dark', nm, T[dk], np.zeros((int(dk.sum()), 3, 2))); T, n = T[~dk], n[~dk]
        gl = np.zeros(len(T), bool)
        for part, poly, za, zb in shape.glass:           # panes of the canopy, drawn on the side view
            if part != nm: continue
            poly = np.array(poly); lo, hi = poly.min(0), poly.max(0)
            planes = [(np.r_[e[1], -e[0], 0], e[1]*p[0]-e[0]*p[1]) for p, e in zip(poly, np.roll(poly, -1, 0)-poly)] + [(np.array([0, 0, 1.]), z) for z in (za, -za, zb, -zb) if 0 < z*z < 4]
            for pn, pd in planes:
                c = (T[..., 0].max(1) > lo[0]) & (T[..., 0].min(1) < hi[0]) & (T[..., 1].max(1) > lo[1]) & (T[..., 1].min(1) < hi[1]); T, who = cut(T, pn, c, pd); n = n[who]; gl = gl[who]
            g = T.mean(1); ok = np.array([cv2.pointPolygonTest((poly*1000).astype(np.float32), (float(x*1000), float(y*1000)), False) > 0 for x, y in g[:, :2]]); gl |= ok & (np.abs(g[:, 2]) > za) & (np.abs(g[:, 2]) < zb)
        put('glass', nm, T[gl], np.zeros((int(gl.sum()), 3, 2))); T, n = T[~gl], n[~gl]; a = np.linalg.norm(np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]), axis=1)/2
        # a gentle fit of the piece on the guide, used only to look up the sheet
        m = max(500, int(a.sum()*300)); j = rng.choice(len(T), m, p=a/a.sum()); q = np.sqrt(rng.random(m)); r = rng.random(m); S0 = (T[j]*np.c_[1-q, q*(1-r), q*r][..., None]).sum(1); Sn = n[j]; c0 = S0.mean(0); Q = np.c_[S0-c0, np.ones(m)]; M = np.c_[np.eye(3), c0]
        if a.sum() > .6 and not nm.startswith(('boom', 'rail', 'nozzle', 'probe', 'tail_pod')):
            for it in range(30):
                Z = Q@M.T; d, g = tree.query(np.c_[Z, Sn*NW]); w = (d < max(.35*.9**it, np.percentile(d, 75))) & ((XN[g]*Sn).sum(1) > .5) & (XL[g] > -2)
                if w.sum() < 60: break
                nr = XN[g]; J = (nr[:, :, None]*Q[:, None, :]).reshape(m, 12)[w]; R0 = np.diag(np.tile([m*.05]*3+[m*.006], 3)); M0 = np.c_[np.eye(3), c0]; M = M + np.linalg.solve(J.T@J + R0, J.T@((X[g]-Z)*nr).sum(1)[w] - R0@(M-M0).ravel()).reshape(3, 4)
        f = lambda p: np.c_[p-c0, np.ones(len(p))]@M.T
        off.append((nm, round(float(np.linalg.norm(f(S0)-S0, axis=1).mean()*100), 1))); Pt, Nt = T, n; keep = []
        for lev in range(12):
            if not len(Pt): break
            e = np.stack([np.linalg.norm(Pt[:, (i+1) % 3]-Pt[:, i], axis=1) for i in range(3)], 1); mx = e.max(1); z = np.einsum('bk,tkc->tbc', B, Pt); zn = np.repeat(Nt, 7, 0); lb = label(f(z.reshape(-1, 3)), zn).reshape(-1, 7); same = (lb == lb[:, :1]).all(1)
            mj = np.array([np.bincount(x+2).argmax()-2 for x in lb]); uu = uvs(f(Pt.reshape(-1, 3)), np.repeat(Nt, 3, 0), np.repeat(mj, 3)).reshape(-1, 3, 2); um = uvs(f(z.reshape(-1, 3)), zn, np.repeat(mj, 7)).reshape(-1, 7, 2); er = np.linalg.norm(um-np.einsum('bk,tkc->tbc', B, uu), axis=2).max(1)
            sp = (~same & (mx > EDGE)) | ((er > PIXELS) & (mx > .09) & (mj >= 0))
            if lev == 11: sp[:] = False
            keep.append((Pt[~sp], uu[~sp], mj[~sp], Nt[~sp])); i = np.where(sp)[0]; h = e[i].argmax(1); a_, b_, c_ = Pt[i, h], Pt[i, (h+1) % 3], Pt[i, (h+2) % 3]; md = (a_+b_)/2; Pt = np.concatenate([np.stack([a_, md, c_], 1), np.stack([md, b_, c_], 1)]); Nt = np.concatenate([Nt[i], Nt[i]])
        Pt, uu, lb, Nt = (np.concatenate([x[i] for x in keep]) for i in range(4))
        # stray flecks take the piece around them
        ce = Pt.mean(1); t = cKDTree(np.c_[ce, Nt*.1]); ar = np.linalg.norm(np.cross(Pt[:, 1]-Pt[:, 0], Pt[:, 2]-Pt[:, 0]), axis=1)
        for _ in range(3):
            j = t.query(np.c_[ce, Nt*.1], k=min(14, len(ce)))[1]; sc = np.stack([(ar[j]*(lb[j] == lb[j[:, i]][:, None])).sum(1) for i in range(j.shape[1])], 1); nw = lb[j[np.arange(len(j)), sc.argmax(1)]]; ch = (nw != lb) & (sc.max(1) > 2.2*sc[:, 0])
            if not ch.any(): break
            lb[ch] = nw[ch]; uu[ch] = uvs(f(Pt[ch].reshape(-1, 3)), np.repeat(Nt[ch], 3, 0), np.repeat(nw[ch], 3)).reshape(-1, 3, 2)
        size = lambda t: np.max([np.linalg.norm(t[:, (i+1) % 3]-t[:, i], axis=1) for i in range(3)], 0)
        m = size(uu) > 1.7*ppm*size(Pt)+3
        if m.any(): uu[m] = one_side(f(Pt[m].reshape(-1, 3)).reshape(-1, 3, 3), Nt[m], lb[m])
        for i in np.unique(lb[lb >= 0]): m = lb == i; uu[m] = snap(i, uu[m].reshape(-1, 2)).reshape(-1, 3, 2)
        m = size(uu) > 2.5*ppm*size(Pt)+6; uu[m] = uu[m][:, :1]      # last resort: one flat colour
        stats.append((nm, int(m.sum()))); put('paint', nm, Pt, uu)
    print(' lookup moved, cm', off, '\n flat triangles', sum(x[1] for x in stats))
    seen = visible(np.concatenate([np.concatenate(v[0]) for v in res.values()])); at = 0
    for v in res.values(): t, u, m = map(np.concatenate, v); w = seen[at:at+len(t)]; at += len(t); v[0], v[1], v[2] = [t[w]], [u[w]], [m[w]]
    save(out, {k: tuple(map(np.concatenate, v)) for k, v in res.items() if sum(map(len, v[0]))})


def save(path, parts):
    """Smooth normals under 40 degrees, one mesh for each kind of surface."""
    acc = defaultdict(list); fn = {}
    B = bytearray(); bv = []; ac = []; ms = []
    def put(a, t, c, g):
        while len(B) % 4: B.append(0)
        bv.append(dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=g)); B.extend(a.tobytes()); d = dict(bufferView=len(bv)-1, componentType=c, count=len(a), type=t)
        if t == 'VEC3': d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        ac.append(d); return len(ac)-1
    A = np.concatenate([p[0] for p in parts.values()]); n = np.cross(A[:, 1]-A[:, 0], A[:, 2]-A[:, 0]); ln = np.linalg.norm(n, axis=1); un = n/np.maximum(ln, 1e-12)[:, None]; ky = np.unique(np.round(A.reshape(-1, 3)*2000).astype(int), axis=0, return_inverse=True)[1].ravel()
    o = np.argsort(ky, kind='stable'); st = np.r_[0, np.where(np.diff(ky[o]))[0]+1, len(o)]; vn = np.zeros((len(ky), 3)); face = np.arange(len(ky))//3
    for a, b in zip(st[:-1], st[1:]):
        i = o[a:b]; f = face[i]; c = (un[f]@un[f].T) > .766; vn[i] = c@n[f]
    vn /= np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]; at = 0
    given = np.concatenate([p[2] for p in parts.values()]).reshape(-1, 3); w = np.isfinite(given[:, 0]); vn[w] = given[w]
    for k, (T, U, _) in parts.items():
        c = len(T)*3; p, q, r = T.reshape(-1, 3), U.reshape(-1, 2)/SIZE, vn[at:at+c]; at += c; u, i, j = np.unique(np.round(np.c_[p*5000, q*SIZE*32, r*60]).astype(int), axis=0, return_index=True, return_inverse=True)
        at_ = dict(POSITION=put(p[i].astype(np.float32), 'VEC3', 5126, 34962), NORMAL=put(r[i].astype(np.float32), 'VEC3', 5126, 34962))
        if k == 'paint': at_['TEXCOORD_0'] = put(q[i].astype(np.float32), 'VEC2', 5126, 34962)
        ms.append(dict(name=k, primitives=[dict(attributes=at_, indices=put(j.ravel().astype(np.uint32), 'SCALAR', 5125, 34963), material=len(ms))])); print(' ', k, len(T), 'triangles')
    col = dict(paint=([.7, .7, .7, 1], .7), glass=([.06, .08, .1, 1], .1), dark=([.08, .08, .08, 1], .9))
    j = dict(asset=dict(version='2.0', generator='WingPainter own models'), scene=0, scenes=[dict(nodes=list(range(len(ms))))], nodes=[dict(name=m['name'], mesh=i) for i, m in enumerate(ms)], meshes=ms, accessors=ac, bufferViews=bv, buffers=[dict(byteLength=len(B))],
             materials=[dict(name=m['name'], doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=col[m['name']][0], metallicFactor=0, roughnessFactor=col[m['name']][1])) for m in ms])
    while len(B) % 4: B.append(0)
    J = json.dumps(j).encode(); J += b' '*(-len(J) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28+len(J)+len(B))+struct.pack('<II', len(J), 0x4E4F534A)+J+struct.pack('<II', len(B), 0x004E4942)+bytes(B))


if __name__ == '__main__': main(*sys.argv[1:4])
