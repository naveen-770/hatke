// Exact rules: retry, rarity votes, the bomb warning and remembering played questions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const out = await build({ entryPoints: [fileURLToPath(new URL('../src/game.js', import.meta.url))], bundle: true, write: false, format: 'esm', loader: { '.txt': 'text' } });
const { Game } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const party = (mode, n = 3, seen = '') => {
  const g = new Game(Game.fresh('TEST'));
  const ids = Array.from({ length: n }, (_, i) => { const { pid } = g.join({ token: 'token-000' + i, name: 'P' + i, av: 0, seen }); g.online.add(pid); return pid; });
  g.act(ids[0], { t: 'set', set: { mode, rounds: 5, secs: 15 } });
  g.act(ids[0], { t: 'start' });
  g.advance(Date.now());
  return { g, ids };
};
const junk = () => 'zxqzxqzxq';
const say = (g, id, text, more) => g.act(id, { t: 'answer', r: g.s.g.round, text, ...more });

test('an unknown answer can be changed, and does not end the round', () => {
  const { g, ids } = party('hatke');
  const real = g.q.answers.slice(0, 3).map((a) => a.name);
  say(g, ids[0], real[0]); say(g, ids[1], real[1]);
  g.s.deadline = Date.now() + 1000;
  say(g, ids[2], junk(g));
  g.settle();
  assert.ok(g.view(ids[2]).mine.draft);
  assert.ok(g.s.deadline - Date.now() > 7000, 'gets time to retype');
  assert.ok(g.s.deadline <= g.s.g.latest);
  say(g, ids[2], real[2]);
  assert.equal(g.view(ids[2]).mine.name, real[2]);
  assert.ok(say(g, ids[2], real[0]).bad, 'a listed answer is locked');
  g.settle();
  assert.ok(g.s.deadline - Date.now() < 1000, 'round ends once everyone is done');
});
test('friends decide if it counts and how rare it is', () => {
  for (const [votes, pts] of [[[3, 3], 100], [[1, 3], 40], [[2, 0], 70], [[0, 0], 0], [[], 0]]) {
    const { g, ids } = party('hatke');
    say(g, ids[0], junk(g)); g.act(ids[0], { t: 'keep', r: 1 });
    assert.ok(say(g, ids[0], 'another').bad, 'kept answers are locked');
    g.advance(Date.now());
    assert.equal(g.s.phase, 'vote');
    votes.forEach((d, i) => g.act(ids[i + 1], { t: 'vote', r: 1, id: ids[0], d }));
    assert.equal(g.act(ids[0], { t: 'vote', r: 1, id: ids[0], d: 3 }), undefined, 'no voting for yourself');
    assert.equal(g.act(ids[1], { t: 'vote', r: 1, id: ids[0], d: 9 }), undefined);
    g.advance(Date.now());
    assert.equal(g.s.g.result.rows[0].pts, pts, `votes ${votes}`);
  }
});
test('time running out sends a draft to the vote', () => {
  const { g, ids } = party('team');
  say(g, ids[0], junk(g));
  g.advance(Date.now());
  assert.equal(g.s.phase, 'vote');
});
test('the bomb warns once before taking an unknown answer', () => {
  const { g } = party('bomb');
  g.advance(Date.now());
  assert.equal(g.s.phase, 'bomb');
  const h = g.s.g.holder;
  say(g, h, junk(g));
  assert.equal(g.s.g.holder, h);
  assert.equal(g.view(h).warn, junk(g));
  assert.ok(g.ids().filter((id) => id !== h).every((id) => g.view(id).warn === null), 'others do not see it');
  say(g, h, junk(g), { sure: true });
  assert.notEqual(g.s.g.holder, h);
});
test('a new room avoids questions the phones have already played', () => {
  const used = new Set(); let seen = '';
  for (let game = 0; game < 13; game++) {
    const { g } = party('ulta', 3, seen);
    for (let r = 0; r < 5; r++) {
      const { k } = g.view(null).q;
      assert.ok(!used.has(k), `repeat after ${used.size}`);
      used.add(k); seen += k; g.lock(Date.now()); g.advance(Date.now());
    }
  }
  const { g } = party('hatke', 2, 'BAD!'); assert.equal(g.s.used.length, 1);
});

