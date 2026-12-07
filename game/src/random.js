// random.js — seeded pseudo-random numbers so screenshot scenes and crowd
// layouts are identical on every load, plus small numeric helpers.
window.HL = window.HL || {};

HL.random = (function () {
  'use strict';

  // mulberry32: tiny, fast, good enough for a football crowd.
  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The match-wide generator. Reseeded for screenshot scenes; seeded from the
  // clock for real matches so no two games play out the same.
  var current = makeRng(987654321);

  function reseed(seed) {
    current = makeRng(seed);
  }

  function next() {
    return current();
  }

  function range(min, max) {
    return min + current() * (max - min);
  }

  function int(min, max) {
    return Math.floor(range(min, max + 1));
  }

  function chance(p) {
    return current() < p;
  }

  function pick(list) {
    return list[Math.floor(current() * list.length)];
  }

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dist(x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // Shortest signed difference between two angles, in (-PI, PI].
  function angleDiff(a, b) {
    var d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  return {
    makeRng: makeRng,
    reseed: reseed,
    next: next,
    range: range,
    int: int,
    chance: chance,
    pick: pick,
    clamp: clamp,
    lerp: lerp,
    dist: dist,
    angleDiff: angleDiff
  };
})();
