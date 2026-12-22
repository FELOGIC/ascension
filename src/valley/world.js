/* The land: heights, ground, water, sky, forest, village. Everything is drawn in code, in metres.
   x runs across the valley, z along it: the waterfall is at the far end (z -140), the lake near z 95. */
'use strict';
const {THREE,mergeGeometries,mergeVertices}=LIB3D;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
const hash=(x,y)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v)};
const fbm=(x,y,o=4)=>{let s=0,a=.5;for(let i=0;i<o;i++){s+=a*noise(x,y);x=x*2.03+17;y=y*2.03+9;a*=.5}return s};
const ridge=(x,y,o=5)=>{let s=0,a=.5,p=1;for(let i=0;i<o;i++){let n=1-Math.abs(noise(x,y)*2-1);n*=n;s+=a*n*p;p=n;x=x*2.07+31;y=y*2.07+7;a*=.5}return s};

const SIZE=640,SEG=224,WATER=-.55,LAKE={x:4,z:98,r:36},VILLAGE={x:-46,z:8,r:42};
const riverX=z=>8+15*Math.sin(z*.024);
const PADS=[]; // level ground under buildings: {x,z,r,h}
function rawHeight(x,z){
  const cx=10*Math.sin(z*.012),d=Math.abs(x-cx),n=fbm(x*.02+50,z*.02+50,4);
  let h=(n-.45)*3.2+smooth(26,95,d)*7;
  h+=smooth(72,215,d+(n-.5)*46)*(66+70*ridge(x*.0085+3,z*.0085+8));
  h+=smooth(-112,-250,z+(n-.5)*24)*(58+78*ridge(x*.009+20,z*.009+1));
  h+=smooth(150,270,z+(n-.5)*24)*(34+50*ridge(x*.009+7,z*.009+40));
  h+=smooth(-131,-141,z)*24*smooth(52,16,Math.abs(x-riverX(-136)));            // the cliff the waterfall drops from
  const v=smooth(VILLAGE.r+16,VILLAGE.r-10,Math.hypot(x-VILLAGE.x,z-VILLAGE.z));h=lerp(h,1.5+(n-.45)*1.1,v);
  let w=1e9;if(z>-139&&z<LAKE.z)w=Math.abs(x-riverX(z))-(3.6+noise(z*.1,3)*1.6);
  const pool=Math.hypot(x-riverX(-131),z+129)-9,lake=Math.hypot(x-LAKE.x,(z-LAKE.z)*1.15)-LAKE.r+(fbm(x*.05,z*.05,2)-.4)*11;
  w=Math.min(w,pool,lake);
  if(w<11){const bank=smooth(0,11,w);h=lerp(Math.min(h,.35),h,bank);if(w<2.4)h=lerp(-1.2-Math.min(2.4,Math.max(0,-w)*.28),Math.min(h,.35),smooth(-1.6,2.4,w))}
  return h;
}
const H=new Float32Array((SEG+1)*(SEG+1));
function buildHeights(){for(let j=0;j<=SEG;j++)for(let i=0;i<=SEG;i++)H[j*(SEG+1)+i]=rawHeight((i/SEG-.5)*SIZE,(j/SEG-.5)*SIZE);
}
// height of the drawn ground (same triangles as the mesh), so feet touch it exactly
function hAt(x,z){const u=clamp((x/SIZE+.5)*SEG,0,SEG-1e-4),v=clamp((z/SIZE+.5)*SEG,0,SEG-1e-4),i=u|0,j=v|0,f=u-i,g=v-j,k=j*(SEG+1)+i,a=H[k],b=H[k+1],c=H[k+SEG+1],d=H[k+SEG+2];
  return f+g<1?a+(b-a)*f+(c-a)*g:d+(c-d)*(1-f)+(b-d)*(1-g)}
const slopeAt=(x,z)=>Math.hypot(hAt(x+1.4,z)-hAt(x-1.4,z),hAt(x,z+1.4)-hAt(x,z-1.4))/2.8;

/* paths: a lane from the start to the village, over the bridge and up to the waterfall */
const BRIDGE={z:20,x:riverX(20)-.6,half:9.6};
const LANES=[[[30,62],[24,42],[BRIDGE.x+11,BRIDGE.z],[BRIDGE.x-11,BRIDGE.z],[-24,16],[-46,10],[-62,2]],[[-46,10],[-44,-10],[-30,-34],[-20,-70],[-14,-104],[-17,-122]],[[-40,14],[-36,40],[-32,66],[-37,86]],[[30,62],[46,44],[58,18]]];
const segD=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz));return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)};
const laneD=(x,z)=>{let m=99;for(const l of LANES)for(let i=1;i<l.length;i++)m=Math.min(m,segD(x,z,l[i-1],l[i]));return m+(noise(x*.3,z*.3)-.5)*1.2};

/* ---------- textures: colour maps, and surface maps holding normal x, normal y and height ---------- */
const TEX={},TILED=['grass','forest','rock','dirt','snow','wood','plaster','stone','roof','bark'],CUT=['needles','leaf','blossom'];
function loadTextures(step){const names=[...TILED,...TILED.map(n=>n+'_n'),...CUT];let done=0;return Promise.all(names.map(n=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const t=new THREE.Texture(i);if(!n.endsWith('_n'))t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;if(!CUT.includes(n)||n==='needles')t.wrapT=CUT.includes(n)?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping;t.anisotropy=/^(grass|dirt|roof|wood|stone)$/.test(n)?2:1;t.needsUpdate=true;TEX[n]=t;step(++done/names.length);ok()};i.onerror=()=>no(new Error('texture '+n));i.src='tex/'+n+'.webp'})))}
function makeTextures(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),q=g.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,'rgba(255,255,255,.9)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,64,64);TEX.puff=new THREE.CanvasTexture(c)}

/* ---------- shared per-frame values ---------- */
const U={lite:{value:0},time:{value:0},sun:{value:new THREE.Vector3(.4,.6,.3)},sunCol:{value:new THREE.Color()},top:{value:new THREE.Color()},hor:{value:new THREE.Color()},night:{value:0}};
const scene=new THREE.Scene();scene.fog=new THREE.Fog(0xbfd4e4,70,620);
const hemi=new THREE.HemisphereLight(0xffffff,0x556644,1),sun=new THREE.DirectionalLight(0xffffff,2);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-38,right:38,top:38,bottom:-38,near:1,far:260});sun.shadow.bias=-.0006;sun.shadow.normalBias=.06;scene.add(hemi,sun,sun.target);
const sway=(m,amt)=>{m.onBeforeCompile=s=>{s.uniforms.uT=U.time;s.vertexShader='uniform float uT;\n'+s.vertexShader.replace('#include <project_vertex>',`
  #ifdef USE_INSTANCING
  vec3 wp=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  #else
  vec3 wp=vec3(0.);
  #endif
  float g=sin(uT*1.3+wp.x*.11+wp.z*.07)*.6+sin(uT*2.9+wp.x*.5+wp.z*.31+position.y)*.4;
  transformed.x+=g*${amt.toFixed(4)}*max(0.,position.y);transformed.z+=g*${(amt*.6).toFixed(4)}*max(0.,position.y);
  #include <project_vertex>`)};return m};

