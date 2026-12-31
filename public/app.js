import qrcode from '/qr.js';
import { kit, pace } from '/sound.js';
import { newYear } from '/newyear.js';
import { SCENE, WIDE, THEME, GARLAND } from '/scenes.js';

const $ = (id) => document.getElementById(id);
const main = $('main'), say = $('say'), composer = $('composer');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const AV = ['🐯', '🐘', '🦚', '🐒', '🥭', '🌶️', '🛺', '🪁', '🥥', '🪔', '🦁', '🐪'];
const EMO = ['😂', '🔥', '💀', '👏', '🙄', '🥂'];
const TIER = ['Sabko pata hai', 'Theek hai', 'Hatke!', 'Ekdum hatke!'];
const PACK = { bolly: 'Bollywood', cricket: 'Cricket', khana: 'Food and daaru', jagah: 'Places', itihas: 'History and myth', ghar: 'Ghar and nostalgia', world: 'Duniya' };
const MODE = {
  hatke: ['Hatke', 'Rare answers win. Say the same as a friend and you both get zero.'],
  bomb: ['Sutli Bomb', 'Answer fast and pass the bomb before it bursts on you.'],
  ulta: ['Ulta Hatke', 'The opposite: everyone tries to give the same answer.'],
  team: ['Team Dive', 'Two teams. No repeats inside a team. Match the other side and both get zero.'],
};
const HOW = {
  hatke: ['Everyone gets the same question. Type one answer on your phone.', 'Rare answers score more: 20 for a common one, up to 100 for the rarest.', 'Said the same as a friend? You both get zero.', 'Tap 2x once if you are sure yours is the rarest. If not, you lose 50. The last question is worth triple.'],
  bomb: ['Everyone gets one topic. When the bomb is on you, type an answer that fits and it moves on.', 'No repeats. Nobody knows when it will burst.', 'If it bursts on you, you lose a life. The last one standing wins.', 'You have one card that gets rid of the bomb without an answer. Rare answers can win you another.'],
  ulta: ['Everyone gets the same question. Guess what your friends will say.', 'Type that answer. The more friends who say the same, the more you score.', 'With 3 or more players, if everyone matches you all get 50 extra.', 'No talking, no pointing!'],
  team: ['Two teams, Blue and Yellow. Everyone types their own answer.', 'You can see what your team has said, so do not repeat it.', 'Rare answers score more. If the other team says the same thing, you both get zero.', 'The last question is worth triple. The team with more points wins.'],
};
const how = (mode) => `<div class="how"><h3>How to play ${MODE[mode][0]}</h3><ol>${HOW[mode].map((x) => `<li>${x}</li>`).join('')}</ol></div>`;
const CARD = { reverse: ['Ulta ghuma', 'Reverse it, no answer needed'], skip: ['Aage badha', 'Pass it on, no answer needed'], throw: ['Fek de', 'Throw it at anyone'] };

const path = location.pathname.split('/').filter(Boolean);
const tv = path[0]?.toLowerCase() === 'tv';
const params = new URLSearchParams(location.search);
let room = ((tv ? path[1] : path[0]) || '').toUpperCase();
if (!/^[A-Z]{4}$/.test(room)) room = '';
if (tv) document.body.classList.add('tv');

// Each phone keeps one secret token, so a refresh or a locked screen puts you back in your seat.
const slot = params.get('p') ? '-' + params.get('p') : '';
let token = store.get('hatke-token' + slot);
if (!token) { token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); store.set('hatke-token' + slot, token); }
let myName = store.get('hatke-name' + slot) || '';
let myAv = Number(store.get('hatke-av' + slot) ?? Math.floor(Math.random() * 12)) || 0;

// Questions this phone has already played, sent to each room so they do not come back.
const SEEN = 1000;
let seen = store.get('hatke-seen' + slot) || '';
if (!/^([0-9a-z]{5})*$/.test(seen)) seen = '';
function saw(k) {
  if (!k || tv || seen.endsWith(k)) return;
  seen = [...(seen.match(/.{5}/g) || []).filter((x) => x !== k), k].slice(-SEEN).join('');
  store.set('hatke-seen' + slot, seen);
}

let ws, S = null, prev = null, joined = false, dead = null, tries = 0, lastPong = 0, offset = 0, bestRtt = 1e9, dbl = false, throwing = false, armed = 0, sending = 0, editing = false;
let phaseAt = 0, phaseMs = 16000, flight = null, sheet = null;
const at = {}; // when each player joined or answered, so their hop plays once
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- sound ----------
// The browser only allows sound after a tap. The TV has its own volume; phones have an on and off switch.
const VOL = [0, 0.35, 0.8, 1.6];
let ac, K, master, loudAt = 0, mute = !tv && store.get('hatke-mute') === '1', vol = VOL[store.get('hatke-vol') ?? 2] === undefined ? 2 : +(store.get('hatke-vol') ?? 2);
const running = () => ac?.state === 'running';
function wakeAudio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const limit = ac.createDynamicsCompressor(); limit.threshold.value = -8; limit.ratio.value = 16; limit.attack.value = 0.002; limit.release.value = 0.15;
      master = ac.createGain(); master.gain.value = tv ? VOL[vol] : 1; const soft = ac.createWaveShaper(), room = ac.createGain(); room.gain.value = 0.34; soft.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 2)); // never harsh, however much plays at once
      master.connect(limit).connect(room).connect(soft).connect(ac.destination);
      K = kit(ac, master);
      ac.onstatechange = () => { tellSound(); bed(); if (tv) render(); };
    }
    if (!running()) ac.resume()?.catch?.(() => {});
  } catch { /* no audio */ }
}
for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(e, wakeAudio, { passive: true });
if (tv) wakeAudio(); // a click on the page before this one, such as "Use this as the TV screen", is often enough
// Tells the room whether the TV can be heard. While it can, the phones leave the sound to it.
function tellSound() { if (tv && ws?.readyState === 1) ws.send(JSON.stringify({ t: 'snd', on: running() })); }
const loud = () => tv || !!S?.loud;
const can = () => !mute && running();
const beep = (...a) => { if (can()) K.tone(...a); }; // for this player only, so it stays on the phone
const tone = (...a) => { if (tv || !S?.loud) beep(...a); };
const bang = () => { if (can() && (tv || !S?.loud)) K.bang(); };
const dhol = () => { if (can() && (tv || !S?.loud)) K.dhol(); };
const play = (name, ...a) => { if (tv && can()) K[name](...a); }; // only the TV has these
// Each player keeps one sound on the TV for the whole evening.
const voices = new Map();
function voice(id) {
  if (!voices.has(id)) { for (const k of voices.keys()) if (!S.players.some((p) => p.id === k)) voices.delete(k); const used = new Set(voices.values()); let n = 0; while (used.has(n)) n++; voices.set(id, n); }
  return voices.get(id);
}
// What keeps playing in the background: music while people think, a hissing fuse with the bomb.
const allDone = () => !!S?.players.some((p) => p.on) && S.players.every((p) => p.done || !p.on);
let bedOn = '', bedStop = null, bedHeat = null, heartT;
function bed() {
  const want = !tv || !running() || !S || dead || ny.covering ? '' : S.phase === 'ask' ? 'ask' + S.mode + S.round : S.phase === 'bomb' ? 'bomb' : '';
  if (want !== bedOn) {
    bedStop?.(); bedStop = bedHeat = null; bedOn = want;
    if (want === 'bomb') { [bedHeat, bedStop] = K.fuse(); heartbeat(); }
    else if (want) { const rush = pace(); bedStop = K.music(S.mode, () => rush((S?.deadline || 0) - now(), allDone())); }
  }
  bedHeat?.(S.heat);
}
function heartbeat() { clearTimeout(heartT); if (bedOn !== 'bomb') return; if (S?.heat >= 2) K.heart(); heartT = setTimeout(heartbeat, S?.heat > 2 ? 520 : 850); }
// Runs later, but only if the same screen is still showing.
function later(ms, fn) { const p = S.phase, r = S.round; setTimeout(() => { if (S?.phase === p && S.round === r) fn(); }, ms); }
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* unsupported */ } };
let tickT;
function ticking() {
  clearTimeout(tickT);
  if (S?.phase !== 'bomb') return;
  tone(S.heat > 2 ? 1500 : 1000, 0.035, 'square', tv || S.holder === S.me ? 0.1 : 0.04);
  if (S.holder === S.me) buzz(18);
  tickT = setTimeout(ticking, [720, 430, 240, 130][S.heat] || 720);
}

