import { DurableObject } from 'cloudflare:workers';
import { Game, MAX_PLAYERS } from './game.js';
import { Judge } from './judge.js';

const IDLE = 6 * 3600e3;
// Messages do not wait for the disk, which can take a second. If the server crashed right then, the last moment of play could be lost.
const FAST = { allowUnconfirmed: true };

// One Room per party. It holds the sockets, saves the state and wakes itself for timers.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new WeakMap();
    this.judge = new Judge(env.AI);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.get('s');
      this.game = s ? new Game(s) : null;
      this.game?.forgetChecks(); // AI calls do not survive a restart
      this.syncOnline();
    });
  }

  meta(ws) { return ws.deserializeAttachment() || {}; }

  syncOnline(gone) {
    if (!this.game) return;
    const on = new Set();
    let loud = false;
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.meta(ws);
      if (ws !== gone && m.pid && ws.readyState === 1) on.add(m.pid);
      if (ws !== gone && m.tv && m.snd && ws.readyState === 1) loud = true;
    }
    this.game.online = on;
    this.game.loud = loud; // a TV that can be heard: phones stay quiet
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/init') {
      if (this.game) return new Response('taken', { status: 409 });
      this.game = new Game(Game.fresh(url.searchParams.get('code')));
      if (url.searchParams.has('noai')) this.game.s.noai = true; // load tests must not use up the day's AI checks
      await this.save();
      await this.ctx.storage.sync(); // a new room is safely on disk before anyone gets its code
      return new Response('ok');
    }
    const [client, server] = Object.values(new WebSocketPair());
    if (this.ctx.getWebSockets().length > 60) return new Response('Busy', { status: 503 });
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    if (!this.game) {
      server.send(JSON.stringify({ t: 'fatal', code: 'noroom', msg: 'This room does not exist, or it has closed.' }));
      server.close(4004, 'no room');
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  allowed(ws) {
    const now = Date.now();
    const r = this.rate.get(ws) || { n: 30, at: now };
    r.n = Math.min(30, r.n + ((now - r.at) / 1000) * 10) - 1;
    r.at = now;
    this.rate.set(ws, r);
    return r.n >= 0;
  }

  async webSocketMessage(ws, raw) {
    if (!this.game || typeof raw !== 'string' || raw.length > 8000 || !this.allowed(ws)) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const meta = this.meta(ws);

    if (m.t === 'sync') return ws.send(JSON.stringify({ t: 'sync', c: m.c, now: Date.now() }));

    if (m.t === 'join') {
      if (m.tv) {
        ws.serializeAttachment({ tv: true, snd: !!m.snd });
        this.send(ws, { t: 'state', s: this.game.view(null) });
        return this.heard();
      }
      if (meta.pid) return; // one seat per connection, so nobody can fill the room from one socket
      const r = this.game.join(m);
      if (r.error) {
        this.send(ws, { t: 'fatal', code: r.code, msg: r.error });
        return ws.close(4003, 'refused');
      }
      for (const other of this.ctx.getWebSockets()) {
        if (other !== ws && this.meta(other).pid === r.pid) {
          this.send(other, { t: 'fatal', code: 'moved', msg: 'You opened the game somewhere else.' });
          other.serializeAttachment({});
          other.close(4001, 'moved');
        }
      }
      ws.serializeAttachment({ pid: r.pid });
      this.syncOnline();
      this.send(ws, { t: 'you', id: r.pid });
      return this.commit();
    }

    if (m.t === 'snd' && meta.tv) { ws.serializeAttachment({ tv: true, snd: !!m.on }); return this.heard(); }

    if (!meta.pid || !this.game.s.players[meta.pid]) return;

    if (m.t === 'emo') {
      const e = typeof m.e === 'object' ? -1 : Number(m.e);
      if (Number.isInteger(e) && e >= 0 && e < 6) this.toAll({ t: 'emo', e, id: meta.pid });
      return;
    }
    this.game.ai = !this.game.s.noai && this.judge.up;
    const res = this.game.act(meta.pid, m) || {};
    if (res.toast) this.send(ws, { t: 'toast', msg: res.toast, bad: !!res.bad });
    if (res.kicked) {
      for (const other of this.ctx.getWebSockets()) {
        if (this.meta(other).pid !== res.kicked) continue;
        this.send(other, { t: 'fatal', code: 'left', msg: res.kicked === meta.pid ? 'You left the room.' : 'The host removed you from the room.' });
        other.serializeAttachment({});
        other.close(4002, 'left');
      }
      this.syncOnline();
    }
    this.dispatch();
    if (res.changed) await this.commit();
    else if (res.save) await this.ctx.storage.put('s', this.game.s, FAST); // nothing to show anyone
  }

  // Tells the phones when the TV starts or stops making the sound.
  async heard(gone) {
    const was = !!this.game.loud;
    this.syncOnline(gone);
    if (this.game.loud !== was) await this.commit(false);
  }

  dispatch() {
    for (const job of this.game.jobs.splice(0)) this.ctx.waitUntil(this.check(job));
  }

  // Runs beside the game: everyone keeps playing while the AI thinks.
  async check(job) {
    const v = await (job.match ? this.judge.group(job.q, job.texts, 4000) : this.judge.check(job.q, job.text, job.bomb ? 2800 : 5000)).catch(() => null);
    const res = this.game?.verdict(job, v);
    if (!res) return;
    if (res.toast) for (const ws of this.ctx.getWebSockets()) if (this.meta(ws).pid === job.pid) this.send(ws, { t: 'toast', msg: res.toast, bad: !!res.bad });
    await this.commit(false);
  }

  async webSocketClose(ws) { await this.dropped(ws); }
  async webSocketError(ws) { await this.dropped(ws); }

  async dropped(ws) {
    if (!this.game) return;
    const had = this.meta(ws).pid;
    if (!had) return this.heard(ws);
    this.syncOnline(ws);
    await this.commit();
  }

  async alarm() {
    if (!this.game) return;
    if (Date.now() - this.game.s.touched > IDLE - 1000 && !this.game.online.size && !this.ctx.getWebSockets().some((ws) => this.meta(ws).tv && ws.readyState === 1)) {
      for (const ws of this.ctx.getWebSockets()) ws.close(4004, 'closed');
      this.game = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    this.game.ai = !this.game.s.noai && this.judge.up;
    this.game.tick(Date.now()); // an Ulta Hatke round that runs out of time asks the AI from here
    for (const n of this.game.notes.splice(0)) for (const ws of this.ctx.getWebSockets()) if (this.meta(ws).pid === n.pid) this.send(ws, { t: 'toast', msg: n.msg, bad: n.bad });
    this.dispatch();
    await this.commit(false);
  }

  async commit(touch = true) {
    if (touch) this.game.s.touched = Date.now();
    this.game.settle();
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.meta(ws);
      if (m.pid || m.tv) this.send(ws, { t: 'state', s: this.game.view(m.pid || null) });
    }
    await this.save();
  }

  async save() {
    const next = this.game.nextWake() ?? Date.now() + IDLE;
    this.ctx.storage.put('s', this.game.s, FAST);
    await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1), FAST);
  }

  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch { /* socket already closed */ } }
  toAll(o) { for (const ws of this.ctx.getWebSockets()) if (this.meta(ws).pid || this.meta(ws).tv) this.send(ws, o); }
}

export { MAX_PLAYERS };
