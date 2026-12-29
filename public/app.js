import qrcode from '/qr.js';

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

let ws, S = null, prev = null, joined = false, dead = null, tries = 0, lastPong = 0, offset = 0, bestRtt = 1e9, dbl = false, throwing = false, sending = 0;

// ---------- sound ----------
let ac, mute = store.get('hatke-mute') === '1';
const wakeAudio = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { /* no audio */ } };
addEventListener('pointerdown', wakeAudio, { passive: true });
function tone(f, d, type = 'square', v = 0.08, to = f, at = 0) {
  if (mute || !ac || ac.state !== 'running') return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
function bang() {
  if (mute || !ac || ac.state !== 'running') return;
  const n = ac.sampleRate * 0.9, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = 0.6; s.connect(g).connect(ac.destination); s.start();
  tone(120, 0.6, 'sine', 0.5, 30);
}
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* unsupported */ } };
let tickT;
function ticking() {
  clearTimeout(tickT);
  if (S?.phase !== 'bomb') return;
  tone(S.heat > 2 ? 1500 : 1000, 0.035, 'square', S.holder === S.me ? 0.1 : 0.04);
  if (S.holder === S.me) buzz(18);
  tickT = setTimeout(ticking, [720, 430, 240, 130][S.heat] || 720);
}