/* ---------- ground ---------- */
// Mixes grass, forest floor, rock and path by weights kept per corner; rock is projected from three sides so cliffs don't smear.
const SPLAT_GL=`
varying vec3 vW;varying vec3 vWN;varying vec4 vSp;uniform sampler2D tG,tF,tR,tD,tS,nG,nF,nR,nD,nS;
uniform float uLite;vec3 nrm,dX,dY;
vec4 at(sampler2D t,vec2 p,vec2 x,vec2 y,float k){return textureGrad(t,p*k,x*k,y*k);}
void splat(inout vec3 col,float dist){vec3 N=normalize(vWN);dX=dFdx(vW);dY=dFdy(vW);vec4 w=vSp;float snow=max(0.,1.-dot(w,vec4(1.)));vec2 p=vW.xz,x=dX.xz,y=dY.xz;float far=smoothstep(12.,70.,dist);bool two=uLite<.5,fine=two&&dist<90.;
 // each surface is only looked up where it shows, and at two sizes so the repeat is hidden
 vec3 cg=vec3(0.),cf=cg,cr=cg,cd=cg,cs=cg,rn=cg;vec4 g4=vec4(.5),f4=g4,d4=g4,s4=g4;float rh=0.;
 if(w.x>.004){cg=at(tG,p,x,y,.34).rgb;if(two)cg=mix(cg,at(tG,p+6.,x,y,.061).rgb,.3+.45*far);if(fine)g4=at(nG,p,x,y,.34);}
 if(w.y>.004){cf=at(tF,p,x,y,.3).rgb;if(two)cf=mix(cf,at(tF,p+4.,x,y,.053).rgb,.25+.45*far);if(fine)f4=at(nF,p,x,y,.3);}
 if(w.w>.004){cd=at(tD,p,x,y,.42).rgb;if(two)cd=mix(cd,at(tD,p+7.,x,y,.083).rgb,.2+.4*far);if(fine)d4=at(nD,p,x,y,.42);}
 if(snow>.004){cs=at(tS,p,x,y,.21).rgb;if(fine)s4=at(nS,p,x,y,.21);}
 if(w.z>.004){vec3 b=max(pow(abs(N),vec3(4.))-.02,0.);b/=b.x+b.y+b.z;const float k=ROCK,K=.03;float m=.35+.3*far;vec3 c;
  if(b.x>0.){c=vec3(.5);if(fine)c=at(nR,vW.zy,dX.zy,dY.zy,k).xyz;rh+=c.z*b.x;rn+=vec3(0.,c.y-.5,c.x-.5)*b.x;c=at(tR,vW.zy,dX.zy,dY.zy,k).rgb;if(two)c=mix(c,at(tR,vW.zy,dX.zy,dY.zy,K).rgb,m);cr+=c*b.x;}
  if(b.y>0.){c=vec3(.5);if(fine)c=at(nR,p,x,y,k).xyz;rh+=c.z*b.y;rn+=vec3(c.x-.5,0.,.5-c.y)*b.y;c=at(tR,p,x,y,k).rgb;if(two)c=mix(c,at(tR,p,x,y,K).rgb,m);cr+=c*b.y;}
  if(b.z>0.){c=vec3(.5);if(fine)c=at(nR,vW.xy,dX.xy,dY.xy,k).xyz;rh+=c.z*b.z;rn+=vec3(c.x-.5,c.y-.5,0.)*b.z;c=at(tR,vW.xy,dX.xy,dY.xy,k).rgb;if(two)c=mix(c,at(tR,vW.xy,dX.xy,dY.xy,K).rgb,m);cr+=c*b.z;}}
 // taller bits of one surface poke through the next, so edges look natural
 vec4 hh=(vec4(g4.z,f4.z,rh,d4.z)*.7+w*1.6)*step(.004,w);float sh=(s4.z*.4+snow*1.7)*step(.004,snow);float top=max(max(max(hh.x,hh.y),max(hh.z,hh.w)),sh)-.28;vec4 k=max(hh-top,0.);float ks=max(sh-top,0.);float sum=dot(k,vec4(1.))+ks+1e-4;k/=sum;ks/=sum;
 vec3 t=cg*k.x+cf*k.y+cr*k.z+cd*k.w+cs*ks;vec3 tint=mix(vec3(1.),col*2.,.62*(1.-ks*.7));col=t*tint;
 vec3 d=vec3(g4.x-.5,0.,.5-g4.y)*k.x*1.3+vec3(f4.x-.5,0.,.5-f4.y)*k.y*1.4+rn*k.z*2.1+vec3(d4.x-.5,0.,.5-d4.y)*k.w*1.7+vec3(s4.x-.5,0.,.5-s4.y)*ks*.8;
 nrm=normalize(N+d*mix(1.,.35,smoothstep(15.,120.,dist)));}`;
