// ---------------------------------------------------------------- GLSL. FRAME holds everything shared by all passes.
const FRAME = `
layout(std140) uniform Frame {
  mat4 uVP, uInvVP, uPrevVP, uView, uProj, uInvProj, uSh0, uSh1, uSh2;
  vec4 uCam;      // camera world position, time
  vec4 uSunDir;   // direction to the active light, 1 by day 0 by night
  vec4 uSunCol;   // direct light colour, wetness
  vec4 uAmbUp, uAmbHor, uAmbGnd;  // hemisphere light. w: camera sky exposure, murk, lightning
  vec4 uFog;      // density, height fog, underwater, haze tint amount
  vec4 uFogCol;   // biome haze colour, volumetric strength
  vec4 uRes;      // internal size and its inverse
  vec4 uMisc;     // frame index, jitter x, jitter y, cascade count
  vec4 uCas;      // cascade radii, shadow texel
  vec4 uHeld;     // light carried by the player
  vec4 uTrueSun;  // real sun direction, star visibility
  vec4 uMoon;     // moon direction, aurora
  vec4 uWx;       // rain, snow, cloud cover, wind
  vec4 uPlayer;   // feet position relative to camera, far radius
  vec4 uCld;      // cloud shadow map: centre, 1/size. w: exposure at the lowest level
};
#define PI 3.14159265
`;
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler3D; precision highp sampler2DShadow; precision highp sampler2D;
` + FRAME + `
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 toLin(vec3 c){ return c*(c*(c*.305306011+.682171111)+.012522878); }
vec2 skyUV(vec3 d){ float l=asin(clamp(d.y,-1.,1.)); return vec2(atan(d.z,d.x)/(2.*PI)+.5, .5+.5*sign(l)*sqrt(abs(l)/(PI*.5))); }
`;
const NOISEFN = `
uniform sampler3D uNoise;
float cover(vec2 p){ vec2 q=p*.00052+vec2(uCam.w*.0011,uCam.w*.0003); float a=textureLod(uNoise,vec3(q,.1),0.).r, b=textureLod(uNoise,vec3(q*2.7+.37,.45),0.).r; float c=a*.68+b*.32; return smoothstep(.66-uWx.z*.44,.88-uWx.z*.3,c); }
`;
const COVFN = `
uniform sampler2D uCov; float cloudShade(vec3 wp){ vec2 p=wp.xz+uSunDir.xz/max(uSunDir.y,.12)*(265.-wp.y); return 1.-texture(uCov,(p-uCld.xy)*uCld.z+.5).r*(.62+.2*uWx.x)*smoothstep(.03,.2,uSunDir.y); }
`;
const SHADOWFN = `
uniform highp sampler2DShadow uShadow;
float shTap(vec3 s,vec2 o){ return texture(uShadow,vec3(s.xy+o,s.z)); }
int cascade(vec3 P){ float d=length(P); return d<uCas.x?0:(uMisc.w>1.5&&d<uCas.y)?1:(uMisc.w>2.5&&d<uCas.z)?2:-1; }
vec3 shPos(vec3 P,int c){ vec4 s=(c==0?uSh0:c==1?uSh1:uSh2)*vec4(P,1.); return s.xyz; }
float shadow1(vec3 P){ int c=cascade(P); if(c<0) return 1.; vec3 s=shPos(P,c); return shTap(s,vec2(0)); }
float sunShadow(vec3 P,vec3 N,float rnd){
  int c=cascade(P); if(c<0) return 1.; float tx=(c==0?uCas.x:c==1?uCas.y:uCas.z)*2.*uCas.w; float sl=clamp(1.-dot(N,uSunDir.xyz),0.,1.);
  vec3 s=shPos(P+N*tx*(1.+2.2*sl)+uSunDir.xyz*tx*.4,c); float a=rnd*6.2832, r=0.; float rad=(c==0?2.1:c==1?1.35:1.)*uCas.w*.5;
  for(int i=0;i<SHN;i++){ float f=(float(i)+.5)/float(SHN); a+=2.39996; r+=shTap(s,vec2(cos(a),sin(a))*sqrt(f)*rad); }
  r/=float(SHN); float d=length(P), last=uMisc.w>2.5?uCas.z:uMisc.w>1.5?uCas.y:uCas.x; return mix(r,1.,smoothstep(last*.82,last,d));
}`;
const LIGHTFN = `
uniform sampler2D uSky;
vec3 ambient(vec3 n){ return n.y>0.?mix(uAmbHor.rgb,uAmbUp.rgb,n.y):mix(uAmbHor.rgb,uAmbGnd.rgb,-n.y); }
float ggx(vec3 N,vec3 V,vec3 L,float r){ vec3 H=normalize(V+L); float a=r*r, a2=a*a, nh=max(dot(N,H),0.), nl=max(dot(N,L),0.), nv=max(dot(N,V),.001), d=nh*nh*(a2-1.)+1.; float k=(r+1.)*(r+1.)/8.; return min(a2/(PI*d*d+1e-5)/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k))*nl,40.); }
vec3 heldLight(vec3 P,vec3 N){ vec3 q=P-uPlayer.xyz-vec3(0.,uHeld.w,0.); float d=length(q); float f=max(0.,1.-d/15.); return uHeld.rgb*f*f*(.45+.55*max(0.,dot(N,-q/max(d,.01)))); }
vec3 blockLight(vec3 l){ float m=max(l.r,max(l.g,l.b)); if(m<.01) return vec3(0.); vec3 c=(l+.10)/(m+.10); return c*mix(c,vec3(1.),.35)*(pow(m,2.6)*1.25+m*m*m*m*m*m*.9); }
`;
const VSDECODE = `
layout(location=0) in uvec4 aD; uniform vec4 uO; // section origin relative to the camera, unit scale
vec3 decode(){ return vec3(uvec3(aD.x,aD.x>>10,aD.x>>20)&1023u)*uO.w-16.*uO.w; }
vec3 wind(vec3 p,uint wave,vec3 wp){
  if(wave==0u) return p; float t=uCam.w, g=.35+.65*(.5+.5*sin(wp.x*.045+wp.z*.03-t*.9))+uWx.w; 
  if(wave==1u){ p+=vec3(sin(t*1.7+wp.x*.9+wp.y*.7),sin(t*1.3+wp.z*.8)*.5,cos(t*1.5+wp.z*.9+wp.y*.6))*.035*g; }
  else { p.xz+=vec2(sin(t*2.1+wp.x*.8+wp.z*.35)+.4*sin(t*4.7+wp.x*2.),cos(t*1.8+wp.z*.7))*.075*g+vec2(.05,.02)*g; vec3 d=p-uPlayer.xyz; float k=max(0.,1.-length(d.xz)/1.1)*step(abs(d.y),1.6); p.xz+=normalize(d.xz+.001)*k*.42; p.y-=k*.28; }
  return p; }
`;
const GLS = {};
GLS.chunkV = COMMON + VSDECODE + `
out vec3 vP; out vec2 vUV; out vec4 vL; out float vAO; out vec3 vT; flat out uvec4 vF; // layer, normal, material, flags
void main(){
  vec3 p=decode()+uO.xyz; uint b=aD.y; uint nr=(b>>9)&7u; vec3 wp=p+uCam.xyz; 
#ifdef FAR
  vec3 w=wp; vUV=nr==0u?vec2(-w.z,-w.y):nr==1u?vec2(w.z,-w.y):nr==2u?w.xz:nr==3u?vec2(w.x,-w.z):nr==4u?vec2(w.x,-w.y):vec2(-w.x,-w.y);
#else
  vUV=vec2((b>>12)&31u,(b>>17)&31u)/16.; p=wind(p,(b>>22)&3u,wp);
#endif
  vL=vec4(uvec4(aD.z,aD.z>>8,aD.z>>16,aD.z>>24)&255u)/255.; vAO=float(aD.x>>30)/3.; uint t=aD.w; vT=toLin(vec3((t>>11)&31u,(t>>5)&63u,t&31u)/vec3(31,63,31));
  vF=uvec4(b&511u,nr,(b>>24)&15u,b>>28); vP=p; gl_Position=uVP*vec4(p,1.);
}`;
const TB = `
const vec3 NN[8]=vec3[8](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1),vec3(0,1,0),vec3(0,.6,0));
const vec3 TT[8]=vec3[8](vec3(0,0,-1),vec3(0,0,1),vec3(1,0,0),vec3(1,0,0),vec3(1,0,0),vec3(-1,0,0),vec3(1,0,0),vec3(1,0,0));
const vec3 BT[8]=vec3[8](vec3(0,-1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1),vec3(0,-1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,1));
`;
GLS.chunkF = COMMON + NOISEFN + COVFN + SHADOWFN + LIGHTFN + TB + `
uniform sampler2DArray uAlb,uNrm; uniform sampler2D uMask;
in vec3 vP; in vec2 vUV; in vec4 vL; in float vAO; in vec3 vT; flat in uvec4 vF; layout(location=0) out vec4 oC;
float caustic(vec2 p){ float t=uCam.w*.6; vec2 q=p*.55; float a=textureLod(uNoise,vec3(q*.11+t*.012,t*.05),0.).g, b=textureLod(uNoise,vec3(q*.13-t*.015+.5,t*.04+.3),0.).g; float c=1.-abs(a-b)*7.; return pow(max(c,0.),4.); }
void main(){
#ifdef FAR
  { ivec2 cc=ivec2(floor((vP.xz+uCam.xz-NN[vF.y].xz*.05)/32.)); if(texelFetch(uMask,ivec2(cc.x&63,cc.y&63),0).r>.5) discard; }
#endif
  uint ni=vF.y, mat=vF.z; float dist=length(vP); vec3 V=-vP/dist, Ng=NN[ni]; float ly=float(vF.x); vec2 uv=vUV, dx=dFdx(uv), dy=dFdy(uv);
#ifdef POM
  if(dist<18.&&ni<6u&&mat!=7u&&mat!=6u&&mat!=2u){ vec3 vt=vec3(dot(V,TT[ni]),dot(V,BT[ni]),dot(V,Ng)); float amp=.055*smoothstep(18.,9.,dist); vec2 st=-vt.xy/max(vt.z,.22)*amp/14.; float h=1., s=0.; float hh=textureGrad(uNrm,vec3(uv,ly),dx,dy).a; for(int i=0;i<14&&hh<h;i++){ uv+=st; h-=1./14.; s=hh; hh=textureGrad(uNrm,vec3(uv,ly),dx,dy).a; } }
#endif
#ifdef CUT
  if(ni>5u){ float e=min(.12,.006*sqrt(max(1.,max(dot(dx,dx),dot(dy,dy))*16384.))); uv=clamp(uv,e,1.-e); }
#endif
  vec4 a=textureGrad(uAlb,vec3(uv,ly),dx,dy); float em=0.;
#ifdef CUT
  float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))*16384.)); if(a.a*(1.+lod*(ni>5u?.14:.3))<.42) discard; if(mat==4u) em=.75;
#else
  em=1.-a.a;
