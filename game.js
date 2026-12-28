import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const canvas = document.querySelector('#game');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91a66d);
scene.fog = new THREE.Fog(0x91a66d, 24, 72);

const camera = new THREE.PerspectiveCamera(50, innerWidth/innerHeight, 0.1, 180);
const clock = new THREE.Clock();
let time = 0;
let target = null;
let targetDist = 99;

const state = {
  keys:{}, joy:{x:0,y:0}, jumping:false, chewing:false, climbing:false, sprinting:false,
  camYaw:0, camTargetYaw:0, camPitch:.28, camTargetPitch:.28, sensitivity:1,
  teeth:100, hunger:72, stamina:100, score:0, acorns:0, streak:0, day:1,
  started:false, velY:0, lastSave:0, quality:.8, sound:true
};

const player = {x:0,z:7,y:0,vx:0,vz:0,heading:0,speed:0,anim:0,tail:0};
const targets = [];
const animals = [];
const particles = [];

const mats = {
  grass:new THREE.MeshStandardMaterial({color:0x6f8450,roughness:1}),
  dirt:new THREE.MeshStandardMaterial({color:0x8d744a,roughness:1}),
  bark:new THREE.MeshStandardMaterial({color:0x5a3a24,roughness:.9}),
  barkLight:new THREE.MeshStandardMaterial({color:0x80603a,roughness:.9}),
  leaf:new THREE.MeshStandardMaterial({color:0x3f6338,roughness:.9}),
  leaf2:new THREE.MeshStandardMaterial({color:0x557b43,roughness:.9}),
  wood:new THREE.MeshStandardMaterial({color:0x765840,roughness:.85}),
  wood2:new THREE.MeshStandardMaterial({color:0xb98a56,roughness:.8}),
  squirrel:new THREE.MeshStandardMaterial({color:0xb56b3e,roughness:.75}),
  cream:new THREE.MeshStandardMaterial({color:0xf0c99a,roughness:.8}),
  dark:new THREE.MeshStandardMaterial({color:0x2d2d28,roughness:.7}),
  roof:new THREE.MeshStandardMaterial({color:0x3e4935,roughness:.9}),
};

scene.add(new THREE.HemisphereLight(0xddeac2,0x50633c,2.1));
const sun = new THREE.DirectionalLight(0xffe7b0,2.5);
sun.position.set(-18,28,12); sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-38; sun.shadow.camera.right=38; sun.shadow.camera.top=38; sun.shadow.camera.bottom=-38;
scene.add(sun);

function box(w,h,d,mat,px=0,py=0,pz=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(px,py,pz);m.castShadow=true;m.receiveShadow=true;return m;}
function cylinder(rt,rb,h,mat,segments=8){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),mat);m.castShadow=true;m.receiveShadow=true;return m;}

const ground=box(130,.5,130,mats.grass,0,-.28,0);scene.add(ground);
const clearing=box(38,.08,38,mats.dirt,0,-.01,0);clearing.receiveShadow=true;scene.add(clearing);

function addTree(x,z,s=1){const root=new THREE.Group();root.position.set(x,0,z);const trunk=cylinder(.36*s,.48*s,4*s,mats.bark,7);trunk.position.y=2*s;root.add(trunk);
  for(let i=0;i<3;i++){const crown=cylinder(1.55*s-i*.28*s,.05*s,2.1*s,mats[i%2?mats.leaf:mats.leaf2],7);crown.position.y=(3.7+i*.75)*s;root.add(crown)}
  scene.add(root);targets.push({kind:'tree',root,health:100,maxHealth:100,alive:true,shake:0,homeX:x,homeZ:z});}
[[ -20,-16,1],[-27,4,.9],[-18,22,.9],[18,-21,1],[27,-6,.85],[20,18,1],[8,-30,.75],[-7,-28,.9],[31,20,.8],[-31,-28,1],[35,7,.8],[-35,18,.9],[5,29,.7],[-25,31,.75],[29,30,.8],[0,-38,.9],[38,-18,.7]].forEach(v=>addTree(v[0],v[1],v[2]));

