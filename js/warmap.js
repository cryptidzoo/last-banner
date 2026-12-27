// The star map of the campaign: ten worlds in the light of one sun, and who holds what on each of them.
// Surfaces, clouds and the sky are painted once into textures (a sharper set for the world in focus), so a
// frame is one cheap full-screen pass, thin ribbons for the lanes, and a small bloom.
import { FSVS } from './gl.js';
import { RING, LANES } from './conquest.js';
const { min, max, sin, cos, exp, log, hypot, PI, abs, round, floor } = Math, lerp = (a, b, t) => a + (b - a) * t, sat = v => v < 0 ? 0 : v > 1 ? 1 : v, ss = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const NW = 10, TH = 1.75, LO = 640, FLY = 1.15;
export const SITE = RING.map(([x, y]) => [x, y, Math.sqrt(1 - x * x - y * y)]);
const SIZE = [1.06, .98, 1.04, .97, .96, .93, 1.03, 1, 1.05, .74];
const DEPTH = [.05, -.06, .02, -.1, .07, -.04, .08, -.08, .03, -.02];
const SUNZ = [.44, .42, .42, .30, .42, .42, .32, .20, .28, .36]; // how far the sun stands in front of each world
const SPIN = [.0042, .003, .0075, .0035, .0022, .0026, .003, .0028, .0034, 0];
const f3 = v => 'vec3(' + v.map(x => x.toFixed(4)).join(',') + ')', v3s = L => `vec3[${L.length}](${L.map(f3).join(',')})`, f1s = L => `float[${L.length}](${L.map(x => x.toFixed(4)).join(',')})`;
// air: colour and strength; cloud colour; two glowing colours; does the glow show by day
const ATM = [[.30, .58, 1], [1, .42, .20], [.50, .78, 1], [1, .30, .12], [.42, .62, .46], [1, .55, .66], [.60, .56, .52], [.20, .80, .86], [1, .56, .22], [.5, .5, .6]], ATS = [1, .62, .95, .72, .8, 1, .85, .95, .95, 0], HAZE = [.32, .34, .26, .34, .62, .5, .40, .4, .5, 0];
const CLD = [[1, 1, 1], [.80, .40, .22], [.95, .98, 1], [.17, .145, .135], [.56, .62, .54], [1, .82, .83], [.36, .33, .30], [.36, .50, .56], [1, .72, .42], [0, 0, 0]];
const EM1 = [[1, .72, .36], [1, .62, .28], [.62, .85, 1], [1, .15, .012], [.45, 1, .52], [1, .72, .58], [1, .56, .18], [.04, .95, .85], [1, .70, .30], [.7, .85, 1]], EM2 = [[1, .85, .6], [1, .8, .5], [1, .8, .5], [1, .55, .10], [.8, 1, .5], [1, .9, .8], [.75, .9, 1], [.72, .22, 1], [1, .85, .5], [1, .8, .5]], EMD = [0, 0, 0, 1, .1, 0, .04, .5, 0, 0], EMI = [1.6, 1.4, 1.3, 1.75, 1.1, 1.2, 2.0, 1.5, 1.5, 1.3];

