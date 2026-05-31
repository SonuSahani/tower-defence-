// main.js — entry point: boot the game
import { Game } from './game.js';

function boot() {
  const container = document.getElementById('app');
  try {
    const game = new Game(container);
    window.__KS = game; // expose for debugging
    game.start();
  } catch (err) {
    console.error('Failed to start Kingdom Siege:', err);
    const loading = document.getElementById('loading');
    if (loading) {
      loading.innerHTML = '<div class="hint" style="max-width:540px">' +
        '<h2 style="color:#f2c14e">Could not start the game</h2>' +
        '<p>' + (err && err.message ? escapeHtml(err.message) : 'Unknown error') + '</p>' +
        '<p>This game needs WebGL and an internet connection to load Three.js. ' +
        'Try a modern browser (Chrome, Firefox, Edge, Safari) with hardware acceleration enabled.</p></div>';
    }
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