function makeCabin(){const g=new THREE.Group();g.position.set(-13,0,-10);const base=box(10,.25,8,mats.dirt,0,.12,0);g.add(base);const body=box(9,4.6,7,mats.wood,0,2.55,0);g.add(body);for(let i=-4;i<=4;i+=2){g.add(box(.12,4.7,.1,mats.wood2,i,2.6,3.53));}const roof=box(10,1.1,8.7,mats.roof,0,5.35,0);roof.rotation.x=-0.12;g.add(roof);const door=box(1.8,3.2,.12,mats.barkLight,1.6,1.65,3.58);g.add(door);const win=box(1.7,1.3,.12,mats.cream,-2.2,2.5,3.58);g.add(win);scene.add(g);targets.push({kind:'cabin',root:g,health:160,maxHealth:160,alive:true,shake:0,homeX:-13,homeZ:-10});}
makeCabin();

function makeProp(x,z,kind){const g=new THREE.Group();g.position.set(x,0,z);if(kind==='stump'){const stump=cylinder(.9,.95,1.15,mats.bark,8);stump.position.set(0,.58,0);g.add(stump);}else if(kind==='bench'){g.add(box(3,.35,.9,mats.wood2,0,1,0));g.add(box(.18,1,.18,mats.dark,-1.1,.5,0));g.add(box(.18,1,.18,mats.dark,1.1,.5,0));}else{g.add(box(1.4,.85,1.4,mats.wood,0,.43,0));for(let i=-.5;i<=.5;i+=.5)g.add(box(.05,.87,1.42,mats.wood2,i,.44,0));}scene.add(g);targets.push({kind,root:g,health:kind==='fence'?45:75,maxHealth:kind==='fence'?45:75,alive:true,shake:0,homeX:x,homeZ:z});}
makeProp(12,-2,'bench'); makeProp(9,7,'crate'); makeProp(-5,14,'stump');
for(let i=-8;i<=8;i+=2){makeProp(i,21,'fence');}

// Squirrel model
const squirrel=new THREE.Group();scene.add(squirrel);
const squirrelBody=box(1.15,.95,1.65,mats.squirrel,0,.95,0);squirrel.add(squirrelBody);
const creamChest=box(.65,.65,.08,mats.cream,0,1.05,.84);squirrel.add(creamChest);
const head=new THREE.Group();head.position.set(0,1.45,.88);squirrel.add(head);head.add(box(.9,.75,.8,mats.squirrel,0,0,0));
const earL=cylinder(.18,.22,.3,mats.squirrel,6);earL.position.set(-.36,.48,-.05);head.add(earL);const earR=earL.clone();earR.position.x=.36;head.add(earR);
const snout=box(.48,.25,.32,mats.cream,0,-.12,.46);head.add(snout);const teeth=box(.28,.12,.1,mats.cream,0,-.25,.64);head.add(teeth);
const eyeMat=new THREE.MeshStandardMaterial({color:0x15110f});const eyeL=box(.09,.09,.05,eyeMat,-.25,.12,.42);head.add(eyeL);const eyeR=eyeL.clone();eyeR.position.x=.25;head.add(eyeR);
for(const x of [-.46,.46]){const leg=box(.22,.7,.26,mats.squirrel,x,.32,.42);squirrelBody.add(leg);}
const tail=new THREE.Mesh(new THREE.SphereGeometry(.55,8,6),mats.squirrel);tail.scale.set(.7,1.25,.55);tail.position.set(0,1.15,-1.05);tail.rotation.x=-.45;squirrel.add(tail);

// A few roaming forest animals
function addAnimal(kind,x,z,color){const root=new THREE.Group();root.position.set(x,0,z);const model=new THREE.Group();root.add(model);const bodyMat=new THREE.MeshStandardMaterial({color,roughness:.8});const body=cylinder(.42,.55,.95,bodyMat,8);body.rotation.z=Math.PI/2;body.position.y=.55;model.add(body);const head=cylinder(.28,.32,.48,bodyMat,8);head.rotation.z=Math.PI/2;head.position.set(0,.75,.68);model.add(head);for(const sx of [-.28,.28])for(const sz of [-.45,.45]){const leg=cylinder(.07,.09,.55,mats.dark,6);leg.position.set(sx,.25,sz);model.add(leg);}scene.add(root);animals.push({kind,x,z,root,model,dir:Math.random()*6,speed:kind==='Rabbit'?1:.55,timer:2,stun:0,alive:true});}
addAnimal('Rabbit',5,2,0xb9aa8d);addAnimal('Fox',-8,-4,0xc66a3c);addAnimal('Deer',15,14,0x9b7552);

