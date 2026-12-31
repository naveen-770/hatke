// New Year songs: real ones, played by YouTube's own player on one screen only. Nothing is copied into the game.
// Each has the video's id, its name, and the second where the part we want begins.
export const COUNTDOWN = { id: '9jK-NcRmVcw', name: 'The Final Countdown', from: 22 }; // a minute without singing, so the voices are clear
export const MIDNIGHT = { id: 'uSD4vsh1zDA', name: 'I Gotta Feeling', from: 27 }; // just before the singing starts


// New browsers often pause a silent video when it is unmuted, and refuse sound until the page has been clicked once.
// So a song is never muted while the page may make sound: it starts at volume 0, and is told to play again if it stops.
export function song({ id, name, from }, level, awake) {
  const el = document.createElement('div'); el.className = 'nysong bye'; // hidden until it is this song's turn
  // The page sends no referrer, but YouTube refuses to play without one, so this frame does.
  el.innerHTML = `<iframe title="${name} on YouTube" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube.com/embed/${id}?${new URLSearchParams({ enablejsapi: 1, controls: 0, playsinline: 1, rel: 0, start: from, loop: 1, playlist: id, origin: location.origin })}"></iframe>`;
  document.body.append(el);
  const frame = el.firstChild, t = () => performance.now();
  // turn: '' loading, 'warm' starting silently to get past any ad, 'held' paused and ready, 'on' playing for real, 'off' ending.
  let turn = '', ready = false, bad = false, playing = false, loading = false, muted = false, at = -1, moved = 0, since = t(), asked = 0, want = 0, now = 0, step = 1, sent = -1;
  const send = (m) => frame.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...m }), 'https://www.youtube.com');
  const call = (func, ...args) => send({ event: 'command', func, args });
  const hear = (e) => {
    if (e.source !== frame.contentWindow || e.origin !== 'https://www.youtube.com') return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.event === 'onError') bad = true;
    ready = true;
    const i = m.info; if (!i || typeof i !== 'object') return;
    if (i.playerState !== undefined) { playing = i.playerState === 1; loading = i.playerState === 3; }
    if (i.currentTime !== undefined && i.currentTime !== at) { if (at >= 0 && playing) moved = t(); at = i.currentTime; }
  };
  addEventListener('message', hear);
  const live = () => turn === 'on' && !bad && playing && t() - moved < 2500;
  const run = setInterval(() => {
    el.classList.toggle('bye', bad || !ready || turn !== 'on');
    if (!ready) return send({ event: 'listening' });
    now = now < want ? Math.min(want, now + step) : Math.max(want, now - step); // the volume always slides, so nothing jumps
    const n = Math.round(100 * now * level()); if (n !== sent) { sent = n; call('setVolume', n); }
    if (turn === 'off') { if (!n) { clearInterval(run); removeEventListener('message', hear); el.remove(); } return; }
    if (turn === 'warm' && playing && t() - moved < 1000) { turn = 'held'; call('seekTo', from, true); call('pauseVideo'); return; }
    if (turn === 'on' && muted && awake()) { muted = false; call('unMute'); }
    if ((turn === 'on' || (turn === 'warm' && awake())) && !playing && t() - asked > (loading ? 8000 : 1000)) {
      asked = t(); if (!awake() && !muted) { muted = true; call('mute'); } // nobody has clicked yet: show the video without sound
      call('playVideo');
    }
  }, 50);
  return {
    get live() { return live(); },
    get bad() { return bad; },
    get ready() { return turn === 'held'; },
    get age() { return t() - since; },
    // Playing, or very likely about to.
    get sure() { return !bad && (live() || turn === 'held' || t() - since < 6000); },
    warm() { if (!turn) turn = 'warm'; },
    go() { if (turn === 'on' || turn === 'off') return; if (turn === 'warm') call('seekTo', from, true); turn = 'on'; since = moved = t(); asked = 0; playing = false; },
    // v from 0 to 1, reached in this many seconds. The screen's own volume setting counts too.
    volume(v, secs = 0.4) { if (v === want || turn === 'off') return; want = v; step = Math.max(0.005, Math.abs(v - now) / (secs * 20)); },
    stop(secs = 1.2) { if (turn === 'off') return; turn = 'off'; want = 0; step = Math.max(0.005, now / (secs * 20)); if (!ready) { clearInterval(run); removeEventListener('message', hear); el.remove(); } },
  };
}