// ---------- connection ----------
const now = () => Date.now() + offset;
const tx = (o) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(o)); return true; } toast('No connection yet, retrying…'); return false; };
function connect() {
  if (dead || !room) return;
  clearTimeout(connect.t);
  const sock = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${room}`);
  const slow = setTimeout(() => sock.readyState === 0 && sock.close(), 7000);
  sock.onopen = () => {
    clearTimeout(slow); lastPong = Date.now();
    sock.send(JSON.stringify(tv ? { t: 'join', tv: true } : { t: 'join', token, name: myName, av: myAv, seen }));
    bestRtt = 1e9;
    for (let i = 0; i < 4; i++) setTimeout(() => sock.readyState === 1 && sock.send(JSON.stringify({ t: 'sync', c: Date.now() })), i * 250);
  };
  sock.onmessage = (e) => {
    if (sock !== ws) return;
    lastPong = Date.now();
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.t === 'sync') { const rtt = Date.now() - m.c; if (rtt < bestRtt) { bestRtt = rtt; offset = m.now + rtt / 2 - Date.now(); } }
    else if (m.t === 'state') { tries = 0; $('net').hidden = true; if (bestRtt === 1e9) offset = m.s.now - Date.now(); apply(m.s); }
    else if (m.t === 'toast') { toast(m.msg); if (m.bad) { sending = 0; tone(180, 0.16, 'sawtooth', 0.06, 120); buzz(60); say.select(); } }
    else if (m.t === 'emo') floatEmo(m);
    else if (m.t === 'fatal') { dead = m; S = null; $('menu').close(); render(); }
  };
  sock.onclose = () => {
    clearTimeout(slow);
    if (sock !== ws || dead) return;
    if (S) $('net').hidden = false;
    connect.t = setTimeout(connect, Math.min(3000, 250 * 2 ** tries++) + Math.random() * 250);
  };
}
setInterval(() => {
  if (ws?.readyState !== 1) return;
  if (Date.now() - lastPong > 14000) return ws.close(), ws.onclose?.();
  ws.send('ping');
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
  const fresh = !prev || prev.phase !== s.phase || prev.round !== s.round;
  const me = s.me;
  if (me) saw(s.q?.k);
  if (fresh) {
    throwing = false; dbl = !!s.mine?.dbl; sending = 0;
    if (['ask', 'get', 'lobby', 'reveal', 'boom', 'over'].includes(s.phase)) say.value = '';
    if (s.phase === 'ask') tone(520, 0.12, 'triangle', 0.12, 780);
    if (s.phase === 'reveal') { const r = s.result.rows.find((x) => x.pid === me); if (r?.pts > 0) { tone(660, 0.12, 'triangle', 0.12); tone(990, 0.22, 'triangle', 0.12, 990, 0.12); } else if (r) tone(300, 0.4, 'triangle', 0.12, 120); if (r && r.tier === 3 && r.pts > 0 || s.result.all) burst(); }
    if (s.phase === 'boom') { bang(); buzz(s.boom.pid === me ? [300, 80, 400] : 160); burst(['#ffc31f', '#ff6a2b', '#fff1d2']); }
    if (s.phase === 'over') { burst(); setTimeout(burst, 600); }
    main.scrollTop = 0;
  }
  if (s.phase === 'ask' && s.mine?.draft && (fresh || s.mine.text !== prev?.mine?.text)) { sending = 0; tone(180, 0.16, 'sawtooth', 0.06, 120); buzz(60); say.focus({ preventScroll: true }); say.select(); }
  if (s.phase === 'bomb') {
    if (prev?.phase === 'bomb' && prev.holder === me && s.holder !== me) { say.value = ''; throwing = false; sending = 0; }
    if (s.holder === me && (prev?.holder !== me || prev?.phase !== 'bomb')) { buzz([80, 40, 80]); tone(880, 0.1); tone(1320, 0.14, 'square', 0.08, 1320, 0.1); say.focus({ preventScroll: true }); }
    if (s.warn && s.warn !== prev?.warn) { sending = 0; tone(180, 0.16, 'sawtooth', 0.06, 120); buzz(60); say.select(); }
    if (prev?.phase !== 'bomb') ticking();
  }
  render();
  if (s.phase === 'ask' && fresh) say.focus({ preventScroll: true });
}

// ---------- drawing ----------
const P = (id) => S.players.find((p) => p.id === id) || { name: 'Someone', av: 0 };
const nm = (id) => (id === S.me ? 'You' : esc(P(id).name));
const chip = (p, cls = '', extra = '') => `<span class="p ${p.on ? '' : 'off'} ${p.id === S.me ? 'me' : ''} ${cls}"><i>${AV[p.av]}</i>${esc(p.name)}${extra}</span>`;
const BOMB = `<svg class="bombsvg" viewBox="0 0 200 200" aria-hidden="true"><path d="M112 58q8-40 46-32" fill="none" stroke="#33050b" stroke-width="13" stroke-linecap="round"/><path d="M112 58q8-40 46-32" fill="none" stroke="#ffe9b8" stroke-width="6" stroke-linecap="round"/><g class="spark"><path d="M158 2l6 15 16-6-8 14 15 8-17 3 2 17-13-11-12 12 1-17-17-3 15-8-8-14 15 5z" fill="#ff6a2b"/><circle cx="159" cy="27" r="9" fill="#fff6d8"/></g><clipPath id="bc"><circle cx="96" cy="122" r="66"/></clipPath><circle cx="96" cy="122" r="71" fill="#33050b"/><g clip-path="url(#bc)"><path d="M20 40h160v160H20z" fill="#2f8a43"/><path d="M10 96q86-54 176 4M8 118q88-54 180 4M10 140q86-54 176 4M16 162q80-52 166 4M28 184q68-46 140 4" fill="none" stroke="#17632d" stroke-width="7"/><path d="M52 40q-34 80 20 164M78 40q-34 80 20 164M104 40q-34 80 20 164M130 40q-34 80 20 164" fill="none" stroke="#66b46f" stroke-width="5" opacity=".75"/><path d="M130 66a66 66 0 0 1-50 122 80 80 0 0 0 82-66 66 66 0 0 0-32-56z" fill="#0d3f1c" opacity=".45"/></g></svg>`;
const question = (q, small = '') => `<div class="q">${small ? `<small>${small}</small>` : ''}<h2>${esc(q.text)}</h2>${q.letter ? `<div class="letter" aria-label="starting with ${q.letter}">${q.letter.toUpperCase()} se</div>` : ''}</div>`;
const qr = (text) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" role="img" aria-label="QR code to join" shape-rendering="crispEdges"><path d="M-1-1h${n + 2}v${n + 2}h-${n + 2}z" fill="#fff"/><path d="${d}" fill="#1c0206"/></svg>`; };
const link = () => `${location.origin}/${room}`;
const emoRow = () => (S.me ? `<div class="emo">${EMO.map((e, i) => `<button data-a="emo" data-i="${i}" aria-label="React ${e}">${e}</button>`).join('')}</div>` : '');
const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="set" data-k="${key}" data-v="${v}" aria-pressed="${S.set[key] === v}" ${S.canHost ? '' : 'disabled'}>${l}</button>`).join('')}</div>`;