function splatMat(m,boulder){m.onBeforeCompile=s=>{for(const[u,t]of[['tG','grass'],['tF','forest'],['tR','rock'],['tD','dirt'],['tS','snow'],['nG','grass_n'],['nF','forest_n'],['nR','rock_n'],['nD','dirt_n'],['nS','snow_n']])s.uniforms[u]={value:TEX[t]};s.uniforms.uLite=U.lite;
  s.vertexShader='varying vec3 vW;varying vec3 vWN;varying vec4 vSp;'+(boulder?'':'attribute vec4 splat;')+'\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   vec4 wq=vec4(transformed,1.);vec3 nq=objectNormal;
   #ifdef USE_INSTANCING
   wq=instanceMatrix*wq;nq=mat3(instanceMatrix)*nq;
   #endif
   vW=(modelMatrix*wq).xyz;vWN=normalize(mat3(modelMatrix)*nq);vSp=${boulder?'vec4(smoothstep(.62,.95,vWN.y)*.55,0.,1.-smoothstep(.62,.95,vWN.y)*.55,0.)':'splat'};`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n#define ROCK '+(boulder?'.38':'.16')+'\n'+SPLAT_GL).replace('#include <map_fragment>','splat(diffuseColor.rgb,length(vViewPosition));').replace('#include <color_fragment>','').replace('vec4 diffuseColor = vec4( diffuse, opacity );',`vec4 diffuseColor = vec4( ${boulder?'vec3(.5)':'vColor'}, opacity );`).replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(nrm,0.)).xyz);')};m.customProgramCacheKey=()=>'splat'+!!boulder;return m}
const SNOW=new THREE.Color('#eef3f8'),ROCK=new THREE.Color('#7d7a78'),ROCK2=new THREE.Color('#5f5d5e'),GRASS=new THREE.Color('#6f9440'),GRASS2=new THREE.Color('#8fa850'),WOODS=new THREE.Color('#46602f'),DIRT=new THREE.Color('#a58a63'),SAND=new THREE.Color('#a89c7c');
// colour is a gentle tint (.5 is neutral); w holds the shares of grass, forest floor, rock and path, and what is left is snow
function groundColor(x,z,h,sl,c,w){const n=fbm(x*.045+9,z*.045+2,3),big=fbm(x*.013+40,z*.013+7,3);
  const rock=clamp(Math.max(smooth(.8,1.25,sl+(n-.5)*.55),smooth(58,84,h+(n-.5)*30)*.95)),snow=smooth(74,98,h+(n-.5)*34)*smooth(2.3,1.1,sl);
  let path=0;if(h<9){const d=laneD(x,z);if(d<2.9)path=smooth(2.9,.9,d)}path=Math.max(path,smooth(.32,-.3,h));if(Math.hypot(x-VILLAGE.x,z-VILLAGE.z)<13)path=Math.max(path,smooth(13,5,Math.hypot(x-VILLAGE.x,z-VILLAGE.z)+(n-.5)*9)*.8);
  const wood=clamp(smooth(5,24,h)*.85*smooth(.36,.62,n+.1)*.85+smooth(.62,.75,n)*.2);
  const s=1-snow,ro=s*rock,pa=s*(1-rock)*path,fo=s*(1-rock)*(1-path)*wood;w[0]=Math.max(0,s-ro-pa-fo);w[1]=fo;w[2]=ro;w[3]=pa;
  c.setRGB(.5,.5,.5);const g=w[0];c.r+=g*(.16*(big-.45)*2+.02);c.g+=g*(.05*(big-.45)*2+.03);c.b+=g*-.1;c.multiplyScalar(lerp(1,.8+n*.42,.8));if(h<.1)c.multiplyScalar(lerp(1,.62,smooth(.1,-.6,h)));if(h<-.6)c.multiplyScalar(lerp(1,.45,smooth(-.6,-2.6,h)));return c}
function gridMesh(size,seg,height,skip){const n=seg+1,p=new Float32Array(n*n*3),c=new Float32Array(n*n*3),sp=new Float32Array(n*n*4),w=[0,0,0,0],idx=[],col=new THREE.Color(),step=size/seg;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,x=(i/seg-.5)*size,z=(j/seg-.5)*size;p[k*3]=x;p[k*3+1]=height(x,z,k);p[k*3+2]=z}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,a=p[(j*n+Math.min(seg,i+1))*3+1]-p[(j*n+Math.max(0,i-1))*3+1],b=p[(Math.min(seg,j+1)*n+i)*3+1]-p[(Math.max(0,j-1)*n+i)*3+1];groundColor(p[k*3],p[k*3+2],p[k*3+1],Math.hypot(a,b)/(2*step),col,w).toArray(c,k*3);sp.set(w,k*4)}
  for(let j=0;j<seg;j++)for(let i=0;i<seg;i++){const a=j*n+i;if(skip&&skip((i+.5)/seg*size-size/2,(j+.5)/seg*size-size/2))continue;idx.push(a,a+n,a+1,a+1,a+n,a+n+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('color',new THREE.BufferAttribute(c,3));g.setAttribute('splat',new THREE.BufferAttribute(sp,4));g.setIndex(idx);g.computeVertexNormals();return g}
function addGround(){const mat=splatMat(new THREE.MeshLambertMaterial({vertexColors:true}));
  const g=new THREE.Mesh(gridMesh(SIZE,SEG,(x,z,k)=>H[k]),mat);g.receiveShadow=true;g.renderOrder=1; // drawn last, so nothing is worked out for ground hidden behind trees and houses
  scene.add(g);
  // the ranges beyond the valley
  const far=gridMesh(2600,176,(x,z)=>{const d=Math.max(Math.abs(x),Math.abs(z)),e=hAt(clamp(x,-318,318),clamp(z,-318,318));const m=90+270*ridge(x*.0027+4,z*.0027+11)+90*ridge(x*.0095+2,z*.0095+5,4);return d<312?e-14:lerp(e-5,m*smooth(1500,700,d),smooth(320,560,d))},(x,z)=>Math.max(Math.abs(x),Math.abs(z))<295);
  scene.add(new THREE.Mesh(far,mat))}

/* ---------- water ---------- */
const NOISE_GL=`float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
function addWater(){
  const g=new THREE.PlaneGeometry(150,290,1,1).rotateX(-Math.PI/2);
  const m=new THREE.ShaderMaterial({transparent:true,fog:true,uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),vertexShader:`varying vec3 w;varying float vFogDepth;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vec4 mvPosition=viewMatrix*p;vFogDepth=-mvPosition.z;gl_Position=projectionMatrix*mvPosition;}`,
   fragmentShader:`varying vec3 w;varying float vFogDepth;uniform float uT,uN;uniform vec3 uS,uC,uTop,uHor,fogColor;uniform float fogNear,fogFar;uniform sampler2D tH,tD;${NOISE_GL}
   float hh(vec2 p){float flow=smoothstep(66.,40.,p.y);vec2 q=p+vec2(0.,-uT*mix(.12,1.5,flow));return vn(q*1.1+uT*.25)*.55+vn(q*2.7-uT*.35)*.3+vn(q*6.1+uT*.5)*.15;}
   void main(){float e=.12;float a=hh(w.xz),b=hh(w.xz+vec2(e,0.)),c=hh(w.xz+vec2(0.,e));float dist=length(cameraPosition-w);float k=.27/(1.+dist*.03);
   vec3 n=normalize(vec3((a-b)/e*k,1.,(a-c)/e*k));vec3 v=normalize(cameraPosition-w);float f=.04+.96*pow(1.-max(0.,dot(n,v)),4.);vec3 r=reflect(-v,n);r.y=abs(r.y);
   vec3 sky=mix(uHor,uTop,pow(r.y,.55));float ridge=.16+.13*vn(vec2(atan(r.x,r.z)*5.,2.));sky=mix(sky,mix(vec3(.16,.23,.17),vec3(.02,.035,.06),uN),smoothstep(ridge+.05,ridge-.05,r.y)*.75);
   float dep=max(0.,${WATER.toFixed(2)}-texture2D(tH,w.xz/${SIZE.toFixed(1)}+.5).r);float cl=exp(-dep*1.15);vec2 bent=w.xz+n.xz*dep*.9;vec3 bed=pow(texture2D(tD,bent*.42).rgb,vec3(1.15))*mix(vec3(.55,.72,.62),vec3(.05,.08,.13),uN);
   float ca=pow(1.-abs(vn(bent*1.6+uT*.35)-vn(bent*1.9-uT*.3+4.)),9.);bed*=1.+ca*.7*(1.-uN);
   vec3 deep=mix(mix(vec3(.03,.15,.17),vec3(.008,.02,.045),uN),bed,cl);vec3 col=mix(deep,sky,f);
   float foam=smoothstep(.34,.02,dep+(vn(w.xz*3.1+uT*.25)-.5)*.34)*smoothstep(.3,.62,vn(w.xz*7.+vec2(uT*.4,-uT*.6)));float fl=smoothstep(66.,40.,w.z);foam=max(foam,fl*smoothstep(.7,.86,vn(vec2(w.x*3.1,w.z*.7-uT*1.3))*.4+vn(w.xz*vec2(9.,5.)-vec2(0.,uT*3.))*.35+vn(w.xz*17.-vec2(0.,uT*5.))*.3)*.55);foam=max(foam,smoothstep(9.,2.,length(w.xz-vec2(${riverX(-131).toFixed(1)},-130.)))*smoothstep(.4,.72,vn(w.xz*2.6+vec2(0.,-uT*1.6))*.45+vn(w.xz*8.-vec2(0.,uT*3.))*.35+vn(w.xz*19.)*.25));col=mix(col,mix(vec3(.93,.97,1.),vec3(.2,.27,.42),uN),clamp(foam,0.,1.)*.62);col+=uC*pow(max(0.,dot(r,uS)),220.)*2.2*(1.-uN*.6);
   float al=mix(1.,.0,smoothstep(.05,.0,dep));al=max(al,foam*.8*step(.001,dep));col=mix(col,fogColor,smoothstep(fogNear,fogFar,vFogDepth));gl_FragColor=vec4(col,al);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   }`});
  const hd=new Uint16Array(H.length);for(let i=0;i<H.length;i++)hd[i]=THREE.DataUtils.toHalfFloat(clamp(H[i],-20,60));const ht=new THREE.DataTexture(hd,SEG+1,SEG+1,THREE.RedFormat,THREE.HalfFloatType);ht.minFilter=ht.magFilter=THREE.LinearFilter;ht.needsUpdate=true;
  Object.assign(m.uniforms,{tH:{value:ht},tD:{value:TEX.dirt},uT:U.time,uN:U.night,uS:U.sun,uC:U.sunCol,uTop:U.top,uHor:U.hor});
  const w=new THREE.Mesh(g,m);w.position.set(4,WATER,-3);w.renderOrder=1;scene.add(w);
  // the waterfall, falling in front of the cliff, with mist at its foot
  const fx=riverX(-136),top=hAt(fx,-143),fg=new THREE.PlaneGeometry(8.5,1,8,24),fp=fg.attributes.position;
  for(let i=0;i<fp.count;i++){const t=.5-fp.getY(i);const y=lerp(top+.5,WATER-.3,t);let z=-143.5+t*13;for(let q=-143.5;q<-124;q+=.5)if(hAt(fx+fp.getX(i),q)<y-.4){z=Math.max(q+.4,-143.5+t*9);break}fp.setXYZ(i,fx+fp.getX(i)*(1+t*.35),y,z)}
  const fm=new THREE.ShaderMaterial({transparent:true,side:THREE.DoubleSide,depthWrite:false,uniforms:{uT:U.time,uN:U.night},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 u;uniform float uT,uN;${NOISE_GL}void main(){float s=vn(vec2(u.x*16.,u.y*4.+uT*2.6))*.55+vn(vec2(u.x*42.,u.y*9.+uT*4.4))*.45;float e=smoothstep(0.,.16,u.x+s*.08-.04)*smoothstep(1.,.84,u.x-s*.08+.04);vec3 c=mix(vec3(.55,.72,.8),vec3(1.),smoothstep(.3,.75,s))*mix(1.,.3,uN);gl_FragColor=vec4(c,e*(.55+.45*smoothstep(.25,.65,s)));
   #include <colorspace_fragment>
   }`});
  const f=new THREE.Mesh(fg,fm);f.renderOrder=2;scene.add(f);
  MIST.push(...Array.from({length:9},(_,i)=>puff(fx+(i-4)*1.5,0,-128.5+(i%3),5.5,.26,i/9,3.2)));
}
const MIST=[];const puff=(x,y,z,s,o,ph,rise)=>{const m=new THREE.Sprite(new THREE.SpriteMaterial({map:TEX.puff,transparent:true,opacity:0,depthWrite:false}));m.userData={x,y,z,s,o,ph,rise};m.renderOrder=3;scene.add(m);return m};
function tickMist(t){const b=lerp(1,.32,U.night.value);for(const m of MIST){const d=m.userData,k=(t*(d.sp||.16)+d.ph)%1;m.position.set(d.x+Math.sin(k*4+d.ph*9)*.5+k*(d.drift||0),d.y+k*d.rise,d.z);m.scale.setScalar(d.s*(.5+k*.8));m.material.opacity=d.o*Math.sin(k*Math.PI);m.material.color.setScalar(b)}}

/* ---------- sky and hours ---------- */
const HOURS={dawn:{n:'Dawn',top:'#5f7fb4',hor:'#f4c5a4',sun:'#ffc291',si:2.3,sky:'#d3d6ec',gr:'#77715c',hi:1.9,dir:[.85,.22,-.35],night:0,tint:'#f3dccf',fog:480},
  day:{n:'Day',top:'#3b7cc4',hor:'#c5deee',sun:'#fff1d8',si:3.2,sky:'#dce9fa',gr:'#7d8560',hi:1.9,dir:[.45,.72,.42],night:0,tint:'#ffffff',fog:760},
  dusk:{n:'Golden hour',top:'#4a6aa6',hor:'#f7bd80',sun:'#ffb169',si:3.3,sky:'#d6d0e6',gr:'#8a7356',hi:1.9,dir:[-.78,.3,-.32],night:0,tint:'#ffe3c4',fog:560},
  night:{n:'Night',top:'#0a1330',hor:'#27365c',sun:'#93aeea',si:.85,sky:'#6f88c8',gr:'#2c3750',hi:1.25,dir:[-.35,.62,.45],night:1,tint:'#7585b4',fog:420}};
const TINT=[]; // materials that carry their own painted light and only need the hour's colour
let hour='dusk',sky;
function addSky(){sky=new THREE.Mesh(new THREE.SphereGeometry(1500,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{uT:U.time,uTop:U.top,uHor:U.hor,uS:U.sun,uC:U.sunCol,uN:U.night},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 d;uniform float uT,uN;uniform vec3 uTop,uHor,uS,uC;${NOISE_GL}float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.1+7.;a*=.5;}return s;}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(uHor,uTop,pow(y,.5));float s=max(0.,dot(v,uS));c+=uC*(pow(s,900.)*mix(6.,2.2,uN)+pow(s,14.)*.22*(1.-uN*.7));
  if(v.y>.02){vec2 p=v.xz/(v.y+.18)*1.5+uT*.006;float k=smoothstep(.5,.78,fb(p))*smoothstep(.02,.2,v.y);float li=smoothstep(.45,.85,fb(p+uS.xz*.12));vec3 cc=mix(mix(vec3(1.),uC,.35)*1.02,mix(uHor,uTop,.45),li*.6);cc=mix(cc,vec3(.11,.14,.25),uN);c=mix(c,cc,k*.85);
  vec2 g=vec2(atan(v.x,v.z)*90.,v.y*120.);float st=step(.985,h2(floor(g)))*smoothstep(.35,.05,length(fract(g)-.5));c+=st*uN*(1.-k)*vec3(.9,.95,1.);}
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`}));sky.renderOrder=-1;sky.frustumCulled=false;scene.add(sky)}
function setHour(k){hour=k;const o=HOURS[k];U.top.value.set(o.top);U.hor.value.set(o.hor);U.sunCol.value.set(o.sun);U.sun.value.fromArray(o.dir).normalize();U.night.value=o.night;
  sun.color.set(o.sun);sun.intensity=o.si;hemi.color.set(o.sky);hemi.groundColor.set(o.gr);hemi.intensity=o.hi;scene.fog.color.set(o.hor).lerp(new THREE.Color(o.top),.18);scene.fog.far=o.fog;scene.fog.near=o.night?30:60;
  for(const m of TINT)m.color.set(o.tint);if(MAT.glass){MAT.glass.emissiveIntensity=o.night?2.2:k==='day'?0:.9;MAT.lamp.emissiveIntensity=o.night?4:k==='day'?.2:1.6}if(fireflies)fireflies.visible=fireflies.userData.on&&(!!o.night||k==='dusk');if(butterflies)butterflies.userData.day=!o.night}

