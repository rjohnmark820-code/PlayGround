/* BREACH POINT — dynamic world rendering, fog of war, tactical markers */
(function (global) {
  'use strict';
  const C = global.BP_CORE;
  const { TS, TAU, clamp, lerp, hash2 } = C;
  const rr = global.BP_BG.rr;
  const BG_SCALE = 1;
  const FOG_SCALE = 1;
  const W_LEN = { rifle: 24, shotgun: 23, smg: 20, dmr: 30 };

  function muzzleWorld(op) {
    const wl = W_LEN[op.weaponKind] || 22;
    const lx = 5 + wl + 3, ly = 5;
    const ca = Math.cos(op.angle), sa = Math.sin(op.angle);
    return { x: op.x + ca * lx - sa * ly, y: op.y + sa * lx + ca * ly };
  }

  function initFog(g) {
    const W = g.worldW, H = g.worldH;
    g.fogCanvas = document.createElement('canvas');
    g.fogCanvas.width = W * FOG_SCALE; g.fogCanvas.height = H * FOG_SCALE;
    g.fogCtx = g.fogCanvas.getContext('2d');
    g.exploredCanvas = document.createElement('canvas');
    g.exploredCanvas.width = W * FOG_SCALE; g.exploredCanvas.height = H * FOG_SCALE;
    g.exploredCtx = g.exploredCanvas.getContext('2d');
    g.exploredCtx.setTransform(FOG_SCALE, 0, 0, FOG_SCALE, 0, 0);
    g.fogCtx.setTransform(FOG_SCALE, 0, 0, FOG_SCALE, 0, 0);
    g.visiblePolys = [];
  }

  function computeVisibility(g) {
    g.visiblePolys = [];
    for (const op of g.operators) {
      if (op.state !== 'alive') continue;
      const polyT = C.visibilityPolygon(g, op.x, op.y, 12.5, 156);
      const poly = new Array(polyT.length);
      for (let i = 0; i < polyT.length; i += 2) {
        poly[i] = polyT[i] * TS; poly[i + 1] = polyT[i + 1] * TS;
      }
      g.visiblePolys.push(poly);
    }
    // Paint memory union at full opacity (the overlay itself uses a fixed 40% reveal)
    const ex = g.exploredCtx;
    ex.save();
    ex.fillStyle = '#ffffff';
    for (const poly of g.visiblePolys) {
      ex.beginPath();
      ex.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) ex.lineTo(poly[i], poly[i + 1]);
      ex.closePath();
      ex.fill();
    }
    ex.restore();
  }

  function drawFog(g, c) {
    const f = g.fogCtx, W = g.worldW, H = g.worldH;
    f.save();
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, W, H);
    f.fillStyle = 'rgba(2,6,12,0.955)';
    f.fillRect(0, 0, W, H);
    f.globalCompositeOperation = 'destination-out';
    f.globalAlpha = 0.42;
    f.drawImage(g.exploredCanvas, 0, 0, W, H);
    f.globalAlpha = 1;
    f.fillStyle = '#ffffff';
    for (const poly of g.visiblePolys) {
      f.beginPath();
      f.moveTo(poly[0], poly[1]);
      for (let i = 2; i < poly.length; i += 2) f.lineTo(poly[i], poly[i + 1]);
      f.closePath();
      f.fill();
    }
    f.restore();
    c.drawImage(g.fogCanvas, 0, 0, W, H);
  }

  /* ---------------- doors ---------------- */
  function drawDoor(c, g, d, t) {
    const px = d.cx * TS, py = d.cy * TS;
    const cx = px + TS / 2, cy = py + TS / 2;
    const open = d.open;
    const e = 1 - Math.pow(1 - clamp(open, 0, 1), 3);
    c.save();
    // threshold / plane
    if (d.type === 'h') {
      c.fillStyle = '#0b141d'; c.fillRect(cx - 3, cy - 23, 6, 46);
      c.fillStyle = 'rgba(170,205,230,.2)'; c.fillRect(cx - 1, cy - 22, 1.5, 44);
    } else {
      c.fillStyle = '#0b141d'; c.fillRect(cx - 23, cy - 3, 46, 6);
      c.fillStyle = 'rgba(170,205,230,.2)'; c.fillRect(cx - 22, cy - 1, 44, 1.5);
    }
    // hazard chevrons when closed
    if (open < 0.2) {
      c.fillStyle = 'rgba(255,179,71,.5)';
      for (let i = -2; i <= 2; i++) {
        if (d.type === 'h') c.fillRect(cx - 3, cy + i * 9 - 1.5, 6, 2.5);
        else c.fillRect(cx + i * 9 - 1.5, cy - 3, 2.5, 6);
      }
    }
    const hingeX = d.type === 'h' ? cx : cx - 22;
    const hingeY = d.type === 'h' ? cy - 22 : cy;
    const closedA = d.type === 'h' ? Math.PI / 2 : 0;
    const openA = d.type === 'h' ? 0.14 : -1.36;
    const ang = lerp(closedA, openA, e);
    const steel = d.steel;
    c.translate(hingeX, hingeY);
    c.rotate(ang);
    c.fillStyle = 'rgba(0,0,0,.42)';
    rr(c, 2, 2, 44, 8, 3); c.fill();
    const lg = c.createLinearGradient(0, -4, 0, 4);
    if (steel) { lg.addColorStop(0, '#7d8fa0'); lg.addColorStop(0.45, '#536575'); lg.addColorStop(1, '#293744'); }
    else { lg.addColorStop(0, '#8a6b4a'); lg.addColorStop(0.45, '#624930'); lg.addColorStop(1, '#392819'); }
    c.fillStyle = lg;
    rr(c, 0, -4, 44, 8, 2.4); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 1; rr(c, 0.5, -4, 43, 8, 2.4); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(3, -3, 37, 1.1);
    // reinforcement bands
    c.fillStyle = steel ? 'rgba(160,190,215,.25)' : 'rgba(205,205,210,.24)';
    c.fillRect(8, -4, 3, 8); c.fillRect(22, -4, 3, 8); c.fillRect(35, -4, 3, 8);
    // windows slit for steel doors
    if (steel) { c.fillStyle = 'rgba(130,220,255,.45)'; c.fillRect(13, -1.5, 7, 3); c.fillRect(27, -1.5, 6, 3); }
    // handle
    c.fillStyle = '#e2c27b'; c.beginPath(); c.arc(39, 0, 2.3, 0, TAU); c.fill();
    c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(39, 0, 1, 0, TAU); c.fill();
    c.restore();
    // jamb hardware
    c.save();
    c.fillStyle = '#1b2c3b';
    if (d.type === 'h') { c.fillRect(cx - 4, cy - 24, 8, 4); c.fillRect(cx - 4, cy + 20, 8, 4); }
    else { c.fillRect(cx - 24, cy - 4, 4, 8); c.fillRect(cx + 20, cy - 4, 4, 8); }
    c.restore();
  }

  /* ---------------- decals / floor glow ---------------- */
  function drawDecal(c, d) {
    c.save();
    c.translate(d.x, d.y);
    if (d.type === 'blood') {
      const r = d.r;
      c.fillStyle = 'rgba(92,14,22,' + (d.alpha || 0.5) + ')';
      c.beginPath(); c.ellipse(1, 2, r, r * 0.72, d.rot || 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(120,18,28,' + ((d.alpha || 0.5) * 0.7) + ')';
      for (let i = 0; i < 4; i++) {
        const a = (d.seed || 0.3) * 9 + i * 1.7, dd = r * (0.9 + (i % 3) * 0.25);
        c.beginPath(); c.arc(Math.cos(a) * dd, Math.sin(a) * dd * 0.7, r * (0.14 + (i % 2) * 0.08), 0, TAU); c.fill();
      }
    } else if (d.type === 'scorch') {
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, d.r);
      gr.addColorStop(0, 'rgba(4,7,10,.65)'); gr.addColorStop(0.6, 'rgba(8,10,12,.35)'); gr.addColorStop(1, 'rgba(8,10,12,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, d.r, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.4;
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + (d.seed || 0) * 6;
        c.beginPath(); c.moveTo(Math.cos(a) * d.r * 0.25, Math.sin(a) * d.r * 0.25); c.lineTo(Math.cos(a) * d.r * 0.9, Math.sin(a) * d.r * 0.9); c.stroke();
      }
    }
    c.restore();
  }

  function drawFloorGlow(c, x, y, r, color, t, phase, alpha) {
    const p = 0.5 + 0.5 * Math.sin(t * 2.6 + phase);
    c.save();
    c.globalCompositeOperation = 'lighter';
    const gr = c.createRadialGradient(x, y, r * 0.15, x, y, r * (0.9 + p * 0.14));
    gr.addColorStop(0, 'rgba(' + color + ',' + (alpha * (0.32 + p * 0.2)) + ')');
    gr.addColorStop(0.7, 'rgba(' + color + ',' + (alpha * 0.08) + ')');
    gr.addColorStop(1, 'rgba(' + color + ',0)');
    c.fillStyle = gr; c.beginPath(); c.arc(x, y, r * 1.1, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(' + color + ',' + (0.34 + p * 0.3) + ')';
    c.lineWidth = 1.6; c.setLineDash([4, 5]); c.lineDashOffset = t * 12;
    c.beginPath(); c.arc(x, y, r * (0.8 + p * 0.08), 0, TAU); c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  /* ---------------- entities ---------------- */
  function drawGun(c, kind, heavy) {
    const len = heavy ? 27 : (W_LEN[kind] || 23);
    const y = 5;
    c.save();
    c.lineCap = 'butt';
    // stock
    c.fillStyle = '#111b24';
    rr(c, 1, y - 2.6, 8, 5.2, 1.5); c.fill();
    // body
    c.fillStyle = '#060c12';
    rr(c, 5, y - 2, len - 1, 4, 1.4); c.fill();
    c.fillStyle = 'rgba(170,205,230,.3)';
    c.fillRect(7, y - 1.7, len - 5, 1);
    if (heavy) {
      c.fillStyle = '#1d2a36'; rr(c, 9, y - 3.5, 9, 7, 1.5); c.fill();
      c.fillStyle = '#0a1219'; rr(c, 23, y - 2.6, 12, 5.2, 1.6); c.fill();
      c.fillStyle = 'rgba(255,140,90,.6)'; c.fillRect(11, y - 0.8, 5, 1.4);
    } else if (kind === 'smg') {
      c.fillStyle = '#111d27'; rr(c, 5 + len - 2, y - 2.6, 9, 5.2, 2.2); c.fill();
    } else if (kind === 'dmr') {
      c.fillStyle = '#111d27'; rr(c, 11, y - 4.2, 12, 3.2, 1.4); c.fill();
      c.fillStyle = 'rgba(130,210,255,.55)'; c.beginPath(); c.arc(21, y - 2.6, 1.1, 0, TAU); c.fill();
    } else if (kind === 'shotgun') {
      c.fillStyle = '#2b3844'; rr(c, 14, y + 1.4, 8, 2.4, 1); c.fill();
    }
    c.restore();
  }

  function drawOperator(c, g, op, t, showcase) {
    if (op.state !== 'alive') {
      c.save();
      c.translate(op.x, op.y);
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.beginPath(); c.ellipse(3, 5, 16, 9, 0, 0, TAU); c.fill();
      c.rotate(op.angle + 0.75);
      c.fillStyle = '#1a2631';
      c.beginPath(); c.ellipse(0, 0, 14, 8.5, 0, 0, TAU); c.fill();
      c.strokeStyle = '#4c5d6c'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#2c3a46'; c.beginPath(); c.arc(9, 1, 5.5, 0, TAU); c.fill();
      c.strokeStyle = '#df5c68'; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-3, -9); c.lineTo(-3, -3); c.moveTo(-6, -6); c.lineTo(0, -6); c.stroke();
      c.restore();
      return;
    }
    const col = op.color;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4 + op.id);
    c.save();
    c.translate(op.x, op.y);
    // shadow
    c.fillStyle = 'rgba(0,0,0,.48)';
    c.beginPath(); c.ellipse(3.2, 4.8, 15.5, 12.5, 0, 0, TAU); c.fill();
    // selected base ring on floor
    if (op.selected && !showcase) {
      c.save();
      c.strokeStyle = col; c.globalAlpha = 0.28 + pulse * 0.15; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 17 + pulse * 1.5, 0, TAU); c.stroke();
      c.restore();
    }
    c.rotate(op.angle);
    // facing arc
    c.strokeStyle = col; c.globalAlpha = 0.62; c.lineWidth = 2.2; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 0, 16.5, -0.62, 0.62); c.stroke();
    c.globalAlpha = 1;
    // torso
    const tg = c.createRadialGradient(-3, -4, 1, 0, 0, 13.5);
    tg.addColorStop(0, '#40566a'); tg.addColorStop(0.55, '#233545'); tg.addColorStop(1, '#0e1923');
    c.fillStyle = tg; c.beginPath(); c.arc(0, 0, 12.2, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(2,7,12,.75)'; c.lineWidth = 1.8; c.stroke();
    // shoulder color tabs
    c.fillStyle = col;
    c.beginPath(); c.arc(-1.5, -10.2, 3.3, 0, TAU); c.fill();
    c.beginPath(); c.arc(-1.5, 10.2, 3.3, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1; c.stroke();
    // plate carrier
    c.fillStyle = '#0d1822'; rr(c, -7.5, -7, 11, 14, 3); c.fill();
    c.strokeStyle = 'rgba(160,200,230,.22)'; c.lineWidth = 1; rr(c, -7.5, -7, 11, 14, 3); c.stroke();
    c.fillStyle = 'rgba(160,200,230,.16)'; c.fillRect(-5.5, -4.6, 3.2, 4); c.fillRect(-5.5, 0.6, 3.2, 4);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-1.5, -7, 1.4, 14);
    // helmet
    const hg = c.createRadialGradient(4, -2.2, 0.7, 2, 0, 7.4);
    hg.addColorStop(0, '#6b8399'); hg.addColorStop(0.5, '#354a5d'); hg.addColorStop(1, '#16232e');
    c.fillStyle = hg; c.beginPath(); c.arc(2.2, 0, 6.6, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(2,7,12,.7)'; c.lineWidth = 1.4; c.stroke();
    c.fillStyle = '#071019'; rr(c, 4.1, -4.3, 3.4, 8.6, 1.6); c.fill();
    c.fillStyle = 'rgba(140,220,255,.75)'; c.fillRect(5.3, -3.2, 1.5, 2.2);
    // weapon + hands
    drawGun(c, op.weaponKind, false);
    c.fillStyle = '#1a2a38'; c.strokeStyle = 'rgba(140,185,215,.3)'; c.lineWidth = 1;
    c.beginPath(); c.arc(9.5, 3.6, 3.1, 0, TAU); c.fill(); c.stroke();
    const wl = W_LEN[op.weaponKind] || 22;
    c.beginPath(); c.arc(5 + wl * 0.62, 5.2, 3.3, 0, TAU); c.fill(); c.stroke();
    // muzzle flash
    if (op.muzzle > 0) {
      const mx = 5 + wl + 4, my = 5;
      const a = clamp(op.muzzle / 0.06, 0, 1);
      c.save();
      c.globalCompositeOperation = 'lighter';
      const fg = c.createRadialGradient(mx, my, 0.5, mx, my, 17);
      fg.addColorStop(0, 'rgba(255,250,220,' + (0.95 * a) + ')');
      fg.addColorStop(0.35, 'rgba(255,205,120,' + (0.65 * a) + ')');
      fg.addColorStop(1, 'rgba(255,150,50,0)');
      c.fillStyle = fg; c.beginPath(); c.arc(mx, my, 17, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,240,190,' + (0.9 * a) + ')'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(mx - 1, my); c.lineTo(mx + 13, my); c.moveTo(mx + 2, my - 6); c.lineTo(mx + 7, my); c.lineTo(mx + 2, my + 6); c.stroke();
      c.restore();
    }
    c.restore();
  }

  function drawEnemy(c, g, en, t, showcase) {
    if (en.state === 'dead') {
      c.save();
      c.translate(en.x, en.y);
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.beginPath(); c.ellipse(3, 5, en.heavy ? 18 : 15, en.heavy ? 10 : 9, 0, 0, TAU); c.fill();
      c.rotate(en.angle + 0.9 + en.seed * 0.5);
      c.fillStyle = en.heavy ? '#2a181c' : '#28191c';
      c.beginPath(); c.ellipse(0, 0, en.heavy ? 14.5 : 12.5, en.heavy ? 10 : 8.5, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(5,8,12,.7)'; c.lineWidth = 1.6; c.stroke();
      // fallen weapon
      c.strokeStyle = '#070c11'; c.lineWidth = 3.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(8, 8); c.lineTo(26 + en.seed * 5, 10 - en.seed * 8); c.stroke();
      c.strokeStyle = 'rgba(160,190,215,.25)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(9, 7.2); c.lineTo(25, 9.2); c.stroke();
      // helmet
      c.fillStyle = '#332125'; c.beginPath(); c.arc(8, -1, en.heavy ? 6.4 : 5.6, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1.2; c.stroke();
      c.restore();
      return;
    }
    const R = en.heavy ? 14.2 : 11.6;
    c.save();
    c.translate(en.x, en.y);
    c.fillStyle = 'rgba(0,0,0,.5)';
    c.beginPath(); c.ellipse(3.2, 4.8, R + 3, R + 1, 0, 0, TAU); c.fill();
    if (en.state === 'stunned') {
      c.save();
      c.strokeStyle = 'rgba(255,232,130,' + (0.45 + 0.35 * Math.sin(t * 9 + en.seed * 5)) + ')';
      c.lineWidth = 2; c.setLineDash([4, 5]); c.lineDashOffset = t * 18;
      c.beginPath(); c.arc(0, 0, R + 6, 0, TAU); c.stroke();
      c.restore();
    } else if (en.state === 'alert') {
      c.save();
      c.strokeStyle = 'rgba(255,80,96,' + (0.3 + 0.2 * Math.sin(t * 6 + en.seed * 5)) + ')';
      c.lineWidth = 2.2; c.beginPath(); c.arc(0, 0, R + 5, 0, TAU); c.stroke();
      c.restore();
    }
    c.rotate(en.angle);
    const tg = c.createRadialGradient(-3, -4, 1, 0, 0, R + 1.5);
    tg.addColorStop(0, en.heavy ? '#6a2c31' : '#5b2a2f'); tg.addColorStop(0.6, '#2c1418'); tg.addColorStop(1, '#12080b');
    c.fillStyle = tg; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(2,4,8,.8)'; c.lineWidth = 1.8; c.stroke();
    // shoulder tabs
    c.fillStyle = en.heavy ? '#ff7d52' : '#ff5364';
    c.beginPath(); c.arc(-1.5, -(R - 2.2), en.heavy ? 4.3 : 3.2, 0, TAU); c.fill();
    c.beginPath(); c.arc(-1.5, R - 2.2, en.heavy ? 4.3 : 3.2, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1; c.stroke();
    if (en.heavy) {
      // heavy armour plates
      c.fillStyle = '#231216'; rr(c, -9.5, -9.5, 15, 19, 3.5); c.fill();
      c.strokeStyle = 'rgba(255,135,100,.42)'; c.lineWidth = 1.2; rr(c, -9.5, -9.5, 15, 19, 3.5); c.stroke();
      c.fillStyle = 'rgba(255,140,90,.65)'; c.fillRect(-7.5, -8, 11, 2.2); c.fillRect(-7.5, 5.8, 11, 2.2);
    } else {
      c.fillStyle = '#1c0e12'; rr(c, -7, -6.2, 10, 12.4, 3); c.fill();
      c.strokeStyle = 'rgba(255,150,160,.18)'; c.lineWidth = 1; rr(c, -7, -6.2, 10, 12.4, 3); c.stroke();
    }
    // helmet
    const hg = c.createRadialGradient(3.6, -2.2, 0.6, 2, 0, R * 0.56);
    hg.addColorStop(0, en.heavy ? '#6e4448' : '#5e3b40'); hg.addColorStop(1, '#1e1013');
    c.fillStyle = hg; c.beginPath(); c.arc(2.2, 0, R * 0.52, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = 1.3; c.stroke();
    c.fillStyle = 'rgba(255,95,110,.85)'; c.fillRect(4.2, -3.2, 1.6, 6.4);
    // weapon
    drawGun(c, en.weaponKind || 'smg', en.heavy);
    // hands
    c.fillStyle = '#2a171a';
    c.beginPath(); c.arc(9, 3.8, 3, 0, TAU); c.fill();
    // muzzle flash
    if (en.muzzle > 0 && en.state === 'alert') {
      const wl = en.heavy ? 27 : 20;
      const mx = 5 + wl + 4, my = 5, a = clamp(en.muzzle / 0.07, 0, 1);
      c.save(); c.globalCompositeOperation = 'lighter';
      const fg = c.createRadialGradient(mx, my, 0.5, mx, my, 16);
      fg.addColorStop(0, 'rgba(255,240,210,' + (0.95 * a) + ')');
      fg.addColorStop(0.4, 'rgba(255,150,80,' + (0.65 * a) + ')');
      fg.addColorStop(1, 'rgba(255,80,40,0)');
      c.fillStyle = fg; c.beginPath(); c.arc(mx, my, 16, 0, TAU); c.fill();
      c.restore();
    }
    // hit flash
    if (en.hitFlash > 0) {
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = 'rgba(255,235,235,' + clamp(en.hitFlash / 0.12, 0, 1) * 0.6 + ')';
      c.beginPath(); c.arc(0, 0, R + 2, 0, TAU); c.fill();
    }
    c.restore();
  }

  function drawEnemyCone(c, g, en, t) {
    if (en.state === 'dead' || en.state === 'stunned') return;
    const fovHalf = en.heavy ? 0.85 : 0.95;
    const range = en.heavy ? 9.4 : 8.6;
    const cx = en.x / TS, cy = en.y / TS;
    const rays = 22;
    const pts = [];
    for (let i = 0; i <= rays; i++) {
      const a = en.angle - fovHalf + (i / rays) * fovHalf * 2;
      let d = C.castRay(g, cx, cy, a, range);
      d = Math.max(0.15, d - 0.03);
      pts.push({ x: (cx + Math.cos(a) * d) * TS, y: (cy + Math.sin(a) * d) * TS });
    }
    const alert = en.state === 'alert';
    const col = alert ? '255,70,88' : '255,176,90';
    const a0 = alert ? 0.19 : 0.12;
    c.save();
    const gr = c.createRadialGradient(en.x, en.y, 10, en.x, en.y, range * TS);
    gr.addColorStop(0, 'rgba(' + col + ',' + a0 + ')');
    gr.addColorStop(0.55, 'rgba(' + col + ',' + (a0 * 0.45) + ')');
    gr.addColorStop(1, 'rgba(' + col + ',0)');
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(en.x, en.y);
    for (const p of pts) c.lineTo(p.x, p.y);
    c.closePath(); c.fill();
    c.strokeStyle = 'rgba(' + col + ',' + (alert ? 0.34 : 0.2) + ')'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(en.x, en.y); c.lineTo(pts[0].x, pts[0].y);
    c.moveTo(en.x, en.y); c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); c.stroke();
    c.restore();
  }

  function drawHostage(c, g, h, t) {
    c.save();
    c.translate(h.x, h.y);
    if (!h.rescued) {
      c.fillStyle = 'rgba(0,0,0,.42)';
      c.beginPath(); c.ellipse(2.5, 4.2, 12, 8.5, 0, 0, TAU); c.fill();
      c.rotate(h.angle || 0);
      // kneeling body (cream shirt, teal details)
      c.fillStyle = h.shirt || '#c9bda5';
      c.beginPath(); c.ellipse(0, 0, 10, 7.6, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(5,10,14,.65)'; c.lineWidth = 1.4; c.stroke();
      c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, 1.5, 5, 4, 0, 0, TAU); c.fill();
      // arms tucked
      c.fillStyle = '#a89a82'; c.beginPath(); c.arc(6, -4.5, 2.6, 0, TAU); c.fill(); c.beginPath(); c.arc(6, 4.5, 2.6, 0, TAU); c.fill();
      // head
      c.fillStyle = '#3b2b24'; c.beginPath(); c.arc(1.5, 0, 5.2, 0, TAU); c.fill();
      c.fillStyle = '#59443a'; c.beginPath(); c.arc(0.3, -1.3, 2.7, 0, TAU); c.fill();
    } else {
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.beginPath(); c.ellipse(2.2, 4, 11, 8, 0, 0, TAU); c.fill();
      c.rotate(h.angle || 0);
      c.fillStyle = h.shirt || '#c9bda5';
      c.beginPath(); c.ellipse(0, 0, 9, 6.8, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(110,231,160,.85)'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#6ee7a0'; c.beginPath(); c.arc(-5, -5, 2.8, 0, TAU); c.fill(); c.beginPath(); c.arc(-5, 5, 2.8, 0, TAU); c.fill();
      c.fillStyle = '#3b2b24'; c.beginPath(); c.arc(1.5, 0, 4.6, 0, TAU); c.fill();
      c.fillStyle = '#59443a'; c.beginPath(); c.arc(0.4, -1.2, 2.3, 0, TAU); c.fill();
    }
    c.restore();
  }

  function drawIntel(c, item, t) {
    const bob = Math.sin(t * 3 + item.seed * 6) * 1.6;
    c.save();
    c.translate(item.x, item.y + bob);
    c.fillStyle = 'rgba(0,0,0,.42)';
    c.beginPath(); c.ellipse(2, 8 - bob, 14, 7, 0, 0, TAU); c.fill();
    c.rotate(-0.18);
    // drive / case
    const g = c.createLinearGradient(-12, -9, 12, 9);
    g.addColorStop(0, '#3f627a'); g.addColorStop(0.5, '#1e394f'); g.addColorStop(1, '#0d1c2a');
    c.fillStyle = g; rr(c, -12, -8.5, 24, 17, 3); c.fill();
    c.strokeStyle = 'rgba(130,230,255,.55)'; c.lineWidth = 1.4; rr(c, -12, -8.5, 24, 17, 3); c.stroke();
    c.fillStyle = 'rgba(5,12,18,.75)'; rr(c, -8, -5, 15, 3.2, 1.2); c.fill();
    c.fillStyle = 'rgba(130,235,255,.85)'; c.fillRect(-6.5, -4, 6, 1.4); c.fillRect(1, -4, 3, 1.4);
    c.fillStyle = '#8ff2ff'; c.shadowColor = '#4fd1ff'; c.shadowBlur = 8;
    c.beginPath(); c.arc(8, 4, 1.7, 0, TAU); c.fill();
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(200,240,255,.25)'; c.fillRect(-9, 2, 12, 1.2);
    c.restore();
  }

  /* ---------------- world ---------------- */
  function drawWorld(c, g, t, opts) {
    opts = opts || {};
    c.drawImage(g.bg, 0, 0, g.worldW, g.worldH);

    // pulsing under-glows
    for (const h of g.hostages) {
      if (!h.rescued) drawFloorGlow(c, h.x, h.y, 26, '255,196,100', t, h.seed * 5, 0.42);
      else drawFloorGlow(c, h.x, h.y, 20, '110,231,160', t, h.seed * 5, 0.25);
    }
    for (const it of g.intelItems) {
      if (!it.collected) drawFloorGlow(c, it.x, it.y, 24, '79,209,255', t, it.seed * 5, 0.45);
    }

    // doors
    for (const d of g.doors) drawDoor(c, g, d, t);

    // decals
    for (const d of g.decals) drawDecal(c, d);

    // vision cones
    for (const en of g.enemies) drawEnemyCone(c, g, en, t);

    // entities
    for (const h of g.hostages) drawHostage(c, g, h, t);
    for (const it of g.intelItems) if (!it.collected) drawIntel(c, it, t);
    for (const en of g.enemies) drawEnemy(c, g, en, t, !!opts.showcase);
    for (const op of g.operators) drawOperator(c, g, op, t, !!opts.showcase);

    // grenades
    for (const gr of g.grenades) {
      const pr = clamp(gr.t / gr.dur, 0, 1);
      const gx = lerp(gr.x0, gr.tx, pr), gy = lerp(gr.y0, gr.ty, pr);
      const z = Math.sin(Math.PI * pr) * (26 + gr.dist * 0.12);
      c.save();
      c.fillStyle = 'rgba(0,0,0,' + (0.36 - z * 0.004) + ')';
      c.beginPath(); c.ellipse(gx, gy, 7 - z * 0.05, 4.5 - z * 0.03, 0, 0, TAU); c.fill();
      c.translate(gx, gy - z);
      c.rotate(pr * 14 + gr.spin);
      c.fillStyle = '#39463f'; c.beginPath(); c.arc(0, 0, 5.6, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(200,225,210,.55)'; c.lineWidth = 1.3; c.stroke();
      c.fillStyle = '#ffd766'; c.fillRect(-5, -1.3, 10, 2.6);
      c.fillStyle = '#161f1b'; c.fillRect(-2, -6.6, 4, 2.4);
      c.restore();
    }

    // tracers
    c.save();
    c.lineCap = 'round';
    for (const tr of g.tracers) {
      const a = clamp(tr.life / tr.maxLife, 0, 1);
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = tr.color.replace('ALPHA', (a * 0.24).toFixed(3));
      c.lineWidth = tr.width * 3.2;
      c.beginPath(); c.moveTo(tr.x1, tr.y1); c.lineTo(tr.x2, tr.y2); c.stroke();
      c.strokeStyle = tr.color.replace('ALPHA', (a * 0.95).toFixed(3));
      c.lineWidth = tr.width;
      c.beginPath(); c.moveTo(tr.x1, tr.y1); c.lineTo(tr.x2, tr.y2); c.stroke();
    }
    c.restore();

    // particles
    c.save();
    for (const p of g.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      c.globalAlpha = a * (p.alpha || 1);
      c.fillStyle = p.color;
      if (p.glow) c.globalCompositeOperation = 'lighter'; else c.globalCompositeOperation = 'source-over';
      c.beginPath(); c.arc(p.x, p.y, Math.max(0.2, p.size * (p.shrink ? a : 1)), 0, TAU); c.fill();
    }
    c.restore();

    // ambient dust in lit zones (showcase / active)
    if (!opts.fog) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const px = ((i * 197.3 + t * (6 + (i % 5) * 2)) % g.worldW);
        const py = ((i * 113.7 + Math.sin(t * 0.4 + i) * 18 + g.worldH) % g.worldH);
        c.fillStyle = 'rgba(160,215,255,' + (0.04 + (i % 4) * 0.02) + ')';
        c.beginPath(); c.arc(px, py, 1.2 + (i % 3) * 0.5, 0, TAU); c.fill();
      }
      c.restore();
    }
  }

  /* ---------------- screen-space markers ---------------- */
  function w2s(g, wx, wy) {
    return { x: (wx - g.cam.x) * g.cam.zoom + g.view.w / 2, y: (wy - g.cam.y) * g.cam.zoom + g.view.h / 2 };
  }

  function chip(c, x, y, text, color, opts) {
    opts = opts || {};
    const fs = opts.fs || 11;
    c.save();
    c.font = '700 ' + fs + "px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    if ('letterSpacing' in c) c.letterSpacing = '0.8px';
    const tw = c.measureText(text).width;
    const padX = 6, h = fs + 8;
    const w = tw + padX * 2 + (opts.icon ? 11 : 0);
    c.fillStyle = opts.bg || 'rgba(4,11,18,0.86)';
    rr(c, x - w / 2, y - h / 2, w, h, 3); c.fill();
    c.strokeStyle = opts.border || 'rgba(116,176,212,0.28)'; c.lineWidth = 1; rr(c, x - w / 2 + 0.5, y - h / 2 + 0.5, w - 1, h - 1, 2.6); c.stroke();
    let tx = x - w / 2 + padX;
    if (opts.icon) {
      c.fillStyle = color;
      c.beginPath();
      if (opts.icon === 'hostage') { c.arc(tx + 3, y - 2.4, 2.3, 0, TAU); c.fill(); c.fillRect(tx + 0.5, y + 0.4, 5, 3.2); }
      else if (opts.icon === 'intel') { c.moveTo(tx + 3, y - 4.5); c.lineTo(tx + 6.4, y); c.lineTo(tx + 3, y + 4.5); c.lineTo(tx - 0.4, y); c.closePath(); c.fill(); }
      else if (opts.icon === 'hostile') { c.moveTo(tx + 3, y - 4.5); c.lineTo(tx + 6.5, y + 3.2); c.lineTo(tx - 0.5, y + 3.2); c.closePath(); c.fill(); }
      else if (opts.icon === 'safe') { c.moveTo(tx + 3, y - 4.5); c.lineTo(tx + 6.2, y - 2.6); c.lineTo(tx + 6.2, y + 1); c.lineTo(tx + 3, y + 4.2); c.lineTo(tx - 0.2, y + 1); c.lineTo(tx - 0.2, y - 2.6); c.closePath(); c.fill(); }
      tx += 11;
    }
    c.fillStyle = color;
    c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(text, tx, y + 0.5);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.restore();
    return w;
  }

  function drawMarkers(g, c, t) {
    const z = g.cam.zoom;
    const W = g.view.w, H = g.view.h;
    const onScreen = (p, m) => p.x > -(m || 40) && p.x < W + (m || 40) && p.y > -(m || 40) && p.y < H + (m || 40);
    c.save();

    // dashed path lines + destination reticles + focus brackets
    for (const op of g.operators) {
      if (op.state !== 'alive' || !op.selected) continue;
      if (op.path && op.path.length && op.dest) {
        const a = w2s(g, op.x, op.y), b = w2s(g, op.dest.x, op.dest.y);
        c.save();
        c.strokeStyle = op.color; c.globalAlpha = 0.3; c.lineWidth = 1.3; c.setLineDash([3, 6]); c.lineDashOffset = -t * 22;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        c.setLineDash([]);
        c.globalAlpha = 0.9;
        const r = 9 + Math.sin(t * 4 + op.id) * 1.2;
        c.translate(b.x, b.y);
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
        for (let i = 0; i < 4; i++) {
          c.rotate(Math.PI / 2);
          c.beginPath(); c.moveTo(r + 3, 0); c.lineTo(r + 8, 0); c.stroke();
        }
        c.fillStyle = op.color; c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill();
        c.restore();
      }
      if (op.targetEnemy && op.targetEnemy.state !== 'dead') {
        const en = op.targetEnemy;
        const p = w2s(g, en.x, en.y);
        if (onScreen(p, 30)) {
          c.save();
          c.translate(p.x, p.y);
          c.strokeStyle = '#ff6b78'; c.globalAlpha = 0.7 + 0.25 * Math.sin(t * 8); c.lineWidth = 2;
          const r = 19 + Math.sin(t * 6) * 1.5;
          for (let i = 0; i < 4; i++) {
            c.rotate(Math.PI / 2);
            c.beginPath(); c.moveTo(r - 6, -r); c.lineTo(r, -r); c.lineTo(r, -r + 6); c.stroke();
          }
          c.restore();
          chip(c, p.x, p.y - 34, 'FOCUS FIRE', '#ff8792', { fs: 9, border: 'rgba(255,91,109,.55)', bg: 'rgba(40,10,16,.88)' });
        }
      }
    }

    // operator rings + call-sign chips
    for (const op of g.operators) {
      const p = w2s(g, op.x, op.y);
      if (!onScreen(p, 50)) continue;
      if (op.state !== 'alive') {
        c.save();
        c.strokeStyle = 'rgba(255,91,109,.7)'; c.lineWidth = 1.6;
        c.beginPath(); c.arc(p.x, p.y, 14 * z + 3, 0, TAU); c.stroke();
        c.restore();
        chip(c, p.x, p.y - 26, op.code + ' DOWN', '#ff98a3', { fs: 10, border: 'rgba(255,91,109,.45)' });
        continue;
      }
      if (op.selected) {
        const r = 20 * z + 6 + Math.sin(t * 4 + op.id) * 1.5;
        c.save();
        c.translate(p.x, p.y);
        c.strokeStyle = op.color; c.lineWidth = 1.8; c.globalAlpha = 0.95;
        c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
        c.globalAlpha = 0.55; c.lineWidth = 2.2; c.setLineDash([5, 9]); c.lineDashOffset = -t * 26;
        c.beginPath(); c.arc(0, 0, r + 4.5, 0, TAU); c.stroke();
        c.setLineDash([]);
        // 4 corner brackets
        c.globalAlpha = 0.9; c.lineWidth = 2.4; c.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          c.save(); c.rotate(i * Math.PI / 2 + Math.PI / 4);
          c.beginPath(); c.moveTo(r + 7, -4); c.lineTo(r + 7, 0); c.stroke();
          c.restore();
        }
        c.restore();
        chip(c, p.x, p.y - (r + 11), op.code + ' · ' + op.name, op.color, { fs: 11, border: op.color + '99', bg: 'rgba(4,11,18,0.92)' });
        // small HP bar under chip
        const bw = 46, bx = p.x - bw / 2, by = p.y - (r + 11) + 11;
        c.fillStyle = 'rgba(2,7,12,.8)'; c.fillRect(bx, by, bw, 3.5);
        c.fillStyle = op.hp > 50 ? op.color : (op.hp > 25 ? '#ffb347' : '#ff5b6d');
        c.fillRect(bx, by, bw * clamp(op.hp / op.maxHp, 0, 1), 3.5);
      } else {
        c.save();
        c.strokeStyle = op.color; c.globalAlpha = 0.55; c.lineWidth = 1.4;
        c.beginPath(); c.arc(p.x, p.y, 15 * z + 2, 0, TAU); c.stroke();
        c.restore();
        chip(c, p.x, p.y - 24, op.code, op.color, { fs: 9.5, border: 'rgba(116,176,212,.25)', bg: 'rgba(4,11,18,0.78)' });
      }
    }

    // hostages
    for (const h of g.hostages) {
      if (!h.seen && !h.rescued) continue;
      const p = w2s(g, h.x, h.y);
      if (!onScreen(p, 40)) continue;
      const bob = Math.sin(t * 2.6 + h.seed * 5) * 2;
      if (h.rescued) chip(c, p.x, p.y - 25 - bob * 0.4, 'SAFE', '#7fecad', { fs: 9.5, icon: 'safe', border: 'rgba(110,231,160,.45)' });
      else chip(c, p.x, p.y - 27 - bob, 'HOSTAGE', '#ffcf6e', { fs: 10, icon: 'hostage', border: 'rgba(255,179,71,.55)', bg: 'rgba(26,18,6,0.88)' });
    }
    // intel
    for (const it of g.intelItems) {
      if (it.collected || !it.seen) continue;
      const p = w2s(g, it.x, it.y);
      if (!onScreen(p, 40)) continue;
      const bob = Math.sin(t * 3 + it.seed * 6) * 2;
      chip(c, p.x, p.y - 25 - bob, 'INTEL', '#7fe0ff', { fs: 10, icon: 'intel', border: 'rgba(79,209,255,.55)', bg: 'rgba(6,20,30,0.9)' });
    }

    // enemy markers
    for (const en of g.enemies) {
      if (en.state === 'dead') continue;
      if (en.spottedTimer <= 0) continue;
      const p = w2s(g, en.x, en.y);
      if (!onScreen(p, 40)) continue;
      const stunned = en.state === 'stunned';
      const col = stunned ? '#ffe58a' : (en.alertState ? '#ff7c89' : '#ffb35c');
      const label = stunned ? 'STUNNED' : (en.state === 'alert' ? 'HOSTILE · ALERT' : 'HOSTILE');
      const bob = Math.sin(t * 7 + en.seed * 4) * 1.2;
      chip(c, p.x, p.y - 29 - bob, label, col, { fs: 9, icon: 'hostile', border: col + '88', bg: 'rgba(26,8,12,0.88)' });
      // hp bar
      const bw = 30, bx = p.x - bw / 2, by = p.y - 29 - bob + 10.5;
      c.fillStyle = 'rgba(2,7,12,.85)'; c.fillRect(bx, by, bw, 3);
      c.fillStyle = en.hp / en.maxHp > 0.45 ? '#ff6b78' : '#ffb347';
      c.fillRect(bx, by, bw * clamp(en.hp / en.maxHp, 0, 1), 3);
    }

    // flash rings (after fog so the throw is always visible)
    for (const fr of g.flashRings) {
      const p = w2s(g, fr.x, fr.y);
      const k = 1 - fr.life / fr.maxLife;
      const rr2 = (fr.maxR * (0.25 + k * 0.95)) * z;
      c.save();
      c.globalCompositeOperation = 'lighter';
      const gr = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr2);
      gr.addColorStop(0, 'rgba(255,255,245,' + (0.55 * (1 - k)) + ')');
      gr.addColorStop(0.35, 'rgba(255,245,180,' + (0.22 * (1 - k)) + ')');
      gr.addColorStop(1, 'rgba(255,230,140,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(p.x, p.y, rr2, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,252,225,' + (0.9 * (1 - k)) + ')'; c.lineWidth = 3 * (1 - k) + 1;
      c.beginPath(); c.arc(p.x, p.y, rr2 * 0.82, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(160,220,255,' + (0.55 * (1 - k)) + ')'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(p.x, p.y, rr2 * 1.02, 0, TAU); c.stroke();
      c.restore();
    }

    // floating text
    for (const f of g.floatTexts) {
      const p = w2s(g, f.x, f.y);
      const a = clamp(f.life / f.maxLife, 0, 1);
      c.save();
      c.globalAlpha = Math.min(1, a * 1.6);
      c.font = '800 ' + (f.size || 15) + "px 'Barlow Condensed', 'Arial Narrow', sans-serif";
      if ('letterSpacing' in c) c.letterSpacing = '1.2px';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 3; c.strokeStyle = 'rgba(2,7,12,.8)'; c.strokeText(f.text, p.x, p.y);
      c.fillStyle = f.color; c.fillText(f.text, p.x, p.y);
      if ('letterSpacing' in c) c.letterSpacing = '0px';
      c.restore();
    }

    // flashbang aim preview
    if (g.aim && g.aim.active) {
      const thrower = g.operators.find(o => o.id === g.aim.opId) || g.operators.find(o => o.state === 'alive');
      if (thrower) {
        const mp = w2s(g, thrower.x, thrower.y);
        const maxR = g.aim.maxRange * TS * z;
        const blastR = g.aim.radius * TS * z;
        const tp = { x: g.aim.tx * z + (W / 2 - g.cam.x * z), y: g.aim.ty * z + (H / 2 - g.cam.y * z) };
        c.save();
        // range ring
        c.strokeStyle = 'rgba(255,224,102,.35)'; c.lineWidth = 1.4; c.setLineDash([6, 7]); c.lineDashOffset = t * 16;
        c.beginPath(); c.arc(mp.x, mp.y, maxR, 0, TAU); c.stroke();
        // line
        c.setLineDash([4, 6]); c.strokeStyle = 'rgba(255,236,150,.7)'; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(mp.x, mp.y); c.lineTo(tp.x, tp.y); c.stroke();
        c.setLineDash([]);
        // blast preview
        const gr = c.createRadialGradient(tp.x, tp.y, 4, tp.x, tp.y, blastR);
        gr.addColorStop(0, 'rgba(255,240,160,.22)'); gr.addColorStop(0.7, 'rgba(255,220,90,.09)'); gr.addColorStop(1, 'rgba(255,220,90,0)');
        c.fillStyle = gr; c.beginPath(); c.arc(tp.x, tp.y, blastR, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(255,234,130,.85)'; c.lineWidth = 1.8; c.setLineDash([7, 6]); c.lineDashOffset = -t * 20;
        c.beginPath(); c.arc(tp.x, tp.y, blastR, 0, TAU); c.stroke();
        c.setLineDash([]);
        // target cursor
        c.strokeStyle = '#fff3a8'; c.lineWidth = 1.8;
        c.beginPath(); c.arc(tp.x, tp.y, 10, 0, TAU); c.stroke();
        c.beginPath(); c.moveTo(tp.x - 17, tp.y); c.lineTo(tp.x - 5, tp.y); c.moveTo(tp.x + 5, tp.y); c.lineTo(tp.x + 17, tp.y);
        c.moveTo(tp.x, tp.y - 17); c.lineTo(tp.x, tp.y - 5); c.moveTo(tp.x, tp.y + 5); c.lineTo(tp.x, tp.y + 17); c.stroke();
        c.fillStyle = '#fff3a8'; c.beginPath(); c.arc(tp.x, tp.y, 2, 0, TAU); c.fill();
        c.restore();
      }
    }
    c.restore();
  }

  global.BP_SCENE = {
    W_LEN, muzzleWorld, initFog, computeVisibility, drawFog, drawWorld, drawMarkers, w2s
  };
})(window);