// ---------------- noise used only while painting ----------------
const NZ = `
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 H(ivec3 i){return vec3(pcg(uvec3(i+ivec3(40000))))*(1./4294967295.);}
float G(ivec3 i,vec3 f,ivec3 o){return dot(H(i+o)*2.-1.,f-vec3(o));}
float ns(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
 return 1.35*mix(mix(mix(G(i,f,ivec3(0,0,0)),G(i,f,ivec3(1,0,0)),u.x),mix(G(i,f,ivec3(0,1,0)),G(i,f,ivec3(1,1,0)),u.x),u.y),mix(mix(G(i,f,ivec3(0,0,1)),G(i,f,ivec3(1,0,1)),u.x),mix(G(i,f,ivec3(0,1,1)),G(i,f,ivec3(1,1,1)),u.x),u.y),u.z);}
const mat3 RT=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fb(vec3 p,int o){float s=0.,a=.5;for(int i=0;i<o;i++){s+=a*ns(p);p=RT*p*2.03+7.1;a*=.5;}return s;}
float rg(vec3 p,int o){float s=0.,a=.5,w=1.;for(int i=0;i<o;i++){float n=1.-abs(ns(p))*1.7;n*=n;s+=a*n*w;w=clamp(n*1.4,0.,1.);p=RT*p*2.07+3.7;a*=.5;}return s;}
vec3 wp(vec3 p,float f,float a){return p+a*vec3(fb(p*f+3.1,4),fb(p*f+17.7,4),fb(p*f+31.3,4));}
vec4 vo(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p);float a=9.,b=9.;vec2 id=vec2(0.);for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec3 o=ivec3(x,y,z);vec3 h=H(i+o),d=vec3(o)+h-f;float q=dot(d,d);if(q<a){b=a;a=q;id=h.xy;}else if(q<b)b=q;}return vec4(sqrt(a),sqrt(b),fract(id*7.31));}
float sm(float a,float b,float x){return smoothstep(a,b,x);}
float cr(vec3 p,float f,float den,float seed,out float ray){f*=.72;vec3 q=p*f+seed;ivec3 i=ivec3(floor(q));float h=0.;ray=0.;for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec3 o=ivec3(x,y,z);vec3 k=H(i+o),k2=H(i+o+ivec3(911));vec3 c=vec3(i+o)+k-seed;float lc=length(c);if(k2.x>den*1.3||abs(lc-f)>.36)continue;c*=f/lc;float R=mix(.08,.30,k2.y*sqrt(k2.y)),d=length(p*f-c)/R;if(d>2.2)continue;float fade=sm(2.2,1.5,d),e=d<1.?-1.+d*d*d*1.35+.3*exp(-d*d*28.)*step(.17,R):.35*exp(-(d-1.)*4.5)*fade;h+=e*R;if(k2.z>.80){float an=ns(normalize(p*f-c)*5.3+k*9.);ray+=(sm(.0,.40,an)*exp(-(d-.9)*.7)*step(.8,d)+.5*sm(1.15,.6,d))*fade;}}return h/f;}
float city(vec3 p,float d){float c=sm(d,d+.34,fb(p*3.6+51.,4)+.20*ns(p*11.+5.));if(c<=0.)return 0.;vec4 v=vo(p*15.),w=vo(wp(p,14.,.012)*62.),x=vo(p*150.);float hub=exp(-v.x*v.x*13.)*step(.30,v.z),pt=sm(.34,.06,w.x)*w.w*w.w*step(.30,w.z),fi=sm(.42,.10,x.x)*step(.45,x.z)*x.w,rd=sm(.045,.0,v.y-v.x)*.30;return c*(hub*(.45+1.5*fi+.5*pt)+pt*.75+fi*.42*c+rd*(.5+fi));}
`;
// each world: gives colour a, height h, shine s, hue and strength of its own light eh/e
const SURF = [
`vec3 q=wp(p,1.9,.34);float c=fb(q*1.42+vec3(4.2,1.7,8.3),9)+.045,m=rg(q*3.1+2.,7),lm=sm(.0,.012,c),up=sm(.03,.24,c);h=max(c,0.)*.55+m*up*.16;float mo=fb(p*2.7+9.,5)+.05;
 float ds=c+.012*ns(p*30.);vec3 deep=mix(vec3(.006,.030,.085),vec3(.010,.060,.125),sm(-.5,-.05,ds)),sea=mix(deep,vec3(.045,.23,.27),sm(-.085,.0,ds));
 vec4 v=vo(wp(p,9.,.02)*34.);vec3 field=mix(vec3(.115,.185,.040),vec3(.25,.235,.075),v.z);field=mix(field,vec3(.070,.135,.030),step(.62,v.w));field*=mix(.7,1.,sm(.0,.09,v.y-v.x));
 vec3 wood=mix(vec3(.022,.062,.020),vec3(.040,.085,.026),ns(p*46.)*.5+.5),land=mix(field,wood,sm(-.02,.13,mo+.12*ns(p*13.)));land=mix(land,vec3(.21,.185,.11),sm(.13,.3,-mo));land=mix(land,vec3(.17,.145,.105)*(.7+.6*m),sm(.17,.34,c*.8+m*.22));float snow=sm(.30,.40,c*.62+m*.28)+sm(.86,.93,abs(p.y)+.12*fb(p*5.,4));land=mix(land,vec3(.80,.86,.93),clamp(snow,0.,1.));land=mix(vec3(.42,.36,.22),land,sm(.0,.016,c));
 float rv=abs(fb(q*2.7+5.3,6)),ri=sm(.013,.004,rv)*lm*sm(.26,.12,c);land=mix(land,vec3(.02,.09,.14),ri);a=mix(sea,land,lm);float ice=sm(.90,.95,abs(p.y)+.1*fb(p*7.,4));a=mix(a,vec3(.78,.86,.93),ice*(1.-lm));s=max((1.-lm)*(1.-ice),ri);e=city(p,.06)*lm*(1.-ri)*sm(.36,.2,c);eh=.2;`,
`vec3 q=wp(p,1.6,.42);float c=fb(q*1.7+2.4,8),st=ns(vec3(c*26.+3.,p.y*3.,1.));vec3 w=wp(p,2.4,.30);float g=abs(fb(w*1.9+vec3(1.3,7.,3.),7)),can=sm(.075,.008,g)*sm(-.22,.12,fb(p*1.9+21.,4)+.06),big=sm(.12,.02,abs(p.y*.92+.10+p.x*.22+.55*fb(vec3(p.x*2.1,p.y*5.2,p.z*2.1)+4.,6)))*sm(.92,.45,abs(p.x-.08));can=max(can,big);
 float dun=sin(dot(p,vec3(30.,74.,12.))+9.*fb(p*4.5,4))*.5+.5,df=sm(.02,.2,fb(p*2.3+13.,5));h=c*.30-can*.115+rg(q*3.,6)*.09*sm(0.,.3,c)+dun*df*.007+st*.006*can;
 a=mix(vec3(.33,.085,.028),vec3(.43,.145,.050),sm(-.2,.25,fb(p*3.1+7.,6)));a=mix(a,vec3(.165,.042,.026),sm(.04,.26,c+.1*ns(p*9.)));a=mix(a,vec3(.58,.265,.105),df*(.30+.4*dun));a=mix(a,mix(vec3(.085,.020,.014),vec3(.46,.17,.075),st*.5+.5),can*.85);float r1;float k=cr(p,3.6,.5,3.,r1);h+=k*.5;a*=1.+clamp(k*2.6,-.25,.35);
 float oa=sm(.46,.53,vo(p*7.+3.).z)*sm(.10,.03,vo(p*7.+3.).x)*step(.2,1.-can);a=mix(a,vec3(.03,.16,.10),oa);a=mix(a,vec3(.86,.76,.70),sm(.93,.975,abs(p.y)+.07*fb(p*6.,4)));s=oa*.6;e=city(p,.17)*.8*(1.-big)+oa*.5;eh=.1;`,
`vec3 q=wp(p,1.9,.36);float c=fb(q*1.7+6.6,8)+.03,m=rg(q*2.9+1.,8),ld=sm(-.02,.02,c);vec4 v=vo(wp(p,4.,.10)*6.5),v2=vo(wp(p,7.,.04)*21.);float ck=max(sm(.050,.004,v.y-v.x),.55*sm(.07,.01,v2.y-v2.x));
 vec3 sea=mix(vec3(.18,.36,.48),vec3(.42,.58,.67),sm(-.25,.2,ns(vec3(v.zw*9.,2.))+.4*fb(p*9.,4)));sea=mix(sea,vec3(.012,.085,.16),ck);float open=sm(.02,.16,fb(p*2.2+33.,6)-.05);sea=mix(sea,vec3(.008,.042,.085),open);
 vec3 snow=mix(vec3(.46,.56,.68),vec3(.70,.76,.83),sm(.1,.6,m));snow=mix(snow,vec3(.13,.16,.20),sm(.50,.74,m)*sm(.02,.18,c)*.8);float gl=sin(c*70.+9.*fb(p*5.,4))*.5+.5;snow=mix(snow,vec3(.36,.62,.80),gl*.28*sm(.3,.0,m));
 float belt=sm(.40,.16,abs(abs(p.y+.12*fb(p*2.5,4))-.30)),pn=belt*sm(-.10,.08,fb(p*4.6+11.,6)+.05)*ld*sm(.72,.45,m);vec3 pine=mix(vec3(.010,.026,.024),vec3(.050,.085,.075),sm(-.1,.6,ns(p*62.)));snow=mix(snow,pine,pn*.93);a=mix(sea,snow,ld);h=ld*(.05+max(c,0.)*.3+m*.17)-ck*.012*(1.-ld)-pn*.004+pn*.006*ns(p*70.);s=(1.-ld)*mix(.35,1.,open);e=city(p,.17)*ld*.7;eh=.8;`,
`vec3 q=wp(p,2.1,.38);float c=fb(q*1.6+9.4,8),m=rg(q*3.3+5.,7);vec4 v=vo(wp(p,3.,.24)*3.4),v2=vo(wp(p,6.,.10)*10.),v3=vo(wp(p,12.,.05)*29.);float lo=sm(.22,-.18,c),ac=sm(-.10,.22,fb(p*2.1+40.,5)+.03),k1=sm(.050,.0,v.y-v.x)*sm(.0,.25,ac+.02),k2=sm(.055,.0,v2.y-v2.x)*sm(.25,.8,lo*.6+ac*.6),k3=sm(.08,.0,v3.y-v3.x)*sm(.75,1.3,lo+ac*.7);
 float sea=sm(-.155,-.215,c),crust=sm(.03,.14,fb(p*11.+4.,5)+.05);h=c*.22+m*.13-k1*.03-k2*.012-sea*.0;a=mix(vec3(.030,.026,.026),vec3(.085,.074,.068),sm(.25,.75,m)*sm(-.1,.25,c)+.35*sm(.0,.3,fb(p*6.+2.,5)));a=mix(a,vec3(.16,.145,.135),sm(.14,.34,c+.1*ns(p*14.))*.7);
 float pul=.12+.95*ac;e=(k1*k1*1.1+pow(k1,8.)*1.0)*pul+(k2*k2*.8)*pul+k3*.38+sea*mix(.95,.10,crust);e*=1.-.55*sm(.2,.4,c);eh=clamp(pow(k1,5.)*.55*ac+pow(k2,8.)*.25+sea*(1.-crust)*.42,0.,1.);a=mix(a,vec3(.02),clamp(k1+sea,0.,1.)*.7);float vr;float cc=cr(p,2.6,.28,11.,vr);h+=max(cc,-.03)*.7;s=.12;`,
`vec3 q=wp(p,2.2,.40);float c=fb(q*1.9+14.2,9)+.035,po=fb(wp(p,6.,.10)*8.5+3.,6),w=max(sm(.0,-.03,c),sm(.115,.15,po)*sm(.22,.06,c));float rv=sm(.022,.006,abs(fb(q*2.9+8.,6)));w=max(w,rv);h=(1.-w)*(max(c,0.)*.24+.030+.065*rg(p*6.,6))+ (1.-w)*.007*ns(p*80.);
 float ca=ns(p*58.)*.6+ns(p*117.)*.4;vec3 fo=mix(vec3(.010,.021,.012),vec3(.036,.054,.024),ca*.5+.5);fo=mix(fo,vec3(.075,.056,.028),sm(.05,.24,fb(p*4.+30.,5)));fo=mix(fo,vec3(.17,.17,.12),sm(.24,.4,c)*.7);a=mix(fo,vec3(.008,.012,.011),w);a=mix(a,vec3(.055,.075,.030),sm(.35,.6,w)*sm(.95,.6,w)*.8);s=w;
 vec4 v=vo(p*30.);e=sm(.16,.02,v.x)*step(.80,v.z)*sm(.0,.2,fb(p*3.+5.,4)+.05)*1.6;eh=.2;`,
`vec3 q=wp(p,1.5,.36);float c=fb(q*1.5+7.7,8)+.02,m=rg(q*3.+4.,7);vec4 v=vo(wp(p,5.,.05)*13.),v2=vo(wp(p,9.,.02)*44.);float pan=sm(.10,-.03,c),rd=sm(.075,.0,v.y-v.x),r2=sm(.09,.0,v2.y-v2.x),mere=sm(-.17,-.20,c);
 vec3 sa=mix(vec3(.64,.565,.545),vec3(.76,.69,.67),v.z);sa=mix(sa,vec3(.86,.80,.78),rd*.8);sa*=1.-.10*r2;sa=mix(sa,vec3(.68,.36,.38),sm(-.05,-.17,c)*.65);vec3 ro=mix(vec3(.36,.25,.21),vec3(.62,.48,.42),m);ro=mix(ro,vec3(.80,.70,.65),sm(.0,.3,ns(vec3(c*30.,1.,2.)))*.5);a=mix(ro,sa,pan);a=mix(a,mix(vec3(.42,.12,.17),vec3(.16,.09,.16),sm(-.2,-.34,c)),mere);h=(1.-pan)*(max(c,0.)*.3+m*.13)+rd*.008*pan+r2*.002*pan;s=max(mere,.22*pan*(1.-rd));e=city(p,.18)*(1.-mere)*.8;eh=.4;`,
`vec3 q=wp(p,1.8,.30);float c=fb(q*1.7+19.,8)+.02,m=rg(q*3.6,6);vec3 t=wp(p,3.,.03);vec4 v=vo(t*9.),v2=vo(t*30.);vec3 gg=abs(fract(t*21.)-.5),g2=abs(fract(t*63.)-.5);float dst=sm(-.06,.10,fb(p*2.8+8.,5)+.04),grid=max(sm(.45,.49,gg.x),sm(.45,.49,gg.y))*dst,gr2=max(sm(.40,.47,g2.x),sm(.40,.47,g2.y))*dst;
 float lake=sm(-.15,-.17,c);float sc=0.;for(int i=0;i<7;i++){vec3 n=normalize(H(ivec3(i,7,3))-.5);float d=abs(dot(p,n)-.10*fb(p*3.+float(i),3)+.0);sc=max(sc,sm(.016,.004,d)*sm(-.05,.12,fb(p*2.+float(i)*5.,3)));}
 float r1;float pit=cr(p,3.1,.30,5.,r1);float ter=sin(pit*330.)*.5+.5;h=c*.16+m*.07*(1.-dst)+pit*.9+dst*(.012*step(.5,v2.z)*(1.-gr2))-sc*.022;
 a=mix(vec3(.052,.053,.056),vec3(.120,.120,.122),sm(-.2,.25,fb(p*5.+3.,6)));a=mix(a,vec3(.135,.062,.034),sm(.02,.22,fb(p*3.7+60.,5))*.7);a=mix(a,mix(vec3(.055,.057,.062),vec3(.185,.185,.19),v2.z),dst*.75);a*=1.-.35*grid;a*=1.-.18*gr2;a*=1.+clamp(pit*6.,-.45,.25)*(.8+.2*ter);a=mix(a,vec3(.035,.030,.028),sc*.85);a=mix(a,vec3(.020,.028,.028),lake);s=lake*.9;
 e=(1.-lake)*(city(p,-.10)*1.05+grid*.42*sm(-.1,.3,ns(p*30.))+dst*step(.72,v2.w)*sm(.25,.05,v2.x)*1.3);eh=step(.86,v2.w)*.9+.1*v.z;`,
`vec3 q=wp(p,2.,.40);float c=fb(q*1.7+26.,8)+.05,m=rg(q*3.2+8.,6),wa=sm(.0,-.03,c);float ca=ns(p*52.)*.6+ns(p*110.)*.4;a=mix(vec3(.010,.030,.034),vec3(.030,.088,.076),ca*.5+.5);a=mix(a,vec3(.070,.055,.115),sm(.05,.22,fb(p*3.3+12.,5))*.7);a=mix(a,vec3(.13,.13,.18),sm(.26,.42,c*.7+m*.2));a=mix(a,vec3(.008,.030,.058),wa);h=(1.-wa)*(.03+max(c,0.)*.26+m*.08*sm(.05,.3,c)+.006*ca);s=wa;
 float r1=abs(fb(q*2.6+4.4,7)),rv=sm(.030,.002,r1),gl=sm(.13,.0,r1);vec4 v=vo(wp(p,8.,.05)*24.),v2=vo(p*70.);float spore=sm(.26,.02,v.x)*step(.55,v.z),pin=sm(.32,.05,v2.x)*step(.72,v2.z),pa=sm(-.02,.26,fb(p*3.1+77.,5)+.02),sh=sm(-.055,-.002,c)*wa;e=(1.-wa)*(rv*1.15+gl*.13+spore*pa*.85+pin*pa*.6+pa*pa*.13*(.5+ca))+sh*.75;eh=sm(-.03,.13,fb(p*2.2+90.,4))*(1.-.7*sh);`,
`vec3 q=wp(p,1.7,.34);float c=fb(q*1.45+37.,8)+.09,m=rg(q*2.8+3.,7),wa=sm(.0,-.012,c);vec4 v=vo(wp(p,7.,.03)*27.);float wind=ns(vec3(p.x*9.,p.y*40.,p.z*9.)+5.*wp(p,2.,.5));a=mix(vec3(.40,.205,.040),vec3(.62,.355,.085),sm(-.25,.3,fb(p*3.4+5.,6)+.2*wind));a=mix(a,mix(vec3(.46,.235,.045),vec3(.70,.44,.13),v.z)*(.72+.28*sm(.0,.08,v.y-v.x)),sm(.0,.14,fb(p*3.1+44.,4))*.8);a=mix(a,vec3(.125,.115,.034),sm(.05,.19,fb(p*4.4+15.,6))*.9);a=mix(a,vec3(.33,.20,.10)*(.6+.8*m),sm(.20,.36,c*.75+m*.2));
 float rv=sm(.012,.004,abs(fb(q*2.4+6.,6)))*(1.-wa);a=mix(vec3(.50,.36,.17),a,sm(.0,.018,c));a=mix(a,mix(vec3(.022,.060,.075),vec3(.09,.15,.13),sm(-.10,.0,c)),max(wa,rv));h=(1.-wa)*(.02+max(c,0.)*.26+m*.10*sm(.05,.3,c)+.004*wind);s=max(wa,rv);e=city(p,.10)*(1.-wa)*.95;eh=.2;`,
`float r1,r2,r3,r4,r5,r0;vec3 q=wp(p,1.6,.20);float ma=sm(.02,.17,fb(q*1.3+vec3(5.,2.,8.),6)+.02),mq=1.-.65*ma;float k=cr(p,1.6,.75,2.,r1)*.75+(cr(p,2.7,.78,7.,r2)+cr(p,4.4,.78,61.,r3)+cr(p,7.3,.78,13.,r4)+cr(p,12.,.78,43.,r5))*mq+(cr(p,20.,.78,23.,r0)+cr(p,33.,.78,37.,r0)+cr(p,55.,.78,71.,r0))*mix(.95,.55,ma);h=k*.60+fb(p*5.,7)*.045*(1.-.7*ma)+rg(q*2.6,5)*.035*(1.-ma);
 float rl=sm(.010,.003,abs(fb(q*1.9+15.,5)))*ma;h-=rl*.012;a=mix(vec3(.300,.292,.290),vec3(.115,.113,.122),ma);a*=1.+.5*fb(p*14.,5);a+=clamp(r1*.9+r2*.7+r3*.5+r4*.4,0.,1.)*vec3(.30,.30,.31);a*=1.+clamp(k*2.2,-.3,.3);a=mix(a,vec3(.22,.17,.14),sm(.1,.3,fb(p*2.2+70.,4))*.4);s=0.;e=city(p,.24)*1.1;eh=.1;`];
