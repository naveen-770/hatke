// Time runs out with something typed and not sent: it counts as if Send had been tapped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const o = await build({ entryPoints: [fileURLToPath(new URL('../src/game.js', import.meta.url))], bundle: true, write: false, format: 'esm', loader: { '.txt': 'text' } });
const { Game } = await import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64'));

const party = (mode, ai = true, n = 3) => {
  const g = new Game(Game.fresh('TEST')); g.ai = ai;
  const ids = Array.from({ length: n }, (_, i) => { const { pid } = g.join({ token: 'token-000' + i, name: 'P' + i }); g.online.add(pid); return pid; });
  g.act(ids[0], { t: 'set', set: { mode, rounds: 5, secs: 40 } }); g.act(ids[0], { t: 'start' }); g.advance(Date.now());
  if (mode === 'bomb') g.advance(Date.now());
  return { g, ids };
};
const type = (g, id, text, more) => g.act(id, { t: 'typing', r: g.s.g.round, v: g.s.g.swaps || 0, turn: g.s.g.turn, text, ...more });
const say = (g, id, text) => g.act(id, { t: 'answer', r: g.s.g.round, v: g.s.g.swaps || 0, text });
const timeUp = (g) => g.tick(g.nextWake());
const junk = 'zxqzxqzxq';

test('a listed answer left in the box is scored', () => {
  const { g, ids } = party('hatke');
  const name = g.q.answers[0].name;
  assert.deepEqual(type(g, ids[0], name), { save: true });
  timeUp(g);
  assert.equal(g.s.phase, 'reveal');
  assert.ok(g.s.players[ids[0]].score > 0);
});

test('the last thing typed is what counts, and an emptied box sends nothing', () => {
  const { g, ids } = party('hatke');
  type(g, ids[0], g.q.answers[0].name); type(g, ids[0], g.q.answers[1].name);
  type(g, ids[1], g.q.answers[0].name); type(g, ids[1], '');
  timeUp(g);
  assert.equal(g.s.g.answers[ids[0]].text, g.q.answers[1].name);
  assert.equal(g.s.g.answers[ids[1]], undefined);
});

test('what was sent with the button is not replaced by what is typed after', () => {
  const { g, ids } = party('hatke');
  const [a, b] = g.q.answers;
  say(g, ids[0], a.name); type(g, ids[0], b.name);
  timeUp(g);
  assert.equal(g.s.g.answers[ids[0]].text, a.name);
});

test('not on the list: the AI is asked, the usual extra seconds are given, and it is asked only once', () => {
  const { g, ids } = party('hatke');
  type(g, ids[0], junk);
  const end = g.s.deadline;
  timeUp(g);
  assert.equal(g.s.phase, 'ask');
  assert.ok(g.s.deadline > end);
  const [job] = g.jobs.splice(0);
  g.verdict(job, { ok: true, tier: 3, name: 'Zebra Zindabad' });
  type(g, ids[0], junk); // the box still holds the same words
  timeUp(g);
  assert.equal(g.s.phase, 'reveal');
  assert.equal(g.jobs.length, 0);
  assert.equal(g.s.players[ids[0]].score, 100);
});

test('not on the list and no AI: it ends in a friends vote, and never runs on for ever', () => {
  const { g, ids } = party('hatke', false);
  for (let i = 0; i < 20 && g.s.phase === 'ask'; i++) { type(g, ids[0], junk + i); timeUp(g); }
  assert.equal(g.s.phase, 'vote');
  assert.ok(g.s.deadline < Date.now() + 120000);
});

test('Team Dive: a teammate already said it, so it is refused with a message', () => {
  const { g, ids } = party('team', true, 4);
  const mate = ids.find((id) => id !== ids[0] && g.s.players[id].team === g.s.players[ids[0]].team);
  say(g, ids[0], g.q.answers[0].name); type(g, mate, g.q.answers[0].name);
  timeUp(g);
  assert.equal(g.s.g.answers[mate], undefined);
  assert.match(g.notes[0].msg, /already said/);
});

test('Ulta Hatke: the typed answer is matched with the others', () => {
  const { g, ids } = party('ulta');
  say(g, ids[0], 'blue sofa'); type(g, ids[1], 'blue sofa'); type(g, ids[2], 'green chair');
  timeUp(g);
  if (g.s.phase === 'match') timeUp(g);
  assert.equal(g.s.phase, 'reveal');
  assert.ok(g.s.players[ids[1]].score > 0);
});

test('typing for an old question, or after a host change, is ignored', () => {
  const { g, ids } = party('hatke');
  const r = g.s.g.round;
  g.act(ids[0], { t: 'swap', r, v: 0 });
  type(g, ids[1], 'old words', { v: 0 });
  type(g, ids[2], 'old words', { r: r + 5 });
  for (const text of [null, 5, {}, ['x']]) type(g, ids[1], text);
  timeUp(g);
  assert.deepEqual(g.s.g.answers, {});
});

