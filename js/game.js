/* ==========================================================================
   TACTICAL STRIKE 3D — Operation Nightfall
   Main controller: rendering, input, combat, enemy AI, objectives, HUD, FX.
   ========================================================================== */
import * as THREE from 'three';
import {
  TAU, clamp, lerp, damp, dampAngle, rand, chance, fmtTime, fmtScore,
  moveCircle, resolveCircle, raycastWorld, raySphere, stdMat, emissiveMat, easeInOut, easeOutCubic,
  addBox, addCyl,
} from './util.js';
import { buildWorld, ZONES } from './world.js';
import { createSoldier, PALETTES, setRigWeapon, getMuzzleWorld, makeBlobShadow } from './models.js';
import { AudioSys } from './audio.js';

/* ==========================================================================
   DOM references
   ========================================================================== */
const $id = (id) => document.getElementById(id);
const el = {
  app: $id('app'), root: $id('game-root'), fx: $id('fx-layer'),
  hud: $id('hud'), crosshair: $id('crosshair'), aimHint: $id('aim-hint'),
  reload: $id('reload-indicator'), reloadTime: $id('reload-time'), reloadFill: $id('reload-fill'),
  banner: $id('banner'), bannerKicker: $id('banner-kicker'), bannerTitle: $id('banner-title'), bannerSub: $id('banner-sub'),
  objIndex: $id('obj-index'), objStatus: $id('obj-status'), objTitle: $id('obj-title'), objSub: $id('obj-sub'),
  objBar: $id('obj-bar'), objCount: $id('obj-count'), hudScore: $id('hud-score'), hudTime: $id('hud-time'),
  hvt: $id('hvt-panel'), hvtPct: $id('hvt-pct'), hvtBar: $id('hvt-bar'),
  minimap: $id('minimap'), minimapZone: $id('minimap-zone'), compass: $id('compass'),
  hpBar: $id('hp-bar'), hpNum: $id('hp-num'), armorBar: $id('armor-bar'), armorNum: $id('armor-num'),
  abFrag: $id('ab-frag'), abFragCool: $id('ab-frag-cool'), abFragState: $id('ab-frag-state'),
  abDash: $id('ab-dash'), abDashCool: $id('ab-dash-cool'), abDashState: $id('ab-dash-state'),
  stanceLabel: $id('ab-stance-label'), coverBadge: $id('cover-badge'),
  weaponName: $id('weapon-name'), weaponMode: $id('weapon-mode'), weaponCal: $id('weapon-caliber'),
  weaponSil: $id('weapon-silhouette'), ammoMag: $id('ammo-mag'), ammoReserve: $id('ammo-reserve'),
  ammoWrap: document.querySelector('.wp-ammo'), slot1: $id('slot-1'), slot2: $id('slot-2'),
  toasts: $id('toast-layer'), touch: $id('touch-controls'), joystick: $id('joystick'), joyKnob: $id('joystick-knob'),
  tFire: $id('tbtn-fire'), tAim: $id('tbtn-aim'), tReload: $id('tbtn-reload'), tFrag: $id('tbtn-frag'),
  tDash: $id('tbtn-dash'), tSwap: $id('tbtn-swap'), tFragCool: $id('tbtn-frag-cool'), tDashCool: $id('tbtn-dash-cool'),
  lookHint: $id('touch-look-hint'),
  menu: $id('screen-menu'), pause: $id('screen-pause'), result: $id('screen-result'),
  btnStart: $id('btn-start'), btnPauseHud: $id('btn-pause-hud'), btnResume: $id('btn-resume'),
  btnRestartPause: $id('btn-restart-pause'), btnAbort: $id('btn-abort'), btnRedeploy: $id('btn-redeploy'),
  btnMenuResult: $id('btn-menu-result'),
  resultCard: document.querySelector('.result-card'), resultKicker: $id('result-kicker'), resultTitle: $id('result-title'),
  resultSub: $id('result-sub'), resultRank: $id('result-rank'), resultRating: $id('result-rating-text'),
  resultScore: $id('result-score'), statTime: $id('stat-time'), statKills: $id('stat-kills'),
  statAcc: $id('stat-accuracy'), statHead: $id('stat-headshots'), statShots: $id('stat-shots'), statDmg: $id('stat-damage'),
  loading: $id('loading'), fade: $id('fade'),
  dmgVignette: $id('damage-vignette'), dmgArc: $id('damage-arc'), lowHealth: $id('low-health'),
};

const SILHOUETTES = {
  rifle: `<path d="M3 21h16l5-5h24l3 4h44l2-3h13v6h30v4h-30v3h-13l-2-3h-12l-4 12h-8l2-12h-8l-3 6h-9l1-6H30l-4 5H12l-2-5H3z" fill="currentColor"/><rect x="88" y="17" width="34" height="3" fill="#0a1117" opacity=".55"/>`,
  pistol: `<path d="M22 10h72l6-5h30l4 5h8v10h-14l-3 5h-24l-5 17h-13l3-17h-8l-5 13h-11l2-13H40l-4 9H24l3-9H22z" fill="currentColor"/><rect x="96" y="8" width="26" height="3" fill="#0a1117" opacity=".55"/>`,
};

/* ==========================================================================
   Tunables
   ========================================================================== */
const WEAPONS = {
  rifle: {
    id: 'rifle', slot: 1, name: 'VK-7 CARBINE', mode: 'AUTO', caliber: '5.56 AP', auto: true, rpm: 680,
    mag: 30, reserve: 180, reserveMax: 240, reload: 1.55, dmg: 34, headMult: 2.6,
    spreadHip: 0.017, spreadAds: 0.0042, spreadMove: 0.014, bloom: 0.0042, bloomMax: 0.03,
    recoil: 0.0125, recoilYaw: 0.0048, range: 95, sound: 'rifle',
  },
  pistol: {
    id: 'pistol', slot: 2, name: 'P-9 SIDEARM', mode: 'SEMI', caliber: '9MM +P', auto: false, rpm: 400,
    mag: 15, reserve: 90, reserveMax: 120, reload: 1.15, dmg: 46, headMult: 2.6,
    spreadHip: 0.021, spreadAds: 0.0055, spreadMove: 0.013, bloom: 0.008, bloomMax: 0.042,
    recoil: 0.022, recoilYaw: 0.006, range: 80, sound: 'pistol',
  },
};
const WEAPON_IDS = ['rifle', 'pistol'];

const VIPER_PALETTE = {
  cloth: 0x1d1518, armor: 0x452127, plate: 0x6a2e33, trim: 0x120b0d, pack: 0x2c1519,
  visor: 0xffd24a, accent: 0xffb347, metal: 0x0d0c0e, glove: 0x100c0e, boot: 0x0a0809,
  gun: 0x15161a, gunLight: 0x35363c,
};

const ENEMY_CFG = {
  grunt: {
    name: 'GRUNT', label: 'GRUNT', palette: PALETTES.grunt, hp: 100, speed: 2.35, dmg: 7, burst: 3, burstGap: 0.13,
    cool: [1.65, 2.5], acc: 0.32, range: [3, 21], pref: 10.5, score: 100, scale: 1, heavy: false, hvt: false,
  },
  rusher: {
    name: 'RUSHER', label: 'RUSHER', palette: PALETTES.rusher, hp: 68, speed: 4.35, dmg: 5, burst: 5, burstGap: 0.075,
    cool: [1.1, 1.75], acc: 0.26, range: [1.5, 12], pref: 4.2, score: 150, scale: 0.98, heavy: false, hvt: false,
  },
  heavy: {
    name: 'HEAVY', label: 'HEAVY', palette: PALETTES.heavy, hp: 185, speed: 1.7, dmg: 9, burst: 6, burstGap: 0.105,
    cool: [1.95, 2.7], acc: 0.34, range: [3, 23], pref: 9.5, score: 250, scale: 1.16, heavy: true, hvt: false,
  },
  viper: {
    name: 'WARLORD VIPER', label: 'WARLORD VIPER', palette: VIPER_PALETTE, hp: 420, speed: 2.55, dmg: 8, burst: 5, burstGap: 0.1,
    cool: [1.35, 2.0], acc: 0.4, range: [3, 26], pref: 10, score: 1000, scale: 1.14, heavy: true, hvt: true,
  },
};
const ENEMY_ACC_SCALE = 0.78;

/* Zone layout: [zoneIndex, type, x, z, yaw] — 15 hostiles across 3 sectors */
const SPAWN_TABLE = [
  { zone: 0, type: 'grunt', x: -1.6, z: 22.2, yaw: Math.PI },
  { zone: 0, type: 'grunt', x: 1.8, z: 17.6, yaw: Math.PI },
  { zone: 0, type: 'grunt', x: 8.9, z: 19.6, yaw: Math.PI },
  { zone: 0, type: 'rusher', x: -8.3, z: 15.6, yaw: Math.PI },
  { zone: 1, type: 'grunt', x: -6.2, z: 4.6, yaw: 0 },
  { zone: 1, type: 'grunt', x: 3.8, z: 6.6, yaw: 0 },
  { zone: 1, type: 'rusher', x: 6.2, z: -2.6, yaw: 0 },
  { zone: 1, type: 'heavy', x: -0.8, z: 1.0, yaw: 0 },
  { zone: 1, type: 'grunt', x: -4.8, z: -8.8, yaw: 0 },
  { zone: 1, type: 'grunt', x: 9.8, z: -8.8, yaw: 0 },
  { zone: 2, type: 'grunt', x: -8.6, z: -16.2, yaw: 0 },
  { zone: 2, type: 'grunt', x: 2.9, z: -16.0, yaw: 0 },
  { zone: 2, type: 'heavy', x: 8.8, z: -25.6, yaw: 0 },
  { zone: 2, type: 'grunt', x: -10.0, z: -24.6, yaw: 0 },
  { zone: 2, type: 'viper', x: -1.2, z: -27.6, yaw: 0 },
];
const ZONE_BOUNDS = [
  { minX: -20.8, maxX: 20.8, minZ: 11.9, maxZ: 30.9 },
  { minX: -20.8, maxX: 20.8, minZ: -11.7, maxZ: 9.2 },
  { minX: -20.8, maxX: 20.8, minZ: -37.8, maxZ: -13.9 },
];
const PLAYER_BOUNDS = { minX: -21.0, maxX: 21.0, minZ: -38.2, maxZ: 31.2 };
const ZONE_BANNERS = [
  ['SECTOR A', 'CHECKPOINT', 'Hostiles detected · Weapons free', 'amber'],
  ['SECTOR B', 'RELAY DEPOT', 'Hostile QRF inbound · Weapons free', 'amber'],
  ['SECTOR C', 'COMMAND', 'All units · Lethal force authorized', 'red'],
];
const FIXED_PICKUPS = [
  ['health', -18.2, 24.5], ['ammo', 18.3, 21.8],
  ['health', -17.6, -3.0], ['ammo', 16.9, 5.2],
  ['health', 16.8, -19.8], ['ammo', -17.4, -21.0],
];
const FRAG_CD = 14, FRAG_RADIUS = 6.2, DASH_CD = 4.0, DASH_TIME = 0.2;
const PLAYER_BASE_YAW = 0;

/* ==========================================================================
   Renderer / scene / camera
   ========================================================================== */
const touchMode = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0;
if (touchMode) {
  document.body.classList.add('touch-mode');
  if (el.aimHint) el.aimHint.innerHTML = 'DRAG SCREEN TO <b>AIM</b> · TAP <b>RELOAD</b> WHEN EMPTY';
}

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.root.appendChild(renderer.domElement);
} catch (err) {
  console.error('WebGL init failed', err);
  el.loading.querySelector('.loading-sub').textContent = 'WEBGL UNAVAILABLE — ENABLE HARDWARE ACCELERATION';
  throw err;
}

let viewW = window.innerWidth, viewH = window.innerHeight;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x07141d, 0.0105);
const camera = new THREE.PerspectiveCamera(60, viewW / viewH, 0.08, 340);
camera.position.set(13.5, 6.4, 27.5);
camera.lookAt(0, 2.5, 0);
scene.add(camera);

scene.add(new THREE.HemisphereLight(0x86b8dc, 0x15191c, 1.0));
const moonLight = new THREE.DirectionalLight(0xa9ccff, 1.55);
moonLight.position.set(-28, 42, -18);
scene.add(moonLight);
const warmFill = new THREE.DirectionalLight(0xffa860, 0.5);
warmFill.position.set(24, 16, 30);
scene.add(warmFill);
scene.add(new THREE.AmbientLight(0x2c3f4f, 0.55));

const world = buildWorld(scene, renderer);
const audio = new AudioSys();

/* ==========================================================================
   Shared FX resources (tracers, sparks, rings, explosion lights, decals)
   ========================================================================== */
function makeGlowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.28, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.62, 'rgba(255,255,255,0.22)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}
const glowTex = makeGlowTexture();

/* ---- tracer pool ---- */
const TRACER_POOL = 24;
const tracers = [];
for (let i = 0; i < TRACER_POOL; i++) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false; line.visible = false;
  scene.add(line);
  tracers.push({ line, life: 0, max: 0.001 });
}
let tracerIdx = 0;
function spawnTracer(from, to, color = 0xffcf8a, life = 0.065, width = 1) {
  const t = tracers[tracerIdx++ % TRACER_POOL];
  const arr = t.line.geometry.attributes.position.array;
  arr[0] = from.x; arr[1] = from.y; arr[2] = from.z;
  arr[3] = to.x; arr[4] = to.y; arr[5] = to.z;
  t.line.geometry.attributes.position.needsUpdate = true;
  t.line.material.color.setHex(color);
  t.line.material.opacity = 0.92;
  t.line.visible = true; t.life = life; t.max = life; t.width = width;
}

/* ---- spark / flash sprite pool ---- */
const SPARK_POOL = 72;
const sparks = [];
for (let i = 0; i < SPARK_POOL; i++) {
  const mat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.visible = false; sp.frustumCulled = false;
  scene.add(sp);
  sparks.push({ sp, vel: new THREE.Vector3(), life: 0, max: 1, size0: 0.2, size1: 0.05, grav: 0, drag: 0, base: 1 });
}
let sparkIdx = 0;
function spawnSpark(pos, color, o = {}) {
  const s = sparks[sparkIdx++ % SPARK_POOL];
  s.sp.position.copy(pos);
  s.sp.material.color.setHex(color);
  s.life = s.max = o.life ?? 0.3;
  s.size0 = o.size0 ?? 0.2; s.size1 = o.size1 ?? 0.03;
  s.grav = o.grav ?? 0; s.drag = o.drag ?? 0; s.base = o.base ?? 1;
  s.vel.set(o.vx ?? 0, o.vy ?? 0, o.vz ?? 0);
  s.sp.scale.setScalar(s.size0);
  s.sp.material.opacity = s.base;
  s.sp.visible = true;
}
function spawnBurst(pos, color, count, speedMin, speedMax, life = 0.35, size = 0.16, grav = 9) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, TAU), e = rand(-0.2, 1.0), sp = rand(speedMin, speedMax);
    const h = Math.cos(e) * sp;
    spawnSpark(pos, color, {
      life: life * rand(0.6, 1.25), size0: size * rand(0.7, 1.3), size1: 0.01, grav, drag: 1.4, base: 0.95,
      vx: Math.cos(a) * h, vy: Math.sin(e) * sp + 0.5, vz: Math.sin(a) * h,
    });
  }
}

