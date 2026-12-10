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

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume();
    },
    setMuted(m) {
      muted = !!m;
    },
    isMuted: () => muted,
    play(name) {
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
          noise(0.7, 0.2, 380);
          tone(110, 0.7, 'sawtooth', 0.09, 55);
          break;
        case 'caught':
          noise(0.9, 0.25, 600);
          tone(200, 0.8, 'sawtooth', 0.1, 40);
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