const HB = [.20, .22, .22, .24, .22, .20, .24, .22, .20, .30]; // relief
const PAINT = `in vec2 uv;layout(location=0)out vec4 oA;layout(location=1)out vec4 oB;` + NZ + `
void main(){vec2 d=uv*2.-1.;float l=max(length(d),1e-6),t=l*${TH};vec3 p=vec3(d/l*sin(t),cos(t)),a=vec3(0.);float h=0.,s=0.,e=0.,eh=0.;
{#SURF}
oA=vec4(sqrt(clamp(a,0.,1.)),clamp(s,0.,1.));oB=vec4(h*.5+.5,eh,clamp(e*.5,0.,1.),1.);}`;
// a steady frame on the face of the globe, the same while painting and while drawing
const BASIS = `void bas(vec3 n,out vec3 a,out vec3 b){float k=-1./(1.+max(n.z,-.98)),q=n.x*n.y*k;a=vec3(1.+n.x*n.x*k,q,-n.x);b=vec3(q,1.+n.y*n.y*k,-n.y);}`;
const RELIEF = `in vec2 uv;out vec4 o;uniform sampler2D uH;uniform vec2 uK;` + BASIS + `
vec3 P(vec2 q){vec2 d=q*2.-1.;float l=max(length(d),1e-6),t=l*${TH};return vec3(d/l*sin(t),cos(t));}
void main(){vec2 e=vec2(uK.x,0.);vec4 c=textureLod(uH,uv,0.);vec3 p=P(uv);float k=uK.y*2.;
#define D(q) P(q)*(1.+k*(textureLod(uH,q,0.).r-.5))
vec3 X=D(uv+e.xy)-D(uv-e.xy),Y=D(uv+e.yx)-D(uv-e.yx),n=normalize(cross(X,Y));if(dot(n,p)<0.)n=-n;vec3 a,b;bas(p,a,b);o=vec4(dot(n,a)*.5+.5,dot(n,b)*.5+.5,c.g,sqrt(c.b));}`;
const CLOUD = `in vec2 uv;out vec4 o;` + NZ + `
vec3 sw(vec3 p,vec3 c,float s,float k){c=normalize(c);float d=distance(p,c)/s,a=k*exp(-d*d);float C=cos(a),S=sin(a);return p*C+cross(c,p)*S+c*dot(c,p)*(1.-C);}
void main(){float lo=(uv.x-.5)*6.2831853,la=(uv.y-.5)*3.14159265;vec3 p=vec3(sin(lo)*cos(la),sin(la),cos(lo)*cos(la));float d=0.;
#if WD==0
vec3 q=sw(sw(sw(sw(p,vec3(.5,.5,.6),.30,3.0),vec3(-.6,-.35,.7),.28,-2.8),vec3(-.5,.55,-.7),.3,4.),vec3(.8,-.4,-.3),.36,-4.4);q=wp(q*vec3(1.,1.4,1.),1.9,.42);float b=fb(q*2.3+1.,9)+.10*fb(wp(p,7.,.05)*17.,6);d=sm(.0,.34,b+.08*sm(.25,.6,abs(p.y))-.05)*(.45+.95*sm(-.25,.25,fb(p*13.+q*3.,7)));
#elif WD==1
vec3 q=wp(sw(p,vec3(-.45,.55,.6),.4,3.4)*vec3(1.,2.2,1.),1.6,.6);d=sm(.06,.42,fb(q*1.6+4.,8))*.62;d+=sm(.45,.0,distance(p,normalize(vec3(-.45,.55,.6))))*.35*(.6+fb(q*5.,5));
#elif WD==2
vec3 q=wp(sw(sw(p,vec3(-.4,-.55,.6),.36,-3.),vec3(.6,.4,-.6),.4,4.6)*vec3(1.,2.6,1.),1.8,.5);float b=fb(q*2.+9.,9)+.08*fb(p*19.,5);d=sm(.06,.40,b)*(.45+.8*sm(-.2,.3,fb(p*9.+q*3.,7)));
#elif WD==3
vec3 q=wp(p*vec3(1.,1.5,1.),2.,.7);d=sm(.05,.34,fb(q*2.1+3.,8))*.85;
#elif WD==4
vec3 q=wp(p*vec3(.8,1.,.8),1.8,.34);float b=ns(vec3(q.x*.7,q.y*6.5,q.z*.7)+3.)*.6+.42*fb(vec3(q.x*2.2,q.y*9.,q.z*2.2)+7.,7);d=sm(-.03,.42,b+.05)*.96*(.8+.5*fb(q*7.,5));
#elif WD==5
vec3 q=wp(p*vec3(1.,1.4,1.),1.5,.5);float b=fb(vec3(q.x*1.2,q.y*6.,q.z*1.2)+5.,8);d=sm(.05,.42,b)*.6;
#elif WD==6
vec3 q=wp(sw(p,vec3(.4,-.2,.8),.5,2.6),1.8,.6);float b=fb(q*2.+11.,8);d=sm(-.02,.40,b)*.80+.10*sm(-.2,.4,fb(q*1.2,3));
#elif WD==7
vec3 q=wp(sw(p,vec3(.5,.45,.7),.36,4.4)*vec3(1.,1.4,1.),1.8,.6);d=sm(.07,.40,fb(q*2.2+13.,9))*.8;
#elif WD==8
vec3 q=wp(p*vec3(1.,1.5,1.),1.6,.42);float b=fb(vec3(q.x*1.7,q.y*6.5,q.z*1.7)+15.,9);d=sm(.03,.40,b)*(.65+.6*sm(-.1,.3,fb(vec3(q.x*6.,q.y*22.,q.z*6.),5)));
#endif
o=vec4(clamp(d,0.,1.));}`;
// tiling noise for the giant, its rings and fine grain
const GRAIN = `in vec2 uv;out vec4 o;` + NZ + `float T(vec2 u,float f,float z,int n){float s=0.,a=.5;for(int i=0;i<n;i++){vec2 q=u*f,w=u;vec2 b=smoothstep(0.,1.,u);float A=ns(vec3(q,z)),B=ns(vec3(q-vec2(f,0.),z)),C=ns(vec3(q-vec2(0.,f),z)),D=ns(vec3(q-f,z));s+=a*mix(mix(A,B,b.x),mix(C,D,b.x),b.y);f*=2.;z+=11.3;a*=.55;}return s*.8+.5;}
void main(){o=vec4(T(uv,4.,1.,7),T(uv,7.,31.,6),T(uv,32.,57.,4),T(uv,3.,83.,8));}`;
const SKY = `in vec2 uv;out vec4 o;` + NZ + `
vec3 star(vec2 q,float f,float den,float sz){vec2 g=mat2(cos(f),sin(f),-sin(f),cos(f))*q*f;ivec2 i=ivec2(floor(g));vec3 k=H(ivec3(i,int(f))),k2=H(ivec3(i,int(f)+77));if(k.z>den)return vec3(0.);float d=length(g-vec2(i)-(.1+.8*k.xy));float b=pow(k2.x,5.)*1.0+.10;return mix(vec3(1.,.72,.48),vec3(.62,.78,1.),k2.y)*b*exp(-d*d*sz);}
void main(){vec2 q=(uv-.5)*vec2(16./9.,1.);vec3 p=vec3(q*1.6,.3);vec2 r=vec2(q.x*.80+q.y*.60,-q.x*.60+q.y*.80);vec3 w=wp(p*1.3,1.3,.7);float bd=exp(-pow((r.y+.05+.13*fb(vec3(r.x*1.6,2.,4.),4))*3.3,2.)),cl=fb(w*1.9+4.,9),f2=fb(w*3.3+20.,8);
float gas=bd*sm(-.35,.42,cl)+.22*sm(.0,.5,fb(w*1.1+50.,8)),dust=sm(.02,.30,rg(wp(vec3(r.x*1.4,r.y*3.4,.7),1.5,.6)*1.5+8.,8)-.32)*exp(-pow((r.y+.04)*4.3,2.));
vec3 c=vec3(.0011,.0018,.0042)+gas*mix(vec3(.004,.013,.036),vec3(.060,.036,.024),sm(.35,1.05,gas+.25*f2));c+=vec3(.004,.026,.034)*pow(sm(.02,.46,fb(w*1.5+77.,8)),1.6)*(1.-.5*bd);c+=vec3(.055,.013,.008)*pow(sm(.10,.50,fb(w*2.1+31.,8)),2.)*(.35+bd);c+=vec3(.030,.026,.030)*pow(bd,3.)*(.5+f2);
c*=1.-.86*dust*(.4+.6*sm(-.1,.3,f2+.15));c=mix(c,c*vec3(1.35,.8,.55),dust*.5);
float D=.10+.75*bd*(1.-.8*dust);c+=star(q,330.,D*.42,16.)*.085+star(q+3.1,190.,D*.30,20.)*.17+star(q+7.7,96.,D*.24,64.)*.42;
o=vec4(sqrt(max(c,0.)*2.)+(H(ivec3(gl_FragCoord.xy,3)).x-.5)/255.,1.);}`;

