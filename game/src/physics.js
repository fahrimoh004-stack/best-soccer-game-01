// physics.js — ball and body mechanics: dribbling, loose-ball flight, posts,
// first touches, saves, tackles, and every kind of kick (pass, through-ball,
// cross, shot). Match flow lives in match.js; decisions live in ai.js.
window.HL = window.HL || {};

HL.physics = (function () {
  'use strict';

  var CFG = HL.config;
  var R = HL.random;
  var PITCH = CFG.PITCH;
  var GOAL = CFG.GOAL;

  function ballSpeed(ball) {
    return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  }

  function setTicker(state, text) {
    HL.world.setTicker(state, text);
  }

  // ---------------------------------------------------------------- kicking

  // The one primitive every kick goes through.
  function kickBall(state, player, angle, speed, vz, opts) {
    opts = opts || {};
    var ball = state.ball;
    ball.owner = null;
    ball.x = player.x + Math.cos(angle) * 15;
    ball.y = player.y + Math.sin(angle) * 15;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    ball.z = Math.max(ball.z, 2);
    ball.vz = vz || 0;
    ball.lastTouch = player.team;
    ball.passTargetId = opts.passTargetId != null ? opts.passTargetId : -1;
    ball.shotBy = opts.isShot ? player : null;
    ball.trail.length = 0;
    player.kickCooldown = 0.42;
    player.facing = angle;
    HL.audio.kick(speed / 950);
  }

  // Pass to a teammate, led into their stride. Long passes get chipped.
  function passToPlayer(state, passer, receiver, through) {
    var ball = state.ball;
    var lead = through ? 0.55 : 0.34;
    var tx = receiver.x + receiver.vx * lead;
    var ty = receiver.y + receiver.vy * lead;
    if (through) {
      // Play it into the space beyond the runner, toward goal.
      tx += CFG.TEAMS[passer.team].attackDir * 70;
    }
    tx = R.clamp(tx, -PITCH.halfW + 16, PITCH.halfW - 16);
    ty = R.clamp(ty, -PITCH.halfH + 14, PITCH.halfH - 14);
    passToPoint(state, passer, tx, ty, through ? 1.16 : 1, receiver.id);
    ball.passTargetId = receiver.id;
  }

  function passToPoint(state, passer, tx, ty, speedScale, targetId) {
    var dx = tx - passer.x;
    var dy = ty - passer.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var angle = Math.atan2(dy, dx);
    var speed = R.clamp(300 + dist * 1.55, 360, 690) * (speedScale || 1);
    var vz = dist > 400 ? 108 : 0; // chip the long ones over the press
    kickBall(state, passer, angle, speed, vz, { passTargetId: targetId });
  }

  // A cross swung into the box: high, curling toward the penalty spot area.
  function crossBall(state, crosser) {
    var goalX = HL.world.attackingGoalX(crosser.team);
    var tx = goalX - CFG.TEAMS[crosser.team].attackDir * R.range(95, 150);
    var ty = R.range(-55, 55);
    var dx = tx - crosser.x;
    var dy = ty - crosser.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var angle = Math.atan2(dy, dx);
    var speed = R.clamp(320 + dist * 1.35, 400, 640);
    kickBall(state, crosser, angle, speed, 165, {});
    setTicker(state, 'Cross whipped in by ' + crosser.name + '!');
  }

  // Shoot with charge 0..1. More charge = more pace and more lift; full
  // charge from close range will sail over the bar, as it should.
  function shootBall(state, player, angle, charge) {
    var speed = 505 + charge * 475;
    var vz = Math.pow(charge, 1.6) * 208;
    state.stats.shots[player.team]++;
    kickBall(state, player, angle, speed, vz, { isShot: true });
    state.excitement = Math.min(1, state.excitement + 0.25);
  }

  // Hoof it clear: high, long, toward the touchline and upfield.
  function clearBall(state, player) {
    var dir = CFG.TEAMS[player.team].attackDir;
    var angle = Math.atan2((player.y > 0 ? 1 : -1) * 0.55, dir);
    kickBall(state, player, angle, R.range(620, 720), 190, {});
  }

  // Pick the best teammate to receive a pass aimed along aimAngle: alignment
  // with the aim, openness, and forward progress all count.
  function bestPassTarget(state, passer, aimAngle, through) {
    var best = null;
    var bestScore = -Infinity;
    state.players.forEach(function (p) {
      if (p.team !== passer.team || p.id === passer.id || p.role === 'GK') return;
      if (p.state === 'down') return;
      var dx = p.x - passer.x;
      var dy = p.y - passer.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 42) return;
      var align = Math.cos(R.angleDiff(Math.atan2(dy, dx), aimAngle));
      if (align < -0.25) return;
      var nearestOpp = 999;
      state.players.forEach(function (o) {
        if (o.team === passer.team) return;
        var d = R.dist(p.x, p.y, o.x, o.y);
        if (d < nearestOpp) nearestOpp = d;
      });
      var forward = (p.x - passer.x) * CFG.TEAMS[passer.team].attackDir;
      var score = align * 260 + Math.min(nearestOpp, 190) * 0.85 +
        forward * 0.32 - dist * 0.14 + (through ? forward * 0.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    });
    return best;
  }

  // ---------------------------------------------------------------- tackles

  // Standing tackle (slide=false) or a committed slide. Returns true if the
  // ball was won. Failure leaves the tackler stumbling or on the turf.
  function attemptTackle(state, tackler, slide) {
    var ball = state.ball;
    var carrier = ball.owner;
    if (!carrier || carrier.team === tackler.team) return false;
    var distToBall = R.dist(tackler.x, tackler.y, ball.x, ball.y);
    var range = slide ? CFG.PLAYER.slideRange + 8 : CFG.PLAYER.tackleRange;
    if (distToBall > range) return false;
    if (tackler.tackleCooldown > 0 && !slide) return false;

    // Tackling a man facing you is fair; from behind is a gamble.
    var facingDot = Math.cos(R.angleDiff(tackler.facing, carrier.facing));
    var angleFactor = 0.62 + (facingDot * -0.5 + 0.5) * 0.55; // 0.62..1.17
    var carrierSpeed = Math.sqrt(carrier.vx * carrier.vx + carrier.vy * carrier.vy);
    var speedFactor = carrierSpeed > 255 ? 0.78 : 1;
    // Away tacklers scale with difficulty; the human tackles at full skill,
    // home AI teammates a touch softer so defending stays the human's job.
    var skill = tackler.team === 1
      ? CFG.DIFFICULTIES[state.options.difficulty].tackleSkill
      : (tackler.id === state.controlledId ? 1 : 0.78);
    var p = (slide ? 0.8 : 0.72) * angleFactor * speedFactor * skill;

    tackler.tackleCooldown = 0.55;
    HL.audio.tackleThud();

    if (R.chance(p)) {
      // Won it: ball squirts loose toward the tackler's momentum.
      ball.owner = null;
      ball.shotBy = null;
      ball.passTargetId = -1;
      var a = tackler.facing + R.range(-0.5, 0.5);
      var sp = R.range(120, 230);
      ball.vx = Math.cos(a) * sp;
      ball.vy = Math.sin(a) * sp;
      ball.z = 0;
      ball.vz = 0;
      ball.lastTouch = tackler.team;
      carrier.state = 'down';
      carrier.stateT = 0.5;
      tackler.kickCooldown = 0.12;
      if (slide) {
        tackler.state = 'down';
        tackler.stateT = 0.55;
      }
      if (R.chance(0.4)) setTicker(state, 'Won back by ' + tackler.name + '!');
      return true;
    }

    // Beaten: the carrier rides the challenge and knocks it ahead.
    if (slide) {
      tackler.state = 'down';
      tackler.stateT = 1.05;
    } else {
      tackler.state = 'down';
      tackler.stateT = 0.38;
    }
    return false;
  }

  function startSlide(state, player, angle) {
    if (player.slideCooldown > 0 || player.state === 'down') return;
    player.state = 'slide';
    player.stateT = 0.3;
    player.slideCooldown = 1.15;
    player.facing = angle;
    player.vx = Math.cos(angle) * 475;
    player.vy = Math.sin(angle) * 475;
  }

  // ---------------------------------------------------------------- players

  function stepPlayers(state, dt) {
    state.players.forEach(function (p) {
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.slideCooldown = Math.max(0, p.slideCooldown - dt);

      if (p.state === 'down' || p.state === 'celebrate') {
        p.stateT -= dt;
        p.vx *= Math.exp(-6 * dt);
        p.vy *= Math.exp(-6 * dt);
        if (p.stateT <= 0) p.state = 'play';
      } else if (p.state === 'slide') {
        p.stateT -= dt;
        p.vx *= Math.exp(-2.6 * dt);
        p.vy *= Math.exp(-2.6 * dt);
        // Contact during the slide is the tackle.
        if (state.ball.owner && state.ball.owner.team !== p.team) {
          if (attemptTackle(state, p, true)) {
            // attemptTackle already put the slider down briefly.
          }
        }
        if (p.stateT <= 0 && p.state === 'slide') {
          p.state = 'down';
          p.stateT = 0.85; // missed everything; get up slowly
        }
      } else if (p.state === 'dive') {
        p.stateT -= dt;
        p.vx *= Math.exp(-1.8 * dt);
        p.vy *= Math.exp(-1.8 * dt);
        if (p.stateT <= 0) {
          p.state = 'down';
          p.stateT = 0.45;
        }
      } else {
        // Accelerate toward the desired velocity set by input/AI.
        var dvx = p.desiredVx - p.vx;
        var dvy = p.desiredVy - p.vy;
        var dv = Math.sqrt(dvx * dvx + dvy * dvy);
        var maxDelta = CFG.PLAYER.accel * dt;
        if (dv > maxDelta && dv > 0) {
          dvx = dvx / dv * maxDelta;
          dvy = dvy / dv * maxDelta;
        }
        p.vx += dvx;
        p.vy += dvy;

        var speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (speed > 24) {
          var targetFacing = Math.atan2(p.vy, p.vx);
          p.facing += R.angleDiff(targetFacing, p.facing) * Math.min(1, dt * 14);
        } else if (p.faceTarget != null) {
          p.facing += R.angleDiff(p.faceTarget, p.facing) * Math.min(1, dt * 8);
        }
        p.runPhase += speed * dt * 0.062;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Stay (mostly) on the pitch; the goalmouth lets keepers step back.
      var xLimit = PITCH.halfW + (Math.abs(p.y) < GOAL.halfMouth + 14 ? 20 : 8);
      p.x = R.clamp(p.x, -xLimit, xLimit);
      p.y = R.clamp(p.y, -PITCH.halfH - 12, PITCH.halfH + 12);
    });

    // Soft body separation so players never stack into one sprite.
    var players = state.players;
    for (var i = 0; i < players.length; i++) {
      for (var j = i + 1; j < players.length; j++) {
        var a = players[i];
        var b = players[j];
        if (a.state === 'down' || b.state === 'down') continue;
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var d2 = dx * dx + dy * dy;
        var minD = 21;
        if (d2 > 0.01 && d2 < minD * minD) {
          var d = Math.sqrt(d2);
          var push = (minD - d) / d * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }

  // ------------------------------------------------------------------- ball

  function gainPossession(state, player) {
    var ball = state.ball;
    var wasShot = ball.shotBy && ball.shotBy.team !== player.team;
    ball.owner = player;
    ball.vx = player.vx;
    ball.vy = player.vy;
    ball.z = 0;
    ball.vz = 0;
    ball.lastTouch = player.team;
    ball.passTargetId = -1;
    ball.shotBy = null;
    player.ai.holdT = 0;
    player.ai.decision = null;

    if (wasShot && player.role === 'GK') {
      // Save stats and crowd reaction are handled by resolveBallContact,
      // which is the only route here; just set up the distribution.
      player.ai.distributeT = 0.9;
    }

    // Control follows the ball for the human side.
    if (state.mode === 'play' && player.team === 0 && player.role !== 'GK') {
      state.controlledId = player.id;
      state.charge = null;
    } else if (state.mode === 'play' && player.team === 1) {
      var controlled = HL.world.controlledPlayer(state);
      if (!controlled || R.dist(controlled.x, controlled.y, ball.x, ball.y) > 270) {
        switchToNearestDefender(state);
      }
    }
  }

  function switchToNearestDefender(state) {
    var ball = state.ball;
    var best = null;
    var bestD = Infinity;
    state.players.forEach(function (p) {
      if (p.team !== 0 || p.role === 'GK' || p.state === 'down') return;
      var d = R.dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    });
    if (best) {
      state.controlledId = best.id;
      state.charge = null;
    }
  }

  // A loose ball meets a player: control it, block it, or (keeper) save it.
  function resolveBallContact(state, player) {
    var ball = state.ball;
    if (ball.owner) return;
    if (player.state === 'down' || player.state === 'celebrate') return;
    if (player.kickCooldown > 0) return;
    var d = R.dist(player.x, player.y, ball.x, ball.y);
    var reach = player.role === 'GK' ? 30 : 18;
    if (d > reach || ball.z > 26) return;

    var speed = ballSpeed(ball);
    var isShotOnMe = ball.shotBy && ball.shotBy.team !== player.team;

    if (player.role === 'GK' && isShotOnMe) {
      var diff = CFG.DIFFICULTIES[state.options.difficulty];
      var catchable = speed < 575 && ball.z < 17;
      state.stats.saves[player.team]++;
      state.stats.onTarget[1 - player.team]++;
      HL.audio.cheer(false);
      state.excitement = Math.min(1, state.excitement + 0.35);
      if (catchable && R.chance(0.75 * diff.gkReach)) {
        gainPossession(state, player);
        setTicker(state, 'Saved and held by ' + player.name + '!');
      } else {
        // Parried away from danger, out toward the flank.
        var awayAngle = Math.atan2(ball.y - player.y, ball.x - player.x);
        var deflect = awayAngle + R.range(-0.7, 0.7);
        var sp = R.range(300, 430);
        ball.vx = Math.cos(deflect) * sp;
        ball.vy = Math.sin(deflect) * sp;
        ball.vz = R.range(40, 110);
        ball.lastTouch = player.team;
        ball.shotBy = null;
        ball.passTargetId = -1;
        player.kickCooldown = 0.5;
        setTicker(state, 'Parried by ' + player.name + '!');
      }
      return;
    }

    var controlThreshold = ball.passTargetId === player.id ? 740 : 410;
    if (player.role === 'GK') controlThreshold = 820;
    if (speed <= controlThreshold) {
      gainPossession(state, player);
      return;
    }

    // Too hot to control: it cannons off the player.
    var nAngle = Math.atan2(ball.y - player.y, ball.x - player.x);
    var reflect = nAngle + R.range(-0.45, 0.45);
    var outSpeed = speed * 0.38;
    ball.vx = Math.cos(reflect) * outSpeed;
    ball.vy = Math.sin(reflect) * outSpeed;
    ball.lastTouch = player.team;
    player.kickCooldown = 0.3;
    HL.audio.tackleThud();
    if (isShotOnMe) {
      setTicker(state, 'Blocked by ' + player.name + '!');
      ball.shotBy = null;
    }
  }

  function collideWithPosts(state) {
    var ball = state.ball;
    var posts = [
      { x: PITCH.halfW, y: -GOAL.halfMouth },
      { x: PITCH.halfW, y: GOAL.halfMouth },
      { x: -PITCH.halfW, y: -GOAL.halfMouth },
      { x: -PITCH.halfW, y: GOAL.halfMouth }
    ];
    for (var i = 0; i < posts.length; i++) {
      var post = posts[i];
      var dx = ball.x - post.x;
      var dy = ball.y - post.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var minD = GOAL.postR + CFG.BALL.radius;
      if (d > 0.01 && d < minD && ball.z < GOAL.barHeight + 6) {
        var nx = dx / d;
        var ny = dy / d;
        ball.x = post.x + nx * minD;
        ball.y = post.y + ny * minD;
        var dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.68;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.68;
          HL.audio.postClang();
          if (ball.shotBy) {
            state.stats.onTarget[ball.shotBy.team]++;
            setTicker(state, 'Off the post! So close for ' + ball.shotBy.name + '!');
            state.excitement = Math.min(1, state.excitement + 0.4);
            HL.audio.cheer(false);
            ball.shotBy = null;
          }
        }
      }
    }
  }

  // Advances the ball one step. Returns an event object for goal / out of
  // bounds, or null. The caller (match.js) owns what happens next.
  function stepBall(state, dt) {
    var ball = state.ball;

    if (ball.owner) {
      // Dribbling: the ball rides just ahead of the carrier's boots, knocked
      // further ahead at a sprint, which is when it can be nicked away.
      var owner = ball.owner;
      var ownerSpeed = Math.sqrt(owner.vx * owner.vx + owner.vy * owner.vy);
      var ahead = 14 + Math.max(0, ownerSpeed - 210) * 0.11;
      var tx = owner.x + Math.cos(owner.facing) * ahead;
      var ty = owner.y + Math.sin(owner.facing) * ahead;
      var k = Math.min(1, dt * 16);
      ball.x += (tx - ball.x) * k;
      ball.y += (ty - ball.y) * k;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.z = 0;
      ball.vz = 0;
      ball.spin += ownerSpeed * dt * 0.05;
      ball.trail.length = 0;
      return checkBounds(state, true);
    }

    // Loose ball flight.
    var speed = ballSpeed(ball);
    var friction = ball.z > 1 ? CFG.BALL.airDrag : CFG.BALL.groundFriction;
    var decay = Math.exp(-friction * dt);
    ball.vx *= decay;
    ball.vy *= decay;
    if (speed < CFG.BALL.stopSpeed && ball.z <= 0) {
      ball.vx = 0;
      ball.vy = 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.spin += speed * dt * 0.045;

    if (ball.z > 0 || ball.vz > 0) {
      ball.z += ball.vz * dt;
      ball.vz -= CFG.BALL.gravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (ball.vz < -130) {
          ball.vz = -ball.vz * 0.42;
          HL.audio.bounce();
        } else {
          ball.vz = 0;
        }
      }
    }

    // Trail behind a struck ball.
    if (speed > 610) {
      ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, life: 1 });
      if (ball.trail.length > 14) ball.trail.shift();
    }
    for (var i = ball.trail.length - 1; i >= 0; i--) {
      ball.trail[i].life -= dt * 5.5;
      if (ball.trail[i].life <= 0) ball.trail.splice(i, 1);
    }

    if (ball.dead) {
      // In the net: the mesh swallows the pace and holds the ball.
      ball.vx *= Math.exp(-7 * dt);
      ball.vy *= Math.exp(-7 * dt);
      var side = ball.x > 0 ? 1 : -1;
      ball.x = R.clamp(ball.x, side > 0 ? PITCH.halfW - 4 : -PITCH.halfW - GOAL.depth + 6,
        side > 0 ? PITCH.halfW + GOAL.depth - 6 : -PITCH.halfW + 4);
      ball.y = R.clamp(ball.y, -GOAL.halfMouth + 5, GOAL.halfMouth - 5);
      return null;
    }

    collideWithPosts(state);

    // Players meet the loose ball (sub-stepped at high speed by caller).
    for (var j = 0; j < state.players.length; j++) {
      resolveBallContact(state, state.players[j]);
      if (ball.owner) break;
    }

    return checkBounds(state, false);
  }

  // Goal, throw-in, corner, goal-kick — or null while play continues.
  function checkBounds(state, owned) {
    var ball = state.ball;
    if (ball.dead) return null;

    if (Math.abs(ball.y) > PITCH.halfH + 7) {
      var throwTeam = 1 - ball.lastTouch;
      return {
        type: 'out', kind: 'throw', team: throwTeam,
        x: R.clamp(ball.x, -PITCH.halfW + 30, PITCH.halfW - 30),
        y: (ball.y > 0 ? 1 : -1) * (PITCH.halfH - 4)
      };
    }

    if (Math.abs(ball.x) > PITCH.halfW + 5) {
      var side = ball.x > 0 ? 1 : -1; // which goal line was crossed
      var attackingTeam = side > 0 ? 0 : 1; // home attacks +x
      var defendingTeam = 1 - attackingTeam;
      var inMouth = Math.abs(ball.y) < GOAL.halfMouth - 1;

      if (inMouth && ball.z < GOAL.barHeight && !owned) {
        ball.dead = true;
        return { type: 'goal', team: attackingTeam, side: side };
      }
      if (inMouth && ball.z >= GOAL.barHeight && ball.shotBy) {
        setTicker(state, 'Over the bar from ' + ball.shotBy.name + '!');
        ball.shotBy = null;
      }
      if (ball.lastTouch === attackingTeam) {
        return { type: 'out', kind: 'goalkick', team: defendingTeam, x: side * (PITCH.halfW - 40), y: 0 };
      }
      return {
        type: 'out', kind: 'corner', team: attackingTeam,
        x: side * (PITCH.halfW - 8),
        y: (ball.y > 0 ? 1 : -1) * (PITCH.halfH - 8)
      };
    }
    return null;
  }

  return {
    ballSpeed: ballSpeed,
    kickBall: kickBall,
    passToPlayer: passToPlayer,
    passToPoint: passToPoint,
    crossBall: crossBall,
    shootBall: shootBall,
    clearBall: clearBall,
    bestPassTarget: bestPassTarget,
    attemptTackle: attemptTackle,
    startSlide: startSlide,
    stepPlayers: stepPlayers,
    stepBall: stepBall,
    gainPossession: gainPossession,
    switchToNearestDefender: switchToNearestDefender
  };
})();
