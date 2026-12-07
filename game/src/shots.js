// shots.js — deterministic screenshot scenes (?shot=action|title|goal|fulltime).
// Each scene composes a real match state and freezes it, so the captured
// frame is the game's own rendering of a genuine game situation.
window.HL = window.HL || {};

HL.shots = (function () {
  'use strict';

  var CFG = HL.config;
  var R = HL.random;

  function findPlayer(state, team, number) {
    for (var i = 0; i < state.players.length; i++) {
      var p = state.players[i];
      if (p.team === team && p.number === number) return p;
    }
    return null;
  }

  // Place a player with a running pose: position, facing, stride phase.
  function place(state, team, number, x, y, facing, runPhase, playerState) {
    var p = findPlayer(state, team, number);
    if (!p) return null;
    p.x = x;
    p.y = y;
    p.facing = facing;
    p.faceTarget = null;
    p.runPhase = runPhase;
    p.state = playerState || 'play';
    p.stateT = 2;
    p.vx = Math.cos(facing) * 190;
    p.vy = Math.sin(facing) * 190;
    return p;
  }

  function setClock(state, minutes) {
    state.clock = state.options.matchLength * (minutes / 90);
  }

  // Cover scene: Lantern Rovers breaking through midfield at 2–1, both goals,
  // both teams, ball, scoreboard and clock all in frame.
  function sceneAction(state) {
    state.mode = 'play';
    state.score = [2, 1];
    setClock(state, 67.4);
    state.excitement = 0.55;
    state.hintT = 0;
    HL.world.setTicker(state, 'Lantern Rovers break through the middle!');

    // Home (teal) attacking right.
    place(state, 0, 1, -492, -14, 0.15, 1.2);                    // Marlow GK
    place(state, 0, 2, -318, -128, 0.3, 2.4);                    // Pike
    place(state, 0, 5, -302, 122, -0.15, 4.1);                   // Holloway
    place(state, 0, 8, -52, -178, 0.35, 0.7);                    // Brine
    var carrier = place(state, 0, 10, 118, -42, -0.28, 2.9);     // Calloway
    place(state, 0, 9, 308, -128, -0.1, 5.3);                    // Fenn sprinting
    place(state, 0, 11, 286, 96, 0.22, 1.8);                     // Sorrel

    // Away (crimson) scrambling back.
    place(state, 1, 1, 494, -20, Math.PI + 0.2, 0.4);            // Voss GK set
    place(state, 1, 3, 262, -196, 2.75, 3.6);                     // Kett
    place(state, 1, 4, 338, 34, 2.95, 1.1);                       // Drago
    place(state, 1, 6, 192, -102, 2.55, 4.8);                     // Mirek pressing
    place(state, 1, 8, 58, 152, 2.9, 2.2);                        // Osman
    place(state, 1, 9, -96, 58, 3.0, 5.9);                        // Rill tracking back
    place(state, 1, 10, 96, 218, 2.7, 0.9);                       // Tarn

    carrier.stamina = 64;
    state.controlledId = carrier.id;
    var ball = state.ball;
    ball.owner = carrier;
    ball.lastTouch = 0;
    ball.x = carrier.x + Math.cos(carrier.facing) * 17;
    ball.y = carrier.y + Math.sin(carrier.facing) * 17;
    ball.z = 0;
    ball.dead = false;
  }

  function sceneTitle(state) {
    state.mode = 'title';
    state.menu = { row: 2, lengthIdx: 1, diffIdx: 1 };
    HL.world.placeForKickoff(state, 0);
  }

  // The moment after the winner hits the net: bulging mesh, confetti,
  // scorer wheeling away, keeper beaten on the turf.
  function sceneGoal(state) {
    state.mode = 'goal';
    state.score = [3, 2];
    setClock(state, 78.2);
    state.excitement = 1;
    state.hintT = 0;
    state.netBulge = { side: 1, t: 0.78, y: 16 };
    HL.world.setBanner(state, 'GOAL!', 'Fenn scores for Lantern Rovers!', 2.9);
    state.banner.t = 0.55;
    HL.world.setTicker(state, 'Fenn scores for Lantern Rovers!  LAN 3–2 IRN');

    place(state, 0, 1, -492, 8, 0.1, 0.6);
    place(state, 0, 2, -260, -140, 0.2, 2.0, 'celebrate');
    place(state, 0, 5, -240, 130, -0.2, 3.4, 'celebrate');
    place(state, 0, 8, 40, -168, 0.3, 1.4, 'celebrate');
    place(state, 0, 10, 252, 118, -0.4, 4.4, 'celebrate');       // Calloway
    var scorer = place(state, 0, 9, 402, -52, 2.7, 0.2, 'celebrate'); // Fenn
    place(state, 0, 11, 330, 64, 2.9, 5.1, 'celebrate');         // Sorrel

    var gk = place(state, 1, 1, 468, 34, Math.PI, 0, 'down');    // Voss beaten
    gk.vx = 0; gk.vy = 0;
    place(state, 1, 3, 356, -150, 3.0, 1.9);
    place(state, 1, 4, 388, 96, 2.8, 3.1);
    place(state, 1, 6, 150, -84, 3.1, 2.6);
    place(state, 1, 8, 96, 142, 2.9, 4.9);
    place(state, 1, 9, -40, -40, 3.0, 0.8);
    place(state, 1, 10, 20, 196, 2.85, 5.6);

    state.controlledId = scorer.id;
    state.lastScorer = scorer;
    var ball = state.ball;
    ball.owner = null;
    ball.dead = true;
    ball.x = 550;
    ball.y = 16;
    ball.z = 6;
    ball.vx = 0;
    ball.vy = 0;

    HL.match.spawnConfetti(state, 0);
    // Scatter the confetti through the air for the frozen frame.
    state.confetti.forEach(function (c) {
      c.y = R.range(-CFG.PITCH.halfH - 90, 60);
      c.life = R.range(1.6, 3.4);
    });
  }

  function sceneFullTime(state) {
    state.mode = 'fulltime';
    state.score = [3, 2];
    setClock(state, 90);
    state.excitement = 0.8;
    state.hintT = 0;
    state.stats = {
      shots: [11, 8],
      onTarget: [6, 4],
      possession: [69.6, 50.4],
      corners: [5, 3],
      saves: [3, 4]
    };
    HL.world.setBanner(state, 'FULL TIME',
      'Lantern Rovers win the harbour derby!', 999);
    HL.world.setTicker(state, 'Lantern Rovers win the harbour derby!');

    HL.world.placeForKickoff(state, 0);
    state.players.forEach(function (p, i) {
      p.x += R.range(-46, 46);
      p.y += R.range(-38, 38);
      p.facing = R.range(0, Math.PI * 2);
      p.runPhase = i * 1.37;
      if (p.team === 0 && p.role !== 'GK') {
        p.state = 'celebrate';
        p.stateT = 3;
      }
    });
    state.ball.owner = null;
    state.ball.x = 30;
    state.ball.y = 44;
    HL.match.spawnConfetti(state, 0);
    state.confetti.forEach(function (c) {
      c.y = R.range(-CFG.PITCH.halfH - 80, 20);
      c.life = R.range(1.4, 3.2);
    });
  }

  var SCENES = {
    action: sceneAction,
    title: sceneTitle,
    goal: sceneGoal,
    fulltime: sceneFullTime
  };

  // Returns true when a shot scene was applied (state left frozen).
  function applyFromUrl(state) {
    var params = new URLSearchParams(window.location.search);
    var name = params.get('shot');
    if (!name || !SCENES[name]) return false;
    var seed = parseInt(params.get('seed') || '7', 10);
    R.reseed(seed * 1000003 + 17);
    state.options.matchLength = 120;
    state.options.difficulty = 'pro';
    state.time = 12.34; // fixed animation phase: identical frame every load
    SCENES[name](state);
    state.shotScene = name;
    state.frozen = true;
    return true;
  }

  return {
    applyFromUrl: applyFromUrl,
    sceneNames: Object.keys(SCENES)
  };
})();
