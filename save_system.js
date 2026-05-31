// save_system.js — localStorage persistence wrapper
const KEY = 'kingdomSiege.save.v1';

export class SaveSystem {
  constructor() {
    this.available = this._test();
  }

  _test() {
    try {
      const k = '__ks_test__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  load() {
    if (!this.available) return null;
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('Save load failed:', e);
      return null;
    }
  }

  save(data) {
    if (!this.available) return false;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      console.warn('Save write failed:', e);
      return false;
    }
  }

  reset() {
    if (!this.available) return;
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }
}
