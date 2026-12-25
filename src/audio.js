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

  // Shared output: dry signal + a short synthetic room reverb, through a gentle limiter. This is what makes
  // synthesized sounds feel like they happen in a real space instead of inside the speaker.
  let input = null;
  function bus(c) {
    if (input) return input;
    input = c.createGain();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -14; limiter.ratio.value = 6; limiter.attack.value = 0.003; limiter.release.value = 0.2;
    limiter.connect(c.destination);
    input.connect(limiter);
    const len = Math.floor(c.sampleRate * 1.3);
    const ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const verb = c.createConvolver();
    verb.buffer = ir;
    const wet = c.createGain();
    wet.gain.value = 0.22;
    input.connect(verb).connect(wet).connect(limiter);
    return input;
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
    o.connect(g).connect(bus(c));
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
    src.connect(f).connect(g).connect(bus(c));
    src.start();
  }


  /** Growling roar: pitch-bent sawtooth stack + AM "rattle" + formant filters + breathy noise.
   *  A higher `pitch` and faster `rattle` turn it into the cheetah's snarl. */
  function roar(dur = 1.1, vol = 0.22, delay = 0, pitch = 95, rattle = 28) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(vol, t0 + 0.08);
    out.gain.setValueAtTime(vol, t0 + dur * 0.55);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const comp = c.createDynamicsCompressor();
    out.connect(comp).connect(bus(c));

    // growl amplitude modulation (~28 Hz rattle)
    const am = c.createGain();
    am.gain.value = 0.6;
    const lfo = c.createOscillator();
    lfo.frequency.value = rattle;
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
      const base = pitch * mult;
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
    bp.connect(out).connect(bus(c));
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
    o.connect(g).connect(bus(c));
    o.start(t0);
    o.stop(t0 + 0.35);
    noise(0.12, 0.2, 1800);
  }

  /** A soft drum / wood hit: pitched body + noise "slap". */
  function drum(freq, vol = 0.3, delay = 0, dur = 0.22, slap = 0.5) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.8, t0);
    o.frequency.exponentialRampToValueAtTime(freq, t0 + 0.04);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(bus(c));
    o.start(t0); o.stop(t0 + dur + 0.02);
    const len = Math.floor(c.sampleRate * 0.05);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = c.createBufferSource();
    src.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.7;
    const ng = c.createGain();
    ng.gain.value = vol * slap;
    src.connect(bp).connect(ng).connect(bus(c));
    src.start(t0);
  }

  /** Breath-like swish for a jump: filtered noise sweeping up, plus a light foot push-off. */
  function whoosh(dur = 0.22, vol = 0.1) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(500, t0);
    bp.frequency.exponentialRampToValueAtTime(2600, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp).connect(g).connect(bus(c));
    src.start(t0);
    drum(110, 0.16, 0, 0.1, 0.4);
  }

  /** Marimba-like wooden "tock" with a bright overtone: used for collecting fruit. */
  function pluck(freq, vol = 0.12, delay = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    for (const [mult, g0, dec] of [[1, 1, 0.38], [4, 0.35, 0.12], [10, 0.12, 0.05]]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      g.gain.setValueAtTime(vol * g0, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
      o.connect(g).connect(bus(c));
      o.start(t0); o.stop(t0 + dec + 0.02);
    }
  }

  /** Springy push-off: foot thud, rising "hup" and a swish of air. */
  function jumpSound() {
    drum(130, 0.55, 0, 0.14, 0.6);
    tone(260, 0.22, 'triangle', 0.4, 720);
    tone(520, 0.18, 'sine', 0.14, 1400, 0.02);
    whoosh(0.3, 0.45);
  }

  function landSound() {
    drum(78, 0.3, 0, 0.16, 0.35);
    noise(0.09, 0.14, 1200);
  }

  // pentatonic steps: each quick pickup in a row plays one step higher
  const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19];
  function collectSound(type = 'coconut', combo = 1) {
    const k = 2 ** (STEPS[Math.min(STEPS.length, Math.max(1, combo)) - 1] / 12);
    if (type === 'coconut') { // hollow wooden knock
      drum(300 * k, 0.3, 0, 0.12, 0.9);
      pluck(523 * k, 0.3, 0.01);
    } else if (type === 'banana') { // bubbly pop
      tone(440 * k, 0.11, 'sine', 0.3, 990 * k);
      pluck(880 * k, 0.18, 0.05);
    } else { // jasmine: bright little bell
      pluck(1047 * k, 0.22);
      pluck(1319 * k, 0.17, 0.05);
      pluck(1568 * k, 0.13, 0.1);
    }
  }

  function perfectSound() {
    [784, 988, 1175, 1568].forEach((f, i) => pluck(f, 0.2, 0.09 + i * 0.075));
    for (const f of [1568, 2349, 3136]) tone(f, 0.6, 'sine', 0.035, null, 0.4);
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
    play(name, chaser = 'tiger', detail = {}) {
      const eleph = chaser === 'elephant';
      const cheetah = chaser === 'cheetah';
      switch (name) {
        case 'jump':
          jumpSound();
          break;
        case 'land':
          landSound();
          break;
        case 'pickup':
          collectSound(detail.type, detail.combo);
          break;
        case 'perfect':
          perfectSound();
          break;
        case 'hit':
          drum(95, 0.5, 0, 0.3, 0.9);
          noise(0.3, 0.2, 900);
          break;
        case 'roar':
          if (eleph) trumpet(0.9, 0.13);
          else if (cheetah) roar(0.6, 0.13, 0, 170, 44);
          else roar(0.9, 0.12);
          break;
        case 'caught':
          thump(0, 0.6);
          if (eleph) { trumpet(1.3, 0.26, 0.05); noise(0.5, 0.2, 300); }
          else if (cheetah) { roar(0.9, 0.26, 0.04, 180, 46); tone(1300, 0.09, 'triangle', 0.1, 2100, 0.9); tone(1300, 0.09, 'triangle', 0.1, 2100, 1.06); }
          else roar(1.4, 0.26, 0.04);
          drum(62, 0.35, 0.5, 0.5, 0.2); // body hitting the ground
          break;
        case 'start':
          // thavil-style drum roll
          for (let i = 0; i < 5; i++) drum(170 - i * 8, 0.2 + i * 0.03, i * 0.075, 0.14, 0.7);
          drum(120, 0.35, 0.42, 0.3, 0.9);
          break;
        default:
      }
    },
  };
}