#endif
  vec4 nm=textureGrad(uNrm,vec3(uv,ly),dx,dy); vec3 alb=a.rgb; 
  if((vF.w&1u)!=0u){ float mx=max(alb.r,max(alb.g,alb.b)), mn=min(alb.r,min(alb.g,alb.b)); 
#ifdef CUT
    alb*=vT*2.1;
#else
    float m=1.-smoothstep(.035,.12,mx-mn); alb=mix(alb,alb*vT*2.15,m);
#endif
  }
  { vec3 mp=vP+uCam.xyz; vec4 n0=textureLod(uNoise,mp*.02,0.);
#ifdef LITE
    float mv=n0.b;
#else
    float mv=n0.b*.65+textureLod(uNoise,mp*.061+.3,0.).b*.35;
#endif
    alb*=.74+mv*.52; if(ni<6u&&mat!=3u&&(vF.w&8u)==0u){ alb=mix(alb,alb*vec3(1.06,.99,.9),(n0.r-.5)*.9); } }
  vec3 N=Ng; float fade=smoothstep(90.,20.,dist); vec2 nx=(nm.xy*2.-1.)*fade; if(ni<6u) N=normalize(Ng+TT[ni]*nx.x+BT[ni]*nx.y); else { N=normalize(vec3(nx.x*.3,1.,nx.y*.3)); }
  float rough=mix(1.,nm.b,.4+.6*fade), metal=mat==3u?1.:0., sky=vL.x, ao=mix(.32,1.,vAO); ao*=ao*.3+.7;
#ifdef FAR
  sky=1.;
#endif
  vec3 wp=vP+uCam.xyz; bool wet=(vF.w&8u)!=0u; 
  float rainy=uSunCol.w*smoothstep(.8,.95,sky)*max(Ng.y,.25); if(rainy>.01&&!wet&&ni<6u){ float pud=smoothstep(.5,.66,textureLod(uNoise,vec3(wp.xz*.021,.7),0.).r+nm.a*-.12+.06)*step(.9,Ng.y)*rainy; alb*=mix(1.,.62,rainy); rough=mix(rough,rough*.5,rainy); rough=mix(rough,.03,pud); vec2 rp=vec2(sin(wp.x*9.+uCam.w*7.),cos(wp.z*8.-uCam.w*6.))*.015*uWx.x; N=normalize(mix(N,Ng+vec3(rp.x,0.,rp.y),pud)); }
  float rnd=ign(gl_FragCoord.xy+mod(uMisc.x,32.)*5.588); float gate=smoothstep(.02,.25,sky); float nl=dot(N,uSunDir.xyz); bool fol=mat==2u||mat==1u&&ni>5u;
  float sh=gate; if(gate>0.&&(nl>0.||fol)){ sh*=sunShadow(vP,ni>5u?uSunDir.xyz:Ng,rnd); sh*=cloudShade(wp); }
  vec3 sun=uSunCol.rgb*sh; vec3 li=vec3(0.); 
  if(fol){ float tr=pow(max(dot(-V,uSunDir.xyz),0.),5.); float wrap=mat==2u?.5+.5*max(nl,0.):.62; if(ni<6u) wrap=.38+.5*max(nl,0.); float fd=mat==1u?smoothstep(16.,70.,dist):0.; li+=sun*wrap*(1.-fd*.34)+sun*vec3(1.05,1.1,.5)*tr*1.5*(mat==2u?1.:.7)*(1.-fd*.6); }
  else li+=sun*max(nl,0.);
  float sk=sky*sky; vec3 amb=ambient(N)*sk*ao+uAmbGnd.w*sk*vec3(.6,.7,1.); vec3 bl=blockLight(vL.yzw)*(.55+.45*ao); if(mat!=2u) bl*=.82+.36*N.y*.5+.18*dot(N,V); 
  // light bounced from sunlit ground
  amb+=uSunCol.rgb*sk*sky*max(uSunDir.y,0.)*.055*(1.-Ng.y*.6)*ao*vec3(1.,.93,.78);
  if(wet){ float dep=max(0.,63.-wp.y); vec3 ab=exp(-dep*vec3(.17,.045,.03)); sun*=ab; li*=ab*(.55+1.9*caustic(wp.xz+uSunDir.xz*dep)*smoothstep(.0,.3,uSunDir.y)); amb*=ab*vec3(.7,1.,1.1); rough=.4; }
  li+=amb+bl+heldLight(vP,N)+vec3(.0065,.0075,.011);
  vec3 col=alb*(1.-metal*.85)*li; vec3 F0=mix(vec3(.04),alb,metal);
  if(rough<.75||metal>.5){ vec3 R=reflect(-V,N); float fr=pow(1.-max(dot(N,V),0.),5.); vec3 F=F0+(max(vec3(1.-rough),F0)-F0)*fr; vec3 env=textureLod(uSky,skyUV(vec3(R.x,max(R.y,.01),R.z)),rough*4.).rgb*sk*step(-.2,R.y); env=mix(env,amb,smoothstep(.2,.7,rough)); col+=F*env*ao*(1.-rough*.6)+F*(bl+heldLight(vP,N))*.6*metal; if(nl>0.) col+=F0*0.+mix(vec3(.04),alb,metal)*sun*ggx(N,V,uSunDir.xyz,max(rough,.12)); }
  if(mat==5u&&sh>.1){ float g=h12(floor(uv*64.)+floor(wp.xz)*7.); vec3 hv=normalize(V+uSunDir.xyz+vec3(g-.5,0.,fract(g*7.)-.5)*1.2); col+=sun*step(.965,g)*pow(max(dot(N,hv),0.),40.)*3.*smoothstep(40.,8.,dist); }
  if(mat==7u){ float t=uCam.w*.12; vec2 q=wp.xz*.16+(ni==2u?vec2(0):vec2(0,wp.y*.2+uCam.w*.35)); float n=textureLod(uNoise,vec3(q+t*.05,t*.11),0.).r, n2=textureLod(uNoise,vec3(q*2.3-t*.07,t*.17+.4),0.).r; float k=smoothstep(.35,.75,n*.6+n2*.4); col=mix(vec3(1.35,.13,.012),vec3(4.4,1.25,.14),k*k)*(.5+.75*a.r); em=0.; }
  if(em>.012){ float pu=mat==4u?.85+.15*sin(uCam.w*1.6+wp.x+wp.z):1.; col+=toLin(alb)*0.+alb*em*em*pu*(mat==4u?1.15:2.9); }
  float direct=clamp(lum(alb*sun*max(nl,0.))/max(lum(col),1e-4),0.,1.); oC=vec4(col,1.-direct*.85); if(em>.3||mat==7u) oC.a=0.;
}`;
GLS.itemV = COMMON + `
layout(location=0) in uvec4 aD; uniform mat4 uM; uniform float uHand; out vec3 vP; out vec2 vUV; flat out uvec4 vF; out vec3 vT; out float vAO; 
void main(){ vec3 p=vec3(uvec3(aD.x,aD.x>>10,aD.x>>20)&1023u)/16.-1.5; vec4 q=uM*vec4(p,1.); vP=q.xyz; uint b=aD.y; vUV=vec2((b>>12)&31u,(b>>17)&31u)/16.; vF=uvec4(b&511u,(b>>9)&7u,(b>>24)&15u,b>>28); vAO=float(aD.x>>30)/3.; uint t=aD.w; vT=toLin(vec3((t>>11)&31u,(t>>5)&63u,t&31u)/vec3(31,63,31)); gl_Position=(uHand>.5?uProj:uVP)*q; if(uHand>.5&&uHand<1.5) gl_Position.z=gl_Position.z*.02-gl_Position.w*.97; }`;
GLS.itemF = COMMON + NOISEFN + COVFN + SHADOWFN + LIGHTFN + TB + `
uniform sampler2DArray uAlb,uNrm; uniform mat4 uM; uniform float uHand; uniform vec4 uEL; in vec3 vP; in vec2 vUV; flat in uvec4 vF; in vec3 vT; in float vAO; out vec4 oC;
void main(){ float ly=float(vF.x); vec2 uv=vF.y>5u?clamp(vUV,.012,.988):vUV; vec4 a=texture(uAlb,vec3(uv,ly)); uint mat=vF.z; float em=0.;
#ifdef CUT
  if(a.a<.4) discard; if(mat==4u) em=.75;
#else
  if(mat==6u){ if(a.a<.15) a.rgb*=.6; } else em=1.-a.a;
#endif
  vec4 nm=texture(uNrm,vec3(vUV,ly)); vec3 alb=a.rgb; if((vF.w&1u)!=0u){ float m=1.-smoothstep(.035,.12,max(alb.r,max(alb.g,alb.b))-min(alb.r,min(alb.g,alb.b))); alb=mix(alb,alb*vT*2.15,m); }
  uint ni=vF.y; mat3 R=mat3(uM); vec2 nx=nm.xy*2.-1.; vec3 N=normalize(R*(ni<6u?NN[ni]+TT[ni]*nx.x+BT[ni]*nx.y:vec3(0,1,0))); vec3 P=vP; if(uHand>.5){ mat3 iv=transpose(mat3(uView)); P=iv*vP; N=iv*N; }
  vec3 V=normalize(-P); 
  float sky=uEL.x, sk=sky*sky; float sh=smoothstep(.02,.25,sky)*sunShadow(P,N,ign(gl_FragCoord.xy))*cloudShade(P+uCam.xyz); vec3 li=uSunCol.rgb*sh*(mat==1u||mat==2u?.6:max(dot(N,uSunDir.xyz),0.))+ambient(N)*sk+blockLight(uEL.yzw)+heldLight(P,N)*(uHand>.5?.35:1.)+vec3(.007,.008,.012); vec3 col=alb*li*mix(.6,1.,vAO); float met=mat==3u?1.:0.; vec3 F0=mix(vec3(.04),alb,met); col+=F0*uSunCol.rgb*sh*ggx(N,V,uSunDir.xyz,max(nm.b,.15)); if(met>.5) col+=alb*textureLod(uSky,skyUV(reflect(-V,N)*vec3(1,sign(reflect(-V,N).y),1)),3.).rgb*sk; col+=alb*em*em*(mat==4u?1.2:2.9); oC=vec4(col,uHand>.5?0.:.8); }`;
GLS.shadowV = COMMON + VSDECODE + `
uniform mat4 uLP; out vec2 vUV; flat out float vLy; out float vA;
void main(){ vec3 p=decode()+uO.xyz; uint b=aD.y; vUV=vec2((b>>12)&31u,(b>>17)&31u)/16.; vLy=float(b&511u); p=wind(p,(b>>22)&3u,p+uCam.xyz); gl_Position=uLP*vec4(p,1.); gl_Position.z=max(gl_Position.z,-gl_Position.w); }`;
GLS.shadowF = `#version 300 es
precision mediump float; void main(){}`;
GLS.shadowCutF = `#version 300 es
precision highp float; precision highp sampler2DArray; uniform sampler2DArray uAlb; in vec2 vUV; flat in float vLy; void main(){ if(texture(uAlb,vec3(vUV,vLy)).a<.35) discard; }`;
// entities and held items: chamfered boxes with bones
GLS.entV = COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in uvec4 aM; uniform mat4 uBone[20]; uniform mat4 uLP; uniform float uHand;
out vec3 vP,vN,vO; out vec3 vC; flat out vec3 vM;
void main(){ mat4 b=uBone[aM.w]; vec4 p=b*vec4(aP,1.); vP=p.xyz; vN=mat3(b)*aN; vO=aP; vC=toLin(aC.rgb); vM=vec3(aM.xyz)/255.;
#ifdef DEPTH
  gl_Position=uLP*p;
#else
  gl_Position=(uHand>.5?uProj:uVP)*p; if(uHand>.5&&uHand<1.5) gl_Position.z=gl_Position.z*.02-gl_Position.w*.97;
#endif
}`;
GLS.entF = COMMON + NOISEFN + COVFN + SHADOWFN + LIGHTFN + `
in vec3 vP,vN,vO; in vec3 vC; flat in vec3 vM; uniform vec4 uEL; uniform vec4 uFlash; uniform float uHand,uFade; layout(location=0) out vec4 oC;
void main(){
  if(uFade>0.&&ign(gl_FragCoord.xy)<uFade) discard;
  vec3 N=normalize(vN), P=vP;  if(uHand>.5){ P=(transpose(mat3(uView))*vP); N=transpose(mat3(uView))*N; } vec3 V=normalize(-P); float rough=vM.x, em=vM.y, fur=vM.z; vec3 alb=vC;
  if(fur>.01){ float n=textureLod(uNoise,vO*vec3(1.9,.7,1.9)*.9,0.).r, n2=textureLod(uNoise,vO*vec3(4.,1.6,4.)+.3,0.).g; alb*=1.+(n-.5)*fur*.9+(n2-.5)*fur*.6; N=normalize(N+vec3(n-.5,n2-.5,n-n2)*fur*.7); }
  float sky=uEL.x, sk=sky*sky; float nl=dot(N,uSunDir.xyz), sh=smoothstep(.02,.25,sky); if(sh>0.) sh*=sunShadow(P,N,ign(gl_FragCoord.xy+mod(uMisc.x,32.)*5.588))*cloudShade(P+uCam.xyz);
  vec3 sun=uSunCol.rgb*sh, li=sun*(max(nl,0.)+fur*.18*max(0.,nl+.4)); li+=ambient(N)*sk+blockLight(uEL.yzw)*(.8+.3*N.y)+heldLight(P,N)*(uHand>.5?.35:1.)+vec3(.007,.008,.012); vec3 col=alb*li;
  float met=step(rough,.3)*(1.-em); vec3 F0=mix(vec3(.04),alb,met); vec3 R=reflect(-V,N); float fr=pow(1.-max(dot(N,V),0.),4.); col+=(F0+fr*(1.-rough)*.5)*textureLod(uSky,skyUV(vec3(R.x,abs(R.y),R.z)),rough*5.).rgb*sk*(1.-rough*.8)+F0*sun*ggx(N,V,uSunDir.xyz,max(rough,.16))+F0*(blockLight(uEL.yzw)+heldLight(P,N))*met;
  col+=fr*.12*fur*(ambient(N)*sk+sun*.3); col+=alb*em*em*3.6; col=mix(col,uFlash.rgb*(.3+lum(li)),uFlash.a); oC=vec4(col,.8); if(uHand>.5) oC.a=0.;
}`;
GLS.fsV = `#version 300 es
out vec2 vUV; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUV=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;
// atmosphere
GLS.skyF = COMMON + `
in vec2 vUV; out vec4 oC; uniform float uPow;
const float Re=6360e3, Ra=6420e3; const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6), bO=vec3(.65e-6,1.881e-6,.085e-6)*1.4;
float hit(vec3 o,vec3 d,float r){ float b=dot(o,d), c=dot(o,o)-r*r, e=b*b-c; return e<0.?-1.:-b+sqrt(e); }
vec3 scatter(vec3 d,vec3 s,float haze){ vec3 o=vec3(0,Re+400.,0); float bM=4e-6*(1.+haze*6.); float t=hit(o,d,Ra); float b=dot(o,d), c=dot(o,o)-Re*Re, e=b*b-c; if(d.y<0.&&e>0.){ float g=-b-sqrt(e); if(g>0.) t=min(t,g); } const int N=18; float mu=dot(d,s), pR=.0597*(1.+mu*mu), g=.78, pM=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5); vec3 oR=vec3(0.), R=vec3(0.), M=vec3(0.), MS=vec3(0.); float dR=0., dM=0.; float pt=0.; 
  for(int i=0;i<N;i++){ float f=(float(i)+1.)/float(N); float nt=t*f*f; float dt=nt-pt; vec3 p=o+d*(pt+dt*.5); pt=nt; float h=max(length(p)-Re,0.); float hr=exp(-h/8000.)*dt, hm=exp(-h/1200.)*dt; dR+=hr*.5; dM+=hm*.5; float lt=hit(p,s,Ra), lr=0., lm=0.; float pb=dot(p,s), pc=dot(p,p)-Re*Re, pe=pb*pb-pc; float vis=(pb<0.&&pe>0.)?smoothstep(0.,1.,exp(-(sqrt(pe))*3e-6)):1.; float lp=0.; for(int j=0;j<5;j++){ float q=(float(j)+1.)/5.; float n=lt*q*q; float l=n-lp; float hh=max(length(p+s*(lp+l*.5))-Re,0.); lp=n; lr+=exp(-hh/8000.)*l; lm+=exp(-hh/1200.)*l; }
    vec3 tau=bR*(dR+lr)+bM*1.1*(dM+lm)+bO*(dR+lr); vec3 T=exp(-tau)*vis; R+=T*hr; M+=T*hm; vec3 tv=exp(-(bR+bO)*dR-bM*1.1*dM); MS+=tv*(hr*bR+hm*bM)*exp(-bR*lr*.35-bO*lr); dR+=hr*.5; dM+=hm*.5; }
  float up=smoothstep(-.14,.12,s.y); return R*bR*pR+M*bM*pM+MS*.022*up; }
