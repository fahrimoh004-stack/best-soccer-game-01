// main.js — boots the game: canvas sizing (16:9 letterbox), the fixed-clamp
// animation loop, and wiring input, match flow, rendering and HUD together.
window.HL = window.HL || {};

(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  canvas.width = HL.config.VIEW_W;
  canvas.height = HL.config.VIEW_H;

  function fitCanvas() {
    var scale = Math.min(
      window.innerWidth / HL.config.VIEW_W,
      window.innerHeight / HL.config.VIEW_H
    );
    canvas.style.width = Math.floor(HL.config.VIEW_W * scale) + 'px';
    canvas.style.height = Math.floor(HL.config.VIEW_H * scale) + 'px';
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  HL.input.init(canvas);

  var state = HL.world.createMatch({ matchLength: 120, difficulty: 'pro' });
  HL.shots.applyFromUrl(state);
  HL.game = { state: state, canvas: canvas };

  var lastTime = performance.now();
  function frame(now) {
    var dt = Math.min((now - lastTime) / 1000, 1 / 30);
    lastTime = now;
    if (dt > 0) HL.match.update(state, dt);
    HL.render.draw(ctx, state);
    HL.hud.draw(ctx, state);
    HL.input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
