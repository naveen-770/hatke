// New Year's Eve: a live clock all day on 31 December, a full-screen final minute, and the midnight show.
// It hides itself on every other day. ?midnight=70 rehearses it with 70 seconds to go.
import { COUNTDOWN, MIDNIGHT, song } from './song.js';
const HOUR = 3600e3, SHOW = 75000;
const COLS = ['#ff2e63', '#ff7a00', '#ffd500', '#3ddc4b', '#12c9ff', '#8a4dff', '#ff4fd8'];
// What is said, and when: seconds left, name of the voice clip, words.
const CALLS = [[3600, 'h1', 'One hour to go!'], [1800, 'm30', 'Thirty minutes to go!'], [600, 'm10', 'Ten minutes to go! Fill your glasses!'], [300, 'm5', 'Five minutes to go! Call everyone in!'], [60, 'm1', 'One minute to go! Everybody up!'], [30, 's30', 'Thirty seconds!']];
const COUNT = ['', 'One!', 'Two!', 'Three!', 'Four!', 'Five!', 'Six!', 'Seven!', 'Eight!', 'Nine!', 'Ten!'];
const HYPE = [[50, 'Sab log khade ho jao!'], [40, 'Glasses ready?'], [30, 'Phones up!'], [20, 'Find someone to hug!'], [10, 'Get loud!'], [0, '']];
const VOICES = ['a', 'b', 'c', 'd']; // four people count together

