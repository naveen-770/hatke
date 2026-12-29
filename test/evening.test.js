// A whole New Year's evening with five friends, on a fast-forward clock, with the mishaps that really happen:
// locked phones, refreshes, double taps, people leaving, joining late, or everyone going off to eat.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const out = await build({ entryPoints: [fileURLToPath(new URL('../src/game.js', import.meta.url))], bundle: true, write: false, format: 'esm', loader: { '.txt': 'text' } });
const { Game } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const EVENINGS = Number(process.env.EVENINGS || 15);
const PLAN = ['hatke', 'ulta', 'bomb', 'team', 'bomb', 'hatke'];
const rnd = Math.random, chance = (p) => rnd() < p, pick = (a) => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
const NAMES = ['Asha', 'Bunty', 'Chintu', 'Dolly', 'Asha', 'Late Latif'];

function evening(chaos) {
  const real = Date.now;
  let clock = 1.8e12;
  Date.now = () => clock;
  try {
    let g = new Game(Game.fresh('PRTY'));
    const seats = NAMES.slice(0, 5).map((name, i) => ({ name, token: 'phone-token-' + i }));
    const join = (x) => { const r = g.join({ token: x.token, name: x.name, av: 1, seen: '' }); assert.ok(r.pid, r.error); x.id = r.pid; g.online.add(r.pid); g.settle(); };
    seats.forEach(join);
    assert.equal(new Set(Object.values(g.s.players).map((p) => p.name)).size, 5, 'two people with one name stay apart');
    const asked = [], took = {}, bored = [];
    let back = []; // phones that are off, and when they return
    const act = (id, m) => { const r = g.act(id, m); if (r?.kicked) g.online.delete(r.kicked); g.settle(); return r; };
    const host = () => g.ids().find((id) => g.online.has(id) && g.canHost(id));
    for (const mode of PLAN) {
      if (!host()) { back.forEach((b) => { if (g.s.players[b.id]) g.online.add(b.id); }); back = []; }
      act(host(), { t: 'lobby' });
      act(host(), { t: 'set', set: { mode, rounds: 7, secs: 40, penalty: 'dare' } });
      if (mode === 'team') act(host(), { t: 'team', shuffle: true });
      let r = act(host(), { t: 'start' });
      if (r?.bad) { back.forEach((b) => { if (g.s.players[b.id]) g.online.add(b.id); }); back = []; r = act(host(), { t: 'start' }); if (r?.bad) { act(host(), { t: 'team', shuffle: true }); r = act(host(), { t: 'start' }); } }
      assert.ok(r?.changed, `${mode} starts: ${r?.toast}`);
      const began = clock;
      let key = '', plan = {}, turnAt = 0, turn = -1, paused = 0;
      while (g.s.phase !== 'over') {
        assert.ok(clock - began < 40 * 60e3, `${mode} never ended (stuck in ${g.s.phase})`);
        const s = g.s, k = s.phase + s.g.round;
        if (k !== key) {
          key = k; plan = {}; paused = 0;
          g.ids().forEach((id) => { plan[id] = clock + (s.phase === 'ask' ? between(5e3, 22e3) : between(2e3, 7e3)); });
          plan.next = clock + between(9e3, 16e3);
          if (s.phase === 'ask' || s.phase === 'get') asked.push(s.g.qid);
          if (s.phase === 'reveal') {
            const rows = s.g.result.rows;
            assert.equal(new Set(rows.map((x) => x.pid)).size, rows.length, 'one row each');
            rows.forEach((x) => assert.ok(Number.isFinite(x.pts)));
          }
          const saved = JSON.stringify(s);
          if (chaos && chance(0.1)) { const on = g.online; g = new Game(JSON.parse(saved)); g.online = on; } // server restarts
        }
        // Every phone, and the TV, can draw the current state.
        for (const id of [null, ...g.ids()]) { const v = g.view(id); JSON.stringify(v); if (id) assert.ok(!('fuse' in v)); if (['ask', 'vote', 'reveal', 'get', 'bomb', 'boom'].includes(v.phase)) assert.ok(v.q.text); if (v.phase === 'bomb') assert.ok(v.players.some((p) => p.id === v.holder && p.lives > 0), 'the bomb is with someone who is in'); }
        for (const id of [...g.online]) {
          if (s.phase === 'ask' && clock >= plan[id] && (!s.g.answers[id] || s.g.answers[id].draft)) {
            const q = g.q, m = { t: 'answer', r: s.g.round, dbl: chance(0.1), text: chance(0.12) || !q.answers.length ? pick(['chai', 'goa', '7', (q.letter || '') + 'zzxq' + id]) : pick(q.answers).name };
            if (s.g.answers[id]?.draft) act(id, { t: 'keep', r: s.g.round }); else act(id, m);
            if (chaos && chance(0.2)) act(id, m); // impatient double tap
            plan[id] = clock + 3000;
          }
          if (s.phase === 'vote' && clock >= plan[id]) for (const x of s.g.pending) act(id, { t: 'vote', r: s.g.round, id: x.pid, d: Math.floor(rnd() * 4) });
          if (s.phase === 'pick' && s.g.picker === id && clock >= plan[id]) act(id, { t: 'cat', i: 1 });
          if (s.phase === 'bomb' && g.s.phase === 'bomb') {
            if (turn !== s.g.turn) { turn = s.g.turn; turnAt = clock + between(2500, 8000); }
            if (s.g.holder === id && clock >= turnAt) {
              turnAt = clock + 2000;
              if (s.g.cards[id] && chance(0.25)) act(id, { t: 'card', id: pick(g.alive()) });
              else act(id, { t: 'answer', text: chance(0.1) ? 'zzxq' + turn : pick(g.q.answers).name, sure: true });
            } else if (chance(0.004)) act(id, { t: 'jhooth' });
            else if (chance(0.002)) act(id, { t: 'phoonk' });
          }
        }
        if (['reveal'].includes(g.s.phase) && g.s.phase + g.s.g.round === key && host()) {
          if (chaos && !paused && chance(0.01)) { act(host(), { t: 'pause' }); paused = clock + 20e3; } // doing a dare
          if (g.s.deadline === null && clock > paused) act(host(), { t: 'pause' });
          if (clock >= plan.next && g.s.deadline) act(host(), { t: 'next', r: g.s.g.round, p: 'reveal' });
        }
        if (chaos && g.s.phase !== 'over') {
          if (chance(0.0015) && g.online.size > 1) { const id = pick([...g.online]); g.online.delete(id); back.push({ id, at: clock + between(3e3, 90e3) }); g.settle(); }
          if (chance(0.00005)) { [...g.online].forEach((id) => back.push({ id, at: clock + 60e3 })); g.online = new Set(); } // food is here
          if (chance(0.0001) && g.here().length > 3) { const id = pick(g.here()); act(id, { t: 'leave' }); const x = seats.find((y) => y.id === id); if (x) join(x); }
          if (chance(0.0001) && seats.length < 6) { const x = { name: NAMES[5], token: 'phone-token-late' }; seats.push(x); join(x); }
        }
        back = back.filter((b) => { if (clock < b.at) return true; if (g.s.players[b.id]) { g.online.add(b.id); g.settle(); } return false; });
        clock += 250;
        const w = g.nextWake();
        if (w && w <= clock) { g.tick(clock); g.settle(); }
        if (g.s.phase === 'reveal' && g.s.deadline === null && !g.online.size) bored.push(1);
      }
      (took[mode] ||= []).push((clock - began) / 60e3);
      for (const p of Object.values(g.s.players)) assert.ok(Number.isFinite(p.score));
      JSON.stringify(g.view(null));
    }
    return { asked, took };
  } finally { Date.now = real; }
}

