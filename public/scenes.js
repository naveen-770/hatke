// Background art for each game, drawn as SVG so there is nothing extra to download.
// Every game has two drawings: a tall one for phones and a wide one for the TV or a laptop.
const wide = (s) => `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${s}</svg>`;
const wrap = (s) => `<svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${s}</svg>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// A stepwell seen from above: walls of zigzag stairs closing in on the water.
const steps = (w, h, n, col) => {
  const s = w / n;
  return range(n, (i) => { const x = i * s; return `<path d="M${x} ${h}${range(5, (k) => `v${-h / 5}h${s / 10}`)}${range(5, (k) => `h${s / 10}v${h / 5}`)}z" fill="${col}"/>`; });
};
// Still water across the whole floor of the stepwell, with floating diyas.
const diya = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><circle r="46" cy="-10" fill="url(#glow)"/><path d="M-9 15h18M-6 21h12M-3 27h6" stroke="#ffc31f" stroke-width="2.5" stroke-linecap="round" opacity=".3"/><path d="M-15 0h30q-3 11-15 11T-15 0z" fill="#b0603a"/><path d="M0-19q9 12 0 18q-9-6 0-18z" fill="#ffc31f"/></g>`;
const pool = (w, y, h, lamps, k) => {
  const wave = (dy, col) => `<path d="M0 ${y + dy}${range(8, () => `q${w / 32} ${-h * 0.07} ${w / 16} 0t${w / 16} 0`)}V${y + h}H0z" fill="${col}"/>`;
  return '<radialGradient id="glow"><stop stop-color="#ffc31f" stop-opacity=".42"/><stop offset="1" stop-color="#ffc31f" stop-opacity="0"/></radialGradient>' + wave(0, '#1a4a5c') + wave(h * 0.22, '#143d50') + wave(h * 0.52, '#0f3144')
    + range(9, (i) => `<path d="M${((i * 0.37) % 1) * w} ${y + h * (0.2 + ((i * 0.29) % 0.7))}h${w * 0.05}" stroke="#7fc4cf" stroke-width="${1.4 * k}" stroke-linecap="round" opacity=".22"/>`)
    + lamps.map(([x, d, z]) => diya(x, y + h * d, z * k)).join('');
};
const hatke = wrap(range(6, (i) => {
  const w = 440 - i * 56, y = 470 + i * 52;
  return `<g transform="translate(${200 - w / 2} ${y})"><path d="M0 0h${w}v400h${-w}z" fill="${['#6d0d17', '#620b14', '#560911', '#4a070e', '#3f060b', '#340409'][i]}"/>${steps(w, 44, 8 - i, ['#84202a', '#781b25', '#6b1620', '#5e121b', '#520e16', '#460b12'][i])}</g>`;
}) + pool(400, 756, 44, [[52, 0.5, 0.8], [206, 0.35, 0.6], [344, 0.6, 0.9]], 0.8));
const hatkeWide = wide(range(6, (i) => {
  const w = 1760 - i * 170, y = 120 + i * 118;
  return `<g transform="translate(${800 - w / 2} ${y})"><path d="M0 0h${w}v900h${-w}z" fill="${['#6d0d17', '#620b14', '#560911', '#4a070e', '#3f060b', '#340409'][i]}"/>${steps(w, 78, 14 - i, ['#7a1822', '#6d131d', '#601018', '#530d15', '#470a11', '#3c080d'][i])}</g>`;
}) + pool(1600, 800, 100, [[110, 0.45, 1], [330, 0.7, 1.3], [560, 0.3, 0.8], [1010, 0.62, 1.2], [1260, 0.32, 0.9]], 1.5));

