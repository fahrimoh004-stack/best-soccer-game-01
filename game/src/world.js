// world.js — builds the match state: both squads, the ball, score, clock and
// stats; also places everyone for kickoff and knows each player's home anchor.
window.HL = window.HL || {};

HL.world = (function () {
  'use strict';

  var CFG = HL.config;
  var R = HL.random;

  function makePlayer(teamIndex, rosterEntry, id) {
    var team = CFG.TEAMS[teamIndex];
    // Away anchors mirror the home formation so the sides face each other.
    var mirror = teamIndex === 0 ? 1 : -1;
    return {
      id: id,
      team: teamIndex,
      role: rosterEntry.role,
      number: rosterEntry.number,
      name: rosterEntry.name,
      skin: rosterEntry.skin,
      hair: rosterEntry.hair,
      anchor: { x: rosterEntry.ax * mirror, y: rosterEntry.ay * mirror },
      x: rosterEntry.ax * mirror,
      y: rosterEntry.ay * mirror,
      vx: 0,
      vy: 0,
      facing: team.attackDir > 0 ? 0 : Math.PI,
      runPhase: R.range(0, Math.PI * 2),
      stamina: 100,
      exhausted: false,
      state: 'play', // play | down | dive | celebrate
      stateT: 0,
      kickCooldown: 0,
      tackleCooldown: 0,
      slideCooldown: 0,
      thinkT: R.range(0, 0.2),
      desiredVx: 0,
      desiredVy: 0,
      faceTarget: null, // angle to face while standing (defenders, GK)
      ai: {
        tx: 0, ty: 0,       // current movement target
        speedScale: 1,
        holdT: 0,           // how long an AI carrier has held the ball
        decision: null,     // pending carrier decision
        diveT: 0,
        distributeT: 0
      }
    };
  }

  function makeBall() {
    return {
      x: 0, y: 0,
      vx: 0, vy: 0,
      z: 0, vz: 0,
      owner: null,        // player object or null when loose
      lastTouch: 0,       // team index that touched it last
      passTargetId: -1,   // intended receiver gets a softer first touch
      shotBy: null,       // player whose shot is in flight (for stats/ticker)
      trail: [],
      spin: 0,
      dead: false         // true once a goal/out decision has been made
    };
  }

  function createMatch(options) {
    var players = [];
    var id = 0;
    for (var t = 0; t < 2; t++) {
      var roster = CFG.TEAMS[t].roster;
      for (var i = 0; i < roster.length; i++) {
        players.push(makePlayer(t, roster[i], id++));
      }
    }

    var state = {
      mode: 'title', // title | countdown | play | goal | restart | fulltime
      paused: false,
      frozen: false, // screenshot scenes render one composed frame
      shotScene: null,
      menu: { row: 0, lengthIdx: 1, diffIdx: 1 },
      options: {
        matchLength: options && options.matchLength ? options.matchLength : 120,
        difficulty: options && options.difficulty ? options.difficulty : 'pro'
      },
      players: players,
      ball: makeBall(),
      score: [0, 0],
      clock: 0,          // real seconds of play elapsed
      time: 0,           // animation clock, always advances (unless frozen)
      stats: {
        shots: [0, 0],
        onTarget: [0, 0],
        possession: [0, 0],
        corners: [0, 0],
        saves: [0, 0]
      },
      controlledId: -1,
      charge: null,      // { t, viaMouse } while a shot is being charged
      ticker: { text: '', t: 0 },
      banner: null,      // { title, sub, t, dur }
      excitement: 0.25,  // crowd energy 0..1
      confetti: [],
      netBulge: { side: 0, t: 0, y: 0 },
      restart: null,     // { type, team, x, y, t }
      countdownT: 0,
      goalT: 0,
      kickoffTeam: 0,
      lastScorer: null,
      switchCooldown: 0,
      hintT: 24,         // seconds the controls hint stays on screen
      fullTimeGrace: 0
    };

    placeForKickoff(state, 0);
    return state;
  }

  // Everyone back to formation; the kickoff team's centre-forward takes the
  // ball on the centre spot, opponents in their own half.
  function placeForKickoff(state, kickoffTeam) {
    var ball = state.ball;
    ball.x = 0;
    ball.y = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.owner = null;
    ball.passTargetId = -1;
    ball.shotBy = null;
    ball.trail.length = 0;
    ball.dead = false;

    var taker = null;
    state.players.forEach(function (p) {
      p.x = p.anchor.x;
      p.y = p.anchor.y;
      p.vx = 0;
      p.vy = 0;
      p.state = 'play';
      p.stateT = 0;
      p.kickCooldown = 0;
      p.tackleCooldown = 0;
      p.slideCooldown = 0;
      p.ai.holdT = 0;
      p.ai.decision = null;
      p.facing = CFG.TEAMS[p.team].attackDir > 0 ? 0 : Math.PI;

      if (p.team === kickoffTeam && p.role === 'FWD' && !taker) {
        taker = p;
      }
      // Keep everyone honest: nobody starts in the wrong half.
      if (p.team === 0 && p.x > -6 && p !== taker) p.x = -6 - Math.abs(p.anchor.y) * 0.05;
      if (p.team === 1 && p.x < 6) p.x = 6 + Math.abs(p.anchor.y) * 0.05;
    });

    if (taker) {
      taker.x = -CFG.TEAMS[kickoffTeam].attackDir * 4;
      taker.y = 0;
      ball.owner = taker;
      ball.lastTouch = kickoffTeam;
      ball.x = taker.x + CFG.TEAMS[kickoffTeam].attackDir * 14;
      ball.y = 0;
    }
    state.kickoffTeam = kickoffTeam;
  }

  function playerById(state, id) {
    for (var i = 0; i < state.players.length; i++) {
      if (state.players[i].id === id) return state.players[i];
    }
    return null;
  }

  function controlledPlayer(state) {
    return playerById(state, state.controlledId);
  }

  function teamPlayers(state, team) {
    return state.players.filter(function (p) { return p.team === team; });
  }

  function goalkeeper(state, team) {
    for (var i = 0; i < state.players.length; i++) {
      var p = state.players[i];
      if (p.team === team && p.role === 'GK') return p;
    }
    return null;
  }

  // The goal a team attacks / defends, as an x coordinate.
  function attackingGoalX(team) {
    return CFG.TEAMS[team].attackDir * CFG.PITCH.halfW;
  }

  function defendingGoalX(team) {
    return -CFG.TEAMS[team].attackDir * CFG.PITCH.halfW;
  }

  // Formation anchor shifted by where the ball is, so the whole side breathes
  // up and down the pitch as a unit. Forwards push higher when their team has
  // the ball; defenders drop goal-side when it does not.
  function shiftedAnchor(state, player) {
    var ball = state.ball;
    var teamHasBall = ball.owner && ball.owner.team === player.team;
    var shiftX = ball.x * 0.34;
    var shiftY = ball.y * 0.22;
    if (player.role === 'FWD') shiftX += teamHasBall ? CFG.TEAMS[player.team].attackDir * 55 : 0;
    if (player.role === 'DEF') shiftX -= teamHasBall ? 0 : CFG.TEAMS[player.team].attackDir * 30;
    if (player.role === 'GK') {
      return {
        x: defendingGoalX(player.team) + CFG.TEAMS[player.team].attackDir * 34,
        y: R.clamp(ball.y * 0.45, -70, 70)
      };
    }
    return {
      x: R.clamp(player.anchor.x + shiftX, -CFG.PITCH.halfW + 24, CFG.PITCH.halfW - 24),
      y: R.clamp(player.anchor.y + shiftY, -CFG.PITCH.halfH + 22, CFG.PITCH.halfH - 22)
    };
  }

  function setTicker(state, text) {
    state.ticker.text = text;
    state.ticker.t = 3.4;
  }

  function setBanner(state, title, sub, dur) {
    state.banner = { title: title, sub: sub || '', t: 0, dur: dur || 2.4 };
  }

  // Match clock as displayed: real seconds scaled onto a 90-minute match.
  function clockText(state) {
    var totalMatchSeconds = (state.clock / state.options.matchLength) * 90 * 60;
    totalMatchSeconds = Math.min(totalMatchSeconds, 90 * 60);
    var m = Math.floor(totalMatchSeconds / 60);
    var s = Math.floor(totalMatchSeconds % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  return {
    createMatch: createMatch,
    placeForKickoff: placeForKickoff,
    playerById: playerById,
    controlledPlayer: controlledPlayer,
    teamPlayers: teamPlayers,
    goalkeeper: goalkeeper,
    attackingGoalX: attackingGoalX,
    defendingGoalX: defendingGoalX,
    shiftedAnchor: shiftedAnchor,
    setTicker: setTicker,
    setBanner: setBanner,
    clockText: clockText
  };
})();