test(`${EVENINGS} calm and ${EVENINGS} chaotic evenings all finish`, () => {
  const all = {};
  let repeats = 0, most = 0;
  for (let i = 0; i < EVENINGS * 2; i++) {
    const { asked, took } = evening(i % 2 === 1);
    repeats += asked.length - new Set(asked).size; most = Math.max(most, asked.length);
    if (i % 2 === 0) for (const [m, t] of Object.entries(took)) (all[m] ||= []).push(...t);
  }
  assert.equal(repeats, 0, 'no question comes twice in one evening');
  for (const [m, t] of Object.entries(all)) { t.sort((a, b) => a - b); console.log(`${m}: usually ${t[t.length >> 1].toFixed(1)} min (${t[Math.floor(t.length * 0.1)].toFixed(1)} to ${t[Math.floor(t.length * 0.9)].toFixed(1)})`); }
  console.log('most questions in an evening', most);
});

test('a second tap on "Finish voting" does not skip the results', () => {
  const g = new Game(Game.fresh('TAPS'));
  const ids = [0, 1, 2].map((i) => { const { pid } = g.join({ token: 'token-00' + i, name: 'P' + i }); g.online.add(pid); return pid; });
  g.act(ids[0], { t: 'start' }); g.advance(Date.now());
  g.act(ids[1], { t: 'answer', r: 1, text: (g.q.letter || '') + 'zxqzxq' }); g.act(ids[1], { t: 'keep', r: 1 });
  g.advance(Date.now());
  assert.equal(g.s.phase, 'vote');
  g.act(ids[0], { t: 'next', r: 1, p: 'vote' }); g.act(ids[0], { t: 'next', r: 1, p: 'vote' });
  assert.equal(g.s.phase, 'reveal');
});
