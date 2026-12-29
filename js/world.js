import * as THREE from 'three';
import {
  TAU, clamp, rand, mulberry32, stdMat, basicMat, emissiveMat, addBox, addCyl, addSphere, addPlane,
} from './util.js';

/* ================================================================== */
/*  Procedural textures                                                */
/* ================================================================== */
function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  t.anisotropy = opts.aniso || 4;
  return t;
}

function makeConcreteTexture(seed = 1, base = [92, 103, 111]) {
  const rng = mulberry32(seed);
  return canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
    c.fillRect(0, 0, w, h);
    // speckle
    for (let i = 0; i < 2600; i++) {
      const light = rng() > 0.5;
      c.fillStyle = light ? `rgba(255,255,255,${0.02 + rng() * 0.07})` : `rgba(0,0,0,${0.03 + rng() * 0.09})`;
      const s = 1 + rng() * 3;
      c.fillRect(rng() * w, rng() * h, s, s);
    }
    // large stains
    for (let i = 0; i < 8; i++) {
      const x = rng() * w, y = rng() * h, r = 22 + rng() * 46;
      const g = c.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, `rgba(10,14,18,${0.1 + rng() * 0.12})`);
      g.addColorStop(1, 'rgba(10,14,18,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // faint drip streaks
    for (let i = 0; i < 10; i++) {
      const x = rng() * w, y = rng() * h * 0.4;
      const len = 20 + rng() * 70;
      const g = c.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, 'rgba(10,14,18,0.18)');
      g.addColorStop(1, 'rgba(10,14,18,0)');
      c.fillStyle = g;
      c.fillRect(x, y, 2 + rng() * 4, len);
    }
    // seams
    c.fillStyle = 'rgba(8,12,16,0.42)';
    c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2);
    c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
    c.fillStyle = 'rgba(255,255,255,0.06)';
    c.fillRect(2, 2, w - 4, 1); c.fillRect(2, 2, 1, h - 4);
    // form tie holes
    c.fillStyle = 'rgba(5,8,10,0.5)';
    for (const [x, y] of [[36, 36], [220, 36], [36, 220], [220, 220]]) {
      c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill();
    }
  }, { repeat: [1, 1] });
}

function makeCorrugatedTexture(hex, seed) {
  const rng = mulberry32(seed);
  return canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = hex; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 12) {
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x, 0, 4, h);
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(x + 6, 0, 3, h);
    }
    c.fillStyle = 'rgba(0,0,0,0.34)'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 7, w, 7);
    for (let i = 0; i < 46; i++) {
      c.fillStyle = `rgba(20,12,8,${0.08 + rng() * 0.18})`;
      c.fillRect(rng() * w, rng() * h, 2 + rng() * 5, 3 + rng() * 14);
    }
    for (let i = 0; i < 60; i++) {
      c.fillStyle = `rgba(255,255,255,${rng() * 0.05})`;
      c.fillRect(rng() * w, rng() * h, 2, 2 + rng() * 8);
    }
  });
}

function makeHazardTexture() {
  return canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#d49717'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#11161a';
    for (let i = -h; i < w + h; i += 40) {
      c.beginPath();
      c.moveTo(i, 0); c.lineTo(i + 20, 0); c.lineTo(i + 20 + h, h); c.lineTo(i + h, h);
      c.closePath(); c.fill();
    }
    // wear
    const rng = mulberry32(17);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(15,20,24,${rng() * 0.25})`;
      c.fillRect(rng() * w, rng() * h, 1 + rng() * 3, 1 + rng() * 3);
    }
  }, { repeat: [1, 1] });
}

function makeCrateTexture(hex, seed, label = '7G') {
  const rng = mulberry32(seed);
  return canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = hex; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(0, y, w, 2);
      c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(0, y + 2, w, 1);
    }
    for (let i = 0; i < 500; i++) {
      c.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${rng() * 0.06})` : `rgba(0,0,0,${rng() * 0.12})`;
      c.fillRect(rng() * w, rng() * h, 2 + rng() * 4, 1 + rng() * 2);
    }
    // outer frame
    c.strokeStyle = 'rgba(8,12,15,0.62)'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
    c.strokeStyle = 'rgba(255,255,255,0.1)'; c.lineWidth = 1.5; c.strokeRect(9, 9, w - 18, h - 18);
    // corner brackets
    c.fillStyle = 'rgba(15,20,24,0.72)';
    for (const [x, y] of [[8, 8], [w - 22, 8], [8, h - 22], [w - 22, h - 22]]) c.fillRect(x, y, 14, 14);
    // stencil
    c.fillStyle = 'rgba(232,225,200,0.72)';
    c.font = '900 25px Orbitron, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, w / 2, h / 2 - 4);
    c.fillStyle = 'rgba(255,138,31,0.85)'; c.fillRect(24, h - 32, 80, 5);
    c.fillStyle = 'rgba(232,225,200,0.5)'; c.font = '10px "Share Tech Mono", monospace'; c.fillText('OMNITECH // SUPPLY', w / 2, h - 18);
  });
}

