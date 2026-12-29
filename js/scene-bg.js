/* BREACH POINT — static world painter (pre-rendered rich floor plan) */
(function (global) {
  'use strict';
  const C = global.BP_CORE;
  const { TS, clamp, mulberry32, hash2 } = C;
  const BG_SCALE = 1;

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* Assign a floor material to every walkable cell (spawn / door / entity cells inherit from neighbours) */
  function buildFloorGrid(g) {
    const rows = g.rows, cols = g.cols;
    const grid = Array.from({ length: rows }, () => new Array(cols).fill(null));
    const isFloorChar = (ch) => C.FLOOR_CHARS.includes(ch);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const ch = g.tiles[y][x];
        if (isFloorChar(ch)) { grid[y][x] = ch; }
      }
    }
    // Doors: blend from neighbouring floors
    for (const d of g.doors) {
      const counts = {};
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const nx = d.cx + ox, ny = d.cy + oy;
        const f = isFloorChar(g.tiles[ny] && g.tiles[ny][nx]) ? g.tiles[ny][nx] : null;
        if (f) counts[f] = (counts[f] || 0) + (ox === 0 || oy === 0 ? 2 : 1);
      }
      grid[d.cy][d.cx] = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || '.';
    }
    // Other special cells
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y][x]) continue;
        const ch = g.tiles[y][x];
        if (ch === '~' || C.SOLID_CHARS.has(ch)) continue;
        const counts = {};
        for (let r = 1; r <= 2; r++) {
          for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
            const nx = x + ox, ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            const f = g.tiles[ny][nx];
            if (isFloorChar(f)) counts[f] = (counts[f] || 0) + (1 / r);
          }
          if (Object.keys(counts).length) break;
        }
        grid[y][x] = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || '.';
      }
    }
    return grid;
  }

  /* ---------------- exterior props ---------------- */
  function drawTree(c, x, y, r, rng) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,.45)';
    c.beginPath(); c.ellipse(x + r * 0.28, y + r * 0.38, r * 1.08, r * 0.82, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#12261f';
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    const blobs = 6 + Math.floor(rng() * 3);
    for (let i = 0; i < blobs; i++) {
      const a = rng() * Math.PI * 2, d = rng() * r * 0.55;
      const bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d;
      const br = r * (0.42 + rng() * 0.28);
      const gr = c.createRadialGradient(bx - br * 0.35, by - br * 0.42, br * 0.05, bx, by, br);
      const light = i === 0 || rng() > 0.55;
      gr.addColorStop(0, light ? '#2f6b55' : '#1f4a3d');
      gr.addColorStop(1, light ? '#153a30' : '#0f2c26');
      c.fillStyle = gr;
      c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = 'rgba(160,220,180,.16)';
    for (let i = 0; i < 5; i++) {
      const a = -2.4 + rng() * 1.5, d = r * (0.2 + rng() * 0.45);
      c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + rng() * 1.6, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawBush(c, x, y, r, rng) {
    c.save();
    for (let i = 0; i < 5; i++) {
      const bx = x + (rng() - 0.5) * r * 1.3, by = y + (rng() - 0.5) * r * 0.8;
      const br = r * (0.4 + rng() * 0.35);
      c.fillStyle = i < 2 ? '#184237' : '#0f2d28';
      c.beginPath(); c.arc(bx, by, br, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = 'rgba(120,190,150,.12)';
    c.beginPath(); c.arc(x - r * 0.2, y - r * 0.3, r * 0.3, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function drawLamp(c, x, y, color) {
    c.save();
    // pool of light
    let gr = c.createRadialGradient(x, y, 2, x, y, 108);
    gr.addColorStop(0, 'rgba(' + color + ',.2)');
    gr.addColorStop(0.45, 'rgba(' + color + ',.075)');
    gr.addColorStop(1, 'rgba(' + color + ',0)');
    c.fillStyle = gr;
    c.beginPath(); c.arc(x, y, 108, 0, Math.PI * 2); c.fill();
    // pole base
    c.fillStyle = '#13222e';
    c.beginPath(); c.arc(x, y, 9, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(140,180,205,.35)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x, y, 9, 0, Math.PI * 2); c.stroke();
    c.fillStyle = 'rgba(' + color + ',.9)';
    c.beginPath(); c.arc(x, y, 3.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.beginPath(); c.arc(x - 0.7, y - 0.7, 1.2, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function drawVan(c, x, y) {
    c.save();
    c.translate(x, y);
    c.rotate(-0.025);
    // lightbar ground glow
    for (const [col, ox] of [['79,160,255', -9], ['255,75,95', 9]]) {
      const gr = c.createRadialGradient(ox, -4, 2, ox, -4, 84);
      gr.addColorStop(0, 'rgba(' + col + ',.34)');
      gr.addColorStop(0.5, 'rgba(' + col + ',.11)');
      gr.addColorStop(1, 'rgba(' + col + ',0)');
      c.fillStyle = gr;
      c.beginPath(); c.arc(ox, -4, 84, 0, Math.PI * 2); c.fill();
    }
    // shadow
    c.fillStyle = 'rgba(0,0,0,.6)';
    rr(c, -62, -19, 126, 52, 12); c.fill();
    // wheels
    c.fillStyle = '#05090d';
    for (const wx of [-38, 28]) {
      rr(c, wx - 9, -27, 19, 8, 3); c.fill();
      rr(c, wx - 9, 21, 19, 8, 3); c.fill();
    }
    // body
    const body = c.createLinearGradient(0, -24, 0, 26);
    body.addColorStop(0, '#223443');
    body.addColorStop(0.45, '#132230');
    body.addColorStop(1, '#08111a');
    c.fillStyle = body;
    rr(c, -60, -23, 120, 47, 9); c.fill();
    c.strokeStyle = 'rgba(140,185,215,.32)'; c.lineWidth = 1.2;
    rr(c, -60, -23, 120, 47, 9); c.stroke();
    // hood seams
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(22, -22); c.lineTo(22, 23); c.moveTo(-34, -22); c.lineTo(-34, 23); c.stroke();
    // windshield + cab windows
    c.fillStyle = '#0a1a28';
    rr(c, 15, -18, 19, 36, 4); c.fill();
    const wg = c.createLinearGradient(15, -18, 34, 18);
    wg.addColorStop(0, 'rgba(90,170,220,.38)'); wg.addColorStop(0.5, 'rgba(20,50,75,.25)'); wg.addColorStop(1, 'rgba(80,150,200,.1)');
    c.fillStyle = wg; rr(c, 16.5, -16.5, 16, 33, 3); c.fill();
    c.fillStyle = '#0c1d2c';
    rr(c, 2, -20, 11, 7, 2); c.fill(); rr(c, 2, 13, 11, 7, 2); c.fill();
    // roof detail + stripe
    c.fillStyle = 'rgba(79,209,255,.72)';
    c.fillRect(-57, 8, 78, 3.2);
    c.fillStyle = 'rgba(255,255,255,.78)';
    c.font = "700 11px 'Barlow Condensed', sans-serif";
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if ('letterSpacing' in c) c.letterSpacing = '2px';
    c.fillText('METFORD SWAT', -27, -7);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    // unit number
    c.fillStyle = 'rgba(200,225,240,.45)';
    c.font = "700 9px 'Share Tech Mono', monospace";
    c.fillText('U-12', 48, 12);
    // lightbar
    c.fillStyle = '#070e15'; rr(c, -11, -27, 24, 7, 2.5); c.fill();
    c.fillStyle = '#ff4f61'; rr(c, -10, -26.5, 10, 5, 2); c.fill();
    c.fillStyle = '#55b6ff'; rr(c, 0, -26.5, 10, 5, 2); c.fill();
    c.shadowColor = '#55b6ff'; c.shadowBlur = 12;
    c.fillStyle = 'rgba(160,220,255,.85)'; rr(c, 1, -26, 8, 4, 2); c.fill();
    c.shadowColor = '#ff4f61';
    c.fillStyle = 'rgba(255,150,160,.85)'; rr(c, -9, -26, 8, 4, 2); c.fill();
    c.restore();
  }

  /* ---------------- static indoor objects ---------------- */
  function drawCrate(c, px, py, seed) {
    const cx = px + TS / 2, cy = py + TS / 2;
    const olive = seed > 0.62;
    c.save();
    c.fillStyle = 'rgba(0,0,0,.46)';
    rr(c, px + 8, py + 10, 37, 35, 5); c.fill();
    const g = c.createLinearGradient(px + 5, py + 5, px + 42, py + 43);
    if (olive) { g.addColorStop(0, '#69704a'); g.addColorStop(0.5, '#4b5133'); g.addColorStop(1, '#2c311f'); }
    else { g.addColorStop(0, '#8d6c41'); g.addColorStop(0.5, '#6a4e2d'); g.addColorStop(1, '#3e2c1a'); }
    c.fillStyle = g;
    rr(c, px + 5, py + 5, 38, 38, 4); c.fill();
    c.strokeStyle = 'rgba(255,228,180,.25)'; c.lineWidth = 1.2;
    rr(c, px + 6, py + 6, 36, 36, 3.5); c.stroke();
    // slats
    c.save();
    rr(c, px + 5, py + 5, 38, 38, 4); c.clip();
    c.strokeStyle = 'rgba(0,0,0,.34)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(px + 7, py + 7); c.lineTo(px + 41, py + 41); c.moveTo(px + 41, py + 7); c.lineTo(px + 7, py + 41); c.stroke();
    c.strokeStyle = 'rgba(255,220,170,.16)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(px + 8, py + 7); c.lineTo(px + 42, py + 41); c.stroke();
    c.restore();
    // metal corners
    c.fillStyle = 'rgba(14,22,28,.8)';
    for (const [ox, oy] of [[0, 0], [33, 0], [0, 33], [33, 33]]) {
      c.fillRect(px + 5 + ox, py + 5 + oy, 5, 5);
    }
    c.fillStyle = 'rgba(200,225,240,.35)';
    for (const [ox, oy] of [[1, 1], [34, 1], [1, 34], [34, 34]]) {
      c.beginPath(); c.arc(px + 5 + ox, py + 5 + oy, 0.9, 0, Math.PI * 2); c.fill();
    }
    // label patch
    c.fillStyle = olive ? 'rgba(232,200,96,.6)' : 'rgba(230,210,175,.35)';
    c.fillRect(cx - 8, cy - 2, 16, 5);
    c.fillStyle = 'rgba(10,15,20,.55)';
    c.fillRect(cx - 5, cy - 0.6, 4, 1.4);
    c.fillRect(cx + 1, cy - 0.6, 4, 1.4);
    c.restore();
  }

  function drawRack(c, px, py, seed) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,.5)';
    rr(c, px + 8, py + 9, 36, 36, 4); c.fill();
    const g = c.createLinearGradient(px + 5, py + 5, px + 43, py + 43);
    g.addColorStop(0, '#24394b'); g.addColorStop(0.5, '#152433'); g.addColorStop(1, '#08111a');
    c.fillStyle = g; rr(c, px + 5, py + 5, 38, 38, 4); c.fill();
    c.strokeStyle = 'rgba(120,180,215,.32)'; c.lineWidth = 1.2; rr(c, px + 6, py + 6, 36, 36, 3.5); c.stroke();
    // server blades
    for (let i = 0; i < 5; i++) {
      const y = py + 10 + i * 6;
      c.fillStyle = i % 2 ? 'rgba(6,13,20,.72)' : 'rgba(10,21,32,.72)';
      c.fillRect(px + 9, y, 30, 4.4);
      c.fillStyle = 'rgba(160,205,235,.2)';
      for (let k = 0; k < 5; k++) c.fillRect(px + 11 + k * 4, y + 1.6, 2.4, 1.2);
      const col = seed + i > 0.5 ? '#4fd1ff' : '#6ee7a0';
      c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 5;
      c.beginPath(); c.arc(px + 35, y + 2.2, 1.2, 0, Math.PI * 2); c.fill();
      c.shadowBlur = 0;
    }
    c.restore();
  }

  function drawPlanter(c, px, py, seed) {
    const cx = px + TS / 2, cy = py + TS / 2;
    c.save();
    c.fillStyle = 'rgba(0,0,0,.4)';
    c.beginPath(); c.ellipse(cx + 3, cy + 5, 17, 14, 0, 0, Math.PI * 2); c.fill();
    const pot = c.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 17);
    pot.addColorStop(0, '#727f88'); pot.addColorStop(0.65, '#414c55'); pot.addColorStop(1, '#222b33');
    c.fillStyle = pot; c.beginPath(); c.arc(cx, cy, 15, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(190,220,235,.22)'; c.lineWidth = 1.2;
    c.beginPath(); c.arc(cx, cy, 15, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#1a1510'; c.beginPath(); c.arc(cx, cy, 11.5, 0, Math.PI * 2); c.fill();
    // leaves
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + seed * 5;
      const d = i === 0 ? 0 : 6.5 + (i % 3) * 2.4;
      const lx = cx + Math.cos(a) * d, ly = cy + Math.sin(a) * d;
      const lr = i === 0 ? 7 : 5.2 + (i % 2) * 1.5;
      const lg = c.createRadialGradient(lx - 2, ly - 2, 0.5, lx, ly, lr);
      lg.addColorStop(0, i % 3 === 0 ? '#58a876' : '#3b8a60');
      lg.addColorStop(1, '#174633');
      c.fillStyle = lg;
      c.beginPath(); c.ellipse(lx, ly, lr, lr * (0.62 + (i % 2) * 0.2), a + 0.6, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = 'rgba(200,245,210,.22)';
    c.beginPath(); c.arc(cx - 4, cy - 5, 2.4, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  function drawDeskRun(c, x0, cy, run, seed) {
    const px = x0 * TS, py = cy * TS;
    const w = run * TS;
    c.save();
    c.fillStyle = 'rgba(0,0,0,.45)';
    rr(c, px + 8, py + 12, w - 8, 32, 5); c.fill();
    const g = c.createLinearGradient(px, py + 5, px, py + 44);
    g.addColorStop(0, '#76583f'); g.addColorStop(0.35, '#5c4330'); g.addColorStop(1, '#37271c');
    c.fillStyle = g;
    rr(c, px + 4, py + 6, w - 8, 35, 4); c.fill();
    c.strokeStyle = 'rgba(255,222,180,.24)'; c.lineWidth = 1.2;
    rr(c, px + 5, py + 7, w - 10, 33, 3.5); c.stroke();
    c.fillStyle = 'rgba(0,0,0,.36)';
    c.fillRect(px + 6, py + 37, w - 12, 3.4);
    if (run > 1) {
      c.strokeStyle = 'rgba(0,0,0,.26)'; c.lineWidth = 1;
      for (let i = 1; i < run; i++) {
        c.beginPath(); c.moveTo(px + i * TS, py + 8); c.lineTo(px + i * TS, py + 39); c.stroke();
      }
    }
    // items
    for (let i = 0; i < run; i++) {
      const cx = px + i * TS + TS / 2, s = hash2(x0 + i, cy, 5);
      if (s > 0.32) {
        // monitor
        const mx = cx - 9, my = py + 10;
        c.fillStyle = '#0a121a'; rr(c, mx - 2, my + 11, 12, 3, 1.5); c.fill();
        c.fillStyle = '#17242f'; c.fillRect(mx + 3, my + 9, 4, 5);
        c.fillStyle = '#0a131c'; rr(c, mx, my, 22, 15, 2); c.fill();
        c.strokeStyle = 'rgba(130,190,225,.3)'; c.lineWidth = 1; rr(c, mx + 0.5, my + 0.5, 21, 14, 2); c.stroke();
        const sg = c.createLinearGradient(mx + 2, my + 2, mx + 19, my + 13);
        sg.addColorStop(0, 'rgba(70,170,225,.55)'); sg.addColorStop(1, 'rgba(20,55,85,.35)');
        c.fillStyle = sg; c.fillRect(mx + 2.5, my + 2.5, 17, 10);
        c.fillStyle = 'rgba(180,235,255,.45)'; c.fillRect(mx + 4, my + 4.5, 6, 1.2); c.fillRect(mx + 4, my + 7, 9, 1.2);
      }
      // papers
      const ppx = px + i * TS + 11 + (s * 14), ppy = py + 24 + (i % 2) * 5;
      c.save(); c.translate(ppx + 6, ppy + 4); c.rotate((s - 0.5) * 0.5);
      c.fillStyle = 'rgba(226,222,206,.82)'; c.fillRect(-7, -4.5, 14, 9);
      c.fillStyle = 'rgba(60,70,80,.45)'; c.fillRect(-5, -2.5, 8, 1); c.fillRect(-5, 0, 6, 1); c.fillRect(-5, 2, 4, 1);
      c.restore();
      if (i === 0 || run > 2) {
        // mug
        c.fillStyle = '#c8d7e0'; c.beginPath(); c.arc(px + w - 16 - (i * 20), py + 17, 3.4, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#2c2a28'; c.beginPath(); c.arc(px + w - 16 - (i * 20), py + 17, 2.2, 0, Math.PI * 2); c.fill();
      }
    }
    c.restore();
  }

  function drawSofaRun(c, x0, cy, run, seed, warm) {
    const px = x0 * TS, py = cy * TS;
    const w = run * TS;
    c.save();
    c.fillStyle = 'rgba(0,0,0,.46)';
    rr(c, px + 8, py + 14, w - 8, 32, 8); c.fill();
    const g = c.createLinearGradient(px, py + 8, px, py + 44);
    if (warm) { g.addColorStop(0, '#71384c'); g.addColorStop(0.5, '#4c2436'); g.addColorStop(1, '#28121d'); }
    else { g.addColorStop(0, '#45516d'); g.addColorStop(0.5, '#2e3852'); g.addColorStop(1, '#171e31'); }
    c.fillStyle = g;
    rr(c, px + 4, py + 9, w - 8, 34, 7); c.fill();
    // backrest
    c.fillStyle = 'rgba(255,255,255,.08)';
    rr(c, px + 6, py + 10, w - 12, 12, 5); c.fill();
    c.fillStyle = 'rgba(0,0,0,.3)';
    c.fillRect(px + 6, py + 21.5, w - 12, 2);
    // cushions
    for (let i = 0; i < run; i++) {
      const cx = px + i * TS;
      const cg = c.createLinearGradient(cx, py + 23, cx, py + 41);
      cg.addColorStop(0, warm ? 'rgba(125,63,83,.9)' : 'rgba(78,90,121,.9)');
      cg.addColorStop(1, warm ? 'rgba(61,27,43,.9)' : 'rgba(38,47,72,.9)');
      c.fillStyle = cg;
      rr(c, cx + 9, py + 24, TS - 18, 16, 4); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.1)'; c.lineWidth = 1; rr(c, cx + 9.5, py + 24.5, TS - 19, 15, 4); c.stroke();
    }
    // armrests
    c.fillStyle = warm ? '#5b2b3f' : '#39445f';
    rr(c, px + 4, py + 15, 8, 28, 4); c.fill();
    rr(c, px + w - 12, py + 15, 8, 28, 4); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.1)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(px + 8, py + 19); c.lineTo(px + 8, py + 39); c.moveTo(px + w - 8, py + 19); c.lineTo(px + w - 8, py + 39); c.stroke();
    c.restore();
  }

  /* ---------------- building renderer ---------------- */
  function buildBackground(g) {
    const W = g.worldW, H = g.worldH;
    const cv = document.createElement('canvas');
    cv.width = W * BG_SCALE; cv.height = H * BG_SCALE;
    const c = cv.getContext('2d');
    c.scale(BG_SCALE, BG_SCALE);
    const rng = mulberry32(1337 + g.mapIndex * 113);
    const def = g.mapDef;
    const T = g.tiles;

    /* ---- exterior asphalt ---- */
    let eg = c.createLinearGradient(0, 0, W, H);
    eg.addColorStop(0, '#0b1823'); eg.addColorStop(0.5, '#08131c'); eg.addColorStop(1, '#060e16');
    c.fillStyle = eg; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = 'rgba(130,170,200,' + (0.012 + rng() * 0.022) + ')';
      c.fillRect(rng() * W, rng() * H, 70 + rng() * 160, 45 + rng() * 100);
    }
    c.strokeStyle = 'rgba(120,165,195,.035)'; c.lineWidth = 1;
    for (let x = 0; x <= W; x += TS * 2) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += TS * 2) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (let i = 0; i < 2400; i++) {
      const a = 0.02 + rng() * 0.055;
      c.fillStyle = rng() > 0.8 ? 'rgba(200,220,235,' + a + ')' : 'rgba(1,5,9,' + (a + 0.04) + ')';
      c.fillRect(rng() * W, rng() * H, 1 + rng() * 1.6, 1 + rng() * 1.4);
    }
    // parking bay markings, left & right margins
    c.strokeStyle = 'rgba(205,190,120,.14)'; c.lineWidth = 2;
    for (const x of [18, 1326]) {
      c.beginPath(); c.moveTo(x, 190); c.lineTo(x, 640); c.stroke();
      for (let y = 190; y <= 640; y += 150) { c.beginPath(); c.moveTo(x - 8, y); c.lineTo(x + (x < 100 ? 26 : -26), y); c.stroke(); }
    }
    // kerb hatch bottom-left
    c.fillStyle = 'rgba(205,190,120,.1)';
    for (let i = 0; i < 9; i++) c.fillRect(120 + i * 18, H - 16, 9, 3);

    // building drop shadow
    c.save();
    c.shadowColor = 'rgba(0,0,0,.9)'; c.shadowBlur = 34; c.shadowOffsetX = 10; c.shadowOffsetY = 16;
    c.fillStyle = '#0c1823';
    rr(c, 2 * TS - 2, 2 * TS - 2, 24 * TS + 4, 14 * TS + 4, 5); c.fill();
    c.restore();
    // outer curb
    rr(c, 2 * TS - 8, 2 * TS - 8, 24 * TS + 16, 14 * TS + 16, 8);
    c.lineWidth = 3; c.strokeStyle = 'rgba(92,124,146,.46)'; c.stroke();
    c.lineWidth = 1.2; c.strokeStyle = 'rgba(0,0,0,.55)'; c.stroke();

    /* ---- exterior props ---- */
    const lamps = [
      [22, 76, '255,190,120'], [W - 22, 80, '120,190,255'], [22, H - 34, '255,190,120'], [W - 22, H - 34, '120,190,255']
    ];
    for (const [lx, ly, col] of lamps) drawLamp(c, lx, ly, col);
    for (const [tx, ty] of def.trees) {
      const edge = tx < 100 || tx > W - 100 ? 0.78 : 1;
      drawTree(c, tx, ty, (tx % 7 < 3.5 ? 27 : 22) * edge, rng);
    }
    const bushes = [[112, 62], [1235, 58], [88, 758], [1260, 740], [78, 286], [1270, 320], [96, 520], [1250, 575]];
    for (const [bx, by] of bushes) if (rng() > 0.15) drawBush(c, bx, by, 12 + rng() * 7, rng);
    if (def.van) drawVan(c, def.van.x, def.van.y);

    /* ---- floors ---- */
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < g.cols; x++) {
        const m = g.floorGrid[y][x];
        if (!m) continue;
        const px = x * TS, py = y * TS;
        const h = hash2(x, y, g.mapIndex + 3);
        if (m === '.') {
          const pal = ['#263744', '#23333f', '#273946', '#22323e'];
          c.fillStyle = pal[Math.floor(h * pal.length)];
          c.fillRect(px, py, TS, TS);
          // concrete mottling
          c.fillStyle = 'rgba(255,255,255,' + (0.018 + h * 0.02) + ')';
          c.fillRect(px + 4, py + 4, TS - 8, 2);
          c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(px, py + TS - 1, TS, 1); c.fillRect(px + TS - 1, py, 1, TS);
          const sr = mulberry32(x * 77 + y * 131 + 9);
          for (let k = 0; k < 4; k++) {
            c.fillStyle = sr() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.14)';
            c.fillRect(px + sr() * TS, py + sr() * TS, 1.5 + sr() * 3, 1 + sr() * 2);
          }
          // expansion joints every 2 cells
          if (x % 2 === 0) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(px, py, 1.5, TS); c.fillStyle = 'rgba(170,205,230,.05)'; c.fillRect(px + 1.5, py, 1, TS); }
          if (y % 2 === 0) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(px, py, TS, 1.5); }
        } else if (m === ',') {
          const even = (x + y) % 2 === 0;
          c.fillStyle = even ? '#2c3d4a' : '#253541';
          c.fillRect(px, py, TS, TS);
          // beveled stone edge
          c.fillStyle = even ? 'rgba(255,255,255,.045)' : 'rgba(255,255,255,.025)';
          c.fillRect(px, py, TS, 1); c.fillRect(px, py, 1, TS);
          c.fillStyle = 'rgba(0,0,0,.22)';
          c.fillRect(px, py + TS - 1.5, TS, 1.5); c.fillRect(px + TS - 1.5, py, 1.5, TS);
          if (h > 0.8) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(px + 10 + h * 14, py + 9 + h * 8, 8, 1.4); c.fillRect(px + 20, py + 32, 14, 1.2); }
          // corner inlay
          c.strokeStyle = 'rgba(200,225,240,.05)'; c.lineWidth = 1;
          c.strokeRect(px + 5.5, py + 5.5, TS - 11, TS - 11);
        } else if (m === '_') {
          c.fillStyle = '#473225'; c.fillRect(px, py, TS, TS);
          for (let row = 0; row < 4; row++) {
            const ph = TS / 4;
            const shade = ['#4d3628', '#443023', '#523a2b', '#3f2c20'][Math.floor(hash2(x * 5 + row, y, 2) * 4)];
            c.fillStyle = shade; c.fillRect(px, py + row * ph, TS, ph);
            c.fillStyle = 'rgba(0,0,0,.32)'; c.fillRect(px, py + row * ph + ph - 1, TS, 1);
            c.fillStyle = 'rgba(255,225,190,.06)'; c.fillRect(px, py + row * ph, TS, 1);
            // staggered board joint
            const joint = Math.floor(hash2(x + row * 3, y + row, 7) * (TS - 12)) + 6;
            c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(px + joint, py + row * ph, 1, ph - 1);
            const grain = Math.floor(hash2(x + 2, y + row, 11) * 30) + 4;
            c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(px + grain, py + row * ph + 4, 12, 1);
            c.fillStyle = 'rgba(255,215,170,.045)'; c.fillRect(px + ((grain + 19) % 34) + 2, py + row * ph + 2, 10, 1);
          }
        } else if (m === ':') {
          const even = ((x % 2) + (y % 2)) % 2 === 0;
          c.fillStyle = even ? '#272a41' : '#23263c';
          c.fillRect(px, py, TS, TS);
          // carpet tile seams
          c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1;
          c.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
          c.fillStyle = 'rgba(255,255,255,.035)';
          c.fillRect(px + 1, py + 1, TS - 2, 1);
          const sr = mulberry32(x * 53 + y * 97 + 17);
          for (let k = 0; k < 14; k++) {
            c.fillStyle = sr() > 0.5 ? 'rgba(160,175,225,.06)' : 'rgba(0,0,0,.16)';
            const dx = 5 + Math.floor(sr() * 7) * 6, dy = 5 + Math.floor(sr() * 7) * 6;
            c.fillRect(px + dx, py + dy, 2, 2);
          }
        }
      }
    }

    /* ---- door threshold plates under doors ---- */
    for (const d of g.doors) {
      const px = d.cx * TS, py = d.cy * TS;
      c.save();
      if (d.type === 'h') {
        c.fillStyle = 'rgba(8,14,20,.7)'; c.fillRect(px + TS / 2 - 5, py + 2, 10, TS - 4);
        c.fillStyle = 'rgba(150,180,200,.18)'; c.fillRect(px + TS / 2 - 3, py + 3, 1.5, TS - 6);
      } else {
        c.fillStyle = 'rgba(8,14,20,.7)'; c.fillRect(px + 2, py + TS / 2 - 5, TS - 4, 10);
        c.fillStyle = 'rgba(150,180,200,.18)'; c.fillRect(px + 3, py + TS / 2 - 3, TS - 6, 1.5);
      }
      c.restore();
    }

    /* ---- room labels ---- */
    c.save();
    c.font = "600 10px 'Share Tech Mono', monospace";
    if ('letterSpacing' in c) c.letterSpacing = '1.6px';
    for (const lb of def.labels) {
      c.fillStyle = 'rgba(3,9,14,.45)';
      c.fillText('// ' + lb.text, lb.x * TS + 1.2, lb.y * TS + 1.2);
      c.fillStyle = 'rgba(178,210,232,.34)';
      c.fillText('// ' + lb.text, lb.x * TS, lb.y * TS);
    }
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.restore();

    // small floor guide chevrons from insertion toward the centre
    c.save();
    c.globalAlpha = 0.22; c.strokeStyle = '#9fd6f2'; c.lineWidth = 2; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const yy = (14.9 - i * 0.34) * TS;
      c.beginPath(); c.moveTo(14 * TS - 7, yy + 5); c.lineTo(14 * TS, yy); c.lineTo(14 * TS + 7, yy + 5); c.stroke();
    }
    c.restore();

    /* ---- ambient lights ---- */
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const L of def.lights || []) {
      const lx = L.x * TS, ly = L.y * TS, r = L.r * TS;
      const lg = c.createRadialGradient(lx, ly, r * 0.04, lx, ly, r);
      lg.addColorStop(0, 'rgba(' + L.color + ',' + L.a + ')');
      lg.addColorStop(0.45, 'rgba(' + L.color + ',' + (L.a * 0.45) + ')');
      lg.addColorStop(1, 'rgba(' + L.color + ',0)');
      c.fillStyle = lg;
      c.fillRect(lx - r, ly - r, r * 2, r * 2);
    }
    c.restore();

    /* ---- shadows cast by walls onto floors ---- */
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < g.cols; x++) {
        if (T[y][x] !== '#') continue;
        const px = x * TS, py = y * TS;
        const floorAt = (nx, ny) => g.floorGrid[ny] && g.floorGrid[ny][nx];
        if (floorAt(x, y - 1)) {
          const gr = c.createLinearGradient(0, py - 11, 0, py);
          gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.5)');
          c.fillStyle = gr; c.fillRect(px, py - 11, TS, 11);
        }
        if (floorAt(x - 1, y)) {
          const gr = c.createLinearGradient(px - 10, 0, px, 0);
          gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.4)');
          c.fillStyle = gr; c.fillRect(px - 10, py, 10, TS);
        }
        if (floorAt(x, y + 1)) {
          const gr = c.createLinearGradient(0, py + TS, 0, py + TS + 7);
          gr.addColorStop(0, 'rgba(0,0,0,.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr; c.fillRect(px, py + TS, TS, 7);
        }
        if (floorAt(x + 1, y)) {
          const gr = c.createLinearGradient(px + TS, 0, px + TS + 7, 0);
          gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr; c.fillRect(px + TS, py, 7, TS);
        }
      }
    }

    /* ---- static objects ---- */
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < g.cols; x++) {
        const ch = T[y][x];
        const px = x * TS, py = y * TS;
        const seed = hash2(x, y, 4);
        if (ch === 'c') drawCrate(c, px, py, seed);
        else if (ch === 'R') drawRack(c, px, py, seed);
        else if (ch === 'p') drawPlanter(c, px, py, seed);
        else if (ch === 't') {
          if (T[y][x - 1] === 't') continue;
          let run = 1; while (T[y][x + run] === 't') run++;
          drawDeskRun(c, x, y, run, seed);
        } else if (ch === 's') {
          if (T[y][x - 1] === 's') continue;
          let run = 1; while (T[y][x + run] === 's') run++;
          drawSofaRun(c, x, y, run, seed, g.mapIndex === 2);
        }
      }
    }

    /* ---- walls ---- */
    const isWall = (nx, ny) => T[ny] && T[ny][nx] === '#';
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < g.cols; x++) {
        if (T[y][x] !== '#') continue;
        const px = x * TS, py = y * TS;
        const wg = c.createLinearGradient(px, py, px + TS, py + TS);
        wg.addColorStop(0, '#152635'); wg.addColorStop(0.5, '#0f1d2a'); wg.addColorStop(1, '#0a141d');
        c.fillStyle = wg; c.fillRect(px, py, TS, TS);
        // subtle panel detail
        const h = hash2(x, y, 6);
        if (h > 0.55) {
          c.strokeStyle = 'rgba(255,255,255,.035)'; c.lineWidth = 1;
          c.strokeRect(px + 8.5, py + 8.5, TS - 17, TS - 17);
        }
        // exposed edges (facing floor or exterior)
        if (!isWall(x, y - 1)) {
          c.fillStyle = '#466981'; c.fillRect(px, py, TS, 4);
          c.fillStyle = 'rgba(160,205,235,.28)'; c.fillRect(px, py, TS, 1.2);
          c.fillStyle = 'rgba(2,7,12,.5)'; c.fillRect(px, py + 4, TS, 2.2);
        }
        if (!isWall(x - 1, y)) {
          c.fillStyle = '#35546b'; c.fillRect(px, py, 4, TS);
          c.fillStyle = 'rgba(160,205,235,.18)'; c.fillRect(px, py, 1.2, TS);
          c.fillStyle = 'rgba(2,7,12,.45)'; c.fillRect(px + 4, py, 2, TS);
        }
        if (!isWall(x + 1, y)) {
          c.fillStyle = '#1b3042'; c.fillRect(px + TS - 4, py, 4, TS);
          c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(px + TS - 6, py, 2, TS);
        }
        if (!isWall(x, y + 1)) {
          c.fillStyle = '#15293a'; c.fillRect(px, py + TS - 4, TS, 4);
          c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(px, py + TS - 6, TS, 2);
        }
        // corner rivets
        if (h > 0.3) {
          c.fillStyle = 'rgba(150,195,225,.15)';
          c.beginPath(); c.arc(px + 10, py + 11, 1.1, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.arc(px + TS - 10, py + TS - 11, 1.1, 0, Math.PI * 2); c.fill();
        }
      }
    }

    /* ---- facade windows on outer walls ---- */
    for (let y = 0; y < g.rows; y++) {
      for (let x = 0; x < g.cols; x++) {
        if (T[y][x] !== '#') continue;
        const px = x * TS, py = y * TS;
        const ext = (nx, ny) => T[ny] && T[ny][nx] === '~';
        const pattern = (x * 3 + y * 5) % 4 === 1;
        if (!pattern) continue;
        c.save();
        c.shadowColor = 'rgba(90,200,255,.55)'; c.shadowBlur = 10;
        if (ext(x, y - 1)) {
          rr(c, px + 9, py + 15, 30, 16, 3); c.fillStyle = '#060f17'; c.fill();
          const wg = c.createLinearGradient(px + 9, py + 15, px + 39, py + 31);
          wg.addColorStop(0, 'rgba(130,220,255,.85)'); wg.addColorStop(0.5, 'rgba(50,125,170,.7)'); wg.addColorStop(1, 'rgba(30,80,120,.65)');
          c.fillStyle = wg; c.shadowBlur = 0; rr(c, px + 11, py + 17, 26, 12, 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(px + 13, py + 18.5, 11, 2);
          c.strokeStyle = 'rgba(5,12,18,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px + 24, py + 17); c.lineTo(px + 24, py + 29); c.stroke();
        } else if (ext(x, y + 1)) {
          rr(c, px + 9, py + 17, 30, 16, 3); c.fillStyle = '#060f17'; c.fill();
          const wg = c.createLinearGradient(px + 9, py + 17, px + 39, py + 33);
          wg.addColorStop(0, 'rgba(130,220,255,.85)'); wg.addColorStop(0.5, 'rgba(50,125,170,.7)'); wg.addColorStop(1, 'rgba(30,80,120,.65)');
          c.fillStyle = wg; c.shadowBlur = 0; rr(c, px + 11, py + 19, 26, 12, 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(px + 13, py + 20.5, 11, 2);
          c.strokeStyle = 'rgba(5,12,18,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px + 24, py + 19); c.lineTo(px + 24, py + 31); c.stroke();
        } else if (ext(x - 1, y)) {
          rr(c, px + 15, py + 9, 16, 30, 3); c.fillStyle = '#060f17'; c.fill();
          const wg = c.createLinearGradient(px + 15, py + 9, px + 31, py + 39);
          wg.addColorStop(0, 'rgba(130,220,255,.8)'); wg.addColorStop(0.5, 'rgba(50,125,170,.65)'); wg.addColorStop(1, 'rgba(30,80,120,.6)');
          c.fillStyle = wg; c.shadowBlur = 0; rr(c, px + 17, py + 11, 12, 26, 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(px + 18.5, py + 13, 2, 10);
          c.strokeStyle = 'rgba(5,12,18,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px + 17, py + 24); c.lineTo(px + 29, py + 24); c.stroke();
        } else if (ext(x + 1, y)) {
          rr(c, px + 17, py + 9, 16, 30, 3); c.fillStyle = '#060f17'; c.fill();
          const wg = c.createLinearGradient(px + 17, py + 9, px + 33, py + 39);
          wg.addColorStop(0, 'rgba(130,220,255,.8)'); wg.addColorStop(0.5, 'rgba(50,125,170,.65)'); wg.addColorStop(1, 'rgba(30,80,120,.6)');
          c.fillStyle = wg; c.shadowBlur = 0; rr(c, px + 19, py + 11, 12, 26, 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(px + 20.5, py + 13, 2, 10);
          c.strokeStyle = 'rgba(5,12,18,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(px + 19, py + 24); c.lineTo(px + 31, py + 24); c.stroke();
        }
        c.restore();
      }
    }

    return cv;
  }

  global.BP_BG = { buildBackground, buildFloorGrid, rr };
})(window);
