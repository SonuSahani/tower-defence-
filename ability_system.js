// ability_system.js — active player abilities with cooldowns
import * as THREE from 'three';

export const ABILITIES = {
  meteor: {
    name: 'Meteor Strike', icon: '☄️', cooldown: 24, radius: 4.2, damage: 320,
    global: false, desc: 'Calls a meteor that deals massive damage and ignites the ground.',
  },
  arrowRain: {
    name: 'Arrow Rain', icon: '🏹', cooldown: 18, radius: 5, damage: 28, duration: 3,
    global: false, desc: 'Rains arrows over an area for several seconds.',
  },
  freezeTime: {
    name: 'Freeze Time', icon: '⏳', cooldown: 34, duration: 4, slow: 0.25,
    global: true, desc: 'Freezes all enemies on the battlefield briefly.',
  },
  healingAura: {
    name: 'Healing Aura', icon: '✨', cooldown: 26, radius: 7,
    global: true, desc: 'Heals your hero and soldiers and grants a defensive surge.',
  },
  lightningStorm: {
    name: 'Lightning Storm', icon: '⚡', cooldown: 28, radius: 6, damage: 90, strikes: 10, duration: 3,
    global: false, desc: 'Summons lightning strikes across an area.',
  },
};

export class AbilitySystem {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.worldGroup.add(this.root);
    this.cooldowns = {};
    this.effects = [];
    this.equipped = ['meteor', 'arrowRain', 'freezeTime', 'healingAura', 'lightningStorm'];
  }

  reset() {
    this.cooldowns = {};
    for (const id of this.equipped) this.cooldowns[id] = 0;
    for (const e of this.effects) if (e.mesh && e.mesh.parent) e.mesh.parent.remove(e.mesh);
    this.effects.length = 0;
  }

  available() {
    // filter by progression unlocks
    return this.equipped.filter(id => this.game.progression.isAbilityUnlocked(id));
  }

  isGlobal(id) { return !!ABILITIES[id]?.global; }
  isReady(id) {
    if (!this.game.progression.isAbilityUnlocked(id)) return false;
    return (this.cooldowns[id] || 0) <= 0;
  }
  cooldownLeft(id) { return Math.max(0, this.cooldowns[id] || 0); }
  cooldownPct(id) {
    const ab = ABILITIES[id]; if (!ab) return 0;
    return THREE.MathUtils.clamp((this.cooldowns[id] || 0) / (ab.cooldown * this.game.progression.abilityCdMul()), 0, 1);
  }

  cast(id, pos) {
    const ab = ABILITIES[id];
    if (!ab || !this.isReady(id)) return false;
    if (ab.global) pos = this.game.hero.active ? this.game.hero.pos.clone() : this.game.mapSystem.center;
    if (!pos) return false;
    this.cooldowns[id] = ab.cooldown * this.game.progression.abilityCdMul();

    switch (id) {
      case 'meteor': this._meteor(pos, ab); break;
      case 'arrowRain': this._arrowRain(pos, ab); break;
      case 'freezeTime': this._freezeTime(ab); break;
      case 'healingAura': this._healingAura(ab); break;
      case 'lightningStorm': this._lightningStorm(pos, ab); break;
    }
    this.game.audio.sfx('ability');
    this.game.ui.refreshAbilities();
    return true;
  }

  // ---- ability implementations ----
  _meteor(pos, ab) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0),
      new THREE.MeshStandardMaterial({ color: 0xff6a2a, emissive: 0xff3a0a, emissiveIntensity: 1.2, flatShading: true }));
    m.position.set(pos.x, 26, pos.z);
    this.root.add(m);
    const target = new THREE.Vector3(pos.x, 0.5, pos.z);
    const start = performance.now();
    const self = this;
    const anim = () => {
      const t = (performance.now() - start) / 600;
      if (t >= 1) {
        self.root.remove(m); m.geometry.dispose(); m.material.dispose();
        const dmg = ab.damage * self.game.progression.abilityPowerMul();
        self.game.enemies.aoeDamage(target, ab.radius, dmg, { type: 'true' });
        self.game.enemies.getInRange(target, ab.radius, true).forEach(e => self.game.enemies.applyBurn(e, 30, 3));
        self._bigImpact(target, 0xff6a2a, ab.radius);
        self.game.audio.sfx('meteorHit');
        self.game.camera && self._shake();
        return;
      }
      m.position.y = 26 - t * t * 25.5;
      m.rotation.x += 0.3; m.rotation.y += 0.2;
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  _arrowRain(pos, ab) {
    const dmg = ab.damage * this.game.progression.abilityPowerMul();
    this.effects.push({ type: 'tick', pos: pos.clone(), radius: ab.radius, dmg, interval: 0.4, t: 0, life: ab.duration });
    this._zoneMarker(pos, ab.radius, 0xcfe6ff, ab.duration);
  }

  _freezeTime(ab) {
    for (const e of this.game.enemies.list) this.game.enemies.applySlow(e, ab.slow, ab.duration);
    // visual flash overlay
    this._screenTint(0x9fd6ff, 0.35, 0.5);
    this.game.ui.banner('❄ Time Frozen', 900);
  }

  _healingAura(ab) {
    const hero = this.game.hero;
    const center = hero.active ? hero.pos : this.game.mapSystem.center;
    if (hero.active && !hero.downed) hero.hp = hero.maxHp;
    for (const s of this.game.towers.blockers) if (s.maxHp) s.hp = s.maxHp;
    this._zoneMarker(center, ab.radius, 0x8affb0, 1.4);
    this._screenTint(0x8affb0, 0.18, 0.4);
  }

  _lightningStorm(pos, ab) {
    const dmg = ab.damage * this.game.progression.abilityPowerMul();
    this.effects.push({ type: 'storm', pos: pos.clone(), radius: ab.radius, dmg, strikes: ab.strikes, t: 0, interval: ab.duration / ab.strikes, life: ab.duration });
    this._zoneMarker(pos, ab.radius, 0xfff0a0, ab.duration);
  }

  // ---- update active timed effects ----
  update(dt) {
    for (const id in this.cooldowns) if (this.cooldowns[id] > 0) this.cooldowns[id] -= dt;

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt; e.t -= dt;
      if (e.t <= 0) {
        e.t = e.interval;
        if (e.type === 'tick') {
          this.game.enemies.aoeDamage(e.pos, e.radius, e.dmg, { type: 'physical' });
          this._arrowVisual(e.pos, e.radius);
        } else if (e.type === 'storm') {
          // strike a random enemy in zone, else random point
          const inZone = this.game.enemies.getInRange(e.pos, e.radius, true);
          const target = inZone.length ? inZone[Math.floor(Math.random() * inZone.length)].mesh.position
            : new THREE.Vector3(e.pos.x + (Math.random() - 0.5) * e.radius, 0, e.pos.z + (Math.random() - 0.5) * e.radius);
          this.game.enemies.aoeDamage(target, 1.8, e.dmg, { type: 'magic' });
          this._strikeVisual(target);
        }
      }
      if (e.life <= 0) this.effects.splice(i, 1);
    }
  }

  // ---- visuals ----
  _zoneMarker(pos, r, color, life) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.2, r, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.25, pos.z);
    this.root.add(ring);
    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / (life * 1000);
      if (t >= 1) { ring.geometry.dispose(); ring.material.dispose(); this.root.remove(ring); return; }
      ring.material.opacity = 0.5 * (1 - t) + 0.1;
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  _arrowVisual(pos, r) {
    for (let i = 0; i < 5; i++) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.5, 4),
        new THREE.MeshStandardMaterial({ color: 0x6b4a2b }));
      const ox = (Math.random() - 0.5) * r * 1.6, oz = (Math.random() - 0.5) * r * 1.6;
      a.position.set(pos.x + ox, 8, pos.z + oz);
      a.rotation.x = Math.PI;
      this.root.add(a);
      const start = performance.now();
      const anim = () => {
        const t = (performance.now() - start) / 300;
        if (t >= 1) { a.geometry.dispose(); a.material.dispose(); this.root.remove(a); return; }
        a.position.y = 8 - t * 8;
        requestAnimationFrame(anim);
      };
      requestAnimationFrame(anim);
    }
  }

  _strikeVisual(pos) {
    const pts = [new THREE.Vector3(pos.x, 12, pos.z)];
    let y = 12;
    while (y > 0.5) { y -= 1.5; pts.push(new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.8, y, pos.z + (Math.random() - 0.5) * 0.8)); }
    pts.push(new THREE.Vector3(pos.x, 0.2, pos.z));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xfff0a0 }));
    this.root.add(line);
    setTimeout(() => { line.geometry.dispose(); line.material.dispose(); this.root.remove(line); }, 140);
    this._bigImpact(pos, 0xfff0a0, 1.8);
  }

  _bigImpact(pos, color, r) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, r * 0.6, 28),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.3, pos.z);
    this.root.add(ring);
    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / 360;
      if (t >= 1) { ring.geometry.dispose(); ring.material.dispose(); this.root.remove(ring); return; }
      ring.scale.setScalar(1 + t * 2.2);
      ring.material.opacity = 0.85 * (1 - t);
      requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  _screenTint(color, maxOpacity, dur) {
    let el = document.getElementById('screenTint');
    if (!el) {
      el = document.createElement('div');
      el.id = 'screenTint';
      el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:15;opacity:0;transition:opacity .15s;';
      document.body.appendChild(el);
    }
    el.style.background = '#' + new THREE.Color(color).getHexString();
    el.style.opacity = maxOpacity;
    setTimeout(() => { el.style.opacity = 0; }, dur * 1000);
  }

  _shake() {
    const cam = this.game.camera;
    const o = cam.position.clone();
    let n = 8;
    const tick = () => {
      if (n-- <= 0) { cam.position.copy(o); return; }
      cam.position.set(o.x + (Math.random() - 0.5) * 0.5, o.y + (Math.random() - 0.5) * 0.5, o.z + (Math.random() - 0.5) * 0.5);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
