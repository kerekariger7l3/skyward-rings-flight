// Synthesised WebAudio: engine hum tied to RPM, wind tied to airspeed,
// ring chimes, warning beep, touchdown thump, success fanfare. No samples.
SR.audio = (function () {
  let ctx = null, master, engineOsc, engineOsc2, engineGain, windSrc, windGain, windFilter;
  let muted = false, started = false;

  function init() {
    if (started) { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return; }
    started = true;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'square'; engineOsc2.frequency.value = 27.5;
    engineOsc.connect(lp); engineOsc2.connect(lp);
    lp.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); engineOsc2.start();
    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass';
    windFilter.frequency.value = 600; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windSrc.start();
  }

  function update(throttle, speedKt, stalled) {
    if (!started) return;
    const t = ctx.currentTime;
    const rpm = 0.18 + throttle * 0.82;
    engineOsc.frequency.setTargetAtTime(48 + rpm * 105, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(24 + rpm * 52, t, 0.08);
    engineGain.gain.setTargetAtTime(0.015 + throttle * 0.075, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(speedKt / 160, 1) * 0.11, t, 0.15);
    windFilter.frequency.setTargetAtTime(380 + speedKt * 6, t, 0.2);
    if (stalled) beep(880, 0.09, 0.05);
  }

  function tone(freq, dur, vol, type, delay, slideTo) {
    if (!started) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  let lastBeep = 0;
  function beep(freq, dur, vol) {
    const now = performance.now();
    if (now - lastBeep < 420) return;
    lastBeep = now;
    tone(freq, dur, vol, 'square');
  }
  function ringChime(n) { // rising arpeggio, higher each ring
    const base = 523 * Math.pow(1.059, n);
    [0, 4, 7, 12].forEach((s, i) =>
      tone(base * Math.pow(2, s / 12), 0.5, 0.14, 'triangle', i * 0.07));
  }
  function thump(hard) { tone(hard ? 70 : 95, 0.28, 0.3, 'sine', 0, 38); }
  function fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      tone(f, 0.55, 0.16, 'triangle', i * 0.14));
  }
  function crash() { tone(160, 0.7, 0.3, 'sawtooth', 0, 40); thump(true); }
  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.8;
    return muted;
  }
  return { init, update, ringChime, thump, fanfare, crash, toggleMute,
           get muted() { return muted; } };
})();