// ---------- connection ----------
const now = () => Date.now() + offset;
let lastTx = 0;
const tx = (o) => { if (ws?.readyState === 1) { lastTx = Date.now(); ws.send(JSON.stringify(o)); return true; } toast('No connection yet, retrying…'); return false; };
function connect() {
  if (dead || !room) return;
  clearTimeout(connect.t);
  use(dial());
}
const dial = () => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${room}`);
// Plays over this connection from now on. It may already be open: see faster().
function use(sock) {
  ws = sock;
  const slow = setTimeout(() => sock.readyState === 0 && sock.close(), 7000);
  sock.onopen = () => {
    clearTimeout(slow); lastPong = Date.now(); typed = '';
    sock.send(JSON.stringify(tv ? { t: 'join', tv: true, snd: running() } : { t: 'join', token, name: myName, av: myAv, seen }));
    bestRtt = 1e9;
    for (let i = 0; i < 4; i++) setTimeout(() => sock.readyState === 1 && sock.send(JSON.stringify({ t: 'sync', c: Date.now() })), i * 250);
  };
  sock.onmessage = (e) => {
    if (sock !== ws) return;
    lastPong = Date.now();
    if (e.data === 'pong') { if (pinged && Date.now() - pinged > 500) lagged = true; pinged = 0; return; }
    const m = JSON.parse(e.data);
    if (m.t === 'sync') { const rtt = Date.now() - m.c; if (rtt < bestRtt) { bestRtt = rtt; offset = m.now + rtt / 2 - Date.now(); } }
    else if (m.t === 'state') { tries = 0; $('net').hidden = true; if (bestRtt === 1e9) offset = m.s.now - Date.now(); apply(m.s); }
    else if (m.t === 'toast') { toast(m.msg); if (m.bad) { sending = 0; beep(180, 0.16, 'sawtooth', 0.06, 120); buzz(60); say.select(); } }
    else if (m.t === 'emo') floatEmo(m);
    else if (m.t === 'fatal') { dead = m; S = null; $('menu').close(); bed(); render(); }
  };
  sock.onclose = () => {
    clearTimeout(slow);
    if (sock !== ws || dead) return;
    if (S) $('net').hidden = false;
    connect.t = setTimeout(connect, Math.min(3000, 250 * 2 ** tries++) + Math.random() * 250);
  };
  if (sock.readyState === 1) sock.onopen();
}

// Some connections get a slow route to the server and keep it. A new one often gets a better route, so between questions
// a slow phone or TV tries three spare ones, and moves to the fastest without anyone noticing.
const SLOW = 200, GAIN = 50; // ms
let tested = null, testing = false, testAt = 0, testGap = 30000, pinged = 0, lagged = false;
const between = () => joined && !dead && !document.hidden && ws?.readyState === 1 && ['lobby', 'intro', 'reveal', 'boom', 'over'].includes(S?.phase) && Date.now() - lastTx > 1500;
// The middle one of five round trips, or Infinity if the connection fails or takes too long.
const speed = (sock) => new Promise((done) => {
  const times = [];
  let at = 0;
  const end = (v) => { clearTimeout(late); sock.removeEventListener('message', got); sock.removeEventListener('open', ping); sock.removeEventListener('close', lost); done(v); };
  const ping = () => { if (sock.readyState !== 1) return end(Infinity); at = performance.now(); sock.send('ping'); };
  const got = (e) => {
    if (e.data !== 'pong' || !at) return;
    times.push(performance.now() - at); at = 0;
    if (times.length === 5) end(times.sort((a, b) => a - b)[2]); else setTimeout(ping, 60);
  };
  const lost = () => end(Infinity);
  const late = setTimeout(lost, 6000);
  sock.addEventListener('message', got); sock.addEventListener('close', lost);
  if (sock.readyState === 0) sock.addEventListener('open', ping); else ping();
});
async function faster() {
  if (testing || !between() || (tested === ws && !(lagged && Date.now() - testAt > testGap))) return;
  testing = true; lagged = false; testAt = Date.now();
  const old = tested = ws;
  let spare = [];
  try {
    const mine = await speed(old);
    if (mine < SLOW || !between() || ws !== old) return;
    spare = [dial(), dial(), dial()];
    const times = await Promise.all(spare.map(speed)), best = Math.min(...times);
    if (mine - best < GAIN) { testGap = Math.min(testGap * 2, 600000); return; } // the internet itself is slow: ask less often
    if (!between() || ws !== old) { tested = null; return; } // a question has started: try again after it
    const [next] = spare.splice(times.indexOf(best), 1);
    use(next); tested = next; testGap = 30000;
    setTimeout(() => old.close(), 1000);
  } finally { spare.forEach((x) => x.close()); testing = false; }
}
setInterval(() => {
  if (ws?.readyState === 2) return ws.onclose?.(); // stuck while closing
  if (ws?.readyState !== 1) return;
  if (Date.now() - lastPong > 14000) return ws.close(), ws.onclose?.();
  pinged = Date.now(); ws.send('ping');
  faster();
}, 5000);
const revive = () => {
  if (document.hidden || dead || !joined) return;
  if (ws?.readyState === 1) { ws.send('ping'); const at = Date.now(); setTimeout(() => { if (lastPong < at && ws?.readyState === 1) { const old = ws; tries = 0; connect(); old.close(); } }, 2000); }
  else { tries = 0; connect(); }
  keepAwake();
};
document.addEventListener('visibilitychange', revive); addEventListener('online', revive); addEventListener('pageshow', revive);
const keepAwake = async () => { try { if (joined && !document.hidden) await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ } };

// ---------- applying state ----------
function apply(s) {
  prev = S; S = s;
  const swapped = !!prev && prev.round === s.round && s.swaps > prev.swaps;
  const fresh = !prev || prev.phase !== s.phase || prev.round !== s.round || swapped;
  const me = s.me;
  if (fresh) { bits.length = 0; phaseAt = performance.now(); phaseMs = s.deadline ? Math.max(1000, s.deadline - now()) : 16000; flight = null; }
  for (const p of s.players) {
    const old = prev?.players.find((x) => x.id === p.id);
    if (prev && !old) { at['j' + p.id] = performance.now(); play('join', voice(p.id)); }
    if (p.done && old && !old.done) { at['d' + p.id] = performance.now(); if (s.phase === 'ask') play('lock', voice(p.id)); }
  }
  if (!fresh && s.phase === 'bomb' && prev.holder !== s.holder) { flight = { from: prev.holder, at: performance.now() }; play('whoosh'); }
  if (!fresh && s.phase === 'bomb' && s.last) {
    if (s.last.busted && !prev.last?.busted) play('horn', true);
    else if (s.last.no > (prev.last && prev.last.name === s.last.name ? prev.last.no : 0)) play('horn');
  }
  if (sheet && s.phase !== 'lobby') $('menu').close();
  if (me) saw(s.q?.k);
  if (fresh) {
    throwing = false; dbl = !!s.mine?.dbl; sending = 0; armed = 0; editing = false;
    if (swapped) toast('New question!');
    if (['ask', 'get', 'lobby', 'reveal', 'boom', 'over'].includes(s.phase)) say.value = '';
    if (s.phase === 'ask') tone(520, 0.12, 'triangle', 0.12, 780);
    if (s.phase === 'reveal') revealSounds(s);
    if (s.phase === 'boom') { bang(); buzz(s.boom.pid === me ? [300, 80, 400] : 160); smoke(); if (!calm) document.body.animate([0, -14, 12, -10, 8, -5, 3, 0].map((x, i) => ({ transform: `translate(${x}px,${i % 2 ? 7 : -5}px)` })), 560); }
    if (s.phase === 'over') {
      const wait = SUSPENSE(s) * 1000;
      if (wait) play('roll', wait / 1000);
      const party = () => { play('hit'); dhol(); burst(); setTimeout(burst, 600); setTimeout(burst, 1300); };
      if (wait) later(wait, party); else party();
    }
    main.scrollTop = 0;
  }
  if (s.phase === 'ask' && s.mine?.draft && !s.mine.checking && (fresh || s.mine.text !== prev?.mine?.text || prev.mine.checking)) { sending = 0; beep(180, 0.16, 'sawtooth', 0.06, 120); buzz(60); say.focus({ preventScroll: true }); say.select(); }
  if (s.phase === 'bomb') {
    if (prev?.phase === 'bomb' && prev.holder === me && s.holder !== me) { say.value = ''; throwing = false; sending = 0; }
    if (s.holder === me && (prev?.holder !== me || prev?.phase !== 'bomb')) { buzz([80, 40, 80]); beep(880, 0.1); beep(1320, 0.14, 'square', 0.08, 1320, 0.1); say.focus({ preventScroll: true }); }
    if (s.warn && s.warn !== prev?.warn) { sending = 0; beep(180, 0.16, 'sawtooth', 0.06, 120); buzz(60); say.select(); }
    if (prev?.phase !== 'bomb') ticking();
  }
  bed();
  render();
  // A new game was picked: bring its How to play card into view.
  if (!fresh && s.phase === 'lobby' && prev?.set.mode !== s.set.mode) main.querySelector('.how')?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  if (s.phase === 'ask' && fresh) say.focus({ preventScroll: true });
  // With the keyboard open there is little room, so bring "Try again" and "Ask friends to vote" into view.
  if (s.phase === 'ask' && s.mine?.draft && (s.mine.text !== (fresh ? null : prev?.mine?.text) || s.mine.checking !== prev.mine.checking)) main.querySelector('.try, .ai')?.scrollIntoView({ block: 'end' });
}

function revealSounds(s) {
  const rows = s.result.rows, mine = rows.find((x) => x.pid === s.me), end = diveSecs(s) * 1000;
  if (tv) {
    if (!rows.length) return play('flop');
    play('roll', end / 1000);
    if (s.mode !== 'ulta') {
      const seen = new Set(); // people who clashed surface together, so one buzzer is enough
      for (const r of rows) {
        const d = depthOf(r), name = r.clash ? 'clash' : d === 9 ? 'flop' : 'splash';
        if (name !== 'splash' && seen.has(name)) continue;
        seen.add(name); later((0.5 + sink(d)) * 1000, () => play(name, r.tier ?? 0));
      }
    }
  } else if (s.mode !== 'ulta' && rows.length) { tone(520, end / 1000 - 0.5, 'sine', 0.05, 110, 0.4); for (const r of rows) later((0.5 + sink(depthOf(r))) * 1000, () => tone(300 - 45 * (r.tier ?? 0), 0.12, 'sine', 0.12, 90)); }
  later(end, () => {
    render();
    if (tv) { play('hit'); if (s.result.all) play('bell'); else if (s.mode === 'ulta') play(rows.some((r) => r.pts > 0) ? 'good' : 'flop'); }
    if (mine?.pts > 0) { tone(660, 0.12, 'triangle', 0.12); tone(990, 0.22, 'triangle', 0.12, 990, 0.12); } else if (mine) tone(300, 0.4, 'triangle', 0.12, 120);
    if ((mine?.tier === 3 && mine.pts > 0) || s.result.all || (tv && rows.some((r) => r.tier === 3 && r.pts > 0))) burst();
  });
}

// ---------- drawing ----------
const P = (id) => S.players.find((p) => p.id === id) || { name: 'Someone', av: 0 };
const nm = (id) => (id === S.me ? 'You' : esc(P(id).name));
const chip = (p, cls = '', extra = '') => `<span class="p ${p.on ? '' : 'off'} ${p.id === S.me ? 'me' : ''} ${cls}"><i>${AV[p.av]}</i>${esc(p.name)}${extra}</span>`;
const BOMB = `<svg class="bombsvg" viewBox="0 0 200 200" aria-hidden="true"><path d="M112 58q8-40 46-32" fill="none" stroke="#33050b" stroke-width="13" stroke-linecap="round"/><path d="M112 58q8-40 46-32" fill="none" stroke="#ffe9b8" stroke-width="6" stroke-linecap="round"/><g class="spark"><path d="M158 2l6 15 16-6-8 14 15 8-17 3 2 17-13-11-12 12 1-17-17-3 15-8-8-14 15 5z" fill="#ff6a2b"/><circle cx="159" cy="27" r="9" fill="#fff6d8"/></g><clipPath id="bc"><circle cx="96" cy="122" r="66"/></clipPath><circle cx="96" cy="122" r="71" fill="#33050b"/><g clip-path="url(#bc)"><path d="M20 40h160v160H20z" fill="#2f8a43"/><path d="M10 96q86-54 176 4M8 118q88-54 180 4M10 140q86-54 176 4M16 162q80-52 166 4M28 184q68-46 140 4" fill="none" stroke="#17632d" stroke-width="7"/><path d="M52 40q-34 80 20 164M78 40q-34 80 20 164M104 40q-34 80 20 164M130 40q-34 80 20 164" fill="none" stroke="#66b46f" stroke-width="5" opacity=".75"/><path d="M130 66a66 66 0 0 1-50 122 80 80 0 0 0 82-66 66 66 0 0 0-32-56z" fill="#0d3f1c" opacity=".45"/></g></svg>`;
const since = (k) => (performance.now() - (at[k] ?? -1e6)) / 1000;
const hop = (k, cls) => { const t = since(k); return t < 0.8 ? [cls, `--a:${(-t).toFixed(2)}s`] : ['', '']; };
// Everyone waits on the edge of the well and hops once they have answered.
const edge = () => `<div class="edge"><div class="stand">${S.players.map((p) => { const [c, st] = hop('d' + p.id, 'hop'); return `<span class="st ${p.done ? 'done' : ''} ${p.on ? '' : 'off'} ${p.id === S.me ? 'me' : ''} ${S.mode === 'team' ? 't' + p.team : ''} ${c}" style="${st}"><i>${AV[p.av]}</i><small>${p.id === S.me ? 'You' : esc(p.name)}</small></span>`; }).join('')}</div><div class="lip"></div></div>`;
// Sutli Bomb seats: a circle with your own seat at the bottom.
const seats = () => { const o = [...S.order.filter((id) => S.players.some((p) => p.id === id)), ...S.players.map((p) => p.id).filter((id) => !S.order.includes(id))]; const k = Math.max(0, o.indexOf(S.me)); return o.map((id, i) => { const a = Math.PI / 2 + (2 * Math.PI * (i - k)) / o.length; return { id, x: 50 + 41 * Math.cos(a), y: 50 + 41 * Math.sin(a) }; }); };
const circle = (mid) => { const all = seats(), h = all.find((s) => s.id === S.holder); return `<div class="circle ${all.length > 9 ? 'full' : ''}">${all.map((s) => { const p = P(s.id); return `<span class="seat ${p.lives ? '' : 'out'} ${p.on ? '' : 'off'} ${s.id === S.holder ? 'hold' : ''}" style="left:${s.x.toFixed(1)}%;top:${s.y.toFixed(1)}%"><i>${p.lives ? AV[p.av] : '👻'}</i><small>${s.id === S.me ? 'You' : esc(p.name)}</small><span class="dots" aria-label="${p.lives} lives">${'●'.repeat(p.lives)}</span></span>`; }).join('')}<div class="mid">${mid}</div>${h ? `<div class="fly" style="left:${h.x.toFixed(1)}%;top:${h.y.toFixed(1)}%">${BOMB}</div>` : ''}</div>`; };
function throwBomb() {
  const el = main.querySelector('.fly'), t = flight ? performance.now() - flight.at : 1e9;
  if (!el || calm || t > 430 || getComputedStyle(el).position === 'static') return;
  const all = seats(), a = all.find((s) => s.id === flight.from), b = all.find((s) => s.id === S.holder), w = el.parentElement.clientWidth / 100;
  if (!a || !b) return;
  const dx = (a.x - b.x) * w, dy = (a.y - b.y) * w;
  el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: `translate(${dx / 2}px,${dy / 2 - 70}px) scale(1.5) rotate(200deg)`, offset: 0.5 }, { transform: 'none' }], { duration: 430, easing: 'ease-in-out' }).currentTime = t;
}
const question = (q, small = '') => `<div class="q">${small ? `<small>${small}</small>` : ''}<h2>${esc(q.text)}</h2></div>`;
const qr = (text) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" role="img" aria-label="QR code to join" shape-rendering="crispEdges"><path d="M-1-1h${n + 2}v${n + 2}h-${n + 2}z" fill="#fff"/><path d="${d}" fill="#1c0206"/></svg>`; };
const link = () => `${location.origin}/${room}`;
const emoRow = () => (S.me ? `<div class="emo">${EMO.map((e, i) => `<button data-a="emo" data-i="${i}" aria-label="React ${e}">${e}</button>`).join('')}</div>` : '');
const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="set" data-k="${key}" data-v="${v}" aria-pressed="${S.set[key] === v}" ${S.canHost ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;

// The big screen is never a player. The first phone to join is the host and starts the games.
const tvLobby = () => {
  const team = S.set.mode === 'team', here = S.players.filter((p) => p.on);
  return `<div class="tvlob"><div class="tvjoin">${qr(link())}<p>Scan with your phone</p><p class="dim">or open ${esc(location.host)} and enter</p><b>${S.code}</b></div>
    <div class="tvside"><h2 class="big">${here.length ? `${here.length} in the room` : 'Phone nikaalo!'}</h2>
      ${S.players.length ? `<div class="ppl">${S.players.map((p) => chip(p, (team ? 't' + p.team : '') + (since('j' + p.id) < 0.8 ? ' pop' : ''), p.on ? (p.id === S.host ? ' <small>host</small>' : '') : ' <small>away</small>')).join('')}</div>` : '<p>The first phone to join becomes the host and starts the games.</p>'}
      ${S.players.length ? `${how(S.set.mode)}<p class="dim">${setLine()}</p><p class="dim">${here.length < 2 ? 'Waiting for more friends to join' : `${nm(S.host)} picks the game and starts it from their phone`}</p>` : ''}</div></div>`;
};
// Scores so far, always in view on the big screen between questions.
const standings = () => { const ps = [...S.players].sort((a, b) => b.score - a.score); return `<div class="stands late" aria-label="Scores so far">${ps.map((p, i) => `<span class="p ${S.mode === 'team' ? 't' + p.team : ''}">${i + 1}. <i>${AV[p.av]}</i>${esc(p.name)} <b>${p.score}</b></span>`).join('')}</div>`; };
const big = () => innerWidth >= 900 && innerHeight >= 500 && !matchMedia('(pointer:coarse)').matches;

const PEN = { off: 'no penalty', dare: 'dares', sip: 'sips' };
const setLine = () => [S.set.mode === 'bomb' ? '' : `${S.set.rounds} questions, ${S.set.secs} sec`, S.set.mode === 'ulta' ? '' : S.set.packs.length === Object.keys(PACK).length ? 'all topics' : `${S.set.packs.length} topics`, PEN[S.set.penalty]].filter(Boolean).join(', ');
const setSheet = () => `<h2>Settings</h2><div class="set">${S.canHost ? '' : '<p class="dim">Only the host can change these.</p>'}
  ${S.set.mode === 'bomb' ? '' : `<div><h3>Questions</h3>${seg('rounds', [[5, '5'], [7, '7'], [10, '10']])}</div><div><h3>Time to answer</h3>${seg('secs', [[40, '40 sec'], [60, '1 min'], [90, '90 sec']])}</div>`}
  ${S.set.mode === 'ulta' ? '' : `<div><h3>Topics</h3><div class="seg">${Object.entries(PACK).map(([k, l]) => `<button data-a="pack" data-v="${k}" aria-pressed="${S.set.packs.includes(k)}" ${S.canHost ? '' : 'disabled'}>${l}</button>`).join('')}</div></div>`}
  <div><h3>Penalty for the round's loser</h3>${seg('penalty', [['off', 'None'], ['dare', 'Dare'], ['sip', 'Sip or paani']])}</div><button class="btn" data-a="close">Done</button></div>`;
// Host only. It takes two taps, so nobody changes a question by accident.
const swapBtn = () => (S.me && S.canHost && S.swapsLeft > 0 ? `<button class="btn alt" data-a="swap">${armed ? 'Tap again to change it' : `Change question (${S.swapsLeft} left)`}</button>` : '');
const screens = {
  home() {
    const screen = big() ? `<div class="astv"><button class="btn" data-a="tv">${room ? `Show room ${room} on this screen` : 'Use this as the TV screen'}</button><p>For a laptop or TV. It only shows the game: everyone plays on their phone.</p></div><p class="or">or play on this device</p>` : '';
    return `<div class="home ${screen ? 'split' : ''}"><div class="poster">${BOMB}<h1>हटके</h1><p>Give the answer nobody else will.</p></div>${screen}
      <div class="play"><div><label for="name">Your name</label><input class="field" id="name" maxlength="14" autocomplete="off" value="${esc(myName)}" placeholder="What do friends call you?"></div>
      <div class="avs" role="group" aria-label="Pick your avatar">${AV.map((a, i) => `<button data-a="av" data-i="${i}" aria-pressed="${i === myAv}" aria-label="Avatar ${i + 1}">${a}</button>`).join('')}</div>
      ${room ? `<button class="btn" data-a="join">Join room ${room}</button><button class="btn alt" data-a="other">Not this room</button>`
    : `<button class="btn" data-a="new">Start a new room</button>
      <div class="row"><input class="field" id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Room code" aria-label="Room code"><button class="btn" data-a="code">Join</button></div>`}</div></div>`;
  },
  dead() {
    return `<div class="center"><h2 class="big">Arre!</h2><p>${esc(dead.msg)}</p><button class="btn" data-a="${dead.code === 'moved' ? 'reload' : 'home'}">${dead.code === 'moved' ? 'Play here instead' : 'Back to start'}</button></div>`;
  },
  lobby() {
    if (tv) return tvLobby();
    const team = S.set.mode === 'team';
    const n = S.players.filter((p) => p.on).length;
    const kick = (p) => (S.canHost && p.id !== S.me && S.me ? `<button data-a="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">×</button>` : '');
    return `<div class="stackv"><div class="codebox">${qr(link())}<div><p>Scan, or open ${esc(location.host)} and enter</p><b>${S.code}</b><p>${n} of 15 here</p></div></div>
      ${S.me ? '<div class="two"><button class="btn alt" data-a="share">Send the link</button><button class="btn alt" data-a="settings">Settings</button></div>' : ''}
      <p class="dim setline">${setLine()}</p>
      <div class="ppl">${S.players.map((p) => chip(p, (team ? 't' + p.team : '') + (since('j' + p.id) < 0.8 ? ' pop' : ''), (p.id === S.host ? ' <small>host</small>' : '') + kick(p))).join('')}</div>
      ${team && S.me ? `<div class="row"><button class="btn alt" data-a="team">Switch my team</button>${S.canHost ? '<button class="btn alt" data-a="shuffle">Shuffle teams</button>' : ''}</div>` : ''}
      <div class="modes">${Object.entries(MODE).map(([k, [t, d]]) => `<button data-a="set" data-k="mode" data-v="${k}" aria-pressed="${S.set.mode === k}" ${S.canHost ? '' : 'disabled'}><b>${t}</b><span>${d}</span></button>`).join('')}</div>
      ${how(S.set.mode)}
      ${S.me ? `<div class="foot">${S.canHost ? `<button class="btn" data-a="start">Start ${MODE[S.set.mode][0]}</button>` : `<p class="dim" style="text-align:center">Waiting for ${nm(S.host)} to start</p>`}</div>` : ''}</div>`;
  },
  intro() {
    return `<div class="center">${how(S.mode)}${S.deadline ? '<p class="dim">Get ready!</p>' : nextBtn()}</div>`;
  },
  ask() {
    const last = S.round === S.total && S.mode !== 'ulta';
    const m = S.mine;
    const done = S.players.filter((p) => p.done).length;
    return `<div class="stackv askv">${question(S.q, last ? 'Final question: triple points' : `Question ${S.round} of ${S.total}`)}
      ${swapBtn()}
      ${m?.checking ? `<div class="said ai" role="status"><p>AI is checking<i></i><i></i><i></i></p><b>${esc(m.text)}</b></div>`
    : m?.draft ? `<div class="said try"><p>${m.why ? `AI says no: ${esc(m.why)}` : 'Not on our list. Check it, or type another:'}</p><b>${esc(m.text)}</b><div class="row"><button data-a="retry">Try again</button><button data-a="keep">${S.players.filter((p) => p.on).length > 1 ? 'Ask friends to vote' : 'Skip this one'}</button></div></div>`
    : m ? `<div class="said"><p>${m.unknown ? 'Your friends will vote on this' : `${m.ai ? 'AI says yes! ' : ''}Locked in${m.dbl ? ' with 2x' : ''}`}</p><b>${esc(m.name || m.text)}</b>${editing ? '<p>Type the new one and tap Send</p>' : ''}<div class="row"><button data-a="${editing ? 'unchange' : 'change'}">${editing ? 'Keep this one' : 'Change answer'}</button></div></div>` : ''}
      ${S.mates?.length ? `<div class="note"><b>Your team said</b><br>${S.mates.map((x) => `${esc(P(x.id).name)}: ${esc(x.text)}`).join('<br>')}</div>` : ''}
      <div class="wait">${tv ? '<p class="tell">Type your answer on your phone</p>' : ''}<p>${done} of ${S.players.filter((p) => p.on || p.done).length} answered</p>${edge()}</div></div>`;
  },
  match() {
    return `<div class="stackv">${question(S.q)}<div class="said ai" role="status"><p>Matching answers<i></i><i></i><i></i></p></div></div>`;
  },
  vote() {
    return `<div class="stackv">${question(S.q, 'Is it right? And how rare?')}<ul class="rows one ballot">${S.pending.map((x, i) => `<li class="r" style="--i:${i}"><span class="av">${AV[P(x.pid).av]}</span><div><b>${esc(x.text)}</b><span>${nm(x.pid)}, ${x.n} voted</span></div>${!S.me || x.pid === S.me ? '' : `<div class="rate" role="group" aria-label="Vote on ${esc(x.text)}">${[['Nahi', 0], ['Theek hai', 40], ['Hatke', 70], ['Ekdum!', 100]].map(([l, n], d) => `<button data-a="vote" data-id="${x.pid}" data-d="${d}" aria-pressed="${x.my === d}">${l}<small>${n * S.mult}</small></button>`).join('')}</div>`}</li>`).join('')}</ul>${nextBtn()}</div>`;
  },
  reveal() {
    const R = S.result, T = diveSecs(S);
    let body;
    if (!R.rows.length) body = '<div class="note" style="text-align:center"><b>Nobody answered</b></div>';
    else if (S.mode === 'ulta') {
      const by = new Map();
      for (const r of [...R.rows].reverse()) by.set(r.text, [...(by.get(r.text) || []), r]);
      body = `<ul class="rows one">${[...by].map(([t, rs], i) => `<li class="r grp ${rs[0].pts <= 0 ? 'zero' : i ? '' : 'deep'}" style="--i:${i * 2}"><div><b>${esc(t)}</b><span class="faces">${rs.map((r) => `<span><i>${AV[P(r.pid).av]}</i>${nm(r.pid)}</span>`).join('')}</span></div><span class="pts">${rs[0].pts > 0 ? '+' : ''}${rs[0].pts}</span></li>`).join('')}</ul>`;
    } else {
      const list = [...R.rows].reverse().map((r, i) => {
        const why = r.clash ? `Same as ${r.clash.map(nm).join(', ')}` : r.no ? (r.why ? `AI said no: ${esc(r.why)}` : 'Not accepted') : r.ai ? `AI says ${TIER[r.tier].toLowerCase()}` : r.voted ? `Friends said ${TIER[r.tier].toLowerCase()}` : TIER[r.tier];
        const x = r.dbl ? (r.won ? ', 2x worked' : ', 2x failed') : r.spare ? ', not counted' : '';
        return `<li class="r ${r.pts <= 0 ? 'zero' : r.tier === 3 ? 'deep' : ''} ${S.mode === 'team' ? 't' + P(r.pid).team : ''}" style="--i:${i}"><span class="av">${AV[P(r.pid).av]}</span><div><b>${esc(r.text)}</b><span>${nm(r.pid)}: ${why}${x}</span></div><span class="pts">${r.pts > 0 ? '+' : ''}${r.pts}</span></li>`;
      }).join('');
      const wells = S.mode === 'team' ? [0, 1].map((t) => well(R.rows.filter((r) => P(r.pid).team === t), T, t)).join('') : well(R.rows, T);
      body = `<div class="wells">${wells}</div>${S.mode === 'team' ? `<div class="late">${teams(R)}</div>` : ''}<ul class="rows">${list}</ul>`;
    }
    return `<div class="stackv" style="--T:${T}s">${question(S.q)}${R.all ? '<h2 class="big late" style="text-align:center">Ek dimaag!</h2>' : ''}${body}
      ${tv ? standings() : ''}<div class="late stackv notes">${tv ? R.rows.filter((r) => r.why).map((r) => `<div class="note"><b>AI said no to ${esc(r.text)}:</b> ${esc(r.why)}</div>`).join('') : ''}${pen(R.penalty)}${R.missed?.length ? `<div class="note"><b>Hatke answers you missed</b><br>${R.missed.map(esc).join(', ')}</div>` : ''}${emoRow()}</div>${nextBtn()}</div>`;
  },
  pick() {
    if (S.picker === S.me) return `<div class="stackv"><h2 class="big" style="text-align:center">Bhoot ji, pick one</h2>${S.options.map((o, i) => `<button class="btn" data-a="cat" data-i="${i}">${esc(o.text)}</button>`).join('')}</div>`;
    return `<div class="center"><h2 class="big">Bhoot mode</h2><p>${nm(S.picker)} is out, so they pick the next category.</p>${ring()}</div>`;
  },
  get() {
    return `<div class="arena">${question(S.q, 'Get ready')}${circle(`<p class="who">${nm(S.holder)} ${S.holder === S.me ? 'start' : 'starts'}</p>`)}${swapBtn()}</div>`;
  },
  bomb() {
    const mine = S.holder === S.me, l = S.last, meP = P(S.me), ghost = S.me && !meP.lives;
    let line = 'Go!';
    if (l) line = l.card ? `${nm(l.pid)} used ${CARD[l.card][0]}` : l.busted && l.ai ? `AI says no to "${esc(l.name)}": ${esc(l.why)}` : l.busted ? `Jhooth! "${esc(l.name)}" came back` : `${nm(l.pid)} said ${esc(l.name)}${l.life ? ' and won a life' : ''}${l.job ? ' (AI is checking)' : l.ai ? ', AI says yes!' : l.known ? '' : ' (not on our list)'}`;
    if (mine && S.warn) line = S.warnWhy ? `AI says no: ${esc(S.warnWhy)}. Try another, or:` : 'Not on our list! Try another, or:';
    const acts = [];
    if (l && !l.known && !l.job && l.pid !== S.me && S.me) acts.push(`<button class="jh" data-a="jhooth" ${l.mine ? 'disabled' : ''}>Jhooth! ${l.no}/${l.need}</button>`);
    if (mine && S.card && !throwing) acts.push(`<button data-a="card">${CARD[S.card][0]}: ${CARD[S.card][1]}</button>`);
    if (mine && throwing) S.players.filter((p) => p.lives && p.on && p.id !== S.me).forEach((p) => acts.push(`<button data-a="throw" data-id="${p.id}">${AV[p.av]} ${esc(p.name)}</button>`));
    if (mine && S.warn) acts.unshift(`<button class="jh" data-a="sure">Send "${esc(S.warn)}" anyway</button>`);
    if (ghost) acts.push(`<button data-a="phoonk" ${S.puffed ? 'disabled' : ''}>Phoonk: shorten the fuse</button>`);
    return `<div class="arena h${S.heat}">${question(S.q)}${circle(`<p class="who">${mine ? 'Tera number!' : `${nm(S.holder)} has it`}</p><p class="line">${line}</p>`)}${acts.length ? `<div class="act">${acts.join('')}</div>` : ''}</div>`;
  },
  boom() {
    const b = S.boom;
    return `<div class="center boomv"><h2 class="big">Dhadaam!</h2><span class="burnt">${AV[P(b.pid).av]}</span><p style="font-size:24px;font-weight:800">${b.pid === S.me ? 'It burst on you' : `It burst on ${nm(b.pid)}`}${b.out ? `. ${b.pid === S.me ? 'You are' : 'They are'} a bhoot now.` : ''}</p>
      ${pen(b.penalty)}${b.missed.length ? `<p class="dim">You could have said ${b.missed.map(esc).join(', ')}</p>` : ''}${ring()}${emoRow()}${nextBtn()}</div>`;
  },
  over() {
    const ps = [...S.players].sort((a, b) => (S.mode === 'bomb' ? (b.id === S.winner) - (a.id === S.winner) : 0) || b.score - a.score);
    if (S.matched != null) return `<div class="stackv" style="--T:${SUSPENSE(S)}s"><h2 class="big late" style="text-align:center;color:var(--yel)">${S.matched} out of ${S.total} matched!</h2>${duo(ps)}${emoRow()}${overFoot()}</div>`;
    let head;
    if (S.mode === 'team') { const [a, b] = S.teamScore; head = a === b ? 'Barabari!' : a > b ? 'Blue team wins!' : 'Yellow team wins!'; }
    else { if (!ps.length) return '<div class="center"><h2 class="big">Sab chale gaye!</h2><p>Everyone has left the room.</p></div>'; const top = S.mode === 'bomb' ? ps.slice(0, 1) : ps.filter((p) => p.score === ps[0].score); head = top.length > 1 ? 'It is a tie!' : top[0].id === S.me ? 'You win!' : `${esc(top[0].name)} wins!`; }
    return `<div class="stackv" style="--T:${SUSPENSE(S)}s"><h2 class="big late" style="text-align:center;color:var(--yel)">${head}</h2>${S.mode === 'team' ? teams() : S.mode === 'bomb' && S.winner ? `<p class="dim late" style="text-align:center">${S.players.filter((p) => p.lives).length > 1 ? 'No new questions left, so most lives wins' : 'Last one standing wins'}, whatever the points say.</p>` : ''}
      ${podium(ps)}<ul class="rows one">${(S.mode === 'team' ? ps : ps.slice(3)).map((p, i) => `<li class="r ${S.mode === 'team' ? 't' + p.team : ''}" style="--i:${i + 8}"><span class="av">${AV[p.av]}</span><div><b>${esc(p.name)}</b></div><span class="pts">${p.score}</span></li>`).join('')}</ul>${awards()}${emoRow()}${overFoot()}</div>`;
  },
};
// The well: everyone jumps in, and the rarer the answer, the deeper they sink.
const DEPTH = tv ? [24, 41, 59, 78] : [22, 42, 64, 87];
const depthOf = (r) => (!r.clash && !r.no && r.tier != null ? DEPTH[r.tier] : 9);
const sink = (d) => 0.4 + d * 0.028;
// With the sound on the TV, results wait a moment for the drum roll.
const SUSPENSE = (s) => (tv ? running() : s.loud) && s.players.length ? 1.6 : 0;
const diveSecs = (s) => (!s.result.rows.length ? 0 : s.mode === 'ulta' ? (SUSPENSE(s) ? 1.2 : 0) : +(0.9 + sink(Math.max(...s.result.rows.map(depthOf)))).toFixed(2));
const well = (rows, T, t) => {
  const low = Math.max(9, ...rows.map(depthOf));
  // Each depth label goes on whichever side has more free space, so no avatar covers it.
  // It stays off when both sides are taken. Names under an avatar reach further down on the TV.
  const mark = (i) => {
    const reach = t === undefined ? 0 : i === 3 ? 25 : tv ? 36 : 24;
    const xs = rows.flatMap((r, k) => { const up = DEPTH[i] - depthOf(r); return up >= 0 && up <= reach ? [(k + 0.5) / rows.length] : []; });
    const l = xs.length ? Math.min(...xs) : 1, r = xs.length ? 1 - Math.max(...xs) : 1;
    if (Math.max(l, r) < (t === undefined ? 0.13 : 0.28)) return '';
    return `<span class="mark ${(xs.length ? l < r : i < 2) ? 'rt' : ''} ${t !== undefined && i < 3 ? 'up' : ''}" style="top:${DEPTH[i]}%">${TIER[i]}</span>`;
  };
  return `<div class="well ${t === undefined ? '' : 'w' + t}"><div class="sea ${rows.length > (t === undefined ? 6 : 3) ? 'many' : ''}" style="--n:${rows.length || 1};--cam:${-Math.min(44, Math.max(0, low - 33))}%;--D:${(T / 0.8).toFixed(2)}s"><span class="wave"></span>${[12, 31, 55, 74, 90].map((x, i) => `<span class="bub" style="left:${x}%;--k:${i}"></span>`).join('')}${TIER.map((_, i) => mark(i)).join('')}${rows.map((r, i) => {
    const d = depthOf(r), ok = d !== 9;
    return `<span class="dv ${ok ? '' : 'flop'} ${ok && r.tier === 3 ? 'gem' : ''} ${t === undefined ? '' : 't' + t} ${r.pid === S.me ? 'me' : ''}" style="left:${((i + 0.5) / rows.length) * 100}%;top:${d}%;--t:${sink(d).toFixed(2)}s"><i>${AV[P(r.pid).av]}</i><small>${nm(r.pid)}</small>${tv ? `<em>${esc(r.text)}</em><b class="late">${r.pts > 0 ? '+' : ''}${r.pts}</b>` : ''}</span>`;
  }).join('')}</div></div>`;
};
// Left out for anyone who has since left the room.
const awards = () => {
  const list = (S.awards || []).map((x) => ({ ...x, pids: x.pids.filter((id) => S.players.some((p) => p.id === id)) })).filter((x) => x.pids.length);
  return list.length ? `<div class="awards late">${list.map((x) => `<div class="note"><b>${x.title}</b><p>${x.pids.map((id) => nm(id)).join(', ')}</p><small>${x.n} ${x.why}</small></div>`).join('')}</div>` : '';
};
const overFoot = () => (S.canHost ? '<div class="foot stackv"><button class="btn" data-a="start">Play again</button><button class="btn alt" data-a="lobby">Change the game</button></div>' : S.me ? '<p class="dim" style="text-align:center">Waiting for the host to start another</p>' : '');
// Ulta Hatke with two players: one result for both.
function duo(ps) {
  const x = S.matched / S.total;
  const line = x === 1 ? 'Ek dimaag, do phone!' : x >= 0.7 ? 'Almost ek dimaag!' : x >= 0.4 ? 'Achhi jodi!' : x > 0 ? 'Thodi aur dosti chahiye!' : 'Do alag duniya!';
  return `<div class="podium team"><div class="pod r1"><span class="crew">${ps.map((p) => `<i>${AV[p.av]}</i>`).join('')}</span>${S.matched ? GARLAND : ''}<b>${ps.map((p) => nm(p.id)).join(' + ')}</b><div class="blk">${S.matched} / ${S.total}</div></div></div><p class="lead late" style="text-align:center">${line}</p>`;
}
// Top three on a podium. In Team Dive the whole winning team stands together.
function podium(ps) {
  if (S.mode === 'team') {
    const [a, b] = S.teamScore, win = ps.filter((p) => a === b || p.team === (a > b ? 0 : 1));
    return `<div class="podium team"><div class="pod r1"><span class="crew">${win.map((p) => `<i>${AV[p.av]}</i>`).join('')}</span>${GARLAND}<div class="blk">1</div></div></div>`;
  }
  const rank = (p, i) => (S.mode === 'bomb' ? i + 1 : ps.filter((x) => x.score > p.score).length + 1);
  const pod = ps.slice(0, 3).map((p, i) => { const r = rank(p, i); return `<div class="pod r${r}"><span class="face"><i>${AV[p.av]}</i>${r === 1 ? GARLAND : ''}</span><b>${p.id === S.me ? 'You' : esc(p.name)}</b><span>${p.score} pts</span><div class="blk">${r}</div></div>`; });
  return `<div class="podium">${[pod[1], pod[0], pod[2]].filter(Boolean).join('')}</div>`;
}
const pen = (p) => (p ? `<div class="note"><b>${nm(p.pid)}:</b> ${esc(p.text)}</div>` : '');
const teams = (R) => `<div class="versus">${[0, 1].map((t) => `<div>${t ? 'Yellow' : 'Blue'} team<b>${S.teamScore[t]}</b>${R ? `+${R.gain[t]} this round` : ''}</div>`).join('')}</div>`;
// Results stay up until the host moves on. If the host's phone is away, everyone gets the button.
const nextBtn = () => {
  const label = S.phase === 'intro' ? 'Let\'s go' : S.phase === 'vote' ? 'Finish voting' : S.phase === 'boom' ? (S.players.filter((p) => p.lives).length > 1 ? 'Next round' : 'See the winner') : S.round >= S.total ? 'Final scores' : 'Next question';
  if (S.canHost) return `<div class="foot"><button class="btn" data-a="next">${label}</button></div>`;
  return S.phase === 'vote' ? '' : `<p class="dim late" style="text-align:center">${P(S.host).on ? `Waiting for ${nm(S.host)} to tap ${label}` : `Anyone can tap ${label}`}</p>`;
};
const ring = () => { const o = S.order.map(P).filter((p) => p.id); const rest = S.players.filter((p) => !S.order.includes(p.id)); return `<div class="ring">${[...o, ...rest].map((p) => chip(p, `${p.id === S.holder && S.phase !== 'boom' ? 'hold' : ''} ${p.lives ? '' : 'out'}`, p.lives ? ` <span class="dots" aria-label="${p.lives} lives">${'●'.repeat(p.lives)}</span>` : '')).join('')}</div>`; };

let lastHtml = '', scene = '', drawn = {}, press = 0;
// While a finger is on a button the screen waits, so a friend's vote or answer cannot redraw it and lose the tap.
const lift = () => { if (press) { clearTimeout(press); press = 0; render(); } };
main.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) return; clearTimeout(press); press = setTimeout(lift, 700); });
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { if (press) { clearTimeout(press); press = setTimeout(lift, 80); } });
function render() {
  const key = dead ? 'dead' : !S ? (joined ? 'load' : 'home') : S.phase;
  let html = key === 'load' ? '<p class="load">Joining…</p>' : screens[key]();
  if (tv && S && !(document.fullscreenElement && running())) html += '<button class="btn tvfull" data-a="full">Full screen with sound</button>';
  if (tv && S && S.phase !== 'lobby') html += `<div class="tvq">${qr(link())}${S.code}</div>`;
  if (html !== lastHtml && !press) {
    drawn = { p: S?.phase, r: S?.round, v: S?.swaps };
    // When a screen is redrawn halfway, --el moves its animations on to where they had got to.
    const y = main.scrollTop;
    main.style.setProperty('--el', S && phaseAt ? `${((performance.now() - phaseAt) / 1000).toFixed(2)}s` : '0s');
    main.innerHTML = html;
    main.scrollTop = prev && S && prev.phase === S.phase && prev.round === S.round ? y : 0;
    lastHtml = html;
    if (S?.phase === 'bomb') throwBomb();
  }
  $('top').hidden = !S;
  // The TV page is laid out for 1440 by 810 and scaled to the real screen. Nobody can scroll a TV, so a page that is still too tall shrinks.
  const page = tv && S && main.firstElementChild;
  if (page) {
    let z = Math.min(innerWidth / 1440, innerHeight / 810);
    document.body.style.setProperty('--z', z);
    page.style.zoom = z;
    for (const min = z * 0.6; z > min && main.scrollHeight > main.clientHeight + 1;) page.style.zoom = z *= 0.96;
  }
  const me = S?.me && P(S.me);
  const mode = S ? (S.phase === 'lobby' ? S.set.mode : S.mode) : 'hatke';
  const wide = innerWidth > innerHeight * 1.1, art = mode + wide;
  if (scene !== art) { scene = art; $('scene').innerHTML = (wide ? WIDE : SCENE)[mode]; for (const k in SCENE) document.body.classList.toggle('m-' + k, k === mode); document.querySelector('meta[name=theme-color]').content = THEME[mode]; }
  if (sheet && $('menu').open) { const f = document.activeElement?.dataset; $('menu').innerHTML = setSheet(); if (f?.v) $('menu').querySelector(`[data-v="${f.v}"]${f.k ? `[data-k="${f.k}"]` : ''}`)?.focus(); }
  const early = S?.phase === 'reveal' && performance.now() - phaseAt < diveSecs(S) * 1000 - 20 ? S.result.rows.find((r) => r.pid === S.me)?.pts || 0 : 0;
  $('vol').hidden = !(tv && S);
  if (S) { $('menuBtn').textContent = S.code; $('mine').textContent = me && S.phase !== 'lobby' && S.mode !== 'bomb' ? `${me.score - early} pts` : ''; }
  box();
  clock();
  typingSoon(); // the bomb may have just landed on someone who had a word ready
}

