// Squiggle team names → short code and two club colours (for small text chips only;
// no club logos are used).
export const TEAMS = {
  'Adelaide': ['ADE', '#002b5c', '#e21937'],
  'Brisbane Lions': ['BRI', '#7c003e', '#0055a3'],
  'Carlton': ['CAR', '#031a29', '#ffffff'],
  'Collingwood': ['COL', '#000000', '#ffffff'],
  'Essendon': ['ESS', '#cc2031', '#000000'],
  'Fremantle': ['FRE', '#2a1a54', '#ffffff'],
  'Geelong': ['GEE', '#002b5c', '#ffffff'],
  'Gold Coast': ['GCS', '#d93e39', '#f4d232'],
  'Greater Western Sydney': ['GWS', '#f47920', '#4a4f55'],
  'Hawthorn': ['HAW', '#4d2004', '#fbbf15'],
  'Melbourne': ['MEL', '#0f1131', '#cc2031'],
  'North Melbourne': ['NM', '#013b9f', '#ffffff'],
  'Port Adelaide': ['PA', '#008aab', '#000000'],
  'Richmond': ['RIC', '#000000', '#fed102'],
  'St Kilda': ['STK', '#ed0f05', '#000000'],
  'Sydney': ['SYD', '#ed171f', '#ffffff'],
  'Tasmania': ['TAS', '#004b35', '#ffffff'],
  'West Coast': ['WCE', '#062ee2', '#ffd700'],
  'Western Bulldogs': ['WB', '#014896', '#c70136'],
};

export function teamCode(name) {
  return (TEAMS[name] && TEAMS[name][0]) || (name || '?').slice(0, 3).toUpperCase();
}
// Background is the club's main colour; text is its second colour only when
// that is light enough to read (white/yellow), otherwise white.
function light(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}
export function teamColours(name) {
  const t = TEAMS[name];
  if (!t) return ['#3c464b', '#ffffff'];
  const [, bg, second] = t;
  return [bg, light(second) && !light(bg) ? second : light(bg) ? '#1a1a1a' : '#ffffff'];
}

// Jumper icons drawn in club colours: collar, cuffs, fabric shading and a
// pattern close to each club's guernsey. Generic shapes only — no club logos.
// [base, collar/cuff colour, pattern layers]
const hoops = (cols, top = 13, h = 5, gap = 4) =>
  cols.map((c, i) => `<rect x="0" y="${top + i * (h + gap)}" width="56" height="${h}" fill="${c}"/>`).join('');
const stripes = (c, xs = [17, 24.5, 32], w = 3.5) => xs.map((x) => `<rect x="${x}" y="0" width="${w}" height="52" fill="${c}"/>`).join('');
const sash = (c) => `<path d="M14 2 L23 0 L48 46 L39 52 Z" fill="${c}"/>`;
const chevron = (c, y, t = 5) => `<path d="M15 ${y} L28 ${y + 9} L41 ${y} L41 ${y + t} L28 ${y + 9 + t} L15 ${y + t} Z" fill="${c}"/>`;
const yoke = (c, y = 18) => `<path d="M0 0 H56 V${y} Q28 ${y + 9} 0 ${y} Z" fill="${c}"/>`;
const vee = (c, depth = 30, shoulder = 10) => `<path d="M0 0 H56 V${shoulder} L28 ${depth} L0 ${shoulder} Z" fill="${c}"/>`;
const band = (c, y, h) => `<rect x="0" y="${y}" width="56" height="${h}" fill="${c}"/>`;