// ---------------- the frame ----------------
const PROVG = `
const vec3 ST[6]=${v3s(SITE)};
vec3 wrp(vec3 p,float s){vec3 q=p+.046*sin(p.yzx*5.3+s*vec3(1.7,2.3,3.1))+.024*sin(p.zxy*11.7+s*vec3(2.9,1.1,4.3))+.012*sin(p.yzx*25.1+s*vec3(.7,3.7,1.9))+.006*sin(p.zxy*53.+s*vec3(4.1,2.2,.9));return normalize(q);}`;
const wrap = (p, s) => { const o = [0, 0, 0], T = [[.046, 5.3, 1, [1.7, 2.3, 3.1]], [.024, 11.7, 2, [2.9, 1.1, 4.3]], [.012, 25.1, 1, [.7, 3.7, 1.9]], [.006, 53, 2, [4.1, 2.2, .9]]]; for (let k = 0; k < 3; k++) { o[k] = p[k]; for (const [a, f, d, h] of T) o[k] += a * sin(p[(k + d) % 3] * f + s * h[k]); } return o; };
const MAIN = `in vec2 uv;out vec4 o;uniform vec4 uP[10],uL[10],uR[10],uO[60],uS[60];uniform vec4 uSun,uG,uV,uT;uniform float uCl[10],uSunV;uniform highp sampler2DArray uA,uB,uC,uA2,uB2,uC2;uniform sampler2D uN,uSky;
const vec3 AT[10]=${v3s(ATM)},CL[10]=${v3s(CLD)},E1[10]=${v3s(EM1)},E2[10]=${v3s(EM2)};const float AS[10]=${f1s(ATS)},HZ[10]=${f1s(HAZE)},ED[10]=${f1s(EMD)},EI[10]=${f1s(EMI)};const vec3 SC=vec3(1.,.93,.82);
` + BASIS + PROVG + `
vec2 h2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 stars(vec2 q,float f,float den){vec2 g=mat2(.8,.6,-.6,.8)*q*f,i=floor(g),k=h2(i),k2=h2(i+77.7);if(k2.x>den)return vec3(0.);vec2 d=transpose(mat2(.8,.6,-.6,.8))*(g-i-.5-(k-.5)*.7)/f*uV.y;float r=length(d),b=pow(k2.y,3.);float tw=.78+.22*sin(uT.x*(1.+3.*k.x)+k.y*40.),sp=b*b*(exp(-abs(d.x)*.55-abs(d.y)*3.)+exp(-abs(d.y)*.55-abs(d.x)*3.))*.5;return mix(vec3(1.,.70,.45),vec3(.60,.77,1.),k.x)*tw*((.25+2.4*b)*exp(-r*r*(1.1-.55*b))+sp);}
vec3 sky(vec2 fc){vec2 q=(fc-.5*uV.xy)/max(uV.y,uV.x*.5625);vec2 b=q*(.90-.07*uT.y)+uT.zw*.05;vec3 c=textureLod(uSky,b*vec2(.5625,1.)+.5,0.).rgb;c=c*c*.5;b=(q+uT.zw*.10)*(1.-.10*uT.y);c+=stars(b,26.,.42)*.55;b=(q+uT.zw*.16)*(1.-.16*uT.y);c+=stars(b+5.3,11.,.30)*1.1;return c;}
// the ringed giant behind Nullreach
const vec3 RN=normalize(vec3(-.30,.86,.40));
float GL(float k){return max(0.,log2(512.*k/uG.z));}
float ring(float x){if(x<1.32||x>2.35)return 0.;float d=textureLod(uN,vec2(x*.9,.31),GL(.9)).r*.75+textureLod(uN,vec2(x*3.1,.77),GL(3.1)).b*.45-.18;d*=smoothstep(1.32,1.42,x)*smoothstep(2.35,2.28,x);d*=1.-.92*smoothstep(.030,.012,abs(x-1.98));d*=mix(.45,1.,smoothstep(1.5,1.62,x));return clamp(d,0.,1.);}
void giant(inout vec3 c,vec2 fc){vec2 d=(fc-uG.xy)/uG.z;float r2=dot(d,d);if(r2>6.2||uG.w<=0.)return;vec3 L=uL[9].xyz;L=normalize(vec3(L.xy,.30));vec3 g=vec3(0.);float cov=0.,px=uG.z,r=sqrt(r2);
 float rz=-(RN.x*d.x+RN.y*d.y)/RN.z;vec3 rp=vec3(d,rz);float rr=length(rp),rd=ring(rr),along=dot(rp,L),shd=along<0.?smoothstep(.97,1.03,length(rp-along*L)):1.;vec3 rc=mix(vec3(.62,.54,.44),vec3(.80,.78,.74),textureLod(uN,vec2(rr*1.7,.1),GL(1.7)).g)*(shd*.62+.012);
 if(r<1.+1.5/px){vec3 n=vec3(d,sqrt(max(1.-r2,0.)));vec3 ax=RN,u=normalize(cross(ax,vec3(0.,0.,1.))),v=cross(ax,u);float la=dot(n,ax),lo=atan(dot(n,u),dot(n,v))/6.2831853+uT.x*.0006;vec2 q=vec2(lo*3.,la*1.3);vec4 t=textureLod(uN,q,GL(1.3));float tu=(t.r-.5)*.09+(textureLod(uN,q*vec2(2.,3.)+.3,GL(3.9)).b-.5)*.028;float y=la+tu*(1.-la*la);float b1=textureLod(uN,vec2(.13,y*.62+.2),GL(.62)).r,b2=textureLod(uN,vec2(.61,y*1.9),GL(1.9)).g,b3=textureLod(uN,vec2(.37,y*5.),GL(5.)).b;
  vec3 a=mix(vec3(.17,.20,.27),vec3(.72,.66,.56),smoothstep(.28,.72,b1*.6+b2*.45));a=mix(a,vec3(.40,.27,.20),smoothstep(.52,.72,b2)*.7);a*=.82+.36*b3;vec2 sp=vec2((lo-floor(lo+.5)+.19)*7.,(la+.34)*9.);float st=exp(-dot(sp,sp)*1.4);a=mix(a,vec3(.72,.40,.27)*(.8+.4*t.b),st*.8);
  float nl=dot(n,L),li=smoothstep(-.10,.95,nl)*1.0;float tt=-dot(n,RN)/dot(L,RN);if(tt>0.)li*=1.-.82*ring(length(n+L*tt));a*=li*SC*mix(vec3(1.,.55,.32),vec3(1.),smoothstep(-.05,.40,nl));a*=.35+.65*pow(n.z,.45);a+=vec3(.40,.52,.80)*pow(1.-n.z,3.)*(smoothstep(-.1,.6,nl)*.55+.012);cov=clamp((1.-r)*px+.5,0.,1.);g=a;}
 rc*=uL[9].w/uG.w;g*=uL[9].w/uG.w;vec3 back=mix(c,rc,rd*.88);vec3 dn=mix(back,g,cov);if(rz>0.&&rd>0.)dn=mix(dn,rc,rd*.80*cov);c=mix(c,dn,uG.w);}
float lum(vec3 c){return dot(c,vec3(.25,.65,.1));}
void main(){vec2 fc=gl_FragCoord.xy;int w=-1;float R=0.;vec2 D=vec2(0.);vec3 hal=vec3(0.);float cov=1.;
 for(int i=0;i<10;i++){vec4 P=uP[i];if(P.z<=0.)continue;vec2 d=(fc-P.xy)/P.z;float r2=dot(d,d);if(r2>2.6)continue;float r=sqrt(r2);if((1.-r)*P.z>-.5){int k=int(P.w);w=k;R=P.z;D=d;cov=clamp((1.-r)*P.z+.5,0.,1.);if(cov>=1.)break;}
  int k=int(P.w);if(AS[k]>0.&&r>=1.-1./P.z){vec3 L=uL[k].xyz;float s=dot(d/r,L.xy),dy=smoothstep(-.42,.75,s),x=max(r-1.,0.);hal+=AT[k]*AS[k]*uL[k].w*dy*(.55*exp(-x*42.)+.09*exp(-x*10.));}}
 vec3 c=vec3(0.);if(cov<1.||w<0){c=sky(fc);vec2 sd=(fc-uSun.xy)/uV.y;float d=length(sd),an=atan(sd.y,sd.x),ray=.75+.25*sin(an*7.+1.)*sin(an*11.+.6);c+=vec3(1.,.84,.60)*(smoothstep(.030,.020,d)*9.+.0062/(d*d+.0011)*ray*exp(-d*4.)*.6)+vec3(1.,.56,.27)*(.034*exp(-d*3.4)+.005*exp(-d*1.2));giant(c,fc);c+=hal;}
 if(w>=0){vec3 L=uL[w].xyz;float lit=uL[w].w,r2=dot(D,D);vec3 n=vec3(D,sqrt(max(1.-r2,0.)));n=normalize(n);vec4 Q=uR[w];
#define LC(v) vec3(Q.x*v.x-Q.y*(Q.z*v.z+Q.w*v.y),Q.z*v.y-Q.w*v.z,Q.y*v.x+Q.x*(Q.z*v.z+Q.w*v.y))
  vec3 p=LC(n),l=LC(L),vw=LC(vec3(0.,0.,1.));float th=acos(clamp(p.z,-1.,1.)),nz=n.z;vec2 u=p.xy/max(length(p.xy),1e-6)*th/${TH}*.5+.5;float lb=log2(${(LO / 2 / TH).toFixed(3)}/R)+.4*log2(1./max(nz,.12))-.25;
  vec4 A=textureLod(uA,vec3(u,w),lb),B=textureLod(uB,vec3(u,w),lb);float mx=max(uSun.z*float(w==int(uV.z)),uSun.w*float(w==int(uV.w)));float sl=uSun.z>0.&&w==int(uV.z)?0.:1.;if(mx>0.){float l2=lb+log2(float(textureSize(uA2,0).x)/${LO}.);A=mix(A,textureLod(uA2,vec3(u,sl),l2),mx);B=mix(B,textureLod(uB2,vec3(u,sl),l2),mx);}
  vec3 a=A.rgb*A.rgb;float gr=textureLod(uN,u*9.,log2(4608./3.5/R)).b;a*=.86+.28*gr;vec3 ta,tb;bas(p,ta,tb);vec2 nn=(B.xy*2.-1.)*(1.+.25*(1.-A.a));vec3 N=normalize(ta*nn.x+tb*nn.y+p*sqrt(max(1.-dot(nn,nn),.05)));
  float g=dot(p,l),nl=dot(N,l),air=AS[w]>0.?1.:0.;float day=smoothstep(-.10,.22,g);float df=max(nl,0.)*smoothstep(-.06,.10,g);df=mix(df,max(nl*.82+.18,0.)*day,.30*air);vec3 tc=mix(vec3(1.),mix(vec3(1.,.36,.14),vec3(1.),smoothstep(-.02,.42,g)),air)*SC;
  // clouds and their shadows
  vec2 cd=vec2(0.);if(w!=9){float cs=log2(163./R)+.3*log2(1./max(nz,.15))-.2,cb=mx>0.?cs+log2(float(textureSize(uC2,0).x)/1024.):0.;
#define CU(v) vec2(atan(v.x,v.z)*.15915494+.5-uCl[w],asin(clamp(v.y,-1.,1.))*.31830989+.5)
#define CS(v,k) mix(textureLod(uC,vec3(CU(v),w),cs+k).r,mx>0.?textureLod(uC2,vec3(CU(v),sl),cb+k).r:0.,mx)
   vec3 pc=normalize(vec3(D/1.012,sqrt(max(1.-r2/1.0241,0.0))));pc=LC(pc);vec3 ps=normalize(p+(l-p*g)*.030);vec3 pl=normalize(pc+(l-pc*dot(pc,l))*.022);cd.x=CS(pc,0.);cd.y=CS(pl,.8);df*=1.-.62*CS(ps,.6);}
  vec3 c2=a*(df*tc*2.05+vec3(.030,.040,.062)*(1.+1.2*day)*(.5+.4*dot(N,vw)));
  // water
  if(A.a>.02){vec3 hv=normalize(l+vw);vec3 wn=normalize(p+(vec3(gr,textureLod(uN,u*13.+.4,log2(6656./3.5/R)).b,.5)-.5)*.035);float dh=max(dot(wn,hv),0.),sp=pow(dh,mix(20.,70.,A.a))*.30+pow(dh,420.)*.55;c2+=A.a*A.a*(sp*tc*smoothstep(-.02,.25,g)*(1.-.85*cd.x)+AT[w]*pow(1.-nz,3.)*day*.25);}
  // its own light
  float en=B.w*B.w*2.,nt=mix(smoothstep(.16,-.12,g),1.,ED[w]);vec3 ec=mix(E1[w],E2[w],B.z)*EI[w];float br=w==3?.86+.14*sin(uT.x*.7+p.x*9.+p.y*7.):w==7?.80+.20*sin(uT.x*.9+p.y*11.+sin(p.x*13.)):1.;vec3 em=ec*en*nt*br;c2+=em*(1.-.75*cd.x);
  if(w!=9){vec3 cc=CL[w];float sh=clamp(1.-(cd.y-cd.x*.35)*1.05,.18,1.15),cl=max(g*.88+.12,0.)*smoothstep(-.10,.16,g);vec3 lc=cc*(tc*cl*sh*1.75+vec3(.022,.030,.048)*(1.+day));vec3 un=textureLod(uB,vec3(u,w),4.2).www;lc+=ec*un*un*nt*(w==3?1.1:w==6?.65:.40);c2=mix(c2,lc,clamp(cd.x*1.12,0.,1.)*mix(.92,.80,float(w==6)));}
  if(w==2){float au=smoothstep(.10,.0,abs(p.y-.80+.05*sin(p.x*9.+uT.x*.12)+.03*sin(p.x*23.-uT.x*.2)))*smoothstep(.12,-.20,g);c2+=vec3(.10,.95,.55)*au*.38*(.55+.45*sin(p.x*60.+uT.x*.5));}
  // air over the face, then the rim
  if(air>0.){float hz=HZ[w]*(.10+.90*pow(1.-nz,1.6));vec3 at=AT[w]*tc*smoothstep(-.18,.55,g);c2=mix(c2,at*.50,hz*.55);c2+=AT[w]*AS[w]*smoothstep(-.25,.55,g)*(pow(1.-nz,3.4)*.62);c2+=vec3(1.,.36,.14)*AS[w]*exp(-pow((g-.02)*9.,2.))*.035;}
  c2*=mix(.42,1.,pow(nz,.45))*(lit);if(lit<.99){float q=lum(c2);c2=mix(vec3(q)*vec3(.7,.85,1.1),c2,lit);}
  // provinces
  float ov=1.-uT.y,ew=max(nz,.05);vec3 q=wrp(p,float(w+1));int ia=0,ib=0;float ba=-9.;for(int i=0;i<6;i++){float k=dot(q,ST[i]);if(k>ba){ba=k;ia=i;}}float bd=9.;for(int i=0;i<6;i++){if(i==ia)continue;vec3 e=ST[ia]-ST[i];float k=dot(q,e)/length(e);if(k<bd){bd=k;ib=i;}}
  vec4 oa=uO[w*6+ia],ob=uO[w*6+ib],s=uS[w*6+ia],sb=uS[w*6+ib];float px=bd*R*mix(1.,ew,.5),fd=smoothstep(.03,.22,nz)*mix(.25,1.,lit),same=(1.-clamp(length(oa.rgb*oa.a-ob.rgb*ob.a)*6.,0.,1.));float Y=lum(c2),W1=mix(1.35,1.05,ov);
  c2=mix(c2,mix(vec3(Y),c2,.35)*.36,s.w*.85*fd);if(s.w>.01)c2*=1.-.22*s.w*fd*smoothstep(.55,.9,sin((fc.x+fc.y)*.62)*.5+.5)*uT.y;
  float ed=exp(-bd/mix(.050,.085,ov));vec3 oc=oa.rgb;c2=mix(c2,oc*(.10+1.15*min(Y,.85)),oa.a*fd*(mix(.13,.30,ov)+mix(.36,.36,ov)*ed*(1.-.75*same)));c2+=oc*oa.a*fd*ed*(1.-.8*same)*mix(.16,.22,ov);
  float ln=smoothstep(W1+.9,W1-.5,px);vec3 lc=mix(vec3(.80,.84,.90)*.46,mix(oc*1.35+.06,vec3(1.),.10),oa.a);float la=mix(.62,.40,same*oa.a)*fd;la=mix(la,.92*fd,oa.a*(1.-same));c2=mix(c2,lc,ln*la*(1.-.5*s.w));c2+=lc*exp(-px/3.2)*.10*fd*(1.-.6*same);
  float hv=s.x,se=s.y;c2+=mix(vec3(1.),oc,oa.a*.4)*fd*(hv*.012+se*.012+(hv*.10+se*.20)*exp(-bd/.032));c2=mix(c2,vec3(1.25,1.12,.86),(smoothstep(2.9,1.5,px)*se+smoothstep(2.3,1.,px)*hv*.75*(1.-se))*fd);c2+=vec3(1.,.82,.5)*se*fd*exp(-abs(px-7.)*1.1)*.55*uT.y;
  float al=s.z;if(al>.01){float pu=.5+.5*sin(uT.x*4.2),wv=smoothstep(.02,.0,abs(bd-.17*fract(uT.x*.55)))*(1.-fract(uT.x*.55));c2=mix(c2,vec3(1.6,.10,.05),al*fd*(smoothstep(3.4,1.6,px)*(.6+.4*pu)));c2+=vec3(1.,.07,.035)*al*fd*(exp(-bd/.060)*(.20+.45*pu)+wv*.40);}
  float ds=length(cross(p,ST[ia]))*R,cp=ia==0?1.:0.;if(p.z>0.){vec3 mc=mix(vec3(.86,.89,.95)*.8,oc*1.5+.10,oa.a);float mr=mix(3.4,2.3,ov)+cp*.9;c2=mix(c2,vec3(.01),smoothstep(mr+2.6,mr+.6,ds)*.55*fd);c2=mix(c2,mc,smoothstep(mr+.5,mr-.6,ds)*fd*(1.-.6*s.w));c2=mix(c2,mc,smoothstep(1.2,.3,abs(ds-mr-3.6))*fd*cp*.85);}
  c=mix(c,c2,cov);}
 vec2 sd=(fc-uSun.xy)/uV.y;float d=length(sd);c+=vec3(1.,.74,.44)*uSunV*(.022*exp(-d*3.)+.08*exp(-d*9.)+.05*exp(-abs(sd.y)*70.)*exp(-abs(sd.x)*2.6));
 o=vec4(max(c,0.),1.);}`;