// The answer box and its 2x button: shown while there is something to type.
function box() {
  const me = S?.me && P(S.me);
  const bomb = S?.phase === 'bomb';
  document.body.classList.toggle('hot', !!(bomb && S.me && S.holder === S.me));
  const show = !!me && ((S.phase === 'ask' && (!S.mine || S.mine.draft || editing)) || (['bomb', 'get'].includes(S.phase) && me.lives > 0));
  composer.hidden = !show;
  $('dbl').hidden = !(show && S.phase === 'ask' && S.canDouble);
  $('dbl').setAttribute('aria-pressed', dbl);
  say.placeholder = bomb ? (S.holder === S.me ? 'Jaldi!' : 'Keep one ready') : S?.phase === 'get' ? 'Think of one' : 'Type your answer';
  if (!show && document.activeElement === say) say.blur();
}

// What is typed but not sent also goes to the room, which sends it for you if time runs out.
let typed = '', typingT = 0;
function typingNow() {
  typingT = 0;
  if (!S?.me || composer.hidden || ws?.readyState !== 1 || !(S.phase === 'ask' || (S.phase === 'bomb' && S.holder === S.me))) return;
  const msg = JSON.stringify({ t: 'typing', r: S.round, v: S.swaps, turn: S.turn, text: say.value.trim(), dbl, edit: editing });
  if (msg !== typed) ws.send(typed = msg);
}
const typingSoon = () => { typingT ||= setTimeout(typingNow, 200); };
say.addEventListener('input', typingSoon);