/* ---- shockwave rings ---- */
const rings = [];
for (let i = 0; i < 5; i++) {
  const geo = new THREE.RingGeometry(0.82, 1.0, 40);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; m.visible = false;
  scene.add(m);
  rings.push({ m, life: 0, max: 0.5, r0: 1, r1: 6 });
}
let ringIdx = 0;
function spawnRing(pos, color, r0, r1, life = 0.45) {
  const r = rings[ringIdx++ % rings.length];
  r.m.position.set(pos.x, Math.max(0.06, pos.y + 0.05), pos.z);
  r.m.material.color.setHex(color);
  r.m.scale.setScalar(r0);
  r.m.material.opacity = 0.85; r.m.visible = true;
  r.life = r.max = life; r.r0 = r0; r.r1 = r1;
}

/* ---- explosion lights ---- */
const boomLights = [];
for (let i = 0; i < 3; i++) {
  const l = new THREE.PointLight(0xffb060, 0, 22, 2);
  l.visible = false; scene.add(l);
  boomLights.push({ l, life: 0, max: 0.34, peak: 160 });
}
let boomIdx = 0;
function spawnBoomLight(pos, peak = 160, color = 0xffb060) {
  const b = boomLights[boomIdx++ % boomLights.length];
  b.l.position.copy(pos); b.l.color.setHex(color); b.l.intensity = peak; b.l.visible = true;
  b.life = b.max = 0.34; b.peak = peak;
}

