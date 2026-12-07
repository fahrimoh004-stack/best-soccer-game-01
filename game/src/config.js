// config.js — every constant of the Night Harbour League in one place:
// pitch geometry, team identities and kits, formations, difficulties, tuning.
window.HL = window.HL || {};

HL.config = (function () {
  'use strict';

  var VIEW_W = 1280;
  var VIEW_H = 720;

  // World coordinates are pitch pixels, origin at the centre spot.
  // x runs goal to goal (-530..530), y runs touchline to touchline (-270..270).
  var PITCH = {
    halfW: 530,
    halfH: 270,
    centreX: 640, // screen position of the centre spot
    centreY: 378,
    centreCircleR: 86,
    boxDepth: 150,
    boxHalfW: 152,
    sixDepth: 56,
    sixHalfW: 82,
    penaltySpot: 108,
    cornerArcR: 13
  };

  var GOAL = {
    halfMouth: 56, // posts sit at y = +/-56
    depth: 30,     // how far the net box reaches behind the line
    barHeight: 30, // ball height (z) above which a shot sails over
    postR: 4.5
  };

  var BALL = {
    radius: 7,
    groundFriction: 0.92, // exponential decay rate per second
    airDrag: 0.12,
    gravity: 700,         // z acceleration, px/s^2
    stopSpeed: 9
  };

  var PLAYER = {
    radius: 11,
    walkSpeed: 208,
    sprintSpeed: 300,
    accel: 1500,
    dribbleSpeedFactor: 0.93,
    sprintDribbleFactor: 0.9,
    staminaDrain: 27,   // per second while sprinting
    staminaRegen: 15,   // per second while not sprinting
    tackleRange: 38,
    slideRange: 34
  };

  // Formation anchors for the home side (attacking +x). The away side mirrors.
  // role, shirt number, surname, anchor x, anchor y, skin tone, hair colour.
  var ROSTER_HOME = [
    { role: 'GK',  number: 1,  name: 'Marlow',   ax: -496, ay: 0,    skin: '#c68863', hair: '#2b2118' },
    { role: 'DEF', number: 2,  name: 'Pike',     ax: -348, ay: -118, skin: '#8a5a3b', hair: '#14100c' },
    { role: 'DEF', number: 5,  name: 'Holloway', ax: -348, ay: 118,  skin: '#e8b48c', hair: '#6b4a2a' },
    { role: 'MID', number: 8,  name: 'Brine',    ax: -148, ay: -158, skin: '#6e4525', hair: '#0d0b09' },
    { role: 'MID', number: 10, name: 'Calloway', ax: -118, ay: 122,  skin: '#d99e73', hair: '#3a2a1a' },
    { role: 'FWD', number: 9,  name: 'Fenn',     ax: 34,   ay: -72,  skin: '#b97a52', hair: '#201812' },
    { role: 'FWD', number: 11, name: 'Sorrel',   ax: 58,   ay: 88,   skin: '#7c4f30', hair: '#100d0a' }
  ];

  var ROSTER_AWAY = [
    { role: 'GK',  number: 1,  name: 'Voss',  ax: -496, ay: 0,    skin: '#e3ac82', hair: '#4a3520' },
    { role: 'DEF', number: 3,  name: 'Kett',  ax: -348, ay: -118, skin: '#5d3d24', hair: '#0c0a08' },
    { role: 'DEF', number: 4,  name: 'Drago', ax: -348, ay: 118,  skin: '#c98a5e', hair: '#241a12' },
    { role: 'MID', number: 6,  name: 'Mirek', ax: -148, ay: -158, skin: '#a06a42', hair: '#171310' },
    { role: 'MID', number: 8,  name: 'Osman', ax: -118, ay: 122,  skin: '#8a5a3b', hair: '#0f0d0b' },
    { role: 'FWD', number: 9,  name: 'Rill',  ax: 34,   ay: -72,  skin: '#d99e73', hair: '#5a4028' },
    { role: 'FWD', number: 10, name: 'Tarn',  ax: 58,   ay: 88,   skin: '#6e4525', hair: '#120f0c' }
  ];

  var TEAMS = [
    {
      name: 'Lantern Rovers',
      short: 'LAN',
      shirt: '#14b8a6',
      shirtDark: '#0b7668',
      trim: '#fbbf24',
      shorts: '#f8fafc',
      socks: '#0b7668',
      gkShirt: '#facc15',
      gkShorts: '#1f2937',
      roster: ROSTER_HOME,
      attackDir: 1 // home attacks +x (right-hand goal)
    },
    {
      name: 'Ironbridge United',
      short: 'IRN',
      shirt: '#be123c',
      shirtDark: '#7f1d2d',
      trim: '#f8fafc',
      shorts: '#1f2937',
      socks: '#be123c',
      gkShirt: '#7c3aed',
      gkShorts: '#111827',
      roster: ROSTER_AWAY,
      attackDir: -1 // away attacks -x (left-hand goal)
    }
  ];

  var DIFFICULTIES = {
    amateur: {
      key: 'amateur', label: 'Amateur',
      aiSpeed: 0.9, aiThink: 0.22, aiShotError: 0.16,
      press: 0.75, gkReach: 0.86, gkReact: 0.32, tackleSkill: 0.85
    },
    pro: {
      key: 'pro', label: 'Pro',
      aiSpeed: 1.0, aiThink: 0.16, aiShotError: 0.09,
      press: 1.0, gkReach: 1.05, gkReact: 0.21, tackleSkill: 1.0
    },
    legend: {
      key: 'legend', label: 'Legend',
      aiSpeed: 1.07, aiThink: 0.11, aiShotError: 0.05,
      press: 1.3, gkReach: 1.16, gkReact: 0.13, tackleSkill: 1.18
    }
  };

  var MATCH_LENGTHS = [
    { seconds: 60, label: '1 min' },
    { seconds: 120, label: '2 min' },
    { seconds: 180, label: '3 min' }
  ];

  var SPONSORS = [
    'HARBOUR ALE', 'LANTERN LINE FERRIES', 'PIER 9 BAKERY',
    'NIGHT TIDE RADIO', 'GULL & ANCHOR INN', 'BRINEWORKS CO.'
  ];

  return {
    VIEW_W: VIEW_W,
    VIEW_H: VIEW_H,
    PITCH: PITCH,
    GOAL: GOAL,
    BALL: BALL,
    PLAYER: PLAYER,
    TEAMS: TEAMS,
    DIFFICULTIES: DIFFICULTIES,
    DIFFICULTY_KEYS: ['amateur', 'pro', 'legend'],
    MATCH_LENGTHS: MATCH_LENGTHS,
    SPONSORS: SPONSORS,
    FONT: "'Segoe UI', system-ui, -apple-system, Arial, sans-serif"
  };
})();
