import test from 'node:test';
import assert from 'node:assert/strict';
import { pace } from '../public/sound.js';

// One call per note, about every 0.25 seconds.
const run = (p, from, to, done) => { let v; for (let left = from; left >= to; left -= 250) v = p(left, done); return v; };

test('music: calm at first, rushed at the end, silent when time is up', () => {
  const p = pace();
  assert.equal(run(p, 25000, 10000), 0);
  assert.ok(run(p, 9750, 500) > 0.8);
  assert.equal(p(0, false), null);
});
test('music: extra seconds ease it back down, without a jump, and it speeds up again', () => {
  const p = pace();
  const before = run(p, 12000, 2000), next = p(8000, false);
  assert.ok(next < before && before - next < 0.2, 'no lurch');
  assert.ok(run(p, 7750, 6000) < 0.45);
  assert.ok(run(p, 5750, 250) > 0.8);
});
test('music: comes back if the extra seconds arrive after zero', () => {
  const p = pace();
  run(p, 12000, 0); assert.equal(p(-300, false), null);
  assert.notEqual(p(7600, false), null);
});
test('music: no last dash when everyone has answered early', () => {
  const p = pace();
  const calm = run(p, 20000, 14000);
  assert.equal(p(300, true), calm); assert.equal(p(-400, true), calm);
  assert.equal(p(-4000, true), null, 'does not play for ever if the connection is lost');
});
