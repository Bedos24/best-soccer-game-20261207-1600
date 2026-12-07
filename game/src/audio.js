// Dawn Strikers — every sound is synthesized with WebAudio: no audio
// files, no network, nothing to download. A kick is a filtered thump, a
// whistle is two detuned squares with vibrato, a goal is a swell of
// filtered noise (the crowd) over a rising chord.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    gain.gain.setValueAtTime(gainValue, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  function noise(dur, filterFreq, gainValue, slideTo) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, ac.currentTime);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    filter.Q.value = 0.8;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainValue, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
    kick() {
      tone(140, 0.09, 'sine', 0.5, 55);
      noise(0.06, 900, 0.25);
    },
    pass() { tone(520, 0.07, 'triangle', 0.22, 760); },
    tackle() { noise(0.12, 500, 0.3, 180); },
    save() {
      tone(300, 0.12, 'sine', 0.4, 140);
      noise(0.15, 1200, 0.2);
    },
    whistle(long) {
      if (muted) return;
      const ac = ensure();
      if (!ac) return;
      const blows = long ? [0, 0.45, 0.9] : [0];
      for (const at of blows) {
        const t0 = ac.currentTime + at;
        const dur = long ? 0.4 : 0.55;
        for (const f of [2350, 2480]) {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          const lfo = ac.createOscillator();
          const lfoGain = ac.createGain();
          osc.type = 'square';
          osc.frequency.value = f;
          lfo.frequency.value = 28;
          lfoGain.gain.value = 45;
          lfo.connect(lfoGain);
          lfoGain.connect(osc.frequency);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.03);
          gain.gain.setValueAtTime(0.12, t0 + dur - 0.05);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t0);
          osc.stop(t0 + dur + 0.05);
          lfo.start(t0);
          lfo.stop(t0 + dur + 0.05);
        }
      }
    },
    goal() {
      noise(2.2, 800, 0.5, 2400);
      tone(523.25, 0.5, 'triangle', 0.16);
      tone(659.25, 0.5, 'triangle', 0.16);
      tone(783.99, 0.8, 'triangle', 0.18);
      tone(1046.5, 1.0, 'triangle', 0.12);
    },
    click() { tone(880, 0.05, 'square', 0.1); },
  };
}
