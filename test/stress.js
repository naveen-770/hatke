// Simulated party. node test/stress.js --url http://localhost:8799 --rooms 1 --players 15 --mode bomb --secs 50 --flaky
import fs from 'node:fs';
import WebSocket from 'ws';
import { parseBank } from '../src/match.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const URL_ = arg('url', 'http://localhost:8799'), ROOMS = +arg('rooms', 1), N = +arg('players', 15), MODE = arg('mode', 'hatke'), SECS = +arg('secs', 50), FLAKY = !!arg('flaky', false), SWAP = !!arg('swap', false), AI = !!arg('ai', false); // --swap: the host changes questions. --ai: leave the judge on (uses the day's checks)
const GIVEN = arg('room', null);
const bank = parseBank(fs.readFileSync(new URL('../src/bank.txt', import.meta.url), 'utf8'));
const find = new Map(bank.map((q) => [q.q, q]));
const pick = (a) => a[Math.floor(Math.random() * a.length)], wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rtt = [], spread = [], skew = [], problems = [], stats = { states: 0, bytes: 0, games: 0, rounds: 0, drops: 0, rejoined: 0, booms: 0, votes: 0, busted: 0, phases: {} };
let stop = false;
const changes = new Map();
const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]); };

class Bot {
  constructor(room, i) { this.room = room; this.i = i; this.token = 'bot-token-' + room + '-' + i; this.s = null; this.key = ''; this.open(); }
  open() {
    this.at = Date.now();
    const ws = this.ws = new WebSocket(URL_.replace(/^http/, 'ws') + '/ws/' + this.room);
    ws.on('open', () => this.tx({ t: 'join', token: this.token, name: 'Bot' + this.i, av: this.i % 12 }));
    ws.on('message', (d) => this.on(String(d)));
    ws.on('error', (e) => { if (!stop) problems.push('socket ' + e.message); });
    ws.on('close', () => { if (this.ws === ws && !stop && !this.fatal) { this.back = true; setTimeout(() => !stop && this.open(), 300 + Math.random() * 1500); } });
    this.sync = setInterval(() => this.ws === ws && ws.readyState === 1 ? this.tx({ t: 'sync', c: performance.now() }) : clearInterval(this.sync), 1000);
  }
  tx(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  on(raw) {
    const m = JSON.parse(raw);
    if (m.t === 'sync') return void rtt.push(performance.now() - m.c);
    if (m.t === 'fatal') { this.fatal = m; return; }
    if (m.t === 'you') { if (this.id && this.id !== m.id) problems.push('lost seat after reconnect'); this.id = m.id; return; }
    if (m.t !== 'state') return;
    stats.states++; stats.bytes += raw.length;
    if (this.back) { this.back = false; stats.rejoined++; }
    const s = this.s = m.s;
    stats.phases[s.phase] = (stats.phases[s.phase] || 0) + 1;
    if (s.phase === 'bomb' && ('fuse' in s || s.deadline)) problems.push('fuse leaked');
    if (s.phase === 'ask' && s.players.some((p) => 'answer' in p)) problems.push('answer leaked');
    if (s.phase === 'intro' && !this.key.includes('intro')) this.gno = (this.gno || 0) + 1;
    const key = [this.gno, s.phase, s.round, s.turn, s.swaps].join();
    if (key === this.key) return;
    this.key = key;
    const ck = this.room + key;
    const first = changes.get(ck);
    if (!first) { changes.set(ck, performance.now()); this.once(s); } else { const d = performance.now() - first; if (d < 5000 && !FLAKY) spread.push(d); }
    this.play(s);
  }
  once(s) { if (s.phase === 'ask') stats.rounds++; if (s.swaps) this.most = Math.max(this.most || 0, s.swaps); if (s.swaps > 3) problems.push('more than 3 changes'); if (s.phase === 'boom') stats.booms++; if (s.phase === 'over') stats.games++; if (s.phase === 'vote') stats.votes++; }
  word(s) {
    if (Math.random() < 0.12) return 'zxq' + Math.random().toString(36).slice(2, 8);
    const q = find.get(s.q.text);
    return q ? pick(q.answers).name : pick(['chai', 'tea', 'biryani', 'goa', '7']);
  }
  async play(s) {
    if (SWAP && s.canHost && ['ask', 'get'].includes(s.phase) && Math.random() < 0.35) setTimeout(() => { for (let i = 0; i < 2; i++) this.tx({ t: 'swap', r: s.round, v: s.swaps }); }, 200 + Math.random() * 2500); // twice: a double tap
    const r = s.round, v = s.swaps, key = this.key, same = () => this.key === key && !stop;
    if (s.phase === 'ask') {
      await wait(300 + Math.random() * 3000);
      for (let k = 0; k < 4 && same() && (!this.s.mine || this.s.mine.draft); k++) { if (this.s.mine?.draft && Math.random() < 0.6) { this.tx({ t: 'keep', r, v }); await wait(500); continue; } this.tx({ t: 'answer', r, v, text: this.word(s), dbl: Math.random() < 0.2 }); await wait(500); }
    } else if (s.phase === 'vote') {
      await wait(300 + Math.random() * 900);
      if (same()) for (const x of s.pending) if (x.pid !== s.me) this.tx({ t: 'vote', r, id: x.pid, d: Math.floor(Math.random() * 4) });
    } else if (['reveal', 'boom', 'intro'].includes(s.phase) && s.canHost) { await wait(700); if (same()) this.tx({ t: 'next', r, p: s.phase }); }
    else if (s.phase === 'pick' && s.picker === s.me) { await wait(300); this.tx({ t: 'cat', i: 0 }); }
    else if (s.phase === 'bomb') {
      if (s.last && !s.last.known && s.last.pid !== s.me && Math.random() < 0.7) setTimeout(() => this.tx({ t: 'jhooth' }), 100 + Math.random() * 300);
      if (s.holder !== s.me) { if (!s.players.find((p) => p.id === s.me)?.lives && Math.random() < 0.05) this.tx({ t: 'phoonk' }); return; }
      await wait(250 + Math.random() * 900);
      if (same() && s.card && Math.random() < 0.3) { const t = s.players.find((p) => p.lives && p.on && p.id !== s.me); this.tx({ t: 'card', id: t?.id }); await wait(300); }
      for (let k = 0; k < 40 && same() && this.s.holder === s.me; k++) { this.tx({ t: 'answer', r, text: this.s.warn && Math.random() < 0.5 ? this.s.warn : this.word(s) }); await wait(350); }
    } else if (s.phase === 'over' && s.canHost) { await wait(600); if (same()) this.tx({ t: 'start' }); }
  }
}

const t0 = Date.now();
const rooms = await Promise.all(Array.from({ length: ROOMS }, async () => {
  const code = GIVEN || (await (await fetch(URL_ + '/api/new' + (AI ? '' : '?noai'), { method: 'POST' })).json()).code;
  const bots = [];
  for (let i = 0; i < N; i++) { bots.push(new Bot(code, i)); await wait(20); }
  for (let k = 0; k < 100 && !bots.every((b) => b.s || b.fatal); k++) await wait(100);
  return { code, bots };
}));
console.error('room ' + rooms[0].code);
const refused = rooms.flatMap((r) => r.bots.filter((b) => b.fatal));
if (N > 15 && !GIVEN && refused.length !== ROOMS * (N - 15)) problems.push(`expected ${ROOMS * (N - 15)} refused, got ${refused.length}`);
if (N <= 15 && refused.length) problems.push('refused: ' + refused[0].fatal.msg);
if (!GIVEN) for (const { bots } of rooms) {
  const host = bots.find((b) => b.s?.me === b.s?.host) || bots[0];
  host.tx({ t: 'set', set: { mode: MODE, rounds: 5, secs: 40, penalty: 'dare' } }); await wait(150); host.tx({ t: 'start' });
}
let flake;
if (FLAKY) flake = setInterval(() => { for (const { bots } of rooms) { const b = pick(bots); if (b.ws.readyState === 1) { stats.drops++; b.ws.terminate(); } } }, 1500);
await wait(SECS * 1000);
clearInterval(flake); await wait(FLAKY ? 9000 : 2500); // a phone dropped at the very end needs time to return
for (const { code, bots } of rooms) {
  const live = bots.filter((b) => !b.fatal);
  const seen = new Set(live.map((b) => b.key));
  if (seen.size > 2) problems.push(`${code}: phones disagree: ${[...seen].join(' | ')}`);
  if (live.some((b) => b.ws.readyState !== 1)) problems.push(`${code}: a phone never came back`);
}
stop = true; rooms.forEach((r) => r.bots.forEach((b) => b.ws.terminate()));
console.log(JSON.stringify({ mode: MODE, rooms: ROOMS, players: N, flaky: FLAKY, roundTripMs: { median: pct(rtt, 0.5), p95: pct(rtt, 0.95), p99: pct(rtt, 0.99), max: pct(rtt, 1) }, gapBetweenPhonesMs: { median: pct(spread, 0.5), p99: pct(spread, 0.99) }, games: stats.games, rounds: stats.rounds, votes: stats.votes, booms: stats.booms, updates: stats.states, avgBytes: Math.round(stats.bytes / stats.states), refused: refused.length, mostChanges: Math.max(0, ...rooms.flatMap((r) => r.bots.map((b) => b.most || 0))), drops: stats.drops, rejoined: stats.rejoined, problems: [...new Set(problems)].slice(0, 8), problemCount: problems.length }));
process.exit(problems.length ? 1 : 0);