void main(){ float az=(vUV.x-.5)*2.*PI, q=vUV.y*2.-1., l=sign(q)*q*q*PI*.5; vec3 d=vec3(cos(l)*cos(az),sin(l),cos(l)*sin(az)); float haze=uWx.z*.6+uFog.w*.5; d.y=max(d.y,-.02); d=normalize(d); vec3 c=scatter(d,uTrueSun.xyz,haze)*24.; { float gg=lum(c); c=max(mix(vec3(gg),c,1.22),0.)*mix(1.28,1.,smoothstep(.0,.9,gg)); } vec3 m=scatter(d,uMoon.xyz,0.)*.075*vec3(.6,.8,1.25)*smoothstep(.06,-.12,uTrueSun.y); c+=m+vec3(.0016,.0024,.0052)*smoothstep(.1,-.1,uTrueSun.y);
  float g=lum(c); c=mix(c,vec3(g)*vec3(.82,.9,1.),clamp(uWx.z*1.1-.25,0.,.85))*mix(1.,.5,uWx.x); c=mix(c,uFogCol.rgb*g*1.6,uFog.w*smoothstep(.5,0.,abs(d.y))); c+=uAmbGnd.w*.25; oC=vec4(c,1.); }`;
GLS.cloudF = COMMON + NOISEFN + `
uniform sampler2D uSky,uDepth; in vec2 vUV; out vec4 oC;
float dens(vec3 p,float c,float h,bool det){ float s=smoothstep(0.,.16,h)*smoothstep(1.,.38,h); float d=c*s; if(d<=0.) return 0.; vec3 q=p*.0062+vec3(uCam.w*.004,0.,0.); vec4 n=textureLod(uNoise,q,0.); d-=(1.-n.r)*.42; if(det) d-=(1.-textureLod(uNoise,q*3.3,0.).g)*.24*(1.-d); return clamp(d*2.4,0.,1.); }
void main(){
  vec4 far=uInvVP*vec4(vUV*2.-1.,1.,1.); vec3 d=normalize(far.xyz/far.w); oC=vec4(0,0,0,1);
  if(d.y<.012) return; if(texture(uDepth,vUV).r<1.) { if(texture(uDepth,vUV+uRes.zw*4.).r<1.&&texture(uDepth,vUV-uRes.zw*4.).r<1.) return; }
  const float A=232., H=118.; float cy=uCam.y; float t0=(A-cy)/d.y, t1=(A+H-cy)/d.y; if(cy>A){ t0=0.; } if(t0>7200.) return; t1=min(t1,t0+900.); float st=(t1-t0)/float(CLN); float t=t0+st*ign(gl_FragCoord.xy+mod(uMisc.x,32.)*5.588);
  vec3 L=uSunDir.xyz; float mu=dot(d,L); float ph=mix(.0796*(1.-.49)/pow(1.+.49-1.4*mu,1.5),.0796*(1.-.09)/pow(1.09+.6*mu,1.5),.45)*4.2+.18; vec3 sunC=uSunCol.rgb*1.35; vec3 amb=uAmbUp.rgb*.75+uAmbHor.rgb*.35+uAmbGnd.w; float T=1.; vec3 S=vec3(0.); float fd=0., fw=0.;
  for(int i=0;i<CLN;i++){ vec3 p=uCam.xyz+d*t; float h=(p.y-A)/H; float c=cover(p.xz); if(c>.01){ float de=dens(p,c,h,true); if(de>.01){ float od=0.; for(int j=1;j<=4;j++){ vec3 q=p+L*float(j*j)*5.; float hh=(q.y-A)/H; if(hh<1.) od+=dens(q,cover(q.xz),hh,false)*float(j)*1.0; } float be=exp(-od*.55)+.28*exp(-od*.12); float po=1.-exp(-de*3.); vec3 l=sunC*be*ph*mix(1.,po,.55)*1.7+amb*(.55+.6*h); float e=exp(-de*st*.055); S+=T*(1.-e)*l; fd+=t*T*(1.-e); fw+=T*(1.-e); T*=e; if(T<.02) break; } } t+=st; }
  if(fw>0.){ float D=fd/fw; float f=exp(-D*D*2.4e-7); vec3 sk=textureLod(uSky,skyUV(d),0.).rgb; S=mix(sk*(1.-T),S,f); } T=mix(1.,T,smoothstep(.012,.06,d.y)); S*=smoothstep(.012,.06,d.y); oC=vec4(S,T);
}`;
GLS.aoF = COMMON + `
uniform sampler2D uDepth; in vec2 vUV; out vec4 oC;
vec3 vp(vec2 u){ float z=texture(uDepth,u).r; vec4 p=uInvProj*vec4(vec3(u,z)*2.-1.,1.); return p.xyz/p.w; }
void main(){ float z=texture(uDepth,vUV).r; vec3 P=vp(vUV); if(z>=1.||z<.031||-P.z>90.){ oC=vec4(1.,0.,0.,1.); return; } vec2 e=uRes.zw; vec3 r=vp(vUV+vec2(e.x,0))-P, l=P-vp(vUV-vec2(e.x,0)), u=vp(vUV+vec2(0,e.y))-P, d=P-vp(vUV-vec2(0,e.y)); vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
  float a=ign(gl_FragCoord.xy+mod(uMisc.x,16.)*5.588)*6.2832, o=0.; float R=.95; float rs=R*uProj[1][1]*.5/-P.z; rs=min(rs,.22); for(int i=0;i<AON;i++){ float f=(float(i)+.6)/float(AON); a+=2.39996; vec2 q=vec2(cos(a)*uRes.w/uRes.z*uRes.x/uRes.y*0.+cos(a)*uRes.y/uRes.x,sin(a))*f*rs; vec3 s=vp(vUV+q)-P; float L=length(s); o+=max(0.,dot(N,s)/max(L,.02)-.12)*smoothstep(R*1.7,R*.5,L); }
  o=1.-o/float(AON)*1.9; oC=vec4(clamp(o,0.,1.)*mix(1.,1.,0.),0.,0.,1.); oC.r=mix(oC.r,1.,smoothstep(50.,90.,-P.z)); }`;
GLS.volF = COMMON + NOISEFN + COVFN + SHADOWFN + `
uniform sampler2D uDepth; in vec2 vUV; out vec4 oC;
void main(){ float z=texture(uDepth,vUV).r; vec4 p=uInvVP*vec4(vec3(vUV,z)*2.-1.,1.); vec3 P=p.xyz/p.w; float D=length(P); vec3 d=P/D; bool uw=uFog.z>.5; float M=min(D,uw?46.:VMAX); float st=M/float(VLN), t=st*ign(gl_FragCoord.xy+mod(uMisc.x,32.)*5.588); vec3 S=vec3(0.); float mu=dot(d,uSunDir.xyz), g=.62; float ph=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)+.03; float T=1.;
  for(int i=0;i<VLN;i++){ vec3 q=d*t; vec3 w=q+uCam.xyz; float s=shadow1(q); float de; if(uw){ float dep=max(0.,63.-w.y); float c=textureLod(uNoise,vec3((w.xz+uSunDir.xz*dep)*.045+uCam.w*.01,uCam.w*.05),0.).r; s*=exp(-dep*.05)*smoothstep(.42,.72,c)*2.4; de=.045; } else { float n=textureLod(uNoise,w*vec3(.011,.02,.011)+vec3(uCam.w*.004,0.,0.),0.).r; de=(uFog.y*exp(-max(w.y-61.,0.)*.055)*(.35+1.3*n)+uFogCol.w*.0024)*smoothstep(-60.,20.,w.y); s*=mix(1.,cloudShade(w),.8); } float e=exp(-de*st); S+=T*(1.-e)*s; T*=e; t+=st; }
  oC=vec4(S*uSunCol.rgb*ph*(uw?1.4:2.6)*(uw?vec3(.35,.85,1.):vec3(1.)),T); }`;
GLS.resolveF = COMMON + NOISEFN + `
uniform sampler2D uCol,uDepth,uSky,uClouds,uAO,uVol; in vec2 vUV; layout(location=0) out vec4 oC;
float lin(float z){ return uProj[3][2]/(z*2.-1.+uProj[2][2]); }
float star(vec3 d){ vec3 q=d*180., c=floor(q); float r=0.; vec3 f=fract(q)-.5; float h=h12(c.xy+c.z*37.7); if(h>.985){ float s=smoothstep(.32,.0,length(f+vec3(h12(c.yz)-.5,h12(c.zx)-.5,h12(c.xy+3.)-.5)*.5)); r=s*(.4+3.*pow(fract(h*917.),6.))*(.75+.25*sin(uCam.w*2.+h*400.)); } return r; }
vec3 aurora(vec3 d){ if(d.y<.08||uMoon.w<.01) return vec3(0.); vec3 c=vec3(0.); for(int i=0;i<12;i++){ float h=1.+float(i)*.09; vec2 p=d.xz/d.y*h; float n=textureLod(uNoise,vec3(p*.045+vec2(uCam.w*.0012,0.),uCam.w*.006),0.).r; float r=pow(max(0.,1.-abs(n-.52)*13.),2.); c+=mix(vec3(.1,1.,.55),vec3(.55,.2,1.),float(i)/12.)*r*exp(-float(i)*.16); } return c*.05*uMoon.w*smoothstep(.08,.35,d.y); }
void main(){
  float z=texture(uDepth,vUV).r; vec4 p=uInvVP*vec4(vec3(vUV,z)*2.-1.,1.); vec3 P=p.xyz/p.w; float D=length(P); vec3 d=P/D; vec3 col; bool uw=uFog.z>.5;
  vec3 skyF=textureLod(uSky,skyUV(normalize(vec3(d.x,max(d.y,.015),d.z))),0.).rgb;
  if(z>=1.){ col=textureLod(uSky,skyUV(d),0.).rgb; float hz=smoothstep(-.01,.04,d.y); float m=dot(d,uTrueSun.xyz); vec3 disc=vec3(0.); disc+=smoothstep(.99955,.99972,m)*uSunCol.rgb*uSunDir.w*14.; disc+=pow(max(m,0.),900.)*uSunCol.rgb*uSunDir.w*.35;
    float mm=dot(d,uMoon.xyz); if(mm>.9985){ vec3 x=normalize(cross(uMoon.xyz,vec3(0,0,1))), y=cross(x,uMoon.xyz); vec2 q=vec2(dot(d,x),dot(d,y))/.0365; float r=length(q); if(r<1.){ float cr=textureLod(uNoise,vec3(q*.21+.2,.3),0.).r*.7+textureLod(uNoise,vec3(q*.55,.6),0.).g*.3; float li=smoothstep(-.35,.6,q.x*.55+sqrt(1.-r*r)*.8); disc+=mix(vec3(.38,.42,.52),vec3(1.,.97,.9),smoothstep(.35,.65,cr))*li*1.1*(uTrueSun.w*.85+.15); } } disc+=pow(max(mm,0.),220.)*vec3(.05,.07,.11)*uTrueSun.w;
    float mw=0.; if(uTrueSun.w>.01){ vec3 a=normalize(vec3(.4,.35,.85)); float b=dot(d,a); float n=textureLod(uNoise,d*1.3,0.).r*.6+textureLod(uNoise,d*3.1,0.).r*.4; mw=exp(-b*b*16.)*smoothstep(.32,.85,n); disc+=(star(d)+star(d.zxy*1.7)*.5)*uTrueSun.w*vec3(.85,.93,1.1)*(.6+mw)+mw*vec3(.018,.02,.036)*uTrueSun.w; disc+=aurora(d); }
    col+=disc*hz; vec4 c=texture(uClouds,vUV); col=col*c.a+c.rgb;
#ifndef CLOUD3D
    if(d.y>.02&&uCam.y<232.){ vec3 w=uCam.xyz+d*(250.-uCam.y)/d.y; float k=cover(w.xz)*smoothstep(.02,.16,d.y); float k2=cover(w.xz+uSunDir.xz*60.); vec3 cc=uSunCol.rgb*(.55-.35*k2)+uAmbUp.rgb*.9+uAmbHor.rgb*.3; col=mix(col,cc,k*.93); }
#endif
    if(uw) D=80.; }
  else { vec4 c=texture(uCol,vUV); float ao=1.;
#ifdef SSAO
    float zl=lin(z), w=0., s=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 u=vUV+vec2(i,j)*uRes.zw*2.; float dz=abs(lin(texture(uDepth,u).r)-zl); float k=exp(-dz*4./(1.+zl*.05))+1e-4; s+=texture(uAO,u).r*k; w+=k; } ao=s/w;
#endif
    col=c.rgb*mix(1.,ao,c.a); }
  float vis=uAmbUp.w; 
  if(uw){ vec3 ab=exp(-D*vec3(.16,.052,.038)*(1.+uAmbHor.w*2.)); vec3 sc=(uAmbUp.rgb*.35+uSunCol.rgb*max(uSunDir.y,.05)*.12)*mix(vec3(.05,.38,.5),vec3(.16,.26,.09),uAmbHor.w)*vis; col=col*ab+sc*(1.-exp(-D*.05)); }
  else if(z<1.){ float R=uPlayer.w; float f=1.-exp(-pow(D*uFog.x,1.35)); f=max(f,smoothstep(R*.72,R*.98,D)); float hf=1.-exp(-D*uFog.y*.33*exp(-max(uCam.y+P.y*.5-62.,0.)*.05)); vec3 fc=mix(skyF,uFogCol.rgb*lum(skyF)*1.7,uFog.w); float k=max(f,hf)*vis; col=mix(col,fc,clamp(k,0.,1.)); }