const screens = {
  home() {
    return `<div class="home"><div class="poster">${BOMB}<h1>हटके</h1><p>Give the answer nobody else will.</p></div>
      <div><label for="name">Your name</label><input class="field" id="name" maxlength="14" autocomplete="off" value="${esc(myName)}" placeholder="What do friends call you?"></div>
      <div class="avs" role="group" aria-label="Pick your avatar">${AV.map((a, i) => `<button data-a="av" data-i="${i}" aria-pressed="${i === myAv}" aria-label="Avatar ${i + 1}">${a}</button>`).join('')}</div>
      ${room ? `<button class="btn" data-a="join">Join room ${room}</button><button class="btn alt" data-a="other">Not this room</button>`
    : `<button class="btn" data-a="new">Start a new room</button>
      <div class="row"><input class="field" id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="Room code" aria-label="Room code"><button class="btn" data-a="code">Join</button></div>`}</div>`;
  },
  dead() {
    return `<div class="center"><h2 class="big">Arre!</h2><p>${esc(dead.msg)}</p><button class="btn" data-a="${dead.code === 'moved' ? 'reload' : 'home'}">${dead.code === 'moved' ? 'Play here instead' : 'Back to start'}</button></div>`;
  },
  lobby() {
    const team = S.set.mode === 'team';
    const n = S.players.filter((p) => p.on).length;
    const kick = (p) => (S.canHost && p.id !== S.me && S.me ? `<button data-a="kick" data-id="${p.id}" aria-label="Remove ${esc(p.name)}">×</button>` : '');
    return `<div class="stackv"><div class="codebox">${qr(link())}<div><p>Scan, or open ${esc(location.host)} and enter</p><b>${S.code}</b><p>${n} of 15 here</p></div></div>
      ${S.me ? '<button class="btn alt" data-a="share">Send the link to friends</button>' : ''}
      <div class="ppl">${S.players.map((p) => chip(p, team ? 't' + p.team : '', (p.id === S.host ? ' <small>host</small>' : '') + kick(p))).join('')}</div>
      ${team && S.me ? `<div class="row"><button class="btn alt" data-a="team">Switch my team</button>${S.canHost ? '<button class="btn alt" data-a="shuffle">Shuffle teams</button>' : ''}</div>` : ''}
      <div class="modes">${Object.entries(MODE).map(([k, [t, d]]) => `<button data-a="set" data-k="mode" data-v="${k}" aria-pressed="${S.set.mode === k}" ${S.canHost ? '' : 'disabled'}><b>${t}</b><span>${d}</span></button>`).join('')}</div>
      ${S.me ? `<div class="set">
        ${S.set.mode === 'bomb' ? '' : `<div><h3>Questions</h3>${seg('rounds', [[5, '5'], [7, '7'], [10, '10']])}</div><div><h3>Time to answer</h3>${seg('secs', [[15, '15 sec'], [25, '25 sec'], [40, '40 sec']])}</div>`}
        ${S.set.mode === 'ulta' ? '' : `<div><h3>Topics</h3><div class="seg">${Object.entries(PACK).map(([k, l]) => `<button data-a="pack" data-v="${k}" aria-pressed="${S.set.packs.includes(k)}" ${S.canHost ? '' : 'disabled'}>${l}</button>`).join('')}</div></div>`}
        <div><h3>Penalty for the round's loser</h3>${seg('penalty', [['off', 'None'], ['dare', 'Dare'], ['sip', 'Sip or paani']])}</div></div>
      <div class="foot">${S.canHost ? `<button class="btn" data-a="start">Start ${MODE[S.set.mode][0]}</button>` : `<p class="dim" style="text-align:center">Waiting for ${nm(S.host)} to start</p>`}</div>` : ''}</div>`;
  },
  intro() {
    const [t, d] = MODE[S.mode];
    const more = { hatke: 'The last question is worth triple. Use 2x once if you are sure yours is the rarest.', bomb: 'Nobody knows when it bursts. You have one card to escape with.', ulta: 'No talking, no pointing!', team: 'You can see what your team has said.' }[S.mode];
    return `<div class="center">${S.mode === 'bomb' ? BOMB : ''}<h2 class="big">${t}</h2><p style="font-size:21px;font-weight:700">${d}</p><p class="dim">${more}</p></div>`;
  },
  ask() {
    const last = S.round === S.total && S.mode !== 'ulta';
    const m = S.mine;
    const done = S.players.filter((p) => p.done).length;
    return `<div class="stackv">${question(S.q, last ? 'Final question: triple points' : `Question ${S.round} of ${S.total}`)}
      ${m?.draft ? `<div class="said try"><p>Not on our list. Check it, or type another:</p><b>${esc(m.text)}</b><div class="row"><button data-a="retry">Try again</button><button data-a="keep">${S.players.filter((p) => p.on).length > 1 ? 'Ask friends to vote' : 'Skip this one'}</button></div></div>`
    : m ? `<div class="said"><p>${m.unknown ? 'Your friends will vote on this' : `Locked in${m.dbl ? ' with 2x' : ''}`}</p><b>${esc(m.name || m.text)}</b></div>` : ''}
      ${S.mates?.length ? `<div class="note"><b>Your team said</b><br>${S.mates.map((x) => `${esc(P(x.id).name)}: ${esc(x.text)}`).join('<br>')}</div>` : ''}
      <p class="dim" style="text-align:center">${done} of ${S.players.filter((p) => p.on || p.done).length} answered</p>
      <div class="ppl" style="justify-content:center">${S.players.map((p) => chip(p, p.done ? 'done' : '')).join('')}</div></div>`;
  },
  vote() {
    return `<div class="stackv">${question(S.q, 'Is it right? And how rare?')}<ul class="rows one ballot">${S.pending.map((x, i) => `<li class="r" style="--i:${i}"><span class="av">${AV[P(x.pid).av]}</span><div><b>${esc(x.text)}</b><span>${nm(x.pid)}, ${x.n} voted</span></div>${!S.me || x.pid === S.me ? '' : `<div class="rate" role="group" aria-label="Vote on ${esc(x.text)}">${[['Nahi', 0], ['Theek hai', 40], ['Hatke', 70], ['Ekdum!', 100]].map(([l, n], d) => `<button data-a="vote" data-id="${x.pid}" data-d="${d}" aria-pressed="${x.my === d}">${l}<small>${n * S.mult}</small></button>`).join('')}</div>`}</li>`).join('')}</ul>${nextBtn()}</div>`;
  },
  reveal() {
    const R = S.result;
    const rows = R.rows.map((r, i) => {
      const why = S.mode === 'ulta' ? (r.n > 1 ? `${r.n} said this` : 'Akele hi socha')
        : r.clash ? `Same as ${r.clash.map(nm).join(', ')}` : r.no ? 'Not accepted' : r.voted ? `Friends said ${TIER[r.tier].toLowerCase()}` : TIER[r.tier];
      const x = r.dbl ? (r.won ? ', 2x worked' : ', 2x failed') : r.spare ? ', not counted' : '';
      return `<li class="r ${r.pts <= 0 ? 'zero' : r.tier === 3 || (S.mode === 'ulta' && r.pts >= 100) ? 'deep' : ''} ${S.mode === 'team' ? 't' + P(r.pid).team : ''}" style="--i:${i}"><span class="av">${AV[P(r.pid).av]}</span><div><b>${esc(r.text)}</b><span>${nm(r.pid)}: ${why}${x}</span></div><span class="pts">${r.pts > 0 ? '+' : ''}${r.pts}</span></li>`;
    }).join('');
    return `<div class="stackv">${question(S.q)}${R.all ? '<h2 class="big" style="text-align:center">Ek dimaag!</h2>' : ''}
      ${S.mode === 'team' ? teams(R) : ''}${S.mode === 'ulta' || !R.rows.length ? '' : well(R.rows)}<ul class="rows">${rows || '<li class="r zero"><div><b>Nobody answered</b></div></li>'}</ul>
      ${pen(R.penalty)}${R.missed?.length ? `<div class="note"><b>Hatke answers you missed</b><br>${R.missed.map(esc).join(', ')}</div>` : ''}${emoRow()}${nextBtn()}</div>`;
  },
  pick() {
    if (S.picker === S.me) return `<div class="stackv"><h2 class="big" style="text-align:center">Bhoot ji, pick one</h2>${S.options.map((o, i) => `<button class="btn" data-a="cat" data-i="${i}">${esc(o.text)}${o.letter ? `, ${o.letter.toUpperCase()} se` : ''}</button>`).join('')}</div>`;
    return `<div class="center"><h2 class="big">Bhoot mode</h2><p>${nm(S.picker)} is out, so they pick the next category.</p>${ring()}</div>`;
  },
  get() {
    return `<div class="arena">${question(S.q, 'Get ready')}${BOMB}<p class="who">${nm(S.holder)} ${S.holder === S.me ? 'start' : 'starts'}</p>${ring()}</div>`;
  },
  bomb() {
    const mine = S.holder === S.me, l = S.last, meP = P(S.me), ghost = S.me && !meP.lives;
    let line = 'Go!';
    if (l) line = l.card ? `${nm(l.pid)} used ${CARD[l.card][0]}` : l.busted ? `Jhooth! "${esc(l.name)}" came back` : `${nm(l.pid)} said ${esc(l.name)}${l.life ? ' and won a life' : ''}${l.known ? '' : ' (not on our list)'}`;
    if (mine && S.warn) line = 'Not on our list! Try another, or:';
    const acts = [];
    if (l && !l.known && l.pid !== S.me && S.me) acts.push(`<button class="jh" data-a="jhooth" ${l.mine ? 'disabled' : ''}>Jhooth! ${l.no}/${l.need}</button>`);
    if (mine && S.card && !throwing) acts.push(`<button data-a="card">${CARD[S.card][0]}: ${CARD[S.card][1]}</button>`);
    if (mine && throwing) S.players.filter((p) => p.lives && p.on && p.id !== S.me).forEach((p) => acts.push(`<button data-a="throw" data-id="${p.id}">${AV[p.av]} ${esc(p.name)}</button>`));
    if (mine && S.warn) acts.unshift(`<button class="jh" data-a="sure">Send "${esc(S.warn)}" anyway</button>`);
    if (ghost) acts.push(`<button data-a="phoonk" ${S.puffed ? 'disabled' : ''}>Phoonk: shorten the fuse</button>`);
    return `<div class="arena h${S.heat}">${question(S.q)}${BOMB}<p class="who">${mine ? 'Tera number!' : `${nm(S.holder)} has it`}</p><p><strong>${line}</strong></p>${acts.length ? `<div class="act">${acts.join('')}</div>` : ''}${ring()}</div>`;
  },
  boom() {
    const b = S.boom;
    return `<div class="center"><h2 class="big" style="font-size:clamp(60px,19vw,150px);color:var(--yel)">Dhadaam!</h2><p style="font-size:24px;font-weight:800">${b.pid === S.me ? 'It burst on you' : `It burst on ${nm(b.pid)}`}${b.out ? `. ${b.pid === S.me ? 'You are' : 'They are'} a bhoot now.` : ''}</p>
      ${pen(b.penalty)}${b.missed.length ? `<p class="dim">You could have said ${b.missed.map(esc).join(', ')}</p>` : ''}${ring()}${emoRow()}</div>`;
  },
  over() {
    const ps = [...S.players].sort((a, b) => (S.mode === 'bomb' ? (b.id === S.winner) - (a.id === S.winner) : 0) || b.score - a.score);
    let head;
    if (S.mode === 'team') { const [a, b] = S.teamScore; head = a === b ? 'Barabari!' : a > b ? 'Blue team wins!' : 'Yellow team wins!'; }
    else { if (!ps.length) return '<div class="center"><h2 class="big">Sab chale gaye!</h2><p>Everyone has left the room.</p></div>'; const top = S.mode === 'bomb' ? ps.slice(0, 1) : ps.filter((p) => p.score === ps[0].score); head = top.length > 1 ? 'It is a tie!' : top[0].id === S.me ? 'You win!' : `${esc(top[0].name)} wins!`; }
    return `<div class="stackv"><h2 class="big" style="text-align:center;color:var(--yel)">${head}</h2>${S.mode === 'team' ? teams() : ''}
      <ul class="rows one">${ps.map((p, i) => `<li class="r ${i ? '' : 'deep'}" style="--i:${i}"><span class="av">${AV[p.av]}</span><div><b>${esc(p.name)}</b></div><span class="pts">${p.score}</span></li>`).join('')}</ul>${emoRow()}
      ${S.canHost ? `<div class="foot stackv"><button class="btn" data-a="start">Play again</button><button class="btn alt" data-a="lobby">Change the game</button></div>` : S.me ? '<p class="dim" style="text-align:center">Waiting for the host to start another</p>' : ''}</div>`;
  },
};
// The well: everyone jumps in, and the rarer the answer, the deeper they sink.
const DEPTH = tv ? [24, 41, 59, 78] : [22, 42, 64, 87];
const well = (rows) => `<div class="well" style="--n:${rows.length}"><div class="${rows.length > 6 ? 'many' : ''}">${TIER.map((t, i) => `<span class="mark ${i < 2 ? 'rt' : ''}" style="top:${DEPTH[i]}%">${t}</span>`).join('')}${rows.map((r, i) => {
  const ok = !r.clash && !r.no && r.tier != null, d = ok ? DEPTH[r.tier] : 9;
  return `<span class="dv ${ok ? '' : 'flop'} ${S.mode === 'team' ? 't' + P(r.pid).team : ''} ${r.pid === S.me ? 'me' : ''}" style="left:${((i + 0.5) / rows.length) * 100}%;top:${d}%;--t:${(0.5 + d / 40).toFixed(2)}s"><i>${AV[P(r.pid).av]}</i><small>${nm(r.pid)}</small>${tv ? `<em>${esc(r.text)}</em>` : ''}</span>`;
}).join('')}</div></div>`;
const pen = (p) => (p ? `<div class="note"><b>${nm(p.pid)}:</b> ${esc(p.text)}</div>` : '');
const teams = (R) => `<div class="versus">${[0, 1].map((t) => `<div>${t ? 'Yellow' : 'Blue'} team<b>${S.teamScore[t]}</b>${R ? `+${R.gain[t]} this round` : ''}</div>`).join('')}</div>`;
const nextBtn = () => (S.canHost ? `<div class="row">${S.phase === 'reveal' ? `<button class="btn alt" data-a="pause">${S.deadline ? 'Pause' : 'Resume'}</button>` : ''}<button class="btn alt" data-a="next">${S.phase === 'vote' ? 'Finish voting' : S.round >= S.total ? 'Final scores' : 'Next question'}</button></div>` : '');
const ring = () => { const o = S.order.map(P).filter((p) => p.id); const rest = S.players.filter((p) => !S.order.includes(p.id)); return `<div class="ring">${[...o, ...rest].map((p) => chip(p, `${p.id === S.holder && S.phase !== 'boom' ? 'hold' : ''} ${p.lives ? '' : 'out'}`, p.lives ? ` <span class="dots" aria-label="${p.lives} lives">${'●'.repeat(p.lives)}</span>` : '')).join('')}</div>`; };