const JUMPERS = {
  'Adelaide': ['#002b5c', '#ffd200', hoops(['#e21937', '#ffd200', '#e21937'], 15, 4, 5)],
  'Brisbane Lions': ['#7c003e', '#ffd200', band('#0055a3', 27, 30) + band('#ffd200', 25, 3)],
  'Carlton': ['#031a29', '#ffffff', [12.5, 17.5, 22.5, 27.5, 32.5, 37.5, 42.5].map((x) => `<rect x="${x}" y="0" width="0.9" height="52" fill="#5b7fa6" opacity=".55"/>`).join('') + band('#ffffff', 44, 1.6)],
  'Collingwood': ['#000000', '#ffffff', stripes('#ffffff', [13.5, 20.5, 27.5, 34.5, 41.5], 3.5)],
  'Essendon': ['#111111', '#cc2031', sash('#cc2031')],
  'Fremantle': ['#2a1a54', '#ffffff', chevron('#ffffff', 15, 4) + chevron('#ffffff', 24, 4) + chevron('#ffffff', 33, 4)],
  'Geelong': ['#002b5c', '#ffffff', hoops(['#ffffff', '#ffffff', '#ffffff', '#ffffff'], 13, 3.5, 5)],
  'Gold Coast': ['#f4d232', '#d93e39', yoke('#d93e39', 20)],
  'Greater Western Sydney': ['#f47920', '#ffffff', `<path d="M28 0 H56 V52 H28 Z" fill="#4a4f55"/><path d="M26 0 H30 V52 H26 Z" fill="#ffffff"/>`],
  'Hawthorn': ['#4d2004', '#fbbf15', stripes('#fbbf15', [13.5, 20.5, 27.5, 34.5, 41.5], 3.5)],
  'Melbourne': ['#0f1131', '#cc2031', vee('#cc2031')],
  'North Melbourne': ['#013b9f', '#ffffff', stripes('#ffffff', [13.5, 20.5, 27.5, 34.5, 41.5], 3.5)],
  'Port Adelaide': ['#111111', '#ffffff', band('#008aab', 24, 9) + band('#ffffff', 22, 2) + band('#ffffff', 33, 2)],
  'Richmond': ['#111111', '#fed102', sash('#fed102')],
  'St Kilda': ['#ed0f05', '#ffffff', `<rect x="0" y="0" width="22.5" height="52" fill="#111111"/><rect x="22.5" y="0" width="11" height="52" fill="#ffffff"/>`],
  'Sydney': ['#ffffff', '#ed171f', vee('#ed171f')],
  'Tasmania': ['#004b35', '#ffd200', band('#ffd200', 24, 5) + band('#c8102e', 29, 3)],
  'West Coast': ['#062ee2', '#ffd700', chevron('#ffd700', 15, 7)],
  'Western Bulldogs': ['#014896', '#ffffff', band('#ffffff', 23, 3) + band('#c70136', 26, 6) + band('#ffffff', 32, 3)],
};

export function teamStripe(name) {
  const [base, trim] = JUMPERS[name] || ['#3c464b', '#3c464b'];
  return base === '#ffffff' || base === '#f4d232' ? trim : base;
}

const BODY = 'M17 3.5 L23 2 Q25.5 8 28 8 Q30.5 8 33 2 L39 3.5 Q39.5 12.5 46 15.5 L46 49 Q28 51.5 10 49 L10 15.5 Q16.5 12.5 17 3.5 Z';
// Designs saved from the Jumper Designer override the built-in ones.
let CUSTOM = {};
try { CUSTOM = (await import('./custom-icons.js')).CUSTOM || {}; } catch { CUSTOM = {}; }

let uid = 0;
export function teamIcon(name, size = 40) {
  if (CUSTOM[name]) return CUSTOM[name].replaceAll('__ID__', `x${++uid}`).replaceAll('__SIZE__', String(size));
  const [base, trim, layers] = JUMPERS[name] || ['#3c464b', '#b5e0e1', ''];
  const id = `j${++uid}`;
  return `<svg class="jumper" width="${size}" height="${size}" viewBox="0 0 56 52" aria-hidden="true">
    <defs>
      <clipPath id="c${id}"><path d="${BODY}"/></clipPath>
      <linearGradient id="s${id}" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".3" stop-color="#000" stop-opacity="0"/>
        <stop offset=".55" stop-color="#fff" stop-opacity=".12"/><stop offset=".75" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity=".3"/>
      </linearGradient>
    </defs>
    <g clip-path="url(#c${id})">
      <rect width="56" height="52" fill="${base}"/>${layers}
      <path d="M17 3.5 Q16.5 12.5 10 15.5 M39 3.5 Q39.5 12.5 46 15.5" fill="none" stroke="${trim}" stroke-width="3.2"/>
      <path d="M23 2 Q25.5 8 28 8 Q30.5 8 33 2 L35 2.6 Q32 11 28 11 Q24 11 21 2.6 Z" fill="${trim}"/>
      <rect width="56" height="52" fill="url(#s${id})"/>
    </g>
    <path d="${BODY}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1.1" stroke-linejoin="round"/>
  </svg>`;
}
