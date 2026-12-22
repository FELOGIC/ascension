/* Characters: the two that come with the valley, and the ones the person adds (3D file or picture). */
'use strict';
const {GLTFLoader,SkeletonUtils,VRMLoaderPlugin,VRMUtils}=LIB3D;
// fine strands on animals; the people keep their clean anime look
function furry(o){o.geometry.computeBoundingBox();const b=o.geometry.boundingBox,k=(1/Math.max(b.max.x-b.min.x,b.max.y-b.min.y,b.max.z-b.min.z)).toFixed(5);
  o.material.onBeforeCompile=s=>{s.vertexShader='varying vec3 vF;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nvF=position*${k};`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vF;'+NOISE_GL).replace('#include <color_fragment>',`#include <color_fragment>
     {vec2 q=vec2(vF.x*1.3+vF.y,vF.z+vF.y*.35);q+=vn(q*9.)*.03;float near=smoothstep(26.,5.,1./gl_FragCoord.w),f=vn(q*vec2(150.,42.))*.6+vn(q*vec2(310.,80.)+7.)*.4;diffuseColor.rgb*=1.+((f-.5)*.62+(vn(q*13.)-.5)*.22)*near;}`)};o.material.customProgramCacheKey=()=>'fur'+k}
/* ---------- saved on this device only ---------- */
const store={mem:new Map(),db:null,
  async open(){try{this.db=await new Promise((ok,no)=>{const r=indexedDB.open('ascension-valley',1);r.onupgradeneeded=()=>r.result.createObjectStore('chars',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);setTimeout(()=>no(new Error('slow')),4000)})}catch(e){this.db=null}},
  run(mode,f){return new Promise((ok,no)=>{const t=this.db.transaction('chars',mode),q=f(t.objectStore('chars'));t.oncomplete=()=>ok(q&&q.result);t.onerror=t.onabort=()=>no(t.error)})},
  async all(){try{if(this.db)return await this.run('readonly',s=>s.getAll())}catch(e){}return[...this.mem.values()]},
  async put(c){this.mem.set(c.id,c);if(!this.db)return false;try{await this.run('readwrite',s=>s.put(c));return true}catch(e){return false}},
  async del(id){this.mem.delete(id);if(this.db)try{await this.run('readwrite',s=>s.delete(id))}catch(e){}}};
const prefs={get(){try{return JSON.parse(localStorage.getItem('ascension.valley3d'))||{}}catch(e){return{}}},set(o){try{localStorage.setItem('ascension.valley3d',JSON.stringify({...this.get(),...o}))}catch(e){}}};

/* ---------- loading ---------- */
const fromB64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer};
function parseGLB(buf){const l=new GLTFLoader();
  l.register(p=>{p.textureLoader=new THREE.TextureLoader(p.options.manager);return{name:'plain_images'}}); // image tags work where fetch() of a blob is not allowed
  l.register(p=>new VRMLoaderPlugin(p));return new Promise((ok,no)=>l.parse(buf,'',ok,no))}
const models={};const getModel=n=>models[n]||(models[n]=fetch('models/'+n+'.json').then(r=>{if(!r.ok)throw new Error(n+' '+r.status);return r.json()}).then(j=>parseGLB(fromB64(j[0].b64))).then(g=>{
  g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;o.material=new THREE.MeshBasicMaterial({vertexColors:true,side:o.material.side,color:HOURS[hour].tint});if(n!=='hero'&&n!=='girl')furry(o);TINT.push(o.material)}});return g}).catch(e=>{delete models[n];throw e}));
const shrink=(t,max)=>{const i=t&&t.image;if(!i||!i.width||Math.max(i.width,i.height)<=max)return;const k=max/Math.max(i.width,i.height),c=document.createElement('canvas');c.width=Math.max(1,i.width*k|0);c.height=Math.max(1,i.height*k|0);c.getContext('2d').drawImage(i,0,0,c.width,c.height);t.image=c;t.needsUpdate=true};