/* ---- scorch decals ---- */
const scorches = [];
for (let i = 0; i < 6; i++) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 22), new THREE.MeshBasicMaterial({ color: 0x020304, transparent: true, opacity: 0, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 1;
  scene.add(m);
  scorches.push({ m, life: 0 });
}
let scorchIdx = 0;
function spawnScorch(x, z, radius) {
  const s = scorches[scorchIdx++ % scorches.length];
  s.m.position.set(x, 0.026, z); s.m.scale.setScalar(radius);
  s.m.material.opacity = 0.62; s.m.visible = true; s.life = 16;
}

/* ==========================================================================
   Game state
   ========================================================================== */
const G = {
  time: 0, score: 0, kills: 0, headshots: 0, shots: 0, hits: 0, damageTaken: 0,
  zoneIndex: 0, zoneCleared: [false, false, false], zoneVisited: [true, false, false],
  damageFlash: 0, dmgArcT: 0, dmgArcDeg: 0, shake: 0,
  endTimer: 0, endVictory: false, menuT: 0,
};

/* ==========================================================================
   Game state containers
   ========================================================================== */
const player = {
  pos: new THREE.Vector3(0, 0, 27.5), vel: new THREE.Vector3(), yaw: 0, pitch: -0.025, rigYaw: 0,
  hp: 100, maxHp: 100, armor: 60, maxArmor: 60, armorDelay: 0, alive: true, deathT: 0,
  crouched: false, crouch: 0, sprinting: false, sprintBlend: 0, moving: false, speed: 0, inCover: false,
  aiming: false, weapon: 'rifle', pendingWeapon: null, switching: 0, switchDone: true,
  fireTimer: 0, fireBuffer: 0, reloading: 0, reloadTotal: 1, bloom: 0, gunKick: 0,
  grenadeCd: 0, dashCd: 0, dashTime: 0, dashDir: new THREE.Vector3(), dashTrailT: 0,
  phase: 0, bobT: 0, stepT: 0, lastShotTime: -10, rig: null, blob: null, deathRoll: 0,
};
let aimT = 0;
let aimFovKick = 0;
const input = { firing: false, aiming: false, joyX: 0, joyY: 0 };
const keys = new Set();
const ammo = { rifle: { mag: 30, reserve: 180 }, pistol: { mag: 15, reserve: 90 } };

const enemies = [];          // active enemy objects
let viper = null;
const pickups = [];          // dropped / fixed pickups
const grenades = [];         // live frag grenades
const floaters = [];         // DOM floating combat text
const zoneAlive = [0, 0, 0];

let state = 'menu';
let usingTouch = touchMode;
const mmCtx = el.minimap.getContext('2d');
const compCtx = el.compass.getContext('2d');

/* scratch vectors */
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _pivot = new THREE.Vector3(), _desired = new THREE.Vector3();
const _cd = new THREE.Vector3(), camFwd = new THREE.Vector3(0, 0, -1), camSmooth = new THREE.Vector3();
const _pv = new THREE.Vector3();

/* ==========================================================================
   Player rig
   ========================================================================== */
const playerRig = createSoldier(PALETTES.player, { player: true });
playerRig.group.rotation.order = 'YXZ';
playerRig.group.visible = false;
scene.add(playerRig.group);
player.rig = playerRig;
player.blob = makeBlobShadow(1.55, 0.6);
player.blob.visible = false;
scene.add(player.blob);
{
  const pl = new THREE.PointLight(0xbfe0ff, 2.2, 6.5, 2);
  player.rig.group.add(pl);
  pl.position.set(0.4, 2.9, 1.2);
}

/* ==========================================================================
   Enemies — spawning, rigs, health bars
   ========================================================================== */
let enemySeq = 0;
function makeEnemyBar(e) {
  const bar = document.createElement('div');
  bar.className = 'enemy-bar' + (e.cfg.heavy ? ' heavy' : '');
  bar.innerHTML = `<div class="eb-inner"><span class="eb-tag">${e.cfg.label}</span><div class="eb-track"><div class="eb-fill"></div></div></div>`;
  bar.style.display = 'none';
  el.fx.appendChild(bar);
  e.barEl = bar;
  e.barFill = bar.querySelector('.eb-fill');
}

function createEnemy(def) {
  const cfg = ENEMY_CFG[def.type];
  const rig = createSoldier(cfg.palette, {
    type: def.type === 'rusher' ? 'rusher' : 'grunt',
    heavy: !!cfg.heavy,
    scale: cfg.scale || 1,
  });
  rig.group.rotation.order = 'YXZ';
  rig.group.position.set(def.x, 0, def.z);
  rig.group.rotation.y = def.yaw;
  scene.add(rig.group);
  const blob = makeBlobShadow(1.5 * (cfg.scale || 1), 0.58);
  blob.position.set(def.x, 0.036, def.z);
  scene.add(blob);
  rig.torso.rotation.order = 'YXZ';
  const e = {
    id: enemySeq++, def, zone: def.zone, type: def.type, cfg, rig, blob,
    pos: new THREE.Vector3(def.x, 0, def.z), yaw: def.yaw, rigYaw: def.yaw,
    hp: cfg.hp, maxHp: cfg.hp, alive: true, alerted: false,
    seeT: 0, cool: 0, burstLeft: 0, burstT: 0, react: 0,
    lastSeenX: def.x, lastSeenZ: def.z, losLostT: 0, barShowT: 0,
    strafeDir: chance(0.5) ? 1 : -1, strafeTimer: rand(0.8, 2.2),
    avoidT: 0, avoidDir: 1, hitFlash: 0, kick: 0, gunKick: 0, aimPitch: -0.02,
    phase: rand(0, TAU), moveAmt: 0, deathT: 0, seed: rand(0, 10),
    barEl: null, barFill: null,
  };
  makeEnemyBar(e);
  return e;
}

function disposeRig(rig) {
  rig.group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

function clearCombat() {
  for (const e of enemies) {
    scene.remove(e.rig.group); disposeRig(e.rig);
    scene.remove(e.blob); e.blob.geometry.dispose(); e.blob.material.dispose();
    if (e.barEl) e.barEl.remove();
  }
  enemies.length = 0; viper = null;
  for (const pk of pickups) { scene.remove(pk.group); disposeGroup(pk.group); }
  pickups.length = 0;
  for (const g of grenades) scene.remove(g.group);
  grenades.length = 0;
  for (const f of floaters) f.el.remove();
  floaters.length = 0;
  el.toasts.innerHTML = '';
  el.reload.classList.add('hidden');
  hideHitmarker();
  for (const t of tracers) { t.life = 0; t.line.visible = false; }
  for (const s of sparks) { s.life = 0; s.sp.visible = false; }
  for (const r of rings) { r.life = 0; r.m.visible = false; }
  for (const b of boomLights) { b.life = 0; b.l.intensity = 0; b.l.visible = false; }
  for (const s of scorches) { s.life = 0; s.m.visible = false; }
}

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

function spawnAllEnemies() {
  zoneAlive[0] = zoneAlive[1] = zoneAlive[2] = 0;
  for (const def of SPAWN_TABLE) {
    const e = createEnemy(def);
    // safeguard: never spawn inside a prop or wall — nudge to the nearest free spot
    resolveCircle(e.pos, 0.48, world.colliders);
    e.rig.group.position.set(e.pos.x, 0, e.pos.z);
    e.blob.position.set(e.pos.x, 0.036, e.pos.z);
    enemies.push(e);
    zoneAlive[def.zone]++;
    if (def.type === 'viper') viper = e;
  }
}

/* ==========================================================================
   Pickups
   ========================================================================== */
const PICKUP_KINDS = {
  health: { color: 0x58ffa8, label: '+35 HP' },
  ammo: { color: 0xffb347, label: '+AMMO' },
  armor: { color: 0x5fe3ff, label: '+25 ARMOR' },
};

function findFreeSpot(x, z) {
  const clampX = (v) => clamp(v, -20.6, 20.6), clampZ = (v) => clamp(v, -37.6, 30.8);
  x = clampX(x); z = clampZ(z);
  const blocked = (px, pz) => !!hitWorldBox(px, 0.4, pz, 0.5);
  if (!blocked(x, z)) return { x, z };
  for (const r of [0.7, 1.2, 1.8, 2.4, 3.0]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const nx = clampX(x + Math.cos(a) * r), nz = clampZ(z + Math.sin(a) * r);
      if (!blocked(nx, nz)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}

/** Simple point-vs-collider test (ignores world floor). */
function hitWorldBox(x, y, z, margin = 0) {
  for (const c of world.colliders) {
    if (c.off) continue;
    if (x > c.x - c.hx - margin && x < c.x + c.hx + margin && z > c.z - c.hz - margin && z < c.z + c.hz + margin && y <= (c.height ?? 3)) return c;
  }
  return null;
}

function buildPickupMesh(kind) {
  const info = PICKUP_KINDS[kind];
  const g = new THREE.Group();
  const dark = stdMat(0x15222b, { roughness: 0.55, metalness: 0.5 });
  addBox(g, 0.46, 0.3, 0.32, dark, 0, 0, 0, { cast: true });
  if (kind === 'health') {
    addBox(g, 0.22, 0.07, 0.34, emissiveMat(info.color, 2.4), 0, 0.02, 0);
    addBox(g, 0.07, 0.22, 0.34, emissiveMat(info.color, 2.4), 0, 0.02, 0);
    addBox(g, 0.48, 0.035, 0.34, emissiveMat(info.color, 1.4), 0, 0.16, 0);
  } else if (kind === 'ammo') {
    for (let i = -1; i <= 1; i++) addCyl(g, 0.045, 0.045, 0.3, emissiveMat(info.color, 1.9), i * 0.12, 0.02, 0, { seg: 7 });
    addBox(g, 0.48, 0.035, 0.34, emissiveMat(info.color, 1.3), 0, 0.16, 0);
    addBox(g, 0.48, 0.035, 0.34, emissiveMat(info.color, 1.3), 0, -0.16, 0);
  } else {
    addBox(g, 0.3, 0.24, 0.36, emissiveMat(info.color, 1.9), 0, 0.02, 0);
    addBox(g, 0.16, 0.08, 0.38, dark, 0, 0.02, 0);
    addBox(g, 0.08, 0.24, 0.38, dark, 0, 0.02, 0);
    addBox(g, 0.48, 0.035, 0.34, emissiveMat(info.color, 1.3), 0, 0.16, 0);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: info.color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(1.7); halo.position.y = -0.35;
  g.add(halo);
  return g;
}

function spawnPickup(kind, x, z, life = 30) {
  const spot = findFreeSpot(x, z);
  const group = buildPickupMesh(kind);
  group.position.set(spot.x, 0.8, spot.z);
  scene.add(group);
  pickups.push({ kind, group, x: spot.x, z: spot.z, baseY: 0.8, t: rand(0, TAU), life, maxLife: life });
  return pickups[pickups.length - 1];
}

function removePickupAt(idx) {
  const pk = pickups[idx];
  if (!pk) return;
  scene.remove(pk.group); disposeGroup(pk.group);
  pickups.splice(idx, 1);
}

function resetPickups() {
  for (const [kind, x, z] of FIXED_PICKUPS) spawnPickup(kind, x, z, 9999);
}

/* ==========================================================================
   Frag grenades
   ========================================================================== */
function buildGrenadeMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), stdMat(0x2c3a2a, { roughness: 0.6, metalness: 0.45 }));
  body.scale.set(1, 1.2, 1);
  g.add(body);
  addCyl(g, 0.04, 0.045, 0.08, stdMat(0x1a2024, { roughness: 0.5, metalness: 0.6 }), 0, 0.15, 0);
  const band = addCyl(g, 0.115, 0.115, 0.035, emissiveMat(0xff5a35, 2.6), 0, 0.02, 0, { seg: 10 });
  band.castShadow = false;
  return g;
}

/* ==========================================================================
   UI helpers — text, banners, toasts, floaters, hitmarkers
   ========================================================================== */
function setText(node, text) {
  if (!node) return;
  if (node.__t !== text) { node.__t = text; node.textContent = text; }
}

function banner(kicker, title, sub, tone = 'amber') {
  setText(el.bannerKicker, kicker);
  setText(el.bannerTitle, title);
  setText(el.bannerSub, sub);
  el.banner.dataset.tone = tone;
  el.banner.classList.remove('show');
  void el.banner.offsetWidth;
  el.banner.classList.add('show');
}

function toast(text, value = '', tone = 'amber') {
  while (el.toasts.children.length >= 4) el.toasts.firstChild.remove();
  const d = document.createElement('div');
  d.className = 'toast' + (tone && tone !== 'amber' ? ' ' + tone : '');
  d.innerHTML = `${text}${value ? `<b>${value}</b>` : ''}`;
  el.toasts.appendChild(d);
  setTimeout(() => d.remove(), 2900);
}

function spawnFloater(worldPos, text, cls = '', life = 0.85) {
  const d = document.createElement('div');
  d.className = 'floater' + (cls ? ' ' + cls : '');
  d.textContent = text;
  d.style.opacity = '0';
  el.fx.appendChild(d);
  floaters.push({ el: d, pos: worldPos.clone(), life, max: life, rise: 1.25, drift: rand(-0.35, 0.35) });
  if (floaters.length > 26) { const old = floaters.shift(); old.el.remove(); }
}

let hitmarkerTimer = 0;
function showHitmarker(killed, head) {
  const hm = el.crosshair.querySelector('.hitmarker');
  if (!hm) return;
  hm.classList.remove('show', 'head', 'kill');
  void hm.offsetWidth;
  if (head) hm.classList.add('head');
  if (killed) hm.classList.add('kill');
  hm.classList.add('show');
  clearTimeout(hitmarkerTimer);
  hitmarkerTimer = setTimeout(() => hm.classList.remove('show'), killed ? 480 : 260);
}
function hideHitmarker() {
  const hm = el.crosshair.querySelector('.hitmarker');
  if (hm) hm.classList.remove('show', 'head', 'kill');
}

/* ==========================================================================
   HUD — objective, HVT, weapon, vitals, cooldowns, crosshair
   ========================================================================== */
const uiState = { fragReady: true, dashReady: true, fragFlashT: 0, dashFlashT: 0 };

function refreshObjective() {
  const z = G.zoneIndex, zone = ZONES[z], total = zone.total;
  const killed = clamp(total - zoneAlive[z], 0, total);
  setText(el.objIndex, `OBJECTIVE 0${z + 1} / 03`);
  el.objBar.style.transform = `scaleX(${(killed / total).toFixed(3)})`;
  setText(el.objCount, `${killed} / ${total}`);
  el.objStatus.classList.remove('warn');
  if (!G.zoneCleared[z]) {
    setText(el.objStatus, 'ACTIVE');
    setText(el.objTitle, zone.title);
    let sub = zone.sub;
    if (z === 2) {
      const guards = enemies.reduce((n, e) => n + (e.zone === 2 && e.alive && e.type !== 'viper' ? 1 : 0), 0);
      if (guards === 0 && viper && viper.alive) sub = 'Warlord Viper is cornered · Finish him';
      else if (viper && !viper.alive && guards > 0) sub = 'Viper is down · Clear the remaining guards';
    }
    setText(el.objSub, sub);
  } else if (z < 2) {
    const nz = ZONES[z + 1];
    setText(el.objStatus, 'CLEARED');
    setText(el.objTitle, `ADVANCE TO SECTOR ${nz.key}`);
    setText(el.objSub, `Gate open · Proceed north to ${nz.name}`);
  } else {
    setText(el.objStatus, 'CLEARED');
    setText(el.objTitle, 'TARGET ELIMINATED');
    setText(el.objSub, 'Warlord Viper is down · Blacksite Echo is silent');
  }
}

function updateHVT() {
  const show = state === 'playing' && G.zoneIndex === 2 && viper && viper.alive && !G.zoneCleared[2];
  el.hvt.classList.toggle('hidden', !show);
  if (show) {
    const f = clamp(viper.hp / viper.maxHp, 0, 1);
    el.hvtBar.style.transform = `scaleX(${f.toFixed(3)})`;
    setText(el.hvtPct, `${Math.ceil(f * 100)}%`);
  }
}

function updateWeaponHUD() {
  const w = WEAPONS[player.weapon];
  setText(el.weaponName, w.name);
  setText(el.weaponMode, w.mode);
  setText(el.weaponCal, w.caliber);
  el.slot1.classList.toggle('active', player.weapon === 'rifle');
  el.slot2.classList.toggle('active', player.weapon === 'pistol');
  if (el.weaponSil && el.weaponSil.__w !== w.id) {
    el.weaponSil.__w = w.id;
    el.weaponSil.innerHTML = SILHOUETTES[w.id];
  }
  updateAmmoHUD();
}

function updateAmmoHUD() {
  const w = WEAPONS[player.weapon], ws = ammo[player.weapon];
  setText(el.ammoMag, String(ws.mag));
  setText(el.ammoReserve, String(ws.reserve));
  el.ammoWrap.classList.toggle('low', ws.mag <= Math.max(1, Math.floor(w.mag * 0.25)));
}

function updateHUD() {
  const p = player;
  const hp = Math.max(0, Math.ceil(p.hp));
  const arm = Math.max(0, Math.ceil(p.armor));
  setText(el.hpNum, String(hp));
  setText(el.armorNum, String(arm));
  el.hpBar.style.transform = `scaleX(${clamp(p.hp / p.maxHp, 0, 1).toFixed(3)})`;
  el.armorBar.style.transform = `scaleX(${clamp(p.armor / p.maxArmor, 0, 1).toFixed(3)})`;
  const hpWrap = el.hpBar.parentElement;
  hpWrap.classList.toggle('high', p.hp > 65);
  hpWrap.classList.toggle('mid', p.hp > 35 && p.hp <= 65);
  el.lowHealth.classList.toggle('on', p.alive && p.hp <= 32);

  setText(el.hudTime, fmtTime(G.time));
  setText(el.hudScore, fmtScore(G.score));
  el.coverBadge.classList.toggle('hidden', !(p.crouched && p.inCover && p.alive));
  setText(el.stanceLabel, p.crouched ? 'CROUCH' : 'STAND');

  // ability cooldowns
  const fCool = clamp(p.grenadeCd / FRAG_CD, 0, 1);
  const dCool = clamp(p.dashCd / DASH_CD, 0, 1);
  el.abFragCool.style.setProperty('--cool', (fCool * 100).toFixed(1));
  el.abDashCool.style.setProperty('--cool', (dCool * 100).toFixed(1));
  el.tFragCool.style.setProperty('--cool', (fCool * 100).toFixed(1));
  el.tDashCool.style.setProperty('--cool', (dCool * 100).toFixed(1));
  const fReady = p.grenadeCd <= 0, dReady = p.dashCd <= 0;
  el.abFrag.classList.toggle('ready', fReady);
  el.abDash.classList.toggle('ready', dReady);
  setText(el.abFragState, fReady ? 'READY' : `${p.grenadeCd.toFixed(1)}S`);
  setText(el.abDashState, dReady ? 'READY' : `${p.dashCd.toFixed(1)}S`);
  if (fReady !== uiState.fragReady) { uiState.fragReady = fReady; if (fReady && state === 'playing') uiState.fragFlashT = 0.5; }
  if (dReady !== uiState.dashReady) { uiState.dashReady = dReady; if (dReady && state === 'playing') uiState.dashFlashT = 0.5; }
  if (uiState.fragFlashT > 0) { uiState.fragFlashT -= 1 / 60; el.tFrag.classList.add('ready-flash'); } else el.tFrag.classList.remove('ready-flash');
  if (uiState.dashFlashT > 0) { uiState.dashFlashT -= 1 / 60; el.tDash.classList.add('ready-flash'); } else el.tDash.classList.remove('ready-flash');

  // crosshair
  const w = WEAPONS[p.weapon];
  const spread = currentSpread();
  const gap = clamp(6 + spread * 760, 6, 42);
  el.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
  el.crosshair.classList.toggle('soft', !p.alive || p.reloading > 0 || p.switching > 0);
  el.crosshair.style.opacity = p.alive ? '' : '0';
  document.body.classList.toggle('is-aiming', aimT > 0.5);

  // damage flash + directional arc
  el.dmgVignette.style.opacity = (clamp(G.damageFlash, 0, 1) * 0.95).toFixed(2);
  if (G.dmgArcT > 0) {
    el.dmgArc.style.opacity = clamp(G.dmgArcT / 0.45, 0, 1).toFixed(2);
    el.dmgArc.style.transform = `rotate(${G.dmgArcDeg.toFixed(1)}deg)`;
  } else if (el.dmgArc.style.opacity !== '0') el.dmgArc.style.opacity = '0';
  updateHVT();
}

function currentSpread() {
  const w = WEAPONS[player.weapon];
  let s = lerp(w.spreadHip, w.spreadAds, aimT);
  const speedN = clamp(player.speed / 4.5, 0, 1.6);
  s += w.spreadMove * speedN * (1 - aimT * 0.62) * (player.sprinting ? 1.25 : 1);
  if (player.crouched) s *= 0.78;
  s += player.bloom;
  return s;
}

function clearInputs() {
  keys.clear();
  input.firing = false; input.aiming = false; input.joyX = 0; input.joyY = 0;
  el.tFire.classList.remove('active');
  el.tAim.classList.remove('active');
  if (el.joyKnob) el.joyKnob.style.transform = '';
}

/* ==========================================================================
   Combat — line of sight, hitscan, damage, kills, explosions
   ========================================================================== */
function hasLOS(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const d = Math.hypot(dx, dy, dz);
  if (d < 0.05) return true;
  _v1.set(dx / d, dy / d, dz / d); _v2.set(ax, ay, az);
  const hit = raycastWorld(_v2, _v1, d - 0.06, world.colliders);
  return !hit;
}

function alertEnemy(e, delay = 0.4) {
  if (!e || !e.alive || e.alerted) return;
  e.alerted = true;
  e.cool = delay + rand(0, 0.25);
  e.lookAtPlayerTimer = 0.6;
  e.barShowT = 0.8;
  e.losLostT = 0;
  e.lastSeenX = player.pos.x; e.lastSeenZ = player.pos.z;
  e.strafeTimer = rand(0.5, 1.5);
  e.strafeDir = chance(0.5) ? 1 : -1;
}

function alertZone(z, dMin = 0.35, dMax = 1.0) {
  for (const e of enemies) {
    if (e.alive && e.zone === z && !e.alerted) alertEnemy(e, rand(dMin, dMax));
  }
}

function alertNearby(radius = 27) {
  for (const e of enemies) {
    if (!e.alive || e.alerted) continue;
    const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
    if (d < radius) alertEnemy(e, rand(0.3, 0.85) + d * 0.008);
  }
}

function currentAmmo() { return ammo[player.weapon]; }

function startReload() {
  const p = player;
  if (state !== 'playing' || !p.alive) return;
  const w = WEAPONS[p.weapon], ws = ammo[p.weapon];
  if (p.reloading > 0 || p.switching > 0 || ws.mag >= w.mag || ws.reserve <= 0) return;
  p.reloading = w.reload; p.reloadTotal = w.reload;
  audio.reloadStart();
  el.reload.classList.remove('hidden');
  el.reloadFill.style.transform = 'scaleX(0)';
  setText(el.reloadTime, w.reload.toFixed(1));
}
const attemptReload = startReload;

function finishReload() {
  const p = player, w = WEAPONS[p.weapon], ws = ammo[p.weapon];
  const need = w.mag - ws.mag;
  const take = Math.min(need, ws.reserve);
  if (take > 0) {
    ws.mag += take; ws.reserve -= take;
    audio.reloadEnd();
  }
  el.reload.classList.add('hidden');
  updateAmmoHUD();
}

function cancelReload() {
  if (player.reloading > 0) {
    player.reloading = 0;
    el.reload.classList.add('hidden');
  }
}

function switchWeapon(id) {
  const p = player;
  if (state !== 'playing' || !p.alive) return;
  if (!WEAPONS[id] || id === p.weapon || p.switching > 0) return;
  cancelReload();
  p.pendingWeapon = id; p.switching = 0.36; p.switchDone = false;
  p.fireBuffer = 0;
  audio.switchWeapon();
}

function toggleCrouch() {
  const p = player;
  if (state !== 'playing' || !p.alive || p.dashTime > 0) return;
  p.crouched = !p.crouched;
  if (p.crouched && p.sprinting) p.sprinting = false;
}

function tryDash() {
  const p = player;
  if (state !== 'playing' || !p.alive || p.dashCd > 0 || p.dashTime > 0) return;
  let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + input.joyY;
  let r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + input.joyX;
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  let dx = fx * f + rx * r, dz = fz * f + rz * r;
  const l = Math.hypot(dx, dz);
  if (l < 0.1) { dx = fx; dz = fz; } else { dx /= l; dz /= l; }
  p.dashDir.set(dx, 0, dz);
  p.dashTime = DASH_TIME; p.dashCd = DASH_CD; p.dashTrailT = 0;
  p.crouched = false;
  audio.dash();
  spawnSpark(_v1.set(p.pos.x, 1.0, p.pos.z), 0x66e6ff, { life: 0.34, size0: 0.85, size1: 0.05, base: 0.6 });
}

/* ---------- frag grenade ---------- */
function throwGrenade() {
  const p = player;
  if (state !== 'playing' || !p.alive || p.grenadeCd > 0) return;
  p.grenadeCd = FRAG_CD;
  const fx = -Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * Math.cos(p.pitch);
  const group = buildGrenadeMesh();
  const pos = new THREE.Vector3(p.pos.x + fx * 0.7, 1.45, p.pos.z + fz * 0.7);
  group.position.copy(pos);
  scene.add(group);
  const power = 12.5;
  const vel = new THREE.Vector3(fx * power + p.vel.x * 0.45, 4.4 + fy * power + 3.0, fz * power + p.vel.z * 0.45);
  grenades.push({ group, pos, vel, fuse: 1.55, spin: rand(-9, 9), bounces: 0 });
  audio.grenadeThrow();
  spawnFloater(_v1.set(p.pos.x, 2.1, p.pos.z), 'FRAG OUT', 'info', 0.6);
}

function updateGrenades(dt) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.fuse -= dt;
    // gravity + integrate with simple axis collision response
    g.vel.y -= 17.5 * dt;
    const r = 0.13;
    let nx = g.pos.x + g.vel.x * dt;
    let nz = g.pos.z + g.vel.z * dt;
    let ny = g.pos.y + g.vel.y * dt;
    // X axis
    if (hitWorldBox(nx, Math.max(0.02, ny), g.pos.z, r)) { g.vel.x *= -0.42; g.vel.z += rand(-0.5, 0.5); g.bounced = true; } else g.pos.x = nx;
    // Z axis
    if (hitWorldBox(g.pos.x, Math.max(0.02, ny), nz, r)) { g.vel.z *= -0.42; g.vel.x += rand(-0.5, 0.5); g.bounced = true; } else g.pos.z = nz;
    // Y axis
    if (ny < r) {
      g.pos.y = r;
      if (g.vel.y < -1.2) { g.vel.y *= -0.38; g.vel.x *= 0.72; g.vel.z *= 0.72; g.bounced = true; } else g.vel.y = 0;
      if (Math.hypot(g.vel.x, g.vel.z) > 0.15) { g.vel.x *= Math.pow(0.12, dt); g.vel.z *= Math.pow(0.12, dt); }
      if (ny < r) ny = r;
    } else if (hitWorldBox(g.pos.x, ny, g.pos.z, r)) {
      // hitting ceiling / underside (rare) — bounce down
      g.vel.y = -Math.abs(g.vel.y) * 0.3; g.pos.y = Math.max(r, g.pos.y);
    } else g.pos.y = ny;
    // world bounds
    g.pos.x = clamp(g.pos.x, -21.0, 21.0);
    g.pos.z = clamp(g.pos.z, -38.2, 31.2);
    if (g.bounced) { g.bounced = false; g.bounces++; if (g.bounces < 7) audio.bounce(); }
    g.group.position.copy(g.pos);
    g.group.rotation.x += g.spin * dt;
    g.group.rotation.z += g.spin * 0.6 * dt;
    // blinking band
    g.group.children[1].material.emissiveIntensity = 2 + Math.sin(G.time * 34) * 1.8;
    if (g.fuse <= 0) {
      scene.remove(g.group); disposeGroup(g.group);
      grenades.splice(i, 1);
      explode(g.pos);
    }
  }
}