/* ---------- plants ---------- */
const COLLIDE=[]; // {x,z,r}
const plantMats=()=>{MAT.needle=sway(new THREE.MeshLambertMaterial({map:TEX.needles,alphaTest:.4,side:THREE.DoubleSide,vertexColors:true}),.006);MAT.bark=new THREE.MeshLambertMaterial({map:TEX.bark,normalMap:TEX.bark_n,normalScale:new THREE.Vector2(1.6,1.6)});
  MAT.leaf=sway(new THREE.MeshLambertMaterial({map:TEX.leaf,alphaTest:.45,side:THREE.DoubleSide,vertexColors:true}),.012);MAT.blossom=sway(new THREE.MeshLambertMaterial({map:TEX.blossom,alphaTest:.45,side:THREE.DoubleSide,vertexColors:true}),.012);
  MAT.rock=splatMat(new THREE.MeshLambertMaterial(),true);MAT.grass=sway(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),.22);MAT.flower=sway(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}),.12)};
const MAT={};
const paint=(g,f)=>{const p=g.attributes.position,c=new Float32Array(p.count*3),q=new THREE.Color();for(let i=0;i<p.count;i++)f(q,p.getX(i),p.getY(i),p.getZ(i),i).toArray(c,i*3);g.setAttribute('color',new THREE.BufferAttribute(c,3));return g};
function pineGeo(seed,tiers,seg){const R=rng(seed),gs=[];for(let i=0;i<tiers;i++){const t=i/(tiers-1),r=lerp(2.35,.5,Math.pow(t,.85))*(.92+R()*.16),h=lerp(2.9,2,t),y=lerp(1.5,7.9,t);const g=new THREE.ConeGeometry(r,h,seg,1,true);g.translate(0,h/2,0);const p=g.attributes.position,uv=g.attributes.uv;for(let k=0;k<p.count;k++){if(p.getY(k)<.1){const w=1+(R()-.5)*.22;p.setXYZ(k,p.getX(k)*w,-.15-R()*.3,p.getZ(k)*w)}uv.setXY(k,uv.getX(k)*(t<.5?2:1),uv.getY(k))}
    // keep the seam closed
    const last=p.count-1;p.setXYZ(last,p.getX(p.count-seg-1),p.getY(p.count-seg-1),p.getZ(p.count-seg-1));g.rotateY(R()*6);g.translate(0,y,0);gs.push(g)}
  const g=mergeGeometries(gs);g.computeVertexNormals();const n=g.attributes.normal;for(let i=0;i<n.count;i++)n.setY(i,Math.abs(n.getY(i))+.35);return paint(g,(c,x,y,z)=>c.setScalar(clamp(.55+Math.hypot(x,z)*.2+y*.022,0,1.15)))}
function leafGeo(seed,cards,blobs){const R=rng(seed),gs=[],n=[];for(let i=0;i<cards;i++){const b=blobs[i%blobs.length],a=R()*6.28,u=R()*2-1,s=Math.sqrt(1-u*u),r=b[3]*(.72+R()*.32),d=new THREE.Vector3(Math.cos(a)*s,u,Math.sin(a)*s);const g=new THREE.PlaneGeometry(1.9,1.9);g.rotateX(R()*3);g.rotateY(R()*6);g.translate(b[0]+d.x*r,b[1]+d.y*r*.8,b[2]+d.z*r);for(let k=0;k<4;k++)n.push(d.x,d.y+.45,d.z);gs.push(g)}
  const g=mergeGeometries(gs);g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));return paint(g,(c,x,y,z)=>c.setScalar(clamp(.5+(y-2)*.13+Math.hypot(x,z)*.09,.5,1.12)))}