#ifdef VOL
  { vec4 v=vec4(0.); float w=0.; float zl=lin(z); for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 u=vUV+(vec2(i,j)-.5)*uRes.zw*2.; float dz=abs(lin(texture(uDepth,u).r)-zl); float k=1./(.02+dz/(1.+zl*.1)); v+=texture(uVol,u)*k; w+=k; } v/=w; col+=v.rgb; }
#endif
  oC=vec4(col,1.); }`;
// water and glass
GLS.waterV = COMMON + VSDECODE + `
out vec3 vP; out vec4 vL; flat out uint vN; flat out uint vX; 
void main(){ vec3 p=decode()+uO.xyz; uint n=(aD.y>>9)&7u; vec3 w=p+uCam.xyz; vX=aD.w>>16; if(n==2u&&(vX&16u)==0u){ float t=uCam.w; p.y+=(sin(w.x*.7+t*1.3)+sin(w.z*.8-t*1.1)+sin((w.x+w.z)*.45+t*.9))*.022-.02; } vP=p; vN=n; vL=vec4(uvec4(aD.z,aD.z>>8,aD.z>>16,aD.z>>24)&255u)/255.; gl_Position=uVP*vec4(p,1.); }`;
GLS.waterF = COMMON + NOISEFN + COVFN + SHADOWFN + LIGHTFN + TB + `
uniform sampler2D uCol,uDepth,uMask; in vec3 vP; in vec4 vL; flat in uint vN; flat in uint vX; out vec4 oC;
float lin(float z){ return uProj[3][2]/(z*2.-1.+uProj[2][2]); }
float wave(vec2 p){ float a=0., w=1., s=0., f=.55, t=uCam.w*.95; vec2 q=p; for(int i=0;i<WVN;i++){ float an=float(i)*2.399; vec2 d=vec2(cos(an),sin(an)); float x=dot(d,q)*f+t*(1.+float(i)*.17); float e=exp(sin(x)-1.); a+=e*w; s+=w; q-=d*e*cos(x)*w*.36; w*=.8; f*=1.23; } return a/s; }
void main(){
#ifdef FAR
  { ivec2 cc=ivec2(floor((vP.xz+uCam.xz)/32.)); if(texelFetch(uMask,ivec2(cc.x&63,cc.y&63),0).r>.5) discard; }
#endif
  float D=length(vP); vec3 V=-vP/D; vec3 wp=vP+uCam.xyz; vec3 Ng=NN[vN]; vec3 N=Ng; float foamF=0.; bool fall=(vX&32u)!=0u;
  if(vN==2u){ vec2 p=wp.xz; if((vX&16u)!=0u){ float a=float(vX&15u)/16.*6.2832; p-=vec2(cos(a),sin(a))*uCam.w*1.6; foamF=.25; } float e=.05+D*.004; float h=wave(p), hx=wave(p+vec2(e,0.)), hz=wave(p+vec2(0.,e)); float k=(.34+uWx.w*.3+uWx.x*.2)/(1.+D*.012); N=normalize(vec3((h-hx)/e*k,1.,(h-hz)/e*k)); if(uWx.x>.05){ vec2 r=p*3.; vec2 c=floor(r); float ph=fract(uCam.w*1.4+h12(c)); vec2 o=fract(r)-.5; float rr=length(o); N.xz+=o/max(rr,.05)*sin((rr-ph*.6)*40.)*smoothstep(.12,.0,abs(rr-ph*.6))*.25*uWx.x*(1.-ph)*smoothstep(30.,8.,D); N=normalize(N);} }
  else if(vN<6u){ float n=textureLod(uNoise,vec3((wp.x+wp.z)*.35,wp.y*.09+uCam.w*.32,.2),0.).r; N=normalize(Ng+vec3(n-.5,0.,n-.5)*.5); foamF=smoothstep(.45,.75,n)*.75+.12; }
  bool back=dot(Ng,V)<0.; if(back) N=-N; vec2 su=gl_FragCoord.xy*uRes.zw; float z0=lin(gl_FragCoord.z), zs=lin(texture(uDepth,su).r); float th=max(zs-z0,0.);
  vec2 off=(uView*vec4(N-(back?-Ng:Ng),0.)).xy*min(th,3.)*.13/max(z0*.12,1.); vec2 ru=clamp(su+off,vec2(.002),vec2(.998)); float zr=lin(texture(uDepth,ru).r); if(zr<z0){ ru=su; zr=zs; } float path=max(zr-z0,0.)*D/z0; vec3 refr=texture(uCol,ru).rgb;
  float sk=vL.x*vL.x; float gate=smoothstep(.05,.3,vL.x); float sh=gate*sunShadow(vP,Ng,ign(gl_FragCoord.xy+mod(uMisc.x,32.)*5.588))*cloudShade(wp); float murk=uAmbHor.w;
  vec3 col;
  if(!back){ vec3 ab=exp(-path*mix(vec3(.42,.105,.072),vec3(.55,.32,.6),murk)); vec3 sc=(uSunCol.rgb*sh*max(uSunDir.y,.0)*.17+uAmbUp.rgb*sk*.30+blockLight(vL.yzw)*.1)*mix(vec3(.03,.32,.42),vec3(.13,.19,.05),murk); col=refr*ab+sc*(1.-exp(-path*.22)); }
  else col=refr;
  float cosi=max(dot(N,V),0.); float F=.02+.98*pow(1.-cosi,5.); vec3 R=reflect(-V,N); 
  if(back){ float k=1.-1.77*(1.-cosi*cosi); if(k<0.) F=1.; else F=max(F,pow(1.-sqrt(k),3.)); vec3 uc=(uAmbUp.rgb*.35+uSunCol.rgb*max(uSunDir.y,.05)*.12)*mix(vec3(.05,.38,.5),vec3(.16,.26,.09),murk)*(.75+.5*max(0.,V.y*-1.)); col=mix(col,uc,clamp(F,0.,1.)); }
  else { R.y=abs(R.y); vec3 env=textureLod(uSky,skyUV(R),0.).rgb; if(R.y>.03){ vec2 cp=wp.xz+R.xz/R.y*200.; float c=cover(cp)*smoothstep(.03,.15,R.y); env=mix(env,uSunCol.rgb*.42+uAmbUp.rgb*.8,c*.8); } env*=sk;
#ifdef SSR
    { vec3 vp=(uView*vec4(vP,1.)).xyz, vr=(uView*vec4(R,0.)).xyz; float st=.35+D*.018, t=st*ign(gl_FragCoord.xy+mod(uMisc.x,32.)*5.588)+.05; float hit=0.; vec2 hu=vec2(0.); for(int i=0;i<SSR;i++){ vec3 q=vp+vr*t; if(q.z>-.1) break; vec4 c=uProj*vec4(q,1.); vec2 u=c.xy/c.w*.5+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) break; float zz=lin(texture(uDepth,u).r); float dz=-q.z-zz; if(dz>0.&&dz<st*2.6+.4){ float a=t-st,b=t; for(int k=0;k<4;k++){ float m=(a+b)*.5; vec3 e=vp+vr*m; vec4 g=uProj*vec4(e,1.); vec2 w=g.xy/g.w*.5+.5; if(-e.z>lin(texture(uDepth,w).r)){ b=m; hu=w; } else a=m; } if(hu==vec2(0.)) hu=u; vec2 ed=smoothstep(vec2(0.),vec2(.08),hu)*smoothstep(vec2(1.),vec2(.92),hu); hit=ed.x*ed.y*(texture(uDepth,hu).r<1.?1.:0.); break; } t+=st; st*=1.13; } if(hit>0.) env=mix(env,texture(uCol,hu).rgb,hit); }
#endif
    col=mix(col,env,F); vec3 Ns=normalize(vec3(N.x,N.y*1.,N.z)); col+=uSunCol.rgb*sh*ggx(Ns,V,uSunDir.xyz,.085)*.09*(1.+uSunDir.w); 
    float fo=foamF; if(vN==2u){ float e=smoothstep(.34,.0,path*abs(V.y))*.85; float n=textureLod(uNoise,vec3(wp.xz*.32+N.xz*.2,uCam.w*.03),0.).r; fo=max(fo*smoothstep(.45,.65,n),e*smoothstep(.36,.62,n+e*.2)); } vec3 fc=(uSunCol.rgb*sh*(.45+.4*max(uSunDir.y,0.))+uAmbUp.rgb*sk*.9+blockLight(vL.yzw)*.4); col=mix(col,fc*.85,clamp(fo,0.,1.)*.85); }
  if(uFog.z<.5){ float RR=uPlayer.w; float f=1.-exp(-pow(D*uFog.x,1.35)); f=max(f,smoothstep(RR*.72,RR*.98,D)); float hf=1.-exp(-D*uFog.y*.33*exp(-max(uCam.y+vP.y*.5-62.,0.)*.05)); vec3 sf=textureLod(uSky,skyUV(normalize(vec3(-V.x,.015,-V.z))),0.).rgb; sf=mix(sf,uFogCol.rgb*lum(sf)*1.7,uFog.w); col=mix(col,sf,clamp(max(f,hf)*uAmbUp.w,0.,1.)); }
  else { vec3 sc=(uAmbUp.rgb*.35+uSunCol.rgb*max(uSunDir.y,.05)*.12)*mix(vec3(.05,.38,.5),vec3(.16,.26,.09),murk)*uAmbUp.w; col=col*exp(-D*vec3(.09,.03,.022))+sc*(1.-exp(-D*.05)); }
  oC=vec4(col,1.); }`;
GLS.alphaF = COMMON + NOISEFN + COVFN + SHADOWFN + LIGHTFN + TB + `
uniform sampler2DArray uAlb,uNrm; in vec3 vP; in vec2 vUV; in vec4 vL; in float vAO; in vec3 vT; flat in uvec4 vF; out vec4 oC;
void main(){ uint ni=vF.y; vec2 uv=vUV; if(vF.x==${tid('ice')}u&&ni==2u){ vec2 w=(vP+uCam.xyz).xz; uv=w*.21+(textureLod(uNoise,vec3(w*.021,.3),0.).rg-.5)*.6; } vec4 a=texture(uAlb,vec3(uv,float(vF.x))); vec4 nm=texture(uNrm,vec3(uv,float(vF.x))); vec3 N=normalize(NN[ni]+TT[ni]*(nm.x*2.-1.)*.5+BT[ni]*(nm.y*2.-1.)*.5); float D=length(vP); vec3 V=-vP/D; if(dot(N,V)<0.) N=-N; float sk=vL.x*vL.x; float sh=smoothstep(.02,.25,vL.x)*sunShadow(vP,NN[ni],ign(gl_FragCoord.xy)); vec3 li=uSunCol.rgb*sh*(.25+.75*max(dot(N,uSunDir.xyz),0.))+ambient(N)*sk+blockLight(vL.yzw)+heldLight(vP,N); vec3 col=a.rgb*li; float F=.04+.96*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); vec3 env=textureLod(uSky,skyUV(vec3(R.x,abs(R.y),R.z)),1.).rgb*sk; float al=clamp(a.a+F,0.,1.); col=mix(col*a.a,env,F)+uSunCol.rgb*sh*ggx(N,V,uSunDir.xyz,.12)*.05; float f=(1.-exp(-pow(D*uFog.x,1.35)))*uAmbUp.w; col=mix(col,textureLod(uSky,skyUV(vec3(-V.x,.02,-V.z)),0.).rgb*al,f); oC=vec4(col,al); }`;
// particles: instanced quads
GLS.partV = COMMON + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aT; // position,size | colour,alpha | layer or -kind, u, v, light
out vec2 vUV; out vec4 vC; flat out vec3 vT; out vec3 vP;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); vec3 r=vec3(uView[0].x,uView[1].x,uView[2].x), u=vec3(uView[0].y,uView[1].y,uView[2].y); vec3 p=aP.xyz-uCam.xyz; float rot=aT.y*6.28; if(aT.x<0.){ vec2 q=c-.5; q=mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*q; p+=(r*q.x+u*q.y)*aP.w; } else p+=(r*(c.x-.5)+u*(c.y-.5))*aP.w; vUV=aT.x<0.?c:aT.yz+c*.22; vC=aC; vT=vec3(aT.x,aT.w,0.); vP=p; gl_Position=uVP*vec4(p,1.); }`;
GLS.partF = COMMON + `
uniform sampler2DArray uAlb; uniform sampler2D uDepth; in vec2 vUV; in vec4 vC; flat in vec3 vT; in vec3 vP; out vec4 oC;
float lin(float z){ return uProj[3][2]/(z*2.-1.+uProj[2][2]); }
void main(){ vec3 li=vec3(vT.y)*(uAmbUp.rgb+uSunCol.rgb*.45)+uHeld.rgb*max(0.,1.-length(vP)/12.)*.4+.01; vec4 c=vC; float k=-vT.x;
  if(k<.5){ vec4 a=texture(uAlb,vec3(vUV,vT.x)); if(a.a<.02) discard; c.rgb*=a.rgb; c.rgb*=li; }
  else { float r=length(vUV-.5)*2.; if(r>1.) discard; if(k<1.5){ c.a*=smoothstep(1.,.2,r); c.rgb*=li; } else if(k<2.5){ c.a*=smoothstep(1.,.0,r); c.rgb*=c.a; c.a=0.; } else if(k<3.5){ vec2 q=abs(vUV-.5); if(q.x+q.y*.5>.42) discard; c.rgb*=li; } else { c.a*=pow(1.-r,2.); c.rgb*=c.a*3.; c.a=0.; } }
#ifndef BASIC
  if(k>.5&&k<2.5){ float d=lin(texture(uDepth,gl_FragCoord.xy*uRes.zw).r)-lin(gl_FragCoord.z); c*=k<1.5?vec4(1,1,1,clamp(d*2.,0.,1.)):vec4(clamp(d*2.,0.,1.)); }
#endif
  if(k<1.5||(k>2.5&&k<3.5)) c.rgb*=c.a;
#ifdef BASIC
  vec3 q=c.rgb/max(c.a,.35)*uCld.w*.76; q=(q*(2.51*q+.03))/(q*(2.43*q+.59)+.14); c.rgb=pow(clamp(q,0.,1.),vec3(1./2.2))*max(c.a,.35);
#endif
  oC=c; }`;
