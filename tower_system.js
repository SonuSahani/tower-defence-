// tower_system.js — 8 towers, targeting, pooled projectiles, effects, upgrades, soldiers
import * as THREE from 'three';

// Each tower: base stats + two upgrade branches (A/B) with 3 tiers each.
// mods keys: dmgAdd, dmgMul, rangeAdd, fireRateMul, splashAdd, slow{f,d}, burn{dps,d},
//            chainAdd, pierceAdd, critAdd, multishotAdd, flying(true), projSpeedMul, soldierAdd, slowAuraAdd
export const TOWER_TYPES = {
  archer: {
    name: 'Archer', icon: '🏹', cost: 80, color: 0x8a9a5b, accent: 0x5a6b30,
    desc: 'Fast single-target arrows. Cheap and reliable.',
    mode: 'single', flying: true, priority: 'first',
    stats: { dmg: 11, range: 9, fireRate: 1.7, projSpeed: 36, crit: 0, multishot: 0 },
    A: { name: 'Volley', tiers: [
      { name: 'Rapid Fire', cost: 70, mods: { fireRateMul: 1.35 } },
      { name: 'Multi Shot', cost: 130, mods: { multishotAdd: 1, fireRateMul: 1.1 } },
      { name: 'Arrow Storm', cost: 260, mods: { multishotAdd: 2, fireRateMul: 1.2, dmgMul: 1.15 } },
    ] },
    B: { name: 'Marksman', tiers: [
      { name: 'Sniper', cost: 80, mods: { rangeAdd: 3, dmgMul: 1.3 } },
      { name: 'Precision', cost: 150, mods: { dmgMul: 1.35, critAdd: 0.15 } },
      { name: 'Critical Hits', cost: 280, mods: { critAdd: 0.3, dmgMul: 1.2 } },
    ] },
  },
  cannon: {
    name: 'Cannon', icon: '💣', cost: 130, color: 0x4a4a4a, accent: 0x2a2a2a,
    desc: 'Slow, heavy splash damage. Ground targets only.',
    mode: 'splash', flying: false, priority: 'first',
    stats: { dmg: 34, range: 8, fireRate: 0.6, projSpeed: 22, splash: 2.6 },
    A: { name: 'Demolition', tiers: [
      { name: 'Heavy Shells', cost: 120, mods: { dmgMul: 1.4 } },
      { name: 'Wide Blast', cost: 200, mods: { splashAdd: 1.2, dmgMul: 1.1 } },
      { name: 'Siege Cannon', cost: 360, mods: { dmgMul: 1.5, splashAdd: 1.0 } },
    ] },
    B: { name: 'Artillery', tiers: [
      { name: 'Long Barrel', cost: 110, mods: { rangeAdd: 3 } },
      { name: 'Quick Loader', cost: 190, mods: { fireRateMul: 1.5 } },
      { name: 'Cluster Bombs', cost: 340, mods: { fireRateMul: 1.3, splashAdd: 0.8, burn: { dps: 14, d: 2.5 } } },
    ] },
  },
  mage: {
    name: 'Mage', icon: '🔮', cost: 150, color: 0x4a6bb0, accent: 0x2f4a8a,
    desc: 'Magic bolts that ignore armor. Elemental upgrades.',
    mode: 'magic', flying: true, priority: 'strong',
    stats: { dmg: 20, range: 8.5, fireRate: 1.1, projSpeed: 30 },
    A: { name: 'Arcane', tiers: [
      { name: 'Focus', cost: 130, mods: { dmgMul: 1.4 } },
      { name: 'Arcane Surge', cost: 220, mods: { fireRateMul: 1.4 } },
      { name: 'Archmage', cost: 380, mods: { dmgMul: 1.5, rangeAdd: 2 } },
    ] },
    B: { name: 'Elemental', tiers: [
      { name: 'Frostfire', cost: 150, mods: { slow: { f: 0.6, d: 1.5 } } },
      { name: 'Searing', cost: 240, mods: { burn: { dps: 18, d: 3 }, dmgMul: 1.1 } },
      { name: 'Chain Magic', cost: 400, mods: { chainAdd: 2, dmgMul: 1.15 } },
    ] },
  },
  ballista: {
    name: 'Ballista', icon: '🎯', cost: 170, color: 0x7a5a3a, accent: 0x4a3826,
    desc: 'Very long range piercing bolts that hit enemies in a line.',
    mode: 'pierce', flying: true, priority: 'first',
    stats: { dmg: 30, range: 13, fireRate: 0.8, projSpeed: 60, pierce: 2 },
    A: { name: 'Penetration', tiers: [
      { name: 'Bodkin Bolts', cost: 150, mods: { dmgMul: 1.35 } },
      { name: 'Spearhead', cost: 240, mods: { pierceAdd: 2, dmgMul: 1.1 } },
      { name: 'Impaler', cost: 420, mods: { pierceAdd: 3, dmgMul: 1.25 } },
    ] },
    B: { name: 'Ranger', tiers: [
      { name: 'Eagle Eye', cost: 160, mods: { rangeAdd: 4 } },
      { name: 'Reload Crew', cost: 260, mods: { fireRateMul: 1.6 } },
      { name: 'Ballista Master', cost: 440, mods: { fireRateMul: 1.3, dmgMul: 1.2 } },
    ] },
  },
  barracks: {
    name: 'Barracks', icon: '🛡️', cost: 120, color: 0x9c5a3a, accent: 0x6b3a26,
    desc: 'Trains soldiers that block and fight ground enemies.',
    mode: 'support', flying: false, priority: 'first',
    stats: { dmg: 9, range: 7, fireRate: 1, soldiers: 2, soldierHp: 70 },
    A: { name: 'Training', tiers: [
      { name: 'Reinforcements', cost: 100, mods: { soldierAdd: 1 } },
      { name: 'Veterans', cost: 180, mods: { soldierHpMul: 1.5, dmgMul: 1.3 } },
      { name: 'Royal Guard', cost: 320, mods: { soldierAdd: 1, soldierHpMul: 1.6, dmgMul: 1.4 } },
    ] },
    B: { name: 'Tactics', tiers: [
      { name: 'Healing', cost: 110, mods: { regen: 8 } },
      { name: 'Sharp Blades', cost: 200, mods: { dmgMul: 1.6 } },
      { name: 'Rally', cost: 340, mods: { rangeAdd: 3, soldierHpMul: 1.4 } },
    ] },
  },
  frost: {
    name: 'Frost', icon: '❄️', cost: 140, color: 0x5aa6c0, accent: 0x2f6b8a,
    desc: 'Chills enemies, slowing them. Strong crowd control.',
    mode: 'frost', flying: true, priority: 'first',
    stats: { dmg: 8, range: 8, fireRate: 1.2, projSpeed: 34, slowF: 0.55, slowD: 2.0 },
    A: { name: 'Deep Freeze', tiers: [
      { name: 'Bitter Cold', cost: 120, mods: { slowStronger: 0.12, slowDurAdd: 0.6 } },
      { name: 'Frostbite', cost: 200, mods: { burn: { dps: 8, d: 3 }, dmgMul: 1.3 } },
      { name: 'Absolute Zero', cost: 360, mods: { slowStronger: 0.15, freezeChance: 0.2 } },
    ] },
    B: { name: 'Blizzard', tiers: [
      { name: 'Wide Chill', cost: 130, mods: { aoe: 2.4 } },
      { name: 'Glacier', cost: 220, mods: { aoe: 1.2, fireRateMul: 1.3 } },
      { name: 'Snowstorm', cost: 380, mods: { aoe: 1.4, slowDurAdd: 1.0 } },
    ] },
  },
  fire: {
    name: 'Fire', icon: '🔥', cost: 150, color: 0xc0502b, accent: 0x7d2c14,
    desc: 'Burning damage over time and area denial.',
    mode: 'fire', flying: false, priority: 'first',
    stats: { dmg: 14, range: 7.5, fireRate: 1.0, projSpeed: 28, splash: 2.2, burnDps: 16, burnD: 3 },
    A: { name: 'Inferno', tiers: [
      { name: 'Hotter Flames', cost: 130, mods: { burnMul: 1.5 } },
      { name: 'Wildfire', cost: 220, mods: { splashAdd: 1.2, burnMul: 1.2 } },
      { name: 'Firestorm', cost: 380, mods: { burnMul: 1.5, splashAdd: 1.0, dmgMul: 1.2 } },
    ] },
    B: { name: 'Forge', tiers: [
      { name: 'Bellows', cost: 120, mods: { fireRateMul: 1.4 } },
      { name: 'Magma', cost: 210, mods: { dmgMul: 1.5 } },
      { name: 'Anti-Air Flares', cost: 360, mods: { flying: true, dmgMul: 1.2 } },
    ] },
  },
  lightning: {
    name: 'Lightning', icon: '⚡', cost: 200, color: 0xd9b33a, accent: 0x9c7a1a,
    desc: 'Chain lightning that arcs between multiple enemies.',
    mode: 'chain', flying: true, priority: 'first',
    stats: { dmg: 24, range: 9, fireRate: 0.9, chain: 2, chainRange: 5 },
    A: { name: 'Conduction', tiers: [
      { name: 'Forked', cost: 180, mods: { chainAdd: 1 } },
      { name: 'Tesla', cost: 280, mods: { chainAdd: 2, dmgMul: 1.1 } },
      { name: 'Storm Lord', cost: 460, mods: { chainAdd: 2, dmgMul: 1.25 } },
    ] },
    B: { name: 'Charge', tiers: [
      { name: 'Overload', cost: 170, mods: { dmgMul: 1.4 } },
      { name: 'Capacitor', cost: 290, mods: { fireRateMul: 1.5 } },
      { name: 'Stun Coil', cost: 470, mods: { stun: 0.4, dmgMul: 1.15 } },
    ] },
  },
};

