// Background art for each game, drawn as SVG so there is nothing extra to download.
const wrap = (s) => `<svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${s}</svg>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// A stepwell seen from above: walls of zigzag stairs closing in on the water.
const steps = (w, h, n, col) => {
  const s = w / n;
  return range(n, (i) => { const x = i * s; return `<path d="M${x} ${h}${range(5, (k) => `v${-h / 5}h${s / 10}`)}${range(5, (k) => `h${s / 10}v${h / 5}`)}z" fill="${col}"/>`; });
};
const hatke = wrap(range(6, (i) => {
  const w = 440 - i * 56, y = 470 + i * 52;
  return `<g transform="translate(${200 - w / 2} ${y})"><path d="M0 0h${w}v400h${-w}z" fill="${['#6d0d17', '#620b14', '#560911', '#4a070e', '#3f060b', '#340409'][i]}"/>${steps(w, 44, 8 - i, ['#84202a', '#781b25', '#6b1620', '#5e121b', '#520e16', '#460b12'][i])}</g>`;
}) + '<path d="M120 782h160v18H120z" fill="#1f7f9c"/>');

const spark = (x, y, r, c, d) => `<g class="fw" style="animation-delay:${d}s;transform-origin:${x}px ${y}px" stroke="${c}" stroke-width="3" stroke-linecap="round">${range(12, (i) => { const a = (i * Math.PI) / 6; return `<path d="M${(x + Math.cos(a) * r * 0.4).toFixed(1)} ${(y + Math.sin(a) * r * 0.4).toFixed(1)}L${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}"/>`; })}</g>`;
const homes = [[0, 120], [52, 190], [104, 150], [150, 230], [214, 170], [262, 130], [306, 210], [356, 160]];
const bomb = wrap(range(26, (i) => `<circle cx="${(i * 97) % 400}" cy="${60 + ((i * 53) % 420)}" r="${1 + (i % 3) * 0.6}" fill="#fff1d2" opacity=".5"/>`)
  + spark(70, 330, 46, '#ff6a2b', 0) + spark(322, 250, 60, '#ffc31f', 1.3) + spark(210, 450, 38, '#5cc3cf', 2.4)
  + homes.map(([x, h], i) => `<path d="M${x} 800v${-h}h48v${h}z" fill="#0d0826"/>${i % 2 ? `<path d="M${x + 24} ${800 - h}m-16 0a16 16 0 0 1 32 0z" fill="#0d0826"/>` : ''}${range(4, (k) => `<path d="M${x + 9 + (k % 2) * 18} ${800 - h + 18 + (k >> 1) * 30}h10v14h-10z" fill="${(i + k) % 3 ? '#ffc31f' : '#2a1f57'}" opacity=".75"/>`)}`).join('')
  + homes.map(([x, h]) => range(4, (k) => `<circle cx="${x + 6 + k * 12}" cy="${797 - h}" r="2.6" fill="#ff9a2b"/>`)).join(''));

const flag = ['#ffc31f', '#2f8a43', '#fff1d2', '#5cc3cf', '#ff6a2b'];
const ulta = wrap(`<g transform="translate(290 600)"><path d="M-70 200L0 0l70 200" fill="none" stroke="#5e0b35" stroke-width="12"/><g class="wheel"><circle r="112" fill="none" stroke="#5e0b35" stroke-width="9"/><circle r="70" fill="none" stroke="#5e0b35" stroke-width="4"/>${range(8, (i) => `<g transform="rotate(${i * 45})"><path d="M0 0v-112" stroke="#5e0b35" stroke-width="5"/><circle cy="-112" r="15" fill="${flag[i % 5]}"/></g>`)}</g><circle r="13" fill="#ffc31f"/></g>
  <g transform="translate(0 660)"><path d="M10 140V60L80 0l70 60v80z" fill="#5e0b35"/>${range(5, (i) => `<path d="M${10 + i * 28} 60L80 0l${-70 + (i + 1) * 28} 60z" fill="${i % 2 ? '#fff1d2' : '#ff6a2b'}" opacity=".85"/>`)}</g>`);
const bunting = `<svg class="bunting" viewBox="0 0 400 46" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4q100 26 200 0t200 0" fill="none" stroke="#5e0b35" stroke-width="2"/>${range(14, (i) => { const x = 8 + i * 28.5, y = 4 + 13 * Math.abs(Math.sin((x / 200) * Math.PI)); return `<path d="M${x} ${y}h18l-9 22z" fill="${flag[i % 5]}"/>`; })}</svg>`;

const kuan = (x, c) => `<g transform="translate(${x} 640)"><ellipse cx="80" cy="40" rx="78" ry="26" fill="#0b2238"/><ellipse cx="80" cy="46" rx="62" ry="17" fill="${c}"/><path d="M2 40v120h156V40c0 14-35 26-78 26S2 54 2 40z" fill="#0f2c48"/>${range(3, (r) => range(5, (k) => `<path d="M${10 + k * 29 + (r % 2) * 9} ${84 + r * 24}h20v13h-20z" fill="#173d61"/>`))}</g>`;
const team = wrap(kuan(24, '#3f8fd6') + kuan(216, '#ffc31f'));

export const SCENE = { hatke, bomb, ulta: ulta + bunting, team };
export const THEME = { hatke: '#560811', bomb: '#110b30', ulta: '#7d1048', team: '#0d2640' };

// A marigold garland for the winner.
export const GARLAND = `<svg class="garland" viewBox="0 0 120 110" aria-hidden="true">${range(17, (i) => { const t = (i / 16) * Math.PI; const x = 60 - Math.cos(t) * 48, y = 14 + Math.sin(t) * 74; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9.5" fill="${i % 2 ? '#ffc31f' : '#ff8a1f'}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${i % 2 ? '#ff8a1f' : '#ffc31f'}"/>`; })}<path d="M52 92h16l-3 14H55z" fill="#2f8a43"/></svg>`;