let lastHtml = '';
function render() {
  const key = dead ? 'dead' : !S ? (joined ? 'load' : 'home') : S.phase;
  let html = key === 'load' ? '<p class="load">Joining…</p>' : screens[key]();
  if (tv && S && S.phase !== 'lobby') html += `<div class="tvq">${qr(link())}${S.code}</div>`;
  if (html !== lastHtml) {
    // Replay the entrance animation only when a new screen arrives, not on every small update.
    main.innerHTML = html;
    if (prev && S && prev.phase === S.phase && prev.round === S.round) main.querySelectorAll('.r,.dv').forEach((r) => { r.style.animation = 'none'; });
    lastHtml = html;
  }
  const me = S?.me && P(S.me);
  $('top').hidden = !S;
  if (S) { $('menuBtn').textContent = S.code; $('mine').textContent = me && S.phase !== 'lobby' && S.mode !== 'bomb' ? `${me.score} pts` : ''; }
  const bomb = S?.phase === 'bomb';
  document.body.classList.toggle('hot', !!(bomb && S.me && S.holder === S.me));
  const show = !!me && ((S.phase === 'ask' && (!S.mine || S.mine.draft)) || (['bomb', 'get'].includes(S.phase) && me.lives > 0));
  composer.hidden = !show;
  $('dbl').hidden = !(show && S.phase === 'ask' && S.canDouble);
  $('dbl').setAttribute('aria-pressed', dbl);
  say.placeholder = bomb ? (S.holder === S.me ? 'Jaldi!' : 'Keep one ready') : S?.phase === 'get' ? 'Think of one' : 'Type your answer';
  if (!show && document.activeElement === say) say.blur();
  clock();
}