export const TOWER_ORDER = Object.keys(TOWER_TYPES);

export class TowerSystem {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.worldGroup.add(this.root);
    this.towers = [];
    this.occupied = new Set();
    this.blockers = [];     // soldiers (read by enemy_system)
    this._projPool = [];
    this._projActive = [];
    this._projTemplates = {};
    this._beams = [];       // lightning line effects
    this._rangeRing = this._makeRangeRing();
    game.scene.add(this._rangeRing);
    this._rangeRing.visible = false;
  }

  reset() {
    for (let i = this.towers.length - 1; i >= 0; i--) this._removeTower(this.towers[i], false);
    this.towers.length = 0;
    this.occupied.clear();
    this.blockers.length = 0;
    for (const p of this._projActive) p.mesh.visible = false;
    this._projPool.push(...this._projActive); this._projActive.length = 0;
    for (const b of this._beams) { if (b.line.parent) b.line.parent.remove(b.line); }
    this._beams.length = 0;
    this.hideRange();
  }

  // ---- building ----
  isUnlocked(id) { return this.game.progression.isTowerUnlocked(id); }

  buildCost(id) {
    const base = TOWER_TYPES[id].cost;
    return Math.round(base * this.game.progression.buildCostMul());
  }

  canBuildAt(cell) {
    if (!this.game.mapSystem.isBuildable(cell.c, cell.r)) return false;
    return !this.occupied.has(cell.c + ',' + cell.r);
  }

  tryBuild(id, cell) {
    if (this.game.modifiers.noMage && id === 'mage') { this.game.ui.toast('Mage towers disabled this mission'); return false; }
    if (!this.isUnlocked(id)) { this.game.ui.toast('Locked tower'); return false; }
    if (!this.canBuildAt(cell)) { this.game.ui.toast('Cannot build there'); this.game.audio.sfx('error'); return false; }
    const cost = this.buildCost(id);
    if (!this.game.spendGold(cost)) { this.game.ui.toast('Not enough gold'); this.game.audio.sfx('error'); return false; }
    const tower = this._createTower(id, cell);
    this.towers.push(tower);
    this.occupied.add(cell.c + ',' + cell.r);
    this.game.audio.sfx('build');
    this.game.ui.flashGold();
    return true;
  }

  _createTower(id, cell) {
    const def = TOWER_TYPES[id];
    const world = this.game.mapSystem.cellToWorld(cell.c, cell.r);
    const tower = {
      id, def, cell, pos: world.clone(),
      levelA: 0, levelB: 0, invested: this.buildCost(id),
      cdTimer: 0, target: null, mesh: null, turret: null,
      soldiers: [], soldierTimer: 0, rally: null, _t: Math.random() * 6,
    };
    tower.mesh = buildTowerMesh(def, tower);
    tower.mesh.position.copy(world);
    this.root.add(tower.mesh);
    tower.turret = tower.mesh.getObjectByName('turret');
    this.recompute(tower);
    if (def.mode === 'support') this._setupRally(tower);
    return tower;
  }

  _removeTower(tower, refund = true) {
    if (refund) {
      const back = Math.round(tower.invested * 0.65);
      this.game.addGold(back);
      this.game.ui.toast('Sold for ' + back + ' 🪙');
      this.game.audio.sfx('sell');
    }
    this.occupied.delete(tower.cell.c + ',' + tower.cell.r);
    for (const s of tower.soldiers) if (s.mesh && s.mesh.parent) s.mesh.parent.remove(s.mesh);
    if (tower.mesh.parent) tower.mesh.parent.remove(tower.mesh);
    disposeObj(tower.mesh);
    const i = this.towers.indexOf(tower);
    if (i >= 0) this.towers.splice(i, 1);
  }

  sell(tower) {
    if (this.game.selectedTower === tower) this.game.deselectTower();
    this._removeTower(tower, true);
  }

  towerAtCell(cell) {
    return this.towers.find(t => t.cell.c === cell.c && t.cell.r === cell.r) || null;
  }

  // ---- upgrades ----
  upgradeCost(tower, branch) {
    const lvl = branch === 'A' ? tower.levelA : tower.levelB;
    const tiers = tower.def[branch].tiers;
    if (lvl >= tiers.length) return null;
    return Math.round(tiers[lvl].cost * this.game.progression.buildCostMul());
  }

  canUpgrade(tower, branch) {
    const cost = this.upgradeCost(tower, branch);
    return cost != null && this.game.gold >= cost;
  }

  upgrade(tower, branch) {
    const cost = this.upgradeCost(tower, branch);
    if (cost == null) return false;
    if (!this.game.spendGold(cost)) { this.game.ui.toast('Not enough gold'); this.game.audio.sfx('error'); return false; }
    if (branch === 'A') tower.levelA++; else tower.levelB++;
    tower.invested += cost;
    this.recompute(tower);
    upgradeVisual(tower);
    this.game.audio.sfx('upgrade');
    if (this.game.selectedTower === tower) { this.showRange(tower); this.game.ui.showTowerPanel(tower); }
    return true;
  }

  recompute(tower) {
    const base = tower.def.stats;
    const s = {
      dmg: base.dmg || 0, range: base.range || 6, fireRate: base.fireRate || 1,
      projSpeed: base.projSpeed || 30, splash: base.splash || 0,
      slowF: base.slowF || 0, slowD: base.slowD || 0,
      burnDps: base.burnDps || 0, burnD: base.burnD || 0,
      chain: base.chain || 0, chainRange: base.chainRange || 5,
      pierce: base.pierce || 0, crit: base.crit || 0, multishot: base.multishot || 0,
      flying: tower.def.flying, aoe: 0, stun: 0, freezeChance: 0,
      soldiers: base.soldiers || 0, soldierHp: base.soldierHp || 0, regen: 0,
    };
    const applyTiers = (branch, lvl) => {
      const tiers = tower.def[branch].tiers;
      for (let i = 0; i < lvl; i++) applyMods(s, tiers[i].mods, base);
    };
    applyTiers('A', tower.levelA);
    applyTiers('B', tower.levelB);

    // global tech buffs + challenge modifiers
    const buff = this.game.progression.towerBuffs(tower.id);
    s.dmg *= buff.dmgMul; s.range *= buff.rangeMul; s.fireRate *= buff.fireRateMul;
    s.projSpeed *= buff.projSpeedMul || 1;

    tower.s = s;
    tower.range = s.range;
  }

  // ---- soldiers (barracks) ----
  _setupRally(tower) {
    // nearest point on any lane within range
    let best = null, bestD = Infinity;
    for (const lane of this.game.mapSystem.lanes) {
      for (let i = 0; i < lane.length - 1; i++) {
        const p = nearestOnSeg(tower.pos, lane[i], lane[i + 1]);
        const d = p.distanceTo(tower.pos);
        if (d < bestD) { bestD = d; best = p; }
      }
    }
    tower.rally = best || tower.pos.clone();
  }

  _updateSoldiers(tower, dt) {
    const s = tower.s;
    const want = s.soldiers;
    // spawn / respawn
    tower.soldierTimer -= dt;
    const aliveCount = tower.soldiers.filter(x => x.alive).length;
    if (aliveCount < want && tower.soldierTimer <= 0) {
      tower.soldierTimer = 4;
      const sol = this._spawnSoldier(tower);
      tower.soldiers.push(sol);
    }
    // update each soldier
    for (let i = tower.soldiers.length - 1; i >= 0; i--) {
      const sol = tower.soldiers[i];
      if (!sol.alive) {
        if (sol.mesh.parent) sol.mesh.parent.remove(sol.mesh);
        tower.soldiers.splice(i, 1);
        continue;
      }
      // regen
      if (s.regen) sol.hp = Math.min(sol.maxHp, sol.hp + s.regen * dt);
      // move toward target or rally
      const goal = (sol.target && sol.target.alive) ? sol.target.mesh.position : tower.rally;
      const dx = goal.x - sol.pos.x, dz = goal.z - sol.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.5) {
        const sp = 3.5 * dt;
        sol.pos.x += dx / d * sp; sol.pos.z += dz / d * sp;
        sol.mesh.rotation.y = Math.atan2(dx, dz);
      } else if (sol.target && sol.target.alive) {
        // attack
        this.game.enemies.damage(sol.target, s.dmg * dt * 2.5, { type: 'physical', source: tower });
      }
      sol.mesh.position.set(sol.pos.x, 0, sol.pos.z);
    }
  }

  _spawnSoldier(tower) {
    const s = tower.s;
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.7, flatShading: true });
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.4, 3, 6), bodyMat); b.position.y = 0.55; b.castShadow = true; g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), new THREE.MeshStandardMaterial({ color: 0xe8c8a0 })); h.position.y = 0.95; g.add(h);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.36), new THREE.MeshStandardMaterial({ color: tower.def.accent })); shield.position.set(0.28, 0.6, 0); g.add(shield);
    const ang = Math.random() * Math.PI * 2;
    const pos = tower.rally.clone().add(new THREE.Vector3(Math.cos(ang) * 0.6, 0, Math.sin(ang) * 0.6));
    g.position.copy(pos);
    this.root.add(g);
    return { mesh: g, pos, hp: s.soldierHp, maxHp: s.soldierHp, alive: true, target: null };
  }

  // ---- range indicator ----
  _makeRangeRing() {
    const g = new THREE.Mesh(
      new THREE.RingGeometry(5.8, 6, 64),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
    );
    g.rotation.x = -Math.PI / 2; g.position.y = 0.2;
    return g;
  }
  showRange(tower) {
    this._rangeRing.visible = true;
    this._rangeRing.geometry.dispose();
    this._rangeRing.geometry = new THREE.RingGeometry(tower.range - 0.15, tower.range, 72);
    this._rangeRing.position.set(tower.pos.x, 0.2, tower.pos.z);
  }
  hideRange() { this._rangeRing.visible = false; }

  // ---- main update ----
  update(dt) {
    this.blockers.length = 0;
    for (const tower of this.towers) {
      tower._t += dt;
      const s = tower.s;
      if (tower.def.mode === 'support') {
        this._updateSoldiers(tower, dt);
        for (const sol of tower.soldiers) if (sol.alive) this.blockers.push(sol);
        continue;
      }
      tower.cdTimer -= dt;
      // acquire target
      const tgt = this.game.enemies.getTarget(tower.pos, s.range, tower.def.priority, s.flying);
      tower.target = tgt;
      if (tgt) {
        // aim turret
        if (tower.turret) {
          const ang = Math.atan2(tgt.mesh.position.x - tower.pos.x, tgt.mesh.position.z - tower.pos.z);
          tower.turret.rotation.y = ang;
        }
        if (tower.cdTimer <= 0) {
          this._fire(tower, tgt);
          tower.cdTimer = 1 / Math.max(0.05, s.fireRate);
        }
      }
    }
    this._updateProjectiles(dt);
    this._updateBeams(dt);
  }

  // ---- firing ----
  _fire(tower, tgt) {
    const s = tower.s, mode = tower.def.mode;
    const muzzle = tower.pos.clone(); muzzle.y = tower._muzzleY || 1.6;
    this.game.audio.sfx(tower.id);

    if (mode === 'chain') { this._fireChain(tower, tgt); return; }
    if (mode === 'pierce') { this._firePierce(tower, tgt, muzzle); return; }

    // multishot picks several targets
    let targets = [tgt];
    if (s.multishot > 0) {
      const inRange = this.game.enemies.getInRange(tower.pos, s.range, s.flying);
      inRange.sort((a, b) => b.dist - a.dist);
      targets = inRange.slice(0, 1 + s.multishot);
      if (!targets.length) targets = [tgt];
    }
    for (const t of targets) this._spawnProjectile(tower, t, muzzle.clone());
  }

  _spawnProjectile(tower, tgt, from) {
    const s = tower.s, mode = tower.def.mode;
    const p = this._getProj(mode === 'magic' ? 'magic' : mode === 'frost' ? 'frost' : mode === 'fire' ? 'fire' : mode === 'splash' ? 'cannon' : 'arrow');
    p.from.copy(from);
    p.mesh.position.copy(from);
    p.target = tgt;
    p.targetPos.copy(tgt.mesh.position);
    p.speed = s.projSpeed;
    p.alive = true;
    p.tower = tower;
    p.mode = mode;
    this._projActive.push(p);
  }

  _resolveProjectile(p) {
    const tower = p.tower, s = tower.s, mode = p.mode;
    const pos = p.mesh.position;
    const crit = s.crit && Math.random() < s.crit;
    const dmg = s.dmg * (crit ? 2 : 1);
    const E = this.game.enemies;
    if (mode === 'splash') {
      E.aoeDamage(pos, s.splash, dmg, { type: 'physical', source: tower, groundOnly: !s.flying });
      if (s.burnDps || s.burnD) E.getInRange(pos, s.splash, s.flying).forEach(e => E.applyBurn(e, s.burnDps || 14, s.burnD || 2.5));
      this._impactFx(pos, 0xffa54a, s.splash);
    } else if (mode === 'fire') {
      const r = Math.max(s.splash, 0.5);
      E.aoeDamage(pos, r, dmg, { type: 'physical', source: tower, groundOnly: !s.flying });
      E.getInRange(pos, r, s.flying).forEach(e => E.applyBurn(e, s.burnDps, s.burnD));
      this._impactFx(pos, 0xff6a2a, r);
    } else if (mode === 'frost') {
      const r = s.aoe || 0;
      if (r > 0) {
        E.aoeDamage(pos, r, dmg, { type: 'magic', source: tower, groundOnly: !s.flying });
        E.getInRange(pos, r, s.flying).forEach(e => { E.applySlow(e, s.slowF, s.slowD); if (s.freezeChance && Math.random() < s.freezeChance) E.applyStun(e, 1); });
        this._impactFx(pos, 0x9fe6ff, r);
      } else if (p.target && p.target.alive) {
        E.damage(p.target, dmg, { type: 'magic', source: tower });
        E.applySlow(p.target, s.slowF, s.slowD);
        if (s.freezeChance && Math.random() < s.freezeChance) E.applyStun(p.target, 1);
        if (s.burnDps) E.applyBurn(p.target, s.burnDps, s.burnD);
      }
    } else { // single / magic
      if (p.target && p.target.alive) {
        E.damage(p.target, dmg, { type: mode === 'magic' ? 'magic' : 'physical', source: tower });
        if (s.slowF) E.applySlow(p.target, s.slowF, s.slowD);
        if (s.burnDps) E.applyBurn(p.target, s.burnDps, s.burnD);
        if (s.chain > 0 && mode === 'magic') this._chainFrom(p.target, dmg * 0.6, s.chain, s.chainRange, tower);
        if (crit) this._impactFx(p.target.mesh.position, 0xffd24a, 1);
      }
    }
    this._retireProj(p);
  }

  _firePierce(tower, tgt, from) {
    const s = tower.s, E = this.game.enemies;
    const dir = new THREE.Vector3(tgt.mesh.position.x - tower.pos.x, 0, tgt.mesh.position.z - tower.pos.z);
    const along = E.getAlongRay(tower.pos, dir, s.range + 2, 0.9);
    const crit = s.crit && Math.random() < s.crit;
    let count = 0;
    for (const e of along) {
      if (count > s.pierce) break;
      E.damage(e, s.dmg * (crit ? 2 : 1), { type: 'physical', source: tower });
      count++;
    }
    // visual bolt
    const p = this._getProj('bolt');
    p.from.copy(from); p.mesh.position.copy(from);
    p.target = null;
    const len = dir.length() || 1;
    p.targetPos.copy(from).addScaledVector(dir.normalize(), s.range + 1);
    p.mesh.lookAt(p.targetPos);
    p.speed = s.projSpeed; p.alive = true; p.tower = tower; p.mode = 'flyOnly';
    this._projActive.push(p);
  }

  _fireChain(tower, tgt) {
    const s = tower.s, E = this.game.enemies;
    const crit = s.crit && Math.random() < s.crit;
    let dmg = s.dmg * (crit ? 2 : 1);
    const hitPts = [tower.pos.clone().setY(1.6)];
    let cur = tgt;
    const hit = new Set();
    for (let i = 0; i <= s.chain; i++) {
      if (!cur || !cur.alive) break;
      E.damage(cur, dmg, { type: 'magic', source: tower });
      if (s.stun) E.applyStun(cur, s.stun);
      hit.add(cur);
      hitPts.push(cur.mesh.position.clone().setY(1));
      dmg *= 0.75;
      // next nearest within chainRange
      let next = null, nd = s.chainRange * s.chainRange;
      for (const e of E.list) {
        if (!e.alive || hit.has(e)) continue;
        const dx = e.mesh.position.x - cur.mesh.position.x, dz = e.mesh.position.z - cur.mesh.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < nd) { nd = d2; next = e; }
      }
      cur = next;
    }
    this._spawnBeam(hitPts, 0xfff0a0);
  }

  _chainFrom(origin, dmg, chain, range, tower) {
    const E = this.game.enemies;
    const hit = new Set([origin]);
    let cur = origin;
    const pts = [origin.mesh.position.clone().setY(1)];
    for (let i = 0; i < chain; i++) {
      let next = null, nd = range * range;
      for (const e of E.list) {
        if (!e.alive || hit.has(e)) continue;
        const dx = e.mesh.position.x - cur.mesh.position.x, dz = e.mesh.position.z - cur.mesh.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < nd) { nd = d2; next = e; }
      }
      if (!next) break;
      E.damage(next, dmg, { type: 'magic', source: tower });
      hit.add(next); cur = next; pts.push(next.mesh.position.clone().setY(1));
    }
    if (pts.length > 1) this._spawnBeam(pts, 0x9fbfff);
  }

  // ---- projectile pool ----
  _projTemplate(key) {
    if (this._projTemplates[key]) return this._projTemplates[key];
    let geo, mat;
    switch (key) {
      case 'arrow': geo = new THREE.ConeGeometry(0.08, 0.6, 5); mat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, flatShading: true }); break;
      case 'cannon': geo = new THREE.SphereGeometry(0.22, 8, 8); mat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5 }); break;
      case 'magic': geo = new THREE.SphereGeometry(0.2, 8, 8); mat = new THREE.MeshStandardMaterial({ color: 0x7fb0ff, emissive: 0x3a6bff, emissiveIntensity: 1 }); break;
      case 'frost': geo = new THREE.OctahedronGeometry(0.2, 0); mat = new THREE.MeshStandardMaterial({ color: 0xbff0ff, emissive: 0x5ab0d0, emissiveIntensity: 0.8 }); break;
      case 'fire': geo = new THREE.SphereGeometry(0.2, 8, 8); mat = new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff5a1a, emissiveIntensity: 1 }); break;
      case 'bolt': geo = new THREE.CylinderGeometry(0.05, 0.05, 1.1, 5); geo.rotateX(Math.PI / 2); mat = new THREE.MeshStandardMaterial({ color: 0x8a6b3a, flatShading: true }); break;
      default: geo = new THREE.SphereGeometry(0.15, 6, 6); mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    }
    this._projTemplates[key] = { geo, mat };
    return this._projTemplates[key];
  }

  _getProj(key) {
    let p = this._projPool.pop();
    if (!p) {
      p = { mesh: new THREE.Mesh(), from: new THREE.Vector3(), targetPos: new THREE.Vector3(), target: null, speed: 30, alive: false };
      this.root.add(p.mesh);
    }
    const t = this._projTemplate(key);
    p.mesh.geometry = t.geo; p.mesh.material = t.mat; p.mesh.visible = true;
    p.key = key;
    return p;
  }

  _retireProj(p) {
    p.alive = false; p.mesh.visible = false; p.target = null;
    const i = this._projActive.indexOf(p);
    if (i >= 0) this._projActive.splice(i, 1);
    this._projPool.push(p);
  }

  _updateProjectiles(dt) {
    for (let i = this._projActive.length - 1; i >= 0; i--) {
      const p = this._projActive[i];
      if (p.target && p.target.alive && p.mode !== 'flyOnly') p.targetPos.copy(p.target.mesh.position).setY(1);
      const pos = p.mesh.position;
      const dx = p.targetPos.x - pos.x, dy = p.targetPos.y - pos.y, dz = p.targetPos.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      const step = p.speed * dt;
      if (p.mode === 'flyOnly') {
        if (d <= step) { this._retireProj(p); continue; }
        pos.x += dx / d * step; pos.y += dy / d * step; pos.z += dz / d * step;
        continue;
      }
      if (d <= step + 0.3) { this._resolveProjectile(p); continue; }
      pos.x += dx / d * step; pos.y += dy / d * step; pos.z += dz / d * step;
      // orient arrows/bolts
      if (p.key === 'arrow' || p.key === 'bolt') p.mesh.lookAt(p.targetPos);
      else p.mesh.rotation.y += dt * 8;
    }
  }

  _impactFx(pos, color, radius) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.2, radius * 0.5, 20),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.3, pos.z);
    this.root.add(ring);
    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / 280;
      if (t >= 1) { ring.geometry.dispose(); ring.material.dispose(); this.root.remove(ring); return; }
      ring.scale.setScalar(1 + t * 2);
      ring.material.opacity = 0.7 * (1 - t);
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  // ---- lightning beams ----
  _spawnBeam(points, color) {
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 }));
    this.root.add(line);
    this._beams.push({ line, life: 0.22, max: 0.22 });
  }
  _updateBeams(dt) {
    for (let i = this._beams.length - 1; i >= 0; i--) {
      const b = this._beams[i];
      b.life -= dt;
      b.line.material.opacity = Math.max(0, b.life / b.max);
      if (b.life <= 0) {
        b.line.geometry.dispose(); b.line.material.dispose();
        if (b.line.parent) b.line.parent.remove(b.line);
        this._beams.splice(i, 1);
      }
    }
  }
}

