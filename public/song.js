// New Year songs: real ones, played by YouTube's own player on the TV screen only. Nothing is copied into the game.
// Each has the video's id, its name, and the second where the part we want begins.
export const COUNTDOWN = { id: '9jK-NcRmVcw', name: 'The Final Countdown', from: 22 }; // a minute without singing, so the voices are clear
export const MIDNIGHT = { id: 'uSD4vsh1zDA', name: 'I Gotta Feeling', from: 27 }; // just before the singing starts

export function song({ id, name, from }, level) {
  const el = document.createElement('div'); el.className = 'nysong bye'; // hidden until YouTube answers
  // The page sends no referrer, but YouTube refuses to play without one, so this frame does.
  el.innerHTML = `<iframe title="${name} on YouTube" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube.com/embed/${id}?${new URLSearchParams({ enablejsapi: 1, autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, start: from, loop: 1, playlist: id, origin: location.origin })}"></iframe>`;
  document.body.append(el);
  const frame = el.firstChild; let born = performance.now(), at = -1, moved = 0, playing = false, off = false, bad = false, held = false, want = 0, now = 0, step = 1, sent = -1;
  const send = (m) => frame.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...m }), 'https://www.youtube.com');
  const call = (func, ...args) => send({ event: 'command', func, args });
  const look = () => el.classList.toggle('bye', bad || held || off || at < 0);
  const hear = (e) => {
    if (e.source !== frame.contentWindow || e.origin !== 'https://www.youtube.com') return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.event === 'onError') bad = true;
    const i = m.info;
    if (i && typeof i === 'object') {
      if (i.playerState !== undefined) playing = i.playerState === 1;
      if (i.currentTime !== undefined && i.currentTime !== at) { if (at >= 0 && playing) moved = performance.now(); at = i.currentTime; }
    }
    look();
  };
  addEventListener('message', hear);
  const hello = setInterval(() => (at < 0 ? send({ event: 'listening' }) : clearInterval(hello)), 250);
  // The volume always slides, so nothing jumps.
  const slide = setInterval(() => {
    now = now < want ? Math.min(want, now + step) : Math.max(want, now - step);
    const n = Math.round(100 * now * level());
    if (n !== sent) { if (!n !== !sent || sent < 0) call(n ? 'unMute' : 'mute'); sent = n; call('setVolume', n); }
    if (off && !n) { clearInterval(slide); el.remove(); }
  }, 50);
  return {
    get live() { return !off && !bad && playing && performance.now() - moved < 2500; },
    get bad() { return bad; },
    get held() { return held; },
    get age() { return performance.now() - born; },
    // v from 0 to 1, reached in this many seconds. The TV's own volume setting counts too.
    volume(v, secs = 0.4) { if (v === want || off) return; want = v; step = Math.max(0.005, Math.abs(v - now) / (secs * 20)); },
    // Waits, paused and loaded, at its best part.
    hold() { held = true; call('seekTo', from, true); call('pauseVideo'); look(); },
    go() { held = false; born = moved = performance.now(); playing = true; call('playVideo'); look(); },
    restart() { call('seekTo', from, true); },
    stop(secs = 1.2) { if (off) return; want = 0; step = Math.max(0.005, now / (secs * 20)); off = true; clearInterval(hello); removeEventListener('message', hear); look(); },
  };
}
