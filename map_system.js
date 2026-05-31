// map_system.js — themed maps, path waypoints, buildable grid, decorations
import * as THREE from 'three';

export const TILE = 2.2;
const CELL = { GRASS: 0, PATH: 1, DECO: 2, WATER: 3, SPAWN: 4, CORE: 5 };

// ---- Map definitions ---------------------------------------------------------
// lanes: arrays of {c,r} grid waypoints. Enemies follow these in world space.
export const MAPS = {
  forest: {
    name: 'Forest Frontier', region: 'The Greenwald', cols: 26, rows: 16,
    theme: {
      sky: 0x9fd0e8, fog: 0xbfe0ea, grass: 0x6aa84f, grass2: 0x5b923f,
      path: 0xb08a52, water: 0x4f9fd6, foliage: 0x3e7d33, foliage2: 0x4f9a42,
      trunk: 0x6b4a2b, rock: 0x8a8d86, accent: 0x2f6b27,
    },
    deco: { trees: 0.22, rocks: 0.05 },
    water: [{ c: 2, r: 13, w: 7, h: 2 }, { c: 16, r: 0, w: 2, h: 4 }],
    lanes: [[{ c: 0, r: 8 }, { c: 6, r: 8 }, { c: 6, r: 3 }, { c: 13, r: 3 }, { c: 13, r: 12 }, { c: 20, r: 12 }, { c: 20, r: 7 }, { c: 25, r: 7 }]],
  },
  desert: {
    name: 'Desert Pass', region: 'The Sunscar', cols: 28, rows: 17,
    theme: {
      sky: 0xf0d9a0, fog: 0xe9d3a0, grass: 0xd9b870, grass2: 0xcaa75e,
      path: 0xb5965a, water: 0x46b1a8, foliage: 0x4f7a3a, foliage2: 0x5f8a44,
      trunk: 0x7a5a30, rock: 0xb89b6a, accent: 0x9c7a3c,
    },
    deco: { trees: 0.04, rocks: 0.18 },
    water: [{ c: 12, r: 13, w: 4, h: 3 }],
    // two lanes that merge toward the core
    lanes: [
      [{ c: 0, r: 3 }, { c: 8, r: 3 }, { c: 8, r: 8 }, { c: 18, r: 8 }, { c: 18, r: 12 }, { c: 27, r: 12 }],
      [{ c: 0, r: 13 }, { c: 5, r: 13 }, { c: 5, r: 8 }, { c: 18, r: 8 }, { c: 18, r: 12 }, { c: 27, r: 12 }],
    ],
  },
  mountain: {
    name: 'Mountain Route', region: 'The Stoneveil', cols: 26, rows: 18,
    theme: {
      sky: 0xc6d8e6, fog: 0xc6d6e0, grass: 0x7fae6b, grass2: 0x6e9c5b,
      path: 0x9a8c70, water: 0x4a7fb0, foliage: 0x35663a, foliage2: 0x437a44,
      trunk: 0x5d4326, rock: 0x9aa0a6, accent: 0x6b7378,
    },
    deco: { trees: 0.1, rocks: 0.22 },
    water: [{ c: 10, r: 7, w: 6, h: 2 }],
    // split path: two routes from one spawn area to the core
    lanes: [
      [{ c: 0, r: 9 }, { c: 5, r: 9 }, { c: 5, r: 3 }, { c: 13, r: 3 }, { c: 13, r: 8 }, { c: 21, r: 8 }, { c: 21, r: 13 }, { c: 25, r: 13 }],
      [{ c: 0, r: 9 }, { c: 5, r: 9 }, { c: 5, r: 14 }, { c: 13, r: 14 }, { c: 13, r: 8 }, { c: 21, r: 8 }, { c: 21, r: 13 }, { c: 25, r: 13 }],
    ],
  },
  swamp: {
    name: 'Swamp Marsh', region: 'The Mirewood', cols: 27, rows: 17,
    theme: {
      sky: 0x9ab0a0, fog: 0x8fa292, grass: 0x5c6e44, grass2: 0x4e5e3a,
      path: 0x6e5a3c, water: 0x5b7a3f, foliage: 0x3a4a2a, foliage2: 0x47572f,
      trunk: 0x4a3a26, rock: 0x6f6f5e, accent: 0x6b8a3a,
    },
    deco: { trees: 0.18, rocks: 0.08 },
    water: [{ c: 3, r: 2, w: 4, h: 3 }, { c: 18, r: 11, w: 5, h: 4 }, { c: 11, r: 6, w: 3, h: 2 }],
    lanes: [
      [{ c: 0, r: 5 }, { c: 7, r: 5 }, { c: 7, r: 10 }, { c: 14, r: 10 }, { c: 14, r: 4 }, { c: 22, r: 4 }, { c: 22, r: 9 }, { c: 26, r: 9 }],
      [{ c: 0, r: 12 }, { c: 10, r: 12 }, { c: 10, r: 14 }, { c: 22, r: 14 }, { c: 22, r: 9 }, { c: 26, r: 9 }],
    ],
  },
  capital: {
    name: 'Kingdom Capital', region: 'The Crown', cols: 30, rows: 19,
    theme: {
      sky: 0xb8c6d6, fog: 0xc2cdd8, grass: 0x7a9c5a, grass2: 0x6b8c4e,
      path: 0xa9a29a, water: 0x4a7fb0, foliage: 0x3a6b35, foliage2: 0x4a7d40,
      trunk: 0x5d4326, rock: 0x9ea3a8, accent: 0x8a8f95,
    },
    deco: { trees: 0.07, rocks: 0.07 },
    water: [],
    // three lanes converging on the castle core
    lanes: [
      [{ c: 0, r: 3 }, { c: 10, r: 3 }, { c: 10, r: 9 }, { c: 22, r: 9 }, { c: 29, r: 9 }],
      [{ c: 0, r: 9 }, { c: 8, r: 9 }, { c: 14, r: 9 }, { c: 22, r: 9 }, { c: 29, r: 9 }],
      [{ c: 0, r: 15 }, { c: 10, r: 15 }, { c: 10, r: 9 }, { c: 22, r: 9 }, { c: 29, r: 9 }],
    ],
  },
};

