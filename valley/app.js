/* Walking, camera, animals, villagers and the panels. */
'use strict';
const $=s=>document.querySelector(s),canvas=$('#view');
let renderer;try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})}catch(e){}
const cam=new THREE.PerspectiveCamera(55,1,.1,3200),coarse=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let ratio=Math.min(devicePixelRatio||1,2);
const me={x:30,z:60,y:0,yaw:Math.PI,v:0,body:null,id:null},look={yaw:.62,pitch:.13,dist:5.4,want:5.4,fly:null};
const P=prefs.get();let state=null,view=P.view||'year',jumpAsked=0;
const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)),PRESET={start:{items:[],patches:0,homes:[],wild:{},bed:2,bedOf:5,week:1},months:{items:rep(12,i=>i%5===4?'sapling':i%4===2?'blossom':'tree'),patches:34,homes:['hut','house','house'],wild:{butterflies:1,rabbit:1,birds:1,fox:1,deer:1,heron:1},bed:3,bedOf:5,week:2},
  year:{items:rep(46,i=>i%3===1?'blossom':'tree'),patches:100,homes:rep(9,i=>i%4===1?'hut':'house'),wild:{butterflies:1,rabbit:1,birds:1,fox:1,owl:1,heron:1,deer:1,fireflies:1},bed:5,bedOf:5,week:4}};
const grownNow=()=>view==='mine'&&state||PRESET[view]||PRESET.year;
let toastT;const toast=(s,ms=3800)=>{const t=$('#toast');t.textContent=s;t.style.top=$('.bar').getBoundingClientRect().bottom+12+'px';t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),ms)};

/* ---------- inside the Ascension app: it sends what has grown, and closes this page ---------- */
const inApp=parent!==window,tell=m=>{if(inApp)parent.postMessage(m,location.origin==='null'?'*':location.origin)};
let heard;const talk=new Promise(r=>{heard=r;setTimeout(r,inApp?2500:0)});
addEventListener('message',e=>{if(!inApp||e.source!==parent||e.data?.type!=='valley-state')return;const s=e.data.state||{},arr=(a,ok)=>(Array.isArray(a)?a:[]).filter(x=>ok.includes(x)).slice(0,400),n=(v,m)=>clamp(Math.floor(+v||0),0,m);
  state={items:arr(s.items,['tree','grown','blossom','sapling']),patches:n(s.patches,9999),homes:arr(s.homes,['house','hut']),wild:s.wild&&typeof s.wild==='object'?s.wild:{},bed:n(s.bed,12),bedOf:n(s.bedOf,12),week:n(s.week,4)};view='mine';
  for(const k of['top','right','bottom','left'])document.documentElement.style.setProperty('--s'+k[0],n(e.data.insets?.[k],120)+'px');$('#mine').hidden=false;$('#back').hidden=false;$('#note').textContent='My valley grows from what you log. The other two only show what is ahead.';heard()});
$('#back').onclick=()=>tell({type:'valley-close'});addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))tell({type:'valley-close'})});tell({type:'valley-ready'});

/* ---------- characters ---------- */
const BUILTIN=[{id:'hero',name:'Wanderer',kind:'builtin',height:1.78,turned:true,home:true},{id:'girl',name:'Villager',kind:'builtin',height:1.66,turned:true,home:true}];
let chars=[],bodies=new Map(),npcs=new Map();
const SPOTS=[[-43,13],[-49,13.5],[-40.5,9],[-33,17],[-28,62],[24,47],[-34,88],[-41,-3]];
const makeBody=c=>c.kind==='builtin'?builtinBody(c.id,c.height):c.kind==='picture'?pictureBody(c):fileBody(c);
async function bodyOf(c){if(bodies.has(c.id))return bodies.get(c.id);const p=makeBody(c).then(b=>{scene.add(b.root);b.root.visible=false;return b});bodies.set(c.id,p);p.catch(()=>bodies.delete(c.id));return p}
async function become(id,quiet){const c=chars.find(c=>c.id===id);if(!c)return;const b=await bodyOf(c);if(me.id&&me.id!==id){const old=me.id;me.id=id;const o=await bodyOf(chars.find(c=>c.id===old)||c).catch(()=>null);if(o&&o!==b)o.root.visible=false}
  me.id=id;me.body=b;npcs.delete(id);b.root.visible=true;prefs.set({me:id});if(!quiet)toast('You are now '+c.name);await settle();drawChars()}
