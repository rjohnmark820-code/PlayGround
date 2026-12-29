import * as THREE from 'three';
import { stdMat, emissiveMat, addBox, addCyl, addSphere, addBeam } from './util.js';

/* ------------------------------------------------------------------ */
/*  Palettes                                                           */
/* ------------------------------------------------------------------ */
export const PALETTES = {
  player: {
    cloth: 0x172631, armor: 0x273a49, plate: 0x36505f, trim: 0x0e181f, pack: 0x1c2d39,
    visor: 0x66eeff, accent: 0xff8a1f, metal: 0x10161c, glove: 0x0e151b, boot: 0x0b1116,
    gun: 0x1a2128, gunLight: 0x36434e,
  },
  grunt: {
    cloth: 0x281f1d, armor: 0x4a2d27, plate: 0x5e3a30, trim: 0x1a1312, pack: 0x35221e,
    visor: 0xff5233, accent: 0xff7a2e, metal: 0x120f0e, glove: 0x171110, boot: 0x0f0c0b,
    gun: 0x18191c, gunLight: 0x34363a,
  },
  rusher: {
    cloth: 0x2c271c, armor: 0x5a4424, plate: 0x7c5a28, trim: 0x1c1810, pack: 0x3f301b,
    visor: 0xffd043, accent: 0xffc233, metal: 0x13110d, glove: 0x1a160f, boot: 0x110e0a,
    gun: 0x1b1b1a, gunLight: 0x3a3a36,
  },
  heavy: {
    cloth: 0x171b20, armor: 0x262e36, plate: 0x3b464f, trim: 0x0b0e11, pack: 0x1b2127,
    visor: 0xff3524, accent: 0xff4a2a, metal: 0x0c0f12, glove: 0x0d1013, boot: 0x090b0d,
    gun: 0x13161a, gunLight: 0x2e343b,
  },
};

