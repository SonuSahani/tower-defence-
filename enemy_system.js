// enemy_system.js — enemy & boss types, pathing, pooling, effects, behaviors
import * as THREE from 'three';

// dmg type to core when an enemy leaks through
export const ENEMY_TYPES = {
  goblin:    { name: 'Goblin',        hp: 34,  speed: 3.6, armor: 0,  reward: 6,  score: 5,  scale: 0.8,  leak: 1, color: 0x6fae3f, color2: 0x4a7a2a, shape: 'imp' },
  orc:       { name: 'Orc',           hp: 95,  speed: 2.4, armor: 2,  reward: 12, score: 10, scale: 1.15, leak: 1, color: 0x4f7a3a, color2: 0x365626, shape: 'brute' },
  knight:    { name: 'Armored Knight',hp: 80,  speed: 2.2, armor: 9,  reward: 14, score: 12, scale: 1.0,  leak: 1, color: 0xb9c0c8, color2: 0x7d858d, shape: 'armored' },
  wolf:      { name: 'Wolf Rider',    hp: 58,  speed: 5.3, armor: 1,  reward: 12, score: 12, scale: 0.95, leak: 1, color: 0x7a5a3a, color2: 0x4a3826, shape: 'rider' },
  shaman:    { name: 'Shaman',        hp: 64,  speed: 2.6, armor: 1,  reward: 16, score: 15, scale: 0.95, leak: 1, color: 0x7a4fb0, color2: 0x4a2f6b, shape: 'caster', aura: { type: 'haste', radius: 6, mult: 1.28 } },
  flyer:     { name: 'Flying Beast',  hp: 66,  speed: 3.4, armor: 0,  reward: 14, score: 14, scale: 1.0,  leak: 1, color: 0x9a5ab0, color2: 0x5e3170, shape: 'flyer', flying: true },
  giant:     { name: 'Giant',         hp: 340, speed: 1.6, armor: 4,  reward: 40, score: 40, scale: 1.7,  leak: 2, color: 0x8a8f5a, color2: 0x5e6238, shape: 'brute' },
  necro:     { name: 'Necromancer',   hp: 120, speed: 2.2, armor: 2,  reward: 26, score: 25, scale: 1.05, leak: 1, color: 0x3a4a5a, color2: 0x1f2a36, shape: 'caster', summon: { type: 'goblin', every: 5, count: 2 } },
};

export const BOSS_TYPES = {
  dragon:      { name: 'Dragon',        hp: 2400, speed: 2.0, armor: 5,  reward: 220, score: 320, scale: 2.6, leak: 6,  color: 0xc0392b, color2: 0x7d241a, shape: 'dragon', flying: true, boss: true, ability: { speedBurst: { every: 6, dur: 1.6, mult: 2.2 } } },
  golem:       { name: 'Siege Golem',   hp: 4600, speed: 1.2, armor: 14, reward: 260, score: 360, scale: 2.9, leak: 8,  color: 0x9a8b76, color2: 0x5e5345, shape: 'golem', boss: true },
  mammoth:     { name: 'War Mammoth',   hp: 3900, speed: 1.8, armor: 7,  reward: 260, score: 360, scale: 3.0, leak: 8,  color: 0x6b4a2b, color2: 0x432f1a, shape: 'mammoth', boss: true, ability: { speedBurst: { every: 5, dur: 1.8, mult: 2.4 } } },
  demon:       { name: 'Demon Lord',    hp: 5600, speed: 1.6, armor: 9,  reward: 320, score: 480, scale: 2.7, leak: 10, color: 0x8e1f1f, color2: 0x4a0f0f, shape: 'demon', boss: true, ability: { summon: { type: 'orc', every: 6, count: 3 } } },
  titan:       { name: 'Ancient Titan', hp: 8800, speed: 1.3, armor: 16, reward: 420, score: 640, scale: 3.3, leak: 14, color: 0x4a6b6b, color2: 0x294040, shape: 'golem', boss: true, ability: { regen: 0.012, summon: { type: 'knight', every: 7, count: 2 } } },
};

