// input.js — keyboard and mouse state: held keys, one-frame key presses,
// movement axis and pointer aim for passes and shots.
window.HL = window.HL || {};

HL.input = (function () {
  'use strict';

  var held = {};
  var pressed = {};
  var released = {};
  var canvas = null;

  var mouse = {
    x: 640, y: 378,        // in canvas (1280x720) coordinates
    down: false,
    downAt: 0,             // performance.now() of the current press
    justReleased: false,   // true for one frame after a left-button release
    releaseHoldMs: 0,
    rightJustPressed: false,
    movedAt: -10000
  };

  var PREVENT_DEFAULT = {
    Tab: true, Space: true,
    ArrowUp: true, ArrowDown: true, ArrowLeft: true, ArrowRight: true
  };

  function init(canvasEl) {
    canvas = canvasEl;

    window.addEventListener('keydown', function (e) {
      if (PREVENT_DEFAULT[e.code]) e.preventDefault();
      if (!e.repeat) {
        pressed[e.code] = true;
      }
      held[e.code] = true;
      HL.audio.init();
    });

    window.addEventListener('keyup', function (e) {
      held[e.code] = false;
      released[e.code] = true;
    });

    window.addEventListener('blur', function () {
      held = {};
    });

    canvas.addEventListener('mousemove', function (e) {
      var pos = toCanvasCoords(e);
      mouse.x = pos.x;
      mouse.y = pos.y;
      mouse.movedAt = performance.now();
    });

    canvas.addEventListener('mousedown', function (e) {
      HL.audio.init();
      var pos = toCanvasCoords(e);
      mouse.x = pos.x;
      mouse.y = pos.y;
      if (e.button === 0) {
        mouse.down = true;
        mouse.downAt = performance.now();
      } else if (e.button === 2) {
        mouse.rightJustPressed = true;
      }
    });

    window.addEventListener('mouseup', function (e) {
      if (e.button === 0 && mouse.down) {
        mouse.down = false;
        mouse.justReleased = true;
        mouse.releaseHoldMs = performance.now() - mouse.downAt;
      }
    });

    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    // Touch: drag aims, release shoots/passes like the mouse.
    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
      HL.audio.init();
      var t = e.changedTouches[0];
      var pos = toCanvasCoords(t);
      mouse.x = pos.x;
      mouse.y = pos.y;
      mouse.down = true;
      mouse.downAt = performance.now();
      mouse.movedAt = performance.now();
    }, { passive: false });

    canvas.addEventListener('touchmove', function (e) {
      e.preventDefault();
      var t = e.changedTouches[0];
      var pos = toCanvasCoords(t);
      mouse.x = pos.x;
      mouse.y = pos.y;
      mouse.movedAt = performance.now();
    }, { passive: false });

    canvas.addEventListener('touchend', function (e) {
      e.preventDefault();
      if (mouse.down) {
        mouse.down = false;
        mouse.justReleased = true;
        mouse.releaseHoldMs = performance.now() - mouse.downAt;
      }
    }, { passive: false });
  }

  function toCanvasCoords(e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (HL.config.VIEW_W / rect.width),
      y: (e.clientY - rect.top) * (HL.config.VIEW_H / rect.height)
    };
  }

  function isHeld(code) {
    return !!held[code];
  }

  // True once per physical press; the first caller consumes it.
  function wasPressed(code) {
    if (pressed[code]) {
      delete pressed[code];
      return true;
    }
    return false;
  }

  function wasReleased(code) {
    if (released[code]) {
      delete released[code];
      return true;
    }
    return false;
  }

  function anyOfPressed(codes) {
    for (var i = 0; i < codes.length; i++) {
      if (wasPressed(codes[i])) return true;
    }
    return false;
  }

  // Movement axis from WASD / arrow keys, normalised.
  function axis() {
    var x = 0;
    var y = 0;
    if (held.KeyA || held.ArrowLeft) x -= 1;
    if (held.KeyD || held.ArrowRight) x += 1;
    if (held.KeyW || held.ArrowUp) y -= 1;
    if (held.KeyS || held.ArrowDown) y += 1;
    if (x !== 0 && y !== 0) {
      var inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x: x, y: y };
  }

  function sprintHeld() {
    return !!(held.ShiftLeft || held.ShiftRight);
  }

  // Mouse position in world (pitch) coordinates.
  function mouseWorld() {
    return {
      x: mouse.x - HL.config.PITCH.centreX,
      y: mouse.y - HL.config.PITCH.centreY
    };
  }

  // Called at the end of every frame so edges never leak into the next one.
  function endFrame() {
    pressed = {};
    released = {};
    mouse.justReleased = false;
    mouse.rightJustPressed = false;
  }

  return {
    init: init,
    mouse: mouse,
    isHeld: isHeld,
    wasPressed: wasPressed,
    wasReleased: wasReleased,
    anyOfPressed: anyOfPressed,
    axis: axis,
    sprintHeld: sprintHeld,
    mouseWorld: mouseWorld,
    endFrame: endFrame
  };
})();
