import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;

export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export function dampAngle(current, target, lambda, dt) {
  return current + angleDiff(current, target) * (1 - Math.exp(-lambda * dt));
}
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function easeOutCubic(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }
export function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function fmtScore(n) { return String(Math.max(0, Math.round(n))).padStart(6, '0'); }

/* ---------------- 3D helper factories ---------------- */
export function stdMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.18, ...opts });
}
export function basicMat(color, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, ...opts });
}
export function emissiveMat(color, intensity = 2.2, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(0.35),
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.35,
    metalness: 0.2,
    ...opts,
  });
}

export function addBox(parent, w, h, d, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.cast !== undefined ? opts.cast : false;
  mesh.receiveShadow = opts.receive !== undefined ? opts.receive : false;
  parent.add(mesh);
  return mesh;
}
export function addCyl(parent, rTop, rBottom, height, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, height, opts.seg || 10, 1, opts.open || false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.cast !== undefined ? opts.cast : false;
  mesh.receiveShadow = opts.receive !== undefined ? opts.receive : false;
  parent.add(mesh);
  return mesh;
}
export function addSphere(parent, radius, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.SphereGeometry(radius, opts.ws || 12, opts.hs || 8);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (opts.sx || opts.sy || opts.sz) mesh.scale.set(opts.sx || 1, opts.sy || 1, opts.sz || 1);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.cast !== undefined ? opts.cast : false;
  mesh.receiveShadow = opts.receive !== undefined ? opts.receive : false;
  parent.add(mesh);
  return mesh;
}
export function addPlane(parent, w, h, material, x = 0, y = 0, z = 0, opts = {}) {
  const geo = new THREE.PlaneGeometry(w, h, opts.segX || 1, opts.segY || 1);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (opts.rx !== undefined) mesh.rotation.x = opts.rx;
  if (opts.ry !== undefined) mesh.rotation.y = opts.ry;
  if (opts.rz !== undefined) mesh.rotation.z = opts.rz;
  mesh.castShadow = !!opts.cast;
  mesh.receiveShadow = !!opts.receive;
  parent.add(mesh);
  return mesh;
}
/** Box-like limb segment stretched between two points. */
export function addBeam(parent, a, b, thickness, material, depth = thickness) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, depth, len), material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

/* ---------------- deterministic RNG for textures ---------------- */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- collision / raycasting ---------------- */
/**
 * Colliders are axis-aligned boxes: { x, z, hx, hz, height, ... }
 * They extend from y=0 to y=height.
 */
export function resolveCircle(pos, radius, colliders, skipGates = false) {
  let hit = false;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.off) continue;
      if (skipGates && c.gate) continue;
      const minX = c.x - c.hx, maxX = c.x + c.hx;
      const minZ = c.z - c.hz, maxZ = c.z + c.hz;
      const nx = clamp(pos.x, minX, maxX);
      const nz = clamp(pos.z, minZ, maxZ);
      let dx = pos.x - nx, dz = pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          const push = radius - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          // center is inside the box: push out through the nearest face
          const pl = pos.x - minX, pr = maxX - pos.x, pt = pos.z - minZ, pb = maxZ - pos.z;
          const m = Math.min(pl, pr, pt, pb);
          if (m === pl) pos.x = minX - radius;
          else if (m === pr) pos.x = maxX + radius;
          else if (m === pt) pos.z = minZ - radius;
          else pos.z = maxZ + radius;
        }
        hit = true;
      }
    }
  }
  return hit;
}