function explode(pos) {
  const ex = pos.x, ez = pos.z, ey = Math.max(0.2, pos.y);
  const dPlayer = Math.hypot(player.pos.x - ex, player.pos.z - ez);
  const vol = clamp(1.25 - dPlayer / 38, 0.35, 1);
  audio.explosion(vol);
  G.shake = Math.min(1.2, Math.max(G.shake, clamp(0.85 - dPlayer / 34, 0, 0.85)));
  // visuals
  spawnRing(_v1.set(ex, 0, ez), 0xffc070, 0.5, FRAG_RADIUS * 1.05, 0.5);
  spawnRing(_v1.set(ex, 0, ez), 0xff7a40, 0.3, FRAG_RADIUS * 0.7, 0.36);
  spawnSpark(_v1.set(ex, ey + 0.5, ez), 0xffd28a, { life: 0.24, size0: 2.4, size1: 8.2, base: 1 });
  spawnSpark(_v1.set(ex, ey + 0.3, ez), 0xffffff, { life: 0.1, size0: 1.6, size1: 3.4, base: 1 });
  spawnBurst(_v1.set(ex, ey + 0.25, ez), 0xffb055, 16, 3, 10, 0.55, 0.22, 10);
  spawnBurst(_v1.set(ex, ey + 0.2, ez), 0xff5a2a, 8, 1.5, 5.5, 0.75, 0.3, 6);
  spawnBoomLight(_v1.set(ex, ey + 1.4, ez), 190, 0xffb060);
  spawnScorch(ex, ez, 1.9 + Math.random() * 0.5);
  // damage enemies
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - ex, e.pos.z - ez);
    if (d > FRAG_RADIUS) continue;
    const eyE = 1.15 * e.cfg.scale;
    const los = hasLOS(ex, ey + 0.35, ez, e.pos.x, eyE, e.pos.z);
    let dmg = lerp(220, 45, clamp(d / FRAG_RADIUS, 0, 1));
    if (!los) dmg *= 0.3;
    if (dmg < 4) continue;
    const hp = _v1.set(e.pos.x, eyE, e.pos.z).clone();
    damageEnemy(e, dmg, false, hp, null, 'frag');
  }
  // self damage
  if (dPlayer < 5.6 && player.alive) {
    const los = hasLOS(ex, ey + 0.35, ez, player.pos.x, player.crouched ? 0.9 : 1.25, player.pos.z);
    let dmg = lerp(42, 6, clamp(dPlayer / 5.6, 0, 1));
    if (!los) dmg *= 0.35;
    if (dmg > 2) damagePlayer(dmg, null, true);
  }
  alertNearby(30);
}

/* ---------- player hitscan ---------- */
function playerShoot() {
  const p = player, w = WEAPONS[p.weapon], ws = ammo[p.weapon];
  if (ws.mag <= 0) { audio.dry(); return; }
  ws.mag--;
  G.shots++;
  p.lastShotTime = G.time;
  p.bloom = Math.min(w.bloomMax, p.bloom + w.bloom);
  // recoil + camera kick
  const rm = (1 - aimT * 0.32) * (p.crouched ? 0.82 : 1);
  p.pitch = clamp(p.pitch + w.recoil * rm * rand(0.82, 1.18), -1.02, 1.06);
  p.yaw += rand(-w.recoilYaw, w.recoilYaw) * rm;
  G.shake = Math.min(0.4, G.shake + 0.05);
  p.gunKick = Math.min(0.16, p.gunKick + 0.085);
  // aim ray
  const spread = currentSpread();
  camera.getWorldDirection(_v1);
  _v1.x += rand(-1, 1) * spread; _v1.y += rand(-1, 1) * spread; _v1.z += rand(-1, 1) * spread;
  _v1.normalize();
  const origin = _v3.copy(camera.position);
  let bestT = w.range;
  let hitEnemy = null, head = false, hitWorld = false;
  const tw = raycastWorld(origin, _v1, bestT, world.colliders);
  if (tw) { bestT = tw.t; hitWorld = true; }
  if (_v1.y < -1e-4) {
    const tg = -origin.y / _v1.y;
    if (tg > 0 && tg < bestT) { bestT = tg; hitWorld = true; hitEnemy = null; }
  }
  for (const e of enemies) {
    if (!e.alive) continue;
    const s = e.cfg.scale;
    // cheap cull: enemy must be roughly in front and within weapon range
    const ex = e.pos.x - origin.x, ez = e.pos.z - origin.z;
    const along = ex * _v1.x + ez * _v1.z;
    if (along < -1.5 || along > bestT + 2) continue;
    let t = Infinity, isHead = false;
    _v2.set(e.pos.x, 1.9 * s, e.pos.z);
    let th = raySphere(origin, _v1, _v2, 0.235 * s);
    if (th > 0 && th < t) { t = th; isHead = true; }
    _v2.set(e.pos.x, 1.28 * s, e.pos.z);
    let tb = raySphere(origin, _v1, _v2, 0.46 * s);
    if (tb > 0 && tb < t) { t = tb; isHead = false; }
    _v2.set(e.pos.x, 0.68 * s, e.pos.z);
    let tl = raySphere(origin, _v1, _v2, 0.36 * s);
    if (tl > 0 && tl < t) { t = tl; isHead = false; }
    if (t < bestT && t > 0) { bestT = t; hitEnemy = e; head = isHead; hitWorld = false; }
  }
  const endPoint = _v2.copy(origin).addScaledVector(_v1, bestT);
  const muzzle = getMuzzleWorld(p.rig, _v3);
  spawnTracer(muzzle, endPoint, 0xffd08a, 0.055);
  spawnSpark(_v3.copy(muzzle).addScaledVector(_v1, 0.22), 0xffc070, { life: 0.055, size0: 0.55 + aimT * -0.15 + 0.15, size1: 0.22, base: 1 });
  spawnSpark(_v3.copy(muzzle).addScaledVector(_v1, 0.1), 0xff8a3a, { life: 0.1, size0: 0.3, size1: 0.04, base: 0.7, vx: _v1.x * 2.2, vy: _v1.y * 2.2, vz: _v1.z * 2.2 });
  audio.shot(w.sound, true, 0.95);
  alertNearby(27);
  el.aimHint.classList.add('gone');
  if (hitEnemy) {
    const dmg = w.dmg * (head ? w.headMult : 1) * rand(0.94, 1.06);
    G.hits++;
    damageEnemy(hitEnemy, dmg, head, endPoint.clone(), _v1.clone(), 'bullet');
  } else if (hitWorld) {
    spawnBurst(endPoint, 0xffd9a0, 3, 1.2, 3.2, 0.28, 0.12, 8);
    audio.impact();
  }
  if (ws.mag <= 0 && ws.reserve > 0) {
    // auto reload after a short beat once the trigger is released or mag empties
    p.autoReloadT = 0.22;
  }
  updateAmmoHUD();
}

/* ---------- enemy damage / death ---------- */
function damageEnemy(e, dmg, isHead, point, dir, source = 'bullet') {
  if (!e.alive) return;
  if (!e.alerted) { alertEnemy(e, 0.15); }
  e.hp -= dmg;
  e.hitFlash = 1;
  e.barShowT = 2.2;
  e.lookAtPlayerTimer = Math.max(e.lookAtPlayerTimer, 0.5);
  e.gunKick = Math.min(0.14, e.gunKick + 0.05);
  e.lastSeenX = player.pos.x; e.lastSeenZ = player.pos.z;
  const killed = e.hp <= 0;
  const shown = Math.max(1, Math.round(dmg));
  const cls = source === 'frag' ? 'gold' : isHead ? 'head' : '';
  if (killed) {
    e.hp = 0;
    spawnFloater(point || _v1.set(e.pos.x, 2.0, e.pos.z).clone(), `${shown}${isHead ? '!' : ''}`, cls);
    killEnemy(e, isHead);
  } else {
    spawnFloater(point || _v1.set(e.pos.x, 2.0, e.pos.z).clone(), isHead ? `${shown} HEAD` : `${shown}`, cls);
  }
  showHitmarker(killed, isHead && source !== 'frag');
  audio.hit(isHead && source !== 'frag');
  if (e.cfg.hvt && killed === false) updateHVT();
  refreshObjective();
}

function killEnemy(e, isHead) {
  if (!e.alive) return;
  e.alive = false; e.deathT = 0; e.burstLeft = 0;
  zoneAlive[e.zone] = Math.max(0, zoneAlive[e.zone] - 1);
  G.kills++;
  const pts = e.cfg.score + (isHead ? 50 : 0);
  G.score += pts;
  if (isHead) G.headshots++;
  audio.kill();
  spawnFloater(_v1.set(e.pos.x, 2.25 * e.cfg.scale, e.pos.z).clone(), `+${pts} ${e.type === 'viper' ? 'HVT DOWN' : 'KILL'}`, 'kill', 1.25);
  if (e.barEl) e.barEl.style.display = 'none';
  if (e.type === 'heavy') toast('HEAVY DOWN', `+${pts}`, 'amber');
  // drops
  let kind = null;
  if (e.type === 'viper') kind = 'health';
  else if (e.type === 'heavy') kind = player.hp < 75 ? 'health' : (chance(0.5) ? 'armor' : 'ammo');
  else {
    const r = Math.random();
    if (r < 0.22) kind = player.hp < 65 ? 'health' : 'ammo';
    else if (r < 0.42) kind = 'ammo';
    else if (r < 0.5 && player.armor < 35) kind = 'armor';
  }
  if (kind) spawnPickup(kind, e.pos.x + rand(-0.4, 0.4), e.pos.z + rand(-0.4, 0.4), 32);
  refreshObjective();
  checkZoneClear();
}

function updateEnemyDead(e, dt) {
  if (e.deathT > 4) return; // stop animating once settled
  e.deathT += dt;
  const k = clamp(e.deathT / 0.55, 0, 1);
  const fall = easeOutCubic(k) * 1.44;
  e.rig.group.rotation.x = fall;
  e.rig.group.position.y = 0.16 * easeOutCubic(k);
  if (e.barEl && e.barEl.style.display !== 'none') e.barEl.style.display = 'none';
}

/* ---------- player damage ---------- */
function damagePlayer(amount, fromPos, ignoreArmorRoll = false) {
  const p = player;
  if (!p.alive || state !== 'playing') return;
  if (p.dashTime > 0) return;
  let dmg = amount;
  if (p.armor > 0) {
    const absorbed = Math.min(p.armor, dmg * 0.65);
    p.armor -= absorbed; dmg -= absorbed;
  }
  p.hp -= dmg;
  G.damageTaken += amount;
  p.armorDelay = 3.6;
  G.damageFlash = Math.min(1, G.damageFlash + 0.55 + amount * 0.02);
  G.shake = Math.min(1.0, G.shake + 0.22 + amount * 0.012);
  if (fromPos) {
    const dx = fromPos.x - p.pos.x, dz = (fromPos.z ?? fromPos.y) - p.pos.z;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    G.dmgArcDeg = ang * 180 / Math.PI;
    G.dmgArcT = 0.55;
  }
  audio.hurt();
  if (p.hp <= 0) {
    p.hp = 0; p.alive = false; p.deathT = 0; p.reloading = 0;
    el.reload.classList.add('hidden');
    clearInputs();
    audio.defeat();
    G.endTimer = 1.35; G.endVictory = false;
    refreshObjective();
  }
}

/* ==========================================================================
   Player — timers, movement, weapon handling, pose
   ========================================================================== */
const _v4 = new THREE.Vector3();

function isNearLowCover(x, z, range) {
  for (const c of world.colliders) {
    if (c.off || !c.low) continue;
    const nx = clamp(x, c.x - c.hx, c.x + c.hx), nz = clamp(z, c.z - c.hz, c.z + c.hz);
    if (Math.hypot(x - nx, z - nz) < range) return true;
  }
  return false;
}

