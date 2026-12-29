/* BREACH POINT — gameplay loop, squad & suspect AI, combat, input, mission lifecycle */
(function () {
  'use strict';
  const B = window.BP;
  const { D, C, S, A, app, el, view, TS, TAU, clamp, ICON } = B;
  const ctx = el.ctx;
  const SOLID = C.SOLID_CHARS;

  const OP_R = 12.5;
  const VIS_PERIOD = 0.06;
  let lastTime = performance.now();
  let miniAcc = 0;

  /* =====================================================================
     COLLISION / MOVEMENT
     ===================================================================== */
  function solidAt(g, cx, cy) {
    if (!C.inBounds(g, cx, cy)) return true;
    const ch = g.tiles[cy][cx];
    if (ch === '#' || ch === '~' || SOLID.has(ch)) return true;
    if (ch === 'D') {
      const d = g.doorGrid[cy][cx];
      return !d || d.open < 0.5;
    }
    return false;
  }

  function canOccupy(g, x, y, r) {
    if (x < r || y < r || x > g.worldW - r || y > g.worldH - r) return false;
    const x0 = Math.floor((x - r) / TS), x1 = Math.floor((x + r) / TS);
    const y0 = Math.floor((y - r) / TS), y1 = Math.floor((y + r) / TS);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (!solidAt(g, cx, cy)) continue;
        const rx = cx * TS, ry = cy * TS;
        const px = clamp(x, rx, rx + TS), py = clamp(y, ry, ry + TS);
        const dx = x - px, dy = y - py;
        if (dx * dx + dy * dy < r * r - 0.01) return false;
      }
    }
    return true;
  }

  function openDoor(g, d, quietly) {
    if (d.target >= 1) return;
    d.target = 1;
    if (g.time - g.doorSoundT > 0.09) {
      g.doorSoundT = g.time;
      A.door();
    }
    if (!quietly) alertNoise(g, (d.cx + 0.5) * TS, (d.cy + 0.5) * TS, 2.1, true);
  }

  function openDoorsNear(g, x, y, radius) {
    const th = radius + TS * 1.38;
    const th2 = th * th;
    for (const d of g.doors) {
      if (d.target >= 1 || d.open >= 0.52) continue;
      const dx = (d.cx + 0.5) * TS - x, dy = (d.cy + 0.5) * TS - y;
      if (dx * dx + dy * dy < th2) openDoor(g, d, false);
    }
  }

  /* Move an entity along its path. Returns { dist, dir, stuck }. */
  function moveAlong(g, ent, dt, speed, radius) {
    if (!ent.path || !ent.path.length) return { dist: 0, dir: null, stuck: false };
    let remaining = speed * dt;
    let guard = 0;
    const sx = ent.x, sy = ent.y;
    let dir = null;
    while (remaining > 0.01 && ent.path.length && guard++ < 5) {
      const p = ent.path[0];
      const dx = p.x - ent.x, dy = p.y - ent.y, d = Math.hypot(dx, dy);
      if (d < 3.5) { ent.path.shift(); continue; }
      const step = Math.min(remaining, d);
      const ux = dx / d, uy = dy / d;
      dir = Math.atan2(dy, dx);
      openDoorsNear(g, ent.x, ent.y, radius);
      const nx = ent.x + ux * step, ny = ent.y + uy * step;
      if (canOccupy(g, nx, ny, radius)) {
        ent.x = nx; ent.y = ny; remaining -= step;
      } else if (canOccupy(g, nx, ent.y, radius)) {
        ent.x = nx; remaining -= step;
      } else if (canOccupy(g, ent.x, ny, radius)) {
        ent.y = ny; remaining -= step;
      } else {
        break;
      }
    }
    const moved = Math.hypot(ent.x - sx, ent.y - sy);
    if (ent.path && ent.path.length) {
      const p = ent.path[0];
      const d = Math.hypot(p.x - ent.x, p.y - ent.y);
      if (d > 2) dir = Math.atan2(p.y - ent.y, p.x - ent.x);
    }
    return { dist: moved, dir, stuck: moved < 0.01 };
  }

  /* =====================================================================
     EFFECTS
     ===================================================================== */
  function addFloat(g, x, y, text, color, size) {
    g.floatTexts.push({ x, y, text, color: color || '#fff', size: size || 14, life: 1.15, maxLife: 1.15, vy: 26 });
    if (g.floatTexts.length > 24) g.floatTexts.shift();
  }

  function addTracer(g, x1, y1, x2, y2, color, width, life) {
    g.tracers.push({ x1, y1, x2, y2, color, width: width || 1.8, life: life || 0.11, maxLife: life || 0.11 });
    if (g.tracers.length > 90) g.tracers.shift();
  }

  function addParticles(g, x, y, n, opt) {
    opt = opt || {};
    const maxLife = opt.maxLife || 0.35;
    const colors = Array.isArray(opt.color) ? opt.color : [opt.color || '#ffd98a'];
    for (let i = 0; i < n; i++) {
      const a = opt.angle !== undefined ? opt.angle + (Math.random() - 0.5) * (opt.spread || 1.2) : Math.random() * TAU;
      const sp = (opt.speed || 70) * (0.35 + Math.random() * 0.9);
      g.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: maxLife * (0.6 + Math.random() * 0.45), maxLife,
        size: (opt.size || 2.4) * (0.6 + Math.random() * 0.8),
        color: colors[i % colors.length], glow: !!opt.glow, shrink: opt.shrink !== false,
        alpha: opt.alpha || 1, drag: opt.drag || 3.2
      });
    }
    if (g.particles.length > 360) g.particles.splice(0, g.particles.length - 360);
  }

  function addDecal(g, decal) {
    g.decals.push(decal);
    if (g.decals.length > 70) g.decals.shift();
  }

  function updateEffects(g, dt) {
    if (g.flashFx > 0) {
      g.flashFx = Math.max(0, g.flashFx - dt * 2.25);
      const o = g.flashFx * g.flashFx * 0.92;
      el.flashLayer.style.opacity = o < 0.004 ? '0' : o.toFixed(3);
    }
    for (let i = g.particles.length - 1; i >= 0; i--) {
      const p = g.particles[i];
      p.life -= dt;
      if (p.life <= 0) { g.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp; p.vy *= damp;
    }
    for (let i = g.tracers.length - 1; i >= 0; i--) {
      g.tracers[i].life -= dt;
      if (g.tracers[i].life <= 0) g.tracers.splice(i, 1);
    }
    for (let i = g.floatTexts.length - 1; i >= 0; i--) {
      const f = g.floatTexts[i];
      f.life -= dt; f.y -= f.vy * dt;
      if (f.life <= 0) g.floatTexts.splice(i, 1);
    }
    for (let i = g.flashRings.length - 1; i >= 0; i--) {
      g.flashRings[i].life -= dt;
      if (g.flashRings[i].life <= 0) g.flashRings.splice(i, 1);
    }
  }

  /* =====================================================================
     VISION / SPOTTING
     ===================================================================== */
  function updateSpotting(g) {
    const ops = g.operators.filter(o => o.state === 'alive');
    for (const en of g.enemies) {
      if (en.state === 'dead') { en.spottedTimer = 0; continue; }
      let seen = false;
      for (const op of ops) {
        if (C.dist(op.x, op.y, en.x, en.y) <= 13.2 * TS && C.hasLOS(g, op.x, op.y, en.x, en.y)) { seen = true; break; }
      }
      if (seen) en.spottedTimer = Math.max(en.spottedTimer, 0.8);
    }
    for (const h of g.hostages) {
      if (h.seen) continue;
      for (const op of ops) {
        if (C.dist(op.x, op.y, h.x, h.y) <= 13.2 * TS && C.hasLOS(g, op.x, op.y, h.x, h.y)) { h.seen = true; break; }
      }
    }
    for (const it of g.intelItems) {
      if (it.seen) continue;
      for (const op of ops) {
        if (C.dist(op.x, op.y, it.x, it.y) <= 13.2 * TS && C.hasLOS(g, op.x, op.y, it.x, it.y)) { it.seen = true; break; }
      }
    }
  }

  /* =====================================================================
     ALERT SYSTEM
     ===================================================================== */
  function markContact(g) {
    g.lastContactT = g.time;
    if (g.alertLevel !== 'contact') {
      g.alertLevel = 'contact';
      A.alarm();
      B.radio('TOC: Contact! Shots fired inside the structure.', 'hostile', 'TOC');
    }
  }

  function becomeAlert(g, en, x, y, delayed) {
    if (!en || en.state === 'dead' || en.state === 'stunned') return;
    const wasIdle = en.state !== 'alert';
    en.state = 'alert';
    en.alertState = true;
    en.lastSeen = { x, y };
    en.reactT = 0;
    en.burstLeft = 0;
    en.path = [];
    en.repathT = 0.3;
    en.nextShotT = g.time + (delayed ? 0.65 : 0.32) + Math.random() * 0.22;
    en.callT = g.time + (delayed ? 2.0 : 0.9) + Math.random() * 1.2;
    en.searchT = g.time;
    if (wasIdle) {
      markContact(g);
    }
  }

  function callAllies(g, caller) {
    const lx = caller.lastSeen ? caller.lastSeen.x : caller.x;
    const ly = caller.lastSeen ? caller.lastSeen.y : caller.y;
    for (const en of g.enemies) {
      if (en === caller || en.state !== 'idle') continue;
      if (C.dist(en.x, en.y, caller.x, caller.y) <= 6.5 * TS) {
        becomeAlert(g, en, lx, ly, true);
      }
    }
    caller.callT = g.time + 6.5;
  }

  /* Gunfire / door noise. Returns true if any suspect reacted. */
  function alertNoise(g, x, y, radiusTiles, quiet) {
    let any = false;
    const r = radiusTiles * TS;
    for (const en of g.enemies) {
      if (en.state === 'dead' || en.state === 'stunned') continue;
      if (C.dist(x, y, en.x, en.y) > r) continue;
      if (en.state === 'idle') {
        becomeAlert(g, en, x, y, true);
        any = true;
      } else if (en.state === 'alert' && !quiet) {
        en.lastSeen = { x, y };
        any = true;
      }
    }
    if (any) g.lastContactT = g.time;
    return any;
  }

  function noiseRadius(kind) {
    if (kind === 'smg') return 4.2;
    if (kind === 'shotgun') return 10.5;
    if (kind === 'dmr') return 11.5;
    return 8.3;
  }

  function updateAlertState(g) {
    const since = g.time - g.lastContactT;
    if (g.alertLevel === 'contact') {
      if (since > 6.5) {
        g.alertLevel = 'search';
        B.radio('TOC: Suspects are searching the area. Stay sharp.', 'amber', 'TOC');
      }
    } else if (g.alertLevel === 'search') {
      if (since > 13.5) {
        g.alertLevel = 'stealth';
        B.radio('TOC: No movement. You are dark again.', '', 'TOC');
      }
    }
  }

  /* =====================================================================
     COMBAT
     ===================================================================== */
  function pickTarget(g, op) {
    const range = op.weapon.range * TS;
    let best = null, bestScore = Infinity;
    for (const en of g.enemies) {
      if (en.state === 'dead') continue;
      const d = C.dist(op.x, op.y, en.x, en.y);
      if (d > range) continue;
      if (!C.hasLOS(g, op.x, op.y, en.x, en.y)) continue;
      let score = d;
      if (en.state === 'alert') score -= 150;
      else if (en.state === 'stunned') score += 90;
      if (op.focus === en) score -= 1000;
      if (score < bestScore) { bestScore = score; best = en; }
    }
    return best;
  }

  function startReload(op) {
    if (!op || op.state !== 'alive' || op.reloading || op.ammo >= op.mag) return false;
    op.reloading = true;
    op.reloadT = op.weapon.reload;
    A.reload();
    return true;
  }

  function fireOperatorShot(g, op, target) {
    const w = op.weapon;
    op.ammo--;
    op.cooldown = w.interval;
    op.muzzle = 0.06;
    g.stats.shots++;
    if (op.stats) op.stats.shots++;
    A.shoot(w.sound);
    g.cam.shake = Math.max(g.cam.shake, w.sound === 'shotgun' ? 0.5 : (w.sound === 'dmr' ? 0.42 : 0.14));
    alertNoise(g, op.x, op.y, noiseRadius(op.weaponKind), false);

    const baseAng = Math.atan2(target.y - op.y, target.x - op.x);
    const muzzle = S.muzzleWorld(op);
    const maxRange = w.range * TS;
    let hitsAny = false;
    const spreadRad = w.spread * Math.PI / 180;

    for (let i = 0; i < w.pellets; i++) {
      const ang = baseAng + C.gauss() * spreadRad;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const wallD = C.castRay(g, op.x / TS, op.y / TS, ang, w.range + 1) * TS;
      let bestEn = null, bestD = Infinity;
      const lim = Math.min(maxRange, wallD + 5);
      for (const en of g.enemies) {
        if (en.state === 'dead') continue;
        const rx = en.x - op.x, ry = en.y - op.y;
        const along = rx * ca + ry * sa;
        if (along < 0 || along > maxRange + 10) continue;
        const perp = Math.abs(-rx * sa + ry * ca);
        if (perp > (en.heavy ? 15.5 : 13.2)) continue;
        if (along > lim) continue;
        if (!C.hasLOS(g, op.x, op.y, en.x, en.y)) continue;
        if (along < bestD) { bestD = along; bestEn = en; }
      }
      const endD = bestEn ? bestD : Math.min(wallD, maxRange);
      const ex = op.x + ca * endD, ey = op.y + sa * endD;
      addTracer(g, muzzle.x, muzzle.y, ex, ey, 'rgba(255,228,155,ALPHA)', w.pellets > 1 ? 1.3 : 1.9, w.pellets > 1 ? 0.09 : 0.12);
      if (bestEn) {
        let dmg = w.dmg * (0.9 + Math.random() * 0.2);
        if (op.weaponKind === 'shotgun') dmg *= clamp(1.35 - bestD / (maxRange * 1.5), 0.4, 1.15);
        applyEnemyDamage(g, bestEn, dmg, op, ang, ex, ey);
        hitsAny = true;
      } else if (endD > 8 && Math.random() < 0.4) {
        addParticles(g, ex, ey, 2, { color: ['#ffd98a', '#fff2c4'], speed: 55, size: 1.5, maxLife: 0.2, glow: true, angle: ang + Math.PI, spread: 1.3 });
      }
    }
    if (hitsAny) {
      g.stats.hits++;
      if (op.stats) op.stats.hits++;
    }
  }

  function applyEnemyDamage(g, en, dmg, op, ang, ex, ey) {
    if (en.state === 'dead') return;
    dmg = Math.max(1, dmg);
    en.hp -= dmg;
    en.hitFlash = 0.12;
    en.spottedTimer = Math.max(en.spottedTimer, 0.9);
    if (Math.random() < 0.55) A.hit();
    addParticles(g, ex, ey, 3, { color: ['#b3202d', '#e04755', '#7d1520'], speed: 78, size: 2.1, maxLife: 0.32, angle: ang, spread: 1.0 });
    if (en.hp <= 0) { killEnemy(g, en, op); return; }
    if (en.state === 'idle') {
      becomeAlert(g, en, op.x, op.y, true);
    } else if (en.lastSeen) {
      en.lastSeen = { x: op.x, y: op.y };
    }
    en.searchT = g.time;
  }

  function killEnemy(g, en, op) {
    en.hp = 0;
    en.state = 'dead';
    en.alertState = false;
    en.burstLeft = 0;
    en.path = [];
    en.lastSeen = null;
    en.spottedTimer = 0;
    en.stunT = 0;
    g.stats.kills++;
    if (op) {
      if (op.stats) op.stats.kills++;
      if (op.targetEnemy === en) op.targetEnemy = null;
      if (op.focus === en) op.focus = null;
    }
    addDecal(g, {
      type: 'blood', x: en.x + (Math.random() - 0.5) * 8, y: en.y + (Math.random() - 0.5) * 8,
      r: en.heavy ? 21 : 16, alpha: 0.46, rot: Math.random() * TAU, seed: Math.random()
    });
    addParticles(g, en.x, en.y, 10, { color: ['#b3202d', '#e04755', '#961823'], speed: 95, size: 2.6, maxLife: 0.45 });
    addFloat(g, en.x, en.y - 22, en.heavy ? 'HEAVY DOWN' : 'DOWN', '#ff8b96', en.heavy ? 16 : 13);
    if (en.heavy || g.time - g.lastKillRadio > 1.4) {
      g.lastKillRadio = g.time;
      B.radio((op ? op.code : 'TOC') + ': Suspect down.', 'hostile', op ? op.code : 'TOC');
    }
  }

  function applyOperatorDamage(g, op, dmg, en, ang) {
    if (op.state !== 'alive') return;
    dmg = Math.max(1, dmg);
    op.hp = Math.max(0, op.hp - dmg);
    op.hitFlash = 0.16;
    addParticles(g, op.x, op.y, 4, { color: ['#ff6b78', '#ffd0d5', '#c33a48'], speed: 85, size: 2, maxLife: 0.32, angle: ang, spread: 0.9 });
    addFloat(g, op.x, op.y - 25, '-' + Math.round(dmg), '#ff8b96', 12);
    A.hurt();
    g.cam.shake = Math.max(g.cam.shake, 0.45);
    if (op.hp <= 0) {
      op.state = 'down';
      op.selected = false;
      op.path = [];
      op.dest = null;
      op.targetEnemy = null;
      op.focus = null;
      op.reloading = false;
      op.reloadT = 0;
      op.stunT = 0;
      g.stats.opsDown++;
      addDecal(g, { type: 'blood', x: op.x, y: op.y, r: 17, alpha: 0.42, rot: Math.random() * TAU, seed: Math.random() });
      addParticles(g, op.x, op.y, 8, { color: ['#b3202d', '#e04755'], speed: 80, size: 2.4, maxLife: 0.45 });
      B.radio('TOC: Officer down! ' + op.code + ' ' + op.name + ' is out of action.', 'hostile', 'TOC');
      if (g.aim.active && g.aim.opId === op.id) {
        const other = g.operators.find(o => o.state === 'alive');
        if (other) g.aim.opId = other.id; else cancelAim(g);
      }
      if (!g.operators.some(o => o.state === 'alive' && o.selected)) {
        const next = g.operators.find(o => o.state === 'alive');
        if (next) next.selected = true;
      }
    }
  }

  function enemyFire(g, en, target) {
    const range = 11 * TS;
    const spread = en.heavy ? 0.105 : 0.135;
    const ang = Math.atan2(target.y - en.y, target.x - en.x) + C.gauss() * spread;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const wallD = C.castRay(g, en.x / TS, en.y / TS, ang, range / TS + 1.5) * TS;
    const maxD = Math.min(range, wallD);
    let hitOp = null, hitD = Infinity;
    for (const op of g.operators) {
      if (op.state !== 'alive') continue;
      const rx = op.x - en.x, ry = op.y - en.y;
      const along = rx * ca + ry * sa;
      if (along < 0 || along > maxD) continue;
      const perp = Math.abs(-rx * sa + ry * ca);
      if (perp > 14.2) continue;
      if (!C.hasLOS(g, en.x, en.y, op.x, op.y)) continue;
      if (along < hitD) { hitD = along; hitOp = op; }
    }
    en.muzzle = 0.07;
    en.lastShotT = g.time;
    g.lastContactT = g.time;
    const endD = hitOp ? hitD : maxD;
    const x1 = en.x + ca * 16, y1 = en.y + sa * 16;
    const x2 = en.x + ca * endD, y2 = en.y + sa * endD;
    addTracer(g, x1, y1, x2, y2, 'rgba(255,120,110,ALPHA)', en.heavy ? 2.3 : 1.7, 0.1);
    addParticles(g, x1, y1, 2, { color: ['#ffd08a', '#ff9d6b'], speed: 60, size: 2, maxLife: 0.16, glow: true, angle: ang, spread: 0.5 });
    A.enemyShoot(en.heavy);
    g.cam.shake = Math.max(g.cam.shake, en.heavy ? 0.22 : 0.14);
    if (hitOp) {
      const falloff = clamp(1.15 - hitD / (range * 1.8), 0.55, 1);
      const dmg = (en.heavy ? 9 : 6.5) * (0.78 + Math.random() * 0.34) * falloff;
      applyOperatorDamage(g, hitOp, dmg, en, ang);
    } else if (endD > 10 && endD < wallD - 2) {
      // shot passed near the operator and struck something behind — small impact kick
      addParticles(g, x2, y2, 2, { color: ['#ffd98a', '#fff2c4'], speed: 55, size: 1.4, maxLife: 0.18, glow: true, angle: ang + Math.PI, spread: 1.2 });
    }
  }

  function enemySeesOp(g, en, op) {
    if (op.state !== 'alive') return false;
    const dx = op.x - en.x, dy = op.y - en.y;
    const d = Math.hypot(dx, dy);
    const isAlert = en.state === 'alert';
    const range = (en.visionRange + (isAlert ? 1.2 : 0)) * TS;
    if (d > range) return false;
    const ang = Math.atan2(dy, dx);
    const diff = Math.abs(C.angleDiff(ang, en.angle));
    const fov = isAlert ? 1.28 : (en.heavy ? 0.85 : 0.95);
    if (diff > fov) {
      // very close proximity gives an idle suspect a chance to notice
      if (isAlert || d > 1.0 * TS) return false;
    }
    return C.hasLOS(g, en.x, en.y, op.x, op.y);
  }

  function stunEnemy(g, en, dur) {
    if (en.state === 'dead') return;
    en.state = 'stunned';
    en.stunT = Math.max(en.stunT, dur);
    en.stunMax = en.stunT;
    en.alertState = true;
    en.burstLeft = 0;
    en.path = [];
    en.lastSeen = null;
    en.reactionT = 0;
    en.reactT = 0;
    en.nextShotT = g.time + 0.8;
  }

  /* =====================================================================
     FLASHBANG
     ===================================================================== */
  function resolveAimTarget(g, thrower, wx, wy) {
    const maxD = g.aim.maxRange * TS;
    let dx = wx - thrower.x, dy = wy - thrower.y;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) { dx = 0; dy = -1; d = 1; }
    if (d > maxD) { dx *= maxD / d; dy *= maxD / d; d = maxD; }
    let tx = clamp(thrower.x + dx, 14, g.worldW - 14);
    let ty = clamp(thrower.y + dy, 14, g.worldH - 14);
    const cx = Math.floor(tx / TS), cy = Math.floor(ty / TS);
    if (!C.isWalk(g, cx, cy)) {
      const n = C.nearestWalkable(g, cx, cy, thrower.x / TS, thrower.y / TS, 4);
      if (n) { tx = (n.x + 0.5) * TS; ty = (n.y + 0.5) * TS; }
      const ddx = tx - thrower.x, ddy = ty - thrower.y, dd = Math.hypot(ddx, ddy);
      if (dd > maxD) { tx = thrower.x + ddx / dd * maxD; ty = thrower.y + ddy / dd * maxD; }
    }
    return { x: tx, y: ty };
  }

  function updateAim(g) {
    if (!g.aim.active) return;
    let thrower = g.operators.find(o => o.id === g.aim.opId && o.state === 'alive');
    if (!thrower) thrower = g.operators.find(o => o.state === 'alive');
    if (!thrower) { cancelAim(g); return; }
    g.aim.opId = thrower.id;
    const wp = B.screenToWorld(g, app.mouse.x, app.mouse.y);
    const t = resolveAimTarget(g, thrower, wp.x, wp.y);
    g.aim.tx = t.x; g.aim.ty = t.y;
  }

  function cancelAim(g) {
    g = g || app.g;
    if (!g || !g.aim.active) return;
    g.aim.active = false;
    B.setAimUI();
  }

  function toggleAim() {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome || app.modalOpen || app.paused) {
      if (g && g.paused && app.mode === 'playing') B.radio('TOC: Resume the operation before throwing.', 'amber', 'TOC');
      return;
    }
    if (g.aim.active) { cancelAim(g); A.click(); return; }
    if (g.flashbangs <= 0) { B.radio('TOC: No flashbangs remaining.', 'amber', 'TOC'); A.click(); return; }
    const thrower = B.primarySelected(g) || g.operators.find(o => o.state === 'alive');
    if (!thrower) return;
    g.aim.active = true;
    g.aim.opId = thrower.id;
    if (!app.mouse.inside) { app.mouse.x = view.w / 2; app.mouse.y = view.h * 0.42; }
    updateAim(g);
    B.setAimUI();
    A.click();
  }

  function throwFlash(g, thrower) {
    if (!thrower || g.flashbangs <= 0) return;
    const t = resolveAimTarget(g, thrower, g.aim.tx, g.aim.ty);
    const dist = C.dist(thrower.x, thrower.y, t.x, t.y);
    g.flashbangs--;
    g.grenades.push({
      x0: thrower.x + Math.cos(Math.atan2(t.y - thrower.y, t.x - thrower.x)) * 14,
      y0: thrower.y + Math.sin(Math.atan2(t.y - thrower.y, t.x - thrower.x)) * 14,
      tx: t.x, ty: t.y, t: 0,
      dur: clamp(dist / (10.5 * TS), 0.34, 1.05),
      dist, spin: Math.random() * 6
    });
    thrower.angle = Math.atan2(t.y - thrower.y, t.x - thrower.x);
    g.aim.active = false;
    B.setAimUI();
    B.radio(thrower.code + ': Flashbang out!', 'amber', thrower.code);
  }

  function detonateFlash(g, gr) {
    const x = gr.tx, y = gr.ty;
    const radius = g.aim.radius * TS;
    g.flashRings.push({ x, y, life: 0.78, maxLife: 0.78, maxR: g.aim.radius * TS });
    addDecal(g, { type: 'scorch', x, y, r: 40, seed: Math.random() });
    addParticles(g, x, y, 22, { color: ['#fff6cf', '#ffd766', '#ffffff'], speed: 190, size: 2.8, maxLife: 0.45, glow: true, drag: 4.5 });
    g.flashFx = 1;
    el.flashLayer.style.opacity = '0.92';
    g.cam.shake = Math.max(g.cam.shake, 1.1);
    A.flash();
    g.lastContactT = g.time;

    for (const en of g.enemies) {
      if (en.state === 'dead' || en.state === 'stunned') continue;
      const d = C.dist(x, y, en.x, en.y);
      if (d > radius) continue;
      if (d > 1.5 * TS && !C.hasLOS(g, x, y, en.x, en.y)) continue;
      const ratio = d / radius;
      const dur = ((en.heavy ? 3.1 : 4.3) - ratio * 1.3);
      stunEnemy(g, en, Math.max(1.3, dur));
      addFloat(g, en.x, en.y - 30, 'STUNNED', '#ffe58a', 13);
      en.spottedTimer = Math.max(en.spottedTimer, 2.2);
    }
    for (const op of g.operators) {
      if (op.state !== 'alive') continue;
      const d = C.dist(x, y, op.x, op.y);
      if (d > radius) continue;
      if (d > 1.5 * TS && !C.hasLOS(g, x, y, op.x, op.y)) continue;
      op.stunT = Math.max(op.stunT, clamp(1.35 - d / radius * 0.55, 0.65, 1.35));
      addFloat(g, op.x, op.y - 28, 'STUNNED', '#ffe58a', 12);
    }
    alertNoise(g, x, y, 10.5, false);
    B.radio('TOC: Flashbang detonated. Move in!', 'amber', 'TOC');
  }

  function updateGrenades(g, dt) {
    for (let i = g.grenades.length - 1; i >= 0; i--) {
      const gr = g.grenades[i];
      gr.t += dt;
      if (Math.random() < dt * 26) {
        const pr = clamp(gr.t / gr.dur, 0, 1);
        fillGrenadeSmoke(g, gr, pr);
      }
      if (gr.t >= gr.dur) {
        g.grenades.splice(i, 1);
        detonateFlash(g, gr);
      }
    }
  }

  function fillGrenadeSmoke(g, gr, pr) {
    const gx = gr.x0 + (gr.tx - gr.x0) * pr, gy = gr.y0 + (gr.ty - gr.y0) * pr;
    const z = Math.sin(Math.PI * pr) * (26 + gr.dist * 0.12);
    g.particles.push({
      x: gx, y: gy - z, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8,
      life: 0.24, maxLife: 0.24, size: 1.6 + Math.random(), color: '#c9d6de', glow: false, shrink: true, alpha: 0.35, drag: 2
    });
  }

  /* =====================================================================
     ENTITY UPDATES
     ===================================================================== */
  function collectNearby(g, op) {
    for (const it of g.intelItems) {
      if (it.collected) continue;
      if (C.dist(op.x, op.y, it.x, it.y) > 30) continue;
      if (!C.hasLOS(g, op.x, op.y, it.x, it.y)) continue;
      it.collected = true;
      g.stats.intel++;
      A.pickup();
      addParticles(g, it.x, it.y, 14, { color: ['#7fe0ff', '#c8f4ff', '#4fd1ff'], speed: 110, size: 2.4, maxLife: 0.5, glow: true });
      addFloat(g, it.x, it.y - 26, 'INTEL SECURED', '#7fe0ff', 14);
      const total = g.intelItems.length;
      B.radio('TOC: Intel secured — ' + g.stats.intel + ' of ' + total + '.', 'success', 'TOC');
    }
    for (const h of g.hostages) {
      if (h.rescued) continue;
      if (C.dist(op.x, op.y, h.x, h.y) > 34) continue;
      if (!C.hasLOS(g, op.x, op.y, h.x, h.y)) continue;
      h.rescued = true;
      h.rescuer = op.id;
      g.stats.hostages++;
      A.pickup();
      addParticles(g, h.x, h.y, 14, { color: ['#ffcf6e', '#6ee7a0', '#ffffff'], speed: 95, size: 2.4, maxLife: 0.48, glow: true });
      addFloat(g, h.x, h.y - 28, 'HOSTAGE SAFE', '#86edb2', 14);
      B.radio('TOC: Hostage secured — ' + g.stats.hostages + ' of ' + g.hostages.length + '. Keep them covered.', 'success', 'TOC');
    }
  }

  function tickOperator(g, op, dt) {
    if (op.state !== 'alive') return;
    op.muzzle = Math.max(0, op.muzzle - dt);
    op.hitFlash = Math.max(0, op.hitFlash - dt);
    op.cooldown = Math.max(0, op.cooldown - dt);
    if (op.stunT > 0) {
      op.stunT -= dt;
      if (op.stunT <= 0) addFloat(g, op.x, op.y - 26, 'READY', op.color, 11);
      return;
    }
    if (op.reloading) {
      op.reloadT -= dt;
      if (op.reloadT <= 0) {
        op.reloading = false;
        op.reloadT = 0;
        op.ammo = op.mag;
        A.reloadDone();
      }
    }
    let movedAng = null;
    if (op.path && op.path.length) {
      const r = moveAlong(g, op, dt, op.speed, OP_R);
      if (r.dist > 0.01) {
        movedAng = r.dir;
        op.stuckT = 0;
        g.hasMoved = true;
      } else {
        op.stuckT += dt;
      }
      if (!op.path.length) op.path = [];
      if (op.stuckT > 0.55 && op.dest) {
        op.stuckT = 0;
        const np = C.findPath(g, op.x, op.y, op.dest.x, op.dest.y);
        if (!np || !np.length) { op.path = []; op.dest = null; } else { op.path = np; }
      }
      if (!op.path || !op.path.length) op.dest = null;
    }
    const target = pickTarget(g, op);
    op.targetEnemy = target;
    if (target) {
      const desired = Math.atan2(target.y - op.y, target.x - op.x);
      op.angle = C.turnToward(op.angle, desired, 11 * dt);
      if (op.ammo <= 0) {
        startReload(op);
      } else if (!op.reloading && op.cooldown <= 0 && Math.abs(C.angleDiff(desired, op.angle)) < 0.24) {
        fireOperatorShot(g, op, target);
      }
    } else {
      if (op.ammo <= 0 && !op.reloading) startReload(op);
      if (movedAng !== null) op.angle = C.turnToward(op.angle, movedAng, 8 * dt);
    }
    collectNearby(g, op);
  }

  function separateOperators(g, dt) {
    const ops = g.operators;
    const minD = 23;
    for (let i = 0; i < ops.length; i++) {
      const a = ops[i];
      if (a.state !== 'alive' || a.stunT > 0) continue;
      for (let j = i + 1; j < ops.length; j++) {
        const b = ops[j];
        if (b.state !== 'alive' || b.stunT > 0) continue;
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 0.01) { dx = (Math.random() - 0.5); dy = (Math.random() - 0.5); d = Math.hypot(dx, dy) || 1; }
        const push = (minD - Math.min(d, minD)) * Math.min(1, dt * 9) * 0.5;
        const ux = dx / d, uy = dy / d;
        const ax = a.x - ux * push, ay = a.y - uy * push;
        const bx = b.x + ux * push, by = b.y + uy * push;
        if (canOccupy(g, ax, ay, OP_R)) { a.x = ax; a.y = ay; }
        if (canOccupy(g, bx, by, OP_R)) { b.x = bx; b.y = by; }
      }
    }
  }

  function tickEnemy(g, en, dt) {
    if (en.state === 'dead') return;
    en.muzzle = Math.max(0, en.muzzle - dt);
    en.hitFlash = Math.max(0, en.hitFlash - dt);
    if (en.spottedTimer > 0) en.spottedTimer = Math.max(0, en.spottedTimer - dt);

    if (en.state === 'stunned') {
      en.stunT -= dt;
      if (en.stunT <= 0) {
        en.state = 'alert';
        en.alertState = true;
        en.reactT = 0;
        en.lastSeen = null;
        en.burstLeft = 0;
        en.nextShotT = g.time + 0.55 + Math.random() * 0.25;
        addFloat(g, en.x, en.y - 28, 'RECOVERED', '#ffb35c', 11);
      }
      return;
    }

    if (en.state === 'alert' && g.alertLevel === 'stealth' && !en.lastSeen) {
      en.state = 'idle';
      en.alertState = false;
      en.reactT = 0;
      en.burstLeft = 0;
      en.path = [];
      en.repathT = 0;
      en.nextShotT = g.time + 0.2;
    }

    if (en.state === 'idle') {
      en.angle = en.homeAngle + Math.sin(g.time * 0.62 + en.scanPhase) * 0.92;
      let seen = null, seenD = Infinity;
      for (const op of g.operators) {
        if (op.state !== 'alive') continue;
        if (!enemySeesOp(g, en, op)) continue;
        const d = C.dist(en.x, en.y, op.x, op.y);
        if (d < seenD) { seenD = d; seen = op; }
      }
      if (seen) {
        if (en.reactT <= 0) addFloat(g, en.x, en.y - 30, '?', '#ffb35c', 16);
        en.reactT += dt;
        en.angle = C.turnToward(en.angle, Math.atan2(seen.y - en.y, seen.x - en.x), 4 * dt);
        en.spottedTimer = Math.max(en.spottedTimer, 0.2);
        if (en.reactT >= (en.heavy ? 0.72 : 0.5)) {
          becomeAlert(g, en, seen.x, seen.y, false);
          en.angle = Math.atan2(seen.y - en.y, seen.x - en.x);
        }
      } else {
        en.reactT = Math.max(0, en.reactT - dt * 0.8);
      }
      return;
    }

    /* alert */
    en.alertState = true;
    let seen = null, seenD = Infinity;
    for (const op of g.operators) {
      if (op.state !== 'alive') continue;
      if (!enemySeesOp(g, en, op)) continue;
      const d = C.dist(en.x, en.y, op.x, op.y);
      if (d < seenD) { seenD = d; seen = op; }
    }
    if (seen) {
      en.lastSeen = { x: seen.x, y: seen.y };
      en.searchT = g.time;
      g.lastContactT = g.time;
      en.path = [];
      const desired = Math.atan2(seen.y - en.y, seen.x - en.x);
      en.angle = C.turnToward(en.angle, desired, (en.heavy ? 3.4 : 4.4) * dt);
      if (en.burstLeft > 0) {
        if (g.time >= en.nextShotT) {
          enemyFire(g, en, seen);
          en.burstLeft--;
          if (en.burstLeft > 0) en.nextShotT = g.time + (en.heavy ? 0.105 : 0.125);
          else en.nextShotT = g.time + (en.heavy ? 1.15 : 1.4) + Math.random() * 0.35;
        }
      } else if (g.time >= en.nextShotT && Math.abs(C.angleDiff(desired, en.angle)) < 0.34) {
        en.burstLeft = en.heavy ? 4 : 3;
        en.nextShotT = g.time + 0.02;
      }
      if (g.time >= en.callT) callAllies(g, en);
      return;
    }

    en.burstLeft = 0;
    if (en.lastSeen) {
      const d = C.dist(en.x, en.y, en.lastSeen.x, en.lastSeen.y);
      if (d > 30) {
        en.repathT -= dt;
        if (en.repathT <= 0 || !en.path || !en.path.length) {
          const p = C.findPath(g, en.x, en.y, en.lastSeen.x, en.lastSeen.y);
          en.path = p || [];
          en.repathT = 0.65;
        }
        if (en.path && en.path.length) {
          const r = moveAlong(g, en, dt, (en.heavy ? 1.4 : 1.62) * TS, en.heavy ? 14 : 12);
          if (r.dir !== null) en.angle = C.turnToward(en.angle, r.dir, 5.5 * dt);
        }
      } else {
        en.lastSeen = null;
        en.path = [];
        en.searchT = g.time;
      }
    } else {
      en.angle = en.homeAngle + Math.sin(g.time * 1.5 + en.scanPhase) * 1.5;
    }
    if (g.time >= en.callT) callAllies(g, en);
  }

  function updateHostages(g, dt) {
    for (const h of g.hostages) {
      if (!h.rescued || h.rescuer === null) continue;
      const op = g.operators[h.rescuer];
      if (!op || op.state !== 'alive') continue;
      const dx = op.x - h.x, dy = op.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 38) {
        const step = Math.min(1.55 * TS * dt, d - 34);
        const nx = h.x + dx / d * step, ny = h.y + dy / d * step;
        if (canOccupy(g, nx, ny, 10)) { h.x = nx; h.y = ny; }
        h.angle = Math.atan2(dy, dx);
      }
    }
  }

  /* =====================================================================
     ORDERS / SELECTION
     ===================================================================== */
  function selectedAlive(g) {
    return g.operators.filter(o => o.state === 'alive' && o.selected);
  }

  function selectOperator(id, additive) {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome) return;
    const op = g.operators.find(o => o.id === id);
    if (!op || op.state !== 'alive') return;
    if (additive) {
      op.selected = !op.selected;
      if (!g.operators.some(o => o.state === 'alive' && o.selected)) op.selected = true;
    } else {
      for (const o of g.operators) o.selected = (o === op);
    }
    if (g.aim.active) { g.aim.opId = op.id; updateAim(g); }
    A.click();
  }

  function selectAllAlive() {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome) return;
    for (const o of g.operators) o.selected = o.state === 'alive';
    if (g.aim.active) { const p = B.primarySelected(g); if (p) { g.aim.opId = p.id; updateAim(g); } }
    A.click();
  }

  function reloadSelected() {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome || app.modalOpen) return;
    let ops = selectedAlive(g);
    if (!ops.length) { const p = B.primarySelected(g); if (p) ops = [p]; }
    let any = false;
    for (const op of ops) if (startReload(op)) any = true;
    if (!any) A.click();
  }

  function orderMove(g, wx, wy) {
    let ops = selectedAlive(g);
    if (!ops.length) {
      const first = g.operators.find(o => o.state === 'alive');
      if (!first) return;
      first.selected = true;
      ops = [first];
    }
    // Resolve destination to walkable ground.
    let gx = Math.floor(wx / TS), gy = Math.floor(wy / TS);
    let baseX = wx, baseY = wy;
    if (!C.isWalk(g, gx, gy)) {
      const n = C.nearestWalkable(g, gx, gy, wx / TS, wy / TS, 8);
      if (!n) return;
      baseX = (n.x + 0.5) * TS; baseY = (n.y + 0.5) * TS;
    }
    // Formation offsets perpendicular to the group's direction of travel.
    const n = ops.length;
    let cx = 0, cy = 0;
    for (const op of ops) { cx += op.x; cy += op.y; }
    cx /= n; cy /= n;
    let dx = baseX - cx, dy = baseY - cy;
    const dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl, uy = dy / dl;
    const perpX = -uy, perpY = ux;
    const spacing = 0.74 * TS;
    let routed = false;
    ops.forEach((op, i) => {
      const off = (i - (n - 1) / 2) * spacing;
      let tx = baseX + perpX * off, ty = baseY + perpY * off;
      let tcx = Math.floor(tx / TS), tcy = Math.floor(ty / TS);
      if (!C.isWalk(g, tcx, tcy)) {
        const nn = C.nearestWalkable(g, tcx, tcy, baseX / TS, baseY / TS, 6);
        if (nn) { tx = (nn.x + 0.5) * TS; ty = (nn.y + 0.5) * TS; }
        else { tx = baseX; ty = baseY; }
      }
      let path = C.findPath(g, op.x, op.y, tx, ty);
      if (!path || !path.length) path = C.findPath(g, op.x, op.y, baseX, baseY);
      if (path && path.length) {
        op.path = path;
        op.dest = { x: tx, y: ty };
        op.focus = null;
        op.stuckT = 0;
        routed = true;
      }
    });
    if (routed) {
      g.hasMoved = true;
      B.fadeHint();
      A.click();
    } else {
      addFloat(g, wx, wy, 'NO ROUTE', '#ffb347', 13);
    }
  }

  function focusEnemy(g, en) {
    const ops = selectedAlive(g);
    let any = false;
    for (const op of ops) { op.focus = en; any = true; }
    if (!any) {
      const first = g.operators.find(o => o.state === 'alive');
      if (first) { first.selected = true; first.focus = en; any = true; }
    }
    if (any) {
      addFloat(g, en.x, en.y - 42, 'FOCUS FIRE', '#ff9aa4', 12);
      A.click();
    }
    return any;
  }

  function handleTap(wx, wy) {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome || app.modalOpen) return;
    if (g.aim.active) {
      let thrower = g.operators.find(o => o.id === g.aim.opId && o.state === 'alive') || g.operators.find(o => o.state === 'alive');
      if (thrower) {
        const t = resolveAimTarget(g, thrower, wx, wy);
        g.aim.tx = t.x; g.aim.ty = t.y;
        throwFlash(g, thrower);
      } else cancelAim(g);
      return;
    }
    // Clicking a spotted suspect orders focused fire.
    if (!g.paused) {
      let clicked = null;
      for (const en of g.enemies) {
        if (en.state === 'dead' || en.spottedTimer <= 0) continue;
        if (C.dist(wx, wy, en.x, en.y) <= 26) { clicked = en; break; }
      }
      if (clicked) {
        const ops = selectedAlive(g);
        if (ops.some(o => C.hasLOS(g, o.x, o.y, clicked.x, clicked.y))) {
          focusEnemy(g, clicked);
          return;
        }
      }
    }
    orderMove(g, wx, wy);
  }

  /* =====================================================================
     MISSION OUTCOME
     ===================================================================== */
  function checkOutcome(g) {
    if (g.outcome) return;
    const enemiesLeft = g.enemies.some(e => e.state !== 'dead');
    const aliveOps = g.operators.filter(o => o.state === 'alive').length;
    if (!enemiesLeft) {
      const hostLeft = g.hostages.filter(h => !h.rescued).length;
      const intelLeft = g.intelItems.filter(i => !i.collected).length;
      if (hostLeft || intelLeft) {
        if (!g.clearNotified) {
          g.clearNotified = true;
          const parts = [];
          if (hostLeft) parts.push(hostLeft + ' hostage' + (hostLeft > 1 ? 's' : '') + ' unsecured');
          if (intelLeft) parts.push(intelLeft + ' intel package' + (intelLeft > 1 ? 's' : '') + ' uncollected');
          B.radio('TOC: Suspects down. Still outstanding: ' + parts.join(' and ') + '. Secure them to complete the operation.', 'amber', 'TOC');
        }
        return;
      }
      g.outcome = 'won';
      g.outcomeT = 0;
      g.aim.active = false;
      g.paused = false;
      B.setAimUI();
      A.win();
      B.radio('TOC: Structure clear. Suspects down, hostages safe, intel secured. Outstanding work, team.', 'success', 'TOC');
    } else if (aliveOps === 0) {
      g.outcome = 'lost';
      g.outcomeT = 0;
      g.aim.active = false;
      g.paused = false;
      B.setAimUI();
      A.lose();
      B.radio('TOC: All units down... we lost the team.', 'hostile', 'TOC');
    }
  }

  function updateOutcome(g, dt) {
    g.outcomeT += dt;
    updateEffects(g, dt);
    if (g.outcomeT >= 1.65 && !app.modalOpen) B.showDebrief();
  }

  /* =====================================================================
     FRAME UPDATES
     ===================================================================== */
  function updatePlaying(g, dt) {
    g.time += dt;
    if (!g.hintFaded && g.time > 9) { g.hintFaded = true; B.fadeHint(); }
    for (const d of g.doors) {
      if (d.open !== d.target) {
        const step = dt * (d.steel ? 1.9 : 2.8);
        d.open = d.open < d.target ? Math.min(d.target, d.open + step) : Math.max(d.target, d.open - step);
      }
    }
    for (const op of g.operators) tickOperator(g, op, dt);
    separateOperators(g, dt);
    for (const en of g.enemies) tickEnemy(g, en, dt);
    updateHostages(g, dt);
    updateGrenades(g, dt);
    updateAlertState(g, dt);
    updateEffects(g, dt);
    if (g.aim.active) updateAim(g);
    g.visT -= dt;
    if (g.visT <= 0) {
      g.visT = VIS_PERIOD;
      S.computeVisibility(g);
      updateSpotting(g);
    }
    if (!g.outcome) checkOutcome(g);
  }

  function updateMenu(g, dt) {
    g.menuT = (g.menuT || 0) + dt * 0.6;
    for (const en of g.enemies) {
      en.angle = en.homeAngle + Math.sin(g.menuT * 0.7 + en.scanPhase) * 0.9;
    }
    updateCamera(g, dt);
  }

  function updateCamera(g, dt) {
    g.cam.shake = Math.max(0, g.cam.shake - dt * 2.4);
    B.applyCameraMode(g, false);
  }

  function updateAimOrStay(g) {
    if (g.aim.active) updateAim(g);
  }

  /* =====================================================================
     MISSION LIFECYCLE
     ===================================================================== */
  function startMission(index) {
    index = clamp(Number(index) || 0, 0, D.MAPS.length - 1);
    if (app.leaveTimer) { clearTimeout(app.leaveTimer); app.leaveTimer = null; }
    B.hideModal();
    app.modalOpen = false;
    app.selectedIndex = index;
    try { localStorage.setItem('breachpoint_last_op', String(index)); } catch (e) {}
    app.mode = 'playing';
    app.pointers.clear();
    app.drag = null;
    app.pinch = null;
    const g = B.buildRuntime(index, 'playing');
    g.view = view;
    g.menuT = 0;
    g.menuClock = 0;
    g.hintFaded = false;
    app.g = g;
    for (const op of g.operators) { op.stunT = 0; op.focus = null; op.stuckT = 0; }
    S.computeVisibility(g);
    updateSpotting(g);
    B.buildObjectives();
    B.buildSquadDock();
    el.radio.innerHTML = '';
    el.flashLayer.style.opacity = '0';
    el.hudOp.textContent = g.mapDef.code + ' / ' + g.mapDef.name;
    el.miniSector.textContent = 'GRID ' + g.cols + '×' + g.rows;
    el.hintText.textContent = 'Click the floor to move · Your team fires automatically';
    el.aimBanner.classList.add('hidden');
    el.pauseBanner.classList.add('hidden');
    B.showHud();
    B.setAimUI();
    B.updateHUD();
    A.ensure();
    B.radio('TOC: ' + g.mapDef.code + ' — ' + g.mapDef.name + '. ' + g.enemies.length + ' hostiles, ' + g.hostages.length + ' hostages, ' + g.intelItems.length + ' intel packages inside. Move in and stay sharp.', 'amber', 'TOC');
    el.menu.classList.add('leaving');
    app.leaveTimer = setTimeout(() => {
      app.leaveTimer = null;
      if (app.mode === 'playing') el.menu.classList.add('hidden');
    }, 420);
    // second radio beat with the mission brief beat
    setTimeout(() => {
      if (app.mode === 'playing' && app.g === g && !g.outcome) {
        B.radio('TOC: ' + g.mapDef.place + '. ' + (g.tipIndex % 2 === 0 ? 'Stack up before you breach. Your team fires on sight.' : 'Use tactical pause to coordinate. Flashbangs stun everyone in the blast.'), '', 'TOC');
      }
    }, 2600);
  }

  function returnToMenu() {
    app.mode = 'menu';
    app.modalOpen = false;
    app.pointers.clear();
    app.drag = null;
    app.pinch = null;
    B.hideModal();
    if (app.leaveTimer) { clearTimeout(app.leaveTimer); app.leaveTimer = null; }
    el.hud.classList.add('hidden');
    el.aimBanner.classList.add('hidden');
    el.pauseBanner.classList.add('hidden');
    el.flashLayer.style.opacity = '0';
    el.radio.innerHTML = '';
    el.canvas.classList.remove('aiming');
    el.menu.classList.remove('hidden', 'leaving');
    const g = B.buildRuntime(app.selectedIndex, 'menu');
    g.view = view;
    g.menuT = 0;
    app.g = g;
    B.renderMenu();
  }

  function togglePause(force) {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome || app.modalOpen) return;
    g.paused = force === undefined ? !g.paused : !!force;
    A.click();
  }

  function openPauseMenu() {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome || app.modalOpen) return;
    B.openPauseModal();
  }

  function closePauseModal() {
    B.hideModal();
    app.modalOpen = false;
    if (app.g) app.g.paused = false;
  }

  /* =====================================================================
     RENDERING
     ===================================================================== */
  function render(g) {
    const c = ctx;
    const dpr = view.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, view.w, view.h);
    // deep backdrop
    const grad = c.createRadialGradient(view.w * 0.58, view.h * 0.46, 30, view.w * 0.58, view.h * 0.46, Math.max(view.w, view.h) * 0.85);
    grad.addColorStop(0, '#0d1d2b');
    grad.addColorStop(0.55, '#07121d');
    grad.addColorStop(1, '#03080e');
    c.fillStyle = grad;
    c.fillRect(0, 0, view.w, view.h);
    // faint tactical grid on the backdrop
    c.save();
    c.strokeStyle = 'rgba(90,160,205,0.05)';
    c.lineWidth = 1;
    const step = 64;
    c.beginPath();
    for (let x = 0; x <= view.w; x += step) { c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, view.h); }
    for (let y = 0; y <= view.h; y += step) { c.moveTo(0, y + 0.5); c.lineTo(view.w, y + 0.5); }
    c.stroke();
    c.restore();

    c.save();
    let shx = 0, shy = 0;
    if (g.cam.shake > 0.001) {
      shx = (Math.random() * 2 - 1) * g.cam.shake * 8;
      shy = (Math.random() * 2 - 1) * g.cam.shake * 8;
    }
    c.translate(view.w / 2 + shx, view.h / 2 + shy);
    c.scale(g.cam.zoom, g.cam.zoom);
    c.translate(-g.cam.x, -g.cam.y);

    if (app.mode === 'menu' || g.mode === 'menu') {
      S.drawWorld(c, g, (g.menuT || 0) + 12, { showcase: true, fog: false });
    } else {
      S.drawWorld(c, g, g.time, { showcase: false, fog: true });
      S.drawFog(g, c);
      S.drawMarkers(g, c, g.time);
      // subtle pause desaturation veil
      if (g.paused && !app.modalOpen && !g.outcome) {
        c.fillStyle = 'rgba(3,9,16,0.22)';
        c.fillRect(g.cam.x - view.w, g.cam.y - view.h, view.w * 2, view.h * 2);
      }
    }
    c.restore();
  }

  function frame(now) {
    const raw = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(0.25, Math.max(0.0005, raw));
    const g = app.g;
    if (g) {
      g.view = view;
      if (app.mode === 'playing') {
        if (g.outcome) {
          updateOutcome(g, dt);
        } else if (!g.paused && !app.modalOpen) {
          // Fixed sub-steps keep movement and collision stable on slow devices.
          let rem = dt;
          let guard = 0;
          while (rem > 0.0001 && guard++ < 6 && !g.outcome) {
            const step = Math.min(0.05, rem);
            updatePlaying(g, step);
            rem -= step;
          }
        } else {
          updateAimOrStay(g);
        }
        updateCamera(g, dt);
        B.updateHUD();
        miniAcc += dt;
        if (miniAcc >= 0.09) { miniAcc = 0; B.drawMinimap(g); }
      } else {
        updateMenu(g, dt);
      }
      render(g);
    }
    requestAnimationFrame(frame);
  }

  /* =====================================================================
     INPUT
     ===================================================================== */
  function pointerWorld(e) {
    return B.screenToWorld(app.g, e.clientX, e.clientY);
  }

  function zoomLimits(g) {
    const fit = B.fitCamera(g).zoom;
    const base = view.mobile ? B.mobileBaseZoom() : fit;
    return { min: Math.max(0.3, Math.min(fit, base) * 0.82), max: 2.7 };
  }

  function setFreeCamera(g, x, y, zoom) {
    const lim = zoomLimits(g);
    zoom = clamp(zoom, lim.min, lim.max);
    const cl = B.clampFree(g, x, y, zoom);
    g.cam.free = true;
    g.cam.fx = cl.x; g.cam.fy = cl.y; g.cam.fzoom = zoom;
  }

  function onPointerDown(e) {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome || app.modalOpen) return;
    if (e.button !== undefined && e.button > 2) return;
    app.mouse.x = e.clientX; app.mouse.y = e.clientY; app.mouse.inside = true;
    // Ignore extra mouse buttons during aim
    const isMouse = e.pointerType === 'mouse' || e.pointerType === undefined;
    const p = {
      id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY,
      lastX: e.clientX, lastY: e.clientY, button: e.button || 0, type: e.pointerType || 'mouse',
      moved: false, panning: !isMouse || (e.button !== 0) || (e.button === 0 && !g.aim.active)
    };
    app.pointers.set(e.pointerId, p);
    try { el.canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (app.pointers.size === 2) {
      const pts = Array.from(app.pointers.values());
      const a = pts[0], b = pts[1];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const wm = B.screenToWorld(g, mx, my);
      app.pinch = {
        d0: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)),
        zoom0: g.cam.zoom, worldX: wm.x, worldY: wm.y
      };
      app.drag = null;
      for (const q of pts) q.moved = true; // suppress taps
    } else if (app.pointers.size === 1) {
      app.drag = { id: e.pointerId, panning: p.panning };
      if (p.panning && g.aim.active) app.drag.panning = false;
    }
  }

  function onPointerMove(e) {
    const g = app.g;
    if (!g) return;
    app.mouse.x = e.clientX; app.mouse.y = e.clientY; app.mouse.inside = true;
    if (app.mode !== 'playing' || g.outcome) return;
    if (g.aim.active) updateAim(g);
    const p = app.pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (app.pointers.size >= 2 && app.pinch) {
      const pts = Array.from(app.pointers.values());
      const a = pts[0], b = pts[1];
      const dist = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const zoom = clamp(app.pinch.zoom0 * (dist / app.pinch.d0), zoomLimits(g).min, zoomLimits(g).max);
      const fx = app.pinch.worldX - (mx - view.w / 2) / zoom;
      const fy = app.pinch.worldY - (my - view.h / 2) / zoom;
      setFreeCamera(g, fx, fy, zoom);
      g.cam.x = g.cam.fx; g.cam.y = g.cam.fy; g.cam.zoom = g.cam.fzoom;
      return;
    }
    if (!app.drag || app.drag.id !== e.pointerId) return;
    const dx = e.clientX - p.lastX, dy = e.clientY - p.lastY;
    if (!p.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 8) p.moved = true;
    if (p.moved && app.drag.panning) {
      if (g.cam.fx === null || !g.cam.free) {
        g.cam.free = true; g.cam.fx = g.cam.x; g.cam.fy = g.cam.y; g.cam.fzoom = g.cam.zoom;
      }
      setFreeCamera(g, g.cam.fx - dx / g.cam.zoom, g.cam.fy - dy / g.cam.zoom, g.cam.zoom);
      g.cam.x = g.cam.fx; g.cam.y = g.cam.fy;
    }
    p.lastX = e.clientX; p.lastY = e.clientY;
  }

  function endPointer(e, cancelled) {
    const g = app.g;
    const p = app.pointers.get(e.pointerId);
    app.pointers.delete(e.pointerId);
    try { el.canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    if (app.pointers.size < 2) app.pinch = null;
    if (!p) return;
    const drag = app.drag && app.drag.id === e.pointerId ? app.drag : null;
    if (drag && drag.id === e.pointerId) app.drag = null;
    if (app.pointers.size === 1) {
      // resume single-pointer panning with remaining pointer
      const remaining = Array.from(app.pointers.values())[0];
      app.drag = { id: remaining.id, panning: !(app.mode === 'playing' && app.g && app.g.aim.active) };
    }
    if (cancelled || p.moved) return;
    if (!g || app.mode !== 'playing') return;
    if (e.pointerType === 'mouse' && p.button !== 0) return;
    if (g.outcome || app.modalOpen) return;
    // suppress tap if it was a pan-drag
    if (drag && drag.panning && p.moved) return;
    const wp = B.screenToWorld(g, e.clientX, e.clientY);
    handleTap(wp.x, wp.y);
  }

  function onWheel(e) {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome || app.modalOpen) return;
    e.preventDefault();
    const wp = B.screenToWorld(g, e.clientX, e.clientY);
    const lim = zoomLimits(g);
    const nz = clamp(g.cam.zoom * Math.exp(-e.deltaY * 0.0011), lim.min, lim.max);
    const fx = wp.x - (e.clientX - view.w / 2) / nz;
    const fy = wp.y - (e.clientY - view.h / 2) / nz;
    setFreeCamera(g, fx, fy, nz);
  }

  function onKeyDown(e) {
    const g = app.g;
    const key = e.key;
    // Menu navigation
    if (app.mode === 'menu') {
      if (key === 'ArrowDown' || key === 'ArrowRight' || key === 's' || key === 'S') {
        e.preventDefault(); B.selectMission((app.selectedIndex + 1) % D.MAPS.length);
      } else if (key === 'ArrowUp' || key === 'ArrowLeft' || key === 'w' || key === 'W') {
        e.preventDefault(); B.selectMission((app.selectedIndex - 1 + D.MAPS.length) % D.MAPS.length);
      } else if (key === 'Enter' || key === ' ') {
        e.preventDefault(); A.ensure(); startMission(app.selectedIndex);
      }
      return;
    }
    if (app.mode !== 'playing' || !g) return;
    const inField = e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '');
    if (inField) return;

    if (key === 'Escape') {
      e.preventDefault();
      if (g.outcome) return;
      if (g.aim.active) { cancelAim(g); A.click(); return; }
      if (app.modalOpen) { closePauseModal(); return; }
      if (g.paused) { togglePause(false); return; }
      openPauseMenu();
      return;
    }
    if (app.modalOpen) {
      if (key === 'Enter') {
        e.preventDefault();
        const btn = el.modalCard.querySelector('.btn-primary');
        if (btn) btn.click();
      }
      return;
    }
    if (g.outcome) return;

    if (key === ' ') {
      e.preventDefault();
      if (!e.repeat) togglePause();
      return;
    }
    if (key === '1' || key === '2' || key === '3' || key === '4') {
      e.preventDefault();
      selectOperator(Number(key) - 1, false);
      return;
    }
    if (key === 'q' || key === 'Q') {
      e.preventDefault(); selectAllAlive(); return;
    }
    if (key === 'g' || key === 'G' || key === 'f' || key === 'F') {
      e.preventDefault(); if (!e.repeat) toggleAim(); return;
    }
    if (key === 'r' || key === 'R') {
      e.preventDefault(); reloadSelected(); return;
    }
    if (key === 'c' || key === 'C') {
      e.preventDefault(); B.recenterView(); A.click(); return;
    }
    if (key === 'p' || key === 'P') {
      e.preventDefault(); if (!e.repeat) { if (g.paused) togglePause(false); else openPauseMenu(); }
      return;
    }
  }

  function onKeyUp() {}

  function toggleSound() {
    const m = !A.muted;
    A.setMuted(m);
    try { localStorage.setItem('breachpoint_muted', m ? '1' : '0'); } catch (e) {}
    updateSoundIcon();
    if (!m) { A.ensure(); A.click(); }
  }

  function updateSoundIcon() {
    if (!el || !el.btnSound) return;
    el.btnSound.innerHTML = A.muted ? ICON.soundOff : ICON.soundOn;
    el.btnSound.classList.toggle('off', A.muted);
    el.btnSound.setAttribute('aria-pressed', A.muted ? 'true' : 'false');
    el.btnSound.title = A.muted ? 'Unmute sound' : 'Mute sound';
  }

  /* =====================================================================
     INIT / EVENT WIRING
     ===================================================================== */
  function init() {
    B.resize();
    B.loadBest();
    let muted = false;
    try { muted = localStorage.getItem('breachpoint_muted') === '1'; } catch (e) {}
    A.muted = muted;
    updateSoundIcon();

    B.bootMenu();
    if (app.g) { app.g.view = view; app.g.menuT = 0; }

    // lifecycle hooks expected by ui.js
    B.startMission = startMission;
    B.returnToMenu = returnToMenu;
    B.closePauseModal = closePauseModal;

    // buttons
    el.btnDeploy.addEventListener('click', (e) => {
      A.ensure(); A.click();
      e.currentTarget.blur();
      startMission(app.selectedIndex);
    });
    el.btnSound.addEventListener('click', (e) => { toggleSound(); e.currentTarget.blur(); });
    el.btnMenu.addEventListener('click', (e) => { A.ensure(); A.click(); e.currentTarget.blur(); openPauseMenu(); });
    el.btnPause.addEventListener('click', (e) => { e.currentTarget.blur(); togglePause(); });
    el.btnFlash.addEventListener('click', (e) => { e.currentTarget.blur(); toggleAim(); });
    el.btnReload.addEventListener('click', (e) => { e.currentTarget.blur(); reloadSelected(); A.click(); });
    el.btnAll.addEventListener('click', (e) => { e.currentTarget.blur(); selectAllAlive(); });
    el.btnCenter.addEventListener('click', (e) => { e.currentTarget.blur(); if (B.recenterView()) A.click(); });
    el.squadDock.addEventListener('click', (e) => {
      const card = e.target.closest('[data-op]');
      if (card) selectOperator(Number(card.dataset.op), e.shiftKey);
    });

    // pointer input
    el.canvas.addEventListener('pointerdown', onPointerDown);
    el.canvas.addEventListener('pointermove', onPointerMove);
    el.canvas.addEventListener('pointerup', (e) => endPointer(e, false));
    el.canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
    el.canvas.addEventListener('pointerleave', () => { if (!app.pointers.size) app.mouse.inside = false; });
    el.canvas.addEventListener('wheel', onWheel, { passive: false });
    el.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', () => { B.resize(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && app.mode === 'playing' && app.g && !app.g.outcome && !app.g.paused && !app.modalOpen) {
        app.g.paused = true;
      }
    });

    lastTime = performance.now();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
