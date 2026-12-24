"""F-84F Thunderstreak, drawn from the three-view of the USAF technical order (public domain, with dimensions).
https://commons.wikimedia.org/wiki/File:Republic_F-84F_Thunderstreak_3-view_line_drawing.png
Numbers are pixels read on enlargements of the drawing."""
import numpy as np
from shape import Shape, petals
from solid import Solid, loft, ball, tube_raw, gate
S = 13.204/1149; SX = 13.204/865; SZ = 10.236/684            # 43 ft 3.8 in long, 33 ft 7 in span
X0, YT = 5.60, 2.76
sx = lambda c: X0-(np.asarray(c, float)-130)*S                # side view
sy = lambda d: YT-(np.asarray(d, float)-88)*S
tx = lambda v: X0-(916-np.asarray(v, float))*SX               # top view
I = lambda x, T, k=1: float(np.interp(x, [t[0] for t in T], [t[k] for t in T]))
s = Shape()
low = [(120,361),(132,364),(200,380),(250,388),(310,396),(375,401),(450,404),(570,405),(670,401),(800,394),(900,387),(1010,379),(1080,370),(1120,361),(1155,348)]
deck = [(120,297),(132,294),(200,278),(260,268),(295,264),(345,259),(400,257),(485,257),(560,258),(640,261),(715,266),(800,271),(880,279),(960,284),(1075,287),(1120,292),(1155,300)]
half = [(145,19),(222,23),(250,25),(300,28),(340,31),(400,35),(460,39),(500,41),(600,42),(700,42),(750,41),(800,37),(850,32),(890,26),(916,21.5),(930,20.5)]
top = [(290,268),(310,257),(345,239),(372,223),(385,218),(400,216),(430,215),(485,217),(540,223),(600,234),(660,246),(720,256),(780,264),(840,269),(890,271.5),(960,275),(1040,281),(1090,289)]
can = [(290,3),(310,12),(330,17.5),(360,23),(385,25.5),(430,27),(500,27),(560,24),(620,18),(700,11),(780,7),(860,5.5),(960,5),(1090,3)]
st = []
for c in (120,132,150,175,200,240,280,320,370,430,500,570,650,730,810,890,960,1020,1075,1120,1155):
    x = sx(c); t, b = sy(I(c, deck)), sy(I(c, low)); w = I(916-(X0-x)/SX, half)*SZ; m = b+(t-b)*.49; n = np.interp(c, [120, 400, 1155], [2., 2.15, 2.]); P = []
    for g in np.radians([90,72,54,36,18,0,-18,-36,-54,-72,-90]):
        k = (abs(np.cos(g))**n+abs(np.sin(g))**n)**(-1/n); P.append((x, m+((t-m) if g > 0 else (m-b))*k*np.sin(g), w*k*np.cos(g)))
    st.append(P)
body = loft(st, sigma=.14, per=3)
st = []
for c in (290,300,312,330,350,372,385,400,430,485,540,600,660,720,780,840,890,960,1040,1090):
    x = sx(c); t, w = sy(I(c, top)), I(c, can)*SZ; b = min(sy(I(c, deck)), t)-.09; h = t-b; low_ = b-.38
    st.append([(x, t, 0), (x, t-h*.08, w*.44), (x, t-h*.33, w*.82), (x, t-h*.70, w*1.0), (x, b+.02, w*1.06), (x, low_, w*1.10), (x, low_-.02, 0)])
canopy = loft(st, sharp=(5,), sigma=.05)
ym = float((sy(294)+sy(364))/2); r = lambda k: ((364-294)/2*S*k, 21.5*SZ*k)
hole = tube_raw([(X0+.2, ym, 0, *r(.88)), (X0-.05, ym, 0, *r(.86)), (X0-.5, ym, 0, *r(.84)), (X0-1.7, ym, 0, *r(.80))], 60)
ye, xe = float((sy(300)+sy(348))/2), float(sx(1152)); back = tube_raw([(xe-.3, ye, 0, .245, .245), (xe, ye, 0, .245, .245), (xe+.9, ye, 0, .27, .27)], 60)
b = Solid((xe-.1, -1.05, 0), (X0+.1, 1.45, .75), h=.017).add(body)
b.half((float(sx(133)), 0, 0), (-1, 0, .0)); b.add(canopy, .24); b.cut(hole, .05); b.cut(back, .02); b.half((xe, 0, 0), (1, 0, 0))
V, F, N = b.mesh(26000); s.add('fuselage', V, F); s.normals = {'fuselage': N}
s.inside = [gate(hole, [(np.array([X0-.16, 0, 0]), np.array([-1., 0, 0]))], 'fuselage'), gate(back, [(np.array([xe+.05, 0, 0]), np.array([1., 0, 0]))], 'fuselage')]
s.tube('splitter', [(X0-.16, ym, 0, r(.86)[0], .008), (X0-.22, ym, 0, r(.86)[0], .02), (X0-1.5, ym, 0, r(.84)[0], .05)], n=12, e=8., cap0=True, kind='dark')
W = []
for z, l, t in ((20,755.4,501),(42,705,464),(327,444,300),(331,439,304),(335,431,312),(338.5,421,328),(341,408,348),(342,396,366)):
    f = np.clip((z-42)/285, 0, 1); W.append((z*SZ, tx(l), tx(t), -.103-.26*f, -.368+.005*f, .094-.006*f))
s.wing('wing', W, n=21)
s.wing('tail', [(z*SZ, tx(l), tx(t), 1.02, 1.02, .075) for z, l, t in ((2,237,162),(137.5,127,53),(139.5,125,55),(141.5,120,61),(143,112,72),(143.7,104,84))], n=19)
s.fin('fin', [(sy(v), 0, sx(l), sx(t), th) for v, l, t, th in ((292,900,1156,.07),(272,938,1165,.075),(267,961,1168,.08),(262,980,1170,.085),(250,1000,1176,.085),(222,1030,1189,.075),(155,1096,1221,.065),(110,1142,1242,.06),(100,1155,1244,.055),(95,1166,1242,.05),(91.5,1177,1238,.045),(89,1190,1228,.04))], both=False, n=21, step=.15)
pane = lambda P, a=0, b=9: s.glass.append(('fuselage', [(float(sx(c)), float(sy(d))) for c, d in P], a, b))
pane([(381,205),(487,205),(484,219),(464,250),(386,250)])                       # sliding canopy
pane([(480,249),(495,226),(540,231),(541,250)], .12)                            # rear side windows
pane([(326,256),(368,234),(373,254)], .20)                                      # windscreen, sides
pane([(316,264),(316,205),(370,205),(370,240)], 0, .145)                        # windscreen, front