function updatePlayerTimers(dt) {
  const p = player;
  p.fireTimer = Math.max(0, p.fireTimer - dt);
  p.fireBuffer = Math.max(0, p.fireBuffer - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.grenadeCd = Math.max(0, p.grenadeCd - dt);
  p.gunKick = damp(p.gunKick, 0, 15, dt);
  p.bloom = Math.max(0, p.bloom - dt * 0.075);
  G.damageFlash = Math.max(0, G.damageFlash - dt * 2.2);
  G.dmgArcT = Math.max(0, G.dmgArcT - dt);
  G.shake = Math.max(0, G.shake - dt * (1.5 + G.shake * 3.2));

  const wantAim = input.aiming && p.alive && p.switching <= 0 && !p.sprinting;
  aimT = damp(aimT, wantAim ? 1 : 0, 12, dt);
  p.aiming = wantAim;

  if (p.alive) {
    if (p.armorDelay > 0) p.armorDelay -= dt;
    else if (p.armor < p.maxArmor) p.armor = Math.min(p.maxArmor, p.armor + 8.5 * dt);
  }
  if (!p.alive) p.deathT += dt;
}

function updatePlayerMovement(dt) {
  const p = player;
  p.crouch = damp(p.crouch, p.crouched ? 1 : 0, 11, dt);
  p.inCover = p.crouched && isNearLowCover(p.pos.x, p.pos.z, 1.2);

  if (!p.alive) {
    p.vel.x = damp(p.vel.x, 0, 7, dt); p.vel.z = damp(p.vel.z, 0, 7, dt);
    moveCircle(p.pos, p.vel.x, p.vel.z, dt, 0.42, world.colliders, PLAYER_BOUNDS);
    p.speed = damp(p.speed, 0, 8, dt);
    p.sprinting = false;
    p.sprintBlend = damp(p.sprintBlend, 0, 8, dt);
    return;
  }

  let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + input.joyY;
  let r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + input.joyX;
  const il = Math.hypot(f, r);
  if (il > 1) { f /= il; r /= il; }
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  let wx = fx * f + rx * r, wz = fz * f + rz * r;
  const wl = Math.hypot(wx, wz);
  if (wl > 0.001) { wx /= wl; wz /= wl; }

  const wantSprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && f > 0.35 && !input.aiming && !p.crouched && p.reloading <= 0 && !input.firing;
  p.sprinting = wantSprint && p.dashTime <= 0;
  p.sprintBlend = damp(p.sprintBlend, p.sprinting ? 1 : 0, 9, dt);

  // dash
  if (p.dashTime > 0) {
    p.dashTime -= dt;
    const ds = 15.5;
    p.vel.x = p.dashDir.x * ds; p.vel.z = p.dashDir.z * ds;
    moveCircle(p.pos, p.vel.x, p.vel.z, dt, 0.42, world.colliders, PLAYER_BOUNDS);
    p.speed = damp(p.speed, ds, 20, dt);
    p.dashTrailT -= dt;
    if (p.dashTrailT <= 0) {
      p.dashTrailT = 0.024;
      spawnSpark(_v4.set(p.pos.x + rand(-0.22, 0.22), rand(0.35, 1.5), p.pos.z + rand(-0.22, 0.22)), 0x66e6ff, { life: 0.3, size0: 0.32, size1: 0.02, base: 0.5, vy: rand(0.2, 0.9) });
    }
    if (p.dashTime <= 0) p.dashTime = 0;
  } else {
    let speed = 4.5;
    if (p.crouched) speed = 2.45; else if (p.sprinting) speed = 6.9; else if (input.aiming) speed = 2.7;
    if (p.reloading > 0) speed *= 0.86;
    const tvx = wx * wl * speed, tvz = wz * wl * speed;
    const accel = wl > 0.05 ? 13 : 16;
    p.vel.x = damp(p.vel.x, tvx, accel, dt);
    p.vel.z = damp(p.vel.z, tvz, accel, dt);
    if (Math.hypot(p.vel.x, p.vel.z) < 0.03) { p.vel.x = 0; p.vel.z = 0; }
    moveCircle(p.pos, p.vel.x, p.vel.z, dt, 0.42, world.colliders, PLAYER_BOUNDS);
    p.speed = Math.hypot(p.vel.x, p.vel.z);
  }
  p.moving = p.speed > 0.6;
  p.bobT += p.speed * dt * 1.7;

  if (p.moving && p.speed > 1) {
    p.stepT += p.speed * dt;
    const th = p.sprinting ? 2.5 : 2.0;
    if (p.stepT > th) { p.stepT = 0; audio.step(); }
  }

  // body facing: aim direction while aiming / just fired; movement direction while running
  let targetRigYaw = p.yaw;
  if (wl > 0.12 && !input.aiming && p.reloading <= 0 && p.switching <= 0 && (G.time - p.lastShotTime > 0.8)) {
    targetRigYaw = Math.atan2(-wx, -wz);
  }
  p.rigYaw = dampAngle(p.rigYaw, targetRigYaw, 13, dt);
}

function updatePlayerWeapon(dt) {
  const p = player;
  if (!p.alive) return;
  // weapon switch
  if (p.switching > 0) {
    p.switching -= dt;
    if (!p.switchDone && p.switching <= 0.17) {
      p.weapon = p.pendingWeapon; p.switchDone = true;
      setRigWeapon(p.rig, p.weapon);
      updateWeaponHUD();
    }
    if (p.switching <= 0) { p.switching = 0; p.switchDone = true; }
  }
  // reload progress
  if (p.reloading > 0) {
    p.reloading -= dt;
    const prog = clamp(1 - p.reloading / p.reloadTotal, 0, 1);
    el.reloadFill.style.transform = `scaleX(${prog.toFixed(3)})`;
    setText(el.reloadTime, Math.max(0, p.reloading).toFixed(1));
    if (p.reloading <= 0) { p.reloading = 0; finishReload(); }
  }
  // auto reload after emptying the magazine
  if (p.autoReloadT > 0) {
    p.autoReloadT -= dt;
    const ws = ammo[p.weapon];
    if (p.autoReloadT <= 0 && ws.mag <= 0 && ws.reserve > 0 && p.reloading <= 0 && p.switching <= 0) startReload();
  }
  if (p.fireTimer > 0) return;
  const w = WEAPONS[p.weapon], ws = ammo[p.weapon];
  const wantFire = w.auto ? input.firing : p.fireBuffer > 0;
  if (!wantFire) { if (!input.firing) p.fireBuffer = 0; return; }
  if (p.switching > 0 || p.reloading > 0 || p.sprinting) return;
  if (ws.mag <= 0) {
    if (ws.reserve > 0) { startReload(); return; }
    audio.dry(); p.fireTimer = 0.32; p.fireBuffer = 0; return;
  }
  p.fireBuffer = 0;
  playerShoot();
  p.fireTimer = 60 / w.rpm;
}

function updatePlayerRig(dt) {
  const p = player, rig = p.rig;
  const fall = p.alive ? 0 : easeInOut(clamp(p.deathT / 0.85, 0, 1));
  rig.group.visible = state !== 'menu';
  p.blob.visible = state !== 'menu';
  rig.group.position.set(p.pos.x, fall * 0.14, p.pos.z);
  rig.group.rotation.order = 'YXZ';
  rig.group.rotation.y = p.rigYaw;
  rig.group.rotation.x = fall * 1.3;
  const c = p.crouch, ads = aimT, sp = p.sprintBlend;
  p.phase += p.speed * dt * (p.sprinting ? 2.15 : 2.7);
  const moveBlend = clamp(p.speed / 4.5, 0, 1.35) * (1 - c * 0.55) * (1 - fall);
  const sw = Math.sin(p.phase) * 0.62 * moveBlend;
  rig.legs.left.rotation.x = sw + c * 0.92;
  rig.legs.right.rotation.x = -sw + c * 0.92;
  const bob = Math.abs(Math.sin(p.phase)) * 0.05 * moveBlend;
  rig.torso.position.y = 0.95 - c * 0.3 + bob - sp * 0.04;
  rig.torso.rotation.x = -0.16 * sp - 0.05 * ads - 0.2 * c + bob * 0.35;
  rig.torso.rotation.y = Math.sin(p.phase) * 0.05 * moveBlend * (1 - ads);
  rig.torso.rotation.z = Math.sin(p.phase) * 0.02 * moveBlend;
  let aimRot = clamp(p.pitch, -0.95, 0.95) * 0.85 - 0.24 * sp;
  let aimZ = p.gunKick;
  if (p.reloading > 0) {
    const rp = 1 - p.reloading / p.reloadTotal;
    aimRot -= Math.sin(rp * Math.PI) * 0.45; aimZ += Math.sin(rp * Math.PI) * 0.07;
  }
  if (p.switching > 0) {
    const swp = 1 - p.switching / 0.36;
    aimRot -= Math.sin(swp * Math.PI) * 0.38; aimZ += Math.sin(swp * Math.PI) * 0.1;
  }
  if (fall > 0) aimRot = 0.35;
  rig.aim.rotation.x = aimRot;
  rig.aim.rotation.y = 0;
  rig.aim.position.set(0, 0.57, aimZ);
  p.blob.position.set(p.pos.x, 0.037, p.pos.z);
  p.blob.material.opacity = 0.62;
}

/* ==========================================================================
   Camera — over-the-shoulder third-person follow with collision + ADS zoom
   ========================================================================== */
function updateCamera(dt) {
  const p = player;
  const ads = aimT;
  const deathK = p.alive ? 0 : easeInOut(clamp(p.deathT / 1.1, 0, 1));
  const bob = Math.sin(p.bobT * 2) * 0.024 * clamp(p.speed / 4.5, 0, 1.4) * (1 - ads * 0.75);
  const eyeY = lerp(1.62, 1.08, p.crouch) + bob - deathK * 1.05;
  const dist = lerp(4.15, 2.0, ads) + p.sprintBlend * 0.35 + deathK * 1.1;
  const shoulder = lerp(0.82, 0.6, ads);
  const pitch = p.pitch + deathK * 0.12;
  _f.set(-Math.sin(p.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(p.yaw) * Math.cos(pitch));
  _r.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  _pivot.set(p.pos.x, Math.max(0.25, eyeY), p.pos.z);
  _desired.copy(_pivot).addScaledVector(_r, shoulder).addScaledVector(_f, -dist);
  if (_desired.y < 0.32) _desired.y = 0.32;
  // camera collision: pull in when a wall/prop sits between the pivot and camera
  _cd.copy(_desired).sub(_pivot);
  const cl = _cd.length();
  if (cl > 0.01) {
    _cd.multiplyScalar(1 / cl);
    const hit = raycastWorld(_pivot, _cd, cl, world.colliders);
    if (hit) {
      const t = Math.max(0.45, hit.t - 0.28);
      _desired.copy(_pivot).addScaledVector(_cd, t);
    }
  }
  const k = 1 - Math.exp(-26 * dt);
  camera.position.lerp(_desired, k);
  camera.lookAt(_v4.copy(camera.position).add(_f));

  const targetFov = lerp(60, 36, ads) + p.sprintBlend * 4.5 + clamp(p.dashTime / DASH_TIME, 0, 1) * 6;
  camera.fov = damp(camera.fov, targetFov, 11, dt);
  camera.updateProjectionMatrix();
  if (deathK > 0) camera.rotateZ(deathK * 0.42);
  if (G.shake > 0.002) {
    camera.position.x += rand(-1, 1) * G.shake * 0.13;
    camera.position.y += rand(-1, 1) * G.shake * 0.1;
    camera.position.z += rand(-1, 1) * G.shake * 0.13;
    camera.rotateZ(rand(-1, 1) * G.shake * 0.022);
  }
  camera.getWorldDirection(camFwd);
}

function updateMenuCamera(dt) {
  G.menuT += dt;
  const t = G.menuT;
  const px = 12.6 + Math.sin(t * 0.11) * 2.4;
  const py = 6.1 + Math.sin(t * 0.17) * 0.55;
  const pz = 27.2 - Math.sin(t * 0.13) * 1.4;
  camera.position.set(px, py, pz);
  camera.lookAt(-2.2 + Math.sin(t * 0.08) * 1.6, 2.7, 3.2 + Math.sin(t * 0.09) * 1.2);
  if (Math.abs(camera.fov - 48) > 0.05) { camera.fov = damp(camera.fov, 48, 6, dt); camera.updateProjectionMatrix(); }
  camera.getWorldDirection(camFwd);
}

/* ==========================================================================
   Enemy AI — perception, movement, bursts, rig animation
   ========================================================================== */
const _ev1 = new THREE.Vector3(), _ev2 = new THREE.Vector3(), _ev3 = new THREE.Vector3(), _ev4 = new THREE.Vector3(), _ev5 = new THREE.Vector3();

function enemyShoot(e) {
  const cfg = e.cfg, s = cfg.scale;
  const muzzle = getMuzzleWorld(e.rig, _ev1);
  const ty = player.crouched ? 0.86 : 1.22;
  const tx = player.pos.x, tz = player.pos.z;
  const dist = Math.hypot(tx - muzzle.x, tz - muzzle.z) || 0.01;
  // Accuracy roll: range, stance/cover and player mobility all matter.
  let acc = cfg.acc * ENEMY_ACC_SCALE * clamp(1.16 - dist / 42, 0.32, 1.08);
  const enraged = e.type === 'viper' && e.hp < e.maxHp * 0.5;
  if (enraged) acc *= 1.14;
  if (e.type === 'rusher' && dist < 7) acc *= 1.15;
  if (player.crouched) acc *= player.inCover ? 0.3 : 0.55;
  if (player.sprinting) acc *= 0.55;
  if (player.dashTime > 0) acc *= 0.2;
  const willHit = Math.random() < acc;
  let ax, ay, az;
  if (willHit) {
    ax = tx + rand(-0.28, 0.28); ay = ty + rand(-0.34, 0.4); az = tz + rand(-0.28, 0.28);
  } else {
    const a = rand(0, TAU), r = Math.max(1.4, dist * rand(0.16, 0.34));
    const dxn = (tx - muzzle.x) / dist, dzn = (tz - muzzle.z) / dist;
    ax = tx - dzn * Math.cos(a) * r + rand(-0.3, 0.3);
    az = tz + dxn * Math.cos(a) * r + rand(-0.3, 0.3);
    ay = ty + Math.sin(a) * r * 0.55 + rand(0.15, 1.1);
  }
  const dir = _ev3.set(ax - muzzle.x, ay - muzzle.y, az - muzzle.z).normalize();
  const maxD = 72;
  const tw = raycastWorld(muzzle, dir, maxD, world.colliders);
  let endT = tw ? tw.t : maxD;
  let hitPlayer = false;
  if (player.alive) {
    const sc = player.crouched ? 0.8 : 1;
    _ev4.set(player.pos.x, 1.66 * sc, player.pos.z);
    let tp = raySphere(muzzle, dir, _ev4, 0.27);
    _ev4.set(player.pos.x, 1.14 * sc, player.pos.z);
    tp = Math.min(tp, raySphere(muzzle, dir, _ev4, 0.44));
    _ev4.set(player.pos.x, 0.55 * sc, player.pos.z);
    tp = Math.min(tp, raySphere(muzzle, dir, _ev4, 0.36));
    if (tp < endT) { endT = tp; hitPlayer = true; }
  }
  const end = _ev5.copy(muzzle).addScaledVector(dir, endT);
  const col = e.type === 'viper' ? 0xff8a56 : e.type === 'heavy' ? 0xffa35c : 0xffa86e;
  spawnTracer(muzzle, end, col, 0.06);
  spawnSpark(_ev4.copy(muzzle).addScaledVector(dir, 0.32), 0xffc070, { life: 0.06, size0: 0.75 + s * 0.22, size1: 0.28, base: 1 });
  e.gunKick = Math.min(0.15, e.gunKick + 0.1);
  e.kick = Math.min(0.1, e.kick + 0.032);
  const dPlayer = Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z);
  audio.shot(cfg.heavy ? 'heavy' : 'enemy', false, clamp(1.05 - dPlayer / 48, 0.14, 0.85));
  if (hitPlayer) {
    const atk = cfg.dmg * rand(0.86, 1.15) * (enraged ? 1.15 : 1);
    damagePlayer(atk, e.pos);
  } else if (tw) {
    spawnBurst(end, 0xffd2a0, 2, 1.0, 2.6, 0.24, 0.1, 8);
  }
}

function updateEnemyRig(e, dt) {
  const rig = e.rig, s = e.cfg.scale;
  rig.group.position.set(e.pos.x, 0, e.pos.z);
  rig.group.rotation.y = e.yaw;
  e.phase += dt * (1.6 + e.moveAmt * 7.0) * (e.cfg.speed / 2.4 + 0.55);
  const sw = Math.sin(e.phase) * 0.6 * e.moveAmt;
  rig.legs.left.rotation.x = sw;
  rig.legs.right.rotation.x = -sw;
  const bob = Math.abs(Math.sin(e.phase)) * 0.05 * e.moveAmt;
  rig.torso.position.set(0, 0.95 + bob, e.kick * 0.24);
  rig.torso.rotation.x = -0.07 * e.moveAmt + e.kick * 0.32;
  rig.torso.rotation.y = Math.sin(e.phase) * 0.05 * e.moveAmt;
  rig.torso.rotation.z = Math.sin(e.phase * 0.5 + e.seed) * 0.025 * e.moveAmt;
  let targetPitch = -0.03;
  if (e.alerted && player.alive) {
    const dy = (player.crouched ? 0.85 : 1.22) - 1.5 * s;
    targetPitch = Math.atan2(dy, Math.max(1.4, Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z)));
  }
  e.aimPitch = damp(e.aimPitch, targetPitch, 8, dt);
  rig.aim.rotation.x = clamp(e.aimPitch, -0.7, 0.7) + 0.05;
  rig.aim.position.set(0, 0.57, e.gunKick);
  rig.head.rotation.x = clamp(e.aimPitch, -0.5, 0.5) * 0.35;
  const jitter = e.hitFlash * 0.045;
  if (jitter > 0.001) {
    rig.group.position.x += rand(-1, 1) * jitter;
    rig.group.position.z += rand(-1, 1) * jitter;
  }
  e.blob.position.set(e.pos.x, 0.036, e.pos.z);
}