let settling=Promise.resolve();
const settle=()=>settling=settling.then(async()=>{let i=0;for(const c of chars){const slot=i++;if(c.id===me.id){npcs.delete(c.id);continue}if(!c.home){npcs.delete(c.id);const p=bodies.get(c.id);if(p){const b=await p.catch(()=>null);if(b&&c.id!==me.id)b.root.visible=false}continue}
    if(npcs.has(c.id))continue;try{const b=await bodyOf(c);if(c.id===me.id)continue;const s=SPOTS[slot%SPOTS.length];b.root.visible=true;npcs.set(c.id,{c,b,x:s[0],z:s[1],hx:s[0],hz:s[1],yaw:slot,v:0,wait:3+slot*2,to:null})}catch(e){console.warn('character',c.name,e)}}}).catch(e=>console.warn(e));
async function addFile(file){const buf=await file.arrayBuffer(),magic=new TextDecoder().decode(new Uint8Array(buf,0,4));if(magic!=='glTF')throw new Error('type');
  const c={id:'c'+Date.now().toString(36),kind:'model',name:file.name.replace(/\.[^.]+$/,'').slice(0,40)||'My character',height:1.7,turned:false,home:true,data:buf};return finish(c)}
async function addPicture(file){const r=await cutout(file);const c={id:'c'+Date.now().toString(36),kind:'picture',name:(file.name||'').replace(/\.[^.]+$/,'').replace(/^(image|IMG_\d+)$/i,'').slice(0,40)||'My character',height:1.8,turned:false,home:true,data:r.data};await finish(c);
  if(r.how==='whole')toast('Added, but the background could not be removed. See the picture tip in Characters.',7000)}
async function finish(c){const b=await bodyOf(c);chars.push(c);const ok=await store.put(c);await become(c.id,true);$('#chars').close();
  toast(!ok?c.name+' is here, but this browser would not save the file. You may need to add it again next time.':b.moves==='glides'?c.name+' is here. The file has no skeleton or walk that I recognise, so it glides instead of walking.':c.name+' has arrived in the valley',ok&&b.moves!=='glides'?3800:8000)}
async function receive(file,how){if(!file)return;const st=$('#status');st.hidden=false;st.className='note';st.textContent='Adding '+file.name+'…';await new Promise(r=>setTimeout(r,40));
  try{if(how==='picture')await addPicture(file);else if(file.size>90e6)throw new Error('big');else await addFile(file);st.hidden=true}
  catch(e){console.warn(e);st.className='note bad';st.textContent=e.message==='type'?'That file is not a .vrm or .glb model. Export it as VRM or GLB and try again.':e.message==='big'?'That file is over 90 MB, which is too big for a phone. Export it with smaller textures and try again.':e.message==='image'?'That picture could not be opened. Try a PNG or JPEG.':'That model could not be opened. If it came as FBX, OBJ or MMD, export it as VRM or GLB first.'}}
