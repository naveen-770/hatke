import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseBank, letterRounds, matchAnswer, cluster, sameAnswer, fold } from '../src/match.js';

const bank = parseBank(fs.readFileSync(new URL('../src/bank.txt', import.meta.url), 'utf8'));
const get = (s) => bank.find((b) => b.q.includes(s));
const hit = (q, t) => matchAnswer(get(q), t)?.name ?? null;

test('every answer matches itself and nothing else', () => {
  const bad = [];
  for (const q of bank) for (const a of q.answers) {
    const m = matchAnswer(q, a.name);
    if (m !== a) bad.push(`${q.q}: ${a.name} -> ${m?.name}`);
  }
  assert.deepEqual(bad, []);
});
test('messy spellings', () => {
  const cases = [
    ['Shah Rukh', 'dilwale dulhaniya le jaenge', 'DDLJ'], ['Shah Rukh', 'chak de', 'Chak De India'], ['Shah Rukh', 'pathan', 'Pathaan'],
    ['Shah Rukh', 'veer zara', 'Veer-Zaara'], ['Shah Rukh', 'Kabhi khushi kabhi gam', 'Kabhi Khushi Kabhie Gham'],
    ['Indian sweet', 'gulab jamoon', 'Gulab jamun'], ['Indian sweet', 'rasgula', 'Rasgulla'], ['Indian sweet', 'laddoo', 'Ladoo'],
    ['street food', 'golgappe', 'Pani puri'], ['street food', 'wada pav', 'Vada pav'], ['street food', 'samose', 'Samosa'],
    ['Indian city', 'banglore', 'Bengaluru'], ['Indian city', 'bombay', 'Mumbai'], ['Indian river', 'x', null],
    ["men's cricketer", 'kohli', 'Virat Kohli'], ["men's cricketer", 'sachin tendulker', 'Sachin Tendulkar'], ["men's cricketer", 'bumra', 'Jasprit Bumrah'],
    ['Mahabharata', 'dhritrashtra', 'Dhritarashtra'], ['freedom', 'subhash chandra bose', 'Subhas Chandra Bose'],
  ].filter(([q]) => get(q));
  const bad = cases.filter(([q, t, want]) => hit(q, t) !== want).map(([q, t, w]) => [t, hit(q, t), w]);
  assert.deepEqual(bad, []);
});
test('does not accept rubbish or mix sequels', () => {
  assert.equal(hit('Aamir', 'dhoom 2'), null);
  assert.equal(hit('Shah Rukh', 'asdfgh'), null);
  assert.equal(hit('Shah Rukh', 'don 2'), 'Don 2');
  assert.equal(hit('Indian city', 'paris'), null);
  assert.equal(hit('Indian city', '!!!'), null);
});
test('ulta grouping', () => {
  assert.ok(sameAnswer('Chai', 'tea') && sameAnswer('biryani', 'Biriyani') && !sameAnswer('7', '8') && !sameAnswer('17', '18'));
  const g = cluster([{ pid: 1, text: 'Hello' }, { pid: 2, text: 'helo' }, { pid: 3, text: 'kaun' }]);
  assert.deepEqual(g.map((x) => x.pids.length), [2, 1]);
  assert.ok(sameAnswer('😂', '😂') && !sameAnswer('😂', '🔥'));
});
test('size', () => {
  const l = letterRounds(bank);
  console.log('categories', bank.length, 'answers', bank.reduce((n, b) => n + b.answers.length, 0), 'letter rounds', l.length, fold('Dilwaale'));
  assert.ok(l.length > 60);
});