const trunkGeo=(r0,r1,h,seg=7)=>new THREE.CylinderGeometry(r1,r0,h,seg).translate(0,h/2-.3,0);
const limb=(a,b,r,bark)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),g=new THREE.CylinderGeometry(r*.5,r,d.length(),6).translate(0,d.length()/2,0),u=g.attributes.uv,L=d.length();if(!bark)for(let i=0;i<u.count;i++)u.setXY(i,u.getY(i)*L/1.6,u.getX(i)*r*4);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));return g.translate(...a)};
const M4=new THREE.Matrix4(),Q=new THREE.Quaternion(),V=new THREE.Vector3(),S3=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
// instances are split into squares of the map, so what is behind the camera is never drawn
function scatter(list,parts,cell,parent=scene,shadow=true){const bins=new Map();for(const t of list){const k=Math.floor(t.x/cell)+','+Math.floor(t.z/cell)+','+(t.v||0);(bins.get(k)||bins.set(k,[]).get(k)).push(t)}
  for(const b of bins.values())for(const[geo,mat]of parts[b[0].v||0]){const m=new THREE.InstancedMesh(geo,mat,b.length);b.forEach((t,i)=>m.setMatrixAt(i,M4.compose(V.set(t.x,t.y,t.z),Q.setFromAxisAngle(UP,t.a),S3.set(t.s*(t.w||1),t.s,t.s*(t.w||1)))));m.castShadow=shadow;m.receiveShadow=shadow;m.computeBoundingSphere();parent.add(m)}}
const nearVillage=(x,z,m=0)=>Math.hypot(x-VILLAGE.x,z-VILLAGE.z)<VILLAGE.r+m;
function addForest(){const R=rng(11),list=[];
  const near=[[pineGeo(1,8,14),MAT.needle],[trunkGeo(.26,.08,8),MAT.bark]],near2=[[pineGeo(7,7,13),MAT.needle],[trunkGeo(.24,.08,7.5),MAT.bark]],far=[[pineGeo(3,5,7),MAT.needle]];
  for(let i=0;i<15000&&list.length<2300;i++){const x=(R()-.5)*470,z=(R()-.5)*470,h=hAt(x,z);if(h<1.4||h>72)continue;const f=fbm(x*.03+70,z*.03+30,3),edge=smooth(2.5,13,h);if(R()>edge*1.25+smooth(.56,.7,f)*.5)continue;
    if(nearVillage(x,z,3)||laneD(x,z)<4||slopeAt(x,z)>1.35)continue;if(Math.hypot(x-52,z-14)<27)continue;if(Math.abs(x-riverX(-136))<8&&z<-122)continue;
    const s=(.75+R()*.75)*lerp(1,.62,smooth(35,72,h)),d=Math.hypot(x,z);list.push({x,z,y:h-.15,a:R()*6.28,s,w:.85+R()*.3,v:d>150?2:i%2});if(d<150)COLLIDE.push({x,z,r:.45*s})}
  scatter(list,[near,near2,far],58);
  // rocks
  const rk=new THREE.IcosahedronGeometry(1,2),p=rk.attributes.position;for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i),k=.7+noise(X*1.4+5,Y*1.4+Z*1.9+5)*.5+noise(X*4+9,Z*4+Y*3+9)*.13;p.setXYZ(i,p.getX(i)*k,p.getY(i)*k*.7,p.getZ(i)*k)}const ng=mergeVertices(new THREE.BufferGeometry().setAttribute('position',p.clone()),1e-3);ng.computeVertexNormals();rk.copy(ng);
  const rocks=[];for(let i=0;i<2600&&rocks.length<210;i++){const x=(R()-.5)*260,z=(R()-.5)*300,h=hAt(x,z);const bank=h>-1.1&&h<.45;if(!bank&&R()>.09)continue;if(laneD(x,z)<3||nearVillage(x,z)||(Math.abs(x-BRIDGE.x)<14&&Math.abs(z-BRIDGE.z)<5))continue;const s=.18+Math.pow(R(),3)*1.5;rocks.push({x,z,y:h,a:R()*6,s,w:1+R()*.5});if(s>.6)COLLIDE.push({x,z,r:s})}scatter(rocks,[[[rk,MAT.rock]]],70)}
/* the trees and flowers the person has earned; rebuilt when the growth setting changes */
const grown=new THREE.Group();scene.add(grown);let earned=[];
/* what has grown: {items:['tree'|'grown'|'blossom'|'sapling'...], patches, homes:['house'|'hut'...], wild:{id:true}, bed, bedOf, week} */
const STARTER=[[-38,24],[-36,-4]];
function setGrowth(o){grown.traverse(m=>{if(m.isInstancedMesh)m.dispose()});grown.clear();for(const e of earned){const i=COLLIDE.indexOf(e);if(i>=0)COLLIDE.splice(i,1)}earned=[];
  const R=rng(23),b1=[[0,4.4,0,1.7],[1.2,3.7,.5,1.25],[-1.1,3.8,-.6,1.3],[.1,3.6,-1.3,1.2],[-.2,3.6,1.3,1.2]];
  if(!MAT.lg){MAT.lg=[leafGeo(4,120,b1),leafGeo(8,120,b1)];MAT.trunk=mergeGeometries([trunkGeo(.3,.16,3.2),limb([0,2,0],[1.2,3.7,.5],.12,1),limb([0,2.1,0],[-1.1,3.8,-.6],.12,1),limb([0,2.3,0],[.1,4.2,.9],.1,1)])}
  const kinds=[[[MAT.lg[0],MAT.leaf],[MAT.trunk,MAT.bark]],[[MAT.lg[1],MAT.blossom],[MAT.trunk,MAT.bark]]],list=[];
  const plant=(x,z,s,v)=>{list.push({x,z,y:hAt(x,z)-.05,a:R()*6,s,v});const c={x,z,r:Math.max(.12,.42*s)};earned.push(c);COLLIDE.push(c)};
  for(let i=0,k=0;k<o.items.length&&i<160;i++){const a=i*2.4,r=4.2+3.2*Math.sqrt(i),x=52+Math.cos(a)*r+R()-.5,z=14+Math.sin(a)*r+R()-.5,j=R();if(laneD(x,z)<1.6||hAt(x,z)<.1)continue;const t=o.items[k++];plant(x,z,t==='sapling'?.32+j*.08:.88+j*.32,t==='blossom'?1:0)}
  // this week's young tree, beside today's flower bed
  if(o.week>0)plant(WEEK.x,WEEK.z,[0,.12,.22,.36,.55][o.week],0);
  scatter(list,kinds,60,grown);
  const pet=[];for(let k=0;k<5;k++){const a=k*1.257,q=new THREE.CircleGeometry(.062,5).rotateX(-1.25).translate(0,.34,.058).rotateY(a);pet.push(paint(q,c=>c.set('#ffffff')))}
  const mid=paint(new THREE.SphereGeometry(.036,6,4).translate(0,.352,0),c=>c.set('#f2b632')),stem=paint(new THREE.PlaneGeometry(.014,.34).translate(0,.17,0),c=>c.set('#4d7a30')),fg=mergeGeometries([...pet,mid,stem].map(q=>q.index?q.toNonIndexed():q));fg.computeVertexNormals();for(let i=0;i<fg.attributes.normal.count;i++)fg.attributes.normal.setXYZ(i,0,1,0);
  const cols=['#ffffff','#f7c948','#e8638c','#8f7be8','#f08a4b','#6fa8f0'].map(c=>new THREE.Color(c)),PER=26,np=Math.min(o.patches,110),N=170+np*PER+5,m=new THREE.InstancedMesh(fg,MAT.flower,N);let k=0;
  const ok=(x,z)=>{const h=hAt(x,z);return h>.3&&h<8&&laneD(x,z)>1.5&&!nearVillage(x,z,-22)};
  const put=(x,z,s,c)=>{m.setMatrixAt(k,M4.compose(V.set(x,hAt(x,z)-.02,z),Q.setFromAxisAngle(UP,R()*6),S3.setScalar(s)));m.setColorAt(k++,c)};
  for(let i=0;i<4000&&k<170;i++){const x=(R()-.5)*170+6,z=(R()-.5)*230-6;if(ok(x,z))put(x,z,.7+R()*.5,cols[R()*2|0])}
  // one round patch for each perfect day, spreading out from today's bed
  for(let i=0,p=0;p<np&&i<900;i++){const a=i*2.4,r=4+2.9*Math.sqrt(i),px=BED.x+Math.cos(a)*r,pz=BED.z+Math.sin(a)*r;if(!ok(px,pz))continue;const c=cols[p%6];for(let q=0;q<PER;q++){const b=R()*6.28,d=Math.sqrt(R())*1.25,x=px+Math.cos(b)*d,z=pz+Math.sin(b)*d;if(hAt(x,z)>.1)put(x,z,.85+R()*.7,R()<.8?c:cols[0])}p++}
  // today's bed: one flower opens for each finished task, the rest are still buds
  const n=Math.max(0,o.bedOf||0),bud=[];for(let i=0;i<n;i++){const a=i/n*6.28,x=BED.x+Math.cos(a)*.62,z=BED.z+Math.sin(a)*.62;if(i<o.bed)put(x,z,2.1,cols[(i+1)%6]);else bud.push(paint(new THREE.CylinderGeometry(.012,.016,.4,5).translate(x,hAt(x,z)+.2,z),c=>c.set('#4d7a30')),paint(new THREE.SphereGeometry(.05,7,6).scale(1,1.5,1).translate(x,hAt(x,z)+.44,z),c=>c.set('#7fa050')))}
  if(bud.length)grown.add(new THREE.Mesh(mergeGeometries(bud),MAT.plain||(MAT.plain=new THREE.MeshLambertMaterial({vertexColors:true}))));
  if(n){const st=[];for(let i=0;i<13;i++){const a=i/13*6.28,x=BED.x+Math.cos(a)*1.2,z=BED.z+Math.sin(a)*1.2;st.push(new THREE.IcosahedronGeometry(.2+R()*.07,1).scale(1.2,.7,1).rotateY(R()*6).translate(x,hAt(x,z)+.05,z))}const q=new THREE.Mesh(mergeGeometries(st),MAT.rock);q.castShadow=q.receiveShadow=true;const soil=new THREE.Mesh(new THREE.CircleGeometry(1.15,20).rotateX(-Math.PI/2).translate(BED.x,hAt(BED.x,BED.z)+.09,BED.z),new THREE.MeshLambertMaterial({color:'#5a4330'}));soil.receiveShadow=true;grown.add(q,soil);const c={x:BED.x,z:BED.z,r:1.25};earned.push(c);COLLIDE.push(c)}
  m.count=k;m.receiveShadow=true;m.frustumCulled=false;grown.add(m);
  houses.forEach((h,i)=>{const t=i<2?'house':o.homes[i-2];h.visible=!!t;h.scale.setScalar(t==='hut'?.72:1)});
  if(fireflies)fireflies.userData.on=!!o.wild.fireflies;if(butterflies)butterflies.visible=!!o.wild.butterflies;setHour(hour)}
