// game.js — Core engine: scene, camera, input, game state, system orchestration
import * as THREE from 'three';

import { MapSystem } from './map_system.js';
import { EnemySystem } from './enemy_system.js';
import { TowerSystem, TOWER_TYPES } from './tower_system.js';
import { WaveSystem } from './wave_system.js';
import { HeroSystem, HERO_TYPES } from './hero_system.js';
import { AbilitySystem, ABILITIES } from './ability_system.js';
import { Progression } from './progression_system.js';
import { UI } from './ui.js';
import { AudioManager } from './audio.js';
import { SaveSystem } from './save_system.js';

export const STATE = {
  MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused',
  WON: 'won', LOST: 'lost',
};

export class Game {
  constructor(container) {
    this.container = container;
    this.state = STATE.MENU;
    this.speed = 1;
    this.elapsed = 0;

    // --- Mission state ---
    this.gold = 0;
    this.lives = 20;
    this.score = 0;
    this.missionConfig = null;
    this.modifiers = {};

    // --- Selection / interaction ---
    this.selectedTowerType = null;  // building a new tower
    this.selectedTower = null;      // an existing tower selected
    this.selectedAbility = null;    // ability awaiting target
    this.hoverCell = null;

    this._initRenderer();
    this._initScene();
    this._initCamera();
    this._initLights();
    this._initInput();

    // --- Persistence + meta ---
    this.save = new SaveSystem();
    this.progression = new Progression(this);
    this.progression.load();           // load persisted unlocks/resources before UI renders
    this.audio = new AudioManager(this);

    // --- Gameplay systems ---
    this.mapSystem = new MapSystem(this);
    this.enemies = new EnemySystem(this);
    this.towers = new TowerSystem(this);
    this.waves = new WaveSystem(this);
    this.hero = new HeroSystem(this);
    this.abilities = new AbilitySystem(this);

    // --- UI last (reads everything) ---
    this.ui = new UI(this);

    this.clock = new THREE.Clock();
    this._raf = this._raf.bind(this);
    window.addEventListener('resize', () => this._onResize());
    this._onResize();
  }

