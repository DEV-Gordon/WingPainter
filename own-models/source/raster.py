"""Rasterises triangles with a small C routine. Needs a C compiler the first time."""
import ctypes, os, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def _library():
    out = os.path.join(HERE, 'raster.dll' if os.name == 'nt' else 'raster.so')
    if not os.path.exists(out):
        subprocess.run([os.environ.get('CC', 'gcc'), '-O3', '-shared', '-fPIC', os.path.join(HERE, 'raster.c'), '-o', out, '-lm'], check=True)
    return ctypes.CDLL(out)


_LIB = None


def raster(tris, width, height):
    """tris: (n, 3, 3) with x right, y down in pixels and z growing toward the viewer. Returns depth, triangle id (-1 = empty) and two barycentrics."""
    global _LIB
    _LIB = _LIB or _library()
    tris = np.ascontiguousarray(tris, np.float64)
    depth, index = np.full(width * height, -1e9, np.float32), np.full(width * height, -1, np.int32)
    b1, b2 = np.zeros(width * height, np.float32), np.zeros(width * height, np.float32)
    at = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    _LIB.ras(at(tris), len(tris), width, height, at(depth), at(index), at(b1), at(b2))
    return [a.reshape(height, width) for a in (depth, index, b1, b2)]


def axes(d):
    d = np.array(d, float) / np.linalg.norm(d)
    up = np.array([0, 1, 0]) if abs(d[1]) < 0.99 else np.array([1, 0, 0])
    r = np.cross(up, d)
    r /= np.linalg.norm(r)
    return r, np.cross(d, r), d
