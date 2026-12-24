"""Small modelling kit. Builds aircraft shapes from measurements read on drawings. It never reads a game file.
Axes in metres: x forward, y up, z right."""
import numpy as np
from scipy.interpolate import PchipInterpolator as Pchip


class Shape:
    def __init__(self):
        self.parts = []                              # (name, kind, vertices, faces); kind is skin or dark
        self.glass = []                              # (part, side view polygon in metres, |z| from, |z| to)

    def add(self, name, V, F, kind='skin'):
        self.parts.append((name, kind, np.asarray(V, float), np.asarray(F, int)))

    def rings(self, name, R, cap0=False, cap1=False, kind='skin', inside=False):
        """Joins closed rings of the same length."""
        R = np.asarray(R, float); n, m, _ = R.shape; V = R.reshape(-1, 3).tolist(); F = []
        for i in range(n - 1):
            for j in range(m):
                a, b, c, d = i*m+j, i*m+(j+1) % m, (i+1)*m+(j+1) % m, (i+1)*m+j
                F += [(a, b, c), (a, c, d)] if (i + j) % 2 else [(a, b, d), (b, c, d)]
        for k, on in ((0, cap0), (n - 1, cap1)):
            if on:
                V.append(R[k].mean(0)); c = len(V) - 1
                F += [(c, k*m+(j+1) % m, k*m+j) if k == 0 else (c, k*m+j, k*m+(j+1) % m) for j in range(m)]
        V = np.array(V); F = np.array(F); T = V[F] - V.mean(0)
        if np.einsum('ij,ij->i', T[:, 0], np.cross(T[:, 1], T[:, 2])).sum() < 0: F = F[:, ::-1]
        if inside: F = F[:, ::-1]                    # seen from within: lips and ducts
        self.add(name, V, F, kind)

    def body(self, name, stations, sharp=(), per=5, step=.16, cap0=False, cap1=False, kind='skin', mirror=True, close=False, inside=False):
        """stations: list of lists of control points (x, y, z), from the top line to the bottom line, one half only.
        The same place in every list is the same line along the body. sharp: control points that are an edge."""
        C = np.array(stations, float); n, k, _ = C.shape
        s = np.r_[0, np.cumsum(np.maximum(np.linalg.norm(np.diff(C, axis=0), axis=2).max(1), 1e-3))]
        t = np.unique(np.r_[s, np.arange(0, s[-1], step)]); t = t[np.r_[True, np.diff(t) > .02]]; t[-1] = s[-1]
        D = Pchip(s, C, axis=0)(t) if n > 2 else C[0] + (C[-1] - C[0]) * (t[:, None, None] / s[-1])
        cut = [0] + sorted(sharp) + [k - 1]; R = []
        for r in D:
            pts = []
            for a, b in zip(cut[:-1], cut[1:]):
                P = r[a:b+1]
                if not close:                       # the half is mirrored, so the curve crosses the middle flat
                    if a == 0 and b > 1: P = np.r_[[P[1] * [1, 1, -1]], P]
                    if b == k - 1 and b - a > 1: P = np.r_[P, [P[-2] * [1, 1, -1]]]
                off = int(not close and a == 0 and b > 1); m = b - a
                for i in range(m):
                    p1, p2 = P[off+i], P[off+i+1]; p0 = P[off+i-1] if off+i > 0 else 2*p1 - p2; p3 = P[off+i+2] if off+i+2 < len(P) else 2*p2 - p1
                    d = [max(np.linalg.norm(q) ** .5, 1e-4) for q in (p1-p0, p2-p1, p3-p2)]
                    m1 = d[1] * ((p1-p0)/d[0] - (p2-p0)/(d[0]+d[1])) + (p2-p1); m2 = d[1] * ((p3-p2)/d[2] - (p3-p1)/(d[1]+d[2])) + (p2-p1)
                    u = np.linspace(0, 1, per, endpoint=False)[:, None]
                    pts.append((2*u**3-3*u**2+1)*p1 + (u**3-2*u**2+u)*m1 + (3*u**2-2*u**3)*p2 + (u**3-u**2)*m2)
            pts = np.concatenate(pts + [r[-1:]])
            if close: ring = pts[:-1]
            else:
                pts[:, 2] = np.maximum(pts[:, 2], 0); pts[0, 2] = pts[-1, 2] = 0
                ring = np.r_[pts, pts[-2:0:-1] * [1, 1, -1]]
            R.append(ring)
        self.rings(name, R, cap0, cap1, kind, inside)
        if close and mirror: self.rings(name + '_l', [r * [1, 1, -1] for r in R], cap0, cap1, kind)
        return R

    def wing(self, name, st, step=.35, n=13, both=True):
        """st: (z, x_lead, x_trail, y_lead, y_trail, thickness/chord)."""
        st = np.array(st, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(st[:, :1], axis=0), axis=1))]
        t = np.unique(np.r_[s, np.arange(0, s[-1], step)]); t = t[np.r_[True, np.diff(t) > .004]]
        A = np.stack([np.interp(t, s, st[:, i]) for i in range(6)], 1)
        for sg in ((1, -1) if both else (1,)):
            self.rings(name + ('_l' if sg < 0 else ''), [foil(a[1], a[2], a[3], a[4], a[5], sg * a[0], n) for a in A], True, True)

    def fin(self, name, st, step=.3, n=13, both=True):
        """st: (y, z, x_lead, x_trail, thickness/chord)."""
        st = np.array(st, float); t = np.unique(np.r_[st[:, 0], np.arange(st[0, 0], st[-1, 0], step)]); t = t[np.r_[True, np.diff(t) > .01]]
        A = np.stack([np.interp(t, st[:, 0], st[:, i]) for i in range(5)], 1)
        for sg in ((1, -1) if both else (1,)):
            R = []
            for y, z, l, r, th in A:
                f = foil(l, r, 0, 0, th, 0, n); R.append(np.c_[f[:, 0], np.full(len(f), y), sg * z + f[:, 1]])
            self.rings(name + ('_l' if sg < 0 else ''), R, True, True)

    def tube(self, name, L, n=20, kind='skin', cap0=False, cap1=False, both=False, e=2., inside=False):
        """L: (x, y, z, ry, rz)."""
        a = np.arange(n) * 2 * np.pi / n; c, s = np.cos(a), np.sin(a); q = (abs(c)**e + abs(s)**e) ** (-1/e)
        for sg in ((1, -1) if both else (1,)):
            self.rings(name + ('_l' if sg < 0 else ''), [np.c_[np.full(n, x), y + q*s*ry, sg*z + q*c*rz] for x, y, z, ry, rz in L], cap0, cap1, kind, inside)