export function newYear({ tv, now, state, audio, quiet, level, tx, buzz, toast, changed, calm, params, AV, esc }) {
  const box = document.getElementById('midnight'), pill = document.getElementById('ny'), top = document.getElementById('top'), main = document.getElementById('main');
  const p = Number(params.get('midnight')) || 0, preview = p ? Date.now() + (p === 1 ? 13 : Math.min(p, 86000)) * 1000 : 0;
  const target = () => { const d = new Date(now()); return preview || new Date(d.getFullYear() + (d.getMonth() ? 1 : 0), 0, 1).getTime(); };
  const year = () => (preview ? new Date(Date.now() + 200 * 24 * HOUR).getFullYear() : new Date(target()).getFullYear());
  const left = () => target() - (preview ? Date.now() : now());
  const playing = () => ['ask', 'match', 'vote', 'get', 'pick', 'bomb'].includes(state()?.phase);
  let mode = '', manual = false, closed = '', was = null, wasPlaying = false, tune = null, tapped = 0, lead = null, night = null, dip = 0;
  // Browsers allow no sound until the page has been clicked once, so ask for that click.
  const tapme = document.createElement('div'); tapme.id = 'nytap'; tapme.textContent = tv ? 'Click anywhere for sound' : 'Tap anywhere for sound'; tapme.hidden = true; document.body.append(tapme);

  // ---------- voices ----------
  const clips = new Map(); let wanted = false;
  // Clips differ in loudness and begin with silence: find where the voice starts, and the gain that evens it out.
  function even(buffer) {
    const d = buffer.getChannelData(0); let peak = 0, sum = 0;
    for (const x of d) peak = Math.max(peak, Math.abs(x));
    const from = Math.max(0, d.findIndex((x) => Math.abs(x) > peak * 0.08));
    for (let i = from; i < d.length; i++) sum += d[i] * d[i];
    const rms = Math.sqrt(sum / (d.length - from)) || 1;
    return { buffer, from: Math.max(0, from / buffer.sampleRate - 0.01), gain: Math.min(0.12 / rms, 0.9 / (peak || 1)) };
  }
  function load() {
    const a = audio(); if (wanted || !a) return; wanted = true;
    const names = [...CALLS.map((c) => c[1]), 'hny', 'naya', ...COUNT.slice(1).flatMap((_, i) => VOICES.map((v) => `${i + 1}${v}`))];
    for (const n of names) fetch(`/ny/${n}.mp3`).then((r) => (/audio/.test(r.headers.get('content-type')) ? r.arrayBuffer() : Promise.reject())).then((b) => a.ac.decodeAudioData(b)).then((b) => clips.set(n, even(b))).catch(() => {});
  }
  function clip(name, v = 1, when = 0, rate = 1) {
    const a = audio(), b = clips.get(name); if (!a || !b) return false;
    const s = a.ac.createBufferSource(), g = a.ac.createGain(); s.buffer = b.buffer; s.playbackRate.value = rate; g.gain.value = v * b.gain;
    s.connect(g).connect(a.out); s.start(a.ac.currentTime + when, b.from); return true;
  }
  // Uses this device's own voice if a clip has not arrived.
  function speak(name, words) {
    if (!audio()) return;
    if (clip(name, 1.5)) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(words), vs = speechSynthesis.getVoices(); u.voice = vs.find((x) => x.lang === 'en-IN') || vs.find((x) => /Google UK English F/.test(x.name)) || null; u.volume = level(); u.rate = 1.1; u.pitch = 1.2; speechSynthesis.speak(u); } catch { /* no voices */ }
  }
  function shout(n) {
    const got = VOICES.filter((v, i) => clip(n + v, 0.8, i * 0.025, 1 + (i - 1.5) * 0.04)).length;
    if (!got) speak('', COUNT[n]);
  }

  // ---------- fireworks ----------
  const bits = [], rockets = []; let cv, g, raf = 0, at = 0, nextUp = 0, popAt = 0, fade = 0;
  const pickCol = () => COLS[Math.floor(Math.random() * COLS.length)];
  function rocket(x = 0.08 + Math.random() * 0.84, y = 0.1 + Math.random() * 0.38, name = '') {
    if (calm || !cv || rockets.length > 24) return;
    const H = cv.height; rockets.push({ x: x * cv.width, y: H, ty: y * H, vy: -H * (0.9 + Math.random() * 0.4), c: pickCol(), name });
    if (mode === 'party' && !real() && Math.random() < 0.35) audio()?.K.whistle();
  }
  function pop(r) {
    const kind = Math.floor(Math.random() * 5), n = tv ? 90 : 50, c2 = pickCol(), size = cv.height * (0.28 + Math.random() * 0.24);
    if (bits.length > (tv ? 1700 : 700)) bits.splice(0, n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + (kind === 1 ? 0 : Math.random() * 0.2), v = size * (kind === 1 ? 1 : kind === 2 ? (i % 2 ? 1 : 0.5) : Math.sqrt(Math.random()));
      bits.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, d: kind === 3 ? 0.45 : 0.75, c: kind === 3 ? '#ffd98a' : i % 2 ? r.c : c2, w: kind === 4 ? 4 : 2.5, tw: kind === 4 });
    }
    if (r.name) bits.push({ x: r.x, y: r.y, vx: 0, vy: -20, l: 1, d: 0.5, c: '#fff', text: r.name });
    if (mode === 'party' && at - popAt > 160) { popAt = at; audio()?.K.crack(real()); }
  }
  function draw(t) {
    if (!mode) { raf = 0; at = 0; return; }
    raf = requestAnimationFrame(draw);
    const dt = at ? Math.min(0.05, (t - at) / 1000) : 0.016; at = t;
    if (t > nextUp && !calm) {
      const rush = mode === 'party' && left() > -20000;
      nextUp = t + (mode === 'party' ? (rush ? 170 : 420) : mode === 'final' ? 900 : 1500) * (0.6 + Math.random() * 0.8);
      rocket();
    }
    // Fades the trails. In small steps they would never quite reach clear, so it waits for a full one.
    if ((fade += dt) > 0.03) { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = `rgb(0 0 0/${Math.min(1, fade * 9)})`; g.fillRect(0, 0, cv.width, cv.height); fade = 0; }
    g.globalCompositeOperation = 'source-over'; g.lineCap = 'round';
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i], y = r.y; r.y += r.vy * dt; r.vy *= 1 - 0.5 * dt;
      g.strokeStyle = '#fff3c4'; g.lineWidth = 4; g.beginPath(); g.moveTo(r.x, y); g.lineTo(r.x, r.y); g.stroke();
      if (r.y <= r.ty) { rockets.splice(i, 1); pop(r); }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i], x = b.x, y = b.y, slow = Math.exp(-1.9 * dt);
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= slow; b.vy = b.vy * slow + (b.text ? 0 : cv.height * 0.13 * dt); b.l -= b.d * dt;
      if (b.l <= 0) { bits[i] = bits[bits.length - 1]; bits.pop(); continue; }
      g.globalAlpha = b.tw && Math.random() < 0.4 ? 0.2 : Math.min(1, b.l * 1.6);
      if (b.text) { g.font = '800 26px Mukta,sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#1c0632'; g.strokeText(b.text, b.x, b.y); g.fillStyle = '#fff'; g.fillText(b.text, b.x, b.y); continue; }
      g.strokeStyle = b.c; g.lineWidth = b.w; g.beginPath(); g.moveTo(x, y); g.lineTo(b.x, b.y); g.stroke();
    }
  }
  function size() { if (!cv) return; const k = Math.min(1, 1280 / Math.max(innerWidth, innerHeight)); cv.width = Math.round(innerWidth * k); cv.height = Math.round(innerHeight * k); }
  addEventListener('resize', size);

  // ---------- screens ----------
  const wavy = (s, from = 0) => [...s].map((c, i) => (c === ' ' ? ' ' : `<i style="--i:${i + from};color:${COLS[(i + from) % 7]}">${c}</i>`)).join('');
  const inner = {
    clock: () => `<p class="nyt">${wavy(`${year()} aa raha hai!`)}</p><div class="nyhms"></div>`,
    final: () => '<div class="nyring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92"/><circle class="go" cx="100" cy="100" r="92" pathLength="60"/></svg><b class="nyn"></b></div><p class="nyt nyh"></p>',
    party: () => `<p class="nyt nyhap">${wavy('Happy')} <span>${wavy('New Year!', 5)}</span></p><div class="nyyear">${wavy(String(year()), 2)}</div><p class="nyt">Naya saal mubarak ho!</p>
      <div class="nycrew">${(state()?.players || []).filter((x) => x.on).map((x, i) => `<span style="--i:${i}"><i>${AV[x.av]}</i>${esc(x.name)}</span>`).join('')}</div>${tv ? '' : `<p class="nys nytap">${state()?.me ? 'Tap anywhere to launch your fireworks on the TV!' : 'Tap anywhere for more fireworks!'}</p>`}`,
  };
  function show(m) {
    if (m === mode) return;
    mode = m; tune?.(); tune = null; box.hidden = !m; changed();
    if (!m) { bits.length = rockets.length = 0; box.innerHTML = ''; cv = null; return; }
    document.getElementById('menu').close?.(); if (document.activeElement !== document.body) document.activeElement?.blur?.();
    box.className = `ny-${m}`;
    box.innerHTML = `<div class="nyrays"></div><canvas></canvas><div class="nymid">${inner[m]()}</div><button class="nyx" data-a="nyclose">${m === 'clock' ? 'Close' : state() ? 'Back to the game' : 'Close'}</button>`;
    cv = box.querySelector('canvas'); g = cv.getContext('2d'); size(); nextUp = 0; if (!raf) raf = requestAnimationFrame(draw);
    if (m === 'party') midnight();
  }
  function midnight() {
    buzz([200, 100, 200, 100, 400]);
    for (let i = 0; i < 6; i++) setTimeout(() => rocket((i + 0.5) / 6, 0.15 + (i % 2) * 0.15), i * 60);
    const a = audio(); if (!a) return;
    const soft = real(); if (left() > -3000) a.K.finale(soft);
    if (soft) { under(1.5); speak('hny', 'Happy New Year!'); } // the song says the rest
    else if (left() > -3000) { speak('hny', 'Happy New Year!'); setTimeout(() => { if (mode === 'party') speak('naya', 'Naya saal mubarak ho!'); }, 4200); } else speak('hny', 'Happy New Year!');
  }
  // One screen plays the songs: the TV. Without one, the host's phone, or a laptop that is not in a room.
  const stage = () => { const x = state(); return tv ? !!x : !quiet() && (x ? !x.loud && x.host === x.me : !!preview || innerWidth >= 900); };
  // True while a real song plays or is about to. The game's own notes and beeps would clash with it, so they stay off.
  const real = () => stage() && !!(mode === 'final' ? (lead ? lead.sure : left() <= 12000 && night?.ready) : night?.sure);
  // Two songs: one under the last minute, one from midnight. Both load 2 minutes early, silently, and wait paused
  // at their best part, so any ad is over and they start at once.
  function songs(ms, show) {
    const near = ms > 0 && ms <= 120000;
    if (!stage() || (!show && !near)) { for (const x of [lead, night]) x?.stop(3); lead = night = null; return; }
    const awake = () => !!audio();
    if (!lead && ms > 12000) lead = song(COUNTDOWN, level, awake);
    if (!night) night = song(MIDNIGHT, level, awake);
    lead?.warm(); if (!lead || lead.ready || lead.live || lead.bad || lead.age > 8000) night.warm();
    box.classList.add('song');
    if (mode === 'party') { lead?.stop(0.5); lead = null; night.go(); night.volume(performance.now() < dip ? 0.45 : 1, 0.6); }
    // Low under the voices, lower for the count, and gone by midnight, so the next song starts clean.
    else if (mode === 'final' && lead) {
      if (ms > 12000) lead.go();
      if (ms <= 3100) lead.volume(0, 2.8); else lead.volume(ms <= 10500 ? 0.22 : performance.now() < dip ? 0.2 : 0.5, ms <= 10500 ? 0.8 : 0.4);
    } else lead?.volume(0);
  }
  // Music starts as soon as sound is allowed, even if that is after the screen has opened.
  function music() {
    const a = audio(), ms = left();
    songs(ms, mode === 'final' || mode === 'party');
    tapme.hidden = !!a || !stage() || !(mode === 'final' || mode === 'party' || (tv && ms > 0 && ms <= 24 * HOUR));
    if (!a || real()) { tune?.(); tune = null; return; }
    if (tune) return;
    if (mode === 'final' && ms > 10500) tune = a.K.music('hatke', () => (left() > 10000 ? 1 - left() / 60000 : null));
    if (mode === 'party') tune = a.K.party(ms > -3000 ? 1.6 : 0);
  }
  // Turns the song down while someone speaks.
  function under(secs) { dip = performance.now() + secs * 1000; music(); setTimeout(music, secs * 1000 + 20); }

  const two = (n) => String(n).padStart(2, '0');
  const hms = (s, full) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${full || h ? `${full ? two(h) : h}:` : ''}${full || h ? two(m) : m}:${two(s % 60)}`; };
  function place(ms) {
    const s = state(), game = !!s && !['lobby', 'over'].includes(s.phase);
    const on = ms <= 24 * HOUR && ms > -6 * HOUR && (tv ? !!s : !game || (ms < HOUR && ms > 0));
    pill.hidden = !on; if (!on) return;
    const head = tv || game; // in the top bar on a TV and during a game, a strip of its own otherwise
    if (head !== (pill.parentNode === top)) (head ? top : main.parentNode).insertBefore(pill, head ? document.getElementById('clock') : main);
    pill.classList.toggle('strip', !head);
    const small = head && !tv, html = ms > 0 ? `${small ? '' : '<span>New Year in</span>'}<b>${hms(Math.ceil(ms / 1000), !small)}</b>` : `<b>Happy New Year ${year()}!</b>`;
    if (pill.innerHTML !== html) pill.innerHTML = html;
  }
  function banner(words) {
    const b = document.createElement('div'); b.className = 'nyban'; b.innerHTML = `<b>${wavy(words)}</b>`; document.body.append(b); setTimeout(() => b.remove(), 6500);
  }

  function tick() {
    const ms = left(), n = Math.ceil(ms / 1000), busy = playing();
    if (tv || ms < 15 * 60000) load();
    if (busy && !wasPlaying && ms > 0) manual = false; // a question has started: give the screen back
    wasPlaying = busy;
    let want = ms > 0 ? (ms <= 10000 || (ms <= 60000 && !busy) ? 'final' : manual ? 'clock' : '') : ms > -SHOW || (manual && ms > -6 * HOUR) ? 'party' : '';
    if (want === closed && !manual) want = '';
    show(want); music(); place(ms);
    if (n !== was) {
      const a = audio(), step = was !== null && was > n && was - n < 5;
      if (step) for (const [s, name, words] of CALLS) if (was > s && n <= s) { if (!mode) { banner(words); a?.K.chime(); } setTimeout(() => { if (mode) under(name === 'm1' ? 2.6 : 1.3); speak(name, words); }, mode ? 0 : 900); }
      if (mode === 'clock') box.querySelector('.nyhms').innerHTML = hms(n, true).split(':').map((x, i) => `<b style="color:${COLS[i * 2]}">${x}</b>`).join('<em>:</em>');
      if (mode === 'final' && n > 0) {
        const el = box.querySelector('.nyn'); el.textContent = n; box.style.setProperty('--c', COLS[n % 7]); box.classList.toggle('last', n <= 10);
        box.querySelector('.go').style.strokeDashoffset = String(60 - (n <= 10 ? n * 6 : n));
        box.querySelector('.nyh').textContent = HYPE.find(([s]) => n > s)?.[1] || '';
        if (!calm) el.animate([{ transform: `scale(${n <= 10 ? 1.7 : 1.15})`, opacity: n <= 10 ? 0.3 : 1 }, { transform: 'none', opacity: 1 }], { duration: n <= 10 ? 420 : 220, easing: 'cubic-bezier(.2,1.6,.4,1)' });
        if (n <= 10) { buzz(60); shout(n); if (a && !real()) { a.K.count(n); if (n === 10) a.K.rise(10); } } else if (a && !real()) { a.K.heart(); a.K.tone(n % 2 ? 900 : 700, 0.04, 'square', 0.08); }
      }
      was = n;
    }
    // Wakes just after each second changes, so every screen in the room counts together.
    setTimeout(tick, ms > 0 ? Math.max(20, Math.min((ms % 1000) + 4, 1000)) : 500);
  }
  box.addEventListener('click', (e) => {
    if (e.target.closest('button') || mode !== 'party') return;
    const t = performance.now(); if (t - tapped < 400) return; tapped = t;
    rocket(e.clientX / innerWidth, Math.min(0.7, e.clientY / innerHeight));
    if (!tv && state()?.me) tx({ t: 'emo', e: Math.floor(Math.random() * 6) });
  });
  setTimeout(tick, 0);
  return {
    get covering() { return mode === 'final' || mode === 'party'; },
    open() { manual = true; closed = ''; was = null; const ms = left(); show(ms > 60000 ? 'clock' : ms > 0 ? 'final' : 'party'); music(); },
    close() { closed = mode; manual = false; show(''); },
    // A reaction during the midnight show becomes that player's firework.
    tap(name, mine) { if (mode !== 'party') return false; if (!mine) rocket(undefined, undefined, name); return true; },
    // No new question right before midnight: it would still be running during the countdown.
    hold(secs) { const ms = left(); if (ms <= 0 || ms > (secs + 20) * 1000) return false; toast('Midnight first! The game waits for you.'); return true; },
  };
}
