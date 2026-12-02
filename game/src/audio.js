// All sound is synthesized with WebAudio — no audio files, nothing fetched.
// Engine hum follows speed, a filtered noise loop scrapes on drift and wall hits,
// and the countdown / finish get short beeps. Starts on the first user gesture.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let noise = null;
  let noiseGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      const len = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = 0; },
    isMuted() { return muted; },
    engine(speedRatio, drifting, scraping) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.06, t, 0.08);
      engine.frequency.setTargetAtTime(55 + speedRatio * 165 + (drifting ? 18 : 0), t, 0.06);
      noiseGain.gain.setTargetAtTime(scraping ? 0.16 : drifting ? 0.1 : 0, t, 0.05);
    },
    countBeep(final) { beep(final ? 880 : 440, final ? 0.5 : 0.18); },
    finish() { beep(523, 0.16); beep(659, 0.16, 0.16); beep(784, 0.32, 0.32); },
  };
}
