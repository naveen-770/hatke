import BANK_TEXT from './bank.txt';
import ULTA_TEXT from './ulta.txt';
import { parseBank, matchAnswer, sameAnswer, cluster, lists, shortId, clean, POINTS } from './match.js';

export const MAX_PLAYERS = 15;
export const PACKS = ['bolly', 'cricket', 'khana', 'jagah', 'itihas', 'ghar', 'world'];
const MODES = ['hatke', 'bomb', 'ulta', 'team'];
const CARDS = ['reverse', 'skip', 'throw'];
const GRACE = 600;
const MAX_TEXT = 80;
// [counted as, title, what the number means, and when it is 1]
const AWARDS = [
  ['rare', '🦄 Most Hatke', 'rare answers', 'rare answer'],
  ['clash', '🐒 Copycat', 'answers someone else also gave', 'answer someone else also gave'],
  ['match', '🧠 Ek Dimaag', 'matches with friends', 'match with a friend'],
  ['alone', '🛸 Alag Duniya', 'times matched nobody', 'time matched nobody'],
  ['burst', '💣 Bomb Magnet', 'bombs burst on them', 'bomb burst on them'],
  ['jhooth', '🤥 Jhootha', 'times called out', 'time called out'],
];
const RETRY = 8000; // time to try again after "not on our list"
const MAX_USED = 1200;
const SWAPS = 3; // times per game the host can change a question nobody likes
const GET_READY = 6000; // long enough for the host to change a Sutli Bomb question
const MATCH_WAIT = 4500; // the longest an Ulta Hatke result waits for the AI
const CHECKS = { hatke: 4, team: 4, bomb: 3 }; // AI checks one player can use on one question

const BANK = parseBank(BANK_TEXT);
const known = lists(BANK);
// "Best pizza topping | Name a pizza topping" marks two questions as the same one, so a room only gets one of them.
const ULTA = ULTA_TEXT.split(/\r?\n/).filter(Boolean).map((l) => l.split('|').map((x) => x.trim())).map(([q, like]) => ({ id: 'u:' + q, q, like, pack: 'ulta', answers: [] }));
const ALL = [...BANK, ...ULTA];
for (const q of ALL) { q.k = shortId(q.id); q.twins = []; }
const BY_ID = new Map(ALL.map((q) => [q.id, q]));
for (const b of BANK) {
  const same = [b, ...ULTA.filter((q) => q.like === b.q)];
  for (const q of same) q.twins = same.map((x) => x.k);
}
const byId = (id) => BY_ID.get(id) || BY_ID.get(String(id).split('#')[0]); // rooms saved before letter rounds were removed

const DARES = [
  'Do your best Shah Rukh pose until the next round.', 'Speak only in film dialogues for one round.', 'Let the group pick your next WhatsApp status.',
  'Sing two lines of the last song you played.', 'Imitate someone in this room. They must guess who.', 'Talk like a news anchor until the next round.',
  'Show the last photo in your gallery.', 'Do ten seconds of naagin dance.', 'Give a compliment to the person on your left.',
  'Say the alphabet backwards from M.', 'Do your school principal impression.', 'Get everyone a glass of water.',
  'Commentate on the next round like a cricket match.', 'Tell the group your worst haircut story.', 'Hold a plank until someone laughs.',
];
const SIPS = ['Ek sip. Paani bhi chalega.', 'Do chhote sip, ya ek glass paani.', 'Pick a friend: you both take a sip of anything.', 'Paani break. Finish a glass of water.', 'Ek sip, phir ek chakna.'];