GLS.rainV = COMMON + `
uniform sampler2D uTop; out vec2 vUV; out float vA; flat out float vS;
void main(){ int id=gl_InstanceID; float a=h12(vec2(id,1.7)), b=h12(vec2(id,9.1)), c=h12(vec2(id,4.3)); float sn=uWx.y>uWx.x?1.:0.; float sp=mix(19.,1.7,sn); vec3 q=vec3(a*30.,c*24.-uCam.w*sp*(.8+.4*b),b*30.); q.x+=mix(uCam.w*2.5,sin(uCam.w*.8+a*40.)*.8+uCam.w*.9,sn); q.z+=sn*cos(uCam.w*.7+b*40.)*.8; vec3 p=mod(q-uCam.xyz,vec3(30.,24.,30.))-vec3(15.,11.,15.); vec3 w=p+uCam.xyz; float h=texelFetch(uTop,ivec2(int(floor(w.x))&63,int(floor(w.z))&63),0).r*255.; vA=w.y<h+1.?0.:1.; vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); vec3 r=vec3(uView[0].x,uView[1].x,uView[2].x), u=vec3(uView[0].y,uView[1].y,uView[2].y); if(sn>.5) p+=(r*(k.x-.5)+u*(k.y-.5))*(.05+.05*c); else p+=normalize(vec3(-p.z,0.,p.x))*(k.x-.5)*.018+vec3(.13,1.,0.)*(k.y-.5)*.75; vA*=smoothstep(15.,9.,length(p.xz))*step(c,max(uWx.x,uWx.y)); vUV=k; vS=sn; gl_Position=vA>0.?uVP*vec4(p,1.):vec4(2.,2.,2.,1.); }`;
GLS.rainF = COMMON + `
in vec2 vUV; in float vA; flat in float vS; out vec4 oC; void main(){ vec3 l=uAmbUp.rgb*1.1+uAmbHor.rgb*.5+uSunCol.rgb*.12+uHeld.rgb*.1; float a=vS>.5?smoothstep(.5,.2,length(vUV-.5))*.9:(1.-abs(vUV.x-.5)*2.)*smoothstep(0.,.3,vUV.y)*.32; l*=vS>.5?.8:.7;
#ifdef BASIC
  l*=uCld.w*.76; l=pow(clamp((l*(2.51*l+.03))/(l*(2.43*l+.59)+.14),0.,1.),vec3(1./2.2));
#endif
  oC=vec4(l,1.)*a*vA; }`;