const ALL = Object.assign({}, ENEMY_TYPES, BOSS_TYPES);

export class EnemySystem {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.worldGroup.add(this.root);
    this.list = [];
    this._pools = {};
    this._templates = {};
    this._tmp = new THREE.Vector3();
  }

  reset() {
    for (const e of this.list) this._retire(e, false);
    this.list.length = 0;
  }

  aliveCount() { return this.list.length; }

  // -------------------------------------------------------------- spawning
  spawn(typeId, laneIndex = 0, opts = {}) {
    const def = ALL[typeId];
    if (!def) return null;
    const lanes = this.game.mapSystem.lanes;
    const lane = lanes[laneIndex % lanes.length];
    let e = (this._pools[typeId] && this._pools[typeId].pop()) || this._create(typeId, def);

    e.typeId = typeId;
    e.def = def;
    e.lane = lane;
    e.laneIndex = laneIndex % lanes.length;
    e.flying = !!def.flying;
    e.boss = !!def.boss;
    e.elite = !!opts.elite;

    const hpMul = (opts.hpMul || 1) * (e.elite ? 2.4 : 1);
    e.maxHp = Math.round(def.hp * hpMul);
    e.hp = e.maxHp;
    e.baseSpeed = def.speed * (opts.speedMul || 1);
    e.armor = def.armor + (opts.armorAdd || 0);
    e.reward = Math.round(def.reward * (opts.rewardMul || 1) * (e.elite ? 1.8 : 1));
    e.score = Math.round(def.score * (e.elite ? 2 : 1));
    e.scale = def.scale * (e.elite ? 1.25 : 1) * (opts.scaleMul || 1);

    // path state
    e.seg = 0;
    e.t = 0;
    e.dist = 0;
    e.alive = true;
    e.dead = false;
    e.reached = false;
    e.flyH = e.flying ? 3.2 : 0;

    // effects
    e.slowFactor = 1; e.slowTimer = 0;
    e.burnDps = 0; e.burnTimer = 0;
    e.stunTimer = 0;
    e.engagedBy = null;
    e.summonT = 0;
    e.burstT = 0; e.bursting = 0;
    e.phase = Math.random() * Math.PI * 2;

    // place at lane start
    const start = lane[0];
    e.mesh.position.set(start.x, e.flyH, start.z);
    e.mesh.scale.setScalar(e.scale);
    e.mesh.visible = true;
    if (!e.mesh.parent) this.root.add(e.mesh);

    // health bar sizing for bosses
    e.healthBar.scale.setScalar(e.boss ? 2.2 : (e.elite ? 1.4 : 1));
    this._updateHealthBar(e);

    this.list.push(e);
    return e;
  }

  _create(typeId, def) {
    if (!this._templates[typeId]) this._templates[typeId] = buildTemplate(def);
    const mesh = this._templates[typeId].clone(true);
    const e = { mesh };
    // health bar
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.85, depthTest: false }));
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x6aff6a, depthTest: false }));
    fill.position.z = 0.01;
    bar.add(bg); bar.add(fill);
    bar.renderOrder = 999;
    e.healthBar = bar; e.healthFill = fill;
    mesh.add(bar);
    e._barH = 2.2;
    return e;
  }

  _retire(e, toPool = true) {
    e.alive = false;
    const i = this.list.indexOf(e);
    if (i >= 0) this.list.splice(i, 1);
    if (e.engagedBy) { e.engagedBy.target = null; e.engagedBy = null; }
    e.mesh.visible = false;
    if (toPool) {
      (this._pools[e.typeId] || (this._pools[e.typeId] = [])).push(e);
    } else if (e.mesh.parent) {
      e.mesh.parent.remove(e.mesh);
    }
  }

  // -------------------------------------------------------------- update
  update(dt) {
    const lives0 = this.game.lives;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (!e.alive) continue;

      // ----- status effects -----
      if (e.slowTimer > 0) { e.slowTimer -= dt; if (e.slowTimer <= 0) e.slowFactor = 1; }
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        this._hurt(e, e.burnDps * dt, { type: 'true', silent: true });
        if (!e.alive) continue;
      }
      if (e.stunTimer > 0) e.stunTimer -= dt;

      // ----- boss / caster behaviors -----
      this._behaviors(e, dt);
      if (!e.alive) continue;

      // ----- aura haste from shamans -----
      let speedMul = e.slowFactor;
      if (e.bursting > 0) { e.bursting -= dt; speedMul *= e.def.ability?.speedBurst?.mult || 1; }
      speedMul *= this._auraMul(e);

      // ----- blocking by soldiers -----
      let blocked = false;
      if (!e.flying && this.game.towers) {
        blocked = this._handleBlocking(e, dt);
      }

      // ----- movement -----
      if (!blocked && e.stunTimer <= 0) {
        this._advance(e, dt * Math.max(0, speedMul));
      }
      if (e.reached) {
        this.game.loseLife(e.def.leak || 1);
        this._retire(e);
        continue;
      }

      // ----- visuals -----
      e.phase += dt * (e.flying ? 4 : 8) * (0.5 + e.baseSpeed * 0.1);
      const bob = e.flying ? Math.sin(e.phase) * 0.25 : Math.abs(Math.sin(e.phase)) * 0.12;
      e.mesh.position.y = e.flyH + bob;
      // face direction of travel handled in _advance
      this._billboard(e);
    }
  }

  _behaviors(e, dt) {
    const ab = e.def.ability;
    // necromancer-style summon (from ENEMY_TYPES.summon or boss ability.summon)
    const summonDef = e.def.summon || (ab && ab.summon);
    if (summonDef) {
      e.summonT += dt;
      if (e.summonT >= summonDef.every) {
        e.summonT = 0;
        for (let k = 0; k < summonDef.count; k++) {
          const m = this.spawn(summonDef.type, e.laneIndex, { hpMul: 0.6 });
          if (m) { m.seg = e.seg; m.t = e.t; m.dist = e.dist; m.mesh.position.copy(e.mesh.position); }
        }
        this.game.audio?.sfx('summon');
      }
    }
    if (ab && ab.speedBurst) {
      e.burstT += dt;
      if (e.burstT >= ab.speedBurst.every) { e.burstT = 0; e.bursting = ab.speedBurst.dur; }
    }
    if (ab && ab.regen) {
      e.hp = Math.min(e.maxHp, e.hp + e.maxHp * ab.regen * dt);
      this._updateHealthBar(e);
    }
  }

  _auraMul(e) {
    let mul = 1;
    for (const o of this.list) {
      if (o === e || !o.alive) continue;
      const aura = o.def.aura;
      if (!aura) continue;
      const dx = o.mesh.position.x - e.mesh.position.x;
      const dz = o.mesh.position.z - e.mesh.position.z;
      if (dx * dx + dz * dz < aura.radius * aura.radius) mul *= aura.mult;
    }
    return Math.min(mul, 2);
  }

  _handleBlocking(e, dt) {
    const soldiers = this.game.towers.blockers;
    if (!soldiers || !soldiers.length) return false;
    if (e.engagedBy && e.engagedBy.alive) {
      const s = e.engagedBy;
      const d = Math.hypot(s.pos.x - e.mesh.position.x, s.pos.z - e.mesh.position.z);
      if (d > 2.2) { s.target = null; e.engagedBy = null; return false; }
      // trade damage
      this._hurt(e, e.dmgVsBlocker ? e.dmgVsBlocker : 6 * dt, { type: 'true', silent: true });
      s.hp -= (e.boss ? 30 : 10) * dt;
      if (s.hp <= 0) { s.alive = false; e.engagedBy = null; }
      return e.alive;
    }
    // find a free nearby soldier to engage
    for (const s of soldiers) {
      if (!s.alive || s.target) continue;
      const d = Math.hypot(s.pos.x - e.mesh.position.x, s.pos.z - e.mesh.position.z);
      if (d < 1.6) { s.target = e; e.engagedBy = s; return true; }
    }
    return false;
  }

  _advance(e, step) {
    const lane = e.lane;
    let remaining = e.baseSpeed * step;
    while (remaining > 0 && e.seg < lane.length - 1) {
      const a = lane[e.seg], b = lane[e.seg + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const left = segLen * (1 - e.t);
      if (remaining < left) {
        e.t += remaining / segLen;
        remaining = 0;
      } else {
        remaining -= left;
        e.seg++; e.t = 0;
        e.dist += left;
      }
    }
    const a = lane[Math.min(e.seg, lane.length - 1)];
    const b = lane[Math.min(e.seg + 1, lane.length - 1)];
    const x = a.x + (b.x - a.x) * e.t;
    const z = a.z + (b.z - a.z) * e.t;
    e.dist = this._distAlong(lane, e.seg, e.t);
    e.mesh.position.x = x; e.mesh.position.z = z;
    // face travel direction
    if (b.x !== a.x || b.z !== a.z) {
      const ang = Math.atan2(b.x - a.x, b.z - a.z);
      e.mesh.rotation.y = ang;
    }
    if (e.seg >= lane.length - 1) e.reached = true;
  }

  _distAlong(lane, seg, t) {
    let d = 0;
    for (let i = 0; i < seg; i++) d += Math.hypot(lane[i + 1].x - lane[i].x, lane[i + 1].z - lane[i].z);
    if (seg < lane.length - 1) d += Math.hypot(lane[seg + 1].x - lane[seg].x, lane[seg + 1].z - lane[seg].z) * t;
    return d;
  }

  _billboard(e) {
    e.healthBar.position.set(0, (e._barH) , 0);
    e.healthBar.quaternion.copy(this.game.camera.quaternion);
    // keep bar at constant world scale despite mesh scale
    const inv = 1 / Math.max(0.001, e.scale);
    e.healthBar.scale.setScalar((e.boss ? 2.2 : (e.elite ? 1.4 : 1)) * inv * 0.9);
  }

  _updateHealthBar(e) {
    const ratio = THREE.MathUtils.clamp(e.hp / e.maxHp, 0, 1);
    e.healthFill.scale.x = Math.max(0.001, ratio);
    e.healthFill.position.x = -(1 - ratio) * 0.68;
    const c = e.healthFill.material.color;
    if (ratio > 0.5) c.setRGB(0.4 + (1 - ratio) * 1.2, 1, 0.3);
    else c.setRGB(1, ratio * 1.6, 0.2);
    e.healthBar.visible = e.hp < e.maxHp || e.boss || e.elite;
  }

  // -------------------------------------------------------------- damage API
  _hurt(e, amount, opts = {}) {
    if (!e.alive) return;
    let dmg = amount;
    if (opts.type !== 'magic' && opts.type !== 'true') dmg = Math.max(1, amount - e.armor);
    e.hp -= dmg;
    this._updateHealthBar(e);
    if (e.hp <= 0) this._kill(e, opts.source);
  }

  damage(e, amount, opts = {}) { this._hurt(e, amount, opts); }

  aoeDamage(pos, radius, amount, opts = {}) {
    const r2 = radius * radius;
    let hits = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (!e.alive) continue;
      if (opts.groundOnly && e.flying) continue;
      const dx = e.mesh.position.x - pos.x, dz = e.mesh.position.z - pos.z;
      if (dx * dx + dz * dz <= r2) { this._hurt(e, amount, opts); hits++; }
    }
    return hits;
  }

  applySlow(e, factor, duration) {
    if (!e.alive) return;
    // keep the strongest slow
    if (factor < e.slowFactor || e.slowTimer <= 0) e.slowFactor = factor;
    e.slowTimer = Math.max(e.slowTimer, duration);
  }
  applyBurn(e, dps, duration) {
    if (!e.alive) return;
    e.burnDps = Math.max(e.burnDps, dps);
    e.burnTimer = Math.max(e.burnTimer, duration);
  }
  applyStun(e, duration) { if (e.alive) e.stunTimer = Math.max(e.stunTimer, duration); }

  _kill(e, source) {
    if (!e.alive) return;
    this.game.addGold(e.reward);
    this.game.addScore(e.score);
    if (source && source.onKill) source.onKill(e);
    this.game.audio?.sfx(e.boss ? 'bossDie' : 'die');
    if (this.game.hero && this.game.hero.active) this.game.hero.gainXp(e.boss ? 120 : (e.elite ? 24 : e.score));
    this._spawnDeathPuff(e);
    this._retire(e);
  }

  _spawnDeathPuff(e) {
    if (!this._puffGeo) {
      this._puffGeo = new THREE.SphereGeometry(0.3, 6, 6);
    }
    const m = new THREE.Mesh(this._puffGeo, new THREE.MeshBasicMaterial({ color: e.def.color2 || 0xffffff, transparent: true, opacity: 0.9 }));
    m.position.copy(e.mesh.position);
    this.root.add(m);
    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / 350;
      if (t >= 1) { m.geometry === this._puffGeo || m.geometry.dispose(); m.material.dispose(); this.root.remove(m); return; }
      m.scale.setScalar(1 + t * 2.4);
      m.material.opacity = 0.9 * (1 - t);
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  // -------------------------------------------------------------- queries
  getInRange(pos, range, includeFlying = true) {
    const out = [];
    const r2 = range * range;
    for (const e of this.list) {
      if (!e.alive) continue;
      if (!includeFlying && e.flying) continue;
      const dx = e.mesh.position.x - pos.x, dz = e.mesh.position.z - pos.z;
      if (dx * dx + dz * dz <= r2) out.push(e);
    }
    return out;
  }

  // priority: 'first'(closest to core), 'last', 'strong'(most hp), 'close'
  getTarget(pos, range, priority = 'first', includeFlying = true) {
    let best = null, bestVal = -Infinity;
    const r2 = range * range;
    for (const e of this.list) {
      if (!e.alive) continue;
      if (!includeFlying && e.flying) continue;
      const dx = e.mesh.position.x - pos.x, dz = e.mesh.position.z - pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      let val;
      if (priority === 'first') val = e.dist;
      else if (priority === 'last') val = -e.dist;
      else if (priority === 'strong') val = e.hp;
      else val = -d2;
      if (val > bestVal) { bestVal = val; best = e; }
    }
    return best;
  }

  // for piercing/ballista: enemies near a ray from origin in dir within length & width
  getAlongRay(origin, dir, length, width) {
    const out = [];
    const dl = Math.hypot(dir.x, dir.z) || 1;
    const dx = dir.x / dl, dz = dir.z / dl;
    for (const e of this.list) {
      if (!e.alive) continue;
      const ox = e.mesh.position.x - origin.x, oz = e.mesh.position.z - origin.z;
      const along = ox * dx + oz * dz;
      if (along < 0 || along > length) continue;
      const perp = Math.abs(ox * dz - oz * dx);
      if (perp <= width) out.push({ e, along });
    }
    out.sort((a, b) => a.along - b.along);
    return out.map(o => o.e);
  }
}