const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Only real text counts: a crafted message can carry anything, and turning some objects into text throws.
const text = (s, n) => (typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export class Game {
  static fresh(code) {
    return {
      code, host: null, phase: 'lobby', deadline: null, touched: Date.now(), seq: 1, players: {}, used: [], done: [], g: null,
      set: { mode: 'hatke', rounds: 7, secs: 40, packs: [...PACKS], penalty: 'off' },
    };
  }

  constructor(s) { this.s = s; this.online = new Set(); this.ai = false; this.jobs = []; this.notes = []; }

  // Puts an unlisted answer in line for the AI judge. The room sends it off and calls verdict() with the reply.
  // Returns 0 when there is no AI, or this player has used their checks, and then only the friends decide.
  job(pid, typed) {
    const g = this.s.g;
    g.checks ||= {};
    if (!this.ai || (g.checks[pid] || 0) >= CHECKS[g.mode]) return 0;
    g.checks[pid] = (g.checks[pid] || 0) + 1;
    const id = this.s.jobs = (this.s.jobs || 0) + 1;
    this.jobs.push({ id, pid, q: this.q, text: typed, bomb: g.mode === 'bomb' });
    return id;
  }

  // Nothing is left waiting for a reply that will never come: the friends decide instead.
  forgetChecks() {
    const g = this.s.g;
    if (!g) return;
    for (const x of [...Object.values(g.answers || {}), ...(g.said || []), ...(g.last ? [g.last] : [])]) delete x.job;
  }

  // v is null when the AI was slow or down: then everything works as if there were no AI.
  verdict(job, v, now = Date.now()) {
    const s = this.s, g = s.g;
    if (job.match) { // Ulta Hatke: the AI says which answers mean the same thing
      if (s.phase !== 'match' || g.matching !== job.id) return;
      this.reveal(now, v);
      return { changed: true };
    }
    if (!g || !s.players[job.pid]) return;
    const listed = v?.ok && job.q.answers.find((a) => clean(a.name) === clean(v.name));
    if (listed) v = { ...v, name: listed.name, tier: listed.tier };
    if (g.mode === 'bomb') return this.bombVerdict(job, v, now);
    const a = g.answers?.[job.pid];
    if (!a || a.job !== job.id || !['ask', 'vote'].includes(s.phase)) return;
    delete a.job;
    if (!v) return { changed: true };
    if (!v.ok) {
      a.why = v.why || 'Does not fit';
      if (s.phase === 'ask' && a.draft) s.deadline = Math.max(s.deadline, Math.min(g.latest, now + RETRY));
      return { changed: true };
    }
    const good = { ...a, name: v.name, tier: v.tier, ai: true };
    delete good.unknown; delete good.draft;
    const mate = g.mode === 'team' && s.phase === 'ask' && this.mateSaid(job.pid, good);
    if (mate) { delete g.answers[job.pid]; s.deadline = Math.max(s.deadline, Math.min(g.latest, now + RETRY)); return { changed: true, toast: `${s.players[mate].name} already said that. Try another.`, bad: true }; }
    g.answers[job.pid] = good;
    if (s.phase === 'vote') {
      g.pending = g.pending.filter((x) => x.pid !== job.pid);
      if (!g.pending.length) this.reveal(now);
    }
    return { changed: true };
  }

  mateSaid(pid, ans) {
    const { s } = this, team = s.players[pid].team;
    return this.ids().find((id) => id !== pid && s.players[id].team === team && s.g.answers[id] && this.clash(s.g.answers[id], ans));
  }

  // ---------- people ----------
  join(m) {
    const s = this.s;
    const token = text(m.token, 64);
    if (token.length < 8) return { error: 'Please reload the page.', code: 'token' };
    let p = Object.values(s.players).find((x) => x.token === token);
    const name = text(m.name, 14);
    const av = Number.isInteger(m.av) && m.av >= 0 && m.av < 12 ? m.av : 0;
    if (!p) {
      if (Object.keys(s.players).length >= MAX_PLAYERS) {
        const gone = Object.values(s.players).find((x) => !this.online.has(x.id));
        if (!gone || s.phase !== 'lobby') return { error: `This room is full (${MAX_PLAYERS} players).`, code: 'full' };
        delete s.players[gone.id];
      }
      p = { id: 'p' + s.seq++, token, name: this.uniqueName(name || 'Mehmaan'), av: this.freeAvatar(av), team: 0, score: 0 };
      p.team = this.teamSizes()[0] <= this.teamSizes()[1] ? 0 : 1;
      s.players[p.id] = p;
      if (s.g?.mode === 'bomb') s.g.lives[p.id] = 0;
      if (!s.host || !s.players[s.host]) s.host = p.id;
    } else if (s.phase === 'lobby' && name && name !== p.name) {
      p.name = this.uniqueName(name, p.id);
      p.av = this.freeAvatar(av, p.id);
    }
    // Sutli Bomb: a locked phone or a late friend still gets in, as long as the first bomb has not burst.
    const g = s.g;
    if (g?.mode === 'bomb' && g.start && g.round <= 1 && ['intro', 'get', 'bomb'].includes(s.phase) && !g.order.includes(p.id)) {
      g.order.push(p.id); g.lives[p.id] = g.start; g.cards[p.id] = pick(CARDS);
    }
    // A refreshed page is no longer changing its answer. One that only lost its connection says so again.
    if (g?.typed?.[p.id]?.edit) delete g.typed[p.id];
    this.remember(m.seen);
    return { pid: p.id };
  }

  // Each phone sends the questions it has already played, so even a new room avoids them.
  remember(seen) {
    if (typeof seen !== 'string' || !/^([0-9a-z]{5})*$/.test(seen)) return;
    const have = new Set(this.s.used);
    const older = (seen.match(/.{5}/g) || []).filter((k) => !have.has(k) && have.add(k));
    this.s.used = [...older, ...this.s.used].slice(-MAX_USED);
  }

  uniqueName(name, self) {
    const taken = new Set(Object.values(this.s.players).filter((p) => p.id !== self).map((p) => p.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`.toLowerCase())) return `${name} ${i}`;
  }

  // Avatars show who is who in the well and the bomb circle, so nobody shares one while there are spares.
  freeAvatar(av, self) {
    const taken = new Set(Object.values(this.s.players).filter((p) => p.id !== self).map((p) => p.av));
    for (let i = 0; i < 12; i++) if (!taken.has((av + i) % 12)) return (av + i) % 12;
    return av;
  }

  teamSizes() { const n = [0, 0]; for (const p of Object.values(this.s.players)) n[p.team]++; return n; }
  // If the host's phone sleeps, anyone can press the host buttons so the party never gets stuck.
  canHost(pid) { return pid === this.s.host || !this.online.has(this.s.host); }
  ids() { return Object.keys(this.s.players); }
  here() { return this.ids().filter((id) => this.online.has(id)); }

  remove(pid) {
    const s = this.s;
    delete s.players[pid];
    const g = s.g;
    if (g) {
      if (g.answers) delete g.answers[pid];
      if (g.mode === 'bomb') {
        const wasHolder = g.holder === pid;
        const next = wasHolder ? this.nextAlive(pid) : null;
        g.order = g.order.filter((x) => x !== pid);
        delete g.lives[pid];
        if (g.last?.pid === pid) g.last = null;
        if (wasHolder) g.holder = next;
        if (this.alive().length <= 1 && s.phase !== 'over') this.over();
      }
    }
    if (s.host === pid) s.host = this.here()[0] || this.ids()[0] || null;
  }

  // ---------- messages ----------
  act(pid, m) {
    if (m.id !== undefined && m.id !== null && typeof m.id !== 'string') return;
    const s = this.s;
    const now = Date.now();
    const host = this.canHost(pid);
    const ok = { changed: true };
    switch (m.t) {
      case 'leave': this.remove(pid); return { kicked: pid, changed: true };
      case 'kick': if (!host || !s.players[m.id] || m.id === pid) return; this.remove(m.id); return { kicked: m.id, changed: true };
      case 'set': if (!host || s.phase !== 'lobby') return; this.settings(m.set || {}); return ok;
      case 'team':
        if (s.phase !== 'lobby') return;
        if (m.shuffle && host) shuffle(this.ids()).forEach((id, i) => { s.players[id].team = i % 2; });
        else s.players[pid].team = 1 - s.players[pid].team;
        return ok;
      case 'start': if (!host || !['lobby', 'over'].includes(s.phase)) return; return this.start();
      case 'lobby': if (!host) return; s.phase = 'lobby'; s.g = null; s.deadline = null; return ok;
      case 'next': if (!host || !(['reveal', 'vote', 'boom'].includes(s.phase) || (s.phase === 'intro' && !s.deadline && m.p === 'intro')) || m.r !== s.g.round || (m.p && m.p !== s.phase)) return; // m.p: a double tap on "Finish voting" must not also skip the results
        this.advance(now); return ok;
      case 'swap': if (!host) return; return this.swap(m, now);
      case 'answer':
        delete s.g?.typed?.[pid];
        return s.g?.mode === 'bomb' ? this.bombAnswer(pid, m, now) : this.answer(pid, m, now);
      case 'typing': return this.typing(pid, m);
      case 'keep': return this.keep(pid, m, now);
      case 'vote': return this.vote(pid, m);
      case 'jhooth': return this.jhooth(pid, now);
      case 'card': return this.card(pid, m, now);
      case 'phoonk': return this.phoonk(pid, now);
      case 'cat':
        if (s.phase !== 'pick' || s.g.picker !== pid || !Number.isInteger(m.i) || !s.g.options[m.i]) return;
        this.showCategory(s.g.options[m.i], now); return ok;
    }
  }

  settings(x) {
    const t = this.s.set;
    if (MODES.includes(x.mode)) t.mode = x.mode;
    if ([5, 7, 10].includes(x.rounds)) t.rounds = x.rounds;
    if ([40, 60, 90].includes(x.secs)) t.secs = x.secs;
    if (['off', 'dare', 'sip'].includes(x.penalty)) t.penalty = x.penalty;
    if (Array.isArray(x.packs)) { const p = PACKS.filter((k) => x.packs.includes(k)); if (p.length) t.packs = p; }
  }

  // ---------- questions ----------
  // Every question this game can still ask in this room. A question asked once, in any game, never comes back.
  unasked(mode) {
    const done = new Set(this.s.done);
    return (mode === 'ulta' ? ULTA : BANK).filter((q) => !done.has(q.k) && (mode !== 'bomb' || q.size >= 30));
  }
  // Returns null when the room has played them all. "skip" holds ids already on offer.
  question(mode, skip = []) {
    const s = this.s;
    const all = this.unasked(mode).filter((q) => !skip.includes(q.id));
    const chosen = mode === 'ulta' ? all : all.filter((q) => s.set.packs.includes(q.pack));
    const pool = chosen.length ? chosen : all; // chosen topics used up: other topics, never a repeat
    if (!pool.length) return null;
    // Questions these phones played in earlier rooms come last, the oldest first.
    const at = new Map(s.used.map((k, i) => [k, i]));
    const left = pool.filter((q) => !at.has(q.k));
    return pick(left.length ? left : pool.sort((a, b) => at.get(a.k) - at.get(b.k)).slice(0, Math.ceil(pool.length / 3)));
  }
  useQuestion(q) {
    const s = this.s;
    s.used = [...s.used.filter((k) => k !== q.k), q.k].slice(-MAX_USED);
    s.done = [...new Set([...(s.done || []), q.k, ...q.twins])];
  }
  get q() { return byId(this.s.g.qid); }

  // ---------- starting ----------
  start() {
    const s = this.s;
    const mode = s.set.mode;
    const n = this.here().length;
    if (mode !== 'hatke' && n < 2) return { toast: 'You need at least 2 players for this one.', bad: true };
    if (mode === 'team') {
      const t = [0, 0]; this.here().forEach((id) => t[s.players[id].team]++);
      if (!t[0] || !t[1]) return { toast: 'Both teams need at least one player.', bad: true };
    }
    const unasked = this.unasked(mode);
    if (!unasked.length) return { toast: 'This room has played every question for this game. Try another game, or start a new room.', bad: true };
    const total = mode === 'bomb' ? null : Math.min(s.set.rounds, unasked.length);
    const wider = mode !== 'ulta' && unasked.filter((q) => s.set.packs.includes(q.pack)).length < (total || 10);
    for (const p of Object.values(s.players)) p.score = 0;
    s.g = { mode, round: 0, total };
    if (mode === 'bomb') {
      // Fewer lives in a big group, so nobody waits long as a ghost. Rare answers can win one extra.
      const lives = n > 8 ? 1 : n > 4 ? 2 : 3;
      Object.assign(s.g, { order: shuffle(this.here()), lives: {}, cards: {}, healed: {}, dir: 1, holder: null, start: lives, max: lives + 1 });
      for (const id of this.ids()) s.g.lives[id] = 0;
      for (const id of s.g.order) { s.g.lives[id] = lives; s.g.cards[id] = pick(CARDS); }
      s.g.holder = s.g.order[0];
    } else {
      s.g.doubled = {};
      s.g.teamScore = [0, 0];
    }
    s.phase = 'intro';
    // The first time this room plays a game, How to play stays up until the host taps Let's go.
    s.deadline = s.taught?.includes(mode) ? Date.now() + 5000 : null;
    s.taught = [...new Set([...(s.taught || []), mode])];
    return { changed: true, ...(wider && { toast: 'Your topics are nearly used up, so other topics will come in too.' }) };
  }

  // ---------- timers ----------
  nextWake() {
    const s = this.s;
    if (s.phase === 'bomb') { const g = s.g; return Math.min(...g.heats.filter((h) => h > g.seen), g.fuse); }
    if (!s.deadline) return null;
    return s.deadline + (s.phase === 'ask' ? GRACE : 0);
  }
  tick(now) {
    const w = this.nextWake();
    if (!w || w > now + 5) return;
    if (this.s.phase === 'bomb') {
      const g = this.s.g;
      if (now >= g.fuse) return this.lastWord(now) || this.boom(now);
      g.seen = now;
      g.heat = g.heats.filter((h) => h <= now).length;
      return;
    }
    this.advance(now);
  }

  advance(now) {
    const s = this.s;
    switch (s.phase) {
      case 'intro': return s.g.mode === 'bomb' ? this.nextCategory(now) : this.ask(now);
      case 'ask': return this.sendTyped(now) ? undefined : this.lock(now);
      case 'vote': return this.reveal(now);
      case 'match': return this.reveal(now); // the AI did not reply: score by spelling
      case 'reveal': return s.g.round >= s.g.total ? this.over() : this.ask(now);
      case 'boom': return this.alive().length <= 1 ? this.over() : this.nextCategory(now);
      case 'pick': return this.showCategory(pick(s.g.options), now);
      case 'get': return this.light(now);
    }
  }

  // Called after every change: ends a round early once everyone has answered or voted.
  settle() {
    const s = this.s;
    const now = Date.now();
    if (s.phase === 'ask') {
      const here = this.here();
      if (here.length && here.every((id) => s.g.answers[id] && !s.g.answers[id].draft && !s.g.typed?.[id]?.edit)) s.deadline = Math.min(s.deadline, now + 900 - GRACE);
    } else if (s.phase === 'vote') {
      const here = this.here();
      if (here.length && here.every((id) => s.g.pending.every((x) => x.pid === id || x.v[id] !== undefined))) s.deadline = Math.min(s.deadline, now + 300);
    }
  }

  // ---------- Hatke, Ulta, Team ----------
  ask(now) {
    const s = this.s;
    const q = this.question(s.g.mode);
    if (!q) return this.over();
    s.g.round++;
    this.show(q, now);
  }

  show(q, now) {
    const s = this.s;
    this.useQuestion(q);
    s.g.qid = q.id;
    s.g.answers = {};
    s.g.typed = {};
    s.g.checks = {};
    s.g.pending = null;
    s.g.result = null;
    s.phase = 'ask';
    s.deadline = now + s.set.secs * 1000;
    s.g.latest = s.deadline + 10000;
  }

  // The host changes the question: while people answer, or in Sutli Bomb before the fuse is lit.
  // Answers already sent are cleared, and the old question stays used, so it never comes back in this room.
  swap(m, now) {
    const s = this.s;
    const g = s.g;
    // m.v: a double tap on the button must not use up two changes.
    if (!g || s.phase !== (g.mode === 'bomb' ? 'get' : 'ask') || m.r !== g.round || m.v !== (g.swaps || 0)) return;
    if ((g.swaps || 0) >= SWAPS) return { toast: 'No changes left in this game.', bad: true };
    const q = this.question(g.mode);
    if (!q) return { toast: 'No other questions left.', bad: true };
    g.swaps = (g.swaps || 0) + 1;
    if (g.mode === 'bomb') {
      g.round--; // showCategory counts it again
      this.showCategory(q.id, now);
    } else this.show(q, now);
    return { changed: true };
  }

  // True when a message was sent for a question that has since been changed.
  stale(m) { return (m.v ?? 0) !== (this.s.g.swaps || 0); }

  // What a player has in the box but has not sent. It is sent for them if time runs out. No one else is ever shown it.
  typing(pid, m) {
    const s = this.s, g = s.g;
    if (!g || !(s.phase === 'ask' || (s.phase === 'bomb' && g.holder === pid && m.turn === g.turn))) return;
    if (m.r !== g.round || this.stale(m) || typeof m.text !== 'string') return;
    const t = text(m.text, MAX_TEXT);
    g.typed ||= {};
    const held = !!g.typed[pid]?.edit, edit = !!m.edit && s.phase === 'ask'; // edit: changing an answer already sent
    if (t || edit) g.typed[pid] = { text: t, dbl: !!m.dbl, turn: g.turn, edit };
    else delete g.typed[pid];
    return held && !edit ? { changed: true } : { save: true }; // no longer changing it: the round may end early again
  }

  // Time is up: what is still in a player's box goes through the same path as the Send button.
  // True when one of those earned the usual extra seconds (not on our list), so the round is not over yet.
  sendTyped(now) {
    const s = this.s, g = s.g;
    const typed = Object.entries(g.typed || {});
    g.typed = {};
    let drafts = false;
    for (const [pid, x] of typed) {
      const a = g.answers[pid];
      if (!x.text || !s.players[pid] || (a && ((!a.draft && !x.edit) || a.text === x.text))) continue;
      const res = this.answer(pid, { r: g.round, v: g.swaps, text: x.text, dbl: x.dbl }, now, true);
      if (res.toast) this.notes.push({ pid, msg: res.toast, bad: !!res.bad });
      else drafts ||= !!g.answers[pid].draft;
    }
    return drafts && s.deadline > now;
  }

  // late: sent by the room itself when time ran out, so the clock is not checked.
  answer(pid, m, now, late) {
    const s = this.s;
    const g = s.g;
    if (s.phase !== 'ask' || m.r !== g.round || (!late && now > s.deadline + GRACE)) return { toast: 'Time up!', bad: true };
    if (this.stale(m)) return { toast: 'The question changed. Answer the new one.', bad: true };
    const t = text(m.text, MAX_TEXT);
    if (!t || (g.mode !== 'ulta' && clean(t).length < 2)) return { toast: 'Type an answer first.', bad: true };
    const old = g.answers[pid];
    if (old && !old.draft && old.text === t) { // sent again unchanged: only 2x can differ, and nothing is checked twice
      if (g.mode === 'hatke') old.dbl = !!m.dbl && g.round < g.total && !g.doubled[pid];
      return { changed: true };
    }
    const ans = { text: t };
    if (g.mode !== 'ulta') {
      const a = matchAnswer(this.q, t);
      if (a) { ans.name = a.name; ans.tier = a.tier; } else { ans.unknown = true; ans.draft = true; }
      if (g.mode === 'team') {
        const mate = this.mateSaid(pid, ans);
        if (mate) return { toast: `${s.players[mate].name} already said that. Try another.`, bad: true };
      }
      if (g.mode === 'hatke' && m.dbl && g.round < g.total && !g.doubled[pid]) ans.dbl = true;
    }
    if (ans.draft) { const id = this.job(pid, t); if (id) ans.job = id; }
    g.answers[pid] = ans;
    // Not on the list: leave time to type another one, but never hold everyone up for more than 10 extra seconds.
    if (ans.draft) s.deadline = Math.max(s.deadline, Math.min(g.latest, now + RETRY));
    return { changed: true };
  }

  // "Ask friends to vote": the player stands by an answer that is not on the list.
  keep(pid, m, now) {
    const s = this.s;
    const a = s.phase === 'ask' && m.r === s.g.round && now <= s.deadline + GRACE && s.g.answers[pid];
    if (!a || !a.draft || this.stale(m)) return;
    delete a.draft;
    a.dbl = !!m.dbl && s.g.mode === 'hatke' && s.g.round < s.g.total && !s.g.doubled[pid];
    return { changed: true };
  }

  clash(a, b) { return (a.name || b.name) && !a.ai && !b.ai ? a.name === b.name : sameAnswer(a.name || a.text, b.name || b.text); }

  lock(now) {
    const s = this.s;
    const g = s.g;
    if (g.mode === 'ulta') {
      const said = this.said();
      const open = said.some((x, i) => said.slice(i + 1).some((y) => !this.apart(x, y)));
      if (!this.ai || !open) return this.reveal(now); // nothing left to ask
      g.matching = s.jobs = (s.jobs || 0) + 1;
      g.shown = said.map((x) => x.text);
      this.jobs.push({ id: g.matching, match: true, q: this.q, texts: g.shown });
      s.phase = 'match';
      s.deadline = now + MATCH_WAIT;
      return;
    }
    const ids = Object.keys(g.answers);
    // The AI said no and the player did not ask for a vote.
    for (const id of ids) if (g.answers[id].draft && g.answers[id].why) g.answers[id].no = true;
    const unknown = ids.filter((id) => g.answers[id].unknown && !g.answers[id].no && !ids.some((o) => o !== id && this.clash(g.answers[o], g.answers[id])));
    if (!unknown.length || this.here().length < 2) {
      unknown.forEach((id) => { g.answers[id].no = true; });
      return this.reveal(now);
    }
    g.pending = unknown.map((pid) => ({ pid, text: g.answers[pid].text, v: {} }));
    s.phase = 'vote';
    s.deadline = now + 10000 + 3000 * unknown.length;
  }

  // Ulta Hatke answers grouped by spelling and by our own lists (aam and mango), in the order the AI is shown them.
  said() {
    const s = this.s;
    const out = [];
    for (const gr of cluster(Object.keys(s.g.answers).filter((id) => s.players[id]).map((pid) => ({ pid, text: s.g.answers[pid].text })))) {
      const home = out.find((x) => this.pairs(x, gr).includes(true) && !this.apart(x, gr));
      if (home) home.pids.push(...gr.pids); else out.push(gr);
    }
    return out;
  }

  pairs(x, y) { const t = (pid) => this.s.g.answers[pid].text; return x.pids.flatMap((a) => y.pids.map((b) => known(t(a), t(b)))); }

  // Our lists have them as two different answers (Coke and Pepsi), so nothing may join them.
  apart(x, y) { return this.pairs(x, y).includes(false); }

  vote(pid, m) {
    const s = this.s;
    if (s.phase !== 'vote' || m.r !== s.g.round) return;
    const x = s.g.pending.find((p) => p.pid === m.id);
    if (!x || x.pid === pid) return;
    // 0 = nahi, 1 to 3 = haan, and how rare it is.
    if (![0, 1, 2, 3].includes(m.d)) return;
    x.v[pid] = m.d;
    return { changed: true };
  }

  // same: from the AI, lists of the answers it was shown that mean one thing. It can only join groups, never split them.
  reveal(now, same) {
    const s = this.s;
    const g = s.g;
    const ids = Object.keys(g.answers).filter((id) => s.players[id]);
    const rows = [];
    if (g.mode === 'ulta') {
      let groups = this.said();
      if (same) {
        for (const list of same) {
          const found = [...new Set(list.map((i) => groups.find((gr) => gr.text === g.shown[i])).filter(Boolean))];
          if (found.length < 2) continue;
          found.sort((a, b) => b.pids.length - a.pids.length);
          for (const gr of found.slice(1)) {
            if (this.apart(found[0], gr)) continue;
            found[0].pids.push(...gr.pids);
            groups = groups.filter((x) => x !== gr);
          }
        }
      }
      const all = groups.length === 1 && ids.length >= 3;
      for (const gr of groups) for (const pid of gr.pids) {
        const pts = ids.length < 2 ? 0 : Math.round((100 * (gr.pids.length - 1)) / (ids.length - 1)) + (all ? 50 : 0);
        rows.push({ pid, text: gr.text, pts, n: gr.pids.length });
      }
      if (groups.length === 1 && ids.length > 1) g.matched = (g.matched || 0) + 1;
      g.result = { rows, all };
    } else {
      if (s.phase === 'vote') for (const x of g.pending) {
        const v = Object.values(x.v);
        const yes = v.filter(Boolean).sort((p, q) => p - q);
        const a = g.answers[x.pid];
        if (!a) continue;
        if (yes.length && yes.length * 2 >= v.length) { a.name = null; a.tier = yes[Math.floor((yes.length - 1) / 2)]; a.voted = true; } else a.no = true;
      }
      const mult = g.round === g.total ? 3 : 1;
      for (const pid of ids) {
        const a = g.answers[pid];
        const twins = ids.filter((o) => o !== pid && this.clash(g.answers[o], a));
        const row = { pid, text: a.name || a.text, tier: a.tier ?? null, pts: 0, dbl: a.dbl };
        if (twins.length) row.clash = twins;
        else if (a.no || a.tier == null) { row.no = true; if (a.draft && a.why) row.why = a.why; }
        else { row.pts = POINTS[a.tier] * mult; row.voted = a.voted; row.ai = a.ai; }
        rows.push(row);
      }
      if (g.mode === 'hatke') {
        const top = Math.max(0, ...rows.map((r) => r.pts));
        for (const r of rows) if (r.dbl) {
          g.doubled[r.pid] = true;
          r.won = r.pts > 0 && r.pts === top;
          r.pts = r.won ? r.pts * 2 : -50;
        }
      }
      if (g.mode === 'team') {
        const active = [0, 1].map((t) => this.ids().filter((id) => s.players[id].team === t && (this.online.has(id) || g.answers[id])).length);
        const k = Math.max(1, Math.min(...active));
        const gain = [0, 1].map((t) => {
          const mine = rows.filter((r) => s.players[r.pid].team === t).sort((a, b) => b.pts - a.pts);
          mine.forEach((r, i) => { if (i >= k) r.spare = true; });
          return mine.slice(0, k).reduce((n, r) => n + r.pts, 0);
        });
        gain.forEach((n, t) => { g.teamScore[t] += n; });
        g.result = { rows, gain, k };
      } else g.result = { rows };
      const said = new Set(rows.map((r) => r.text));
      const deep = this.q.answers.filter((a) => a.tier >= 2 && !said.has(a.name));
      g.result.missed = shuffle(deep.slice()).slice(0, 4).sort((a, b) => a.tier - b.tier).map((a) => a.name);
    }
    for (const r of rows) {
      s.players[r.pid].score += r.pts;
      if (g.mode === 'ulta') {
        if (ids.length < 2) continue;
        if (r.n > 1) this.count(r.pid, 'match', r.n - 1); else this.count(r.pid, 'alone');
      } else if (r.clash) this.count(r.pid, 'clash');
      else if (r.pts > 0 && r.tier >= 2) this.count(r.pid, 'rare');
    }
    rows.sort((a, b) => a.pts - b.pts);
    const low = rows.length ? rows.filter((r) => r.pts === rows[0].pts) : [];
    if (low.length && low.length < rows.length) g.result.penalty = this.penalty(pick(low).pid);
    s.phase = 'reveal';
    s.deadline = null; // waits for the host to press Next
  }

  penalty(pid) {
    const k = this.s.set.penalty;
    return k === 'off' ? null : { pid, kind: k, text: pick(k === 'sip' ? SIPS : DARES) };
  }

  over() {
    const s = this.s;
    s.phase = 'over';
    s.deadline = null;
    s.g.awards = this.awards();
    if (s.g.mode === 'bomb') s.g.winner = this.alive().sort((a, b) => s.g.lives[b] - s.g.lives[a] || s.players[b].score - s.players[a].score)[0] || null;
  }

  count(pid, key, n = 1) {
    const all = (this.s.g.stats ||= {});
    const mine = (all[pid] ||= {});
    mine[key] = (mine[key] || 0) + n;
  }

  // Titles for the last screen. One that nobody earned, or that most of the room would share, is left out.
  awards() {
    const ids = this.ids().filter((id) => this.s.players[id]);
    return AWARDS.flatMap(([key, title, why, one]) => {
      const n = (id) => this.s.g.stats?.[id]?.[key] || 0;
      const top = Math.max(0, ...ids.map(n));
      const pids = ids.filter((id) => n(id) === top);
      return top && pids.length < ids.length && pids.length <= 3 ? [{ title, why: top === 1 ? one : why, n: top, pids }] : [];
    });
  }

  // ---------- Sutli Bomb ----------
  alive() { const g = this.s.g; return g.order.filter((id) => g.lives[id] > 0 && this.s.players[id]); }

  nextAlive(from) {
    const g = this.s.g;
    const n = g.order.length;
    const at = g.order.indexOf(from);
    let fallback = null;
    for (let i = 1; i <= n; i++) {
      const id = g.order[(((at + g.dir * i) % n) + n) % n];
      if (id === from || !(g.lives[id] > 0)) continue;
      if (this.online.has(id)) return id;
      fallback ||= id;
    }
    return fallback || from;
  }

  nextCategory(now) {
    const s = this.s;
    const g = s.g;
    const ghosts = this.here().filter((id) => !(g.lives[id] > 0));
    const opts = [];
    while (opts.length < (ghosts.length ? 3 : 1)) { const q = this.question('bomb', opts); if (!q) break; opts.push(q.id); }
    if (!opts.length) return this.over(); // no new questions left: most lives wins
    if (!ghosts.length) return this.showCategory(opts[0], now);
    g.options = opts;
    g.picker = pick(ghosts);
    s.phase = 'pick';
    s.deadline = now + 7000;
  }

  showCategory(id, now) {
    const s = this.s;
    s.g.qid = id;
    s.g.round++;
    this.useQuestion(this.q);
    Object.assign(s.g, { said: [], typed: {}, saved: {}, checks: {}, rejected: [], last: null, warn: null, puffed: [], heat: 0, ext: 0, options: null, picker: null, turn: 0 });
    s.phase = 'get';
    s.deadline = now + GET_READY;
  }

  light(now) {
    const s = this.s;
    const g = s.g;
    if (!this.online.has(g.holder)) g.holder = this.nextAlive(g.holder);
    const len = (15000 + rnd(19000)) * Math.max(0.45, 0.93 ** (g.round - 1));
    g.fuse = now + len;
    g.heats = [0.4, 0.7, 0.88].map((x) => now + len * (x + Math.random() * 0.06 - 0.03));
    g.seen = now;
    s.phase = 'bomb';
    s.deadline = null;
    g.turn++;
  }

  pass(to, now, min = 3000) {
    const g = this.s.g;
    g.holder = to;
    g.turn++;
    // A bomb never lands on someone with no time at all, but this can only stretch the fuse a few times.
    if (g.fuse - now < min && g.ext < 5) { g.fuse = now + min; g.ext++; }
  }

  bombAnswer(pid, m, now) {
    const s = this.s;
    const g = s.g;
    if (s.phase !== 'bomb' || g.holder !== pid) return { toast: 'Wait for the bomb!', bad: true };
    const t = text(m.text, MAX_TEXT);
    if (clean(t).length < 2) return { toast: 'Type a real answer!', bad: true };
    const a = matchAnswer(this.q, t), name = a?.name;
    if (g.said.some((x) => (name && !x.ai ? x.name === name : (!x.known || x.ai) && sameAnswer(x.name, name || t)))) return { toast: 'Already said!', bad: true };
    if (!name && g.rejected.some((x) => sameAnswer(x, t))) return { toast: 'They called jhooth on that one!', bad: true };
    const sure = m.sure || (g.warn?.turn === g.turn && sameAnswer(g.warn.text, t));
    const job = !name && !sure && this.job(pid, t);
    if (job) {
      // The bomb moves on at once. If the AI then says no, it comes straight back.
      g.said.push({ pid, name: t, known: false, tier: null, job });
      g.last = { pid, name: t, known: false, tier: null, no: [], job };
      s.players[pid].score += 10;
      this.pass(this.nextAlive(pid), now);
      g.fuse = Math.max(g.fuse, now + 3200); // nobody blows up while the AI is still thinking
      return { changed: true };
    }
    if (!name && !sure) {
      g.warn = { turn: g.turn, text: t };
      return { changed: true };
    }
    g.said.push({ pid, name: name || t, known: !!name, tier: a?.tier ?? null });
    g.last = { pid, name: name || t, known: !!name, tier: a?.tier ?? null, no: [] };
    s.players[pid].score += name ? POINTS[a.tier] : 10;
    const toast = this.prize(pid, a?.tier, g.last);
    this.pass(this.nextAlive(pid), now);
    return { changed: true, toast };
  }

  // The fuse ran out with something in the holder's box: it is sent for them, once per player on each bomb.
  lastWord(now) {
    const s = this.s, g = s.g, pid = g.holder, x = g.typed?.[pid];
    g.saved ||= {};
    if (!x || x.turn !== g.turn || g.saved[pid] || !s.players[pid]) return false;
    // Already refused once: sending it again must not count as "I am sure".
    if (g.warn?.turn === g.turn && sameAnswer(g.warn.text, x.text)) return false;
    delete g.typed[pid];
    const res = this.bombAnswer(pid, { text: x.text }, now);
    if (res.toast) this.notes.push({ pid, msg: res.toast, bad: !!res.bad });
    if (g.turn === x.turn) return false; // the Send button would not have passed it either
    g.saved[pid] = true;
    g.fuse = Math.max(g.fuse, now + 3000);
    return true;
  }

  prize(pid, tier, last) {
    const g = this.s.g;
    if (tier === 3 && g.lives[pid] < g.max && !g.healed[pid]) { g.healed[pid] = true; g.lives[pid]++; last.life = true; return 'Ekdum hatke! You won back a life.'; }
    if (tier >= 2 && !g.cards[pid]) { g.cards[pid] = pick(CARDS); return 'Hatke! You got a new card.'; }
    return null;
  }

  bombVerdict(job, v, now) {
    const s = this.s, g = s.g, { pid } = job;
    const x = s.phase === 'bomb' && g.said.find((y) => y.job === job.id);
    if (!x) return;
    const last = g.last?.job === job.id ? g.last : null; // null: the next player has already answered
    delete x.job;
    if (last) delete last.job;
    if (!v) return { changed: true }; // friends can call jhooth, as always
    if (v.ok && g.said.some((y) => y !== x && sameAnswer(y.name, v.name))) v = { ok: false, why: 'Already said' };
    if (v.ok) {
      const now_ = { name: v.name, tier: v.tier, known: true, ai: true };
      Object.assign(x, now_);
      if (last) Object.assign(last, now_);
      s.players[pid].score += POINTS[v.tier] - 10;
      return { changed: true, toast: this.prize(pid, v.tier, last || {}) };
    }
    g.said = g.said.filter((y) => y !== x);
    s.players[pid].score -= 10;
    if (last && g.lives[pid] > 0) {
      const why = v.why || 'Does not fit';
      g.last = { pid, name: x.name, busted: true, ai: true, why, known: true, no: [] };
      this.pass(pid, now, 4500);
      if (why !== 'Already said') g.warn = { turn: g.turn, text: x.name, why };
    }
    return { changed: true };
  }

  jhooth(pid, now) {
    const s = this.s;
    const g = s.g;
    const l = g?.last;
    if (s.phase !== 'bomb' || !l || l.known || l.job || l.pid === pid || l.no.includes(pid)) return;
    l.no.push(pid);
    const jury = this.here().filter((id) => id !== l.pid).length;
    if (l.no.length * 2 >= jury && g.lives[l.pid] > 0) {
      g.said = g.said.filter((x) => x.name !== l.name);
      g.rejected.push(l.name);
      this.count(l.pid, 'jhooth');
      s.players[l.pid].score -= 10;
      g.last = { pid: l.pid, name: l.name, busted: true, known: true, no: [] };
      this.pass(l.pid, now, 4500);
    }
    return { changed: true };
  }

  card(pid, m, now) {
    const s = this.s;
    const g = s.g;
    if (s.phase !== 'bomb' || g.holder !== pid || !g.cards[pid]) return;
    const c = g.cards[pid];
    let to;
    if (c === 'throw') {
      if (m.id === pid || !(g.lives[m.id] > 0) || !this.online.has(m.id)) return { toast: 'Pick someone who is still in.', bad: true };
      to = m.id;
    } else {
      if (c === 'reverse') g.dir *= -1;
      to = this.nextAlive(pid);
    }
    g.cards[pid] = null;
    g.last = { pid, card: c, known: true, no: [] };
    this.pass(to, now);
    return { changed: true };
  }

  phoonk(pid, now) {
    const s = this.s;
    const g = s.g;
    if (s.phase !== 'bomb' || g.lives[pid] > 0 || g.puffed.includes(pid)) return;
    g.puffed.push(pid);
    g.fuse = Math.max(now + 1500, g.fuse - 2500);
    return { changed: true, toast: 'Phoonk! The fuse just got shorter.' };
  }

  boom(now) {
    const s = this.s;
    const g = s.g;
    const v = g.holder;
    g.lives[v]--;
    this.count(v, 'burst');
    g.boom = { pid: v, out: g.lives[v] <= 0, penalty: this.penalty(v) };
    const known = new Set(g.said.map((x) => x.name));
    g.boom.missed = shuffle(this.q.answers.filter((a) => a.tier < 3 && !known.has(a.name)).slice()).slice(0, 4).map((a) => a.name);
    if (g.lives[v] <= 0) g.holder = this.nextAlive(v);
    s.phase = 'boom';
    s.deadline = null; // waits for the host to press Next, so there is time for the dare
  }

  // ---------- what each phone sees ----------
  view(pid) {
    const s = this.s;
    const g = s.g;
    const out = {
      code: s.code, phase: s.phase, now: Date.now(), deadline: s.deadline, me: pid, host: s.host, canHost: pid ? this.canHost(pid) : false, set: s.set, loud: !!this.loud,
      players: Object.values(s.players).map((p) => ({
        id: p.id, name: p.name, av: p.av, team: p.team, score: p.score, on: this.online.has(p.id),
        ...(g?.answers ? { done: !!g.answers[p.id] && !g.answers[p.id].draft } : {}), ...(g?.mode === 'bomb' ? { lives: g.lives[p.id] || 0 } : {}),
      })),
    };
    if (!g) return out;
    out.mode = g.mode; out.round = g.round; out.total = g.total;
    out.swaps = g.swaps || 0; out.swapsLeft = SWAPS - out.swaps;
    const q = g.qid && this.q;
    if (q && !['intro', 'pick'].includes(s.phase)) out.q = { text: q.q, pack: q.pack, k: q.k };
    if (g.mode === 'bomb') {
      Object.assign(out, { holder: g.holder, order: g.order, dir: g.dir, max: g.max });
      if (pid) out.card = g.cards[pid] || null;
      if (s.phase === 'bomb') Object.assign(out, {
        heat: g.heat, turn: g.turn, puffed: g.puffed.includes(pid), said: g.said.slice(-6).map((x) => x.name),
        warn: pid === g.holder && g.warn?.turn === g.turn ? g.warn.text : null, warnWhy: pid === g.holder && g.warn?.turn === g.turn ? g.warn.why || null : null,
        last: g.last && { ...g.last, no: g.last.no.length, mine: g.last.no.includes(pid), need: Math.max(1, Math.ceil(this.here().filter((id) => id !== g.last.pid).length / 2)) },
      });
      if (s.phase === 'boom') out.boom = g.boom;
      if (s.phase === 'pick') { out.picker = g.picker; out.options = g.options.map((id) => { return { text: byId(id).q }; }); }
      if (s.phase === 'over') Object.assign(out, { winner: g.winner, awards: g.awards });
      return out;
    }
    out.teamScore = g.teamScore;
    if (pid) {
      const a = g.answers?.[pid];
      out.mine = a ? { text: a.text, name: a.name || null, unknown: !!a.unknown, draft: !!a.draft, dbl: !!a.dbl, checking: !!a.job && !!a.draft, why: a.why || null, ai: !!a.ai } : null;
      out.canDouble = g.mode === 'hatke' && !g.doubled[pid] && g.round < g.total;
      if (g.mode === 'team' && s.phase === 'ask') out.mates = this.ids().filter((id) => id !== pid && s.players[id]?.team === s.players[pid]?.team && g.answers?.[id])
        .map((id) => ({ id, text: g.answers[id].name || g.answers[id].text }));
    }
    if (s.phase === 'vote') out.pending = g.pending.map((x) => ({ pid: x.pid, text: x.text, n: Object.keys(x.v).length, my: pid ? x.v[pid] ?? null : null }));
    if (s.phase === 'vote') out.mult = g.round === g.total ? 3 : 1;
    if (s.phase === 'reveal') out.result = g.result;
    if (s.phase === 'over') out.awards = g.awards;
    // Two players in Ulta Hatke always score the same, so they get one shared result instead of a tie.
    const two = this.ids().map((id) => s.players[id].score);
    if (s.phase === 'over' && g.mode === 'ulta' && two.length === 2 && two[0] === two[1]) out.matched = g.matched || 0;
    return out;
  }
}
