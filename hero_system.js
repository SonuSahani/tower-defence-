// hero_system.js — deployable hero, classes, leveling, combat
import * as THREE from 'three';

export const HERO_TYPES = {
  knight: {
    name: 'Knight', icon: '🛡️', role: 'Tank',
    desc: 'Durable melee hero that holds the line and blocks ground enemies.',
    hp: 320, dmg: 16, range: 2.0, atkCd: 0.8, speed: 5.2, melee: true, taunt: true,
    regen: 6, color: 0xc0c8d0, accent: 0x4a7fb0,
  },
  ranger: {
    name: 'Ranger', icon: '🏹', role: 'DPS',
    desc: 'Long-range damage dealer. Fragile but deadly.',
    hp: 160, dmg: 26, range: 11, atkCd: 0.5, speed: 5.8, melee: false,
    regen: 3, color: 0x6ba35a, accent: 0x3a6b2a,
  },
  mage: {
    name: 'Mage', icon: '🔮', role: 'Magic',
    desc: 'Area magic damage that ignores armor.',
    hp: 150, dmg: 30, range: 9, atkCd: 1.0, speed: 5.0, melee: false, magic: true, aoe: 2.4,
    regen: 3, color: 0x6a5ab0, accent: 0x3a2f8a,
  },
  engineer: {
    name: 'Engineer', icon: '🔧', role: 'Support',
    desc: 'Boosts nearby towers and repairs allies while plinking enemies.',
    hp: 200, dmg: 14, range: 8, atkCd: 0.7, speed: 5.2, melee: false, support: true,
    regen: 5, color: 0xb08a4a, accent: 0x7a5a2a,
  },
};