// --------------------------------------------------------- mods application
function applyMods(s, mods, base) {
  if (!mods) return;
  if (mods.dmgAdd) s.dmg += mods.dmgAdd;
  if (mods.dmgMul) s.dmg *= mods.dmgMul;
  if (mods.rangeAdd) s.range += mods.rangeAdd;
  if (mods.rangeMul) s.range *= mods.rangeMul;
  if (mods.fireRateMul) s.fireRate *= mods.fireRateMul;
  if (mods.projSpeedMul) s.projSpeed *= mods.projSpeedMul;
  if (mods.splashAdd) s.splash += mods.splashAdd;
  if (mods.pierceAdd) s.pierce += mods.pierceAdd;
  if (mods.chainAdd) s.chain += mods.chainAdd;
  if (mods.critAdd) s.crit += mods.critAdd;
  if (mods.multishotAdd) s.multishot += mods.multishotAdd;
  if (mods.flying) s.flying = true;
  if (mods.slow) { s.slowF = mods.slow.f; s.slowD = mods.slow.d; }
  if (mods.slowStronger) s.slowF = Math.max(0.15, s.slowF - mods.slowStronger);
  if (mods.slowDurAdd) s.slowD += mods.slowDurAdd;
  if (mods.burn) { s.burnDps = (s.burnDps || 0) + mods.burn.dps; s.burnD = Math.max(s.burnD, mods.burn.d); }
  if (mods.burnMul) s.burnDps *= mods.burnMul;
  if (mods.aoe) s.aoe = (s.aoe || 0) + mods.aoe;
  if (mods.stun) s.stun = Math.max(s.stun, mods.stun);
  if (mods.freezeChance) s.freezeChance += mods.freezeChance;
  if (mods.soldierAdd) s.soldiers += mods.soldierAdd;
  if (mods.soldierHpMul) s.soldierHp *= mods.soldierHpMul;
  if (mods.regen) s.regen += mods.regen;
}