// selection box and cracks
GLS.boxV = COMMON + `uniform vec3 uA,uB; out vec3 vL3; const vec3 C[8]=vec3[8](vec3(0,0,0),vec3(1,0,0),vec3(1,0,1),vec3(0,0,1),vec3(0,1,0),vec3(1,1,0),vec3(1,1,1),vec3(0,1,1)); const int I[36]=int[36](0,1,5,0,5,4, 1,2,6,1,6,5, 2,3,7,2,7,6, 3,0,4,3,4,7, 4,5,6,4,6,7, 3,2,1,3,1,0);
void main(){ vec3 c=C[I[gl_VertexID]]; vL3=c; gl_Position=uVP*vec4(mix(uA,uB,c),1.); gl_Position.z-=.0006*gl_Position.w; }`;
// uFull: for stairs, which eighths of the block are solid. Lines go only where the shape really has an edge.
GLS.boxF = COMMON + `uniform vec3 uA,uB,uO; uniform float uCrack; uniform int uFull; in vec3 vL3; out vec4 oC;
bool full(ivec3 c){ return all(greaterThanEqual(c,ivec3(0)))&&all(lessThan(c,ivec3(2)))&&((uFull>>(c.x+c.y*2+c.z*4))&1)==1; }
vec2 hh(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5); }
void main(){ vec3 s=uB-uA; vec3 e=min(vL3,1.-vL3)*s; vec3 a=abs(vL3-.5); vec2 q,u; if(a.x>.4999){ q=e.yz; u=vL3.zy; } else if(a.y>.4999){ q=e.xz; u=vL3.xz; } else { q=e.xy; u=vL3.xy; } float w=max(.012,fwidth(min(q.x,q.y))*1.2); float l=1.-smoothstep(w*.5,w,min(q.x,q.y));
  if(uFull>0){ vec3 P=(mix(uA,uB,vL3)-uO)*2.; ivec3 n=a.x>.4999?ivec3(vL3.x>.5?1:-1,0,0):a.y>.4999?ivec3(0,vL3.y>.5?1:-1,0):ivec3(0,0,vL3.z>.5?1:-1); ivec3 k=clamp(ivec3(floor(P-vec3(n)*.25)),ivec3(0),ivec3(1)); if(full(k+n)) discard; float d=9.;
    for(int i=0;i<3;i++){ if(n[i]!=0) continue; float f=P[i]-float(k[i]); ivec3 g=k; g[i]+=f>.5?1:-1; if(!full(g)||full(g+n)) d=min(d,min(f,1.-f)*.5); } vec3 r=fwidth(P); w=max(.012,max(r.x,max(r.y,r.z))*.6); l=1.-smoothstep(w*.5,w,d); u=(n.x!=0?P.zy:n.y!=0?P.xz:P.xy)*.5; }
  float al=l*.75; vec3 c=vec3(.0); 
  if(uCrack>0.){ vec2 p=u*4.5, g=floor(p); float f1=9.,f2=9.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=g+vec2(i,j); float d=length(o+hh(o)-p); if(d<f1){ f2=f1; f1=d; } else f2=min(f2,d); } float cr=1.-smoothstep(.02,.07+uCrack*.08,f2-f1); cr*=smoothstep(uCrack*.95+.08,uCrack*.95-.12,length(u-.5)*1.35); al=max(al,cr*.82); } oC=vec4(c,al); }`;
// temporal anti-aliasing, bloom, exposure, final grade
GLS.taaF = COMMON + `
uniform sampler2D uCol,uHist,uDepth; uniform float uReset; in vec2 vUV; out vec4 oC;
vec3 yc(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 rg(vec3 c){ return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); }
vec3 tm(vec3 c){ return c/(1.+lum(c)); } vec3 itm(vec3 c){ return c/max(1.-lum(c),1e-3); }
vec3 hist(vec2 uv){ vec2 s=uRes.xy, p=uv*s, c=floor(p-.5)+.5, f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2; vec2 t0=(c-1.)/s, t3=(c+2.)/s, t12=(c+w2/w12)/s; vec3 r=texture(uHist,vec2(t12.x,t0.y)).rgb*w12.x*w0.y+texture(uHist,vec2(t0.x,t12.y)).rgb*w0.x*w12.y+texture(uHist,t12).rgb*w12.x*w12.y+texture(uHist,vec2(t3.x,t12.y)).rgb*w3.x*w12.y+texture(uHist,vec2(t12.x,t3.y)).rgb*w12.x*w3.y; float w=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; return max(r/w,0.); }
void main(){ vec2 e=uRes.zw; vec3 c=tm(min(texture(uCol,vUV).rgb,vec3(60.))), m1=vec3(0.), m2=vec3(0.); float zc=1.; vec2 zo=vec2(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=vec2(i,j)*e; vec3 s=yc(tm(min(texture(uCol,vUV+o).rgb,vec3(60.)))); m1+=s; m2+=s*s; if((i+j&1)==0){ float z=texture(uDepth,vUV+o).r; if(z<zc){ zc=z; zo=o; } } } m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.));
  vec2 pu=vUV; if(zc>.031){ vec4 p=uInvVP*vec4((vUV+zo)*2.-1.,zc*2.-1.,1.); p/=p.w; vec4 q=uPrevVP*vec4(p.xyz,1.); pu=q.xy/q.w*.5+.5-zo; } 
  if(uReset>.5||pu.x<0.||pu.y<0.||pu.x>1.||pu.y>1.){ oC=vec4(itm(c),1.); return; } vec3 h=yc(tm(hist(pu))); vec3 lo=m1-sd*1.25, hi=m1+sd*1.25; vec3 cc=(lo+hi)*.5, ex=(hi-lo)*.5+1e-4, dv=h-cc, r=abs(dv/ex); float mr=max(r.x,max(r.y,r.z)); if(mr>1.) h=cc+dv/mr; float sp=length((pu-vUV)*uRes.xy); float k=mix(.075,.16,clamp(sp*.1,0.,1.)); oC=vec4(itm(max(mix(rg(h),c,k),0.)),1.); }`;