/* ------------------------------------------------------------------ */
/*  Blob shadow                                                        */
/* ------------------------------------------------------------------ */
let _blobTex = null;
export function getBlobTexture() {
  if (_blobTex) return _blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.85)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  _blobTex = new THREE.CanvasTexture(c);
  return _blobTex;
}
export function makeBlobShadow(size = 1.55, opacity = 0.62) {
  const mat = new THREE.MeshBasicMaterial({ map: getBlobTexture(), transparent: true, opacity, depthWrite: false, color: 0x000000 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.035;
  mesh.renderOrder = 2;
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  Weapons                                                            */
/* ------------------------------------------------------------------ */
export function buildRifle(M, glowColor, muzzle) {
  const g = new THREE.Group();
  const dark = M.metal, body = M.gun, light = M.gunLight, accent = M.accent;
  // receiver
  addBox(g, 0.105, 0.15, 0.5, body, 0, 0.02, -0.2);
  addBox(g, 0.06, 0.035, 0.42, dark, 0, 0.112, -0.25);
  // handguard with vent slots
  addBox(g, 0.095, 0.115, 0.34, light, 0, 0.022, -0.6);
  for (let i = 0; i < 4; i++) addBox(g, 0.1, 0.018, 0.045, dark, 0, 0.045, -0.49 - i * 0.072);
  // barrel + muzzle brake
  addCyl(g, 0.024, 0.024, 0.36, dark, 0, 0.03, -0.92, { rx: Math.PI / 2, seg: 8 });
  addCyl(g, 0.044, 0.04, 0.12, dark, 0, 0.03, -1.08, { rx: Math.PI / 2, seg: 8 });
  addBox(g, 0.08, 0.022, 0.05, accent, 0, 0.075, -1.04);
  // stock
  addBox(g, 0.085, 0.13, 0.28, light, 0, 0.0, 0.18);
  addBox(g, 0.1, 0.2, 0.06, dark, 0, -0.015, 0.33);
  addBox(g, 0.075, 0.08, 0.12, body, 0, 0.0, 0.04);
  // grip
  addBox(g, 0.075, 0.17, 0.085, dark, 0, -0.12, 0.02, { rx: -0.2 });
  // magazine
  addBox(g, 0.075, 0.27, 0.13, accent, 0, -0.14, -0.23, { rx: -0.16 });
  addBox(g, 0.08, 0.05, 0.14, dark, 0, -0.275, -0.205, { rx: -0.16 });
  // foregrip
  addBox(g, 0.065, 0.15, 0.075, dark, 0, -0.09, -0.56, { rx: 0.14 });
  // holo sight
  addBox(g, 0.075, 0.07, 0.1, dark, 0, 0.16, -0.1);
  const lens = addBox(g, 0.062, 0.055, 0.012, emissiveMat(glowColor, 1.6), 0, 0.17, -0.152);
  lens.castShadow = false;
  // laser unit
  addBox(g, 0.035, 0.045, 0.14, dark, -0.068, 0.04, -0.62);
  addBox(g, 0.016, 0.016, 0.02, emissiveMat(glowColor, 2.4), -0.068, 0.04, -0.695);
  // side accents
  addBox(g, 0.012, 0.03, 0.2, accent, 0.054, 0.07, -0.22);
  addBox(g, 0.012, 0.03, 0.2, accent, -0.054, 0.07, -0.22);
  const mz = new THREE.Object3D();
  mz.position.set(0, 0.035, -1.15);
  g.add(mz);
  const ej = new THREE.Object3D();
  ej.position.set(0.06, 0.075, -0.18);
  g.add(ej);
  return { group: g, muzzle: mz, eject: ej };
}

export function buildPistol(M, glowColor) {
  const g = new THREE.Group();
  const dark = M.metal, body = M.gun, light = M.gunLight, accent = M.accent;
  addBox(g, 0.075, 0.12, 0.34, light, 0, 0.02, -0.1);
  addBox(g, 0.065, 0.05, 0.3, body, 0, 0.09, -0.1);
  addBox(g, 0.06, 0.16, 0.08, dark, 0, -0.09, 0.02, { rx: -0.24 });
  addBox(g, 0.07, 0.035, 0.075, dark, 0, -0.17, 0.035, { rx: -0.24 });
  addCyl(g, 0.022, 0.022, 0.08, dark, 0, 0.03, -0.3, { rx: Math.PI / 2, seg: 8 });
  addBox(g, 0.03, 0.045, 0.06, dark, 0, 0.125, -0.2);
  addBox(g, 0.02, 0.022, 0.012, emissiveMat(glowColor, 2.4), 0, 0.132, -0.232);
  addBox(g, 0.08, 0.02, 0.1, accent, 0, 0.045, -0.17);
  addBox(g, 0.078, 0.03, 0.06, accent, 0, -0.033, -0.1);
  const mz = new THREE.Object3D();
  mz.position.set(0, 0.03, -0.36);
  g.add(mz);
  const ej = new THREE.Object3D();
  ej.position.set(0.055, 0.11, -0.1);
  g.add(ej);
  return { group: g, muzzle: mz, eject: ej };
}

/* ------------------------------------------------------------------ */
/*  Soldier rig                                                        */
/* ------------------------------------------------------------------ */
export function createSoldier(palette, opts = {}) {
  const { player = false, heavy = false, type = 'grunt', scale = 1 } = opts;
  const M = {
    cloth: stdMat(palette.cloth, { roughness: 0.88, metalness: 0.05 }),
    armor: stdMat(palette.armor, { roughness: 0.58, metalness: 0.42 }),
    plate: stdMat(palette.plate, { roughness: 0.52, metalness: 0.48 }),
    trim: stdMat(palette.trim, { roughness: 0.8, metalness: 0.2 }),
    pack: stdMat(palette.pack, { roughness: 0.82, metalness: 0.14 }),
    visor: emissiveMat(palette.visor, 2.8, { roughness: 0.2, metalness: 0.1 }),
    accent: emissiveMat(palette.accent, 1.25, { roughness: 0.45, metalness: 0.3 }),
    accentMatte: stdMat(palette.accent, { roughness: 0.5, metalness: 0.25 }),
    metal: stdMat(palette.metal, { roughness: 0.4, metalness: 0.78 }),
    glove: stdMat(palette.glove, { roughness: 0.82, metalness: 0.08 }),
    boot: stdMat(palette.boot, { roughness: 0.85, metalness: 0.1 }),
    gun: stdMat(palette.gun, { roughness: 0.46, metalness: 0.72 }),
    gunLight: stdMat(palette.gunLight, { roughness: 0.5, metalness: 0.62 }),
    visorGlow: emissiveMat(palette.visor, 1.6, { roughness: 0.2 }),
  };

  const group = new THREE.Group();
  group.name = player ? 'player-model' : `enemy-${type}`;

  /* ---------------- legs ---------------- */
  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(0.17 * side, 0.95, 0);
    const thigh = addBox(leg, 0.225, 0.45, 0.25, M.cloth, 0, -0.22, 0);
    addBox(leg, 0.2, 0.15, 0.09, M.plate, 0, -0.2, -0.135);
    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    addBox(knee, 0.18, 0.4, 0.21, M.cloth, 0, -0.2, 0.005);
    addBox(knee, 0.17, 0.22, 0.08, M.armor, 0, -0.2, -0.12);
    addBox(knee, 0.2, 0.15, 0.34, M.boot, 0, -0.43, -0.06);
    addBox(knee, 0.21, 0.05, 0.37, M.trim, 0, -0.5, -0.06);
    leg.add(knee);
    return { leg, thigh, knee };
  }
  const lLegRig = makeLeg(-1);
  const rLegRig = makeLeg(1);
  group.add(lLegRig.leg, rLegRig.leg);

  /* ---------------- torso ---------------- */
  const torso = new THREE.Group();
  torso.position.set(0, 0.95, 0);
  group.add(torso);

  // waist / abdomen
  addBox(torso, 0.48, 0.22, 0.3, M.cloth, 0, 0.08, 0);
  addBox(torso, 0.44, 0.24, 0.28, M.armor, 0, 0.25, 0);
  addBox(torso, 0.5, 0.08, 0.32, M.trim, 0, 0.13, 0); // belt
  addBox(torso, 0.09, 0.1, 0.08, M.metal, 0.19, 0.13, -0.14);
  addBox(torso, 0.1, 0.12, 0.09, M.pack, -0.2, 0.12, -0.13);
  // chest
  addBox(torso, 0.66, 0.46, 0.36, M.armor, 0, 0.53, 0);
  addBox(torso, 0.5, 0.34, 0.085, M.plate, 0, 0.55, -0.2);
  addBox(torso, 0.5, 0.38, 0.1, M.plate, 0, 0.55, 0.2);
  // mag pouches
  for (let i = -1; i <= 1; i++) addBox(torso, 0.115, 0.15, 0.085, M.pack, i * 0.145, 0.4, -0.24);
  // collar
  addCyl(torso, 0.13, 0.16, 0.11, M.trim, 0, 0.8, 0, { seg: 8 });
  // shoulder pads
  addBox(torso, 0.25, 0.22, 0.34, M.plate, 0.43, 0.68, 0, { rz: -0.18 });
  addBox(torso, 0.25, 0.22, 0.34, M.plate, -0.43, 0.68, 0, { rz: 0.18 });
  // chest leds
  addBox(torso, 0.12, 0.035, 0.02, M.visor, -0.12, 0.63, -0.252);
  addBox(torso, 0.05, 0.035, 0.02, M.accent, 0.05, 0.63, -0.252);
  addBox(torso, 0.05, 0.035, 0.02, M.accent, 0.13, 0.63, -0.252);
  // backpack
  const pack = addBox(torso, 0.44, 0.46, 0.2, M.pack, 0, 0.55, 0.34);
  addBox(torso, 0.34, 0.16, 0.05, M.armor, 0, 0.63, 0.46);
  addBox(torso, 0.2, 0.05, 0.02, M.visor, 0, 0.47, 0.462);
  // antenna
  addCyl(torso, 0.012, 0.012, 0.52, M.metal, 0.17, 1.0, 0.39, { seg: 5 });
  addBox(torso, 0.045, 0.045, 0.045, M.visor, 0.17, 1.27, 0.39);

  if (heavy) {
    // extra heavy armor plating & reactor
    addBox(torso, 0.76, 0.24, 0.46, M.plate, 0, 0.7, 0);
    addBox(torso, 0.2, 0.2, 0.1, M.plate, 0.58, 0.82, 0, { rz: -0.26 });
    addBox(torso, 0.2, 0.2, 0.1, M.plate, -0.58, 0.82, 0, { rz: 0.26 });
    addBox(torso, 0.3, 0.16, 0.08, M.trim, 0, 0.46, -0.255);
    const core = addBox(torso, 0.13, 0.11, 0.035, M.visor, 0, 0.46, -0.3);
    core.castShadow = false;
    addBox(torso, 0.14, 0.06, 0.06, M.pack, 0.52, 0.2, -0.1);
  }

  /* ---------------- head ---------------- */
  const head = new THREE.Group();
  head.position.set(0, 0.88, 0);
  torso.add(head);
  addCyl(head, 0.085, 0.1, 0.12, M.cloth, 0, -0.03, 0, { seg: 8 });
  addBox(head, 0.3, 0.24, 0.27, M.cloth, 0, 0.07, 0.01); // balaclava
  addSphere(head, 0.235, M.armor, 0, 0.13, 0.025, { ws: 14, hs: 10, sy: 0.95, sz: 1.08 }); // helmet dome
  addBox(head, 0.34, 0.095, 0.34, M.plate, 0, 0.21, 0.015); // helmet top ridge
  addBox(head, 0.29, 0.07, 0.08, M.trim, 0, 0.085, -0.145); // brow
  const visor = addBox(head, 0.255, 0.075, 0.055, M.visor, 0, 0.063, -0.178);
  visor.castShadow = false;
  addBox(head, 0.24, 0.11, 0.09, M.plate, 0, -0.035, -0.15); // jaw guard / mask
  addBox(head, 0.17, 0.035, 0.03, M.trim, 0, -0.04, -0.202);
  // side rails / headset
  addCyl(head, 0.075, 0.075, 0.06, M.metal, 0.225, 0.07, 0.01, { rz: Math.PI / 2, seg: 8 });
  addCyl(head, 0.075, 0.075, 0.06, M.metal, -0.225, 0.07, 0.01, { rz: Math.PI / 2, seg: 8 });
  if (player) {
    // commander crest + side light
    addBox(head, 0.07, 0.05, 0.32, M.accentMatte, 0, 0.285, 0.02);
    addBox(head, 0.03, 0.03, 0.05, M.visor, -0.235, 0.12, -0.06);
  }
  if (heavy) {
    // horn-like crest plates
    addBox(head, 0.07, 0.12, 0.34, M.plate, 0.13, 0.3, 0.02, { rz: -0.2 });
    addBox(head, 0.07, 0.12, 0.34, M.plate, -0.13, 0.3, 0.02, { rz: 0.2 });
    addBox(head, 0.3, 0.035, 0.06, M.visor, 0, 0.0, -0.2);
  }
  if (type === 'rusher') {
    addBox(head, 0.37, 0.07, 0.2, M.accentMatte, 0, 0.26, 0.05);
  }

  /* ---------------- arms + weapons ---------------- */
  const aim = new THREE.Group();
  aim.position.set(0, 0.57, 0);
  torso.add(aim);

  const rifle = buildRifle(M, player ? palette.visor : palette.visor, M);
  rifle.group.position.set(0.2, -0.16, -0.3);
  aim.add(rifle.group);
  if (heavy) rifle.group.scale.set(1.22, 1.22, 1.22);
  if (type === 'rusher') {
    // drum magazine
    addCyl(rifle.group, 0.0, 0, 0, M.metal, 0, 0, 0); // no-op placeholder to keep group order
    addCyl(rifle.group, 0.11, 0.11, 0.1, M.metal, 0, -0.17, -0.3, { rz: Math.PI / 2, seg: 10 });
  }

  const pistol = buildPistol(M, palette.visor);
  pistol.group.position.set(0.19, -0.12, -0.47);
  pistol.group.visible = false;
  aim.add(pistol.group);

  // Arms (static beams from shoulders to weapon grips)
  const shR = new THREE.Vector3(0.43, 0.01, 0.01);
  const elR = new THREE.Vector3(0.41, -0.14, -0.15);
  const haR = new THREE.Vector3(0.215, -0.24, -0.29);
  const shL = new THREE.Vector3(-0.43, 0.01, 0.01);
  const elL = new THREE.Vector3(-0.2, -0.1, -0.42);
  const haL = heavy ? new THREE.Vector3(0.16, -0.2, -0.84) : new THREE.Vector3(0.175, -0.21, -0.82);
  // right arm
  addBeam(aim, shR, elR, 0.155, M.cloth, 0.16);
  addSphere(aim, 0.085, M.armor, elR.x, elR.y, elR.z, { ws: 8, hs: 6 });
  addBeam(aim, elR, haR, 0.135, M.armor, 0.14);
  addSphere(aim, 0.08, M.glove, haR.x, haR.y, haR.z, { ws: 8, hs: 6 });
  // left arm
  addBeam(aim, shL, elL, 0.155, M.cloth, 0.16);
  addSphere(aim, 0.085, M.armor, elL.x, elL.y, elL.z, { ws: 8, hs: 6 });
  addBeam(aim, elL, haL, 0.135, M.armor, 0.14);
  addSphere(aim, 0.08, M.glove, haL.x, haL.y, haL.z, { ws: 8, hs: 6 });
  if (player) {
    // orange team band on left upper arm
    const band = addBeam(aim, new THREE.Vector3(-0.385, -0.015, -0.075), new THREE.Vector3(-0.295, -0.065, -0.23), 0.17, M.accentMatte, 0.175);
    band.castShadow = false;
  }

  // optional knee pads / thigh pouch for player
  if (player) {
    addBox(torso, 0.16, 0.18, 0.08, M.pack, 0.3, 0.18, -0.02, { rz: 0.08 });
    addBox(torso, 0.04, 0.2, 0.05, M.pack, 0.4, 0.18, -0.03);
  }

  group.scale.setScalar(scale);

  return {
    group, torso, head, aim, rifle, pistol, M,
    legs: { left: lLegRig.leg, right: rLegRig.leg, leftKnee: lLegRig.knee, rightKnee: rLegRig.knee },
    activeWeapon: 'rifle',
  };
}

/** Switch model's visible weapon. */
export function setRigWeapon(rig, which) {
  rig.activeWeapon = which;
  rig.rifle.group.visible = which === 'rifle';
  rig.pistol.group.visible = which === 'pistol';
}

/** Returns the world-space muzzle position for the active weapon. */
export function getMuzzleWorld(rig, out = new THREE.Vector3()) {
  const anchor = rig.activeWeapon === 'pistol' ? rig.pistol.muzzle : rig.rifle.muzzle;
  return anchor.getWorldPosition(out);
}
export function getEjectWorld(rig, out = new THREE.Vector3()) {
  const anchor = rig.activeWeapon === 'pistol' ? rig.pistol.eject : rig.rifle.eject;
  return anchor.getWorldPosition(out);
}
