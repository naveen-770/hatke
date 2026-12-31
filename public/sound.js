// Every sound in the game, made in code: no audio files to download and no copyright to worry about.
// How rushed the thinking music is, asked once per note: 0 is calm, 1 is out of time, null is silent.
// If someone gets extra seconds it eases back down. If everyone has answered it stays as it is until the results.
export function pace() {
  let level = 0;
  return (left, allDone) => {
    if (allDone) return left > -3000 ? level : null;
    if (left <= 0) return null;
    return level += (Math.max(0, 1 - left / 10000) - level) * 0.25;
  };
}

// kit(ac, out) plays through any audio context, so test pages can render a sound offline and measure it.
export function kit(ac, out) {
  const at = (s) => ac.currentTime + s;
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  { const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  // One note that fades out. `lp` softens it, `a` is how slowly it starts.
  function tone(f, d, type = 'square', v = 0.08, to = f, when = 0, { lp = 0, a = 0, dest = out } = {}) {
    const t = at(when), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
    if (a) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); } else g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    if (lp) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; o.connect(q).connect(g); } else o.connect(g);
    g.connect(dest); o.start(t); o.stop(t + d + 0.02);
  }
  // Filtered noise: whooshes, claps, cymbals and splashes.
  function noise(d, v, type, f, to = f, when = 0, { q = 1, a = 0.004, dest = out } = {}) {
    const t = at(when), s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; s.loop = true; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(b).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + d + 0.02);
  }
  const bell = (f, v, d, when = 0) => [[0.5, 0.5, 1], [1, 1, 0.8], [1.19, 0.5, 0.6], [1.5, 0.35, 0.5], [2, 0.5, 0.45], [2.74, 0.25, 0.3], [4.1, 0.15, 0.18]].forEach(([r, k, l]) => tone(f * r, d * l, 'sine', v * k, f * r, when, { a: 0.004 }));

  // A voice is a small tune and an instrument, so up to 15 players all sound different.
  const SCALE = [392, 440, 523, 587, 698], TUNE = [[0, 2, 4], [2, 0, 4], [4, 2, 0], [0, 4, 2], [2, 4, 4]], TYPE = [['triangle', 0.3], ['square', 0.15], ['sawtooth', 0.18]];
  const voice = (n, i, when, d) => { const [type, v] = TYPE[Math.floor(n / 5) % 3]; tone(SCALE[(n + TUNE[n % 5][i]) % 5] * (n % 2 ? 1 : 1.5), d, type, v, undefined, when, { lp: 3200, a: 0.004 }); };

  const K = {
    tone, noise,
    bang() { noise(0.9, 0.7, 'lowpass', 5000, 200); tone(120, 0.6, 'sine', 0.5, 30); },
    // A short dhol roll for the winner.
    dhol() { [0, 0.18, 0.36, 0.45, 0.54, 0.72, 0.9, 1.08, 1.17, 1.26, 1.44].forEach((t, i) => { if (i % 3 === 2) tone(520, 0.05, 'triangle', 0.16, 300, t); else tone(i % 2 ? 150 : 105, 0.2, 'sine', 0.42, 48, t); }); },
    join(n) { [0, 1, 2].forEach((i) => voice(n, i, i * 0.11, i === 2 ? 0.4 : 0.16)); },
    lock(n) { tone(170, 0.07, 'sine', 0.35, 80); voice(n, 0, 0.03, 0.12); voice(n, 2, 0.12, 0.26); },
    // Drum roll that grows for d seconds.
    roll(d) {
      const t = at(0), s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = buf; s.loop = true; b.type = 'bandpass'; b.frequency.value = 420; b.Q.value = 0.6; g.gain.setValueAtTime(0.0001, t);
      for (let x = 0; x < d - 0.03; x += 0.042) { const v = 0.22 + 0.7 * (x / d) ** 1.5; g.gain.setValueAtTime(v, t + x); g.gain.exponentialRampToValueAtTime(v * 0.25, t + x + 0.038); }
      g.gain.setValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(out); s.start(t); s.stop(t + d + 0.02);
    },
    hit() { tone(130, 0.4, 'sine', 0.55, 45); noise(1.1, 0.16, 'highpass', 5000); },
    // How deep the answer sank: 0 is a small plop, 3 a deep boom with a treasure chime.
    splash(tier) {
      const f = [420, 270, 165, 88][tier] || 420, d = [0.16, 0.26, 0.42, 0.8][tier] || 0.16;
      noise(d, 0.34, 'lowpass', f * 6, f * 1.5); tone(f, d, 'sine', 0.42 + tier * 0.06, f * 0.45);
      for (let i = 0; i <= tier; i++) tone(f * 1.6 + i * 60, 0.07, 'sine', 0.1, f * 3, d * 0.6 + i * 0.07);
      if (tier === 3) [784, 988, 1175, 1568, 1976].forEach((x, i) => tone(x, 0.55, 'triangle', 0.17, x, 0.3 + i * 0.08));
    },
    clash() { for (const t of [0, 0.2]) { tone(155, 0.16, 'sawtooth', 0.2, 150, t); tone(164, 0.16, 'square', 0.12, 158, t); } },
    flop() { tone(210, 0.34, 'triangle', 0.42, 80); },
    good() { tone(660, 0.12, 'triangle', 0.2); tone(990, 0.3, 'triangle', 0.2, 990, 0.12); },
    bell() { bell(330, 0.3, 3.2); bell(330, 0.2, 3.2, 0.55); },
    whoosh() { noise(0.42, 0.9, 'bandpass', 350, 2600, 0, { q: 1.4, a: 0.2 }); },
    heart() { tone(78, 0.16, 'sine', 0.6, 42); tone(66, 0.2, 'sine', 0.42, 38, 0.17); },
    // Old car horn. The long one is for a lie that got caught.
    horn(long) {
      const d = long ? 0.85 : 0.4, t = at(0), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.8; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.03); g.gain.setValueAtTime(0.3, t + d - 0.08); g.gain.linearRampToValueAtTime(0.0001, t + d);
      for (const k of [1, 1.26]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(190 * k, t); o.frequency.linearRampToValueAtTime(430 * k, t + d * 0.45); o.frequency.linearRampToValueAtTime(170 * k, t + d); o.connect(f); o.start(t); o.stop(t + d + 0.02); }
      f.connect(g).connect(out);
    },
    // One for each reaction, in the order of the buttons.
    emo(e, big) { const s = [K.laugh, K.fire, K.trombone, K.claps, K.wah, K.clink][e]; s?.(big ? 1.5 : 1); if (big) K.cheer(); },
    laugh(v) {
      [0, 0.15, 0.3, 0.45, 0.6, 0.77].forEach((t, i) => {
        const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 1.1; f.connect(out);
        tone(400 - i * 26, 0.12, 'sawtooth', 0.75 * v, 290 - i * 22, t, { a: 0.02, dest: f }); noise(0.05, 0.07 * v, 'highpass', 2500, 2500, t);
      });
    },
    fire(v) { noise(0.9, 0.75 * v, 'bandpass', 260, 1900, 0, { q: 0.8, a: 0.3 }); for (let i = 0; i < 7; i++) noise(0.03, 0.22 * v, 'highpass', 3000, 3000, 0.3 + Math.random() * 0.5); },
    trombone(v) {
      [[311, 0], [294, 0.3], [277, 0.6]].forEach(([f, t]) => tone(f, 0.3, 'sawtooth', 0.26 * v, f * 0.985, t, { lp: 1100, a: 0.03 }));
      const t = at(0.9), o = ac.createOscillator(), l = ac.createOscillator(), m = ac.createGain(), q = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(262, t); o.frequency.linearRampToValueAtTime(238, t + 1); l.frequency.value = 6; m.gain.value = 7; l.connect(m).connect(o.frequency);
      q.type = 'lowpass'; q.frequency.value = 1100; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28 * v, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
      o.connect(q).connect(g).connect(out); o.start(t); l.start(t); o.stop(t + 1.02); l.stop(t + 1.02);
    },
    claps(v) { for (let i = 0; i < 16; i++) noise(0.05, (0.6 + Math.random() * 0.4) * v, 'bandpass', 1000 + Math.random() * 900, 900, i * 0.075 + Math.random() * 0.05, { q: 1.2, a: 0.002 }); },
    wah(v) {
      [[0, 0.32, 233], [0.36, 0.6, 196]].forEach(([w, d, f]) => {
        const b = ac.createBiquadFilter(), t = at(w); b.type = 'lowpass'; b.Q.value = 5; b.frequency.setValueAtTime(260, t); b.frequency.exponentialRampToValueAtTime(1700, t + d * 0.4); b.frequency.exponentialRampToValueAtTime(240, t + d); b.connect(out);
        tone(f, d, 'sawtooth', 0.22 * v, f * 0.94, w, { a: 0.03, dest: b });
      });
    },
    clink(v) { for (const w of [0, 0.13]) [[2100, 0.16, 0.7], [3340, 0.1, 0.5], [4790, 0.07, 0.35], [6100, 0.04, 0.2]].forEach(([f, k, d]) => tone(f * (w ? 1.06 : 1), d, 'sine', k * v * 1.5, undefined, w)); },
    cheer() { noise(1.7, 0.3, 'bandpass', 900, 1300, 0, { q: 0.7, a: 0.4 }); for (let i = 0; i < 6; i++) tone(500 + Math.random() * 300, 0.7, 'triangle', 0.05, 900 + Math.random() * 300, 0.15 + Math.random() * 0.4, { a: 0.2 }); },
  };

  // ---------- New Year ----------
  K.chime = () => [523, 659, 784, 1047].forEach((f, i) => bell(f, 0.16, 1.6, i * 0.14));
  K.count = (n) => { tone(110, 0.5, 'sine', 0.6, 38); noise(0.25, 0.3, 'lowpass', 2500, 300); const f = 330 * 2 ** ((10 - n) / 12); tone(f, 0.3, 'sawtooth', 0.12, f, 0, { lp: 2400 }); tone(f * 1.5, 0.3, 'square', 0.06, f * 1.5, 0, { lp: 2400 }); };
  // Climbs for d seconds under the last ten counts.
  K.rise = (d) => { noise(d, 0.28, 'bandpass', 300, 7000, 0, { q: 1.5, a: d * 0.95 }); tone(110, d, 'sawtooth', 0.12, 880, 0, { lp: 1800, a: d * 0.95 }); };
  K.whistle = () => tone(500 + Math.random() * 300, 0.55, 'sine', 0.05, 2200 + Math.random() * 900, 0, { a: 0.1 });
  // soft: a real song is playing, so nothing with a note in it, and quieter.
  K.crack = (soft) => { if (soft) return noise(0.4, 0.13, 'lowpass', 1400, 120); noise(0.45, 0.5, 'lowpass', 2600, 120); tone(95, 0.3, 'sine', 0.35, 32); for (let i = 0; i < 6; i++) noise(0.025, 0.16, 'highpass', 3500, 3500, 0.18 + Math.random() * 0.5); };
  K.finale = (soft) => { if (soft) { for (const t of [0, 0.45]) noise(0.9, 0.4, 'lowpass', 3000, 120, t); noise(2.4, 0.22, 'bandpass', 950, 1350, 0.2, { q: 0.7, a: 0.4 }); return; } K.bang(); [0.3, 0.55, 0.9, 1.3].forEach((t) => { noise(0.8, 0.55, 'lowpass', 4000, 150, t); tone(110, 0.5, 'sine', 0.45, 30, t); }); for (const t of [0.1, 1.4, 2.7]) noise(2, 0.4, 'bandpass', 950, 1350, t, { q: 0.7, a: 0.4 }); for (let i = 0; i < 14; i++) tone(480 + Math.random() * 400, 0.8, 'triangle', 0.05, 900 + Math.random() * 500, 0.2 + Math.random() * 2.6, { a: 0.2 }); [0.4, 1.5].forEach((t) => tone(620, 0.7, 'sawtooth', 0.07, 760, t, { lp: 2000, a: 0.05 })); };
  // Auld Lang Syne, an old tune anyone may use, over dhol and a dance beat. Notes are [steps from F, beats].
  const SYNE = [[-5, 1], [0, 1.5], [0, 0.5], [0, 1], [4, 1], [2, 1.5], [0, 0.5], [2, 1], [4, 1], [0, 1.5], [0, 0.5], [4, 1], [7, 1], [9, 3], [9, 1], [7, 1.5], [4, 0.5], [4, 1], [0, 1], [2, 1.5], [0, 0.5], [2, 1], [4, 1], [0, 1.5], [-3, 0.5], [-3, 1], [-5, 1], [0, 3], [9, 1],
    [7, 1.5], [4, 0.5], [4, 1], [0, 1], [2, 1.5], [0, 0.5], [2, 1], [9, 1], [7, 1.5], [4, 0.5], [4, 1], [7, 1], [9, 3], [12, 1], [7, 1.5], [4, 0.5], [4, 1], [0, 1], [2, 1.5], [0, 0.5], [2, 1], [4, 1], [0, 1.5], [-3, 0.5], [-3, 1], [-5, 1], [0, 3]];
  const BASS = [0, -5, 0, 5, 0, -5, 5, 0], LEAD = new Map();
  { let b = 0; for (const [n, d] of SYNE) { LEAD.set(b * 4, [n, d]); b += d; } } // in quarter beats; 64 beats round
  K.party = (wait = 0) => {
    const g = ac.createGain(); g.gain.value = 1; g.connect(out);
    const q = 60 / 126 / 4, o = { dest: g }; let i = 0, next = ac.currentTime + 0.05 + wait, timer, off = false;
    const step = () => {
      if (off) return;
      if (next < ac.currentTime) next = ac.currentTime + 0.02;
      for (; next < ac.currentTime + 0.25; next += q, i++) {
        const w = next - ac.currentTime, n = i % 256, b = n % 16, root = 87.3 * 2 ** (BASS[Math.floor(((n + 252) % 256) / 16) % 8] / 12), m = LEAD.get(n);
        if (b % 4 === 0) tone(150, 0.2, 'sine', 0.55, 42, w, o);
        if (b % 8 === 4) noise(0.14, 0.34, 'bandpass', 1500, 1200, w, { q: 0.8, dest: g });
        if (b % 4 === 2) { noise(0.05, 0.12, 'highpass', 7000, 7000, w, o); for (const k of [2, 2.52, 3]) tone(root * k * 2, 0.13, 'sawtooth', 0.045, undefined, w, { lp: 2600, dest: g }); }
        if ('x..x..x.x..x.xx.'[b] === 'x') tone(b % 3 ? 430 : 560, 0.06, 'triangle', 0.12, 280, w, o);
        if (b % 4 !== 0) tone(root, 0.1, 'sawtooth', 0.13, undefined, w, { lp: 500, dest: g });
        if (m) { const f = 698.5 * 2 ** (m[0] / 12), d = m[1] * q * 4 * 0.95; tone(f, d, 'sawtooth', 0.13, undefined, w, { lp: 3400, a: 0.012, dest: g }); tone(f * 1.006, d, 'square', 0.07, undefined, w, { lp: 3400, a: 0.012, dest: g }); tone(f / 2, d, 'triangle', 0.12, undefined, w, o); }
      }
      timer = setTimeout(step, 70);
    };
    step();
    return () => { off = true; clearTimeout(timer); g.gain.setTargetAtTime(0, ac.currentTime, 0.25); setTimeout(() => g.disconnect(), 1500); };
  };

  // Thinking music: a tabla and a small tune. hurry() goes from 0 to 1 as time runs out, or gives null to stay silent.
  const ROOT = { hatke: 220, ulta: 247, team: 196 };
  const RIFF = [0, 4, 7, 4, 9, 7, 4, 2, 0, 4, 7, 12, 9, 7, 4, 7], TABLA = 'D.tkD.t.D.tkDkt.';
  K.music = (mode, hurry) => {
    const g = ac.createGain(); g.gain.value = 0.75; g.connect(out);
    const root = ROOT[mode] || 220, o = { dest: g };
    let i = 0, next = ac.currentTime + 0.1, timer, off = false;
    const step = () => {
      if (off) return;
      if (next < ac.currentTime) next = ac.currentTime + 0.02; // the page was asleep: carry on from now
      while (next < ac.currentTime + 0.2) {
        const h = hurry(), w = next - ac.currentTime, n = i % 16, hit = TABLA[n];
        if (h !== null) {
          if (hit === 'D') tone(125, 0.24, 'sine', 0.3, 62, w, o); else if (hit !== '.') tone(hit === 't' ? 620 : 430, 0.05, 'triangle', 0.09, 330, w, o);
          if (n % 2 === 0 || h > 0.5) tone(root * 2 ** (RIFF[(n + (i >> 4) * 3) % 16] / 12), 0.22, 'triangle', 0.1, undefined, w, o);
          if (n % 8 === 0) tone(root / 2, 0.5, 'sine', 0.16, undefined, w, o);
        }
        next += 60 / (96 + 74 * (h || 0)) / 2; i++;
      }
      timer = setTimeout(step, 60);
    };
    step();
    return () => { off = true; clearTimeout(timer); g.gain.setTargetAtTime(0, ac.currentTime, 0.06); setTimeout(() => g.disconnect(), 600); };
  };
  // The burning fuse. Returns [set heat 0 to 3, stop].
  K.fuse = () => {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; s.loop = true; b.type = 'bandpass'; b.frequency.value = 5200; b.Q.value = 0.7; g.gain.value = 0;
    s.connect(b).connect(g).connect(out); s.start();
    const spit = setInterval(() => noise(0.02, 0.05 + Math.random() * 0.1, 'highpass', 3500), 170);
    return [(heat) => g.gain.setTargetAtTime([0.05, 0.075, 0.11, 0.16][heat] ?? 0.05, ac.currentTime, 0.2), () => { clearInterval(spit); g.gain.setTargetAtTime(0, ac.currentTime, 0.03); setTimeout(() => { s.stop(); g.disconnect(); }, 300); }];
  };
  return K;
}
