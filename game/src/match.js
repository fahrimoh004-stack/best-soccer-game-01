// match.js — the referee and the human's hands: match flow (title, countdown,
// play, goal, restart, full time), clock and score, and translating keyboard
// and mouse into movement, passes, charged shots, tackles and switches.
window.HL = window.HL || {};

HL.match = (function () {
  'use strict';

  var CFG = HL.config;
  var R = HL.random;
  var PITCH = CFG.PITCH;
  var input = HL.input;

  // ------------------------------------------------------------ match setup

  function startMatch(state) {
    state.options.matchLength = CFG.MATCH_LENGTHS[state.menu.lengthIdx].seconds;
    state.options.difficulty = CFG.DIFFICULTY_KEYS[state.menu.diffIdx];
    state.score = [0, 0];
    state.clock = 0;
    state.stats = {
      shots: [0, 0], onTarget: [0, 0], possession: [0, 0],
      corners: [0, 0], saves: [0, 0]
    };
    state.confetti.length = 0;
    state.excitement = 0.35;
    state.hintT = 24;
    state.fullTimeGrace = 0;
    state.paused = false;
    state.charge = null;
    state.players.forEach(function (p) {
      p.stamina = 100;
      p.exhausted = false;
    });
    HL.world.placeForKickoff(state, 0);
    var taker = state.ball.owner;
    state.controlledId = taker ? taker.id : -1;
    state.mode = 'countdown';
    state.countdownT = 1.5;
    HL.world.setBanner(state, 'KICK OFF',
      CFG.TEAMS[0].name + ' v ' + CFG.TEAMS[1].name, 1.5);
    HL.world.setTicker(state, 'Under the harbour lights — ' +
      CFG.TEAMS[0].name + ' get us under way!');
    HL.audio.init();
  }

  function toTitle(state) {
    state.mode = 'title';
    state.paused = false;
    state.charge = null;
    state.score = [0, 0];
    state.clock = 0;
    HL.world.placeForKickoff(state, 0);
    state.controlledId = state.ball.owner ? state.ball.owner.id : -1;
  }

  // ------------------------------------------------------------------ input

  function aimAngle(state, player) {
    var axis = input.axis();
    if (axis.x !== 0 || axis.y !== 0) return Math.atan2(axis.y, axis.x);
    return player.facing;
  }

  function humanMovement(state, player, dt) {
    var axis = input.axis();
    var moving = axis.x !== 0 || axis.y !== 0;
    var hasBall = state.ball.owner === player;

    // Pressing dash: a burst toward the carrier that ends in a tackle.
    if (player.dashT > 0) {
      player.dashT -= dt;
      var ball = state.ball;
      var d = R.dist(player.x, player.y, ball.x, ball.y);
      var a = Math.atan2(ball.y - player.y, ball.x - player.x);
      player.desiredVx = Math.cos(a) * CFG.PLAYER.sprintSpeed;
      player.desiredVy = Math.sin(a) * CFG.PLAYER.sprintSpeed;
      player.faceTarget = a;
      if (ball.owner && ball.owner.team !== player.team &&
          d < CFG.PLAYER.tackleRange + 2) {
        HL.physics.attemptTackle(state, player, false);
        player.dashT = 0;
      }
      return;
    }

    var wantSprint = input.sprintHeld() && moving && !state.charge;
    if (player.exhausted && player.stamina > 26) player.exhausted = false;
    var sprinting = wantSprint && !player.exhausted && player.stamina > 0;
    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - CFG.PLAYER.staminaDrain * dt);
      if (player.stamina <= 0) player.exhausted = true;
    } else {
      var regen = moving ? CFG.PLAYER.staminaRegen * 0.55 : CFG.PLAYER.staminaRegen;
      player.stamina = Math.min(100, player.stamina + regen * dt);
    }

    var speed = sprinting ? CFG.PLAYER.sprintSpeed : CFG.PLAYER.walkSpeed;
    if (hasBall) {
      speed *= sprinting ? CFG.PLAYER.sprintDribbleFactor : CFG.PLAYER.dribbleSpeedFactor;
    }
    if (state.charge) speed *= 0.45; // planting the standing foot

    player.desiredVx = axis.x * speed;
    player.desiredVy = axis.y * speed;
    if (!moving) {
      // Standing still: face the pointer if it has moved recently, so mouse
      // players can line up a pass; otherwise watch the ball.
      if (performance.now() - input.mouse.movedAt < 2600) {
        var mw = input.mouseWorld();
        player.faceTarget = Math.atan2(mw.y - player.y, mw.x - player.x);
      } else {
        player.faceTarget = Math.atan2(state.ball.y - player.y, state.ball.x - player.x);
      }
    } else {
      player.faceTarget = null;
    }
  }

  function humanActions(state, player, dt) {
    var ball = state.ball;
    var hasBall = ball.owner === player;
    var mouse = input.mouse;

    // Switch player (defending or loose ball).
    state.switchCooldown = Math.max(0, state.switchCooldown - dt);
    if (!hasBall && state.switchCooldown <= 0 &&
        input.anyOfPressed(['KeyQ', 'Tab'])) {
      switchPlayer(state);
      player = HL.world.controlledPlayer(state);
      hasBall = ball.owner === player;
    }

    if (hasBall) {
      // Pass (J / Z) to the best teammate along the aim.
      if (input.anyOfPressed(['KeyJ', 'KeyZ'])) {
        var receiver = HL.physics.bestPassTarget(state, player, aimAngle(state, player), false);
        if (receiver) {
          HL.physics.passToPlayer(state, player, receiver, false);
        } else {
          var a = aimAngle(state, player);
          HL.physics.passToPoint(state, player,
            player.x + Math.cos(a) * 190, player.y + Math.sin(a) * 190, 1, -1);
        }
        return;
      }
      // Through-ball (K / X) into the runner's path.
      if (input.anyOfPressed(['KeyK', 'KeyX'])) {
        var runner = HL.physics.bestPassTarget(state, player, aimAngle(state, player), true);
        if (runner) {
          HL.physics.passToPlayer(state, player, runner, true);
          HL.world.setTicker(state, 'Threaded through for ' + runner.name + '!');
        } else {
          var ta = aimAngle(state, player);
          HL.physics.passToPoint(state, player,
            player.x + Math.cos(ta) * 260, player.y + Math.sin(ta) * 260, 1.18, -1);
        }
        return;
      }
      // Charged shot (hold L / Space, release to strike).
      if (input.isHeld('KeyL') || input.isHeld('Space')) {
        if (!state.charge) state.charge = { t: 0, viaMouse: false };
        if (!state.charge.viaMouse) state.charge.t += dt;
      }
      if (state.charge && !state.charge.viaMouse &&
          (input.wasReleased('KeyL') || input.wasReleased('Space'))) {
        var charge = R.clamp(state.charge.t / 0.75, 0.12, 1);
        state.charge = null;
        HL.physics.shootBall(state, player, aimAngle(state, player), charge);
        HL.world.setTicker(state, player.name + ' strikes it!');
        return;
      }
      // Mouse: quick click passes toward the pointer; hold charges a shot
      // toward the pointer; right-click slides a through-ball to the point.
      if (mouse.down && performance.now() - mouse.downAt > 180 && !state.charge) {
        state.charge = { t: (performance.now() - mouse.downAt) / 1000, viaMouse: true };
      }
      if (state.charge && state.charge.viaMouse && mouse.down) {
        state.charge.t = (performance.now() - mouse.downAt) / 1000;
      }
      if (mouse.justReleased) {
        var mw = input.mouseWorld();
        var toPointer = Math.atan2(mw.y - player.y, mw.x - player.x);
        if (mouse.releaseHoldMs > 180) {
          var mCharge = R.clamp(mouse.releaseHoldMs / 750, 0.12, 1);
          state.charge = null;
          HL.physics.shootBall(state, player, toPointer, mCharge);
          HL.world.setTicker(state, player.name + ' strikes it!');
        } else {
          var target = HL.physics.bestPassTarget(state, player, toPointer, false);
          var aligned = false;
          if (target) {
            var targetAngle = Math.atan2(target.y - player.y, target.x - player.x);
            aligned = Math.abs(R.angleDiff(targetAngle, toPointer)) < 0.5;
          }
          if (target && aligned) {
            HL.physics.passToPlayer(state, player, target, false);
          } else {
            HL.physics.passToPoint(state, player,
              R.clamp(mw.x, -PITCH.halfW + 14, PITCH.halfW - 14),
              R.clamp(mw.y, -PITCH.halfH + 12, PITCH.halfH - 12), 1, -1);
          }
        }
        return;
      }
      if (mouse.rightJustPressed) {
        var rw = input.mouseWorld();
        HL.physics.passToPoint(state, player,
          R.clamp(rw.x, -PITCH.halfW + 14, PITCH.halfW - 14),
          R.clamp(rw.y, -PITCH.halfH + 12, PITCH.halfH - 12), 1.18, -1);
        return;
      }
    } else {
      state.charge = null;
      var carrier = ball.owner;
      var defending = carrier && carrier.team !== player.team;

      // Press / tackle (J / Z, or click): dash in and win it.
      if (input.anyOfPressed(['KeyJ', 'KeyZ']) ||
          (mouse.justReleased && mouse.releaseHoldMs < 400)) {
        if (defending) {
          var d = R.dist(player.x, player.y, ball.x, ball.y);
          if (d < CFG.PLAYER.tackleRange + 2) {
            HL.physics.attemptTackle(state, player, false);
          } else if (d < 150) {
            player.dashT = 0.42;
          } else {
            player.dashT = 0.3; // close the distance anyway
          }
        }
        return;
      }
      // Slide tackle (K / X, or right-click toward the pointer).
      if (input.anyOfPressed(['KeyK', 'KeyX']) || mouse.rightJustPressed) {
        var slideAngle;
        if (mouse.rightJustPressed) {
          var sw = input.mouseWorld();
          slideAngle = Math.atan2(sw.y - player.y, sw.x - player.x);
        } else {
          slideAngle = aimAngle(state, player);
        }
        HL.physics.startSlide(state, player, slideAngle);
        return;
      }
    }
  }

  function switchPlayer(state) {
    var ball = state.ball;
    var ranked = state.players
      .filter(function (p) { return p.team === 0 && p.role !== 'GK' && p.state !== 'down'; })
      .sort(function (a, b) {
        return R.dist(a.x, a.y, ball.x, ball.y) - R.dist(b.x, b.y, ball.x, ball.y);
      });
    if (ranked.length === 0) return;
    var next = ranked[0].id === state.controlledId && ranked.length > 1
      ? ranked[1] : ranked[0];
    state.controlledId = next.id;
    state.switchCooldown = 0.28;
    state.charge = null;
    HL.audio.uiMove();
  }

  // --------------------------------------------------------------- goal/out

  function onGoal(state, event) {
    var scoringTeam = event.team;
    state.score[scoringTeam]++;
    // A goal from the shot itself counts on target; a rebound after a save
    // or post was already counted when the keeper/woodwork intervened.
    if (state.ball.shotBy) state.stats.onTarget[scoringTeam]++;
    var scorer = state.ball.shotBy;
    state.lastScorer = scorer;
    state.lastGoalTeam = scoringTeam;
    state.mode = 'goal';
    state.goalT = 2.7;
    state.charge = null;
    state.excitement = 1;
    state.netBulge = { side: event.side, t: 1, y: state.ball.y };

    var teamName = CFG.TEAMS[scoringTeam].name;
    var sub = scorer
      ? scorer.name + ' scores for ' + teamName + '!'
      : teamName + ' find the net!';
    HL.world.setBanner(state, 'GOAL!', sub, 2.9);
    HL.world.setTicker(state, sub + '  ' +
      CFG.TEAMS[0].short + ' ' + state.score[0] + '–' + state.score[1] + ' ' +
      CFG.TEAMS[1].short);
    HL.audio.cheer(true);
    if (scoringTeam === 0) HL.audio.foghorn();
    spawnConfetti(state, scoringTeam);

    state.players.forEach(function (p) {
      if (p.team === scoringTeam && p.role !== 'GK') {
        p.state = 'celebrate';
        p.stateT = R.range(1.8, 2.6);
        p.desiredVx = 0;
        p.desiredVy = 0;
      }
    });
    if (scorer) {
      scorer.state = 'celebrate';
      scorer.stateT = 2.7;
    }
  }

  function onOut(state, event) {
    var ball = state.ball;
    ball.shotBy = null;
    ball.passTargetId = -1;
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.trail.length = 0;
    state.charge = null;

    var teamShort = CFG.TEAMS[event.team].short;
    if (event.kind === 'throw') {
      ball.x = event.x;
      ball.y = event.y;
      HL.world.setTicker(state, 'Throw-in to ' + CFG.TEAMS[event.team].name + '.');
    } else if (event.kind === 'corner') {
      ball.x = event.x;
      ball.y = event.y;
      state.stats.corners[event.team]++;
      HL.world.setTicker(state, 'Corner to ' + CFG.TEAMS[event.team].name + '!');
      state.excitement = Math.min(1, state.excitement + 0.2);
    } else { // goal kick
      var gk = HL.world.goalkeeper(state, event.team);
      ball.owner = gk;
      ball.x = gk.x + CFG.TEAMS[event.team].attackDir * 16;
      ball.y = gk.y;
      gk.ai.distributeT = 1.15;
      HL.world.setTicker(state, 'Goal kick, ' + teamShort + '.');
    }
    state.mode = 'restart';
    state.restart = {
      kind: event.kind, team: event.team, x: event.x, y: event.y, t: 1.05
    };
  }

  function executeRestart(state) {
    var restart = state.restart;
    var ball = state.ball;
    state.restart = null;
    state.mode = 'play';

    if (restart.kind === 'throw') {
      var taker = nearestOutfielder(state, restart.team, restart.x, restart.y);
      taker.x = restart.x;
      taker.y = restart.y + (restart.y > 0 ? 6 : -6);
      taker.vx = 0;
      taker.vy = 0;
      taker.facing = Math.atan2(-restart.y, 0);
      ball.owner = taker;
      ball.lastTouch = restart.team;
      ball.x = taker.x;
      ball.y = taker.y + (restart.y > 0 ? -13 : 13);
      taker.ai.holdT = 0;
      taker.thinkT = 0.35;
      if (restart.team === 0) state.controlledId = taker.id;
    } else if (restart.kind === 'corner') {
      var cornerTaker = nearestOutfielder(state, restart.team, restart.x, restart.y);
      cornerTaker.x = restart.x;
      cornerTaker.y = restart.y;
      cornerTaker.vx = 0;
      cornerTaker.vy = 0;
      ball.owner = cornerTaker;
      ball.lastTouch = restart.team;
      if (restart.team === 0) {
        // The human swings it in with J (pass) or shoots from the corner.
        state.controlledId = cornerTaker.id;
        HL.world.setTicker(state, 'Your corner — press J to swing it in!');
      } else {
        HL.physics.crossBall(state, cornerTaker);
      }
    } else { // goal kick: keeper distributes shortly
      var gk = HL.world.goalkeeper(state, restart.team);
      if (gk) gk.ai.distributeT = Math.min(gk.ai.distributeT, 0.55);
    }
  }

  function nearestOutfielder(state, team, x, y) {
    var best = null;
    var bestD = Infinity;
    state.players.forEach(function (p) {
      if (p.team !== team || p.role === 'GK') return;
      var d = R.dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    });
    return best;
  }

  // During a corner restart, bodies pack the box: attackers attack the ball,
  // defenders goal-side. During other restarts the AI just resets shape.
  function positionForCorner(state) {
    var restart = state.restart;
    var goalX = restart.x > 0 ? PITCH.halfW : -PITCH.halfW;
    var dir = goalX > 0 ? 1 : -1;
    var spots = [
      { dx: 105, dy: -38 }, { dx: 118, dy: 30 }, { dx: 150, dy: -6 },
      { dx: 88, dy: 62 }, { dx: 170, dy: 55 }, { dx: 195, dy: -60 }
    ];
    var attackers = HL.world.teamPlayers(state, restart.team)
      .filter(function (p) { return p.role !== 'GK'; });
    var defenders = HL.world.teamPlayers(state, 1 - restart.team)
      .filter(function (p) { return p.role !== 'GK'; });
    attackers.forEach(function (p, i) {
      if (p.id === state.controlledId) return;
      var spot = spots[i % spots.length];
      HL.ai.moveToward(state, p, goalX - dir * spot.dx, spot.dy, false, 10);
      p.faceTarget = Math.atan2(restart.y - p.y, restart.x - p.x);
    });
    defenders.forEach(function (p, i) {
      if (p.id === state.controlledId) return;
      var spot = spots[i % spots.length];
      HL.ai.moveToward(state, p, goalX - dir * (spot.dx - 26), spot.dy * 0.85, false, 10);
      p.faceTarget = Math.atan2(restart.y - p.y, restart.x - p.x);
    });
  }

  // ---------------------------------------------------------------- confetti

  function spawnConfetti(state, team) {
    var colours = [CFG.TEAMS[team].shirt, CFG.TEAMS[team].trim, '#f8fafc', '#fbbf24'];
    for (var i = 0; i < 170; i++) {
      var fromLeft = R.chance(0.5);
      state.confetti.push({
        x: R.range(-PITCH.halfW - 40, PITCH.halfW + 40),
        y: R.range(-PITCH.halfH - 120, -PITCH.halfH - 30),
        vx: R.range(-26, 26) + (fromLeft ? 14 : -14),
        vy: R.range(38, 105),
        w: R.range(4, 8),
        h: R.range(2.5, 5),
        rot: R.range(0, Math.PI * 2),
        vr: R.range(-5, 5),
        colour: R.pick(colours),
        life: R.range(2.6, 4.2)
      });
    }
  }

  function updateConfetti(state, dt) {
    for (var i = state.confetti.length - 1; i >= 0; i--) {
      var c = state.confetti[i];
      c.life -= dt;
      c.x += (c.vx + Math.sin(state.time * 3 + c.rot) * 22) * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.life <= 0 || c.y > PITCH.halfH + 90) state.confetti.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------- modes

  function updateTitle(state) {
    var menu = state.menu;
    if (input.anyOfPressed(['ArrowUp', 'KeyW'])) {
      menu.row = (menu.row + 2) % 3;
      HL.audio.uiMove();
    }
    if (input.anyOfPressed(['ArrowDown', 'KeyS'])) {
      menu.row = (menu.row + 1) % 3;
      HL.audio.uiMove();
    }
    var delta = 0;
    if (input.anyOfPressed(['ArrowLeft', 'KeyA'])) delta = -1;
    if (input.anyOfPressed(['ArrowRight', 'KeyD'])) delta = 1;
    if (delta !== 0) {
      if (menu.row === 0) {
        menu.lengthIdx = (menu.lengthIdx + delta + CFG.MATCH_LENGTHS.length) %
          CFG.MATCH_LENGTHS.length;
      } else if (menu.row === 1) {
        menu.diffIdx = (menu.diffIdx + delta + CFG.DIFFICULTY_KEYS.length) %
          CFG.DIFFICULTY_KEYS.length;
      }
      HL.audio.uiMove();
    }
    if (input.mouse.justReleased && HL.hud && HL.hud.titleLayout) {
      var layout = HL.hud.titleLayout;
      var mx = input.mouse.x;
      var my = input.mouse.y;
      if (inside(mx, my, layout.lengthRow)) {
        menu.row = 0;
        menu.lengthIdx = (menu.lengthIdx + 1) % CFG.MATCH_LENGTHS.length;
        HL.audio.click();
      } else if (inside(mx, my, layout.diffRow)) {
        menu.row = 1;
        menu.diffIdx = (menu.diffIdx + 1) % CFG.DIFFICULTY_KEYS.length;
        HL.audio.click();
      } else if (inside(mx, my, layout.startBtn)) {
        HL.audio.click();
        startMatch(state);
        return;
      }
    }
    if (input.wasPressed('Enter') || input.wasPressed('Space')) {
      HL.audio.click();
      startMatch(state);
    }
  }

  function inside(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  function updateCountdown(state, dt) {
    state.countdownT -= dt;
    state.players.forEach(function (p) {
      p.desiredVx = 0;
      p.desiredVy = 0;
    });
    HL.physics.stepPlayers(state, dt);
    if (state.countdownT <= 0) {
      state.mode = 'play';
      HL.audio.whistle(1);
    }
  }

  function updatePlay(state, dt) {
    state.clock += dt;
    state.hintT = Math.max(0, state.hintT - dt);

    var ball = state.ball;
    if (ball.owner) state.stats.possession[ball.owner.team] += dt;

    var controlled = HL.world.controlledPlayer(state);
    if (controlled && controlled.state === 'play') {
      humanMovement(state, controlled, dt);
      humanActions(state, controlled, dt);
    } else if (controlled) {
      controlled.desiredVx = 0;
      controlled.desiredVy = 0;
      state.charge = null;
    }

    HL.ai.updateAI(state, dt);
    HL.physics.stepPlayers(state, dt);

    // Sub-step a fast ball so it cannot tunnel through a keeper or a post.
    var steps = HL.physics.ballSpeed(ball) > 560 && !ball.owner ? 3 : 1;
    var event = null;
    for (var i = 0; i < steps; i++) {
      event = HL.physics.stepBall(state, dt / steps);
      if (event) break;
    }

    if (event && event.type === 'goal') {
      onGoal(state, event);
      return;
    }
    if (event && event.type === 'out') {
      onOut(state, event);
      return;
    }

    // Full time — but let a shot in flight finish its story first.
    if (state.clock >= state.options.matchLength) {
      var shotLive = !ball.owner && ball.shotBy &&
        Math.abs(ball.x) > PITCH.halfW - 300;
      if (shotLive && state.fullTimeGrace < 3) {
        state.fullTimeGrace += dt;
      } else {
        endMatch(state);
      }
    }
  }

  function endMatch(state) {
    state.mode = 'fulltime';
    state.charge = null;
    state.excitement = 0.85;
    HL.audio.whistle(3);
    HL.audio.cheer(true);
    var home = state.score[0];
    var away = state.score[1];
    var verdict = home > away
      ? CFG.TEAMS[0].name + ' win the harbour derby!'
      : away > home
        ? CFG.TEAMS[1].name + ' take the points home.'
        : 'Honours even under the lights.';
    HL.world.setBanner(state, 'FULL TIME', verdict, 999);
    HL.world.setTicker(state, verdict);
    if (home > away) spawnConfetti(state, 0);
    state.players.forEach(function (p) {
      p.desiredVx = 0;
      p.desiredVy = 0;
      if (home > away && p.team === 0 && p.role !== 'GK') {
        p.state = 'celebrate';
        p.stateT = 3.2;
      }
    });
  }

  function updateGoal(state, dt) {
    state.goalT -= dt;
    HL.physics.stepPlayers(state, dt);
    HL.physics.stepBall(state, dt); // ball settles in the net
    if (state.goalT <= 0) {
      // The side that conceded takes the kickoff.
      var conceding = 1 - (state.lastGoalTeam != null ? state.lastGoalTeam : 0);
      HL.world.placeForKickoff(state, conceding);
      if (conceding === 0 && state.ball.owner) {
        state.controlledId = state.ball.owner.id;
      } else {
        HL.physics.switchToNearestDefender(state);
      }
      state.mode = 'countdown';
      state.countdownT = 0.95;
      HL.world.setTicker(state, 'Back under way at the harbour.');
    }
  }

  function updateRestart(state, dt) {
    var restart = state.restart;
    restart.t -= dt;

    var controlled = HL.world.controlledPlayer(state);
    if (controlled && controlled.state === 'play' && restart.team !== 0) {
      humanMovement(state, controlled, dt);
    } else if (controlled) {
      controlled.desiredVx = 0;
      controlled.desiredVy = 0;
    }

    if (restart.kind === 'corner') {
      HL.ai.updateAI(state, dt); // keeper sets himself first…
      positionForCorner(state);   // …then bodies pack the box
    } else {
      HL.ai.updateAI(state, dt);
      if (controlled && restart.team !== 0) {
        // updateAI skipped the controlled player; movement already set above.
      }
    }
    HL.physics.stepPlayers(state, dt);

    if (restart.t <= 0) executeRestart(state);
  }

  function updateFullTime(state, dt) {
    HL.physics.stepPlayers(state, dt);
    if (input.wasPressed('Enter') || input.wasPressed('KeyR') ||
        (input.mouse.justReleased && input.mouse.releaseHoldMs < 400)) {
      HL.audio.click();
      startMatch(state);
    } else if (input.wasPressed('KeyT') || input.wasPressed('Escape')) {
      HL.audio.click();
      toTitle(state);
    }
  }

  // ------------------------------------------------------------------- entry

  function update(state, dt) {
    if (state.frozen) return;
    state.time += dt;

    if (input.wasPressed('KeyM')) {
      HL.audio.init();
      HL.audio.setMuted(!HL.audio.isMuted());
    }

    // Pause overlay for the in-match modes.
    if (state.mode === 'play' || state.mode === 'countdown' ||
        state.mode === 'goal' || state.mode === 'restart') {
      if (input.anyOfPressed(['KeyP', 'Escape'])) {
        state.paused = !state.paused;
        HL.audio.click();
      }
    }
    if (state.paused) {
      if (input.wasPressed('Enter')) {
        state.paused = false;
        HL.audio.click();
      } else if (input.wasPressed('KeyR')) {
        HL.audio.click();
        startMatch(state);
      } else if (input.wasPressed('KeyT')) {
        HL.audio.click();
        toTitle(state);
      }
      return;
    }

    // Ambient timers.
    if (state.ticker.t > 0) state.ticker.t -= dt;
    if (state.banner && state.banner.dur < 900) {
      state.banner.t += dt;
      if (state.banner.t > state.banner.dur) state.banner = null;
    }
    if (state.netBulge.t > 0) state.netBulge.t = Math.max(0, state.netBulge.t - dt * 0.55);
    state.excitement += (0.25 - state.excitement) * Math.min(1, dt * 0.35);
    HL.audio.setExcitement(state.excitement);
    updateConfetti(state, dt);

    switch (state.mode) {
      case 'title': updateTitle(state); break;
      case 'countdown': updateCountdown(state, dt); break;
      case 'play': updatePlay(state, dt); break;
      case 'goal': updateGoal(state, dt); break;
      case 'restart': updateRestart(state, dt); break;
      case 'fulltime': updateFullTime(state, dt); break;
    }
  }

  return {
    update: update,
    startMatch: startMatch,
    toTitle: toTitle,
    spawnConfetti: spawnConfetti
  };
})();
