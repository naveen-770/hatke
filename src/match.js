// Turns the text bank into questions and matches messy Hinglish spelling to answers.

export const POINTS = [20, 40, 70, 100];
export const TIERS = ['Sabko pata hai', 'Theek hai', 'Hatke!', 'Ekdum hatke!'];

const SMALL = new Set(['the', 'a', 'an', 'ka', 'ki', 'ke', 'of', 'and', 'ji']);

export function clean(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9\u0900-\u0dff]+/g, ' ').trim();
}

// Folds the many ways people romanise Hindi into one shape: "Dilwaale" = "dilwale".
export function fold(s) {
  let words = clean(s).split(' ').filter(Boolean);
  const kept = words.filter((w) => !SMALL.has(w));
  if (kept.length) words = kept;
  return words.join('')
    .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j').replace(/x/g, 'ks')
    .replace(/ck/g, 'k').replace(/q/g, 'k').replace(/c(?!h)/g, 'k')
    .replace(/([bdgjkpt])h/g, '$1').replace(/chh/g, 'ch').replace(/sh/g, 's')
    .replace(/a{2,}[iy]+|a[iy]{2,}/g, 'ai').replace(/ee|ea|ie|ey|ei/g, 'i').replace(/oo|ou/g, 'u').replace(/ai|ay/g, 'e').replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1').replace(/([aeiou])h(?![aeiou])/g, '$1');
}

export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      row.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

const digits = (s) => s.replace(/\D/g, '');
const slack = (n) => (n <= 4 ? 0 : n <= 8 ? 1 : 2);

export function similar(a, b) {
  if (a === b) return true;
  if (digits(a) !== digits(b)) return false;
  const max = slack(Math.min(a.length, b.length));
  return max > 0 && a[0] === b[0] && distance(a, b, max) <= max;
}

// The first word or words of a name: "Bajrangi Bhaijaan" gives "bajrangi".
const heads = (name) => { const w = clean(name).split(' '); return w.slice(1).map((_, i) => fold(w.slice(0, i + 1).join(' '))).filter((f) => f.length >= 4); };

export function parseBank(text) {
  const lines = text.split(/\r?\n/).filter((l) => l && l[0] !== '#');
  const out = [];
  for (let i = 0; i < lines.length; i += 5) {
    const [pack, q] = lines[i].slice(1).split('|');
    const tiers = lines.slice(i + 1, i + 5);
    // The answers are read when a question is first used: Cloudflare limits the work done at start-up.
    let list;
    const size = tiers.join(';').split(';').length;
    out.push({ id: q, pack, q, size, get answers() { return list ??= parseAnswers(tiers); } });
  }
  return out;
}

function parseAnswers(tiers) {
  const answers = [];
  const seen = new Set();
  tiers.forEach((line, tier) => {
    for (const item of line.split(';')) {
      const names = item.split('=').map((x) => x.trim()).filter(Boolean);
      if (!names.length) continue;
      const keys = names.map(fold);
      if (seen.has(keys[0])) continue;
      keys.forEach((k) => seen.add(k));
      let h;
      answers.push({ name: names[0], tier, keys, get heads() { return h ??= names.flatMap(heads); } });
    }
  });
  return answers;
}

// A short, stable key per question, so phones can remember what they have played.
export function shortId(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36).padStart(7, '0').slice(-5);
}

export function matchAnswer(question, text) {
  const f = fold(text);
  if (!f) return null;
  for (const a of question.answers) if (a.keys.includes(f)) return a;
  let best = null;
  let bestD = 9;
  let tie = false;
  for (const a of question.answers) {
    for (const k of a.keys) {
      if (k[0] !== f[0] || digits(k) !== digits(f)) continue;
      const max = slack(Math.min(k.length, f.length));
      if (!max) continue;
      const d = distance(f, k, max);
      if (d > max) continue;
      if (d < bestD) { best = a; bestD = d; tie = false; } else if (d === bestD && a !== best) tie = true;
    }
  }
  if (best || tie) return tie ? null : best;
  // Whole first words are enough when only one answer begins with them: "sonia", "bajrangi", "kuch kuch".
  const first = question.answers.filter((a) => a.heads.includes(f));
  if (first.length === 1) return first[0];
  // The start of a long name is enough when only one answer begins that way: "kabhi khushi", "bade bade deshon".
  if (f.length < 9) return null;
  const starts = question.answers.filter((a) => a.keys.some((k) => k.startsWith(f)));
  return starts.length === 1 ? starts[0] : null;
}