def petals(L, y, z=0., n=15, m=90, deep=.012, saw=0.):
    """Rings of a jet nozzle, with grooves between petals. L: (x, radius), or (x, ry, rz)."""
    R = []; a = np.arange(m)*2*np.pi/m; f = np.abs(((a*n/2/np.pi) % 1)-.5)
    for i, p in enumerate(L):
        x, ry, rz = p if len(p) == 3 else (p[0], p[1], p[1]); g = 1-deep*(f > .40); R.append(np.c_[np.full(m, x)-(saw*(1-2*f) if i == len(L)-1 else 0), y+ry*g*np.sin(a), z+rz*g*np.cos(a)])
    return R


def around(P, mid, top, low, wide, n=2.):
    """Angles of the control points of one section, so that a round nose starts with the same ones."""
    a = []
    for _, y, z in P:
        c, q = z / wide, (y - mid) / ((top - mid) if y > mid else (mid - low)); a.append(np.arctan2(q, max(c, 0)))
    return np.minimum.accumulate(np.r_[np.pi/2, a[1:-1], -np.pi/2])


def oval(x, mid, top, low, wide, angles, n=2.):
    P = []
    for g in angles:
        c, q = np.cos(g), np.sin(g); k = (abs(c)**n + abs(q)**n) ** (-1/n); P.append((x, mid + ((top-mid) if q > 0 else (mid-low)) * k*q, max(wide*k*c, 0)))
    return P


def foil(xl, xt, yl, yt, th, z, n):
    u = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; c = xl - xt
    t = 5 * th * c * (.2969*np.sqrt(u) - .126*u - .3516*u**2 + .2843*u**3 - .1036*u**4)
    x = xl - u*c; y = yl + (yt - yl)*u
    return np.r_[np.c_[x, y + t, np.full(n, z)], np.c_[x, y - t, np.full(n, z)][-2:0:-1]]