const el=(t,o={},...k)=>{const e=document.createElement(t);for(const a in o)a in e?e[a]=o[a]:e.setAttribute(a,o[a]);e.append(...k);return e};
let editing=null;
function drawChars(){const l=$('#list');l.replaceChildren(...chars.map(c=>{const on=c.id===me.id,own=c.kind!=='builtin';const li=el('li',{className:on?'on':''});
  li.append(el('div',{className:'who'},el('b',{textContent:c.name}),el('span',{textContent:on?'You are walking as them':c.home?'Lives in the valley':'Away'})));
  const bt=el('div',{className:'acts'});if(!on)bt.append(el('button',{textContent:'Walk as',className:'go',onclick:()=>{become(c.id);$('#chars').close()}}));
  bt.append(el('button',{textContent:editing===c.id?'Done':'Edit',onclick:()=>{editing=editing===c.id?null:c.id;drawChars()}}));li.append(bt);
  if(editing===c.id){const hv=el('output',{textContent:c.height.toFixed(2)+' m'}),save=()=>{own?store.put(c):prefs.set({builtin:Object.fromEntries(chars.filter(c=>c.kind==='builtin').map(c=>[c.id,{name:c.name,height:c.height,home:c.home}]))})},apply=async()=>{(await bodyOf(c)).root.userData.set(c.height,c.turned)};
    const ed=el('div',{className:'edit'});ed.append(el('label',{},'Name',el('input',{id:'nm-'+c.id,value:c.name,maxLength:40,onchange:e=>{c.name=e.target.value.trim()||c.name;save();drawChars()}})),
      el('label',{},'Height',el('input',{id:'ht-'+c.id,type:'range',min:.5,max:3,step:.02,value:c.height,oninput:e=>{c.height=+e.target.value;hv.textContent=c.height.toFixed(2)+' m';apply()},onchange:save}),hv));
    const row=el('div',{className:'acts'});if(own)row.append(el('button',{textContent:c.kind==='picture'?'Mirror':'Turn to face forward',onclick:()=>{c.turned=!c.turned;apply();save()}}));
    if(!on)row.append(el('button',{textContent:c.home?'Send away':'Bring to the valley',onclick:()=>{c.home=!c.home;save();settle();drawChars()}}));
    if(own)row.append(el('button',{className:'del',textContent:'Remove',onclick:e=>{if(!e.target.dataset.sure){e.target.dataset.sure=1;e.target.textContent='Tap again to remove';return}removeChar(c)}}));ed.append(row);li.append(ed)}
  return li}))}
async function removeChar(c){if(me.id===c.id)await become('hero',true);chars=chars.filter(q=>q!==c);npcs.delete(c.id);const p=bodies.get(c.id);bodies.delete(c.id);await store.del(c.id);if(p)p.then(b=>{scene.remove(b.root);b.dispose&&b.dispose()}).catch(()=>{});editing=null;drawChars()}

/* ---------- animals ---------- */
const FACT={deer:['Doe','Moves along the edge of the forest. Walk slowly or she steps away.'],buck:['Buck','Comes once the forest has grown.'],fox:['Fox','Curious, but keeps his distance.'],rabbit:['Rabbit','Likes the flower meadow.'],sheep:['Sheep','They belong to the village.'],swan:['Swan','Lives on the lake, the water bird of your language days.'],owl:['Owl','Flies over the roofs at dusk and night.'],bird:['Songbirds','They circle over the village.']};
const HERD=[['sheep',-38,48,7,0],['sheep',-43,52,6,0],['sheep',-34,51,6,0],['rabbit',34,40,9,0],['rabbit',44,34,8,1],['rabbit',24,-14,8,1],['deer',30,-32,13,1],['deer',38,-40,12,1],['deer',22,-48,12,2],['buck',34,-52,13,2],['fox',58,38,14,1],['fox',-14,-58,14,2],['swan',2,94,15,1],['swan',10,102,14,1]];
const FLY=[['bird',-46,14,26,17,0],['bird',-40,4,30,20,.4],['bird',-50,10,22,15,2.2],['bird',4,60,44,24,4],['owl',-48,4,19,11.5,1]];
const animals=[],NEED={rabbit:'rabbit',deer:'deer',buck:'deer',fox:'fox',swan:'heron',owl:'owl',bird:'birds'};
const SPEED={deer:1.1,buck:1.1,fox:1,rabbit:1.5,sheep:.6,swan:.5};
async function addAnimals(){const add=async(k,i,extra)=>{const g=await getModel(k),b=clipBody(g,true),root=new THREE.Group(),tilt=new THREE.Group();root.add(tilt);tilt.add(b.inner);b.inner.rotation.y=Math.PI;b.inner.updateMatrixWorld(true);const bx=new THREE.Box3().setFromObject(b.inner,true);b.inner.position.y-=bx.min.y+(k==='swan'?.1:0);scene.add(root);const a={k,b,root,tilt,h:bx.max.y-bx.min.y,...extra};b.mix.update(i*.7);animals.push(a);return a};
  let i=0;for(const[k,x,z,r,g]of HERD){try{const a=await add(k,i++,{x,z,hx:x,hz:z,r,g,yaw:i*1.7,v:0,wait:i%5,mode:'rest'});rest(a)}catch(e){console.warn(k,e)}}
  for(const[k,x,z,r,y,p]of FLY){try{const a=await add(k,i++,{air:true,hx:x,hz:z,r,hy:y,p,g:0});a.root.scale.setScalar(k==='bird'?1.5:1.15);play(a.b,'fly',0)}catch(e){console.warn(k,e)}}}
