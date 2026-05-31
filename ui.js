// ui.js — HUD, menus, minimap, build/upgrade panels, banners, results
import { TOWER_TYPES, TOWER_ORDER } from './tower_system.js';
import { HERO_TYPES } from './hero_system.js';
import { ABILITIES } from './ability_system.js';
import { TECH_TREE, CHALLENGES } from './progression_system.js';
import { MAPS, MAP_ORDER } from './map_system.js';

export class UI {
  constructor(game) {
    this.game = game;
    this.$ = (id) => document.getElementById(id);
    this.activeTab = 'campaign';
    this._dockCards = [];
    this._abilityEls = [];
    this._panelButtons = [];
    this._miniThrottle = 0;
    this._bannerTimer = 0;
    this._toastTimer = 0;

    this._cacheEls();
    this._wireButtons();
    this._wireTabs();
    this._initMinimap();
    this.renderTab(this.activeTab);
  }

  _cacheEls() {
    this.hudGold = this.$('hudGold');
    this.hudLives = this.$('hudLives');
    this.hudWave = this.$('hudWave');
    this.hudCrystal = this.$('hudCrystal');
    this.dock = this.$('dock');
    this.rail = this.$('abilityRail');
    this.sidePanel = this.$('sidePanel');
    this.bannerEl = this.$('banner');
    this.toastEl = this.$('toast');
    this.menuOverlay = this.$('menuOverlay');
    this.resultOverlay = this.$('resultOverlay');
    this.tabContent = this.$('tabContent');
    this.miniCanvas = this.$('minimap');
    this.miniWrap = this.$('miniWrap');
    this.btnStartWave = this.$('btnStartWave');
  }

  _wireButtons() {
    this.$('btnStartWave').addEventListener('click', () => { this.game.waves.requestNextWave(); this.refreshWaveButton(); });
    this.$('btnSpeed').addEventListener('click', () => { const s = this.game.cycleSpeed(); this.$('btnSpeed').textContent = s + '×'; });
    this.$('btnPause').addEventListener('click', () => this.game.togglePause());
    this.$('btnMenu').addEventListener('click', () => { if (this.game.state === 'playing') this.game.togglePause(); });
    this.$('btnResume').addEventListener('click', () => this.game.resume());
    this.$('btnRestart').addEventListener('click', () => { this.hideResult(); this.game.restartMission(); });
    this.$('btnQuit').addEventListener('click', () => { this.hideResult(); this.game.quitToMenu(); });
  }