const BED={x:33,z:54},WEEK={x:36.6,z:50.5};

/* grass follows the walker: a fixed carpet of tufts that wraps round as they move */
let grass;const GN=13500,GS=36,gpos=[];
function addGrass(){const R=rng(3),bl=[];for(let i=0;i<6;i++){const a=R()*6.28,h=.11+R()*.15,b=new THREE.BufferGeometry(),w=.013,lx=(R()-.5)*.11,lz=(R()-.5)*.11,ox=(R()-.5)*.24,oz=(R()-.5)*.24,cx=Math.cos(a)*w,cz=Math.sin(a)*w;
    b.setAttribute('position',new THREE.Float32BufferAttribute([ox-cx,0,oz-cz,ox+cx,0,oz+cz,ox+lx*.4-cx*.7,h*.6,oz+lz*.4-cz*.7,ox+cx,0,oz+cz,ox+lx*.4+cx*.7,h*.6,oz+lz*.4+cz*.7,ox+lx*.4-cx*.7,h*.6,oz+lz*.4-cz*.7,ox+lx*.4-cx*.7,h*.6,oz+lz*.4-cz*.7,ox+lx*.4+cx*.7,h*.6,oz+lz*.4+cz*.7,ox+lx,h,oz+lz],3));bl.push(b)}
  const g=mergeGeometries(bl);g.setAttribute('normal',new THREE.Float32BufferAttribute(Array(g.attributes.position.count).fill([0,1,0]).flat(),3));paint(g,(c,x,y)=>c.setRGB(1,1,1).multiplyScalar(lerp(.62,1.08,y/.24)));
  grass=new THREE.InstancedMesh(g,MAT.grass,GN);grass.frustumCulled=false;grass.receiveShadow=true;const c=new THREE.Color();for(let i=0;i<GN;i++){gpos.push({ox:R()*GS,oz:R()*GS,a:R()*6,s:.7+R()*.8,cx:1e9,cz:1e9});grass.setColorAt(i,c.setHSL(.215+R()*.05,.5,.3+R()*.08))}scene.add(grass)}
function tickGrass(px,pz){let ch=false;for(let i=0;i<GN;i++){const g=gpos[i],x=g.ox+Math.round((px-g.ox)/GS)*GS,z=g.oz+Math.round((pz-g.oz)/GS)*GS;if(x===g.cx&&z===g.cz)continue;g.cx=x;g.cz=z;ch=true;const h=hAt(x,z),ok=h>-.15&&h<40&&laneD(x,z)>1.35&&slopeAt(x,z)<.9&&!onBridge(x,z)&&!onJetty(x,z)&&!inHouse(x,z,.1);grass.setMatrixAt(i,M4.compose(V.set(x,h-.03,z),Q.setFromAxisAngle(UP,g.a),S3.setScalar(ok?g.s:0)))}if(ch)grass.instanceMatrix.needsUpdate=true}