const clip=(a,...n)=>{for(const k of n)if(a.b.A[k]){play(a.b,k,.4);a.b.A[k].paused=false;return k}};
function rest(a){a.mode='rest';a.wait=4+Math.random()*9;if(a.k==='swan')clip(a,'swim');else if(a.k==='rabbit'){clip(a,'hop');a.b.A.hop.paused=true}else clip(a,Math.random()<.65?'eat':'relax','alert','walk')}
const wet=(x,z)=>hAt(x,z)<WATER-.5;
function roam(a,away){for(let i=0;i<14;i++){const g=away?Math.atan2(a.x-me.x,a.z-me.z)+(Math.random()-.5)*(1+i*.3):Math.random()*6.28,d=away?7+Math.random()*7:Math.sqrt(Math.random())*a.r,x=away?a.x+Math.sin(g)*d:a.hx+Math.sin(g)*d,z=away?a.z+Math.cos(g)*d:a.hz+Math.cos(g)*d;
    const mx=(x+a.x)/2,mz=(z+a.z)/2;if(Math.hypot(x-a.hx,z-a.hz)>a.r*2)continue;if(a.k==='swan'?wet(x,z)&&wet(mx,mz):hAt(x,z)>0&&hAt(mx,mz)>-.2&&canStand(x,z,hAt(a.x,a.z)+3)){a.to=[x,z];a.mode='go';a.fast=away;clip(a,...(a.k==='swan'?['swim']:a.k==='rabbit'?['hop']:away&&a.b.A.trot?['trot']:['walk']));return}}rest(a)}
const toward=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
function tickAnimals(dt,t){for(const a of animals){const shown=(!NEED[a.k]||grownNow().wild[NEED[a.k]])&&(a.k!=='owl'||hour==='night'||hour==='dusk')&&!(a.k==='bird'&&hour==='night');a.root.visible=shown;if(!shown)continue;
  if(a.air){const q=t*(a.k==='owl'?.17:.24)+a.p,r=a.r*(1+.25*Math.sin(q*.7+a.p)),x=a.hx+Math.cos(q)*r,z=a.hz+Math.sin(q)*r;a.x=x;a.z=z;a.root.position.set(x,a.hy+Math.sin(q*1.9)*2.2,z);a.root.rotation.set(0,Math.atan2(-Math.sin(q),Math.cos(q)),0);a.tilt.rotation.z=.22;a.b.mix.update(dt);continue}
  const d=Math.hypot(a.x-me.x,a.z-me.z),shy=a.k==='sheep'?1.4:a.k==='swan'?4:me.v>3?8:3.6;
  if(d<shy&&!a.fast&&!look.fly)roam(a,true);
  if(a.mode==='rest'){a.wait-=dt;a.v=0;if(a.wait<0)roam(a)}else{const dx=a.to[0]-a.x,dz=a.to[1]-a.z,l=Math.hypot(dx,dz);if(l<.4){a.fast=false;rest(a)}else{const sp=SPEED[a.k]*(a.fast?2.4:1);a.v=sp;a.yaw=toward(a.yaw,Math.atan2(dx,dz),1-Math.exp(-dt*3));const m=Math.min(l,sp*dt),nx=a.x+Math.sin(a.yaw)*m,nz=a.z+Math.cos(a.yaw)*m;if(a.k==='swan'?wet(nx,nz):canStand(nx,nz,hAt(a.x,a.z)+1)){a.x=nx;a.z=nz}else{a.fast=false;rest(a)}if(a.b.cur)a.b.cur.setEffectiveTimeScale(a.fast?1.7:1)}}
  const y=a.k==='swan'?WATER+Math.sin(t*1.3+a.hx)*.02:hAt(a.x,a.z);a.root.position.set(a.x,y,a.z);a.root.rotation.y=a.yaw;if(a.k!=='swan'){const f=hAt(a.x+Math.sin(a.yaw)*.5,a.z+Math.cos(a.yaw)*.5),k=hAt(a.x-Math.sin(a.yaw)*.5,a.z-Math.cos(a.yaw)*.5);a.tilt.rotation.x=lerp(a.tilt.rotation.x,-Math.atan(f-k)*.8,.1)}
  if(d<90||look.fly)a.b.mix.update(dt)}}