function updateEnemies(dt) {
  const p = player, px = p.pos.x, pz = p.pos.z;
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!e.alive) { updateEnemyDead(e, dt); continue; }
    const cfg = e.cfg, s = cfg.scale;
    e.hitFlash = Math.max(0, e.hitFlash - dt * 5.5);
    e.kick = damp(e.kick, 0, 11, dt);
    e.gunKick = damp(e.gunKick, 0, 15, dt);
    e.barShowT = Math.max(0, e.barShowT - dt);
    const dx = px - e.pos.x, dz = pz - e.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    let los = false;
    if (p.alive && dist < 46) los = hasLOS(e.pos.x, 1.6 * s, e.pos.z, px, p.crouched ? 0.82 : 1.25, pz);

    /* ---- unaware: scan, and notice the player when facing them ---- */
    if (!e.alerted) {
      e.sees = false;
      if (los) {
        const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
        const dot = (fx * dx + fz * dz) / dist;
        if (dot > 0.12 || dist < 8) { alertEnemy(e, rand(0.3, 0.7)); alertNearby(9); }
      }
      e.phase += dt * 1.1;
      e.yaw += Math.sin(e.phase * 0.6 + e.seed) * dt * 0.18;
      updateEnemyRig(e, dt);
      continue;
    }

    const sees = los && p.alive;
    e.sees = sees;
    if (sees) { e.lastSeenX = px; e.lastSeenZ = pz; e.losLostT = 0; } else e.losLostT += dt;

    const ux = dx / dist, uz = dz / dist;
    const facing = (-Math.sin(e.yaw)) * ux + (-Math.cos(e.yaw)) * uz;

    /* ---- fire control: staggered bursts, only with line of sight ---- */
    if (e.burstLeft > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) {
        if (sees && facing > 0.35) {
          enemyShoot(e);
          e.burstLeft--;
          e.burstT = cfg.burstGap;
          if (e.burstLeft <= 0) {
            const enraged = e.type === 'viper' && e.hp < e.maxHp * 0.5;
            e.cool = rand(cfg.cool[0], cfg.cool[1]) * (enraged ? 0.68 : 1);
          }
        } else if (!sees) {
          e.burstLeft = 0; e.cool = rand(0.35, 0.7);
        } else {
          e.burstT = 0.08; // still turning toward the player
        }
      }
    } else if (e.cool > 0) {
      e.cool -= dt;
    } else if (sees && facing > 0.3) {
      e.burstLeft = cfg.burst; e.burstT = 0;
    }

    /* ---- movement intent ---- */
    let mvx = 0, mvz = 0, speed = cfg.speed;
    if (sees) {
      if (e.type === 'rusher') {
        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) { e.strafeTimer = rand(0.55, 1.2); e.strafeDir *= -1; }
        if (dist > 4.2) {
          const zig = Math.sin(G.time * 3.4 + e.seed * 2.1) * 0.7 * e.strafeDir;
          mvx = ux - uz * zig; mvz = uz + ux * zig;
        } else {
          // hold a tight circling distance — rushers never hug the player point-blank
          const back = dist < 3.0 ? -0.85 : dist < 3.6 ? 0 : 0.35;
          mvx = -uz * e.strafeDir * 0.95 + ux * back;
          mvz = ux * e.strafeDir * 0.95 + uz * back;
          speed *= 0.82;
        }
        if (dist < 2.2) { mvx *= 0.2; mvz *= 0.2; }
      } else if (dist > cfg.pref + 1.4) {
        mvx = ux; mvz = uz;
      } else if (dist < Math.max(2.4, cfg.pref - 2.6)) {
        mvx = -ux * 0.85; mvz = -uz * 0.85; speed *= 0.85;
      } else {
        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) { e.strafeTimer = rand(1.0, 2.4); e.strafeDir *= -1; }
        const drift = Math.sin(e.seed * 3 + G.time * 0.85) * 0.22;
        mvx = -uz * e.strafeDir * 0.85 + ux * drift;
        mvz = ux * e.strafeDir * 0.85 + uz * drift;
        speed *= 0.62;
      }
    } else {
      // push toward the last known position (or the gate if the player left the sector)
      const ldx = e.lastSeenX - e.pos.x, ldz = e.lastSeenZ - e.pos.z;
      const ld = Math.hypot(ldx, ldz);
      if (p.alive && ld > 1.6) { mvx = ldx / ld; mvz = ldz / ld; speed *= 0.9; }
    }

    let vx = mvx * speed, vz = mvz * speed;
    if (e.avoidT > 0) {
      e.avoidT -= dt;
      const lv = Math.hypot(vx, vz);
      if (lv > 0.2) {
        const nx = (-vz / lv) * e.avoidDir * 1.9, nz = (vx / lv) * e.avoidDir * 1.9;
        vx += nx; vz += nz;
      }
    }
    // separation from other hostiles + the player
    for (let j = 0; j < enemies.length; j++) {
      const o = enemies[j];
      if (o === e || !o.alive) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z;
      const d2 = ox * ox + oz * oz;
      if (d2 < 1.1 && d2 > 1e-4) {
        const d = Math.sqrt(d2), push = (1.05 - d) * 4.5;
        vx += (ox / d) * push; vz += (oz / d) * push;
      }
    }
    if (p.alive && dist < 1.6) { vx -= ux * (1.6 - dist) * 7; vz -= uz * (1.6 - dist) * 7; }
    const vmax = cfg.speed * 1.3, vl = Math.hypot(vx, vz);
    if (vl > vmax) { vx *= vmax / vl; vz *= vmax / vl; }
    if (vl > 0.08) {
      const collided = moveCircle(e.pos, vx, vz, dt, 0.42 * s, world.colliders, PLAYER_BOUNDS);
      if (collided) { e.avoidT = 0.5; e.avoidDir = chance(0.5) ? 1 : -1; e.strafeTimer = rand(0.6, 1.4); }
      e.moveAmt = damp(e.moveAmt, clamp(Math.hypot(vx, vz) / cfg.speed, 0, 1.25), 8, dt);
    } else {
      e.moveAmt = damp(e.moveAmt, 0, 8, dt);
    }

    /* ---- facing ---- */
    let targetYaw = e.yaw;
    if (sees) targetYaw = Math.atan2(-dx, -dz);
    else if (vl > 0.4) targetYaw = Math.atan2(-vx, -vz);
    e.yaw = dampAngle(e.yaw, targetYaw, cfg.heavy ? 5.5 : 8.5, dt);

    updateEnemyRig(e, dt);
  }
}

function updateEnemyBars() {
  for (const e of enemies) {
    if (!e.barEl) continue;
    if (!e.alive) { if (e.barEl.style.display !== 'none') e.barEl.style.display = 'none'; continue; }
    const dist = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
    const show = state === 'playing' && (e.barShowT > 0 || (e.alerted && e.sees && dist < 22));
    if (!show) { if (e.barEl.style.display !== 'none') e.barEl.style.display = 'none'; continue; }
    _v1.set(e.pos.x, 2.34 * e.cfg.scale + (e.cfg.heavy ? 0.28 : 0), e.pos.z).project(camera);
    if (_v1.z > 1 || _v1.z < -1 || Math.abs(_v1.x) > 1.15 || Math.abs(_v1.y) > 1.15) {
      if (e.barEl.style.display !== 'none') e.barEl.style.display = 'none';
      continue;
    }
    const x = (_v1.x * 0.5 + 0.5) * viewW, y = (-_v1.y * 0.5 + 0.5) * viewH;
    e.barEl.style.display = 'block';
    e.barEl.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    const f = clamp(e.hp / e.maxHp, 0, 1).toFixed(3);
    if (e._barF !== f) { e._barF = f; e.barFill.style.transform = `scaleX(${f})`; }
  }
}

/* ==========================================================================
   Pickups — bob, spin, expire, collect
   ========================================================================== */
function updatePickups(dt) {
  const p = player;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const pk = pickups[i];
    pk.t += dt;
    const expiring = pk.life < 9998;
    if (expiring) {
      pk.life -= dt;
      if (pk.life <= 0) { removePickupAt(i); continue; }
    }
    pk.group.position.y = pk.baseY + Math.sin(pk.t * 2.2) * 0.12;
    pk.group.rotation.y += dt * 1.3;
    const halo = pk.group.children[pk.group.children.length - 1];
    if (halo && halo.material) halo.material.opacity = 0.4 + Math.sin(pk.t * 3.1) * 0.16;
    if (expiring && pk.life < 6) pk.group.visible = Math.floor(pk.life * 4) % 2 === 0;
    if (!p.alive) continue;
    if (Math.hypot(p.pos.x - pk.x, p.pos.z - pk.z) > 1.45) continue;
    let taken = false, msg = '', val = '', tone = 'amber';
    if (pk.kind === 'health') {
      if (p.hp < p.maxHp - 0.5) {
        const before = p.hp; p.hp = Math.min(p.maxHp, p.hp + 35);
        taken = true; msg = 'HEALTH RESTORED'; val = `+${Math.round(p.hp - before)} HP`; tone = 'green';
      }
    } else if (pk.kind === 'armor') {
      if (p.armor < p.maxArmor - 0.5) {
        const before = p.armor; p.armor = Math.min(p.maxArmor, p.armor + 25);
        taken = true; msg = 'ARMOR PLATED'; val = `+${Math.round(p.armor - before)} ARMOR`; tone = 'cyan';
      }
    } else {
      const rw = ammo.rifle, pw = ammo.pistol;
      if (rw.reserve < WEAPONS.rifle.reserveMax || pw.reserve < WEAPONS.pistol.reserveMax) {
        rw.reserve = Math.min(WEAPONS.rifle.reserveMax, rw.reserve + 60);
        pw.reserve = Math.min(WEAPONS.pistol.reserveMax, pw.reserve + 24);
        taken = true; msg = 'AMMO RESUPPLIED'; val = '+60 / +24'; tone = 'amber';
        updateAmmoHUD();
      }
    }
    if (!taken) continue;
    const col = PICKUP_KINDS[pk.kind].color;
    spawnFloater(_v1.set(pk.x, 1.8, pk.z), val, 'pickup', 1.0);
    spawnBurst(_v1.set(pk.x, 0.9, pk.z), col, 6, 1.2, 3.2, 0.35, 0.12, 3);
    audio.pickup(pk.kind);
    toast(msg, val, tone);
    removePickupAt(i);
  }
}

/* ==========================================================================
   Sectors — gates, zone tracking, mission end
   ========================================================================== */
function zoneAtZ(z) { return z > 10.5 ? 0 : z > -12.5 ? 1 : 2; }

function updateGates(dt) {
  for (const g of world.gates) {
    if (g.opening && g.progress < 1) g.setProgress(Math.min(1, g.progress + dt * 0.55));
  }
}

function updateZoneTracking() {
  const z = zoneAtZ(player.pos.z);
  if (z === G.zoneIndex) return;
  G.zoneIndex = z;
  refreshObjective();
  updateHVT();
  if (!G.zoneVisited[z]) {
    G.zoneVisited[z] = true;
    const b = ZONE_BANNERS[z];
    banner(b[0], b[1], b[2], b[3]);
    alertZone(z, 0.5, 1.4);
    audio.alarm();
    audio.radio();
  }
}

function checkZoneClear() {
  for (let z = 0; z < 3; z++) {
    if (G.zoneCleared[z] || zoneAlive[z] > 0) continue;
    G.zoneCleared[z] = true;
    refreshObjective();
    updateHVT();
    if (z < 2) {
      G.score += 250;
      const gate = world.gates[z];
      if (gate) gate.opening = true;
      audio.gate();
      audio.radio();
      toast(`SECTOR ${ZONES[z].key} CLEAR`, '+250 · GATE UNLOCKED', 'green');
    } else {
      G.score += 400;
      G.endTimer = 2.8;
      G.endVictory = true;
      clearInputs();
      audio.victory();
      toast('HVT ELIMINATED', 'MISSION COMPLETE', 'gold');
    }
  }
}

/* ==========================================================================
   FX pool updates
   ========================================================================== */
function updateFX(dt) {
  for (const t of tracers) {
    if (t.life <= 0) continue;
    t.life -= dt;
    if (t.life <= 0) t.line.visible = false;
    else t.line.material.opacity = 0.92 * (t.life / t.max);
  }
  for (const s of sparks) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.sp.visible = false; continue; }
    const k = 1 - s.life / s.max;
    s.vel.y -= s.grav * dt;
    if (s.drag > 0) { const f = Math.exp(-s.drag * dt); s.vel.x *= f; s.vel.y *= f; s.vel.z *= f; }
    s.sp.position.addScaledVector(s.vel, dt);
    if (s.sp.position.y < 0.03 && s.grav > 0) { s.sp.position.y = 0.03; s.vel.y *= -0.35; s.vel.x *= 0.6; s.vel.z *= 0.6; }
    s.sp.scale.setScalar(lerp(s.size0, s.size1, k));
    s.sp.material.opacity = s.base * (1 - k) * (1 - k);
  }
  for (const r of rings) {
    if (r.life <= 0) continue;
    r.life -= dt;
    if (r.life <= 0) { r.m.visible = false; continue; }
    const k = 1 - r.life / r.max;
    r.m.scale.setScalar(lerp(r.r0, r.r1, easeOutCubic(k)));
    r.m.material.opacity = 0.85 * (1 - k) * (1 - k);
  }
  for (const b of boomLights) {
    if (b.life <= 0) continue;
    b.life -= dt;
    if (b.life <= 0) { b.l.intensity = 0; b.l.visible = false; continue; }
    const k = b.life / b.max;
    b.l.intensity = b.peak * k * k;
  }
  for (const s of scorches) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.m.visible = false; continue; }
    if (s.life < 3) s.m.material.opacity = 0.62 * (s.life / 3);
  }
}

function updateFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    if (f.life <= 0) { f.el.remove(); floaters.splice(i, 1); continue; }
    const k = 1 - f.life / f.max;
    const e = easeOutCubic(k);
    _v1.copy(f.pos);
    _v1.x += f.drift * e;
    _v1.y += f.rise * e;
    _v1.project(camera);
    if (_v1.z > 1 || _v1.z < -1) { f.el.style.opacity = '0'; continue; }
    const x = (_v1.x * 0.5 + 0.5) * viewW, y = (-_v1.y * 0.5 + 0.5) * viewH;
    const op = clamp(k / 0.08, 0, 1) * clamp(f.life / (f.max * 0.35), 0, 1);
    f.el.style.opacity = op.toFixed(2);
    f.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${lerp(1.18, 0.94, e).toFixed(2)})`;
  }
}

/* ==========================================================================
   HUD canvases — tactical minimap + compass
   ========================================================================== */
const COMPASS_CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function drawMinimap() {
  const c = mmCtx, W = 320, H = 320, cx = 160, cy = 166, s = 3.55;
  c.clearRect(0, 0, W, H);
  c.save();
  c.beginPath(); c.arc(cx, 160, 158, 0, TAU); c.clip();
  const bg = c.createRadialGradient(cx, cy, 20, cx, cy, 170);
  bg.addColorStop(0, '#0b1c27');
  bg.addColorStop(1, '#050d14');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  // grid
  c.strokeStyle = 'rgba(96,150,176,0.10)'; c.lineWidth = 1;
  for (let gx = -20; gx <= 20; gx += 10) { const x = cx + gx * s; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
  for (let gz = -30; gz <= 30; gz += 10) { const y = cy + gz * s; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  // sectors
  for (let z = 0; z < 3; z++) {
    const b = ZONE_BOUNDS[z];
    c.fillStyle = G.zoneCleared[z] ? 'rgba(98,242,162,0.06)' : (z === G.zoneIndex ? 'rgba(255,138,31,0.09)' : 'rgba(88,150,180,0.04)');
    c.fillRect(cx + b.minX * s, cy + b.minZ * s, (b.maxX - b.minX) * s, (b.maxZ - b.minZ) * s);
    c.fillStyle = G.zoneCleared[z] ? 'rgba(110,240,170,0.55)' : 'rgba(170,212,230,0.5)';
    c.font = '700 13px Rajdhani, sans-serif'; c.textAlign = 'center';
    c.fillText(`SECTOR ${ZONES[z].key}`, cx, cy + (b.minZ + 2.6) * s);
  }
  // structures & gates
  for (let i = 0; i < world.colliders.length; i++) {
    const col = world.colliders[i];
    if (col.off) continue;
    const x = cx + (col.x - col.hx) * s, y = cy + (col.z - col.hz) * s;
    const w = Math.max(1.2, col.hx * 2 * s), h = Math.max(1.2, col.hz * 2 * s);
    let fill = 'rgba(52,80,98,0.72)';
    if (col.gate !== undefined) {
      const open = world.gates[col.gate] && world.gates[col.gate].progress > 0.45;
      fill = open ? 'rgba(70,220,150,0.85)' : 'rgba(255,90,72,0.9)';
    } else if (col.tag === 'wall' || col.tag === 'gatewall') fill = 'rgba(30,52,66,0.92)';
    else if (col.low) fill = 'rgba(76,114,134,0.72)';
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  }
  const px = cx + player.pos.x * s, py = cy + player.pos.z * s;
  // radar ring + view cone
  c.fillStyle = 'rgba(88,230,255,0.055)';
  c.beginPath(); c.arc(px, py, 15 * s, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(88,230,255,0.28)'; c.lineWidth = 1.2; c.stroke();
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
  const ang = Math.atan2(fz, fx);
  c.fillStyle = 'rgba(120,220,255,0.12)';
  c.beginPath(); c.moveTo(px, py); c.arc(px, py, 31, ang - 0.5, ang + 0.5); c.closePath(); c.fill();
  // pickups
  for (const pk of pickups) {
    c.fillStyle = pk.kind === 'health' ? '#58ffa8' : pk.kind === 'armor' ? '#5fe3ff' : '#ffb347';
    c.fillRect(cx + pk.x * s - 1.5, cy + pk.z * s - 1.5, 3, 3);
  }
  // hostiles
  for (const e of enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
    if (!e.alerted && d > 16) continue;
    const ex = cx + e.pos.x * s, ey = cy + e.pos.z * s;
    if (e.type === 'viper') {
      const pulse = 1 + Math.sin(G.time * 6) * 0.22;
      c.strokeStyle = 'rgba(255,210,74,0.55)'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(ex, ey, 9 * pulse, 0, TAU); c.stroke();
      c.fillStyle = '#ffd24a';
      c.beginPath(); c.arc(ex, ey, 5 * pulse, 0, TAU); c.fill();
    } else {
      c.fillStyle = e.alerted ? '#ff5646' : 'rgba(255,110,96,0.55)';
      c.beginPath(); c.arc(ex, ey, e.cfg.heavy ? 4 : 3, 0, TAU); c.fill();
      if (e.alerted) {
        c.strokeStyle = 'rgba(255,86,70,0.45)'; c.lineWidth = 1;
        c.beginPath(); c.arc(ex, ey, 6.5, 0, TAU); c.stroke();
      }
    }
  }
  // player arrow
  c.fillStyle = '#ffffff';
  c.strokeStyle = 'rgba(88,230,255,0.95)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(px + fx * 9, py + fz * 9);
  c.lineTo(px - fx * 5 + rx * 5.2, py - fz * 5 + rz * 5.2);
  c.lineTo(px - fx * 2, py - fz * 2);
  c.lineTo(px - fx * 5 - rx * 5.2, py - fz * 5 - rz * 5.2);
  c.closePath(); c.fill(); c.stroke();
  // edge vignette
  const vg = c.createRadialGradient(cx, 160, 120, cx, 160, 162);
  vg.addColorStop(0, 'rgba(3,8,13,0)');
  vg.addColorStop(1, 'rgba(3,8,13,0.62)');
  c.fillStyle = vg; c.fillRect(0, 0, W, H);
  c.restore();
  setText(el.minimapZone, `GRID 7G · ${ZONES[G.zoneIndex].key}`);
}

function drawCompass() {
  const c = compCtx, W = 560, H = 54, cx = W / 2;
  c.clearRect(0, 0, W, H);
  const heading = -player.yaw; // 0 = north (-Z), clockwise positive
  const halfSpan = 1.05;
  const grad = c.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, 'rgba(8,18,26,0)');
  grad.addColorStop(0.14, 'rgba(8,18,26,0.62)');
  grad.addColorStop(0.86, 'rgba(8,18,26,0.62)');
  grad.addColorStop(1, 'rgba(8,18,26,0)');
  c.fillStyle = grad; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(132,196,220,0.22)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(40, H - 7); c.lineTo(W - 40, H - 7); c.stroke();
  const hdDeg = heading * 180 / Math.PI;
  const startDeg = Math.ceil((hdDeg - 64) / 5) * 5;
  const endDeg = hdDeg + 64;
  for (let deg = startDeg; deg <= endDeg; deg += 5) {
    const rel = deg * Math.PI / 180 - heading;
    const x = cx + (rel / halfSpan) * (W / 2);
    if (x < 30 || x > W - 30) continue;
    const fade = clamp(1 - Math.pow(Math.abs(x - cx) / (W / 2 - 14), 2), 0, 1);
    const idx = ((deg % 360) + 360) % 360;
    const major = deg % 15 === 0;
    const card = idx % 45 === 0 ? COMPASS_CARDINALS[idx / 45] : null;
    c.globalAlpha = fade;
    if (card) {
      c.fillStyle = idx === 0 ? '#ffb347' : '#e2f4fc';
      c.font = '700 17px Rajdhani, sans-serif'; c.textAlign = 'center';
      c.fillText(card, x, 25);
    } else if (major) {
      c.fillStyle = 'rgba(214,236,246,0.78)';
      c.font = '400 11px "Share Tech Mono", monospace'; c.textAlign = 'center';
      c.fillText(String(idx), x, 22);
    }
    c.strokeStyle = major ? 'rgba(222,242,252,0.68)' : 'rgba(160,195,212,0.36)';
    c.lineWidth = major ? 2 : 1;
    c.beginPath(); c.moveTo(x, H - 7); c.lineTo(x, H - 7 - (major ? 9 : 5)); c.stroke();
  }
  c.globalAlpha = 1;
  // objective / waypoint marker
  let tx = null, tz = 0, waypoint = false;
  if (!G.zoneCleared[G.zoneIndex]) {
    let best = null, bd = Infinity;
    for (const e of enemies) {
      if (!e.alive || e.zone !== G.zoneIndex) continue;
      const d = (e.pos.x - player.pos.x) ** 2 + (e.pos.z - player.pos.z) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    if (best) { tx = best.pos.x; tz = best.pos.z; }
    else { tx = ZONES[G.zoneIndex].x; tz = ZONES[G.zoneIndex].z; waypoint = true; }
  } else if (G.zoneIndex < 2) {
    tx = ZONES[G.zoneIndex + 1].x; tz = ZONES[G.zoneIndex + 1].z; waypoint = true;
  }
  if (tx !== null) {
    const dx = tx - player.pos.x, dz = tz - player.pos.z;
    const bearing = Math.atan2(dx, -dz);
    let rel = bearing - heading;
    while (rel > Math.PI) rel -= TAU;
    while (rel < -Math.PI) rel += TAU;
    const dist = Math.hypot(dx, dz);
    const clamped = clamp(rel, -halfSpan, halfSpan);
    const x = cx + (clamped / halfSpan) * (W / 2 - 24);
    const edge = Math.abs(rel) > halfSpan;
    c.fillStyle = waypoint ? '#62f2a2' : '#ffb347';
    c.beginPath();
    c.moveTo(x, 31); c.lineTo(x + 5.5, 37); c.lineTo(x, 43); c.lineTo(x - 5.5, 37); c.closePath();
    c.fill();
    if (!edge) {
      c.font = '400 10px "Share Tech Mono", monospace'; c.textAlign = 'center';
      c.fillStyle = waypoint ? 'rgba(140,255,190,0.92)' : 'rgba(255,214,150,0.92)';
      c.fillText(`${Math.round(dist)}M`, x, 52);
    }
  }
}

/* ==========================================================================
   Input — keyboard, mouse + pointer lock, touch joystick / buttons / look
   ========================================================================== */
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
let pointerLocked = false;
let lockFailT = -9999;

function requestLock() {
  const cv = renderer.domElement;
  if (usingTouch || !cv.requestPointerLock) return;
  if (pointerLocked) return;
  if (performance.now() - lockFailT < 1200) return;
  try {
    const r = cv.requestPointerLock();
    if (r && typeof r.catch === 'function') r.catch(() => { lockFailT = performance.now(); });
  } catch (err) { lockFailT = performance.now(); }
}
function releaseLock() {
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (err) { /* ignore */ } }
}

function applyLook(dx, dy, sens) {
  if (state !== 'playing' || !player.alive) return;
  const s = sens * (1 - aimT * 0.35);
  player.yaw -= dx * s;
  player.pitch = clamp(player.pitch - dy * s, -1.05, 1.02);
}

const joy = { id: null };
function joyMove(e) {
  const r = el.joystick.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const max = r.width * 0.34;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const l = Math.hypot(dx, dy);
  if (l > max) { dx *= max / l; dy *= max / l; }
  input.joyX = dx / max;
  input.joyY = -dy / max;
  if (el.joyKnob) el.joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
}
function joyEnd(e) {
  if (e.pointerId !== joy.id) return;
  joy.id = null; input.joyX = 0; input.joyY = 0;
  if (el.joyKnob) el.joyKnob.style.transform = '';
}
function bindHold(btn, onDown, onUp) {
  if (!btn) return;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (state !== 'playing') return;
    usingTouch = true;
    btn.classList.add('active');
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (onDown) onDown();
  });
  const up = () => { btn.classList.remove('active'); if (onUp) onUp(); };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
}

let lookId = null, lookX = 0, lookY = 0;

function bindInputs() {
  /* ---------- buttons ---------- */
  el.btnStart.addEventListener('click', (e) => { e.currentTarget.blur(); startMission(); });
  el.btnPauseHud.addEventListener('click', (e) => { e.currentTarget.blur(); pauseGame(); });
  el.btnResume.addEventListener('click', (e) => { e.currentTarget.blur(); resumeGame(); });
  el.btnRestartPause.addEventListener('click', (e) => { e.currentTarget.blur(); el.pause.classList.add('hidden'); startMission(); });
  el.btnAbort.addEventListener('click', (e) => { e.currentTarget.blur(); abortToMenu(); });
  el.btnRedeploy.addEventListener('click', (e) => { e.currentTarget.blur(); startMission(); });
  el.btnMenuResult.addEventListener('click', (e) => { e.currentTarget.blur(); abortToMenu(); });

  /* ---------- keyboard ---------- */
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (state === 'playing') pauseGame();
      else if (state === 'paused') resumeGame();
      return;
    }
    if (e.code === 'KeyP') {
      if (state === 'playing') { pauseGame(); return; }
      if (state === 'paused') { resumeGame(); return; }
    }
    if (state === 'menu') {
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); startMission(); }
      return;
    }
    if (state !== 'playing') return;
    if (GAME_KEYS.has(e.code)) {
      keys.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyR': startReload(); break;
      case 'KeyG': throwGrenade(); break;
      case 'Space': e.preventDefault(); tryDash(); break;
      case 'KeyC': case 'ControlLeft': toggleCrouch(); break;
      case 'Digit1': switchWeapon('rifle'); break;
      case 'Digit2': switchWeapon('pistol'); break;
      case 'KeyQ': switchWeapon(player.weapon === 'rifle' ? 'pistol' : 'rifle'); break;
      case 'KeyM': toast(audio.toggleMute() ? 'AUDIO MUTED' : 'AUDIO ON', '', 'cyan'); break;
    }
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') player.sprinting = false; });
  window.addEventListener('blur', () => { clearInputs(); joy.id = null; lookId = null; });

  /* ---------- mouse ---------- */
  const cv = renderer.domElement;
  cv.addEventListener('mousedown', (e) => {
    if (state !== 'playing') return;
    usingTouch = false;
    if (e.button === 0) {
      if (!pointerLocked) requestLock();
      input.firing = true;
      player.fireBuffer = 0.2;
      el.aimHint.classList.add('gone');
    } else if (e.button === 2) {
      if (!pointerLocked) requestLock();
      input.aiming = true;
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.firing = false;
    else if (e.button === 2) input.aiming = false;
  });
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mousemove', (e) => {
    if (state !== 'playing' || usingTouch || !player.alive) return;
    // pointer-locked: use raw deltas. Unlocked fallback: still allow aim by moving the cursor.
    const mx = clamp(e.movementX || 0, -70, 70), my = clamp(e.movementY || 0, -70, 70);
    if (mx !== 0 || my !== 0) applyLook(mx, my, pointerLocked ? 0.0022 : 0.0026);
  });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === cv;
    const was = pointerLocked;
    pointerLocked = locked;
    if (was && !locked && state === 'playing') pauseGame();
  });
  document.addEventListener('pointerlockerror', () => { lockFailT = performance.now(); });

  /* ---------- touch: joystick / buttons / drag-look ---------- */
  el.joystick.addEventListener('pointerdown', (e) => {
    if (state !== 'playing') return;
    e.preventDefault(); e.stopPropagation();
    usingTouch = true; joy.id = e.pointerId;
    try { el.joystick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    joyMove(e);
  });
  el.joystick.addEventListener('pointermove', (e) => { if (e.pointerId !== joy.id) return; e.preventDefault(); joyMove(e); });
  el.joystick.addEventListener('pointerup', joyEnd);
  el.joystick.addEventListener('pointercancel', joyEnd);

  bindHold(el.tFire, () => { input.firing = true; player.fireBuffer = 0.2; el.aimHint.classList.add('gone'); }, () => { input.firing = false; });
  bindHold(el.tAim, () => { input.aiming = true; }, () => { input.aiming = false; });
  bindHold(el.tReload, () => startReload());
  bindHold(el.tFrag, () => throwGrenade());
  bindHold(el.tDash, () => tryDash());
  bindHold(el.tSwap, () => switchWeapon(player.weapon === 'rifle' ? 'pistol' : 'rifle'));

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    usingTouch = true;
    if (state !== 'playing') return;
    if (e.target && e.target.closest && e.target.closest('.tbtn, #joystick, #btn-pause-hud, button')) return;
    lookId = e.pointerId; lookX = e.clientX; lookY = e.clientY;
  }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || e.pointerId !== lookId) return;
    if (state !== 'playing' || !player.alive) return;
    const dx = e.clientX - lookX, dy = e.clientY - lookY;
    lookX = e.clientX; lookY = e.clientY;
    applyLook(dx, dy, 0.0048);
    el.lookHint.classList.add('gone');
  }, { passive: true });
  const lookEnd = (e) => { if (e.pointerId === lookId) lookId = null; };
  window.addEventListener('pointerup', lookEnd, { passive: true });
  window.addEventListener('pointercancel', lookEnd, { passive: true });

  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pauseGame(); });
}

function onResize() {
  viewW = window.innerWidth; viewH = window.innerHeight;
  camera.aspect = viewW / Math.max(1, viewH);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(viewW, viewH);
}

/* ==========================================================================
   Mission lifecycle — reset, start, pause, abort, results
   ========================================================================== */
function resetPlayer() {
  const p = player;
  p.pos.set(0, 0, 27.5); p.vel.set(0, 0, 0); p.yaw = 0; p.pitch = -0.03; p.rigYaw = 0;
  p.hp = p.maxHp; p.armor = 60; p.armorDelay = 0; p.alive = true; p.deathT = 0;
  p.crouched = false; p.crouch = 0; p.sprinting = false; p.sprintBlend = 0; p.moving = false; p.speed = 0; p.inCover = false;
  p.aiming = false; p.weapon = 'rifle'; p.pendingWeapon = null; p.switching = 0; p.switchDone = true;
  p.fireTimer = 0; p.fireBuffer = 0; p.autoReloadT = 0; p.reloading = 0; p.reloadTotal = 1;
  p.bloom = 0; p.gunKick = 0; p.grenadeCd = 0; p.dashCd = 0; p.dashTime = 0; p.dashTrailT = 0;
  p.phase = 0; p.bobT = 0; p.stepT = 0; p.lastShotTime = -10; p.deathRoll = 0;
  aimT = 0;
  input.firing = false; input.aiming = false; input.joyX = 0; input.joyY = 0;
  ammo.rifle.mag = WEAPONS.rifle.mag; ammo.rifle.reserve = WEAPONS.rifle.reserve;
  ammo.pistol.mag = WEAPONS.pistol.mag; ammo.pistol.reserve = WEAPONS.pistol.reserve;
  setRigWeapon(p.rig, 'rifle');
  p.rig.group.position.set(p.pos.x, 0, p.pos.z);
  p.rig.group.rotation.set(0, 0, 0);
  p.rig.group.visible = false;
  p.blob.visible = false;
}

function resetGame() {
  keys.clear();
  resetPlayer();
  clearCombat();
  Object.assign(G, {
    time: 0, score: 0, kills: 0, headshots: 0, shots: 0, hits: 0, damageTaken: 0,
    zoneIndex: 0, zoneCleared: [false, false, false], zoneVisited: [true, false, false],
    damageFlash: 0, dmgArcT: 0, dmgArcDeg: 0, shake: 0, endTimer: 0, endVictory: false,
  });
  for (const g of world.gates) { g.opening = false; g.setProgress(0); }
  spawnAllEnemies();
  resetPickups();
  uiState.fragReady = true; uiState.dashReady = true; uiState.fragFlashT = 0; uiState.dashFlashT = 0;
  el.aimHint.classList.remove('gone');
  el.lookHint.classList.remove('gone');
  el.banner.classList.remove('show');
  refreshObjective();
  updateWeaponHUD();
  updateHUD();
}

function startMission() {
  audio.resume();
  audio.uiBig();
  resetGame();
  state = 'playing';
  lastT = performance.now();
  el.menu.classList.add('hidden');
  el.pause.classList.add('hidden');
  el.result.classList.add('hidden');
  el.hud.classList.remove('hidden');
  el.hud.setAttribute('aria-hidden', 'false');
  updateCamera(10);
  updateHUD();
  drawMinimap();
  drawCompass();
  const b = ZONE_BANNERS[0];
  banner(b[0], b[1], b[2], b[3]);
  alertZone(0, 1.15, 2.1);
  requestLock();
  setTimeout(() => { if (state === 'playing' && G.time < 1.5) toast('WRAITH-01', 'GO LOUD', 'cyan'); }, 450);
  setTimeout(() => { if (state === 'playing') audio.radio(); }, 1500);
}

function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  clearInputs();
  releaseLock();
  el.pause.classList.remove('hidden');
  audio.ui();
}

function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  lastT = performance.now();
  el.pause.classList.add('hidden');
  audio.ui();
  requestLock();
}

function abortToMenu() {
  state = 'menu';
  clearInputs();
  releaseLock();
  el.pause.classList.add('hidden');
  el.result.classList.add('hidden');
  el.hud.classList.add('hidden');
  el.hud.setAttribute('aria-hidden', 'true');
  resetGame();
  el.menu.classList.remove('hidden');
  G.menuT = 0;
  audio.ui();
}

function finishMission(victory) {
  if (state !== 'playing') return;
  state = 'result';
  clearInputs();
  releaseLock();
  const acc = G.shots > 0 ? G.hits / G.shots : 0;
  if (victory) G.score += 300 + Math.max(0, Math.round((360 - G.time) * 4));
  let rank = 'F', rating = 'KIA — MISSION FAILED';
  if (victory) {
    const pts = G.score + Math.round(acc * 900);
    if (pts >= 5300) { rank = 'S'; rating = 'EXEMPLARY'; }
    else if (pts >= 4900) { rank = 'A'; rating = 'OUTSTANDING'; }
    else if (pts >= 4500) { rank = 'B'; rating = 'RELIABLE'; }
    else if (pts >= 4100) { rank = 'C'; rating = 'ADEQUATE'; }
    else { rank = 'D'; rating = 'SHAKY'; }
  }
  el.resultCard.classList.toggle('defeat', !victory);
  el.resultRank.classList.toggle('defeat', !victory);
  setText(el.resultKicker, victory ? 'AFTER-ACTION REPORT // 7G' : 'SIGNAL LOST // 7G');
  setText(el.resultTitle, victory ? 'MISSION ACCOMPLISHED' : 'OPERATIVE DOWN');
  setText(el.resultSub, victory
    ? 'Warlord Viper is down. Blacksite Echo is silent.'
    : `Warlord Viper remains at large. ${G.kills} of 15 hostiles were neutralized before you fell.`);
  setText(el.resultRank, rank);
  setText(el.resultRating, rating);
  setText(el.resultScore, fmtScore(G.score));
  setText(el.statTime, fmtTime(G.time));
  setText(el.statKills, `${G.kills} / 15`);
  setText(el.statAcc, `${Math.round(acc * 100)}%`);
  setText(el.statHead, String(G.headshots));
  setText(el.statShots, String(G.shots));
  setText(el.statDmg, String(Math.round(G.damageTaken)));
  el.result.classList.remove('hidden');
  el.hud.classList.add('hidden');
  el.hud.setAttribute('aria-hidden', 'true');
  el.resultCard.style.animation = 'none';
  void el.resultCard.offsetWidth;
  el.resultCard.style.animation = '';
  audio.uiBig();
}

/* ==========================================================================
   Main loop
   ========================================================================== */
let lastT = performance.now();
let worldT = 0;
let bootFrames = 0;
const bootAt = performance.now();
let loadingDismissed = false;

function updateAmbient(dt) {
  worldT += dt;
  for (const s of world.searchlights) {
    const dir = s.speed < 0 ? -1 : 1;
    s.mesh.rotation.z = Math.PI + s.tilt + Math.sin(worldT * Math.abs(s.speed) * 3.2 + (dir < 0 ? 2.1 : 0)) * 0.3;
  }
}

function updateGame(dt) {
  G.time += dt;
  updateAmbient(dt);
  updatePlayerTimers(dt);
  if (player.alive) updatePlayerWeapon(dt);
  updatePlayerMovement(dt);
  updatePlayerRig(dt);
  updateEnemies(dt);
  updateGrenades(dt);
  updatePickups(dt);
  updateGates(dt);
  updateZoneTracking();
  updateFX(dt);
  updateCamera(dt);
  camera.updateMatrixWorld();
  updateFloaters(dt);
  updateEnemyBars();
  drawMinimap();
  drawCompass();
  updateHUD();
  if (G.endTimer > 0) {
    G.endTimer -= dt;
    if (G.endTimer <= 0) { G.endTimer = 0; finishMission(G.endVictory); }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - lastT) / 1000, 0.0001, 0.05);
  lastT = now;
  if (state === 'playing') {
    updateGame(dt);
  } else if (state === 'menu' || state === 'result') {
    updateMenuCamera(dt);
    updateAmbient(dt);
    updateFX(dt);
  }
  renderer.render(scene, camera);
  if (!loadingDismissed) {
    bootFrames++;
    if (bootFrames >= 3 && now - bootAt > 450) {
      loadingDismissed = true;
      el.loading.classList.add('done');
    }
  }
}

function init() {
  bindInputs();
  resetGame();
  state = 'menu';
  G.menuT = 0;
  el.hud.classList.add('hidden');
  el.hud.setAttribute('aria-hidden', 'true');
  el.menu.classList.remove('hidden');
  lastT = performance.now();
  requestAnimationFrame(frame);
}

/* Small, non-intrusive debug/test hook (used for automated browser verification). */
window.__NIGHTFALL__ = {
  get state() { return state; },
  get snapshot() {
    return {
      state, time: G.time, zoneIndex: G.zoneIndex, zoneCleared: [...G.zoneCleared], zoneAlive: [...zoneAlive],
      kills: G.kills, score: G.score, hp: player.hp, armor: player.armor, alive: player.alive,
      pos: { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2) }, yaw: +player.yaw.toFixed(3), pitch: +player.pitch.toFixed(3),
      weapon: player.weapon, mag: ammo[player.weapon].mag, reserve: ammo[player.weapon].reserve,
      enemiesAlive: enemies.filter((e) => e.alive).length,
      alerted: enemies.filter((e) => e.alive && e.alerted).length,
      shots: G.shots, hits: G.hits, pointerLocked, usingTouch,
      gates: world.gates.map((g) => ({ progress: +g.progress.toFixed(2), open: g.open })),
      viperHp: viper ? viper.hp : null, endTimer: +G.endTimer.toFixed(2), endVictory: G.endVictory,
      floaters: floaters.length, pickups: pickups.length,
    };
  },
  start: startMission, pause: pauseGame, resume: resumeGame, abort: abortToMenu,
  teleport(x, z) { player.pos.set(x, 0, z); player.vel.set(0, 0, 0); },
  look(yaw, pitch) { player.yaw = yaw; if (pitch !== undefined) player.pitch = pitch; player.rigYaw = yaw; },
  hurt(n = 20) { damagePlayer(n, null, true); },
  killZone(z) {
    for (const e of enemies) if (e.alive && e.zone === z) { e.hp = 0; killEnemy(e, false); }
    refreshObjective();
  },
  enemiesInfo() {
    return enemies.map((e) => ({
      id: e.id, type: e.type, zone: e.zone, x: +e.pos.x.toFixed(2), z: +e.pos.z.toFixed(2),
      hp: +e.hp.toFixed(1), alive: e.alive, alerted: e.alerted, sees: !!e.sees, burst: e.burstLeft, cool: +e.cool.toFixed(2),
    }));
  },
  fire(on) { input.firing = !!on; if (on) player.fireBuffer = 0.2; },
  aim(on) { input.aiming = !!on; },
  key(code, down = true) { if (down) keys.add(code); else keys.delete(code); },
  action(name) {
    if (name === 'reload') startReload();
    else if (name === 'frag') throwGrenade();
    else if (name === 'dash') tryDash();
    else if (name === 'crouch') toggleCrouch();
    else if (name === 'swap') switchWeapon(player.weapon === 'rifle' ? 'pistol' : 'rifle');
  },
  pickupsInfo() { return pickups.map((pk) => ({ kind: pk.kind, x: +pk.x.toFixed(2), z: +pk.z.toFixed(2), life: Math.round(pk.life) })); },
};

init();
