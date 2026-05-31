// progression_system.js — resources, tech tree, campaign, challenges, persistence
import { MAP_ORDER, MAPS } from './map_system.js';

// --------------------------------------------------------------- Tech tree
// effect kinds: unlockTower, unlockAbility, buff{dmgMul,rangeMul,fireRateMul,projSpeedMul},
//               econ{startGold,buildCostMul,lives}, arcane{powerMul,cdMul}
export const TECH_TREE = {
  arsenal: {
    name: 'Arsenal', icon: '🏹',
    nodes: {
      t_ballista: { name: 'Ballista', desc: 'Unlock the Ballista tower — long range piercing bolts.', cost: { c: 6 }, unlockTower: 'ballista' },
      t_fire:     { name: 'Fire Tower', desc: 'Unlock the Fire tower — burning area denial.', cost: { c: 8 }, unlockTower: 'fire' },
      t_lightning:{ name: 'Lightning Tower', desc: 'Unlock the Lightning tower — chain attacks.', cost: { c: 12, t: 1 }, req: ['t_ballista'], unlockTower: 'lightning' },
      m_range:    { name: 'Master Engineers', desc: 'All towers +10% range.', cost: { c: 6 }, buff: { rangeMul: 1.1 } },
      m_proj:     { name: 'Improved Projectiles', desc: 'Projectiles fly 30% faster — fewer misses.', cost: { c: 5 }, buff: { projSpeedMul: 1.3 } },
    },
  },
  military: {
    name: 'Military', icon: '⚔️',
    nodes: {
      m_dmg1: { name: 'Forged Steel I', desc: 'All towers +10% damage.', cost: { c: 5 }, buff: { dmgMul: 1.1 } },
      m_dmg2: { name: 'Forged Steel II', desc: 'All towers +12% damage.', cost: { c: 11, t: 1 }, req: ['m_dmg1'], buff: { dmgMul: 1.12 } },
      m_speed:{ name: 'Drill Sergeants', desc: 'All towers +12% fire rate.', cost: { c: 8 }, buff: { fireRateMul: 1.12 } },
      m_dmg3: { name: 'Warlord Doctrine', desc: 'All towers +15% damage.', cost: { c: 18, t: 2 }, req: ['m_dmg2'], buff: { dmgMul: 1.15 } },
    },
  },
  economy: {
    name: 'Economy', icon: '🪙',
    nodes: {
      e_gold1: { name: 'War Chest I', desc: '+60 starting gold each mission.', cost: { c: 4 }, econ: { startGold: 60 } },
      e_gold2: { name: 'War Chest II', desc: '+120 starting gold each mission.', cost: { c: 9 }, req: ['e_gold1'], econ: { startGold: 120 } },
      e_cheap: { name: 'Bulk Materials', desc: 'Towers & upgrades cost 10% less.', cost: { c: 10, t: 1 }, req: ['e_gold1'], econ: { buildCostMul: 0.9 } },
      e_walls: { name: 'Fortified Walls', desc: '+8 starting lives each mission.', cost: { c: 7 }, econ: { lives: 8 } },
    },
  },
  arcane: {
    name: 'Arcane', icon: '🔮',
    nodes: {
      a_heal:  { name: 'Healing Aura', desc: 'Unlock the Healing Aura ability.', cost: { c: 6 }, unlockAbility: 'healingAura' },
      a_storm: { name: 'Lightning Storm', desc: 'Unlock the Lightning Storm ability.', cost: { c: 11, t: 1 }, unlockAbility: 'lightningStorm' },
      a_power: { name: 'Spell Power', desc: 'Abilities deal +25% damage.', cost: { c: 8 }, arcane: { powerMul: 1.25 } },
      a_cd:    { name: 'Rapid Channel', desc: 'Ability cooldowns reduced 15%.', cost: { c: 9, t: 1 }, req: ['a_power'], arcane: { cdMul: 0.85 } },
    },
  },
};

