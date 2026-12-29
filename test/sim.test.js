// Plays hundreds of whole games on a fake clock, with people leaving and dropping at random.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const out = await build({ entryPoints: [fileURLToPath(new URL('../src/game.js', import.meta.url))], bundle: true, write: false, format: 'esm', loader: { '.txt': 'text' } });
const { Game } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const real = Date.now;
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function play(mode, n, chaos) {
  let now = 1e12; Date.now = () => now;
  let g = new Game(Game.fresh('TEST'));
  const add = (i) => { const r = g.join({ token: 'token-000' + i, name: 'P' + i, av: 0 }); if (r.pid) g.online.add(r.pid); return r; };
  for (let i = 0; i < n; i++) add(i);
  const host = () => g.here().find((id) => g.canHost(id));
  g.act(host(), { t: 'set', set: { mode, rounds: 5, secs: 15, penalty: pick(['off', 'dare', 'sip']) } });
  assert.ok(g.act(host(), { t: 'start' }).changed);
  let steps = 0, busted = 0;
  while (g.s.phase !== 'over') {
    if (++steps > 40000) throw new Error(`${mode} with ${n} never ended, stuck in ${g.s.phase}`);
    now += 100 + Math.random() * 300;
    if (steps % 50 === 0) { const on = g.online; g = new Game(JSON.parse(JSON.stringify(g.s))); g.online = on; }
    const s = g.s, id = pick(g.ids()), here = g.online.has(id);
    if (chaos && Math.random() < 0.02) { if (here && g.online.size > 2) g.online.delete(id); else g.online.add(id); }
    if (chaos && Math.random() < 0.002 && g.ids().length > 3) { g.act(id, { t: 'leave' }); g.online.delete(id); }
    if (chaos && Math.random() < 0.003) add(Math.floor(Math.random() * 1e6));
    const word = () => (Math.random() < 0.15 ? 'zz' + Math.random().toString(36).slice(2, 7) : g.q.answers.length ? pick(g.q.answers).name : pick(['chai', 'goa', '7']));
    if (g.online.has(id) && s.players[id]) {
      if (s.phase === 'ask' && s.g.answers[id]?.draft && Math.random() < 0.3) g.act(id, { t: 'keep', r: s.g.round, dbl: Math.random() < 0.3 });
      else if (s.phase === 'ask' && (!s.g.answers[id] || s.g.answers[id].draft) && Math.random() < 0.4) g.act(id, { t: 'answer', r: s.g.round, text: word(), dbl: Math.random() < 0.3 });
      else if (s.phase === 'vote') g.act(id, { t: 'vote', r: s.g.round, id: pick(s.g.pending).pid, d: Math.floor(Math.random() * 4) });
      else if (s.phase === 'bomb') {
        const h = s.g.holder;
        if (g.online.has(h) && Math.random() < 0.3) g.act(h, Math.random() < 0.15 ? { t: 'card', id } : { t: 'answer', r: s.g.round, text: word() });
        if (s.g.last && !s.g.last.known) { g.act(id, { t: 'jhooth' }); if (s.g.last?.busted) busted++; }
        if (Math.random() < 0.05) g.act(id, { t: 'phoonk' });
      }
    }
    if (['reveal', 'boom', 'intro'].includes(s.phase) && host() && Math.random() < 0.05) g.act(host(), { t: 'next', r: s.g.round, p: s.phase });
    g.settle(); g.tick(now);
    const w = g.nextWake();
    if (['reveal', 'boom', 'intro'].includes(s.phase)) assert.equal(w, null, 'results and How to play wait for the host'); else if (s.phase !== 'over') assert.ok(Number.isFinite(w), `${g.s.phase} has no timer`);
    if (g.s.phase === 'bomb') assert.ok(g.s.players[g.s.g.holder] && g.s.g.lives[g.s.g.holder] > 0, 'bomb held by nobody who is alive');
    if (steps % 12 === 0 || g.s.phase === 'over') for (const v of [null, ...g.ids()]) JSON.stringify(g.view(v));
    assert.ok(g.ids().length <= 15);
  }
  Date.now = real;
  return { mins: (now - 1e12) / 60000, busted };
}
const MODES = process.env.MODE ? [process.env.MODE] : ['hatke', 'bomb', 'ulta', 'team'];
for (const mode of MODES) for (const chaos of [false, true]) test(`${mode}${chaos ? ' with people dropping, leaving and joining' : ''}`, () => {
  const len = {};
  for (let i = 0; i < 25; i++) for (const n of [2, 5, 9, 15]) (len[n] ||= []).push(play(mode, n, chaos).mins);
  console.log(mode, chaos ? 'chaos' : 'calm', Object.entries(len).map(([n, a]) => `${n} players: ${(a.reduce((x, y) => x + y) / a.length).toFixed(1)} min`).join(', '));
});
