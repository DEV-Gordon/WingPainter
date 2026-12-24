"""Builds a fuselage from separate volumes and melts them together with fillets, instead of stretching one skin.
Each volume is drawn from the plans with Shape.body or Shape.tube. It never reads a game file."""
import numpy as np, open3d as o3d, fast_simplification
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from skimage.measure import marching_cubes
from scipy.interpolate import PchipInterpolator as Pchip
from shape import Shape


def loft(stations, sharp=(), sigma=.12, per=8, close=False, step=.04):
    """Closed volume through sections (x, y, z) from the top line to the bottom line, eased along its length."""
    C = np.array(stations, float); d = np.maximum(np.linalg.norm(np.diff(C, axis=0), axis=2).max(1), 1e-3); s = np.r_[0, np.cumsum(d)]
    t = np.linspace(0, s[-1], max(int(s[-1]/step), 8)); D = Pchip(s, C, axis=0)(t) if len(C) > 2 else C[0] + (C[-1]-C[0])*(t[:, None, None]/s[-1])
    n = int(4*sigma/(t[1]-t[0]))
    if sigma and len(t) > n+2 and n:
        P = np.concatenate([2*D[:1]-D[n:0:-1], D, 2*D[-1:]-D[-2:-n-2:-1]]); D = gaussian_filter1d(P, sigma/(t[1]-t[0]), axis=0)[n:-n]
    a = Shape(); a.body('v', D, sharp=sharp, per=per, step=9, cap0=True, cap1=True, close=close, mirror=False); return a.parts[0][2], a.parts[0][3]


def tube(L, n=40, e=2., sigma=.05):
    L = np.array(L, float); s = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(L, axis=0), axis=1), 1e-3))]; t = np.linspace(0, s[-1], max(int(s[-1]/.04), 6)); D = Pchip(s, L, axis=0)(t)
    a = Shape(); a.tube('v', D, n=n, cap0=True, cap1=True, e=e); return a.parts[0][2], a.parts[0][3]


def ball(c, r, n=40):
    u = np.linspace(0, np.pi, n//2+1)[1:-1]; return tube_raw([(c[0]+r[0]*np.cos(a), c[1], c[2], max(r[1]*np.sin(a), 1e-3), max(r[2]*np.sin(a), 1e-3)) for a in np.r_[.02, u, np.pi-.02]], n)


def tube_raw(L, n=40):
    a = Shape(); a.tube('v', L, n=n, cap0=True, cap1=True); return a.parts[0][2], a.parts[0][3]


class Solid:
    """add() joins a volume, cut() takes one away, half() keeps the side of a plane. k is the size of the fillet, in metres.
    Everything is mirrored: volumes are drawn for z >= 0 or across the middle."""
    def __init__(self, lo, hi, h=.022):
        self.h = h; self.lo = np.array(lo, float); self.n = np.ceil((np.array(hi)-lo)/h).astype(int)+1; self.lo[2] = -2*h; self.n[2] = int((hi[2]+2*h)/h)+1; self.d = np.full(self.n, 9., np.float32)

    def field(self, V, F, pad=.35):
        a = np.maximum(((V.min(0)-pad-self.lo)/self.h).astype(int), 0); b = np.minimum(((V.max(0)+pad-self.lo)/self.h).astype(int)+2, self.n); a[2] = 0
        g = [self.lo[i]+self.h*np.arange(a[i], b[i]) for i in range(3)]; P = np.stack(np.meshgrid(g[0], g[1], np.abs(g[2]), indexing='ij'), -1).astype(np.float32)
        s = o3d.t.geometry.RaycastingScene(); s.add_triangles(o3d.core.Tensor(V.astype(np.float32)), o3d.core.Tensor(F.astype(np.uint32)))
        return tuple(slice(i, j) for i, j in zip(a, b)), s.compute_signed_distance(o3d.core.Tensor(P), nsamples=3).numpy()

    def add(self, m, k=0.):
        w, f = self.field(*m); a = self.d[w]; self.d[w] = np.minimum(a, f) if k == 0 else np.minimum(a, f) - np.maximum(k-np.abs(a-f), 0)**2/(4*k); return self

    def cut(self, m, k=0.):
        w, f = self.field(*m); f = -f; a = self.d[w]; self.d[w] = np.maximum(a, f) if k == 0 else np.maximum(a, f) + np.maximum(k-np.abs(a-f), 0)**2/(4*k); return self

    def half(self, p, n):
        """Keeps what lies on the side n points to."""
        n = np.array(n, float)/np.linalg.norm(n); X = [self.lo[i]+self.h*np.arange(self.n[i]) for i in range(3)]; X[2] = np.abs(X[2])
        f = -((X[0][:, None, None]-p[0])*n[0]+(X[1][None, :, None]-p[1])*n[1]+(X[2][None, None, :]-p[2])*n[2]); self.d = np.maximum(self.d, f.astype(np.float32)); return self

    def join(self, other, k=0.):
        a, b = self.d, other.d; self.d = np.minimum(a, b) - (0 if k == 0 else np.maximum(k-np.abs(a-b), 0)**2/(4*k)); return self

    def mesh(self, triangles, soft=.6):
        d = gaussian_filter(np.clip(self.d, -.4, .4), soft) if soft else self.d; full = np.concatenate([d[:, :, :2:-1], d[:, :, 2:]], 2); o = np.array([self.lo[0], self.lo[1], -self.h*(d.shape[2]-3)])
        V, F, _, _ = marching_cubes(full, 0., allow_degenerate=False); F = F[:, ::-1] if False else F
        V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_reduction=max(0, 1-triangles/len(F)), agg=4); g = np.gradient(full)
        def normal(p):
            q = ((np.asarray(p)-o)/self.h).T; n = np.stack([map_coordinates(x, q, order=1, mode='nearest') for x in g], 1); return n/np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
        V = V*self.h+o; T = V[F]; fn = np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0])
        if (fn*normal(T.mean(1))).sum() < 0: F = F[:, ::-1]
        return V, F, normal


def gate(mesh, planes, name='body', cap=.012):
    """Tells which triangles are the inside of an opening: within the volume that was cut away and behind the lip."""
    q = o3d.t.geometry.RaycastingScene(); q.add_triangles(o3d.core.Tensor(mesh[0].astype(np.float32)), o3d.core.Tensor(mesh[1].astype(np.uint32)))
    return dict(part=name, scene=q, planes=planes, cap=cap)
def within(g, p):
    p = np.c_[p[:, :2], np.abs(p[:, 2])]; d = g['scene'].compute_signed_distance(o3d.core.Tensor(p.astype(np.float32))).numpy() < g['cap']
    for a, n in g['planes']: d &= (p-a)@n > 0
    return d
