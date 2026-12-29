/* BREACH POINT — shared state, DOM refs, runtime builder, camera helpers */
(function () {
  'use strict';
  const D = window.BP_DATA, C = window.BP_CORE, S = window.BP_SCENE, BG = window.BP_BG, A = window.BP_AUDIO;
  const TS = C.TS, TAU = C.TAU, clamp = C.clamp, lerp = C.lerp;
  const $ = (s) => document.querySelector(s);

  const view = { w: window.innerWidth, h: window.innerHeight, dpr: 1, mobile: false };
  const app = { mode: 'menu', g: null, selectedIndex: 0, best: {}, modalOpen: false, leaveTimer: null, ui: {}, pointers: new Map(), drag: null, pinch: null, mouse: { x: 0, y: 0, inside: false } };

  const el = {
    canvas: $('#game'), ctx: $('#game').getContext('2d'),
    hud: $('#hud'), menu: $('#menu'), modal: $('#modal'), modalCard: $('#modal-card'),
    missionList: $('#mission-list'), squadDock: $('#squad-dock'), objectives: $('#objectives'),
    radio: $('#radio-feed'), timer: $('#timer-val'), threat: $('#threat'), hudOp: $('#hud-op'),
    mini: $('#minimap'), miniSector: $('#mini-sector'),
    btnSound: $('#btn-sound'), btnMenu: $('#btn-menu'), btnPause: $('#btn-pause'), btnFlash: $('#btn-flash'),
    btnReload: $('#btn-reload'), btnAll: $('#btn-all'), btnCenter: $('#btn-center'),
    btnDeploy: $('#btn-deploy'), deployCode: $('#deploy-code'), deployThreat: $('#deploy-threat'),
    pauseBanner: $('#pause-banner'), aimBanner: $('#aim-banner'),
    pauseIcon: $('#pause-icon'), pauseLabel: $('#pause-label'), flashCount: $('#flash-count'),
    hintBar: $('#hint-bar'), hintText: $('#hint-text'), flashLayer: $('#flash-layer'),
    menuOpCode: $('#menu-op-code'), statHostiles: $('#stat-hostiles'), statHostages: $('#stat-hostages'),
    statIntel: $('#stat-intel'), statThreat: $('#stat-threat'), opsCount: $('#ops-count')
  };
  const minictx = el.mini.getContext('2d');

  const ICON = {
    hostile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
    hostage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="3.4"/><path d="M5.5 21c0-4 2.8-7 6.5-7s6.5 3 6.5 7"/></svg>',
    intel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2.5 21 12l-9 9.5L3 12l9-9.5Z"/><path d="M12 7.5v9M9 12h6"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.6 6.4a8.4 8.4 0 0 1 0 11.2"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="m17 9 5 6M22 9l-5 6"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5-13-7.5Z"/></svg>'
  };

  /* ---------------- persistence ---------------- */
  function loadBest() {
    try { app.best = JSON.parse(localStorage.getItem('breachpoint_best_v2') || '{}') || {}; } catch (e) { app.best = {}; }
  }
  function saveBest() {
    try { localStorage.setItem('breachpoint_best_v2', JSON.stringify(app.best)); } catch (e) {}
  }

  /* ---------------- runtime builder ---------------- */
  function makeOperator(sq, x, y, selected) {
    const w = D.WEAPONS[sq.weapon];
    return {
      id: sq.id, code: sq.code, name: sq.name, role: sq.role, color: sq.color, dim: sq.dim,
      weaponKind: sq.weapon, weapon: w, weaponName: w.name,
      x, y, spawnX: x, spawnY: y, angle: -Math.PI / 2, aimAngle: -Math.PI / 2,
      hp: sq.hp, maxHp: sq.hp, speed: sq.speed * TS, state: 'alive', selected: !!selected,
      path: [], dest: null, targetEnemy: null, repathT: 0, fireFaceT: 0, cooldown: Math.random() * 0.2,
      reloading: false, reloadT: 0, ammo: w.mag, mag: w.mag, muzzle: 0, hitFlash: 0, hitT: 0,
      stats: { kills: 0, shots: 0, hits: 0 }
    };
  }

  function makeEnemy(cx, cy, heavy, id, mapIndex) {
    const hp = heavy ? 118 : 55;
    const base = Math.PI / 2 + (C.hash2(cx, cy, mapIndex + 5) - 0.5) * 1.1;
    return {
      id, cx, cy, x: (cx + 0.5) * TS, y: (cy + 0.5) * TS, heavy, hp, maxHp: hp,
      angle: base, homeAngle: base, scanPhase: C.hash2(cx, cy, 9) * TAU,
      weaponKind: heavy ? 'heavy' : 'smg', visionRange: heavy ? 9.4 : 8.6,
      state: 'idle', alertState: false, stunT: 0, stunMax: 0, lastSeen: null, callT: 0, reactT: 0,
      path: [], pathDest: null, repathT: 0, searchT: 0, nextShotT: 0, burstLeft: 0, lastShotT: -9,
      spottedTimer: 0, hitFlash: 0, muzzle: 0, seed: C.hash2(cx, cy, 13), lastCaller: false
    };
  }

  function buildRuntime(index, mode) {
    const def = D.MAPS[index];
    const cols = def.grid[0].length, rows = def.grid.length;
    const g = {
      mode, mapIndex: index, mapDef: def, cols, rows, worldW: cols * TS, worldH: rows * TS,
      tiles: def.grid.map(r => r.split('')), doors: [], doorGrid: Array.from({ length: rows }, () => new Array(cols).fill(null)),
      operators: [], enemies: [], hostages: [], intelItems: [],
      decals: [], particles: [], tracers: [], grenades: [], floatTexts: [], flashRings: [],
      bg: null, floorGrid: null, time: 0, visTime: 0,
      cam: { x: 0, y: 0, zoom: 0.8, free: false, fx: null, fy: null, fzoom: null, userZoom: 1, shake: 0 },
      flashbangs: def.flashbangs, alertLevel: 'stealth', combatT: 0, outcome: null, outcomeT: 0,
      paused: false, sweepNotified: false, clearNotified: false, hasMoved: false, aim: { active: false, opId: 0, tx: 0, ty: 0, maxRange: 8.5, radius: 3.4 },
      stats: { shots: 0, hits: 0, kills: 0, hostages: 0, intel: 0, opsDown: 0 }, tipIndex: index % D.TIPS.length,
      lastKillRadio: -9, doorSoundT: -9
    };
    let opIdx = 0, enIdx = 0, hoIdx = 0, itIdx = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const ch = g.tiles[y][x];
      if (ch === 'D') {
        const wl = (ax, ay) => C.isWallLike(g, ax, ay);
        const type = (wl(x, y - 1) && wl(x, y + 1)) ? 'h' : 'v';
        const d = { cx: x, cy: y, type, open: 0, target: 0, steel: index === 2 || (index === 1 && (x > 15 && y < 8)) };
        g.doors.push(d); g.doorGrid[y][x] = d;
      }
    }
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const ch = g.tiles[y][x];
      const wx = (x + 0.5) * TS, wy = (y + 0.5) * TS;
      if (ch === 'o') {
        const sq = D.SQUAD[opIdx];
        if (sq) g.operators.push(makeOperator(sq, wx, wy, opIdx === 0));
        opIdx++;
      } else if (ch === 'e' || ch === 'E') {
        g.enemies.push(makeEnemy(x, y, ch === 'E', enIdx++, index));
      } else if (ch === 'h') {
        const shirts = ['#c9bda5', '#a9c4c9', '#cdb2a0', '#b7c2b0'];
        g.hostages.push({ id: hoIdx, x: wx, y: wy, spawnX: wx, spawnY: wy, rescued: false, seen: false, rescuer: null, angle: (C.hash2(x, y, 2) - 0.5) * 1.4, shirt: shirts[hoIdx % 4], seed: C.hash2(x, y, 21), path: [], repathT: 0 });
        hoIdx++;
      } else if (ch === 'i') {
        g.intelItems.push({ id: itIdx, x: wx, y: wy, collected: false, seen: false, seed: C.hash2(x, y, 31) });
        itIdx++;
      }
    }
    if (mode === 'playing' && g.operators.length) {
      // make sure at least one op is selected
      if (!g.operators.some(o => o.selected)) g.operators[0].selected = true;
    }
    g.floorGrid = BG.buildFloorGrid(g);
    g.bg = BG.buildBackground(g);
    S.initFog(g);
    applyCameraMode(g, true);
    return g;
  }

  /* ---------------- camera ---------------- */
  function fitCamera(g) {
    const top = 60, bottom = 98;
    const availW = view.w - 20, availH = view.h - top - bottom - 6;
    const zoom = Math.max(0.35, Math.min(availW / g.worldW, availH / g.worldH));
    return { zoom, x: g.worldW / 2, y: g.worldH / 2 - ((top + availH / 2) - view.h / 2) / zoom };
  }
  function mobileBaseZoom() { return clamp(view.w / 430, 0.86, 1.12); }
  function menuCamera(g) {
    if (view.mobile) {
      const zoom = Math.max(view.w / g.worldW, view.h / g.worldH) * 1.02;
      return { x: g.worldW / 2, y: g.worldH / 2, zoom };
    }
    const areaX = view.w * 0.42, areaW = view.w - areaX - 26, areaH = view.h - 44;
    const zoom = Math.min(areaW / g.worldW, areaH / g.worldH);
    const cx = areaX + areaW / 2, cy = view.h / 2 + 4;
    return { x: g.worldW / 2 - (cx - view.w / 2) / zoom, y: g.worldH / 2 - (cy - view.h / 2) / zoom, zoom };
  }
  function clampFree(g, x, y, zoom) {
    const vw = view.w / zoom, vh = view.h / zoom, mx = 80, my = 80;
    const nx = vw >= g.worldW + 2 * mx ? g.worldW / 2 : clamp(x, vw / 2 - mx, g.worldW - vw / 2 + mx);
    const ny = vh >= g.worldH + 2 * my ? g.worldH / 2 : clamp(y, vh / 2 - my, g.worldH - vh / 2 + my);
    return { x: nx, y: ny, zoom };
  }
  function applyCameraMode(g, snap) {
    let d;
    if (g.mode === 'menu') {
      d = menuCamera(g);
      if (snap) { g.cam.x = d.x; g.cam.y = d.y; g.cam.zoom = d.zoom; return; }
      g.cam.x = lerp(g.cam.x, d.x, 0.1); g.cam.y = lerp(g.cam.y, d.y, 0.1); g.cam.zoom = lerp(g.cam.zoom, d.zoom, 0.1);
      return;
    }
    const cam = g.cam;
    if (cam.free && cam.fx !== null) {
      d = clampFree(g, cam.fx, cam.fy, cam.fzoom);
      if (snap) { cam.x = d.x; cam.y = d.y; cam.zoom = d.zoom; }
      else { cam.x = lerp(cam.x, d.x, 0.45); cam.y = lerp(cam.y, d.y, 0.45); cam.zoom = lerp(cam.zoom, d.zoom, 0.45); }
      return;
    }
    if (view.mobile) {
      const sel = primarySelected(g) || g.operators.find(o => o.state === 'alive') || g.operators[0] || { x: g.worldW / 2, y: g.worldH / 2 };
      const zoom = mobileBaseZoom() * cam.userZoom;
      const vw = view.w / zoom, vh = view.h / zoom;
      const tx = vw >= g.worldW + 40 ? g.worldW / 2 : clamp(sel.x, vw / 2 - 24, g.worldW - vw / 2 + 24);
      const ty = vh >= g.worldH + 40 ? g.worldH / 2 : clamp(sel.y, vh / 2 - 24, g.worldH - vh / 2 + 24);
      d = { x: tx, y: ty, zoom };
    } else {
      d = fitCamera(g);
    }
    const k = snap ? 1 : (view.mobile ? 0.14 : 0.28);
    cam.x = lerp(cam.x, d.x, k); cam.y = lerp(cam.y, d.y, k); cam.zoom = lerp(cam.zoom, d.zoom, k);
  }
  function screenToWorld(g, sx, sy) {
    return { x: (sx - view.w / 2) / g.cam.zoom + g.cam.x, y: (sy - view.h / 2) / g.cam.zoom + g.cam.y };
  }
  function worldToScreen(g, wx, wy) {
    return { x: (wx - g.cam.x) * g.cam.zoom + view.w / 2, y: (wy - g.cam.y) * g.cam.zoom + view.h / 2 };
  }
  function recenterView() {
    const g = app.g;
    if (!g || app.mode !== 'playing') return false;
    g.cam.free = false; g.cam.fx = null; g.cam.fy = null; g.cam.fzoom = null; g.cam.userZoom = 1;
    return true;
  }
  function primarySelected(g) {
    g = g || app.g; if (!g) return null;
    return g.operators.find(o => o.state === 'alive' && o.selected) || null;
  }
  function resize() {
    view.w = window.innerWidth; view.h = window.innerHeight;
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    view.mobile = view.w <= 820;
    el.canvas.width = Math.round(view.w * view.dpr); el.canvas.height = Math.round(view.h * view.dpr);
    if (app.g) { if (app.g.mode === 'menu') applyCameraMode(app.g, true); else if (!app.g.cam.free) { const keep = app.g.mode; applyCameraMode(app.g, true); } }
  }

  window.BP = { D, C, S, BG, A, TS, TAU, clamp, lerp, view, app, el, minictx, ICON, loadBest, saveBest, buildRuntime, makeEnemy, fitCamera, mobileBaseZoom, menuCamera, clampFree, applyCameraMode, screenToWorld, worldToScreen, recenterView, primarySelected, resize };
})();