function tickNpcs(dt){for(const n of npcs.values()){const d=Math.hypot(n.x-me.x,n.z-me.z);let v=0;if(d<3.2&&!look.fly){n.to=null;n.yaw=toward(n.yaw,Math.atan2(me.x-n.x,me.z-n.z),1-Math.exp(-dt*5));n.wait=2.5}
  else if(n.to){const dx=n.to[0]-n.x,dz=n.to[1]-n.z,l=Math.hypot(dx,dz);if(l<.3)n.to=null;else{v=1.15;n.yaw=toward(n.yaw,Math.atan2(dx,dz),1-Math.exp(-dt*5));const nx=n.x+Math.sin(n.yaw)*v*dt,nz=n.z+Math.cos(n.yaw)*v*dt;if(canStand(nx,nz,hAt(n.x,n.z)+.5)&&free(nx,nz)){n.x=nx;n.z=nz}else{n.to=null;v=0}}}
  else if((n.wait-=dt)<0){n.wait=5+Math.random()*9;const a=Math.random()*6.28,r=2+Math.random()*5;n.to=[n.hx+Math.sin(a)*r,n.hz+Math.cos(a)*r]}
  n.b.root.position.set(n.x,floorAt(n.x,n.z),n.z);if(!n.b.flat)n.b.root.rotation.y=n.yaw;if(d<70||look.fly)n.b.step(dt,v,cam,n.yaw)}}
const free=(x,z)=>!COLLIDE.some(c=>Math.abs(c.x-x)<4&&Math.hypot(c.x-x,c.z-z)<c.r+.3);

/* ---------- walking and looking ---------- */
const keys={},stick={x:0,y:0,id:null};
const typing=e=>/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||document.querySelector('dialog[open]');
addEventListener('keydown',e=>{if(typing(e))return;keys[e.code]=true;if(/Arrow|Space/.test(e.code))e.preventDefault()});addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
const pad=$('#stick'),nub=$('#nub');
pad.addEventListener('pointerdown',e=>{stick.id=e.pointerId;pad.setPointerCapture(e.pointerId);moveStick(e);e.preventDefault()});pad.addEventListener('pointermove',e=>{if(e.pointerId===stick.id)moveStick(e)});
const drop=e=>{if(e.pointerId===stick.id){stick.id=null;stick.x=stick.y=0;nub.style.transform=''}};pad.addEventListener('pointerup',drop);pad.addEventListener('pointercancel',drop);
function moveStick(e){const r=pad.getBoundingClientRect(),R=r.width/2;let x=(e.clientX-r.left-R)/(R*.72),y=(e.clientY-r.top-R)/(R*.72);const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}stick.x=x;stick.y=y;nub.style.transform=`translate(${x*R*.6}px,${y*R*.6}px)`;}
const pts=new Map();let pinch=0,moved=0;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1)moved=0;pinch=0});
canvas.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
  if(pts.size===1){look.yaw-=dx*.0055;look.pitch=clamp(look.pitch+dy*.0045,-.32,1.35)}else if(pts.size===2){const[a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom(pinch/d);pinch=d;moved=99}});