test('typed words are never shown to anyone else', () => {
  const { g, ids } = party('team', true, 4);
  type(g, ids[0], 'secretword');
  for (const id of [...ids, null]) assert.ok(!JSON.stringify(g.view(id)).includes('secretword'));
});

const burst = (g) => { g.s.g.fuse = Date.now() - 1; g.tick(Date.now()); };

test('Sutli Bomb: a real answer in the box passes the bomb, once per player on each bomb', () => {
  const { g, ids } = party('bomb');
  const first = g.s.g.holder;
  type(g, first, g.q.answers[0].name);
  burst(g);
  assert.equal(g.s.phase, 'bomb');
  assert.notEqual(g.s.g.holder, first);
  assert.ok(g.s.g.fuse - Date.now() >= 2900);
  for (let i = 1; i < ids.length; i++) say(g, g.s.g.holder, g.q.answers[i].name);
  assert.equal(g.s.g.holder, first);
  type(g, first, g.q.answers[5].name);
  burst(g);
  assert.equal(g.s.phase, 'boom');
});

test('Sutli Bomb: nothing typed, or someone else typing, still goes off', () => {
  const { g, ids } = party('bomb');
  type(g, ids.find((id) => id !== g.s.g.holder), g.q.answers[0].name);
  burst(g);
  assert.equal(g.s.phase, 'boom');
});

test('Sutli Bomb: an answer not on the list goes to the AI, and a refused one cannot be forced through', () => {
  const { g } = party('bomb');
  const first = g.s.g.holder;
  type(g, first, junk);
  burst(g);
  assert.notEqual(g.s.g.holder, first);
  const [job] = g.jobs.splice(0);
  g.verdict(job, { ok: false, why: 'No' });
  assert.equal(g.s.g.holder, first);
  type(g, first, junk);
  burst(g);
  assert.equal(g.s.phase, 'boom');
});

test('Sutli Bomb without AI: one unlisted word only warns, as the button does', () => {
  const { g } = party('bomb', false);
  type(g, g.s.g.holder, junk);
  burst(g);
  assert.equal(g.s.phase, 'boom');
});

const change = (g, id, text) => type(g, id, text, { edit: true });

test('a sent answer can be changed, and the same one sent again is not checked twice', () => {
  const { g, ids } = party('hatke');
  const [a, b] = g.q.answers;
  say(g, ids[0], a.name); say(g, ids[0], b.name);
  assert.equal(g.s.g.answers[ids[0]].text, b.name);
  say(g, ids[1], junk);
  g.verdict(g.jobs.splice(0)[0], { ok: true, tier: 2, name: 'Zebra Zindabad' });
  say(g, ids[1], junk);
  assert.equal(g.jobs.length, 0);
});

test('while someone is changing, the round does not end early', () => {
  const { g, ids } = party('hatke');
  const [a, b] = g.q.answers;
  say(g, ids[0], a.name); change(g, ids[0], a.name);
  say(g, ids[1], a.name); say(g, ids[2], a.name);
  g.settle();
  assert.ok(g.s.deadline - Date.now() > 10000);
  change(g, ids[0], '');
  g.settle();
  assert.ok(g.s.deadline - Date.now() > 10000, 'an emptied box still holds it');
  assert.deepEqual(type(g, ids[0], ''), { changed: true });
  g.settle();
  assert.ok(g.s.deadline - Date.now() < 1000);
  timeUp(g);
  assert.equal(g.s.g.result.rows.find((r) => r.pid === ids[0]).text, a.name);
});

test('time up in the middle of a change: the box counts, and an empty box keeps the old answer', () => {
  const { g, ids } = party('hatke');
  const [a, b] = g.q.answers;
  say(g, ids[0], a.name); change(g, ids[0], b.name);
  say(g, ids[1], a.name); change(g, ids[1], '');
  timeUp(g);
  assert.equal(g.s.g.answers[ids[0]].text, b.name);
  assert.equal(g.s.g.answers[ids[1]].text, a.name);
});

test('Team Dive: changing to a teammate\'s answer is refused and the old one stays', () => {
  const { g, ids } = party('team', true, 4);
  const mate = ids.find((id) => id !== ids[0] && g.s.players[id].team === g.s.players[ids[0]].team);
  const [a, b] = g.q.answers;
  say(g, ids[0], a.name); say(g, mate, b.name);
  assert.ok(say(g, mate, a.name).bad);
  assert.equal(g.s.g.answers[mate].text, b.name);
});

test('a phone refreshed in the middle of a change does not hold up the round', () => {
  const { g, ids } = party('hatke');
  const [a, b] = g.q.answers;
  say(g, ids[0], a.name); change(g, ids[0], b.name);
  say(g, ids[1], a.name); say(g, ids[2], a.name);
  g.settle();
  assert.ok(g.s.deadline - Date.now() > 10000);
  g.join({ token: 'token-0000', name: 'P0' });
  g.settle();
  assert.ok(g.s.deadline - Date.now() < 1000);
  timeUp(g);
  assert.equal(g.s.g.answers[ids[0]].text, a.name);
});
