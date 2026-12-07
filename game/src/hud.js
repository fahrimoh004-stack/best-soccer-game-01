// hud.js — everything drawn over the match: the broadcast scoreboard bug,
// stamina bar, event ticker, goal banner, shot-charge meter, and the title,
// pause and full-time screens.
window.HL = window.HL || {};

HL.hud = (function () {
  'use strict';

  var CFG = HL.config;
  var R = HL.random;

  // Clickable regions on the title screen (match.js reads these).
  var titleLayout = {
    lengthRow: { x: 440, y: 404, w: 400, h: 42 },
    diffRow: { x: 440, y: 452, w: 400, h: 42 },
    startBtn: { x: 490, y: 508, w: 300, h: 52 }
  };

  function roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(8,14,32,0.88)';
    roundedRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // ------------------------------------------------------------- scoreboard

  function drawScoreboard(ctx, state) {
    var x = 18;
    var y = 14;
    var home = CFG.TEAMS[0];
    var away = CFG.TEAMS[1];

    ctx.fillStyle = 'rgba(6,10,24,0.86)';
    roundedRect(ctx, x, y, 330, 46, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Kit chips.
    ctx.fillStyle = home.shirt;
    roundedRect(ctx, x + 10, y + 11, 24, 24, 5);
    ctx.fill();
    ctx.fillStyle = away.shirt;
    roundedRect(ctx, x + 216, y + 11, 24, 24, 5);
    ctx.fill();

    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 20px ' + CFG.FONT;
    ctx.textAlign = 'left';
    ctx.fillText(home.short, x + 41, y + 24);
    ctx.textAlign = 'right';
    ctx.fillText(away.short, x + 209, y + 24);

    ctx.textAlign = 'center';
    ctx.font = '900 26px ' + CFG.FONT;
    ctx.fillText(state.score[0] + '–' + state.score[1], x + 131, y + 24);

    // Clock box.
    ctx.fillStyle = '#fbbf24';
    roundedRect(ctx, x + 250, y + 8, 68, 30, 7);
    ctx.fill();
    ctx.fillStyle = '#1c1403';
    ctx.font = '900 19px ' + CFG.FONT;
    ctx.fillText(HL.world.clockText(state), x + 284, y + 24);

    drawStamina(ctx, state, x + 2, y + 54);
  }

  function drawStamina(ctx, state, x, y) {
    var controlled = HL.world.controlledPlayer(state);
    if (!controlled) return;
    var w = 196;
    ctx.fillStyle = 'rgba(6,10,24,0.72)';
    roundedRect(ctx, x, y, w + 64, 20, 7);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 10.5px ' + CFG.FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAMINA', x + 9, y + 10.5);
    ctx.fillStyle = 'rgba(148,163,184,0.35)';
    roundedRect(ctx, x + 58, y + 5, w - 58, 10, 5);
    ctx.fill();
    var frac = controlled.stamina / 100;
    ctx.fillStyle = controlled.exhausted ? '#ef4444'
      : frac > 0.35 ? '#2dd4bf' : '#f59e0b';
    if (frac > 0.01) {
      roundedRect(ctx, x + 58, y + 5, (w - 58) * frac, 10, 5);
      ctx.fill();
    }
  }

  function drawTopRight(ctx, state) {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(6,10,24,0.72)';
    roundedRect(ctx, CFG.VIEW_W - 176, 14, 158, 34, 9);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 13px ' + CFG.FONT;
    var diff = CFG.DIFFICULTIES[state.options.difficulty].label;
    var len = state.options.matchLength / 60;
    ctx.fillText(diff + '  ·  ' + len + ' min', CFG.VIEW_W - 56, 32);
    ctx.font = '700 15px ' + CFG.FONT;
    ctx.fillText(HL.audio.isMuted() ? '✕' : '♪', CFG.VIEW_W - 34, 32);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px ' + CFG.FONT;
    ctx.fillText('M', CFG.VIEW_W - 34, 52);
  }

  // ----------------------------------------------------------------- ticker

  function drawTicker(ctx, state) {
    if (state.ticker.t <= 0 || !state.ticker.text) return;
    var alpha = Math.min(1, state.ticker.t / 0.5);
    ctx.font = '700 16.5px ' + CFG.FONT;
    var textW = ctx.measureText(state.ticker.text).width;
    var w = textW + 44;
    var x = 18;
    var y = CFG.VIEW_H - 46;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(6,10,24,0.88)';
    roundedRect(ctx, x, y, w, 34, 9);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(x, y + 6, 5, 22);
    ctx.fillStyle = '#f1f5f9';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.ticker.text, x + 18, y + 18);
    ctx.globalAlpha = 1;
  }

  function drawControlsHint(ctx, state) {
    if (state.mode !== 'play' || state.hintT <= 0) return;
    var alpha = Math.min(0.92, state.hintT / 3);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(6,10,24,0.78)';
    roundedRect(ctx, CFG.VIEW_W - 486, CFG.VIEW_H - 46, 468, 34, 9);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 13.5px ' + CFG.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WASD move · Shift sprint · J pass · K through · hold L shoot · Q switch',
      CFG.VIEW_W - 252, CFG.VIEW_H - 28);
    ctx.globalAlpha = 1;
  }

  // ----------------------------------------------------------------- banner

  function drawBanner(ctx, state) {
    var banner = state.banner;
    if (!banner) return;
    var t = banner.t;
    var scale = t < 0.28 ? 0.6 + (t / 0.28) * 0.48 : 1.08 - Math.min(0.08, (t - 0.28) * 0.1);
    var alpha = banner.dur > 900 ? 1 : Math.min(1, (banner.dur - t) / 0.45);
    if (alpha <= 0) return;

    ctx.save();
    ctx.translate(640, 292);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.max(0, alpha);

    // Ribbon behind the words.
    ctx.fillStyle = 'rgba(6,10,24,0.82)';
    roundedRect(ctx, -292, -62, 584, 124, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.85)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 74px ' + CFG.FONT;
    ctx.shadowColor = 'rgba(251,191,36,0.55)';
    ctx.shadowBlur = 26;
    ctx.fillText(banner.title, 0, -16);
    ctx.shadowBlur = 0;
    if (banner.sub) {
      ctx.fillStyle = '#f1f5f9';
      ctx.font = '700 23px ' + CFG.FONT;
      ctx.fillText(banner.sub, 0, 38);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ charge meter

  function drawCharge(ctx, state) {
    if (!state.charge) return;
    var player = HL.world.controlledPlayer(state);
    if (!player) return;
    var level = R.clamp(state.charge.t / 0.75, 0, 1);
    var x = HL.render.toScreenX(player.x);
    var y = HL.render.toScreenY(player.y);

    // Aim arrow growing with the charge.
    var angle;
    if (state.charge.viaMouse) {
      var mw = HL.input.mouseWorld();
      angle = Math.atan2(mw.y - player.y, mw.x - player.x);
    } else {
      var axis = HL.input.axis();
      angle = (axis.x !== 0 || axis.y !== 0)
        ? Math.atan2(axis.y, axis.x) : player.facing;
    }
    var len = 34 + level * 66;
    ctx.strokeStyle = level > 0.85 ? '#ef4444' : '#fbbf24';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * 20, y + Math.sin(angle) * 20);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * (len + 4), y + Math.sin(angle) * (len + 4), 4.4, 0, Math.PI * 2);
    ctx.fill();

    // Power bar above the player's head.
    var w = 52;
    ctx.fillStyle = 'rgba(6,10,24,0.8)';
    roundedRect(ctx, x - w / 2, y - 46, w, 9, 4.5);
    ctx.fill();
    var grad = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    grad.addColorStop(0, '#2dd4bf');
    grad.addColorStop(0.65, '#fbbf24');
    grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad;
    if (level > 0.02) {
      roundedRect(ctx, x - w / 2 + 1.5, y - 44.5, (w - 3) * level, 6, 3);
      ctx.fill();
    }
  }

  // ------------------------------------------------------------ title screen

  function drawKitBadge(ctx, x, y, team, scale) {
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(x, y, 26 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3 * scale;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + Math.round(17 * scale) + 'px ' + CFG.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.short, x, y + 1);
  }

  function menuRow(ctx, rect, label, value, selected) {
    ctx.fillStyle = selected ? 'rgba(251,191,36,0.2)' : 'rgba(15,23,42,0.65)';
    roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#fbbf24' : 'rgba(148,163,184,0.4)';
    ctx.lineWidth = selected ? 2.2 : 1.2;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 16px ' + CFG.FONT;
    ctx.textAlign = 'left';
    ctx.fillText(label, rect.x + 22, rect.y + rect.h / 2);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 19px ' + CFG.FONT;
    ctx.textAlign = 'right';
    ctx.fillText('‹  ' + value + '  ›', rect.x + rect.w - 20, rect.y + rect.h / 2);
  }

  function drawTitle(ctx, state) {
    // Dim the ground so the menu reads, keep the derby visible behind it.
    var dim = ctx.createLinearGradient(0, 0, 0, CFG.VIEW_H);
    dim.addColorStop(0, 'rgba(4,8,22,0.82)');
    dim.addColorStop(0.55, 'rgba(4,8,22,0.58)');
    dim.addColorStop(1, 'rgba(4,8,22,0.8)');
    ctx.fillStyle = dim;
    ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 19px ' + CFG.FONT;
    ctx.fillText('T H E   N I G H T   H A R B O U R   L E A G U E   P R E S E N T S', 640, 66);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 86px ' + CFG.FONT;
    ctx.shadowColor = 'rgba(20,184,166,0.65)';
    ctx.shadowBlur = 34;
    ctx.fillText('HARBOUR LIGHTS', 640, 132);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 20px ' + CFG.FONT;
    ctx.fillText('Seven-a-side under the floodlights. Shape the move, beat the press, lift the roof.', 640, 186);

    // The two sides.
    drawKitBadge(ctx, 452, 262, CFG.TEAMS[0], 1.25);
    drawKitBadge(ctx, 828, 262, CFG.TEAMS[1], 1.25);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 24px ' + CFG.FONT;
    ctx.fillText(CFG.TEAMS[0].name, 452, 318);
    ctx.fillText(CFG.TEAMS[1].name, 828, 318);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 15px ' + CFG.FONT;
    ctx.fillText('you · teal & gold', 452, 344);
    ctx.fillText('the ironworks side', 828, 344);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 30px ' + CFG.FONT;
    ctx.fillText('v', 640, 268);

    // Menu.
    var menu = state.menu;
    menuRow(ctx, titleLayout.lengthRow, 'Match length',
      CFG.MATCH_LENGTHS[menu.lengthIdx].label, menu.row === 0);
    menuRow(ctx, titleLayout.diffRow, 'Difficulty',
      CFG.DIFFICULTIES[CFG.DIFFICULTY_KEYS[menu.diffIdx]].label, menu.row === 1);

    var btn = titleLayout.startBtn;
    var btnSelected = menu.row === 2;
    ctx.fillStyle = btnSelected ? '#f59e0b' : '#0d9488';
    roundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fill();
    ctx.strokeStyle = btnSelected ? '#fde68a' : 'rgba(45,212,191,0.7)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px ' + CFG.FONT;
    ctx.fillText('KICK OFF', 640, btn.y + btn.h / 2 + 1);

    // Controls, two neat columns.
    ctx.font = '600 15.5px ' + CFG.FONT;
    ctx.fillStyle = '#e2e8f0';
    var leftLines = [
      'WASD / arrows — move        Shift — sprint',
      'J — pass        K — through-ball',
      'Hold L / Space — charge shot, release to strike'
    ];
    var rightLines = [
      'Defending: J — press & tackle, K — slide',
      'Q / Tab — switch player      P — pause      M — mute',
      'Mouse: click passes, hold & release shoots'
    ];
    ctx.textAlign = 'right';
    leftLines.forEach(function (line, i) {
      ctx.fillText(line, 622, 602 + i * 25);
    });
    ctx.textAlign = 'left';
    rightLines.forEach(function (line, i) {
      ctx.fillText(line, 658, 602 + i * 25);
    });

    ctx.fillStyle = 'rgba(6,10,24,0.82)';
    roundedRect(ctx, 452, 672, 376, 30, 9);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 14.5px ' + CFG.FONT;
    ctx.fillText('↑↓ choose · ←→ change · Enter to kick off', 640, 688);
  }

  // ------------------------------------------------------------- pause screen

  function drawPause(ctx, state) {
    ctx.fillStyle = 'rgba(4,8,22,0.62)';
    ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);
    panel(ctx, 440, 196, 400, 328);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 44px ' + CFG.FONT;
    ctx.fillText('PAUSED', 640, 248);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '700 19px ' + CFG.FONT;
    ctx.fillText(CFG.TEAMS[0].short + '  ' + state.score[0] + ' – ' + state.score[1] +
      '  ' + CFG.TEAMS[1].short + '    ·    ' + HL.world.clockText(state), 640, 296);
    ctx.font = '600 17px ' + CFG.FONT;
    ctx.fillStyle = '#cbd5e1';
    var lines = [
      'P / Esc / Enter — resume',
      'R — restart match',
      'T — back to title',
      'M — ' + (HL.audio.isMuted() ? 'unmute' : 'mute')
    ];
    lines.forEach(function (line, i) {
      ctx.fillText(line, 640, 348 + i * 34);
    });
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px ' + CFG.FONT;
    ctx.fillText('J pass · K through / slide · hold L shoot · Q switch', 640, 498);
  }

  // --------------------------------------------------------- full-time screen

  function statRow(ctx, y, label, homeVal, awayVal, homeFrac) {
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 19px ' + CFG.FONT;
    ctx.textAlign = 'right';
    ctx.fillText(String(homeVal), 470, y);
    ctx.textAlign = 'left';
    ctx.fillText(String(awayVal), 810, y);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 15px ' + CFG.FONT;
    ctx.textAlign = 'center';
    ctx.fillText(label, 640, y);
    // Split bar.
    var barX = 492;
    var barW = 296;
    ctx.fillStyle = CFG.TEAMS[1].shirt;
    roundedRect(ctx, barX, y + 13, barW, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = CFG.TEAMS[0].shirt;
    if (homeFrac > 0.01) {
      roundedRect(ctx, barX, y + 13, barW * R.clamp(homeFrac, 0, 1), 7, 3.5);
      ctx.fill();
    }
  }

  function drawFullTime(ctx, state) {
    var dim = ctx.createLinearGradient(0, 0, 0, CFG.VIEW_H);
    dim.addColorStop(0, 'rgba(4,8,22,0.66)');
    dim.addColorStop(1, 'rgba(4,8,22,0.8)');
    ctx.fillStyle = dim;
    ctx.fillRect(0, 0, CFG.VIEW_W, CFG.VIEW_H);

    panel(ctx, 360, 92, 560, 536);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 52px ' + CFG.FONT;
    ctx.fillText('FULL TIME', 640, 150);

    drawKitBadge(ctx, 478, 228, CFG.TEAMS[0], 1.05);
    drawKitBadge(ctx, 802, 228, CFG.TEAMS[1], 1.05);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 68px ' + CFG.FONT;
    ctx.fillText(state.score[0] + ' – ' + state.score[1], 640, 230);
    ctx.font = '800 19px ' + CFG.FONT;
    ctx.fillText(CFG.TEAMS[0].name, 478, 278);
    ctx.fillText(CFG.TEAMS[1].name, 802, 278);

    var verdict = state.banner ? state.banner.sub : '';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 19px ' + CFG.FONT;
    ctx.fillText(verdict, 640, 314);

    var stats = state.stats;
    var possTotal = stats.possession[0] + stats.possession[1];
    var possHome = possTotal > 0 ? Math.round(stats.possession[0] / possTotal * 100) : 50;
    function frac(pair) {
      var total = pair[0] + pair[1];
      return total > 0 ? pair[0] / total : 0.5;
    }
    statRow(ctx, 356, 'Shots', stats.shots[0], stats.shots[1], frac(stats.shots));
    statRow(ctx, 404, 'On target', stats.onTarget[0], stats.onTarget[1], frac(stats.onTarget));
    statRow(ctx, 452, 'Possession', possHome + '%', (100 - possHome) + '%', possHome / 100);
    statRow(ctx, 500, 'Corners', stats.corners[0], stats.corners[1], frac(stats.corners));
    statRow(ctx, 548, 'Saves', stats.saves[0], stats.saves[1], frac(stats.saves));

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 17px ' + CFG.FONT;
    ctx.fillText('Enter — rematch        T — title', 640, 600);
  }

  // ------------------------------------------------------------------- entry

  function draw(ctx, state) {
    if (state.mode === 'title') {
      drawTitle(ctx, state);
      return;
    }
    drawScoreboard(ctx, state);
    drawTopRight(ctx, state);
    drawCharge(ctx, state);
    drawTicker(ctx, state);
    drawControlsHint(ctx, state);
    if (state.mode === 'fulltime') {
      drawFullTime(ctx, state);
    } else {
      drawBanner(ctx, state);
    }
    if (state.paused) drawPause(ctx, state);
  }

  return {
    draw: draw,
    titleLayout: titleLayout
  };
})();