function clock() {
  const live = S?.deadline && ['ask', 'vote', 'reveal', 'pick'].includes(S.phase);
  $('clock').hidden = $('bar').hidden = !live;
  if (!live) return;
  const left = Math.max(0, S.deadline - now());
  const secs = Math.ceil(left / 1000);
  const total = S.phase === 'ask' ? S.set.secs * 1000 : 16000;
  $('bar').firstElementChild.style.transform = `scaleX(${Math.min(1, left / total)})`;
  if ($('clock').textContent !== String(secs)) {
    $('clock').textContent = secs;
    $('clock').classList.toggle('low', secs <= 5);
    if (S.phase === 'ask' && secs <= 5 && secs > 0 && !S.mine) tone(700, 0.05, 'square', 0.05);
  }
}
setInterval(clock, 100);

// ---------- small effects ----------
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove('on'); toastT = setTimeout(() => { t.textContent = ''; }, 250); }, 2300); }
function floatEmo(m) {
  if (!S || $('emos').childElementCount > 24) return;
  const s = document.createElement('span'); s.textContent = EMO[m.e]; s.style.left = 8 + Math.random() * 76 + '%';
  const n = document.createElement('small'); n.textContent = P(m.id).name; s.append(n); $('emos').append(s); setTimeout(() => s.remove(), 2200);
}
const bits = []; let fxOn = false;
function burst(cols = ['#ffc31f', '#fff1d2', '#2f8a43', '#ff6a2b', '#4a90e2']) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const c = $('fx'); c.width = innerWidth; c.height = innerHeight;
  const x = innerWidth * (0.25 + Math.random() * 0.5), y = innerHeight * (0.25 + Math.random() * 0.2);
  for (let i = 0; i < 70; i++) { const a = Math.random() * 6.3, v = 2 + Math.random() * 9; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, l: 1, c: cols[i % cols.length], r: 3 + Math.random() * 5 }); }
  if (!fxOn) { fxOn = true; requestAnimationFrame(fx); }
}
function fx() {
  const c = $('fx'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.x += b.vx; b.y += b.vy; b.vy += 0.22; b.vx *= 0.98; b.l -= 0.014; if (b.l <= 0) { bits.splice(i, 1); continue; } g.globalAlpha = b.l; g.fillStyle = b.c; g.fillRect(b.x, b.y, b.r, b.r); }
  if (bits.length) requestAnimationFrame(fx); else fxOn = false;
}
// New Year countdown, from this device's own clock. ?midnight=1 previews it.
const preview = params.get('midnight') ? Date.now() + 13000 : 0;
let hny = 0;
setInterval(() => {
  const d = new Date(), el = $('midnight');
  const at = preview || new Date(d.getMonth() === 0 ? d.getFullYear() : d.getFullYear() + 1, 0, 1).getTime();
  const left = at - Date.now();
  if (left > 0 && left <= 10000) { const n = String(Math.ceil(left / 1000)); if (el.textContent !== n) { el.textContent = n; tone(600, 0.1, 'square', 0.1); } el.hidden = false; }
  else if (left <= 0 && left > -9000) { if (el.className !== 'hny') { el.className = 'hny'; el.textContent = 'Happy New Year!'; el.hidden = false; bang(); buzz([200, 100, 200, 100, 400]); } if (Date.now() - hny > 650) { hny = Date.now(); burst(); } }
  else if (!el.hidden) el.hidden = true;
}, 200);