GLS.downF = `#version 300 es
precision highp float; uniform sampler2D uCol; uniform vec4 uP; in vec2 vUV; out vec4 oC;
void main(){ vec2 e=uP.xy; vec3 a=texture(uCol,vUV).rgb*.125; for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 s=vec2(i*2-1,j*2-1); a+=texture(uCol,vUV+s*e).rgb*.125; a+=texture(uCol,vUV+s*e*2.).rgb*.03125; a+=texture(uCol,vUV+vec2(s.x,0.)*e*2.*(j==0?1.:-1.)).rgb*.03125; a+=texture(uCol,vUV+vec2(0.,s.y)*e*2.*(i==0?1.:-1.)).rgb*.03125; } if(uP.z>.5){ a=min(a,vec3(40.)); float l=dot(a,vec3(.2126,.7152,.0722)); a*=clamp((l-.9)/max(l,1e-3)*.9+.1,0.,1.); } oC=vec4(max(a,0.),1.); }`;
GLS.upF = `#version 300 es
precision highp float; uniform sampler2D uCol; uniform vec4 uP; in vec2 vUV; out vec4 oC;
void main(){ vec2 e=uP.xy; vec3 a=texture(uCol,vUV).rgb*4.; a+=(texture(uCol,vUV+vec2(e.x,0.)).rgb+texture(uCol,vUV-vec2(e.x,0.)).rgb+texture(uCol,vUV+vec2(0.,e.y)).rgb+texture(uCol,vUV-vec2(0.,e.y)).rgb)*2.; a+=texture(uCol,vUV+e).rgb+texture(uCol,vUV-e).rgb+texture(uCol,vUV+vec2(e.x,-e.y)).rgb+texture(uCol,vUV+vec2(-e.x,e.y)).rgb; oC=vec4(a/16.*uP.z,1.); }`;
GLS.lumF = `#version 300 es
precision highp float; uniform sampler2D uCol,uPrev; uniform vec4 uP; out vec4 oC;
void main(){ float s=0.,w=0.; for(int j=0;j<8;j++) for(int i=0;i<8;i++){ vec2 u=(vec2(i,j)+.5)/8.; float k=1.-.6*length(u-.5); s+=log(max(dot(textureLod(uCol,u,0.).rgb,vec3(.2126,.7152,.0722)),1e-4))*k; w+=k; } float l=exp(s/w), p=texelFetch(uPrev,ivec2(0),0).r; oC=vec4(uP.y>.5||!(p>0.)?l:mix(p,l,uP.x),0.,0.,1.); }`;
GLS.finalF = COMMON + `
uniform sampler2D uCol,uBloom,uLum; uniform vec4 uP; uniform vec4 uOut; in vec2 vUV; out vec4 oC; // brightness, bloom, sharpen, warp
vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.4329510)+.238081; c=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
vec3 px(vec2 u){ return texture(uCol,u).rgb; }
void main(){ vec2 u=vUV; if(uP.w>.0) u+=vec2(sin(vUV.y*22.+uCam.w*2.2),cos(vUV.x*19.+uCam.w*1.9))*.0022*uP.w; vec2 e=uRes.zw; vec3 c=px(u);
#ifdef FXAA
  { float lc=lum(c), ln=lum(px(u+vec2(0,e.y))), ls=lum(px(u-vec2(0,e.y))), le=lum(px(u+vec2(e.x,0))), lw=lum(px(u-vec2(e.x,0))); float mx=max(lc,max(max(ln,ls),max(le,lw))), mn=min(lc,min(min(ln,ls),min(le,lw))); if(mx-mn>mx*.14){ vec2 d=vec2(-(ln-ls),le-lw); d/=max(min(abs(d.x),abs(d.y))+mx*.03,1e-4); d=clamp(d,-6.,6.)*e; vec3 a=.5*(px(u+d*(1./3.-.5))+px(u+d*(2./3.-.5))); vec3 b=a*.5+.25*(px(u-d*.5)+px(u+d*.5)); float lb=lum(b); c=lb<mn||lb>mx?a:b; } }
#endif
  if(uP.z>0.){ vec3 b=(px(u+vec2(e.x,0.))+px(u-vec2(e.x,0.))+px(u+vec2(0.,e.y))+px(u-vec2(0.,e.y)))*.25; vec3 d=c-b; float lim=lum(c)*.35+.01; c=max(c+clamp(d*uP.z,-lim,lim),0.); }
  c+=(texture(uBloom,u).rgb)*uP.y; float L=texelFetch(uLum,ivec2(0),0).r; float ex=clamp(pow(.30/max(L,.004),.62),.45,2.7)*uP.x; c*=ex; vec2 q=vUV-.5; c*=1.-dot(q,q)*.48; c=aces(c*1.22); float g=lum(c); c=mix(vec3(g),c,1.13); c=mix(c,c*c*(3.-2.*c),.16); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c+=(h12(gl_FragCoord.xy+mod(uMisc.x,64.)*3.1)-.5)/160.; oC=vec4(c,1.); }`;
GLS.copyF = `#version 300 es
precision highp float; uniform sampler2D uCol; in vec2 vUV; out vec4 oC; void main(){ oC=texture(uCol,vUV); }`;
// the cloud cover as a small map, so cloud shadows cost one look instead of two in a 3D texture
GLS.covF = COMMON + NOISEFN + `in vec2 vUV; out vec4 oC; void main(){ oC=vec4(cover((vUV-.5)/uCld.z+uCld.xy)); }`;
// ---- the lowest level. Light is worked out at the corners, colours are finished in the same step, and nothing is drawn twice.
const LOWFS = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D; precision mediump sampler2DArray;
` + FRAME + `
precision mediump float;
vec3 tone(vec3 c){ c*=uCld.w*.76; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); float g=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(g),c,1.12),0.,1.); c=mix(c,c*c*(3.-2.*c),.16); return pow(c,vec3(1./2.2)); }
`;
const LOWVS = LIGHTFN + `
vec4 fogAt(vec3 P){ float D=length(P); vec3 d=P/max(D,.01); 
  if(uFog.z>.5){ vec3 sc=(uAmbUp.rgb*.35+uSunCol.rgb*max(uSunDir.y,.05)*.12)*mix(vec3(.05,.38,.5),vec3(.16,.26,.09),uAmbHor.w)*uAmbUp.w; return vec4(sc,1.-exp(-D*.075)); }
  float R=uPlayer.w, f=1.-exp(-pow(D*uFog.x,1.35)); f=max(f,smoothstep(R*.72,R*.98,D)); float hf=1.-exp(-D*uFog.y*.33*exp(-max(uCam.y+P.y*.5-62.,0.)*.05)); vec3 s=textureLod(uSky,skyUV(normalize(vec3(d.x,max(d.y,.015),d.z))),0.).rgb; return vec4(mix(s,uFogCol.rgb*lum(s)*1.7,uFog.w),clamp(max(f,hf)*uAmbUp.w,0.,1.)); }
vec3 litBy(vec3 P,vec3 N,vec4 l,float ao,float leaf,float held){ float sk=l.x*l.x, g=smoothstep(.45,1.,l.x); vec3 sun=uSunCol.rgb*g*mix(.35,.72,smoothstep(.0,.3,uSunDir.y)); if(g>0.) sun*=cloudShade(P+uCam.xyz); float nl=max(dot(N,uSunDir.xyz),0.);
  return sun*mix(nl,leaf>1.?.62:.42+.5*nl,step(.5,leaf))+ambient(N)*sk*ao+uAmbGnd.w*sk*vec3(.6,.7,1.)+uSunCol.rgb*sk*l.x*max(uSunDir.y,0.)*.055*(1.-N.y*.6)*ao+blockLight(l.yzw)*(.62+.38*ao)*(.86+.2*N.y)+heldLight(P,N)*held+vec3(.0095,.011,.016); }
`;
GLS.tChunkV = COMMON + COVFN + VSDECODE + TB + LOWVS + `
out vec2 vUV; out vec3 vLi; out vec4 vFg; out vec3 vT; flat out uvec3 vF; out vec3 vP;
void main(){ vec3 p=decode()+uO.xyz; uint b=aD.y, nr=(b>>9)&7u, mat=(b>>24)&15u; vec3 w=p+uCam.xyz;
#ifdef FAR
  vUV=nr==0u?vec2(-w.z,-w.y):nr==1u?vec2(w.z,-w.y):nr==2u?w.xz:nr==3u?vec2(w.x,-w.z):nr==4u?vec2(w.x,-w.y):vec2(-w.x,-w.y); vec4 l=vec4(1.,0.,0.,0.);
#else
  vUV=vec2((b>>12)&31u,(b>>17)&31u)/16.; vec4 l=vec4(uvec4(aD.z,aD.z>>8,aD.z>>16,aD.z>>24)&255u)/255.;
#endif
  uint t=aD.w; vT=toLin(vec3((t>>11)&31u,(t>>5)&63u,t&31u)/vec3(31,63,31)); float ao=mix(.3,1.,float(aD.x>>30)/3.); bool plant=nr>5u; 
  vLi=litBy(p,plant?vec3(0.,1.,0.):NN[nr],l,ao,plant?2.:mat==2u?1.:0.,1.)*mix(.8,1.,ao); 
  if((b>>31)!=0u){ float dep=max(0.,63.-w.y); vLi*=exp(-dep*vec3(.15,.04,.028)); }
  vFg=fogAt(p); vF=uvec3(b&511u,mat,b>>28); vP=p; gl_Position=uVP*vec4(p,1.); }`;
GLS.tChunkF = LOWFS + `
uniform sampler2DArray uAlb; uniform highp sampler2D uMask; in highp vec2 vUV; in vec3 vLi; in vec4 vFg; in vec3 vT; flat in uvec3 vF; in highp vec3 vP; out vec4 oC;
void main(){
#ifdef FAR
  { ivec2 cc=ivec2(floor((vP.xz+uCam.xz)/32.)); if(texelFetch(uMask,ivec2(cc.x&63,cc.y&63),0).r>.5) discard; }
#endif
  vec4 a=texture(uAlb,vec3(vUV,float(vF.x))); vec3 c=a.rgb; float em=0.;
#ifdef CUT
  highp vec2 dx=dFdx(vUV), dy=dFdy(vUV); float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))*4096.)); if(a.a*(1.+lod*.3)<.42) discard; if((vF.z&1u)!=0u) c*=vT*2.1; if(vF.y==4u) em=.75;
#else
  if((vF.z&1u)!=0u){ float m=1.-smoothstep(.035,.12,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b))); c=mix(c,c*vT*2.15,m); }
#endif
  vec3 q=c*vLi;
#ifdef ALPHA
  float k=clamp(a.a+.12,0.,1.); q=mix(q*k,vFg.rgb*k,vFg.a); oC=vec4(tone(q/k)*k,k);
#else
#ifndef CUT
  em=1.-a.a;
#endif
  q+=c*em*em*(vF.y==4u?1.15:2.9); if(vF.y==7u) q=mix(vec3(.8,.08,.01),vec3(1.7,.46,.05),c.r*c.r)*(.5+.75*c.r)/max(uCld.w,.6); oC=vec4(tone(mix(q,vFg.rgb,vFg.a)),1.);