/** Move a circle entity with substeps and boundary clamping. */
export function moveCircle(pos, vx, vz, dt, radius, colliders, bounds = { minX: -21.2, maxX: 21.2, minZ: -38.4, maxZ: 31.4 }) {
  const dx = vx * dt, dz = vz * dt;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.22));
  let collided = false;
  for (let s = 0; s < steps; s++) {
    pos.x += dx / steps;
    pos.z += dz / steps;
    if (resolveCircle(pos, radius, colliders)) collided = true;
    if (pos.x < bounds.minX) { pos.x = bounds.minX; collided = true; }
    if (pos.x > bounds.maxX) { pos.x = bounds.maxX; collided = true; }
    if (pos.z < bounds.minZ) { pos.z = bounds.minZ; collided = true; }
    if (pos.z > bounds.maxZ) { pos.z = bounds.maxZ; collided = true; }
  }
  return collided;
}

/** 2D ray vs AABB; returns distance or Infinity. */
export function rayAABB2D(ox, oz, dx, dz, minX, maxX, minZ, maxZ) {
  let tmin = 0, tmax = Infinity;
  if (Math.abs(dx) < 1e-9) {
    if (ox < minX || ox > maxX) return Infinity;
  } else {
    let t1 = (minX - ox) / dx, t2 = (maxX - ox) / dx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  if (Math.abs(dz) < 1e-9) {
    if (oz < minZ || oz > maxZ) return Infinity;
  } else {
    let t1 = (minZ - oz) / dz, t2 = (maxZ - oz) / dz;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  if (tmax < 0) return Infinity;
  return Math.max(tmin, 0);
}

/** World raycast against collider boxes (3D-aware via height). */
export function raycastWorld(origin, dir, maxDist, colliders) {
  let bestT = maxDist;
  let best = null;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.off) continue;
    let tmin = 0, tmax = bestT;
    // X slab
    if (Math.abs(dir.x) < 1e-9) {
      if (origin.x < c.x - c.hx || origin.x > c.x + c.hx) continue;
    } else {
      let t1 = (c.x - c.hx - origin.x) / dir.x, t2 = (c.x + c.hx - origin.x) / dir.x;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    // Z slab
    if (Math.abs(dir.z) < 1e-9) {
      if (origin.z < c.z - c.hz || origin.z > c.z + c.hz) continue;
    } else {
      let t1 = (c.z - c.hz - origin.z) / dir.z, t2 = (c.z + c.hz - origin.z) / dir.z;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin > tmax || tmax < 0) continue;
    // Y slab (box from 0 to height)
    const h = c.height ?? 3;
    if (Math.abs(dir.y) < 1e-9) {
      if (origin.y < 0 || origin.y > h) continue;
    } else {
      let t1 = (0 - origin.y) / dir.y, t2 = (h - origin.y) / dir.y;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin >= 0 && tmin < bestT) {
      bestT = tmin;
      best = c;
    }
  }
  if (best) {
    return {
      t: bestT,
      collider: best,
      point: new THREE.Vector3(origin.x + dir.x * bestT, origin.y + dir.y * bestT, origin.z + dir.z * bestT),
    };
  }
  return null;
}

/** Ray-sphere intersection; returns nearest t >= 0 or Infinity. */
export function raySphere(origin, dir, center, radius) {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  const t1 = -b - s;
  if (t1 >= 0) return t1;
  const t2 = -b + s;
  return t2 >= 0 ? t2 : Infinity;
}

/** Checks if a world point is inside any collider (for bullets / projectiles). */
export function pointHitsWorld(x, y, z, colliders, margin = 0) {
  if (y <= 0.002) return true;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.off) continue;
    if (x > c.x - c.hx - margin && x < c.x + c.hx + margin && z > c.z - c.hz - margin && z < c.z + c.hz + margin && y <= (c.height ?? 3)) return c;
  }
  return null;
}

/** 2D point-to-segment distance squared. */
export function distPointSegment2D(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const apx = px - ax, apz = pz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 1e-9 ? (apx * abx + apz * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const cx = ax + abx * t, cz = az + abz * t;
  return { d2: (px - cx) ** 2 + (pz - cz) ** 2, t };
}

export function disposeObject(obj) {
  obj.traverse?.((o) => {
    if (o.geometry) o.geometry.dispose();
  });
}