/* ---------- a walk for models that bring no animation of their own ---------- */
const BONES={hips:/hips?$|pelvis|センター/i,spine:/spine0?1?$|spine$/i,chest:/chest|spine0?2$/i,neck:/neck/i,head:/head$/i,
  LUA:/(left|l[_.\s-]|[_.\s-]l$).*(upper_?arm|^arm)|leftarm$|upper_?arm[_.\s-]?l(eft)?$|^l[_-]?(upper)?arm$/i,RUA:/(right|r[_.\s-]).*upper_?arm|rightarm$|upper_?arm[_.\s-]?r(ight)?$|^r[_-]?(upper)?arm$/i,
  LLA:/left_?fore_?arm|left_?lower_?arm|(fore|lower)_?arm[_.\s-]?l(eft)?$/i,RLA:/right_?fore_?arm|right_?lower_?arm|(fore|lower)_?arm[_.\s-]?r(ight)?$/i,
  LUL:/left_?up_?leg|left_?upper_?leg|thigh[_.\s-]?l(eft)?$|(upper_?)leg[_.\s-]?l$|left_?thigh/i,RUL:/right_?up_?leg|right_?upper_?leg|thigh[_.\s-]?r(ight)?$|(upper_?)leg[_.\s-]?r$|right_?thigh/i,
  LLL:/leftleg$|left_?lower_?leg|(calf|shin|lower_?leg)[_.\s-]?l(eft)?$|left_?(knee|calf|shin)/i,RLL:/rightleg$|right_?lower_?leg|(calf|shin|lower_?leg)[_.\s-]?r(ight)?$|right_?(knee|calf|shin)/i};
const VB={hips:'hips',spine:'spine',chest:'chest',neck:'neck',head:'head',LUA:'leftUpperArm',RUA:'rightUpperArm',LLA:'leftLowerArm',RLA:'rightLowerArm',LUL:'leftUpperLeg',RUL:'rightUpperLeg',LLL:'leftLowerLeg',RLL:'rightLowerLeg'};
// every bone gets a turn given in the body's own axes (x to its left, y up, z forward), whatever its rest pose
function boneRig(root,find){root.updateMatrixWorld(true);const inv=root.getWorldQuaternion(new THREE.Quaternion()).invert(),b={};
  for(const k in BONES){const n=find(k);if(!n||b[k])continue;const pw=inv.clone().multiply(n.parent.getWorldQuaternion(new THREE.Quaternion()));b[k]={n,rest:n.quaternion.clone(),pw,pi:pw.clone().invert(),down:new THREE.Quaternion()}}
  const pos=n=>root.worldToLocal(n.getWorldPosition(new THREE.Vector3()));
  for(const[a,c]of[['LUA','LLA'],['RUA','RLA']])if(b[a]&&b[c]){const d=pos(b[c].n).sub(pos(b[a].n)).normalize(),side=Math.sign(d.x)||1;b[a].down.setFromUnitVectors(d,new THREE.Vector3(side*.2,-1,.02).normalize());b[a].side=side;b[c].bend=1}
  return b.LUL&&b.RUL?b:null}
const _q=new THREE.Quaternion(),_e=new THREE.Euler();
function turn(b,x,y=0,z=0){if(!b)return;_q.setFromEuler(_e.set(x,y,z)).multiply(b.down);b.n.quaternion.copy(b.pi).multiply(_q).multiply(b.pw).multiply(b.rest)}
function pose(b,t,ph,w,run,air=0){if(air>.02){ // knees up, arms out
  turn(b.LUL,-.95*air);turn(b.RUL,-.35*air);turn(b.LLL,1.25*air);turn(b.RLL,.95*air);turn(b.LUA,-.55*air,0,.35*air*(b.LUA?.side||1));turn(b.RUA,-.35*air,0,.35*air*(b.RUA?.side||-1));turn(b.LLA,-.7*air);turn(b.RLA,-.7*air);turn(b.spine,.1*air);turn(b.head,-.08*air);return 0}
  const s=Math.sin(ph),c=Math.cos(ph),A=w*lerp(.48,.8,run),br=Math.sin(t*1.7)*.02;
  // knees fold back while that leg swings forward
  turn(b.LUL,-s*A-run*w*.12);turn(b.RUL,s*A-run*w*.12);turn(b.LLL,w*(.12+lerp(.75,1.35,run)*Math.max(0,c)));turn(b.RLL,w*(.12+lerp(.75,1.35,run)*Math.max(0,-c)));
  turn(b.LUA,s*A*.75);turn(b.RUA,-s*A*.75);turn(b.LLA,-.12-w*lerp(.25,1.25,run));turn(b.RLA,-.12-w*lerp(.25,1.25,run));
  turn(b.spine,br+w*lerp(.03,.16,run),s*.07*w);turn(b.chest,br,s*.05*w);turn(b.head,-br*2-w*run*.1,Math.sin(t*.45)*.13*(1-w)-s*.08*w);return Math.abs(c)*.045*w*(1+run)-.02*w}

