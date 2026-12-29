/* BREACH POINT — core math, grid pathfinding, raycasting */
(function (global) {
  'use strict';

  const TS = 48;
  const TAU = Math.PI * 2;
  const FLOOR_CHARS = ['.', ',', '_', ':'];
  const SOLID_CHARS = new Set(['#', 'c', 't', 's', 'p', 'R']);
  const OPAQUE_CHARS = new Set(['#', '~', 'c', 't', 's', 'p', 'R']);

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
  const norm = (a) => {
    a = (a + Math.PI) % TAU;
    if (a < 0) a += TAU;
    return a - Math.PI;
  };
  const angleDiff = (a, b) => norm(a - b);
  const turnToward = (cur, target, maxStep) => {
    const d = norm(target - cur);
    if (Math.abs(d) <= maxStep) return target;
    return cur + Math.sign(d) * maxStep;
  };
  const pad2 = (n) => String(Math.floor(n)).padStart(2, '0');
  const fmtTime = (sec) => pad2(Math.floor(sec / 60)) + ':' + pad2(Math.floor(sec % 60));
  const gauss = () => {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  };
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, s = 0) {
    let h = (x * 374761393 + y * 668265263 + (s || 0) * 144665) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const cellOf = (world) => Math.floor(world / TS);

  /* -------- geometry helpers -------- */
  function pointSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return { t: 0, d: Math.hypot(px - ax, py - ay) };
    let t = ((px - ax) * dx + (py - ay) * dy) / l2;
    t = clamp(t, 0, 1);
    return { t, d: Math.hypot(px - (ax + dx * t), py - (ay + dy * t)) };
  }

  /* -------- grid queries -------- */
  function inBounds(g, x, y) {
    return x >= 0 && y >= 0 && x < g.cols && y < g.rows;
  }
  function isWalk(g, x, y) {
    if (!inBounds(g, x, y)) return false;
    const ch = g.tiles[y][x];
    return ch !== '~' && !SOLID_CHARS.has(ch);
  }
  function isOpaque(g, x, y) {
    if (!inBounds(g, x, y)) return true;
    const ch = g.tiles[y][x];
    if (ch === 'D') {
      const d = g.doorGrid[y][x];
      return !d || d.open < 0.45;
    }
    return OPAQUE_CHARS.has(ch);
  }
  function isWallLike(g, x, y) {
    if (!inBounds(g, x, y)) return true;
    const ch = g.tiles[y][x];
    return ch === '#' || ch === '~';
  }

  /* DDA raycast in tile coordinates. Returns distance in tiles to first opaque tile. */
  function castRay(g, x0, y0, angle, maxDist) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let mapX = Math.floor(x0), mapY = Math.floor(y0);
    const deltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const deltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    let stepX, stepY, sideDistX, sideDistY;
    if (dx < 0) { stepX = -1; sideDistX = (x0 - mapX) * deltaX; }
    else { stepX = 1; sideDistX = (mapX + 1 - x0) * deltaX; }
    if (dy < 0) { stepY = -1; sideDistY = (y0 - mapY) * deltaY; }
    else { stepY = 1; sideDistY = (mapY + 1 - y0) * deltaY; }
    let d = 0;
    for (let i = 0; i < 200; i++) {
      if (sideDistX < sideDistY) {
        d = sideDistX; sideDistX += deltaX; mapX += stepX;
      } else {
        d = sideDistY; sideDistY += deltaY; mapY += stepY;
      }
      if (d > maxDist) return maxDist;
      if (isOpaque(g, mapX, mapY)) return d;
    }
    return maxDist;
  }

  /* World-space (pixel) line of sight against opaque tiles and closed doors. */
  function hasLOS(g, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const d = Math.hypot(dx, dy);
    if (d < 1e-4) return true;
    const dT = d / TS;
    return castRay(g, ax / TS, ay / TS, Math.atan2(dy, dx), dT) >= dT - 0.04;
  }

  /* Line-of-walk: no solid tiles along the segment (closed doors count as passable) */
  function clearWalkLine(g, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const d = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(d / 0.12));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = ax + dx * t, y = ay + dy * t;
      if (!isWalk(g, Math.floor(x), Math.floor(y))) return false;
    }
    return true;
  }

  function visibilityPolygon(g, wx, wy, maxDistTiles, rays) {
    const cx = wx / TS, cy = wy / TS;
    const n = rays || 144;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      let d = castRay(g, cx, cy, a, maxDistTiles);
      d = Math.max(0.08, d - 0.025);
      pts.push(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
    }
    return pts;
  }

  /* -------- A* pathfinding on tile grid -------- */
  class MinHeap {
    constructor() { this.a = []; }
    push(node) {
      const a = this.a; a.push(node);
      let i = a.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (a[p].f <= a[i].f) break;
        [a[p], a[i]] = [a[i], a[p]]; i = p;
      }
    }
    pop() {
      const a = this.a;
      const top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < a.length && a[l].f < a[m].f) m = l;
          if (r < a.length && a[r].f < a[m].f) m = r;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]]; i = m;
        }
      }
      return top;
    }
    get size() { return this.a.length; }
  }

  function nearestWalkable(g, cx, cy, preferX, preferY, maxR) {
    maxR = maxR || 6;
    if (isWalk(g, cx, cy)) return { x: cx, y: cy };
    let best = null, bestD = Infinity;
    const px = preferX !== undefined ? preferX : cx + 0.5;
    const py = preferY !== undefined ? preferY : cy + 0.5;
    for (let r = 1; r <= maxR; r++) {
      for (let oy = -r; oy <= r; oy++) {
        for (let ox = -r; ox <= r; ox++) {
          if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
          const x = cx + ox, y = cy + oy;
          if (!isWalk(g, x, y)) continue;
          const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
          if (d < bestD) { bestD = d; best = { x, y }; }
        }
      }
      if (best) break;
    }
    return best;
  }

  /* Returns array of cell coords from start to goal (inclusive), or null */
  function findPathCells(g, sx, sy, gx, gy, maxNodes) {
    if (!isWalk(g, gx, gy)) {
      const n = nearestWalkable(g, gx, gy, gx + 0.5, gy + 0.5, 7);
      if (!n) return null;
      gx = n.x; gy = n.y;
    }
    if (!isWalk(g, sx, sy)) {
      const n = nearestWalkable(g, sx, sy, sx + 0.5, sy + 0.5, 4);
      if (!n) return null;
      sx = n.x; sy = n.y;
    }
    if (sx === gx && sy === gy) return [{ x: gx, y: gy }];
    const cols = g.cols, rows = g.rows;
    const idx = (x, y) => y * cols + x;
    const open = new MinHeap();
    const gScore = new Float32Array(cols * rows).fill(Infinity);
    const came = new Int32Array(cols * rows).fill(-1);
    const closed = new Uint8Array(cols * rows);
    const startI = idx(sx, sy), goalI = idx(gx, gy);
    gScore[startI] = 0;
    const h = (x, y) => {
      const dx = Math.abs(x - gx), dy = Math.abs(y - gy);
      return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };
    open.push({ x: sx, y: sy, i: startI, f: h(sx, sy) });
    let expanded = 0;
    const limit = maxNodes || 2200;
    while (open.size) {
      const cur = open.pop();
      if (closed[cur.i]) continue;
      closed[cur.i] = 1;
      if (cur.i === goalI || ++expanded > limit) {
        if (cur.i !== goalI) return null;
        const out = [];
        let c = cur.i;
        while (c !== -1) {
          out.push({ x: c % cols, y: Math.floor(c / cols) });
          c = came[c];
        }
        out.reverse();
        return out;
      }
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cur.x + dx, ny = cur.y + dy;
          if (!isWalk(g, nx, ny)) continue;
          if (dx && dy) {
            if (!isWalk(g, cur.x + dx, cur.y) || !isWalk(g, cur.x, cur.y + dy)) continue;
          }
          const ni = idx(nx, ny);
          if (closed[ni]) continue;
          let step = dx && dy ? Math.SQRT2 : 1;
          const ch = g.tiles[ny][nx];
          if (ch === 'D') step += 0.35;
          const ng = gScore[cur.i] + step;
          if (ng < gScore[ni]) {
            gScore[ni] = ng;
            came[ni] = cur.i;
            open.push({ x: nx, y: ny, i: ni, f: ng + h(nx, ny) });
          }
        }
      }
    }
    return null;
  }

  /* World-space path (tile centers) simplified with line walking */
  function findPath(g, fromWX, fromWY, toWX, toWY) {
    const cells = findPathCells(g, cellOf(fromWX), cellOf(fromWY), cellOf(toWX), cellOf(toWY));
    if (!cells) return null;
    const pts = cells.map(c => ({ x: (c.x + 0.5) * TS, y: (c.y + 0.5) * TS }));
    if (pts.length) {
      pts[pts.length - 1] = { x: toWX, y: toWY };
      // if final point is not walkable, snap to last cell center
      if (!isWalk(g, cellOf(toWX), cellOf(toWY))) pts[pts.length - 1] = { x: (cells[cells.length - 1].x + 0.5) * TS, y: (cells[cells.length - 1].y + 0.5) * TS };
    }
    if (pts.length <= 2) return pts;
    const out = [];
    let ax = fromWX, ay = fromWY;
    let i = 0;
    while (i < pts.length) {
      let far = i;
      for (let j = pts.length - 1; j > i; j--) {
        if (clearWalkLine(g, ax, ay, pts[j].x, pts[j].y)) { far = j; break; }
      }
      out.push(pts[far]);
      ax = pts[far].x; ay = pts[far].y;
      i = far + 1;
    }
    return out;
  }

  global.BP_CORE = {
    TS, TAU, FLOOR_CHARS, SOLID_CHARS, OPAQUE_CHARS,
    clamp, lerp, dist, norm, angleDiff, turnToward, pad2, fmtTime, gauss, mulberry32, hash2,
    cellOf, pointSegDist, inBounds, isWalk, isOpaque, isWallLike,
    castRay, hasLOS, clearWalkLine, visibilityPolygon, nearestWalkable, findPath, findPathCells
  };
})(window);