const up=e=>{if(!pts.delete(e.pointerId))return;pinch=0;if(e.type==='pointerup'&&moved<8&&!pts.size)tap(e.clientX,e.clientY)};canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-90,90)*.0022))},{passive:false});
const zoom=k=>{if(look.fly)look.fly.dist=clamp(look.fly.dist*k,14,190);else look.want=clamp(look.want*k,1.7,34)};
for(const t of['gesturestart','gesturechange'])addEventListener(t,e=>e.preventDefault());
function tap(px,py){let best=null,bd=52;const c=V;const test=(x,y,z,h,f)=>{c.set(x,y+h*.55,z);const dist=c.distanceTo(cam.position);c.project(cam);if(c.z>1)return;const d=Math.hypot((c.x*.5+.5)*innerWidth-px,(-c.y*.5+.5)*innerHeight-py)-Math.min(80,h*420/dist);if(d<bd){bd=d;best=f}};
  for(const a of animals)if(a.root.visible)a.k&&test(a.root.position.x,a.root.position.y,a.root.position.z,a.h,()=>toast(FACT[a.k][0]+'. '+FACT[a.k][1]));
  for(const n of npcs.values())test(n.x,n.b.root.position.y,n.z,n.c.height,()=>{toast(n.c.name+' turns to look at you. Open Characters to walk as them.');n.to=null;n.wait=4;n.yaw=Math.atan2(me.x-n.x,me.z-n.z)});const w=grownNow();test(BED.x,hAt(BED.x,BED.z),BED.z,.7,()=>toast(w.bed>=w.bedOf?'Today\u2019s flower bed. Every task is done, so a new patch bloomed in the meadow.':`Today\u2019s flower bed: ${w.bed} of ${w.bedOf} open. Each task you finish opens one.`));if(w.week>0)test(WEEK.x,hAt(WEEK.x,WEEK.z),WEEK.z,1.2,()=>toast('This week\u2019s young tree. It grows with your gym sessions and calorie deficit.'));
  if(best)best()}
function walk(dt){let x=stick.x,y=stick.y;if(!document.querySelector('dialog[open]')){x+=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);y+=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0)}
  let l=Math.min(1,Math.hypot(x,y));if(l>.12&&look.fly)land();if(l<.12)l=0;const fast=stick.id!=null?l>.9:keys.ShiftLeft||keys.ShiftRight,want=l*(fast?5.4:2.1);me.v=lerp(me.v,want,1-Math.exp(-dt*(want>me.v?7:11)));if(me.v<.03)me.v=0;
  if(l){const g=Math.atan2(x,y)+look.yaw;me.yaw=toward(me.yaw,g,1-Math.exp(-dt*11));
    if(stick.id!=null&&!pts.size)look.yaw+=clamp(x,-1,1)*-.75*dt}
  if(me.v){const st=me.v*dt,mx=Math.sin(me.yaw)*st,mz=Math.cos(me.yaw)*st;let nx=me.x+mx,nz=me.z+mz;for(const c of COLLIDE)if(Math.abs(c.x-nx)<4&&Math.abs(c.z-nz)<4){const dx=nx-c.x,dz=nz-c.z,d=Math.hypot(dx,dz),r=c.r+.32;if(d<r&&d>.001){nx=c.x+dx/d*r;nz=c.z+dz/d*r}}
    const h=me.y;if(canStand(nx,nz,h)){me.x=nx;me.z=nz}else if(canStand(nx,me.z,h))me.x=nx;else if(canStand(me.x,nz,h))me.z=nz;else me.v*=.5}
  const fl=floorAt(me.x,me.z);
  if(keys.Space&&!document.querySelector('dialog[open]'))jumpAsked=.12;jumpAsked-=dt;
  if(me.air){me.vy-=13*dt;me.y+=me.vy*dt;if(me.y<=fl){me.y=fl;me.air=false;me.squash=clamp(-me.vy/7,.3,1);me.vy=0}}
  else if(jumpAsked>0){if(look.fly)land();jumpAsked=0;me.air=true;me.vy=5.1}
  else if(fl<me.y-.45){me.air=true;me.vy=0}else me.y=lerp(me.y,fl,1-Math.exp(-dt*16));
  me.lift=lerp(me.lift||0,me.air?1:0,1-Math.exp(-dt*(me.air?14:18)));me.squash=(me.squash||0)*Math.exp(-dt*11);
  if(me.body){me.body.root.position.set(me.x,me.y,me.z);if(!me.body.flat)me.body.root.rotation.y=me.yaw;me.body.root.scale.set(1+me.squash*.05,1-me.squash*.11,1+me.squash*.05);me.body.step(dt,me.v,cam,me.yaw,me.lift)}}