export const MAP_ORDER = ['forest', 'desert', 'mountain', 'swamp', 'capital'];

export class MapSystem {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.worldGroup.add(this.root);
    this.cols = 0; this.rows = 0;
    this.grid = null;
    this.lanes = [];
    this.coreWorld = new THREE.Vector3();
    this.bounds = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
    this.center = { x: 0, z: 0 };
    this._t = 0;
    this._water = [];
    this._buildHover();
  }

  // ---- coordinate helpers ----
  cellToWorld(c, r) {
    return new THREE.Vector3(
      (c - (this.cols - 1) / 2) * TILE, 0,
      (r - (this.rows - 1) / 2) * TILE
    );
  }
  worldToCell(x, z) {
    return {
      c: THREE.MathUtils.clamp(Math.round(x / TILE + (this.cols - 1) / 2), 0, this.cols - 1),
      r: THREE.MathUtils.clamp(Math.round(z / TILE + (this.rows - 1) / 2), 0, this.rows - 1),
    };
  }
  cellType(c, r) {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return CELL.WATER;
    return this.grid[r * this.cols + c];
  }
  isBuildable(c, r) {
    return this.cellType(c, r) === CELL.GRASS;
  }
  recommendedDistance() {
    const maxDim = Math.max(this.cols * TILE, this.rows * TILE);
    return THREE.MathUtils.clamp(maxDim * 0.92, 22, 74);
  }

  // ---- map building ----
  loadMap(id) {
    this.clear();
    const def = MAPS[id] || MAPS.forest;
    this.def = def;
    this.id = id;
    this.cols = def.cols; this.rows = def.rows;
    const theme = def.theme;
    this.theme = theme;
    this.game.scene.background = new THREE.Color(theme.sky);
    this.game.scene.fog.color = new THREE.Color(theme.fog);

    const n = this.cols * this.rows;
    this.grid = new Uint8Array(n);

    // world-space lane polylines
    this.lanes = def.lanes.map(lane => lane.map(p => this.cellToWorld(p.c, p.r)));
    this.coreWorld = this.lanes[0][this.lanes[0].length - 1].clone();
    this.spawnsWorld = this.lanes.map(l => l[0].clone());

    // rasterize paths: a cell is path if its center is near any lane segment
    const pathW = TILE * 0.72;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const p = this.cellToWorld(c, r);
        let d = Infinity;
        for (const lane of this.lanes) {
          for (let i = 0; i < lane.length - 1; i++) {
            d = Math.min(d, distToSeg(p, lane[i], lane[i + 1]));
          }
        }
        if (d < pathW) this.grid[r * this.cols + c] = CELL.PATH;
      }
    }

    // water patches
    for (const w of (def.water || [])) {
      for (let r = w.r; r < w.r + w.h; r++)
        for (let c = w.c; c < w.c + w.w; c++)
          if (c >= 0 && r >= 0 && c < this.cols && r < this.rows && this.grid[r * this.cols + c] !== CELL.PATH)
            this.grid[r * this.cols + c] = CELL.WATER;
    }

    // decorations on grass: heavy on border, sparse inland (keeps lanes buildable)
    const rng = mulberry32(hashStr(id));
    const treeChance = def.deco.trees, rockChance = def.deco.rocks;
    const treePos = [], rockPos = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        if (this.grid[idx] !== CELL.GRASS) continue;
        const border = (c === 0 || r === 0 || c === this.cols - 1 || r === this.rows - 1);
        const pd = this._pathDist(c, r);
        let put = false, isTree = false;
        if (border) { put = rng() < 0.7; isTree = rng() < 0.7; }
        else if (pd >= 2) {
          if (rng() < treeChance) { put = true; isTree = true; }
          else if (rng() < rockChance) { put = true; isTree = false; }
        }
        if (put) {
          this.grid[idx] = CELL.DECO;
          const w = this.cellToWorld(c, r);
          w.x += (rng() - 0.5) * TILE * 0.4; w.z += (rng() - 0.5) * TILE * 0.4;
          (isTree ? treePos : rockPos).push({ pos: w, s: 0.7 + rng() * 0.7, rot: rng() * Math.PI * 2 });
        }
      }
    }
    // mark spawn & core cells
    for (const lane of def.lanes) {
      const s = lane[0]; this.grid[s.r * this.cols + s.c] = CELL.SPAWN;
    }
    const coreCell = def.lanes[0][def.lanes[0].length - 1];
    this.grid[coreCell.r * this.cols + coreCell.c] = CELL.CORE;
    this.coreCell = coreCell;

    // ---- meshes ----
    this._buildGround(theme);
    this._buildPath(theme);
    this._buildWater(theme);
    this._buildDecorations(theme, treePos, rockPos);
    this._buildCore(theme);
    this._buildSpawns(theme);

    // bounds & center
    const half = { x: (this.cols * TILE) / 2, z: (this.rows * TILE) / 2 };
    this.bounds = { minX: -half.x, maxX: half.x, minZ: -half.z, maxZ: half.z };
    this.center = { x: 0, z: 0 };
  }

  _pathDist(c, r) {
    // crude nearest-path distance in cells (search small neighborhood)
    let best = 99;
    for (let dr = -2; dr <= 2; dr++)
      for (let dc = -2; dc <= 2; dc++) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
        if (this.cellType(nc, nr) === CELL.PATH) best = Math.min(best, Math.abs(dr) + Math.abs(dc));
      }
    return best;
  }

  _buildGround(theme) {
    const w = this.cols * TILE, h = this.rows * TILE;
    const geo = new THREE.PlaneGeometry(w + TILE * 2, h + TILE * 2, this.cols, this.rows);
    geo.rotateX(-Math.PI / 2);
    // subtle per-vertex color variation for a handcrafted look
    const colors = [];
    const c1 = new THREE.Color(theme.grass), c2 = new THREE.Color(theme.grass2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = (Math.sin(pos.getX(i) * 0.7) + Math.cos(pos.getZ(i) * 0.6)) * 0.25 + 0.5;
      const col = c1.clone().lerp(c2, THREE.MathUtils.clamp(t, 0, 1));
      colors.push(col.r, col.g, col.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  _buildPath(theme) {
    const cells = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const t = this.cellType(c, r);
        if (t === CELL.PATH || t === CELL.SPAWN || t === CELL.CORE) cells.push({ c, r });
      }
    const geo = new THREE.BoxGeometry(TILE, 0.18, TILE);
    const mat = new THREE.MeshStandardMaterial({ color: theme.path, roughness: 1 });
    const inst = new THREE.InstancedMesh(geo, mat, cells.length);
    inst.receiveShadow = true;
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    cells.forEach((cell, i) => {
      const w = this.cellToWorld(cell.c, cell.r);
      m.makeTranslation(w.x, 0.07, w.z);
      inst.setMatrixAt(i, m);
      col.set(theme.path).offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
      inst.setColorAt(i, col);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.root.add(inst);
  }

  _buildWater(theme) {
    const cells = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++)
        if (this.cellType(c, r) === CELL.WATER) cells.push({ c, r });
    if (!cells.length) return;
    const geo = new THREE.BoxGeometry(TILE, 0.12, TILE);
    const mat = new THREE.MeshStandardMaterial({
      color: theme.water, transparent: true, opacity: 0.82,
      roughness: 0.25, metalness: 0.1,
    });
    const inst = new THREE.InstancedMesh(geo, mat, cells.length);
    const m = new THREE.Matrix4();
    cells.forEach((cell, i) => {
      const w = this.cellToWorld(cell.c, cell.r);
      m.makeTranslation(w.x, -0.02, w.z);
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.root.add(inst);
    this._waterMesh = inst;
    this._waterBase = cells.map(c => this.cellToWorld(c.c, c.r));
  }

  _buildDecorations(theme, treePos, rockPos) {
    // Trees = foliage cone + trunk cylinder (two instanced meshes)
    if (treePos.length) {
      const folGeo = new THREE.ConeGeometry(0.9, 1.9, 7);
      const folMat = new THREE.MeshStandardMaterial({ color: theme.foliage, roughness: 0.9, flatShading: true });
      const fol = new THREE.InstancedMesh(folGeo, folMat, treePos.length);
      const trGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.9, 6);
      const trMat = new THREE.MeshStandardMaterial({ color: theme.trunk, roughness: 1, flatShading: true });
      const tr = new THREE.InstancedMesh(trGeo, trMat, treePos.length);
      fol.castShadow = true; tr.castShadow = true;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
      const col = new THREE.Color();
      treePos.forEach((t, i) => {
        const sc = t.s;
        p.set(t.pos.x, 0.45 * sc, t.pos.z);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot);
        s.set(1, 1, 1).multiplyScalar(0.0001); // trunk first uses different matrix below
        // trunk
        m.compose(new THREE.Vector3(t.pos.x, 0.45 * sc, t.pos.z), q, new THREE.Vector3(sc, sc, sc));
        tr.setMatrixAt(i, m);
        // foliage on top of trunk
        m.compose(new THREE.Vector3(t.pos.x, (0.9 + 0.85) * sc, t.pos.z), q, new THREE.Vector3(sc, sc, sc));
        fol.setMatrixAt(i, m);
        col.set(Math.random() < 0.5 ? theme.foliage : theme.foliage2).offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
        fol.setColorAt(i, col);
      });
      fol.instanceMatrix.needsUpdate = true; tr.instanceMatrix.needsUpdate = true;
      if (fol.instanceColor) fol.instanceColor.needsUpdate = true;
      this.root.add(fol); this.root.add(tr);
    }
    if (rockPos.length) {
      const geo = new THREE.DodecahedronGeometry(0.6, 0);
      const mat = new THREE.MeshStandardMaterial({ color: theme.rock, roughness: 1, flatShading: true });
      const inst = new THREE.InstancedMesh(geo, mat, rockPos.length);
      inst.castShadow = true; inst.receiveShadow = true;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      rockPos.forEach((t, i) => {
        q.setFromEuler(new THREE.Euler(t.rot * 0.3, t.rot, t.rot * 0.2));
        m.compose(new THREE.Vector3(t.pos.x, 0.28 * t.s, t.pos.z), q, new THREE.Vector3(t.s, t.s * 0.8, t.s));
        inst.setMatrixAt(i, m);
      });
      inst.instanceMatrix.needsUpdate = true;
      this.root.add(inst);
    }
  }

  _buildCore(theme) {
    const g = new THREE.Group();
    const w = this.coreWorld;
    g.position.set(w.x, 0, w.z);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xcdd2d6, roughness: 0.8, flatShading: true });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.9, flatShading: true });
    const keep = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 2.4, 8), baseMat);
    keep.position.y = 1.2; keep.castShadow = true; g.add(keep);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.3, 8), new THREE.MeshStandardMaterial({ color: 0x4a7fb0, roughness: 0.7, flatShading: true }));
    roof.position.y = 3.05; roof.castShadow = true; g.add(roof);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.8, 6), trimMat);
      tw.position.set(Math.cos(a) * 1.5, 0.9, Math.sin(a) * 1.5); tw.castShadow = true; g.add(tw);
    }
    // banner / crystal heart that pulses
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshStandardMaterial({ color: 0x8fd3ff, emissive: 0x2a7fb0, emissiveIntensity: 0.8, roughness: 0.3 }));
    heart.position.y = 3.9; g.add(heart);
    this._coreHeart = heart;
    this.root.add(g);
  }

  _buildSpawns(theme) {
    this._spawnMarkers = [];
    for (const s of this.spawnsWorld) {
      const g = new THREE.Group();
      g.position.copy(s);
      const archMat = new THREE.MeshStandardMaterial({ color: 0x5a3a6a, roughness: 0.8, flatShading: true });
      for (const sx of [-0.7, 0.7]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.8, 6), archMat);
        post.position.set(sx, 0.9, 0); post.castShadow = true; g.add(post);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.4), archMat);
      top.position.y = 1.8; g.add(top);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.6),
        new THREE.MeshBasicMaterial({ color: 0xc05a9a, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
      glow.position.set(0, 0.9, 0); g.add(glow);
      this._spawnMarkers.push(glow);
      this.root.add(g);
    }
  }

  // ---- hover / build preview ----
  _buildHover() {
    this.hoverGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16;
    this.rangeRing = ring;
    const tile = new THREE.Mesh(
      new THREE.PlaneGeometry(TILE * 0.92, TILE * 0.92),
      new THREE.MeshBasicMaterial({ color: 0x6aff6a, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })
    );
    tile.rotation.x = -Math.PI / 2; tile.position.y = 0.18;
    this.hoverTile = tile;
    this.hoverGroup.add(ring); this.hoverGroup.add(tile);
    this.hoverGroup.visible = false;
    this.game.scene.add(this.hoverGroup);
  }

  showHover(cell, valid, range) {
    const w = this.cellToWorld(cell.c, cell.r);
    this.hoverGroup.visible = true;
    this.hoverTile.position.set(w.x, 0.18, w.z);
    this.hoverTile.material.color.set(valid ? 0x6aff6a : 0xff5a5a);
    if (range > 0) {
      this.rangeRing.visible = true;
      this.rangeRing.geometry.dispose();
      this.rangeRing.geometry = new THREE.RingGeometry(range - 0.15, range, 56);
      this.rangeRing.position.set(w.x, 0.16, w.z);
      this.rangeRing.material.color.set(valid ? 0xffffff : 0xff8a8a);
    } else this.rangeRing.visible = false;
  }
  hideHover() { this.hoverGroup.visible = false; }

  update(dt) {
    this._t += dt;
    if (this._coreHeart) {
      this._coreHeart.rotation.y += dt * 0.8;
      const s = 1 + Math.sin(this._t * 2.5) * 0.12;
      this._coreHeart.scale.setScalar(s);
    }
    if (this._spawnMarkers) for (const m of this._spawnMarkers) m.material.opacity = 0.3 + Math.sin(this._t * 3) * 0.15;
    if (this._waterMesh && this._waterBase) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < this._waterBase.length; i++) {
        const b = this._waterBase[i];
        m.makeTranslation(b.x, -0.02 + Math.sin(this._t * 1.5 + b.x * 0.5) * 0.03, b.z);
        this._waterMesh.setMatrixAt(i, m);
      }
      this._waterMesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear() {
    disposeGroup(this.root);
    this._coreHeart = null; this._spawnMarkers = null; this._waterMesh = null; this._waterBase = null;
  }
}

// ---- math helpers ----
function distToSeg(p, a, b) {
  const ax = a.x, az = a.z, bx = b.x, bz = b.z;
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1e-6;
  let t = ((p.x - ax) * dx + (p.z - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cz = az + t * dz;
  return Math.hypot(p.x - cx, p.z - cz);
}
function disposeGroup(group) {
  for (let i = group.children.length - 1; i >= 0; i--) {
    const c = group.children[i];
    if (c.geometry) c.geometry.dispose();
    if (c.material) {
      if (Array.isArray(c.material)) c.material.forEach(m => m.dispose());
      else c.material.dispose();
    }
    if (c.children && c.children.length) disposeGroup(c);
    group.remove(c);
  }
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
