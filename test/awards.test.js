// Titles on the last screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const o = await build({ entryPoints: [fileURLToPath(new URL('../src/game.js', import.meta.url))], bundle: true, write: false, format: 'esm', loader: { '.txt': 'text' } });
const { Game } = await import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64'));

const party = (mode) => {
  const g = new Game(Game.fresh('TEST'));
  const ids = [0, 1, 2].map((i) => { const { pid } = g.join({ token: 'token-000' + i, name: 'P' + i }); g.online.add(pid); return pid; });
  g.act(ids[0], { t: 'set', set: { mode, rounds: 5, secs: 40 } }); g.act(ids[0], { t: 'start' }); g.advance(Date.now());
  return { g, ids };
};
const say = (g, id, text) => g.act(id, { t: 'answer', r: g.s.g.round, v: g.s.g.swaps || 0, text });
const titles = (g, id) => g.view(id).awards.map((x) => [x.title.slice(3), x.pids, x.n]);

test('Hatke: the rare answer and the copied answer each earn a title', () => {
  const { g, ids } = party('hatke');
  const rare = g.q.answers.find((a) => a.tier === 3).name, common = g.q.answers.find((a) => a.tier === 0).name;
  say(g, ids[0], rare); say(g, ids[1], common); say(g, ids[2], common);
  g.tick(g.nextWake()); assert.equal(g.s.phase, 'reveal');
  g.over();
  assert.deepEqual(titles(g, ids[0]), [['Most Hatke', [ids[0]], 1], ['Copycat', [ids[1], ids[2]], 1]]);
  assert.deepEqual(g.view(ids[0]).awards.map((x) => x.why), ['rare answer', 'answer someone else also gave'], 'one is not "1 answers"');
});

test('Ulta Hatke: matching and being alone', () => {
  const { g, ids } = party('ulta');
  say(g, ids[0], 'mango'); say(g, ids[1], 'mango'); say(g, ids[2], 'ladder');
  g.tick(g.nextWake()); assert.equal(g.s.phase, 'reveal');
  g.over();
  assert.deepEqual(titles(g, ids[0]), [['Ek Dimaag', [ids[0], ids[1]], 1], ['Alag Duniya', [ids[2]], 1]]);
});

test('no title when everyone would get it, and a new game starts from zero', () => {
  const { g, ids } = party('ulta');
  for (const id of ids) say(g, id, 'mango');
  g.tick(g.nextWake());
  g.over();
  assert.deepEqual(titles(g, ids[0]), []);
  g.act(ids[0], { t: 'start' });
  assert.equal(g.s.g.stats, undefined);
});

test('Sutli Bomb: the one it burst on', () => {
  const { g, ids } = party('bomb');
  g.advance(Date.now());
  assert.equal(g.s.phase, 'bomb');
  const holder = g.s.g.holder;
  g.boom(Date.now()); g.over();
  assert.deepEqual(titles(g, ids[0]), [['Bomb Magnet', [holder], 1]]);
});