// ---------------- lanes ----------------
const SEG = 40;
const LVS = `uniform vec4 uE[15],uF[15],uK[15];uniform vec4 uV;out vec3 vq;flat out vec4 vk;flat out int vi;
vec2 bz(vec4 a,vec4 b,float t){float s=1.-t;return s*s*s*a.xy+3.*s*s*t*b.xy+3.*s*t*t*b.zw+t*t*t*a.zw;}
void main(){int i=gl_InstanceID;float t=float(gl_VertexID>>1)/${SEG}.,sd=float(gl_VertexID&1)*2.-1.;vec4 a=uE[i],b=uF[i];vec2 p=bz(a,b,t),q=bz(a,b,t+.004)-bz(a,b,t-.004);vec2 n=normalize(vec2(-q.y,q.x)+1e-6);p+=n*sd*uV.z;vq=vec3(t,sd*uV.z,distance(a.xy,a.zw));vk=uK[i];vi=i;gl_Position=vec4(p/uV.xy*2.-1.,0.,1.);}`;
const LFS = `in vec3 vq;flat in vec4 vk;flat in int vi;out vec4 o;uniform vec4 uV,uP[10];uniform vec4 uW[15];uniform vec2 uTm;
void main(){float d=abs(vq.y),br=vk.w,k=uV.w;float occ=1.;for(int i=0;i<10;i++){vec4 P=uP[i];if(P.z<=0.)continue;int w=int(P.w);float r=distance(gl_FragCoord.xy,P.xy);if(w!=int(uW[vi].x)&&w!=int(uW[vi].y))occ*=smoothstep(P.z*.985,P.z*1.03,r);else occ*=mix(1.,mix(.62,.38,uTm.y),smoothstep(P.z*1.01,P.z*.98,r));}
float core=exp(-d*d/(k*k)*1.5),gl=exp(-d/(k*2.3))*.17,en=smoothstep(0.,.05,vq.x)*smoothstep(1.,.95,vq.x);float da=vq.x*vq.z/(k*15.);float dash=mix(.55+.45*smoothstep(.25,.42,abs(fract(da)-.5)*2.*.9),1.,br);float f=fract(vq.x-uTm.x*.11+float(vi)*.37),pu=exp(-pow(min(f,1.-f)*vq.z/(k*9.),2.)),f2=fract(-vq.x-uTm.x*.09+float(vi)*.61),p2=exp(-pow(min(f2,1.-f2)*vq.z/(k*9.),2.));
vec3 c=vk.rgb*(core*dash*mix(.24,1.15,br)+gl*mix(.35,1.7,br)+(pu+p2)*(core*1.5+gl*2.2)*mix(.30,1.4,br));o=vec4(c*occ*(.35+.65*en),0.);}`;
const DOWN = `in vec2 uv;out vec4 o;uniform sampler2D uX;uniform vec4 uK;void main(){vec2 e=uK.xy;vec3 c=texture(uX,uv+e*vec2(-1,-1)).rgb+texture(uX,uv+e*vec2(1,-1)).rgb+texture(uX,uv+e*vec2(-1,1)).rgb+texture(uX,uv+e).rgb;c*=.25;if(uK.z>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.35,1.4,l)*.9+.02;c=min(c,vec3(9.));}o=vec4(c,1.);}`;
const UP = `in vec2 uv;out vec4 o;uniform sampler2D uX;uniform vec4 uK;void main(){vec2 e=uK.xy;vec3 c=texture(uX,uv).rgb*4.;c+=(texture(uX,uv+vec2(e.x,0)).rgb+texture(uX,uv-vec2(e.x,0)).rgb+texture(uX,uv+vec2(0,e.y)).rgb+texture(uX,uv-vec2(0,e.y)).rgb)*2.;c+=texture(uX,uv+e).rgb+texture(uX,uv-e).rgb+texture(uX,uv+vec2(e.x,-e.y)).rgb+texture(uX,uv+vec2(-e.x,e.y)).rgb;o=vec4(c/16.*uK.z,1.);}`;
const OUT = `in vec2 uv;out vec4 o;uniform sampler2D uX,uY;uniform vec4 uK;void main(){vec3 c=texture(uX,uv).rgb+texture(uY,uv).rgb*.42;vec2 q=(uv-.5)*vec2(1.,.9);c*=1.-.55*smoothstep(.25,1.,dot(q,q)*2.);c*=1.12;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.08);float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uK.x,vec2(.06711056,.00583715))));o=vec4(c+(n-.5)/200.,1.);}`;