/* ---------- the village ---------- */
let houses,fireflies,butterflies;const BOX=[]; // walls to walk around: {x,z,w,d,a}
const inHouse=(x,z,m)=>BOX.some(b=>{if(b.house&&!b.house.visible)return false;const c=Math.cos(b.a),s=Math.sin(b.a),dx=x-b.x,dz=z-b.z;return Math.abs(dx*c-dz*s)<b.w/2+m&&Math.abs(dx*s+dz*c)<b.d/2+m});
const box=(w,h,d,x,y,z,t=1.6)=>{const g=new THREE.BoxGeometry(w,h,d),u=g.attributes.uv,n=g.attributes.normal;for(let i=0;i<u.count;i++){const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i));u.setXY(i,u.getX(i)*(nx>.5?d:w)/t,u.getY(i)*(ny>.5?d:h)/t)}if(h>w*1.5&&h>d*1.5&&w<.3)for(let i=0;i<u.count;i++)u.setXY(i,u.getY(i),u.getX(i)+x*.37+z*.21);return g.translate(x,y,z)};
function slab(w,len,th,x,y,z,rz){const g=box(len,th,w,0,0,0,1.5);const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getY(i),u.getX(i));g.rotateZ(rz);return g.translate(x,y,z)}
function gable(w,h,d,z){const s=new THREE.Shape([new THREE.Vector2(-w/2,0),new THREE.Vector2(w/2,0),new THREE.Vector2(0,h)]),g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false}),u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)/1.6,u.getY(i)/1.6);return g.translate(0,0,z)}
// darker near the ground and under the eaves, as old walls are
const weather=(g,f)=>f?paint(g,(c,x,y,z)=>c.setScalar(f(x,y,z))):g;
function house(R,o){const w=o.w,d=o.d,h=o.h,P={wood:[],plaster:[],stone:[],roof:[],glass:[]};const add=(k,...g)=>P[k].push(...g);
  add('stone',box(w+.3,1.5,d+.3,0,-.2,0));const low=o.two?2.5:h;add('plaster',box(w,low,d,0,.5+low/2,0));if(o.two)add('wood',box(w+.35,h-2.5,d+.35,0,3+(h-2.5)/2,0));
  const top=.5+h,rh=w*.44,ov=.75,run=Math.hypot(w/2+ov,rh*(w/2+ov)/(w/2)),ang=Math.atan2(rh,w/2);
  add(o.two?'wood':'plaster',gable(w+(o.two?.3:0),rh,d+(o.two?.3:0),-(d+(o.two?.3:0))/2).translate(0,top,0));
  for(const s of[1,-1])add('roof',slab(d+1.7,run,.2,s*(w/2+ov)/2,top+rh-rh*(w/2+ov)/(w/2)/2+.14,0,-s*ang));
  add('wood',box(.2,.2,d+1.75,0,top+rh+.2,0));
  // corner posts, beams, door and windows
  for(const sx of[1,-1])for(const sz of[1,-1])add('wood',box(.2,low,.2,sx*w/2,.5+low/2,sz*d/2));
  for(const sz of[1,-1]){add('wood',box(w,.18,.14,0,.5+low-.09,sz*d/2),box(w+.2,.18,.16,0,top,sz*(d/2+(o.two?.18:0))));for(const s of[1,-1])add('wood',box(.13,Math.hypot(w/2,rh)*1.0,.13,0,0,0).rotateZ(s*(Math.PI/2-ang)).translate(s*w/4,top+rh/2-.05,sz*(d/2+.8)))}
  const win=(x,y,z,ry)=>{const f=[box(1,1.16,.1,0,0,0)],gl=[box(.8,.96,.13,0,0,0)];f.push(box(.07,1,.16,0,0,0),box(.84,.07,.16,0,0,0),box(1.2,.1,.24,0,-.6,.04),box(.42,1.1,.07,-.76,0,.04),box(.42,1.1,.07,.76,0,.04));for(const q of f)add('wood',q.rotateY(ry).translate(x,y,z));add('glass',gl[0].rotateY(ry).translate(x,y,z))};
  add('wood',box(1.15,2.15,.16,-w*.2,1.5,d/2+.03),box(1.4,.14,.26,-w*.2,2.64,d/2+.05));add('stone',box(1.6,.5,1,-w*.2,.22,d/2+.55),box(1.9,.3,1.6,-w*.2,.05,d/2+.7));
  win(w*.24,1.75,d/2,0);for(const s of[1,-1]){win(s*w/2,1.75,d*.22,s*Math.PI/2);win(s*w/2,1.75,-d*.22,s*Math.PI/2)}win(0,1.75,-d/2,Math.PI);
  if(o.two){const z=d/2+.18;win(-w*.22,4,z,0);win(w*.22,4,z,0);add('wood',box(w+.3,.12,1,0,2.95,d/2+.55),box(w+.3,.1,.1,0,3.85,d/2+1));for(let i=0;i<=w/.32;i++)add('wood',box(.06,.85,.06,-w/2+i*.32,3.4,d/2+1))}else win(0,top+rh*.36,d/2,0);
  add('stone',box(.75,2.3,.75,w*.24,top+rh*.75,-d*.2),box(.95,.16,.95,w*.24,top+rh*.75+1.2,-d*.2));
  if(o.tower){add('plaster',box(2.8,9,2.8,0,4.5,-d/2-1.2));const c=new THREE.ConeGeometry(2.35,4.6,4).rotateY(Math.PI/4).translate(0,11.3,-d/2-1.2);add('roof',c);for(const a of[0,1.571,-1.571,3.1416])win(Math.sin(a)*1.4,7.4,-d/2-1.2+Math.cos(a)*1.4,a);add('wood',box(.1,1.1,.1,0,14,-d/2-1.2),box(.6,.1,.1,0,14.1,-d/2-1.2))}
  const grp=new THREE.Group();for(const k in P)if(P[k].length){const m=new THREE.Mesh(weather(mergeGeometries(P[k].map(g=>g.index?g.toNonIndexed():g)),k==='glass'?null:(x,y,z)=>{const eave=top-.05;return lerp(.6,1,smooth(.1,1.5,y+noise(x*1.7+20,z*1.7+20)*.7))*(k==='plaster'||k==='wood'?lerp(1,.7,smooth(eave-.9,eave,y)*(y<eave+.1?1:0)):1)*(k==='roof'?.86+.28*noise(x*.8+9,z*.8+y+9):1)}),MAT[k]);m.castShadow=m.receiveShadow=true;grp.add(m)}
  grp.userData.chimney=[w*.24,top+rh*.75+1.4,-d*.2];return grp}