test('no question asks for a starting letter, and a room saved with one still works', () => {
  for (const mode of ['hatke', 'bomb', 'team']) {
    const { g } = party(mode);
    for (let i = 0; i < 300; i++) assert.ok(!g.question(mode).id.includes('#'));
  }
  const { g } = party('hatke');
  const id = g.question('hatke').id;
  g.s.g.qid = id + '#k';
  assert.equal(g.q.id, id);
});

test('ulta: two players get a shared result, three or more do not', () => {
  const play = (n, same) => {
    const { g, ids } = party('ulta', n);
    for (let r = 0; r < 5; r++) {
      ids.forEach((id, i) => say(g, id, same.includes(r) ? 'chai' : ['pahad', 'samosa', 'cricket'][i]));
      g.advance(Date.now()); assert.equal(g.s.phase, 'reveal'); assert.equal(g.view(ids[0]).matched, undefined);
      g.advance(Date.now());
    }
    assert.equal(g.s.phase, 'over');
    return g.view(null);
  };
  assert.equal(play(2, [1, 3]).matched, 2);
  assert.equal(play(2, []).matched, 0);
  assert.equal(play(3, [1, 3]).matched, undefined);
});

test('phones are told when the TV makes the sound', () => {
  const { g, ids } = party('hatke', 2);
  assert.equal(g.view(ids[0]).loud, false);
  g.loud = true;
  assert.equal(g.view(ids[0]).loud, true); assert.equal(g.view(null).loud, true);
});

test('bomb: a locked phone or a late friend gets in until the first bomb bursts', () => {
  const g = new Game(Game.fresh('TEST'));
  const add = (i) => { const { pid } = g.join({ token: 'token-000' + i, name: 'P' + i }); g.online.add(pid); return pid; };
  const [a, b, c] = [0, 1, 2].map(add);
  g.online.delete(c);
  g.act(a, { t: 'set', set: { mode: 'bomb' } }); g.act(a, { t: 'start' });
  assert.equal(g.s.g.lives[c], 0);
  g.advance(Date.now()); g.advance(Date.now()); assert.equal(g.s.phase, 'bomb');
  assert.equal(add(2), c); assert.equal(g.s.g.lives[c], g.s.g.lives[a]);
  const late = add(3); assert.equal(g.s.g.lives[late], g.s.g.lives[a]);
  g.s.g.lives[late] = 1; add(3); assert.equal(g.s.g.lives[late], 1, 'coming back does not refill lives');
  assert.equal(new Set(g.s.g.order).size, g.s.g.order.length);
  g.s.g.round = 2; assert.equal(g.s.g.lives[add(4)], 0, 'too late: a bhoot');
});

test('How to play waits for the host the first time a room plays a game, then takes 5 seconds', () => {
  for (const mode of ['hatke', 'ulta', 'team', 'bomb']) {
    const g = new Game(Game.fresh('TEST'));
    const ids = [0, 1, 2, 3].map((i) => { const { pid } = g.join({ token: 'token-000' + i, name: 'P' + i }); g.online.add(pid); return pid; });
    const go = { t: 'next', r: 0, p: 'intro' };
    g.act(ids[0], { t: 'set', set: { mode } }); g.act(ids[0], { t: 'start' });
    assert.equal(g.s.phase, 'intro'); assert.equal(g.nextWake(), null);
    g.tick(Date.now() + 3600e3); assert.equal(g.s.phase, 'intro', 'an hour later it still waits');
    g.act(ids[1], go); assert.equal(g.s.phase, 'intro', 'only the host moves on');
    g.act(ids[0], go); const { phase } = g.s; assert.equal(phase, mode === 'bomb' ? 'get' : 'ask');
    g.act(ids[0], go); assert.equal(g.s.phase, phase, 'a double tap skips nothing');
    g.act(ids[0], { t: 'lobby' }); g.act(ids[0], { t: 'start' });
    assert.ok(g.nextWake() <= Date.now() + 5000, 'the second time it is short');
    g.act(ids[0], go); assert.equal(g.s.phase, 'intro', 'and a late tap does nothing');
    g.act(ids[0], { t: 'lobby' }); g.act(ids[0], { t: 'set', set: { mode: mode === 'ulta' ? 'team' : 'ulta' } }); g.act(ids[0], { t: 'start' });
    assert.equal(g.nextWake(), null, 'a different game waits again');
    g.online.delete(ids[0]); g.act(ids[2], go); assert.notEqual(g.s.phase, 'intro', 'anyone can when the host is away');
  }
  const old = Game.fresh('TEST'); delete old.taught; // a room saved before this existed
  const g = new Game(old); const { pid } = g.join({ token: 'token-0000', name: 'A' }); g.online.add(pid);
  g.act(pid, { t: 'start' }); assert.equal(g.s.phase, 'intro');
});