// ------------------------------------------------------------- visual builders
function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, flatShading: true }, opts));
}

function buildTemplate(def) {
  const g = new THREE.Group();
  const c1 = def.color, c2 = def.color2;
  const body = (geo, color, y) => { const m = new THREE.Mesh(geo, mat(color)); m.position.y = y; m.castShadow = true; g.add(m); return m; };

  switch (def.shape) {
    case 'imp': {
      body(new THREE.SphereGeometry(0.5, 8, 7), c1, 0.55);
      const head = body(new THREE.SphereGeometry(0.32, 8, 7), c1, 1.1);
      eyes(head);
      body(new THREE.ConeGeometry(0.12, 0.4, 5), c2, 1.45).rotation.z = 0.3;
      break;
    }
    case 'brute': {
      body(new THREE.BoxGeometry(1.0, 1.0, 0.8), c1, 0.7);
      const head = body(new THREE.BoxGeometry(0.6, 0.55, 0.55), c1, 1.45); eyes(head);
      body(new THREE.BoxGeometry(0.28, 0.8, 0.28), c2, 0.85).position.x = 0.7;
      body(new THREE.BoxGeometry(0.28, 0.8, 0.28), c2, 0.85).position.x = -0.7;
      break;
    }
    case 'armored': {
      body(new THREE.BoxGeometry(0.9, 1.0, 0.7), c1, 0.7);
      const head = body(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 8), c2, 1.4); eyes(head, 0.34);
      const plume = body(new THREE.ConeGeometry(0.12, 0.4, 6), 0xd1495b, 1.8); plume.position.y = 1.75;
      body(new THREE.BoxGeometry(1.1, 0.7, 0.2), c2, 0.9).position.z = 0.42; // shield
      break;
    }
    case 'rider': {
      body(new THREE.BoxGeometry(1.4, 0.5, 0.6), c1, 0.5); // mount
      const head = body(new THREE.BoxGeometry(0.4, 0.4, 0.5), c1, 0.7); head.position.x = 0.8;
      body(new THREE.SphereGeometry(0.34, 8, 7), c2, 1.05).position.x = -0.2; // rider
      body(new THREE.SphereGeometry(0.2, 7, 6), c2, 1.45).position.x = -0.2;
      legs(g, c1, 0.5);
      break;
    }
    case 'caster': {
      const robe = body(new THREE.ConeGeometry(0.6, 1.4, 8), c1, 0.7);
      const head = body(new THREE.SphereGeometry(0.28, 8, 7), 0xe8c8a0, 1.45); eyes(head, 0.28);
      const staff = body(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5), 0x6b4a2b, 1.0); staff.position.x = 0.5;
      const orb = body(new THREE.SphereGeometry(0.2, 8, 8), c2, 1.8);
      orb.position.x = 0.5; orb.material = new THREE.MeshStandardMaterial({ color: c2, emissive: c2, emissiveIntensity: 0.9 });
      break;
    }
    case 'flyer': {
      const bodyM = body(new THREE.SphereGeometry(0.5, 8, 7), c1, 0); bodyM.scale.set(1.2, 0.8, 1);
      const head = body(new THREE.SphereGeometry(0.3, 8, 7), c1, 0.15); head.position.z = 0.55; eyes(head, 0.3);
      const wL = wing(c2); wL.position.set(0.5, 0.1, 0); wL.name = 'wingL'; g.add(wL);
      const wR = wing(c2); wR.position.set(-0.5, 0.1, 0); wR.rotation.y = Math.PI; wR.name = 'wingR'; g.add(wR);
      break;
    }
    case 'dragon': {
      const bodyM = body(new THREE.CapsuleGeometry(0.7, 1.6, 4, 8), c1, 0.2); bodyM.rotation.z = Math.PI / 2;
      const neck = body(new THREE.CylinderGeometry(0.3, 0.45, 1.2, 8), c1, 0.8); neck.position.z = 1.1; neck.rotation.x = 0.7;
      const head = body(new THREE.BoxGeometry(0.7, 0.6, 0.9), c1, 1.4); head.position.z = 1.7; eyes(head, 0.6, 0xffd24a);
      const wL = wing(c2, 2.4); wL.position.set(1.1, 0.6, 0); wL.name = 'wingL'; wL.scale.setScalar(2.2); g.add(wL);
      const wR = wing(c2, 2.4); wR.position.set(-1.1, 0.6, 0); wR.rotation.y = Math.PI; wR.scale.setScalar(2.2); wR.name = 'wingR'; g.add(wR);
      const tail = body(new THREE.ConeGeometry(0.4, 2, 6), c2, 0.2); tail.position.z = -1.6; tail.rotation.x = -Math.PI / 2;
      break;
    }
    case 'golem': {
      body(new THREE.BoxGeometry(1.6, 1.8, 1.2), c1, 1.0);
      const head = body(new THREE.BoxGeometry(0.9, 0.8, 0.8), c2, 2.2); eyes(head, 0.8, 0xff5a3a);
      body(new THREE.BoxGeometry(0.5, 1.4, 0.5), c2, 1.0).position.x = 1.1;
      body(new THREE.BoxGeometry(0.5, 1.4, 0.5), c2, 1.0).position.x = -1.1;
      body(new THREE.BoxGeometry(0.6, 1.0, 0.6), c1, 0.5).position.x = 0.5;
      body(new THREE.BoxGeometry(0.6, 1.0, 0.6), c1, 0.5).position.x = -0.5;
      break;
    }
    case 'mammoth': {
      const bodyM = body(new THREE.CapsuleGeometry(0.9, 1.8, 4, 8), c1, 1.2); bodyM.rotation.z = Math.PI / 2;
      const head = body(new THREE.SphereGeometry(0.8, 8, 7), c1, 1.2); head.position.z = 1.5;
      const trunk = body(new THREE.CylinderGeometry(0.2, 0.35, 1.4, 6), c1, 0.7); trunk.position.z = 2.0; trunk.rotation.x = 0.5;
      body(new THREE.ConeGeometry(0.14, 1.0, 6), 0xeee4cf, 0.9).position.set(0.4, 0, 1.9);
      body(new THREE.ConeGeometry(0.14, 1.0, 6), 0xeee4cf, 0.9).position.set(-0.4, 0, 1.9);
      for (const sx of [0.6, -0.6]) for (const sz of [0.7, -0.7]) body(new THREE.CylinderGeometry(0.28, 0.28, 1.2, 6), c2, 0.6).position.set(sx, 0, sz);
      break;
    }
    case 'demon': {
      body(new THREE.CapsuleGeometry(0.6, 1.2, 4, 8), c1, 1.1);
      const head = body(new THREE.SphereGeometry(0.45, 8, 7), c1, 2.1); eyes(head, 0.45, 0xffd24a);
      body(new THREE.ConeGeometry(0.12, 0.5, 5), 0x2a0f0f, 2.5).position.set(0.28, 0, 0);
      body(new THREE.ConeGeometry(0.12, 0.5, 5), 0x2a0f0f, 2.5).position.set(-0.28, 0, 0);
      const wL = wing(0x4a0f0f, 1.8); wL.position.set(0.8, 1.4, -0.2); wL.scale.setScalar(1.6); wL.name = 'wingL'; g.add(wL);
      const wR = wing(0x4a0f0f, 1.8); wR.position.set(-0.8, 1.4, -0.2); wR.rotation.y = Math.PI; wR.scale.setScalar(1.6); wR.name = 'wingR'; g.add(wR);
      break;
    }
    default:
      body(new THREE.SphereGeometry(0.5, 8, 7), c1, 0.55);
  }
  return g;
}

function eyes(parent, size = 0.32, color = 0xffffff) {
  const em = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5 });
  const g = new THREE.SphereGeometry(size * 0.16, 6, 6);
  const l = new THREE.Mesh(g, em), r = new THREE.Mesh(g, em);
  l.position.set(size * 0.4, size * 0.2, size * 0.9);
  r.position.set(-size * 0.4, size * 0.2, size * 0.9);
  parent.add(l); parent.add(r);
}
function legs(g, color, y) {
  for (const sx of [0.5, -0.5]) for (const sz of [0.4, -0.4]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 5), mat(color));
    leg.position.set(sx, 0.25, sz); g.add(leg);
  }
}
function wing(color, len = 1) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(1.1, 0.5); shape.lineTo(1.3, -0.2); shape.lineTo(0.8, -0.6); shape.lineTo(0, 0);
  const geo = new THREE.ShapeGeometry(shape);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.8, flatShading: true }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
