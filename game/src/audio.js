// audio.js — every sound is synthesized with WebAudio: referee whistle,
// boot on ball, post clang, harbour foghorn and the crowd itself.
window.HL = window.HL || {};

HL.audio = (function () {
  'use strict';

  var ctx = null;
  var master = null;
  var crowdGain = null;
  var muted = false;
  var noiseBuffer = null;

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    // One shared white-noise buffer for crowd, kicks and whistles.
    var len = ctx.sampleRate * 2;
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = noiseBuffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    startCrowdBed();
  }

  function startCrowdBed() {
    // Looped, heavily low-passed noise = a stadium murmur that never stops.
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.02;
    src.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    src.start();
  }

  // excitement 0..1 lifts the murmur; goals push it to the roof.
  function setExcitement(level) {
    if (!ctx || !crowdGain) return;
    var target = 0.018 + level * 0.075;
    crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
  }

  function setMuted(value) {
    muted = value;
    if (master) master.gain.value = muted ? 0 : 0.9;
  }

  function isMuted() {
    return muted;
  }

  function envelope(gainNode, t0, peak, attack, decay) {
    gainNode.gain.setValueAtTime(0.0001, t0);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  function tone(freqFrom, freqTo, type, peak, attack, decay, delay) {
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), t0 + attack + decay);
    envelope(gain, t0, peak, attack, decay);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + attack + decay + 0.05);
  }

  function noiseBurst(filterType, freq, peak, attack, decay, delay, q) {
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    var filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q || 0.8;
    var gain = ctx.createGain();
    envelope(gain, t0, peak, attack, decay);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + attack + decay + 0.05);
  }

  // Referee whistle: shrill square wave chopped by a fast tremolo.
  function whistle(blasts) {
    if (!ctx) return;
    var count = blasts || 1;
    for (var i = 0; i < count; i++) {
      var t0 = ctx.currentTime + i * 0.28;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var tremolo = ctx.createOscillator();
      var tremoloGain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      tremolo.frequency.value = 32;
      tremoloGain.gain.value = 0.05;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.02);
      gain.gain.setValueAtTime(0.11, t0 + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      tremolo.connect(tremoloGain);
      tremoloGain.connect(gain.gain);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.26);
      tremolo.start(t0);
      tremolo.stop(t0 + 0.26);
    }
  }

  // Boot meeting ball: a low thump whose weight follows the power.
  function kick(power) {
    var p = Math.min(1, Math.max(0.1, power || 0.4));
    tone(150 - p * 60, 48, 'sine', 0.12 + p * 0.3, 0.004, 0.13);
    noiseBurst('bandpass', 900, 0.05 + p * 0.1, 0.002, 0.05, 0, 1.2);
  }

  function bounce() {
    tone(190, 90, 'sine', 0.07, 0.003, 0.08);
  }

  function postClang() {
    tone(623, 618, 'square', 0.06, 0.002, 0.5);
    tone(1244, 1230, 'square', 0.035, 0.002, 0.34);
    tone(1866, 1850, 'sine', 0.02, 0.002, 0.2);
  }

  function tackleThud() {
    noiseBurst('lowpass', 300, 0.16, 0.004, 0.12);
    tone(90, 45, 'sine', 0.14, 0.004, 0.12);
  }

  // The crowd surges: band-passed noise swelling and settling.
  function cheer(big) {
    var peak = big ? 0.5 : 0.22;
    var decay = big ? 2.6 : 1.2;
    noiseBurst('bandpass', 750, peak, 0.12, decay, 0, 0.45);
    noiseBurst('bandpass', 1400, peak * 0.55, 0.18, decay * 0.8, 0.05, 0.6);
    if (big) {
      // A few individual voices shouting over the top.
      for (var i = 0; i < 5; i++) {
        tone(520 + Math.random() * 420, 380 + Math.random() * 200, 'sawtooth',
          0.015, 0.05, 0.5, 0.08 + i * 0.13);
      }
    }
  }

  // The harbour foghorn that greets every home goal.
  function foghorn() {
    tone(98, 96, 'sawtooth', 0.16, 0.14, 1.1);
    tone(147, 144, 'sawtooth', 0.09, 0.14, 1.1);
    tone(196, 193, 'triangle', 0.06, 0.14, 1.0);
  }

  function click() {
    tone(840, 660, 'square', 0.045, 0.002, 0.05);
  }

  function uiMove() {
    tone(520, 580, 'square', 0.03, 0.002, 0.045);
  }

  return {
    init: init,
    setMuted: setMuted,
    isMuted: isMuted,
    setExcitement: setExcitement,
    whistle: whistle,
    kick: kick,
    bounce: bounce,
    postClang: postClang,
    tackleThud: tackleThud,
    cheer: cheer,
    foghorn: foghorn,
    click: click,
    uiMove: uiMove
  };
})();
