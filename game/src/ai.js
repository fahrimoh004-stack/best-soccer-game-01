// ai.js — every brain on the pitch except the human's: formation shape that
// shifts with the ball, pressing and containing, carrier decisions (dribble,
// pass, cross, shoot, clear), support runs and goalkeeper play.
window.HL = window.HL || {};

HL.ai = (function () {
  'use strict';

  var CFG = HL.config;
  var R = HL.random;
  var PITCH = CFG.PITCH;

  function difficulty(state) {
    return CFG.DIFFICULTIES[state.options.difficulty];
  }

  // Away AI scales with difficulty; home teammates play at a steady level so
  // the human stays the star of the side.
  function speedFor(state, player, sprinting) {
    var base = sprinting ? CFG.PLAYER.sprintSpeed : CFG.PLAYER.walkSpeed;
    var scale = player.team === 1 ? difficulty(state).aiSpeed : 0.97;
    if (state.ball.owner === player) {
      base *= sprinting ? CFG.PLAYER.sprintDribbleFactor : CFG.PLAYER.dribbleSpeedFactor;
    }
    return base * scale;
  }

  function moveToward(state, player, tx, ty, sprinting, arriveRadius) {
    var dx = tx - player.x;
    var dy = ty - player.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    var arrive = arriveRadius || 10;
    if (d < arrive) {
      player.desiredVx = 0;
      player.desiredVy = 0;
      return d;
    }
    var speed = speedFor(state, player, sprinting);
    if (d < 60) speed *= 0.45 + (d / 60) * 0.55; // ease into position
    player.desiredVx = dx / d * speed;
    player.desiredVy = dy / d * speed;
    return d;
  }

  function faceBall(state, player) {
    player.faceTarget = Math.atan2(state.ball.y - player.y, state.ball.x - player.x);
  }

  function nearestOpponent(state, player) {
    var best = null;
    var bestD = Infinity;
    state.players.forEach(function (o) {
      if (o.team === player.team) return;
      var d = R.dist(player.x, player.y, o.x, o.y);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    });
    return { player: best, dist: bestD };
  }

  // Rank a team's outfielders by distance to a point (for press/chase roles).
  function rankedByDistance(state, team, x, y, excludeId) {
    return state.players
      .filter(function (p) {
        return p.team === team && p.role !== 'GK' && p.id !== excludeId && p.state !== 'down';
      })
      .sort(function (a, b) {
        return R.dist(a.x, a.y, x, y) - R.dist(b.x, b.y, x, y);
      });
  }

  // ------------------------------------------------------------- goalkeeper

  function updateGoalkeeper(state, gk, dt) {
    var ball = state.ball;
    var diff = difficulty(state);
    var goalX = HL.world.defendingGoalX(gk.team);
    var outDir = CFG.TEAMS[gk.team].attackDir; // away from own goal

    if (gk.state === 'down' || gk.state === 'dive' || gk.state === 'slide') {
      gk.desiredVx = 0;
      gk.desiredVy = 0;
      return;
    }

    if (ball.owner === gk) {
      // Hold, let the shape set, then distribute.
      gk.desiredVx = 0;
      gk.desiredVy = 0;
      faceBall(state, gk);
      gk.ai.distributeT -= dt;
      if (gk.ai.distributeT <= 0 && state.mode === 'play') {
        distributeBall(state, gk);
      }
      return;
    }

    var ballToGoal = Math.abs(ball.x - goalX);
    var shotIncoming = !ball.owner && ball.shotBy && ball.shotBy.team !== gk.team &&
      Math.sign(ball.vx) === -outDir && Math.abs(ball.vx) > 240;

    if (shotIncoming) {
      // Predict where the shot crosses the line and launch at it. Reaction
      // distance and prediction error are where difficulty really bites.
      var reactDist = gk.team === 1 ? 395 - diff.gkReact * 330 : 330;
      if (ballToGoal < reactDist) {
        var tToLine = ballToGoal / Math.max(60, Math.abs(ball.vx));
        var predictedY = ball.y + ball.vy * tToLine;
        if (Math.abs(predictedY) < CFG.GOAL.halfMouth + 46) {
          var errRange = gk.team === 1 ? diff.aiShotError * 300 : 26;
          var targetY = R.clamp(predictedY + R.range(-errRange, errRange),
            -CFG.GOAL.halfMouth - 16, CFG.GOAL.halfMouth + 16);
          var diveSpeed = 545 * (gk.team === 1 ? diff.gkReach : 1);
          gk.state = 'dive';
          gk.stateT = 0.42;
          gk.facing = Math.atan2(targetY - gk.y, outDir * 30);
          gk.vx = outDir * 130;
          gk.vy = R.clamp((targetY - gk.y) / 0.34, -diveSpeed, diveSpeed);
          gk.desiredVx = 0;
          gk.desiredVy = 0;
          return;
        }
      }
    }

    // Rush a loose ball that is dying in the box.
    var looseInBox = !ball.owner && ballToGoal < 185 && Math.abs(ball.y) < 165 &&
      HL.physics.ballSpeed(ball) < 400 && ball.z < 14;
    if (looseInBox) {
      var ranked = rankedByDistance(state, gk.team, ball.x, ball.y, -1);
      if (ranked.length === 0 || R.dist(gk.x, gk.y, ball.x, ball.y) < R.dist(ranked[0].x, ranked[0].y, ball.x, ball.y)) {
        moveToward(state, gk, ball.x, ball.y, true, 4);
        return;
      }
    }

    // An opponent carrier bearing down: come out and narrow the angle.
    if (ball.owner && ball.owner.team !== gk.team && ballToGoal < 230 &&
        Math.abs(ball.y) < 170) {
      var closeX = ball.x + (goalX - ball.x) * 0.32;
      var closeY = ball.y * 0.82;
      moveToward(state, gk, closeX, closeY, true, 8);
      faceBall(state, gk);
      return;
    }

    // Default: on the bisector between ball and goal, further out the
    // closer the danger, shuffling across with the play.
    var out = R.clamp(58 - ballToGoal * 0.045, 20, 52);
    var tx = goalX + outDir * out;
    var ty = R.clamp(ball.y * 0.52, -52, 52);
    moveToward(state, gk, tx, ty, false, 6);
    faceBall(state, gk);
  }

  function distributeBall(state, gk) {
    var aim = CFG.TEAMS[gk.team].attackDir > 0 ? 0 : Math.PI;
    // Prefer a short pass to an open defender/midfielder; punt if pressed.
    var target = HL.physics.bestPassTarget(state, gk, aim + R.range(-0.7, 0.7), false);
    var pressure = nearestOpponent(state, gk).dist;
    if (target && pressure > 130 && R.chance(0.72)) {
      HL.physics.passToPlayer(state, gk, target, false);
      HL.world.setTicker(state, gk.name + ' rolls it out to ' + target.name + '.');
    } else {
      var dir = CFG.TEAMS[gk.team].attackDir;
      var angle = Math.atan2(R.range(-0.42, 0.42), dir);
      HL.physics.kickBall(state, gk, angle, R.range(660, 740), 215, {});
      HL.world.setTicker(state, gk.name + ' launches it long!');
    }
  }

  // ---------------------------------------------------------- ball carrier

  function updateCarrier(state, player, dt) {
    var ball = state.ball;
    var diff = difficulty(state);
    var goalX = HL.world.attackingGoalX(player.team);
    var dir = CFG.TEAMS[player.team].attackDir;
    player.ai.holdT += dt;

    var distToGoal = R.dist(player.x, player.y, goalX, 0);
    var pressure = nearestOpponent(state, player);
    var inOwnThird = (player.x * dir) < -PITCH.halfW * 0.42;

    player.thinkT -= dt;
    if (player.thinkT <= 0 && state.mode === 'play') {
      player.thinkT = (player.team === 1 ? diff.aiThink : 0.17) * R.range(0.8, 1.35);

      // Shoot when the goal is in range and the angle is kind.
      var shootRange = player.role === 'FWD' ? 330 : 275;
      if (distToGoal < shootRange && Math.abs(player.y) < 205) {
        var shootP = distToGoal < 190 ? 0.82 : (distToGoal < 260 ? 0.5 : 0.3);
        if (player.team === 0) shootP *= 0.75;
        if (R.chance(shootP)) {
          aiShoot(state, player);
          return;
        }
      }

      // Wide and near the byline: whip the cross in.
      var nearByline = (goalX - player.x) * dir < 190;
      if (nearByline && Math.abs(player.y) > 168 && R.chance(0.62)) {
        HL.physics.crossBall(state, player);
        return;
      }

      // A defender cornered near his own goal clears his lines.
      if (inOwnThird && pressure.dist < 78 && player.role === 'DEF' && R.chance(0.55)) {
        HL.physics.clearBall(state, player);
        HL.world.setTicker(state, player.name + ' clears the danger!');
        return;
      }

      // Pass: likelier under pressure, after holding a while, or (for home
      // teammates) to hand the ball back to the human.
      var passP = 0.14;
      if (pressure.dist < 92) passP += 0.42;
      if (player.ai.holdT > 1.6) passP += 0.3;
      if (player.team === 0) passP += 0.25;
      if (R.chance(passP)) {
        var aimAngle = Math.atan2(0 - player.y, goalX - player.x) + R.range(-0.65, 0.65);
        var receiver = HL.physics.bestPassTarget(state, player, aimAngle, R.chance(0.22));
        if (receiver) {
          var through = R.chance(0.2) && receiver.role === 'FWD';
          HL.physics.passToPlayer(state, player, receiver, through);
          return;
        }
      }
    }

    // Dribble: head for goal, bending away from the nearest challenger and
    // keeping off the touchlines. Sprint only with grass ahead.
    var laneY = R.clamp(player.y * 0.72, -150, 150);
    var tx = goalX - dir * 30;
    var ty = laneY;
    if (pressure.player && pressure.dist < 95) {
      var away = Math.atan2(player.y - pressure.player.y, player.x - pressure.player.x);
      tx = player.x + Math.cos(away) * 130 + dir * 90;
      ty = player.y + Math.sin(away) * 130;
      ty = R.clamp(ty, -PITCH.halfH + 34, PITCH.halfH - 34);
    }
    var spaceAhead = !pressure.player || pressure.dist > 130;
    moveToward(state, player, tx, ty, spaceAhead && distToGoal > 200, 6);
    player.faceTarget = null;
    void ball;
  }

  function aiShoot(state, player) {
    var diff = difficulty(state);
    var goalX = HL.world.attackingGoalX(player.team);
    // Aim inside the far post, with error scaled by difficulty (away side).
    var farPostY = (player.y > 0 ? -1 : 1) * R.range(18, 44);
    var angle = Math.atan2(farPostY - player.y, goalX - player.x);
    var err = player.team === 1 ? diff.aiShotError : 0.08;
    angle += R.range(-err, err);
    var dist = R.dist(player.x, player.y, goalX, 0);
    var charge = R.clamp(0.42 + dist / 620 + R.range(-0.08, 0.1), 0.35, 0.92);
    HL.physics.shootBall(state, player, angle, charge);
    HL.world.setTicker(state, player.name + ' lets fly!');
  }

  // ------------------------------------------------------------- off the ball

  function updateOutfielder(state, player, dt) {
    var ball = state.ball;
    var carrier = ball.owner;
    var diff = difficulty(state);
    var anchor = HL.world.shiftedAnchor(state, player);

    if (carrier && carrier.team !== player.team) {
      // Defending: the nearest man presses, the second contains goal-side,
      // everyone else holds the shifted shape, biased toward their own goal.
      var ranked = rankedByDistance(state, player.team, carrier.x, carrier.y, state.controlledId);
      var rank = ranked.indexOf(player);
      var pressCount = player.team === 1 ? (diff.press > 1.1 ? 2 : 1) : 1;

      if (rank >= 0 && rank < pressCount) {
        var lead = 0.22;
        var tx = carrier.x + carrier.vx * lead;
        var ty = carrier.y + carrier.vy * lead;
        var d = moveToward(state, player, tx, ty, true, 4);
        faceBall(state, player);
        if (state.mode === 'play' && d < CFG.PLAYER.tackleRange + 4 &&
            player.tackleCooldown <= 0) {
          var slideP = player.team === 1 ? 0.16 * diff.press : 0.05;
          if (R.chance(slideP) && d > 20) {
            HL.physics.startSlide(state, player,
              Math.atan2(ball.y - player.y, ball.x - player.x));
          } else {
            HL.physics.attemptTackle(state, player, false);
          }
        }
        return;
      }
      if (rank === pressCount) {
        // Contain: sit goal-side of the carrier, screening the shot.
        var goalX = HL.world.defendingGoalX(player.team);
        var cx = carrier.x + (goalX - carrier.x) * 0.24;
        var cy = carrier.y * 0.8;
        moveToward(state, player, cx, cy, false, 12);
        faceBall(state, player);
        return;
      }
      var biasX = anchor.x - CFG.TEAMS[player.team].attackDir * 26;
      moveToward(state, player, biasX, anchor.y, false, 12);
      faceBall(state, player);
      return;
    }

    if (carrier && carrier.team === player.team) {
      // Attacking shape: forwards stretch the line, the nearest midfielder
      // offers a short angle, the rest hold the shifted formation.
      var support = rankedByDistance(state, player.team, carrier.x, carrier.y, carrier.id);
      if (support[0] === player && player.role !== 'FWD') {
        var sx = carrier.x - CFG.TEAMS[player.team].attackDir * 95;
        var sy = carrier.y + (player.y >= carrier.y ? 105 : -105);
        sy = R.clamp(sy, -PITCH.halfH + 30, PITCH.halfH - 30);
        moveToward(state, player, sx, sy, false, 14);
        faceBall(state, player);
        return;
      }
      var runAnchor = anchor;
      if (player.role === 'FWD') {
        // Stay on the shoulder of the last defender, ready for the through-ball.
        runAnchor = {
          x: R.clamp(Math.max(anchor.x * CFG.TEAMS[player.team].attackDir,
            (ball.x + 120) * CFG.TEAMS[player.team].attackDir) *
            CFG.TEAMS[player.team].attackDir,
            -PITCH.halfW + 40, PITCH.halfW - 40),
          y: anchor.y
        };
      }
      moveToward(state, player, runAnchor.x, runAnchor.y,
        player.role === 'FWD' && Math.abs(ball.x) > 120, 14);
      faceBall(state, player);
      return;
    }

    // Loose ball: nearest man from each side hunts it, the rest reset shape.
    var hunters = rankedByDistance(state, player.team, ball.x, ball.y, state.controlledId);
    if (hunters[0] === player && HL.physics.ballSpeed(ball) < 640) {
      var leadT = R.clamp(R.dist(player.x, player.y, ball.x, ball.y) / 620, 0, 0.5);
      moveToward(state, player, ball.x + ball.vx * leadT, ball.y + ball.vy * leadT, true, 4);
      return;
    }
    moveToward(state, player, anchor.x, anchor.y, false, 12);
    faceBall(state, player);
    void dt;
  }

  // ------------------------------------------------------------------ entry

  function updateAI(state, dt) {
    state.players.forEach(function (player) {
      // The human's player is never AI-driven, in any mode.
      if (player.id === state.controlledId) return;
      if (player.state === 'down' || player.state === 'celebrate' ||
          player.state === 'slide') {
        player.desiredVx = 0;
        player.desiredVy = 0;
        return;
      }
      if (player.role === 'GK') {
        updateGoalkeeper(state, player, dt);
      } else if (state.ball.owner === player) {
        updateCarrier(state, player, dt);
      } else {
        updateOutfielder(state, player, dt);
      }
    });
  }

  return {
    updateAI: updateAI,
    moveToward: moveToward,
    nearestOpponent: nearestOpponent
  };
})();
