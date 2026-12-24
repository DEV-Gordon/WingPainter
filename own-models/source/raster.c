// ortho raster: tris (n,3,3) x,y right/up px, z depth bigger=closer ; out id + bary
#include <math.h>
void ras(const double*T,int n,int W,int H,float*zb,int*id,float*b1,float*b2){
 for(int t=0;t<n;t++){const double*p=T+9*t;double x0=p[0],y0=p[1],x1=p[3],y1=p[4],x2=p[6],y2=p[7];
  double A=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0); if(fabs(A)<1e-12)continue;
  int xa=ceil(fmin(x0,fmin(x1,x2))-.5),xb=floor(fmax(x0,fmax(x1,x2))-.5),ya=ceil(fmin(y0,fmin(y1,y2))-.5),yb=floor(fmax(y0,fmax(y1,y2))-.5);
  if(xa<0)xa=0;if(ya<0)ya=0;if(xb>=W)xb=W-1;if(yb>=H)yb=H-1;
  for(int y=ya;y<=yb;y++)for(int x=xa;x<=xb;x++){double px=x+.5,py=y+.5;
   double u=((px-x0)*(y2-y0)-(x2-x0)*(py-y0))/A,v=((x1-x0)*(py-y0)-(px-x0)*(y1-y0))/A;
   if(u<-1e-9||v<-1e-9||u+v>1+1e-9)continue; float z=p[2]+u*(p[5]-p[2])+v*(p[8]-p[2]); int k=y*W+x;
   if(z>zb[k]){zb[k]=z;id[k]=t;b1[k]=u;b2[k]=v;}}}}