function rng(a,b){return a+Math.random()*(b-a)}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function nearestTarget(){let best=null,bestDist=99;for(const t of targets){if(!t.alive)continue;const dx=player.x-t.root.position.x,dz=player.z-t.root.position.z,d=Math.hypot(dx,dz);if(d<bestDist){best=t;bestDist=d}}return {best,dist:bestDist}}

function burst(mat,count=8){if(!target)return;const origin=target.root.position.clone();origin.y=1;for(let i=0;i<count;i++){const g=new THREE.BoxGeometry(rng(.12,.28),rng(.12,.28),rng(.12,.28));const m=new THREE.Mesh(g,mat);m.position.copy(origin);m.castShadow=true;scene.add(m);particles.push({mesh:m,life:rng(.5,1),max:1,v:new THREE.Vector3(rng(-2,2),rng(2,5),rng(-2,2)),spin:new THREE.Vector3(rng(-5,5),rng(-5,5),rng(-5,5)),kind:'frag'})}}

function toast(text){const el=document.querySelector('#toast');el.textContent=text;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2200)}
function chew(){if(!state.started)return;if(!target||targetDist>3.2){burst(mats.wood2,3);return}target.health-=state.stamina>2?10:4;target.shake=.12;state.streak++;state.score+=10;state.teeth=clamp(state.teeth-1.2,0,100);burst(target.kind==='tree'?mats.bark:mats.wood2,6);if(target.health<=0){target.alive=false;target.root.visible=false;state.acorns+=target.kind==='tree'?2:1;state.score+=50;toast(target.kind==='tree'?'TREE DOWN — ACORNS FOUND':'CHEWED TO SPLINTERS');}}
function interact(){if(target&&targetDist<3.2){toast(target.kind==='bench'?'OLD BENCH — NOT VERY TASTY':'OBJECT TOO HEAVY TO GRAB')}else toast('NOTHING TO GRAB')}

function updateHud(){document.querySelector('#teeth-meter').style.width=`${state.teeth}%`;document.querySelector('#hunger-meter').style.width=`${state.hunger}%`;document.querySelector('#stamina-meter').style.width=`${state.stamina}%`;document.querySelector('#teeth-label').textContent=state.teeth>82?'FRESH':state.teeth>40?'WORN':'DULL';document.querySelector('#hunger-label').textContent=`${Math.round(state.hunger)}%`;document.querySelector('#stamina-label').textContent=`${Math.round(state.stamina)}%`;document.querySelector('#score').textContent=String(state.score).padStart(3,'0');document.querySelector('#nut-count').textContent=state.acorns;document.querySelector('#streak').textContent=`×${state.streak}`;document.querySelector('#coord-x').textContent=String(Math.round(player.x)).padStart(3,'0');document.querySelector('#coord-z').textContent=String(Math.round(player.z)).padStart(3,'0');document.querySelector('#day-count').textContent=String(state.day).padStart(2,'0');if(target){document.querySelector('#target-name').textContent=target.alive?`${target.kind.toUpperCase()} · ${target.health}/${target.maxHealth}`:'Find something to chew';document.querySelector('#target-durability').style.width=`${target.alive?target.health/target.maxHealth*100:0}%`}}

function save(){try{localStorage.setItem('nutsChaosSave',JSON.stringify({score:state.score,acorns:state.acorns,day:state.day,teeth:state.teeth,hunger:state.hunger}))}catch(e){}}