// region-specific enemy pools / bosses
const REGION_DATA = {
  forest:   { pool: ['goblin', 'orc', 'wolf', 'knight'], bosses: ['dragon'] },
  desert:   { pool: ['goblin', 'wolf', 'orc', 'knight', 'shaman'], bosses: ['mammoth'] },
  mountain: { pool: ['orc', 'knight', 'wolf', 'flyer', 'shaman'], bosses: ['golem', 'dragon'] },
  swamp:    { pool: ['goblin', 'orc', 'knight', 'necro', 'flyer', 'shaman'], bosses: ['demon'] },
  capital:  { pool: ['orc', 'knight', 'wolf', 'flyer', 'shaman', 'necro', 'giant'], bosses: ['demon', 'golem', 'titan'] },
};

export const CHALLENGES = {
  noMage:     { name: 'No Mage Towers', icon: '🚫', map: 'mountain', waves: 16, difficulty: 1.4, modifiers: { noMage: true }, reward: { c: 10, t: 2 }, desc: 'Defend without Mage towers.' },
  doubleSpeed:{ name: 'Double Speed', icon: '💨', map: 'desert', waves: 16, difficulty: 1.3, modifiers: { doubleSpeed: true }, reward: { c: 12, t: 2 }, desc: 'Every enemy moves twice as fast.' },
  limitedGold:{ name: 'Frugal Defense', icon: '💰', map: 'forest', waves: 16, difficulty: 1.3, modifiers: { limitedGold: true }, reward: { c: 10, t: 2 }, desc: 'Reduced gold income and starting funds.' },
  bossRush:   { name: 'Boss Rush', icon: '👹', map: 'capital', waves: 10, difficulty: 1.2, bossEvery: 1, modifiers: { bossRush: true }, reward: { c: 16, t: 3 }, desc: 'Every wave is a boss wave.' },
  hardcore:   { name: 'Hardcore Titan', icon: '🔥', map: 'swamp', waves: 18, difficulty: 1.6, modifiers: { hardcore: true, fastEnemies: true }, reward: { c: 18, t: 3 }, desc: 'Tougher, faster foes. For veterans only.' },
};

export class Progression {
  constructor(game) {
    this.game = game;
    this.crystals = 0;
    this.tokens = 0;
    this.ownedTech = new Set();
    this.completedLevels = new Set();
    this.completedChallenges = new Set();
    this.endlessBest = {};       // mapId -> best wave
    this.selectedHero = 'knight';
    this.defaultTowers = new Set(['archer', 'cannon', 'mage', 'barracks', 'frost']);
    this.defaultAbilities = new Set(['meteor', 'arrowRain', 'freezeTime']);
    this._recompute();
  }

  // ---------------------------------------------------- persistence
  load() {
    const data = this.game.save.load();
    if (!data) {
      // fresh player: small starter stipend so tech tree is reachable
      this.crystals = 8; this.tokens = 2;
      this.persist();
      this._recompute();
      return;
    }
    this.crystals = data.crystals ?? 8;
    this.tokens = data.tokens ?? 2;
    this.ownedTech = new Set(data.ownedTech || []);
    this.completedLevels = new Set(data.completedLevels || []);
    this.completedChallenges = new Set(data.completedChallenges || []);
    this.endlessBest = data.endlessBest || {};
    this.selectedHero = data.selectedHero || 'knight';
    this._recompute();
  }

  persist() {
    this.game.save.save({
      crystals: this.crystals, tokens: this.tokens,
      ownedTech: [...this.ownedTech],
      completedLevels: [...this.completedLevels],
      completedChallenges: [...this.completedChallenges],
      endlessBest: this.endlessBest,
      selectedHero: this.selectedHero,
    });
  }

  resetAll() {
    this.game.save.reset();
    this.crystals = 8; this.tokens = 2;
    this.ownedTech = new Set();
    this.completedLevels = new Set();
    this.completedChallenges = new Set();
    this.endlessBest = {};
    this.selectedHero = 'knight';
    this._recompute();
    this.persist();
  }