// ---------- input ----------
const saveMe = () => { const n = $('name'); if (n) { myName = n.value.trim(); store.set('hatke-name' + slot, myName); store.set('hatke-av' + slot, myAv); } };
function enter() {
  saveMe();
  if (!myName) { toast('Pehle naam toh batao!'); $('name').focus(); return; }
  joined = true; history.replaceState(null, '', `/${room}${location.search}`); render(); connect(); keepAwake();
}
const doJoinCode = () => { const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) return toast('The code has 4 letters.'); room = c; enter(); };
const actions = {
  av(b) { saveMe(); myAv = +b.dataset.i; store.set('hatke-av' + slot, myAv); main.querySelectorAll('.avs button').forEach((x) => x.setAttribute('aria-pressed', x === b)); },
  async new(b) {
    saveMe(); if (!myName) { toast('Pehle naam toh batao!'); return $('name').focus(); }
    b.disabled = true;
    try { const r = await fetch('/api/new', { method: 'POST' }); const j = await r.json(); if (!j.code) throw 0; room = j.code; enter(); } catch { toast('Could not make a room. Check your internet.'); b.disabled = false; }
  },
  join: enter, code: doJoinCode,
  other() { saveMe(); room = ''; history.replaceState(null, '', '/' + location.search); render(); },
  home() { location.href = '/'; }, reload() { location.reload(); },
  menu() {
    const d = $('menu');
    d.innerHTML = `<h2>Room ${S.code}</h2><div class="stackv"><div class="codebox">${qr(link())}<p>Friends can scan this any time, even mid-game.</p></div>
      <button class="btn alt" data-a="share">Send the link</button><button class="btn alt" data-a="mute">${mute ? 'Turn sound on' : 'Turn sound off'}</button>
      ${tv ? '' : `<a class="btn alt" href="/tv/${S.code}" target="_blank" rel="noopener" style="text-decoration:none">Open the big screen view</a>`}
      ${S.canHost && S.phase !== 'lobby' ? '<button class="btn alt" data-a="lobby">End this game</button>' : ''}${S.me ? '<button class="btn alt" data-a="leave">Leave the room</button>' : ''}<button class="btn" data-a="close">Back to the game</button></div>`;
    d.showModal();
  },
  close() { $('menu').close(); },
  mute(b) { mute = !mute; store.set('hatke-mute', mute ? '1' : '0'); b.textContent = mute ? 'Turn sound on' : 'Turn sound off'; },
  leave() { $('menu').close(); tx({ t: 'leave' }); },
  async share() {
    const text = `Hatke khelte hain! Room ${room}: ${link()}`;
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Link copied. Paste it in your group.'); } } catch (e) { if (e?.name !== 'AbortError') toast(link()); }
  },
  set(b) { const v = b.dataset.v; tx({ t: 'set', set: { [b.dataset.k]: /^\d+$/.test(v) ? +v : v } }); },
  pack(b) { const v = b.dataset.v, has = S.set.packs.includes(v); if (has && S.set.packs.length === 1) return toast('Keep at least one topic.'); tx({ t: 'set', set: { packs: has ? S.set.packs.filter((x) => x !== v) : [...S.set.packs, v] } }); },
  team() { tx({ t: 'team' }); }, shuffle() { tx({ t: 'team', shuffle: true }); },
  kick(b) { if (confirm(`Remove ${P(b.dataset.id).name}?`)) tx({ t: 'kick', id: b.dataset.id }); },
  start() { tx({ t: 'start' }); }, lobby() { $('menu').close(); tx({ t: 'lobby' }); },
  next() { tx({ t: 'next', r: S.round }); }, pause() { tx({ t: 'pause' }); },
  vote(b) { tx({ t: 'vote', r: S.round, id: b.dataset.id, d: +b.dataset.d }); },
  retry() { say.focus(); say.select(); }, keep() { tx({ t: 'keep', r: S.round, dbl }); },
  sure() { if (S.warn) tx({ t: 'answer', r: S.round, text: S.warn, sure: true }); },
  cat(b) { tx({ t: 'cat', i: +b.dataset.i }); },
  emo(b) { tx({ t: 'emo', e: +b.dataset.i }); },
  dbl() { dbl = !dbl; if (dbl) toast('2x: right if yours is the rarest, minus 50 if not.'); $('dbl').setAttribute('aria-pressed', dbl); },
  jhooth() { tx({ t: 'jhooth' }); }, phoonk() { tx({ t: 'phoonk' }); },
  card() { if (S.card === 'throw') { throwing = true; render(); } else tx({ t: 'card' }); },
  throw(b) { tx({ t: 'card', id: b.dataset.id }); },
};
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
  tx({ t: 'answer', r: S.round, text, dbl });
});
main.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; if (e.target.id === 'code') doJoinCode(); if (e.target.id === 'name' && room) enter(); });

// iOS does not shrink the page for its keyboard, so do it by hand.
const vv = window.visualViewport;
if (vv) { const fit = () => { if (vv.scale > 1.01) return; document.body.style.height = vv.height + 'px'; scrollTo(0, 0); }; vv.addEventListener('resize', fit); fit(); }

if (tv && room) { joined = true; render(); connect(); } else render();