function makeGroundTexture(renderer) {
  const rng = mulberry32(4242);
  const tex = canvasTex(512, 1024, (c, w, h) => {
    const X = (x) => ((x + 23) / 46) * w;
    const Y = (z) => ((z + 50) / 86) * h;
    const SX = w / 46, SY = h / 86;
    // base asphalt
    const g0 = c.createLinearGradient(0, 0, 0, h);
    g0.addColorStop(0, '#17242d'); g0.addColorStop(0.52, '#1a2832'); g0.addColorStop(1, '#1c2a32');
    c.fillStyle = g0; c.fillRect(0, 0, w, h);
    // large tonal patches
    for (let i = 0; i < 70; i++) {
      const x = rng() * w, y = rng() * h, r = 20 + rng() * 70;
      const g = c.createRadialGradient(x, y, 2, x, y, r);
      const warm = rng() > 0.6;
      g.addColorStop(0, warm ? `rgba(80,66,45,${0.06 + rng() * 0.07})` : `rgba(10,20,26,${0.1 + rng() * 0.12})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // fine asphalt noise
    for (let i = 0; i < 9500; i++) {
      const light = rng() > 0.55;
      c.fillStyle = light ? `rgba(255,255,255,${0.015 + rng() * 0.05})` : `rgba(0,0,0,${0.04 + rng() * 0.1})`;
      c.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
    }
    // expansion joints / slabs
    c.strokeStyle = 'rgba(5,10,14,0.36)'; c.lineWidth = 1.5;
    for (let x = -23; x <= 23; x += 5.75) { c.beginPath(); c.moveTo(X(x), 0); c.lineTo(X(x), h); c.stroke(); }
    for (let z = -38; z <= 33; z += 5.9) { c.beginPath(); c.moveTo(0, Y(z)); c.lineTo(w, Y(z)); c.stroke(); }
    c.strokeStyle = 'rgba(160,200,215,0.045)'; c.lineWidth = 1;
    for (let x = -23; x <= 23; x += 5.75) { c.beginPath(); c.moveTo(X(x) + 1.5, 0); c.lineTo(X(x) + 1.5, h); c.stroke(); }

    // zone lane markings (dashed center)
    function dashedLine(x, z0, z1, color, lw, dash = 2.2, gap = 1.9) {
      c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'butt';
      const dir = z1 > z0 ? 1 : -1;
      for (let z = z0; dir > 0 ? z < z1 : z > z1; z += dir * (dash + gap)) {
        c.beginPath(); c.moveTo(X(x), Y(z)); c.lineTo(X(x), Y(Math.min(z1, Math.max(z0, z + dir * dash)))); c.stroke();
      }
    }
    dashedLine(0, 31, 11.5, 'rgba(211,164,62,0.42)', 3.2 * SX * 0.42);
    dashedLine(0, 9.8, -11.5, 'rgba(211,164,62,0.32)', 3.0 * SX * 0.42);
    dashedLine(0, -13.4, -21.0, 'rgba(211,164,62,0.28)', 3.0 * SX * 0.42);
    // side lane lines
    c.strokeStyle = 'rgba(160,200,215,0.13)'; c.lineWidth = 2;
    for (const lx of [-6.1, 6.1]) {
      for (const [za, zb] of [[29.5, 12.4], [9.2, -11.2], [-13.6, -21]]) {
        c.beginPath(); c.moveTo(X(lx), Y(za)); c.lineTo(X(lx), Y(zb)); c.stroke();
      }
    }
    // parking bay marks near walls
    c.strokeStyle = 'rgba(160,200,215,0.13)'; c.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      for (let z = 18; z <= 27; z += 2.8) {
        c.beginPath(); c.moveTo(X(side * 16.4), Y(z)); c.lineTo(X(side * 20.6), Y(z)); c.stroke();
      }
    }
    // hazard strips before gates
    function hazardStrip(z0, z1) {
      c.save();
      c.beginPath(); c.rect(X(-4.6), Y(z1), (9.2) * SX, (z0 - z1) * SY); c.clip();
      c.fillStyle = 'rgba(204,151,36,0.22)'; c.fillRect(X(-4.6), Y(z1), 9.2 * SX, (z0 - z1) * SY);
      c.strokeStyle = 'rgba(9,13,16,0.55)'; c.lineWidth = 7;
      for (let i = -10; i < 20; i++) {
        c.beginPath(); c.moveTo(X(-4.6) + i * 28, Y(z1)); c.lineTo(X(-4.6) + i * 28 + 70, Y(z0)); c.stroke();
      }
      c.restore();
    }
    hazardStrip(12.8, 11.6);
    hazardStrip(-11.3, -12.4);
    hazardStrip(-20.4, -21.6);

    // giant stencil zone IDs
    c.save();
    c.translate(X(-14.8), Y(27.6)); c.rotate(-Math.PI / 2);
    c.font = '900 58px Orbitron, sans-serif'; c.fillStyle = 'rgba(180,220,235,0.11)'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText('A-01', 0, 0);
    c.restore();
    c.save();
    c.translate(X(14.9), Y(-2.6)); c.rotate(Math.PI / 2);
    c.font = '900 58px Orbitron, sans-serif'; c.fillStyle = 'rgba(180,220,235,0.1)'; c.fillText('B-02', 0, 0);
    c.restore();
    c.save();
    c.translate(X(-14.2), Y(-15.4)); c.rotate(-Math.PI / 2);
    c.font = '900 58px Orbitron, sans-serif'; c.fillStyle = 'rgba(180,220,235,0.1)'; c.fillText('C-03', 0, 0);
    c.restore();

    // directional arrows in courtyard
    c.save();
    c.translate(X(0), Y(27.2)); c.fillStyle = 'rgba(211,164,62,0.28)';
    c.beginPath(); c.moveTo(0, -34); c.lineTo(20, -12); c.lineTo(8, -12); c.lineTo(8, 14); c.lineTo(-8, 14); c.lineTo(-8, -12); c.lineTo(-20, -12); c.closePath(); c.fill();
    c.restore();

    // puddles / oil
    function puddle(x, z, rx, rz, col) {
      c.save(); c.translate(X(x), Y(z)); c.scale(rx * SX, rz * SY);
      const g = c.createRadialGradient(0, 0, 0.1, 0, 0, 1);
      g.addColorStop(0, col); g.addColorStop(0.7, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore();
    }
    puddle(-11.5, 25.0, 2.4, 1.3, 'rgba(30,74,92,0.32)');
    puddle(8.4, 8.2, 2.0, 1.1, 'rgba(30,74,92,0.28)');
    puddle(-3.2, -8.8, 2.6, 1.2, 'rgba(30,74,92,0.26)');
    puddle(7.6, -20.6, 2.2, 1.4, 'rgba(30,74,92,0.25)');
    puddle(-4.0, 5.5, 1.7, 1.0, 'rgba(6,10,13,0.36)');
    puddle(3.5, 22.0, 1.4, 0.9, 'rgba(6,10,13,0.3)');

    // tire marks
    c.strokeStyle = 'rgba(5,8,11,0.28)'; c.lineWidth = 5;
    for (const off of [-0.6, 0.6]) {
      c.beginPath(); c.moveTo(X(12.2) + off, Y(30)); c.quadraticCurveTo(X(10.5) + off, Y(22), X(12.8) + off, Y(13)); c.stroke();
    }

    // zone tint overlays
    const gA = c.createLinearGradient(0, Y(32), 0, Y(10.5)); gA.addColorStop(0, 'rgba(255,138,31,0.03)'); gA.addColorStop(1, 'rgba(255,138,31,0)');
    c.fillStyle = gA; c.fillRect(0, Y(32), w, (32 - 10.5) * SY);
    const gC = c.createLinearGradient(0, Y(-12), 0, Y(-38)); gC.addColorStop(0, 'rgba(255,80,60,0)'); gC.addColorStop(1, 'rgba(255,80,60,0.055)');
    c.fillStyle = gC; c.fillRect(0, Y(-38), w, 26 * SY);
  }, { aniso: 8 });
  if (renderer) tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function makeSignTexture(main, sub, accent = '#ff9a2e') {
  return canvasTex(768, 128, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0b1822'); g.addColorStop(1, '#060e15');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(150,205,228,0.36)'; c.lineWidth = 3; c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = accent; c.fillRect(0, 0, 12, h);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(12, 0, w - 12, 3);
    // corner ticks
    c.strokeStyle = accent; c.lineWidth = 4;
    c.beginPath(); c.moveTo(w - 44, 10); c.lineTo(w - 12, 10); c.lineTo(w - 12, 42); c.stroke();
    // text
    if (sub) {
      c.fillStyle = '#f1f8fb'; c.font = '900 42px Orbitron, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(main, w / 2, 50);
      c.fillStyle = accent; c.font = '22px "Share Tech Mono", monospace';
      c.fillText(sub, w / 2, 96);
    } else {
      c.fillStyle = '#f1f8fb'; c.font = '900 50px Orbitron, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(main, w / 2, 68);
    }
  }, { aniso: 8 });
}

function makeLabelTexture(text, opts = {}) {
  const { bg = '#0b161f', fg = '#ffb347', size = 70, w = 512, h = 128, border = 'rgba(160,210,230,0.3)' } = opts;
  return canvasTex(w, h, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = border; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
    c.fillStyle = fg; c.font = `900 ${size}px Orbitron, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 4);
  }, { aniso: 4 });
}

function makeRadialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.4)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ================================================================== */
/*  World builder                                                      */
/* ================================================================== */
export function buildWorld(scene, renderer) {
  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);
  const colliders = [];
  const gates = [];
  const searchlights = [];
  const rng = mulberry32(99);

  /* ---------------- materials ---------------- */
  const concreteTex = makeConcreteTexture(3, [92, 102, 110]);
  const concreteDarkTex = makeConcreteTexture(8, [64, 74, 82]);
  const wallMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.93, metalness: 0.04 });
  const wallDarkMat = new THREE.MeshStandardMaterial({ map: concreteDarkTex, roughness: 0.9, metalness: 0.06 });
  const wallCapMat = stdMat(0x39444d, { roughness: 0.85, metalness: 0.1 });
  const trimMat = stdMat(0x252f37, { roughness: 0.6, metalness: 0.5 });
  const darkMetal = stdMat(0x151d24, { roughness: 0.42, metalness: 0.78 });
  const midMetal = stdMat(0x3a4752, { roughness: 0.45, metalness: 0.68 });
  const roadMetal = stdMat(0x56636d, { roughness: 0.6, metalness: 0.42 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: makeHazardTexture(), roughness: 0.72, metalness: 0.18, side: THREE.DoubleSide });
  const amberEm = emissiveMat(0xff8a1f, 2.6);
  const cyanEm = emissiveMat(0x4fdcff, 2.4);
  const redEm = emissiveMat(0xff3b28, 2.8);
  const greenEm = emissiveMat(0x5dffa4, 2.2);
  const warmLamp = emissiveMat(0xffb057, 3.0);
  const coolLamp = emissiveMat(0x9fe8ff, 2.8);
  const sandMatA = stdMat(0x8b7a5b, { roughness: 0.96, metalness: 0.02 });
  const sandMatB = stdMat(0x796a50, { roughness: 0.96, metalness: 0.02 });
  const tireMat = stdMat(0x0c1013, { roughness: 0.92, metalness: 0.05 });
  const truckMat = stdMat(0x3a474c, { roughness: 0.6, metalness: 0.38 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0c2533, roughness: 0.12, metalness: 0.65, emissive: 0x0b2f42, emissiveIntensity: 0.55 });
  const poolTex = makeRadialTexture();

  function addCollider(x, z, hx, hz, height, tag = '', extra = {}) {
    const c = { x, z, hx, hz, height, tag, ...extra };
    colliders.push(c);
    return c;
  }

  function addPool(x, z, radius, color, opacity = 0.2) {
    const mat = new THREE.MeshBasicMaterial({ map: poolTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.028, z);
    m.renderOrder = 0;
    root.add(m);
    return m;
  }

  /* ================================================================== */
  /*  SKY / BACKDROP                                                     */
  /* ================================================================== */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {},
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, -0.08);
        vec3 top = vec3(0.012, 0.030, 0.062);
        vec3 hor = vec3(0.055, 0.145, 0.185);
        vec3 low = vec3(0.035, 0.060, 0.072);
        vec3 col = mix(hor, top, pow(clamp(h, 0.0, 1.0), 0.42));
        col = mix(low, col, smoothstep(-0.08, 0.08, d.y));
        vec3 flatDir = normalize(vec3(d.x, 0.0001, d.z));
        float glow = pow(max(dot(flatDir, normalize(vec3(-0.55, 0.0001, -0.83))), 0.0), 5.0);
        glow *= 1.0 - smoothstep(0.0, 0.34, max(d.y, 0.0));
        col += vec3(0.95, 0.36, 0.13) * glow * 0.42;
        float glow2 = pow(max(dot(flatDir, normalize(vec3(0.72, 0.0001, -0.69))), 0.0), 7.0);
        glow2 *= 1.0 - smoothstep(0.0, 0.28, max(d.y, 0.0));
        col += vec3(0.08, 0.42, 0.55) * glow2 * 0.25;
        // subtle banding / clouds
        float band = sin(d.y * 46.0 + d.x * 7.0) * 0.5 + 0.5;
        col += vec3(0.015, 0.028, 0.032) * band * smoothstep(0.0, 0.3, d.y) * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 18), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -20;
  scene.add(sky);

  // Stars
  {
    const starGeo = new THREE.BufferGeometry();
    const N = 520;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const az = rng() * TAU;
      const el = 0.12 + rng() * 1.25;
      const r = 165;
      pos[i * 3] = Math.cos(az) * Math.cos(el) * r;
      pos[i * 3 + 1] = Math.sin(el) * r + 6;
      pos[i * 3 + 2] = Math.sin(az) * Math.cos(el) * r - 10;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xbfe0ff, size: 0.9, sizeAttenuation: true, transparent: true, opacity: 0.72, depthWrite: false, fog: false });
    const stars = new THREE.Points(starGeo, starMat);
    stars.renderOrder = -19;
    scene.add(stars);
  }

  // Moon + halo
  {
    const moonDir = new THREE.Vector3(-58, 62, -120);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(5.4, 32), new THREE.MeshBasicMaterial({ color: 0xe6efff, fog: false }));
    moon.position.copy(moonDir); moon.lookAt(0, 2, 0); moon.renderOrder = -18;
    scene.add(moon);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshBasicMaterial({ map: poolTex, color: 0x8fc4ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.copy(moonDir).multiplyScalar(1.02); halo.lookAt(0, 2, 0); halo.renderOrder = -19;
    scene.add(halo);
  }

  // Distant skyline
  {
    const skyline = new THREE.Group();
    const bMat = stdMat(0x0c1a24, { roughness: 0.95, metalness: 0.05 });
    const bMat2 = stdMat(0x10212c, { roughness: 0.95, metalness: 0.05 });
    const windowTex = canvasTex(64, 128, (c, w, h) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      for (let y = 6; y < h - 8; y += 9) for (let x = 5; x < w - 6; x += 8) {
        if (rng() > 0.68) {
          c.fillStyle = rng() > 0.5 ? 'rgba(255,186,95,0.95)' : 'rgba(96,214,255,0.8)';
          c.fillRect(x, y, 4, 5);
        }
      }
    });
    const winMat = new THREE.MeshBasicMaterial({ map: windowTex, transparent: true, opacity: 0.75, fog: false });
    const addTower = (x, z, w, h, d, mat, windows = true) => {
      const b = addBox(skyline, w, h, d, mat, x, h / 2 - 0.5, z);
      b.receiveShadow = false;
      if (windows) {
        // glow strips on the face pointing roughly toward the compound
        const zf = z + (z < 0 ? d / 2 + 0.06 : -d / 2 - 0.06);
        addPlane(skyline, w * 0.78, h * 0.8, winMat, x, h / 2 + 1, z < 0 ? zf : zf, { ry: z < 0 ? 0 : Math.PI });
      }
      return b;
    };
    addTower(-34, -66, 16, 30, 14, bMat, true);
    addTower(-52, -52, 12, 20, 12, bMat2, true);
    addTower(28, -72, 18, 38, 16, bMat, true);
    addTower(50, -58, 14, 24, 13, bMat2, true);
    addTower(64, -34, 12, 17, 12, bMat, true);
    addTower(-64, -30, 15, 22, 14, bMat, true);
    addTower(-44, -86, 20, 46, 16, bMat2, true);
    addTower(4, -92, 22, 28, 18, bMat2, true);
    addTower(42, -40, 10, 13, 10, bMat, false);
    addTower(-40, -14, 11, 12, 12, bMat, false);
    // distant radio mast
    addBox(skyline, 0.5, 34, 0.5, darkMetal, -27, 17, -62);
    for (let i = 0; i < 4; i++) {
      const y = 22 + i * 4;
      addBox(skyline, 4 - i * 0.7, 0.16, 0.16, darkMetal, -27, y, -62);
      addBox(skyline, 0.28, 0.28, 0.28, redEm, -27, y + 1.8, -61.8);
    }
    // distant ridge
    const ridgeMat = new THREE.MeshBasicMaterial({ color: 0x08131b, fog: false });
    for (const [x, z, w, h] of [[-90, -140, 140, 26], [30, -150, 190, 34], [110, -115, 120, 22]]) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, h, 5), ridgeMat);
      m.position.set(x, h / 2 - 1, z); m.scale.z = 0.25; skyline.add(m);
    }
    root.add(skyline);
  }

  // Searchlight beams
  {
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    for (const [x, z, tilt, speed] of [[-36, -84, 0.24, 0.16], [42, -92, -0.2, -0.12]]) {
      const g = new THREE.ConeGeometry(12, 78, 20, 1, true);
      g.translate(0, -39, 0); // apex at origin, base going down
      const m = new THREE.Mesh(g, beamMat);
      m.position.set(x, 2, z);
      m.rotation.z = Math.PI + tilt;
      m.rotation.x = 0.12;
      m.renderOrder = -5;
      root.add(m);
      searchlights.push({ mesh: m, tilt, speed });
    }
  }

  /* ================================================================== */
  /*  GROUND                                                             */
  /* ================================================================== */
  const groundTex = makeGroundTexture(renderer);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, 86), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.86, metalness: 0.12 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -7);
  ground.receiveShadow = true;
  root.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), new THREE.MeshStandardMaterial({ color: 0x0a1319, roughness: 1, metalness: 0 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.04; outer.receiveShadow = true;
  root.add(outer);

  /* ================================================================== */
  /*  PERIMETER WALLS                                                    */
  /* ================================================================== */
  const WALL_H = 5.2;
  // South
  addBox(root, 46, WALL_H + 0.6, 0.9, wallMat, 0, (WALL_H + 0.6) / 2, 32.6, { cast: true, receive: true });
  addBox(root, 46.4, 0.22, 1.25, wallCapMat, 0, WALL_H + 0.7, 32.6, { cast: true });
  addCollider(0, 32.8, 23.2, 0.6, 7, 'wall');
  // North
  addBox(root, 46, WALL_H + 1.4, 0.9, wallMat, 0, (WALL_H + 1.4) / 2, -39.6, { cast: true, receive: true });
  addBox(root, 46.4, 0.22, 1.25, wallCapMat, 0, WALL_H + 1.5, -39.6, { cast: true });
  addCollider(0, -39.8, 23.2, 0.6, 7, 'wall');
  // West / East
  for (const side of [-1, 1]) {
    addBox(root, 0.9, WALL_H, 72.2, wallMat, side * 22.6, WALL_H / 2, -3.5, { cast: true, receive: true });
    addBox(root, 1.25, 0.22, 72.4, wallCapMat, side * 22.6, WALL_H + 0.11, -3.5, { cast: true });
    addCollider(side * 22.8, -3.5, 0.6, 36.3, 7, 'wall');
    // buttress pillars
    for (const z of [26, 14, 2, -10, -22, -34]) {
      addBox(root, 0.65, WALL_H + 0.5, 1.1, wallDarkMat, side * 22.05, (WALL_H + 0.5) / 2, z, { cast: true });
      addBox(root, 0.1, 2.2, 0.16, side === -1 ? amberEm : cyanEm, side * 21.7, 2.9, z);
    }
  }
  // perimeter hazard skirting
  for (const side of [-1, 1]) {
    addPlane(root, 72, 0.32, hazardMat, side * 22.14, 0.42, -3.5, { ry: side * -Math.PI / 2 });
  }
  addPlane(root, 45, 0.32, hazardMat, 0, 0.42, 32.14, { ry: Math.PI });
  // concrete panel seams on south wall
  for (let x = -20; x <= 20; x += 5) addBox(root, 0.12, WALL_H + 0.4, 0.08, wallDarkMat, x, (WALL_H + 0.4) / 2, 32.13);

  /* ================================================================== */
  /*  GATES + INTERIOR WALLS                                             */
  /* ================================================================== */
  function buildGate(zPos, index, signMain, signSub) {
    // side wall segments
    for (const side of [-1, 1]) {
      const cx = side * 13.35;
      addBox(root, 18.5, 4.3, 0.74, wallMat, cx, 2.15, zPos, { cast: true, receive: true });
      addBox(root, 18.7, 0.22, 1.05, wallCapMat, cx, 4.41, zPos, { cast: true });
      addCollider(cx, zPos, 9.25, 0.38, 5, 'gatewall');
      // hazard band on the south face
      addPlane(root, 18.2, 0.34, hazardMat, cx, 0.52, zPos + 0.38);
      // vertical seams
      for (let x = 5.5; x <= 21; x += 3.9) addBox(root, 0.1, 4.25, 0.07, wallDarkMat, side * x, 2.15, zPos + 0.37);
      // amber guide strip on top edge
      addBox(root, 17.8, 0.07, 0.08, side === -1 ? amberEm : cyanEm, cx, 4.28, zPos + 0.4);
    }
    // gate frame pillars
    for (const side of [-1, 1]) {
      addBox(root, 0.95, 5.4, 1.12, darkMetal, side * 4.62, 2.7, zPos, { cast: true });
      addBox(root, 1.1, 0.22, 1.25, midMetal, side * 4.62, 5.42, zPos, { cast: true });
      addBox(root, 0.12, 3.6, 0.06, cyanEm, side * 4.28, 2.2, zPos + 0.58);
      addBox(root, 0.3, 0.5, 0.1, hazardMat, side * 4.62, 0.65, zPos + 0.58);
    }
    // header beam
    addBox(root, 11.4, 0.72, 1.12, darkMetal, 0, 5.04, zPos, { cast: true });
    addBox(root, 11.5, 0.12, 1.22, midMetal, 0, 5.46, zPos);
    addBox(root, 0.42, 0.2, 0.62, warmLamp, -3.1, 5.44, zPos);
    addBox(root, 0.42, 0.2, 0.62, warmLamp, 3.1, 5.44, zPos);
    // sign on the south face of the header
    const signTex = makeSignTexture(signMain, signSub);
    const sign = addPlane(root, 3.5, 0.6, new THREE.MeshBasicMaterial({ map: signTex, transparent: true }), 0, 5.04, zPos + 0.575);
    // gate leaves
    const gateMat = stdMat(0x2a363f, { roughness: 0.48, metalness: 0.66 });
    const gateRib = stdMat(0x161f26, { roughness: 0.44, metalness: 0.72 });
    const stripMat = emissiveMat(0xff3b28, 2.6);
    const leafObjs = [];
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.position.set(side * 2.1, 0, zPos);
      addBox(leaf, 4.16, 3.82, 0.38, gateMat, 0, 1.91, 0, { cast: true, receive: true });
      for (const y of [0.55, 1.35, 2.25, 3.15, 3.55]) addBox(leaf, 4.0, 0.1, 0.44, gateRib, 0, y, 0);
      // hazard band
      addPlane(leaf, 3.85, 0.5, hazardMat, 0, 0.55, 0.195);
      addPlane(leaf, 3.85, 0.5, hazardMat, 0, 0.55, -0.195, { ry: Math.PI });
      // diagonal steel brace
      addBox(leaf, 0.16, 4.4, 0.2, gateRib, 0, 1.95, 0.19, { rz: side * 0.7 });
      addBox(leaf, 0.16, 4.4, 0.2, gateRib, 0, 1.95, -0.19, { rz: side * 0.7 });
      // bright seam / status strips
      addBox(leaf, 0.08, 3.3, 0.06, stripMat, -side * 2.02, 1.9, 0.21);
      addBox(leaf, 0.06, 0.5, 0.06, stripMat, side * 1.2, 2.6, 0.21);
      root.add(leaf);
      const col = { x: side * 2.1, z: zPos, hx: 2.1, hz: 0.3, height: 3.85, tag: `gate${index}`, gate: index, side, off: false };
      colliders.push(col);
      leafObjs.push({ group: leaf, side, collider: col, baseX: side * 2.1 });
    }
    const gate = {
      index, z: zPos, progress: 0, opening: false, open: false, label: signSub,
      leaves: leafObjs, stripMat,
      setProgress(p) {
        this.progress = p;
        this.stripMat.emissive.setHex(p > 0.02 ? 0x39ff9a : 0xff3b28);
        this.stripMat.color.setHex(p > 0.02 ? 0x114a2c : 0x4a120c);
        for (const l of this.leaves) {
          const nx = l.baseX + l.side * p * 4.05;
          l.group.position.x = nx;
          l.collider.x = nx;
          if (p > 0.9) l.collider.off = true; else l.collider.off = false;
        }
        this.open = p > 0.9;
      },
    };
    gates.push(gate);
    return gate;
  }
  buildGate(10.5, 0, 'SECTOR B // RELAY DEPOT', 'RESTRICTED ACCESS · LEVEL 2 CLEARANCE');
  buildGate(-12.5, 1, 'SECTOR C // COMMAND', 'WARNING · LETHAL FORCE AUTHORIZED');

  /* ================================================================== */
  /*  SHARED PROP BUILDERS                                               */
  /* ================================================================== */
  const crateTexCache = {};
  function crateMaterial(hex, label, seed) {
    const key = hex + label + seed;
    if (!crateTexCache[key]) {
      crateTexCache[key] = new THREE.MeshStandardMaterial({ map: makeCrateTexture(hex, seed, label), roughness: 0.88, metalness: 0.1 });
    }
    return crateTexCache[key];
  }
  /** Adds one crate visual (no collider). */
  function addCrateVisual(x, z, size, hex = '#46513c', label = '7G', baseY = 0, seed = 1, yaw = 0) {
    const g = new THREE.Group();
    g.position.set(x, baseY, z);
    g.rotation.y = yaw;
    const mat = crateMaterial(hex, label, seed);
    const body = new THREE.Mesh(new THREE.BoxGeometry(size * 0.96, size * 0.96, size * 0.96), mat);
    body.position.y = size * 0.5;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    const edge = darkMetal;
    const t = size * 0.075;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addBox(g, t, size, t, edge, sx * (size * 0.48), size * 0.5, sz * (size * 0.48), { cast: true });
    }
    for (const y of [size * 0.04, size * 0.96]) {
      addBox(g, size * 1.0, t, t, edge, 0, y, size * 0.48, { cast: true });
      addBox(g, size * 1.0, t, t, edge, 0, y, -size * 0.48, { cast: true });
      addBox(g, t, t, size * 1.0, edge, size * 0.48, y, 0, { cast: true });
      addBox(g, t, t, size * 1.0, edge, -size * 0.48, y, 0, { cast: true });
    }
    // glowing cargo seal
    addBox(g, size * 0.18, size * 0.045, 0.03, amberEm, 0, size * 0.8, -size * 0.49);
    root.add(g);
    return g;
  }
  function addCrateStack(x, z, size, hex, label, extraTop = 0, yaw = 0, seed = 1) {
    addCrateVisual(x, z, size, hex, label, 0, seed, yaw);
    let h = size;
    if (extraTop) {
      addCrateVisual(x + size * 0.06, z - size * 0.05, extraTop, hex, '7G', size, seed + 3, yaw + 0.12);
      h = size + extraTop;
    }
    addCollider(x, z, size * 0.52, size * 0.52, h, 'crate', { low: h < 1.5 });
    return h;
  }

  function addBarrier(x, z, w = 3.2) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const concrete = stdMat(0x87919a, { roughness: 0.9, metalness: 0.05 });
    addBox(g, w, 0.34, 0.66, concrete, 0, 0.17, 0, { cast: true, receive: true });
    addBox(g, w, 0.74, 0.34, concrete, 0, 0.7, 0, { cast: true, receive: true });
    addBox(g, w * 0.98, 0.22, 0.26, concrete, 0, 1.17, 0, { cast: true });
    addPlane(g, w * 0.82, 0.2, hazardMat, 0, 0.66, 0.176);
    addPlane(g, w * 0.82, 0.2, hazardMat, 0, 0.66, -0.176, { ry: Math.PI });
    for (const sx of [-1, 1]) {
      addBox(g, 0.18, 0.1, 0.04, amberEm, sx * (w / 2 - 0.22), 1.17, 0.14);
      addBox(g, 0.1, 0.9, 0.07, trimMat, sx * (w * 0.32), 0.72, 0.18, { rz: sx * 0.35 });
    }
    // rebar loops
    addCyl(g, 0.025, 0.025, 0.22, trimMat, -w / 2 + 0.14, 1.34, 0, { seg: 5 });
    addCyl(g, 0.025, 0.025, 0.22, trimMat, w / 2 - 0.14, 1.34, 0, { seg: 5 });
    root.add(g);
    addCollider(x, z, w / 2, 0.4, 1.3, 'barrier', { low: true });
    return g;
  }

  function addSandbags(x, z, w = 3.2) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bagGeo = new THREE.SphereGeometry(1, 9, 6);
    const n = 3;
    for (let row = 0; row < 3; row++) {
      const count = row === 2 ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const seg = w / 3;
        let bx = (i - (count - 1) / 2) * seg;
        if (row === 1) bx += 0.02;
        const m = new THREE.Mesh(bagGeo, (row + i) % 2 ? sandMatB : sandMatA);
        m.position.set(bx + rand(-0.04, 0.04), 0.17 + row * 0.3, rand(-0.03, 0.03));
        m.scale.set(seg * 0.58, 0.19, 0.35);
        m.rotation.y = rand(-0.1, 0.1);
        m.castShadow = true; m.receiveShadow = true;
        g.add(m);
      }
    }
    root.add(g);
    addCollider(x, z, w / 2, 0.46, 1.1, 'sandbag', { low: true });
  }

  function addBarrel(x, z, color = 0x7c3a22, accent = true) {
    const mat = stdMat(color, { roughness: 0.5, metalness: 0.55 });
    const g = new THREE.Group(); g.position.set(x, 0, z);
    addCyl(g, 0.36, 0.36, 1.02, mat, 0, 0.51, 0, { seg: 12, cast: true });
    addCyl(g, 0.385, 0.385, 0.07, midMetal, 0, 0.33, 0, { seg: 12 });
    addCyl(g, 0.385, 0.385, 0.07, midMetal, 0, 0.72, 0, { seg: 12 });
    addCyl(g, 0.3, 0.3, 0.03, mat, 0, 1.03, 0, { seg: 12 });
    addCyl(g, 0.07, 0.07, 0.05, darkMetal, 0.16, 1.05, 0.05, { seg: 8 });
    if (accent) addBox(g, 0.2, 0.16, 0.02, amberEm, 0, 0.52, -0.36);
    root.add(g);
    addCollider(x, z, 0.42, 0.42, 1.05, 'barrel', { low: true });
  }

  function addLamp(x, z, dir, lampMat, poolColor) {
    // dir: +1 lamp arm points +x, -1 points -x, 'z-' / 'z+'
    const g = new THREE.Group(); g.position.set(x, 0, z);
    addCyl(g, 0.08, 0.12, 5.5, darkMetal, 0, 2.75, 0, { seg: 7, cast: true });
    addBox(g, 0.34, 0.26, 0.34, wallDarkMat, 0, 0.13, 0, { cast: true });
    let hx = 0, hz = 0;
    if (dir === 1 || dir === -1) {
      addBox(g, 1.5, 0.09, 0.09, darkMetal, dir * 0.75, 5.42, 0);
      hx = dir * 1.45;
      addBox(g, 0.62, 0.13, 0.34, darkMetal, hx, 5.34, 0);
      addBox(g, 0.5, 0.05, 0.24, lampMat, hx, 5.26, 0);
    } else {
      const d = dir === -1 ? -1 : 1;
      addBox(g, 0.09, 0.09, 1.5, darkMetal, 0, 5.42, d * 0.75);
      hz = d * 1.45;
      addBox(g, 0.34, 0.13, 0.62, darkMetal, 0, 5.34, hz);
      addBox(g, 0.24, 0.05, 0.5, lampMat, 0, 5.26, hz);
    }
    root.add(g);
    addPool(x + hx, z + hz, 5.2, poolColor, 0.19);
  }

  function addTower(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const frame = stdMat(0x26323b, { roughness: 0.5, metalness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addBox(g, 0.18, 4.9, 0.18, frame, sx * 1.15, 2.45, sz * 1.15, { cast: true });
    }
    // cross braces
    addBox(g, 0.1, 4.2, 0.1, frame, 0.1, 2.3, 1.16, { rz: 0.52 });
    addBox(g, 0.1, 4.2, 0.1, frame, -0.1, 2.3, 1.16, { rz: -0.52 });
    addBox(g, 0.1, 4.2, 0.1, frame, 1.16, 2.3, 0.1, { rz: 0.52 });
    addBox(g, 0.1, 4.2, 0.1, frame, 1.16, 2.3, -0.1, { rz: -0.52 });
    addBox(g, 3.3, 0.2, 3.3, wallDarkMat, 0, 4.95, 0, { cast: true });
    addBox(g, 3.4, 0.85, 0.12, frame, 0, 5.45, 1.62);
    addBox(g, 0.12, 0.85, 3.4, frame, 1.62, 5.45, 0);
    addBox(g, 2.5, 2.15, 2.5, wallDarkMat, 0, 6.15, 0, { cast: true });
    // glowing windows
    addPlane(g, 1.7, 0.5, warmLamp, 0, 6.35, 1.262);
    addPlane(g, 1.5, 0.5, warmLamp, 1.262, 6.35, 0, { ry: Math.PI / 2 });
    addBox(g, 3.3, 0.16, 3.3, wallCapMat, 0, 7.3, 0, { cast: true });
    addBox(g, 2.9, 0.1, 1.5, frame, 0, 7.42, 0.5);
    addBox(g, 0.5, 0.35, 0.5, warmLamp, 0.9, 7.65, 0.8);
    addCyl(g, 0.03, 0.03, 1.6, frame, -1.1, 8.2, -0.9, { seg: 5 });
    addBox(g, 0.1, 0.1, 0.1, redEm, -1.1, 9.02, -0.9);
    addBox(g, 0.16, 0.16, 0.16, redEm, 0.9, 7.75, 0.8);
    root.add(g);
    addCollider(x, z, 1.5, 1.5, 8.5, 'tower');
    addPool(x, z + 2.8, 5.0, 0xffa64d, 0.2);
  }

  function addTruck(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    // wheels
    for (const sx of [-1, 1]) for (const wz of [-1.65, 1.8]) {
      addCyl(g, 0.54, 0.54, 0.36, tireMat, sx * 1.3, 0.54, wz, { rz: Math.PI / 2, seg: 14, cast: true });
      addCyl(g, 0.26, 0.26, 0.38, midMetal, sx * 1.32, 0.54, wz, { rz: Math.PI / 2, seg: 10 });
    }
    addBox(g, 2.5, 0.42, 5.7, darkMetal, 0, 0.84, 0.05, { cast: true });
    addBox(g, 2.56, 1.6, 3.15, truckMat, 0, 2.18, 0.86, { cast: true, receive: true });
    addBox(g, 2.42, 1.3, 1.9, truckMat, 0, 2.05, -1.5, { cast: true, receive: true });
    addBox(g, 2.3, 0.46, 1.15, truckMat, 0, 1.5, -2.55, { rx: 0.13, cast: true });
    addBox(g, 2.15, 0.16, 1.55, darkMetal, 0, 2.77, -1.42, { cast: true });
    // windshield & windows
    addPlane(g, 1.95, 0.62, glassMat, 0, 2.34, -2.47, { rx: -0.22 });
    addPlane(g, 1.0, 0.5, glassMat, 1.215, 2.34, -1.55, { ry: Math.PI / 2 });
    addPlane(g, 1.0, 0.5, glassMat, -1.215, 2.34, -1.55, { ry: -Math.PI / 2 });
    // bumpers + bull bar
    addBox(g, 2.62, 0.3, 0.28, midMetal, 0, 1.0, -3.08, { cast: true });
    addBox(g, 2.5, 0.22, 0.24, midMetal, 0, 1.02, 2.53);
    for (const sx of [-1, 1]) addBox(g, 0.1, 0.85, 0.1, darkMetal, sx * 0.7, 1.42, -3.16);
    addBox(g, 1.6, 0.11, 0.1, darkMetal, 0, 1.8, -3.16);
    // headlights + markers
    for (const sx of [-1, 1]) {
      addBox(g, 0.34, 0.2, 0.07, warmLamp, sx * 0.82, 1.38, -3.02);
      addBox(g, 0.18, 0.1, 0.07, redEm, sx * 0.88, 1.35, 2.54);
    }
    // side stripes + hazard skirt
    for (const sx of [-1, 1]) {
      addBox(g, 0.035, 0.18, 2.7, amberEm, sx * 1.29, 2.34, 0.86);
      addBox(g, 0.035, 0.5, 2.85, hazardMat, sx * 1.295, 1.58, 0.86);
      addBox(g, 0.035, 0.08, 1.4, cyanEm, sx * 1.295, 1.95, 0.86);
    }
    // roof turret ring + gun
    addCyl(g, 0.46, 0.52, 0.22, darkMetal, 0, 3.08, 0.9, { seg: 12, cast: true });
    addBox(g, 0.16, 0.16, 1.0, darkMetal, 0, 3.24, 0.5);
    addCyl(g, 0.04, 0.04, 0.8, midMetal, 0, 3.24, -0.15, { rx: Math.PI / 2, seg: 6 });
    addCyl(g, 0.025, 0.025, 1.1, darkMetal, 0.9, 3.45, 1.3, { seg: 5 });
    // roof vents
    addBox(g, 0.9, 0.12, 0.7, midMetal, 0, 3.04, 0.05);
    root.add(g);
    addCollider(x, z, 1.48, 3.12, 3.0, 'truck');
    addPool(x - 2.5, z - 3.8, 4.2, 0xffb057, 0.16);
  }

  function addContainer(x, z, w, d, h, hex, seed, label, yBase = 0) {
    const tex = makeCorrugatedTexture(hex, seed);
    const sideMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.38 });
    const g = new THREE.Group(); g.position.set(x, yBase, z);
    const body = addBox(g, w - 0.16, h - 0.16, d - 0.16, sideMat, 0, h / 2, 0, { cast: yBase === 0, receive: true });
    const frame = stdMat(new THREE.Color(hex).multiplyScalar(0.55).getHex(), { roughness: 0.5, metalness: 0.6 });
    // corner posts & rails
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(g, 0.16, h, 0.16, frame, sx * (w / 2 - 0.08), h / 2, sz * (d / 2 - 0.08), { cast: false });
    for (const y of [0.09, h - 0.09]) {
      addBox(g, w, 0.18, 0.16, frame, 0, y, d / 2 - 0.08);
      addBox(g, w, 0.18, 0.16, frame, 0, y, -d / 2 + 0.08);
      addBox(g, 0.16, 0.18, d, frame, w / 2 - 0.08, y, 0);
      addBox(g, 0.16, 0.18, d, frame, -w / 2 + 0.08, y, 0);
    }
    addBox(g, w - 0.1, 0.1, d - 0.1, frame, 0, h - 0.02, 0);
    // door rods on one end (long axis end)
    const alongZ = d > w;
    const doorZ = alongZ ? d / 2 : 0, doorX = alongZ ? 0 : w / 2;
    for (let i = -1; i <= 1; i++) {
      if (alongZ) addCyl(g, 0.035, 0.035, h - 0.5, midMetal, i * w * 0.26, h / 2, d / 2 + 0.0, { seg: 6 });
      else addCyl(g, 0.035, 0.035, h - 0.5, midMetal, w / 2 + 0.0, h / 2, i * d * 0.26, { seg: 6 });
    }
    // hazard strip on lower long sides
    if (alongZ) {
      addPlane(g, 0.5, d * 0.7, hazardMat, w / 2 + 0.012, 0.5, 0, { ry: Math.PI / 2 });
      addPlane(g, 0.5, d * 0.7, hazardMat, -w / 2 - 0.012, 0.5, 0, { ry: -Math.PI / 2 });
    } else {
      addPlane(g, w * 0.7, 0.5, hazardMat, 0, 0.5, d / 2 + 0.012);
      addPlane(g, w * 0.7, 0.5, hazardMat, 0, 0.5, -d / 2 - 0.012, { ry: Math.PI });
    }
    if (label) {
      const ltex = makeLabelTexture(label, { fg: 'rgba(230,240,245,0.78)', size: 54, border: 'rgba(0,0,0,0)' });
      const lm = new THREE.MeshBasicMaterial({ map: ltex, transparent: true, opacity: 0.85 });
      if (alongZ) addPlane(g, 2.6, 0.65, lm, w / 2 + 0.015, h * 0.62, 0, { ry: Math.PI / 2 });
      else addPlane(g, 2.6, 0.65, lm, 0, h * 0.62, d / 2 + 0.015);
    }
    root.add(g);
    return g;
  }

  /* ================================================================== */
  /*  ZONE A — CHECKPOINT                                                */
  /* ================================================================== */
  addTruck(13.2, 15.2);
  addTower(-17.2, 28.0);

  // checkpoint booth (right side)
  {
    const g = new THREE.Group(); g.position.set(10.4, 0, 23.7);
    addBox(g, 3.2, 3.0, 2.9, wallDarkMat, 0, 1.5, 0, { cast: true, receive: true });
    addBox(g, 3.8, 0.2, 3.5, wallCapMat, 0, 3.1, 0, { cast: true });
    addBox(g, 2.2, 0.5, 1.6, midMetal, -0.1, 3.35, 0.2);
    // window facing west (-x) & south (+z)
    addPlane(g, 1.7, 0.95, glassMat, -1.615, 1.85, 0.15, { ry: -Math.PI / 2 });
    addBox(g, 0.08, 0.3, 1.9, warmLamp, -1.64, 2.45, 0.15);
    addPlane(g, 1.0, 0.6, warmLamp, 0.3, 2.05, 1.46);
    addBox(g, 3.35, 0.28, 3.06, hazardMat, 0, 0.32, 0);
    addBox(g, 0.3, 0.5, 0.12, amberEm, -1.3, 2.85, 1.42);
    addCyl(g, 0.035, 0.035, 1.6, darkMetal, 1.2, 4.1, -0.8, { seg: 5 });
    root.add(g);
    addCollider(10.4, 23.7, 1.62, 1.47, 3.2, 'booth');
    addPool(8.5, 23.7, 4.0, 0xffb057, 0.17);
    // booth sign
    const t = makeLabelTexture('CHECKPOINT 01', { size: 46, w: 640, h: 96 });
    addPlane(root, 2.7, 0.42, new THREE.MeshBasicMaterial({ map: t, transparent: true }), 10.4, 3.72, 23.7 + 1.78);
  }

  addBarrier(-5.2, 18.0, 3.2);
  addBarrier(5.4, 16.2, 3.2);
  addBarrier(0.2, 13.6, 2.6);
  addSandbags(-10.5, 21.8, 3.25);
  addCrateStack(2.25, 21.6, 1.35, '#46513c', '7G', 0.95, 0.08, 11);
  addCrateStack(-2.85, 15.85, 1.4, '#66573f', 'AMMO', 0, 0.02, 12);
  addCrateStack(-14.2, 13.8, 1.5, '#3d4a52', '7G', 1.0, -0.1, 14);
  addBarrel(-7.9, 28.9, 0x7a3b22);
  addBarrel(-8.75, 29.2, 0x3b5560);
  addCrateStack(16.8, 27.5, 1.3, '#66573f', '7G', 0, 0.2, 15);

  // courtyard lamps (poles just inside perimeter)
  addLamp(-20.4, 20.4, 1, warmLamp, 0xffa64d);
  addLamp(20.4, 22.6, -1, warmLamp, 0xffb057);
  addLamp(20.4, 6.2, -1, coolLamp, 0x5fd4ff);
  addLamp(-20.4, 8.0, 1, coolLamp, 0x62b6ff);
  addLamp(20.4, -13.8, -1, warmLamp, 0xff8a45);
  addLamp(-20.4, -14.5, 1, warmLamp, 0xff8a45);
  addLamp(20.4, -28.6, -1, redEm, 0xff5a45);

  /* ================================================================== */
  /*  ZONE B — RELAY DEPOT                                               */
  /* ================================================================== */
  addContainer(-12.2, 3.4, 2.72, 6.2, 2.75, '#1b626e', 21, 'OMNITRANS');
  addContainer(-12.25, 3.3, 2.72, 6.2, 2.7, '#8d4321', 22, '7G // CARGO', 2.75);
  addCollider(-12.2, 3.4, 1.42, 3.16, 5.45, 'container');
  addContainer(10.9, 1.2, 6.2, 2.72, 2.75, '#96451f', 23, 'HEAVY FREIGHT');
  addCollider(10.9, 1.2, 3.16, 1.42, 2.75, 'container');
  addContainer(-9.9, -6.7, 6.2, 2.65, 2.7, '#1c3d62', 24, 'ECHO LOGISTICS');
  addCollider(-9.9, -6.7, 3.16, 1.38, 2.7, 'container');
  addContainer(13.5, -7.1, 2.72, 5.2, 2.7, '#44535d', 25, 'SECTOR B');
  addCollider(13.5, -7.1, 1.42, 2.66, 2.7, 'container');

  // forklift
  {
    const g = new THREE.Group(); g.position.set(-3.6, 0, -0.6); g.rotation.y = 0.36;
    const yel = stdMat(0xd19a1c, { roughness: 0.55, metalness: 0.35 });
    addBox(g, 1.15, 0.6, 1.9, yel, 0, 0.66, 0.15, { cast: true });
    addBox(g, 0.95, 0.55, 0.7, darkMetal, 0, 1.2, 0.55, { cast: true });
    addBox(g, 0.95, 0.12, 0.55, darkMetal, 0, 1.52, 0.6);
    addBox(g, 0.85, 0.75, 0.12, darkMetal, 0, 1.08, 0.15);
    for (const sx of [-0.42, 0.42]) {
      addBox(g, 0.08, 2.3, 0.1, darkMetal, sx, 1.45, -0.86, { cast: true });
      addBox(g, 0.12, 0.08, 1.15, midMetal, sx, 0.32, -1.42);
    }
    addBox(g, 1.05, 0.1, 0.12, darkMetal, 0, 2.55, -0.86);
    for (const sx of [-0.62, 0.62]) for (const sz of [-0.55, 0.86]) addCyl(g, 0.25, 0.25, 0.22, tireMat, sx, 0.25, sz, { rz: Math.PI / 2, seg: 10 });
    addBox(g, 0.16, 0.1, 0.05, warmLamp, 0.36, 0.9, -0.86);
    addBox(g, 0.16, 0.1, 0.05, warmLamp, -0.36, 0.9, -0.86);
    addBox(g, 0.8, 0.16, 0.04, hazardMat, 0, 0.58, 1.11);
    root.add(g);
    addCollider(-3.6, -0.6, 0.72, 1.25, 2.45, 'forklift');
  }
  addCrateStack(2.5, 3.2, 1.5, '#3d4a52', '7G', 0.9, 0.05, 31);
  addCrateStack(-1.7, -4.65, 1.25, '#66573f', '7G', 0, 0.1, 32);
  addCrateStack(5.2, -5.6, 1.35, '#46513c', 'AMMO', 0, -0.06, 33);
  addBarrel(6.75, 6.15, 0x8a4a26);
  addBarrel(7.48, 6.42, 0x39525c);
  addBarrel(7.05, 6.95, 0x6f3824);
  addCollider(7.1, 6.5, 0.95, 0.72, 1.08, 'barrels', { low: true });
  addCrateStack(-5.2, 8.7, 1.05, '#3d4a52', '7G', 0, 0.3, 34);

  // overhead pipe rack & lamps across depot
  {
    addCyl(root, 0.16, 0.16, 39.5, darkMetal, 0, 4.55, -2.0, { rz: Math.PI / 2, seg: 8, cast: true });
    addCyl(root, 0.09, 0.09, 39.5, midMetal, 0.42, 4.42, -2.0, { rz: Math.PI / 2, seg: 6 });
    for (const x of [-14, -7, 0, 7, 14]) addBox(root, 0.16, 1.3, 0.16, darkMetal, x, 4.0, -2.0);
    for (const x of [-10.5, -3.5, 3.5, 10.5]) {
      addCyl(root, 0.025, 0.025, 0.5, darkMetal, x, 4.05, -2.0, { seg: 5 });
      addBox(root, 0.62, 0.13, 0.32, darkMetal, x, 3.82, -2.0);
      addBox(root, 0.5, 0.05, 0.24, coolLamp, x, 3.74, -2.0);
      addPool(x, -1.0, 4.2, 0x63cfff, 0.15);
    }
  }
  // wall signage
  {
    const t = makeLabelTexture('RELAY DEPOT // B-02', { size: 42, w: 720, h: 96 });
    addPlane(root, 4.4, 0.58, new THREE.MeshBasicMaterial({ map: t, transparent: true }), -21.98, 4.35, 0.8, { ry: Math.PI / 2 });
  }

  /* ================================================================== */
  /*  ZONE C — COMMAND                                                   */
  /* ================================================================== */
  // Command bunker
  {
    const g = new THREE.Group(); g.position.set(0, 0, 0);
    const bZ = -35.6;
    addBox(g, 26, 9.0, 8.6, wallDarkMat, 0, 4.5, bZ, { cast: true, receive: true });
    addBox(g, 28, 0.45, 10.4, wallCapMat, 0, 9.2, bZ + 0.4, { cast: true });
    // facade slab
    addBox(g, 21.5, 7.6, 0.6, wallMat, 0, 4.15, bZ + 4.5, { cast: true, receive: true });
    // fins
    for (const x of [-9.3, -6.5, 6.5, 9.3]) addBox(g, 0.5, 7.4, 0.95, wallCapMat, x, 4.15, bZ + 4.85, { cast: true });
    // side columns
    for (const sx of [-1, 1]) addBox(g, 1.1, 8.2, 1.1, wallDarkMat, sx * 10.2, 4.2, bZ + 4.72, { cast: true });
    // glowing window band
    for (const [x, w] of [[-7.9, 2.9], [-4.95, 2.0], [4.95, 2.0], [7.9, 2.9]]) {
      addPlane(g, w, 0.82, warmLamp, x, 6.55, bZ + 4.82);
      for (let i = 0; i < 3; i++) addBox(g, 0.08, 0.84, 0.08, darkMetal, x - w / 2 + (i + 0.5) * w / 3, 6.55, bZ + 4.86);
      addBox(g, w + 0.3, 0.12, 0.22, darkMetal, x, 6.02, bZ + 4.86);
    }
    // upper "COMMAND" band
    const t = makeSignTexture('COMMAND', 'BLACKSITE ECHO // SECTOR C', '#ff6a45');
    addPlane(g, 6.2, 0.92, new THREE.MeshBasicMaterial({ map: t, transparent: true }), 0, 5.2, bZ + 4.86);
    // blast door recess
    addBox(g, 5.4, 4.9, 0.35, trimMat, 0, 2.45, bZ + 4.9, { cast: true });
    addBox(g, 4.6, 4.35, 0.25, darkMetal, 0, 2.18, bZ + 5.05);
    for (const sx of [-1, 1]) {
      addBox(g, 2.1, 4.1, 0.2, stdMat(0x2a353d, { roughness: 0.45, metalness: 0.7 }), sx * 1.1, 2.1, bZ + 5.16);
      addBox(g, 0.07, 2.6, 0.06, redEm, sx * 1.1, 2.3, bZ + 5.28);
      addBox(g, 0.08, 4.3, 0.12, amberEm, sx * 2.36, 2.18, bZ + 5.25);
      addBox(g, 0.12, 4.3, 0.5, hazardMat, sx * 2.55, 2.18, bZ + 5.12);
    }
    addBox(g, 4.6, 0.3, 0.18, darkMetal, 0, 4.32, bZ + 5.24);
    addBox(g, 0.16, 0.72, 0.06, amberEm, 0, 4.32, bZ + 5.35);
    // steps
    addBox(g, 6.8, 0.18, 1.35, roadMetal, 0, 0.09, bZ + 5.72, { cast: true });
    addBox(g, 6.2, 0.16, 0.85, roadMetal, 0, 0.27, bZ + 5.42, { cast: true });
    addBox(g, 5.6, 0.16, 0.7, roadMetal, 0, 0.45, bZ + 5.16, { cast: true });
    addPlane(g, 6.8, 0.12, hazardMat, 0, 0.2, bZ + 6.4);
    // roof units
    addBox(g, 4.6, 0.9, 2.2, midMetal, -5.5, 9.55, bZ - 0.6);
    addBox(g, 3.2, 0.7, 1.8, darkMetal, 4.2, 9.5, bZ - 1.0);
    // comms mast
    addCyl(g, 0.14, 0.26, 6.5, darkMetal, -10.2, 12.4, bZ - 1.6, { seg: 8 });
    for (const y of [11.4, 13.0, 14.6]) {
      addBox(g, 2.4, 0.12, 0.12, darkMetal, -10.2, y, bZ - 1.6);
      addBox(g, 0.3, 0.3, 0.3, redEm, -10.2, y + 0.25, bZ - 1.55);
    }
    addBox(g, 0.32, 0.32, 0.32, redEm, -10.2, 15.75, bZ - 1.6);
    // radar dish
    addCyl(g, 0.22, 0.34, 1.5, darkMetal, 8.6, 10.1, bZ - 1.2, { seg: 8 });
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), stdMat(0x5c6b75, { roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide }));
    dish.position.set(8.6, 11.25, bZ - 1.2); dish.rotation.x = -1.0; dish.rotation.z = 0.3;
    g.add(dish);
    // roof beacons
    for (const [x, z] of [[-12.2, bZ + 4.6], [12.2, bZ + 4.6], [0, bZ + 4.6]]) addBox(g, 0.24, 0.24, 0.24, redEm, x, 9.6, z);
    // flag pole
    addCyl(g, 0.05, 0.05, 3.8, midMetal, 12.0, 11.0, bZ - 2.8, { seg: 5 });
    const flagTex = canvasTex(256, 128, (c, w, h) => {
      c.fillStyle = '#7a1c14'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#0c1116'; c.fillRect(0, h - 22, w, 22);
      c.strokeStyle = '#ffb347'; c.lineWidth = 8; c.beginPath(); c.arc(104, 56, 26, 0, TAU); c.stroke();
      c.beginPath(); c.moveTo(104, 14); c.lineTo(104, 98); c.moveTo(66, 56); c.lineTo(142, 56); c.stroke();
      c.fillStyle = '#ffb347'; c.beginPath(); c.arc(104, 56, 6, 0, TAU); c.fill();
    });
    addPlane(g, 2.5, 1.25, new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.9, side: THREE.DoubleSide }), 10.72, 12.25, bZ - 2.8);
    root.add(g);
    addCollider(0, bZ, 13.0, 4.3, 9.6, 'command');
    // steps collider (low cover right at the door)
    addCollider(0, bZ + 5.6, 3.4, 0.85, 0.62, 'steps', { low: true });
    // interior red glow
    const glow = new THREE.PointLight(0xff5a30, 42, 22, 2);
    glow.position.set(0, 4.6, -29.6);
    root.add(glow);
    addPool(0, -27.5, 7.5, 0xff5a35, 0.16);
  }

  // command zone props
  addBarrier(-5.6, -18.8, 3.2);
  addBarrier(5.6, -18.8, 3.2);
  addSandbags(-5.8, -26.2, 3.25);
  addSandbags(5.8, -26.2, 3.25);
  addCrateStack(0, -22.4, 1.5, '#3d4a52', '7G', 0.9, 0.03, 51);
  addCrateStack(-11.3, -20.4, 1.4, '#66573f', 'AMMO', 0, 0.12, 52);
  addCrateStack(11.3, -22.0, 1.3, '#46513c', '7G', 0, -0.08, 53);
  // generator
  {
    const g = new THREE.Group(); g.position.set(12.12, 0, -16.2);
    addBox(g, 2.5, 1.95, 2.0, stdMat(0x303b42, { roughness: 0.55, metalness: 0.55 }), 0, 0.98, 0, { cast: true, receive: true });
    addBox(g, 2.7, 0.16, 2.2, darkMetal, 0, 2.02, 0);
    for (let i = 0; i < 5; i++) addBox(g, 0.3, 0.06, 0.05, darkMetal, -0.85 + i * 0.4, 1.25, 1.01);
    addPlane(g, 0.75, 0.5, cyanEm, -0.65, 1.55, 1.02);
    addBox(g, 1.5, 0.35, 0.04, hazardMat, 0, 0.48, 1.01);
    addCyl(g, 0.14, 0.14, 1.4, darkMetal, 0.88, 2.7, -0.55, { seg: 8 });
    addBox(g, 0.45, 0.55, 0.04, amberEm, 0.7, 1.6, 1.03);
    root.add(g);
    addCollider(12.12, -16.2, 1.32, 1.05, 2.3, 'generator');
    addPool(10.0, -16.2, 3.6, 0x5fd4ff, 0.14);
  }
  // fuel tank
  {
    const g = new THREE.Group(); g.position.set(-14.4, 0, -28.7);
    const tankMat = stdMat(0x526873, { roughness: 0.5, metalness: 0.55 });
    addCyl(g, 0.95, 0.95, 4.4, tankMat, 0, 1.42, 0, { rz: Math.PI / 2, seg: 14, cast: true });
    for (const sx of [-1, 1]) addCyl(g, 0.99, 0.99, 0.12, midMetal, sx * 1.5, 1.42, 0, { rz: Math.PI / 2, seg: 14 });
    for (const sx of [-1.35, 1.35]) addBox(g, 0.28, 1.0, 1.5, darkMetal, sx, 0.5, 0, { cast: true });
    addPlane(g, 2.0, 0.36, hazardMat, 0, 1.42, 0.956);
    addBox(g, 0.38, 0.2, 0.05, amberEm, 0, 2.02, 0.66);
    addCyl(g, 0.09, 0.09, 0.6, darkMetal, 0.9, 2.5, 0, { seg: 6 });
    root.add(g);
    addCollider(-14.4, -28.7, 2.3, 1.05, 2.45, 'fueltank');
  }
  // command floodlights & accent
  {
    const t = makeLabelTexture('C-03 // COMMAND', { size: 44, w: 680, h: 96, fg: '#ffb347' });
    addPlane(root, 3.2, 0.45, new THREE.MeshBasicMaterial({ map: t, transparent: true }), -21.98, 3.4, -17.8, { ry: Math.PI / 2 });
  }

  /* ================================================================== */
  /*  LIGHTING                                                           */
  /* ================================================================== */
  // Point light accents (no shadows for performance)
  const glowA = new THREE.PointLight(0xffa64d, 46, 26, 2); glowA.position.set(-16.5, 5.1, 20.4); root.add(glowA);
  const glowA2 = new THREE.PointLight(0xffb45a, 34, 24, 2); glowA2.position.set(16.5, 5.1, 20.5); root.add(glowA2);
  const glowB = new THREE.PointLight(0x68d2ff, 44, 26, 2); glowB.position.set(-3.5, 3.7, -1.5); root.add(glowB);
  const glowB2 = new THREE.PointLight(0x59c7ff, 32, 24, 2); glowB2.position.set(10.5, 3.7, -1.5); root.add(glowB2);
  const glowC1 = new THREE.PointLight(0xff9b4d, 38, 24, 2); glowC1.position.set(-16.5, 5.1, -14.5); root.add(glowC1);
  const glowC2 = new THREE.PointLight(0xff744a, 32, 22, 2); glowC2.position.set(16.5, 5.1, -28.6); root.add(glowC2);

  return {
    root, colliders, gates, searchlights,
    gateTargets: [0, 1],
    // descriptors used by HUD / minimap
    rooms: [
      { key: 'A', label: 'CHECKPOINT', x: 0, z: 19.5 },
      { key: 'B', label: 'RELAY DEPOT', x: 0, z: -1 },
      { key: 'C', label: 'COMMAND', x: 0, z: -25 },
    ],
  };
}

/* Zone metadata used by the game logic */
export const ZONES = [
  {
    key: 'A', name: 'CHECKPOINT', title: 'CLEAR THE CHECKPOINT', sub: 'Neutralize hostiles in Sector A',
    bannerSub: 'Hostiles detected · Weapons free', x: 0, z: 19.5, radar: [0, 25, 6.5], total: 4,
  },
  {
    key: 'B', name: 'RELAY DEPOT', title: 'BREACH THE DEPOT', sub: 'Eliminate the QRF in Sector B',
    bannerSub: 'Gate 01 unlocked · Push north', x: 0, z: -1, radar: [-3, 10, 7.5], total: 6,
  },
  {
    key: 'C', name: 'COMMAND', title: 'ELIMINATE WARLORD VIPER', sub: 'High-value target · Sector C',
    bannerSub: 'All units · Lethal force authorized', x: 0, z: -25, radar: [-9, 13, 8], total: 5,
  },
];