function update(dt){
  time+=dt;
  state.stamina=clamp(state.stamina+(state.sprinting&&player.speed>.2?-18:12)*dt,0,100);
  state.hunger=clamp(state.hunger-dt*.22,0,100);state.teeth=clamp(state.teeth-dt*.19,0,100);
  let ix=(state.keys.KeyD||state.keys.ArrowRight?1:0)-(state.keys.KeyA||state.keys.ArrowLeft?1:0)+state.joy.x;
  let iz=(state.keys.KeyS||state.keys.ArrowDown?1:0)-(state.keys.KeyW||state.keys.ArrowUp?1:0)+state.joy.y;
  const mag=Math.hypot(ix,iz);if(mag>1){ix/=mag;iz/=mag}
  const sprint=(state.keys.ShiftLeft||state.keys.ShiftRight||state.sprinting)&&state.stamina>2;
  const pace=(sprint?6.7:4.1)*(state.teeth>88?.77:1);const sin=Math.sin(state.camYaw),cos=Math.cos(state.camYaw);
  const wx=ix*cos+iz*sin,wz=-ix*sin+iz*cos;
  player.vx+=(wx*pace-player.vx)*Math.min(1,dt*10);player.vz+=(wz*pace-player.vz)*Math.min(1,dt*10);
  player.x=clamp(player.x+player.vx*dt,-61,61);player.z=clamp(player.z+player.vz*dt,-61,61);player.speed=Math.hypot(player.vx,player.vz);
  if(player.speed>.12)player.heading=Math.atan2(player.vx,player.vz);player.anim+=dt*(player.speed>.3?player.speed*2.5:1);player.tail+=dt*(player.speed>.2?2.2:1.4);
  if(state.jumping){state.velY=6.4;state.jumping=false}player.y+=state.velY*dt;if(player.y>0||state.velY>0){state.velY-=17*dt;if(player.y<0){player.y=0;state.velY=0}}
  squirrel.position.set(player.x,player.y,player.z);squirrel.rotation.y=player.heading;squirrelBody.position.y=Math.sin(player.anim*2)*Math.min(.07,player.speed*.018);tail.rotation.x=.1+Math.sin(player.tail)*.17;head.rotation.x=state.chewing?Math.sin(time*25)*.13:0;
  state.camYaw+=(state.camTargetYaw-state.camYaw)*Math.min(1,dt*9);state.camPitch+=(state.camTargetPitch-state.camPitch)*Math.min(1,dt*7);
  const lookAt=new THREE.Vector3(player.x,1.05+player.y,player.z),horizontal=Math.cos(state.camPitch)*8.5;
  const desired=new THREE.Vector3(player.x+Math.sin(state.camYaw)*horizontal,1.05+player.y+Math.sin(state.camPitch)*8.5+1.25,player.z-Math.cos(state.camYaw)*horizontal);
  camera.position.lerp(desired,Math.min(1,dt*6));camera.lookAt(lookAt);
  const nearest=nearestTarget();target=nearest.best;targetDist=nearest.dist;
  for(const t of targets){if(t.shake>0)t.shake-=dt;else{t.root.position.x+=(t.homeX-t.root.position.x)*Math.min(1,dt*12);t.root.position.z+=(t.homeZ-t.root.position.z)*Math.min(1,dt*12)}}
  for(const a of animals){if(!a.alive)continue;a.timer-=dt;if(a.timer<=0){a.timer=rng(1.5,4);a.dir+=rng(-1.8,1.8)}a.x+=Math.sin(a.dir)*a.speed*dt;a.z+=Math.cos(a.dir)*a.speed*dt;a.x=clamp(a.x,-28,28);a.z=clamp(a.z,-28,28);a.root.position.set(a.x,Math.abs(Math.sin(time*5+a.x))*0.04,a.z);a.root.rotation.y=a.dir}
  for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.v.y-=9*dt;p.mesh.position.addScaledVector(p.v,dt);p.mesh.rotation.x+=p.spin.x*dt;p.mesh.rotation.y+=p.spin.y*dt;if(p.mesh.position.y<.08){p.mesh.position.y=.08;p.v.y*=-.32}p.mesh.scale.setScalar(clamp(p.life/p.max,0,1)*.18);if(p.life<=0){scene.remove(p.mesh);p.mesh.geometry.dispose();particles.splice(i,1)}}
  document.querySelector('#reticle').style.transform=`translate(-50%,-50%) scale(${target&&targetDist<3.6?1.3:1})`;
  if(Math.floor(time*4)!==Math.floor((time-dt)*4))updateHud();if(time-state.lastSave>8){state.lastSave=time;save()}
}

let last=performance.now();function loop(now){const dt=Math.min((now-last)/1000,.05);last=now;update(dt);renderer.render(scene,camera);requestAnimationFrame(loop)}requestAnimationFrame(loop);

window.addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventEvent;state.keys[e.code]=true;if(e.code==='Space'&&!e.repeat)state.jumping=true;if(e.code==='KeyF'&&!e.repeat){state.chewing=true;chew()}if(e.code==='KeyE'&&!e.repeat)interact();if(e.code==='KeyC'&&!e.repeat){state.climbing=!state.climbing;toast(state.climbing?'CLIMB MODE: FIND A TRUNK':'BACK ON THE GROUND')}});
window.addEventListener('keyup',e=>{state.keys[e.code]=false;if(e.code==='KeyF')state.chewing=false});