export class HeroSystem {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.worldGroup.add(this.root);
    this.active = false;
    this.moveMode = false;
    this.pos = new THREE.Vector3();
    this.hold = new THREE.Vector3();
    this._initProxy();
  }

  _initProxy() {
    const self = this;
    this._proxy = {
      pos: this.pos, target: null,
      get alive() { return self.active && !self.downed; },
      set alive(v) { if (!v && self.active) self._down(); },
      get hp() { return self.hp; },
      set hp(v) { self.hp = v; if (v <= 0) self._down(); },
      boss: false,
    };
  }

  reset() {
    if (this.mesh && this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh = null;
    this.active = false;
    this.moveMode = false;
    this.downed = false;
  }

  deploy(typeId) {
    const def = HERO_TYPES[typeId] || HERO_TYPES.knight;
    this.typeId = typeId; this.def = def;
    this.active = true; this.downed = false;
    this.level = 1; this.xp = 0; this.xpNext = 60;
    this.maxHp = def.hp; this.hp = def.hp;
    this.dmg = def.dmg; this.range = def.range; this.atkCd = def.atkCd;
    this.speed = def.speed; this.atkTimer = 0;
    this.target = null;
    this._t = 0;

    // deploy at midpoint of a lane (center of action)
    const lane = this.game.mapSystem.lanes[0];
    const mid = lane[Math.floor(lane.length / 2)] || this.game.mapSystem.coreWorld;
    this.pos.copy(mid); this.pos.y = 0;
    this.hold.copy(this.pos);

    this.mesh = buildHeroMesh(def);
    this.mesh.position.copy(this.pos);
    this.root.add(this.mesh);
    this._buildBar();
    this.game.ui && this.game.ui.refreshAbilities && this.game.ui.refreshAbilities();
  }

  _buildBar() {
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.22), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.85, depthTest: false }));
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.16), new THREE.MeshBasicMaterial({ color: 0x6affb0, depthTest: false }));
    fill.position.z = 0.01;
    bar.add(bg); bar.add(fill);
    bar.renderOrder = 999;
    bar.position.y = 2.6;
    this.bar = bar; this.barFill = fill;
    this.mesh.add(bar);
    // selection ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 28),
      new THREE.MeshBasicMaterial({ color: this.def.accent, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
    this.mesh.add(ring); this.ring = ring;
  }

  commandMove(pt) {
    if (!this.active || this.downed) return;
    this.hold.set(pt.x, 0, pt.z);
  }

  gainXp(n) {
    if (!this.active) return;
    this.xp += n;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = Math.round(60 * Math.pow(this.level, 1.45));
      this.maxHp = Math.round(this.maxHp * 1.12);
      this.hp = this.maxHp;
      this.dmg = Math.round(this.dmg * 1.12);
      this.game.audio.sfx('levelup');
      this.game.ui.toast(this.def.name + ' reached level ' + this.level + '!');
      this.game.ui.banner('★ Level ' + this.level, 800);
    }
  }

  _down() {
    if (this.downed) return;
    this.downed = true;
    this.hp = 0;
    this.respawn = 12;
    if (this.mesh) this.mesh.visible = false;
    this.game.audio.sfx('heroDown');
    this.game.ui.toast(this.def.name + ' has fallen! Respawning…');
    if (this.target) { this.target = null; }
    this._proxy.target = null;
  }

  update(dt) {
    if (!this.active) return;
    this._t += dt;

    if (this.downed) {
      this.respawn -= dt;
      if (this.respawn <= 0) {
        this.downed = false;
        this.hp = this.maxHp;
        const lane = this.game.mapSystem.lanes[0];
        this.pos.copy(this.game.mapSystem.coreWorld); this.pos.y = 0;
        this.hold.copy(this.pos);
        if (this.mesh) { this.mesh.visible = true; this.mesh.position.copy(this.pos); }
        this.game.ui.toast(this.def.name + ' returns to battle!');
      }
      return;
    }

    // regen
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.def.regen * dt);

    // engineer support: buff towers in range (handled passively in towerBuffs? keep simple: heal soldiers)
    if (this.def.support) this._supportTick(dt);

    // acquire target
    const aggro = this.range * (this.def.melee ? 2.2 : 1.05);
    const tgt = this.game.enemies.getTarget(this.pos, aggro, 'first', true);
    this.target = tgt;

    let goal = this.hold;
    if (tgt) {
      const d = dist2D(this.pos, tgt.mesh.position);
      if (d > this.range * 0.9) goal = tgt.mesh.position; // close in
      else goal = this.pos; // in range, hold & fire
      // attack
      this.atkTimer -= dt;
      if (this.atkTimer <= 0 && d <= this.range * 1.05) {
        this._attack(tgt);
        this.atkTimer = this.atkCd;
      }
    }

    // movement
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.3) {
      const sp = this.speed * dt;
      this.pos.x += dx / d * Math.min(sp, d);
      this.pos.z += dz / d * Math.min(sp, d);
      if (this.mesh) this.mesh.rotation.y = Math.atan2(dx, dz);
    }
    if (this.mesh) {
      this.mesh.position.set(this.pos.x, Math.abs(Math.sin(this._t * 10)) * 0.06, this.pos.z);
    }

    // taunt / block registration
    if (this.def.taunt) this.game.towers.blockers.push(this._proxy);
    this._proxy.target = this.target && this.target.alive ? this.target : null;

    this._updateBar();
  }

  _attack(tgt) {
    const E = this.game.enemies;
    if (this.def.magic && this.def.aoe) {
      E.aoeDamage(tgt.mesh.position, this.def.aoe, this.dmg, { type: 'magic', source: this });
      this._fx(tgt.mesh.position, 0x9f7fff, this.def.aoe);
    } else if (this.def.melee) {
      E.damage(tgt, this.dmg, { type: 'physical', source: this });
      this._slash();
    } else {
      E.damage(tgt, this.dmg, { type: this.def.magic ? 'magic' : 'physical', source: this });
      this._fx(tgt.mesh.position, 0xffe08a, 0.6);
    }
    this.game.audio.sfx('heroAtk');
  }

  _supportTick(dt) {
    // repair barracks soldiers nearby
    for (const s of this.game.towers.blockers) {
      if (s === this._proxy) continue;
      if (dist2D(this.pos, s.pos) < this.range && s.hp < (s.maxHp || 9999)) s.hp = Math.min(s.maxHp || s.hp, s.hp + 12 * dt);
    }
  }

  _slash() {
    if (!this._slashMesh) {
      this._slashMesh = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.6, 16, 1, 0, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      this._slashMesh.rotation.x = -Math.PI / 2;
      this.mesh.add(this._slashMesh);
    }
    this._slashMesh.visible = true;
    this._slashMesh.position.y = 1;
    this._slashMesh.material.opacity = 0.8;
    const m = this._slashMesh;
    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / 200;
      if (t >= 1) { m.visible = false; return; }
      m.material.opacity = 0.8 * (1 - t);
      m.rotation.z = t * 2;
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  _fx(pos, color, r) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.3, r * 0.6, 18),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.4, pos.z);
    this.root.add(ring);
    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / 260;
      if (t >= 1) { ring.geometry.dispose(); ring.material.dispose(); this.root.remove(ring); return; }
      ring.scale.setScalar(1 + t * 2);
      ring.material.opacity = 0.8 * (1 - t);
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  _updateBar() {
    if (!this.bar) return;
    const ratio = THREE.MathUtils.clamp(this.hp / this.maxHp, 0, 1);
    this.barFill.scale.x = Math.max(0.001, ratio);
    this.barFill.position.x = -(1 - ratio) * 0.87;
    this.bar.quaternion.copy(this.game.camera.quaternion);
    this.ring.material.opacity = this.game.selectedAbility ? 0.4 : 0.8;
  }
}