const SAME = [
  ['chai', 'tea', 'cha'], ['nahi', 'nahin'], ['whisky', 'whiskey'], ['biryani', 'briyani'], ['phone', 'mobile', 'my phone'],
  ['hello', 'helo', 'hallo'], ['haan', 'haan bol', 'bol'], ['ddlj', 'dilwale dulhania le jayenge'], ['bangalore', 'bengaluru', 'blr'],
  ['mumbai', 'bombay'], ['delhi', 'new delhi'], ['peanuts', 'moongfali', 'masala peanuts'], ['csk', 'chennai super kings', 'chennai'],
  ['mi', 'mumbai indians'], ['rcb', 'royal challengers bangalore', 'royal challengers bengaluru'], ['kkr', 'kolkata knight riders'],
  ['sachin', 'sachin tendulkar', 'tendulkar'], ['virat', 'virat kohli', 'kohli'], ['srk', 'shah rukh khan', 'shahrukh khan', 'shahrukh', 'shah rukh'],
  ['modi', 'narendra modi'], ['gandhi', 'mahatma gandhi', 'gandhiji'], ['pani puri', 'golgappa', 'puchka'], ['winter', 'winters', 'sardi'], ['summer', 'garmi'],
  ['monsoon', 'rainy', 'rainy season', 'rain', 'baarish'], ['maths', 'math', 'mathematics'], ['mom', 'mummy', 'mother', 'maa', 'mumma', 'mommy'], ['dad', 'papa', 'father'],
  ['instagram', 'insta'], ['cheese', 'extra cheese'], ['egg', 'eggs', 'anda'], ['traffic', 'traffic tha', 'stuck in traffic', 'traffic jam'],
  ['gym', 'going to the gym', 'join gym', 'gym jana'], ['pink', 'gulabi'], ['red', 'laal'], ['yellow', 'peela'], ['green', 'hara'], ['blue', 'neela'],
  ['dog', 'kutta'], ['monkey', 'bandar'], ['donkey', 'gadha'], ['sunday', 'itwar'], ['food', 'khana'], ['sleep', 'so jao', 'sleeping', 'so jana'], ['k3g', 'kabhi khushi kabhie gham'],
  ['money', 'paisa', 'paise'], ['brother', 'bhai', 'bro', 'bhaiya'], ['sister', 'behen', 'didi'], ['dhoni', 'msd', 'ms dhoni', 'mahi'], ['hyderabad', 'hyd'], ['old monk', 'rum'],
  ['1', 'one', 'ek'], ['2', 'two'], ['3', 'three', 'teen'], ['4', 'four', 'char'], ['5', 'five', 'paanch'], ['6', 'six'], ['7', 'seven', 'saat'], ['8', 'eight', 'aath'], ['9', 'nine', 'nau'], ['10', 'ten', 'das'],
  ['11', 'eleven'], ['13', 'thirteen'], ['21', 'twenty one'], ['42', 'forty two'], ['50', 'fifty', 'pachaas'], ['69', 'sixty nine'], ['99', 'ninety nine'], ['100', 'hundred', 'one hundred', 'sau'],
  // Two words for one thing, which spelling rules cannot see.
  ['toothbrush', 'brush'], ['toothpaste', 'paste'], ['earphones', 'earphone', 'headphones', 'headphone', 'earbuds', 'airpods'],
  ['specs', 'spectacles', 'glasses', 'chashma'], ['underwear', 'undergarments', 'innerwear', 'undies', 'chaddi'], ['slippers', 'slipper', 'chappal', 'chappals'],
  ['keys', 'key', 'chabi', 'chaabi'], ['medicines', 'medicine', 'meds', 'dawai'], ['fridge', 'refrigerator'], ['tv', 'television'],
 ['invisible', 'invisibility', 'invisible hona'], ['height', 'their height'], ['shaadi kab', 'shaadi kab karoge', 'shaadi kab hai', 'when are you getting married', 'shaadi kab kar rahe ho'],
];
const sameKey = new Map();
SAME.forEach((g) => g.forEach((w) => sameKey.set(fold(w), fold(g[0]))));
const root = (s) => { const f = fold(s) || clean(s) || String(s).trim(); return sameKey.get(f) || f; };