const spark = (x, y, r, c, d) => `<g class="fw" style="animation-delay:${d}s;transform-origin:${x}px ${y}px" stroke="${c}" stroke-width="3" stroke-linecap="round">${range(12, (i) => { const a = (i * Math.PI) / 6; return `<path d="M${(x + Math.cos(a) * r * 0.4).toFixed(1)} ${(y + Math.sin(a) * r * 0.4).toFixed(1)}L${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)}"/>`; })}</g>`;
const homes = [[0, 120], [52, 190], [104, 150], [150, 230], [214, 170], [262, 130], [306, 210], [356, 160]];
const bomb = wrap(range(26, (i) => `<circle cx="${(i * 97) % 400}" cy="${60 + ((i * 53) % 420)}" r="${1 + (i % 3) * 0.6}" fill="#fff1d2" opacity=".5"/>`)
  + spark(70, 330, 46, '#ff6a2b', 0) + spark(322, 250, 60, '#ffc31f', 1.3) + spark(210, 450, 38, '#5cc3cf', 2.4)
  + homes.map(([x, h], i) => `<path d="M${x} 800v${-h}h48v${h}z" fill="#0d0826"/>${i % 2 ? `<path d="M${x + 24} ${800 - h}m-16 0a16 16 0 0 1 32 0z" fill="#0d0826"/>` : ''}${range(4, (k) => `<path d="M${x + 9 + (k % 2) * 18} ${800 - h + 18 + (k >> 1) * 30}h10v14h-10z" fill="${(i + k) % 3 ? '#ffc31f' : '#2a1f57'}" opacity=".75"/>`)}`).join('')
  + homes.map(([x, h]) => range(4, (k) => `<circle cx="${x + 6 + k * 12}" cy="${797 - h}" r="2.6" fill="#ff9a2b"/>`)).join(''));

const lit = (x, w, h, i) => {
  const c = Math.floor((w - 16) / 26), r = Math.floor((h - 30) / 40);
  return `<path d="M${x} 900v${-h}h${w}v${h}z" fill="#0d0826"/>${i % 3 === 1 ? `<path d="M${x + w / 2 - 26} ${900 - h}a26 26 0 0 1 52 0z" fill="#0d0826"/>` : i % 3 === 2 ? `<path d="M${x + w / 2 - 2} ${900 - h}v-34h4v34z" fill="#0d0826"/>` : ''}
    ${range(r * c, (k) => ((i * 7 + k * 5) % 3 ? '' : `<path d="M${x + (w - c * 26) / 2 + 7 + (k % c) * 26} ${900 - h + 20 + Math.floor(k / c) * 40}h12v18h-12z" fill="#ffc31f" opacity=".6"/>`))}
    ${range(Math.floor(w / 14), (k) => `<circle cx="${x + 7 + k * 14}" cy="${896 - h}" r="2.6" fill="#ff9a2b"/>`)}`;
};
const towers = [150, 240, 190, 110, 280, 170, 130, 90, 120, 80, 110, 90, 140, 100, 180, 260, 150, 210, 120, 160];
const bombWide = wide(range(70, (i) => `<circle cx="${(i * 233) % 1600}" cy="${30 + ((i * 97) % 520)}" r="${1.2 + (i % 3) * 0.7}" fill="#fff1d2" opacity=".5"/>`)
  + spark(190, 330, 84, '#ff6a2b', 0) + spark(1400, 270, 104, '#ffc31f', 1.3) + spark(360, 560, 56, '#5cc3cf', 2.4) + spark(1210, 520, 62, '#f08ab8', 0.7) + spark(90, 590, 44, '#ffc31f', 3.1)
  + towers.map((h, i) => lit(i * 80, 72 + (i % 3) * 4, h, i)).join(''));

const flag = ['#ffc31f', '#2f8a43', '#fff1d2', '#5cc3cf', '#ff6a2b'];
const ulta = wrap(`<g transform="translate(290 600)"><path d="M-70 200L0 0l70 200" fill="none" stroke="#5e0b35" stroke-width="12"/><g class="wheel"><circle r="112" fill="none" stroke="#5e0b35" stroke-width="9"/><circle r="70" fill="none" stroke="#5e0b35" stroke-width="4"/>${range(8, (i) => `<g transform="rotate(${i * 45})"><path d="M0 0v-112" stroke="#5e0b35" stroke-width="5"/><circle cy="-112" r="15" fill="${flag[i % 5]}"/></g>`)}</g><circle r="13" fill="#ffc31f"/></g>
  <g transform="translate(0 660)"><path d="M10 140V60L80 0l70 60v80z" fill="#5e0b35"/>${range(5, (i) => `<path d="M${10 + i * 28} 60L80 0l${-70 + (i + 1) * 28} 60z" fill="${i % 2 ? '#fff1d2' : '#ff6a2b'}" opacity=".85"/>`)}</g>`);
