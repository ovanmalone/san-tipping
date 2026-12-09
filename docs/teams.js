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