/* ---------- bodies: each has root, step(dt,speed) and height ---------- */
const plainName=n=>n.replace(/^.*[:|]/,'').replace(/^mixamorig\d*_?/i,'');
function clipBody(g,clone){const inner=clone?SkeletonUtils.clone(g.scene):g.scene,mix=new THREE.AnimationMixer(inner),A={};for(const c of g.animations)A[c.name.replace(/^.*[:|]/,'').toLowerCase()]=mix.clipAction(c);return{inner,mix,A}}
function play(b,n,fade=.25){const a=b.A[n];if(!a||b.cur===a)return;a.reset().setEffectiveWeight(1).fadeIn(fade).play();if(b.cur)b.cur.fadeOut(fade);b.cur=a}
const pick=(A,re)=>Object.keys(A).find(k=>re.test(k));
function fit(inner,height,turned){const root=new THREE.Group(),hold=new THREE.Group();hold.add(inner);root.add(hold);inner.updateMatrixWorld(true);
  const bx=new THREE.Box3();inner.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update()});bx.setFromObject(inner,true);const h=bx.max.y-bx.min.y||1,c=bx.getCenter(new THREE.Vector3());
  inner.position.x-=c.x;inner.position.z-=c.z;inner.position.y-=bx.min.y;root.userData.set=(H,tn)=>{hold.scale.setScalar(H/h);hold.rotation.y=tn?Math.PI:0};root.userData.set(height,turned);return{root,hold}}
async function builtinBody(name,height){const g=await getModel(name),b=clipBody(g,true),f=fit(b.inner,height,true);play(b,'idle',0);let lean=0;
  return{...f,step(dt,v,cam,yaw,air){if(air>.02){f.hold.rotation.x=lean=lerp(lean,.1,1-Math.exp(-dt*8));play(b,'walk',.1);b.A.walk.setEffectiveTimeScale(.35);b.mix.update(dt);return}const w=v>.15;play(b,w?'walk':'idle');b.A.walk.setEffectiveTimeScale(clamp(v/1.35,.6,2.6));lean=lerp(lean,v>3.4?.14:0,1-Math.exp(-dt*8));f.hold.rotation.x=lean;b.mix.update(dt)}}}
async function fileBody(c){const g=await parseGLB(c.data.slice(0));const vrm=g.userData.vrm;let inner=g.scene,meshes=0;
  if(/mojulo/i.test(g.asset?.generator||'')){const x=[];inner.traverse(o=>{if(/^static/.test(o.name))x.push(o)});x.forEach(o=>o.removeFromParent())} // the studio floor that comes with Mojulo files
 
  if(vrm){try{VRMUtils.removeUnnecessaryVertices(inner);VRMUtils.combineSkeletons(inner)}catch(e){}VRMUtils.rotateVRM0(vrm);const wrap=new THREE.Group();wrap.add(inner);inner=wrap}
  inner.traverse(o=>{if(!o.isMesh)return;meshes++;o.castShadow=true;o.frustumCulled=false;for(const m of[].concat(o.material)){for(const k of['map','shadeMultiplyTexture','normalMap','emissiveMap','roughnessMap','metalnessMap','aoMap','matcapTexture','rimMultiplyTexture','shadingShiftTexture'])try{shrink(m[k],k==='map'?1024:512)}catch(e){}if(m.isMeshStandardMaterial&&m.metalness===1&&!m.metalnessMap)m.metalness=.1}});
  if(!meshes)throw new Error('empty');
  let rig=null,b=null;
  if(vrm&&vrm.humanoid)rig=boneRig(inner,k=>vrm.humanoid.getNormalizedBoneNode(VB[k]));
  else if(g.animations.length)b=clipBody(g,false);
  else{const all=[];inner.traverse(o=>{if(o.isBone)all.push(o)});rig=all.length?boneRig(inner,k=>all.find(o=>BONES[k].test(plainName(o.name)))):null}
  if(rig){pose(rig,0,0,0,0);if(vrm)vrm.update(0)}
  const f=fit(inner,c.height,c.turned);let idle,walk,run;
  if(b){const ks=Object.keys(b.A);idle=pick(b.A,/idle|stand|breath|rest/)||ks[0];walk=pick(b.A,/walk/)||pick(b.A,/run|jog/);run=pick(b.A,/run|jog|sprint/)||walk;play(b,idle,0);b.mix.update(0)}
  let t=Math.random()*9,ph=0,w=0,r=0,bl=2;
  return{...f,moves:rig?'walks':b&&walk?'own':'glides',step(dt,v,cam,yaw,air){t+=dt;w=lerp(w,clamp(v/1.3),1-Math.exp(-dt*9));r=lerp(r,smooth(2.6,5,v),1-Math.exp(-dt*6));ph+=dt*lerp(5.4,2.35,r)*Math.max(v,.01)*(1.7/c.height)*(v<2.6?.85:1);
      if(rig)f.hold.position.y=pose(rig,t,ph,w,r,air)*c.height/1.7;else if(b){const n=v>3.4?run:v>.15?walk:idle;if(n){play(b,n);b.A[n].setEffectiveTimeScale(n===idle?1:clamp(v/(n===run&&run!==walk?3.6:1.4),.6,2.2))}b.mix.update(dt)}
      if(!rig&&!(b&&walk)){f.hold.position.y=Math.abs(Math.sin(ph))*.07*w;f.hold.rotation.z=Math.sin(ph)*.05*w}
      if(vrm){bl-=dt;if(vrm.expressionManager){vrm.expressionManager.setValue('blink',bl<.16&&bl>0?Math.sin(bl/.16*Math.PI):0);if(bl<0)bl=2+Math.random()*3.5}vrm.update(Math.min(dt,.05))}},
    dispose(){VRMUtils.deepDispose(g.scene)}}}