const plural = (a, b) => { const [x, y] = [clean(a), clean(b)].sort((p, q) => p.length - q.length); return x.length > 2 && !x.endsWith('s') && y === x + 's'; }; // momo, momos
export const sameAnswer = (a, b) => { const x = root(a), y = root(b); return !!x && (similar(x, y) || plural(a, b)); };

// What our own lists know about two answers: true if one list has them as the same answer, false if one has them
// as different answers, null if no list has both or the lists disagree.
export function lists(bank) {
  let at;
  const build = () => {
    at = new Map();
    bank.forEach((q, i) => q.answers.forEach((a) => a.keys.forEach((k) => { if (!at.has(k)) at.set(k, new Map()); at.get(k).set(i, a.name); })));
  };
  return (a, b) => {
    if (!at) build(); // on first use, not at start-up
    const x = at.get(fold(a)), y = at.get(fold(b));
    let same = false, apart = false;
    if (x && y) for (const [i, name] of x) if (y.has(i)) { if (y.get(i) === name) same = true; else apart = true; }
    return same === apart ? null : same;
  };
}

// Ulta Hatke is about meaning the same thing, so "Goa trip" joins "Goa" and "Lays" joins "Lays magic masala".
const FILLER = new Set(['i', 'my', 'me', 'your', 'their', 'to', 'in', 'on', 'at', 'is', 'was', 'it', 'very', 'some', 'more', 'please', 'hai', 'tha', 'mein', 'me', 'karna', 'jana', 'hona', 'trip', 'song', 'film', 'movie', 'flavour', 'flavor']);
const parts = (s) => {
  const all = clean(s).split(' ').filter((w) => w && !SMALL.has(w));
  const kept = all.filter((w) => !FILLER.has(w));
  return (kept.length ? kept : all).map((w) => root(w.length > 5 ? w.replace(/ing$/, '') : w));
};
function sameIdea(a, b) {
  if (sameAnswer(a, b)) return true;
  let [x, y] = [parts(a), parts(b)];
  if (x.length > y.length) [x, y] = [y, x];
  return x.length > 0 && x.every((w) => y.some((v) => similar(w, v)));
}
// 😂😂 is the same answer as 😂.
const oneEmoji = (s) => (clean(s) ? s : [...new Set([...String(s).replace(/[\ufe0f\s]/g, '')])].join('') || s);

// Groups free-text answers for Ulta Hatke. items: [{pid, text}]
export function cluster(items) {
  const exact = [];
  for (const it of items) {
    const t = oneEmoji(it.text);
    const g = exact.find((x) => sameAnswer(x.text, t));
    if (g) { g.pids.push(it.pid); g.words.push(t); } else exact.push({ text: t, pids: [it.pid], words: [t] });
  }
  // The most common wording leads, and looser wordings join it. This way the order of typing never matters.
  const order = (a, b) => b.pids.length - a.pids.length || a.text.length - b.text.length || (a.text < b.text ? -1 : 1);
  const groups = [];
  for (const e of exact.sort(order)) {
    const g = groups.find((x) => x.words.some((a) => e.words.some((b) => sameIdea(a, b))));
    if (g) g.pids.push(...e.pids);
    else groups.push(e);
  }
  return groups.sort(order).map(({ text, pids }) => ({ text, pids }));
}