  // ---------------------------------------------------------------- renderer
  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87b9d4);
    this.scene.fog = new THREE.Fog(0x9fc4d8, 70, 160);
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
  }

  // ------------------------------------------------------------------ camera
  _initCamera() {
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    // Orbit-style strategic camera around a ground target
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.camDist = 46;
    this.camYaw = 0;            // rotation around Y
    this.camPitch = 0.62;       // angle above horizon (radians); smaller = more top-down
    this.camDistMin = 18;
    this.camDistMax = 78;
    this._applyCamera();
  }

  _applyCamera() {
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const horiz = this.camDist * cp;
    const x = this.camTarget.x + horiz * Math.sin(this.camYaw);
    const z = this.camTarget.z + horiz * Math.cos(this.camYaw);
    const y = this.camTarget.y + this.camDist * sp;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.camTarget);
  }

  _initLights() {
    const hemi = new THREE.HemisphereLight(0xeaf6ff, 0x5a6b3a, 0.85);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d6, 1.25);
    sun.position.set(28, 52, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = 60;
    sun.shadow.camera.left = -s; sun.shadow.camera.right = s;
    sun.shadow.camera.top = s; sun.shadow.camera.bottom = -s;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.sun = sun;
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.18));
  }

  // ------------------------------------------------------------------- input
  _initInput() {
    this.pointer = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.keys = {};
    this._dragging = false;
    this._dragButton = -1;
    this._lastPointer = { x: 0, y: 0 };
    this._pointerMoved = false;

    const dom = this.renderer.domElement;
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    dom.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    dom.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });

    window.addEventListener('keydown', (e) => this._onKey(e, true));
    window.addEventListener('keyup', (e) => this._onKey(e, false));

    // pinch zoom (touch)
    this._touches = new Map();
    this._pinchDist = 0;
  }

  _setNDC(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  _groundPoint() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, pt)) return pt;
    return null;
  }

  _onPointerDown(e) {
    this._setNDC(e);
    this._dragging = true;
    this._dragButton = e.button;
    this._pointerMoved = false;
    this._lastPointer = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch') this._touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.audio.resume();
  }

  _onPointerMove(e) {
    this._setNDC(e);
    if (e.pointerType === 'touch' && this._touches.has(e.pointerId)) {
      this._touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._touches.size === 2) { this._handlePinch(); return; }
    }
    if (this._dragging) {
      const dx = e.clientX - this._lastPointer.x;
      const dy = e.clientY - this._lastPointer.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) this._pointerMoved = true;
      // Right or middle button (or touch pan) drags the camera
      if (this._dragButton === 2 || this._dragButton === 1) {
        this._panCamera(dx, dy);
        this._lastPointer = { x: e.clientX, y: e.clientY };
      }
    }
    // hover highlight while building
    if (this.state === STATE.PLAYING && this.selectedTowerType) this._updateHover();
  }

  _onPointerUp(e) {
    if (e.pointerType === 'touch') this._touches.delete(e.pointerId);
    if (!this._dragging) return;
    const wasButton = this._dragButton;
    this._dragging = false;
    this._dragButton = -1;
    if (this._pointerMoved) return;          // it was a drag, not a click
    if (wasButton === 2) { this._cancelSelection(); return; }
    if (wasButton === 0) this._onClick();
  }

  _handlePinch() {
    const pts = [...this._touches.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (this._pinchDist > 0) {
      const delta = this._pinchDist - d;
      this.camDist = THREE.MathUtils.clamp(this.camDist + delta * 0.05, this.camDistMin, this.camDistMax);
      this._applyCamera();
    }
    this._pinchDist = d;
  }

  _onWheel(e) {
    e.preventDefault();
    this.camDist = THREE.MathUtils.clamp(this.camDist + Math.sign(e.deltaY) * 3.2, this.camDistMin, this.camDistMax);
    this._applyCamera();
  }

  _panCamera(dx, dy) {
    const k = this.camDist * 0.0016;
    // pan relative to camera yaw on the ground plane
    const forward = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    this.camTarget.addScaledVector(right, -dx * k);
    this.camTarget.addScaledVector(forward, dy * k);
    this._clampTarget();
    this._applyCamera();
  }

  _clampTarget() {
    if (!this.mapSystem || !this.mapSystem.bounds) return;
    const b = this.mapSystem.bounds;
    this.camTarget.x = THREE.MathUtils.clamp(this.camTarget.x, b.minX - 6, b.maxX + 6);
    this.camTarget.z = THREE.MathUtils.clamp(this.camTarget.z, b.minZ - 6, b.maxZ + 6);
  }

  _onKey(e, down) {
    this.keys[e.code] = down;
    if (!down) return;
    if (e.code === 'KeyQ') { this.camYaw -= 0.18; this._applyCamera(); }
    if (e.code === 'KeyE') { this.camYaw += 0.18; this._applyCamera(); }
    if (e.code === 'Escape') this._cancelSelection();
    if (e.code === 'Space' && this.state === STATE.PLAYING) { e.preventDefault(); this.waves.requestNextWave(); }
    if (e.code === 'KeyP') this.togglePause();
    // number keys 1-8 select tower types
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 8 && this.state === STATE.PLAYING) {
      const id = Object.keys(TOWER_TYPES)[n - 1];
      if (id) this.selectTowerType(id);
    }
  }

  _keyboardPan(dt) {
    let dx = 0, dz = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) dz -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) dz += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) dx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) dx += 1;
    if (dx || dz) {
      const sp = this.camDist * 0.9 * dt;
      const forward = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
      const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      this.camTarget.addScaledVector(right, dx * sp);
      this.camTarget.addScaledVector(forward, dz * sp);
      this._clampTarget();
      this._applyCamera();
    }
  }

  // ----------------------------------------------------------- click handling
  _onClick() {
    if (this.state !== STATE.PLAYING) return;
    const pt = this._groundPoint();
    if (!pt) return;

    // 1) Ability targeting takes priority
    if (this.selectedAbility) {
      this.abilities.cast(this.selectedAbility, pt);
      this.selectedAbility = null;
      this.ui.refreshAbilities();
      return;
    }

    // 2) Hero move command (right area not used; we use shift+click or hero-move mode)
    if (this.hero.moveMode) {
      this.hero.commandMove(pt);
      this.hero.moveMode = false;
      this.ui.toast('Hero moving…');
      return;
    }

    const cell = this.mapSystem.worldToCell(pt.x, pt.z);

    // 3) Building a new tower
    if (this.selectedTowerType) {
      const ok = this.towers.tryBuild(this.selectedTowerType, cell);
      if (ok && !this.keys['ShiftLeft'] && !this.keys['ShiftRight']) {
        this.selectedTowerType = null;
        this.ui.refreshDock();
        this.mapSystem.hideHover();
      }
      return;
    }

    // 4) Select an existing tower
    const tower = this.towers.towerAtCell(cell);
    if (tower) {
      this.selectTower(tower);
    } else {
      this.deselectTower();
    }
  }

  _updateHover() {
    const pt = this._groundPoint();
    if (!pt) { this.mapSystem.hideHover(); return; }
    const cell = this.mapSystem.worldToCell(pt.x, pt.z);
    this.hoverCell = cell;
    const def = TOWER_TYPES[this.selectedTowerType];
    const valid = this.towers.canBuildAt(cell) && this.gold >= this.towers.buildCost(this.selectedTowerType);
    this.mapSystem.showHover(cell, valid, def ? def.range : 0);
  }

  _cancelSelection() {
    this.selectedTowerType = null;
    this.selectedAbility = null;
    this.hero.moveMode = false;
    this.deselectTower();
    this.mapSystem.hideHover();
    this.ui.refreshDock();
    this.ui.refreshAbilities();
  }

  // ------------------------------------------------------------- selection API
  selectTowerType(id) {
    if (!this.towers.isUnlocked(id)) { this.ui.toast('Tower locked — research it in the Tech tree'); return; }
    this.deselectTower();
    this.selectedAbility = null;
    this.selectedTowerType = (this.selectedTowerType === id) ? null : id;
    this.ui.refreshDock();
    if (!this.selectedTowerType) this.mapSystem.hideHover();
  }

  selectTower(tower) {
    this.selectedTower = tower;
    this.selectedTowerType = null;
    this.towers.showRange(tower);
    this.ui.showTowerPanel(tower);
  }

  deselectTower() {
    if (this.selectedTower) this.towers.hideRange();
    this.selectedTower = null;
    this.ui.hideSidePanel();
  }

  selectAbility(id) {
    if (!this.abilities.isReady(id)) { this.ui.toast('Ability on cooldown'); return; }
    this.selectedTowerType = null;
    this.mapSystem.hideHover();
    // global abilities fire instantly; targeted ones enter aim mode
    if (this.abilities.isGlobal(id)) {
      this.abilities.cast(id, null);
      this.selectedAbility = null;
    } else {
      this.selectedAbility = (this.selectedAbility === id) ? null : id;
    }
    this.ui.refreshAbilities();
  }

  // -------------------------------------------------------------- mission flow
  startMission(config) {
    this.missionConfig = config;
    this.modifiers = config.modifiers || {};
    this.state = STATE.PLAYING;
    this.elapsed = 0;
    this.speed = 1;

    // reset resources
    this.gold = (config.startGold || 350) + (this.progression.bonusStartGold() || 0);
    this.lives = (config.lives || 20) + (this.progression.bonusLives() || 0);
    this.score = 0;

    if (this.modifiers.limitedGold) this.gold = Math.round(this.gold * 0.55);

    // build the world
    this.mapSystem.loadMap(config.map);
    this.enemies.reset();
    this.towers.reset();
    this.waves.setup(config);
    this.abilities.reset();
    this.hero.reset();
    if (config.hero) this.hero.deploy(config.hero);

    // frame camera over the map
    const c = this.mapSystem.center;
    this.camTarget.set(c.x, 0, c.z);
    this.camDist = this.mapSystem.recommendedDistance();
    this.camYaw = 0;
    this._applyCamera();

    this.ui.enterMission();
    this.audio.playMusic('battle');
    this.ui.banner(config.name || 'Defend!', 1400);
  }

  startWave() { this.waves.requestNextWave(); }

  addGold(n) { this.gold += n; }
  spendGold(n) { if (this.gold >= n) { this.gold -= n; return true; } return false; }

  addScore(n) { this.score += n; }

  loseLife(n = 1) {
    this.lives -= n;
    this.audio.sfx('lifeLost');
    this.ui.flashLives();
    if (this.lives <= 0) { this.lives = 0; this.endMission(false); }
  }

  endMission(won) {
    if (this.state === STATE.WON || this.state === STATE.LOST) return;
    this.state = won ? STATE.WON : STATE.LOST;
    const rewards = this.progression.grantMissionRewards(this.missionConfig, won, this.waves.current, this.score);
    this.audio.playMusic(won ? 'victory' : 'defeat');
    this.ui.showResult(won, rewards);
    this.deselectTower();
    this.mapSystem.hideHover();
  }

  togglePause() {
    if (this.state === STATE.PLAYING) { this.state = STATE.PAUSED; this.ui.showPause(); }
    else if (this.state === STATE.PAUSED) { this.state = STATE.PLAYING; this.ui.hideResult(); }
  }

  resume() { if (this.state === STATE.PAUSED) { this.state = STATE.PLAYING; this.ui.hideResult(); } }

  cycleSpeed() {
    const opts = [1, 2, 3];
    const i = opts.indexOf(this.speed);
    this.speed = opts[(i + 1) % opts.length];
    return this.speed;
  }

  quitToMenu() {
    this.state = STATE.MENU;
    this.mapSystem.clear();
    this.enemies.reset();
    this.towers.reset();
    this.hero.reset();
    this.abilities.reset();
    this.scene.background = new THREE.Color(0x87b9d4);
    this.ui.exitMission();
    this.audio.playMusic('menu');
  }

  restartMission() {
    if (this.missionConfig) this.startMission(this.missionConfig);
  }

  // ---------------------------------------------------------------- main loop
  start() {
    document.getElementById('loading')?.classList.add('hidden');
    const l = document.getElementById('loading'); if (l) l.style.display = 'none';
    // resume audio on the first user gesture anywhere (menu buttons included)
    const wake = () => { this.audio.resume(); };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    this.audio.playMusic('menu');
    this._raf();
  }

  _raf() {
    requestAnimationFrame(this._raf);
    let dt = Math.min(this.clock.getDelta(), 0.05);
    this._keyboardPan(dt);

    if (this.state === STATE.PLAYING) {
      const sdt = dt * this.speed;
      this.elapsed += sdt;
      this.waves.update(sdt);
      this.enemies.update(sdt);
      this.towers.update(sdt);
      this.hero.update(sdt);
      this.abilities.update(sdt);
      this.mapSystem.update(sdt);
    }
    this.ui.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