  _wireTabs() {
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.activeTab = tab.dataset.tab;
        this.renderTab(this.activeTab);
        this.game.audio.sfx('click');
      });
    });
  }

  // ============================================================ HUD update
  update(dt) {
    const g = this.game;
    if (this._lastGold !== g.gold) { this.hudGold.textContent = Math.floor(g.gold); this._lastGold = g.gold; }
    if (this._lastLives !== g.lives) { this.hudLives.textContent = g.lives; this._lastLives = g.lives; }
    if (this._lastCryst !== g.progression.crystals) { this.hudCrystal.textContent = g.progression.crystals; this._lastCryst = g.progression.crystals; }

    if (g.waves.config) {
      const total = g.waves.endless ? '∞' : g.waves.total;
      const wv = g.waves.current + '/' + total;
      if (this._lastWave !== wv) { this.hudWave.textContent = wv; this._lastWave = wv; }
    }

    // banners / toasts
    if (this._bannerTimer > 0) { this._bannerTimer -= dt * 1000; if (this._bannerTimer <= 0) this.bannerEl.classList.remove('show'); }
    if (this._toastTimer > 0) { this._toastTimer -= dt * 1000; if (this._toastTimer <= 0) this.toastEl.classList.remove('show'); }

    // dock affordability + selection
    for (const card of this._dockCards) {
      const cost = this.game.towers.buildCost(card.id);
      const unlocked = this.game.towers.isUnlocked(card.id);
      const sel = this.game.selectedTowerType === card.id;
      card.el.classList.toggle('locked', !unlocked);
      card.el.classList.toggle('sel', sel);
      card.el.style.opacity = (!unlocked) ? '' : (this.game.gold >= cost ? '1' : '0.55');
    }

    // ability cooldowns + hero info
    this._updateAbilityRail(dt);

    // panel buttons affordability
    for (const b of this._panelButtons) {
      if (b.cost == null) continue;
      b.el.disabled = this.game.gold < b.cost;
    }

    // wave button countdown
    this._waveBtnAcc = (this._waveBtnAcc || 0) + dt;
    if (this._waveBtnAcc > 0.2) { this._waveBtnAcc = 0; this.refreshWaveButton(); }

    // minimap (throttled ~12fps)
    this._miniThrottle += dt;
    if (this._miniThrottle > 0.08) { this._miniThrottle = 0; this._drawMinimap(); }
  }

  // ============================================================ banners
  banner(text, ms = 1200) {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add('show');
    this._bannerTimer = ms;
  }
  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this._toastTimer = 1600;
  }
  flashLives() { this.hudLives.parentElement.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 250 }); }
  flashGold() { this.hudGold.parentElement.animate([{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 200 }); }

  // ============================================================ mission enter/exit
  enterMission() {
    this.menuOverlay.classList.remove('show');
    this.resultOverlay.classList.remove('show');
    this.dock.style.display = 'flex';
    this.rail.style.display = 'flex';
    this.miniWrap.style.display = '';
    this.$('topRight').style.display = 'flex';
    document.getElementById('hud').style.display = 'flex';
    this.refreshDock();
    this.refreshAbilities();
    this.refreshWaveButton();
    this.$('btnSpeed').textContent = '1×';
  }
  exitMission() {
    this.menuOverlay.classList.add('show');
    this.resultOverlay.classList.remove('show');
    this.hideSidePanel();
    this.renderTab(this.activeTab);
  }

  // ============================================================ tower dock
  refreshDock() {
    this.dock.innerHTML = '';
    this._dockCards = [];
    for (const id of TOWER_ORDER) {
      const def = TOWER_TYPES[id];
      const cost = this.game.towers.buildCost(id);
      const unlocked = this.game.towers.isUnlocked(id);
      const card = document.createElement('div');
      card.className = 'tower-card' + (unlocked ? '' : ' locked');
      card.innerHTML = `<div class="ti">${def.icon}</div><div class="tn">${def.name}</div><div class="tc">${unlocked ? cost + ' 🪙' : '🔒'}</div>`;
      card.title = def.desc;
      card.addEventListener('click', () => { this.game.selectTowerType(id); this.game.audio.sfx('click'); });
      this.dock.appendChild(card);
      this._dockCards.push({ id, el: card });
    }
  }

  // ============================================================ ability rail
  refreshAbilities() {
    this.rail.innerHTML = '';
    this._abilityEls = [];

    // hero control button
    if (this.game.hero.active) {
      const h = this.game.hero;
      const hb = document.createElement('div');
      hb.className = 'ability';
      hb.style.fontSize = '24px';
      hb.innerHTML = `${HERO_TYPES[h.typeId].icon}<div class="lvl" id="heroLvl">L${h.level}</div>`;
      hb.title = 'Click then click the map to move your hero';
      hb.addEventListener('click', () => {
        if (!this.game.hero.active || this.game.hero.downed) return;
        this.game.hero.moveMode = !this.game.hero.moveMode;
        this.game.selectedAbility = null;
        this.toast(this.game.hero.moveMode ? 'Click map to move hero' : 'Move cancelled');
      });
      this.rail.appendChild(hb);
      this._heroBtn = hb;
    } else this._heroBtn = null;

    for (const id of this.game.abilities.equipped) {
      const ab = ABILITIES[id];
      const unlocked = this.game.progression.isAbilityUnlocked(id);
      const el = document.createElement('div');
      el.className = 'ability' + (unlocked ? '' : ' locked');
      el.innerHTML = `${ab.icon}<div class="cd" style="display:none"></div>`;
      el.title = ab.name + (unlocked ? ' — ' + ab.desc : ' (locked — research in Tech tree)');
      if (unlocked) el.addEventListener('click', () => { this.game.selectAbility(id); this.game.audio.sfx('click'); });
      this.rail.appendChild(el);
      this._abilityEls.push({ id, el, cd: el.querySelector('.cd') });
    }
  }

  _updateAbilityRail(dt) {
    for (const a of this._abilityEls) {
      const left = this.game.abilities.cooldownLeft(a.id);
      const sel = this.game.selectedAbility === a.id;
      a.el.classList.toggle('sel', sel);
      if (left > 0.05) { a.cd.style.display = 'flex'; a.cd.textContent = Math.ceil(left); }
      else a.cd.style.display = 'none';
    }
    if (this._heroBtn && this.game.hero.active) {
      const lvlEl = document.getElementById('heroLvl');
      if (lvlEl) lvlEl.textContent = 'L' + this.game.hero.level;
      this._heroBtn.classList.toggle('sel', this.game.hero.moveMode);
      this._heroBtn.style.opacity = this.game.hero.downed ? '0.4' : '1';
    }
  }

  // ============================================================ start-wave button
  refreshWaveButton() {
    const w = this.game.waves;
    if (!w.config) { this.btnStartWave.textContent = '▶ Start Wave'; return; }
    if (w.state === 'idle' && w.current < w.total) {
      const t = Math.ceil(w.prepRemaining());
      const boss = w.isBossWaveNext() ? '⚠ ' : '';
      this.btnStartWave.textContent = `▶ ${boss}Wave ${w.current + 1} (${t}s)`;
      this.btnStartWave.disabled = false;
    } else if (w.state === 'spawning') {
      this.btnStartWave.textContent = '⚔ Spawning…';
      this.btnStartWave.disabled = true;
    } else if (w.state === 'active') {
      this.btnStartWave.textContent = '▶ Send Next';
      this.btnStartWave.disabled = false;
    } else {
      this.btnStartWave.textContent = '— Final Wave —';
      this.btnStartWave.disabled = true;
    }
  }

  // ============================================================ tower side panel
  showTowerPanel(tower) {
    const def = tower.def, s = tower.s;
    this._panelButtons = [];
    const dps = (s.dmg * s.fireRate * (1 + (s.multishot || 0))).toFixed(0);
    let html = `<h3>${def.icon} ${def.name}</h3>`;
    html += `<div class="stat"><span>Damage</span><b>${s.dmg.toFixed(0)}</b></div>`;
    html += `<div class="stat"><span>Fire Rate</span><b>${s.fireRate.toFixed(2)}/s</b></div>`;
    html += `<div class="stat"><span>Range</span><b>${s.range.toFixed(1)}</b></div>`;
    html += `<div class="stat"><span>Est. DPS</span><b>${dps}</b></div>`;
    if (s.splash) html += `<div class="stat"><span>Splash</span><b>${s.splash.toFixed(1)}</b></div>`;
    if (s.pierce) html += `<div class="stat"><span>Pierce</span><b>${s.pierce}</b></div>`;
    if (s.chain) html += `<div class="stat"><span>Chain</span><b>${s.chain}</b></div>`;
    if (s.slowF) html += `<div class="stat"><span>Slow</span><b>${Math.round((1 - s.slowF) * 100)}%</b></div>`;
    if (s.burnDps) html += `<div class="stat"><span>Burn</span><b>${s.burnDps.toFixed(0)}/s</b></div>`;
    if (def.mode === 'support') html += `<div class="stat"><span>Soldiers</span><b>${s.soldiers}</b></div>`;
    if (s.crit) html += `<div class="stat"><span>Crit</span><b>${Math.round(s.crit * 100)}%</b></div>`;
    html += `<div class="divider"></div><div class="upg-row">`;
    html += this._branchHTML(tower, 'A');
    html += this._branchHTML(tower, 'B');
    html += `</div>`;
    const sellVal = Math.round(tower.invested * 0.65);
    html += `<div class="divider"></div><button class="btn danger small" id="sellBtn" style="width:100%">Sell for ${sellVal} 🪙</button>`;
    this.sidePanel.innerHTML = html;
    this.sidePanel.style.display = 'block';

    // wire upgrade buttons
    ['A', 'B'].forEach(branch => {
      const btn = this.sidePanel.querySelector(`#upg${branch}`);
      if (btn) {
        const cost = this.game.towers.upgradeCost(tower, branch);
        this._panelButtons.push({ el: btn, cost });
        btn.addEventListener('click', () => this.game.towers.upgrade(tower, branch));
      }
    });
    this.sidePanel.querySelector('#sellBtn').addEventListener('click', () => this.game.towers.sell(tower));
  }

  _branchHTML(tower, branch) {
    const data = tower.def[branch];
    const lvl = branch === 'A' ? tower.levelA : tower.levelB;
    const tiers = data.tiers;
    let pips = '';
    for (let i = 0; i < tiers.length; i++) pips += `<div class="pip ${i < lvl ? 'on' : ''}"></div>`;
    const next = tiers[lvl];
    let btn;
    if (next) {
      const cost = this.game.towers.upgradeCost(tower, branch);
      btn = `<button class="btn small" id="upg${branch}" style="width:100%;margin-top:4px">${next.name}<br>${cost} 🪙</button>`;
    } else {
      btn = `<div style="text-align:center;color:#7fb069;font-size:11px;margin-top:6px">MAX</div>`;
    }
    return `<div class="upg-branch"><div class="bt">${data.name}</div>${pips}${btn}</div>`;
  }

  hideSidePanel() { this.sidePanel.style.display = 'none'; this._panelButtons = []; }

  // ============================================================ result / pause
  showPause() {
    this.$('resultTitle').textContent = '⏸ Paused';
    this.$('resultText').textContent = 'The battle awaits your command.';
    this.$('resultRewards').innerHTML = '';
    this.$('btnResume').style.display = '';
    this.resultOverlay.classList.add('show');
  }
  showResult(won, rewards) {
    this.$('btnResume').style.display = 'none';
    this.$('resultTitle').textContent = won ? '🏆 Victory!' : '💀 Defeat';
    this.$('resultText').textContent = won
      ? 'The kingdom stands. Well defended, commander!'
      : 'The core has fallen. Regroup and try again.';
    let rh = `<div style="margin:8px 0;font-size:15px">`;
    rh += `Score: <b style="color:var(--gold)">${this.game.score}</b><br>`;
    rh += `Waves survived: <b>${rewards.wavesReached ?? this.game.waves.current}</b><br>`;
    if (rewards.crystals) rh += `Earned: <b style="color:#8fd3ff">+${rewards.crystals} 💎</b>`;
    if (rewards.tokens) rh += ` <b style="color:#ffb0e0">+${rewards.tokens} 🎟️</b>`;
    if (rewards.firstClear) rh += `<br><span style="color:var(--accent)">★ First clear bonus!</span>`;
    rh += `</div>`;
    this.$('resultRewards').innerHTML = rh;

    // Next level button for campaign wins
    const cfg = this.game.missionConfig;
    if (won && cfg && cfg.kind === 'campaign' && cfg.id < this.game.progression.campaignLength) {
      const nextBtn = document.createElement('button');
      nextBtn.className = 'btn primary';
      nextBtn.textContent = 'Next Level →';
      nextBtn.addEventListener('click', () => {
        this.hideResult();
        this.game.startMission(this.game.progression.campaignLevel(cfg.id + 1));
      });
      this.$('resultRewards').appendChild(nextBtn);
    }
    this.resultOverlay.classList.add('show');
  }
  hideResult() { this.resultOverlay.classList.remove('show'); }

  // ============================================================ minimap
  _initMinimap() {
    this.miniCtx = this.miniCanvas.getContext('2d');
    this.miniCanvas.addEventListener('click', (e) => {
      if (!this.game.mapSystem.bounds || this.game.state !== 'playing') return;
      const r = this.miniCanvas.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width;
      const fz = (e.clientY - r.top) / r.height;
      const b = this.game.mapSystem.bounds;
      this.game.camTarget.x = b.minX + fx * (b.maxX - b.minX);
      this.game.camTarget.z = b.minZ + fz * (b.maxZ - b.minZ);
      this.game._applyCamera();
    });
  }

  _drawMinimap() {
    const ctx = this.miniCtx, ms = this.game.mapSystem;
    if (!ms.grid || this.game.state === 'menu') {
      ctx.clearRect(0, 0, 140, 140);
      return;
    }
    const W = 140, H = 140;
    const b = ms.bounds;
    const sx = W / (b.maxX - b.minX), sz = H / (b.maxZ - b.minZ);
    const toX = (x) => (x - b.minX) * sx;
    const toZ = (z) => (z - b.minZ) * sz;
    const th = ms.theme;

    ctx.fillStyle = '#' + colHex(th.grass);
    ctx.fillRect(0, 0, W, H);
    // path & water cells
    const cw = (b.maxX - b.minX) / ms.cols * sx + 1;
    const ch = (b.maxZ - b.minZ) / ms.rows * sz + 1;
    for (let r = 0; r < ms.rows; r++) {
      for (let c = 0; c < ms.cols; c++) {
        const t = ms.cellType(c, r);
        if (t === 1 || t === 4 || t === 5) ctx.fillStyle = '#' + colHex(th.path);
        else if (t === 3) ctx.fillStyle = '#' + colHex(th.water);
        else continue;
        const w = ms.cellToWorld(c, r);
        ctx.fillRect(toX(w.x) - cw / 2, toZ(w.z) - ch / 2, cw, ch);
      }
    }
    // towers
    for (const tw of this.game.towers.towers) {
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(toX(tw.pos.x) - 2, toZ(tw.pos.z) - 2, 4, 4);
    }
    // enemies
    for (const e of this.game.enemies.list) {
      if (!e.alive) continue;
      ctx.fillStyle = e.boss ? '#ff3a3a' : (e.flying ? '#d06aff' : '#ff7a5a');
      const sz2 = e.boss ? 4 : 2;
      ctx.fillRect(toX(e.mesh.position.x) - sz2 / 2, toZ(e.mesh.position.z) - sz2 / 2, sz2, sz2);
    }
    // hero
    if (this.game.hero.active && !this.game.hero.downed) {
      ctx.fillStyle = '#4af0ff';
      ctx.fillRect(toX(this.game.hero.pos.x) - 2.5, toZ(this.game.hero.pos.z) - 2.5, 5, 5);
    }
    // core
    ctx.fillStyle = '#8fd3ff';
    ctx.beginPath();
    ctx.arc(toX(ms.coreWorld.x), toZ(ms.coreWorld.z), 4, 0, Math.PI * 2);
    ctx.fill();
    // camera view marker
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(toX(this.game.camTarget.x) - 10, toZ(this.game.camTarget.z) - 8, 20, 16);
  }

  // ============================================================ MENUS (tabs)
  renderTab(tab) {
    if (tab === 'campaign') this._renderCampaign();
    else if (tab === 'endless') this._renderEndless();
    else if (tab === 'challenge') this._renderChallenge();
    else if (tab === 'tech') this._renderTech();
    else if (tab === 'help') this._renderHelp();
  }

  _heroSelector() {
    const sel = this.game.progression.selectedHero;
    let h = `<div style="margin-bottom:12px"><div style="font-size:13px;color:var(--parch2);margin-bottom:6px">Choose your Hero:</div><div class="row" style="margin:0;justify-content:flex-start" id="heroSel">`;
    for (const [id, def] of Object.entries(HERO_TYPES)) {
      h += `<div class="btn small ${sel === id ? 'primary' : ''}" data-hero="${id}" title="${def.desc}">${def.icon} ${def.name}<br><span style="font-size:10px;opacity:.8">${def.role}</span></div>`;
    }
    h += `</div></div>`;
    return h;
  }
  _wireHeroSelector() {
    const box = this.tabContent.querySelector('#heroSel');
    if (!box) return;
    box.querySelectorAll('[data-hero]').forEach(b => b.addEventListener('click', () => {
      this.game.progression.selectedHero = b.dataset.hero;
      this.game.progression.persist();
      box.querySelectorAll('[data-hero]').forEach(x => x.classList.remove('primary'));
      b.classList.add('primary');
      this.game.audio.sfx('click');
    }));
  }

  _resourceBar() {
    const p = this.game.progression;
    return `<div class="row" style="margin:0 0 14px;justify-content:center">
      <div class="badge crystal">💎 ${p.crystals}</div>
      <div class="badge token">🎟️ ${p.tokens}</div>
    </div>`;
  }

  _renderCampaign() {
    const p = this.game.progression;
    let h = this._resourceBar() + this._heroSelector();
    h += `<div style="font-size:13px;color:var(--parch2);margin-bottom:8px">Campaign — 50 missions across 5 regions. Complete a mission to unlock the next.</div>`;
    for (let ri = 0; ri < MAP_ORDER.length; ri++) {
      const mapId = MAP_ORDER[ri];
      const theme = MAPS[mapId].theme;
      const firstLevel = ri * 10 + 1;
      const regionLocked = !p.isLevelUnlocked(firstLevel);
      h += `<div class="map-card ${regionLocked ? 'locked' : ''}" style="margin-bottom:10px">`;
      h += `<div class="swatch" style="background:linear-gradient(90deg,#${colHex(theme.grass)},#${colHex(theme.path)},#${colHex(theme.water)})"></div>`;
      h += `<h4>${regionLocked ? '🔒 ' : ''}Region ${ri + 1}: ${MAPS[mapId].name}</h4>`;
      h += `<div class="grid" style="grid-template-columns:repeat(10,1fr);margin-top:8px">`;
      for (let li = 0; li < 10; li++) {
        const n = ri * 10 + li + 1;
        const unlocked = p.isLevelUnlocked(n);
        const done = p.isLevelComplete(n);
        const cls = done ? 'primary' : (unlocked ? '' : '');
        const style = unlocked ? '' : 'opacity:.4;cursor:not-allowed';
        h += `<div class="btn small ${cls}" data-level="${n}" style="${style};text-align:center;padding:6px 0">${done ? '★' : (li + 1)}</div>`;
      }
      h += `</div></div>`;
    }
    this.tabContent.innerHTML = h;
    this._wireHeroSelector();
    this.tabContent.querySelectorAll('[data-level]').forEach(el => {
      el.addEventListener('click', () => {
        const n = +el.dataset.level;
        if (!p.isLevelUnlocked(n)) { this.toast('Complete the previous mission first'); return; }
        this.game.startMission(p.campaignLevel(n));
      });
    });
  }

  _renderEndless() {
    const p = this.game.progression;
    let h = this._resourceBar() + this._heroSelector();
    h += `<div style="font-size:13px;color:var(--parch2);margin-bottom:8px">Endless — survive as long as you can. Earn 💎 every 5 waves and beat your best.</div>`;
    h += `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">`;
    for (const mapId of MAP_ORDER) {
      const theme = MAPS[mapId].theme;
      const best = p.endlessBest[mapId] || 0;
      h += `<div class="map-card" data-endless="${mapId}">
        <div class="swatch" style="background:linear-gradient(90deg,#${colHex(theme.grass)},#${colHex(theme.path)})"></div>
        <h4>${MAPS[mapId].name}</h4>
        <p>Best wave: <b style="color:var(--gold)">${best}</b></p></div>`;
    }
    h += `</div>`;
    this.tabContent.innerHTML = h;
    this._wireHeroSelector();
    this.tabContent.querySelectorAll('[data-endless]').forEach(el => {
      el.addEventListener('click', () => this.game.startMission(p.endlessMission(el.dataset.endless)));
    });
  }

  _renderChallenge() {
    const p = this.game.progression;
    let h = this._resourceBar() + this._heroSelector();
    h += `<div style="font-size:13px;color:var(--parch2);margin-bottom:8px">Challenges — special rules, big rewards. First clear grants full bounty.</div>`;
    h += `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">`;
    for (const [id, ch] of Object.entries(CHALLENGES)) {
      const done = p.completedChallenges.has(id);
      h += `<div class="map-card" data-challenge="${id}">
        <h4>${ch.icon} ${ch.name} ${done ? '✓' : ''}</h4>
        <p>${ch.desc}</p>
        <p style="margin-top:6px;color:#8fd3ff">Reward: ${ch.reward.c} 💎 ${ch.reward.t} 🎟️ · Map: ${MAPS[ch.map].name}</p></div>`;
    }
    h += `</div>`;
    this.tabContent.innerHTML = h;
    this._wireHeroSelector();
    this.tabContent.querySelectorAll('[data-challenge]').forEach(el => {
      el.addEventListener('click', () => this.game.startMission(p.challengeMission(el.dataset.challenge)));
    });
  }

  _renderTech() {
    const p = this.game.progression;
    let h = this._resourceBar();
    h += `<div style="font-size:13px;color:var(--parch2);margin-bottom:10px">Spend 💎 crystals and 🎟️ tokens to permanently upgrade your arsenal. Effects apply to every mission.</div>`;
    for (const [catId, cat] of Object.entries(TECH_TREE)) {
      h += `<h4 style="color:var(--gold);margin:10px 0 6px">${cat.icon} ${cat.name}</h4>`;
      h += `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">`;
      for (const [id, node] of Object.entries(cat.nodes)) {
        const status = p.techStatus(id);
        const cls = status === 'owned' ? 'owned' : (status === 'locked' ? 'locked' : '');
        const costStr = `${node.cost.c || 0} 💎` + (node.cost.t ? ` ${node.cost.t} 🎟️` : '');
        let footer;
        if (status === 'owned') footer = `<div class="cost" style="color:var(--accent)">✓ Researched</div>`;
        else if (status === 'locked') footer = `<div class="cost" style="color:#c98">🔒 Requires prerequisite</div>`;
        else footer = `<div class="cost">${costStr}</div>`;
        h += `<div class="tech-node ${cls}" data-tech="${id}"><h5>${node.name}</h5><p>${node.desc}</p>${footer}</div>`;
      }
      h += `</div>`;
    }
    this.tabContent.innerHTML = h;
    this.tabContent.querySelectorAll('[data-tech]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.dataset.tech;
        const status = p.techStatus(id);
        if (status === 'affordable') {
          p.research(id);
          this.game.audio.sfx('upgrade');
          this._renderTech();
        } else if (status === 'unaffordable') this.toast('Not enough resources');
        else if (status === 'locked') this.toast('Research the prerequisite first');
      });
    });
  }

  _renderHelp() {
    const a = this.game.audio;
    let h = `<div style="font-size:14px;line-height:1.7;color:var(--parch)">
      <h4 style="color:var(--gold)">How to Play</h4>
      <p>Build towers along the enemy path to stop waves from reaching your <b>core</b>. Each leaked enemy costs lives — lose them all and the mission fails.</p>
      <ul style="line-height:1.7">
        <li><b>Build:</b> pick a tower from the bottom dock, then click a green grass tile.</li>
        <li><b>Upgrade/Sell:</b> click a placed tower to open its panel — two upgrade paths per tower.</li>
        <li><b>Abilities:</b> use the right rail. Targeted ones (☄️🏹⚡) need a click on the map; others fire instantly.</li>
        <li><b>Hero:</b> auto-fights and levels up. Click the hero button then the map to reposition.</li>
        <li><b>Start waves early</b> with the top button for bonus gold.</li>
      </ul>
      <h4 style="color:var(--gold)">Controls</h4>
      <p><span class="kbd">Right-drag</span> or <span class="kbd">WASD</span> pan · <span class="kbd">Wheel</span> zoom · <span class="kbd">Q</span>/<span class="kbd">E</span> rotate · <span class="kbd">Space</span> start wave · <span class="kbd">1–8</span> pick tower · <span class="kbd">P</span> pause · <span class="kbd">Esc</span> cancel</p>
      <h4 style="color:var(--gold)">Settings</h4>
      <div class="row" style="justify-content:flex-start">
        <button class="btn small" id="btnMute">${a.enabled ? '🔊 Sound On' : '🔇 Sound Off'}</button>
        <button class="btn small" id="btnMusic">${a.musicOn ? '🎵 Music On' : '🎵 Music Off'}</button>
        <button class="btn small danger" id="btnReset">Reset Progress</button>
      </div>
    </div>`;
    this.tabContent.innerHTML = h;
    this.tabContent.querySelector('#btnMute').addEventListener('click', (e) => { e.target.textContent = a.toggleMute() ? '🔊 Sound On' : '🔇 Sound Off'; });
    this.tabContent.querySelector('#btnMusic').addEventListener('click', (e) => { e.target.textContent = a.toggleMusic() ? '🎵 Music On' : '🎵 Music Off'; });
    this.tabContent.querySelector('#btnReset').addEventListener('click', () => {
      if (confirm('Reset all progress, unlocks and resources?')) {
        this.game.progression.resetAll();
        this.toast('Progress reset');
        this.renderTab('campaign');
        document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'campaign'));
        this.activeTab = 'campaign';
      }
    });
  }
}

function colHex(c) { return ('000000' + (c >>> 0).toString(16)).slice(-6); }