const tgt=new THREE.Vector3(),pos=new THREE.Vector3();
function moveCam(dt,snap){const ch=chars.find(c=>c.id===me.id),hgt=ch?ch.height:1.7;let t,d,yaw=look.yaw,pit;
  if(look.fly){const f=look.fly;if(!pts.size&&!calm)look.yaw+=dt*.035;t=V.set(f.x,f.y,f.z);d=f.dist;pit=Math.max(look.pitch,.1)}else{look.dist=lerp(look.dist,look.want,1-Math.exp(-dt*9));t=V.set(me.x,lerp(floorAt(me.x,me.z),me.y,.55)+hgt*lerp(.92,.72,clamp((look.dist-1.7)/6)),me.z);d=look.dist;pit=look.pitch}
  const k=snap?1:1-Math.exp(-dt*(look.fly?2.6:14));tgt.lerp(t,k);
    for(let i=1;i<=14&&!look.fly;i++){const q=d*i/14,x=tgt.x+Math.sin(yaw)*Math.cos(pit)*q,z=tgt.z+Math.cos(yaw)*Math.cos(pit)*q,y=tgt.y+Math.sin(pit)*q;if(q>1&&(y<hAt(x,z)+.25&&hAt(x,z)>tgt.y+.6||y<7&&inHouse(x,z,.25)&&y<hAt(x,z)+6.5)){d=Math.max(1.1,q-.5);break}}
  pos.set(tgt.x+Math.sin(yaw)*Math.cos(pit)*d,tgt.y+Math.sin(pit)*d,tgt.z+Math.cos(yaw)*Math.cos(pit)*d);const g=Math.max(hAt(pos.x,pos.z),WATER)+.35;if(pos.y<g)pos.y=g;
  look.fly||snap?cam.position.lerp(pos,snap?1:1-Math.exp(-dt*2.6)):cam.position.lerp(pos,1-Math.exp(-dt*(look.back>0?4:18)));if(look.back>0)look.back-=dt;cam.lookAt(tgt);
  sky.position.copy(cam.position);const c=look.fly?tgt:V.set(me.x,me.y,me.z);const e=look.fly?70:38,sc=sun.shadow.camera;if(sc.right!==e){sc.left=sc.bottom=-e;sc.right=sc.top=e;sc.updateProjectionMatrix()}
  const gx=Math.round(c.x/2)*2,gz=Math.round(c.z/2)*2;sun.target.position.set(gx,c.y,gz);sun.position.copy(U.sun.value).multiplyScalar(130).add(sun.target.position)}
const land=()=>{look.fly=null;look.back=1.2;look.pitch=Math.min(look.pitch,.3);$('#walk').hidden=true,document.body.classList.remove('flying')};
const PLACES={valley:{fly:[-8,6,4,150],yaw:.35,pitch:.34},start:{at:[30,60],yaw:.62},village:{at:[-29,14.5],yaw:1.5},bridge:{at:[BRIDGE.x+7.5,BRIDGE.z],yaw:1.4},fall:{at:[-9,-103],yaw:-.62},lake:{at:[-33.5,92],yaw:-1.75},trees:{at:[33,33],yaw:-.75},forest:{at:[27,-26],yaw:-.45}};
function goTo(k){const p=PLACES[k];if(p.fly){const[x,y,z,d]=p.fly;look.fly={x,y,z,dist:d};look.yaw=p.yaw;look.pitch=p.pitch;$('#walk').hidden=false,document.body.classList.add('flying');return}look.fly=null;$('#walk').hidden=true,document.body.classList.remove('flying');[me.x,me.z]=p.at;if(!canStand(me.x,me.z,99)||!free(me.x,me.z))for(let r=1;r<9;r++){const q=[...Array(12)].map((_,i)=>[p.at[0]+Math.sin(i*.52)*r,p.at[1]+Math.cos(i*.52)*r]).find(q=>canStand(...q,99)&&free(...q));if(q){[me.x,me.z]=q;break}}
  me.y=floorAt(me.x,me.z);look.yaw=p.yaw;look.pitch=.13;look.want=5.4;me.yaw=p.yaw+Math.PI;me.v=0;moveCam(.016,true)}

