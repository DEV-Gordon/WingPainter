# Su-25 drawn only with measurements read on Kaboldy's plan (CC BY-SA 3.0). It reads no file of the game.
import numpy as np
S=.015306;SZ=.01507
fx=lambda x:(np.asarray(x,float)-407)*S-7.83
fy=lambda y:3.31-(np.asarray(y,float)-15.5)*S
fz=lambda d:np.asarray(d,float)*SZ
P=[] # (name, V, F)
def add(n,V,F):P.append((n,np.array(V,float),np.array(F,int)))
def loft(n,R,cap0=True,cap1=True,close=True):
    m=len(R[0]);V=[p for r in R for p in r];F=[]
    for i in range(len(R)-1):
        for j in range(m if close else m-1):
            a,b,c,d=i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j;F+=[(a,b,c),(a,c,d)]
    for k,on in((0,cap0),(len(R)-1,cap1)):
        if on:
            V.append(np.mean(R[k],0));c=len(V)-1
            for j in range(m):
                a,b=k*m+j,k*m+(j+1)%m;F.append((c,b,a) if k==0 else (c,a,b))
    add(n,V,F)
I=lambda x,T,c:np.interp(x,[t[0] for t in T],[t[c] for t in T])
# --- fuselage: x, top, bottom (side view)
top=[(436,181),(447,179),(1112,179),(1136,177),(1146,174.5),(1152,177),(1164,184.5),(1176,191.5),(1188,198.5),(1200,206.5),(1212,214.5),(1224,221),(1236,226.5),(1248,229.5),(1272,236),(1296,243.5),(1320,253),(1336,258),(1348,262)]
bot=[(436,199),(447,205),(475,210.5),(515,219.5),(555,231),(595,242),(655,259),(700,272),(740,282),(780,290),(820,293),(900,294),(1100,295.5),(1200,295),(1224,294),(1248,292.5),(1272,290),(1296,287.5),(1320,283.5),(1338,280),(1348,264)]
hw=[(436,8),(447,14),(495,19),(515,21),(595,21),(655,22.5),(695,25),(760,26),(820,28),(880,30),(940,32),(1200,32),(1228,31.5),(1244,30.5),(1260,29),(1276,27),(1292,24.5),(1308,22),(1324,19),(1338,16),(1348,9)]
def sec(x,N=24):
    t,b,w=fy(I(x,top,1)),fy(I(x,bot,1)),fz(I(x,hw,1));h=t-b;hu=min(w*1.02,h*.5);hb=h*.3;r=[]
    for k in range(N):
        a=2*np.pi*k/N;c,s=np.sin(a),np.cos(a);e=2.25 if s>0 else 3.6
        q=(abs(c)**e+abs(s)**e)**(-1/e);z=c*q*w;y=s*q
        y=(t-hu)+y*hu if s>0 else (b+hb)+y*hb
        r.append((fx(x),y,z))
    r[N//4]=(fx(x),t-hu,w);r[3*N//4]=(fx(x),t-hu,-w)
    return r
loft('fuselage',[sec(x) for x in(436,447,475,515,555,595,635,675,715,760,820,880,940,1000,1060,1088,1112,1136,1146,1152,1164,1176,1188,1200,1212,1224,1236,1254,1272,1296,1320,1338,1348)])
# --- engine pods: x, top, bottom, outer, inner
G=[(660,232,269,71,35),(680,227,273,76,26),(705,221,278.5,81,16),(740,214,286.5,85,10),(780,205,291,85.7,8),(820,199,293,86.5,8),(860,196.5,293.3,86.5,8),(900,196,293.5,86,10),(940,198.5,294,85.5,18),(970,202,294,85,31),(1000,207,290,84.5,38),(1025,212,283.5,84.5,39.5),(1042,216.5,274,82,40),(1047.5,220,268,78.5,42.5)]
def gs(g,sg,N=20,k=1.,dx=0):
    x,t,b,o,i=g;cy,cz=(fy(t)+fy(b))/2,(o+i)/2*SZ;ry,rz=(t-b)/2*S*-k,(o-i)/2*SZ*k;r=[]
    for j in range(N):
        a=2*np.pi*j/N;c,s=np.sin(a),np.cos(a);e=2.5;q=(abs(c)**e+abs(s)**e)**(-1/e);r.append((fx(x+dx),cy+s*q*ry,sg*(cz+c*q*rz)))
    return r[::-1] if sg<0 else r
for sg in(1,-1):
    nm='r' if sg>0 else 'l'
    loft('engine_'+nm,[gs(g,sg) for g in G],False,False)
    # mouth and nozzle, going inwards
    a=[gs(G[-1],sg),gs(G[-1],sg,k=.88,dx=-3),gs(G[-3],sg,k=.74,dx=-25),gs(G[-5],sg,k=.6,dx=-20)];loft('duct_'+nm,a,False,True)
    a=[gs(G[0],sg),gs(G[0],sg,k=.9,dx=3),gs(G[0],sg,k=.85,dx=40)];loft('nozzle_'+nm,[r[::-1] for r in a],False,True)
# --- airfoils
def foil(xl,xt,yl,yt,th,z,N=9,axis='y'):
    u=(1-np.cos(np.linspace(0,np.pi,N)))/2;c=xl-xt
    t=5*th*(.2969*np.sqrt(u)-.126*u-.3516*u**2+.2843*u**3-.1036*u**4)*1.0
    x=xl-u*c;y=yl+(yt-yl)*u
    up=[(a,b+d) for a,b,d in zip(x,y,t)];lo=[(a,b-d) for a,b,d in zip(x,y,t)][-2:0:-1]
    return [(a,b,z) for a,b in up+lo]
for sg in(1,-1):
    nm='r' if sg>0 else 'l'
    W=[] # y on the plan: leading edge, trailing edge; thickness from the front view
    for y,xl in((779,956),(694,921.5),(609.5,887),(608.5,900),(515,864.4),(420,828)):
        f=(779-y)/359.;d=864.5-y;th=(25.5*(1-f)+5.5*f)*S
        W.append(foil(fx(xl),fx(758),fy(213+f*14.5),fy(209+f*16),th,sg*d*SZ))
    r0=[(a,b,sg*50*SZ) for a,b,_ in W[0]];W=[r0]+W
    loft('wing_'+nm,[w[::-1] for w in W] if sg>0 else W,False,True)
    # wing-tip pod
    R=[]
    for x,ry,rz in((725,4,10),(728,5.5,14),(745,7,16),(800,7.5,16.5),(835,7.5,16.5),(850,6.5,14.5),(859,4.5,9.5),(863,1.5,3)):
        r=[]
        for j in range(12):
            a=2*np.pi*j/12;c,s=np.sin(a),np.cos(a);e=2.6;q=(abs(c)**e+abs(s)**e)**(-1/e);r.append((fx(x),fy(227)+s*q*ry*S,sg*461.5*SZ+c*q*rz*SZ))
        R.append(r)
    loft('pod_'+nm,R)
    E=[]
    for d,xl,xt,yl,yt,th in((14,606,482,193,188,11),(21.5,603,483,192.5,187.5,10.5),(85,575.5,489.5,186,182.5,6.8),(147,548.5,495.5,179.5,177.5,3.5),(151.5,540,500,178.5,177.5,2)):
        E.append(foil(fx(xl),fx(xt),fy(yl),fy(yt),th*S,sg*d*SZ))
    loft('stab_'+nm,[w[::-1] for w in E] if sg>0 else E,False,True)
# --- fin
D=[]
for y,xl,xt,th in((182,687.5,498,11),(169,678,498.8,11),(120,642.2,501.5,9),(70,605.7,508.5,7),(24,572,517.8,5),(17.5,558,519,4),(15.3,547,522,2)):
    D.append([(a,fy(y),b) for a,b,_ in foil(fx(xl),fx(xt),0,0,th*SZ,0)])
loft('fin',D,False,True)
def tube(n,L,m=8):
    R=[]
    for x,y,z,ry,rz in L:R.append([(fx(x),fy(y)+np.cos(2*np.pi*j/m)*ry*S,z*SZ+np.sin(2*np.pi*j/m)*rz*SZ) for j in range(m)])
    loft(n,R)
tube('tail_pod',[(407,167,0,1,1),(415,167,0,3.3,4),(440,167.5,0,4.3,5),(500,168,0,6,5),(550,170,0,7,5.5)])
tube('fairing',[(662,174,0,4.5,2.5),(675,174,0,5,3),(706,174,0,5,3)])
for z in(-17.5,17.5):tube('probe',[(1312,255.5,z,2,2),(1380,255.5,z,1.2,1.2),(1421,255.5,z,.5,.5)],5)
if __name__=='__main__':
    A=np.concatenate([p[1] for p in P]);print(len(P),'parts',sum(len(p[2]) for p in P),'tris',np.ptp(A,0).round(2),A.min(0).round(2),A.max(0).round(2))
    for n,V,F in P: # orientation
        T=V[F];print(n,round(float(np.einsum('ij,ij->i',T[:,0],np.cross(T[:,1],T[:,2])).sum()/6),3),end=' ')