test('results wait for the host, or for anyone when the host is away', () => {
  for (const mode of ['hatke', 'ulta', 'team', 'bomb']) {
    const { g, ids } = party(mode, 4);
    if (mode === 'bomb') { if (g.s.phase !== 'bomb') g.advance(Date.now()); g.boom(Date.now()); } else while (g.s.phase !== 'reveal') g.advance(Date.now());
    const { phase } = g.s, round = g.s.g.round, next = { t: 'next', r: round, p: phase };
    assert.equal(g.nextWake(), null);
    g.tick(Date.now() + 3600e3); assert.equal(g.s.phase, phase, 'an hour later it still waits');
    const other = ids.find((id) => id !== g.s.host);
    g.act(other, next); assert.equal(g.s.phase, phase, 'only the host moves on');
    g.online.delete(g.s.host); g.act(other, next); assert.notEqual(g.s.phase, phase, 'anyone can when the host is away');
  }
});

// Plays every game in one room, over and over, until nothing is left to ask.
function wholeNight(packs, seen) {
  const { g, ids } = party('hatke', 4, seen);
  const asked = [], modes = ['hatke', 'bomb', 'ulta', 'team'], over = new Set();
  let room = g, last = '';
  const note = () => { const id = room.s.g?.round && `${room.s.g.mode}${asked.games}/${room.s.g.round}`; if (id && id !== last) { last = id; asked.push(room.q); } };
  asked.games = 0;
  for (let i = 0; over.size < 4; i++) {
    assert.ok(i < 2000, 'the room runs out in the end');
    const mode = modes[i % 4];
    room.act(ids[0], { t: 'lobby' });
    room.act(ids[0], { t: 'set', set: { mode, rounds: 10, packs } });
    asked.games++;
    const r = room.act(ids[0], { t: 'start' });
    if (r.bad) { assert.match(r.toast, /every question/); over.add(mode); continue; }
    while (room.s.phase !== 'over') { if (room.s.phase === 'bomb') room.boom(Date.now()); else room.advance(Date.now()); note(); }
    if (room.s.g.mode === 'bomb') assert.ok(room.s.g.winner, 'Sutli Bomb still has a winner when the questions run out');
    const { online } = room; room = new Game(JSON.parse(JSON.stringify(room.s))); room.online = online; // the server restarts
    if (i % 5 === 0) room.join({ token: 'token-late' + (i % 3), name: 'Late', av: 1, seen });
  }
  return asked;
}
test('one room never asks a question twice, in any mix of games, topics or phones', () => {
  const first = wholeNight(undefined, '');
  assert.equal(new Set(first.map((q) => q.k)).size, first.length);
  for (const q of first) assert.equal(first.filter((x) => q.twins.includes(x.k)).length <= 1, true, `${q.q} came with its look-alike`);
  console.log('questions one room can ask', first.length);
  assert.ok(first.length > 300);
  // Only one topic chosen, and phones that have already played everything.
  for (const [packs, seen] of [[['cricket'], ''], [undefined, first.map((q) => q.k).join('')], [['itihas'], first.map((q) => q.k).join('')]]) {
    const again = wholeNight(packs, seen);
    assert.equal(new Set(again.map((q) => q.k)).size, again.length);
    assert.ok(again.length > 300);
  }
});
test('chosen topics come first, then the host is told others will join in', () => {
  const { g, ids } = party('hatke', 2, '');
  g.act(ids[0], { t: 'lobby' }); g.act(ids[0], { t: 'set', set: { rounds: 10, packs: ['cricket'] } });
  let told = 0;
  for (let n = 0; n < 3 && !told; n++) {
    g.act(ids[0], { t: 'lobby' });
    if (g.act(ids[0], { t: 'start' }).toast) told = 1;
    else while (g.s.phase !== 'over') { g.advance(Date.now()); if (g.s.phase === 'ask') assert.equal(g.q.pack, 'cricket'); }
  }
  assert.ok(told);
});