function clock() {
  const live = S?.deadline && ['ask', 'vote', 'reveal', 'pick'].includes(S.phase);
  $('clock').hidden = $('bar').hidden = !live;
  if (!live) return;
  const left = Math.max(0, S.deadline - now());
  const secs = Math.ceil(left / 1000);
  const total = S.phase === 'ask' ? S.set.secs * 1000 : phaseMs;
  $('bar').firstElementChild.style.transform = `scaleX(${Math.min(1, left / total)})`;
  if ($('clock').textContent !== String(secs)) {
    $('clock').textContent = secs;
    $('clock').classList.toggle('low', secs <= 5);
    if (S.phase === 'ask' && secs <= 5 && secs > 0 && !S.mine && !allDone()) tone(700, 0.05, 'square', 0.05);
  }
}
setInterval(clock, 100);

// ---------- small effects ----------
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove('on'); toastT = setTimeout(() => { t.textContent = ''; }, 250); }, 2300); }
function floatEmo(m) {
  if (!S || ny.tap(P(m.id).name, m.id === S.me)) return;
  if (tv) emoSound(m);
  if ($('emos').childElementCount > 24) return;
  const s = document.createElement('span'); s.textContent = EMO[m.e]; s.style.left = 8 + Math.random() * 76 + '%';
  const n = document.createElement('small'); n.textContent = P(m.id).name; s.append(n); $('emos').append(s); setTimeout(() => s.remove(), 2200);
}
// Every reaction has a sound on the TV. When several people send the same one together, it becomes a storm.
const taps = EMO.map(() => new Map()), emoAt = EMO.map(() => -1e6), stormAt = EMO.map(() => -1e6);
function emoSound(m) {
  const t = performance.now(), who = taps[m.e]; who.set(m.id, t);
  for (const [id, x] of who) if (t - x > 2500) who.delete(id);
  if (who.size >= (S.players.filter((p) => p.on).length > 3 ? 3 : 2) && t - stormAt[m.e] > 5000) {
    stormAt[m.e] = emoAt[m.e] = t; who.clear(); play('emo', m.e, true);
    if (!calm) for (let i = 0; i < 36; i++) {
      const s = document.createElement('span'); s.className = 'storm'; s.textContent = EMO[m.e];
      s.style.cssText = `left:${Math.random() * 94}%;font-size:${50 + Math.random() * 90}px;animation-delay:${(Math.random() * 1.1).toFixed(2)}s`; $('storm').append(s); setTimeout(() => s.remove(), 3700);
    }
  } else if (t - emoAt[m.e] > 350 && t - stormAt[m.e] > 1500) { emoAt[m.e] = t; play('emo', m.e); }
}
const bits = []; let fxOn = false, fxAt = 0;
function burst(cols = ['#ffc31f', '#fff1d2', '#2f8a43', '#ff6a2b', '#4a90e2']) {
  if (calm) return;
  const c = $('fx'); if (!fxOn) { c.width = innerWidth; c.height = innerHeight; }
  const x = innerWidth * (0.25 + Math.random() * 0.5), y = innerHeight * (0.25 + Math.random() * 0.2);
  for (let i = 0; i < 70; i++) { const a = Math.random() * 6.3, v = 2 + Math.random() * 9; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, l: 1, c: cols[i % cols.length], r: 3 + Math.random() * 5 }); }
  if (!fxOn) { fxOn = true; requestAnimationFrame(fx); }
}
// The sutli bomb goes off: grey smoke, and red and white paper flying everywhere.
function smoke() {
  if (calm) return;
  burst(['#c22f1c', '#fff1d2', '#2f8a43', '#ffc31f']); burst(['#c22f1c', '#fff1d2', '#e8d9b0']);
  for (let i = 0; i < 16; i++) { const a = Math.random() * 6.3; bits.unshift({ x: innerWidth / 2, y: innerHeight * 0.4, vx: Math.cos(a) * 3.4, vy: Math.sin(a) * 2.6 - 1, l: 0.75, c: i % 2 ? '#8b8078' : '#5d5550', r: 26 + Math.random() * 30, puff: true }); }
}
// Moves by real time, not by frame, so a slow phone finishes at the same moment as a fast one.
function fx(t) {
  const c = $('fx'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const all = fxAt ? Math.max(0, t - fxAt) / 16.7 : 1, k = Math.min(all, 6); fxAt = t;
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.x += b.vx * k; b.y += b.vy * k; b.vy += (b.puff ? -0.03 : 0.22) * k; b.vx *= 0.98 ** k; b.l -= (b.puff ? 0.009 : 0.014) * all;
    if (b.l <= 0) { bits.splice(i, 1); continue; }
    g.globalAlpha = b.l; g.fillStyle = b.c;
    if (b.puff) { b.r += 0.9 * k; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); } else g.fillRect(b.x, b.y, b.r, b.r);
  }
  if (bits.length) requestAnimationFrame(fx); else { fxOn = false; fxAt = 0; }
}
// New Year's Eve: the clock, the final minute and the midnight show.
const ny = newYear({ tv, now, state: () => (joined && !dead ? S : null), audio: () => (can() && (tv || !S?.loud) ? { ac, K, out: master } : null), quiet: () => mute, level: () => (tv ? Math.min(1, VOL[vol]) : 1), tx, buzz, toast, changed: () => bed(), calm, params, AV, esc });