let mouseDown=false,lastPointer=null;canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){mouseDown=true;lastPointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)}});
canvas.addEventListener('pointermove',e=>{if(mouseDown&&lastPointer){state.camTargetYaw-=((e.clientX-lastPointer.x)*.004)*state.sensitivity;state.camTargetPitch=clamp(state.camTargetPitch-(e.clientY-lastPointer.y)*.003*state.sensitivity,-.08,.65);lastPointer={x:e.clientX,y:e.clientY}}});
canvas.addEventListener('pointerup',()=>{mouseDown=false;lastPointer=null});

const joystick=document.querySelector('#joystick'),knob=document.querySelector('#joy-knob');let joyPointer=null;
function setJoy(e){const r=joystick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let x=(e.clientX-cx)/(r.width*.37),y=(e.clientY-cy)/(r.height*.37),m=Math.hypot(x,y);if(m>1){x/=m;y/=m}state.joy={x,y};knob.style.left=`${50+x*37}%`;knob.style.top=`${50+y*37}%`}
joystick.addEventListener('pointerdown',e=>{e.preventDefault();joyPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);setJoy(e)});joystick.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer)setJoy(e)});const resetJoy=()=>{joyPointer=null;state.joy={x:0,y:0};knob.style.left='50%';knob.style.top='50%'};joystick.addEventListener('pointerup',resetJoy);joystick.addEventListener('pointercancel',resetJoy);

function bindHold(id,down,up=()=>{}){const el=document.querySelector(id);el.addEventListener('pointerdown',e=>{e.preventDefault();down()});for(const ev of ['pointerup','pointercancel','pointerleave'])el.addEventListener(ev,up)}
bindHold('#touch-chew',()=>{state.chewing=true;chew()},()=>state.chewing=false);bindHold('#touch-jump',()=>{state.jumping=true});bindHold('#touch-climb',()=>{state.climbing=!state.climbing;toast(state.climbing?'CLIMB MODE: FIND A TRUNK':'BACK ON THE GROUND')});bindHold('#touch-interact',interact);bindHold('#mobile-sprint',()=>{state.sprinting=true;document.querySelector('#mobile-sprint').classList.add('active')},()=>{state.sprinting=false;document.querySelector('#mobile-sprint').classList.remove('active')});

let touchLook=null;canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&e.clientX>innerWidth*.38){touchLook={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId)}});canvas.addEventListener('pointermove',e=>{if(touchLook&&e.pointerId===touchLook.id){state.camTargetYaw-=((e.clientX-touchLook.x)*.006)*state.sensitivity;state.camTargetPitch=clamp(state.camTargetPitch-(e.clientY-touchLook.y)*.004*state.sensitivity,-.08,.65);touchLook={x:e.clientX,y:e.clientY,id:e.pointerId}}});canvas.addEventListener('pointerup',e=>{if(touchLook&&e.pointerId===touchLook.id)touchLook=null});

document.querySelector('#play-button').addEventListener('click',()=>{state.started=true;document.querySelector('#intro-screen').classList.add('dismissed');document.querySelector('#hud').classList.add('playing');toast('WELCOME TO PINEHOLLOW. TRY NOT TO EAT THE CABIN.')});
document.querySelector('#settings-toggle').addEventListener('click',()=>document.querySelector('#settings-modal').classList.add('open'));document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>document.querySelector('#settings-modal').classList.remove('open')));
document.querySelector('#sensitivity').addEventListener('input',e=>{state.sensitivity=+e.target.value;document.querySelector('#sensitivity-value').textContent=state.sensitivity.toFixed(1)+'×'});
document.querySelector('#quality').addEventListener('change',e=>{state.quality=+e.target.value;renderer.setPixelRatio(Math.min(devicePixelRatio*state.quality,1.25));renderer.setSize(innerWidth,innerHeight)});
document.querySelector('#sound-toggle').addEventListener('click',e=>{state.sound=!state.sound;e.currentTarget.textContent=state.sound?'♫':'♪';toast(state.sound?'FOREST SOUNDS ON':'SILENT SCURRY MODE')});
document.querySelector('#objective-next').addEventListener('click',()=>{state.day++;document.querySelector('#zone-name').textContent=state.day%2?'PINEHOLLOW':'ACORN RIDGE';toast(`FIELD NOTE UPDATED · DAY ${state.day}`);updateHud();save()});
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});

camera.position.set(0,5,9);camera.lookAt(0,1,0);updateHud();