function addVillage(){const R=rng(77);MAT.wood=new THREE.MeshLambertMaterial({map:TEX.wood,normalMap:TEX.wood_n,normalScale:new THREE.Vector2(1.3,1.3),vertexColors:true});MAT.plaster=new THREE.MeshLambertMaterial({map:TEX.plaster,normalMap:TEX.plaster_n,normalScale:new THREE.Vector2(0.9,0.9),vertexColors:true});MAT.stone=new THREE.MeshLambertMaterial({map:TEX.stone,normalMap:TEX.stone_n,normalScale:new THREE.Vector2(1.8,1.8),vertexColors:true});MAT.roof=new THREE.MeshLambertMaterial({map:TEX.roof,normalMap:TEX.roof_n,normalScale:new THREE.Vector2(1.7,1.7),vertexColors:true});MAT.glass=new THREE.MeshLambertMaterial({color:'#5d7480',emissive:'#ffb257',emissiveIntensity:0});MAT.lamp=new THREE.MeshLambertMaterial({color:'#ffdf9e',emissive:'#ffb44d',emissiveIntensity:1});
  const plan=[[-38,24,8,7,5.4,1],[-55,18,7,8,3.1,0],[-62,-10,7,7,5.2,1],[-36,-4,7,8,3.1,0],[-52,-14,6.4,7,3,0],[-69,6,7,8,5.3,1],[-46,38,7,8,3.1,0],[-62,32,8,7,5.4,1],[-31,-20,6.4,7,3,0],[-72,20,6.4,7,3,0],[-82,8,7,7,5.2,1],[-76,33,7,8,3.1,0],[-72,-24,7,7,5.2,1],[-66,45,6.4,7,3,0]];
  houses=plan.map(([x,z,w,d,h,two],i)=>{const g=house(R,{w,d,h,two}),a=Math.atan2(-46-x,10-z);g.position.set(x,Math.min(hAt(x-3,z-3),hAt(x+3,z+3),hAt(x-3,z+3),hAt(x+3,z-3))+.05,z);g.rotation.y=a;scene.add(g);BOX.push({x,z,w:w+.5,d:d+.6,a,house:g});if(i%2===0){const c=new THREE.Vector3(...g.userData.chimney).applyAxisAngle(UP,a).add(g.position);for(let k=0;k<4;k++){const m=puff(c.x,c.y,c.z,1.9,.2,k/4+i*.07,5);m.userData.drift=2;m.userData.sp=.1;m.userData.house=g;MIST.push(m)}}return g});
  const ch=house(R,{w:7,d:11,h:4.4,two:0,tower:1});ch.position.set(-57,hAt(-57,-28)+.1,-27);ch.rotation.y=.35;scene.add(ch);BOX.push({x:-57,z:-27,w:7.4,d:11.4,a:.35});BOX.push({x:-57-Math.sin(.35)*6.7,z:-27-Math.cos(.35)*6.7,w:3,d:3,a:.35});
  // well, bridge, lanterns, fence, benches
  const st=[],wd=[],lm=[],rf=[],wy=hAt(-46,10);st.push(new THREE.CylinderGeometry(1.15,1.25,1,14,1,true).translate(-46,wy+.45,10),new THREE.TorusGeometry(1.15,.14,6,16).rotateX(Math.PI/2).translate(-46,wy+.95,10));for(const s of[1,-1])wd.push(box(.14,2.5,.14,-46+s*1.1,wy+1.3,10));wd.push(box(2.4,.12,.12,-46,wy+2.1,10));for(const s of[1,-1])rf.push(slab(1.9,1.6,.1,-46+s*.65,wy+2.85,10,-s*.6));COLLIDE.push({x:-46,z:10,r:1.35});
  // the bridge: deck, rails and beams follow one arch that starts and ends on the banks
  const BL=BRIDGE.half,nb=Math.round(BL*2/.62),bz=BRIDGE.z,sl=x=>Math.atan((bridgeY(x+.1)-bridgeY(x-.1))/.2);
  for(let i=0;i<nb;i++){const x=BRIDGE.x-BL+(i+.5)*BL*2/nb;wd.push(box(BL*2/nb-.035,.12,3.4,0,-.06,0).rotateZ(sl(x)).translate(x,bridgeY(x),bz))}
  const np=10,px=i=>BRIDGE.x-BL+.25+i*(BL*2-.5)/np;for(const s of[1,-1])for(let i=0;i<=np;i++){const x=px(i);wd.push(box(.17,1.35,.17,x,bridgeY(x)+.4,bz+s*1.6));if(i<np){const x2=px(i+1);for(const[h,t]of[[1,.085],[.55,.055],[-.24,.17]])wd.push(limb([x,bridgeY(x)+h,bz+s*(h<0?1.3:1.6)],[x2,bridgeY(x2)+h,bz+s*(h<0?1.3:1.6)],t).scale(1,1,1))}}
  for(const e of[-3.3,3.3]){const x=BRIDGE.x+e,t=bridgeY(x)-.22,b=hAt(x,bz)-.8;st.push(box(1.1,t-b,3,x,(t+b)/2,bz),box(1.35,.2,3.3,x,t-.05,bz))}
  for(const s of[1,-1]){const x=BRIDGE.x+s*(BL-1.5),t=bridgeY(x)-.14;st.push(box(2.6,2.6,3.7,x,t-1.3-.12,bz));const e=BRIDGE.x+s*(BL+.45);st.push(box(1.15,.5,3.5,e,bridgeY(BRIDGE.x+s*BL)-.25,bz))}
  for(const[x,z]of[[-27,13.5],[-36,14.5],[-43,2],[-52,9],[-44.5,-12],[BRIDGE.x+10.6,BRIDGE.z+2.4],[BRIDGE.x-10.6,BRIDGE.z+2.4],[-35,32],[-31,-31]]){const y=hAt(x,z);wd.push(box(.12,2.5,.12,x,y+1.2,z),box(.5,.08,.08,x+.2,y+2.4,z));lm.push(box(.22,.3,.22,x+.4,y+2.15,z));rf.push(new THREE.ConeGeometry(.22,.16,4).rotateY(.785).translate(x+.4,y+2.38,z));COLLIDE.push({x,z,r:.18})}
  for(const[a,b]of[[[-28,40],[-28,56]],[[-28,56],[-50,60]],[[-50,60],[-54,46]]]){const n=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/2);for(let i=0;i<=n;i++){const x=lerp(a[0],b[0],i/n),z=lerp(a[1],b[1],i/n),y=hAt(x,z);if(laneD(x,z)<2)continue;wd.push(box(.13,1.2,.13,x,y+.5,z));if(i<n){const x2=lerp(a[0],b[0],(i+1)/n),z2=lerp(a[1],b[1],(i+1)/n);if(laneD(x2,z2)<2)continue;for(const q of[.45,.9])wd.push(limb([x,y+q,z],[x2,hAt(x2,z2)+q,z2],.05))}}}
  for(const[x,z,a]of[[-41,13,1.2],[-49,6,-2],[-33,80,2.6]]){const y=hAt(x,z);for(const g of[box(1.8,.09,.45,0,.48,0),box(1.8,.4,.07,0,.85,-.22),box(.1,.5,.4,-.75,.23,0),box(.1,.5,.4,.75,.23,0)])wd.push(g.rotateY(a).translate(x,y,z))}
  // jetty on the lake
  for(let i=0;i<9;i++)if(hAt(JETTY.x+i*.86-.4,JETTY.z)<.3)wd.push(box(.8,.1,1.9,JETTY.x+i*.86,.12,JETTY.z));for(const i of[1,4,8])for(const s of[1,-1])if(hAt(JETTY.x+i*.86,JETTY.z+s*.85)<.3)wd.push(box(.16,2.8,.16,JETTY.x+i*.86,-.9,JETTY.z+s*.85));
  for(const[k,l]of[['stone',st],['wood',wd],['lamp',lm],['roof',rf]]){const m=new THREE.Mesh(weather(mergeGeometries(l.map(g=>g.index?g.toNonIndexed():g)),(x,y,z)=>.84+.24*noise(x*2.1+300,z*2.1+y*1.3+300)),MAT[k]);m.castShadow=m.receiveShadow=true;scene.add(m)}
  // fireflies
  const n=140,p=new Float32Array(n*3);for(let i=0;i<n;i++){let x,z,h;do{x=(R()-.5)*120;z=(R()-.5)*170+10;h=hAt(x,z)}while(h<-.4||h>9);p.set([x,h+.4+R()*1.8,z],i*3)}const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.BufferAttribute(p,3));
  fireflies=new THREE.Points(fg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uT:U.time},vertexShader:'uniform float uT;varying float a;void main(){vec3 p=position;float k=p.x*3.1+p.z*1.7;p+=vec3(sin(uT*.7+k),sin(uT*.9+k*2.)*.5,cos(uT*.6+k*1.3))*.9;a=pow(.5+.5*sin(uT*1.8+k*4.),3.);vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=min(26.,90./-m.z);gl_Position=projectionMatrix*m;}',fragmentShader:'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.86,.4,a*smoothstep(.5,0.,d));}'}));scene.add(fireflies)}
function addButterflies(){butterflies=new THREE.Group();const w=new THREE.PlaneGeometry(.11,.13).translate(.06,0,0).rotateX(-1.4);['#f7c948','#fff3d6','#6fa8f0','#f08a4b'].forEach((c,j)=>{const m=new THREE.MeshLambertMaterial({color:c,side:THREE.DoubleSide});for(let i=0;i<4;i++){const b=new THREE.Group(),l=new THREE.Mesh(w,m),r=new THREE.Mesh(w,m);r.rotation.y=Math.PI;b.add(l,r);b.userData={l,r,p:(j*4+i)*1.7,x:BED.x+Math.cos(j*4+i)*(2+i*2.5),z:BED.z+Math.sin(j*4+i)*(2+i*2.5)};butterflies.add(b)}});butterflies.visible=false;scene.add(butterflies)}
function tickButterflies(t){if(!butterflies.visible)return;for(const b of butterflies.children){const u=b.userData,q=t*.5+u.p,x=u.x+Math.sin(q)*2.2+Math.sin(q*2.3)*.6,z=u.z+Math.cos(q*.8)*2.2,f=Math.sin(t*15+u.p*3)*1.05;b.visible=butterflies.userData.day!==false;b.position.set(x,Math.max(hAt(x,z),WATER)+.7+Math.sin(q*3.1)*.35,z);b.rotation.y=Math.atan2(Math.cos(q),-Math.sin(q*.8));u.l.rotation.z=f;u.r.rotation.z=-f}}
const JETTY={x:-39,z:92};
let bridgeEnds=null;
function bridgeY(x){if(!bridgeEnds)bridgeEnds=[-1,1].map(s=>Math.max(...[-1.7,0,1.7].map(d=>hAt(BRIDGE.x+s*BRIDGE.half,BRIDGE.z+d)))+.04);const t=clamp((x-BRIDGE.x)/BRIDGE.half,-1,1);return lerp(...bridgeEnds,(t+1)/2)+1.3*Math.cos(t*Math.PI/2)}
const onBridge=(x,z)=>Math.abs(x-BRIDGE.x)<BRIDGE.half+.9&&Math.abs(z-BRIDGE.z)<1.45;
const onJetty=(x,z)=>x>JETTY.x-.5&&x<JETTY.x+7.2&&Math.abs(z-JETTY.z)<.9;
const floorAt=(x,z)=>onBridge(x,z)?Math.max(hAt(x,z),bridgeY(x)):onJetty(x,z)?Math.max(hAt(x,z),.17):hAt(x,z);
// the rails: you cross the bridge along it, not through its sides
const rail=(x,z)=>Math.abs(x-BRIDGE.x)<BRIDGE.half&&Math.abs(Math.abs(z-BRIDGE.z)-1.62)<.2;
function canStand(x,z,from){if(rail(x,z))return false;if(Math.abs(x)>165||z<-150||z>185)return false;if(onBridge(x,z)||onJetty(x,z))return true;const h=hAt(x,z);if(h<WATER-.25)return false;if(inHouse(x,z,.35))return false;return!(slopeAt(x,z)>1.15&&h>from+.02)}
function buildWorld(){makeTextures();buildHeights();plantMats();addSky();addGround();addWater();addVillage();addForest();addGrass();addButterflies()}