test('the host can change a question three times, and old answers do not carry over', () => {
  for (const mode of ['hatke', 'ulta', 'team', 'bomb']) {
    const { g, ids } = party(mode);
    const phase = mode === 'bomb' ? 'get' : 'ask';
    const other = ids.find((id) => id !== g.s.host);
    const swap = (id = g.s.host) => g.act(id, { t: 'swap', r: g.s.g.round, v: g.s.g.swaps || 0 });
    assert.equal(g.s.phase, phase);
    assert.equal(swap(other), undefined, 'only the host');
    if (mode !== 'bomb') say(g, other, 'chai');
    const asked = [g.q.k], round = g.s.g.round;
    for (let i = 0; i < 3; i++) { assert.ok(swap().changed); asked.push(g.q.k); }
    assert.equal(new Set(asked).size, 4, 'never the same question again');
    assert.equal(g.s.g.round, round);
    assert.equal(g.view(g.s.host).swapsLeft, 0);
    assert.ok(swap().bad, 'no changes left');
    if (mode !== 'bomb') {
      assert.deepEqual(g.s.g.answers, {});
      assert.ok(say(g, other, 'chai').bad, 'sent for the old question');
      assert.ok(say(g, other, 'chai', { v: 3 }).changed);
    }
  }
});
test('a double tap changes the question once', () => {
  const { g } = party('hatke');
  const m = { t: 'swap', r: 1, v: 0 };
  g.act(g.s.host, m); g.act(g.s.host, m);
  assert.equal(g.s.g.swaps, 1);
});

test('a crafted message cannot crash the game', () => {
  const trap = { toString: null, valueOf: null };
  const { g, ids } = party('hatke');
  assert.doesNotThrow(() => g.join({ token: trap, name: trap }));
  assert.doesNotThrow(() => g.join({ token: 'token-9999', name: trap, seen: trap }));
  assert.doesNotThrow(() => { say(g, ids[1], trap); g.act(ids[0], { t: 'kick', id: trap }); });
  assert.equal(g.ids().length, 4);
});

test('picking a Sutli Bomb category that was not offered does nothing', () => {
  const { g, ids } = party('bomb', 3);
  g.s.phase = 'pick'; g.s.g.picker = ids[0]; g.s.g.options = [g.s.g.qid];
  const round = g.s.g.round;
  for (const i of ['length', 'map', -1, 9, {}]) assert.doesNotThrow(() => g.act(ids[0], { t: 'cat', i }));
  assert.equal(g.s.g.round, round);
  assert.equal(g.s.phase, 'pick');
});

test('after a restart nothing is left waiting for the AI', () => {
  const { g, ids } = party('hatke');
  g.ai = true;
  say(g, ids[1], junk());
  assert.ok(g.view(ids[1]).mine.checking);
  const again = new Game(JSON.parse(JSON.stringify(g.s)));
  again.forgetChecks();
  assert.equal(again.view(ids[1]).mine.checking, false);
  assert.ok(again.view(ids[1]).mine.draft, 'the answer is still there to retry or put to a vote');
});
