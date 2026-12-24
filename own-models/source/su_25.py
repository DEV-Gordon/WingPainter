"""Su-25, drawn from Kaboldy's plan (CC BY-SA 3.0). su_25_plan.py holds the measurements read on the plan."""
import numpy as np
import su_25_plan as plan
from shape import Shape
from solid import Solid, loft, ball, tube_raw, gate
s = Shape(); O = np.array([.10, -.06, 0]); fx, fy, S, SZ, I = (lambda x: plan.fx(x)+O[0]), (lambda y: plan.fy(y)+O[1]), plan.S, plan.SZ, plan.I
st = []
for c in (436,447,475,515,555,595,655,715,760,820,880,940,1000,1060,1100,1130,1144,1152,1164,1180,1196,1212,1226,1242,1260,1280,1300,1320,1336,1348):
    x = float(fx(c)); t, b, w = float(fy(I(c, plan.top, 1))), float(fy(I(c, plan.bot, 1))), float(I(c, plan.hw, 1))*SZ; h = t-b; hu, hb = min(w*1.02, h*.5), h*.3; P = []
    for g in np.radians([90,72,54,36,18,0]):
        k = (abs(np.cos(g))**2.25+abs(np.sin(g))**2.25)**(-1/2.25); P.append((x, t-hu+np.sin(g)*k*hu, w*k*np.cos(g)))
    P.append((x, (t-hu+b+hb)/2, w))
    for g in np.radians([0,-20,-40,-60,-90]):
        k = (abs(np.cos(g))**3.2+abs(np.sin(g))**3.2)**(-1/3.2); P.append((x, b+hb+np.sin(g)*k*hb, w*k*np.cos(g)))
    st.append(P)
body = loft(st, sigma=.075, per=3)
G = [(1062,226,262,77,44)]+plan.G[::-1]
def ring(g, k=1., n=17, e=2.5):
    x, t, b, o, i = g; cy, cz = float((fy(t)+fy(b))/2), (o+i)/2*SZ; ry, rz = (b-t)/2*S*k, (o-i)/2*SZ*k; P = []
    for a in np.linspace(0, 2*np.pi, n):
        c, q = np.cos(a), np.sin(a); r = (abs(c)**e+abs(q)**e)**(-1/e); P.append((float(fx(x)), cy+q*r*ry, cz+c*r*rz))
    return P
mouth = (1080,220,268,78.5,42.5); G2 = [(1075,220,268,78.5,42.5),(1047.5,220,268,78.5,42.5)]+plan.G[::-1][1:]
eng = loft([ring(g) for g in G2], close=True, sigma=.10, per=2)
a, z = plan.G[-1], plan.G[0]
duct = loft([ring((1085,)+a[1:], .925), ring((1047,)+a[1:], .915), ring((1030,)+a[1:], .90), ring((960,)+plan.G[-4][1:], .66)], close=True, sigma=.05, per=2)
jet = loft([ring((640,)+z[1:], .88), ring((660,)+z[1:], .88), ring((700,)+z[1:], .84), ring((730,)+z[1:], .80)], close=True, sigma=0, per=2)
xf, xb = float(fx(1048)), float(fx(660)); lo, hi = (float(fx(434)), float(fy(300)), 0), (float(fx(1352)), float(fy(168)), 1.55)
e = Solid(lo, hi).add(eng); e.half((xf, float(fy(244)), 0), (-1, -.05, 0)); e.cut(duct, .035); e.cut(jet, .015); e.half((xb, 0, 0), (1, 0, 0))
b = Solid(lo, hi).add(body); b.join(e, .16); b.half((float(fx(1347)), 0, 0), (-1, 0, 0)); b.half((float(fx(437)), 0, 0), (1, 0, 0))
b.add(tube_raw([(float(fx(c)), float(fy(y)), 0, max(r, .01)*S, max(q, .01)*SZ) for c, y, r, q in ((655,178,.1,.1),(662,174,4.0,2.3),(675,173.5,5,3),(700,174,5,3),(720,176,4,2.6),(740,179,1,1))], 24), .04)
V, F, N = b.mesh(32000); s.add('fuselage', V, F); s.normals = {'fuselage': N}
s.inside = [gate(duct, [(np.array([xf-.13, 0, 0]), np.array([-1., 0, 0]))], 'fuselage'), gate(jet, [(np.array([xb+.04, 0, 0]), np.array([1., 0, 0]))], 'fuselage')]
for name, V, F in plan.P:                                      # wings, tail and pods stay as they were drawn
    if name.startswith(('fuselage', 'engine', 'duct', 'nozzle', 'fairing', 'pod_r', 'pod_l', 'fin')): continue
    T = V[F]-V.mean(0)
    if np.einsum('ij,ij->i', T[:, 0], np.cross(T[:, 1], T[:, 2])).sum() < 0: F = F[:, ::-1]
    s.add(name, V+O, F)
s.tube('pod', [(float(fx(x)), float(fy(227)), 461.5*SZ, ry*S, rz*SZ) for x, ry, rz in ((724,.6,1.4),(726,3.2,8),(730,5.4,12.5),(738,6.7,15.2),(750,7.3,16.3),(800,7.5,16.5),(832,7.5,16.5),(844,7.0,15.4),(853,5.9,12.6),(859,4.4,9),(863,2.2,4.5),(864.5,.6,1.2))], n=28, both=True, cap0=True, cap1=True, e=2.5)
s.fin('fin', [(float(fy(y)), 0, float(fx(l)), float(fx(t)), k*SZ/((l-t)*S)) for y, l, t, k in ((184,692,498,11),(169,678,498.8,11),(120,642.2,501.5,9),(70,605.7,508.5,7),(24,572,517.8,5),(19.5,565,518,4.4),(16.8,556.5,519.5,3.4),(15.3,548,522,2))], both=False, n=21, step=.2)
pane = lambda P, a, b=9: s.glass.append(('fuselage', [(float(fx(1080+x/5)), float(fy(150+y/5))) for x, y in P], a, b))
pane([(50,140),(182,140),(152,275),(90,262)], .15); pane([(198,140),(425,140),(345,328),(165,280)], .15)
pane([(452,199),(690,350),(675,367),(382,340)], .20); pane([(420,212),(680,372),(725,330),(455,140)], 0, .15)