#endif
}`;
GLS.tWaterV = COMMON + COVFN + VSDECODE + TB + LOWVS + `
out highp vec3 vP; out vec4 vFg; out vec3 vDp,vSn,vSk; flat out uvec2 vX;
void main(){ vec3 p=decode()+uO.xyz, w=p+uCam.xyz; uint n=(aD.y>>9)&7u, x=aD.w>>16; 
#ifdef FAR
  vec4 l=vec4(1.,0.,0.,0.);
#else
  vec4 l=vec4(uvec4(aD.z,aD.z>>8,aD.z>>16,aD.z>>24)&255u)/255.;
#endif
  if(n==2u&&(x&16u)==0u) p.y+=(sin(w.x*.7+uCam.w*1.3)+sin(w.z*.8-uCam.w*1.1))*.03-.02; float sk=l.x*l.x; vSn=uSunCol.rgb*smoothstep(.3,1.,l.x); vSn*=cloudShade(w); 
  vDp=(vSn*max(uSunDir.y,0.)*.2+uAmbUp.rgb*sk*.32+blockLight(l.yzw)*.1)*mix(vec3(.035,.3,.4),vec3(.13,.19,.05),uAmbHor.w); vSk=(uAmbUp.rgb*.45+uAmbHor.rgb*.3)*sk; vFg=fogAt(p); vP=p; vX=uvec2(n,x); gl_Position=uVP*vec4(p,1.); }`;
GLS.tWaterF = LOWFS + `
uniform highp sampler2D uMask; in highp vec3 vP; in vec4 vFg; in vec3 vDp,vSn,vSk; flat in uvec2 vX; out vec4 oC;
void main(){
#ifdef FAR
  { ivec2 cc=ivec2(floor((vP.xz+uCam.xz)/32.)); if(texelFetch(uMask,ivec2(cc.x&63,cc.y&63),0).r>.5) discard; }
#endif
  highp float D=length(vP), t=uCam.w; highp vec3 V=-vP/D, w=vP+uCam.xyz, N; float foam=0.;
  if(vX.x==2u){ highp vec2 p=w.xz; if((vX.y&16u)!=0u){ highp float a=float(vX.y&15u)*.3927; p-=vec2(cos(a),sin(a))*t*1.6; foam=.12; } highp vec2 g=vec2(1.1,.5)*cos(dot(p,vec2(1.1,.5))+t*1.2)+vec2(-.7,1.5)*cos(dot(p,vec2(-.7,1.5))-t*1.5)*.8+vec2(2.3,-1.6)*cos(dot(p,vec2(2.3,-1.6))+t*2.1)*.5; N=normalize(vec3(g.x,12.+D*.5,g.y)); }
  else { N=vX.x==0u?vec3(1,0,0):vX.x==1u?vec3(-1,0,0):vX.x==3u?vec3(0,-1,0):vX.x==4u?vec3(0,0,1):vec3(0,0,-1); foam=.2+.3*smoothstep(.2,1.,sin((w.x+w.z)*5.)*sin(w.y*1.6+t*7.)); }
  bool back=dot(N,V)<0.; if(back) N=-N; highp float ci=max(dot(N,V),0.); float F=.03+.97*pow(1.-ci,5.); vec3 c; float al;
  if(back){ c=vFg.rgb*1.4; al=.55; } else { highp vec3 H=normalize(V+uSunDir.xyz); highp float s=max(dot(N,H),0.); c=mix(vDp,vSk*(.75+.5*(1.-ci)),F)+vSn*pow(s,260.)*(3.*uSunDir.w+.7); c=mix(c,vSn*.5+vSk,foam); al=mix(.78,1.,max(F,foam)); }
  al=mix(al,1.,vFg.a); oC=vec4(tone(mix(c,vFg.rgb,vFg.a))*al,al); }`;
GLS.tSkyF = LOWFS + NOISEFN + `
uniform highp sampler2D uSky; in highp vec2 vUV; out vec4 oC;
highp float hh(highp vec2 p){ highp vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
highp vec2 sUV(highp vec3 d){ highp float l=asin(clamp(d.y,-1.,1.)); return vec2(atan(d.z,d.x)*.15915494+.5,.5+.5*sign(l)*sqrt(abs(l)*.63661977)); }
void main(){ highp vec4 f=uInvVP*vec4(vUV*2.-1.,1.,1.); highp vec3 d=normalize(f.xyz/f.w); 
  if(uFog.z>.5){ vec3 sc=(uAmbUp.rgb*.35+uSunCol.rgb*max(uSunDir.y,.05)*.12)*mix(vec3(.05,.38,.5),vec3(.16,.26,.09),uAmbHor.w)*uAmbUp.w; oC=vec4(tone(sc),1.); return; }
  vec3 c=textureLod(uSky,sUV(d),0.).rgb; float hz=smoothstep(-.01,.04,d.y); highp float m=dot(d,uTrueSun.xyz), mm=dot(d,uMoon.xyz); 
  vec3 g=smoothstep(.9994,.9997,m)*uSunCol.rgb*uSunDir.w*14.+pow(max(m,0.),700.)*uSunCol.rgb*uSunDir.w*.35; g+=smoothstep(.99925,.9994,mm)*vec3(.85,.85,.82)*(uTrueSun.w*.85+.15)+pow(max(mm,0.),220.)*vec3(.05,.07,.11)*uTrueSun.w;
  if(uTrueSun.w>.01){ highp vec3 q=d*120., o=floor(q); highp float h=hh(o.xy+o.z*37.7); if(h>.985){ g+=smoothstep(.42,.05,length(fract(q)-.5))*(.5+3.*pow(fract(h*917.),5.))*uTrueSun.w*vec3(.85,.93,1.1); } }
  c+=g*hz; if(d.y>.02&&uCam.y<232.){ highp vec3 w=uCam.xyz+d*(250.-uCam.y)/d.y; float k=cover(w.xz)*smoothstep(.02,.16,d.y); c=mix(c,uSunCol.rgb*(.52-.26*k)+uAmbUp.rgb*.9+uAmbHor.rgb*.3,k*.93); }
  oC=vec4(tone(c),1.); }`;
GLS.tEntV = COMMON + COVFN + LOWVS + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in uvec4 aM; uniform mat4 uBone[20]; uniform float uHand; uniform vec4 uEL,uFlash; out vec3 vC; out vec4 vFg;
void main(){ mat4 b=uBone[aM.w]; vec4 p=b*vec4(aP,1.); vec3 N=normalize(mat3(b)*aN), P=p.xyz; vec3 c=toLin(aC.rgb), M=vec3(aM.xyz)/255.; if(uHand>.5){ mat3 iv=transpose(mat3(uView)); P=iv*P; N=iv*N; }
  vec3 l=litBy(P,N,uEL,1.,0.,uHand>.5?.35:1.); vec3 R=reflect(normalize(P),N); l+=uSunCol.rgb*smoothstep(.45,1.,uEL.x)*pow(max(dot(R,uSunDir.xyz),0.),mix(24.,4.,M.x))*(1.-M.x)*.8; c=c*l+c*M.y*M.y*3.6; vC=mix(c,uFlash.rgb*(.3+lum(l)),uFlash.a); vFg=uHand>.5?vec4(0.):fogAt(P); gl_Position=(uHand>.5?uProj:uVP)*p; if(uHand>.5) gl_Position.z=gl_Position.z*.02-gl_Position.w*.97; }`;
GLS.tEntF = LOWFS + `in vec3 vC; in vec4 vFg; out vec4 oC; void main(){ oC=vec4(tone(mix(vC,vFg.rgb,vFg.a)),1.); }`;
GLS.tItemV = COMMON + COVFN + TB + LOWVS + `
layout(location=0) in uvec4 aD; uniform mat4 uM; uniform float uHand; uniform vec4 uEL; out vec2 vUV; out vec3 vLi,vT; flat out uvec3 vF;
void main(){ vec3 p=vec3(uvec3(aD.x,aD.x>>10,aD.x>>20)&1023u)/16.-1.5; vec4 q=uM*vec4(p,1.); uint b=aD.y, nr=(b>>9)&7u; vUV=vec2((b>>12)&31u,(b>>17)&31u)/16.; if(nr>5u) vUV=clamp(vUV,.012,.988); vF=uvec3(b&511u,(b>>24)&15u,b>>28); uint t=aD.w; vT=toLin(vec3((t>>11)&31u,(t>>5)&63u,t&31u)/vec3(31,63,31)); 
  vec3 N=normalize(mat3(uM)*(nr<6u?NN[nr]:vec3(0,1,0))), P=q.xyz; if(uHand>.5){ mat3 iv=transpose(mat3(uView)); P=iv*P; N=iv*N; } vLi=litBy(P,N,uEL,1.,nr>5u?1.:0.,uHand>.5?.35:1.)*mix(.6,1.,float(aD.x>>30)/3.); gl_Position=(uHand>.5?uProj:uVP)*q; if(uHand>.5) gl_Position.z=gl_Position.z*.02-gl_Position.w*.97; }`;
GLS.tItemF = LOWFS + `
uniform sampler2DArray uAlb; in vec2 vUV; in vec3 vLi,vT; flat in uvec3 vF; out vec4 oC;
void main(){ vec4 a=texture(uAlb,vec3(vUV,float(vF.x))); float em=0.;
#ifdef CUT
  if(a.a<.4) discard; if(vF.y==4u) em=.75;
#else
  if(vF.y==6u){ if(a.a<.15) a.rgb*=.6; } else em=1.-a.a;
#endif
  vec3 c=a.rgb; if((vF.z&1u)!=0u){ float m=1.-smoothstep(.035,.12,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b))); c=mix(c,c*vT*2.15,m); } oC=vec4(tone(c*vLi+c*em*em*(vF.y==4u?1.2:2.9)),1.); }`;
GLS.tFinalF = `#version 300 es
precision highp float; uniform sampler2D uCol; in vec2 vUV; out vec4 oC;
float l(vec3 c){ return dot(c,vec3(.3,.6,.1)); }
void main(){ vec2 e=1./vec2(textureSize(uCol,0)); vec3 c=texture(uCol,vUV).rgb; float a=l(texture(uCol,vUV+e*vec2(-.5,-.5)).rgb), b=l(texture(uCol,vUV+e*vec2(.5,-.5)).rgb), d=l(texture(uCol,vUV+e*vec2(-.5,.5)).rgb), f=l(texture(uCol,vUV+e*vec2(.5,.5)).rgb); float mx=max(max(a,b),max(d,f)), mn=min(min(a,b),min(d,f));
  if(mx-mn>max(.05,mx*.16)){ vec2 g=vec2((a+b)-(d+f),(a+d)-(b+f)); g=clamp(g/(min(abs(g.x),abs(g.y))+.03),-4.,4.)*e; c=.5*(texture(uCol,vUV-g*.17).rgb+texture(uCol,vUV+g*.17).rgb)*.5+.25*(texture(uCol,vUV-g*.45).rgb+texture(uCol,vUV+g*.45).rgb); } oC=vec4(c,1.); }`;
// ---- pictures for the bag: one simple light, the same at every level
GLS.iEntV = COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in uvec4 aM; uniform mat4 uBone[20]; out vec3 vN,vC; flat out vec3 vM; void main(){ mat4 b=uBone[aM.w]; vN=mat3(b)*aN; vC=toLin(aC.rgb); vM=vec3(aM.xyz)/255.; gl_Position=uProj*(b*vec4(aP,1.)); }`;
GLS.iEntF = COMMON + `in vec3 vN,vC; flat in vec3 vM; out vec4 oC; void main(){ vec3 N=normalize(vN), L=normalize(vec3(-.45,.8,.55)); float d=max(dot(N,L),0.); vec3 c=vC*(d*1.3+.52+.2*N.y); c+=vC*vM.y*vM.y*1.6; c+=mix(vec3(.05),vC,step(vM.x,.3))*pow(max(dot(reflect(-L,N),vec3(0,0,1)),0.),mix(40.,6.,vM.x))*(1.3-vM.x)*1.6; oC=vec4(pow(clamp(c*1.1,0.,1.),vec3(1./2.2)),1.); }`;
GLS.iItemF = COMMON + TB + `
uniform sampler2DArray uAlb; uniform mat4 uM; in vec3 vP; in vec2 vUV; flat in uvec4 vF; in vec3 vT; in float vAO; out vec4 oC;
void main(){ float ly=float(vF.x); vec4 a=texture(uAlb,vec3(vF.y>5u?clamp(vUV,.012,.988):vUV,ly)); uint mat=vF.z; float em=0.;
#ifdef CUT
  if(a.a<.4) discard; if(mat==4u) em=.75;
#else
  if(mat!=6u) em=1.-a.a;
#endif
  vec3 alb=a.rgb; if((vF.w&1u)!=0u){ float m=1.-smoothstep(.035,.12,max(alb.r,max(alb.g,alb.b))-min(alb.r,min(alb.g,alb.b))); alb=mix(alb,alb*vT*2.15,m); } vec3 N=normalize(mat3(uM)*NN[vF.y]), L=normalize(vec3(-.45,.8,.55)); vec3 c=alb*(max(dot(N,L),0.)*1.35+.5+.2*N.y)*mix(.6,1.,vAO); c+=alb*em*em*3.; if(mat==3u) c+=alb*pow(max(dot(reflect(-L,N),vec3(0,0,1)),0.),8.)*1.2; c=c/(1.+lum(c)*.18); oC=vec4(pow(clamp(c*1.12,0.,1.),vec3(1./2.2)),1.); }`;