async function pictureBody(c){const img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=c.data});const tx=new THREE.Texture(img);tx.colorSpace=THREE.SRGBColorSpace;tx.needsUpdate=true;tx.anisotropy=4;
  const m=new THREE.MeshBasicMaterial({map:tx,alphaTest:.35,side:THREE.DoubleSide,color:HOURS[hour].tint});TINT.push(m);const g=new THREE.PlaneGeometry(img.width/img.height,1).translate(0,.5,0),q=new THREE.Mesh(g,m);q.castShadow=true;q.frustumCulled=false;
  const root=new THREE.Group(),hold=new THREE.Group();hold.add(q);root.add(hold);root.userData.set=(H,tn)=>{hold.scale.setScalar(H);q.scale.x=tn?-1:1};root.userData.set(c.height,c.turned);let ph=0,w=0,side=1;
  return{root,hold,flat:true,moves:'picture',step(dt,v,cam,yaw){w=lerp(w,clamp(v/1.3),1-Math.exp(-dt*9));ph+=dt*(5+v*1.5);hold.position.y=Math.abs(Math.sin(ph))*.09*w;hold.rotation.z=Math.sin(ph)*.055*w;
      if(cam){const to=Math.atan2(cam.position.x-root.position.x,cam.position.z-root.position.z);root.rotation.y=to;const s=Math.sin(yaw-to);if(Math.abs(s)>.25&&v>.2)side=Math.sign(s);const f=hold.scale;f.x=lerp(f.x,Math.abs(f.y)*side,1-Math.exp(-dt*12))}},dispose(){const i=TINT.indexOf(m);if(i>=0)TINT.splice(i,1);tx.dispose();g.dispose();m.dispose()}}}

/* ---------- a picture becomes a cut-out ---------- */
async function cutout(file){const url=URL.createObjectURL(file);let img;try{img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('image'));i.src=url})}finally{setTimeout(()=>URL.revokeObjectURL(url),2000)}
  const k=Math.min(1,1024/Math.max(img.naturalWidth,img.naturalHeight)),w=Math.max(1,img.naturalWidth*k|0),h=Math.max(1,img.naturalHeight*k|0),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,h);const d=g.getImageData(0,0,w,h),p=d.data;
  let clear=0;for(let i=3;i<p.length;i+=4)if(p[i]<40)clear++;let how='clear';
  if(clear<w*h*.02){ // no transparency: remove a plain background, starting from the edges
    const edge=[];for(let x=0;x<w;x++)edge.push(x,(h-1)*w+x);for(let y=0;y<h;y++)edge.push(y*w,y*w+w-1);const top=edge.filter(i=>i<w*h*.8);const md=o=>{const a=top.map(i=>p[i*4+o]).sort((m,n)=>m-n);return a[a.length>>1]},bg=[md(0),md(1),md(2)];
    const far=(i,q)=>Math.hypot(p[i*4]-q[0],p[i*4+1]-q[1],p[i*4+2]-q[2]);const plain=top.filter(i=>far(i,bg)<40).length/top.length;
    if(plain>.6){const seen=new Uint8Array(w*h),st=edge.filter(i=>far(i,bg)<44);st.forEach(i=>seen[i]=1);let n=0;while(st.length){const i=st.pop();n++;const x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&!seen[j]&&far(j,bg)<44){seen[j]=1;st.push(j)}}
      if(n<w*h*.97){for(let i=0;i<w*h;i++)if(seen[i])p[i*4+3]=0;g.putImageData(d,0,0);how='removed'}else how='whole'}else how='whole'}
  if(how==='whole'){const r=Math.min(w,h)*.06;g.globalCompositeOperation='destination-in';g.beginPath();g.roundRect(0,0,w,h,r);g.fill()}
  const q=g.getImageData(0,0,w,h).data;let x0=w,x1=0,y0=h,y1=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(q[(y*w+x)*4+3]>90){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<=x0||y1<=y0)throw new Error('image');const o=document.createElement('canvas');o.width=x1-x0+1;o.height=y1-y0+1;o.getContext('2d').drawImage(c,-x0,-y0);return{data:o.toDataURL('image/png'),how}}