const lin = h => { const n = parseInt(h.slice(1), 16), f = v => Math.pow(v / 255, 2.2); let c = [f(n >> 16), f(n >> 8 & 255), f(n & 255)]; const m = max(...c, 1e-3), k = m < .55 ? .55 / m : 1, w = .02; return c.map(v => v * k + w); }; // dark banners are lifted, so that they glow
export class WarMap {
  constructor(gx) {
    const gl = gx.gl; this.g = gx; this.panel = .27; this.css = null; this.t = 40; this.wi = -1; this.fw = 0; this.me = null; this.fl = null; this.P = Array.from({ length: NW }, () => [0, 0, 0, 1]); this.sway = Array.from({ length: NW }, () => [1, 0, 1, 0]);
    this.oc = new Float32Array(240); this.ot = new Float32Array(240); this.sc = new Float32Array(240); this.st = new Float32Array(240); this.wl = new Float32Array(NW).fill(1); this.wt = new Float32Array(NW).fill(1); this.vis = new Float32Array(NW); this.fo = new Float32Array(NW); this.lk = new Float32Array(60);
    this.hdr = !!gx.cbf; const p = (n, v, f, d) => gx.prog('warmap ' + n, v, f, d); this.pr = { main: p('scene', FSVS, MAIN), lane: p('lanes', LVS, LFS), down: p('down', FSVS, DOWN), up: p('up', FSVS, UP), out: p('out', FSVS, OUT), sky: p('sky', FSVS, SKY), grain: p('grain', FSVS, GRAIN), rel: p('relief', FSVS, RELIEF) };
    this.ps = SURF.map((s, w) => p('world ' + w, FSVS, PAINT.replace('#SURF', s))); this.pc = SURF.map((s, w) => w === 9 ? null : p('cloud ' + w, FSVS, CLOUD, '#define WD ' + w));
    this.fb = gl.createFramebuffer(); this.lo = this.set3(LO, NW, 1024); this.slot = [{ w: -1, mix: 0 }, { w: -1, mix: 0 }]; this.job = null; this.q = [['grain'], ['sky'], ...Array.from({ length: NW }, (_, w) => ['lo', w])]; this.grain = gx.texture(512, 512, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', { wrap: 'REPEAT', mips: true }); this.sky = gx.texture(2048, 1152, 'RGBA8', 'RGBA', 'UNSIGNED_BYTE', {});
    this.lay = null; this.cam = { x: 0, y: 0, z: 1, r: 0 };
  }
  set3(s, n, cw) { const mk = (w, h, f, wrap) => { const gl = this.g.gl, t = gl.createTexture(), T = gl.TEXTURE_2D_ARRAY; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t); gl.texStorage3D(T, floor(Math.log2(max(w, h))) + 1, f, w, h, n); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }, gl = this.g.gl; return { s, cw, A: mk(s, s, gl.RGBA8), B: mk(s, s, gl.RGBA8), C: mk(cw, cw / 2, gl.R8, 1), H: this.g.target(s, s, this.hdr ? 'RGBA16F' : 'RGBA8', { filter: 'NEAREST' }) }; }
  drop3(o) { const gl = this.g.gl; gl.deleteTexture(o.A); gl.deleteTexture(o.B); gl.deleteTexture(o.C); o.H.free(); }
  // ---------------- painting, a little each frame ----------------
  into(tex, layer, w, h, second) { const gl = this.g.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); if (layer < 0) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, layer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + 1, gl.TEXTURE_2D, second || null, 0); gl.drawBuffers(second ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT0 + 1] : [gl.COLOR_ATTACHMENT0]); gl.viewport(0, 0, w, h); }
  world(S, w, layer, step, tiles) { // one tile of the surface, or the relief, or one part of the clouds; true when the world is done
    const g = this.g, gl = g.gl, n = tiles * tiles, CT = max(1, tiles), s = S.s, T = gl.TEXTURE_2D_ARRAY; if (step < n) { const x = step % tiles, y = floor(step / tiles), k = s / tiles; this.into(S.A, layer, s, s, S.H.tex); gl.enable(gl.SCISSOR_TEST); gl.scissor(floor(x * k), floor(y * k), Math.ceil(k), Math.ceil(k)); g.use(this.ps[w]); g.fs(); gl.disable(gl.SCISSOR_TEST); return false; }
    if (step === n) { this.into(S.B, layer, s, s); const p = g.use(this.pr.rel); g.tex(p, 'uH', 0, gl.TEXTURE_2D, S.H.tex); gl.uniform2f(p.u.uK, 1 / s, HB[w]); g.fs(); return false; }
    if (w !== 9 && step <= n + CT) { const x = step - n - 1, k = S.cw / CT; this.into(S.C, layer, S.cw, S.cw / 2); gl.enable(gl.SCISSOR_TEST); gl.scissor(floor(x * k), 0, Math.ceil(k), S.cw / 2); g.use(this.pc[w]); g.fs(); gl.disable(gl.SCISSOR_TEST); return false; }
    gl.activeTexture(gl.TEXTURE0); for (const t of [S.A, S.B, S.C]) { gl.bindTexture(T, t); gl.generateMipmap(T); } return true;
  }
  paint() { // one small piece of work; false when there is nothing left
    const g = this.g, gl = g.gl; if (!this.job) { const f = this.q.findIndex(j => j[0] === 'hi'); this.job = this.lay && f >= 0 && this.q.every(j => j[0] !== 'lo' || j[1] !== this.q[f][1]) ? this.q.splice(f, 1)[0] : this.q.shift(); this.step = 0; if (!this.job) return false; } const [k, w] = this.job; let done = true;
    if (k === 'grain') { this.into(this.grain, -1, 512, 512); g.use(this.pr.grain); g.fs(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.grain); gl.generateMipmap(gl.TEXTURE_2D); this.okG = 1; } else if (k === 'sky') { this.into(this.sky, -1, 2048, 1152); g.use(this.pr.sky); g.fs(); this.okS = 1; }
    else if (k === 'lo') { done = this.world(this.lo, w, w, this.step++, 1); if (done) this.vis[w] = 1e-3; } else { const s = this.job[2]; if (this.slot[s].w !== w) done = true; else { done = this.world(this.hi, w, s, this.step++, 4); if (done) this.slot[s].ok = 1; } }
    if (done) this.job = null; return true;
  }
  warm() { this.start(); let n = 0; while (this.paint() && n++ < 2000); this.vis.fill(1); for (const s of this.slot) if (s.ok) s.mix = 1; this.end(); }
  start() { const g = this.g, gl = g.gl; g.cur = null; gl.bindVertexArray(g.vao0); for (const k of ['DEPTH_TEST', 'BLEND', 'CULL_FACE', 'SCISSOR_TEST', 'STENCIL_TEST', 'POLYGON_OFFSET_FILL', 'SAMPLE_ALPHA_TO_COVERAGE']) if (gl[k]) gl.disable(gl[k]); gl.depthMask(true); gl.colorMask(true, true, true, true); }
  end() { const gl = this.g.gl; gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); this.g.cur = null; }
  sharp(w) { // a sharp copy of the world in focus; the last two are kept
    let s = this.slot.findIndex(q => q.w === w); if (s < 0) { s = this.slot[0].at > (this.slot[1].at ?? -1) ? 1 : 0; this.slot[s] = { w, mix: 0, ok: 0 }; this.q = this.q.filter(j => j[0] !== 'hi'); if (this.job && this.job[0] === 'hi') this.job = null; const o = this.slot[1 - s]; if (o.w >= 0 && !o.ok) o.w = -1; this.q.push(['hi', w, s]); } this.slot[s].at = this.stamp = (this.stamp || 0) + 1; this.use = s;
  }
  // ---------------- where things are; lengths are in heights of the picture, y up ----------------
  layout(W, H) {
    const A = W / H, F = A * (1 - this.panel); this.key = W + '/' + H + '/' + this.panel; this.F = F; const mx = .03, ay = .455, ax = F / 2 - mx, L = [], rb = min(.112, F * .088); let ex = ax - rb * 1.1, ey = ay - rb * 1.22; const ang = []; { const N = 720, S = [0]; for (let i = 1; i <= N; i++) { const a = i / N * 2 * PI; S.push(S[i - 1] + hypot(ex * sin(a), ey * cos(a)) * 2 * PI / N); } const T = S[N]; for (let i = 0; i < 9; i++) { const u = ((.545 - i / 9) % 1 + 1) % 1 * T; ang.push(S.findIndex(v => v >= u) / N * 2 * PI); } }
    for (let i = 0; i < 9; i++) { const q = [1, .93, 1.02, .97, 1, .95, 1, .94, 1][i]; L.push({ x: cos(ang[i]) * ex * q, y: sin(ang[i]) * ey * q + .012, r: rb * SIZE[i] }); } L.push({ x: -.075 * F, y: -.055, r: rb * SIZE[9] });
    const fx = L.map(p => ({ ...p })); for (let n = 0; n < 200; n++) { for (let i = 0; i < NW; i++) for (let j = 0; j < i; j++) { const p = L[i], q = L[j], dx = q.x - p.x, dy = q.y - p.y, d = hypot(dx, dy) || .01, k = ((p.r + q.r) * 1.2 - d) * .26; if (k > 0) { p.x -= dx / d * k; p.y -= dy / d * k; q.x += dx / d * k; q.y += dy / d * k; } } L.forEach((p, i) => { p.x += (fx[i].x - p.x) * .012; p.y += (fx[i].y - p.y) * .012; p.x = min(ax - p.r, max(-ax + p.r, p.x)); p.y = min(ay - p.r, max(-ay + p.r + .03, p.y)); }); }
    const sx = -ax * 1.0, sy = ay * 1.06; this.sun0 = [sx, sy]; this.lay = L.map((p, i) => { const z = DEPTH[i]; let dx = sx - .25 - p.x, dy = sy + .1 - p.y; const d = hypot(dx, dy); dx = dx / d * .55 - .75 * .45; dy = dy / d * .55 + .52 * .45; const e = hypot(dx, dy), k = Math.sqrt(1 - SUNZ[i] ** 2); return { sx: p.x, sy: p.y, x: p.x * (1 - z), y: p.y * (1 - z), z, r: p.r * (1 - z), sr: p.r, L: [dx / e * k, dy / e * k, SUNZ[i]] }; }); if (!this.fl) this.cam = this.goal(this.wi); this.place();
  }
  goal(w) { if (w < 0) return { x: 0, y: 0, z: 1, r: 0 }; const p = this.lay[w], R = min(.39, this.F * .44), d = p.r / R; return { x: p.x, y: p.y, z: p.z + d, r: p.z }; }
  focus(wi, instant) { if (wi !== this.wi || instant) { this.wi = wi; if (!this.lay && this.css) this.layout(...this.css); if (wi >= 0) this.sharp(wi); if (!this.lay) return; if (instant) { this.fl = null; this.cam = this.goal(wi); this.fw = wi >= 0 ? 1 : 0; this.fo.fill(0); if (wi >= 0) this.fo[wi] = 1; this.place(); } else this.fl = { a: { ...this.cam }, w: this.fw, t: 0, fo: this.fo.slice() }; } }
  get flying() { return !!this.fl; }
  fly(dt) {
    const f = this.fl; f.t += dt / FLY; const u = min(1, f.t), e = u < .5 ? 8 * u ** 4 : 1 - 8 * (1 - u) ** 4, b = this.goal(this.wi), a = f.a, ar = this.wi < 0 ? a.r : a.r === 0 && f.w < .5 ? b.r : a.r, br = this.wi < 0 ? a.r : b.r, da = max(.02, a.z - ar), db = max(.02, b.z - br), D = exp(lerp(log(da), log(db), e)), k = ss(.15, .7, abs(log(da / db))), m = abs(da - db) < 1e-4 ? e : lerp(e, (da - D) / (da - db), k), dx = b.x - a.x, dy = b.y - a.y, arc = sin(PI * m) * .10, hop = sin(PI * e) * (1 - k);
    this.cam = { x: a.x + dx * m - dy * arc, y: a.y + dy * m + dx * arc, z: lerp(ar, br, e) + D * (1 + 1.1 * hop * min(1, hypot(dx, dy) * 2.5)), r: this.wi < 0 ? lerp(a.r, 0, e) : lerp(ar, br, e) }; this.fw = lerp(f.w, this.wi >= 0 ? 1 : 0, e) - (this.wi >= 0 && f.w > .5 ? .5 * hop : 0); for (let i = 0; i < NW; i++) this.fo[i] = lerp(f.fo[i], i === this.wi ? 1 : 0, e); if (u >= 1) { this.fl = null; this.cam = b; this.fw = this.wi >= 0 ? 1 : 0; }
  }
  place() { const c = this.cam, t = this.t; for (let i = 0; i < NW; i++) { const p = this.lay[i], d = c.z - p.z, k = 1 / max(d, .06), P = this.P[i], b = this.fw * (1 - this.fo[i]); P[0] = this.F / 2 + (p.x - c.x) * k * (1 + .62 * b); P[1] = .5 + (p.y - c.y) * k * (1 + .5 * b); P[2] = d > .09 || i === this.wi && d > .03 ? p.r * k * (1 - .5 * b) : 0; P[3] = d; const y = .075 * sin(t * .13 + i * 1.7), q = .045 * sin(t * .097 + i * 2.9); this.sway[i] = [cos(y), sin(y), cos(q), sin(q)]; } }
  // local → towards the viewer, and back (the same as LC in the shader)
  view(w, p) { const [c, s, k, q] = this.sway[w], x = c * p[0] + s * p[2], z = -s * p[0] + c * p[2]; return [x, k * p[1] + q * z, -q * p[1] + k * z]; }
  local(w, n) { const [c, s, k, q] = this.sway[w], a = k * n[2] + q * n[1]; return [c * n[0] - s * a, k * n[1] - q * n[2], s * n[0] + c * a]; }
  cs() { return this.css || [this.g.gl.drawingBufferWidth, this.g.gl.drawingBufferHeight]; }
  project(i) { if (!this.lay) this.layout(...this.cs()); const [w, h] = this.cs(), W = floor(i / 6), P = this.P[W], n = this.view(W, SITE[i % 6]), x = (P[0] + n[0] * P[2]) * h, y = (1 - P[1] - n[1] * P[2]) * h; return [x, y, P[2] > 0 && n[2] > 0 && x > -20 && y > -20 && x < w + 20 && y < h + 20, P[2] * h * .34]; }
  projectWorld(wi) { if (!this.lay) this.layout(...this.cs()); const h = this.cs()[1], P = this.P[wi]; return [P[0] * h, (1 - P[1]) * h, P[2] * h]; }
  pick(x, y) {
    if (!this.lay) this.layout(...this.cs()); const h = this.cs()[1], X = x / h, Y = 1 - y / h; let w = -1, bd = 1e9; for (let i = 0; i < NW; i++) { const P = this.P[i]; if (P[2] > 0 && P[3] < bd && hypot(X - P[0], Y - P[1]) <= P[2] * (this.wi < 0 ? 1.12 : 1)) { w = i; bd = P[3]; } } if (w < 0 || w !== this.wi) return { world: w, prov: -1 };
    const P = this.P[w], dx = (X - P[0]) / P[2], dy = (Y - P[1]) / P[2], q = wrap(this.local(w, [dx, dy, Math.sqrt(max(0, 1 - dx * dx - dy * dy))]), w + 1); let b = -9, k = 0; SITE.forEach((s, j) => { const d = q[0] * s[0] + q[1] * s[1] + q[2] * s[2]; if (d > b) { b = d; k = j; } }); return { world: w, prov: w * 6 + k };
  }
  set(o) {
    if (o.me !== undefined) this.me = o.me; if (o.owner) for (let i = 0; i < 60; i++) { const c = o.owner[i], k = i * 4; if (c) { const l = lin(c); this.ot.set(l, k); if (this.oc[k + 3] < .02) this.oc.set(l, k); } this.ot[k + 3] = c ? 1 : 0; } if (o.owner) this.own = o.owner.slice();
    const S = this.st; if (o.hover !== undefined) for (let i = 0; i < 60; i++) S[i * 4] = i === o.hover ? 1 : 0; if (o.sel !== undefined) for (let i = 0; i < 60; i++) S[i * 4 + 1] = i === o.sel ? 1 : 0; if (o.alert) for (let i = 0; i < 60; i++) S[i * 4 + 2] = o.alert.includes(i) ? 1 : 0; if (o.locked) for (let i = 0; i < 60; i++) S[i * 4 + 3] = o.locked[i] ? 1 : 0; if (o.worlds) for (let i = 0; i < NW; i++) this.wt[i] = o.worlds[i] ? 1 : .16; if (!this.shown) this.snap();
  }
  snap() { this.oc.set(this.ot); this.sc.set(this.st); this.wl.set(this.wt); }
  size(W, H) {
    const g = this.g, f = this.hdr ? 'RGBA16F' : 'RGBA8'; if (this.hd && this.hd.w === W && this.hd.h === H) return; if (this.hd) { this.hd.free(); this.bl.forEach(t => t.free()); } this.hd = g.target(W, H, f); this.bl = []; let w = W, h = H; for (let i = 0; i < 6; i++) { w = max(2, round(w / 2)); h = max(2, round(h / 2)); this.bl.push(g.target(w, h, f)); }
    const want = min(2048, max(1024, Math.ceil(H * .39 * 3.5 / 512) * 512)); if (!this.hi || this.hi.s !== want) { if (this.hi) this.drop3(this.hi); this.hi = this.set3(want, 2, want * 2); this.slot = [{ w: -1, mix: 0 }, { w: -1, mix: 0 }]; this.q = this.q.filter(j => j[0] !== 'hi'); if (this.job && this.job[0] === 'hi') this.job = null; if (this.wi >= 0) this.sharp(this.wi); }
  }
  draw(dt, W, H) {
    const g = this.g, gl = g.gl, T2 = gl.TEXTURE_2D, TA = gl.TEXTURE_2D_ARRAY; dt = min(dt, .1); if (this.key !== W + '/' + H + '/' + this.panel) this.layout(W, H); this.shown = 1; this.t += dt; if (this.fl) this.fly(dt); this.place(); this.start(); this.size(W, H); this.paint(); if (this.wi >= 0 && this.q.length) this.paint(); g.bind(null);
    const k = 1 - exp(-dt * 7), kc = 1 - exp(-dt * 4); for (let i = 0; i < 240; i++) { this.oc[i] += (this.ot[i] - this.oc[i]) * kc; this.sc[i] += (this.st[i] - this.sc[i]) * k; } for (let i = 0; i < NW; i++) { this.wl[i] += (this.wt[i] - this.wl[i]) * kc; if (this.vis[i] > 0) this.vis[i] = min(1, this.vis[i] + dt * 1.6); } for (const s of this.slot) if (s.ok) s.mix = min(1, s.mix + dt * 2.6);
    // the picture
    const ord = this.P.map((p, i) => i).sort((a, b) => this.P[a][3] - this.P[b][3]), uP = new Float32Array(40), uL = new Float32Array(40), uR = new Float32Array(40), fw = this.fw; ord.forEach((w, j) => { const p = this.P[w]; uP.set([p[0] * H, p[1] * H, this.vis[w] > 0 ? p[2] * H : 0, w], j * 4); }); for (let w = 0; w < NW; w++) { uL.set([...this.lay[w].L, this.wl[w] * this.vis[w] ** 2], w * 4); uR.set(this.sway[w], w * 4); }
    const q = this.wi >= 0 ? this.wi : this.last ?? 0; if (this.wi >= 0) this.last = this.wi; const PQ = this.P[q], Lq = this.lay[q].L, le = hypot(Lq[0], Lq[1]), sf = [PQ[0] + Lq[0] / le * .58, PQ[1] + Lq[1] / le * .58], so = [this.F / 2 + this.sun0[0], .5 + this.sun0[1]], sx = lerp(so[0], sf[0], ss(.3, 1, fw)), sy = lerp(so[1], sf[1], ss(.3, 1, fw)); let sv = 1; for (const p of this.P) if (p[2] > 0) sv *= ss(p[2] * .98, p[2] * 1.03 + .02, hypot(p[0] - sx, p[1] - sy)); this.sv = lerp(this.sv ?? sv, sv, k);
    g.bind(this.hd); let p = g.use(this.pr.main); gl.uniform4fv(p.u.uP, uP); gl.uniform4fv(p.u.uL, uL); gl.uniform4fv(p.u.uR, uR); gl.uniform4fv(p.u.uO, this.oc); gl.uniform4fv(p.u.uS, this.sc); gl.uniform1fv(p.u.uCl, SPIN.map(s => (s * this.t * .35) % 1)); gl.uniform4f(p.u.uSun, sx * H, sy * H, this.slot[0].mix, this.slot[1].mix); gl.uniform1f(p.u.uSunV, this.sv);
    const m = this.P[9], gr = m[2] * m[3] / (m[3] + .05); gl.uniform4f(p.u.uG, (m[0] + m[2] * .62) * H, (m[1] + m[2] * .5) * H, max(1, gr * 1.7 * H), m[2] > 0 ? max(this.vis[9] ** 2, 1e-4) : 0); gl.uniform4f(p.u.uV, W, H, this.slot[0].w, this.slot[1].w); gl.uniform4f(p.u.uT, this.t, fw, this.cam.x + .02 * sin(this.t * .05), this.cam.y + .02 * cos(this.t * .04));
    g.tex(p, 'uA', 0, TA, this.lo.A); g.tex(p, 'uB', 1, TA, this.lo.B); g.tex(p, 'uC', 2, TA, this.lo.C); g.tex(p, 'uA2', 3, TA, this.hi.A); g.tex(p, 'uB2', 4, TA, this.hi.B); g.tex(p, 'uC2', 5, TA, this.hi.C); g.tex(p, 'uN', 6, T2, this.grain); g.tex(p, 'uSky', 7, T2, this.sky); g.fs();
    this.lanes(W, H, uP);
    // bloom
    const B = this.bl; let src = this.hd; p = g.use(this.pr.down); B.forEach((t, i) => { g.bind(t); g.tex(p, 'uX', 0, T2, src.tex); gl.uniform4f(p.u.uK, .5 / src.w, .5 / src.h, i ? 0 : 1, 0); g.fs(); src = t; }); p = g.use(this.pr.up); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = B.length - 1; i > 0; i--) { g.bind(B[i - 1]); g.tex(p, 'uX', 0, T2, B[i].tex); gl.uniform4f(p.u.uK, 1 / B[i].w, 1 / B[i].h, .72, 0); g.fs(); } gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); p = g.use(this.pr.out); g.tex(p, 'uX', 0, T2, this.hd.tex); g.tex(p, 'uY', 1, T2, B[0].tex); gl.uniform4f(p.u.uK, (this.t * 60 | 0) % 64 * 5.588, 0, 0, 0); g.fs(); this.end();
  }
  lanes(W, H, uP) {
    const g = this.g, gl = g.gl, E = new Float32Array(60), F = new Float32Array(60), K = new Float32Array(60), I = new Float32Array(60), p = g.use(this.pr.lane), px = max(1, H / 1000), fade = lerp(1, .42, this.fw);
    LANES.forEach(([a, b], n) => { const wa = floor(a / 6), wb = floor(b / 6), A = this.P[wa], B = this.P[wb], na = this.view(wa, SITE[a % 6]), nb = this.view(wb, SITE[b % 6]), ra = A[2] || this.lay[wa].r / max(A[3], .06), rb = B[2] || this.lay[wb].r / max(B[3], .06), x0 = A[0] + na[0] * ra, y0 = A[1] + na[1] * ra, x1 = B[0] + nb[0] * rb, y1 = B[1] + nb[1] * rb, dx = x1 - x0, dy = y1 - y0, d = hypot(dx, dy) || 1, s = (n % 2 ? 1 : -1) * .10, o = .55; E.set([x0 * H, y0 * H, x1 * H, y1 * H], n * 4); F.set([(x0 + dx * .3 - dy * s + na[0] * ra * o) * H, (y0 + dy * .3 + dx * s + na[1] * ra * o) * H, (x1 - dx * .3 - dy * s + nb[0] * rb * o) * H, (y1 - dy * .3 + dx * s + nb[1] * rb * o) * H], n * 4);
      const oa = this.own && this.own[a], ob = this.own && this.own[b], both = oa && oa === ob, br = both ? !this.me || oa === this.me ? 1 : .45 : 0, i = a * 4, v = min(this.vis[wa], this.vis[wb]) * min(this.wl[wa], this.wl[wb]) * fade; this.lk[n] += (br - this.lk[n]) * .08; const t = this.lk[n]; for (let c = 0; c < 3; c++) K[n * 4 + c] = lerp([.42, .60, .82][c], this.oc[i + c] * 1.25 + .12, t) * v; K[n * 4 + 3] = t; I[n * 4] = wa; I[n * 4 + 1] = wb; });
    gl.uniform4fv(p.u.uE, E); gl.uniform4fv(p.u.uF, F); gl.uniform4fv(p.u.uK, K); gl.uniform4fv(p.u.uP, uP); gl.uniform4fv(p.u.uW, I); gl.uniform4f(p.u.uV, W, H, 12 * px, 1.35 * px); gl.uniform2f(p.u.uTm, this.t, this.fw); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(g.vao0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, SEG * 2 + 2, LANES.length); gl.disable(gl.BLEND);
  }
  free() { const g = this.g, gl = g.gl; this.drop3(this.lo); if (this.hi) this.drop3(this.hi); if (this.hd) { this.hd.free(); this.bl.forEach(t => t.free()); } gl.deleteTexture(this.grain); gl.deleteTexture(this.sky); gl.deleteFramebuffer(this.fb); for (const p of [...Object.values(this.pr), ...this.ps, ...this.pc]) if (p) gl.deleteProgram(p.p); g.cur = null; this.hd = this.hi = this.lay = null; this.q = []; }
}