  // ---------------------------------------------------- buffs
  _recompute() {
    const b = {
      startGold: 0, lives: 0, buildCostMul: 1,
      dmgMul: 1, rangeMul: 1, fireRateMul: 1, projSpeedMul: 1,
      abilityPowerMul: 1, abilityCdMul: 1,
    };
    this.unlockedTowers = new Set(this.defaultTowers);
    this.unlockedAbilities = new Set(this.defaultAbilities);
    for (const cat of Object.values(TECH_TREE)) {
      for (const [id, node] of Object.entries(cat.nodes)) {
        if (!this.ownedTech.has(id)) continue;
        if (node.unlockTower) this.unlockedTowers.add(node.unlockTower);
        if (node.unlockAbility) this.unlockedAbilities.add(node.unlockAbility);
        if (node.buff) {
          if (node.buff.dmgMul) b.dmgMul *= node.buff.dmgMul;
          if (node.buff.rangeMul) b.rangeMul *= node.buff.rangeMul;
          if (node.buff.fireRateMul) b.fireRateMul *= node.buff.fireRateMul;
          if (node.buff.projSpeedMul) b.projSpeedMul *= node.buff.projSpeedMul;
        }
        if (node.econ) {
          if (node.econ.startGold) b.startGold += node.econ.startGold;
          if (node.econ.lives) b.lives += node.econ.lives;
          if (node.econ.buildCostMul) b.buildCostMul *= node.econ.buildCostMul;
        }
        if (node.arcane) {
          if (node.arcane.powerMul) b.abilityPowerMul *= node.arcane.powerMul;
          if (node.arcane.cdMul) b.abilityCdMul *= node.arcane.cdMul;
        }
      }
    }
    this.buffs = b;
  }

  isTowerUnlocked(id) { return this.unlockedTowers.has(id); }
  isAbilityUnlocked(id) { return this.unlockedAbilities.has(id); }
  buildCostMul() { return this.buffs.buildCostMul; }
  bonusStartGold() { return this.buffs.startGold; }
  bonusLives() { return this.buffs.lives; }
  abilityCdMul() { return this.buffs.abilityCdMul; }
  abilityPowerMul() { return this.buffs.abilityPowerMul; }
  towerBuffs() {
    return {
      dmgMul: this.buffs.dmgMul, rangeMul: this.buffs.rangeMul,
      fireRateMul: this.buffs.fireRateMul, projSpeedMul: this.buffs.projSpeedMul,
    };
  }

  // ---------------------------------------------------- resources
  addCrystals(n) { this.crystals += n; this.persist(); }
  addTokens(n) { this.tokens += n; this.persist(); }

  // ---------------------------------------------------- tech research
  techStatus(id) {
    let node = null;
    for (const cat of Object.values(TECH_TREE)) if (cat.nodes[id]) node = cat.nodes[id];
    if (!node) return 'missing';
    if (this.ownedTech.has(id)) return 'owned';
    const reqMet = !node.req || node.req.every(r => this.ownedTech.has(r));
    if (!reqMet) return 'locked';
    const cost = node.cost;
    if (this.crystals >= (cost.c || 0) && this.tokens >= (cost.t || 0)) return 'affordable';
    return 'unaffordable';
  }

  research(id) {
    const status = this.techStatus(id);
    if (status !== 'affordable') return false;
    let node = null;
    for (const cat of Object.values(TECH_TREE)) if (cat.nodes[id]) node = cat.nodes[id];
    this.crystals -= (node.cost.c || 0);
    this.tokens -= (node.cost.t || 0);
    this.ownedTech.add(id);
    this._recompute();
    this.persist();
    return true;
  }

  // ---------------------------------------------------- campaign
  // 5 regions x 10 levels = 50 levels
  get campaignLength() { return MAP_ORDER.length * 10; }

