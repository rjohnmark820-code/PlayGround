/* BREACH POINT — menus, HUD DOM, modal/debrief, minimap */
(function () {
  'use strict';
  const B = window.BP;
  const { D, C, S, A, app, el, view, TS, ICON, clamp } = B;
  const minictx = B.minictx;

  /* ============================ menu ============================ */
  function renderMenu() {
    const sel = app.selectedIndex;
    let html = '';
    D.MAPS.forEach((m, i) => {
      const g = app.g && app.g.mapIndex === i && app.g.mode === 'menu' ? app.g : null;
      const hostiles = g ? g.enemies.length : 0, hostages = g ? g.hostages.length : 0, intel = g ? g.intelItems.length : 0;
      const best = app.best[i];
      const bars = [0, 1, 2].map(k => `<i class="${k < m.difficulty ? 'on' + (k === 1 ? ' warn' : k === 2 ? ' hot' : '') : ''}"></i>`).join('');
      html += `<button class="mission-item${i === sel ? ' selected' : ''}" data-mission="${i}" role="option" aria-selected="${i === sel}">
        <span class="m-num">0${i + 1}</span>
        <span class="m-info"><span class="m-name">${m.name}</span><span class="m-sub">${m.place}</span></span>
        <span class="m-right">
          <span class="m-threat t${m.difficulty}">${m.threat} THREAT</span>
          <span class="m-bars">${bars}</span>
          ${best ? `<span class="m-best">BEST ${best.rating} · ${best.score}</span>` : ''}
        </span>
      </button>`;
      if (i === sel) {
        app._menuStats = { hostiles, hostages, intel };
      }
    });
    el.missionList.innerHTML = html;
    const m = D.MAPS[sel], st = app._menuStats || { hostiles: 0, hostages: 0, intel: 0 };
    el.deployCode.textContent = m.code + ' · ' + m.name;
    el.deployThreat.textContent = 'THREAT ' + m.threat;
    el.menuOpCode.textContent = m.code + ' // ' + m.name;
    el.statHostiles.textContent = String(st.hostiles).padStart(2, '0');
    el.statHostages.textContent = String(st.hostages).padStart(2, '0');
    el.statIntel.textContent = String(st.intel).padStart(2, '0');
    el.statThreat.textContent = m.threat;
  }

  function selectMission(i) {
    if (app.mode !== 'menu') return;
    i = clamp(i, 0, D.MAPS.length - 1);
    if (i === app.selectedIndex && app.g) return;
    app.selectedIndex = i;
    app.g = B.buildRuntime(i, 'menu');
    A.ensure(); A.click();
    renderMenu();
  }

  function bootMenu() {
    B.loadBest();
    app.mode = 'menu';
    app.selectedIndex = clamp(Number(localStorage.getItem('breachpoint_last_op') || 0) || 0, 0, D.MAPS.length - 1);
    app.g = B.buildRuntime(app.selectedIndex, 'menu');
    el.menu.classList.remove('hidden', 'leaving');
    el.hud.classList.add('hidden');
    renderMenu();
  }

  /* ============================ radio feed ============================ */
  function radio(text, tone, tag) {
    if (app.mode !== 'playing') return;
    const d = document.createElement('div');
    d.className = 'radio-msg' + (tone ? ' ' + tone : '');
    const b = document.createElement('b'); b.textContent = tag || 'TOC';
    const s = document.createElement('span'); s.textContent = text;
    d.appendChild(b); d.appendChild(s);
    el.radio.appendChild(d);
    while (el.radio.children.length > 4) el.radio.removeChild(el.radio.firstChild);
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 450); }, 7200);
  }
  function clearRadio() { el.radio.innerHTML = ''; }

  /* ============================ HUD builders ============================ */
  function buildObjectives() {
    const g = app.g;
    const defs = [
      { key: 'hostiles', cls: 'hostile', label: 'HOSTILES', icon: ICON.hostile, val: 0, tot: g.enemies.length },
      { key: 'hostages', cls: 'hostage', label: 'HOSTAGES', icon: ICON.hostage, val: 0, tot: g.hostages.length },
      { key: 'intel', cls: 'intel', label: 'INTEL', icon: ICON.intel, val: 0, tot: g.intelItems.length }
    ];
    el.objectives.innerHTML = defs.map(d => `<div class="obj ${d.cls}" data-obj="${d.key}">${d.icon}<span class="ol">${d.label}</span><span class="ov"><span data-val>0</span><small>/${d.tot}</small></span></div>`).join('');
    app.ui.obj = {};
    for (const k of ['hostiles', 'hostages', 'intel']) {
      const root = el.objectives.querySelector(`[data-obj="${k}"]`);
      app.ui.obj[k] = { root, valEl: root.querySelector('[data-val]'), last: -1, done: false };
    }
  }

  function buildSquadDock() {
    const g = app.g;
    el.squadDock.innerHTML = g.operators.map(op => `<button class="op-card" data-op="${op.id}" style="--op-color:${op.color}" title="Select ${op.code} ${op.name}">
      <span class="op-badge">${op.code}<kbd>${op.id + 1}</kbd></span>
      <span class="op-main">
        <span class="op-top"><strong>${op.name}</strong><span class="op-status">READY</span></span>
        <span class="op-weapon">${op.weaponName}</span>
        <span class="op-bars"><span class="op-hp"><i></i></span><span class="op-ammo">${op.mag}/${op.mag}</span></span>
      </span>
    </button>`).join('');
    app.ui.cards = g.operators.map(op => {
      const root = el.squadDock.querySelector(`[data-op="${op.id}"]`);
      return { root, hp: root.querySelector('.op-hp i'), ammo: root.querySelector('.op-ammo'), status: root.querySelector('.op-status'), sig: '' };
    });
  }

  function updateObjectivesHUD() {
    const g = app.g; if (!g || !app.ui.obj) return;
    const vals = {
      hostiles: g.enemies.filter(e => e.state === 'dead').length,
      hostages: g.hostages.filter(h => h.rescued).length,
      intel: g.intelItems.filter(i => i.collected).length
    };
    for (const k in vals) {
      const o = app.ui.obj[k], v = vals[k];
      if (o.last !== v) {
        o.valEl.textContent = String(v);
        const done = v >= o.tot && o.tot > 0;
        if (done && !o.done) { o.root.classList.add('flash'); setTimeout(() => o.root.classList.remove('flash'), 520); }
        o.root.classList.toggle('done', done);
        o.done = done; o.last = v;
      }
    }
  }

  function updateSquadHUD() {
    const g = app.g; if (!g || !app.ui.cards) return;
    for (const op of g.operators) {
      const c = app.ui.cards[op.id]; if (!c) continue;
      let status, ammoText, hpPct = clamp(op.hp / op.maxHp, 0, 1);
      if (op.state !== 'alive') { status = 'DOWN'; ammoText = '--'; }
      else if (op.reloading) { status = 'RELOAD'; ammoText = 'RELOAD'; }
      else { status = op.selected ? (op.path && op.path.length ? 'MOVING' : 'ACTIVE') : 'READY'; ammoText = op.ammo + '/' + op.mag; }
      const sig = [op.selected ? 1 : 0, op.state, op.reloading ? 1 : 0, op.path && op.path.length ? 1 : 0, op.ammo, Math.round(hpPct * 100), status].join('|');
      if (sig === c.sig) continue;
      c.sig = sig;
      c.root.classList.toggle('selected', !!op.selected);
      c.root.classList.toggle('down', op.state !== 'alive');
      c.root.classList.toggle('reloading', op.state === 'alive' && op.reloading);
      c.status.textContent = status;
      c.ammo.textContent = ammoText;
      c.ammo.classList.toggle('low', ammoText !== 'RELOAD' && ammoText !== '--' && op.ammo <= Math.ceil(op.mag * 0.25));
      c.ammo.classList.toggle('empty', ammoText === 'RELOAD');
      c.hp.style.width = Math.round(hpPct * 100) + '%';
      c.hp.style.background = hpPct > 0.5 ? '#6ee7a0' : (hpPct > 0.25 ? '#ffb347' : '#ff5b6d');
    }
  }

  function updateActionsHUD() {
    const g = app.g; if (!g) return;
    const ui = app.ui;
    const key = [g.paused, g.aim.active, g.flashbangs, g.outcome, !!app.modalOpen, g.alertLevel].join('|');
    if (ui.actionsKey === key) return;
    ui.actionsKey = key;
    el.btnPause.classList.toggle('paused', g.paused && !g.aim.active);
    el.pauseIcon.innerHTML = g.paused ? ICON.play : ICON.pause;
    el.pauseLabel.textContent = g.paused ? 'RESUME' : 'PAUSE';
    el.btnFlash.classList.toggle('flash-aim', g.aim.active);
    el.btnFlash.classList.toggle('flash-empty', g.flashbangs <= 0);
    el.btnFlash.disabled = g.flashbangs <= 0 || !g.operators.some(o => o.state === 'alive');
    el.flashCount.textContent = g.aim.active ? 'SELECT TARGET' : 'x' + g.flashbangs + ' · G';
    el.pauseBanner.classList.toggle('hidden', !(g.paused && !g.aim.active && !app.modalOpen && !g.outcome && app.mode === 'playing'));
    el.aimBanner.classList.toggle('hidden', !(g.aim.active && !app.modalOpen && app.mode === 'playing'));
    el.canvas.classList.toggle('aiming', !!(g.aim.active && app.mode === 'playing'));
    const tl = g.alertLevel === 'contact' ? ['threat alert', 'CONTACT'] : g.alertLevel === 'search' ? ['threat contact', 'HOSTILES ALERTED'] : ['threat stealth', 'UNDETECTED'];
    el.threat.className = tl[0];
    el.threat.querySelector('span').textContent = tl[1];
  }

  function updateHUD() {
    const g = app.g; if (!g || app.mode !== 'playing') return;
    const ui = app.ui;
    const sec = Math.floor(g.time);
    if (ui.lastSec !== sec) { ui.lastSec = sec; el.timer.textContent = C.fmtTime(sec); }
    updateObjectivesHUD();
    updateSquadHUD();
    updateActionsHUD();
  }

  function setAimUI() {
    app.ui.actionsKey = null; updateActionsHUD();
  }

  function fadeHint() {
    el.hintBar.classList.add('fade');
  }

  function showHud() {
    el.hud.classList.remove('hidden');
    app.ui.actionsKey = null; app.ui.lastSec = -1;
    setTimeout(() => { if (app.mode === 'playing') el.hintBar.classList.remove('fade'); }, 30);
  }

  /* ============================ modal ============================ */
  function showModal(html, extraClass) {
    el.modalCard.className = 'modal-card' + (extraClass ? ' ' + extraClass : '');
    el.modalCard.innerHTML = html;
    el.modal.classList.remove('hidden');
  }
  function hideModal() {
    el.modal.classList.add('hidden');
    el.modalCard.innerHTML = '';
    app.modalOpen = false;
  }

  function openPauseModal() {
    const g = app.g;
    if (!g || app.mode !== 'playing' || g.outcome) return;
    app.modalOpen = true;
    const tips = [D.TIPS[g.tipIndex % D.TIPS.length], D.TIPS[(g.tipIndex + 2) % D.TIPS.length]];
    const killed = g.enemies.filter(e => e.state === 'dead').length;
    showModal(`<div class="modal-kicker">TACTICAL COMMAND // PAUSED</div>
      <h2 class="modal-title">HOLD <em>POSITION</em></h2>
      <p class="modal-sub">${g.mapDef.code} · ${g.mapDef.name} — ${g.mapDef.place}. Hostiles ${killed}/${g.enemies.length} neutralized. The clock is stopped.</p>
      <div class="modal-rule"></div>
      <div class="pause-grid">
        <div class="pause-tip"><b>TIP 01</b><span>${tips[0]}</span></div>
        <div class="pause-tip"><b>TIP 02</b><span>${tips[1]}</span></div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" data-action="resume">RESUME OPERATION</button>
        <button class="btn" data-action="restart">RESTART OP</button>
        <button class="btn btn-danger" data-action="abort">ABORT TO TOC</button>
      </div>`, '');
    A.click();
  }

  function computeResult(g) {
    const killed = g.enemies.filter(e => e.state === 'dead').length;
    const host = g.hostages.filter(h => h.rescued).length;
    const intel = g.intelItems.filter(i => i.collected).length;
    const aliveOps = g.operators.filter(o => o.state === 'alive').length;
    const shots = g.stats.shots, hits = g.stats.hits;
    const accuracy = shots ? hits / shots : 0;
    const timeBonus = Math.max(0, 180 - g.time) * 0.7;
    const maxScore = g.enemies.length * 40 + g.hostages.length * 70 + g.intelItems.length * 50 + g.operators.length * 60 + 126 + 120;
    const score = Math.round(killed * 40 + host * 70 + intel * 50 + aliveOps * 60 + timeBonus + accuracy * 120);
    const pct = score / Math.max(1, maxScore);
    let rating = 'C';
    if (pct >= 0.88) rating = 'S'; else if (pct >= 0.73) rating = 'A'; else if (pct >= 0.58) rating = 'B';
    return { won: g.outcome === 'won', killed, host, intel, aliveOps, shots, hits, accuracy, score, maxScore, rating, time: g.time };
  }

  function showDebrief() {
    const g = app.g; if (!g) return;
    app.modalOpen = true;
    const r = computeResult(g);
    const def = g.mapDef;
    if (r.won) {
      const prev = app.best[g.mapIndex];
      if (!prev || r.score > prev.score) { app.best[g.mapIndex] = { rating: r.rating, score: r.score, time: r.time }; B.saveBest(); }
      const rc = r.rating.toLowerCase();
      const nextIdx = g.mapIndex + 1;
      const hasNext = nextIdx < D.MAPS.length;
      const chips = [
        `<span class="dobj">HOSTILES ${r.killed}/${g.enemies.length}</span>`,
        `<span class="dobj${r.host === g.hostages.length ? '' : ' miss'}">HOSTAGES ${r.host}/${g.hostages.length}</span>`,
        `<span class="dobj${r.intel === g.intelItems.length ? '' : ' miss'}">INTEL ${r.intel}/${g.intelItems.length}</span>`,
        `<span class="dobj${r.aliveOps === g.operators.length ? '' : ' miss'}">OFFICERS STANDING ${r.aliveOps}/${g.operators.length}</span>`
      ].join('');
      showModal(`<div class="debrief-head">
          <div>
            <div class="modal-kicker">OPERATION COMPLETE // AFTER-ACTION REPORT</div>
            <h2 class="modal-title">TARGET <em>SECURED</em></h2>
            <p class="modal-sub">${def.code} · ${def.name} — ${def.place}. ${r.aliveOps === g.operators.length ? 'All operators are coming home.' : 'The building is clear. We brought ' + r.aliveOps + ' of ' + g.operators.length + ' officers out on their feet.'}</p>
          </div>
          <div class="rating-badge r-${rc}"><b>${r.rating}</b><span>FIELD RATING</span></div>
        </div>
        <div class="debrief-grid">
          <div class="dstat"><b>${C.fmtTime(r.time)}</b><span>MISSION TIME</span></div>
          <div class="dstat"><b>${r.killed}<small>/${g.enemies.length}</small></b><span>HOSTILES DOWN</span></div>
          <div class="dstat"><b>${Math.round(r.accuracy * 100)}<small>%</small></b><span>ACCURACY</span></div>
          <div class="dstat"><b>${r.aliveOps}<small>/${g.operators.length}</small></b><span>OFFICERS STANDING</span></div>
        </div>
        <div class="debrief-score"><span>FIELD SCORE</span><b>${r.score}<em>/ ${r.maxScore}</em></b></div>
        <div class="debrief-obj">${chips}</div>
        <div class="modal-actions">
          ${hasNext ? `<button class="btn btn-primary" data-action="next">NEXT OPERATION</button>` : `<button class="btn btn-primary" data-action="menu">RETURN TO TOC</button>`}
          <button class="btn" data-action="redeploy">REDEPLOY</button>
          ${hasNext ? `<button class="btn btn-danger" data-action="menu">TOC</button>` : ''}
        </div>`, r.rating === 'S' ? 'debrief-card gold' : 'debrief-card');
    } else {
      showModal(`<div class="modal-kicker">OPERATION FAILED // SIGNAL LOST</div>
        <h2 class="modal-title">TEAM <em>DOWN</em></h2>
        <p class="modal-sub">${def.code} · ${def.name} — all operators are out of action. The suspects still hold ${def.place}.</p>
        <div class="modal-rule"></div>
        <div class="debrief-grid">
          <div class="dstat"><b>${C.fmtTime(g.time)}</b><span>MISSION TIME</span></div>
          <div class="dstat"><b>${r.killed}<small>/${g.enemies.length}</small></b><span>HOSTILES DOWN</span></div>
          <div class="dstat"><b>${r.host}<small>/${g.hostages.length}</small></b><span>HOSTAGES SAVED</span></div>
          <div class="dstat"><b>${Math.round(r.accuracy * 100)}<small>%</small></b><span>ACCURACY</span></div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" data-action="redeploy">REDEPLOY TEAM</button>
          <button class="btn btn-danger" data-action="menu">RETURN TO TOC</button>
        </div>`, 'danger');
    }
  }

  function handleModalAction(action) {
    const g = app.g;
    A.ensure(); A.click();
    if (action === 'resume') { B.closePauseModal(); return; }
    if (action === 'restart' || action === 'redeploy') { B.closePauseModal(); B.startMission(g.mapIndex); return; }
    if (action === 'next') { const n = Math.min(D.MAPS.length - 1, g.mapIndex + 1); B.closePauseModal(); B.startMission(n); return; }
    if (action === 'abort' || action === 'menu') { B.closePauseModal(); B.returnToMenu(); return; }
  }

  /* ============================ minimap ============================ */
  function drawMinimap(g) {
    const c = minictx, W = el.mini.width, H = el.mini.height;
    const cw = W / g.cols, ch = H / g.rows;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#03090f'; c.fillRect(0, 0, W, H);
    const fcol = { '.': '#1a2a36', ',': '#20313d', '_': '#34271d', ':': '#28253c' };
    for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
      const m = g.floorGrid[y][x];
      if (m) { c.fillStyle = fcol[m] || '#1a2a36'; c.fillRect(x * cw, y * ch, cw, ch); }
      else if (g.tiles[y][x] === '#') { c.fillStyle = '#2a455c'; c.fillRect(x * cw, y * ch, cw, ch); }
    }
    for (const d of g.doors) {
      c.fillStyle = d.open > 0.45 ? '#ffb347' : '#8a6b4a';
      c.fillRect(d.cx * cw + 1, d.cy * ch + 1, cw - 2, ch - 2);
    }
    c.fillStyle = '#0f2a26';
    for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
      if (g.tiles[y][x] === 'c' || g.tiles[y][x] === 'R' || g.tiles[y][x] === 't' || g.tiles[y][x] === 's' || g.tiles[y][x] === 'p') {
        c.fillStyle = g.tiles[y][x] === 'R' ? '#28455c' : '#4a3e2d'; c.fillRect(x * cw + 2, y * ch + 2, cw - 4, ch - 4);
      }
    }
    const dot = (wx, wy, col, r) => { c.fillStyle = col; c.beginPath(); c.arc((wx / TS) * cw, (wy / TS) * ch, r, 0, B.TAU); c.fill(); };
    for (const it of g.intelItems) if (!it.collected && it.seen) dot(it.x, it.y, '#4fd1ff', 4.2);
    for (const h of g.hostages) if (h.seen || h.rescued) dot(h.x, h.y, h.rescued ? '#6ee7a0' : '#ffcf6e', 3.6);
    for (const en of g.enemies) {
      if (en.state === 'dead') { c.strokeStyle = 'rgba(255,91,109,.4)'; c.lineWidth = 2; const mx = (en.x / TS) * cw, my = (en.y / TS) * ch; c.beginPath(); c.moveTo(mx - 3, my - 3); c.lineTo(mx + 3, my + 3); c.moveTo(mx + 3, my - 3); c.lineTo(mx - 3, my + 3); c.stroke(); }
      else if (en.spottedTimer > 0) dot(en.x, en.y, en.state === 'stunned' ? '#ffe58a' : '#ff5b6d', 3.6);
    }
    for (const op of g.operators) {
      const mx = (op.x / TS) * cw, my = (op.y / TS) * ch;
      if (op.state !== 'alive') { c.strokeStyle = '#ff5b6d'; c.lineWidth = 2; c.beginPath(); c.moveTo(mx - 3, my - 3); c.lineTo(mx + 3, my + 3); c.moveTo(mx + 3, my - 3); c.lineTo(mx - 3, my + 3); c.stroke(); continue; }
      c.fillStyle = op.color; c.beginPath(); c.arc(mx, my, op.selected ? 4.6 : 3.4, 0, B.TAU); c.fill();
      if (op.selected) { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.5; c.beginPath(); c.arc(mx, my, 6.6, 0, B.TAU); c.stroke(); }
    }
    // camera viewport
    const a = B.screenToWorld(g, 0, 0), b = B.screenToWorld(g, view.w, view.h);
    c.save();
    c.beginPath(); c.rect(0, 0, W, H); c.clip();
    c.strokeStyle = 'rgba(155,233,255,.6)'; c.lineWidth = 2;
    c.strokeRect((a.x / TS) * cw, (a.y / TS) * ch, ((b.x - a.x) / TS) * cw, ((b.y - a.y) / TS) * ch);
    c.restore();
  }

  B.renderMenu = renderMenu; B.selectMission = selectMission; B.bootMenu = bootMenu;
  B.radio = radio; B.clearRadio = clearRadio;
  B.buildObjectives = buildObjectives; B.buildSquadDock = buildSquadDock; B.updateHUD = updateHUD;
  B.setAimUI = setAimUI; B.fadeHint = fadeHint; B.showHud = showHud;
  B.showModal = showModal; B.hideModal = hideModal; B.openPauseModal = openPauseModal; B.showDebrief = showDebrief;
  B.handleModalAction = handleModalAction; B.drawMinimap = drawMinimap; B.computeResult = computeResult;

  // static DOM event hooks that belong to UI
  el.missionList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mission]'); if (b) { B.selectMission(Number(b.dataset.mission)); b.blur(); }
  });
  el.modalCard.addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]'); if (b) { B.handleModalAction(b.dataset.action); b.blur(); }
  });
})();
