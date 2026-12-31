// The New Year song: a real one, played by YouTube's own player on the TV screen only.
// Nothing is copied into the game. If YouTube is blocked, slow or showing an ad, live is false and the game plays its own music.
export const ID = ''; // the YouTube video to play. Empty: no music at all, only the voices, drums and fireworks
const HOOK = 0; // seconds into the video where its best part starts

export function song(level) {
  const el = document.createElement('div'); el.id = 'nysong'; el.className = 'bye'; // hidden until YouTube answers
  // The page sends no referrer, but YouTube refuses to play without one, so this frame does.
  el.innerHTML = `<iframe title="New Year song on YouTube" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube.com/embed/${ID}?${new URLSearchParams({ enablejsapi: 1, autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, loop: 1, playlist: ID, origin: location.origin })}"></iframe>`;
  document.body.append(el);
  const frame = el.firstChild; let at = -1, moved = 0, playing = false, vol = -1, off = false, bad = false;
  const send = (m) => frame.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...m }), 'https://www.youtube.com');
  const call = (func, ...args) => send({ event: 'command', func, args });
  const hear = (e) => {
    if (e.source !== frame.contentWindow || e.origin !== 'https://www.youtube.com') return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.event === 'onError') bad = true;
    if (!off) el.classList.toggle('bye', bad);
    const i = m.info;
    if (!i || typeof i !== 'object') return;
    if (i.playerState !== undefined) playing = i.playerState === 1;
    if (i.currentTime !== undefined && i.currentTime !== at) { at = i.currentTime; if (at > 0.2) moved = performance.now(); }
  };
  addEventListener('message', hear);
  const hello = setInterval(() => (at < 0 ? send({ event: 'listening' }) : clearInterval(hello)), 250);
  return {
    get live() { return !off && playing && performance.now() - moved < 2500; },
    // How loud, from 0 to 1. The TV's own volume setting counts too.
    volume(v) { const n = Math.round(100 * v * level()); if (n === vol) return; vol = n; call('setVolume', n); call(n ? 'unMute' : 'mute'); },
    chorus() { call('seekTo', HOOK, true); },
    stop() {
      if (off) return; off = true; clearInterval(hello); removeEventListener('message', hear); el.classList.add('bye');
      let v = Math.max(0, vol); const fade = setInterval(() => { v -= 8; if (v > 0) call('setVolume', v); else { clearInterval(fade); el.remove(); } }, 100);
    },
  };
}