  campaignLevel(n) { // n = 1-based global level
    const idx = n - 1;
    const ri = Math.floor(idx / 10);
    const li = idx % 10;
    const mapId = MAP_ORDER[Math.min(ri, MAP_ORDER.length - 1)];
    const region = REGION_DATA[mapId];
    const difficulty = +(1 + ri * 0.35 + li * 0.06).toFixed(2);
    const waves = 8 + li + ri * 2;
    return {
      kind: 'campaign', id: n, region: ri, levelInRegion: li,
      name: MAPS[mapId].name + ' — ' + (li + 1),
      map: mapId, waves, difficulty,
      bossEvery: 5,
      enemyPool: region.pool,
      bosses: region.bosses,
      startGold: 300 + ri * 40,
      lives: 20,
      hero: this.selectedHero,
      modifiers: {},
    };
  }

  isLevelUnlocked(n) {
    if (n <= 1) return true;
    return this.completedLevels.has(n - 1);
  }
  isLevelComplete(n) { return this.completedLevels.has(n); }

  highestUnlockedLevel() {
    let n = 1;
    while (n < this.campaignLength && this.completedLevels.has(n)) n++;
    return n;
  }

  // ---------------------------------------------------- endless & challenge
  endlessMission(mapId) {
    const region = REGION_DATA[mapId] || REGION_DATA.forest;
    return {
      kind: 'endless', id: 'endless_' + mapId, map: mapId, endless: true,
      name: MAPS[mapId].name + ' — Endless',
      difficulty: 1.1, bossEvery: 5,
      enemyPool: region.pool.concat(['giant']),
      bosses: ['dragon', 'golem', 'mammoth', 'demon', 'titan'],
      startGold: 350, lives: 25, hero: this.selectedHero, modifiers: {},
    };
  }

  challengeMission(id) {
    const ch = CHALLENGES[id];
    if (!ch) return null;
    const region = REGION_DATA[ch.map] || REGION_DATA.forest;
    return {
      kind: 'challenge', id: 'challenge_' + id, challengeId: id,
      name: ch.name, map: ch.map, waves: ch.waves, difficulty: ch.difficulty,
      bossEvery: ch.bossEvery || 5,
      enemyPool: region.pool, bosses: region.bosses,
      startGold: 320, lives: 20, hero: this.selectedHero,
      modifiers: ch.modifiers, _reward: ch.reward,
    };
  }

  // ---------------------------------------------------- rewards
  grantMissionRewards(config, won, wavesReached, score) {
    let crystals = 0, tokens = 0, firstClear = false;

    if (config.kind === 'endless') {
      const best = this.endlessBest[config.map] || 0;
      if (wavesReached > best) { this.endlessBest[config.map] = wavesReached; }
      crystals = Math.floor(wavesReached / 3) + 1;
      tokens = Math.floor(wavesReached / 10);
    } else if (config.kind === 'challenge') {
      if (won) {
        if (!this.completedChallenges.has(config.challengeId)) firstClear = true;
        this.completedChallenges.add(config.challengeId);
        crystals = (config._reward?.c) || 8;
        tokens = (config._reward?.t) || 1;
        if (!firstClear) { crystals = Math.round(crystals * 0.4); tokens = 0; }
      } else {
        crystals = wavesReached > 5 ? 1 : 0;
      }
    } else { // campaign
      if (won) {
        firstClear = !this.completedLevels.has(config.id);
        this.completedLevels.add(config.id);
        crystals = 3 + config.region + (firstClear ? 5 : 0);
        tokens = (firstClear ? 1 : 0) + (config.levelInRegion === 9 ? 2 : 0);
      } else {
        crystals = wavesReached > 4 ? 1 : 0;
      }
    }

    this.crystals += crystals;
    this.tokens += tokens;
    this.persist();
    return { crystals, tokens, firstClear, score, wavesReached };
  }
}
