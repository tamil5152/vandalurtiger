// Tiny WebAudio synth: no audio files needed.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type = 'square', vol = 0.06, slideTo = null, delay = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.12, lowpass = 700) {
    const c = ensure();
    if (!c || muted) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  }


  /** Growling roar: pitch-bent sawtooth stack + AM "rattle" + formant filters + breathy noise. */
  function roar(dur = 1.1, vol = 0.22, delay = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(vol, t0 + 0.08);
    out.gain.setValueAtTime(vol, t0 + dur * 0.55);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const comp = c.createDynamicsCompressor();
    out.connect(comp).connect(c.destination);

    // growl amplitude modulation (~28 Hz rattle)
    const am = c.createGain();
    am.gain.value = 0.6;
    const lfo = c.createOscillator();
    lfo.frequency.value = 28;
    const lfoDepth = c.createGain();
    lfoDepth.gain.value = 0.4;
    lfo.connect(lfoDepth).connect(am.gain);
    lfo.start(t0);
    lfo.stop(t0 + dur + 0.05);

    // two formants give a throaty, vowel-like "aaaor" shape
    const f1 = c.createBiquadFilter();
    f1.type = 'bandpass'; f1.Q.value = 3;
    f1.frequency.setValueAtTime(420, t0);
    f1.frequency.linearRampToValueAtTime(900, t0 + dur * 0.35);
    f1.frequency.linearRampToValueAtTime(380, t0 + dur);
    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass'; f2.Q.value = 4; f2.frequency.value = 1400;
    const mix = c.createGain();
    f1.connect(mix); f2.connect(mix);
    am.connect(f1); am.connect(f2);
    mix.connect(out);

    for (const [mult, detune, g] of [[1, 0, 0.55], [1.005, 14, 0.4], [0.5, -9, 0.5]]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = detune;
      const base = 95 * mult;
      o.frequency.setValueAtTime(base * 0.8, t0);
      o.frequency.exponentialRampToValueAtTime(base * 1.45, t0 + dur * 0.3);
      o.frequency.exponentialRampToValueAtTime(base * 0.6, t0 + dur);
      const og = c.createGain();
      og.gain.value = g;
      o.connect(og).connect(am);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    }

    // breathy noise layer
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const nf = c.createBiquadFilter();
    nf.type = 'bandpass'; nf.frequency.value = 1100; nf.Q.value = 0.8;
    const ng = c.createGain();
    ng.gain.value = 0.35;
    src.connect(nf).connect(ng).connect(out);
    src.start(t0);
  }

  /** Elephant trumpet: bright, reedy, sweeping up then down, with breathy noise and vibrato. */
  function trumpet(dur = 1.0, vol = 0.2, delay = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(vol, t0 + 0.1);
    out.gain.setValueAtTime(vol, t0 + dur * 0.6);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(900, t0);
    bp.frequency.linearRampToValueAtTime(1700, t0 + dur * 0.4);
    bp.frequency.linearRampToValueAtTime(800, t0 + dur);
    bp.connect(out).connect(c.destination);
    const vib = c.createOscillator();
    vib.frequency.value = 9;
    const vibD = c.createGain();
    vibD.gain.value = 14;
    vib.connect(vibD);
    vib.start(t0); vib.stop(t0 + dur + 0.05);
    for (const [mult, g] of [[1, 0.6], [2.01, 0.25]]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(330 * mult, t0);
      o.frequency.exponentialRampToValueAtTime(640 * mult, t0 + dur * 0.4);
      o.frequency.exponentialRampToValueAtTime(420 * mult, t0 + dur);
      vibD.connect(o.frequency);
      const og = c.createGain();
      og.gain.value = g;
      o.connect(og).connect(bp);
      o.start(t0); o.stop(t0 + dur + 0.05);
    }
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    const src = c.createBufferSource();
    src.buffer = buf;
    const ng = c.createGain();
    ng.gain.value = 0.25;
    src.connect(ng).connect(bp);
    src.start(t0);
  }

  /** Heavy body impact: low thump + short crunch. */
  function thump(delay = 0, vol = 0.5) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t0);
    o.frequency.exponentialRampToValueAtTime(35, t0 + 0.28);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
    o.connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + 0.35);
    noise(0.12, 0.2, 1800);
  }

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume();
    },
    suspend() {
      if (ctx && ctx.state === 'running') ctx.suspend();
    },
    resume() {
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(m) {
      muted = !!m;
    },
    isMuted: () => muted,
    play(name, chaser = 'tiger') {
      const eleph = chaser === 'elephant';
      switch (name) {
        case 'jump':
          tone(300, 0.16, 'square', 0.05, 640);
          break;
        case 'pickup':
          tone(880, 0.09, 'triangle', 0.07);
          tone(1320, 0.12, 'triangle', 0.07, null, 0.07);
          break;
        case 'hit':
          noise(0.25, 0.18, 500);
          tone(160, 0.25, 'sawtooth', 0.07, 60);
          break;
        case 'roar':
          if (eleph) trumpet(0.9, 0.13);
          else roar(0.9, 0.12);
          break;
        case 'caught':
          thump(0, 0.6);
          if (eleph) { trumpet(1.3, 0.26, 0.05); noise(0.5, 0.2, 300); }
          else roar(1.4, 0.26, 0.04);
          // sad falling "womp" after the attack
          tone(330, 0.5, 'triangle', 0.07, 110, 0.7);
          tone(247, 0.7, 'triangle', 0.07, 82, 1.0);
          break;
        case 'start':
          // little "thavil"-like drum roll
          for (let i = 0; i < 4; i++) tone(180 - i * 10, 0.08, 'triangle', 0.09, 90, i * 0.07);
          break;
        default:
      }
    },
  };
}