function buildHeroMesh(def) {
  const g = new THREE.Group();
  const m = (geo, color, y) => { const mm = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true })); mm.position.y = y; mm.castShadow = true; g.add(mm); return mm; };
  m(new THREE.CapsuleGeometry(0.32, 0.7, 4, 8), def.color, 0.85);
  const head = m(new THREE.SphereGeometry(0.26, 10, 8), 0xe8c8a0, 1.55);
  if (def.melee) { // knight
    m(new THREE.CylinderGeometry(0.3, 0.34, 0.4, 8), def.accent, 1.55); // helmet
    const sword = m(new THREE.BoxGeometry(0.08, 1.1, 0.08), 0xdfe6ee, 1.1); sword.position.set(0.45, 1.1, 0.1);
    const shield = m(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12), def.accent, 1.0); shield.rotation.z = Math.PI / 2; shield.position.set(-0.42, 1.0, 0.1);
  } else if (def.magic) { // mage
    const hat = m(new THREE.ConeGeometry(0.32, 0.7, 8), def.accent, 1.95);
    const staff = m(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), 0x6b4a2b, 1.1); staff.position.set(0.45, 1.1, 0);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), new THREE.MeshStandardMaterial({ color: 0x9fd0ff, emissive: 0x4a6bff, emissiveIntensity: 1 }));
    orb.position.set(0.45, 1.95, 0); g.add(orb);
  } else if (def.support) { // engineer
    m(new THREE.BoxGeometry(0.5, 0.4, 0.3), def.accent, 1.1).position.z = -0.35; // backpack
    const wrench = m(new THREE.BoxGeometry(0.1, 0.7, 0.1), 0xb0b0b0, 1.1); wrench.position.set(0.42, 1.1, 0.1);
  } else { // ranger
    const bow = m(new THREE.TorusGeometry(0.4, 0.05, 6, 12, Math.PI), def.accent, 1.1); bow.position.set(0.42, 1.1, 0.1); bow.rotation.y = Math.PI / 2;
    const quiver = m(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 6), def.accent, 1.2); quiver.position.set(-0.3, 1.2, -0.2);
  }
  return g;
}

function dist2D(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