const tent = (x, y, k, a) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M10 400V60L80 0l70 60v340z" fill="#5e0b35"/>${range(5, (i) => `<path d="M${10 + i * 28} 60L80 0l${-70 + (i + 1) * 28} 60z" fill="${i % 2 ? '#fff1d2' : a}" opacity=".85"/>`)}<path d="M62 140V104q18-26 36 0v36z" fill="#3f0723"/><path d="M80 0v-22l20 7-20 7" fill="${a}"/></g>`;
const ultaWide = wide(`<path d="M0 838q400-46 800-14t800-10v86H0z" fill="#7d1048"/><g transform="translate(215 610)"><path d="M-120 290L0 0l120 290" fill="none" stroke="#5e0b35" stroke-width="16"/><g class="wheel"><circle r="190" fill="none" stroke="#5e0b35" stroke-width="13"/><circle r="118" fill="none" stroke="#5e0b35" stroke-width="6"/>${range(10, (i) => `<g transform="rotate(${i * 36})"><path d="M0 0v-190" stroke="#5e0b35" stroke-width="6"/><circle cy="-190" r="22" fill="${flag[i % 5]}"/></g>`)}</g><circle r="20" fill="#ffc31f"/></g>
  ${tent(1010, 700, 1.2, '#5cc3cf')}${tent(1190, 610, 1.9, '#ff6a2b')}<path d="M0 882q400-26 800-8t800-6v32H0z" fill="#5e0b35"/>`);
const flags = (w) => `<svg class="bunting" viewBox="0 0 ${w} 46" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4${range(w / 200, () => 'q100 26 200 0')}" fill="none" stroke="#5e0b35" stroke-width="2"/>${range(Math.floor(w / 28.5), (i) => { const x = 8 + i * 28.5, y = 4 + 13 * Math.abs(Math.sin((x / 200) * Math.PI)); return `<path d="M${x} ${y}h18l-9 22z" fill="${flag[i % 5]}"/>`; })}</svg>`;

const kuan = (x, c) => `<g transform="translate(${x} 640)"><ellipse cx="80" cy="40" rx="78" ry="26" fill="#0b2238"/><ellipse cx="80" cy="46" rx="62" ry="17" fill="${c}"/><path d="M2 40v120h156V40c0 14-35 26-78 26S2 54 2 40z" fill="#0f2c48"/>${range(3, (r) => range(5, (k) => `<path d="M${10 + k * 29 + (r % 2) * 9} ${84 + r * 24}h20v13h-20z" fill="#173d61"/>`))}</g>`;
const team = wrap(kuan(24, '#3f8fd6') + kuan(216, '#ffc31f'));

const well = (x, k, c) => `<g transform="translate(${x} ${900 - 200 * k}) scale(${k})"><path d="M10 40v-104h8V40zM142 40v-104h8V40z" fill="#0b2238"/><path d="M-6-60L80-104l86 44z" fill="#173d61"/><path d="M78-64h4v84h-4z" fill="#0b2238"/><path d="M68 14h24l-4 22H72z" fill="${c}"/><ellipse cx="80" cy="40" rx="78" ry="22" fill="#0b2238"/><ellipse cx="80" cy="46" rx="62" ry="14" fill="${c}" opacity=".85"/><path d="M2 40v170h156V40c0 12-35 22-78 22S2 52 2 40z" fill="#0f2c48"/>${range(5, (r) => range(5, (n) => `<path d="M${10 + n * 29 + (r % 2) * 9} ${80 + r * 24}h20v13h-20z" fill="#173d61"/>`))}</g>`;
const teamWide = wide(`${range(40, (i) => `<circle cx="${(i * 233) % 1600}" cy="${40 + ((i * 97) % 480)}" r="${1.2 + (i % 3) * 0.7}" fill="#fff1d2" opacity=".35"/>`)}<path d="M0 790q400-60 800-20t800-16v146H0z" fill="#112f4d"/>${well(40, 1.9, '#3f8fd6')}${well(1150, 1.9, '#ffc31f')}`);

export const SCENE = { hatke, bomb, ulta: ulta + flags(400), team };
export const WIDE = { hatke: hatkeWide, bomb: bombWide, ulta: ultaWide + flags(1600), team: teamWide };
export const THEME = { hatke: '#560811', bomb: '#110b30', ulta: '#7d1048', team: '#0d2640' };

// A marigold garland for the winner.
export const GARLAND = `<svg class="garland" viewBox="0 0 120 110" aria-hidden="true">${range(17, (i) => { const t = (i / 16) * Math.PI; const x = 60 - Math.cos(t) * 48, y = 14 + Math.sin(t) * 74; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9.5" fill="${i % 2 ? '#ffc31f' : '#ff8a1f'}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${i % 2 ? '#ff8a1f' : '#ffc31f'}"/>`; })}<path d="M52 92h16l-3 14H55z" fill="#2f8a43"/></svg>`;
