// wave_system.js — procedural wave scaling, wave types, boss waves, endless
import { ENEMY_TYPES, BOSS_TYPES } from './enemy_system.js';

const DEFAULT_POOL = ['goblin', 'orc', 'knight', 'wolf'];
const DEFAULT_BOSSES = ['dragon', 'golem', 'mammoth', 'demon', 'titan'];

export class WaveSystem {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.config = null;
    this.current = 0;
    this.total = 0;
    this.state = 'idle';      // idle | spawning | active
    this.prepTimer = 0;
    this.waveTime = 0;
    this.queue = [];
    this.endless = false;
  }

  setup(config) {
    this.config = config;
    this.endless = !!config.endless;
    this.total = this.endless ? Infinity : (config.waves || 15);
    this.current = 0;
    this.state = 'idle';
    this.prepTimer = config.firstPrep != null ? config.firstPrep : 8;
    this.waveTime = 0;
    this.queue = [];
    this.bossEvery = config.bossEvery || 5;
    this.difficulty = config.difficulty || 1;
    this.pool = (config.enemyPool && config.enemyPool.length) ? config.enemyPool.slice() : DEFAULT_POOL.slice();
    this.bosses = (config.bosses && config.bosses.length) ? config.bosses.slice() : DEFAULT_BOSSES.slice();
    this.laneCount = this.game.mapSystem.lanes.length;
    this.mods = this.game.modifiers || {};
  }

  // ---- public flow ----
  requestNextWave() {
    if (this.state === 'spawning') return; // can't interrupt active spawn
    if (this.current >= this.total) return;
    // early call bonus
    if (this.state === 'idle') {
      const bonus = Math.max(0, Math.round(this.prepTimer * 5));
      if (bonus > 0) { this.game.addGold(bonus); this.game.ui.toast('Early call! +' + bonus + ' 🪙'); }
    } else if (this.state === 'active') {
      this.game.addGold(25); this.game.ui.toast('Send next wave! +25 🪙');
    }
    this._startWave();
  }

  _startWave() {
    this.current++;
    const w = this.current;
    const info = this._generate(w);
    this._waveInfo = info;
    this.queue = info.events;
    this.waveTime = 0;
    this.state = 'spawning';

    if (info.type === 'boss') {
      this.game.audio.playMusic('boss');
      this.game.ui.banner('⚠ BOSS WAVE ' + w, 1800);
    } else {
      this.game.ui.banner('Wave ' + w + (this.endless ? '' : ' / ' + this.total), 1200);
    }
    this.game.audio.sfx('waveStart');
    this.game.ui.refreshWaveButton();
  }

  update(dt) {
    if (this.state === 'idle') {
      if (this.current < this.total) {
        this.prepTimer -= dt;
        if (this.prepTimer <= 0) this._startWave();
      }
      return;
    }
    if (this.state === 'spawning') {
      this.waveTime += dt;
      while (this.queue.length && this.queue[0].t <= this.waveTime) {
        const ev = this.queue.shift();
        this.game.enemies.spawn(ev.type, ev.lane, ev.opts);
      }
      if (!this.queue.length) this.state = 'active';
      return;
    }
    if (this.state === 'active') {
      if (this.game.enemies.aliveCount() === 0) this._onWaveCleared();
    }
  }

  _onWaveCleared() {
    const bonus = Math.round(18 + this.current * 5);
    this.game.addGold(bonus);
    this.game.addScore(this.current * 20);

    if (!this.endless && this.current >= this.total) {
      this.game.endMission(true);
      return;
    }
    this.state = 'idle';
    this.prepTimer = this.config.prep != null ? this.config.prep : 9;
    if (this.game.state === 'playing') this.game.audio.playMusic('battle');
    this.game.ui.banner('Wave Cleared! +' + bonus + ' 🪙', 1100);
    this.game.ui.refreshWaveButton();
    // crystal drip in endless every few waves
    if (this.endless && this.current % 5 === 0) {
      this.game.progression.addCrystals(2);
      this.game.ui.toast('+2 💎 (endless milestone)');
    }
  }

  // ---- wave generation ----
  _generate(w) {
    const isBoss = (w % this.bossEvery === 0) || this.mods.bossRush;
    const isElite = !isBoss && w > 3 && w % 5 === 0;
    const isSwarm = !isBoss && !isElite && w % 4 === 2;
    const type = isBoss ? 'boss' : isElite ? 'elite' : isSwarm ? 'swarm' : 'normal';

    const diff = this.difficulty * (this.mods.hardcore ? 1.3 : 1);
    let hpMul = diff * (1 + 0.18 * (w - 1) + 0.013 * (w - 1) * (w - 1));
    let speedMul = Math.min(1.7, 1 + 0.012 * (w - 1));
    if (this.mods.doubleSpeed) speedMul *= 2;
    if (this.mods.fastEnemies) speedMul *= 1.3;
    const rewardMul = this.mods.limitedGold ? 0.85 : 1;

    const pool = this._poolForWave(w);
    const events = [];

    if (type === 'boss') {
      const bossId = this.bosses[Math.floor((w / this.bossEvery - 1)) % this.bosses.length] || this.bosses[0];
      const bossHp = diff * (1 + 0.09 * (w - 1));
      // escorts first
      const escortCount = 6 + Math.floor(w * 0.8);
      this._fillGroups(events, pool, escortCount, hpMul, speedMul, rewardMul, 0, 0.7);
      // boss(es)
      const bossN = w >= this.bossEvery * 3 ? 2 : 1;
      for (let i = 0; i < bossN; i++) {
        events.push({ t: 3 + i * 4, type: bossId, lane: i % this.laneCount, opts: { hpMul: bossHp, speedMul, rewardMul } });
      }
    } else if (type === 'swarm') {
      const count = Math.round((10 + w * 2.4) * diff);
      const swarmPool = pool.filter(p => ENEMY_TYPES[p] && ENEMY_TYPES[p].speed >= 3) ;
      this._fillGroups(events, swarmPool.length ? swarmPool : ['goblin'], count, hpMul * 0.8, speedMul * 1.1, rewardMul, 0, 0.35);
    } else if (type === 'elite') {
      const count = Math.round((4 + w * 0.7) * diff);
      this._fillGroups(events, pool, count, hpMul, speedMul, rewardMul, 0, 1.1, true);
    } else {
      const count = Math.round((6 + w * 1.5) * diff);
      this._fillGroups(events, pool, count, hpMul, speedMul, rewardMul, 0, 0.8);
    }

    events.sort((a, b) => a.t - b.t);
    return { type, events, hpMul, speedMul, count: events.length, boss: isBoss };
  }

  _fillGroups(events, pool, count, hpMul, speedMul, rewardMul, startAt, gap, elite = false) {
    let t = startAt;
    for (let i = 0; i < count; i++) {
      const type = pool[Math.floor(Math.random() * pool.length)];
      const lane = i % this.laneCount;
      events.push({ t, type, lane, opts: { hpMul, speedMul, rewardMul, elite } });
      // small clustering: occasionally same-time spawn on other lane
      t += gap * (0.7 + Math.random() * 0.6);
    }
  }

  _poolForWave(w) {
    // progressively introduce tougher units from the configured pool
    const order = this.pool;
    let n = order.length;
    if (w < 3) n = Math.min(n, 1);
    else if (w < 5) n = Math.min(n, 2);
    else if (w < 8) n = Math.min(n, 3);
    // add special units later if available in pool
    return order.slice(0, n);
  }

  // ---- UI helpers ----
  isBossWaveNext() {
    const w = this.current + 1;
    return (w % this.bossEvery === 0) || this.mods.bossRush;
  }
  prepRemaining() { return this.state === 'idle' ? Math.max(0, this.prepTimer) : 0; }
  inProgress() { return this.state !== 'idle'; }
}
