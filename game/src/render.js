// render.js — draws the floodlit harbour ground: stands and crowd, sponsor
// boards, striped pitch with full markings, goals with rippling nets, the
// players in their kits, the ball with its shadow and trail, and confetti.
window.HL = window.HL || {};

HL.render = (function () {
  'use strict';

  var CFG = HL.config;
  var R = HL.random;
  var PITCH = CFG.PITCH;
  var GOAL = CFG.GOAL;

  function toScreenX(x) { return PITCH.centreX + x; }
  function toScreenY(y) { return PITCH.centreY + y; }

  // ------------------------------------------------------------- the crowd
  // Precomputed once with a fixed seed: the same faces every night.
  var crowd = [];
  (function buildCrowd() {
    var rng = R.makeRng(20261207);
    var palette = [
      '#334155', '#475569', '#64748b', '#7c5c48', '#5b4a68', '#3f5a52',
      '#6b4a4a', '#4a5a7c', '#8a7a5c', '#14b8a6', '#be123c', '#f59e0b',
      '#e2e8f0', '#94a3b8', '#365314', '#713f12'
    ];
    function addBand(x0, y0, x1, y1, stepX, stepY) {
      for (var y = y0; y <= y1; y += stepY) {
        var offset = ((y / stepY) % 2) * stepX * 0.5;
        for (var x = x0 + offset; x <= x1; x += stepX) {
          crowd.push({
            x: x + (rng() - 0.5) * 3,
            y: y + (rng() - 0.5) * 2.5,
            r: 2.4 + rng() * 1.1,
            colour: palette[Math.floor(rng() * palette.length)],
            phase: rng() * Math.PI * 2,
            skin: rng() < 0.5 ? '#c68863' : '#8a5a3b'
          });
        }
      }
    }
    addBand(14, 14, 1266, 72, 12.5, 11);      // far stand
    addBand(14, 682, 1266, 710, 12.5, 11);    // near stand
    addBand(12, 92, 58, 664, 12.5, 11);       // west end (behind home goal)
    addBand(1222, 92, 1268, 664, 12.5, 11);   // east end
  })();

  function drawStands(ctx, state) {
    // Night sky / stadium shell.
    var sky = ctx.createLinearGradient(0, 0, 0, CFG.VIEW_H);
    sky.addColorStop(0, '#0a1128');
    sky.addColorStop(0.5, '#101a38');
    sky.addColorStop(1, '#0a1128');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);

    // Stand terraces.
    ctx.fillStyle = '#16213f';
    ctx.fillRect(0, 0, CFG.VIEW_W, 84);
    ctx.fillRect(0, 674, CFG.VIEW_W, 46);
    ctx.fillRect(0, 84, 70, 590);
    ctx.fillRect(1210, 84, 70, 590);
    ctx.strokeStyle = 'rgba(148,163,184,0.14)';
    ctx.lineWidth = 1;
    for (var y = 20; y < 84; y += 11) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CFG.VIEW_W, y); ctx.stroke();
    }

    // The crowd itself: a gentle sway that becomes bouncing on a goal.
    var bounceAmp = 0.5 + state.excitement * 3.4;
    var t = state.time;
    for (var i = 0; i < crowd.length; i++) {
      var fan = crowd[i];
      var bounce = Math.abs(Math.sin(t * (2.2 + state.excitement * 3.4) + fan.phase)) * bounceAmp;
      ctx.fillStyle = fan.colour;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - bounce, fan.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fan.skin;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - bounce - fan.r - 1.1, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    drawFascia(ctx);
  }

  function drawFascia(ctx) {
    // League name running along the far stand, above the sponsor boards.
    ctx.fillStyle = '#0d1730';
    ctx.fillRect(70, 74, 1140, 16);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 12px ' + CFG.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var label = 'N I G H T   H A R B O U R   L E A G U E';
    ctx.fillText(label, 640, 82.5);
    ctx.fillStyle = 'rgba(251,191,36,0.55)';
    ctx.fillText('★', 300, 82.5);
    ctx.fillText('★', 980, 82.5);
  }

  function drawBoards(ctx) {
    // Sponsor hoardings along both touchlines.
    var sponsors = CFG.SPONSORS;
    var boardW = 1140 / sponsors.length;
    var colours = ['#0f766e', '#7f1d2d', '#1e3a5f', '#713f12', '#14532d', '#3b2f63'];
    ctx.font = '800 13px ' + CFG.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < sponsors.length; i++) {
      var x = 70 + i * boardW;
      ctx.fillStyle = colours[i % colours.length];
      ctx.fillRect(x + 1, 92, boardW - 2, 15);
      ctx.fillRect(x + 1, 649, boardW - 2, 15);
      ctx.fillStyle = 'rgba(248,250,252,0.94)';
      ctx.fillText(sponsors[i], x + boardW / 2, 100);
      ctx.fillText(sponsors[(i + 3) % sponsors.length], x + boardW / 2, 657);
    }
  }

  function drawFloodlights(ctx) {
    var pylons = [
      { x: 64, y: 62 }, { x: 1216, y: 62 },
      { x: 64, y: 658 }, { x: 1216, y: 658 }
    ];
    pylons.forEach(function (p) {
      // Glow pool.
      var glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 175);
      glow.addColorStop(0, 'rgba(255,240,200,0.36)');
      glow.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - 175, p.y - 175, 350, 350);
      // Mast and lamp bank.
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 16);
      ctx.lineTo(p.x, p.y - 8);
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(p.x - 15, p.y - 20, 30, 13);
      ctx.fillStyle = '#fef9c3';
      for (var r = 0; r < 2; r++) {
        for (var c = 0; c < 4; c++) {
          ctx.beginPath();
          ctx.arc(p.x - 10.5 + c * 7, p.y - 16.5 + r * 6, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }

  // ------------------------------------------------------------------ pitch

  function drawPitch(ctx) {
    var left = toScreenX(-PITCH.halfW);
    var top = toScreenY(-PITCH.halfH);
    var w = PITCH.halfW * 2;
    var h = PITCH.halfH * 2;

    // Apron around the playing surface.
    ctx.fillStyle = '#14532d';
    ctx.fillRect(left - 26, top - 16, w + 52, h + 32);

    // Mown stripes.
    var stripes = 14;
    var stripeW = w / stripes;
    for (var i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1e7d46' : '#1a6e3e';
      ctx.fillRect(left + i * stripeW, top, stripeW + 1, h);
    }

    // Floodlit sheen: bright in the middle, falling away at the edges.
    var sheen = ctx.createRadialGradient(640, 378, 120, 640, 378, 760);
    sheen.addColorStop(0, 'rgba(255,250,220,0.13)');
    sheen.addColorStop(0.65, 'rgba(255,250,220,0.02)');
    sheen.addColorStop(1, 'rgba(2,20,10,0.20)');
    ctx.fillStyle = sheen;
    ctx.fillRect(left, top, w, h);

    drawMarkings(ctx, left, top, w, h);
  }

  function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawMarkings(ctx, left, top, w, h) {
    var cx = PITCH.centreX;
    var cy = PITCH.centreY;
    ctx.strokeStyle = 'rgba(248,250,252,0.92)';
    ctx.fillStyle = 'rgba(248,250,252,0.92)';
    ctx.lineWidth = 3;

    ctx.strokeRect(left, top, w, h);                    // boundary
    line(ctx, cx, top, cx, top + h);                    // halfway
    ctx.beginPath();
    ctx.arc(cx, cy, PITCH.centreCircleR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    [-1, 1].forEach(function (side) {
      var goalLineX = cx + side * PITCH.halfW;
      var boxX = goalLineX - side * PITCH.boxDepth;
      var sixX = goalLineX - side * PITCH.sixDepth;
      // Penalty box and six-yard box.
      ctx.strokeRect(Math.min(goalLineX, boxX), cy - PITCH.boxHalfW,
        PITCH.boxDepth, PITCH.boxHalfW * 2);
      ctx.strokeRect(Math.min(goalLineX, sixX), cy - PITCH.sixHalfW,
        PITCH.sixDepth, PITCH.sixHalfW * 2);
      // Penalty spot and arc.
      var spotX = goalLineX - side * PITCH.penaltySpot;
      ctx.beginPath();
      ctx.arc(spotX, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      var arcR = 74;
      var start = side > 0 ? Math.PI * 0.72 : -Math.PI * 0.28;
      var end = side > 0 ? Math.PI * 1.28 : Math.PI * 0.28;
      ctx.arc(spotX, cy, arcR, start, end);
      ctx.stroke();
    });

    // Corner arcs.
    var corners = [
      { x: left, y: top, a: 0 },
      { x: left + w, y: top, a: Math.PI / 2 },
      { x: left + w, y: top + h, a: Math.PI },
      { x: left, y: top + h, a: Math.PI * 1.5 }
    ];
    corners.forEach(function (c) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, PITCH.cornerArcR, c.a, c.a + Math.PI / 2);
      ctx.stroke();
      // Corner flag.
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      line(ctx, c.x, c.y, c.x, c.y - 13);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 13);
      ctx.lineTo(c.x + (c.x < 640 ? 9 : -9), c.y - 10);
      ctx.lineTo(c.x, c.y - 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(248,250,252,0.92)';
      ctx.fillStyle = 'rgba(248,250,252,0.92)';
      ctx.lineWidth = 3;
    });
  }

  // ------------------------------------------------------------------ goals

  function drawGoal(ctx, state, side) {
    // side: -1 left goal, +1 right goal.
    var lineX = toScreenX(side * PITCH.halfW);
    var backX = toScreenX(side * (PITCH.halfW + GOAL.depth));
    var topY = toScreenY(-GOAL.halfMouth);
    var botY = toScreenY(GOAL.halfMouth);

    var bulge = 0;
    var bulgeY = 0;
    if (state.netBulge.side === side && state.netBulge.t > 0) {
      bulge = Math.sin(state.netBulge.t * Math.PI) * 15;
      bulgeY = toScreenY(state.netBulge.y);
    }
    function bulgeAt(y) {
      if (!bulge) return 0;
      var d = (y - bulgeY) / 40;
      return side * bulge * Math.exp(-d * d);
    }

    // Net shadow and mesh.
    ctx.fillStyle = 'rgba(2,12,6,0.35)';
    ctx.fillRect(Math.min(lineX, backX), topY, GOAL.depth, GOAL.halfMouth * 2);
    ctx.strokeStyle = 'rgba(226,232,240,0.5)';
    ctx.lineWidth = 1;
    var i, x, y;
    // Vertical mesh lines (sampled so the bulge can bend them).
    for (i = 0; i <= 4; i++) {
      x = lineX + (backX - lineX) * (i / 4);
      ctx.beginPath();
      for (y = topY; y <= botY; y += 8) {
        var bx = x + bulgeAt(y) * (i / 4);
        if (y === topY) ctx.moveTo(bx, y); else ctx.lineTo(bx, y);
      }
      ctx.stroke();
    }
    // Horizontal mesh lines.
    for (y = topY; y <= botY; y += 11) {
      ctx.beginPath();
      ctx.moveTo(lineX, y);
      ctx.lineTo(backX + bulgeAt(y), y);
      ctx.stroke();
    }
    // Back frame.
    ctx.strokeStyle = 'rgba(203,213,225,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (y = topY; y <= botY; y += 8) {
      var fx = backX + bulgeAt(y);
      if (y === topY) ctx.moveTo(fx, y); else ctx.lineTo(fx, y);
    }
    ctx.stroke();
    line(ctx, lineX, topY, backX, topY);
    line(ctx, lineX, botY, backX, botY);

    // Crossbar and posts.
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    line(ctx, lineX, topY, lineX, botY);
    [topY, botY].forEach(function (py) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(lineX + 2, py + 3, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lineX, py, GOAL.postR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(100,116,139,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  // ---------------------------------------------------------------- players

  function drawPlayerShadow(ctx, p) {
    ctx.fillStyle = 'rgba(2,16,8,0.38)';
    ctx.beginPath();
    ctx.ellipse(toScreenX(p.x) + 3, toScreenY(p.y) + 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(ctx, state, p) {
    var team = CFG.TEAMS[p.team];
    var shirt = p.role === 'GK' ? team.gkShirt : team.shirt;
    var shirtDark = p.role === 'GK' ? '#a16207' : team.shirtDark;
    if (p.team === 1 && p.role === 'GK') shirtDark = '#4c1d95';
    var shorts = p.role === 'GK' ? team.gkShorts : team.shorts;
    var x = toScreenX(p.x);
    var y = toScreenY(p.y);
    var speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    var fx = Math.cos(p.facing);
    var fy = Math.sin(p.facing);
    var px = -fy; // perpendicular
    var py = fx;
    var bob = speed > 30 ? Math.abs(Math.sin(p.runPhase)) * 2.2 : 0;
    var swing = speed > 30 ? Math.sin(p.runPhase) * 8 : 0;

    // Controlled-player ring and marker.
    if (p.id === state.controlledId && state.mode !== 'title') {
      var pulse = 1 + Math.sin(state.time * 5) * 0.07;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(x, y + 12, 16 * pulse, 7 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      var markerY = y - 34 + Math.sin(state.time * 5) * 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 6, markerY);
      ctx.lineTo(x + 6, markerY);
      ctx.lineTo(x, markerY + 8);
      ctx.closePath();
      ctx.fill();
    }

    if (p.state === 'down') {
      // On the turf: body stretched along the facing, legs trailing.
      ctx.strokeStyle = team.socks;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      line(ctx, x - fx * 4, y + 4, x - fx * 20 + px * 4, y + 4 - fy * 16 + py * 4);
      line(ctx, x - fx * 4, y + 6, x - fx * 19 - px * 4, y + 6 - fy * 15 - py * 4);
      ctx.fillStyle = shorts;
      ctx.beginPath();
      ctx.ellipse(x - fx * 3, y + 3, 10, 7, p.facing, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.ellipse(x + fx * 6, y, 12, 8.5, p.facing, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.skin;
      ctx.beginPath();
      ctx.arc(x + fx * 18, y - fy * 2, 5.4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (p.state === 'dive') {
      // Keeper at full stretch toward the ball.
      var diveDirY = p.vy >= 0 ? 1 : -1;
      ctx.strokeStyle = team.socks;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      line(ctx, x, y + 4, x - fx * 14, y + 4 - diveDirY * 12);
      line(ctx, x, y + 6, x - fx * 10, y + 6 - diveDirY * 17);
      ctx.fillStyle = shirt;
      ctx.beginPath();
      ctx.ellipse(x, y - diveDirY * 4, 10, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shirt;
      ctx.lineWidth = 5.5;
      line(ctx, x + px * 6, y - diveDirY * 8, x + px * 10, y - diveDirY * 26);
      line(ctx, x - px * 6, y - diveDirY * 8, x - px * 4, y - diveDirY * 27);
      // Gloves.
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(x + px * 10, y - diveDirY * 27, 4, 0, Math.PI * 2);
      ctx.arc(x - px * 4, y - diveDirY * 28, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.skin;
      ctx.beginPath();
      ctx.arc(x, y - diveDirY * 15, 5.4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    var celebrate = p.state === 'celebrate';
    var jump = celebrate ? Math.abs(Math.sin(state.time * 7 + p.id)) * 7 : 0;
    var baseY = y - bob - jump;

    // Legs with socks and boots, swinging as he runs.
    ctx.lineCap = 'round';
    var hipY = baseY + 7;
    var foot1X = x + px * 4.5 + fx * swing;
    var foot1Y = baseY + 15 + fy * swing * 0.7;
    var foot2X = x - px * 4.5 - fx * swing;
    var foot2Y = baseY + 15 - fy * swing * 0.7;
    if (celebrate) {
      foot1Y = baseY + 14; foot2Y = baseY + 14;
      foot1X = x + 5; foot2X = x - 5;
    }
    ctx.strokeStyle = team.socks;
    ctx.lineWidth = 5;
    line(ctx, x + px * 4, hipY, foot1X, foot1Y);
    line(ctx, x - px * 4, hipY, foot2X, foot2Y);
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(foot1X, foot1Y, 3.2, 0, Math.PI * 2);
    ctx.arc(foot2X, foot2Y, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Shorts.
    ctx.fillStyle = shorts;
    ctx.beginPath();
    ctx.ellipse(x, baseY + 5, 9.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arms: swinging opposite the legs, or thrown skyward in celebration.
    ctx.strokeStyle = shirtDark;
    ctx.lineWidth = 5;
    if (celebrate) {
      line(ctx, x + 8, baseY - 4, x + 15, baseY - 19);
      line(ctx, x - 8, baseY - 4, x - 15, baseY - 19);
      ctx.fillStyle = p.skin;
      ctx.beginPath();
      ctx.arc(x + 15, baseY - 20, 3.4, 0, Math.PI * 2);
      ctx.arc(x - 15, baseY - 20, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      var armSwing = speed > 30 ? Math.sin(p.runPhase) * 6 : 0;
      line(ctx, x + px * 9, baseY - 3, x + px * 12 - fx * armSwing, baseY + 5 - fy * armSwing);
      line(ctx, x - px * 9, baseY - 3, x - px * 12 + fx * armSwing, baseY + 5 + fy * armSwing);
      if (p.role === 'GK') {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(x + px * 12 - fx * armSwing, baseY + 5 - fy * armSwing, 3.8, 0, Math.PI * 2);
        ctx.arc(x - px * 12 + fx * armSwing, baseY + 5 + fy * armSwing, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Torso with trim band and shirt number.
    var torsoX = x + fx * 1.6;
    var torsoY = baseY - 3;
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(torsoX, torsoY, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(2,20,12,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(torsoX, torsoY, 8.6, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px ' + CFG.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), torsoX, torsoY - 0.5);

    // Head with hair, leaning into the run.
    var headX = x + fx * 3;
    var headY = baseY - 15.5;
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(headX, headY, 5.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.arc(headX - fx * 1.2, headY - 1.6, 5.2, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
  }

  // ------------------------------------------------------------------- ball

  function drawBall(ctx, state) {
    var ball = state.ball;

    // Motion trail behind a struck ball.
    ball.trail.forEach(function (t) {
      ctx.fillStyle = 'rgba(248,250,252,' + (t.life * 0.28) + ')';
      ctx.beginPath();
      ctx.arc(toScreenX(t.x), toScreenY(t.y) - t.z * 0.55,
        CFG.BALL.radius * (0.5 + t.life * 0.5), 0, Math.PI * 2);
      ctx.fill();
    });

    // Shadow separates from the ball as it rises.
    var shadowScale = 1 - Math.min(0.45, ball.z * 0.008);
    ctx.fillStyle = 'rgba(2,16,8,' + (0.4 - Math.min(0.2, ball.z * 0.004)) + ')';
    ctx.beginPath();
    ctx.ellipse(toScreenX(ball.x) + ball.z * 0.32, toScreenY(ball.y) + 6 + ball.z * 0.16,
      8 * shadowScale, 3.6 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    var bx = toScreenX(ball.x);
    var by = toScreenY(ball.y) - ball.z * 0.55;
    var r = CFG.BALL.radius * (1 + ball.z * 0.013);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(71,85,105,0.9)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Pentagon patches rotating with the spin.
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    for (var i = 0; i < 5; i++) {
      var a = ball.spin + i * (Math.PI * 2 / 5);
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r * 0.72, by + Math.sin(a) * r * 0.72, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
    // Highlight so it reads at speed.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(bx - r * 0.34, by - r * 0.38, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawConfetti(ctx, state) {
    state.confetti.forEach(function (c) {
      var x = toScreenX(c.x);
      var y = toScreenY(c.y);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.fillStyle = c.colour;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  function drawVignette(ctx) {
    var v = ctx.createRadialGradient(640, 378, 420, 640, 378, 860);
    v.addColorStop(0, 'rgba(3,6,18,0)');
    v.addColorStop(1, 'rgba(3,6,18,0.44)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
  }

  // ------------------------------------------------------------------- entry

  function draw(ctx, state) {
    drawStands(ctx, state);
    drawPitch(ctx);
    drawBoards(ctx);       // over the apron edge, clear of the lines
    drawFloodlights(ctx);  // glow spills onto the corners
    drawGoal(ctx, state, -1);
    drawGoal(ctx, state, 1);

    var sorted = state.players.slice().sort(function (a, b) { return a.y - b.y; });
    sorted.forEach(function (p) { drawPlayerShadow(ctx, p); });
    // Ball shadow sits under players; the ball itself draws in y order.
    var ballDrawn = false;
    sorted.forEach(function (p) {
      if (!ballDrawn && state.ball.y < p.y) {
        drawBall(ctx, state);
        ballDrawn = true;
      }
      drawPlayer(ctx, state, p);
    });
    if (!ballDrawn) drawBall(ctx, state);

    drawConfetti(ctx, state);
    drawVignette(ctx);
  }

  return {
    draw: draw,
    toScreenX: toScreenX,
    toScreenY: toScreenY
  };
})();
