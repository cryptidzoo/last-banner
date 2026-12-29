import{BUILD,MEGA,OWN,WORKS}from"./p73.js";import{MAPS}from"./p2.js";import{LENT}from"./p103.js";import{FBY,ROLES,ROLE_NAME,abilityText,apexCell}from"./p49.js";import{EMBLEM}from"./p75.js";import{cssOf}from"./p8.js";import{BUILT}from"./p11.js";var GLOBALS=`
layout(std140) uniform Globals{
  mat4 uVP; mat4 uView; mat4 uInvVP; mat4 uSh[3];
  vec4 uCam;      // xyz, time
  vec4 uSun;      // dir to sun, intensity
  vec4 uSunCol;   // rgb, shadow strength
  vec4 uZen;      // sky zenith rgb, cloud cover
  vec4 uHor;      // horizon rgb, cloud darkness
  vec4 uGnd;      // ground bounce rgb, ambient strength
  vec4 uFog;      // rgb, density
  vec4 uFog2;     // height falloff, base height, sun scatter, start
  vec4 uSplit;    // cascade far distances, texel size
  vec4 uWind;     // dir xz, strength, gust
  vec4 uMap;      // half size, cell, water level, N
  vec4 uDust;     // ground dust colour, wetness
  vec4 uRes;      // w,h,near,far
  vec4 uMisc;     // snow amount, turn of the noise from frame to frame, lightning flash, light count
  vec4 uL[24];    // point lights: pos+radius, colour
  vec4 uAm[2];    // light of the sky on what faces up, and on what faces sideways. a: where this frame is shifted to
  mat4 uPVP;      // the camera of the frame before
};`,NOISE=`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm2(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec4 qmul(vec4 a,vec4 b){return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}
`,DETAIL_H="in vec2 uv;out vec4 o;uniform int uLayer;"+NOISE+`
float P(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,n),b=mod(i+1.,n);return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y);}
float F(vec2 u,float n,int oc,float g){float s=0.,a=1.,t=0.;for(int i=0;i<oc;i++){s+=a*P(u*n+float(i)*0.,n);t+=a;a*=g;n*=2.;}return s/t;}
vec3 W(vec2 u,float n){vec2 p=u*n,i=floor(p),f=p-i;float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n),r=g+h22(c+3.7)*.86+.07-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h21(c+9.1);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
float ln(vec2 u,float n,float ang,float w){ // scratches
  float s=0.;for(int k=0;k<3;k++){vec2 p=u*n;vec2 i=floor(p);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=mod(i+vec2(x,y),n);vec2 r=h22(c+float(k)*13.);float a=ang+(r.x-.5)*3.;vec2 d=vec2(cos(a),sin(a)),q=p-(i+vec2(x,y)+r);float l=abs(dot(q,vec2(-d.y,d.x))),m=abs(dot(q,d));s=max(s,smoothstep(w,0.,l)*smoothstep(.9*r.y+.1,0.,m)*r.y);}n*=1.;}return s;}
void main(){vec2 u=fract(uv);float h=.5,v=.5;int L=uLayer;
  if(L==0){ // soil
    vec3 w=W(u,14.),w2=W(u,34.);h=.45*F(u,4.,6,.55)+.28*(1.-w.x)+.18*(1.-w2.x)*step(.45,w2.z)+.1*F(u,64.,2,.5);v=F(u,6.,5,.55);
  }else if(L==1){ // turf
    float s=0.;for(int i=0;i<4;i++){float n=22.+float(i)*13.;vec3 w=W(u+vec2(.013,.007)*float(i),n);s=max(s,(1.-smoothstep(.0,.55,w.x))*(.5+.5*w.z));}
    h=.6*s+.4*F(u,8.,5,.6);v=F(u,10.,5,.6)*.7+.3*s;
  }else if(L==2){ // fractured rock
    vec2 q=u+.055*vec2(F(u,4.,5,.55),F(u+.37,4.,5,.55));float rd=1.-abs(2.*F(q,3.,6,.52)-1.);float r2=1.-abs(2.*F(q+.21,8.,5,.5)-1.);vec3 b=W(q,9.),c=W(q+.1,27.);float f=smoothstep(0.,.22,b.y-b.x),g=smoothstep(0.,.3,c.y-c.x);
    h=.34*rd*rd+.24*r2*r2+.10*b.z*f+.04*f+.04*g+.27*F(u,20.,5,.6);v=.55*F(u,4.,7,.6)+.25*rd+.12*b.z+.12*F(u,40.,3,.5);
  }else if(L==3){ // sand ripples
    float d=F(u,3.,4,.5)*1.9;float r=sin((u.y*24.+d)*6.2831853);h=.5+.2*r*(.55+.45*F(u,4.,3,.5))+.16*F(u,64.,3,.6)+.12*(F(u,3.,3,.5)-.5);v=.5*F(u,6.,5,.5)+.3*F(u,90.,2,.5)+.1*r+.1;
  }else if(L==4){ // snow
    h=.62*F(u,3.,5,.42)+.12*F(u,48.,3,.6)+.2;v=.55+.35*F(u,64.,2,.5)+.1*F(u,3.,3,.5);
  }else if(L==5){ // gravel
    vec3 a=W(u,13.),b=W(u,27.),c=W(u,52.);float sa=1.-smoothstep(.1,.52,a.x),sb=1.-smoothstep(.08,.5,b.x),sc=1.-smoothstep(.05,.5,c.x);sa*=step(.35,a.z);
    h=max(max(sa*(.55+.45*a.z),sb*(.35+.35*b.z)),sc*.4)+.1*F(u,48.,3,.5);v=mix(c.z,mix(b.z,a.z,step(.05,sa)),step(.05,max(sa,sb)))*.7+.2*F(u,30.,3,.5);
  }else if(L==6){ // cracked mud
    vec2 q=u+.09*vec2(F(u,5.,5,.55),F(u+.3,5.,5,.55));vec3 a=W(q,7.),b=W(q,19.);float br=smoothstep(.35,.6,F(u+.6,4.,4,.5));float e=mix(1.,smoothstep(.0,.13,a.y-a.x),br),f=smoothstep(0.,.10,b.y-b.x);h=.42*e+.10*f+.40*F(u,9.,6,.6)+.06*a.z;v=.35+.25*a.z*e+.3*F(u,8.,5,.55);
  }else if(L==7){ // paving slabs
    vec2 g=u*vec2(6.,6.);g.x+=.5*step(1.,mod(g.y,2.));vec2 i=floor(g),f=fract(g);i.x=mod(i.x,6.);float r=h21(i+2.);vec2 e2=min(f,1.-f);float e=smoothstep(.015,.07,min(e2.x,e2.y)+.02*F(u,40.,2,.5)-.01);h=.5*e+.16*r*e+.22*F(u,24.,5,.55)-.1*ln(u,5.,.6,.03);v=.25+.4*r+.3*F(u,10.,5,.6);
  }else if(L==8){ // painted / worn metal
    float s=ln(u,6.,.4,.02)+.6*ln(u+.31,14.,.9,.03);float f=F(u,5.,6,.55);h=.6+.1*F(u,90.,2,.5)-.3*s-.14*smoothstep(.62,.7,f);v=f*.8+.2*F(u,60.,2,.5);
  }else if(L==9){ // woven cloth
    vec2 p=u*56.*3.14159265;float a=abs(sin(p.x)),b=abs(sin(p.y));float k=step(.5,fract((floor(u.x*56.)+floor(u.y*56.))*.5));h=mix(a*.7+.3*b,b*.7+.3*a,k)*.7+.3*F(u,5.,4,.5);v=F(u,6.,5,.55)*.8+.2*h;
  }else if(L==10){ // concrete / ceramic
    vec3 w=W(u,22.);h=.6+.2*F(u,10.,6,.6)-.35*(1.-smoothstep(.04,.16,w.x))*step(.72,w.z)-.12*ln(u,3.,.7,.012);v=F(u,4.,6,.58);
  }else if(L==11){ // hide / leather
    vec3 a=W(u,24.),b=W(u,60.);h=.45*smoothstep(0.,.25,a.y-a.x)+.25*smoothstep(0.,.3,b.y-b.x)+.3*F(u,5.,5,.5);v=.6*F(u,6.,5,.55)+.4*a.z;
  }else if(L==12){ // wood / bark
    float g=F(u*vec2(1.,1.),4.,3,.5);float s=0.;s=P(vec2(u.x*40.+g*4.,u.y*4.),4.*10.);float s2=F(vec2(u.x,u.y*.25)+vec2(g*.03,0.),32.,3,.6);h=.55*s2+.3*s+.15*F(u,40.,2,.5);v=.6*s2+.4*F(u,3.,4,.5);
  }else if(L==13){ // masonry blocks
    vec2 g=u*vec2(5.,10.);g.x+=.5*step(1.,mod(g.y,2.));vec2 i=floor(g),f=fract(g);i.x=mod(i.x,5.);float r=h21(i+5.);vec2 e2=min(f,1.-f)*vec2(1.,.5);float e=smoothstep(.012,.05,min(e2.x,e2.y)+.03*F(u,30.,3,.5)-.012);h=e*(.5+.18*r)+.28*F(u,18.,5,.6);v=.2+.45*r+.35*F(u,6.,5,.6);
  }else if(L==14){ // ice
    vec2 q=u+.03*vec2(F(u,5.,3,.5),F(u+.5,5.,3,.5));vec3 a=W(q,4.),b=W(q,11.);float e=1.-smoothstep(0.,.03,a.y-a.x),f=1.-smoothstep(0.,.03,b.y-b.x);h=.6+.15*F(u,6.,4,.5)-.3*e-.14*f;v=.4+.5*max(e,f*.7)+.2*F(u,5.,5,.5);
  }else{ // organic pores
    vec3 a=W(u,18.),b=W(u,47.);h=.55*smoothstep(.08,.42,a.x)+.2*smoothstep(.1,.4,b.x)+.25*F(u,6.,5,.5);v=.5*F(u,5.,5,.55)+.5*a.z;
  }
  o=vec4(h,v,0.,1.);}`,SURFS={flow:[0,9],threads:[1,8],karst:[2,13],silt:[3,5],plate:[4,7],slab:[5,8],mud:[6,9],cushion:[7,10],glass:[8,5],shard:[9,9]},SURF_H=DETAIL_H.slice(0,DETAIL_H.indexOf("void main()"))+`void main(){vec2 u=fract(uv);float h=.5,v=.5;int L=uLayer;
  if(L==0){ // flowstone: swollen drops and the little dams that dripping water builds
    vec3 a=W(u+.03*vec2(F(u,5.,4,.5),F(u+.4,5.,4,.5)),8.),b=W(u,21.);float f=F(u,3.,5,.5),k=fract(f*8.),dam=smoothstep(.0,.55,k)*smoothstep(1.,.86,k);h=.34*(1.-smoothstep(.0,.62,a.x))+.16*(1.-smoothstep(0.,.55,b.x))+.32*dam+.16*F(u,30.,4,.55);v=.25+.42*dam+.2*a.z+.2*F(u,7.,5,.55)-.1;
  }else if(L==1){ // a mat of pale threads over dark soil
    float s=0.,a=1.;vec2 q=u+.05*vec2(F(u,4.,4,.5),F(u+.3,4.,4,.5));for(int i=0;i<4;i++){float n=5.+float(i)*4.;float r=1.-abs(2.*F(q+float(i)*.21,n,3,.55)-1.);s=max(s,smoothstep(.93-float(i)*.012,.995,r)*a);a*=.86;}vec3 c=W(u,30.);float cap=(1.-smoothstep(.10,.26,c.x))*step(.72,c.z);h=.30*F(u,9.,6,.55)+.34*s+.42*cap+.08;v=.06+.72*s+.7*cap+.18*F(u,6.,5,.55);
  }else if(L==2){ // limestone fluted by rain: sharp ribs that run downhill
    float w=F(u*vec2(1.,1.),3.,4,.5);float x=u.x*13.+w*3.2+.5*F(u,8.,3,.5);float r=abs(fract(x)-.5)*2.,x2=u.x*37.+w*5.;float r2=abs(fract(x2)-.5)*2.;vec3 p=W(u*vec2(1.,1.),16.);float pit=(1.-smoothstep(.08,.34,p.x))*step(.55,p.z);h=.46*sqrt(r)+.14*r2+.28*F(u,14.,5,.6)-.22*pit+.1;v=.30+.38*r+.25*F(u,5.,6,.55)-.35*pit;
  }else if(L==3){ // silt: soft ripples crossed by drying rills, a scatter of shell
    float d=F(u,3.,4,.5)*2.2;float r=sin((u.x*17.+d)*6.2831853)*.5+.5;vec3 a=W(u,26.);float sh=(1.-smoothstep(.05,.17,a.x))*step(.8,a.z);float rl=1.-abs(2.*F(u+.1,4.,5,.5)-1.);rl=smoothstep(.94,1.,rl);h=.34+.20*r+.18*F(u,40.,4,.55)-.18*rl+.35*sh;v=.38+.2*r*F(u,5.,3,.5)+.26*F(u,8.,5,.5)+.5*sh-.3*rl;
  }else if(L==4){ // deck plate: seams, rows of bolts, and the places where it has gone through
    vec2 g=u*vec2(4.,6.);g.x+=.5*step(1.,mod(g.y,2.));vec2 i=floor(g),f=fract(g);i.x=mod(i.x,4.);float id=h21(i+11.);vec2 e2=min(f,1.-f)*vec2(1.5,1.);float e=min(e2.x,e2.y),seam=smoothstep(.008,.03,e);vec2 bv=vec2(fract(f.x*9.),fract(f.y*6.))-.5;float edge=step(min(f.y,1.-f.y),.10)+step(min(f.x,1.-f.x),.066);float bolt=smoothstep(.22,.12,length(bv*vec2(1.,1.)))*step(.5,edge)*seam;float rust=smoothstep(.50,.60,F(u,4.,7,.58)+.10*(1.-seam)),eat=smoothstep(.61,.66,F(u+.4,5.,7,.6));h=.5*seam+.2*bolt+.07*id+.08*F(u,60.,3,.5)-rust*.10*F(u,40.,3,.6)-eat*.42;v=clamp(.10+.16*id+.8*rust*(.6+.5*F(u,30.,4,.6))+.06*F(u,50.,2,.5)-.12*eat,0.,1.);
  }else if(L==5){ // pale slab with rings of lichen
    vec2 q=u+.05*vec2(F(u,5.,4,.5),F(u+.3,5.,4,.5));vec3 b=W(q,4.),c=W(q+.1,13.);float f=smoothstep(0.,.05,b.y-b.x),g=smoothstep(0.,.10,c.y-c.x);vec3 l=W(u,10.);float rg=step(.45,l.z)*smoothstep(.40,.30,l.x)*(.45+.55*smoothstep(.10,.28,l.x));h=.40*f+.12*g*b.z+.30*F(u,10.,6,.58)+.10*rg;v=.62*f+.16*b.z+.22*F(u,6.,6,.55)-.42*rg;
  }else if(L==6){ // worked mud: soft furrows, clods, the holes left by feet
    float r=sin((u.y*11.+.45*F(u,4.,3,.5)*3.)*6.2831853)*.5+.5;vec3 a=W(u,23.),b=W(u,12.);float ft=(1.-smoothstep(.10,.26,b.x))*step(.74,b.z);h=.30*r+.26*(1.-smoothstep(.0,.6,a.x))+.30*F(u,18.,5,.55)-.30*ft;v=.24+.24*r+.36*F(u,7.,6,.55)+.12*a.z-.25*ft;
  }else if(L==7){ // cushions of alpine growth with flowers in them
    vec3 a=W(u,11.),b=W(u,29.),c=W(u,46.);float ca=1.-smoothstep(.0,.66,a.x),cb=1.-smoothstep(0.,.6,b.x);float fl=(1.-smoothstep(.06,.17,c.x))*step(.80,c.z)*step(.4,a.z);h=.50*ca+.24*cb+.20*F(u,60.,2,.5)+.12*fl;v=clamp(.10+.34*a.z+.24*cb+.16*F(u,12.,4,.55)+1.*fl,0.,1.);
  }else if(L==8){ // black glass sand: fine ripples and tubes where current ran
    float d=F(u,3.,4,.5)*2.4;float r=sin((u.y*31.+d)*6.2831853)*.5+.5;vec2 q=u+.10*vec2(F(u,5.,5,.6),F(u+.5,5.,5,.6));float t=smoothstep(.955,.995,1.-abs(2.*F(q,4.,3,.45)-1.));vec3 a=W(u,60.);h=.40+.08*r*F(u,4.,3,.5)+.14*F(u,70.,2,.6)+.34*t+.10*(1.-smoothstep(0.,.5,a.x))-.12;v=.22+.12*r+.30*F(u,6.,5,.55)+.3*step(.86,a.z)*(1.-smoothstep(.1,.4,a.x))+.35*t;
  }else{ // shattered glass: flat faces, each with its own tilt
    vec2 p=u*9.,i=floor(p),f=p-i;float A=9.,B=9.;vec2 id=vec2(0.),rr=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,9.),r=g+h22(c+3.7)*.9+.05-f;float d=dot(r,r);if(d<A){B=A;A=d;id=c;rr=r;}else if(d<B)B=d;}vec2 t=h22(id+17.)-.5;float e=sqrt(B)-sqrt(A);float cc=sin(length(rr+t)*38.)*.03;h=.45+dot(rr,t)*.75+cc+.05*F(u,50.,2,.5)-.30*(1.-smoothstep(.0,.05,e))+.12*(h21(id)-.5);v=.18+.5*h21(id+5.)+.4*(1.-smoothstep(0.,.05,e))+.12*F(u,9.,4,.5);
  }
  o=vec4(h,v,0.,1.);}`,DETAIL_N="in vec2 uv;out vec4 o;uniform sampler2D uT;uniform float uK;void main(){vec2 e=1./vec2(textureSize(uT,0));float l=texture(uT,uv-vec2(e.x,0)).r,r=texture(uT,uv+vec2(e.x,0)).r,d=texture(uT,uv-vec2(0,e.y)).r,t=texture(uT,uv+vec2(0,e.y)).r;vec4 c=texture(uT,uv);vec2 n=vec2(l-r,d-t)*uK;n/=sqrt(1.+dot(n,n));o=vec4(n*.5+.5,clamp(c.r,0.,1.),clamp(c.g,0.,1.));}",LIGHT=`
uniform sampler2DArrayShadow uShadow;
#ifndef LB
#define LB 0.
#endif
#ifndef HN
#define HN
uniform sampler2D uHgt;uniform sampler2D uNrm;
#endif
#ifndef NT
#define NT
uniform sampler2D uNoi;
#endif
// clouds draw their shadows over the land, and the wind moves them
float cloudSh(vec2 w){if(uWind.w<.01)return 1.;return 1.-uWind.w*smoothstep(.45,.60,texture(uNoi,(w-uWind.xy*uCam.w*(4.+5.*uWind.z))*.0000082).w);}
float terrSh(vec3 wp){vec2 g=(wp.xz+uMap.x)/uMap.y;if(any(lessThan(g,vec2(0.)))||any(greaterThan(g,vec2(uMap.w-1.))))return uSunCol.w;float s=texture(uNrm,(g+.5)/uMap.w).a;float h=texelFetch(uHgt,ivec2(g+.5),0).r;return mix(s,1.,smoothstep(5.,22.,wp.y-h))*cloudSh(wp.xz);}
vec3 skyEnv(vec3 d,float rough){float y=d.y;vec3 c=mix(uHor.rgb,uZen.rgb,smoothstep(-.02,.62+.3*rough,y));vec3 g=mix(vec3(dot(uGnd.rgb,vec3(.3,.6,.1))),uGnd.rgb,.55);c=mix(c,g,smoothstep(.06+rough*.35,-.12-rough*.4,y));float s=max(dot(d,uSun.xyz),0.);float k=mix(260.,5.,sqrt(rough));c+=uSunCol.rgb*uSun.w*pow(s,k)*(k+2.)*.011*(1.-uZen.w*.7);return c;}
float shSample(int c,vec3 p,float r,float ang){float s=0.;float ca=cos(ang),sa=sin(ang);for(int i=0;i<SHTAPS;i++){float fi=float(i)+.5;float a=fi*2.39996323;float rr=sqrt(fi/float(SHTAPS))*r;vec2 o=vec2(cos(a),sin(a))*rr;o=vec2(o.x*ca-o.y*sa,o.x*sa+o.y*ca);s+=texture(uShadow,vec4(p.xy+o*uSplit.w,float(c),p.z));}return s/float(SHTAPS);}
float shadowAt(vec3 wp,vec3 n,float vd,vec2 fc){float tsh=terrSh(wp);
#ifdef NOSH
return tsh;
#else
  if(vd>uSplit.z||tsh<.01)return tsh;int c=vd<uSplit.x?0:vd<uSplit.y?1:2;float ang=6.2831*fract(uMisc.y+52.9829189*fract(dot(fc,vec2(.06711056,.00583715))));
  float nl=max(dot(n,uSun.xyz),0.);vec3 q=wp+n*(c==0?.05:c==1?.14:.42)*(1.6-nl);vec4 p=uSh[c]*vec4(q,1.);vec3 s=p.xyz*.5+.5;if(any(lessThan(s.xy,vec2(.003)))||any(greaterThan(s.xy,vec2(.997)))){if(c==2)return tsh;c++;p=uSh[c]*vec4(q,1.);s=p.xyz*.5+.5;}
  s.z-=(c==0?.00025:c==1?.0004:.0007)*(1.+min(sqrt(1.-nl*nl)/max(nl,.08),7.)*.9);float r=shSample(c,s,c==0?2.4:1.7,ang);float fade=smoothstep(uSplit.z*.82,uSplit.z,vd);return tsh*mix(r,1.,fade);
#endif
}
float D_GGX(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d+1e-5);}
float V_S(float nv,float nl,float a){float k=a*.5+.03;return .25/((nv*(1.-k)+k)*(nl*(1.-k)+k));}
vec3 shade(vec3 wp,vec3 N,vec3 gN,vec3 V,vec3 alb,float metal,float rough,float ao,float sh,vec3 emis){
  rough=clamp(rough,.06,1.);float nv=max(dot(N,V),1e-3),a=rough*rough;vec3 F0=mix(vec3(.04),alb,metal),dif=alb*(1.-metal);vec3 L=uSun.xyz;float nl=max(dot(N,L),0.);
  vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);vec3 F=F0+(1.-F0)*pow(1.-vh,5.)*(1.-.88*smoothstep(.5,.9,rough));
  vec3 c=(dif*.3183*(1.-F)+F*min(D_GGX(nh,a)*V_S(nv,nl,a),9.))*uSunCol.rgb*uSun.w*nl*sh*3.1416;
  float up=N.y*.5+.5;vec3 sun=uSunCol.rgb*uSun.w,amb=(mix(uGnd.rgb,mix(uAm[1].rgb,uAm[0].rgb,max(N.y,0.)),smoothstep(0.,1.,up))+sun*.020*max(dot(N,vec3(uSun.x,.25,uSun.z)),0.)*(1.-.6*uZen.w))*uGnd.w;amb+=uGnd.rgb*sun*uSun.y*(1.-up)*(.10+.12*sh);c+=dif*amb*ao;
  vec3 R=reflect(-V,N);vec3 env=skyEnv(R,rough);float hor=clamp(1.+dot(R,gN)*1.3,0.,1.);vec2 ab;{vec4 r4=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(r4.x*r4.x,exp2(-9.28*nv))*r4.x+r4.y;ab=vec2(-1.04,1.04)*a4+r4.zw;}
  c+=env*(F0*ab.x+ab.y)*ao*hor*hor*mix(1.,.45+.55*sh,.6);
  int n=int(uMisc.w);for(int i=0;i<n;i++){vec4 lp=uL[i*2];vec3 d=lp.xyz-wp;float d2=dot(d,d);if(d2>lp.w*lp.w)continue;float dd=sqrt(d2)+1e-3;vec3 l=d/dd;float at=1.-d2/(lp.w*lp.w);at=at*at/(1.+d2*.35);float k=max(dot(N,l),0.);vec3 h=normalize(l+V);c+=uL[i*2+1].rgb*at*(dif*k+F0*k*min(D_GGX(max(dot(N,h),0.),a)*.25,6.));}
  return c+emis+dif*uMisc.z*vec3(.7,.8,1.)*up;}
vec3 applyFog(vec3 c,vec3 wp){vec3 d=wp-uCam.xyz;float l=length(d);d/=max(l,1e-3);float h0=uCam.y-uFog2.y,k=uFog2.x;float ky=k*d.y;float od=uFog.w*exp(-max(h0,-20.)*k)*(abs(ky*l)>1e-3?(1.-exp(-clamp(ky*l,-20.,40.)))/ky:l);od=max(0.,od-uFog2.w*uFog.w);float f=1.-exp(-od);float s=pow(max(dot(d,uSun.xyz),0.),8.);float co=dot(d,uSun.xyz);vec3 fc=mix(uFog.rgb*mix(mix(vec3(.80,.92,1.10),vec3(.60,.76,1.10),1.-smoothstep(.10,.5,uSun.y)),vec3(1.05,1.,.94),smoothstep(-.8,.8,co)),uSunCol.rgb*uSun.w*.28,s*uFog2.z);return mix(c,fc,clamp(f,0.,1.));}
`,SKY_FS=GLOBALS+NOISE+`in vec2 uv;out vec4 o;uniform vec4 uMoon;uniform vec4 uMoonC;uniform vec4 uMoon2;uniform float uStars;

#ifndef SK
#define SK 0
#endif
uniform sampler2D uNoi;
float cl(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*texture(uNoi,p*.00390625).x;p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;} // six sizes of the same noise, read from the table
vec3 planet(vec3 d,vec4 m,vec3 col,vec3 bg,float ring){vec3 z=normalize(m.xyz);float cr=cos(m.w),dd=dot(d,z);vec3 x=normalize(cross(vec3(0,1,.2),z)),y=cross(z,x);vec2 p=vec2(dot(d,x),dot(d,y))/sin(m.w);float r=length(p);vec3 c=bg;
  if(ring>.5&&dd>0.){vec2 q=vec2(p.x*.94+p.y*.34,(-p.x*.34+p.y*.94)*4.2);float rr=length(q);bool front=q.y<0.;float rg=smoothstep(1.35,1.45,rr)*smoothstep(2.35,2.2,rr)*(.35+.65*vn(vec2(rr*34.,1.)))*(.6+.4*step(.03,abs(rr-1.86)))*smoothstep(.02,.45,dd);if(front||r>1.)c=mix(c,col*1.15*uSunCol.rgb*.8+bg*.6,rg*.42);}
  if(dd>0.&&r<1.){vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));vec3 wn=n.x*x+n.y*y-n.z*z;float l=max(0.,dot(wn,uSun.xyz));float t=fbm2(p*3.+vec2(p.y*2.,7.))*.6+.4*vn(vec2(p.y*14.+fbm2(p*4.)*2.,2.));vec3 s=col*(.55+.7*t)*l*1.5;float rim=pow(1.-n.z,3.);s+=uZen.rgb*rim*.4;float a=smoothstep(1.,.985,r);vec3 lit=max(bg*.86,vec3(0.))+s*.8;c=mix(c,lit,a);}
  return c;}
#if SK==1
// a roof far overhead. Daylight stands in its cracks, small lights live on it, and stone hangs down
vec3 wo(vec2 u){vec2 i=floor(u),f=u-i;float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+h22(i+g)*.9-f;float q=dot(r,r);if(q<a){b=a;a=q;id=h21(i+g+3.);}else if(q<b)b=q;}return vec3(sqrt(a),sqrt(b),id);}
void main(){vec4 a=uInvVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam.xyz);float y=d.y;vec3 sc=uSunCol.rgb*uSun.w;float up=max(y,0.)+.035;vec2 p=(uCam.xz*.6+d.xz/up*260.)/260.;float far=length(d.xz)/up;
  vec2 q=p*.42+.33*vec2(fbm2(p*1.3),fbm2(p*1.3+7.));vec3 c1=wo(q);float n=fbm2(p*3.1),n2=fbm2(p*9.+n*2.);float e=c1.y-c1.x+(n2-.5)*.12+(n-.5)*.10;float open=smoothstep(.30,.75,vn(q*1.7+40.));float cr=smoothstep(.075*open+.004,.0,e),glow=exp(-max(e,0.)*(9.-4.*open))*(.25+.75*open);
  vec3 rock=mix(vec3(.030,.026,.028),vec3(.105,.085,.070),n*.7+.3*n2)*(.55+.9*smoothstep(.3,.7,n2));float hang=smoothstep(.55,.9,vn(p*7.))*.5;vec3 c=rock*(1.-hang)*(uHor.rgb*3.+glow*sc*.55);
  float day=smoothstep(.10,.3,uSun.w*.05);c+=sc*glow*glow*.045;c=mix(c,sc*.55*(.8+.5*n)+.02,cr*.95);
  {vec2 g=p*24.,i=floor(g);vec3 k=h33(vec3(i,2.));float st=smoothstep(.13,.0,length(g-i-.2-.6*k.xy))*step(.80,k.z)*smoothstep(.45,.62,vn(p*1.9+9.));c+=st*vec3(.30,1.,.86)*(.5+.5*sin(uCam.w*(1.+k.x)+k.y*40.))*.8*smoothstep(9.,2.,far);}
  float hz=exp(-max(y,0.)*4.6);c=mix(c,uFog.rgb,clamp(hz*1.05,0.,1.));
  {float an=atan(d.x,d.z);for(int i=0;i<3;i++){float f=11.+float(i)*9.,w=an*f/6.2831853*2.,ix=floor(w),k=h21(vec2(mod(ix,f*2.),float(i)*5.));if(k<.45)continue;float x=abs(fract(w)-.5-(k-.7)*.5),t=clamp(y*(2.2-float(i)*.4),0.,1.),th=(.10+.12*k)*(.62+1.5*pow(abs(t-.45),2.)*2.)+.03*vn(vec2(y*30.,k*50.));float m=smoothstep(th,th-.03,x)*smoothstep(-.02,.02,y);c=mix(c,uFog.rgb*(.50+.17*float(i))+rock*.25,m*(.80-.2*float(i))*smoothstep(.62,.30,y));}}
  o=vec4(max(c,0.),1.);}
#else
void main(){vec4 a=uInvVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam.xyz);float y=d.y;float s=max(dot(d,uSun.xyz),0.);
  float lo=1.-smoothstep(.10,.55,uSun.y),az=dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4))*.5+.5;vec3 H=mix(uHor.rgb,uHor.rgb*mix(vec3(.40,.60,1.12),vec3(1.10,.98,.82),smoothstep(.05,.95,az)),lo*(1.-.7*uZen.w));
  vec3 c=mix(H,uZen.rgb*mix(vec3(.74,.94,1.12),vec3(1.),uZen.w*uZen.w)*(uStars>0.?.7:1.),pow(smoothstep(-.03,.70,y),.46));float hz=exp(-max(y,0.)*7.);vec3 sc=uSunCol.rgb*uSun.w;
  if(uStars>0.&&uFog.w>1e-7)c*=mix(vec3(1.),vec3(.42,.52,.72),smoothstep(-.02,.35,y));
  c+=(sc*(pow(s,6.)*.06+pow(s,48.)*.12+pow(s,420.)*.55)*(1.-uZen.w*.6)+sc*hz*pow(s,3.)*.12)*(uFog.w>1e-7?1.:.012);
  if(uStars>0.){vec3 q=d*190.;vec3 i=floor(q);vec3 r=h33(i);float st=smoothstep(.12,.0,length(fract(q)-.5-(r-.5)*.6))*step(.965,r.x);c+=st*uStars*(uFog.w>1e-7?.35+3.*r.z*r.z*r.z:3.)*vec3(.75+.5*r.y,.9,1.15)*(.6+.4*sin(uCam.w*3.+r.z*60.))*smoothstep(0.,.25,y);float mw=fbm2(vec2(d.x*3.+d.y*2.,d.z*3.)*2.);c+=uStars*.05*mw*mw*smoothstep(.0,.4,y)*vec3(.6,.7,1.);}
  #if SK==3
  {vec3 bn=normalize(vec3(uSun.z*.62,.78,-uSun.x*.62)),bx=normalize(cross(bn,vec3(0.,1.,0.))),by=cross(bx,bn);float x=dot(d,bn)-.05,t=atan(dot(d,by),dot(d,bx));float w=.030,bk=vn(vec2(t*5.+3.,1.))+.35*vn(vec2(t*34.,2.));float on=smoothstep(.62,.66,bk+.12*vn(vec2(t*160.,x*300.)));float e=smoothstep(w,w-.0016,abs(x)),k=x/w;float pl=.72+.28*step(.06,abs(fract(t*46.)-.5))*step(.10,abs(abs(k)-.55))-.25*step(.62,h21(vec2(floor(t*92.),floor(k*4.))));vec3 bc=(sc*.20*pl*(.5+.5*k*.6+.35)+uZen.rgb*.35)*mix(1.,.55,smoothstep(.7,1.,abs(k)));float lt=step(.90,h21(vec2(floor(t*420.),floor(k*9.))))*uStars;bc+=vec3(1.,.72,.40)*lt*.6;c=mix(c,bc+c*.35,e*on*smoothstep(.02,.22,y)*.92);
    vec2 g=vec2(t*60.,x*420.),i=floor(g);float db=step(.93,h21(i))*smoothstep(.34,.12,length(fract(g)-.5))*smoothstep(.11,.02,abs(x))*(1.-e*on);c+=(sc*.16)*db*smoothstep(.04,.25,y);}
#endif
  c=planet(d,uMoon,uMoonC.rgb,c,uMoonC.w);if(uMoon2.w>0.)c=planet(d,uMoon2,vec3(.75,.72,.68),c,0.);
  c+=sc*smoothstep(.99972,.99985,s)*26.*(1.-uZen.w*.8);
  if(y>.005&&uZen.w>.01){vec2 p=d.xz/(y+.11);
#if SK==2
    vec2 eye=normalize(uSun.xz+vec2(.001))*-1.9;{vec2 g=p-eye;float l=length(g),tw=2.6*exp(-l*.62)+uCam.w*.02*exp(-l*.5);g=mat2(cos(tw),sin(tw),-sin(tw),cos(tw))*g;p=eye+g*vec2(1.,1.+.5*exp(-l));}float el=length(d.xz/(y+.11)-eye);
#endif
    float t=uCam.w*.006;vec2 w=uWind.xy*t*3.;float cov=uZen.w;float dn=cl(p*.85+w);float dn2=cl(p*2.6+w*1.4+dn);float ds=dn*1.25+dn2*.32,th=1.13-.67*cov,m=smoothstep(th,th+.13+.12*cov,ds),tk=clamp((ds-th)*2.4,0.,1.);
    vec2 lp=p+uSun.xz*.09;float dl=cl(lp*.85+w)*1.25+cl(lp*2.6+w*1.4+dn)*.32;float lit=clamp(.62+(ds-dl)*3.6-tk*.55*(.4+.6*cov),0.,1.);
    vec3 dark=mix(H*.74,uZen.rgb,.42)*(1.-uHor.w*.75);vec3 cc=mix(dark,sc*.33+mix(H,uZen.rgb,.25)*.62,lit*lit*(3.-2.*lit))*(1.-.35*uHor.w);cc+=sc*pow(s,10.)*.5*(1.-tk)*(1.-uHor.w);cc+=uMisc.z*vec3(.6,.7,1.)*m*vn(p*2.);
    float f=smoothstep(.005,.14,y);
#if SK==2
    {float dp=dn*1.25+dn2*.32;vec2 g=floor(p*.9);float t2=floor(uCam.w*2.6),fk=h21(g+t2*7.1);fk=smoothstep(.86,1.,fk)*(1.-fract(uCam.w*2.6))*smoothstep(.48,.0,length(fract(p*.9)-.5)+.25*(dn2-.5));float ed=smoothstep(.55,.95,dp)*smoothstep(1.35,.95,dp);cc+=vec3(.46,.17,1.)*(ed*.16+fk*(.4+1.4*ed))*(.35+uZen.b*6.);float ey=exp(-el*el*2.4);cc=mix(cc,cc*.6+vec3(.62,.30,1.)*(.55+.7*dn2),ey*.75);m=max(m,ey);}
#endif
#if SK==4
    cc=mix(cc,vec3(dot(cc,vec3(.33)))*1.16,.25);
#endif
    c=mix(c,cc,m*f*.94);
    float ci=cl(p*vec2(.35,1.5)+w*.6+9.)*cl(p*3.+w);c+=ci*ci*sc*.12*f*(1.-m);}
#if SK==4
  // towers of cloud standing on the horizon, two ranks deep
  {float an=atan(d.x,d.z);for(int i=0;i<2;i++){float f=float(i),k=6.2831853;vec2 q=vec2((an/k+.5)*(9.+f*5.),y*(7.5+f*3.)+f*9.);q.x+=uCam.w*.0015*(1.+f);float b=vn(vec2(q.x*1.,f*3.))*.6+.4*vn(vec2(q.x*2.7,f*7.));float n=0.,am=.5;vec2 w=q*2.3;for(int j=0;j<5;j++){n+=am*(1.-abs(2.*vn(w)-1.));w=w*2.1+3.;am*=.52;}float top=(.045+.36*b*b)*(1.-f*.25);float g=top-y+(n-.62)*.10;float m=smoothstep(0.,.018,g)*smoothstep(1.,.75,abs(an)/3.1416*1.02+.0)*(.0+1.);float li=clamp(.35+1.1*(n-.45)+.55*smoothstep(.0,.16,y)+.35*dot(normalize(d.xz),normalize(uSun.xz+1e-3)),0.,1.);vec3 cc=mix(mix(uHor.rgb,uZen.rgb,.45)*.72,sc*.30+uHor.rgb*.55,li);c=mix(c,mix(cc,uFog.rgb,.18+.25*f),m*.94);}}
#endif
  c=mix(c,mix(uFog.rgb,sc*.28,pow(s,8.)*uFog2.z),smoothstep(.16,-.02,y)*clamp(uFog.w*420.,0.,.97));
  o=vec4(max(c,0.),1.);}
#endif
`,UNIT_VS=GLOBALS+NOISE+`
layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;layout(location=2)in uvec4 aB;layout(location=3)in uvec4 aF;layout(location=4)in vec4 aT;
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;layout(location=7)in vec4 i2;layout(location=8)in vec4 i3;
uniform mat4 uSVP;uniform vec4 uPivot;uniform float uDetail;uniform float uChain;
#ifndef STATIC
uniform sampler2D uAnim;
void boneAt(int b,float row,out vec4 q,out vec4 p){int r=int(row);float f=row-float(r);vec4 q0=texelFetch(uAnim,ivec2(b*2,r),0),q1=texelFetch(uAnim,ivec2(b*2,r+1),0);if(dot(q0,q1)<0.)q1=-q1;q=normalize(mix(q0,q1,f));p=mix(texelFetch(uAnim,ivec2(b*2+1,r),0),texelFetch(uAnim,ivec2(b*2+1,r+1),0),f);}
void bone(int b,out vec4 q,out vec4 p){boneAt(b,i1.x,q,p);if(i1.z>.002){vec4 q2,p2;boneAt(b,i1.y,q2,p2);if(dot(q,q2)<0.)q2=-q2;q=normalize(mix(q,q2,i1.z));p=mix(p,p2,i1.z);}}
#endif
#ifdef STATIC
out vec3 vL;
#endif
out vec3 vW;out vec3 vN;out vec3 vR;flat out vec3 vRN;flat out vec4 vQ;out vec4 vA;flat out uvec4 vM;flat out vec4 vI;flat out vec4 vI2;flat out vec3 vMv;
void main(){int mat=int(aB.w);uint fl=aF.x;vec3 P=aP,N=aN.xyz;float flex=float(aF.w)/255.;vec4 Q=vec4(0,0,0,1);vec3 W;float sc=1.;
#ifdef STATIC
  vL=mat==20?vec3(vec2(aB.xy)/255.,float(aF.y)):vec3(0.,0.,-1.);
  sc=i0.w;Q=i1;W=qrot(Q,P*sc)+i0.xyz;vec3 NW=qrot(Q,N);
  if(flex>0.){float t=uCam.w*(1.+uWind.z*.6)+i0.x*.31+i0.z*.17;float g=sin(t)+.5*sin(t*2.3+P.x*2.);W.xz+=uWind.xy*flex*flex*(g*.35+.35)*uWind.z*.55*sc;W.xz+=vec2(sin(t*3.1+P.y*3.+P.x*5.),cos(t*2.7+P.x*4.))*flex*.035*uWind.z*sc;}
#else
  // optional parts: group g (1..15) is shown only when bit g of the variant is set; 16+ hidden when set
  uint grp=aF.y;uint bits=uint(i2.w);if(grp>0u){bool on=grp<16u?((bits>>grp)&1u)==1u:((bits>>(grp-16u))&1u)==0u;if(!on){gl_Position=vec4(2.,2.,2.,1.);return;}}
  vec4 q,p;bone(int(aB.x),q,p);vec3 S=P*p.w;vec3 X=qrot(q,S)+p.xyz;vec3 NN=qrot(q,N);float wt=float(aB.z)/255.;
  if(wt>.003){vec4 q2,p2;bone(int(aB.y),q2,p2);vec3 P2=P;if((fl&16u)!=0u)P2.y+=uChain;X=mix(X,qrot(q2,P2*p2.w)+p2.xyz,wt);NN=normalize(mix(NN,qrot(q2,N),wt));}
  Q=q;
  if((fl&2u)!=0u&&abs(i3.w)>.001){vec4 qp=vec4(sin(-i3.w*.5),0.,0.,cos(i3.w*.5));vec3 o=vec3(0.,uPivot.w,uPivot.z);X=qrot(qp,X-o)+o;NN=qrot(qp,NN);Q=qmul(qp,Q);}
  if((fl&1u)!=0u&&abs(i1.w)>.001){vec4 qa=vec4(0.,sin(i1.w*.5),0.,cos(i1.w*.5));vec3 o=vec3(uPivot.x,0.,uPivot.y);X=qrot(qa,X-o)+o;NN=qrot(qa,NN);Q=qmul(qa,Q);}
  if(flex>0.){float t=uCam.w*(3.+uWind.z)+i0.x*1.7+i0.z*2.3;float a=flex*flex*uDetail;X+=NN*(sin(t+P.y*4.5+P.x*3.)*.075+sin(t*1.7+P.y*8.)*.03)*a*(.4+uWind.z);}
  sc=i2.z;vec4 qy=vec4(0.,sin(i0.w*.5),0.,cos(i0.w*.5));vec3 up=normalize(vec3(i2.x,1.,i2.y));vec4 qt=normalize(vec4(cross(vec3(0,1,0),up),1.+up.y));vec4 qw=qmul(qt,qy);Q=qmul(qw,Q);W=qrot(qw,X*sc)+i0.xyz;vec3 NW=qrot(qw,NN);
#endif
#ifdef DEPTH
  gl_Position=uSVP*vec4(W,1.);gl_Position.z=max(gl_Position.z,-gl_Position.w);
#else
  gl_Position=uVP*vec4(W,1.);vW=W;vN=NW;vR=P;vRN=N;vQ=Q;vA=vec4(aN.w,float(aF.z)/255.,aT.x,flex);vM=uvec4(aB.w,fl,uint(i3.x),0u);vI=i3;vI2=vec4(i2.w,sc,i0.y,i0.x*.37+i0.z*.71);vMv=vec3(0.);if(i1.y>4194303.){float c=i1.y-4194304.,k=floor(c/2048.);vMv=vec3(k-1024.,c-k*2048.-1024.,1600.)/1600.;}
#ifdef STATIC
  vM.z=uint(i2.x);vI=vec4(i2.x,i2.y,0.,0.);vI2=vec4(i2.z,sc,i0.y-i2.w,i2.z);
#endif
#endif
}`,DEPTH_FS="void main(){}",DEPTHC_FS="in vec3 vL;uniform sampler2DArray uLeaf;void main(){if(vL.z>-.5&&texture(uLeaf,vL).a<.42)discard;}",UNIT_FS=GLOBALS+NOISE+LIGHT+`
in vec3 vW;in vec3 vN;in vec3 vR;flat in vec3 vRN;flat in vec4 vQ;in vec4 vA;flat in uvec4 vM;flat in vec4 vI;flat in vec4 vI2;flat in vec3 vMv;layout(location=0)out vec4 o;
uniform sampler2D uPal;uniform sampler2DArray uDet;uniform float uBias;uniform vec3 uTeam[8];
#ifdef STATIC
in vec3 vL;uniform sampler2DArray uLeaf;
#endif
void main(){int m=int(vM.x);
#ifdef STATIC
  if(m==20){vec4 t=texture(uLeaf,vL);vec3 V=uCam.xyz-vW;float dist=length(V);V/=dist;float a=t.a*(1.+min(3.,max(0.,log2(max(length(dFdx(vL.xy)),length(dFdy(vL.xy)))*512.)))*.11);
    float nf=smoothstep(.8,4.5,dist);if(nf<1.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>nf*nf)discard;
#ifdef A2C
    a=clamp((a-.5)/max(fwidth(a),.02)+.5,0.,1.);if(a<.02)discard;
#else
    if(a<.5)discard;a=1.;
#endif
    vec4 pf=texelFetch(uPal,ivec2(30,int(vM.z)),0);float hu=fract(vI2.w*3.713),h2=fract(vI2.w*7.31);vec3 alb=pf.rgb*(.16+1.12*t.b*t.b+.25*t.b)*(1.+(vA.z-.5)*.45)*mix(vec3(.84,.94,.8),vec3(1.2,1.06,.82),hu)*(.85+.35*h2);vec3 N0=normalize(vN);vec3 fN=normalize(cross(dFdx(vW),dFdy(vW)));if(dot(fN,V)<0.)fN=-fN;
    vec3 N=normalize(N0+fN*.12+vec3(t.r-.5,(t.b-.5)*.5,t.g-.5)*1.9);float ao=vA.x*vA.x*(.45+.55*t.b);float up=smoothstep(.3,.9,N.y);if(uMisc.x>.01){float sn=smoothstep(.35,.7,up*.75+t.b*.35)*uMisc.x;alb=mix(alb,vec3(.82,.87,.93),sn);}alb=mix(alb,uDust.rgb,.06);
    float burn=vI.y;alb=mix(alb,vec3(.03,.024,.02),clamp(burn*1.3,0.,1.));float sh=shadowAt(vW+fN*.12,N0,dist,gl_FragCoord.xy);sh*=mix(.55,1.,ao);vec3 c=shade(vW,N,N,V,alb,0.,mix(.9,.74,t.b),ao,sh,vec3(0.));float tr=pow(max(dot(-V,uSun.xyz),0.),2.);c+=alb*vec3(1.15,1.2,.6)*uSunCol.rgb*uSun.w*(.03+.30*tr)*sh*t.b*(1.-burn);
    c=applyFog(c,vW);o=vec4(min(c,vec3(60.)),a);return;}
#endif
  vec4 pa=texelFetch(uPal,ivec2(m*2,int(vM.z)),0),pb=texelFetch(uPal,ivec2(m*2+1,int(vM.z)),0);
  vec3 V=uCam.xyz-vW;float dist=length(V);V/=dist;vec3 N=normalize(vN);
#ifdef TWOSIDE
  if(!gl_FrontFacing)N=-N;
#else
  bool shoal=(vM.y&32u)!=0u;if(shoal&&!gl_FrontFacing)N=-N;
#endif
  vec3 gN=N;vec3 alb=pa.rgb;float metal=pb.x,rough=pb.y,emi=pb.z;float ao=clamp(vA.x,0.,1.);float wear=vA.y;float lay=pa.w;
  alb*=1.+(vA.z-.5)*.34;
  float px=dist/uRes.y;vec4 d1=vec4(.5,.5,.5,.5);
#ifndef LOWDET
#ifdef STATIC
  if(px<.9){
#else
  if(px<.12){
#endif
    vec3 an=abs(vRN);vec2 uvw=an.x>an.y&&an.x>an.z?vR.zy:an.y>an.z?vR.xz:vR.xy;bool cl=m==5||m==6;float fk=cl?4.6:lay==15.&&m==8?5.5:lay==11.?2.6:1.;d1=texture(uDet,vec3(uvw*pb.w*fk+vI2.w*.13,lay),LB);vec2 dn=d1.xy*2.-1.;float k=smoothstep(.12,.02,px);if(fk>1.){float ft=px*pb.w*fk*50.;float fw=smoothstep(.62,.22,ft)*(m==8?.45:.75);dn*=fw;d1.z=mix(.62,d1.z,fw);}
    if(cl&&lay==9.){float s0=vI2.w*7.;vec2 f1=vec2(27.,7.)*uvw+s0,f2=vec2(13.,-19.)*uvw+s0*1.7;float w1=sin(uvw.y*11.+s0)*1.6,w2=sin(uvw.x*17.+s0*.6)*1.3,a1=.5+.5*sin(uvw.y*6.+uvw.x*4.+s0*2.3),a2=.5+.5*sin(uvw.y*9.-uvw.x*7.+s0);float p1=f1.x+f1.y+w1,p2=f2.x+f2.y+w2;dn+=.30*a1*cos(p1)*vec2(1.,.3)+.24*a2*cos(p2)*vec2(.55,-.8);d1.w=clamp(d1.w+.10*(a1*sin(p1)+a2*sin(p2)),0.,1.);}vec3 off=an.x>an.y&&an.x>an.z?vec3(0.,dn.y,dn.x):an.y>an.z?vec3(dn.x,0.,dn.y):vec3(dn.x,dn.y,0.);N=normalize(N+qrot(vQ,off)*k*(m==5||m==6?.45:.62));
#ifdef STATIC
    // seen from further off the same pattern is read at a larger measure, so that walls keep their courses instead of going flat
    if(px>.03&&!cl){float h=smoothstep(.03,.10,px)*smoothstep(.9,.45,px);vec4 d2=texture(uDet,vec3(uvw*pb.w*(px>.2?.16:.34)+vI2.w*.13,lay));vec2 e2=d2.xy*2.-1.;vec3 o2=an.x>an.y&&an.x>an.z?vec3(0.,e2.y,e2.x):an.y>an.z?vec3(e2.x,0.,e2.y):vec3(e2.x,e2.y,0.);N=normalize(N+qrot(vQ,o2)*h*.55);d1.zw=mix(d1.zw,d2.zw,h*.8);}
#endif
    }
#endif
  float hgt=d1.z,var=d1.w;
  vec4 big=texture(uDet,vec3((vR.xy+vR.zz*.7)*pb.w*.23+vI2.w,8.));
  alb*=.72+.56*mix(var,big.w,.5);
  bool paint=m<=1||m==19;
  if(paint){float w=wear*1.25+(1.-hgt)*.55+big.w*.75;float chip=smoothstep(1.18,1.42,w);vec4 st=texelFetch(uPal,ivec2(6,int(vM.z)),0);alb=mix(alb,st.rgb*(.6+.5*var),chip);metal=mix(metal,.92,chip);rough=mix(rough+.18*(var-.5),.38,chip);float under=smoothstep(1.02,1.18,w)*(1.-chip);alb=mix(alb,alb*.42,under*.7);}
  else if(metal>.5){float w=wear*.8+var*.6;alb*=mix(.78,1.28,smoothstep(.5,1.2,w));rough=clamp(rough+.35*(.55-var),.12,.9);}
#ifndef LOWDET
  // blade and shrapnel scratches on plate, and old soot packed into the joints
  if(px<.03&&(paint||metal>.5)){vec3 an=abs(vRN);vec2 s2=an.x>an.y&&an.x>an.z?vR.zy:an.y>an.z?vR.xz:vR.xy;float sc1=texture(uDet,vec3((s2.x+s2.y*.45)*.55+vI2.w*.31,(s2.y-s2.x*.45)*11.+vI2.w,8.)).w,sc2=texture(uDet,vec3((s2.x-s2.y*.8)*13.+vI2.w*.7,(s2.y+s2.x*.8)*.7,8.)).w;
    float k=smoothstep(.03,.006,px)*(.55+wear*.6);float sr=smoothstep(.70,.86,sc1)*smoothstep(.45,.62,big.w)+smoothstep(.74,.88,sc2)*smoothstep(.58,.40,big.w);sr=clamp(sr*k,0.,1.);
    if(paint){vec4 st=texelFetch(uPal,ivec2(6,int(vM.z)),0);alb=mix(alb,st.rgb*.85,sr*.7);metal=mix(metal,.85,sr*.7);rough=mix(rough,.35,sr*.6);}else{alb*=1.-sr*.42;rough=clamp(rough+sr*.3,.1,.9);}
    float so=smoothstep(.78,.25,vA.x)*(.55+.45*big.w);alb=mix(alb,alb*vec3(.30,.26,.22),so*.75);rough=mix(rough,.9,so*.6);metal*=1.-so*.45;}
#endif
  float cav=smoothstep(.62,.3,hgt);alb*=1.-cav*.35;ao*=1.-cav*.25;
  // grime climbs from the ground
  float rel=(vW.y-vI2.z)/max(vI2.y,.01);
#ifdef STATIC
  // a building has stood in the weather: every stone its own shade, rain has run down the walls, damp has climbed them, and the undersides are dark
  if(m!=9&&m!=10&&m!=16&&vM.y==0u){rel*=.30;metal*=.55;rough=max(rough,.34);float hu=fract(vI2.w*5.731),h2=fract(vI2.w*3.177);bool st=m==17||m==8||m==14;alb*=mix(vec3(1.),mix(vec3(.80,.79,.80),vec3(1.10,1.07,1.0),hu)*(.93+.12*h2),st?.9:.45);
    float wl=1.-smoothstep(.35,.75,abs(gN.y));vec2 hz=vec2(vW.x+vW.z*.62,vW.z-vW.x*.62);float sx=abs(gN.x)>abs(gN.z)?vW.z:vW.x;float s1=texture(uDet,vec3(sx*.21,vW.y*.017,8.)).w,s2=texture(uDet,vec3(sx*.067+.3,vW.y*.006,8.)).w;float run=smoothstep(.50,.80,s1)*.55+smoothstep(.50,.78,s2)*.5;alb*=1.-wl*run*(st?.42:.26);
    float cl2=texture(uDet,vec3(vW.xz*.013+vW.y*.02,8.)).w;alb*=.86+.28*cl2;ao*=mix(1.,.62,smoothstep(-.2,-.9,gN.y));if(st)alb=mix(alb,alb*vec3(.74,.80,.62),smoothstep(.55,.85,cl2+.35*(1.-smoothstep(0.,5.,rel*3.3)))*.55*(1.-uMisc.x));}
#endif
  float gr=smoothstep(1.05,.0,rel+(big.w-.5)*1.1)*.7+smoothstep(.62,.85,big.w)*.10;if(m==5||m==6)gr*=.45;gr*=mix(.5,1.,smoothstep(.004,.05,dot(pa.rgb,vec3(.33))));
#ifndef TWOSIDE
  if(shoal)gr*=.12; // leaves that polish whatever they pass keep no dirt themselves
#endif
  if(m!=9&&m!=10){alb=mix(alb,uDust.rgb*(.65+.5*var),clamp(gr,0.,.82)*(1.-uMisc.x*.4));rough=mix(rough,.95,gr*.7);metal*=1.-gr*.8;}
  float up=smoothstep(.45,.9,N.y);if(uMisc.x>.01&&m!=9&&m!=10){float sn=smoothstep(.55,.75,up*.8+big.w*.5)*uMisc.x;alb=mix(alb,vec3(.82,.87,.93),sn);rough=mix(rough,.8,sn);metal*=1.-sn;}
  rough=mix(rough,rough*.42,uDust.w*(.35+.65*up));alb*=1.-.28*uDust.w*(1.-metal);
  float burn=vI.y;if(burn<0.){burn=-burn;emi=0.;} /* the dead: every light on them is out */if(burn>.01){float b=smoothstep(1.05-burn,1.35-burn,big.w*.8+.42*var+.1);alb=mix(alb,vec3(.021,.019,.018)*(.5+var),b);metal*=1.-b*.7;rough=mix(rough,.92,b);emi*=1.-burn;}
  vec3 E=vec3(0.);if(emi>0.){E=pa.rgb*emi;if(m==9)E*=.85+.15*sin(uCam.w*2.+vI2.w*9.);alb*=.2;}
  if(m==16){float fr=pow(1.-max(dot(N,V),0.),2.);E+=pa.rgb*(fr*.55+.10*var)*(1.-burn);rough=.12;}
#ifndef STATIC
  if(m==12){float sc=fract(vR.z*5.+vI.z);float g=smoothstep(.0,.12,sc)*smoothstep(1.,.78,sc);alb*=.45+.75*g;N=normalize(N+gN.zxy*(g-.5)*.2);}
#endif
  float sh=shadowAt(vW,gN,dist,gl_FragCoord.xy);
  vec3 c;
  if(m==5||m==6||m==15){float tr=max(dot(-gN,uSun.xyz),0.);c=shade(vW,N,gN,V,alb,0.,rough,ao,sh,E);c+=alb*tr*uSunCol.rgb*uSun.w*.22*sh;c+=alb*pow(1.-max(dot(N,V),0.),3.)*uHor.rgb*.25;}
  else c=shade(vW,N,gN,V,alb,metal,rough,ao,sh,E);
#ifndef STATIC
#ifndef LOWDET
  if(px<.03&&(paint||m==16)){ // a clear coat over the paint: its own small hard light, and the sky at the rim
    vec3 cn=normalize(mix(gN,N,.35));float k=(1.-smoothstep(.012,.03,px))*(1.-clamp(gr,0.,.8))*(1.-burn),fr=.04+.96*pow(1.-max(dot(cn,V),0.),5.);vec3 H=normalize(uSun.xyz+V);
    c+=k*(1.-metal*.6)*(uSunCol.rgb*uSun.w*min(D_GGX(max(dot(cn,H),0.),.035)*.25*(.04+.96*pow(1.-max(dot(V,H),0.),5.)),7.)*max(dot(cn,uSun.xyz),0.)*sh+skyEnv(reflect(-V,cn),.1)*fr*ao*.6);}
  if(m==8||m==18){float w=clamp((dot(gN,uSun.xyz)+.45)/1.45,0.,1.);c+=alb*vec3(1.,.30,.16)*uSunCol.rgb*uSun.w*max(w*w-max(dot(gN,uSun.xyz),0.),0.)*.5*sh;}
#endif
#endif
#ifndef STATIC
  if(vI.z<0.)c=mix(c,vec3(1.,.25,.12),.0);
#endif
  c=applyFog(c,vW);
#ifdef STATIC
  o=vec4(min(c,vec3(60.)),1.);
#else
  // what moves by itself leaves word in alpha of how far it went on the screen, two numbers of 64 steps in one, for TAA_FS
  float al=.5;if(vMv.z>.5){vec4 q=uPVP*vec4(vW-vec3(vMv.x,0.,vMv.y),1.);vec2 g=gl_FragCoord.xy-(vec2(uAm[0].w,uAm[1].w)+q.xy/q.w*.5+.5)*uRes.xy,k=floor(sign(g)*sqrt(min(abs(g)/24.,1.))*31.+.5)+32.;al=k.x*64.+k.y;al=al<2048.?-al-1.:al-2046.;}
  o=vec4(min(c,vec3(60.)),al);
#endif
  }`,TERRAIN_COMMON=`
#ifndef HN
#define HN
uniform sampler2D uHgt;uniform sampler2D uNrm;
#endif
uniform sampler2D uCtl;uniform sampler2D uSpl;
float hAt(vec2 g){ivec2 n=textureSize(uHgt,0)-1;ivec2 i=clamp(ivec2(floor(g)),ivec2(0),n);vec2 f=clamp(g-vec2(i),0.,1.);ivec2 j=min(i+1,n);return mix(mix(texelFetch(uHgt,i,0).r,texelFetch(uHgt,ivec2(j.x,i.y),0).r,f.x),mix(texelFetch(uHgt,ivec2(i.x,j.y),0).r,texelFetch(uHgt,j,0).r,f.x),f.y);}
`,TERRAIN_VS=GLOBALS+TERRAIN_COMMON+`
layout(location=0)in vec3 aP;layout(location=5)in vec4 i0;uniform mat4 uSVP;out vec3 vW;out vec2 vU;
void main(){float st=i0.z;vec2 g=i0.xy+aP.xy*st;g=clamp(g,vec2(0.),vec2(uMap.w-1.));float h=hAt(g);vec2 w=(g*uMap.y)-uMap.x;h-=aP.z*(1.2+st*uMap.y*1.5);vW=vec3(w.x,h,w.y);vU=(g+.5)/uMap.w;
#ifdef DEPTH
gl_Position=uSVP*vec4(vW,1.);gl_Position.z=max(gl_Position.z,-gl_Position.w);
#else
gl_Position=uVP*vec4(vW,1.);
#endif
}`,OUTER_VS=GLOBALS+"layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;out vec3 vW;out vec3 vN2;void main(){vW=aP;vN2=aN;gl_Position=uVP*vec4(aP,1.);}",NOISE_BAKE=NOISE+`in vec2 uv;out vec4 o;float P(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);
#define Q(a) h21(mod(i+a,256.))
return mix(mix(Q(vec2(0.)),Q(vec2(1,0)),f.x),mix(Q(vec2(0,1)),Q(vec2(1,1)),f.x),f.y);}
void main(){vec2 p=uv*256.;float e=.12,h=P(p);o=vec4(h,(P(p+vec2(e,0.))-h)/e,(P(p+vec2(0.,e))-h)/e,.5*h+.25*P(p*2.+17.)+.125*P(p*4.+51.)+.047);}`,NOISE_T=`
#ifndef NT
#define NT
uniform sampler2D uNoi;
#endif
#define vn(p) texture(uNoi,(p)*.00390625).x
#define fbm2(p) texture(uNoi,(p)*.00390625).w
#define gvn(p) texture(uNoi,(p)*.00390625).yz
`,TERRAIN_FS=GLOBALS+NOISE+LIGHT+TERRAIN_COMMON+NOISE_T+`
in vec3 vW;in vec2 vU;in vec3 vN2;layout(location=0)out vec4 o;uniform sampler2DArray uDet;uniform vec4 uTA[5];uniform vec4 uTB[5];uniform vec4 uTP; // tp: rock slope lo, hi, snowline, strata
uniform vec4 uLava;uniform vec4 uPool;uniform vec4 uGlint;uniform vec4 uGrA;uniform vec4 uGrB;uniform vec4 uFor;uniform sampler2D uRock;
struct S{vec3 a;vec2 n;float h;float r;};
// the rock face, baked once: height and slope over 48 m, mirrored at the edges, at two sizes so that it never repeats in view
vec3 rkT(vec2 q){vec2 u=q/48.,v=q.yx*.0067+.31;vec4 t=texture(uRock,u),w=texture(uRock,v);vec2 a=(t.yz*2.-1.)*(1.-2.*mod(floor(u),2.)),b=(w.zy*2.-1.)*(1.-2.*mod(floor(v),2.)).yx;return vec3(mix(t.x,w.x,.35)*2.,a*1.45+b*.55);}
S lay(int i,vec2 p,float dist,float mac){vec4 A=uTA[i],B=uTB[i];vec4 t=texture(uDet,vec3(p*B.w,A.w),LB);vec4 t2=texture(uDet,vec3(p.yx*B.w*.171+.37,A.w),LB);float far=smoothstep(18.,120.,dist);S s;float v=mix(t.w,t2.w,.35+.4*far);s.a=mix(A.rgb,B.rgb,clamp(v*1.25-.12+(mac-.5)*.7,0.,1.));s.a*=.68+.5*mix(t.z,.6,far*.7);s.n=(t.xy*2.-1.)*(1.-far*.55)+(t2.xy*2.-1.)*.5;if(i==4)s.n*=.25;s.h=t.z;s.r=.93-.12*t.z;return s;}
void main(){float dist=length(uCam.xyz-vW);vec3 V=(uCam.xyz-vW)/dist;
#ifdef OUTER
  vec3 gN=normalize(vN2);vec4 ct=vec4(0.,0.,.55,0.),sp=vec4(0.);
#else
  vec2 tx=1./vec2(textureSize(uNrm,0));vec3 gN=normalize(texture(uNrm,vU).xyz*2.-1.);vec3 gS=normalize(gN*.6+texture(uNrm,vU+tx*vec2(1.1,.6)).xyz*2.+texture(uNrm,vU+tx*vec2(-.6,1.1)).xyz*2.+texture(uNrm,vU+tx*vec2(-1.1,-.6)).xyz*2.+texture(uNrm,vU+tx*vec2(.6,-1.1)).xyz*2.-4.);gN=normalize(mix(gN,gS,.55));vec4 ct=texture(uCtl,vU);vec4 sp=texture(uSpl,vU);
#endif
  
#ifndef OUTER
  vec3 fN=normalize(cross(dFdx(vW),dFdy(vW)));fN*=sign(fN.y+1e-5);float gs=1.-fN.y,gk=smoothstep(.30,.62,gs);gN=normalize(mix(gN,fN,.7*gk));
#endif
  float mac=fbm2(vW.xz*.021),mac2=vn(vW.xz*.0083+4.);float slope=1.-gN.y;vec2 p=vW.xz;if(slope>.08)slope+=(vn(p*.55+vW.y*.21)+vn(p*1.7-vW.y*.4)-1.)*.30*smoothstep(.08,.3,slope);
#ifdef OUTER
  slope*=1.9;
#endif

  S g=lay(0,p,dist,mac),d=lay(1,p,dist,mac2);
  float wB=smoothstep(.35,.62,mac*.7+.35*mac2+ct.y*.6-ct.z*.4+(d.h-g.h)*.3);
  // rock on slopes, triplanar
  vec3 an=pow(abs(gN),vec3(4.));an/=an.x+an.y+an.z;S rx=S(uTA[2].rgb,vec2(0.),.5,.9),rz=rx,ry=rx;if(slope>uTP.x-.2){if(an.x>.02)rx=lay(2,vW.zy,dist,mac);if(an.z>.02)rz=lay(2,vW.xy,dist,mac);if(an.y>.02)ry=lay(2,p,dist,mac);}vec3 ra=rx.a*an.x+rz.a*an.z+ry.a*an.y;float rh=rx.h*an.x+rz.h*an.z+ry.h*an.y;
  if(uTP.w>0.&&slope>.1){float st=vn(vec2(vW.y*1.1+mac*3.,1.3))*.6+.4*vn(vec2(vW.y*3.7+mac*5.,8.));ra*=mix(1.,.62+.75*st,uTP.w);}
  float wR=smoothstep(uTP.x,uTP.y,slope+(rh-.5)*.12+(mac-.5)*.08+(vn(p*.7)-.5)*.10+(vn(p*2.3)-.5)*.06);
  vec3 a=mix(g.a,d.a,wB);vec2 dn=mix(g.n,d.n,wB);float h=mix(g.h,d.h,wB),r=mix(g.r,d.r,wB);
  float wP=0.;if(ct.x>.02){S pv=lay(3,p,dist,mac);pv.a*=.62;wP=smoothstep(.35,.65,ct.x+(pv.h-h)*.35);a=mix(a,pv.a,wP);dn=mix(dn,pv.n,wP);h=mix(h,pv.h,wP);r=mix(r,pv.r,wP);}
  vec3 off=vec3(dn.x,0.,dn.y);vec3 roff=vec3(0.,rx.n.y,rx.n.x)*an.x+vec3(rz.n.x,rz.n.y,0.)*an.z+vec3(ry.n.x,0.,ry.n.y)*an.y;
  a=mix(a,ra,wR);off=mix(off,roff*1.3,wR);h=mix(h,rh,wR);r=mix(r,.86,wR);
#ifndef OUTER
  float rkh=.7;if(wR>.03){float kf=smoothstep(520.,120.,dist)*wR*smoothstep(.12,.4,slope),nr=smoothstep(70.,8.,dist)*wR,wx=smoothstep(.38,.62,an.x/(an.x+an.z+1e-4));rkh=0.;vec3 ro=vec3(0.);float ra2=0.;
    for(int k=0;k<2;k++){float w=k==0?wx:1.-wx;if(w<.01)continue;vec2 q=k==0?vW.zy:vW.xy;vec3 tn=k==0?vec3(0.,0.,1.):vec3(1.,0.,0.);vec3 rv=rkT(q);float h0=rv.x;vec2 gr=rv.yz;rkh+=h0*w;ro+=(-tn*gr.x-vec3(0.,1.,0.)*gr.y*.8)*kf*.85*w;float am=1.;
      if(nr>.01){vec4 f1=texture(uDet,vec3(q*.55,uTA[2].w)),f2=texture(uDet,vec3(q.yx*1.9+.3,uTA[2].w));vec2 fn=(f1.xy*2.-1.)*1.1+(f2.xy*2.-1.)*.8;ro+=(tn*fn.x+vec3(0.,1.,0.)*fn.y)*nr*1.2*w;am=mix(1.,(.5+.85*f1.z)*(.65+.6*f2.w),nr*.9);}ra2+=am*w;}
    off+=ro;a*=mix(1.,.42+.62*rkh,kf)*ra2;h=mix(h,clamp(rkh*.7,0.,1.),kf);}
#endif
  // snow / top layer
  float wS=0.;if(uTP.z>-900.){S s=lay(4,p,dist,mac);wS=smoothstep(.0,.25,(vW.y-uTP.z)*.06+(mac-.5)*1.1+(h-.5)*.25)*smoothstep(.55,.32,slope+(h-.5)*.12);a=mix(a,s.a,wS);off=mix(off,vec3(s.n.x,0.,s.n.y)*.8,wS);r=mix(r,s.r*.75,wS);h=mix(h,s.h,wS);}
  // living ground cover: colour of the grass seen from afar, broken into tufts and patches
  float gd=0.;
#ifdef OUTER
  {float mn=1.-exp(-dist*.0006);vec2 g1=gvn(p*.018)*1.1+gvn(p*.045+7.)*1.2+gvn(p*.11+3.)*.9+gvn(p*.31)*.5;off+=vec3(-g1.x,0.,-g1.y)*(.85+2.4*wR);ra=a;float gull=vn(vec2(p.x*.05+p.y*.031+mac*4.,p.y*.012));a*=mix(1.,.55+.8*gull,.25+.55*wR);
   float edge=max(abs(p.x),abs(p.y))-uMap.x;{float n1=vn(p*.9+3.),n2=vn(p*2.7);float gdo=clamp(.55*smoothstep(.30,.12,slope*.53)*uGrA.w*(.55+.9*vn(p*.11)),0.,1.)*(1.-wS)*(1.-wR);a=mix(a,mix(uGrA.rgb*.62,uGrB.rgb*.95,clamp(.1+.5*n1+.25*n2,0.,1.)),gdo*.86);}
   float fr=smoothstep(90.,420.,edge)*smoothstep(.44,.56,fbm2(p*.0062+11.)+.12*(vn(p*.05)-.5))*smoothstep(.62,.34,slope)*uFor.w*(1.-wS*.55);float cr=vn(p*.105)*.6+.4*vn(p*.29);vec2 fg=gvn(p*.105)*1.3+gvn(p*.29)*1.1;float fk=smoothstep(1500.,250.,dist);a=mix(a,uFor.rgb*mix(.62,.25+1.2*cr*cr,.35+.65*fk),fr);off=mix(off,vec3(-fg.x,0.,-fg.y)*(.5+2.7*fk),fr);h=mix(h,mix(.6,cr,fk),fr);}
#else
  {gd=clamp(ct.z*(1.-ct.x*1.6)*smoothstep(.30,.12,slope)*uGrA.w*(.55+.9*vn(p*.11)),0.,1.)*(1.-wS)*(1.-wR);float n1=vn(p*.9+3.),n2=vn(p*2.7),nr=smoothstep(90.,12.,dist),n3=.5,n4=.5;if(nr>0.){n3=vn(p*vec2(13.,11.));n4=vn(p*29.);}float k=.1+.5*n1+.25*n2+(n3-.5)*.75*nr+(n4-.5)*.5*nr*nr;
   a=mix(a,mix(uGrA.rgb*.62,uGrB.rgb*.95,clamp(k,0.,1.)),gd*.86);off+=vec3(n3-.5,0.,n4-.5)*gd*nr*1.4;
   vec2 g1=vec2(0.);if(wS<.97){g1=gvn(p*.21)*.42;if(dist<260.)g1+=gvn(p*.63+5.)*.40*smoothstep(260.,40.,dist);if(dist<80.)g1+=gvn(p*2.1)*.26*smoothstep(80.,10.,dist);}off+=vec3(-g1.x,0.,-g1.y)*(1.-.5*wP)*(1.-.97*wS);if(wS>.01){float ns=smoothstep(60.,6.,dist)*wS,n2s=smoothstep(200.,40.,dist)*wS;vec2 w1=mat2(.92,.39,-.39,.92)*p;vec2 sg=gvn(w1*vec2(.55,2.0))*.10*n2s+gvn(w1*vec2(3.1,9.7))*.10*ns+gvn(p*23.)*.035*ns;off+=vec3(-sg.x,0.,-sg.y);h=mix(h,.5+.5*vn(p*17.),ns*.5);}
   float dk=fbm2(p*.055+40.);a*=mix(.62,1.18,smoothstep(.28,.72,dk));float peb=(1.-gd)*(1.-wP)*(1.-wS)*(1.-wR)*smoothstep(70.,15.,dist);if(peb>0.)peb*=smoothstep(.80,.88,vn(p*3.1+90.)*.55+.5*vn(p*7.3));a=mix(a,uTB[2].rgb*.75,peb);}
#endif
  // standing water in terraces and pans, sheets of glass: flat, dark and full of sky
  float wL=0.;if(uPool.w>0.&&ct.y>.4){wL=smoothstep(.52,.68,ct.y+(.5-h)*.10+(mac-.5)*.1)*smoothstep(.09,.03,slope)*(1.-wP)*min(uPool.w,1.);float rp=smoothstep(60.,8.,dist);vec2 rw=(gvn(p*1.7+uCam.w*.35)-gvn(p*1.7-uCam.w*.3+5.))*.09*rp*(.3+uWind.z);a=mix(a,mix(a*uPool.rgb*.3,uPool.rgb*uPool.rgb*.075,.6)*(.7+.6*mac2),wL*(1.-.55*gd));r=mix(r,.05,wL*(1.-.75*gd));off=mix(off,vec3(rw.x,0.,rw.y),wL*(1.-.6*gd));h=mix(h,.8,wL);}
  // dynamic marks: r scorch, g blood, b tracks/churn, a rubble dust
  float sc=smoothstep(.1,.95,sp.x+(.5-h)*.25*step(.02,sp.x));a=mix(a,vec3(.028,.024,.021)*(.6+h),sc*.93);r=mix(r,.97,sc);
  float ch=smoothstep(.05,.9,sp.z);a=mix(a,uTB[1].rgb*(.38+.35*h),ch*.72);off*=1.+ch*.6;
  float bl=smoothstep(.12,.7,sp.y+(.45-h)*.35*step(.02,sp.y));a=mix(a,vec3(.062,.006,.005)*(.55+.5*h),bl*.8);r=mix(r,.32,bl*.8);
  float wet=uDust.w;float pud=smoothstep(.62,.7,mac*.65+.45*(1.-h)*.6+ct.y*.4)*wet*smoothstep(.07,.02,slope)*(1.-wS);a*=1.-.42*wet*(1.-wS);r=mix(r,r*.55,wet);a=mix(a,a*.45,pud);r=mix(r,.06,pud);off*=1.-pud*.97;
#ifndef LOWDET
  if(wet>.7&&pud>.05&&dist<46.){vec2 rn=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(1.7+float(k)*.9)+float(k)*7.3,i=floor(q),e=q-i-.5;vec2 h=h22(i+float(k)*31.);float t=fract(uCam.w*(1.1+.5*h.x)+h.y),l=length(e-(h-.5)*.35),w=(l-t*.42)*26.;rn+=normalize(e+1e-4)*sin(w)*exp(-w*w*.12)*(1.-t)*smoothstep(.5,.4,l);}off+=vec3(rn.x,0.,rn.y)*pud*.42*smoothstep(46.,12.,dist);}
#endif

  float wl=uMap.z;if(wl>-900.){float sh=smoothstep(1.3,-.2,vW.y-wl+(mac-.5)*.8);a*=1.-.5*sh;r=mix(r,.35,sh*.8);}
  a*=.72+.5*mac+.16*mac2;
#ifdef OUTER
  float nk=.34;
#else
  float nk=mix(.6,.2,smoothstep(12.,260.,dist));
#endif
  vec3 N=normalize(gN+off*nk);
  float ao=mix(.5,1.,h)*(1.-.35*sc);
#ifdef OUTER
  float shd=uSunCol.w;if(shd<.99)shd=max(shd,.5*smoothstep(.74,.84,vn(p*.010)+.2*vn(p*.05)-.1));
#else
  float shd=shadowAt(vW,gN,dist,gl_FragCoord.xy);
#endif
  vec3 E=uPool.rgb*uPool.rgb*max(uPool.w-1.,0.)*.13*wL*(.45+.9*vn(p*.35+uCam.w*.05))*(1.-sc);if(uLava.w>0.){float cr=smoothstep(.40,.2,h)*smoothstep(uLava.w,uLava.w*.3,mac2)*(1.-wR*.6);E+=uLava.rgb*cr*(.7+.5*sin(uCam.w*.7+mac*20.));a*=1.-cr*.7;}
  if(uGlint.w>0.&&dist<170.){vec2 gc=floor(p*11.);vec3 gr=h33(vec3(gc,3.));vec3 gh=normalize(normalize(vec3(gr.x-.5,.75,gr.y-.5)));float gs=pow(max(dot(gh,normalize(V+uSun.xyz)),0.),90.)*3.+pow(max(dot(gh,normalize(V+vec3(.2,.6,.1))),0.),60.)*.35;E+=uGlint.rgb*gs*step(.84,gr.z)*smoothstep(.22,.04,length(fract(p*11.)-.25-.5*h22(gc)))*smoothstep(170.,20.,dist)*uGlint.w*(1.-sc)*(.4+shd);}
  vec3 c=shade(vW,N,gN,V,a,0.,r,ao,shd,E);c=applyFog(c,vW);o=vec4(min(c,vec3(60.)),1.);}`,WATER_VS=GLOBALS+"out vec3 vW;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vec2 q=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;float s=uMap.x*7.;vW=vec3(q.x*s,uMap.z,q.y*s);gl_Position=uVP*vec4(vW,1.);}",WATER_FS=GLOBALS+NOISE+LIGHT+`in vec3 vW;out vec4 o;uniform sampler2D uDepth;uniform sampler2D uScene;uniform vec4 uWater;uniform float uLavaW;

#ifndef FL
#define FL 0
#endif
#if FL==2
float puf(vec2 p,float t){float s=0.,a=.56;p+=.35*vec2(vn(p*.9+t*.03),vn(p*.9+5.));for(int i=0;i<5;i++){vec2 q=p,g=floor(q),f=q-g;float m=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 r=vec2(x,y)+.15+.7*h22(g+vec2(x,y)+float(i)*7.)-f;m=min(m,dot(r,r));}s+=a*(1.-m);p=p*2.13+t*.02+3.;a*=.46;}return s;}
#endif
#define wt(p) texture(uNoi,(p)*.00390625).yz
vec2 wv(vec2 p,float t,float d){vec2 q=mat2(.8,.6,-.6,.8)*p,n=wt(p*vec2(.21,.27)+t*.5)*.5+wt(q*.62-t*.8)*.42;if(d<420.){float f=smoothstep(420.,60.,d);n+=(wt(p*1.55+t*1.3)*.40+wt(q*vec2(3.9,3.1)-t*1.9)*.26)*f;}return n;}
float lin(float z){float n=uRes.z,f=uRes.w;return 2.*n*f/(f+n-(z*2.-1.)*(f-n));}
void main(){vec2 sp=gl_FragCoord.xy/uRes.xy;float sd=texture(uDepth,sp).r;float dist=length(uCam.xyz-vW);vec3 V=(uCam.xyz-vW)/dist;if(gl_FragCoord.z>sd)discard;float t=uCam.w*.35;
#if FL==2
  {vec2 p=vW.xz*.0105+uWind.xy*t*.03;p-=V.xz/max(V.y,.2)*.06;float far=smoothstep(500.,3200.,dist);
    float h0=puf(p,t),e=.05,hx=puf(p+vec2(e,0.),t),hz=puf(p+vec2(0.,e),t);vec3 N=normalize(vec3((h0-hx)/e*.6,1.,(h0-hz)/e*.6));N=normalize(mix(N,vec3(0,1,0),.15+far*.75));
    float td=(lin(sd)-lin(gl_FragCoord.z));td=min(td,400.);float g=dot(N,uSun.xyz);float wr=clamp(g*.6+.4,0.,1.);float sil=pow(max(dot(-V,uSun.xyz),0.),5.);float hol=smoothstep(.25,.85,h0);
    vec3 am=mix(uHor.rgb,uZen.rgb,.42)*uGnd.w;vec3 c=uWater.rgb*(am*(.42+.62*hol)+uSunCol.rgb*uSun.w*(.33*wr*(.26+.80*hol)+.22*sil*(1.-hol*.6)));float a=1.-exp(-td*(.045+.09*hol)*(1.+1.2*far));vec3 cl=mix(texture(uScene,sp).rgb,c,a);cl=mix(cl,mix(applyFog(cl,vW),mix(uHor.rgb*1.02,c,.4),far*.0),1.);o=vec4(mix(applyFog(cl,vW),cl,.35),1.);return;}
#endif
vec2 n=wv(vW.xz,t,dist);n*=mix(.17,.035,smoothstep(50.,700.,dist))*(.6+uWind.z*.5);
#if FL==3
  n*=.20*(.4+.9*smoothstep(.45,.75,vn(vW.xz*.013+t*.1)));
#endif
 vec3 N=normalize(vec3(n.x,1.,n.y));
  float thick=(lin(sd)-lin(gl_FragCoord.z));vec2 rf=sp+N.xz*.045*clamp(thick*.4,0.,1.);if(texture(uDepth,rf).r<gl_FragCoord.z)rf=sp;float td=max(lin(texture(uDepth,rf).r)-lin(gl_FragCoord.z),0.)*max(V.y,.12);vec3 bot=texture(uScene,rf).rgb;
  if(uLavaW>.5){float f=fbm2(vW.xz*.16+t*.12),g=fbm2(vW.xz*.5-t*.1+f*2.);float k=smoothstep(.38,.62,g*.6+f*.5);vec3 c=mix(vec3(9.,2.1,.25),vec3(.05,.025,.02),k);c+=vec3(3.,.5,.05)*smoothstep(.8,.0,td);o=vec4(applyFog(c,vW),1.);return;}
  vec3 ab=exp(-td*(vec3(1.)-uWater.rgb)*uWater.w);float sh=shadowAt(vW,vec3(0,1,0),dist,gl_FragCoord.xy);vec3 body=uWater.rgb*(uGnd.w*mix(uHor.rgb,uZen.rgb,.5)*.5+uSunCol.rgb*uSun.w*.13*sh);vec3 c=bot*ab+body*(1.-ab);
  float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.);
#if FL==3
  fr=.16+.84*pow(1.-max(dot(N,V),0.),2.6);
#endif
  vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 sk=skyEnv(R,.08);
#if FL==3
  // what stands in it, found by walking the reflected ray across the picture
  {vec3 Rr=R;sk=mix(sk,uSunCol.rgb*uSun.w*.30+uHor.rgb*.55,.75*smoothstep(1.02-uZen.w*.95,1.34-uZen.w*.72,(fbm2(R.xz/(R.y+.11)*.85+uWind.xy*uCam.w*.018))*1.3)*smoothstep(.01,.14,R.y)*smoothstep(1.6,.9,length(R.xz/(R.y+.11))*.35));float st=1.2+dist*.018,tr=st*(.4+.6*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))));float hit=0.;vec2 hu=vec2(0.);for(int i=0;i<26;i++){vec4 q=uVP*vec4(vW+Rr*tr,1.);if(q.w<.3)break;vec2 u=q.xy/q.w*.5+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))break;float zs=lin(texture(uDepth,u).r),df=q.w-zs;if(df>0.&&zs<uRes.w*.9){if(df<st*2.4+tr*.12){hit=1.;hu=u;}break;}st*=1.24;tr+=st;}
    if(hit>.5){vec2 ed=min(hu,1.-hu);sk=mix(sk,texture(uScene,hu).rgb,smoothstep(0.,.06,min(ed.x,ed.y))*smoothstep(900.,300.,tr));}}
#endif
#if FL==0
  if(uLavaW<.5){vec2 cp=R.xz/(R.y+.11);float cd=texture(uNoi,(cp*.85+uWind.xy*uCam.w*.018)*.0118).w*1.35;sk=mix(sk,uSunCol.rgb*uSun.w*.26+uHor.rgb*.5,.7*smoothstep(1.13-.67*uZen.w,1.32-.6*uZen.w,cd*1.3)*smoothstep(.01,.14,R.y));
#ifndef LOWDET
  // the bank, the trees and whoever stands there, in the water
  vec3 Rr=reflect(-V,normalize(vec3(n.x*.22,1.,n.y*.22)));Rr.y=max(Rr.y,.01);float st=.9+dist*.03,tr=st*(.3+.7*fract(uMisc.y+52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583)))));for(int i=0;i<13;i++){vec4 q=uVP*vec4(vW+Rr*tr,1.);if(q.w<.3)break;vec2 u=q.xy/q.w*.5+.5;if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))break;float zs=lin(texture(uDepth,u).r),df=q.w-zs;if(df>0.&&zs<uRes.w*.9){if(df<st*1.8+tr*.12){vec2 ed=min(u,1.-u);sk=mix(sk,min(texture(uScene,u).rgb,vec3(6.)),smoothstep(0.,.07,min(ed.x,ed.y))*.92);}break;}st*=1.45;tr+=st;}
#endif
  }
#endif
  vec3 H=normalize(V+uSun.xyz);sk+=uSunCol.rgb*uSun.w*pow(max(dot(N,H),0.),420.)*18.*sh;c=mix(c,sk,clamp(fr,0.,1.));
  float fo=smoothstep(.42,.0,td)*smoothstep(.35,.62,vn(vW.xz*1.3+t)*.6+.5*vn(vW.xz*4.-t*1.5)+.25*sin(td*9.-t*6.));c=mix(c,(uSunCol.rgb*uSun.w*.7*sh+uHor.rgb*.8)*.7,fo*clamp(uWind.z*.5-.08,.05,.6));
  c=applyFog(c,vW);o=vec4(c,1.);}`,GRASS_VS=GLOBALS+NOISE+TERRAIN_COMMON+`
layout(location=0)in vec3 aP;uniform vec4 uGrid;uniform vec4 uGr;out vec3 vW;out vec3 vN;out vec2 vT;flat out float vR;
void main(){int id=gl_InstanceID,n=int(uGrid.z);vec2 c=vec2(id%n,id/n)-float(n/2);vec2 cell=floor((uCam.xz+uGrid.xy)/uGrid.w)+c;vec2 r=h22(cell);vec2 w=(cell+r)*uGrid.w;vec2 dc=abs(w-uCam.xz-uGrid.xy);float d=max(dc.x,dc.y);float R=float(n/2)*uGrid.w;float cd=length(w-uCam.xz);
  vec2 g=(w+uMap.x)/uMap.y;bool bad=any(lessThan(g,vec2(1.)))||any(greaterThan(g,vec2(uMap.w-2.)));vec4 ct=texture(uCtl,(g+.5)/uMap.w),sp=texture(uSpl,(g+.5)/uMap.w);vec3 gn=texture(uNrm,(g+.5)/uMap.w).xyz*2.-1.;float rr=h21(cell+7.7);
  float dens=ct.z*(1.-ct.x*1.6)*(1.-sp.x*1.5)*(1.-sp.z)*smoothstep(.72,.86,gn.y)*uGr.x*(.55+.9*vn(w*.11));float keep=step(rr,dens*(1.-smoothstep(R*.6,R,d))*smoothstep(uGr.z*.55,uGr.z+.01,cd));float h=hAt(g);if(uMap.z>-900.&&h<uMap.z+.25)bad=true;if(bad||keep<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
  float s=uGr.y*(.55+.9*h21(cell+3.1))*(1.-.35*smoothstep(R*.4,R,d))*(1.+uGr.w*smoothstep(uGr.z*.6,uGr.z*2.4+.01,cd));float a=rr*50.+r.x*6.28;vec2 cs=vec2(cos(a),sin(a));vec3 q=aP;q.xz=vec2(q.x*cs.x-q.z*cs.y,q.x*cs.y+q.z*cs.x);float t=uCam.w*1.8+w.x*.22+w.y*.17;float bend=(sin(t)+.5*sin(t*2.7+rr*9.)+1.1)*.16*uWind.z+rr*.12;
  vec3 W=vec3(w.x,h,w.y)+vec3(q.x,q.y,q.z)*s;W.xz+=uWind.xy*bend*q.y*q.y*s;W.y-=.12*bend*q.y*s;vW=W;vN=normalize(gn+vec3(cs.x,0.,cs.y)*.35);vT=vec2(q.y,rr);vR=r.y;gl_Position=uVP*vec4(W,1.);}`,GRASS_FS=GLOBALS+NOISE+LIGHT+"in vec3 vW;in vec3 vN;in vec2 vT;flat in float vR;layout(location=0)out vec4 o;uniform vec3 uGA;uniform vec3 uGB;void main(){float dist=length(uCam.xyz-vW);vec3 V=(uCam.xyz-vW)/dist;vec3 a=mix(uGA,uGB,vR*.7+.3*vT.x)*mix(.30,1.2,vT.x);a=mix(a,a*vec3(1.25,1.05,.70),smoothstep(.55,1.,vT.x)*vT.y*.7);vec3 N=normalize(vN);float sh=shadowAt(vW,vec3(0,1,0),dist,gl_FragCoord.xy);vec3 c=shade(vW,N,vec3(0,1,0),V,a,0.,.92,mix(.4,1.,vT.x),sh,vec3(0.));c+=a*vec3(1.1,1.15,.55)*uSunCol.rgb*uSun.w*(.05+pow(max(dot(-V,uSun.xyz),0.),3.)*.75)*sh*vT.x;c=applyFog(c,vW);o=vec4(c,1.);}",PART_VS=GLOBALS+NOISE+`
layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;layout(location=7)in vec4 i2;layout(location=8)in vec4 i3;layout(location=9)in vec4 i4;uniform vec3 uRt;uniform vec3 uUp;
out vec2 vT;out vec4 vC;flat out vec4 vK;out vec3 vW;out float vAge;
void main(){float age=uCam.w-i0.w,u=age/i1.w;if(u<0.||u>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}float k=max(i2.z,.001),e=(1.-exp(-k*age))/k;vec3 P=i0.xyz+i1.xyz*e+vec3(uWind.x,0.,uWind.y)*uWind.z*(age-e)*.8*min(k,1.)*step(i3.x,3.5)+vec3(0.,-i2.w*(k>.2?(age-e)/k:.5*age*age),0.);
  vec2 q=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;float sz=mix(i2.x,i2.y,1.-pow(1.-u,2.2));int kd=int(i3.x);vec3 W;
  if(kd==4||kd==5){vec3 vel=i1.xyz*exp(-k*age)-vec3(0.,i2.w*age,0.);float sp=length(vel);vec3 d=vel/max(sp,1e-3);vec3 s=normalize(cross(d,uCam.xyz-P))*min(1.,(.006+length(uCam.xyz-P)*.0042)/max(i2.x,1e-4));float L=kd==4?i2.y:clamp(sp*.035,.05,1.2)*i2.x*6.;W=P+s*q.x*i2.x+d*(q.y*.5-.5)*L;}
  else{float a=i3.z*(1.+age*.35)+i3.y*6.28;float c=cos(a),s=sin(a);vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*sz;W=kd==7?P+vec3(r.x,.05,r.y):P+uRt*r.x+uUp*r.y;}
  vT=q;vC=i4;vK=i3;vAge=u;vW=W;gl_Position=uVP*vec4(W,1.);}`,PART_FS=GLOBALS+NOISE+`in vec2 vT;in vec4 vC;flat in vec4 vK;in vec3 vW;in float vAge;out vec4 o;uniform sampler2D uDepth;uniform sampler2D uSmoke;
float lin(float z){float n=uRes.z,f=uRes.w;return 2.*n*f/(f+n-(z*2.-1.)*(f-n));}
void main(){int k=int(vK.x);vec2 sp=gl_FragCoord.xy/uRes.xy+vec2(uAm[0].w,uAm[1].w);float z=lin(gl_FragCoord.z),sd=texture(uDepth,sp).r;if(k==0){vec2 e=.8/uRes.xy;sd=max(sd,max(texture(uDepth,sp+vec2(e.x,e.y)).r,texture(uDepth,sp-vec2(e.x,e.y)).r));} /* smoke goes a hair behind the edge of a tree, or a bright line is left */ sd=lin(sd);float r=length(vT);vec3 c=vC.rgb;float a=vC.a;float soft=clamp((sd-z)/(k<=2?1.6:.35),0.,1.);if(sd<z-.02&&k!=6)discard;
  if(k==0){ // lit smoke
    if(r>1.)discard;vec2 u1=vT*(.30+.06*vAge)+.5+vec2(vK.y*3.7,vK.y*1.9)+vec2(0.,-vAge*.10);vec4 s=texture(uSmoke,u1),sl=texture(uSmoke,u1,2.6),s2=texture(uSmoke,vT*.85+vK.y*7.+vAge*.12);float ex=texture(uSmoke,vT*.13+vK.y*5.3+.2,1.5).a-.5,rr=max(0.,r+ex*.9-(sl.a-.5)*.5);float d=sl.a*.86+s.a*.26+(s2.a-.5)*.26*(.4+vAge)-rr*rr*.92-smoothstep(.72,1.,r)*.5-vAge*.44+.04;d=smoothstep(.0,.52,d);d*=1.35-.35*d;a*=d*soft*(1.-smoothstep(.5,1.,vAge))*smoothstep(0.,.05,vAge+.01);if(a<.004)discard;
    vec3 n=normalize(vec3((sl.xy-.5)*3.2+(s.xy-.5)*.28+vT*1.05,1.05-r*.55));vec3 L=uSun.xyz;vec3 vl=vec3(dot(L,vec3(uView[0].x,uView[1].x,uView[2].x)),dot(L,vec3(uView[0].y,uView[1].y,uView[2].y)),dot(L,vec3(uView[0].z,uView[1].z,uView[2].z)));float l=clamp(dot(n,vl)*.72+.28,0.,1.);l*=mix(.35,1.,smoothstep(.25,.75,sl.a));vec3 sv=normalize(vW-uCam.xyz);float fw=pow(max(dot(sv,uSun.xyz),0.),5.);l+=fw*(1.-smoothstep(.15,.7,d))*1.6; /* thin smoke glows when the sun is behind it */
    float up=clamp(dot(n,vec3(uView[1].x,uView[1].y,uView[1].z))*.5+.5,0.,1.);vec3 lit=c*(uSunCol.rgb*uSun.w*l*.85+mix(uGnd.rgb,mix(uHor.rgb,uZen.rgb,.4),up)*uGnd.w*(.35+.55*up)*mix(.6,1.,sl.a));float hot=vK.w*exp(-vAge*16.)*smoothstep(.62,.30,sl.a+(s.a-.5)*.6);lit+=mix(vec3(3.2,.5,.05),vec3(9.,3.6,.9),hot)*hot;int n2=int(uMisc.w);for(int i=0;i<min(n2,6);i++){vec3 q=uL[i*2].xyz-vW;float dd=dot(q,q);float at=max(0.,1.-dd/(uL[i*2].w*uL[i*2].w));lit+=c*uL[i*2+1].rgb*at*at*.10;}c=lit;
  }else if(k==1){ // fire
    if(r>1.)discard;vec4 s=texture(uSmoke,vT*.42+.5+vK.y*5.+vec2(0.,-vAge*.35)),s2=texture(uSmoke,vT*.95+vK.y*3.-vec2(0.,vAge*.5));float d=s.a*.9+s2.a*.5-r*r*.85-vAge*.62+.08;d=smoothstep(0.,.55,d);a*=d*soft;if(a<.004)discard;float h=d*(1.-vAge*.75);c=mix(vec3(.5,.035,.004),mix(vec3(1.9,.42,.05),vec3(3.2,1.9,.75),smoothstep(.45,.95,h)),smoothstep(.08,.5,h))*c*vK.w;
  }else if(k==2){a*=exp(-r*r*3.6)*(1.-vAge)*soft;a*=smoothstep(1.,.75,r);c*=vK.w; // glow
  }else if(k==3){r*=.75+.8*vn(vT*1.7+vK.y*37.);if(r>1.)discard;a*=smoothstep(1.,.55,r)*(1.-smoothstep(.7,1.,vAge))*soft;c*=mix(uGnd.w*uHor.rgb+uSunCol.rgb*uSun.w*.4,vec3(1.),step(1.5,vK.w))*vK.w; // speck: ash, snow, dirt
  }else if(k==4){float x=max(0.,1.-abs(vT.x));float t=vT.y*.5+.5;a*=pow(x,1.4)*smoothstep(0.,.55,t)*smoothstep(1.,.96,t);c=mix(c,vec3(1.),pow(x,6.)*.7)*vK.w; // tracer
  }else if(k==5){a*=(1.-abs(vT.x))*(1.-vAge);c*=vK.w; // spark
  }else if(k==7){float rr=abs(r-.82);a*=smoothstep(.10,0.,rr)*(1.-vAge)*(1.-vAge);c*=vK.w; // ground ring
  }else{a*=smoothstep(1.,.0,r)*(1.-vAge);c*=vK.w;}
  float dd=length(uCam.xyz-vW);float f=exp(-uFog.w*dd*exp(-max(vW.y-uFog2.y,0.)*uFog2.x*.5));if(k==0||k==3)c=mix(uFog.rgb,c,f);else c*=f;
  bool add=!(k==0||k==3);o=vec4(c*a,add?a*(k==1?.35:0.):a);}`,SHAFT_VS=GLOBALS+"layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;out vec2 vT;out vec3 vC;out vec3 vW;void main(){vec2 q=vec2(gl_VertexID%2,gl_VertexID/2);vec3 A=i0.xyz,B=A+uSun.xyz*i1.w,P=mix(A,B,q.y);float d=length(uCam.xyz-mix(A,B,.3));if(d>1400.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 s=normalize(cross(B-A,uCam.xyz-P));P+=s*(q.x*2.-1.)*i0.w;vT=vec2(q.x*2.-1.,q.y);vC=i1.rgb*smoothstep(1400.,700.,d);vW=P;gl_Position=uVP*vec4(P,1.);}",SHAFT_FS=GLOBALS+NOISE+"in vec2 vT;in vec3 vC;in vec3 vW;out vec4 o;uniform sampler2D uDepth;float lin(float z){float n=uRes.z,f=uRes.w;return 2.*n*f/(f+n-(z*2.-1.)*(f-n));}void main(){float z=lin(gl_FragCoord.z),sd=lin(texture(uDepth,gl_FragCoord.xy/uRes.xy).r);float e=1.-vT.x*vT.x;float k=e*e*clamp((sd-z)*.09,0.,1.)*smoothstep(3.,38.,z);k*=(.72+.5*vn(vec2(vT.x*2.6+vW.x*.02+uCam.w*.03,vT.y*3.-uCam.w*.05)))*(.55+.45*smoothstep(.0,.25,vT.y))*smoothstep(1.,.72,vT.y);k*=1.+1.6*pow(max(dot(normalize(vW-uCam.xyz),uSun.xyz),0.),4.);o=vec4(vC*uSunCol.rgb*uSun.w*k*exp(-uFog.w*z*.6),0.);}",BEAM_VS=GLOBALS+"layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;layout(location=7)in vec4 i2;layout(location=8)in vec4 i3;out vec2 vT;out vec4 vC;out float vU;flat out vec4 vK;out float vL;void main(){float u=(uCam.w-i0.w)/i1.w;if(u<0.||u>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 q=vec2(gl_VertexID%2,gl_VertexID/2);vec3 d=i1.xyz-i0.xyz;float L=length(d);vec3 s=normalize(cross(d,uCam.xyz-mix(i0.xyz,i1.xyz,q.y)));vec3 P0=mix(i0.xyz,i1.xyz,q.y);float wd=min(i2.x,.004+length(uCam.xyz-P0)*.011)*(i2.y>.5&&i2.y<1.5?3.5:1.);vec3 P=P0+s*(q.x*2.-1.)*wd;vT=q;vC=i3;vU=u;vK=i2;vL=L;gl_Position=uVP*vec4(P,1.);}",BEAM_FS=GLOBALS+NOISE+"in vec2 vT;in vec4 vC;in float vU;flat in vec4 vK;in float vL;out vec4 o;uniform sampler2D uDepth;void main(){if(gl_FragCoord.z>texture(uDepth,gl_FragCoord.xy/uRes.xy+vec2(uAm[0].w,uAm[1].w)).r)discard;float x=abs(vT.x*2.-1.);float a=1.-vU;float k;if(vK.y>.5&&vK.y<1.5){float n=0.,am=1.,p=vT.y*vL*.35+vK.w*50.;float s=floor(uCam.w*26.);for(int i=0;i<4;i++){n+=(vn(vec2(p,s+float(i)*7.))-.5)*am;p*=2.2;am*=.55;}n*=smoothstep(0.,.08,vT.y)*smoothstep(1.,.92,vT.y);float d=abs(vT.x*2.-1.-n*1.1);k=smoothstep(.045,0.,d)*2.2+smoothstep(.13,0.,d)*.5+pow(smoothstep(.55,0.,d),2.)*.12;}else k=pow(1.-x,3.)*1.4+smoothstep(.35,0.,x)*2.;vec3 c=mix(vC.rgb,vec3(1.),smoothstep(1.2,3.,k))*k*vK.z*a;o=vec4(c,0.);}",STAMP_VS=GLOBALS+"layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;out vec2 vT;flat out vec4 vK;void main(){vec2 q=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;float c=cos(i0.w),s=sin(i0.w);vec2 p=q*vec2(i0.z,i1.x);p=vec2(p.x*c+p.y*s,-p.x*s+p.y*c);vT=q;vK=i1;vec2 w=(i0.xy+p)/uMap.x;gl_Position=vec4(w,0.,1.);}",STAMP_FS=NOISE+"in vec2 vT;flat in vec4 vK;out vec4 o;void main(){float r=length(vT);int k=int(vK.y);float a=vK.z;float n=vn(vT*4.+vK.w*31.)*.6+.4*vn(vT*11.+vK.w*17.);vec4 c=vec4(0.);if(k==0){float s=smoothstep(1.,.15,r+n*.55-.2);c.r=s*a;c.a=s*a*.5;}else if(k==1){float s=smoothstep(.75,.35,r+n*.7-.35);c.g=s*a;}else if(k==2){float s=smoothstep(1.,.7,abs(vT.x));c.b=s*a*(.6+.6*n);}else{float s=smoothstep(1.,.3,r+n*.4-.2);c.a=s*a;c.b=s*a*.35;}o=c;}",NORMAL_FS=NOISE+`in vec2 uv;out vec4 o;uniform sampler2D uHgt;uniform float uCell;uniform vec3 uS;uniform vec4 uGb;
float gobo(vec2 w,float hs){if(uGb.x<.5)return 1.;if(uGb.x<1.5)return 1.; /* shadows of clouds travel now: cloudSh */
  float C=uGb.y,s=0.;vec2 c=floor(w/C),k=w+(vec2(vn(w*.11),vn(w*.11+7.))-.5)*7.+(vec2(vn(w*.45),vn(w*.45+7.))-.5)*2.2;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 i=c+vec2(x,y),q=i+vec2(uGb.w,0.);float a=h21(q+vec2(0.,3.7)),b=h21(q+vec2(51.3,9.1)),d=h21(q+vec2(7.7,71.9)),u=h21(q+vec2(23.1,31.7));if(u<.42)continue;vec2 g=k-(i+.2+.6*vec2(a,b))*C;float an=d*3.1416,L=C*(.16+.3*u),W=C*(.05+.09*a);vec2 r=vec2(g.x*cos(an)+g.y*sin(an),g.y*cos(an)-g.x*sin(an));float t=clamp(r.x/L,-1.,1.);float e=length(vec2(max(abs(r.x)-L*.8,0.)/(L*.45),r.y/(W*(1.15-.55*t*t))));s=max(s,smoothstep(1.12,.72,e));}
  return mix(1.,.035+s,uGb.z);}
void main(){ivec2 n=textureSize(uHgt,0)-1,i=ivec2(gl_FragCoord.xy);float l=texelFetch(uHgt,ivec2(max(i.x-1,0),i.y),0).r,r=texelFetch(uHgt,ivec2(min(i.x+1,n.x),i.y),0).r,d=texelFetch(uHgt,ivec2(i.x,max(i.y-1,0)),0).r,t=texelFetch(uHgt,ivec2(i.x,min(i.y+1,n.y)),0).r;vec3 N=normalize(vec3(l-r,2.*uCell,d-t));
  float h0=texelFetch(uHgt,i,0).r+.25;float s=1.;float hl=length(uS.xz);if(hl>.02){vec2 dir=uS.xz/hl;float tn=uS.y/hl;float st=1.;for(int k=0;k<90;k++){vec2 p=vec2(i)+dir*st;if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(n))))break;float h=texelFetch(uHgt,ivec2(p+.5),0).r;float dh=h0+st*uCell*tn-h;s=min(s,.5+dh*9./(st*uCell+4.));if(s<0.||dh>70.)break;st+=1.+st*.045;}}s=clamp(s,0.,1.);s=s*s*(3.-2.*s);if(uGb.x>1.5)s=mix(s,1.,.35);o=vec4(N*.5+.5,s*gobo((vec2(i)-vec2(n)*.5)*uCell,float(n.x)*.5*uCell));}`,SMOKE_FS=NOISE+`in vec2 uv;out vec4 o;float P(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=mod(i,n),b=mod(i+1.,n);return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y);}float W(vec2 u,float n){vec2 p=u*n,i=floor(p),f=p-i;float a=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+h22(mod(i+g,n)+3.7)-f;a=min(a,dot(r,r));}return 1.-sqrt(a);}
float D(vec2 u){float s=0.,a=.5,n=4.;for(int i=0;i<5;i++){s+=a*mix(P(u*n+float(i)*0.,n),W(u,n),.62);a*=.52;n*=2.;}return s;}void main(){float e=1./256.;float d=D(uv),x=D(uv+vec2(e,0))-d,y=D(uv+vec2(0,e))-d;o=vec4(clamp(vec2(-x,-y)*9.+.5,0.,1.),0.,clamp(d*1.15-.1,0.,1.));}`,SSAO_FS=GLOBALS+`in vec2 uv;out vec4 o;uniform sampler2D uDepth;uniform vec4 uProj;
float lin(float z){float n=uRes.z,f=uRes.w;return 2.*n*f/(f+n-(z*2.-1.)*(f-n));}vec3 P(vec2 u){float z=lin(texture(uDepth,u).r);return vec3((u*2.-1.)*uProj.xy*z,-z);}
void main(){vec3 p=P(uv);if(-p.z>420.){o=vec4(1.);return;}vec2 e=1./uRes.xy;vec3 dx1=P(uv+vec2(e.x,0))-p,dx2=p-P(uv-vec2(e.x,0)),dy1=P(uv+vec2(0,e.y))-p,dy2=p-P(uv-vec2(0,e.y));vec3 dx=abs(dx1.z)<abs(dx2.z)?dx1:dx2,dy=abs(dy1.z)<abs(dy2.z)?dy1:dy2;vec3 n=normalize(cross(dx,dy));
  float R=mix(.55,3.2,smoothstep(12.,160.,-p.z));float rr=R/(-p.z*uProj.y)*.5;rr=clamp(rr,.004,.09);float ang=6.2831*fract(uMisc.y+52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float s=0.;const int K=10;for(int i=0;i<K;i++){float t=(float(i)+.5)/float(K);float a=ang+t*15.7;vec2 of=vec2(cos(a),sin(a))*t*rr*vec2(uRes.y/uRes.x,1.);vec3 q=P(uv+of)-p;float d=length(q);s+=max(0.,dot(n,q/max(d,1e-3))-.12)*smoothstep(R*1.6,R*.3,d);}
  o=vec4(clamp(1.-s*1.9/float(K),0.,1.));}`,AOBLUR_FS="in vec2 uv;out vec4 o;uniform sampler2D uT;void main(){vec2 e=1./vec2(textureSize(uT,0));float s=0.;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++)s+=texture(uT,uv+(vec2(x,y)-.5)*e).r;s/=16.;o=vec4(vec3(mix(.18,1.,s)),1.);}",BRIGHT_FS="in vec2 uv;out vec4 o;uniform sampler2D uT;uniform float uTh;void main(){vec2 e=1./vec2(textureSize(uT,0));vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec2 q=vec2(i%2,i/2)*2.-1.;vec3 s=min(texture(uT,uv+q*e).rgb,vec3(24.));float k=1./(1.+max(s.r,max(s.g,s.b)));c+=s*k;w+=k;}c/=w;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(uTh,uTh*2.2,l),1.);}",DOWN_FS="in vec2 uv;out vec4 o;uniform sampler2D uT;void main(){vec2 e=1./vec2(textureSize(uT,0));vec3 c=texture(uT,uv).rgb*4.;c+=texture(uT,uv+e*vec2(1,1)).rgb+texture(uT,uv+e*vec2(-1,1)).rgb+texture(uT,uv+e*vec2(1,-1)).rgb+texture(uT,uv+e*vec2(-1,-1)).rgb;o=vec4(c/8.,1.);}",UP_FS="in vec2 uv;out vec4 o;uniform sampler2D uT;void main(){vec2 e=1./vec2(textureSize(uT,0));vec3 c=vec3(0.);c+=texture(uT,uv+e*vec2(-2,0)).rgb+texture(uT,uv+e*vec2(2,0)).rgb+texture(uT,uv+e*vec2(0,2)).rgb+texture(uT,uv+e*vec2(0,-2)).rgb;c+=2.*(texture(uT,uv+e*vec2(-1,1)).rgb+texture(uT,uv+e*vec2(1,1)).rgb+texture(uT,uv+e*vec2(-1,-1)).rgb+texture(uT,uv+e*vec2(1,-1)).rgb);o=vec4(c/12.,1.);}",RAYS_FS="in vec2 uv;out vec4 o;uniform sampler2D uT;uniform sampler2D uDepth;uniform vec3 uS;void main(){vec2 d=(uS.xy-uv)*.028;vec2 p=uv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));float s=0.,w=1.;for(int i=0;i<24;i++){float z=texture(uDepth,p).r;vec3 c=min(texture(uT,p).rgb,vec3(6.));s+=step(.99999,z)*dot(c,vec3(.33))*w;w*=.955;p+=d;}o=vec4(vec3(s/24.*uS.z),1.);}",FINAL_FS=GLOBALS+`in vec2 uv;out vec4 o;uniform sampler2D uT;uniform sampler2D uBloom;uniform sampler2D uRays;uniform sampler2D uDepth;uniform vec4 uG;uniform vec4 uTint;uniform vec4 uCine;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float lin(float z){float n=uRes.z,f=uRes.w;return 2.*n*f/(f+n-(z*2.-1.)*(f-n));}
vec3 tone(vec3 c){c=mat3(.842,.0423,.0424,.0784,.8787,.0784,.0792,.0792,.8791)*c;c=clamp((log2(max(c,1e-6))+12.47393)/16.5,0.,1.);vec3 x=c,x2=x*x,x4=x2*x2;c=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;return mat3(1.1969,-.0528,-.0529,-.098,1.1519,-.098,-.099,-.0989,1.151)*c;}
void main(){vec2 e=1./vec2(textureSize(uT,0));vec3 c=texture(uT,uv).rgb;
  if(uCine.x>0.){float z=lin(texture(uDepth,uv).r);float co=clamp(abs(z-uCine.y)/max(uCine.y,1.)*uCine.x-.08,0.,1.);if(co>.01){float s=1.;vec3 a=c;for(int i=0;i<18;i++){float t=float(i)*2.4;float r=sqrt(float(i)+.5)*1.6*co;vec2 q=uv+vec2(cos(t),sin(t))*r*e/e.y/900.;float zz=lin(texture(uDepth,q).r);float k=zz<z-1.&&zz<uCine.y*1.3&&zz>uCine.y*.8?.0:1.;a+=min(texture(uT,q).rgb,vec3(9.))*k;s+=k;}c=a/s;}}
  else{vec3 b=(texture(uT,uv+vec2(e.x,0)).rgb+texture(uT,uv-vec2(e.x,0)).rgb+texture(uT,uv+vec2(0,e.y)).rgb+texture(uT,uv-vec2(0,e.y)).rgb)*.25;vec3 d=c-b;float l=dot(c,vec3(.3,.6,.1))+.05;c=max(c+d*.35/(1.+4.*abs(d)/l),0.);}
  c+=texture(uBloom,uv).rgb*uG.y;c+=texture(uRays,uv).rgb*uSunCol.rgb;c*=uG.x;
  if(uCine.z>0.){float l=dot(c,vec3(.25,.6,.15));c=mix(c,l*vec3(.60,.88,1.50),uCine.z*(1.-smoothstep(.12,.9,l)))*mix(1.,.86,uCine.z);} // by moonlight the eye loses colour, lamps keep theirs
  c=clamp(tone(c*1.09),0.,1.);c=mix(c,c*c*(3.-2.*c),.76);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uG.z*1.07);c+=(1.-l)*(1.-l)*min(l*6.,1.)*vec3(-.010,0.,.018)+l*(1.-l)*vec3(.030,.008,-.026); /* cool in the shade, warm in the light */ c=pow(max(c,0.),vec3(uG.w));c*=mix(vec3(1.),uTint.rgb,uTint.w);c=c/(c*.0+1.);
  vec2 q=uv-.5;c*=1.-dot(q,q)*(.42+uCine.x*.12);c+=(h(gl_FragCoord.xy+fract(uCam.w)*61.)-.5)*.018;o=vec4(clamp(c,0.,1.),dot(c,vec3(.299,.587,.114)));}`,TAA_FS=`in vec2 uv;out vec4 o;uniform sampler2D uT;uniform sampler2D uH;uniform sampler2D uDepth;uniform vec4 uJ;uniform vec4 uPj;uniform mat3 uA;uniform vec3 uB;uniform vec4 uSz;
vec3 Y(vec3 c){c=min(c,vec3(60.));c/=1.+max(c.r,max(c.g,c.b));return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,dot(c,vec3(-.5,1.,-.5)));}
vec3 iY(vec3 y){float t=y.x-y.z*.5;vec3 c=max(vec3(t+y.y*.5,y.x+y.z*.5,t-y.y*.5),0.);return c/max(1.-max(c.r,max(c.g,c.b)),.015);}
void main(){vec2 p=uv*uSz.xy+uJ.xy;ivec2 q=ivec2(floor(p)),mx=ivec2(uSz.xy)-1;vec2 d0=vec2(q)+.5-p;vec3 f=vec3(0.),m1=f,m2=f;float ws=0.,ma=1.,dp=1.,pk=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 i=clamp(q+ivec2(x,y),ivec2(0),mx);vec4 s=texelFetch(uT,i,0);vec3 c=Y(s.rgb);vec2 e=d0+vec2(x,y);float w=exp(-2.3*dot(e,e));f+=c*w;ws+=w;m1+=c;m2+=c*c;if(x==0&&y==0)pk=max(s.r,max(s.g,s.b));if(((x+y)&1)==0){float e2=texelFetch(uDepth,i,0).r;if(e2<dp){dp=e2;ma=s.a;}}}
  f/=ws;m1/=9.;vec3 sg=sqrt(max(m2/9.-m1*m1,0.));float n=0.,fresh=0.;vec3 h=f;
  if(uJ.z>.5){float z=2.*uSz.z*uSz.w/(uSz.w+uSz.z-(dp*2.-1.)*(uSz.w-uSz.z));vec3 v=uA*vec3((uv*2.-1.)*uPj.xy*z,-z)+uB;vec2 hu=z<uJ.w?uv:v.xy/max(-v.z,1e-4)*uPj.zw*.5+.5;float mover=0.;if(ma<-.5||ma>1.5||ma<.9&&ma>.1){mover=1.;if(abs(ma-floor(ma+.5))<.01){float c=ma<0.?-ma-1.:ma+2046.,k=floor(c/64.);vec2 g=(vec2(k,c-k*64.)-32.)/31.;hu=uv-g*abs(g)*24./uSz.xy;mover=.5;}}
    if((v.z<0.||z<uJ.w)&&all(greaterThan(hu,vec2(0.)))&&all(lessThan(hu,vec2(1.)))){vec2 sz=vec2(textureSize(uH,0)),sp=hu*sz,tc=floor(sp-.5)+.5,t=sp-tc;vec2 w0=t*(-.5+t*(1.-.5*t)),w1=1.+t*t*(-2.5+1.5*t),w2=t*(.5+t*(2.-1.5*t)),w3=t*t*(-.5+.5*t),w12=w1+w2,t0=(tc-1.)/sz,t3=(tc+2.)/sz,t12=(tc+w2/w12)/sz;
      vec4 a=texture(uH,vec2(t12.x,t12.y));vec3 k=Y(a.rgb)*w12.x*w12.y;float kw=w12.x*w12.y;float g=w12.x*w0.y;k+=Y(texture(uH,vec2(t12.x,t0.y)).rgb)*g;kw+=g;g=w0.x*w12.y;k+=Y(texture(uH,vec2(t0.x,t12.y)).rgb)*g;kw+=g;g=w3.x*w12.y;k+=Y(texture(uH,vec2(t3.x,t12.y)).rgb)*g;kw+=g;g=w12.x*w3.y;k+=Y(texture(uH,vec2(t12.x,t3.y)).rgb)*g;kw+=g;h=k/kw;
      float vel=length((hu-uv)*sz),one=step(.7,mover);vec3 r=sg*mix(1.35,.9,clamp(vel*.08+mover,0.,1.))*(1.-.45*step(.2,mover)-.15*one)+.004,q3=h-m1;vec3 u=abs(q3)/r;float mu=max(u.x,max(u.y,u.z));if(mu>1.)h=m1+q3/mu;
      n=min(a.a,mix(mix(14.,8.,clamp(vel*.1,0.,1.)),mix(1.4,.35,step(.7,mover)),step(.2,mover)));fresh=step(.2,mover); /* limbs do not go where the body goes: whoever moves is mostly drawn from this frame */ n*=1.-.85*smoothstep(1.1,3.5,mu);float hl=max(h.x,0.);n*=1.-.9*smoothstep(1.6,4.,pk)*smoothstep(.12,.4,Y(texelFetch(uT,clamp(q,ivec2(0),mx),0).rgb).x-hl);}}
  float w=max(max(exp(-2.3*dot(d0,d0)),.12),fresh);vec3 c=iY(mix(h,f,w/(n+w)));o=vec4(c,min(n+w,20.));}`,FXAA_FS="in vec2 uv;out vec4 o;uniform sampler2D uT;void main(){vec2 e=1./vec2(textureSize(uT,0));vec4 m=texture(uT,uv);float lm=m.a,a=texture(uT,uv+e*vec2(-1,-1)).a,b=texture(uT,uv+e*vec2(1,-1)).a,c=texture(uT,uv+e*vec2(-1,1)).a,d=texture(uT,uv+e*vec2(1,1)).a;float mn=min(lm,min(min(a,b),min(c,d))),mx=max(lm,max(max(a,b),max(c,d)));if(mx-mn<max(.03,mx*.1)){o=vec4(m.rgb,1.);return;}vec2 dr=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float rd=max((a+b+c+d)*.03,.0078);float r=1./(min(abs(dr.x),abs(dr.y))+rd);dr=clamp(dr*r,-8.,8.)*e;vec3 A=.5*(texture(uT,uv+dr*(-.1667)).rgb+texture(uT,uv+dr*.1667).rgb);vec4 B1=texture(uT,uv-dr*.5),B2=texture(uT,uv+dr*.5);vec3 B=A*.5+.25*(B1.rgb+B2.rgb);float lb=dot(B,vec3(.299,.587,.114));o=vec4(lb<mn||lb>mx?A:B,1.);}",COPY_FS="in vec2 uv;out vec4 o;uniform sampler2D uT;void main(){o=texture(uT,uv);}",LEAF_FS=NOISE+`in vec2 uv;out vec4 o;uniform int uLayer;
vec2 rt(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c+p.y*s,-p.x*s+p.y*c);}
void put(inout vec4 r,float cov,vec2 tilt,float sh){if(cov>.001){r=vec4(mix(r.rgb,vec3(tilt,sh),cov),max(r.a,cov));}}
void leaf(inout vec4 r,vec2 p,vec2 c,float a,float L,float W,float id){vec2 q=rt(p-c,a);float t=q.y/L;if(t<0.||t>1.||abs(q.x)>W)return;float w=W*pow(sin(3.14159*pow(t,.72)),.85)*(1.-.12*t);float e=w-abs(q.x);float cov=smoothstep(0.,.004,e);float rib=smoothstep(.0035,.0,abs(q.x));float v=smoothstep(.35,.0,abs(fract(t*7.-abs(q.x)/W*1.3)-.5))*.10;float side=sign(q.x);vec2 n=rt(vec2(side*.22,.0),-a)+vec2(h21(vec2(id,1.))-.5,h21(vec2(id,2.))-.5)*.75;put(r,cov,.5+.5*n,clamp(.22+.72*h21(vec2(id,3.))+.12*t-rib*.18-v-.14*step(0.,q.x),0.,1.));}
void twig(inout vec4 r,vec2 p,vec2 a,vec2 b,float w){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);float l=length(p-a-d*t);put(r,smoothstep(w,w*.4,l),vec2(.5),.12);}
void main(){vec2 p=fract(uv);vec4 r=vec4(.5,.5,.4,0.);
  if(uLayer==0){vec2 b=vec2(.5,.04);for(int i=0;i<7;i++){float a=(float(i)-3.)*.36;twig(r,p,b,b+vec2(sin(a),cos(a))*(.62+.12*h21(vec2(i,4))),.007);}
    for(int i=0;i<74;i++){float f=float(i);vec2 h=h22(vec2(f,5.3));float a=(h.x-.5)*2.7,R=.10+.80*sqrt(h.y)*(1.-.28*abs(a)/1.35);vec2 c=b+vec2(sin(a)*.62,cos(a))*R*.92;c.x=.5+(c.x-.5)*.92;float an=a+(h21(vec2(f,8.))-.5)*2.2;float L=.075+.055*h21(vec2(f,9.));vec2 e=c+vec2(sin(an),cos(an))*L;if(any(lessThan(min(c,e),vec2(.03)))||any(greaterThan(max(c,e),vec2(.97))))continue;leaf(r,p,c,an,L,L*.33,f);}}
  else if(uLayer==1){twig(r,p,vec2(.5,.0),vec2(.5,.95),.010);
    for(int i=0;i<19;i++){float f=float(i),v=.02+f/19.*.88,sd=mod(f,2.)*2.-1.;float an=sd*(1.02-.35*v);float L=(.47-.31*v)*(.72+.42*h21(vec2(f,2.)))*smoothstep(-.10,.16,v);vec2 a=vec2(.5,v);vec2 q=rt(p-a,an);q.x+=sd*q.y*q.y*.35;
      float t=q.y/L;if(t>-.03&&t<1.18){float nl=.036*(1.-.35*t);float x=abs(q.x);float ph=(q.y-x*.8)*46.+h21(vec2(f,7.))*9.;float id=floor(ph);float tp=1.-x/(nl*(.65+.6*h21(vec2(id,f))));float cov=smoothstep(.0,.25,tp)*smoothstep(.0,.16,.30+.18*tp-abs(fract(ph)-.5));put(r,cov*step(t,1.12),.5+.5*rt(vec2(sign(q.x)*.5,.1),-an),.26+.5*h21(vec2(id,f+3.))+.24*t);put(r,smoothstep(.0055,.002,x)*step(t,1.)*step(0.,t),vec2(.5),.14);}}
    for(int i=0;i<2;i++){float x=abs(p.x-.5);float ph=(p.y-x*.9)*60.+float(i)*.5;float cmb=smoothstep(.62,.35,abs(fract(ph)-.5)*2.);put(r,smoothstep(.034,.028,x)*cmb*smoothstep(.99,.9,p.y),vec2(.5),.45+.4*h21(vec2(floor(ph),2.)));}}
  else if(uLayer==2){for(int i=0;i<15;i++){float f=float(i),x0=.06+.88*(f+.5)/15.+(h21(vec2(f,1.))-.5)*.05,L=.55+.42*h21(vec2(f,2.));float x=x0+sin(p.y*5.+f)*.012;put(r,smoothstep(.0035,.0015,abs(p.x-x))*step(p.y,L),vec2(.5),.2);for(int k=0;k<22;k++){float v=(float(k)+.5)/22.*L;if(abs(p.y-v)>.07)continue;float s=mod(float(k),2.)*2.-1.;vec2 c=vec2(x0+sin(v*5.+f)*.012,v);leaf(r,p,c,s*.75,.052*(1.1-.5*v/L),.0095,f*31.+float(k));}}}
  else{vec2 b=vec2(.5,.02);for(int i=0;i<34;i++){float f=float(i);vec2 h=h22(vec2(f,3.1));float a=(h.x-.5)*2.3,L=.45+.45*h.y;vec2 q=rt(p-b,a);q.x-=sign(a)*q.y*q.y*.35*abs(a);float t=q.y/L;if(t<0.||t>1.)continue;float w=.017*(1.-t)*(1.+t*1.2)+.001;put(r,smoothstep(w,w*.6,abs(q.x)),.5+.5*vec2(sign(q.x)*.4,.2),.2+.55*t+.25*h21(vec2(f,6.)));}}
  o=r;}`,ROCK_FS=NOISE+`in vec2 uv;out vec4 o;
// beds, ledges and cracks of a rock face. q: along the face, height
float bl(vec2 q,vec2 k,float o){float y=q.y*k.y+vn(vec2(q.x*.045+o,1.))*2.6+vn(vec2(q.x*.5,o))*.16,r=floor(y),sy=y-r,hr=h21(vec2(r,o));float x=q.x*k.x*(.55+.9*hr)+hr*19.+(vn(vec2(q.y*.9,r+o))-.5)*.35,c=floor(x),sx=x-c,d=h21(vec2(c+r*7.,o+r));float ex=smoothstep(0.,.05+.13*d,min(sx,1.-sx)),ey=smoothstep(0.,.10+.2*hr,sy)*smoothstep(0.,.06,1.-sy);return (.3+.7*d)*mix(1.,ex,.35+.65*d)*mix(1.,ey,.5+.5*hr)*(1.-.35*sy);}
float rk(vec2 q){vec2 w=q+vec2(vn(q*.5),vn(q*.5+7.))*.9;float z=smoothstep(.3,.65,vn(q*vec2(.05,.09)+3.));return bl(w,vec2(.17,.20),0.)*.72+bl(w,vec2(.52,.71),9.)*mix(.10,.34,z)+vn(q*.33)*.45+vn(q*1.4)*.26+vn(q*4.1)*.15;}
void main(){vec2 q=uv*48.+vec2(200.,90.);float e=.055,h=rk(q);vec2 g=clamp((vec2(rk(q+vec2(e,0.)),rk(q+vec2(0.,e)))-h)/e,-1.5,1.5);o=vec4(clamp(h*.5,0.,1.),g/3.+.5,1.);}`;var GV=GLOBALS+`layout(location=0)in vec2 aP;layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;layout(location=7)in vec4 i2;uniform sampler2D uHgt;out vec2 vT;out vec4 vC;flat out vec4 vK;out vec3 vW;out float vL;
float hA(vec2 w){vec2 g=(w+uMap.x)/uMap.y;ivec2 n=textureSize(uHgt,0)-1;ivec2 i=clamp(ivec2(floor(g)),ivec2(0),n);vec2 f=clamp(g-vec2(i),0.,1.);ivec2 j=min(i+1,n);return mix(mix(texelFetch(uHgt,i,0).r,texelFetch(uHgt,ivec2(j.x,i.y),0).r,f.x),mix(texelFetch(uHgt,ivec2(i.x,j.y),0).r,texelFetch(uHgt,j,0).r,f.x),f.y);}
void main(){vec2 q=aP*i0.zw*1.12,p=vec2(q.x*cos(i1.x)+q.y*sin(i1.x),-q.x*sin(i1.x)+q.y*cos(i1.x))+i0.xy;float h=max(hA(p),uMap.z>-900.?uMap.z:-1e4);vec3 W=vec3(p.x,h+.12+length(uCam.xyz-vec3(p.x,h,p.y))*.002,p.y);vT=aP*1.12;vC=i2;vK=i1;vW=W;vL=length(i0.zw);gl_Position=uVP*vec4(W,1.);}`,GF=GLOBALS+`in vec2 vT;in vec4 vC;flat in vec4 vK;in vec3 vW;in float vL;out vec4 o;uniform sampler2D uDepth;float lin(float z){float n=uRes.z,f=uRes.w;return 2.*n*f/(f+n-(z*2.-1.)*(f-n));}
void main(){float r=length(vT),a=0.;int k=int(vK.y);float w=vK.z,px=fwidth(r)*1.5;if(k==0){a=smoothstep(1.,1.-px,r)*smoothstep(1.-w-px,1.-w,r)+.10*smoothstep(1.,.99,r);}else if(k==1){float an=atan(vT.x,vT.y)*vK.w/6.2832;a=smoothstep(1.,1.-px,r)*smoothstep(1.-w-px,1.-w,r)*step(.35,fract(an+uCam.w*.12));}else if(k==2){a=(.10+.20*r*r)*smoothstep(1.,.985,r)+smoothstep(1.,1.-px,r)*smoothstep(1.-w-px,1.-w,r);}else if(k==3){a=(1.-smoothstep(.55,1.,abs(vT.x)))*step(abs(vT.y),1.)*step(.4,fract(vT.y*vK.w*.5-uCam.w*.9));}else if(k==4){float y=vT.y*.5+.5;a=step(abs(vT.x),1.-y)*step(0.,y)*step(y,1.);}else{vec2 q=abs(vT);float m=max(q.x,q.y);a=smoothstep(1.,.99,m)*(.16+.9*smoothstep(1.-w,1.-w+.01,m));}
  if(a<.01)discard;float z=lin(gl_FragCoord.z),sd=lin(texture(uDepth,gl_FragCoord.xy/uRes.xy).r);if(sd<z-.35-z*.004)a*=.12;a*=vC.a;o=vec4(vC.rgb*a*1.6,a*.55);}`,BV=GLOBALS+`layout(location=0)in vec2 aP;layout(location=5)in vec4 i0;layout(location=6)in vec4 i1;layout(location=7)in vec4 i2;uniform sampler2D uDepth;out vec2 vT;out vec4 vC;flat out vec4 vK;flat out float vO;float lin(float z){float n=uRes.z,f=uRes.w;return 2.*n*f/(f+n-(z*2.-1.)*(f-n));}
void main(){vec4 c=uVP*vec4(i0.xyz,1.);if(c.w<.5){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 n=c.xy/c.w;float z=lin(c.z/c.w*.5+.5),sd=lin(texture(uDepth,clamp(n*.5+.5,0.,1.)).r);vO=sd<z-3.-z*.01?.35:1.;vec2 s=vec2(i0.w*uRes.y/uRes.x,i0.w);gl_Position=vec4(n+vec2(aP.x,aP.y+1.)*s,0.,1.);vT=aP;vC=i2;vK=i1;}`,BF=GLOBALS+`in vec2 vT;in vec4 vC;flat in vec4 vK;flat in float vO;out vec4 o;uniform sampler2D uAtlas;
void main(){vec2 p=vT;float sel=vK.z;vec3 c=vec3(.02,.025,.03);float a=0.;vec2 q=abs(p-vec2(0.,.14));float d=max(q.x-.62,q.y-.62);float body=1.-smoothstep(0.,.03,d);float edge=1.-smoothstep(.0,.05,abs(d+.03));float tip=step(abs(p.x),(p.y+1.)*.62)*step(p.y,-.46)*step(-1.,p.y);a=max(body*.86,tip*.9);c=mix(c,vC.rgb,max(edge,tip));c=mix(c,vC.rgb*.45,body*(1.-edge)*.55);
  vec2 u=(p-vec2(0.,.2))/1.02+.5;if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){float id=vK.x;vec2 cell=vec2(mod(id,8.),floor(id/8.));float t=texture(uAtlas,(cell+vec2(u.x,1.-u.y))/8.).r;c=mix(c,vec3(1.3),t);}
  if(p.y<-.32&&p.y>-.44&&abs(p.x)<.56){float f=(p.x+.56)/1.12;c=f<vK.y?mix(vec3(1.2,.2,.1),vec3(.35,1.2,.4),smoothstep(.2,.7,vK.y)):vec3(.02);a=1.;}
  if(sel>.5){float s=1.-smoothstep(.0,.05,abs(d-.02));c=mix(c,vec3(1.6),s);a=max(a,s);}if(vK.w>.0&&abs(p.x)<.56&&p.y>.84&&p.y<.92){c=vec3(1.2,.95,.3)*step((p.x+.56)/1.12,vK.w);a=max(a,.9);}
  a*=vO*vC.a;if(a<.01)discard;o=vec4(c*a*1.1,a);}`,Marks=class{constructor(R){let g=R.g,gl=R.gl;this.R=R,this.gp=g.prog("mark",GV,GF),this.bp=g.prog("bill",BV,BF);let N=14,v=[],ix=[];for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)v.push(i/N*2-1,j/N*2-1);for(let j=0;j<N;j++)for(let i=0;i<N;i++){let a=j*(N+1)+i;ix.push(a,a+1,a+N+1,a+1,a+N+2,a+N+1)}let mk=(vs,is)=>{let vao=gl.createVertexArray();gl.bindVertexArray(vao),g.buffer(new Float32Array(vs)),gl.enableVertexAttribArray(0),gl.vertexAttribPointer(0,2,gl.FLOAT,!1,0,0),g.buffer(new Uint16Array(is),"STATIC_DRAW","ELEMENT_ARRAY_BUFFER");let ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,ib),gl.bufferData(gl.ARRAY_BUFFER,48*1400,gl.DYNAMIC_DRAW);for(let i=0;i<3;i++)gl.enableVertexAttribArray(5+i),gl.vertexAttribPointer(5+i,4,gl.FLOAT,!1,48,i*16),gl.vertexAttribDivisor(5+i,1);return gl.bindVertexArray(null),{vao,n:is.length,ib,a:new Float32Array(12*1400),k:0}};this.G=mk(v,ix),this.B=mk([-1,-1,1,-1,1,1,-1,1],[0,1,2,0,2,3]),this.atlas=null,R.marks=this,R.overlay=()=>this.draw()}put(L,...f){L.k>=1400||(L.a.set(f,L.k*12),L.k++)}clear(){this.G.k=0,this.B.k=0}ring(x,z,r,c,a=1,w=.08,kind=0,dash=8){this.put(this.G,x,z,r,r,0,kind,w,dash,...c,a)}area(x,z,r,c,a=1){this.put(this.G,x,z,r,r,0,2,.03,0,...c,a)}line(x0,z0,x1,z1,c,a=1,w=.5){let dx=x1-x0,dz=z1-z0,L=Math.sqrt(dx*dx+dz*dz);L<.5||this.put(this.G,(x0+x1)/2,(z0+z1)/2,w,L/2,Math.atan2(dx,dz),3,0,L/3,...c,a)}arrow(x,z,yaw,s,c,a=1){this.put(this.G,x,z,s*.6,s,yaw,4,0,0,...c,a)}box(x,z,hw,hd,yaw,c,a=1){this.put(this.G,x,z,hw,hd,yaw,5,.05,0,...c,a)}bill(x,y,z,size,icon2,c,frac,a=1,sel=0,cd=0){this.put(this.B,x,y,z,size,icon2,frac,sel,cd,...c,a)}draw(){let R=this.R,gl=R.gl,g=R.g,T2=gl.TEXTURE_2D;if(!this.G.k&&!this.B.k)return;if(R.defer){R.late=1;return}gl.enable(gl.BLEND),gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA),gl.disable(gl.CULL_FACE),g.bind(R.hdrC);let go=(L,P2)=>{g.tex(P2,"uDepth",8,T2,R.hdr.depth),gl.bindVertexArray(L.vao),gl.bindBuffer(gl.ARRAY_BUFFER,L.ib),gl.bufferSubData(gl.ARRAY_BUFFER,0,L.a,0,L.k*12),gl.drawElementsInstanced(gl.TRIANGLES,L.n,gl.UNSIGNED_SHORT,0,L.k)};this.G.k&&R.T&&(g.use(this.gp),g.tex(this.gp,"uHgt",0,T2,R.T.ht),go(this.G,this.gp)),this.B.k&&(this.atlas||(this.atlas=makeAtlas(R)),this.atlas&&(g.use(this.bp),g.tex(this.bp,"uAtlas",1,T2,this.atlas),go(this.B,this.bp))),gl.disable(gl.BLEND),gl.bindVertexArray(null)}},ICONS=["line","assault","marks","support","elite","shock","heavy","jugg","rider","walker","tank","art","flyer","titan","hero","watch","gun","rockets","bunkergun","apex"],LIKE={vigil:"marks",tenant:"titan",apex1:"apex",apex2:"apex",apex3:"apex"},iconOf=role=>Math.max(0,ICONS.indexOf(LIKE[role]||role));function drawIcon(c,role,x,y,s,col="#fff"){role=LIKE[role]||role,c.save(),c.translate(x,y),c.scale(s/24,s/24),c.fillStyle=c.strokeStyle=col,c.lineWidth=2.4,c.lineCap=c.lineJoin="round";let P2=(...a)=>{c.beginPath(),c.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)c.lineTo(a[i],a[i+1])},F=(...a)=>{P2(...a),c.closePath(),c.fill()},L=(...a)=>{P2(...a),c.stroke()},O=(x2,y2,r)=>{c.beginPath(),c.arc(x2,y2,r,0,7),c.fill()};({line(){O(12,6,3.2),F(6.5,20,7.5,11,16.5,11,17.5,20)},assault(){L(5,19,18,5),L(6,5,19,19),L(4,15,9,20),L(15,20,20,15)},marks(){c.beginPath(),c.arc(12,12,6.5,0,7),c.stroke(),L(12,2,12,8),L(12,16,12,22),L(2,12,8,12),L(16,12,22,12)},support(){F(3,10,21,8,21,12,3,14),F(5,14,10,14,8,21,4,21),L(16,13,16,20)},elite(){F(12,2,20,5,20,12,12,22,4,12,4,5)},shock(){F(13,2,5,14,11,14,9,22,19,9,13,9)},heavy(){F(12,2,21,6,21,13,12,22,3,13,3,6),c.fillStyle="#000",c.globalCompositeOperation="destination-out",F(7,9,17,9,17,12,7,12)},jugg(){F(4,4,20,4,22,13,17,13,17,21,13,21,13,16,11,16,11,21,7,21,7,13,2,13)},rider(){F(3,13,9,9,15,10,18,4,21,8,18,14,18,21,15.5,21,14,15,8,15,7,21,4.5,21)},walker(){F(6,3,18,3,19,11,5,11),L(8,11,5,16,7,21),L(16,11,19,16,17,21)},tank(){F(3,13,21,13,19,20,5,20),F(7,8,14,8,15,12,6,12),L(14,9,22,7)},art(){L(6,16,20,4),O(8,17,4.5),L(8,18,3,21)},flyer(){F(12,3,14,10,22,14,14,14.5,15,20,12,18,9,20,10,14.5,2,14,10,10)},titan(){F(9,2,15,2,15,6,21,7,20,14,16,13,17,22,13,22,12,16,11,22,7,22,8,13,4,14,3,7,9,6)},hero(){F(3,7,8,12,12,4,16,12,21,7,19,19,5,19)},watch(){F(8,9,16,9,17,21,7,21),F(6,3,9,3,9,5,11,5,11,3,13,3,13,5,15,5,15,3,18,3,18,9,6,9)},gun(){F(5,14,19,14,21,21,3,21),O(12,12,4.5),L(12,11,21,6)},rockets(){for(let a of[5,11,17])F(a,16,a,7,a+1.5,3,a+3,7,a+3,16);L(3,20,21,20)},bunkergun(){F(2,20,5,9,19,9,22,20)},apex(){F(12,1,15,8,22,5,19,12,23,19,15,17,12,23,9,17,1,19,5,12,2,5,9,8)}}[role]||(()=>{}))(),c.restore()}function drawEmblem(c,id,x,y,r,col){let E=EMBLEM[id];if(!E)return!1;c.save(),c.fillStyle=col,c.beginPath();for(let p of E)p.forEach((v,i)=>c[i?"lineTo":"moveTo"](x+v[0]*r,y-v[1]*r)),c.closePath();return c.fill(),c.restore(),!0}function makeAtlas(R){if(typeof document>"u")return null;let gl=R.gl,c=document.createElement("canvas");c.width=c.height=1024;let x=c.getContext("2d");x.fillStyle="#000",x.fillRect(0,0,1024,1024);let t=document.createElement("canvas");t.width=t.height=128;let y=t.getContext("2d");ICONS.forEach((n,i)=>{y.clearRect(0,0,128,128),drawIcon(y,n,16,16,96),x.drawImage(t,i%8*128,(i>>3)*128)});let T=gl.createTexture();return gl.bindTexture(gl.TEXTURE_2D,T),gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,!1),gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,c),gl.generateMipmap(gl.TEXTURE_2D),gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR),gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR),T}var COLS=["line","marks","support","elite","rider","walker","titan","hero","abbey","totem"],SHEETS={ha:[0,1,2,3,7,11,13,19,94,97],hb:[6,9,10,16,29,60,61,72,73,77,79,96],hc:[5,14,15,22,23,24,33,37,44,45,46,53,56,71,78,80,83,92]},AT={};for(let s in SHEETS)SHEETS[s].forEach((no,i)=>{AT["h"+no]=[s,i,SHEETS[s].length]});var AS={tank:"walker",heavy:"walker",jugg:"walker",assault:"elite",shock:"elite",art:"support",flyer:"rider"},tribePic=(fid,what)=>{let q=AT[fid];if(!q)return null;let c=COLS.indexOf(COLS.includes(what)?what:AS[what]||"line");return{backgroundImage:`url(img/b_${q[0]}.webp)`,backgroundSize:`1000% ${q[2]}00%`,backgroundPosition:`${c/9*100}% ${q[1]/(q[2]-1)*100}%`}},ownPics=(BI2,OWN2,LENT2)=>{for(let f in LENT2)if(!BI2[f+"_core"]||BI2[f+"_core"][0]===f){let q=OWN2[LENT2[f]].find(b=>b.tier===8);q&&(BI2[f+"_core"]=BI2[q.id])}for(let f in AT)if(AT[f][0]!=="ha")for(let k of["abbey","totem"])BI2[f+"_"+k]=[AT[f][0],AT[f][1]*10+COLS.indexOf(k),10,AT[f][2]]};var h=(t,a,...kids)=>{let[tag,...cl]=t.split("."),e=document.createElement(tag||"div");if(cl.length&&(e.className=cl.join(" ")),a)for(let k in a){let v=a[k];if(!(v==null||v===!1))if(k.startsWith("on"))e.addEventListener(k.slice(2),v);else if(k==="style")if(typeof v=="string")e.setAttribute("style",v);else for(let s in v)s.startsWith("--")?e.style.setProperty(s,v[s]):e.style[s]=v[s];else k==="text"?e.textContent=v:k in e&&typeof v!="string"?e[k]=v:e.setAttribute(k,v===!0?"":v)}return add(e,kids),e},add=(e,k)=>{for(let c of k)c==null||c===!1||(Array.isArray(c)?add(e,c):e.append(c))},fill=(e,...k)=>(e.textContent="",add(e,k),e),P={pause:"M7 5h4v14H7zM14 5h4v14h-4z",play:"M7 4l13 8-13 8z",full:"M4 4h6v2.5H6.5V10H4zM14 4h6v6h-2.5V6.5H14zM4 14h2.5v3.5H10V20H4zM17.5 14H20v6h-6v-2.5h3.5z",cam:"M3 7h12v10H3zM16 11l5-3.5v9L16 13z",menu:"M4 6h16v2.4H4zM4 11h16v2.4H4zM4 16h16v2.4H4z",x:"M6 4.6l6 6 6-6L19.4 6l-6 6 6 6-1.4 1.4-6-6-6 6L4.600 18l6-6-6-6z",sound:"M4 9h4l5-4v14l-5-4H4zM16 8.500a5 5 0 010 7l-1.200-1.200a3.300 3.300 0 000-4.600z",help:"M11 16.500h2.500V19H11zM8 9a4.200 4.200 0 118.300 1c-.5 1.800-2.900 2.300-3 5h-2.200c0-3.700 2.800-3.700 2.900-5.800A2 2 0 0010.300 9z",eye:"M12 6c5 0 8.500 4 10 6-1.500 2-5 6-10 6S3.500 14 2 12c1.500-2 5-6 10-6zm0 2.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7z",left:"M15 4l-8 8 8 8 1.800-1.800L10.600 12l6.200-6.200z",dice:"M4 4h16v16H4zM8 6.500a1.600 1.600 0 100 3.200 1.600 1.600 0 000-3.200zM16 14.300a1.600 1.600 0 100 3.200 1.600 1.600 0 000-3.200zM12 10.400a1.600 1.600 0 100 3.200 1.600 1.600 0 000-3.200z",plus:"M10.800 4h2.400v6.800H20v2.400h-6.800V20h-2.400v-6.800H4v-2.400h6.800z",trash:"M5 6h4l1-2h4l1 2h4v2.300H5zM6.500 10h11l-1 10h-9z",swap:"M7 4l-4 4 4 4V9h8V7H7zM17 12l4 4-4 4v-3H9v-2h8z"},icon=n=>{let s=document.createElementNS("http://www.w3.org/2000/svg","svg");s.setAttribute("viewBox","0 0 24 24"),s.setAttribute("aria-hidden","true");let p=document.createElementNS(s.namespaceURI,"path");return p.setAttribute("d",P[n]),p.setAttribute("fill","currentColor"),p.setAttribute("fill-rule","evenodd"),s.append(p),s},lum=c=>{let n=parseInt(c.slice(1),16),f=v=>(v/=255,v<=.04?v/12.92:((v+.055)/1.055)**2.4);return .2126*f(n>>16)+.7152*f(n>>8&255)+.0722*f(n&255)},mixc=(a,b,t)=>"#"+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,"0")).join(""),hostColours=id=>{let p=FBY[id].pal,bg=cssOf(p,"CLOTH"),fg=cssOf(p,"TRIM"),g=0;for(;lum(bg)>.16&&g++<12;)bg=mixc(bg,"#000000",.14);for(g=0;(lum(fg)+.05)/(lum(bg)+.05)<6.5&&g++<14;)fg=mixc(fg,"#ffffff",.16);return{bg,fg}},accent=id=>{let c=hostColours(id);return{"--acc":c.fg,"--accT":lum(c.fg)>.3?"#121212":"#ffffff","--flag":c.bg,"--flagT":c.fg}};function emblemEl(id,px,col,cls=""){let c=h("canvas"+(cls?"."+cls:""),{"aria-hidden":"true"}),d=Math.min(3,window.devicePixelRatio||1);c.width=c.height=Math.round(px*d);let x=c.getContext("2d");return drawEmblem(x,FBY[id].emblem,c.width/2,c.height/2,c.width*.47,col||hostColours(id).fg),c}function shieldEl(id,px,cls="em"){let C=hostColours(id),c=h("canvas."+cls,{"aria-hidden":"true"}),d=Math.min(3,window.devicePixelRatio||1),s=c.width=c.height=Math.round(px*d),x=c.getContext("2d");return x.fillStyle=C.bg,x.beginPath(),x.moveTo(s*.08,0),x.lineTo(s*.92,0),x.lineTo(s*.92,s),x.lineTo(s*.5,s*.84),x.lineTo(s*.08,s),x.fill(),drawEmblem(x,FBY[id].emblem,s*.5,s*.42,s*.3,C.fg),c}function roleEl(role,px,col="#ece7dc",cls="k"){let c=h("canvas."+cls,{"aria-hidden":"true"}),d=Math.min(3,window.devicePixelRatio||1);return c.width=c.height=Math.round(px*d),drawIcon(c.getContext("2d"),role,0,0,c.width,col),c}var HEARTHS=[...BUILT].sort((a,b)=>a-b),HROWS=Math.max(2,Math.ceil(HEARTHS.length/5)),FIRSTS={},firstOf=m=>FIRSTS[m.world]??(FIRSTS[m.world]=MAPS.findIndex(q=>q.world===m.world)),planOf=null;import("./cities.js").then(q=>{planOf=q.planSvg},()=>{});var planetPic=null,onPlanetPic=f=>{planetPic=f},mapPic=(m,cls="pic")=>m.hearth?h("div."+cls,{style:{backgroundImage:"url(img/hearths.webp)",backgroundSize:`500% ${HROWS}00%`,backgroundPosition:`${HEARTHS.indexOf(m.no)%5*25}% ${(HEARTHS.indexOf(m.no)/5|0)/(HROWS-1)*100}%`}}):m.planet?planetPic?planetPic(m,cls):h("div."+cls):m.i<0?h("div."+cls+".cityp",{style:{backgroundImage:planOf?`url("data:image/svg+xml,${encodeURIComponent(planOf(m.no,640))}")`:"none",backgroundPosition:"50% 50%",backgroundSize:"cover"}}):h("div."+cls,{style:{backgroundImage:`url(img/w_${m.world}.webp)`,backgroundPosition:`${(m.i-firstOf(m))%5*25}% ${((m.i-firstOf(m))/5|0)*33.333}%`}}),portrait=(fid,role,cls="por")=>{if(role.startsWith("apex")){let n=apexCell(fid,role);return h("div."+cls,{style:{backgroundImage:"url(img/apex.webp)",backgroundSize:"1200% 1000%",backgroundPosition:`${n%12/11*100}% ${(n/12|0)/9*100}%`}})}if(role==="vigil")return h("div."+cls,{style:{backgroundImage:"url(img/x_vigil.webp)",backgroundSize:"100% 100%"}});let tp=tribePic(fid,role);if(tp)return h("div."+cls,{style:tp});let i=ROLES.indexOf(role);return h("div."+cls,{style:{backgroundImage:`url(img/u_${fid}.webp)`,backgroundPosition:`${i%5*25}% ${(i/5|0)*50}%`}})},BI=Object.fromEntries([...BUILD,...MEGA].map((b,i)=>[b.id,["all",i,6,3]]));for(let f in OWN)OWN[f].forEach((b,i)=>BI[b.id]=[f,i,6,5]);for(let f in LENT)for(let b of OWN[f])BI[b.id]=BI[LENT[f]+b.id.slice(f.length)]||BI[b.id];ownPics(BI,OWN,LENT);for(let f in WORKS)WORKS[f].forEach((b,i)=>BI[b.id]=["bast",i,5,5]);var buildPic=(id,cls="por.bp")=>{let[f,i,c,r]=BI[id];return h("div."+cls,{style:{backgroundImage:`url(img/${f==="bast"?f:"b_"+f}.webp)`,backgroundSize:`${c}00% ${r}00%`,backgroundPosition:`${i%c/(c-1)*100}% ${(i/c|0)/(r-1)*100}%`}})};function unitCard(t,o={}){return h("button.uc"+(t.apex?".great":"")+(o.on?".on":"")+(o.poor?".poor":""),{onclick:o.go,disabled:o.off,"aria-label":t.name+(o.cost?", "+t.cost+" supply":""),onmouseenter:o.tip&&(e=>o.tip(t,e.currentTarget)),onmouseleave:o.tip&&(()=>o.tip(null)),onfocus:o.tip&&(e=>o.tip(t,e.currentTarget)),onblur:o.tip&&(()=>o.tip(null))},portrait(t.f,t.role),roleEl(t.role,18),o.cost>0&&h("span.c.num",{text:n0(t.cost)}),o.note&&h("span",{style:{position:"absolute",left:"4px",right:"4px",top:"34%",padding:"3px 2px",background:"rgba(10,12,16,.82)",fontSize:"11px",lineHeight:"1.25",textAlign:"center"},text:o.note}),h("span.t",{text:t.name}))}function unitTip(t){let w=t.w&&t.w[0];return[h("b",{text:t.name}),h("div.dim",{text:ROLE_NAME[t.role]+(t.n>1?`, ${t.n} in a squad`:"")}),h("div.dim.num",{text:`Costs ${n0(t.cost)}`}),t.line&&h("div",{text:t.line}),h("div",{text:w?`Fires up to ${Math.round(w.range)} m`:"Fights hand to hand"}),...t.apex?[t.pas,...t.pow].map(p=>p&&h("div",null,h("b",{text:p.name+". "}),p.tip)):[t.ab&&h("div",{text:`${t.ab.name}: ${lc(abilityText(t.ab.k))}.`})]]}var lc=s=>s[0].toLowerCase()+s.slice(1),n0=x=>Math.round(x).toLocaleString("en-US"),clock=s=>(s=Math.floor(s),(s/60|0)+":"+String(s%60).padStart(2,"0")),store={get(k,d){try{let v=localStorage.getItem("lastbanner."+k);return v===null?d:JSON.parse(v)}catch{return d}},set(k,v){try{return localStorage.setItem("lastbanner."+k,JSON.stringify(v)),!0}catch{return!1}}};export{GLOBALS,NOISE,DETAIL_H,SURFS,SURF_H,DETAIL_N,LIGHT,SKY_FS,UNIT_VS,DEPTH_FS,DEPTHC_FS,UNIT_FS,TERRAIN_VS,OUTER_VS,NOISE_BAKE,TERRAIN_FS,WATER_VS,WATER_FS,GRASS_VS,GRASS_FS,PART_VS,PART_FS,SHAFT_VS,SHAFT_FS,BEAM_VS,BEAM_FS,STAMP_VS,STAMP_FS,NORMAL_FS,SMOKE_FS,SSAO_FS,AOBLUR_FS,BRIGHT_FS,DOWN_FS,UP_FS,RAYS_FS,FINAL_FS,TAA_FS,FXAA_FS,COPY_FS,LEAF_FS,ROCK_FS,Marks,iconOf,h,fill,icon,hostColours,accent,emblemEl,shieldEl,roleEl,onPlanetPic,mapPic,portrait,buildPic,unitCard,unitTip,n0,clock,store};