// ---------- input ----------
const saveMe = () => { const n = $('name'); if (n) { myName = n.value.trim(); store.set('hatke-name' + slot, myName); store.set('hatke-av' + slot, myAv); } };
function enter() {
  saveMe();
  if (!myName) { toast('Pehle naam toh batao!'); $('name').focus(); return; }
  joined = true; history.replaceState(null, '', `/${room}${location.search}`); render(); connect(); keepAwake();
}
const doJoinCode = () => { const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) return toast('The code has 4 letters.'); room = c; enter(); };
const late = () => ny.hold((S.phase === 'lobby' ? S.set.mode : S.mode) === 'bomb' ? 55 : S.set.secs);
const actions = {
  av(b) { saveMe(); myAv = +b.dataset.i; store.set('hatke-av' + slot, myAv); main.querySelectorAll('.avs button').forEach((x) => x.setAttribute('aria-pressed', x === b)); },
  async new(b) {
    saveMe(); if (!myName) { toast('Pehle naam toh batao!'); return $('name').focus(); }
    b.disabled = true;
    try { const r = await fetch('/api/new', { method: 'POST' }); const j = await r.json(); if (!j.code) throw 0; room = j.code; enter(); } catch { toast('Could not make a room. Check your internet.'); b.disabled = false; }
  },
  async tv(b) {
    saveMe(); b.disabled = true;
    try { if (!room) { const j = await (await fetch('/api/new', { method: 'POST' })).json(); if (!j.code) throw 0; room = j.code; } location.href = `/tv/${room}${location.search}`; } catch { toast('Could not make a room. Check your internet.'); b.disabled = false; }
  },
  async full() { wakeAudio(); try { await document.documentElement.requestFullscreen(); } catch { /* not allowed here */ } setTimeout(render, 150); },
  join: enter, code: doJoinCode,
  other() { saveMe(); room = ''; history.replaceState(null, '', '/' + location.search); render(); },
  home() { location.href = '/'; }, reload() { location.reload(); },
  how() { $('menu').innerHTML = `${how(S.phase === 'lobby' ? S.set.mode : S.mode)}<button class="btn" data-a="close">Got it</button>`; },
  settings() { sheet = 'set'; $('menu').innerHTML = setSheet(); $('menu').showModal(); },
  menu() {
    const d = $('menu');
    d.innerHTML = `<h2>Room ${S.code}</h2><div class="stackv"><div class="codebox">${qr(link())}<p>Friends can scan this any time, even mid-game.</p></div>
      <button class="btn alt" data-a="how">How to play</button><button class="btn alt" data-a="share">Send the link</button>${tv ? '' : `<button class="btn alt" data-a="mute">${mute ? 'Turn sound on' : 'Turn sound off'}</button>`}
      ${tv ? '' : `<a class="btn alt" href="/tv/${S.code}" target="_blank" rel="noopener" style="text-decoration:none">Open the big screen view</a>`}
      ${S.canHost && S.phase !== 'lobby' ? '<button class="btn alt" data-a="lobby">End this game</button>' : ''}${S.me ? '<button class="btn alt" data-a="leave">Leave the room</button>' : ''}<button class="btn" data-a="close">Back to the game</button></div>`;
    d.showModal();
  },
  close() { $('menu').close(); },
  mute(b) { mute = !mute; store.set('hatke-mute', mute ? '1' : '0'); b.textContent = mute ? 'Turn sound on' : 'Turn sound off'; },
  vol(b) { vol = +b.dataset.v; store.set('hatke-vol', String(vol)); wakeAudio(); showVol(); master?.gain.setTargetAtTime(VOL[vol], ac.currentTime, 0.03); play('good'); },
  leave() { $('menu').close(); tx({ t: 'leave' }); },
  async share() {
    const text = `Hatke khelte hain! Room ${room}: ${link()}`;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Link copied. Paste it in your group.'); } } catch (e) { if (e?.name !== 'AbortError') toast(link()); }
  },
  set(b) { const v = b.dataset.v; tx({ t: 'set', set: { [b.dataset.k]: /^\d+$/.test(v) ? +v : v } }); },
  pack(b) { const v = b.dataset.v, has = S.set.packs.includes(v); if (has && S.set.packs.length === 1) return toast('Keep at least one topic.'); tx({ t: 'set', set: { packs: has ? S.set.packs.filter((x) => x !== v) : [...S.set.packs, v] } }); },
  team() { tx({ t: 'team' }); }, shuffle() { tx({ t: 'team', shuffle: true }); },
  kick(b) { if (confirm(`Remove ${P(b.dataset.id).name}?`)) tx({ t: 'kick', id: b.dataset.id }); },
  ny() { ny.open(); }, nyclose() { ny.close(); },
  start() { if (!late()) tx({ t: 'start' }); }, lobby() { $('menu').close(); tx({ t: 'lobby' }); },
  next() { if (!(S.phase === 'intro' || (S.phase === 'reveal' && S.round < S.total) || (S.phase === 'boom' && S.players.filter((p) => p.lives).length > 1)) || !late()) tx({ t: 'next', ...drawn }); },
  vote(b) { tx({ t: 'vote', r: drawn.r, id: b.dataset.id, d: +b.dataset.d }); },
  change() { editing = true; say.value = S.mine.text; render(); box(); say.focus(); say.select(); typingSoon(); },
  unchange() { say.value = ''; editing = false; clearTimeout(typingT); typingT = 0; tx({ t: 'typing', r: S.round, v: S.swaps, text: '' }); render(); box(); },
  retry() { say.focus(); say.select(); }, keep() { tx({ t: 'keep', r: S.round, v: S.swaps, dbl }); },
  swap() {
    if (late()) return;
    if (armed) { clearTimeout(armed); armed = 0; tx({ t: 'swap', r: drawn.r, v: drawn.v }); }
    else armed = setTimeout(() => { armed = 0; render(); }, 3000);
    render();
  },
  sure() { if (S.warn) tx({ t: 'answer', r: S.round, v: S.swaps, text: S.warn, sure: true }); },
  cat(b) { tx({ t: 'cat', i: +b.dataset.i }); },
  emo(b) { tx({ t: 'emo', e: +b.dataset.i }); },
  dbl() { dbl = !dbl; if (dbl) toast('2x: right if yours is the rarest, minus 50 if not.'); $('dbl').setAttribute('aria-pressed', dbl); typingSoon(); },
  jhooth() { tx({ t: 'jhooth' }); }, phoonk() { tx({ t: 'phoonk' }); },
  card() { if (S.card === 'throw') { throwing = true; render(); } else tx({ t: 'card' }); },
  throw(b) { tx({ t: 'card', id: b.dataset.id }); },
};
const showVol = () => { for (const b of $('vol').children) b.setAttribute('aria-pressed', +b.dataset.v === vol); };
showVol();
$('menu').addEventListener('close', () => { sheet = null; });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) actions[b.dataset.a]?.(b); });
// Keeps the phone keyboard open while tapping Send, 2x or a card.
composer.addEventListener('pointerdown', (e) => { if (e.target !== say) e.preventDefault(); });
main.addEventListener('mousedown', (e) => { if (document.activeElement === say && e.target.closest('[data-a]')) e.preventDefault(); });
composer.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = say.value.trim();
  if (!text || !S || Date.now() - sending < 350) return;
  if (S.phase === 'get' || (S.phase === 'bomb' && S.holder !== S.me)) return toast('Wait for the bomb!');
  sending = Date.now();
  tx({ t: 'answer', r: S.round, v: S.swaps, text, dbl });
  if (editing) { editing = false; clearTimeout(typingT); typingT = 0; render(); box(); }
});
main.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; if (e.target.id === 'code') doJoinCode(); if (e.target.id === 'name' && room) enter(); });

// iOS does not shrink the page for its keyboard, so do it by hand.
const vv = window.visualViewport;
if (vv) { const fit = () => { if (vv.scale > 1.01) return; document.body.style.height = vv.height + 'px'; scrollTo(0, 0); }; vv.addEventListener('resize', fit); fit(); }

document.addEventListener('fullscreenchange', () => { if (tv) render(); });
if (tv) document.fonts?.addEventListener('loadingdone', () => render()); // text changes height when its font arrives, so fit the page again
let wide = big(); addEventListener('resize', () => { if (S) { render(); setTimeout(render, 150); } if (!S && wide !== big()) { wide = big(); saveMe(); render(); } });

if (tv && room) { joined = true; render(); connect(); keepAwake(); } else render();