/* ---------- panels ---------- */
for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>{const d=$(b.dataset.open);drawChars();$('#status').hidden=true;d.showModal()};
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d||e.target.closest('.x'))d.close()});
for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>{goTo(b.dataset.go);$('#places').close()};
const mark=()=>{for(const b of document.querySelectorAll('[data-hour]'))b.setAttribute('aria-pressed',b.dataset.hour===hour);for(const b of document.querySelectorAll('[data-grow]'))b.setAttribute('aria-pressed',b.dataset.grow===view)};
for(const b of document.querySelectorAll('[data-hour]'))b.onclick=()=>{setHour(b.dataset.hour);prefs.set({hour});mark()};
for(const b of document.querySelectorAll('[data-grow]'))b.onclick=()=>{view=b.dataset.grow;setGrowth(grownNow());gpos.forEach(g=>g.cx=1e9);prefs.set({view});mark()};
$('#jump').onpointerdown=e=>{e.preventDefault();jumpAsked=.15};$('#jump').onclick=e=>{if(!e.detail)jumpAsked=.15};$('#walk').onclick=()=>{land()};$('#file3d').onchange=e=>{receive(e.target.files[0],'model');e.target.value=''};$('#filepic').onchange=e=>{receive(e.target.files[0],'picture');e.target.value=''};
document.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(!f)return;drawChars();if(!$('#chars').open)$('#chars').showModal();receive(f,/^image\//.test(f.type)?'picture':'model')});

/* ---------- run ---------- */
function size(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?66:52;cam.updateProjectionMatrix()}
let last=0,slow=0,quick=0,ticks=0,T=0;
function step(dt){T+=dt;U.time.value=T;walk(dt);tickNpcs(dt);tickAnimals(dt,T);tickGrass(look.fly?look.fly.x:me.x,look.fly?look.fly.z:me.z);tickMist(T);tickButterflies(T);for(const m of MIST)if(m.userData.house)m.visible=m.userData.house.visible;moveCam(dt)}
function frame(now){if(!window.__hold)requestAnimationFrame(frame);const raw=(now-last)/1000;last=now;if(raw<=0||raw>1)return;step(Math.min(raw,.06));renderer.render(scene,cam);
  // a slower phone gets fewer pixels, then plainer ground, lighter shadows and less grass
  if(++ticks>50){if(raw>1/33)slow++;else quick++;if(slow+quick>=70){if(slow>40){if(ratio>1.1){ratio=Math.max(1,ratio-.35);size()}else if(!U.lite.value){U.lite.value=1;for(const t of Object.values(TEX))if(t.anisotropy>1){t.anisotropy=1;t.needsUpdate=true}}else if(sun.shadow.mapSize.x>1024){sun.shadow.mapSize.set(1024,1024);sun.shadow.map?.dispose();sun.shadow.map=null}else if(grass.count===GN)grass.count=GN>>1}slow=quick=0}}}
for(const b of document.querySelectorAll('.reload'))b.onclick=()=>location.reload();
const paintNow=()=>new Promise(r=>setTimeout(r,30));
(async()=>{const say=s=>$('#load p').textContent=s;if(!renderer){say('This browser cannot show 3D. Try the newest Safari or Chrome.');return}
  try{renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;size();addEventListener('resize',size);
  $('#view').addEventListener('webglcontextlost',e=>{e.preventDefault();$('#lost').hidden=false});say('Unpacking the textures…');await loadTextures(k=>say('Unpacking the textures… '+Math.round(k*100)+'%'));say('Raising the mountains…');await paintNow();buildWorld();await talk;setGrowth(grownNow());setHour(HOURS[P.hour]?P.hour:'dusk');mark();
  say('Waking the villagers…');await paintNow();await store.open();const saved=(await store.all()).sort((a,b)=>a.id<b.id?-1:1);chars=[...BUILTIN.map(c=>({...c,...((P.builtin||{})[c.id]||{})})),...saved];
  goTo('start');try{await become(chars.some(c=>c.id===P.me)?P.me:'hero',true)}catch(e){console.warn(e);await become('hero',true)}
  tickGrass(me.x,me.z);moveCam(.016,true);window.__ready=true;last=performance.now();requestAnimationFrame(frame);$('#load').classList.add('done');setTimeout(()=>$('#load')?.remove(),900);
  if(!P.seen){toast(coarse?'Left thumb walks, right thumb jumps. Drag to look, pinch to get closer.':'Walk with W A S D or the arrows, Shift to run, Space to jump. Drag to look, scroll to get closer.',7000);prefs.set({seen:1})}
  addAnimals().then(()=>window.__animals=true)}
  catch(e){console.error(e);say('The valley could not load. Check your connection, then try again.');$('#again').hidden=false}})();