// --------------------------------------------------------- visual builders
function buildTowerMesh(def, tower) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 0.9, flatShading: true });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbdb4a0, roughness: 0.9, flatShading: true });
  // foundation
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.5, 8), stoneMat);
  base.position.y = 0.25; base.castShadow = true; base.receiveShadow = true; g.add(base);

  const turret = new THREE.Group(); turret.name = 'turret';
  const accMat = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.7, flatShading: true });
  const colMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.7, flatShading: true });

  switch (def.mode) {
    case 'single': { // archer
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.6, 8), stoneMat); tw.position.y = 1.05; tw.castShadow = true; g.add(tw);
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.6, 0.3, 8), baseMat); plat.position.y = 1.95; turret.add(plat);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 10, Math.PI), colMat); arch.position.set(0, 2.15, 0.35); arch.rotation.x = Math.PI / 2; turret.add(arch);
      turret.position.y = 0; g.add(turret); tower._muzzleY = 2.1;
      break;
    }
    case 'splash': { // cannon
      const tw = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.1), stoneMat); tw.position.y = 0.9; tw.castShadow = true; g.add(tw);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.1, 8), accMat); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 1.5, 0.4); turret.add(barrel);
      turret.position.y = 0; g.add(turret); tower._muzzleY = 1.5;
      break;
    }
    case 'magic': { // mage
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.8, 6), colMat); tw.position.y = 1.1; tw.castShadow = true; g.add(tw);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.9, 6), accMat); roof.position.y = 2.4; g.add(roof);
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: 0x9fd0ff, emissive: 0x3a6bff, emissiveIntensity: 1.1 }));
      orb.position.y = 2.95; turret.add(orb); g.add(turret); tower._muzzleY = 2.9;
      break;
    }
    case 'pierce': { // ballista
      const tw = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 1.0), baseMat); tw.position.y = 0.85; tw.castShadow = true; g.add(tw);
      const arms = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), accMat); arms.position.set(0, 1.4, 0.2); turret.add(arms);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.2), colMat); rail.position.set(0, 1.4, 0.3); turret.add(rail);
      turret.position.y = 0; g.add(turret); tower._muzzleY = 1.4;
      break;
    }
    case 'support': { // barracks
      const tw = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 1.3), colMat); tw.position.y = 0.75; tw.castShadow = true; g.add(tw);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.7, 4), accMat); roof.position.y = 1.6; roof.rotation.y = Math.PI / 4; g.add(roof);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0xd1495b, side: THREE.DoubleSide })); flag.position.set(0.4, 2.0, 0); g.add(flag);
      g.add(turret);
      break;
    }
    case 'frost': {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.6, 6), colMat); tw.position.y = 1.0; tw.castShadow = true; g.add(tw);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0xcdf2ff, emissive: 0x5ab0d0, emissiveIntensity: 0.9, flatShading: true }));
      crystal.position.y = 2.2; turret.add(crystal); g.add(turret); tower._muzzleY = 2.2;
      break;
    }
    case 'fire': {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.5, 8), colMat); tw.position.y = 0.95; tw.castShadow = true; g.add(tw);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.3, 0.4, 8), accMat); bowl.position.y = 1.8; turret.add(bowl);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff5a1a, emissiveIntensity: 1.1 }));
      flame.position.y = 2.2; turret.add(flame); g.add(turret); tower._muzzleY = 2.0;
      break;
    }
    case 'chain': { // lightning
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 1.9, 8), colMat); tw.position.y = 1.15; tw.castShadow = true; g.add(tw);
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 6, 12), accMat); coil.position.y = 2.2; coil.rotation.x = Math.PI / 2; turret.add(coil);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfff0a0, emissive: 0xffd24a, emissiveIntensity: 1.2 }));
      tip.position.y = 2.55; turret.add(tip); g.add(turret); tower._muzzleY = 2.5;
      break;
    }
    default: g.add(turret);
  }
  return g;
}

function upgradeVisual(tower) {
  // grow + add gem rings to reflect upgrade investment
  const total = tower.levelA + tower.levelB;
  tower.mesh.scale.setScalar(1 + total * 0.05);
  if (!tower._gems) tower._gems = [];
  while (tower._gems.length < total) {
    const i = tower._gems.length;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshStandardMaterial({ color: i < tower.levelA ? 0xffd24a : 0x6ad0ff, emissive: i < tower.levelA ? 0x9c7a1a : 0x2f6b8a, emissiveIntensity: 0.6 }));
    const a = (i / 6) * Math.PI * 2;
    gem.position.set(Math.cos(a) * 0.95, 0.55, Math.sin(a) * 0.95);
    tower.mesh.add(gem); tower._gems.push(gem);
  }
}

// --------------------------------------------------------- helpers
function nearestOnSeg(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1e-6;
  let t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return new THREE.Vector3(a.x + t * dx, 0, a.z + t * dz);
}
function disposeObj(obj) {
  obj.traverse(c => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) { if (Array.isArray(c.material)) c.material.forEach(m => m.dispose()); else c.material.dispose(); }
  });
}
