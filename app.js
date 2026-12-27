// Schriftly – getippten Text in Handschrift verwandeln.
// Alles läuft im Browser. Seiten in Millimetern (A4), Schriften als Einzelstrich-Pfade (y nach unten, Grundlinie 0).
{
'use strict';
// In einer fremden Seite eingebettet läuft Schriftly nicht: Sie könnte sonst unsichtbar über andere Knöpfe gelegt werden
if (top !== self) { document.body.innerHTML = '<p style="padding:24px;font:18px system-ui"><a target="_blank" rel="noopener">Schriftly öffnen</a></p>'; document.querySelector('a').href = location.origin + location.pathname; throw new Error('eingebettet'); }
const $ = id => document.getElementById(id);
// Seitenformat wie in GoodNotes: A4 oder US Letter (in mm). PW/PH ändern sich mit der Wahl im Reiter Papier.
// gn: Größe der GoodNotes-Beispielseiten der Nutzerin (455,04 × 588,45 pt). Dort enden die Linien unten mit demselben
// Abstand wie oben (sym), bei A4/Letter (mit einer echten Letter-Seite abgeglichen) erst 13,2 pt vor der Unterkante.
const FORMATS = {
  a4: { label: 'A4', note: '21 × 29,7 cm', w: 210, h: 297 },
  letter: { label: 'US Letter', note: '21,6 × 27,9 cm', w: 215.9, h: 279.4 },
  gn: { label: 'GoodNotes klein', note: '16,1 × 20,8 cm', w: 455.04 * 25.4 / 72, h: 588.45 * 25.4 / 72, sym: true },
};
let PW = 210, PH = 297, FMT = FORMATS.a4;
// quer = Querformat: Breite und Höhe getauscht
function useFormat(f, quer) { const F = FMT = FORMATS[f] || FORMATS.a4; PW = quer ? F.h : F.w; PH = quer ? F.w : F.h; }
// Unterkante des linierten Bereichs in pt (die letzte Linie muss ganz darüber liegen)
const ruledEnd = (r, H) => FMT.sym ? H - (r.first + 0.5 - r.step) : H - 13.2;
const PT = 72 / 25.4, PTMM = 25.4 / 72;
const te = new TextEncoder();

const FONTS = [
  { id: 'r_a', name: 'Lena', desc: 'ordentlich', real: true },
  { id: 'r_c', name: 'Paul', desc: 'Druckschrift', real: true },
  { id: 'r_g', name: 'Emma', desc: 'gerade', real: true },
  { id: 'r_i', name: 'Marie', desc: 'schmal', real: true },
  { id: 'r_b', name: 'Mia', desc: 'rund', real: true },
  { id: 'r_k', name: 'Ida', desc: 'klein und fein', real: true },
  { id: 'r_d', name: 'Sophie', desc: 'schwungvoll', real: true },
  { id: 'r_h', name: 'Luca', desc: 'schräg', real: true },
  { id: 'r_e', name: 'Ben', desc: 'schnell notiert', real: true },
  { id: 'r_j', name: 'Noah', desc: 'breit', real: true },
  { id: 'r_l', name: 'Jakob', desc: 'luftig', real: true },
  { id: 'r_f', name: 'Tim', desc: 'unordentlich', real: true },
  { id: 'e_allure', name: 'Clara', desc: 'elegante Schreibschrift', join: true, scale: 0.75 },
  { id: 'schreib', name: 'Anna', desc: 'Schreibschrift', join: true, scale: 0.85 },
];
const INKS = ['#1f3a9e', '#14161f', '#0b63d6', '#6b2a8c', '#c0262d', '#ffffff'];
const INK_NAMES = ['Königsblau', 'Schwarz', 'Blau', 'Lila', 'Rot', 'Weiß'];

// GoodNotes-Papier (A4): Maße in Punkten ab der linken oberen Ecke, Linien als 0,5-pt-Balken.
// Werte nach goodnotes-codec (MIT) bzw. Schriftbot (MIT), mit einer echten GoodNotes-Vorlage abgeglichen.
const PAPERS = {
  schmal: { label: 'Liniert schmal', ruled: { first: 50, step: 17.5 } },
  breit: { label: 'Liniert breit', ruled: { first: 49.5, step: 25 } },
  kariert: { label: 'Kariert', grid: 16 },
  punkte: { label: 'Gepunktet', dots: 16 },
  blanko: { label: 'Blanko' },
  // Notizblock: liniert mit roter Randlinie links; Cornell: Kopfzeile, Stichwort-Spalte links, Zusammenfassung unten.
  // Lage der Zusatzlinien nach einem Screenshot der GoodNotes-Vorlagen geschätzt (Punkte ab oben links; bottom ab Unterkante).
  block: { label: 'Notizblock', ruled: { first: 50, step: 17.5 }, margin: 62 },
  cornell: { label: 'Cornell', ruled: { first: 50, step: 17.5 }, cornell: { top: 81, left: 118, bottom: 88 } },
};
const MARGIN_RED = '#e0565b';
const PAPER_COLORS = {
  weiss: { label: 'Weiß', paper: '#ffffff', line: '#d1d1d4' }, // Linienfarbe aus echten GoodNotes-Seiten (0,82 0,82 0,83)
  gelb: { label: 'Gelb', paper: '#f8f7e9', line: '#d0d2d3' },
  dunkel: { label: 'Dunkel', paper: '#333333', line: '#58595b', dark: true },
};

const SAMPLE_ALT = `# Die Französische Revolution

Im Jahr 1789 begann in Frankreich eine Revolution, die ganz Europa verändern sollte. Der Staat war hoch verschuldet, und die Bauern litten unter Abgaben und schlechten Ernten.

Am 14. Juli stürmten die Pariser die Bastille. Wenig später erklärte die Nationalversammlung die Menschen- und Bürgerrechte: Freiheit, Gleichheit und Brüderlichkeit.`;
const SAMPLE = `# Die Französische Revolution

## Ursachen
- Der Staat ist _hoch verschuldet_.
- Nach schlechten Ernten wird das Brot teuer.
- Fast nur der _dritte Stand_ zahlt Steuern.

## Verlauf
1. 5. Mai 1789: Die Generalstände treten zusammen.
2. 14. Juli 1789: _Sturm auf die Bastille_
3. 26. August 1789: Erklärung der Menschen- und Bürgerrechte
4. 21. Januar 1793: Ludwig XVI. wird hingerichtet.
5. 9. November 1799: Napoleon übernimmt die Macht.

## Folgen
Die Ständegesellschaft endet. Die Revolution wird zum Vorbild für viele spätere Verfassungen in Europa.

> Merke: _Freiheit, Gleichheit, Brüderlichkeit_ waren die wichtigsten Ziele der Revolution.`;
const DEF = { mode: 'text', format: 'a4', quer: false, font: 'r_a', paper: 'schmal', pcolor: 'weiss', gap: 8, size: 42, mess: 30, nat: 40, space: 100, pen: 0.45, ink: INKS[0], seed: 7, text: SAMPLE, annot: true, withPaper: true };

// ---------- Speicher (darf fehlen) ----------
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
};
const S = Object.assign({}, DEF, store.get('schriftlytest.v2') || {});
if ('marker' in S) { // Textmarker und Farben gab es am 24.12.2026 nur kurz: Zeichen wieder aus dem Text nehmen
  if (S.text.replace(/==/g, '_') === SAMPLE) S.text = SAMPLE;
  S.text = S.text.replace(/(^|[^\p{L}\d=])==(?=[^\s=])(.*?[^\s=])==(?![\p{L}\d=])/gu, '$1$2');
  delete S.marker; delete S.kopf; delete S.markerInfo;
}
// Nur sichern, wenn sich hier wirklich etwas geändert hat: Sonst überschreibt ein alter Tab (schon beim Ändern der Fenstergröße) den neueren Text aus einem anderen
const lager = () => { try { return localStorage.getItem('schriftlytest.v2'); } catch { return null; } };
let sStand = null, sRoh = lager(); // so wurde S hier zuletzt gesichert; so lag es zuletzt im Speicher
function sichern() {
  const j = JSON.stringify(S);
  if (j === sStand) return;
  try { localStorage.setItem('schriftlytest.v2', j); sStand = sRoh = j; } catch { }
}
// Hat ein anderer Tab inzwischen einen neueren Text gesichert, gilt der auch hier (mit „Zurück“ kommt der bisherige wieder)
function fremdHolen() {
  const roh = lager();
  if (!roh || roh === sRoh || JSON.stringify(S) !== sStand) return;
  sRoh = roh; const t = store.get('schriftlytest.v2')?.text;
  if (typeof t !== 'string' || t === S.text) return;
  textBefore(); S.text = t; $('txt').value = t; sStand = JSON.stringify(S); snapNow('text'); schedule();
}
addEventListener('storage', e => { if (e.key === 'schriftlytest.v2') fremdHolen(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fremdHolen(); });
if (S.text === SAMPLE_ALT) S.text = SAMPLE; // früherer Beispieltext, nie geändert
if (!PAPERS[S.paper]) S.paper = DEF.paper;
if (!PAPER_COLORS[S.pcolor]) S.pcolor = DEF.pcolor;
if (!FORMATS[S.format]) S.format = DEF.format;
useFormat(S.format, S.quer);
let own = validOwn(store.get('schriftlytest.schrift')) || {};
let F = null;

function validOwn(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const out = {};
  for (const [ch, g] of Object.entries(o)) {
    if ([...ch].length !== 1 || !Array.isArray(g) || typeof g[0] !== 'number' || g.length > 60) continue;
    const strokes = g.slice(1).filter(s => Array.isArray(s) && s.length >= 2 && s.length <= 4000 && s.every(Number.isFinite));
    out[ch] = duenner(ohneKleckse([g[0], ...strokes]));
  }
  return out;
}
// Der Stift liefert viel mehr Punkte als nötig (rund 3-mal so viele wie die fertigen Schriften): dichte Punkte auslassen
function duenner(g) {
  return [g[0], ...g.slice(1).map(s => {
    const out = [s[0], s[1]], n = s.length, weg = i => Math.hypot(s[i] - out[out.length - 2], s[i + 1] - out[out.length - 1]);
    for (let i = 2; i < n; i += 2) if (weg(i) >= (i === n - 2 ? 1.5 : 4)) out.push(s[i], s[i + 1]);
    if (out.length === 2) out.push(s[0] + 1, s[1]);
    return out;
  })];
}
// Winzige Punkte weit neben dem Buchstaben (Handballen, Finger) weglassen, sonst entsteht mitten im Wort eine Lücke
function ohneKleckse(g) {
  const box = s => { const x = s.filter((_, i) => i % 2 === 0), y = s.filter((_, i) => i % 2); return [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; };
  const b = g.slice(1).map(box), gross = b.filter(([l, r, o, u]) => r - l >= 14 || u - o >= 14);
  if (!gross.length || gross.length === b.length) return g;
  const L = Math.min(...gross.map(v => v[0])), R = Math.max(...gross.map(v => v[1]));
  const bleibt = b.map(([l, r, o, u]) => r - l >= 14 || u - o >= 14 || (l - R < 80 && L - r < 80));
  if (bleibt.every(Boolean)) return g;
  const st = g.slice(1).filter((_, i) => bleibt[i]), bb = st.map(box), x0 = Math.min(...bb.map(v => v[0])), x1 = Math.max(...bb.map(v => v[1]));
  return [Math.round(Math.max(x1 - x0, 20) + 22), ...st.map(s => s.map((v, i) => i % 2 ? v : v - x0 + 8))];
}

// ---------- Zufall ----------
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- Zeichen ----------
const NORM = [[/(\d)([½¼¾⅓⅔⅕⅖⅗⅘⅙⅛])/g, '$1 $2'], [/[½¼¾⅓⅔⅕⅖⅗⅘⅙⅛]/g, c => ({ '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅛': '1/8' })[c]],
  // x^(n-1), e^(-2x), a^(m+n): alles in der Klammer hochstellen
  [/([\p{L}\d)])\^\(([^()\s^]{1,9})\)/gu, (_, v, e) => v + hochAlles(e.replace(/−/g, '-'))],
  // Häufige chemische Formeln: CO2 → CO₂, C6H12O6 → C₆H₁₂O₆ (feste Liste, damit „A4“ oder „Q1“ bleiben, wie sie sind)
  [/(^|[^\p{L}\d.,])(\d{0,2})(CO2|H2O2?|[ON]2|O3|H2|Cl2|Br2|NO[23]|N2O|SO[234]|[NC]O3|PO4|NH[34]|CH4|H3O|C2H[246]|C3H8|C4H10|C6H6|C6H12O6|C12H22O11|C2H5OH|CH3OH|CH3COOH|HNO3|H2SO[34]|H2CO3|H3PO4|H2S|HCO3|NaHCO3|Na2CO3|Na2SO4|NaNO3|KNO3|AgNO3|KMnO4|CaCO3|BaSO4|CuSO4|(?:Ca|Mg|Ba|Cu|Zn)\(OH\)2|(?:Al|Fe)\(OH\)3|(?:Ca|Mg|Fe|Cu|Zn)Cl2|(?:Al|Fe)Cl3|Fe2O3|Fe3O4|Al2O3|SiO2|MnO2|TiO2)(?![\p{L}\d])/gmu, (_, a, n, f) => a + n + f.replace(/\d+/g, tief)],
  // x^2 → x², 10^-3 → 10⁻³
  [/([\p{L}\d)])\^([-−]?\d+|[nx](?![\p{L}\d]))/gu, (_, v, e) => v + hoch(e.replace('−', '-'))],
  [/[‐‑–—−]/g, '-'], [/…/g, '...'], [/\t/g, '    '], [/[\u00a0\u2002-\u200a\u202f]/g, ' '], [/[\r\u00ad\u200b-\u200d\u2060\u20e3\ufe0e\ufe0f\ufeff]/g, ''],
  // Emojis kann kein Stift schreiben: weglassen, ohne eine Lücke zu lassen
  [/([\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]) ?/gu, (a, c) => '✓✔☑★♥❤↔✗✘✖©®'.includes(c) ? a : '']];
// Hoch- und tiefgestellte Zeichen (m², 10⁻³, H₂O): die normalen Zeichen der Schrift, klein und versetzt
const HOCH = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁽⁾ⁿˣ', HOCH_ = '0123456789+-()nx', TIEF = '₀₁₂₃₄₅₆₇₈₉₊₋₍₎ₙₓ';
const hoch = t => [...t].map(c => HOCH[HOCH_.indexOf(c)] || c).join(''), tief = t => [...t].map(c => TIEF[HOCH_.indexOf(c)] || c).join('');
// Für andere Zeichen (m, k, / …) gibt es keine eigenen Hochzeichen: intern als Platzhalter ab U+E000, nur beim Zeichnen
const hochAlles = t => [...t].map(c => HOCH[HOCH_.indexOf(c)] || (c > ' ' && c < '\x7f' ? String.fromCharCode(0xe000 + c.charCodeAt(0)) : c)).join('');
// Zeichen aus Mathe, Physik und Chemie, die in keiner Handschrift vorkommen: [Breite, Strich, …], Grundlinie 0, x-Höhe 100
const MATHE = {
  '√': [96, [4, -62, 22, -74, 48, -4, 88, -168, 98, -170]], '≈': [96, [8, -66, 26, -80, 48, -68, 68, -58, 86, -72], [8, -34, 26, -48, 48, -36, 68, -26, 86, -40]],
  '≤': [92, [80, -112, 12, -74, 80, -38], [12, -14, 80, -12]], '≥': [92, [12, -112, 80, -74, 12, -38], [12, -14, 80, -12]], '≠': [92, [10, -72, 82, -74], [10, -40, 82, -42], [66, -106, 28, -8]],
  '∞': [150, [76, -56, 58, -82, 34, -90, 14, -74, 12, -50, 28, -30, 50, -34, 76, -58, 98, -84, 122, -88, 140, -70, 138, -44, 120, -30, 98, -36, 76, -58]],
  'π': [104, [6, -80, 20, -96, 50, -94, 98, -98], [38, -94, 32, -44, 20, -2], [70, -96, 66, -40, 74, -6, 92, -8]],
  'α': [100, [92, -96, 74, -44, 50, -8, 24, -6, 10, -34, 14, -74, 36, -98, 60, -84, 74, -44, 92, -4]], 'β': [92, [16, 44, 22, -60, 34, -132, 58, -150, 78, -132, 72, -102, 44, -86, 76, -76, 84, -42, 62, -8, 34, -6, 20, -22]],
  'γ': [88, [6, -84, 24, -98, 42, -60, 48, -6, 38, 38, 26, 40, 30, 8, 54, -44, 80, -98]], 'δ': [86, [74, -134, 44, -146, 26, -126, 48, -100, 72, -64, 68, -22, 42, -2, 16, -20, 14, -60, 34, -88, 56, -90]], 'ε': [76, [68, -88, 40, -100, 16, -82, 24, -58, 46, -54, 18, -44, 12, -18, 36, -2, 66, -14]],
  'λ': [88, [16, -146, 32, -142, 78, -4], [46, -90, 12, -2]], 'μ': [100, [22, -96, 18, -30, 8, 44], [18, -30, 32, -6, 56, -10, 74, -44, 78, -96, 74, -30, 80, -6, 94, -10]], 'ρ': [88, [12, 46, 18, -40, 36, -92, 62, -96, 78, -66, 66, -20, 38, -4, 18, -26]], 'σ': [96, [92, -96, 48, -98, 18, -76, 12, -34, 34, -4, 60, -10, 74, -44, 64, -82, 48, -96]],
  'τ': [80, [4, -78, 18, -94, 76, -96], [44, -94, 36, -30, 44, -4, 62, -8]], 'θ': [82, [42, -150, 18, -120, 12, -66, 24, -14, 44, -2, 66, -30, 72, -86, 62, -134, 42, -150], [14, -78, 70, -78]], 'φ': [106, [40, -96, 16, -74, 14, -32, 38, -4, 70, -10, 92, -44, 86, -86, 64, -98, 54, -72, 46, 44]], 'ω': [120, [22, -96, 8, -52, 18, -10, 40, -6, 58, -40, 60, -62, 62, -30, 82, -4, 104, -20, 112, -62, 98, -96]],
  'Δ': [152, [76, -142, 8, -4, 146, -6, 76, -142]], 'Σ': [112, [100, -138, 14, -148, 62, -76, 10, -4, 104, -6]], 'Ω': [134, [8, -4, 44, -4, 20, -52, 18, -100, 44, -142, 84, -144, 114, -104, 112, -54, 90, -6, 126, -4]],
  '→': [128, [8, -54, 118, -56], [90, -80, 118, -56, 92, -30]], '←': [128, [118, -54, 8, -56], [36, -80, 8, -56, 36, -30]], '↔': [140, [8, -54, 130, -56], [34, -78, 8, -54, 34, -30], [104, -80, 130, -56, 106, -32]], '↑': [70, [34, 0, 34, -140], [10, -112, 34, -140, 58, -112]], '↓': [70, [34, -140, 34, 0], [10, -28, 34, 0, 58, -28]],
  '⇒': [132, [8, -68, 104, -70], [8, -40, 104, -42], [84, -92, 122, -56, 86, -18]], '⇔': [150, [30, -68, 118, -70], [30, -40, 118, -42], [48, -92, 10, -56, 48, -18], [100, -92, 138, -56, 102, -18]],
  '∠': [112, [98, -112, 10, -4, 104, -4]], '⊥': [108, [54, -120, 54, -4], [8, -4, 100, -4]], '∥': [66, [18, -132, 18, 8], [46, -132, 46, 8]], '∈': [92, [84, -104, 40, -104, 14, -78, 14, -36, 40, -8, 84, -8], [14, -56, 76, -56]], '∫': [80, [70, -150, 52, -164, 40, -140, 38, -10, 26, 22, 8, 10]],
  '✓': [104, [8, -62, 34, -10, 98, -148]], '§': [84, [68, -138, 42, -154, 20, -134, 30, -110, 60, -90, 66, -64, 42, -48, 20, -68, 26, -90], [60, -90, 70, -40, 58, -4, 34, 6, 14, -10]], '‰': [176, [28, -140, 12, -118, 26, -96, 42, -116, 28, -140], [104, -148, 26, 2], [92, -52, 76, -28, 90, -4, 106, -26, 92, -52], [146, -52, 130, -28, 144, -4, 160, -26, 146, -52]],
  '∩': [104, [14, -6, 14, -60, 28, -96, 54, -104, 80, -92, 90, -58, 90, -6]], '∪': [104, [14, -104, 14, -50, 28, -14, 52, -4, 78, -16, 90, -52, 90, -104]], '⊂': [100, [90, -102, 44, -102, 16, -78, 14, -42, 40, -10, 90, -8]], '⊃': [100, [10, -102, 56, -102, 84, -78, 86, -42, 60, -10, 10, -8]],
  '⊆': [100, [90, -116, 44, -116, 16, -96, 14, -62, 40, -36, 90, -34], [14, -8, 90, -10]], '∉': [92, [84, -104, 40, -104, 14, -78, 14, -36, 40, -8, 84, -8], [14, -56, 76, -56], [78, -128, 22, 16]], '∅': [106, [52, -116, 22, -96, 12, -58, 26, -18, 54, -6, 82, -24, 92, -62, 80, -102, 52, -116], [92, -134, 14, 12]],
  '∀': [112, [8, -138, 54, -4, 102, -138], [26, -84, 84, -84]], '∃': [88, [14, -138, 76, -138, 76, -4, 12, -4], [20, -72, 76, -72]], '¬': [100, [10, -72, 86, -72, 86, -40]], '∧': [96, [10, -6, 48, -104, 86, -6]], '∨': [96, [10, -104, 48, -6, 86, -104]], '⇌': [132, [8, -70, 120, -70, 94, -92], [120, -42, 8, -42, 34, -20]],
  '∝': [112, [98, -92, 74, -62, 50, -34, 26, -36, 14, -58, 28, -82, 50, -82, 74, -54, 98, -26]], '≡': [96, [10, -88, 84, -90], [10, -60, 84, -62], [10, -32, 84, -34]], '≙': [96, [10, -64, 84, -66], [10, -34, 84, -36], [26, -92, 46, -122, 66, -92]], '∓': [96, [10, -112, 84, -112], [10, -56, 84, -56], [47, -94, 47, -14]],
  '∂': [86, [22, -124, 48, -146, 72, -120, 74, -60, 52, -12, 26, -6, 12, -36, 28, -70, 56, -76, 74, -56]], '∇': [130, [10, -136, 62, -6, 118, -138, 10, -136]],
  'ζ': [76, [16, -148, 62, -146, 28, -108, 14, -58, 26, -18, 58, -8, 62, 14, 44, 34]], 'η': [92, [8, -88, 20, -98, 24, -60, 22, -4], [24, -66, 46, -96, 66, -92, 70, -60, 66, 30]], 'ι': [48, [20, -96, 16, -30, 26, -4, 40, -12]], 'κ': [86, [18, -98, 14, -2], [72, -98, 18, -48, 74, -4]], 'ν': [84, [10, -98, 38, -4, 62, -44, 74, -98]],
  'ξ': [76, [16, -148, 62, -146, 26, -116, 52, -92, 22, -70, 14, -34, 40, -12, 62, 0, 44, 32]], 'υ': [88, [8, -90, 20, -98, 20, -34, 40, -4, 66, -26, 76, -70, 70, -98]], 'χ': [96, [10, -96, 26, -92, 64, 30, 84, 40], [82, -98, 12, 42]], 'ψ': [112, [8, -92, 20, -98, 20, -40, 48, -6, 82, -28, 98, -98], [58, -130, 48, 46]],
  'Γ': [96, [16, -4, 16, -140, 88, -142]], 'Θ': [132, [64, -144, 26, -118, 12, -72, 28, -22, 64, -4, 102, -26, 118, -72, 102, -120, 64, -144], [36, -74, 94, -74]], 'Λ': [126, [8, -4, 62, -142, 118, -4]], 'Ξ': [110, [12, -138, 98, -138], [24, -74, 86, -74], [10, -6, 100, -6]], 'Π': [128, [8, -138, 118, -140], [28, -138, 26, -4], [98, -140, 96, -4]],
  'Φ': [126, [62, -146, 62, 0], [62, -118, 26, -106, 14, -74, 30, -40, 62, -30, 96, -42, 110, -74, 96, -108, 62, -118]], 'Ψ': [130, [10, -136, 18, -80, 62, -50, 108, -82, 118, -138], [64, -146, 62, -2]],
  'ℝ': [116, [18, -4, 18, -140, 70, -142, 96, -118, 90, -84, 60, -72, 18, -70], [32, -140, 32, -4], [56, -72, 104, -4]], 'ℕ': [124, [18, -4, 18, -140, 104, -4, 104, -140], [32, -118, 32, -4]], 'ℤ': [120, [14, -138, 104, -138, 26, -6, 108, -6], [88, -138, 10, -6, 26, -6]], 'ℚ': [134, [64, -142, 24, -116, 14, -70, 32, -22, 66, -6, 102, -28, 114, -74, 98, -122, 64, -142], [30, -112, 30, -32], [80, -34, 122, 14]], 'ℂ': [116, [104, -122, 72, -142, 32, -122, 14, -74, 32, -24, 72, -4, 106, -26], [34, -118, 34, -28]],
  '•': [70, [24, -52, 32, -62, 44, -58, 46, -46, 34, -40, 26, -50, 36, -56, 40, -48]], '☐': [122, [16, -100, 14, -8, 100, -6, 102, -102, 16, -100]], '☑': [122, [16, -100, 14, -8, 100, -6, 102, -102, 16, -100], [32, -56, 54, -26, 112, -130]], '✗': [98, [12, -104, 84, -6], [84, -106, 10, -4]],
  '★': [130, [62, -134, 98, -14, 6, -90, 120, -90, 26, -14, 62, -134]], '♥': [124, [60, -6, 16, -58, 14, -96, 38, -112, 60, -84, 84, -112, 108, -94, 102, -56, 60, -6]],
};
const klein = (g, dy) => [g[0] * 0.6 + 8, ...g.slice(1).map(s => s.map((v, i) => i % 2 ? v * 0.6 + dy : v * 0.6 + 3))];
const normText = t => NORM.reduce((s, [re, r]) => s.replace(re, r), t);
const SUB = { '×': '·', 'µ': 'μ', '∆': 'Δ', '∑': 'Σ', '⟶': '→', '⟹': '⇒', '✔': '✓', '✘': '✗', '✖': '✗', '✕': '✗', '☆': '★', '❤': '♥', '∏': 'Π', '▪': '•', '●': '•', '◦': '•', '‣': '•', '□': '☐', '‹': "'", '›': "'", '„': '"', '“': '"', '”': '"', '″': '"', '«': '"', '»': '"', '‚': "'", '‘': "'", '’': "'", '´': "'", '`': "'", 'ß': null };

function topOf(g) { let m = 0; for (const s of g.slice(1)) for (let i = 1; i < s.length; i += 2) m = Math.min(m, s[i]); return m; }
function composeOwn(ch) {
  const map = { 'ä': 'a', 'ö': 'o', 'ü': 'u', 'Ä': 'A', 'Ö': 'O', 'Ü': 'U' };
  const b = own[map[ch]];
  if (!b) return null;
  const xs = b.slice(1).flatMap(s => s.filter((_, i) => i % 2 === 0));
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2, y = Math.min(-125, topOf(b) - 25);
  return [b[0], ...b.slice(1), [mid - 14, y, mid - 13, y], [mid + 12, y, mid + 13, y]];
}
// Buchstaben mit Akzent (é, ç, ş, ł …): aus dem Grundbuchstaben der gewählten Handschrift und einem Zeichen darüber, darunter oder hindurch.
// Striche oben: x ab der Mitte des Buchstabens, y ab seiner Oberkante. Unten: y ab der Grundlinie.
const OBEN = { '\u0301': [[-4, -18, 20, -50]], '\u0300': [[4, -18, -20, -50]], '\u0302': [[-22, -18, 0, -44, 22, -18]], '\u030c': [[-22, -44, 0, -18, 22, -44]], '\u0303': [[-28, -22, -14, -36, 2, -28, 16, -20, 30, -36]], '\u0308': [[-15, -26, -14, -26], [15, -26, 16, -26]],
  '\u030a': [[0, -14, -14, -26, -4, -42, 12, -36, 12, -20, 0, -14]], '\u0304': [[-26, -26, 26, -28]], '\u0306': [[-22, -42, -10, -22, 10, -22, 22, -42]], '\u0307': [[0, -26, 1, -26]], '\u030b': [[-16, -14, -4, -48], [10, -14, 24, -48]] };
const UNTEN = { '\u0327': [[2, 2, -4, 16, 12, 24, 8, 40, -12, 40]], '\u0328': [[18, 0, 4, 18, 10, 34, 26, 30]], '\u0326': [[2, 14, 4, 24, -6, 42]] };
const QUER = { 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ø': 'o', 'Ø': 'O' }, PAAR = { 'æ': 'ae', 'Æ': 'AE', 'œ': 'oe', 'Œ': 'OE', 'ﬁ': 'fi', 'ﬂ': 'fl' };
const maße = g => { const x = [], y = []; for (const s of g.slice(1)) s.forEach((v, i) => (i % 2 ? y : x).push(v)); return { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) }; };
// i und j ohne Punkt
const ohnePunkt = g => { const st = g.slice(1).filter(s => s.some((v, i) => i % 2 && v > -104)); return st.length ? [g[0], ...st] : g; };
function akzente(ch, font) {
  if (ch < '\u00c0' || ch > '\uffff') return null;
  if (PAAR[ch]) { const [a, b] = [...PAAR[ch]].map(c => variants(c, font)); return a && b && a.map((g, i) => { const h = b[i % b.length], dx = g[0] - 20; return [dx + h[0], ...g.slice(1), ...h.slice(1).map(s => s.map((v, j) => j % 2 ? v : v + dx))]; }); }
  if (ch === 'ı') return variants('i', font)?.map(ohnePunkt);
  if (QUER[ch]) return variants(QUER[ch], font)?.map(g => { const b = maße(g), m = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; return [g[0], ...g.slice(1), /[đĐ]/.test(ch) ? (ch === 'đ' ? [m - 4, b.y0 + 26, b.x1 + 16, b.y0 + 24] : [b.x0 - 14, y, m + 4, y - 2]) : /[øØ]/.test(ch) ? [b.x1 + 4, b.y0 - 8, b.x0 - 4, b.y1 + 8] : [m - 24, y + 12, m + 24, y - 16]]; });
  const [c, ...z] = ch.normalize('NFD');
  if (!z.length || !/[a-zA-Z]/.test(c) || !z.every(x => OBEN[x] || UNTEN[x])) return null;
  return variants(c, font)?.map(g => {
    if (/[ij]/.test(c) && z.some(x => OBEN[x])) g = ohnePunkt(g);
    const b = maße(g), m = (b.x0 + b.x1) / 2; let y = Math.min(b.y0, -84); const st = [];
    for (const x of z) if (OBEN[x]) { for (const s of OBEN[x]) st.push(s.map((v, i) => i % 2 ? v + y : v + m)); y -= 34; } else for (const s of UNTEN[x]) st.push(s.map((v, i) => i % 2 ? v : v + m));
    return [g[0], ...g.slice(1), ...st];
  });
}
// Alle Varianten eines Zeichens (echte Handschriften haben zwei je Zeichen)
// Einmal nach dem Laden: falsche Abstände bei ± · ÷ geradeziehen und in den echten Handschriften winzige
// Großbuchstaben auf normale Höhe bringen, sonst liest sich „Wendepunkte“ wie „wendepunkte“.
function schriftenAnpassen() {
  const teil = (g, y) => g.slice(1).flatMap(s => s.filter((_, i) => i % 2 === y));
  for (const [id, t] of Object.entries(F)) {
    for (const c of '±·÷') for (const g of t[c] || []) {
      const xs = teil(g, 0), a = Math.min(...xs) - 14, b = Math.max(...xs) - a + 14;
      for (let i = 1; i < g.length; i++) g[i] = g[i].map((v, k) => k % 2 ? v : v - a);
      g[0] = b;
    }
    if (id === 'e_elfin') t[';']?.forEach((g, i) => { t[';'][i] = g.filter((s, k) => !k || s[0] < 200); }); // verirrter Punkt weit rechts
    if (!id.startsWith('r_')) continue;
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') (t[c] || []).forEach((g, i) => {
      const h = -Math.min(...teil(g, 1)), f = 150 / h;
      if (!(h > 40) || h >= ('CKMNOPSUVWXYZ'.includes(c) ? 150 : 135)) return;
      for (const [z, k] of [[c, i], [{ A: 'Ä', O: 'Ö', U: 'Ü' }[c], i]]) if (t[z]?.[k]) t[z][k] = [t[z][k][0] * f, ...t[z][k].slice(1).map(s => s.map(v => Math.round(v * f)))];
    });
    // umgekehrt: kleine Buchstaben, die so hoch wie große sind und genauso aussehen („Wird“ statt „wird“)
    for (const c of 'cmnopsuvwxyz') (t[c] || []).forEach((g, i) => {
      const h = -Math.min(...teil(g, 1)), f = 112 / h;
      if (h > 128) for (const z of [c, { o: 'ö', u: 'ü' }[c]]) if (t[z]?.[i]) t[z][i] = [t[z][i][0] * f, ...t[z][i].slice(1).map(s => s.map(v => Math.round(v * f)))];
    });
  }
}
function variants(ch, font) {
  const h = HOCH.indexOf(ch), n = h < 0 ? TIEF.indexOf(ch) : h;
  if (n >= 0) return variants(HOCH_[n], font)?.map(g => klein(g, h < 0 ? 34 : -78)) || null;
  if (ch > '\ue020' && ch < '\ue07f') return variants(String.fromCharCode(ch.charCodeAt(0) - 0xe000), font)?.map(g => klein(g, -78)) || null;
  if (font === 'own') {
    const g = own[ch] || composeOwn(ch);
    if (g) return [g];
    font = 'r_a'; // fehlende Zeichen: aus einer echten, ordentlichen Handschrift (Lena)
  }
  const t = F[font] || F.felix;
  return t[ch] || t[SUB[ch]] || akzente(ch, font) || F.felix[ch] || F.felix[SUB[ch]] || (MATHE[ch] || MATHE[SUB[ch]]) && [MATHE[ch] || MATHE[SUB[ch]]] || F.felix[ch.toLowerCase()] || null;
}
function glyph(ch, font, r = 0) {
  const v = variants(ch, font);
  return v ? v[Math.floor(r * v.length) % v.length] : null;
}

// ---------- Papier ----------
function paperShapes(o) {
  const k = PAPERS[o.paper], c = PAPER_COLORS[o.pcolor];
  const W = PW * PT, H = PH * PT, L = 0.5, rects = [], dots = [];
  if (k.ruled) for (let top = k.ruled.first, end = ruledEnd(k.ruled, H); top + L <= end + 1e-6; top += k.ruled.step) rects.push([0, top, W, L]);
  if (k.grid) {
    for (let j = 1; k.grid * j - L < H; j++) rects.push([0, k.grid * j - L, W, L]);
    for (let i = 1; k.grid * i - L < W; i++) rects.push([k.grid * i - L, 0, L, H]);
  }
  if (k.dots) for (let j = 1; k.dots * j < H; j++) for (let i = 1; k.dots * i < W; i++) dots.push([k.dots * i, k.dots * j, 0.5]);
  const mm = a => a.map(v => v * PTMM), extra = [];
  if (k.margin) extra.push({ color: MARGIN_RED, rects: [[k.margin, 0, 1, H]] });
  if (k.cornell) {
    const { top, left, bottom } = k.cornell, by = H - bottom, col = c.dark ? '#8a8c8e' : '#9a9c9e';
    extra.push({ color: col, rects: [[0, top, W, 1], [left, top, 1, by - top], [0, by, W, 1]] });
  }
  return { fill: c.paper, color: c.line, rects: rects.map(mm), dots: dots.map(mm), extra: extra.map(e => ({ color: e.color, rects: e.rects.map(mm) })) };
}
// Grundlinien: Mitte der Linie bzw. Punktreihe. last = tiefste Grundlinie, die auf der Seite noch benutzt wird:
// bei liniertem Papier genau die letzte Linie der GoodNotes-Vorlage, sonst so, dass Unterlängen noch aufs Blatt passen.
function lineSpec(o) {
  const k = PAPERS[o.paper], H = PH * PT;
  if (k.ruled) {
    const { first, step } = k.ruled;
    let a = 0, n = Math.floor((ruledEnd(k.ruled, H) - 0.5 - first) / step + 1e-6);
    // Cornell: nur im Notizbereich rechts, zwischen Kopfzeile und Zusammenfassung schreiben
    if (k.cornell) { a = Math.ceil((k.cornell.top + 4 - first) / step); n = Math.floor((H - k.cornell.bottom - 2 - first) / step); }
    const left = k.cornell ? (k.cornell.left * PTMM + 4) : k.margin ? (k.margin * PTMM + 4) : 15;
    return { first: (first + a * step + 0.25) * PTMM, step: step * PTMM, last: (first + n * step + 0.25) * PTMM, left };
  }
  if (k.grid) return { first: (k.grid * 3 - 0.25) * PTMM, step: k.grid * PTMM, last: PH - 5 };
  if (k.dots) return { first: k.dots * 3 * PTMM, step: k.dots * PTMM, last: PH - 5 };
  return { first: 20, step: o.gap, last: PH - 10 };
}

// ---------- Layout ----------
// _wichtig_ oder **wichtig** → Merker für „unterstreichen an/aus“. Lückenlinien (____) und Namen_mit_Strich bleiben, wie sie sind.
const auszeichnen = t => t.replace(/\*\*(\S|\S.*?\S)\*\*/g, '\x01$1\x02').replace(/__([^\s_]|[^\s_].*?[^\s_])__/g, '\x01$1\x02').replace(/(^|[^\p{L}\d_])_([^\s_]|[^\s_][^_]*[^\s_])_(?![\p{L}\d_])/gu, '$1\x01$2\x02');
// Ergebnis: Seiten, jede eine Liste von Buchstaben, jeder Buchstabe eine Liste von Strichen [[x,y],…] in mm.
function layout(o) {
  const rnd = mulberry(o.seed * 9973 + 1);
  const N = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.732;
  const m0 = o.mess / 100, font = FONTS.find(f => f.id === o.font), join = font?.join, real = font?.real || o.font === 'own';
  // „Natürlich“: Zeilen steigen leicht nach rechts, der linke Rand wandert ein wenig, und gegen Ende
  // wird die Schrift etwas unruhiger – wie bei jemandem, der länger schreibt.
  const nat = (o.nat ?? 0) / 100, total = Math.max(1, normText(o.text).length);
  let m = m0, done = 0, pageLine = 0;
  // o.area: eigener Bereich (Feld auf einem Arbeitsblatt) mit { left, right, first, step, xh } in mm, ohne Seitenumbruch
  const A = o.area;
  const spec = A || lineSpec(o), { first, step } = spec;
  const xh = A ? A.xh : step * o.size / 100 * (font?.scale || 1), k = xh / 100;
  const left = A ? A.left : spec.left || 15, right = A ? A.right : PW - 12, bottom = A ? Infinity : spec.last + 0.01;
  const spaceW = 0.85 * xh * o.space / 100;
  const pages = [[]];
  let line = 0, base = 0, slope = 0, wave = 0, x = left, used = false;
  let links = left, rechts = right; // Spalte, in der gerade geschrieben wird (Aufzählung, Kasten, Tabellenfeld)
  let strich = false, zelle = false, box = null; // unterstreichen; in einem Tabellenfeld; in einem Kasten
  let fresh = false; // gerade eine neue Seite begonnen: Leerzeilen oben auf der Seite weglassen

  const startLine = () => {
    base = first + line * step;
    if (base > bottom && !zelle) { kastenZu(line - 1); pages.push([]); line = 0; base = first; fresh = true; if (box) box.y0 = base - 0.86 * step; }
    slope = N() * 0.005 * m - nat * 0.0035 * (0.5 + rnd());
    wave = rnd() * 6.3;
    base += N() * 0.12 * m;
    pageLine = line;
    x = links + (zelle ? Math.abs(N()) * 0.25 * m : Math.abs(N()) * 0.6 * m + nat * Math.min(2.5, pageLine * 0.05) * (0.7 + 0.6 * rnd()));
    used = false;
  };
  // Von Hand gezogene Linie (Kasten, Tabelle)
  const linie = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(3, Math.round(len / 7)), ph = rnd() * 6.3, a = 0.14 * (0.4 + m), nx = (y0 - y1) / (len || 1), ny = (x1 - x0) / (len || 1), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * 4.5 + ph) * a; pts.push([x0 + (x1 - x0) * t + nx * w, y0 + (y1 - y0) * t + ny * w]); }
    return pts;
  };
  const kastenZu = zeile => {
    if (!box || box.y0 == null || box.x1 <= left) return;
    const { y0 } = box, a = left - 0.4, b = Math.min(right + 3, box.x1 + 0.45 * step), y1 = first + zeile * step + 0.44 * step, j = () => N() * 0.25 * (0.4 + m);
    pages[pages.length - 1].push([linie(a + j(), y0, b + j(), y0 + j()), linie(b, y0 - 0.3, b + j(), y1 + 0.3), linie(b + 0.4, y1, a - 0.3, y1 + j()), linie(a, y1 + 0.3, a + j(), y0 - 0.2)]);
    box.y0 = null; box.x1 = 0;
  };
  // Überschrift (# …): etwas größer und von Hand unterstrichen
  let hs = 1, ul = null, wurzel = null;
  // Strich über der Zahl unter einer Wurzel
  const flushW = () => { if (wurzel && wurzel.x1) pages[pages.length - 1].push([[[wurzel.x0, wurzel.y], [(wurzel.x0 + wurzel.x1) / 2, wurzel.y - 0.02 * xh], [wurzel.x1, wurzel.y]]]); wurzel = null; };
  const flushUL = () => {
    if (!ul || !ul.end || ul.end - ul.x0 < 1) { ul = null; return; }
    const x = ul.end, y = ul.base + 0.32 * xh, pts = [], n = Math.max(4, Math.round((x - ul.x0) / 3));
    const tilt = N() * 0.004, ph = rnd() * 6.3;
    for (let i = 0; i <= n; i++) { const t = i / n, px = ul.x0 - 0.6 + t * (x - ul.x0 + 0.4); pts.push([px, y + tilt * (px - ul.x0) + Math.sin(t * 5 + ph) * 0.12 * (0.3 + m)]); }
    pages[pages.length - 1].push([pts]);
    ul = null;
  };
  const newLine = () => { flushUL(); line++; startLine(); };
  const newPage = () => { flushUL(); if (pages[pages.length - 1].length) { pages.push([]); line = 0; base = first; startLine(); line = 0; fresh = true; } };
  startLine();

  // Breite: die breiteste Variante, damit ein Wort sicher in die Zeile passt
  const adv = ch => Math.max(...(variants(ch, o.font) || [[60]]).map(g => g[0])) * k * hs * 1.04;
  // Echte Handschriften bringen ihre Unregelmäßigkeit schon mit: dort weniger künstlich verwackeln
  const J = real ? 0.55 : 1;
  const place = (ch, wordDy, wordSlant, wordSize) => {
    const g = glyph(ch, o.font, rnd());
    if (!g) { x += 60 * k; return; }
    if (strich && !ul) ul = { x0: x, base: base + slope * (x - left) };
    const sc = k * hs * wordSize * (1 + N() * 0.03 * m * J);
    const rot = N() * (join ? 0.012 : 0.03) * m * J;
    const shear = wordSlant + N() * (join ? 0.01 : 0.035) * m * J;
    const dy = wordDy + N() * (join ? 0.02 : 0.06) * m * xh * J;
    const ph = [rnd() * 6.3, rnd() * 6.3], amp = 2 * m * J;
    const c = Math.cos(rot), sn = Math.sin(rot);
    const y0 = base + slope * (x - left) + Math.sin(x / 38 + wave) * 0.22 * m + dy;
    if (o.nurOrt) pages.ort = { x: x + g[0] * sc, y: y0 };
    const strokes = o.nurOrt ? [] : g.slice(1).map(s => {
      const pts = [];
      for (let i = 0; i < s.length; i += 2) {
        let px = s[i], py = s[i + 1];
        px += amp * Math.sin(py * 0.045 + ph[0]);
        py += amp * Math.sin(px * 0.04 + ph[1]);
        px -= py * shear;
        pts.push([x + (px * c - py * sn) * sc, y0 + (px * sn + py * c) * sc]);
      }
      if (pts.length === 1) pts.push([pts[0][0] + 0.12, pts[0][1]]);
      // Punkte (Satzende, i, ä) so kräftig wie mit einem echten Stift getippt
      if (pts.length <= 3 && Math.hypot(pts.at(-1)[0] - pts[0][0], pts.at(-1)[1] - pts[0][1]) < 0.07 * xh) { const [a, b] = pts[0], d = 0.035 * xh; return [[a - d, b - d], [a + d, b + d * 0.6]]; }
      return pts;
    });
    pages[pages.length - 1].push(strokes);
    used = true;
    x += g[0] * sc + (join ? 0 : N() * 0.035 * m * xh);
    if (ul) ul.end = x;
    if (box) box.x1 = Math.max(box.x1, x);
    if (ch === '√') wurzel = { x0: x - 0.02 * xh, y: y0 - 1.7 * sc * 100, x1: 0 };
    else if (wurzel) { if (/[\p{L}\d.,²³]/u.test(ch)) wurzel.x1 = x; else flushW(); }
  };

  const zeichen = wort => [...wort].filter(c => c > '\x02'); // ohne die Merker für „unterstreichen“ an (1) und aus (2)
  const woerter = text => {
    for (const word of text.split(/ +/)) {
      if (!word) { x += spaceW; continue; }
      const zs = [...word], nur = zeichen(word), luft = i => /[.,:]/.test(zs[i]) && /\d/.test(zs[i - 1] || '') && /\d/.test(zs[i + 1] || '') ? 0.1 * xh * hs : 0;
      const w = nur.reduce((a, ch) => a + adv(ch), 0) + zs.reduce((a, _, i) => a + 2 * luft(i), 0);
      if (used && x + w > rechts) newLine();
      done += word.length + 1;
      m = m0 + nat * (0.12 + 0.35 * Math.min(1, done / total)) * Math.max(0.3, m0);
      const wordDy = N() * 0.07 * m * xh, wordSlant = N() * 0.025 * m, wordSize = 1 + N() * 0.025 * m;
      for (let i = 0; i < zs.length; i++) {
        const ch = zs[i];
        if (ch === '\x01') { strich = true; continue; }
        if (ch === '\x02') { flushUL(); strich = false; continue; }
        if (w > rechts - links && x + adv(ch) > rechts && used && !A?.ganz) newLine();
        x += luft(i);
        place(ch, wordDy, wordSlant, wordSize);
        x += luft(i);
      }
      flushW();
      x += spaceW * (1 + N() * 0.22 * m);
    }
  };
  // Tabelle (| a | b |, zweite Zeile |---|---|): Kopfzeile mit Strich darunter, Striche zwischen den Spalten, lange Felder brechen um
  const tabelle = rows => {
    const weiter = new Set(); // Zeilen, die eine zu lange Zeile fortsetzen
    const n = Math.max(...rows.map(r => r.length)), pad = 0.36 * step, breite = t => t.split(/ +/).reduce((a, wt, i) => a + (i ? spaceW * 1.1 : 0) + zeichen(wt).reduce((b, ch) => b + adv(ch), 0), 0);
    const spalte = f => Array.from({ length: n }, (_, c) => Math.max(...rows.map(r => f(r[c] || '')), 2 * xh));
    let voll = spalte(breite), min = spalte(t => Math.max(...t.split(/ +/).map(breite))); const platz = right - left - 2 * pad * n, summe = a => a.reduce((p, q) => p + q, 0);
    if (summe(min) > platz) { hs = Math.max(0.55, platz / summe(min) * 0.98); voll = spalte(breite); min = spalte(t => Math.max(...t.split(/ +/).map(breite))); }
    const zuviel = summe(voll) - platz, spiel = voll.map((v, c) => v - min[c]);
    const w = zuviel > 0 ? voll.map((v, c) => v - zuviel * spiel[c] / (summe(spiel) || 1)) : voll.map(v => v * Math.min(1.25, platz / summe(voll)));
    const X = [left]; for (const b of w) X.push(X.at(-1) + b + 2 * pad);
    const zeilen = (t, b) => { let z = 1, xx = 0; for (const wt of t.split(/ +/)) { const l = breite(wt); if (xx && xx + l > b) { z++; xx = 0; } xx += l + spaceW * 1.1; } return z; };
    // Ein Feld, das nicht auf eine Seite passt, geht auf der nächsten weiter (statt unten aus dem Blatt zu laufen)
    const hoechstens = Math.max(1, Math.floor((bottom - first) / step) - 1);
    const stuecke = (t, b) => {
      const aus = []; let teil = [], an = false;
      const zu = () => { const s = teil.join(' '); teil = []; const auf = an; for (const c of s) if (c === '\x01') an = true; else if (c === '\x02') an = false; aus.push((auf ? '\x01' : '') + s + (an ? '\x02' : '')); };
      let z = 1, xx = 0;
      for (const wt of t.split(/ +/)) { const l = breite(wt); if (xx && xx + l > b) { z++; xx = 0; } if (z > hoechstens) { zu(); z = 1; } xx += l + spaceW * 1.1; teil.push(wt); }
      zu(); return aus;
    };
    rows = rows.flatMap(r => {
      if (Math.max(...r.map((t, c) => zeilen(t, w[c] * 0.94 - 0.5))) <= hoechstens) return [r];
      const f = r.map((t, c) => stuecke(t, w[c] * 0.94 - 0.5)), neu = Array.from({ length: Math.max(...f.map(x => x.length)) }, (_, i) => f.map(x => x[i] || ''));
      neu.slice(1).forEach(x => weiter.add(x)); return neu;
    });
    const hoehe = rows.map(r => Math.max(1, ...r.map((t, c) => zeilen(t, w[c] - 0.5)))), mehrzeilig = hoehe.slice(1).some(z => z > 1);
    let von = line;
    const senkrecht = bis => { if (bis < von) return; const st = []; for (let c = 1; c < n; c++) st.push(linie(X[c] + N() * 0.2, first + von * step - 0.8 * step, X[c] + N() * 0.3, first + bis * step + 0.32 * step)); if (st.length) pages[pages.length - 1].push(st); };
    zelle = true;
    rows.forEach((r, i) => {
      if (line && first + (line + hoehe[i] - 1) * step > bottom) { senkrecht(line - 1); pages.push([]); line = von = 0; }
      const start = line; let ende = line;
      for (let c = 0; c < n; c++) { links = X[c] + pad; rechts = X[c + 1] - pad * 0.6; line = start; startLine(); woerter(r[c] || ''); flushUL(); strich = false; ende = Math.max(ende, line); }
      if (i < rows.length - 1 && !weiter.has(rows[i + 1]) && (!i || mehrzeilig)) { const y = first + ende * step + 0.16 * step; pages[pages.length - 1].push([linie(left - 0.5, y + N() * 0.15, X[n], y + N() * 0.15)]); }
      line = ende + 1;
    });
    senkrecht(line - 1);
    zelle = false; hs = 1; links = left; rechts = right; startLine();
  };

  const absaetze = normText(o.text).split('\n');
  let voll = false, luecke = false; // Steht direkt darüber Text? Braucht es nach Kasten oder Tabelle noch eine Leerzeile?
  const kastenEnde = () => { if (!box) return; kastenZu(line - 1); box = null; links = left; rechts = right; startLine(); luecke = true; };
  for (let nr = 0; nr < absaetze.length; nr++) {
    let para = absaetze[nr];
    const imKasten = !A && /^\s*>/.test(para);
    if (!imKasten) kastenEnde();
    if (!para.trim()) { voll = luecke = false; if (fresh && !used && line === 0) continue; if (used) newLine(); newLine(); continue; }
    if (/^\s*-{3,}\s*$/.test(para)) { fresh = voll = luecke = false; if (used) newLine(); newPage(); continue; }
    if (luecke) { luecke = false; if (line) newLine(); }
    fresh = false;
    if (A) { hs = /^\s*#/.test(para) ? 1.22 : 1; if (hs > 1) para = para.replace(/^\s*#+\s*/, ''); strich = hs > 1; woerter(para); newLine(); strich = false; continue; }
    if (/^\s*\|.*\|\s*$/.test(para) && /^\s*\|[\s:|-]*-[\s:|-]*\|\s*$/.test(absaetze[nr + 1] || '')) {
      const rows = []; for (; nr < absaetze.length && /^\s*\|.*\|\s*$/.test(absaetze[nr]); nr++) if (!/^[\s:|-]*$/.test(absaetze[nr])) rows.push(absaetze[nr].trim().slice(1, -1).split('|').map(z => auszeichnen(z.trim())));
      nr--; if (voll) newLine(); tabelle(rows); voll = false; luecke = true; continue;
    }
    if (imKasten) {
      para = para.replace(/^\s*>\s?/, '');
      if (!box) { if (voll) newLine(); if (first + (line + 1) * step > bottom && line) newPage(); box = { y0: first + line * step - 0.86 * step, x1: 0 }; links = left + 0.4 * step; rechts = right - 0.2 * step; startLine(); }
      if (!para.trim()) { newLine(); continue; }
    }
    const kopf = para.match(/^\s*(#+)\s*/), rand = links;
    if (kopf) { para = para.slice(kopf[0].length).replace(/[*_]{2}/g, ''); hs = [1.22, 1.1, 1][Math.min(3, kopf[1].length) - 1]; }
    para = auszeichnen(para);
    strich = !!kopf;
    // Aufzählung: Der Text steht in allen Zeilen unter dem Text, nicht unter dem Strich oder der Nummer
    const li = !kopf && para.match(/^(\s*)([-•*+]|\d{1,3}[.)]|[a-zA-Z]\)) +(?:\[([ xX]?)\] )?(?=\S)/);
    if (li) {
      x += Math.min(3, Math.ceil(li[1].length / 3)) * 0.85 * step;
      woerter(li[3] != null ? (li[3].trim() ? '☑' : '☐') : /[*+]/.test(li[2]) ? '-' : li[2]);
      links = x; para = para.slice(li[0].length);
    }
    woerter(para);
    links = rand; newLine();
    hs = 1; strich = false; voll = true;
  }
  kastenEnde();
  while (pages.length > 1 && !pages[pages.length - 1].length) pages.pop();
  return pages;
}

// ---------- Zeichnen ----------
function trace(ctx, pts, f) {
  ctx.moveTo(pts[0][0] * f, pts[0][1] * f);
  if (pts.length === 2) { ctx.lineTo(pts[1][0] * f, pts[1][1] * f); return; }
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b] = pts[i], [c, d] = pts[i + 1];
    ctx.quadraticCurveTo(a * f, b * f, (a + c) / 2 * f, (b + d) / 2 * f);
  }
  const l = pts[pts.length - 1];
  ctx.lineTo(l[0] * f, l[1] * f);
}
function drawPaper(ctx, o, f, lines = true) {
  const p = paperShapes(o);
  ctx.fillStyle = p.fill; ctx.fillRect(0, 0, PW * f, PH * f);
  if (!lines) return;
  ctx.fillStyle = p.color;
  for (const [x, y, w, h] of p.rects) ctx.fillRect(x * f, y * f, Math.max(w * f, 0.8), Math.max(h * f, 0.8));
  for (const [x, y, r] of p.dots) { ctx.beginPath(); ctx.arc(x * f, y * f, Math.max(r * f, 0.7), 0, 7); ctx.fill(); }
  for (const e of p.extra) { ctx.fillStyle = e.color; for (const [x, y, w, h] of e.rects) ctx.fillRect(x * f, y * f, Math.max(w * f, 1), Math.max(h * f, 1)); }
}
function drawInk(ctx, page, o, f) {
  ctx.strokeStyle = o.ink; ctx.lineWidth = o.pen * f; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // In kleinen Stücken zeichnen: Safari auf dem iPad lässt einen riesigen Strich über die ganze Seite einfach weg (dann bleibt das alte Bild stehen)
  let n = 0;
  ctx.beginPath();
  for (const g of page) {
    for (const s of g) { trace(ctx, s, f); n += s.length; }
    if (n > 1500) { ctx.stroke(); ctx.beginPath(); n = 0; }
  }
  if (n) ctx.stroke();
}
function renderPage(canvas, page, o, withPaper = true) {
  const f = canvas.width / PW, ctx = canvas.getContext('2d');
  drawPaper(ctx, o, f, withPaper);
  drawInk(ctx, page, o, f);
}

// ---------- Vorschau ----------
let pageNo = 0, pageCount = 1, zoomF = 1, followEnd = false;
const narrow = () => matchMedia('(max-width: 759px)').matches;
// Vorschau-Größe: ganze Seite passt in die Fläche (auf dem Handy: volle Breite), mal Zoom. ratio = Höhe/Breite.
function sizeSheet(ratio) {
  const desk = $('desk'), cv = $('sheet'), pad = parseFloat(getComputedStyle(desk).paddingLeft) || 0;
  const aw = desk.clientWidth - 2 * pad, ah = desk.clientHeight - 2 * pad;
  const w = Math.max(80, (narrow() ? aw : Math.min(aw, ah / ratio)) * zoomF);
  cv.style.width = w + 'px'; cv.style.height = w * ratio + 'px';
  // Pixel begrenzen (iPad/iPhone zeichnen sehr große Flächen sonst nicht)
  const dpr = Math.min(window.devicePixelRatio || 1, 2), pw = Math.min(Math.round(w * dpr), Math.floor(Math.sqrt(1.6e7 / ratio))), ph = Math.round(pw * ratio);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  $('zoomOut').disabled = zoomF <= ZMIN + 0.01; $('zoomIn').disabled = zoomF >= 3.99;
}
// Zoom um einen Punkt (Koordinaten in der Vorschau-Fläche), dieser Punkt bleibt an seiner Stelle
function setZoom(z, fx, fy) {
  const d = $('desk');
  fx ??= d.clientWidth / 2; fy ??= d.clientHeight / 2;
  const rx = (d.scrollLeft + fx) / d.scrollWidth, ry = (d.scrollTop + fy) / d.scrollHeight;
  zoomF = Math.max(ZMIN, Math.min(4, z));
  renderAll();
  d.scrollLeft = rx * d.scrollWidth - fx; d.scrollTop = ry * d.scrollHeight - fy;
}
// unter 1 = kleiner als „passt genau“ (z. B. ganze Seite auf dem Handy)
const ZOOMS = [0.35, 0.5, 0.75, 1, 1.5, 2, 3, 4], ZMIN = 0.35;
function zoomBind() {
  $('zoomIn').onclick = () => setZoom(ZOOMS.find(z => z > zoomF + 0.01) || 4);
  $('zoomOut').onclick = () => setZoom([...ZOOMS].reverse().find(z => z < zoomF - 0.01) || ZMIN);
  // Mit zwei Fingern zoomen (nur in der Vorschau, die Seite selbst bleibt gleich groß)
  const d = $('desk');
  let pinch = null, pend = null;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  d.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return;
    e.preventDefault();
    pinch = { d: dist(e.touches), z: zoomF };
    WS.cancelDrag?.();
  }, { passive: false });
  d.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const r = d.getBoundingClientRect(), t = e.touches;
    const args = [pinch.z * dist(t) / pinch.d, (t[0].clientX + t[1].clientX) / 2 - r.left, (t[0].clientY + t[1].clientY) / 2 - r.top];
    if (!pend) requestAnimationFrame(() => { setZoom(...pend); pend = null; });
    pend = args;
  }, { passive: false });
  const end = e => { if (e.touches.length < 2) pinch = null; };
  d.addEventListener('touchend', end); d.addEventListener('touchcancel', end);
  // Dasselbe mit dem Touchpad oder Strg/⌘ + Mausrad: Nur das Blatt wird größer, nicht die ganze Webseite
  let ziel = 0, zx = 0, zy = 0;
  const stufenlos = (z, e) => { const r = d.getBoundingClientRect(); zx = e.clientX - r.left; zy = e.clientY - r.top; if (!ziel) requestAnimationFrame(() => { setZoom(ziel, zx, zy); ziel = 0; }); ziel = Math.max(ZMIN, Math.min(4, z)); };
  d.addEventListener('wheel', e => {
    if (!(e.ctrlKey || e.metaKey) || $('sheetWrap').hidden) return;
    e.preventDefault();
    const w = Math.max(-30, Math.min(30, e.deltaY * (e.deltaMode ? 16 : 1)));
    stufenlos((ziel || zoomF) * Math.exp(-w * 0.01), e);
  }, { passive: false });
  // Safari meldet das Touchpad so; Finger auf dem Bildschirm (pinch) sind oben schon erledigt
  let gz = 1;
  d.addEventListener('gesturestart', e => { e.preventDefault(); gz = zoomF; });
  d.addEventListener('gesturechange', e => { e.preventDefault(); if (!pinch && !$('sheetWrap').hidden) stufenlos(gz * e.scale, e); });
  // Doppelt tippen: vergrößern / wieder ganze Seite (nicht beim Arbeitsblatt, dort setzt Tippen ein Feld)
  const toggleZoom = (x, y) => setZoom(zoomF > 1.05 ? 1 : 2, x, y);
  let lastTap = 0, lx = 0, ly = 0, moved = false, t0 = 0, sw = null;
  d.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { sw = null; return; }
    moved = false; t0 = Date.now();
    const t = e.touches[0];
    sw = S.mode !== 'blatt' && pageCount > 1 && d.scrollWidth <= d.clientWidth + 2 ? { x: t.clientX, y: t.clientY, dx: 0, on: false } : null;
  }, { passive: true });
  // Wischen nach links/rechts: nächste/vorige Seite
  d.addEventListener('touchmove', e => {
    moved = true;
    if (!sw || e.touches.length !== 1) return;
    const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.3) sw.on = true;
      else { if (Math.abs(dy) > 12) sw = null; return; }
    }
    e.preventDefault(); sw.dx = dx;
    const edge = (dx > 0 && pageNo === 0) || (dx < 0 && pageNo >= pageCount - 1), m = edge ? dx / 4 : dx;
    $('sheetWrap').style.transform = `translateX(${m}px) rotate(${m / 70}deg)`;
  }, { passive: false });
  d.addEventListener('touchend', e => {
    if (sw?.on) {
      const dx = sw.dx, el = $('sheetWrap'); sw = null;
      const dir = dx < -60 && pageNo < pageCount - 1 ? 1 : dx > 60 && pageNo > 0 ? -1 : 0;
      if (dir) { el.style.transform = ''; goPage(pageNo + dir, dir); }
      else { el.style.transition = 'transform .2s'; el.style.transform = ''; setTimeout(() => { el.style.transition = ''; }, 220); }
      return;
    }
    sw = null;
    if (S.mode === 'blatt' || moved || e.touches.length || Date.now() - t0 > 300) return;
    const t = e.changedTouches[0], r = d.getBoundingClientRect(), x = t.clientX - r.left, y = t.clientY - r.top, now = Date.now();
    if (now - lastTap < 320 && Math.hypot(x - lx, y - ly) < 40) { e.preventDefault(); lastTap = 0; toggleZoom(x, y); }
    else { lastTap = now; lx = x; ly = y; }
  });
  d.addEventListener('dblclick', e => { if (S.mode === 'blatt') return; const r = d.getBoundingClientRect(); toggleZoom(e.clientX - r.left, e.clientY - r.top); });
}
function renderAll() {
  if (!F) return;
  if (S.mode === 'blatt') return renderWs();
  const pages = blaetter = layout(S);
  pageCount = pages.length;
  pageNo = Math.min(pageNo, pageCount - 1);
  // Beim Tippen am Textende: die Seite mit dem neuesten Text zeigen
  if (followEnd) pageNo = pageCount - 1;
  const cv = $('sheet');
  sizeSheet(PH / PW);
  renderPage(cv, pages[pageNo], S);
  if (limitGilt()) wasserzeichen(cv);
  if (followEnd) {
    followEnd = false;
    let y = 0;
    for (const g of pages[pageNo]) for (const st of g) for (const p of st) y = Math.max(y, p[1]);
    const d = $('desk'), py = $('sheetWrap').offsetTop + y / PH * cv.clientHeight;
    if (py > d.scrollTop + d.clientHeight - 20 || py < d.scrollTop) d.scrollTop = py - d.clientHeight * 0.6;
  }
  $('count').textContent = `${pageNo + 1} / ${pageCount}`;
  $('count').title = `Seite ${pageNo + 1} von ${pageCount}`;
  $('prevPage').disabled = pageNo === 0;
  $('nextPage').disabled = pageNo >= pageCount - 1;
  $('sampleNote').hidden = S.text !== SAMPLE; fehltZeigen();
  pvNav(); heroHand(); mini();
}
// Buchstaben, die Schriftly in keiner Handschrift hat (Russisch, Arabisch, Japanisch …): sagen, dass sie auf dem Blatt fehlen
const fehlend = t => [...new Set(normText(t))].filter(c => c > ' ' && !/\p{M}/u.test(c) && !variants(c, S.font));
let fehltText = '';
function fehltZeigen() {
  const l = fehlend(S.text), t = l.length ? `Auf dem Blatt ${l.length === 1 ? 'fehlt' : 'fehlen'}: ${l.slice(0, 8).join(' ')}${l.length > 8 ? ' …' : '.'} ${l.length === 1 ? 'Dieses Zeichen' : 'Diese Zeichen'} kann Schriftly nicht schreiben.` : '';
  if (t === fehltText) return;
  fehltText = t; $('fehltZ').textContent = t; $('fehltZ').hidden = !t;
}
// ---------- Mini-Vorschau beim Tippen (Handy) ----------
// Am Handy verdeckt die Tastatur das Blatt. Solange man im Textfeld schreibt, zeigt ein Streifen ganz oben die Stelle auf dem Blatt, an der man gerade ist.
let blaetter = [], miniY = 0, miniR = 0;
function mini() {
  const el = $('mini'), an = narrow() && S.mode === 'text' && document.activeElement === ($('txt').feld || $('txt'));
  el.hidden = !an;
  if (!an || !blaetter.length) return;
  const cv = el.firstElementChild, r = Math.min(3, devicePixelRatio || 1), w = Math.round(el.clientWidth * r), h = Math.round(el.clientHeight * r);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  // Wo steht der Cursor? Den Text bis dorthin setzen und nachsehen, wo ein „x“ landen würde (nurOrt: ohne die Striche auszurechnen)
  const bis = layout({ ...S, text: S.text.slice(0, $('txt').selectionEnd) + 'x', nurOrt: true }), n = Math.min(bis.length, blaetter.length) - 1;
  const { x, y } = bis.ort || { x: 0, y: 20 };
  const f = w / 92, H = h / f; // 92 mm des Blatts sind zu sehen, also etwas weniger als die Hälfte
  if (Math.abs(y - miniY) > 2) miniY = y;
  const x0 = Math.max(0, Math.min(PW - 92, x - 72)), y0 = Math.max(0, Math.min(PH - H, miniY - H * 0.66)), ctx = cv.getContext('2d');
  ctx.save(); ctx.translate(-x0 * f, -y0 * f);
  drawPaper(ctx, S, f);
  drawInk(ctx, blaetter[n].filter(g => g.some(s => s.some(p => p[1] > y0 - 2 && p[1] < y0 + H + 2))), S, f);
  ctx.restore();
  if (limitGilt()) wasserzeichen(cv);
  miniOrt();
}
// iPhone und iPad schieben die Seite unter der Tastatur nach oben: Der Streifen bleibt am sichtbaren oberen Rand
function miniOrt() { $('mini').style.transform = `translateY(${Math.max(0, window.visualViewport?.offsetTop || 0)}px)`; }
function miniBind() {
  const neu = () => { if (tippT) return; cancelAnimationFrame(miniR); // (gleich wird sowieso neu gezeichnet)
    miniR = requestAnimationFrame(mini); };
  $('txt').addEventListener('focus', neu); $('txt').addEventListener('blur', neu);
  document.addEventListener('selectionchange', () => { if (!$('mini').hidden) neu(); });
  for (const e of ['scroll', 'resize']) window.visualViewport?.addEventListener(e, miniOrt);
  addEventListener('resize', neu);
  keepFocus($('mini'));
  $('mini').onclick = () => { $('txt').blur(); document.querySelector('.preview').scrollIntoView({ block: 'start' }); };
}
// Seite wechseln, mit kurzem Wisch wie beim Umblättern
function goPage(n, dir) {
  if (WS.sel) wsSelect(null);
  n = Math.max(0, Math.min(pageCount - 1, n));
  if (n === pageNo) return;
  pageNo = n; renderAll(); $('desk').scrollTop = 0;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('sheetWrap').animate([{ transform: `translateX(${dir * 70}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
}
function pvNav() { document.querySelector('.pvbar').classList.toggle('one', pageCount < 2 || (S.mode === 'blatt' && !WS.pages.length)); }

let raf = 0;
const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { zeichneJetzt(); sichern(); }); };
// Beim Tippen hat das Textfeld Vorrang: Braucht das Blatt lange (langer Text, langsames Handy), wird es erst in der nächsten kleinen Tipp-Pause gezeichnet
let tippT = 0, tippSeit = 0, dauer = 0;
function zeichneJetzt() { clearTimeout(tippT); tippT = 0; const t = performance.now(); renderAll(); dauer = performance.now() - t; }
function tippen() {
  sichern();
  if (dauer < 24) return schedule();
  const t = performance.now(); if (!tippT) tippSeit = t;
  clearTimeout(tippT); tippT = setTimeout(zeichneJetzt, Math.max(0, Math.min(400, dauer * 3, tippSeit + 1200 - t)));
}

// ---------- Bedienung ----------
const CHECK = '<svg class="ck" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="11" fill="currentColor"/><path d="M6 11.5l3.3 3.3L16 8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Bei der eigenen Schrift stehen Zeichen, die noch fehlen (und von „Lena“ kommen), blass da
function sample(cv, font, color, txt = 'Hallo, so schreibe ich!', lw = cv.width / 150) {
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = ctx.lineJoin = 'round';
  let w = 0;
  for (const ch of txt) w += ch === ' ' ? 70 : glyph(ch, font)?.[0] ?? 60;
  const sc = Math.min(cv.height / 260, (cv.width - 16) / w * 0.86);
  const fehlt = ch => font === 'own' && !own[ch] && !composeOwn(ch);
  for (const blass of font === 'own' ? [true, false] : [false]) {
  let x = 8;
  ctx.beginPath();
  const r = mulberry(5);
  for (const ch of txt) {
    if (ch === ' ') { x += 70 * sc; continue; }
    const g = glyph(ch, font, r());
    if (!g) { x += 60 * sc; continue; }
    if (fehlt(ch) !== blass) { x += g[0] * sc; continue; }
    for (const s of g.slice(1)) {
      const pts = []; for (let i = 0; i < s.length; i += 2) pts.push([x + s[i] * sc, cv.height * 0.68 + s[i + 1] * sc]);
      if (pts.length === 1) pts.push([pts[0][0] + .6, pts[0][1]]);
      trace(ctx, pts, 1);
    }
    x += g[0] * sc;
  }
  ctx.globalAlpha = blass ? 0.25 : 1; ctx.stroke(); ctx.globalAlpha = 1;
  }
}
function fontList() {
  if (!F) return;
  const n = Object.keys(own).length;
  if (S.font === 'own' && !n) S.font = DEF.font;
  if (S.font !== 'own' && !FONTS.some(f => f.id === S.font)) S.font = DEF.font;
  if (S.font === 'own') heroFont = null;
  schriftWahl();
  const list = [...(n ? [{ id: 'own', name: 'Meine Schrift', desc: `${n} von ${CHARS.length} Zeichen` }] : []), ...FONTS];
  // Menü: nach Art gruppiert, je Zeile Name, darunter klein die Beschreibung, rechts eine Schriftprobe
  const groups = [
    ['Meine Schrift', list.filter(f => f.id === 'own')],
    ['Handschriften', list.filter(f => f.real)],
    ['Schreibschrift', list.filter(f => f.join)],
  ].filter(g => g[1].length);
  const menu = $('fonts'), btn = $('fontBtn');
  // Gruppen zum Aufklappen; offen ist nur die Gruppe mit der gewählten Schrift
  menu.innerHTML = groups.map(([t, fs]) => `<div class="fsec"><h4>${t}</h4><div class="fgrid">` + fs.map(f => `<button type="button" class="fopt" data-v="${f.id}" aria-pressed="${S.font === f.id}"><b>${f.name}</b><small>${f.desc}</small>${CHECK}<canvas width="480" height="80"></canvas></button>`).join('') + '</div></div>').join('');
  const color = getComputedStyle(btn).color;
  const show = () => {
    const f = list.find(f => f.id === S.font) || list[0];
    $('fontName').textContent = f.name; $('fontDesc').textContent = f.desc;
    sample($('fontPrev'), f.id, color);
  };
  const open = v => { menu.hidden = !v; btn.setAttribute('aria-expanded', v); };
  show();
  btn.onclick = () => open(menu.hidden);
  for (const b of menu.querySelectorAll('[data-v]')) {
    sample(b.querySelector('canvas'), b.dataset.v, color);
    b.onclick = () => {
      S.font = b.dataset.v;
      for (const c of menu.querySelectorAll('[data-v]')) c.setAttribute('aria-pressed', c === b);
      show(); open(false); schriftWahl(); inkList(); schedule();
      btn.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
  }
  $('ownBox').innerHTML = `<button type="button" class="owncard" id="own"><span class="oc-ic" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/><path d="M14 6l3 3"/></svg></span><span class="oc-t"><b>${n ? 'Meine Handschrift bearbeiten' : 'Deine eigene Handschrift'}</b><small>${n >= CHARS.length ? `Alle ${CHARS.length} Zeichen aufgenommen – tippen zum Ändern` : n ? `${n} von ${CHARS.length} Zeichen – der Rest kommt noch von „Lena“` : 'Jeden Buchstaben einmal schreiben – dann schreibt Schriftly wie du.' + (konto ? '' : ' Schon aufgenommen? Dann melde dich oben an.')}</small></span><span class="oc-go" aria-hidden="true">›</span></button>`;
  $('own').onclick = openRecorder;
}
// Format-Auswahl (im Reiter Papier und beim Arbeitsblatt)
function formatList() {
  for (const id of ['format', 'format2']) {
    const el = $(id);
    el.innerHTML = Object.entries(FORMATS).map(([k, f]) => `<button type="button" class="chip" data-v="${k}" aria-pressed="${S.format === k}"><span><b style="font-weight:inherit">${f.label}</b><small style="display:block;font-size:12px;color:var(--sec);font-weight:400">${f.note}</small></span></button>`).join('');
    for (const b of el.children) b.onclick = () => { S.format = b.dataset.v; useFormat(S.format, S.quer); formatList(); paperList(); pageNo = 0; schedule(); };
  }
  const o = $('orient');
  o.innerHTML = [[false, 'Hochformat'], [true, 'Querformat']].map(([q, l]) => `<button type="button" class="chip" data-q="${q}" aria-pressed="${S.quer === q}"><svg width="${q ? 26 : 19}" height="${q ? 19 : 26}" aria-hidden="true"><rect x="1" y="1" width="${q ? 24 : 17}" height="${q ? 17 : 24}" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>${l}</button>`).join('');
  for (const b of o.children) b.onclick = () => { S.quer = b.dataset.q === 'true'; useFormat(S.format, S.quer); formatList(); paperList(); pageNo = 0; schedule(); };
}
function paperList() {
  $('paper').innerHTML = Object.entries(PAPERS).map(([id, p]) => `<button type="button" class="pp" data-v="${id}" aria-pressed="${S.paper === id}"><canvas width="168" height="238"></canvas>${p.label}</button>`).join('');
  for (const b of $('paper').children) {
    const cv = b.querySelector('canvas');
    // Ausschnitt oben links, vergrößert, damit man die Linien gut erkennt
    drawPaper(cv.getContext('2d'), { ...S, paper: b.dataset.v }, cv.width / PW * 2);
    b.onclick = () => { S.paper = b.dataset.v; paperList(); schedule(); };
  }
  $('gapRow').hidden = S.paper !== 'blanko';
  $('pcolor').innerHTML = Object.entries(PAPER_COLORS).map(([id, c]) => `<button type="button" class="chip" data-v="${id}" aria-pressed="${S.pcolor === id}"><i style="background:${c.paper}"></i>${c.label}</button>`).join('');
  for (const b of $('pcolor').children) b.onclick = () => {
    const dark = PAPER_COLORS[b.dataset.v].dark, was = PAPER_COLORS[S.pcolor].dark;
    S.pcolor = b.dataset.v;
    if (dark && !was && S.ink !== '#ffffff') S.ink = '#ffffff';
    if (!dark && was && S.ink === '#ffffff') S.ink = INKS[0];
    paperList(); inkList(); schedule();
  };
}
// „Abc“ passend in die Karte, mittig
function inkSample(cv, font, color) {
  const strokes = []; let x = 0, y0 = 0, y1 = 0;
  for (const ch of 'Abc') {
    const g = glyph(ch, font); if (!g) { x += 60; continue; }
    for (const s of g.slice(1)) { const pts = []; for (let i = 0; i < s.length; i += 2) { pts.push([x + s[i], s[i + 1]]); y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1]); } if (pts.length === 1) pts.push([pts[0][0] + 1, pts[0][1]]); strokes.push(pts); }
    x += g[0];
  }
  const W = cv.width, H = cv.height, sc = Math.min(W * 0.78 / x, H * 0.7 / (y1 - y0 || 1));
  const ox = (W - x * sc) / 2, oy = (H - (y1 - y0) * sc) / 2 - y0 * sc, ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(4, H / 18); ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const pts of strokes) trace(ctx, pts.map(([a, c]) => [ox + a * sc, oy + c * sc]), 1);
  ctx.stroke();
}
// Tinte: kleine Karten mit Schriftprobe in der Farbe, auf dem gewählten Papier
function inkList() {
  const custom = !INKS.includes(S.ink), pc = PAPER_COLORS[S.pcolor] || {};
  $('inks').innerHTML = INKS.map((c, i) => `<button type="button" class="ink" data-v="${c}" aria-pressed="${S.ink === c}"><canvas width="168" height="96" style="background:${pc.paper || '#fff'}"></canvas><span>${INK_NAMES[i]}</span>${CHECK}</button>`).join('')
    + `<label class="ink custom" aria-pressed="${custom}"><i style="${custom ? `background:${S.ink}` : ''}"></i><span>Eigene</span>${CHECK}<input type="color" id="inkPick" value="${S.ink}" aria-label="Eigene Tintenfarbe"></label>`;
  for (const b of $('inks').querySelectorAll('button')) {
    const cv = b.querySelector('canvas');
    // weiße Tinte auf hellem Papier: dunkler Hintergrund, damit man sie sieht
    if (b.dataset.v === '#ffffff' && !pc.dark) cv.style.background = '#3a3a3c';
    if (F) inkSample(cv, S.font, b.dataset.v);
    b.onclick = () => { S.ink = b.dataset.v; inkList(); schedule(); };
  }
  $('inkPick').oninput = e => { S.ink = e.target.value; $('inks').querySelector('.custom i').style.background = S.ink; schedule(); };
  $('inkPick').onchange = () => inkList();
}
function showTab(id, noScroll) {
  for (const b of $('tabs').children) { const an = b.dataset.tab === id; b.setAttribute('aria-selected', an); b.tabIndex = an ? 0 : -1; }
  const panel = id === 'text' && S.mode === 'blatt' ? 'blatt' : id;
  for (const t of ['text', 'blatt', 'font', 'paper', 'fine']) $('tab-' + t).hidden = t !== panel;
  if (id === 'text') $('t-text').setAttribute('aria-controls', 'tab-' + panel);
  $('gen').classList.toggle('wahl', panel === 'font' || panel === 'paper');
  if (noScroll) return;
  // Handy: Reiter nach oben holen, damit unter der Vorschau auch die Auswahl zu sehen ist
  if (narrow() && S.mode === 'text' && panel !== 'text') return scrollBy(0, $('tabs').getBoundingClientRect().top - 66);
  const top = $('tab-' + panel).getBoundingClientRect().top;
  if (top < 110) scrollBy(0, top - 130);
}
// Nach dem Neuladen wieder denselben Reiter zeigen (nur in diesem Browser-Tab)
const TAB_KEY = 'schriftlytest.tab';
function tabWahl(id) { try { sessionStorage.setItem(TAB_KEY, id); } catch { } showTab(id); }
function tabHolen() {
  let id = ''; try { id = sessionStorage.getItem(TAB_KEY); } catch { }
  const b = [...$('tabs').children].find(x => x.dataset.tab === id);
  if (b && !b.hidden && !$('gen').classList.contains('leer')) showTab(id, true);
}
const fmt = { gap: v => `${String(v).replace('.', ',')} mm`, size: v => `${v} %`, mess: v => `${v} %`, nat: v => `${v} %`, space: v => `${v} %`, pen: v => `${Number(v).toFixed(2).replace('.', ',')} mm` };
// ---------- Eingefügten Text aufräumen ----------
// Aus ChatGPT & Co. kommen Sternchen, Rauten und Formel-Code mit. Hier wird daraus das, was Schriftly schreiben kann. Normaler Text bleibt unverändert.
const FORMEL = { cdot: '·', times: '·', div: '÷', Rightarrow: '⇒', implies: '⇒', rightarrow: '→', to: '→', longrightarrow: '→', leftarrow: '←', Leftrightarrow: '⇔', iff: '⇔', leftrightarrow: '↔', rightleftharpoons: '⇌', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', pm: '±', mp: '∓', infty: '∞', sum: 'Σ', prod: 'Π', int: '∫', partial: '∂', nabla: '∇', in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅', forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨', wedge: '∧', vee: '∨', perp: '⊥', parallel: '∥', angle: '∠', circ: '°', degree: '°', propto: '∝',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'θ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  quad: '  ', qquad: '  ', ldots: '...', dots: '...', cdots: '...', left: '', right: '', big: '', Big: '', bigg: '', limits: '', displaystyle: '', sin: 'sin', cos: 'cos', tan: 'tan', ln: 'ln', log: 'log', lim: 'lim', exp: 'exp', max: 'max', min: 'min', deg: 'deg', mid: '|', prime: "'" };
let kopiertHier = ''; // zuletzt aus dem eigenen Textfeld kopiert: kommt unverändert zurück
const KOPIERT = /\*\*\S|^\s{0,3}#{1,6}\s|^\s*[*•]\s|^\s*\|.*\|\s*$|^\s*>\s|\\[([]|\$\$|\\[a-zA-Z]+|`/m;
function aufraeumen(t) {
  if (!KOPIERT.test(t) || kopiertHier && t.replace(/\r\n?/g, '\n') === kopiertHier) return t;
  t = t.replace(/\r\n?/g, '\n').replace(/^```.*$/gm, '').replace(/`([^`\n]*)`/g, '$1').replace(/【[^】]*】/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]\n]+)\]\((?:https?:|www\.)[^)\s]*[^)]*\)/g, '$1');
  if (/\\[a-zA-Z([]|\$\$|\$[^$\n]*[\\^_][^$\n]*\$/.test(t)) { // Formeln (LaTeX)
    t = t.replace(/\\[()[\]]|\$\$/g, '').replace(/\$([^$\n]+)\$/g, (a, f) => /[\\^_=]|^[a-zA-Z]\w?$/.test(f) ? f : a).replace(/\\(?:begin|end)\{[^}]*\}/g, '').replace(/\\\\/g, '\n').replace(/\\([%&#_{}])/g, '$1');
    const klammer = a => /^[\p{L}\d²³₀-₉,.]+$/u.test(a.trim()) ? a.trim() : `(${a.trim()})`;
    for (let i = 0, davor; i < 8 && davor !== t; i++) {
      davor = t;
      t = t.replace(/\\(?:text|mathrm|mathbf|mathit|textbf|textit|operatorname|boxed|overline|vec|hat|bar)\s*\{([^{}]*)\}/g, '$1').replace(/\\mathbb\s*\{?([RNZQC])\}?/g, (_, c) => ({ R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ' })[c])
        .replace(/\^\{([^{}]*)\}|\^\\circ/g, (_, e) => e == null || e.trim() === '\\circ' ? '°' : [...e.trim().replace('−', '-')].every(c => HOCH_.includes(c)) ? hoch(e.trim().replace('−', '-')) : '^' + klammer(e))
        .replace(/_\{([^{}]*)\}/g, (_, e) => [...e.trim()].every(c => HOCH_.includes(c)) ? tief(e.trim()) : ' ' + e.trim()).replace(/([\p{L}\d)])_(\d)/gu, (_, a, d) => a + tief(d))
        .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => `${klammer(a)}/${klammer(b)}`).replace(/\\sqrt\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g, (_, a) => '√' + klammer(a));
    }
    t = t.replace(/\\([a-zA-Z]+)/g, (a, w) => Object.hasOwn(FORMEL, w) ? FORMEL[w] : w).replace(/\\[,;:! ]/g, ' ').replace(/[{}]/g, '').replace(/(\S) {2,}(?=\S)/g, '$1 ');
  }
  // Trennlinien aus ChatGPT stehen zwischen zwei leeren Zeilen und fallen weg. Direkt am Text ist „---“ der eigene Seitenumbruch (Knopf „Neue Seite“) und bleibt.
  t = t.split('\n').map((z, i, l) => !/^\s*([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(z) ? z : z.trim() === '---' && (l[i - 1]?.trim() || l[i + 1]?.trim()) ? '---' : '').join('\n')
    .replace(/^(\s*)[*•+][ \t]+/gm, '$1- ').replace(/^\s{0,3}(#{1,6})\s+(.*)$/gm, (_, r, x) => '#'.repeat(Math.min(3, r.length)) + ' ' + x.replace(/[*_]{2}/g, '').trim())
    .replace(/\*\*\*(\S(?:.*?\S)?)\*\*\*/g, '_$1_').replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '_$1_').replace(/(^|[^*\w])\*([^*\s](?:[^*\n]*[^*\s])?)\*(?![*\w])/gm, '$1$2')
    .replace(/[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}\u{fe0f}\u{200d}] ?/gu, a => '✓✔☑★♥❤↔✗✘✖'.includes(a.trim()) ? a : '')
    .replace(/[ \t]+$/gm, '').replace(/([^\n])\n(?=#{1,3} )/g, '$1\n\n').replace(/\n{3,}/g, '\n\n').trim();
  // Fängt der Text mit ## an, wird die oberste Ebene zur großen Überschrift, wenn sie nur einmal vorkommt
  const e = [...t.matchAll(/^(#+) /gm)].map(x => x[1].length), oben = Math.min(...e);
  if (e.length && oben > 1) t = t.replace(/^(#+) /gm, (_, r) => '#'.repeat(Math.max(1, r.length - oben + (e.filter(n => n === oben).length > 1 ? 2 : 1))) + ' ');
  return t;
}
function bind() {
  $('txt').value = S.text;
  $('txt').addEventListener('input', e => { S.text = e.target.value; followEnd = e.target.selectionStart >= e.target.value.trimEnd().length; tippen(); clearTimeout(histT); histT = setTimeout(() => snapNow('text'), 700); });
  // Text aus ChatGPT & Co. gleich beim Einfügen aufräumen (Rückgängig geht wie gewohnt)
  $('txt').addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text/plain') || '', neu = aufraeumen(t);
    if (neu === t) return;
    e.preventDefault(); textBefore();
    if (!document.execCommand?.('insertText', false, neu)) { const ta = $('txt'); ta.setRangeText(neu, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
  });
  for (const e of ['copy', 'cut']) $('txt').addEventListener(e, () => { const x = $('txt'); kopiertHier = x.value.slice(x.selectionStart, x.selectionEnd); });
  histReset('text'); miniBind();
  if ($('undoBtn')) $('undoBtn').onclick = undo;
  // Strg/⌘ + Z außerhalb von Eingabefeldern
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName)) { e.preventDefault(); undo(); } });
  for (const k of Object.keys(fmt)) {
    const el = $(k);
    if (!el) continue;
    el.value = S[k];
    const show = () => { $(k + 'O').textContent = fmt[k](el.value); };
    show();
    el.addEventListener('input', () => { S[k] = Number(el.value); show(); schedule(); });
  }
  for (const k of ['annot', 'withPaper']) {
    $(k).checked = S[k];
    $(k).addEventListener('change', e => { S[k] = e.target.checked; sichern(); });
  }
  for (const b of $('tabs').children) b.onclick = () => tabWahl(b.dataset.tab);
  $('tabs').onkeydown = e => { // Pfeiltasten wechseln den Reiter
    const l = [...$('tabs').children].filter(b => !b.hidden), i = l.indexOf(e.target), n = { ArrowRight: i + 1, ArrowLeft: i - 1 + l.length, Home: 0, End: l.length - 1 }[e.key];
    if (i < 0 || n === undefined) return;
    e.preventDefault(); const b = l[n % l.length]; tabWahl(b.dataset.tab); b.focus({ preventScroll: true });
  };
  for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => showTab(b.dataset.go);
  $('paste').onclick = async () => {
    try { const t = aufraeumen(await navigator.clipboard.readText()); if (t) { textBefore(); $('txt').value = t; S.text = t; pageNo = 0; schedule(); snapNow('text'); } }
    catch { const pb = $('paste'), old = pb.innerHTML; $('txt').focus(); pb.textContent = 'Lange tippen → Einsetzen'; setTimeout(() => { pb.innerHTML = old; }, 3000); }
  };
  keepFocus($('hBtn')); keepFocus($('uBtn')); keepFocus($('pBtn'));
  $('uBtn').onclick = () => toggleUnderline($('txt'));
  $('hBtn').onclick = () => toggleHeading($('txt'));
  $('pBtn').onclick = () => insertPageBreak($('txt'));
  headState($('txt'), $('hBtn'));
  // Neues Textfeld ohne Zeichen wie # und _ (editor.js): vorerst nur zum Testen mit ?editor=neu, ohne den Zusatz bleibt das alte Feld
  if (new URLSearchParams(location.search).get('editor') === 'neu') { const s = document.createElement('script'); s.src = 'editor.js?v=1'; s.onload = () => window.SchriftlyEditor($('txt'), { aufraeumen, textBefore, undo, hBtn: $('hBtn'), uBtn: $('uBtn'), pBtn: $('pBtn') }); document.head.append(s); }
  $('clear').onclick = () => { textBefore(); $('txt').value = ''; S.text = ''; schedule(); snapNow('text'); $('txt').focus(); };
  $('prevPage').onclick = () => goPage(pageNo - 1, -1);
  $('nextPage').onclick = () => goPage(pageNo + 1, 1);
  zoomBind();

  $('shuffle').onclick = () => { S.seed = (S.seed * 31 + 17) % 100003; schedule(); };
  formatList(); paperList(); inkList();
  const ro = new ResizeObserver(() => schedule());
  ro.observe($('desk'));
}

// Überschrift-Knopf: macht die Zeile, in der der Cursor steht, zur Überschrift (# davor) oder wieder zu normalem Text
const HEAD = /^\s*#+\s*/;
function lineAt(ta) {
  const v = ta.value, p = ta.selectionStart;
  const a = v.lastIndexOf('\n', p - 1) + 1, e = v.indexOf('\n', p);
  return [a, e < 0 ? v.length : e];
}
function toggleHeading(ta) {
  const v = ta.value, [a, e] = lineAt(ta), line = v.slice(a, e), p = ta.selectionStart;
  // einmal: große Überschrift, noch einmal: kleine, noch einmal: wieder normaler Text
  const m = line.match(HEAD), next = !m ? '# ' + line : ta.id === 'txt' && /^\s*#(?!#)/.test(m[0]) ? '## ' + line.slice(m[0].length) : line.slice(m[0].length);
  ta.value = v.slice(0, a) + next + v.slice(e);
  const c = Math.max(a, p + next.length - line.length);
  ta.focus(); ta.setSelectionRange(c, c);
  ta.dispatchEvent(new Event('input'));
}
// Unterstreichen-Knopf: markierter Text oder das Wort am Cursor bekommt _Unterstriche_ (nochmal tippen nimmt sie weg)
function toggleUnderline(ta) {
  const v = ta.value; let a = ta.selectionStart, e = ta.selectionEnd;
  if (a === e) { // Cursor in oder direkt neben etwas Unterstrichenem: Strich wieder wegnehmen
    const [z, bis] = lineAt(ta);
    for (const m of v.slice(z, bis).matchAll(/_([^_]+)_/g)) {
      const von = z + m.index, nach = von + m[0].length;
      if (a < von || a > nach) continue;
      ta.value = v.slice(0, von) + m[1] + v.slice(nach);
      const c = Math.min(Math.max(a - 1, von), nach - 2);
      ta.focus(); ta.setSelectionRange(c, c);
      return ta.dispatchEvent(new Event('input'));
    }
  }
  if (a === e) { while (a > 0 && /[\p{L}\d-]/u.test(v[a - 1])) a--; while (e < v.length && /[\p{L}\d-]/u.test(v[e])) e++; }
  while (a < e && /\s/.test(v[a])) a++; while (e > a && /\s/.test(v[e - 1])) e--;
  const mitte = a === e; let neu, c;
  if (v[a - 1] === '_' && v[e] === '_') { neu = v.slice(a, e); a--; e++; c = a + neu.length; }
  else if (!mitte && /^_[^_\n]+_$/.test(v.slice(a, e))) { neu = v.slice(a + 1, e - 1); c = a + neu.length; }
  else { neu = mitte ? '__' : v.slice(a, e).split('\n').map(z => z.replace(/^(\s*(?:#+ |[-•] |\d+[.)] |> )?)(.*?)(\s*)$/, (_, p, t, q) => t ? `${p}_${t.replace(/_/g, '')}_${q}` : p + q)).join('\n'); c = mitte ? a + 1 : a + neu.length; }
  ta.value = v.slice(0, a) + neu + v.slice(e);
  ta.focus(); ta.setSelectionRange(c, c);
  ta.dispatchEvent(new Event('input'));
}
function insertPageBreak(ta) {
  const v = ta.value, [, e] = lineAt(ta), ins = (e > 0 ? '\n' : '') + '---\n';
  ta.value = v.slice(0, e) + ins + v.slice(e).replace(/^\n/, '');
  const c = e + ins.length;
  ta.focus(); ta.setSelectionRange(c, c);
  ta.dispatchEvent(new Event('input'));
}
// Zeigt am Knopf, ob die aktuelle Zeile schon eine Überschrift ist
function headState(ta, btn) {
  const upd = () => { const [a, e] = lineAt(ta); btn.setAttribute('aria-pressed', HEAD.test(ta.value.slice(a, e))); };
  for (const ev of ['input', 'keyup', 'click', 'select', 'focus']) ta.addEventListener(ev, upd);
  document.addEventListener('selectionchange', () => { if (document.activeElement === ta) upd(); });
  return upd;
}
// Knopf soll den Fokus im Textfeld nicht wegnehmen (sonst springt auf dem iPad die Tastatur weg)
const keepFocus = btn => btn.addEventListener('pointerdown', e => e.preventDefault());

// ---------- Speichern ----------
let dlPromise = null;
setTimeout(() => { if (window.claude?.use) dlPromise = window.claude.use('downloads').catch(() => null); }, 0);
// Ergebnis: { ok, name, code }
async function saveFile(name, blob, fallbackName) {
  if (limitFrei) try { if (!await limitFrei.ja) return { ok: false, code: 'limit' }; } catch { return { ok: false, code: 'offline' }; }
  if (window.claude?.use) {
    const d = await (dlPromise ||= window.claude.use('downloads').catch(() => null));
    if (!d) return { ok: false, code: 'unavailable' };
    try { await d.save({ filename: name, data: blob }); return { ok: true, name }; }
    catch (e) {
      if (e?.code === 'rejected_extension' && fallbackName) {
        const r = await saveFile(fallbackName, blob);
        return { ...r, renamed: true };
      }
      return { ok: false, code: e?.code || e?.message || 'unbekannt' };
    }
  }
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return { ok: true, name, shared: true }; }
    catch (e) {
      if (e.name === 'AbortError') return { ok: false, code: 'declined' };
      if (e.name === 'NotAllowedError') return { ok: false, code: 'again', retry: () => navigator.share({ files: [file] }).then(() => ({ ok: true, name, shared: true }), () => null) };
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
  return { ok: true, name };
}
function baseName() {
  if (S.mode === 'blatt' && WS.pages.length) return WS.name || 'Arbeitsblatt';
  const first = normText(S.text).split('\n').find(l => l.trim()) || 'Handschrift';
  return first.replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 40).replace(/[ .]+$/, '') || 'Handschrift';
}

// ---------- PDF ----------
const n2 = v => (Math.round(v * 100) / 100).toString();
let pageH = PH; // Höhe der Seite, die gerade geschrieben wird (Arbeitsblätter können andere Maße haben)
const X = x => n2(x * PT), Y = y => n2((pageH - y) * PT);
const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const rgbStr = h => rgbOf(h).map(n2).join(' ');
function pathOps(pts) {
  let s = `${X(pts[0][0])} ${Y(pts[0][1])} m\n`;
  if (pts.length === 2) return s + `${X(pts[1][0])} ${Y(pts[1][1])} l\n`;
  let cur = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const q = pts[i], e = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
    const c1 = [cur[0] + 2 / 3 * (q[0] - cur[0]), cur[1] + 2 / 3 * (q[1] - cur[1])];
    const c2 = [e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1])];
    s += `${X(c1[0])} ${Y(c1[1])} ${X(c2[0])} ${Y(c2[1])} ${X(e[0])} ${Y(e[1])} c\n`;
    cur = e;
  }
  const l = pts[pts.length - 1];
  return s + `${X(l[0])} ${Y(l[1])} l\n`;
}
// Dasselbe für einen einzelnen Buchstaben, aber in ganzen Zahlen (1/20 pt ab seiner Ecke x0, y1): macht radierbare PDFs viel kleiner
function pathKurz(pts, x0, y1) {
  const P = ([x, y]) => `${Math.round((x - x0) * PT * 20)} ${Math.round((y1 - y) * PT * 20)}`, zu = (a, b) => [a[0] + 2 / 3 * (b[0] - a[0]), a[1] + 2 / 3 * (b[1] - a[1])];
  let t = `${P(pts[0])} m\n`, cur = pts[0];
  for (let i = 1; pts.length > 2 && i < pts.length - 1; i++) { const q = pts[i], e = [(q[0] + pts[i + 1][0]) / 2, (q[1] + pts[i + 1][1]) / 2]; t += `${P(zu(cur, q))} ${P(zu(e, q))} ${P(e)} c\n`; cur = e; }
  return t + `${P(pts.at(-1))} l\n`;
}
function paperOps(o, lines) {
  const p = paperShapes(o);
  let s = '';
  if (p.fill.toLowerCase() !== '#ffffff') s += `${rgbStr(p.fill)} rg 0 0 ${n2(PW * PT)} ${n2(PH * PT)} re f\n`;
  if (!lines) return s;
  s += `${rgbStr(p.color)} rg\n`;
  for (const [x, y, w, h] of p.rects) s += `${X(x)} ${Y(y + h)} ${n2(w * PT)} ${n2(h * PT)} re f\n`;
  if (p.dots.length) {
    s += `${rgbStr(p.color)} RG 1 J ${n2(2 * p.dots[0][2] * PT)} w\n`;
    for (const [x, y] of p.dots) s += `${X(x)} ${Y(y)} m ${X(x)} ${Y(y)} l S\n`;
  }
  for (const e of p.extra) {
    s += `${rgbStr(e.color)} rg\n`;
    for (const [x, y, w, h] of e.rects) s += `${X(x)} ${Y(y + h)} ${n2(w * PT)} ${n2(h * PT)} re f\n`;
  }
  return s;
}
async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); }
  catch { return null; }
}
// Kleiner PDF-Schreiber: Objekte als Text oder {dict, data, zip}
async function pdfBytes(objs) {
  const chunks = [te.encode('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')], offs = [];
  let len = chunks[0].length;
  const push = b => { chunks.push(b); len += b.length; };
  for (let i = 0; i < objs.length; i++) {
    offs.push(len);
    const o = objs[i];
    if (typeof o === 'string') push(te.encode(`${i + 1} 0 obj\n${o}\nendobj\n`));
    else {
      let data = typeof o.data === 'string' ? te.encode(o.data) : o.data, filter = '';
      if (o.zip) { const z = await deflate(data); if (z) { data = z; filter = '/Filter /FlateDecode '; } }
      push(te.encode(`${i + 1} 0 obj\n<< ${o.dict} ${filter}/Length ${data.length} >>\nstream\n`));
      push(data);
      push(te.encode('\nendstream\nendobj\n'));
    }
  }
  const xref = len;
  push(te.encode(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 2 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return new Blob(chunks, { type: 'application/pdf' });
}
// opts: { lines: bool, ink: 'none' | 'content' | 'annot', plain: bool (unkomprimiert, für GoodNotes-Papier),
//         bg: [{ w, h, iw, ih, jpeg }] je Seite – Arbeitsblatt als Hintergrundbild statt Papier (lines = Bild mit ausgeben) }
async function buildPdf(pages, o, opts) {
  const hex = 'FEFF' + [...baseName()].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
  const objs = ['', `<< /Title <${hex}> /Creator (Schriftly) /Producer (Schriftly) >>`, ''];
  const pageRefs = [];
  const wpt = n2(o.pen * PT), col = rgbStr(o.ink);
  const inkHead = `${col} RG ${wpt} w 1 J 1 j\n`;
  for (const [pi, page] of pages.entries()) {
    const bg = opts.bg?.[pi];
    pageH = bg ? bg.h : PH;
    const W = n2((bg ? bg.w : PW) * PT), H = n2(pageH * PT);
    let content = '', res = '';
    if (!bg) content = paperOps(o, opts.lines);
    else if (opts.lines) {
      objs.push({ dict: `/Type /XObject /Subtype /Image /Width ${bg.iw} /Height ${bg.ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, data: bg.jpeg });
      res = `/XObject << /Im0 ${objs.length} 0 R >> `;
      content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q\n`;
    }
    const annots = [];
    if (opts.ink === 'content') content += inkHead + page.map(g => g.map(pathOps).join('')).join('') + 'S\n';
    const pageId = objs.length + 1;
    objs.push('');
    const contentId = objs.length + 1;
    objs.push({ dict: '', data: content, zip: !opts.plain });
    if (opts.ink === 'annot') {
      for (const roh of page) {
        const g = roh.map(s => simplify(s)); // überflüssige Punkte weglassen (Abweichung höchstens 0,02 mm, wie bei GoodNotes)
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const s of g) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const pad = o.pen;
        const rect = [X(x0 - pad), Y(y1 + pad), X(x1 + pad), Y(y0 - pad)].join(' ');
        const apId = objs.length + 1;
        objs.push({ dict: `/Type /XObject /Subtype /Form /BBox [${rect}] /Resources << >>`, data: `${col} RG ${n2(o.pen * PT * 20)} w 1 J 1 j\n.05 0 0 .05 ${X(x0)} ${Y(y1)} cm\n` + g.map(s => pathKurz(s, x0, y1)).join('') + 'S\n' });
        const ink = g.map(s => '[' + s.map(([x, y]) => `${Math.round(x * PT * 10) / 10} ${Math.round((pageH - y) * PT * 10) / 10}`).join(' ') + ']').join(' ');
        annots.push(objs.length + 1);
        objs.push(`<< /Type /Annot /Subtype /Ink /Rect [${rect}] /InkList [${ink}] /C [${col}] /CA 1 /BS << /W ${wpt} /S /S >> /F 4 /P ${pageId} 0 R /T (Schriftly) /AP << /N ${apId} 0 R >> >>`);
      }
    }
    objs[pageId - 1] = `<< /Type /Page /Parent 3 0 R /MediaBox [0 0 ${W} ${H}] /Resources << ${res}>> /Contents ${contentId} 0 R${annots.length ? ` /Annots [${annots.map(a => a + ' 0 R').join(' ')}]` : ''} >>`;
    pageRefs.push(pageId);
  }
  pageH = PH;
  objs[0] = '<< /Type /Catalog /Pages 3 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${pageRefs.map(p => p + ' 0 R').join(' ')}] /Count ${pageRefs.length} >>`;
  return pdfBytes(objs);
}

// ---------- ZIP (unkomprimiert) ----------
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function zip(entries) {
  const parts = [], central = [], t = new Date();
  const dosT = (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1), dosD = ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate();
  let offset = 0;
  for (const [name, data] of entries) {
    const nm = te.encode(name), crc = crc32(data);
    const head = (sig, cen) => {
      const h = new DataView(new ArrayBuffer(cen ? 46 : 30));
      h.setUint32(0, sig, true);
      let o = 4;
      if (cen) { h.setUint16(o, 20, true); o += 2; }
      h.setUint16(o, 20, true); h.setUint16(o + 2, nm.length > name.length ? 0x800 : 0, true); // Name mit Umlauten: als UTF-8 kennzeichnen, sonst zeigt Windows Zeichensalat
      h.setUint16(o + 4, 0, true);
      h.setUint16(o + 6, dosT, true); h.setUint16(o + 8, dosD, true);
      h.setUint32(o + 10, crc, true); h.setUint32(o + 14, data.length, true); h.setUint32(o + 18, data.length, true);
      h.setUint16(o + 22, nm.length, true);
      if (cen) h.setUint32(42, offset, true);
      return new Uint8Array(h.buffer);
    };
    const local = head(0x04034b50, false);
    parts.push(local, nm, data);
    central.push(head(0x02014b50, true), nm);
    offset += local.length + nm.length + data.length;
  }
  const cd = concat(central), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cd.length, true); end.setUint32(16, offset, true);
  return concat([...parts, cd, new Uint8Array(end.buffer)]);
}

// ---------- GoodNotes (.goodnotes) ----------
// Jeder Strich wird ein echter Kugelschreiber-Strich (radierbar, Lasso). Inoffizielles Format (Schema 24),
// übernommen aus Schriftbot (MIT, github.com/AdaAtakul/Schriftbot, js/goodnotes.js), das es nach
// goodnotes-codec (MIT, github.com/Taylor-Nilsen/goodnotes-codec) nachbaut.
const GN = (() => {
  const SCHEMA = 24, DJB2_EMPTY = 5381, U = 72 / 25.4 * 11 / 6;
  const v = (n, x) => [n, 0, x], s = (n, x) => [n, 2, x], f = (n, x) => [n, 5, x], d = (n, x) => [n, 1, x];
  function varint(n) { let x = BigInt(n); const out = []; do { const b = Number(x & 0x7fn); x >>= 7n; out.push(x ? b | 0x80 : b); } while (x); return out; }
  function encode(msg) {
    const parts = [];
    for (const [num, wt, val] of msg) {
      parts.push(Uint8Array.from(varint(num * 8 + wt)));
      if (wt === 0) parts.push(Uint8Array.from(varint(val)));
      else if (wt === 2) {
        const b = typeof val === 'string' ? te.encode(val) : val instanceof Uint8Array ? val : encode(val);
        parts.push(Uint8Array.from(varint(b.length)), b);
      } else {
        const b = new DataView(new ArrayBuffer(wt === 5 ? 4 : 8));
        wt === 5 ? b.setFloat32(0, val, true) : b.setFloat64(0, val, true);
        parts.push(new Uint8Array(b.buffer));
      }
    }
    return concat(parts);
  }
  const delimited = msgs => concat(msgs.flatMap(m => { const b = encode(m); return [Uint8Array.from(varint(b.length)), b]; }));
  const uuid = () => {
    if (crypto.randomUUID) return crypto.randomUUID().toUpperCase();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
  const rand32 = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const rand63 = () => { const [a, b] = crypto.getRandomValues(new Uint32Array(2)); return ((BigInt(a & 0x7fffffff) << 32n) | BigInt(b)) || 1n; };
  function uuidPlus(u) {
    const hex = ((BigInt('0x' + u.replace(/-/g, '')) + 1n) % (1n << 128n)).toString(16).padStart(32, '0').toUpperCase();
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  const KEYS = '!-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz~';
  function nextKey(a) {
    if (!a) return '40';
    const dg = [...a].map(c => Math.max(0, KEYS.indexOf(c)));
    for (let i = dg.length - 1; i >= 0; i--) if (dg[i] < KEYS.length - 1) return dg.slice(0, i).map(k => KEYS[k]).join('') + KEYS[dg[i] + 1] + KEYS[1].repeat(dg.length - i - 1);
    return a + KEYS[KEYS.length >> 1];
  }
  const stamp = (counter = 1) => [...(counter ? [v(1, counter)] : []), v(2, rand32())];
  const lww = (value, counter = 0) => [...(typeof value === 'string' ? [s(1, value)] : value ? [v(1, +value)] : []), s(2, stamp(counter))];
  const point = (x, y) => [...(x ? [f(1, x)] : []), ...(y ? [f(2, y)] : [])];
  const rgba = c => c.map((x, i) => [i + 1, 5, x]).filter(([, , x]) => x);
  const PSTROKE = 'vuA(v)A(S(uu))A(S(uuuu))vA(f)';
  function bv41(raw) {
    const parts = [];
    for (let i = 0; i < Math.max(raw.length, 1); i += 32768) {
      const chunk = raw.subarray(i, i + 32768), n = chunk.length;
      const head = n < 15 ? [n << 4] : [0xf0, ...Array((n - 15) / 255 | 0).fill(0xff), (n - 15) % 255];
      const hdr = new DataView(new ArrayBuffer(12));
      new Uint8Array(hdr.buffer).set(te.encode('bv41'));
      hdr.setUint32(4, n, true); hdr.setUint32(8, head.length + n, true);
      parts.push(new Uint8Array(hdr.buffer), Uint8Array.from(head), chunk);
    }
    parts.push(te.encode('bv4$'));
    return concat(parts);
  }
  function strokeBlob(cmds, thickness) {
    const moves = cmds.filter(c => c.length === 2), quads = cmds.filter(c => c.length === 4);
    const schema = te.encode(PSTROKE + '\0');
    const size = 8 + schema.length + 2 + 4 + 4 + cmds.length * 2 + 4 + moves.length * 8 + 4 + quads.length * 16 + 2 + 4;
    const body = new DataView(new ArrayBuffer(size));
    let o = 0;
    const u8 = b => { new Uint8Array(body.buffer).set(b, o); o += b.length; };
    const u16 = x => { body.setUint16(o, x, true); o += 2; };
    const u32 = x => { body.setUint32(o, x, true); o += 4; };
    const f32 = x => { body.setFloat32(o, x, true); o += 4; };
    u8(te.encode('tpl\0')); u32(size); u8(schema);
    u16(2); f32(thickness);
    u32(cmds.length); for (const c of cmds) u16(c.length === 2 ? 0 : 1);
    u32(moves.length); for (const c of moves) c.forEach(f32);
    u32(quads.length); for (const c of quads) c.forEach(f32);
    u16(1); u32(0);
    return bv41(new Uint8Array(body.buffer));
  }
  function strokeCmds(st) {
    let pts = simplify(st).map(([x, y]) => [x * U, y * U]);
    if (pts.length === 1) pts = [pts[0], [pts[0][0] + 0.2, pts[0][1]]];
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const cmds = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) cmds.push([...pts[i], ...mid(pts[i], pts[i + 1])]);
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    cmds.push([...mid(prev, last), ...last]);
    return cmds;
  }
  // Aufbau wie eine aus GoodNotes exportierte Notiz: Dokument, Papier-Anhang, Papier-Vorlage, Seiten, Suchindex, Vorschaubild.
  // papers: [{ pdf, w, h }] – ein Papier für alle Seiten (normaler Text) oder eins je Seite (Arbeitsblatt, w/h in mm).
  function build(pages, o, papers, title, thumb) {
    const now = Date.now(), device = rand63();
    let clock = 2000000000000n + BigInt(rand32() & 0xfffffff);
    const tick = () => (clock += 1n + BigInt(rand32() & 15));
    const did = uuid(), folder = uuid();
    const atts = papers.map(p => ({ ...p, aid: uuid(), fileId: uuid(), tid: uuid() }));
    const ink = [...rgbOf(o.ink), 1];
    const events = [];
    // Dokument
    events.push([s(1, did), s(30, [s(1, did), s(2, lww(title, 1)), s(3, lww(folder, 1)), s(6, lww('P', 1)), s(7, lww(folder, 1)), s(9, 'auto'),
      d(10, now), s(11, uuid()), v(13, device), v(14, tick()), s(17, ''), s(18, ''), s(19, [s(2, stamp(1))]), v(20, SCHEMA)])]);
    for (const { aid, fileId, tid, pdf, w, h } of atts) {
      // Papier als PDF-Anhang
      events.push([s(1, aid), s(6, [s(1, aid), s(2, fileId), v(5, pdf.length), s(6, did), d(10, now), s(11, uuid()),
        s(12, [v(1, 1), v(2, 1)]), v(14, device), v(15, tick()), v(16, SCHEMA)])]);
      // Papier-Vorlage, die die Seiten benutzen
      events.push([s(1, tid), s(2, [s(1, did), s(2, tid), s(4, aid), v(5, 1), s(8, point(w * U, h * U)), d(10, now), s(11, uuid()),
        s(12, [s(2, stamp(1))]), s(13, [s(2, stamp(1))]), v(15, device), v(16, tick()), s(17, [s(2, stamp(1))]), s(19, [s(2, stamp(1))]), v(21, SCHEMA)])]);
    }
    // Seiten
    let key = null, seq = BigInt(now);
    const notes = [];
    const canvas = [s(2, [s(1, rgba([0.8667, 0.8667, 0.8667, 1])), s(2, rgba([1, 1, 1, 1]))])];
    for (const [pi, page] of pages.entries()) {
      const pid = uuid(), nid = uuidPlus(pid), tid = atts[Math.min(pi, atts.length - 1)].tid;
      key = nextKey(key);
      events.push([s(1, pid), s(54, [s(1, did), s(2, pid), s(3, lww(tid, 1)), s(4, lww(key, 1)), d(10, now), s(11, uuid()),
        v(13, device), v(14, tick()), v(15, SCHEMA), s(17, [s(1, canvas), s(2, stamp(1))])])]);
      const records = [];
      for (const g of page) for (const st of g) {
        if (!st.length) continue;
        const sid = uuid(), st0 = stamp(2);
        records.push(
          [s(1, sid), s(2, st0), v(8, device), v(9, seq++), v(14, DJB2_EMPTY), v(16, SCHEMA)],
          [s(7, [s(1, sid), s(2, strokeBlob(strokeCmds(st), o.pen * U)), s(4, rgba(ink)), s(6, ''), s(7, [s(1, stamp(0))]), s(9, ''), s(15, st0), s(20, ''), v(21, SCHEMA)])],
        );
      }
      notes.push([nid, records]);
    }
    // Suchindex für den Anhang
    for (const { aid } of atts) events.push([s(1, aid), s(105, [s(2, did), s(3, aid), d(10, now), s(11, uuid()), v(13, device), v(14, tick()), v(15, SCHEMA)])]);
    return zip([
      ['document.info.pb', new Uint8Array()],
      ['index.search.pb', delimited(atts.map(({ aid }) => [s(1, aid), s(2, `search/${aid}`), v(3, 1)]))],
      ['index.notes.pb', delimited(notes.map(([nid]) => [s(1, nid), s(2, `notes/${nid}`)]))],
      ...atts.map(({ aid }) => [`search/${aid}`, Uint8Array.from([4, 0x10, 1, 0x1a, 0])]),
      ...notes.map(([nid, records]) => [`notes/${nid}`, delimited(records)]),
      ['index.events.pb', delimited(events)],
      ...(thumb ? [['thumbnail.jpg', thumb]] : []),
      ['index.attachments.pb', delimited(atts.map(({ aid, fileId }) => [s(1, aid), s(2, `attachments/${fileId}`)]))],
      ...atts.map(({ fileId, pdf }) => [`attachments/${fileId}`, pdf]),
      ['schema.pb', encode([v(1, SCHEMA)])],
    ]);
  }
  return { build };
})();

// Douglas-Peucker (mm)
function simplify(pts, tol = 0.02) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const dd = len > 1e-9 ? Math.abs(dx * (ay - pts[i][1]) - dy * (ax - pts[i][0])) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
      if (dd > max) { max = dd; idx = i; }
    }
    if (max > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}


// ---------- Limit für Text in Handschrift ----------
// Speichern geht nur mit Konto: 2-mal gratis, danach 24 Stunden Pause; mit Abo unbegrenzt. Jedes Speichern zählt, auch derselbe Text noch einmal.
// Zuerst zählt der Dienst (/zettel) und sagt Ja, erst dann gibt saveFile() die Datei heraus. Ohne Internet geht es also nicht; wer abbricht, bekommt es zurück.
// Konten mit Benutzername teilen sich die 2 je Internetanschluss (zählt der Dienst) und je Gerät (hier): Neue Konten bringen also nichts. Mit Google zählt nur das eigene Konto.
// In der Vorschau steht „Schriftly“ quer über dem Blatt (gegen Bildschirmfotos), nie in der Datei. LIMIT_AN = false schaltet alles ab.
const LIMIT_AN = true, LIMIT_N = 2, LIMIT_ZEIT = 864e5, LIMIT_KEY = 'schriftlytest.limit';
let limitKonto = null, limitLaeuft = null, limitNachLogin = false; // Stand aus dem Konto { name, rest, bis, netz }
let limitFrei = null; // gerade wird gespeichert: { id, name, ja: Zusage des Dienstes }
const limitGilt = () => LIMIT_AN && !hatAbo();
const limitText = () => S.mode === 'text' && limitGilt();
const mitName = name => !String(name || '').includes(':'); // Google- und Apple-Konten heißen „google:…“
// Merkzettel auf diesem Gerät, nur für Konten mit Benutzername: { l: [{ id, t, k: Konto }], bis }
function limitGeraet() {
  const z = store.get(LIMIT_KEY), jetzt = Date.now(), l = (Array.isArray(z?.l) ? z.l : []).filter(x => x && x.id && mitName(x.k));
  if (l.length >= LIMIT_N && z.bis > jetzt && z.bis <= jetzt + LIMIT_ZEIT) return { l, bis: z.bis };
  return { l: z?.bis && z.bis <= jetzt ? [] : l.filter(x => Math.abs(jetzt - x.t) < LIMIT_ZEIT), bis: 0 };
}
// fremd: Dieses Konto hätte noch welche, aber am Internetanschluss oder auf diesem Gerät sind sie verbraucht
function limitStand() {
  const g = konto && mitName(konto.name) ? limitGeraet() : { l: [], bis: 0 }, k = konto && limitKonto?.name === konto.name ? limitKonto : null, hier = g.l.length >= LIMIT_N;
  return { rest: Math.max(0, Math.min(LIMIT_N - g.l.length, k ? k.rest : LIMIT_N)), bis: Math.max(g.bis, k?.bis || 0), fremd: !!k?.netz || hier && g.l.filter(x => x.k === konto.name).length < LIMIT_N };
}
const limitZu = () => limitText() && (!konto || !limitFrei && !limitStand().rest);
const limitNeu = (name, d) => { limitKonto = { name, rest: d.rest, bis: d.bis, netz: d.netz }; };
// Stand aus dem Konto holen. Mit Abo wird nur gefragt, ob es noch gilt: Ein gesperrter Code wirkt so auch auf einer Seite, die schon lange offen ist.
function limitHolen() {
  if (!LIMIT_AN || !konto) return Promise.resolve();
  const name = konto.name;
  return limitLaeuft ||= (async () => {
    try {
      const d = await kontoApi('/zettel');
      if (konto?.name === name) {
        if (!d.abo) limitNeu(name, d);
        if (!!d.abo !== hatAbo()) { konto.abo = !!d.abo; store.set('schriftlytest.konto', konto); setTimeout(aboUpd); if ($('konto').classList.contains('open') && $('kOut')) kontoView('me'); }
      }
    } catch { }
    limitLaeuft = null; limitUpd();
  })();
}
// Vor dem Speichern fragen. Kommt keine Antwort an, ein zweites Mal (dieselbe Nummer zählt nur einmal).
function limitFragen() {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), x => x.toString(16).padStart(2, '0')).join(''), name = konto.name;
  const frage = () => kontoApi('/zettel', { method: 'POST', body: JSON.stringify({ id }) });
  const ja = frage().catch(e => { if (!konto) throw e; return new Promise(r => setTimeout(r, 400)).then(frage); }).then(d => {
    if (d.abo) return true;
    limitNeu(name, d);
    if (d.ok && mitName(name)) { const g = limitGeraet(); g.l.push({ id, t: Date.now(), k: name }); if (g.l.length >= LIMIT_N) g.bis = Date.now() + LIMIT_ZEIT; store.set(LIMIT_KEY, g); }
    return !!d.ok;
  });
  ja.catch(() => { }); limitFrei = { id, name, ja };
}
// Doch nichts gespeichert (abgebrochen oder Fehler): zurückgeben
function limitZurueck() {
  const f = limitFrei; limitFrei = null; limitUpd();
  if (f && konto?.name === f.name) f.ja.catch(() => true).then(ja => ja && kontoApi('/zettel', { method: 'POST', body: JSON.stringify({ id: f.id, zurueck: true }) })).then(d => {
    if (!d || d.abo) return;
    limitNeu(f.name, d);
    if (d.ok) { const g = limitGeraet(); store.set(LIMIT_KEY, { l: g.l.filter(x => x.id !== f.id), bis: 0 }); }
    limitUpd();
  }).catch(() => { });
}
// Zeile beim Speichern-Knopf und Speichern-Fenster auf den neuesten Stand bringen
function limitUpd() {
  if (!$('limitZ') || limitFrei) return; // während des Speicherns nichts umschalten
  const an = limitText(), zu = limitZu(), s = an && konto ? limitStand() : null, d = s && new Date(s.bis);
  const wann = zu && s ? `${d.toDateString() === new Date().toDateString() ? 'heute' : 'morgen'} um ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : '';
  $('exportVeil').classList.toggle('voll', zu); $('xLimit').hidden = !an || zu; $('xVoll').hidden = !zu; $('limitZ').hidden = !an; $('limitZ').classList.toggle('leer', !!wann);
  if (!an) return;
  $('xGoogle').hidden = !(zu && s?.fremd);
  $('limitZ').innerHTML = !konto ? `<b>${LIMIT_N}× gratis speichern</b> mit kostenlosem Konto, danach 24 Stunden Pause` : zu ? `<b>Gratis-Speichern verbraucht.</b> Weiter geht es ${wann}.` : `<b>Noch ${s.rest}× gratis speichern</b>, danach 24 Stunden Pause`;
  $('xLogin').hidden = $('xLogin2').hidden = !!konto; $('xAbo').hidden = $('xVollA').hidden = !konto;
  $('xVollT').textContent = konto ? 'Gratis-Speichern verbraucht' : 'Zum Speichern anmelden';
  $('xVollP').textContent = konto ? s.fremd ? `In diesem WLAN oder auf diesem Gerät wurde schon ${LIMIT_N}-mal gratis gespeichert. Mit Google hast du immer deine eigenen ${LIMIT_N}. Ohne Google geht es ${wann} weiter.` : `Du hast ${LIMIT_N}-mal gespeichert. Gratis geht es ${wann} weiter.` : 'Das Konto ist kostenlos. Dein Text bleibt hier stehen.';
  if (s && !zu) $('xLimit').textContent = 'In der Datei steht kein „Schriftly“ auf dem Blatt.';
}
// „Schriftly“ schräg über die Vorschau
function wasserzeichen(cv) {
  const c = cv.getContext('2d'), w = cv.width, g = w * 0.055;
  c.save(); c.font = `700 ${g}px -apple-system, "Segoe UI", Inter, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(125,130,150,.3)';
  c.translate(w / 2, cv.height / 2); c.rotate(-Math.PI / 7);
  for (let i = -8; i <= 8; i++) for (let k = -3; k <= 3; k++) c.fillText('Schriftly', (k + (i % 2 ? 0.5 : 0)) * w * 0.42, i * w * 0.135);
  c.restore();
}

// ---------- Export ----------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function status(html) { const el = $('status'); el.innerHTML = html; el.classList.add('show'); }
let toastT = 0;
function toast(text) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.innerHTML = '<i aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i>' + esc(text);
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
}
function report(r, kind) {
  if (r.ok || r.code === 'limit') { limitFrei = null; limitUpd(); } else if (!r.retry) limitZurueck(); // bei „Teilen“ gilt die Zusage weiter
  if (r.ok) { $('closeExport').textContent = 'Fertig'; toast(r.shared ? 'Geteilt' : 'Gespeichert'); nutzerZaehlen(); sterneFragen(); melden({ art: 'datei', k: (S.mode === 'blatt' ? 'blatt:' : 'text:') + (kind === 'gn' ? 'goodnotes' : kind) }); }
  else if (!['declined', 'cancelled', 'again', 'limit', 'offline'].includes(r.code)) fehlerMelden('Speichern: ' + r.code);
  if (r.ok && r.renamed) return status(`<b>Gespeichert als „${esc(r.name)}“.</b> Claude lässt beim Speichern die Endung .goodnotes nicht zu, deshalb hängt hinten „.zip“ dran. So öffnest du sie in GoodNotes:<ol><li>Dateien-App öffnen, die Datei lange drücken, <b>Umbenennen</b>.</li><li>„.zip“ am Ende löschen, sodass sie auf <b>.goodnotes</b> endet. Siehst du keine Endungen, schalte sie in den Darstellungsoptionen der Dateien-App ein („Alle Endungen einblenden“).</li><li>Datei antippen → GoodNotes öffnet sie.</li></ol>Auf deiner eigenen Webseite entfällt das, dort kommt direkt eine .goodnotes-Datei heraus.`);
  if (r.ok) {
    if (kind === 'gn') return status(r.shared ? '<b>Fertig.</b> Wenn du im Teilen-Menü GoodNotes gewählt hast, liegt das Dokument jetzt dort.' : `<b>Gespeichert: „${esc(r.name)}“.</b> In GoodNotes: <b>+</b> → <b>Importieren</b> und die Datei wählen – oder in der Dateien-App antippen.`);
    if (kind === 'pdf') return status(`<b>Gespeichert: „${esc(r.name)}“.</b> In Notes Plus, Notability oder PDF Expert über <b>Importieren</b> öffnen. Ob die Buchstaben dort radierbar sind, hängt von der App ab.`);
    return status(`<b>Gespeichert: „${esc(r.name)}“.</b>`);
  }
  const msg = {
    declined: 'Abgebrochen – es wurde nichts gespeichert.',
    rate_limited: 'Gerade ist noch eine Speichern-Abfrage offen. Kurz warten und noch einmal tippen.',
    host_unavailable: 'Die Claude-App kann an dieser Stelle keine Dateien speichern. Öffne die Seite im Browser oder am Computer.',
    unavailable: 'Über diesen Link kann Schriftly leider keine Dateien speichern (das ist eine Grenze der Vorschau, in der die Seite gerade läuft). Auf der eigenen Webseite von Schriftly klappt es.',
    again: 'Die Datei ist fertig. Tippe noch einmal, um sie zu teilen.',
    limit: 'Gratis-Speichern ist gerade verbraucht.',
    offline: 'Zum Speichern braucht Schriftly kurz Internet. Prüf deine Verbindung und tippe noch einmal.',
  }[r.code] || `Das Speichern hat nicht geklappt (Code: ${esc(r.code)}). Versuch es noch einmal oder nimm das PDF.`;
  status(msg + (r.retry ? ' <button class="primary" id="retry" type="button">Teilen</button>' : ''));
  if (r.retry) $('retry').onclick = async () => { report(await r.retry() || { ok: false, code: 'declined' }, kind); };
}
let busy = false;
// Steht auf dem Blatt noch gar nichts? Dann nicht speichern, es würde sonst vom Gratis-Speichern abgehen
const blattLeer = () => S.mode === 'text' && !!F && !layout(S).some(seite => seite.some(z => z.length));
async function run(btn, job) {
  if (busy || S.mode === 'blatt' && !darfBlatt() || blattLeer()) return;
  busy = true; btn.disabled = true;
  if (limitLaeuft) await Promise.race([limitLaeuft, new Promise(r => setTimeout(r, 2500))]);
  if (limitZu()) { busy = false; btn.disabled = false; return limitUpd(); }
  const b = btn.querySelector('b'), old = b.textContent;
  b.textContent = 'Wird erstellt …';
  if (limitFrei) limitZurueck(); // vorher „Teilen“ nicht mehr angetippt
  if (limitText()) limitFragen();
  try { await job(); }
  catch (e) { limitZurueck(); console.error(e); status('Da ist etwas schiefgegangen: ' + esc(e?.message || e)); }
  finally { busy = false; btn.disabled = false; b.textContent = old; }
}
async function exportGoodnotes() {
  if (S.mode === 'blatt') {
    if (wsNeedSheet()) return;
    const ink = wsInk(), bgs = await wsBackgrounds(), papers = [];
    for (const bg of bgs) papers.push({ pdf: new Uint8Array(await (await buildPdf([[]], S, { lines: true, ink: 'none', plain: true, bg: [bg] })).arrayBuffer()), w: bg.w, h: bg.h });
    const tc = document.createElement('canvas');
    tc.width = 353; tc.height = Math.round(353 * WS.pages[0].h / WS.pages[0].w);
    wsRender(tc, 0);
    const thumb = new Uint8Array(await (await new Promise(r => tc.toBlob(r, 'image/jpeg', 0.8))).arrayBuffer());
    const name = baseName() + '.goodnotes';
    return report(await saveFile(name, new Blob([GN.build(ink, S, papers, baseName(), thumb)], { type: 'application/octet-stream' }), name + '.zip'), 'gn');
  }
  const pages = layout(S);
  const paper = new Uint8Array(await (await buildPdf([[]], S, { lines: true, ink: 'none', plain: true })).arrayBuffer());
  const tc = document.createElement('canvas');
  tc.width = 353; tc.height = Math.round(353 * PH / PW);
  renderPage(tc, pages[0], S, true);
  const thumb = new Uint8Array(await (await new Promise(r => tc.toBlob(r, 'image/jpeg', 0.8))).arrayBuffer());
  const data = GN.build(pages, S, [{ pdf: paper, w: PW, h: PH }], baseName(), thumb);
  const name = baseName() + '.goodnotes';
  report(await saveFile(name, new Blob([data], { type: 'application/octet-stream' }), name + '.zip'), 'gn');
}
async function exportPdf() {
  if (S.mode === 'blatt') {
    if (wsNeedSheet()) return;
    const blob = await buildPdf(wsInk(), S, { lines: S.withPaper, ink: S.annot ? 'annot' : 'content', bg: await wsBackgrounds() });
    return report(await saveFile(baseName() + '.pdf', blob), 'pdf');
  }
  const blob = await buildPdf(layout(S), S, { lines: S.withPaper, ink: S.annot ? 'annot' : 'content' });
  report(await saveFile(baseName() + '.pdf', blob), 'pdf');
}
async function exportPng() {
  const blatt = S.mode === 'blatt';
  if (blatt && wsNeedSheet()) return;
  const pages = blatt ? WS.pages : layout(S), files = [];
  for (const [i, pg] of pages.entries()) {
    const cv = document.createElement('canvas');
    // 200 dpi
    const w = blatt ? pg.w : PW, h = blatt ? pg.h : PH;
    cv.width = Math.round(w / 25.4 * 200); cv.height = Math.round(h / 25.4 * 200);
    if (blatt) wsRender(cv, i); else renderPage(cv, pg, S, true);
    const b = await new Promise(r => cv.toBlob(r, 'image/png'));
    files.push([`${baseName()}${pages.length > 1 ? ' ' + (i + 1) : ''}.png`, new Uint8Array(await b.arrayBuffer())]);
    cv.width = cv.height = 0;
  }
  const r = files.length === 1
    ? await saveFile(files[0][0], new Blob([files[0][1]], { type: 'image/png' }))
    : await saveFile(baseName() + ' Bilder.zip', new Blob([zip(files)], { type: 'application/zip' }));
  report(r, 'png');
}

// ---------- Arbeitsblatt ausfüllen ----------
// Ein hochgeladenes PDF oder Foto wird das Papier. Auf jede Stelle kann man tippen und dort ein Textfeld anlegen,
// das in Handschrift erscheint. Felder in mm ab oben links der jeweiligen Seite: { id, page, x, y, w, h, size, text, seed }.
// Gespeichert wird alles im Browser (IndexedDB „schriftlytest“), nichts wird hochgeladen.
const WS = { name: '', pages: [], fields: [], sel: null };
const WS_MAX_PAGES = 30, WS_DPI = 200;
const idb = (() => {
  let db = null;
  const open = () => db ||= new Promise((res, rej) => {
    const r = indexedDB.open('schriftlytest', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('blatt');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => { const t = d.transaction('blatt', mode), q = fn(t.objectStore('blatt')); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); });
  };
  return { get: k => tx('readonly', st => st.get(k)).catch(() => null), set: (k, v) => tx('readwrite', st => st.put(v, k)).catch(() => { }) };
})();
// ---------- Rückgängig ----------
// Je Modus ein Stapel früherer Zustände (Text bzw. Felder des Arbeitsblatts). Tippen wird zu Schritten gebündelt.
const HIST = { text: [], blatt: [] }, lastSnap = { text: null, blatt: null };
let histT = 0;
const snapOf = mode => mode === 'text' ? S.text : JSON.stringify(WS.fields);
function snapNow(mode) {
  const cur = snapOf(mode);
  if (lastSnap[mode] === null) lastSnap[mode] = cur;
  else if (cur !== lastSnap[mode]) { HIST[mode].push(lastSnap[mode]); if (HIST[mode].length > 80) HIST[mode].shift(); lastSnap[mode] = cur; }
  undoUpd();
}
function histReset(mode) { HIST[mode] = []; lastSnap[mode] = snapOf(mode); undoUpd(); }
function undoUpd() { const b = $('undoBtn'); if (b) b.disabled = !HIST[S.mode === 'blatt' ? 'blatt' : 'text'].length; }
// Text: vor einer Änderung per Knopf (Leeren, Einfügen …) den Stand sichern
function textBefore() { clearTimeout(histT); snapNow('text'); }
function undo() {
  const mode = S.mode === 'blatt' ? 'blatt' : 'text';
  if (mode === 'text') textBefore(); else { clearTimeout(wsSaveT); snapNow('blatt'); }
  const prev = HIST[mode].pop();
  if (prev == null) return undoUpd();
  lastSnap[mode] = prev;
  if (mode === 'text') { S.text = prev; $('txt').value = prev; schedule(); }
  else { WS.fields = JSON.parse(prev); WS.sel = null; wsEditState(null); idb.set('felder', WS.fields); renderAll(); }
  undoUpd();
}
let wsSaveT = 0;
const wsSave = () => { clearTimeout(wsSaveT); wsSaveT = setTimeout(() => { snapNow('blatt'); idb.set('felder', WS.fields); }, 400); };
// Seite wird verlassen oder neu geladen: letzte Änderungen noch sichern
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && WS.pages.length) idb.set('felder', WS.fields); });
const loadImg = blob => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Bild lässt sich nicht öffnen')); im.src = URL.createObjectURL(blob); });
const canvasJpeg = cv => new Promise(r => cv.toBlob(r, 'image/jpeg', 0.88));
// Jede Seite wird genau A4 wie in GoodNotes (hoch oder quer, je nach Vorlage); das Blatt wird mittig eingepasst.
async function a4Page(src, sw, sh) {
  const F = FORMATS[S.format] || FORMATS.a4, land = sw > sh, w = land ? F.h : F.w, h = land ? F.w : F.h;
  const [cv, ctx] = whiteCanvas(Math.round(w / 25.4 * WS_DPI), Math.round(h / 25.4 * WS_DPI));
  const sc = Math.min(cv.width / sw, cv.height / sh), dw = sw * sc, dh = sh * sc;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
  const blob = await canvasJpeg(cv);
  const page = { w, h, iw: cv.width, ih: cv.height, blob, img: await loadImg(blob) };
  cv.width = cv.height = 0;
  return page;
}
function whiteCanvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  return [cv, ctx];
}
let pdfjs = null;
async function pdfPages(file, progress) {
  if (!pdfjs) {
    pdfjs = await import('./pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', document.baseURI).href;
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: 'pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: 'pdfjs/standard_fonts/', isEvalSupported: false }).promise;
  const out = [], n = Math.min(doc.numPages, WS_MAX_PAGES);
  for (let i = 1; i <= n; i++) {
    progress(`Seite ${i} von ${n} wird gelesen …`);
    const pg = await doc.getPage(i), vp1 = pg.getViewport({ scale: 1 });
    // so groß rendern, wie die Seite später auf A4 erscheint (200 dpi)
    const F = FORMATS[S.format] || FORMATS.a4, land = vp1.width > vp1.height, aw = (land ? F.h : F.w) * PT, ah = (land ? F.w : F.h) * PT;
    const vp = pg.getViewport({ scale: WS_DPI / 72 * Math.min(aw / vp1.width, ah / vp1.height) });
    const [cv, ctx] = whiteCanvas(Math.round(vp.width), Math.round(vp.height));
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    const page = await a4Page(cv, cv.width, cv.height);
    // gedruckter Text mit seiner Lage in mm (hilft der KI beim Lesen, siehe kiText)
    try {
      const f = Math.min(page.w / vp1.width, page.h / vp1.height), ox = (page.w - vp1.width * f) / 2, oy = (page.h - vp1.height * f) / 2;
      page.items = (await pg.getTextContent()).items.filter(t => t.str.trim()).slice(0, 3000).map(t => { const m = pdfjs.Util.transform(vp1.transform, t.transform); return { s: t.str, x: ox + m[4] * f, y: oy + m[5] * f, w: t.width * f, h: Math.hypot(m[2], m[3]) * f }; });
    } catch { }
    out.push(page);
    cv.width = cv.height = 0;
  }
  doc.destroy();
  return { pages: out, cut: doc.numPages > n };
}
// ---------- Foto gerade richten ----------
// Sucht das helle Blatt im Foto (größte helle Fläche), nimmt seine vier Ecken, zieht es per
// Perspektive gerade auf die Seitengröße und gleicht ungleichmäßiges Licht aus („wie gescannt“).
function findPaper(src, sw, sh) {
  const sc = Math.min(1, 360 / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * sc)), h = Math.max(8, Math.round(sh * sc));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data; cv.width = cv.height = 0;
  const g = new Uint8Array(w * h), hist = new Array(256).fill(0);
  for (let i = 0; i < w * h; i++) { const v = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) | 0; g[i] = v; hist[v]++; }
  // Schwelle nach Otsu
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = w * h - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } }
  // größte zusammenhängende helle Fläche
  const lab = new Int32Array(w * h), st = [];
  let bestN = 0, bestL = 0, L = 0;
  for (let i = 0; i < w * h; i++) {
    if (lab[i] || g[i] <= thr) continue;
    L++; let n = 0; st.push(i); lab[i] = L;
    while (st.length) {
      const j = st.pop(), x = j % w, y = (j - x) / w; n++;
      for (const k of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1]) if (k >= 0 && !lab[k] && g[k] > thr) { lab[k] = L; st.push(k); }
    }
    if (n > bestN) { bestN = n; bestL = L; }
  }
  // Blatt muss deutlich da sein, aber nicht schon das ganze Bild füllen (dann ist es ein Scan)
  if (bestN < w * h * 0.15 || bestN > w * h * 0.9) return null;
  let tl, tr, br, bl, a = Infinity, b = -Infinity, c = -Infinity, d = Infinity;
  for (let i = 0; i < w * h; i++) {
    if (lab[i] !== bestL) continue;
    const x = i % w, y = (i - x) / w;
    if (x + y < a) { a = x + y; tl = [x, y]; } if (x + y > b) { b = x + y; br = [x, y]; }
    if (x - y > c) { c = x - y; tr = [x, y]; } if (x - y < d) { d = x - y; bl = [x, y]; }
  }
  const q = [tl, tr, br, bl];
  // Prüfen: Viereck ohne Knick, Winkel ungefähr rechtwinklig, Fläche passt zur hellen Fläche
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const [p0, p1, p2] = [q[(i + 3) % 4], q[i], q[(i + 1) % 4]];
    const v1 = [p0[0] - p1[0], p0[1] - p1[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
    if (Math.abs(cos) > 0.5) return null;
    area += p1[0] * p2[1] - p2[0] * p1[1];
  }
  if (Math.abs(area) / 2 < bestN * 0.85) return null;
  return q.map(([x, y]) => [(x + 0.5) / sc, (y + 0.5) / sc]);
}
// Homographie: bildet die Ecken des Ziels (0,0)…(W,H) auf die Ecken im Foto ab
function homography(W, H, q) {
  const from = [[0, 0], [W, 0], [W, H], [0, H]], A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) { // Gauß-Elimination
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[8] / r[i]).concat(1);
}
async function straightenPhoto(im, sw, sh) {
  const q = findPaper(im, sw, sh);
  if (!q) return null;
  // Seitenverhältnis des Blatts: passt es ungefähr zur gewählten Seitengröße, genau diese nehmen
  const top = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), bot = Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]);
  const lef = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), rig = Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]);
  const F = FORMATS[S.format] || FORMATS.a4, land = (top + bot) > (lef + rig);
  const pw = land ? F.h : F.w, ph = land ? F.w : F.h;
  let ratio = (lef + rig) / (top + bot);
  if (Math.abs(ratio / (ph / pw) - 1) < 0.2) ratio = ph / pw;
  const W = Math.round(pw / 25.4 * WS_DPI), H = Math.round(W * ratio);
  // Foto höchstens 2600 px groß einlesen
  const k = Math.min(1, 2600 / Math.max(sw, sh)), iw = Math.round(sw * k), ih = Math.round(sh * k);
  const [scv, sctx] = whiteCanvas(iw, ih);
  sctx.drawImage(im, 0, 0, iw, ih);
  const s = sctx.getImageData(0, 0, iw, ih).data; scv.width = scv.height = 0;
  const m = homography(W, H, q.map(([x, y]) => [x * k, y * k]));
  const [cv, ctx] = whiteCanvas(W, H);
  const out = ctx.createImageData(W, H), o = out.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const z = m[6] * x + m[7] * y + 1, u = (m[0] * x + m[1] * y + m[2]) / z, v = (m[3] * x + m[4] * y + m[5]) / z;
    const x0 = Math.min(iw - 2, Math.max(0, u | 0)), y0 = Math.min(ih - 2, Math.max(0, v | 0)), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
    const i = (y0 * iw + x0) * 4, j = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) o[j + c] = (s[i + c] * (1 - fx) + s[i + 4 + c] * fx) * (1 - fy) + (s[i + iw * 4 + c] * (1 - fx) + s[i + iw * 4 + 4 + c] * fx) * fy;
    o[j + 3] = 255;
  }
  // Licht ausgleichen: Hintergrund (ohne Schrift) grob schätzen und herausrechnen
  const bw = Math.max(4, Math.round(W / 24)), bh = Math.max(4, Math.round(H / 24));
  ctx.putImageData(out, 0, 0);
  const [bcv, bctx] = whiteCanvas(bw, bh);
  bctx.drawImage(cv, 0, 0, bw, bh);
  const bd = bctx.getImageData(0, 0, bw, bh), b0 = bd.data.slice(), b1 = bd.data;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) for (let c = 0; c < 3; c++) {
    let mx = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = Math.min(bw - 1, Math.max(0, x + dx)), yy = Math.min(bh - 1, Math.max(0, y + dy)); mx = Math.max(mx, b0[(yy * bw + xx) * 4 + c]); }
    b1[(y * bw + x) * 4 + c] = mx;
  }
  bctx.putImageData(bd, 0, 0);
  const [gcv, gctx] = whiteCanvas(W, H);
  gctx.imageSmoothingQuality = 'high';
  gctx.drawImage(bcv, 0, 0, W, H);
  const bg = gctx.getImageData(0, 0, W, H).data;
  bcv.width = bcv.height = gcv.width = gcv.height = 0;
  for (let i = 0; i < o.length; i += 4) for (let c = 0; c < 3; c++) {
    const v = o[i + c] / Math.max(40, bg[i + c]) * 255;
    o[i + c] = v > 232 ? 255 : v; // fast weiß → weiß
  }
  ctx.putImageData(out, 0, 0);
  return cv;
}
// Foto: gerade gerichtet (wenn ein Blatt erkannt wird), sonst nur auf die Seite eingepasst
async function photoPage(file, raw) {
  const im = await loadImg(file);
  const flat = raw ? null : await straightenPhoto(im, im.naturalWidth, im.naturalHeight).catch(e => (console.warn(e), null));
  const page = flat ? await a4Page(flat, flat.width, flat.height) : await a4Page(im, im.naturalWidth, im.naturalHeight);
  if (flat) { page.flat = true; flat.width = flat.height = 0; }
  URL.revokeObjectURL(im.src);
  return page;
}
let wsLastPhoto = null;
const wsSag = t => { $('wsInfo').textContent = t; $('wsInfo').hidden = !t; };
async function wsUpload(file, raw = false) {
  if (!file || !darfBlatt()) return;
  const info = $('wsInfo'), say = t => { for (const el of [info, $('wsInfo2')]) { el.textContent = t; el.hidden = !t; } };
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!pdf && !/^image\//.test(file.type) && !/\.(jpe?g|png|heic|heif|webp|gif)$/i.test(file.name)) return say('Bitte ein PDF oder ein Foto wählen.');
  say('Arbeitsblatt wird geladen …');
  try {
    const r = pdf ? await pdfPages(file, say) : { pages: [await photoPage(file, raw)] };
    wsLastPhoto = pdf ? null : file;
    if (!r.pages.length) return say('In diesem PDF sind keine Seiten.');
    WS.name = file.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 40) || 'Arbeitsblatt';
    $('wsKiInfo').hidden = $('wsKiSave').hidden = $('wsAutoInfo').hidden = true;
    WS.pages = r.pages; WS.fields = []; WS.sel = null; pageNo = 0; wsEditState(null); histReset('blatt');
    idb.set('seiten', { name: WS.name, pages: WS.pages.map(({ img, ...p }) => p) });
    idb.set('felder', []);
    say(r.cut ? `Es werden nur die ersten ${WS_MAX_PAGES} Seiten gezeigt.` : '');
    if (r.pages[0].flat) { info.innerHTML = 'Foto wurde gerade gerichtet und aufgehellt. <button type="button" class="linkbtn" id="wsRaw">Original verwenden</button>'; info.hidden = false; $('wsRaw').onclick = () => wsUpload(wsLastPhoto, true); }
    wsPanel(); renderAll();
  } catch (e) {
    console.error(e);
    say('Das Arbeitsblatt ließ sich nicht öffnen. ' + (pdf ? 'Ist das PDF vielleicht mit einem Passwort geschützt?' : 'Versuch es mit einem anderen Foto (JPG oder PNG).'));
  }
}
async function wsRestore() {
  const [saved, fields] = await Promise.all([idb.get('seiten'), idb.get('felder')]);
  if (!saved?.pages?.length) return;
  try {
    WS.pages = await Promise.all(saved.pages.map(async p => ({ ...p, img: await loadImg(p.blob) })));
    WS.name = saved.name || 'Arbeitsblatt';
    WS.fields = Array.isArray(fields) ? fields.filter(f => f && f.page < WS.pages.length) : [];
  } catch { WS.pages = []; }
  histReset('blatt');
}

// ---------- Arbeitsblatt: Schreibstellen erkennen und Antworten verteilen ----------
// Sucht waagerechte Linien, über denen frei ist (Schreiblinien, Lücken „______“), und fasst untereinanderliegende
// zu Blöcken zusammen. Ergebnis je Seite: [{ x0, x1, lines: [y…], step }] in mm.
function wsSpots(pg) {
  if (pg.spots) return pg.spots;
  const sc = Math.min(1, 1240 / pg.iw), W = Math.round(pg.iw * sc), H = Math.round(pg.ih * sc), k = pg.w / W;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(pg.img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data; cv.width = cv.height = 0;
  const dark = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) dark[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) < 200 ? 1 : 0;
  const minLen = 8 / k, minSeg = 3 / k; // Linien mindestens 8 mm lang (kurze Lücken im Text)
  // 1. Waagerechte Stücke je Pixelzeile; leicht schräge Linien (Foto) bestehen aus versetzten Stücken
  //    in benachbarten Zeilen – die werden zu einer Linie verkettet.
  const lines = [];
  let active = [];
  for (let y = 0; y < H; y++) {
    active = active.filter(l => y - l.last <= 2);
    let x0 = -1, gap = 0;
    for (let x = 0; x <= W; x++) {
      const d = x < W && dark[y * W + x];
      if (d) { if (x0 < 0) x0 = x; gap = 0; continue; }
      if (x0 < 0 || ++gap <= 3) continue;
      const x1 = x - gap;
      if (x1 - x0 >= minSeg) {
        const l = active.find(l => x0 <= l.x1 + 4 && x1 >= l.x0 - 4);
        if (l) { l.x0 = Math.min(l.x0, x0); l.x1 = Math.max(l.x1, x1); l.y1 = y; l.last = y; l.n += x1 - x0; l.sy += (x1 - x0) * y; }
        else { const nl = { y0: y, y1: y, last: y, x0, x1, n: x1 - x0, sy: (x1 - x0) * y }; lines.push(nl); active.push(nl); }
      }
      x0 = -1; gap = 0;
    }
  }
  // Punkte mit Abstand („. . . . .“): viele kleine, frei stehende Punkte in gleichem Abstand sind auch eine Schreiblinie
  const frei = (x0, x1, y) => { if (y < 0 || y >= H) return true; for (let x = Math.max(0, x0 - 1); x <= Math.min(W - 1, x1 + 1); x++) if (dark[y * W + x]) return false; return true; };
  const hoch = Math.max(3, Math.round(0.9 / k));
  for (let y = hoch; y < H - hoch; y++) {
    let dots = [], x0 = -1;
    const ende = () => {
      if (dots.length >= 10 && dots.at(-1)[1] - dots[0][0] >= 15 / k) {
        const a = dots[0][0], e = dots.at(-1)[1];
        if (!lines.some(l => Math.abs(l.y0 - y) <= hoch + 2 && Math.min(l.x1, e) - Math.max(l.x0, a) > 0.5 * (e - a))) lines.push({ y0: y, y1: y, last: y, x0: a, x1: e, n: e - a, sy: (e - a) * y });
      }
      dots = [];
    };
    for (let x = 0; x <= W; x++) {
      const d = x < W && dark[y * W + x];
      if (d) { if (x0 < 0) x0 = x; continue; }
      if (x0 < 0) continue;
      const x1 = x - 1, l = dots.at(-1), g = l ? x0 - l[1] : 0;
      if ((x1 - x0) * k > 0.9 || !frei(x0, x1, y - hoch) || !frei(x0, x1, y + hoch)) ende();
      else { if (l && (g * k > 2.8 || dots.length > 1 && Math.abs(g - dots.g) > Math.max(2, dots.g * 0.5))) ende(); if (dots.length) dots.g = dots.length > 1 ? (dots.g * 3 + g) / 4 : g; dots.push([x0, x1]); }
      x0 = -1;
    }
    ende();
  }
  lines.sort((a, b) => a.y0 - b.y0);
  // Im schiefen Foto zerfällt eine Linie manchmal in Stücke, die sich überlappen oder fast berühren: wieder zusammensetzen
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    if (b.y0 > a.y1 + 3) { if (b.y0 > a.y1 + 40) break; continue; }
    // (nur lange Stücke: kurze sind meist Buchstaben neben einer Punktlinie)
    if (b.x1 - b.x0 < minLen || a.x1 - a.x0 < minLen || b.x0 > a.x1 + 4 || b.x1 < a.x0 - 4 || Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.7 * Math.min(a.x1 - a.x0, b.x1 - b.x0) && b.y0 > a.y1) continue;
    if (Math.max(a.y1, b.y1) - Math.min(a.y0, b.y0) > (Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0)) * 0.04 + 0.75 / k) continue;
    a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.n += b.n; a.sy += b.sy;
    lines.splice(j, 1); j = i;
  }
  const darkIn = (x0, x1, y0, y1) => { let n = 0, t = 0; for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { t++; n += dark[y * W + x]; } return t ? n / t : 1; };
  const free = [];
  for (const l of lines) {
    // dünn genug (Dicke = dunkle Pixel je Spalte), lang genug, höchstens leicht schräg
    if (l.x1 - l.x0 < minLen || l.n / (l.x1 - l.x0) > 0.75 / k || l.y1 - l.y0 > (l.x1 - l.x0) * 0.04 + 0.75 / k) continue;
    // Platz darüber frei? Wie hoch ist der freie Raum (höchstens 12 mm)?
    let room = 0;
    const step = Math.max(1, Math.round(1 / k));
    for (let h = 2; (h + step) * k <= 12; h += step) { if (darkIn(l.x0 + 2, l.x1 - 2, l.y0 - h - step, l.y0 - h) > 0.004) break; room = h + step; }
    if (room * k < 4.5) {
      // Beschriftungen direkt auf der Linie („Name: ____ Klasse: ____“): freie Stücke dazwischen einzeln nehmen
      if ((l.x1 - l.x0) * k < 40) continue;
      // Rand einer Tabelle oder eines Kastens (senkrechte Linie am Ende nach oben oder unten) ist keine Schreiblinie
      const side = x => darkIn(x - 2, x + 3, l.y1 + 2, l.y1 + Math.round(4 / k)) > 0.15 || darkIn(x - 2, x + 3, l.y0 - Math.round(4 / k), l.y0 - 2) > 0.15;
      if (side(l.x0) || side(l.x1)) continue;
      const band = Math.round(5 / k), runs = [];
      let r0 = -1;
      for (let x = l.x0; x <= l.x1; x++) {
        const empty = x < l.x1 && darkIn(x, x + 1, l.y0 - band, l.y0 - 1) === 0;
        if (empty) { if (r0 < 0) r0 = x; }
        else if (r0 >= 0) { runs.push([r0, x - 1]); r0 = -1; }
      }
      for (const [a0, a1] of runs) {
        const x0 = a0 + Math.round(1.5 / k), x1 = a1 - Math.round(0.5 / k);
        if ((x1 - x0) * k < 15) continue;
        if (darkIn(x0, x1, l.y1 + Math.round(0.5 / k), l.y1 + Math.round(2 / k)) > 0.06) continue;
        free.push({ y: l.sy / l.n * k, x0: x0 * k, x1: x1 * k, room: 7 });
      }
      continue;
    }
    // geht es an beiden Enden nach unten weiter (Kasten, runde Ecke, Kreis)? Dann ist es eine Oberkante
    const ab = (a, b) => darkIn(a, b, l.y1 + Math.round(1.5 / k), l.y1 + Math.round(2.3 / k)) > 0.01;
    if (ab(l.x0 - Math.round(5 / k), l.x0 + 3) && ab(l.x1 - 3, l.x1 + Math.round(5 / k))) {
      // (Linien IN einem Kasten: Dort laufen die Seiten auch über der Linie weiter)
      const auf = (a, b) => { for (let x = Math.max(1, a); x < Math.min(W - 1, b); x++) { let y = l.y0 - Math.round(3 / k); while (y < l.y0 - Math.round(1.2 / k) && (dark[y * W + x] || dark[y * W + x - 1] || dark[y * W + x + 1])) y++; if (y >= l.y0 - Math.round(1.2 / k)) return true; } return false; };
      if (!auf(l.x0 - Math.round(5 / k), l.x0 + 4) || !auf(l.x1 - 4, l.x1 + Math.round(5 / k))) continue;
    }
    // direkt darunter Schrift? Dann ist es die Oberkante einer (fetten) Textzeile, keine Schreiblinie
    if (darkIn(l.x0 + 2, l.x1 - 2, l.y1 + Math.round(0.5 / k), l.y1 + Math.round(2 / k)) > 0.06) continue;
    free.push({ y: l.sy / l.n * k, x0: l.x0 * k, x1: l.x1 * k, room: room * k });
  }
  free.sort((a, b) => a.y - b.y || a.x0 - b.x0); // (erst nach Höhe; nebeneinander gilt unten)
  // 2. Kästchen, Tabellenfelder und Ankreuzfelder: zwei waagerechte Linien übereinander,
  //    dazwischen senkrechte Linien als Seiten, innen leer.
  // (Tabellen: wo zwei Kästchen-Ränder aufeinanderliegen, ist die Linie doppelt so dick)
  const hl = lines.filter(l => l.x1 - l.x0 >= minSeg && l.n / (l.x1 - l.x0) <= 1.3 / k && l.y1 - l.y0 <= (l.x1 - l.x0) * 0.04 + 1.3 / k).map(l => ({ y: l.sy / l.n, x0: l.x0, x1: l.x1 })).sort((a, b) => a.y - b.y);
  const colDark = (x, y0, y1) => { let n = 0; for (let y = y0; y < y1; y++) n += (dark[y * W + x - 1] | dark[y * W + x] | dark[y * W + x + 1]); return n / Math.max(1, y1 - y0); };
  const cells = [], allCells = [], voll = [];
  for (const t of hl) {
    // nächste ähnlich lange Linie darunter (kurze Striche von Buchstaben zählen nicht)
    const b = hl.find(b => b.y - t.y >= 2.5 / k && Math.min(b.x1, t.x1) - Math.max(b.x0, t.x0) >= 3 / k && Math.min(b.x1 - b.x0, t.x1 - t.x0) / Math.max(b.x1 - b.x0, t.x1 - t.x0) >= 0.6);
    if (!b || b.y - t.y > 80 / k) continue;
    const ox0 = Math.max(1, Math.max(b.x0, t.x0) - 2), ox1 = Math.min(W - 2, Math.min(b.x1, t.x1) + 2), y0 = Math.round(t.y + 2), y1 = Math.round(b.y - 2);
    if (y1 <= y0) continue;
    const vs = [];
    for (let x = ox0; x <= ox1; x++) if (colDark(x, y0, y1) >= 0.9) { const v = vs[vs.length - 1]; if (v && x - v.x1 <= 2) v.x1 = x; else vs.push({ x0: x, x1: x }); }
    for (let i = 0; i + 1 < vs.length; i++) {
      const cx0 = vs[i].x1 + 1, cx1 = vs[i + 1].x0 - 1, w = (cx1 - cx0) * k, h = (b.y - t.y) * k, m = Math.max(1, Math.round(0.8 / k));
      if (w < 2.5) continue;
      if (w >= 8) allCells.push({ x0: cx0 * k, x1: cx1 * k, y0: t.y * k, y1: b.y * k });
      if (darkIn(cx0 + m, cx1 - m, Math.round(t.y) + m + 1, Math.round(b.y) - m) > 0.003) {
        // Steht oben im Kasten schon etwas („Rechnung:“), ist der freie Platz darunter zum Schreiben da – oder es ist ein Merkkasten
        let f = Math.round(b.y) - m - 1; while (f > t.y + m && darkIn(cx0 + m, cx1 - m, f, f + 1) === 0) f--;
        const c = { x0: cx0 * k, x1: cx1 * k, y0: (f + 1) * k, y1: b.y * k, kreuz: false };
        if (w >= 25 && c.y1 - c.y0 >= 9) { if (!cells.some(o => Math.abs(o.x0 - c.x0) < 1.5 && Math.abs(o.y1 - c.y1) < 1.5)) cells.push(c); } else if (w >= 25) voll.push(c);
        continue;
      }
      const kreuz = w <= 9 && h <= 9 && w / h > 0.7 && w / h < 1.4;
      if (!kreuz && (w < 8 || h < 4.5)) continue;
      const c = { x0: cx0 * k, x1: cx1 * k, y0: t.y * k, y1: b.y * k, kreuz };
      if (!cells.some(o => Math.abs(o.x0 - c.x0) < 1.5 && Math.abs(o.y0 - c.y0) < 1.5 && Math.abs(o.x1 - c.x1) < 1.5)) cells.push(c);
    }
  }
  // Ein Kasten mit Schreiblinien drin ergibt gestapelte Felder ohne Nachbarn links/rechts:
  // das sind Linien, keine Kästchen. (Tabellen haben Nachbarn in derselben Zeile.)
  const same = (a, b) => Math.abs(a - b) < 1.5;
  const stacked = c => cells.some(o => o !== c && same(o.x0, c.x0) && same(o.x1, c.x1) && (same(o.y0, c.y1) || same(o.y1, c.y0)));
  const besides = c => allCells.some(o => o !== c && same(o.y0, c.y0) && same(o.y1, c.y1) && (Math.abs(o.x0 - c.x1) < 2 || Math.abs(o.x1 - c.x0) < 2));
  const boxCells = cells.filter(c => c.kreuz || !stacked(c) || besides(c));
  // Ränder von Kästchen sind keine Schreiblinien
  const edge = (y, x0, x1, c) => (Math.abs(y - c.y1) < 1.2 || Math.abs(y - c.y0) < 1.2) && Math.min(x1, c.x1) - Math.max(x0, c.x0) > 0.5 * Math.min(c.x1 - c.x0, x1 - x0);
  for (let i = free.length - 1; i >= 0; i--) if (boxCells.some(c => edge(free[i].y, free[i].x0, free[i].x1, c)) || voll.some(c => Math.abs(free[i].y - c.y1) < 1.2 && Math.min(free[i].x1, c.x1) - Math.max(free[i].x0, c.x0) > 0.5 * (c.x1 - c.x0))) free.splice(i, 1);
  // 3. Untereinanderliegende Linien mit gleichem Abstand zu Blöcken
  const blocks = [];
  // Steht links neben der Linie gedruckter Text („b) 15 % von 240 € sind ____“)? Dann beginnt dort eine neue Aufgabe.
  const labelled = f => {
    const y0 = Math.round((f.y - 5) / k), y1 = Math.round((f.y - 0.8) / k);
    let n = 0;
    for (let x = Math.max(0, Math.round((f.x0 - 14) / k)); x < Math.round((f.x0 - 0.5) / k); x++) if (darkIn(x, x + 1, y0, y1) > 0) n++;
    if (n * k > 2) return true;
    return false;
  };
  for (const f of free) {
    const b = labelled(f) ? null : blocks.find(b => {
      const last = b.lines[b.lines.length - 1], d = f.y - last;
      const ov = Math.min(b.x1, f.x1) - Math.max(b.x0, f.x0);
      return d > 4 && d <= 14 && ov > 0.6 * Math.min(b.x1 - b.x0, f.x1 - f.x0) && (b.lines.length < 2 || Math.abs(d - b.step) < b.step * 0.25);
    });
    if (b) { if (b.lines.length === 1) b.step = f.y - b.lines[0]; b.lines.push(f.y); b.x0 = Math.min(b.x0, f.x0); b.x1 = Math.max(b.x1, f.x1); }
    else blocks.push({ x0: f.x0, x1: f.x1, lines: [f.y], step: Math.min(10, Math.max(6, f.room * 0.85)) });
  }
  // Zweispaltig: Steht links von einem Block je Linie genau eine Textzeile („Ich helfe meiner Oma.   ______“),
  // gehört jede Linie zu einer eigenen Aufgabe. (Bild oder Absatz daneben: Der Block bleibt zusammen.)
  const textRows = (x0, x1, y0, y1) => {
    const rows = []; let a = -1, leer = 0;
    for (let y = Math.round(y0 / k); y <= Math.round(y1 / k); y++) {
      let n = 0; for (let x = Math.round(x0 / k); x < x1 / k; x++) n += dark[y * W + x] || 0;
      if (n > 2) { if (a < 0) a = y; leer = 0; } else if (a >= 0 && ++leer * k > 0.6) { rows.push([a * k, (y - leer) * k]); a = -1; }
    }
    if (a >= 0) rows.push([a * k, y1]);
    return rows.filter(r => r[1] - r[0] > 1);
  };
  const keepCells = boxCells, keepBlocks = blocks.flatMap(b => {
    if (b.lines.length < 2 || b.x0 < 24) return [b];
    const r = textRows(8, b.x0 - 1.5, b.lines[0] - b.step * 0.9, b.lines.at(-1) + 1.5);
    if (r.length !== b.lines.length || r.some((z, i) => z[1] - z[0] > 6 || Math.abs(z[1] - b.lines[i]) > 4)) return [b];
    return b.lines.map(y => ({ x0: b.x0, x1: b.x1, lines: [y], step: Math.min(10, b.step) }));
  });
  for (const b of keepBlocks) b.art = b.lines.length === 1 && b.x1 - b.x0 < 45 ? 'luecke' : 'linie';
  const boxes = keepCells.map(c => {
    const h = c.y1 - c.y0;
    if (c.kreuz) { // ein „X“ mittig ins Kästchen
      const size = h * 1.05, cx = (c.x0 + c.x1) / 2;
      return { art: 'ankreuzen', x0: cx - size * 0.33 - 1.8, x1: cx - size * 0.33 - 1.8 + size * 2 + 4, lines: [c.y1 - h * 0.1 + 0.5], step: size, box: c };
    }
    const use = h - 1.5, n = Math.max(1, Math.round(use / 8.5)), step = n === 1 ? Math.min(9, use * 0.85) : Math.min(9, use / n);
    return { art: 'kasten', x0: c.x0 + 0.5, x1: c.x1 - 0.5, step, lines: Array.from({ length: n }, (_, i) => c.y0 + 0.75 + (use - step * n) / 2 + step * (i + 1) - step * 0.18 + 0.5), box: c };
  });
  // Lesereihenfolge: von oben nach unten, fast gleich hohe (schiefes Foto) von links nach rechts
  const top = s => s.box ? s.box.y0 : s.lines[0] - s.step;
  pg.spots = keepBlocks.concat(boxes).sort((a, b) => Math.abs(top(a) - top(b)) < 3 ? a.x0 - b.x0 : top(a) - top(b));
  return pg.spots;
}
// Feld genau auf die Linien eines Blocks setzen: Grundlinie knapp über der ersten Linie
function spotField(b, page, text = '') {
  const size = Math.round(b.step * 10) / 10;
  return { id: Math.random().toString(36).slice(2, 10), page, x: b.x0 + 1, y: b.lines[0] - 0.5 - size * 0.72, w: Math.max(10, b.x1 - b.x0 - 2), h: size * b.lines.length, size, text, seed: Math.floor(Math.random() * 100000), art: b.art || 'linie', auto: true };
}
// Eingefügte Antworten aufteilen: nummeriert (1. / 2) / a)), sonst nach Leerzeilen, sonst nach Zeilen
function splitAnswers(t) {
  t = t.replace(/\r/g, '').trim();
  if (!t) return [];
  // Nummer am Zeilenanfang, danach ein Leerzeichen (damit „20.12.2026“ keine Nummer ist)
  const lines = t.split('\n'), num = /^\s*(?:Aufgabe\s+|Nr\.?\s*)?(?:\d{1,2}|[a-hA-H])\s*[.):](?:\s+(.*)|$)/;
  if (lines.filter(l => num.test(l)).length >= 2) {
    const out = [];
    let started = false; // Zeilen vor der ersten Nummer (z. B. Name, Datum) sind je eine eigene Antwort
    for (const l of lines) {
      const m = l.match(num);
      if (m) { out.push(m[1] || ''); started = true; }
      else if (started && l.trim()) out[out.length - 1] += ' ' + l.trim();
      else if (!started) out.push(l);
    }
    return out.map(s => s.trim()).filter(Boolean);
  }
  const paras = t.split(/\n\s*\n/);
  return (paras.length > 1 ? paras.map(p => p.replace(/\s*\n\s*/g, ' ')) : lines).map(s => s.trim()).filter(Boolean);
}
function wsAutoFill() {
  const answers = splitAnswers($('wsAll').value), say = t => { $('wsAutoInfo').innerHTML = t; $('wsAutoInfo').hidden = !t; };
  if (!WS.pages.length) return say('Lade zuerst ein Arbeitsblatt hoch.');
  if (!answers.length) return say('Füge zuerst deine Antworten ins Feld ein.');
  // frühere automatische Felder ersetzen, eigene Felder bleiben; besetzte Stellen überspringen
  WS.fields = WS.fields.filter(f => !f.auto);
  const spots = [];
  WS.pages.forEach((pg, i) => { for (const b of wsSpots(pg)) if (b.art !== 'ankreuzen' && !WS.fields.some(f => f.page === i && f.x < b.x1 && f.x + f.w > b.x0 && f.y < b.lines[b.lines.length - 1] && f.y + f.h > b.lines[0] - b.step)) spots.push([i, b]); });
  if (!spots.length) return say('Auf dem Blatt habe ich keine freien Schreiblinien gefunden. Tippe einfach auf die Stellen, an denen du schreiben willst.');
  const n = Math.min(spots.length, answers.length);
  for (let j = 0; j < n; j++) WS.fields.push(spotField(spots[j][1], spots[j][0], answers[j]));
  WS.sel = null; wsEditState(null); wsSave();
  pageNo = spots[0][0];
  say(`<b>${n} ${n === 1 ? 'Antwort' : 'Antworten'} eingetragen.</b> ` + (answers.length > spots.length ? `${answers.length - spots.length} passten nicht mehr aufs Blatt – tippe für sie auf eine freie Stelle.` : spots.length > answers.length ? (spots.length - answers.length === 1 ? 'Eine Schreibstelle ist noch frei.' : `${spots.length - answers.length} Schreibstellen sind noch frei.`) : '') + ' Stimmt etwas nicht? Antippen, verschieben oder Text ändern.');
  renderAll();
}

// ---------- KI: Arbeitsblatt automatisch ausfüllen ----------
// Jede Seite wird verkleinert und mit roten Nummern an den freien Schreibstellen an den KI-Helfer geschickt
// (Cloudflare Worker „schriftly-ki“, Quelltext in ki/). Nichts wird dort gespeichert.
const KI_URL = 'https://schriftly-ki.schriftly.workers.dev/ausfuellen';
function kiImage(pg, spots, crop, start = 1) {
  // crop = [oben, unten] in mm: nur dieser Streifen der Seite (für eine einzelne Aufgabe)
  // Bei Fotos und Scans muss die KI alles aus dem Bild lesen: schärfer. Bei PDFs mit Text reicht ein kleineres Bild.
  const W = crop ? 1300 : pg.items?.length ? 1100 : 1500, sc = W / pg.w, z = W / 1100, c0 = crop ? Math.max(0, crop[0]) : 0, c1 = crop ? Math.min(pg.h, crop[1]) : pg.h, H = Math.round((c1 - c0) * sc);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.translate(0, -c0 * sc);
  ctx.drawImage(pg.img, 0, 0, W, Math.round(pg.h * sc));
  ctx.textBaseline = 'middle';
  spots.forEach((b, i) => {
    const t = `[${i + start}]`, small = b.art === 'ankreuzen';
    ctx.font = `bold ${Math.round((small ? 15 : 20) * z)}px sans-serif`;
    const tw = ctx.measureText(t).width;
    // Ankreuzfeld: Nummer links neben das Kästchen; Kasten: oben links hinein; Linie: über den Anfang
    const x = small ? b.box.x0 * sc - tw - 4 : b.box ? b.box.x0 * sc + 4 : b.x0 * sc + 4;
    const y = small ? (b.box.y0 + b.box.y1) / 2 * sc : b.box ? b.box.y0 * sc + 13 * z : (b.lines[0] - Math.min(b.step, 8) * 0.5) * sc;
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 3, y - (small ? 9 : 12) * z, tw + 6, (small ? 18 : 24) * z);
    ctx.fillStyle = '#e00'; ctx.fillText(t, x, y);
  });
  const url = cv.toDataURL('image/jpeg', 0.8); cv.width = cv.height = 0;
  return url;
}
// Gedruckter Text der Seite in Lesereihenfolge, mit den Nummern [1], [2] … genau dort, wo geschrieben wird
// („Ein Jahr hat [8] Monate und [9] Wochen.“). Nur bei PDFs mit Text; bei Fotos liest die KI das Bild.
function kiText(pg, spots) {
  if (!pg.items?.length) return '';
  const sp = spots.map((b, i) => ({ s: `[${i + 1}]`, x: b.box ? b.box.x0 + 0.5 : b.x0, x1: b.box ? b.box.x1 : b.x1, y: b.box ? Math.min(b.box.y1 - 1, (b.box.y0 + b.box.y1) / 2 + 1.3) : b.lines[0] - 0.8, h: 4, frei: true }));
  const tok = pg.items.map(t => {
    // Unterstriche und Punkte im Text sind die Lücken selbst: durch die passenden Nummern ersetzen
    const da = sp.filter(q => q.frei && Math.abs(q.y - t.y) < 2.6 && q.x >= t.x - 1.5 && q.x < t.x + t.w).sort((a, b) => a.x - b.x);
    let s = t.s.replace(/(?:_{2,}|…{2,}|\.{4,}|(?:\. ){4,}\.?)/g, () => { const q = da.shift(); if (q) q.frei = false; return q ? ` ${q.s} ` : ' '; });
    return { ...t, s: s.replace(/\s+/g, ' ').trim() };
  }).filter(t => t.s).concat(sp.filter(q => q.frei)).sort((a, b) => a.y - b.y);
  const rows = [];
  for (const t of tok) { const r = rows.at(-1); if (r && Math.abs(t.y - r.y) < Math.max(1.6, Math.min(t.h, r.h) * 0.5)) { r.t.push(t); if (t.w) { r.y = t.y; r.h = t.h || r.h; } } else rows.push({ y: t.y, h: t.h, t: [t] }); }
  return rows.map(r => r.t.sort((a, b) => a.x - b.x).reduce((o, t, i, a) => { const l = a[i - 1], g = l ? t.x - (l.x1 ?? l.x + l.w) : 0; return o + (i ? (g > 7 ? '  |  ' : g > 0.4 || /\]$/.test(o) || /^\[/.test(t.s) ? ' ' : '') : '') + t.s; }, '')).join('\n').slice(0, 8000);
}
// Eine Stelle, die die KI selbst gefunden hat (Bereich 0–1000 auf der Seite), als Schreibstelle
function kiBoxSpot(pg, box) {
  let [y0, x0, y1, x1] = [box[0] / 1000 * pg.h, box[1] / 1000 * pg.w, box[2] / 1000 * pg.h, box[3] / 1000 * pg.w];
  if (x1 - x0 < 6 || y1 <= y0) return null;
  if (y1 - y0 < 5) y0 = y1 - 7;
  const h = y1 - y0;
  if (h <= 13) { const step = Math.min(8, Math.max(5, h * 0.85)); return { art: 'linie', x0, x1, lines: [y1 - 0.8], step }; }
  const n = Math.max(1, Math.round((h - 1.5) / 8.5)), step = Math.min(9, (h - 1.5) / n);
  return { art: 'kasten', x0, x1, step, lines: Array.from({ length: n }, (_, i) => y0 + 0.75 + step * (i + 1) - step * 0.18) };
}
const kiOverlap = (a, b) => {
  const r = s => [s.x0, s.lines[0] - s.step, s.x1, s.lines[s.lines.length - 1]];
  const [ax0, ay0, ax1, ay1] = r(a), [bx0, by0, bx1, by1] = r(b);
  const w = Math.min(ax1, bx1) - Math.max(ax0, bx0), h = Math.min(ay1, by1) - Math.max(ay0, by0);
  return w > 0 && h > 0 && w * h > 0.3 * Math.min((ax1 - ax0) * (ay1 - ay0), (bx1 - bx0) * (by1 - by0));
};
// Zu lange KI-Antwort: erst kleiner schreiben (bis 72 %, Linienabstand bleibt), dann von hinten kürzen.
// Geprüft wird mit der echten Handschrift, ob der Text auf die Linien der Stelle passt.
function kiFits(fl, n) {
  if (!fl.text.trim()) return true;
  const pages = layout({ ...S, text: fl.text, seed: fl.seed, area: { left: fl.x + 0.8, right: fl.x + fl.w - 0.8, first: fl.y + fl.size * 0.72, step: fl.size, xh: fieldXh(fl), ganz: !/\s/.test(fl.text.trim()) && !!fl.art && fl.h < fl.size * 1.5 } });
  if (pages.length > 1) return false;
  let bottom = 0, rechts = 0;
  for (const g of pages.flat()) for (const st of g) for (const [x, y] of st) { bottom = Math.max(bottom, y); rechts = Math.max(rechts, x); }
  return rechts <= fl.x + fl.w + 0.8 && bottom - fl.y <= fl.size * (0.72 + n - 1) + fl.size * 0.6;
}
function kiField(b, page, t) {
  const fl = spotField(b, page, t), n = b.lines.length;
  if (b.art === 'ankreuzen' || kiFits(fl, n)) return fl;
  const eng = ks => ks.some(k => { fl.shrink = k; return kiFits(fl, n); });
  // Kasten ohne Schreiblinien (z. B. für einen Rechenweg): so viele Zeilen wie nötig, dafür enger
  if (b.art === 'kasten' && b.box) {
    const use = b.box.y1 - b.box.y0 - 1.5;
    for (let m = n + 1; use / m >= 4.2; m++) {
      const size = Math.floor(Math.min(9, use / m) * 10) / 10;
      Object.assign(fl, { size, h: size * m, y: b.box.y0 + 0.75 + (use - size * m) / 2 + size * 0.1 });
      if (kiFits(fl, m)) return fl;
    }
    Object.assign(fl, spotField(b, page, t), { id: fl.id, seed: fl.seed });
  }
  if (eng([0.9, 0.8])) return fl;
  // Datum: lieber 24.12.26 als winzig
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(t)) { fl.text = t.slice(0, -4) + t.slice(-2); if (eng([1, 0.9, 0.8])) return fl; }
  if (eng(/\s/.test(t) ? [0.72, 0.65] : [0.72, 0.65, 0.58, 0.5])) return fl;
  const kurz = (teile, zu) => { while (teile.length > 1) { teile.pop(); fl.text = zu(teile); if (kiFits(fl, n)) return true; } return false; };
  // Rechenweg: das Ergebnis steht am Ende und muss bleiben, also vorne kürzen
  const zeilen = t.split('\n').filter(z => z.trim());
  if (zeilen.length > 1 && /=/.test(t)) while (zeilen.length > 1) { zeilen.shift(); fl.text = zeilen.join('\n'); if (kiFits(fl, n)) return fl; }
  if (kurz(t.replace(/([.!?])\s+/g, '$1\n').split('\n'), a => a.join(' '))) return fl;
  kurz(fl.text.split(/\s+/), a => a.join(' ').replace(/[,;:]$/, ''));
  return fl;
}
const kiFree = (i, b) => !WS.fields.some(f => !f.auto && f.page === i && f.x < b.x1 && f.x + f.w > b.x0 && f.y < b.lines[b.lines.length - 1] && f.y + f.h > b.lines[0] - b.step);
// Wie viel passt in eine Stelle? Kästen ohne Linien haben mehr Platz, als große Schrift braucht (kiField schreibt dort enger).
function kiStelle(b, nr) {
  const w = b.x1 - b.x0 - 1.6, hoch = b.art === 'kasten' && b.box ? b.box.y1 - b.box.y0 : 0;
  const zeilen = hoch > 12 ? Math.max(b.lines.length, Math.floor((hoch - 1.5) / 6)) : b.lines.length, size = Math.min(b.step, zeilen > b.lines.length ? 6 : 99);
  return { nr, art: b.art, zeilen, zeichen: Math.max(2, Math.floor(w / (size * (zeilen > 1 ? 0.5 : 0.4)) * zeilen)) };
}
// Mit zwischen(r) kommt die Antwort in zwei Zeilen: zuerst die Antworten, kurz danach das Ergebnis der Prüfung
async function kiFrage(body, zwischen, nochmal = 1) {
  for (;;) {
    let e, letzte = null;
    try {
      const res = await fetch(KI_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (konto?.token || '') }, body: JSON.stringify({ ...body, strom: !!zwischen }) });
      const zeile = z => { if (!z.trim()) return; const d = JSON.parse(z); if (d.fehler) { e = Object.assign(new Error(d.fehler), { status: d.status || res.status }); return; } letzte = d; if (d.vorlaeufig) zwischen?.(d); };
      if (res.ok && zwischen && res.body?.getReader) {
        const rd = res.body.getReader(), dec = new TextDecoder(); let rest = '';
        for (let ende = false; !ende;) { const { done, value } = await rd.read(); ende = done; rest += done ? dec.decode() : dec.decode(value, { stream: true }); let i; while ((i = rest.indexOf('\n')) >= 0) { zeile(rest.slice(0, i)); rest = rest.slice(i + 1); } }
        zeile(rest);
      } else for (const z of (await res.text()).split('\n')) zeile(z);
      if (letzte) return letzte;
    } catch { if (letzte) return letzte; } // Verbindung während der Prüfung weg: Die Antworten sind schon da
    e ||= new Error('Die KI ist gerade nicht erreichbar. Bitte prüfe dein Internet und versuch es nochmal.');
    if (e.status && e.status < 500 || nochmal-- <= 0) throw e;
    await new Promise(r => setTimeout(r, 1500));
  }
}
// Stellen, bei denen sich die KI nicht sicher war (gelb), in Lesereihenfolge
const wsGelb = () => WS.fields.filter(f => f.pruefen).sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
function wsGelbUpd() { const n = wsGelb().length, b = $('wsKiPr'); b.hidden = !n; b.textContent = n === 1 ? 'Gelbe Stelle prüfen' : `${n} gelbe Stellen prüfen`; }
// Am Handy liegt das Blatt über den Einstellungen: nach einem Tipp auf „Jetzt ausfüllen“ oder „gelbe Stellen prüfen“ einmal dorthin springen, wenn man es nicht sieht
function zumBlatt(behavior) {
  const r = document.querySelector('.preview').getBoundingClientRect();
  if (innerWidth < 760 && r.bottom < innerHeight * .6) scrollTo({ top: scrollY + r.top - 56, behavior });
}
function wsGelbNext(nach) {
  const g = wsGelb(), i = nach ? g.findIndex(f => f.page > nach.page || f.page === nach.page && (f.y > nach.y || f.y === nach.y && f.x > nach.x)) : 0, fl = g[i] || g[0];
  if (!fl) return wsSelect(null);
  pageNo = fl.page; zumBlatt('instant'); wsSelect(fl.id, false);
}
async function wsKi() {
  const btn = $('wsKi'), say = t => { $('wsKiInfo').innerHTML = t; $('wsKiInfo').hidden = !t; };
  if (!WS.pages.length) return say('Lade zuerst ein Arbeitsblatt hoch.');
  const name = $('wsMe').value.trim(), wish = $('wsWish').value.trim();
  S.wsMe = name; S.wsWish = wish; sichern();
  const datum = new Date().toLocaleDateString('de-DE'), fuell = t => String(t ?? '').replace(/\{NAME\}/g, name).replace(/\{VORNAME\}/g, name.split(/\s+/)[0]).replace(/\{NACHNAME\}/g, name.split(/\s+/).slice(1).join(' ')).replace(/\{DATUM\}/g, datum).replace(/\{KLASSE\}/g, '').trim();
  btn.disabled = true; $('wsKiSave').hidden = $('wsKiPr').hidden = true;
  // Alle Seiten, die gezeigte zuerst, drei gleichzeitig
  const offen = [pageNo, ...[...WS.pages.keys()].filter(i => i !== pageNo)], von = offen.length, los = Date.now();
  const selbst = new Set(), gefuellt = [];
  let fehler = '', alle = 0, leer = 0, ki = '', fertig = 0, anzahl = 0, prueft = false;
  const warten = () => { const t = Date.now() - los; say(`<span class="spin"></span> ${von > 1 ? `Die KI füllt aus: ${fertig} von ${von} Seiten fertig` : t < 5000 && !prueft ? 'Die KI liest dein Arbeitsblatt' : prueft ? 'Fertig ausgefüllt. Die KI prüft noch einmal nach' : 'Die KI löst die Aufgaben'} …`); };
  const uhr = setInterval(warten, 1000); warten();
  const texte = WS.pages.map(p => kiText(p, []) || p.text || '');
  const seite = async i => {
    const pg = WS.pages[i], spots = wsSpots(pg).filter(b => kiFree(i, b)).slice(0, 130);
    // Text der anderen Seiten mitschicken (die nächsten zuerst): Fragen gehören oft zu einem Text auf der Seite davor
    const kontext = texte.map((t, j) => [Math.abs(j - i), j, t]).filter(x => x[0] && x[2]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => `Seite ${x[1] + 1}: ${x[2]}`).join('\n\n').slice(0, 5000);
    const all = wsSpots(pg), meine = new Map(); // meine: Nummer → { t, id } der eingetragenen Felder
    // Trägt die Antworten ein; beim zweiten Mal (nach der Prüfung) nur, was sich geändert hat
    const eintragen = r => {
      if (WS.pages[i] !== pg) return; // Blatt wurde inzwischen gewechselt
      const neu = [], unklar = new Set(r.pruefen || []), erst = !meine.size;
      const setze = (nr, b, t) => {
        const vor = meine.get(nr), da = vor && wsField(vor.id);
        if (vor && (!da || !da.auto)) return;       // inzwischen gelöscht oder selbst geändert: so lassen
        if (vor?.t === t) { if (unklar.has(nr)) da.pruefen = true; return; }
        if (da) WS.fields = WS.fields.filter(f => f !== da);
        meine.delete(nr);
        if (!t || !kiFree(i, b)) return;
        const fl = kiField(b, i, t); if (unklar.has(nr)) fl.pruefen = true;
        neu.push(fl); meine.set(nr, { t, id: fl.id });
      };
      // frühere automatische Felder dieser Seite ersetzen, eigene bleiben
      if (erst && (Object.values(r.antworten || {}).some(Boolean) || r.extra?.length)) WS.fields = WS.fields.filter(f => !(f.auto && f.page === i));
      spots.forEach((b, j) => {
        let t = fuell(r.antworten?.[j + 1]);
        if (b.art === 'ankreuzen') t = /^([xX✗✘☒✓✔]|ja|richtig)$/i.test(t) ? 'X' : /^[\p{L}\d]{1,2}[.)]?$/u.test(t) ? t : '';
        setze(j + 1, b, t);
      });
      if (erst) for (const e of r.extra || []) {
        const b = kiBoxSpot(pg, e.box), t = fuell(e.text);
        if (!b || !t || all.some(q => kiOverlap(q, b)) || WS.fields.concat(neu).some(f => f.page === i && kiOverlap({ x0: f.x, x1: f.x + f.w, lines: [f.y + f.h], step: f.h }, b))) continue;
        setze('e' + neu.length, b, t);
      }
      WS.fields = WS.fields.concat(neu);
      if (WS.sel && !wsField(WS.sel)) { WS.sel = null; wsEditState(null); }
      if (!meine.size) return;
      wsSave(); idb.set('felder', WS.fields); // gleich sichern, nicht erst nach der kurzen Wartezeit
      if (i === pageNo && S.mode === 'blatt') { renderAll(); if (erst) { zumBlatt('smooth'); wsSchreiben(); } }
    };
    const r = await kiFrage({ bild: kiImage(pg, spots), stellen: spots.map((b, j) => kiStelle(b, j + 1)), text: kiText(pg, spots) || pg.text || '', kontext, hinweis: wish, extra: true }, z => { prueft = true; eintragen(z); warten(); });
    eintragen(r);
    if (r.ki === 'gemma') ki = 'gemma';
    if (r.selbst) selbst.add((von > 1 ? `Seite ${i + 1}: ` : '') + r.selbst);
    alle += spots.length; anzahl += meine.size; if (meine.size) gefuellt.push(i);
    leer += spots.filter((b, j) => b.art !== 'ankreuzen' && !meine.has(j + 1) && kiFree(i, b)).length;
  };
  const lauf = async () => { while (offen.length && !fehler) { try { await seite(offen.shift()); fertig++; warten(); } catch (e) { fehler ||= e.message; } } };
  await Promise.all([lauf(), lauf(), lauf()]);
  clearInterval(uhr); btn.disabled = false; wsGelbUpd();
  if (!anzahl) return say(fehler ? esc(fehler) : alle ? 'Die KI hat leider keine Antworten gefunden. Füge deine Antworten unten selbst ein oder tippe aufs Blatt.' : 'Auf dem Blatt habe ich keine freien Schreiblinien gefunden. Tippe einfach auf die Stellen, an denen du schreiben willst.');
  if (!gefuellt.includes(pageNo)) { pageNo = Math.min(...gefuellt); wsSelect(null); wsSchreiben(); }
  const gelb = wsGelb().length;
  toast(`${anzahl} ${anzahl === 1 ? 'Antwort' : 'Antworten'} eingetragen` + (gelb ? ` · ${gelb} gelb` : ''));
  say(`<b>${anzahl} ${anzahl === 1 ? 'Antwort' : 'Antworten'} eingetragen.</b> ` + (fehler ? esc(fehler) + ' ' : '')
    + (gelb ? `${gelb === 1 ? 'Eine Stelle ist' : gelb + ' Stellen sind'} <b class="gelb">gelb</b>: Da war sich die KI nicht sicher. ` : '')
    + (leer ? `${leer === 1 ? 'Eine Stelle ist' : leer + ' Stellen sind'} noch leer (blau). ` : '')
    + (selbst.size ? `Selbst machen musst du noch: ${esc([...selbst].join(', ').replace(/[.\s]+$/, ''))}. ` : '')
    + (ki === 'gemma' ? 'Gerade hat die kleinere KI ausgefüllt, schau besonders genau hin. ' : '')
    + 'Lies bitte alles kurz nach, auch eine gute KI kann sich irren. Zum Ändern eine Antwort antippen.');
  $('wsKiSave').hidden = false;
}
// Nach der KI: Die Antworten schreiben sich auf der gezeigten Seite kurz vor den Augen hin
let wsLauf = 0;
function wsSchreiben() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || S.mode !== 'blatt') return;
  const lauf = ++wsLauf, cv = $('sheet'), pg = WS.pages[pageNo], ctx = cv.getContext('2d'), f = cv.width / pg.w;
  const gl = WS.fields.filter(fl => fl.page === pageNo).sort((a, b) => a.y - b.y || a.x - b.x).flatMap(fieldGlyphs), t0 = performance.now(), dauer = Math.min(2600, 600 + gl.length * 7);
  ctx.drawImage(pg.img, 0, 0, cv.width, cv.height);
  let n = 0;
  requestAnimationFrame(function tick(t) {
    if (lauf !== wsLauf) return; // inzwischen wurde neu gezeichnet
    const z = Math.max(n, Math.min(gl.length, Math.ceil((t - t0) / dauer * gl.length)));
    if (z > n) { drawInk(ctx, gl.slice(n, z), S, f); n = z; }
    if (n < gl.length) requestAnimationFrame(tick);
  });
}

// Eine einzelne Antwort von der KI neu schreiben lassen (kürzer, länger, einfacher, anders)
const KI_REDO = {
  kuerzer: a => `WICHTIG: Die neue Antwort muss KÜRZER sein als die alte (gleicher Inhalt, weniger Wörter, gern nur Stichworte). Alte Antwort: „${a}“`,
  laenger: (a, n) => `WICHTIG: Die neue Antwort muss LÄNGER sein als die alte. Nimm die alte Antwort und hänge einen kurzen erklärenden Satz an (insgesamt höchstens ${n} Zeichen). Alte Antwort: „${a}“`,
  einfacher: a => `Schreib diese Antwort in einfacheren Worten, wie ein jüngeres Kind: „${a}“`,
  neu: a => a ? `Schreib eine andere, neue Antwort. Nicht diese: „${a}“` : 'Schreib eine passende Antwort.',
};
async function wsKiRedo(mode) {
  const fl = wsField(WS.sel), say = t => { $('wsKiMsg').textContent = t; $('wsKiMsg').hidden = !t; };
  if (!fl) return;
  const pg = WS.pages[fl.page], n = Math.max(1, Math.round(fl.h / fl.size));
  const spot = { art: fl.art === 'ankreuzen' ? 'linie' : fl.art || 'linie', x0: fl.x, x1: fl.x + fl.w, step: fl.size, lines: Array.from({ length: n }, (_, i) => fl.y + fl.size * (0.72 + i) + 0.5) };
  const btns = [...$('wsKiBar').querySelectorAll('button')];
  btns.forEach(b => b.disabled = true);
  say('Die KI schreibt neu …');
  try {
    const wish = [($('wsWish').value || '').trim(), KI_REDO[mode](fl.text.trim(), Math.round(fl.w / (fl.size * 0.62) * (n + 1)))].filter(Boolean).join(' – ');
    const stelle = { nr: 1, art: spot.art, zeilen: n, zeichen: Math.round(fl.w / (fl.size * 0.62) * (mode === 'laenger' ? n + 1 : n)) };
    // Nur der Ausschnitt mit dieser Aufgabe: etwas Platz über dem Feld (dort steht die Frage), bis knapp darunter
    const r = await kiFrage({ bild: kiImage(pg, [spot], [fl.y - 32, fl.y + fl.h + 4]), stellen: [stelle], hinweis: wish });
    const t = String(r.antworten?.[1] ?? '').replace(/\{NAME\}/g, ($('wsMe').value || '').trim()).replace(/\{DATUM\}/g, new Date().toLocaleDateString('de-DE')).replace(/\{KLASSE\}/g, '').trim();
    if (!t) throw new Error('Die KI hatte keine neue Antwort. Versuch es nochmal.');
    if (WS.sel !== fl.id) return say('');
    WS.undo = { id: fl.id, text: fl.text };
    fl.text = t; $('wsText').value = t; WS.headUpd?.(); wsEigen(fl);
    wsSave(); schedule();
    say('');
    $('wsKiUndo').hidden = false;
  } catch (e) {
    say(e.message);
  } finally { btns.forEach(b => b.disabled = false); }
}

const wsField = id => WS.fields.find(f => f.id === id);
// Selbst geänderte Felder ersetzt die KI beim nächsten Mal nicht; „bitte prüfen“ ist damit erledigt
function wsEigen(fl) { fl.auto = false; if (fl.pruefen) { delete fl.pruefen; $('wsPr').hidden = true; wsGelbUpd(); } }
function fieldXh(fl) { return fl.size * 0.42 * (fl.shrink || 1) * (FONTS.find(f => f.id === S.font)?.scale || 1); }
// Buchstaben eines Felds (gleiches Layout wie der normale Text, nur im Rechteck des Felds)
function fieldGlyphs(fl) {
  if (!fl.text.trim()) return [];
  const pages = layout({ ...S, text: fl.text, seed: fl.seed, area: { left: fl.x + 0.8, right: fl.x + fl.w - 0.8, first: fl.y + fl.size * 0.72, step: fl.size, xh: fieldXh(fl), ganz: !/\s/.test(fl.text.trim()) && !!fl.art && fl.h < fl.size * 1.5 } });
  const glyphs = pages.flat();
  // Feld wächst mit, wenn der Text nicht hineinpasst
  let bottom = 0;
  for (const g of glyphs) for (const st of g) for (const [, y] of st) bottom = Math.max(bottom, y);
  const need = bottom - fl.y + fl.size * 0.15;
  if (need > fl.h) fl.h = need;
  return glyphs;
}
const wsInk = () => WS.pages.map((_, i) => WS.fields.filter(f => f.page === i).flatMap(fieldGlyphs));
function renderWs() {
  wsLauf++;
  const has = WS.pages.length > 0 && darfBlatt();
  $('sheetWrap').hidden = !has;
  $('wsEmpty').hidden = has;
  if (!darfBlatt() && bspSchrift !== S.font) bspStart();
  $('wsEdit').hidden = !has || !wsField(WS.sel);
  $('wsHint').hidden = !has;
  $('sampleNote').hidden = true;
  pageCount = Math.max(1, WS.pages.length);
  pageNo = Math.min(pageNo, pageCount - 1);
  $('count').textContent = has ? `${pageNo + 1} / ${pageCount}` : '–';
  $('count').title = has ? `Seite ${pageNo + 1} von ${pageCount}` : 'Kein Arbeitsblatt';
  $('prevPage').disabled = pageNo === 0;
  $('nextPage').disabled = pageNo >= pageCount - 1;
  pvNav(); heroHand();
  if (!has) return;
  const pg = WS.pages[pageNo], cv = $('sheet');
  sizeSheet(pg.h / pg.w);
  const ctx = cv.getContext('2d'), f = cv.width / pg.w;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(pg.img, 0, 0, cv.width, cv.height);
  drawInk(ctx, WS.fields.filter(fl => fl.page === pageNo).flatMap(fieldGlyphs), S, f);
  wsLayer();
}
// Rahmen über den Feldern (zum Antippen, Verschieben, Größe ändern)
const wsEls = new Map();
function wsLayer() {
  const layer = $('wsLayer'), pg = WS.pages[pageNo];
  const here = WS.fields.filter(fl => fl.page === pageNo);
  // erkannte Schreibstellen ganz blass hinterlegen (nur die noch freien)
  const spotsKey = pageNo + ':' + here.map(f => f.id + f.x + f.y + f.w + f.h).join();
  if (layer.dataset.spots !== spotsKey) {
    layer.dataset.spots = spotsKey;
    for (const el of layer.querySelectorAll('.wspot')) el.remove();
    for (const b of wsSpots(pg)) {
      const top = b.box ? b.box.y0 : b.lines[0] - b.step * 0.9, bot = b.box ? b.box.y1 : b.lines[b.lines.length - 1] + 0.6;
      if (here.some(f => f.x < b.x1 && f.x + f.w > b.x0 && f.y < bot && f.y + f.h > top)) continue;
      const el = document.createElement('div'); el.className = 'wspot';
      const l = b.box ? b.box.x0 : b.x0, r = b.box ? b.box.x1 : b.x1;
      Object.assign(el.style, { left: l / pg.w * 100 + '%', top: top / pg.h * 100 + '%', width: (r - l) / pg.w * 100 + '%', height: (bot - top) / pg.h * 100 + '%' });
      layer.prepend(el);
    }
  }
  for (const [id, el] of wsEls) if (!here.some(fl => fl.id === id)) { el.remove(); wsEls.delete(id); }
  for (const fl of here) {
    let el = wsEls.get(fl.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'wf'; el.dataset.id = fl.id;
      el.innerHTML = '<span class="wf-h" title="Größe ändern"></span>';
      layer.append(el); wsEls.set(fl.id, el);
    }
    Object.assign(el.style, { left: fl.x / pg.w * 100 + '%', top: fl.y / pg.h * 100 + '%', width: fl.w / pg.w * 100 + '%', height: fl.h / pg.h * 100 + '%' });
    el.classList.toggle('sel', WS.sel === fl.id);
    el.classList.toggle('empty', !fl.text.trim());
    el.classList.toggle('pr', !!fl.pruefen);
  }
}
function wsSelect(id, focus) {
  const prev = WS.sel && wsField(WS.sel);
  if (prev && prev.id !== id && !prev.text.trim()) WS.fields = WS.fields.filter(f => f !== prev);
  WS.sel = id;
  const fl = id && wsField(id);
  wsEditState(fl);
  if (fl) {
    $('wsText').value = fl.text;
    WS.headUpd?.();
    if (focus) $('wsText').focus({ preventScroll: true });
  } else $('wsText').blur();
  wsSave(); renderAll();
  if (fl) wsReveal(fl);
}
// Das Eingabefeld liegt unten über der Vorschau (das Blatt behält so seine Größe) und erscheint nur bei gewähltem Feld.
// Verdeckt es das Feld, wird das Blatt gerade so weit hochgeschoben, dass man das Feld sieht.
// Es dockt am unteren Rand des sichtbaren Bereichs an, auch über der Bildschirmtastatur.
function wsDock() {
  if ($('wsEdit').hidden) return;
  const r = document.querySelector('.preview').getBoundingClientRect(), v = window.visualViewport;
  const seen = v ? v.offsetTop + v.height : innerHeight;
  $('wsEdit').style.bottom = Math.max(0, Math.min(r.bottom - seen, r.height - $('wsEdit').offsetHeight - 70)) + 'px';
}
function wsReveal(fl) {
  wsDock();
  const d = $('desk'), wrap = $('sheetWrap').getBoundingClientRect(), pg = WS.pages[fl.page];
  d.style.paddingBottom = $('wsEdit').offsetHeight + parseFloat($('wsEdit').style.bottom || 0) + 24 + 'px';
  const bottom = wrap.top + (fl.y + fl.h) / pg.h * wrap.height, free = $('wsEdit').getBoundingClientRect().top - 16;
  if (bottom > free) d.scrollTop += bottom - free;
}
function wsEditState(fl) {
  $('wsText').disabled = !fl;
  $('wsEdit').hidden = !fl; if (!fl) $('desk').style.paddingBottom = '';
  if (!fl) $('wsText').value = '';
  for (const id of ['wsSmaller', 'wsBigger', 'wsHead', 'wsDel', 'wsDone', 'wsKiBtn']) $(id).disabled = !fl;
  // KI-Leiste nur für Felder mit Text, die keine Ankreuzfelder sind
  $('wsKiBtn').hidden = !!fl && fl.art === 'ankreuzen';
  $('wsPr').hidden = !fl?.pruefen;
  if (!fl || WS.undo?.id !== fl?.id) { $('wsKiBar').hidden = true; $('wsKiUndo').hidden = true; $('wsKiMsg').hidden = true; }
  WS.headUpd?.();
}
function wsBind() {
  const layer = $('wsLayer');
  const pgMM = () => WS.pages[pageNo];
  let drag = null, dragged = false;
  // Tippen auf eine freie Stelle: neues Feld dort anlegen
  layer.addEventListener('click', e => {
    if (dragged) { dragged = false; return; }
    const fe = e.target.closest('.wf');
    if (fe) { wsSelect(fe.dataset.id, true); return; }
    const pg = pgMM(), r = layer.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * pg.w, py = (e.clientY - r.top) / r.height * pg.h;
    const size = WS.lastSize || 8;
    // Tippen auf oder knapp über eine erkannte Schreiblinie: Feld genau auf die Linien setzen
    const spot = wsSpots(pg).find(b => px > b.x0 - 3 && px < b.x1 + 3 && py > b.lines[0] - b.step * 1.1 && py < b.lines[b.lines.length - 1] + 2);
    let fl;
    if (spot) {
      const i = Math.max(0, spot.lines.findIndex(y => py < y + 2));
      fl = spotField({ ...spot, lines: spot.lines.slice(i) }, pageNo);
      fl.auto = false;
    } else {
      const x = Math.max(0, px - 1), y = Math.max(0, Math.min(pg.h - size, py - size * 0.6));
      fl = { id: Math.random().toString(36).slice(2, 10), page: pageNo, x, y, w: Math.max(15, Math.min(90, pg.w - x - 6)), h: size, size, text: '', seed: Math.floor(Math.random() * 100000) };
    }
    WS.fields.push(fl);
    wsSelect(fl.id, true);
  });
  layer.addEventListener('pointerdown', e => {
    dragged = false;
    const fe = e.target.closest('.wf');
    if (!fe) return;
    const fl = wsField(fe.dataset.id), r = layer.getBoundingClientRect();
    drag = { fl, size: !!e.target.closest('.wf-h'), sx: e.clientX, sy: e.clientY, k: pgMM().w / r.width, o: { x: fl.x, y: fl.y, w: fl.w, h: fl.h }, moved: false };
    fe.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  layer.addEventListener('pointermove', e => {
    if (!drag || !e.isPrimary) return;
    const dx = (e.clientX - drag.sx) * drag.k, dy = (e.clientY - drag.sy) * drag.k, { fl, o } = drag, pg = pgMM();
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
    if (!drag.moved) { drag.moved = true; fl.auto = false; if (WS.sel !== fl.id) wsSelect(fl.id, false); }
    if (drag.size) {
      fl.w = Math.max(8, Math.min(pg.w - fl.x, o.w + dx));
      fl.h = Math.max(fl.size * 0.8, Math.min(pg.h - fl.y, o.h + dy));
    } else {
      fl.x = Math.max(-fl.w + 5, Math.min(pg.w - 5, o.x + dx));
      fl.y = Math.max(0, Math.min(pg.h - 4, o.y + dy));
    }
    schedule();
  });
  const end = () => { if (drag?.moved) { dragged = true; wsSave(); } drag = null; };
  // Zwei Finger (Zoomen): angefangenes Verschieben rückgängig machen
  WS.cancelDrag = () => { if (drag) { Object.assign(drag.fl, drag.o); drag = null; schedule(); } dragged = true; };
  layer.addEventListener('pointerup', end);
  layer.addEventListener('pointercancel', end);
  $('wsText').addEventListener('input', e => { const fl = wsField(WS.sel); if (!fl) return; fl.text = e.target.value; wsEigen(fl); wsSave(); schedule(); });
  $('wsAuto').onclick = wsAutoFill;
  $('wsKi').onclick = wsKi;
  addEventListener('scroll', wsDock, { passive: true });
  window.visualViewport?.addEventListener('resize', () => { const fl = wsField(WS.sel); if (fl && !$('wsEdit').hidden) wsReveal(fl); });
  $('wsKiSave').onclick = () => $('openExport').click();
  $('wsKiPr').onclick = () => wsGelbNext();
  $('wsPrOk').onclick = () => { const fl = wsField(WS.sel); if (!fl) return; delete fl.pruefen; wsGelbUpd(); wsSave(); wsGelbNext(fl); };
  $('wsMe').value = S.wsMe || '';
  $('wsWish').value = S.wsWish || '';
  let armedDel = 0;
  $('wsRemove').onclick = () => {
    if (Date.now() - armedDel > 3000) { armedDel = Date.now(); $('wsRemove').textContent = 'Wirklich entfernen?'; setTimeout(() => { $('wsRemove').textContent = 'Arbeitsblatt entfernen'; }, 3000); return; }
    $('wsRemove').textContent = 'Arbeitsblatt entfernen';
    WS.pages = []; WS.fields = []; WS.sel = null; WS.name = ''; pageNo = 0; wsEditState(null); histReset('blatt');
    idb.set('seiten', null); idb.set('felder', []);
    for (const id of ['wsKiInfo', 'wsKiSave', 'wsKiPr', 'wsAutoInfo', 'wsInfo', 'wsInfo2']) $(id).hidden = true;
    wsPanel(); renderAll();
  };
  $('wsAllPaste').onclick = async () => { try { $('wsAll').value = await navigator.clipboard.readText(); } catch { $('wsAll').focus(); } };
  $('wsText').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); wsSelect(null); } });
  const resize = d => () => { const fl = wsField(WS.sel); if (!fl) return; delete fl.shrink; fl.size = Math.max(3, Math.min(25, Math.round((fl.size + d) * 2) / 2)); WS.lastSize = fl.size; fl.h = Math.max(fl.h, fl.size); wsSave(); schedule(); };
  $('wsSmaller').onclick = resize(-0.5);
  $('wsBigger').onclick = resize(0.5);
  keepFocus($('wsHead'));
  $('wsHead').onclick = () => toggleHeading($('wsText'));
  WS.headUpd = headState($('wsText'), $('wsHead'));
  $('wsKiBtn').onclick = () => { $('wsKiBar').hidden = !$('wsKiBar').hidden; $('wsKiBtn').setAttribute('aria-expanded', !$('wsKiBar').hidden); };
  for (const b of $('wsKiBar').querySelectorAll('[data-redo]')) b.onclick = () => wsKiRedo(b.dataset.redo);
  $('wsKiUndo').onclick = () => { const fl = WS.undo && wsField(WS.undo.id); if (!fl) return; fl.text = WS.undo.text; $('wsText').value = fl.text; WS.undo = null; $('wsKiUndo').hidden = true; wsSave(); schedule(); };
  $('wsDel').onclick = () => { WS.fields = WS.fields.filter(f => f.id !== WS.sel); wsSelect(null); };
  $('wsDone').onclick = () => wsSelect(null);
  for (const id of ['wsFile', 'wsFile2']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; wsUpload(f); };
  // Am Computer: Datei auf die Vorschau ziehen
  $('desk').addEventListener('dragover', e => { if (S.mode === 'blatt') e.preventDefault(); });
  $('desk').addEventListener('drop', e => { if (S.mode !== 'blatt') return; e.preventDefault(); wsUpload(e.dataTransfer.files[0]); });
  let armed = 0;
  $('wsClear').onclick = () => {
    if (Date.now() - armed > 3000) { armed = Date.now(); $('wsClear').textContent = 'Wirklich alle Felder löschen?'; setTimeout(() => { $('wsClear').textContent = 'Alle Felder löschen'; }, 3000); return; }
    WS.fields = []; WS.sel = null; wsEditState(null); $('wsClear').textContent = 'Alle Felder löschen'; wsSave(); renderAll();
  };
  for (const b of $('mode').children) b.onclick = () => setMode(b.dataset.m);
}
function wsPanel() {
  const zu = S.mode === 'blatt' && !darfBlatt(), has = WS.pages.length > 0 && !zu;
  $('gen').classList.toggle('zu', zu); aboCard(zu);
  $('wsLoaded').hidden = !has; $('wsStart').hidden = has;
  // Ohne Blatt nur Hochladen und die drei Schritte zeigen
  const leer = S.mode === 'blatt' && !has;
  $('gen').classList.toggle('leer', leer);
  if (leer) showTab('text', true);
  if (has) { $('wsName').textContent = WS.name; $('wsCount').textContent = `${WS.pages.length} ${WS.pages.length === 1 ? 'Seite' : 'Seiten'}`; }
}
function setMode(m) {
  S.mode = m === 'blatt' ? 'blatt' : 'text'; limitUpd();
  const blatt = S.mode === 'blatt';
  for (const b of $('mode').children) b.setAttribute('aria-pressed', b.dataset.m === S.mode);
  $('gen').classList.toggle('blatt', blatt);
  zoomF = 1;
  $('tabs').querySelector('[data-tab=paper]').hidden = blatt;
  $('tabs').querySelector('[data-tab=text]').textContent = blatt ? 'Blatt' : 'Text';
  $('size').closest('.sl').hidden = blatt;
  $('wsLayer').hidden = !blatt;
  if (!blatt) { $('sheetWrap').hidden = false; $('wsEmpty').hidden = true; $('wsEdit').hidden = true; $('wsHint').hidden = true; if (WS.sel) wsSelect(null); }
  wsEditState(WS.sel && wsField(WS.sel));
  $('withPaperLabel').textContent = blatt ? 'Arbeitsblatt mit ins PDF (aus: nur deine Schrift, z. B. zum Bedrucken des echten Blatts)' : 'Papier mit ins PDF';
  const cur = $('tabs').querySelector('[aria-selected=true]')?.dataset.tab;
  showTab(blatt && cur === 'paper' ? 'text' : cur || 'text', true);
  wsPanel();
  pageNo = 0;
  undoUpd();
  schedule();
}
// Export-Hilfen für das Arbeitsblatt
async function wsBackgrounds() {
  return Promise.all(WS.pages.map(async p => ({ w: p.w, h: p.h, iw: p.iw, ih: p.ih, jpeg: new Uint8Array(await p.blob.arrayBuffer()) })));
}
function wsRender(cv, i) {
  const pg = WS.pages[i], ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(pg.img, 0, 0, cv.width, cv.height);
  drawInk(ctx, WS.fields.filter(fl => fl.page === i).flatMap(fieldGlyphs), S, cv.width / pg.w);
}
function wsNeedSheet() {
  if (WS.pages.length) return false;
  status('Lade zuerst ein Arbeitsblatt hoch (Reiter <b>Blatt</b>).');
  return true;
}

// ---------- Eigene Handschrift aufnehmen ----------
const CHARS = [...'abcdefghijklmnopqrstuvwxyzäöüßABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789.,;:!?-()"\'/+=%&'];
const rec = { i: 0, strokes: [], cur: null, xhPx: 1, base: 1 };
function padSize() {
  const cv = $('pad'), dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientWidth / 2 * dpr);
  rec.xhPx = Math.min(cv.height / 3.6, cv.width / 6); rec.base = cv.height * 0.64;
}
function padDraw() {
  const cv = $('pad'), ctx = cv.getContext('2d'), W = cv.width, H = cv.height, u = rec.xhPx / 100;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  // Wie im Schreibheft: Hilfslinien und das Zeichen ganz blass als Vorlage
  const line = (y, col, dash, w = 1) => {
    ctx.setLineDash(dash || []); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, W / 600) * w;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  };
  ctx.fillStyle = 'rgba(58,91,217,.05)'; ctx.fillRect(0, rec.base - rec.xhPx, W, rec.xhPx);
  line(rec.base - 1.65 * rec.xhPx, '#d5d9e6', [W / 90, W / 110]);
  line(rec.base - rec.xhPx, '#b7c3ee');
  line(rec.base, '#3a5bd9', null, 1.6);
  line(rec.base + 0.85 * rec.xhPx, '#d5d9e6', [W / 90, W / 110]);
  ctx.setLineDash([]);
  const ch = CHARS[rec.i];
  ctx.font = `${Math.round(rec.xhPx / 0.53)}px -apple-system, "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(20,24,58,.09)'; ctx.fillText(ch, W * 0.08, rec.base);
  ctx.strokeStyle = '#14183a'; ctx.lineWidth = W / 170; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const s of rec.strokes) { const pts = s.map(([x, y]) => [x * u, rec.base + y * u]); if (pts.length === 1) pts.push([pts[0][0] + 1, pts[0][1]]); trace(ctx, pts, 1); }
  ctx.stroke();
}
function recLoadChar() {
  const ch = CHARS[rec.i];
  $('cur').textContent = ch === ' ' ? 'Leerzeichen' : ch;
  $('pad').setAttribute('aria-label', `Schreibfeld für „${ch}“`);
  const done = CHARS.filter(c => own[c]).length;
  $('recStep').textContent = `Zeichen ${rec.i + 1} von ${CHARS.length}`;
  $('recBar').style.width = (done / CHARS.length * 100) + '%';
  recPreview();
  const g = own[ch], links = $('pad').width * 0.08 / (rec.xhPx / 100); // genau auf der blassen Vorlage
  rec.strokes = g ? g.slice(1).map(s => { const p = []; for (let i = 0; i < s.length; i += 2) p.push([s[i] + links, s[i + 1]]); return p; }) : [];
  padDraw();
  $('charGrid').innerHTML = CHARS.map((c, i) => `<button type="button" data-i="${i}" class="${own[c] ? 'done' : ''}${i === rec.i ? ' now' : ''}">${esc(c)}</button>`).join('');
  $('recCount').textContent = `${done} von ${CHARS.length}`;
}
// Vorschau: ein Satz in der bisher aufgenommenen Schrift (fehlende Zeichen blass aus der Ersatzschrift)
function recPreview() {
  $('recLab').textContent = CHARS.every(c => own[c]) ? 'So sieht deine Schrift aus' : 'So sieht deine Schrift aus (blass = fehlt noch)';
  const cv = $('recPrevw');
  if (cv) sample(cv, 'own', getComputedStyle($('rec')).color, 'Hallo, so schreibe ich!');
}
function recCommit() {
  const ch = CHARS[rec.i];
  const st = rec.strokes.filter(s => s.length);
  if (!st.length) { if (own[ch]) { delete own[ch]; ownChanged([ch]); } return; }
  let minX = Infinity, maxX = -Infinity;
  for (const s of st) for (const [x] of s) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
  const g = [Math.round(Math.max(maxX - minX, 20) + 22)];
  for (const s of st) {
    const flat = [];
    let last = null;
    for (const [x, y] of s) {
      if (last && Math.hypot(x - last[0], y - last[1]) < 1.5) continue;
      flat.push(Math.round(x - minX + 8), Math.round(y)); last = [x, y];
    }
    if (flat.length === 2) flat.push(flat[0] + 1, flat[1]);
    g.push(flat);
  }
  const neu = duenner(ohneKleckse(g));
  if (JSON.stringify(own[ch]) === JSON.stringify(neu)) return;
  own[ch] = neu; S.font = 'own'; // wer schreibt, will die eigene Schrift auch sehen
  ownChanged([ch]); sichern();
}
function openRecorder() {
  $('rec').classList.add('open');
  rec.i = Math.max(0, CHARS.findIndex(c => !own[c]));
  requestAnimationFrame(() => { padSize(); recLoadChar(); });
}
function recBind() {
  const cv = $('pad');
  const at = e => { const r = cv.getBoundingClientRect(), u = rec.xhPx / 100; return [((e.clientX - r.left) * cv.width / r.width) / u, ((e.clientY - r.top) * cv.height / r.height - rec.base) / u]; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); rec.cur = [at(e)]; rec.strokes.push(rec.cur); padDraw(); e.preventDefault(); });
  cv.addEventListener('pointermove', e => {
    if (!rec.cur) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) rec.cur.push(at(ev));
    padDraw();
  });
  const up = () => { if (rec.cur) { rec.cur = null; recCommit(); recPreview(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('recNext').onclick = () => { recCommit(); rec.i = (rec.i + 1) % CHARS.length; recLoadChar(); };
  $('recPrev').onclick = () => { recCommit(); rec.i = (rec.i - 1 + CHARS.length) % CHARS.length; recLoadChar(); };
  $('recClear').onclick = () => { rec.strokes = []; recCommit(); recLoadChar(); };
  $('charGrid').onclick = e => { const b = e.target.closest('button'); if (!b) return; recCommit(); rec.i = +b.dataset.i; recLoadChar(); };
  $('recClose').onclick = () => {
    recCommit(); ownPush();
    $('rec').classList.remove('open');
    if (Object.keys(own).length) S.font = 'own';
    fontList(); inkList(); schedule(); renderDemos();
  };
  $('recSave').onclick = async () => {
    recCommit();
    const r = await saveFile('Meine Handschrift.json', new Blob([JSON.stringify(own)], { type: 'application/json' }));
    $('recSave').textContent = r.ok ? 'Gesichert ✓' : 'Nicht gesichert';
    setTimeout(() => { $('recSave').textContent = 'Schrift sichern'; }, 2500);
  };
  $('recLoad').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file || file.size > 5e6) return;
    try {
      const o = validOwn(JSON.parse(await file.text()));
      if (!o || !Object.keys(o).length) return;
      own = o; ownChanged(CHARS); rec.i = 0; recLoadChar();
    } catch { }
  };
  let armed = 0;
  $('recWipe').onclick = () => {
    if (Date.now() - armed > 3000) { armed = Date.now(); $('recWipe').textContent = 'Wirklich alles löschen?'; setTimeout(() => { $('recWipe').textContent = 'Alles löschen'; }, 3000); return; }
    own = {}; ownChanged(CHARS); rec.strokes = []; recLoadChar(); $('recWipe').textContent = 'Alles löschen';
  };
  new ResizeObserver(() => { if ($('rec').classList.contains('open')) { padSize(); padDraw(); } }).observe(cv);
}

// ---------- Konto (Anmeldung, Handschrift auf allen Geräten) ----------
// TESTSEITE: eigener Dienst im Worker „schriftly-ki“ (ki/konto.js), getrennt von den Konten der echten Seite.
// Anmelden mit Benutzername + Passwort, mit Google oder mit Apple (wenn im Worker eingerichtet).
const KONTO_URL = 'https://schriftly-ki.schriftly.workers.dev/konto';
let konto = store.get('schriftlytest.konto'); // { name, token }
const kontoApi = async (path, opts = {}) => {
  const r = await fetch(KONTO_URL + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(konto?.token ? { Authorization: 'Bearer ' + konto.token } : {}), ...opts.headers } }).catch(() => { throw new Error('Keine Verbindung. Prüf dein Internet und versuch es noch einmal.'); });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && konto && !/anmelden|registrieren|zuruecksetzen/.test(path)) { konto = null; store.set('schriftlytest.konto', null); kontoShow(); if (path !== '/abmelden') toast(/gesperrt/.test(d.fehler) ? d.fehler : 'Du wurdest hier abgemeldet. Bitte melde dich neu an.'); }
  if (!r.ok) throw new Error(d.fehler || 'Das hat nicht geklappt. Bist du mit dem Internet verbunden?');
  return d;
};
let pushT = 0, pushing = Promise.resolve();
// Zu jedem Zeichen gehört die Zeit der letzten Änderung (z), dazu das Konto, zu dem die Schrift auf diesem Gerät gehört (von).
// So gewinnt beim Abgleich je Zeichen immer das neuere, und nichts geht verloren (im Dienst noch einmal genauso: schriftSpeichern() in ki/konten.js).
let ownMeta = { von: '', z: {}, ...store.get('schriftlytest.schriftMeta') };
const ownStore = () => { store.set('schriftlytest.schrift', own); store.set('schriftlytest.schriftMeta', ownMeta); };
// Eigene Schrift wurde geändert: sofort lokal speichern und (angemeldet) nach einer Schreibpause hochladen
function ownChanged(chars) {
  const t = Date.now(); for (const c of chars) ownMeta.z[c] = t;
  ownMeta.neu = true; ownStore();
  clearTimeout(pushT);
  if (konto) pushT = setTimeout(ownPush, 6000);
}
function ownPush() {
  clearTimeout(pushT);
  if (!konto || !ownMeta.neu || ownMeta.von !== konto.name) return pushing;
  const stand = JSON.stringify(ownMeta.z);
  return pushing = pushing.then(() => kontoApi('/schrift', { method: 'PUT', body: JSON.stringify({ ...own, _z: ownMeta.z }) }))
    .then(() => { if (JSON.stringify(ownMeta.z) === stand) { ownMeta.neu = false; ownStore(); } }).catch(() => { });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') ownPush(); else limitHolen(); });
setInterval(() => { if (document.visibilityState === 'visible') limitHolen(); }, 300000);
// Nach dem Anmelden / beim Start: Schrift aus dem Konto und von diesem Gerät zusammenführen
async function kontoSync(login) {
  if (!konto) return '';
  const d = await kontoApi('/schrift');
  if (!!d.admin !== !!konto.admin) { konto.admin = !!d.admin; store.set('schriftlytest.konto', konto); if ($('konto').classList.contains('open') && $('kOut')) kontoView('me'); }
  if (!!d.abo !== hatAbo()) { konto.abo = !!d.abo; store.set('schriftlytest.konto', konto); aboUpd(); }
  const dort = validOwn(d.schrift) || {}, dz = d.schrift?._z || {}, warLeer = !Object.keys(own).length, dortN = Object.keys(dort).length;
  const mein = ownMeta.von === konto.name, fremd = !mein && !!ownMeta.von && dortN > 0; // Schrift eines anderen Kontos nicht mischen
  const hier = fremd ? {} : own, hz = mein ? ownMeta.z : {}, neu = {}, z = {};
  let hoch = false;
  for (const c of new Set([hier, dort, hz, dz].flatMap(Object.keys))) {
    const a = hz[c] || 0, b = dz[c] || 0, nimm = a > b || (!dort[c] && (a === b || !mein));
    const g = nimm ? hier[c] : dort[c];
    if (g) neu[c] = g;
    z[c] = nimm ? a || (g ? Date.now() : 0) : b;
    if (nimm && (g || a > b)) hoch = true;
  }
  own = neu; ownMeta = { von: konto.name, z, neu: hoch }; ownStore();
  const n = Object.keys(own).length;
  if (n && (login || warLeer)) S.font = 'own';
  fontList(); inkList(); schedule(); renderDemos();
  if ($('rec').classList.contains('open') && !rec.strokes.length) recLoadChar(); // Aufnahme war schon offen: sonst gälte das leere Feld als gelöscht
  if (hoch) await ownPush();
  if (n) return dortN ? `Deine Handschrift (${n} Zeichen) ist geladen.` : 'Deine Handschrift von diesem Gerät ist jetzt im Konto gespeichert.';
  return 'Nimm jetzt deine Handschrift auf – sie wird automatisch im Konto gespeichert.';
}
function kontoShow() {
  if (!$('kontoBtn')) return;
  const shown = konto ? (konto.anzeige || konto.name) : 'Anmelden';
  $('kontoLabel').textContent = shown;
  $('kontoBtn').title = konto ? 'Konto: ' + shown : 'Anmelden oder Konto anlegen';
  fontList();
  aboUpd();
}
// ---------- Abo: Arbeitsblätter gehen nur mit Abo (der Dienst prüft es bei der KI noch einmal). Alle anderen sehen dasselbe Beispiel-Blatt. ----------
function hatAbo() { return !!konto?.abo; }
const darfBlatt = hatAbo;
let aboZeigen = false; // „Ich habe einen Code“ angetippt
// Einladung: Der Link …/?code=XXXX-XXXX-XXXX (von statistik.html) bringt einen Gratis-Code mit. Er wird gemerkt, bis er eingelöst ist.
let einladung = ''; try { einladung = sessionStorage.getItem('schriftlytest.code') || ''; } catch {}
const einladungMerken = c => { einladung = c; try { c ? sessionStorage.setItem('schriftlytest.code', c) : sessionStorage.removeItem('schriftlytest.code'); } catch {} };
function einladungLesen() {
  const q = new URLSearchParams(location.search), c = (q.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);
  if (!q.has('code')) return;
  q.delete('code'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); // der Code soll nicht in der Adresse stehen bleiben
  if (c.length < 8 || hatAbo()) return;
  einladungMerken(c.replace(/(.{4})(?=.)/g, '$1-')); aboZeigen = true; S.mode = 'blatt';
  setTimeout(() => $('generator').scrollIntoView(), 300);
}
function aboUpd() { limitUpd(); limitHolen(); if (S.mode === 'text' && LIMIT_AN) renderAll(); if (S.mode === 'blatt' && $('gen').classList.contains('zu') === darfBlatt()) setMode('blatt'); else if (S.mode === 'blatt') aboCard(!darfBlatt()); }
function aboCard(zu) {
  if (!$('wsAbo')) return;
  const ein = einladung && !hatAbo(), form = zu && !!konto && (aboZeigen || !!ein);
  $('wsAbo').hidden = !zu; $('wsUp').hidden = zu;
  $('aboT').textContent = ein ? 'Dein Gratis-Code ist da' : 'Eigene Blätter füllst du mit dem Abo aus';
  $('aboP').textContent = !ein ? 'PDF oder Foto hochladen, die KI schreibt die Lösungen in deiner Handschrift hinein.\n4,99 € im Monat · bald verfügbar'
    : konto ? 'Tippe auf „Freischalten“, dann kannst du für immer gratis Arbeitsblätter ausfüllen.' : 'Melde dich an, dann kannst du für immer gratis Arbeitsblätter ausfüllen.';
  if (ein && !$('aboIn').value) $('aboIn').value = einladung;
  $('aboLogin').hidden = !ein || !!konto; $('aboForm').hidden = !form; $('aboFrei').hidden = form || !!ein && !konto;
}
// Code einlösen: beim Arbeitsblatt (abo…) oder im Konto-Fenster (kCode…)
async function aboCode(feld = 'aboIn', meldung = 'aboErr', knopf = 'aboGo') {
  const inp = $(feld), btn = $(knopf), say = t => { if ($(meldung)) $(meldung).textContent = t; };
  if (!inp.value.trim()) return say('Bitte gib deinen Code ein.');
  btn.disabled = true; say('');
  try {
    const d = await kontoApi('/abo', { method: 'POST', body: JSON.stringify({ code: inp.value }) });
    konto.token = d.token; konto.abo = true; store.set('schriftlytest.konto', konto);
    inp.value = $('aboIn').value = ''; aboZeigen = false; einladungMerken(''); aboUpd();
  } catch (e) { say(e.message); }
  btn.disabled = false;
  return hatAbo();
}
// Abmelden. Ist die Handschrift sicher im Konto, verschwindet sie von diesem Gerät: Auf dem Schul-iPad soll niemand mit deiner Schrift schreiben
async function kontoAb() {
  await ownPush();
  const da = Object.keys(own).length > 0; let sicher = false;
  if (da && !ownMeta.neu) try { const d = await kontoApi('/schrift'); sicher = Object.keys(own).every(c => d.schrift?.[c]); } catch { } // lieber einmal zu viel nachsehen
  if (sicher) { own = {}; ownMeta = { von: '', z: {} }; ownStore(); if (S.font === 'own') S.font = 'r_a'; }
  kontoApi('/abmelden', { method: 'POST' }).catch(() => { }); konto = null; store.set('schriftlytest.konto', null); kontoShow(); inkList(); schedule(); renderDemos();
  return { da, sicher };
}
function kontoView(view, msg = '') {
  // Zum Speichern angemeldet: gleich zurück zum Speichern-Fenster
  if (view === 'me' && limitNachLogin && konto) { limitNachLogin = false; $('konto').classList.remove('open'); return $('openExport').click(); }
  const B = $('kBody'), T = t => { $('kTitle').textContent = t; };
  const err = '<p class="kerr" id="kErr" role="alert"></p>';
  const nameIn = '<label for="kName">Benutzername</label><input id="kName" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30">';
  if (view === 'login') {
    T('Anmelden');
    B.innerHTML = `<p>${msg ? 'Tippe auf den Google-Knopf. Danach kannst du gleich speichern.' : 'Mit einem Konto speicherst du deine Lernzettel und hast deine eigene Handschrift auf allen Geräten.'}</p><div id="kSocial"></div>${nameIn}<label for="kPw">Passwort</label><input id="kPw" type="password" autocomplete="current-password">${err}<button class="primary" id="kGo" type="button">Anmelden</button><div class="klinks"><button type="button" data-v="register">Neues Konto anlegen</button><button type="button" data-v="reset">Passwort vergessen?</button></div>`;
  } else if (view === 'register') {
    T('Konto anlegen');
    B.innerHTML = `<div id="kSocial"></div><p>Mit Benutzername und Passwort – keine E-Mail nötig. Im selben WLAN und auf demselben Gerät teilen sich solche Konten das Gratis-Speichern. Mit Google hast du dein eigenes.</p>${nameIn}<label for="kPw">Passwort (mindestens 8 Zeichen)</label><input id="kPw" type="password" autocomplete="new-password"><label for="kPw2">Passwort wiederholen</label><input id="kPw2" type="password" autocomplete="new-password">${err}<button class="primary" id="kGo" type="button">Konto anlegen</button><div class="klinks"><button type="button" data-v="login">Ich habe schon ein Konto</button></div>`;
  } else if (view === 'reset') {
    T('Passwort vergessen');
    B.innerHTML = `<p>Gib deinen Benutzernamen und den <b>Notfall-Code</b> ein, den du beim Anlegen des Kontos bekommen hast. Dann kannst du ein neues Passwort wählen.</p>${nameIn}<label for="kCode">Notfall-Code</label><input id="kCode" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"><label for="kPw">Neues Passwort (mindestens 8 Zeichen)</label><input id="kPw" type="password" autocomplete="new-password">${err}<button class="primary" id="kGo" type="button">Neues Passwort speichern</button><div class="klinks"><button type="button" data-v="login">Zurück zum Anmelden</button></div>`;
  } else if (view === 'passwort') {
    T('Passwort ändern');
    B.innerHTML = `<p>Danach sind alle anderen Geräte abgemeldet, und du bekommst einen neuen Notfall-Code.</p><label for="kAlt">Bisheriges Passwort</label><input id="kAlt" type="password" autocomplete="current-password"><label for="kPw">Neues Passwort (mindestens 8 Zeichen)</label><input id="kPw" type="password" autocomplete="new-password"><label for="kPw2">Neues Passwort wiederholen</label><input id="kPw2" type="password" autocomplete="new-password">${err}<button class="primary" id="kGo" type="button">Passwort ändern</button><div class="klinks"><button type="button" data-v="me">Zurück</button></div>`;
  } else if (view === 'code') {
    T('Dein Notfall-Code');
    B.innerHTML = `<p>${msg.neu ? 'Dein Passwort ist geändert, der alte Notfall-Code gilt nicht mehr. ' : ''}<b style="color:var(--ink)">Schreib dir diesen Code auf</b> oder mach ein Bildschirmfoto. Wenn du dein Passwort vergisst, kommst du nur mit ihm wieder in dein Konto.</p><div class="kcode" id="kCodeShow"></div><button class="gbtn" id="kCopy" type="button">Code kopieren</button><label class="kok"><input type="checkbox" id="kOk"> Ich habe den Code aufgeschrieben.</label>${err}<button class="primary" id="kGo" type="button" disabled>Weiter</button>`;
    $('kCodeShow').textContent = msg.code;
    $('kCopy').onclick = async () => { try { await navigator.clipboard.writeText(msg.code); $('kCopy').textContent = 'Kopiert ✓'; } catch { } };
    $('kOk').onchange = e => { $('kGo').disabled = !e.target.checked; $('kErr').textContent = ''; };
    $('kGo').onclick = () => kontoView('me', msg.next);
    return;
  } else {
    T('Dein Konto');
    B.innerHTML = `<div class="kme"><small>Angemeldet als</small><b></b><small>${hatAbo() ? 'Abo aktiv ✓ · auf bis zu 5 Geräten' : 'Kein Abo'}</small></div><p id="kMsg"></p><button class="primary" id="kRec" type="button">${Object.keys(own).length ? 'Eigene Handschrift bearbeiten' : 'Eigene Handschrift aufnehmen'}</button>${hatAbo() ? '' : `<button class="gbtn" id="kCodeB" type="button">Code einlösen</button><div id="kCodeF" hidden><label for="kCodeIn">Dein Code</label><input id="kCodeIn" placeholder="Code eingeben" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40"><p class="kerr" id="kCodeE" role="alert"></p><button class="primary" id="kCodeG" type="button">Freischalten</button></div>`}${konto.admin ? '<a class="gbtn" href="statistik.html">Statistik ansehen</a>' : ''}<button class="gbtn" id="kOut" type="button">Abmelden</button><button class="gbtn" id="kDel" type="button" style="color:#ff3b30">Konto löschen</button>${err}<div class="klinks">${konto.via ? '' : '<button type="button" data-v="passwort">Passwort ändern</button>'}<button type="button" id="kAlle">Andere Geräte abmelden</button></div>`;
    $('kMsg').textContent = msg || 'Deine eigene Handschrift wird automatisch in deinem Konto gespeichert und ist auf jedem Gerät da, auf dem du dich anmeldest.';
    B.querySelector('.kme b').textContent = konto.anzeige || konto.name;
    if (konto.via) B.querySelector('.kme small').textContent = 'Angemeldet mit ' + (konto.via === 'google' ? 'Google' : 'Apple') + ' als';
    $('kRec').onclick = () => { $('konto').classList.remove('open'); openRecorder(); };
    if ($('kCodeB')) {
      const los = async () => { if (await aboCode('kCodeIn', 'kCodeE', 'kCodeG')) kontoView('me', 'Dein Abo ist freigeschaltet, für immer gratis. Du kannst jetzt Arbeitsblätter ausfüllen und unbegrenzt Lernzettel speichern.'); };
      $('kCodeB').onclick = () => { $('kCodeB').hidden = true; $('kCodeF').hidden = false; $('kCodeIn').focus(); };
      $('kCodeG').onclick = los; $('kCodeIn').onkeydown = e => { if (e.key === 'Enter' && !$('kCodeG').disabled) los(); };
    }
    $('kOut').onclick = async () => {
      $('kOut').disabled = true; const { da, sicher } = await kontoAb();
      kontoView('login'); if (da) { $('kErr').textContent = sicher ? 'Du bist abgemeldet. Deine Handschrift ist sicher im Konto und wieder da, sobald du dich anmeldest.' : 'Du bist abgemeldet. Deine Handschrift konnte gerade nicht ins Konto und bleibt deshalb auf diesem Gerät.'; $('kErr').classList.add('gut'); }
    };
    $('kAlle').onclick = async () => {
      try { const d = await kontoApi('/ueberall', { method: 'POST' }); konto.token = d.token; store.set('schriftlytest.konto', konto); $('kMsg').textContent = 'Alle anderen Geräte sind jetzt abgemeldet. Hier bleibst du angemeldet.'; }
      catch (e) { $('kErr').textContent = e.message; }
    };
    for (const b of B.querySelectorAll('.klinks [data-v]')) b.onclick = () => kontoView(b.dataset.v);
    let armed = 0;
    $('kDel').onclick = async () => {
      if (Date.now() - armed > 4000) { armed = Date.now(); $('kDel').textContent = 'Wirklich löschen? Nochmal tippen'; setTimeout(() => { if ($('kDel')) $('kDel').textContent = 'Konto löschen'; }, 4000); return; }
      try { await kontoApi('/konto', { method: 'DELETE' }); konto = null; ownMeta.von = ''; ownStore(); store.set('schriftlytest.konto', null); kontoShow(); kontoView('login'); $('kErr').textContent = 'Dein Konto ist gelöscht. Deine Handschrift bleibt nur noch auf diesem Gerät.'; $('kErr').classList.add('gut'); }
      catch (e) { $('kErr').textContent = e.message; }
    };
    return;
  }
  for (const b of B.querySelectorAll('.klinks [data-v]')) b.onclick = () => kontoView(b.dataset.v);
  if ($('kSocial')) kontoSocial($('kSocial'));
  const go = async () => {
    const v = id => ($(id)?.value || ''), say = t => { $('kErr').textContent = t; $('kErr').classList.remove('gut'); };
    const name = v('kName').trim(), pw = v('kPw'), aendern = view === 'passwort';
    const leer = [...B.querySelectorAll('input')].find(i => !i.value.trim()); // gleich in das Feld springen, das noch fehlt
    if (leer) { say('Bitte fülle alle Felder aus.'); return leer.focus(); }
    if ($('kPw2') && pw !== v('kPw2')) { say('Die beiden Passwörter sind nicht gleich.'); return $('kPw2').select(); }
    $('kGo').disabled = true; say('');
    try {
      if (aendern) {
        const d = await kontoApi('/passwort', { method: 'POST', body: JSON.stringify({ alt: v('kAlt'), passwort: pw }) });
        konto.token = d.token; store.set('schriftlytest.konto', konto);
        return kontoView('code', { code: d.notfallcode, neu: true });
      }
      const path = { login: '/anmelden', register: '/registrieren', reset: '/zuruecksetzen' }[view];
      const d = await kontoApi(path, { method: 'POST', body: JSON.stringify({ name, passwort: pw, notfallcode: v('kCode') }) });
      await kontoDone(d);
    } catch (e) { say(e.message); $('kGo').disabled = false; }
  };
  $('kGo').onclick = go;
  for (const i of B.querySelectorAll('input')) i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  if (msg !== 'google') setTimeout(() => ($('kName') || $('kAlt'))?.focus(), 50);
}
async function kontoDone(d, via) {
  konto = { name: d.name, token: d.token, anzeige: d.anzeige, via }; store.set('schriftlytest.konto', konto); kontoShow();
  let info = ''; try { info = await kontoSync(true); } catch { }
  if (einladung && !hatAbo()) { $('aboIn').value = einladung; info = await aboCode() ? 'Dein Abo ist freigeschaltet, für immer gratis. Du kannst jetzt Arbeitsblätter ausfüllen und unbegrenzt Lernzettel speichern.' : `Dein Gratis-Code: ${$('aboErr').textContent}`; }
  if (d.notfallcode) kontoView('code', { code: d.notfallcode, next: info }); else kontoView('me', info);
}
// Google und Apple: Knöpfe nur, wenn im Dienst eingerichtet (öffentliche Kennungen kommen von /config)
let kontoCfg = null;
const loadScript = src => new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('Laden fehlgeschlagen')); document.head.append(s); });
async function kontoSocial(box) {
  try { kontoCfg ||= await kontoApi('/config'); } catch { return; }
  const say = t => { const e = $('kErr'); if (e) e.textContent = t; };
  const social = async (via, token, vorname) => {
    try { await kontoDone(await kontoApi('/' + via, { method: 'POST', body: JSON.stringify({ token, vorname }) }), via); }
    catch (e) { say(e.message); }
  };
  if (!kontoCfg.google && !kontoCfg.apple) return;
  box.className = 'ksocial';
  if (kontoCfg.apple) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'kapple';
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.4 2-3.6 2.1-3.6-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.2 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-4zM14 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z"/></svg>Mit Apple anmelden';
    b.onclick = async () => {
      try {
        await loadScript('https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/de_DE/appleid.auth.js');
        AppleID.auth.init({ clientId: kontoCfg.apple, scope: 'name email', redirectURI: location.origin + location.pathname, usePopup: true });
        const r = await AppleID.auth.signIn();
        social('apple', r.authorization.id_token, r.user?.name?.firstName);
      } catch (e) { if (e?.error !== 'popup_closed_by_user') say('Anmelden mit Apple hat nicht geklappt.'); }
    };
    box.append(b);
  }
  if (kontoCfg.google) {
    const g = document.createElement('div'); g.className = 'kgoogle'; box.append(g);
    try {
      await loadScript('https://accounts.google.com/gsi/client?hl=de');
      if (!kontoCfg.bereit) google.accounts.id.initialize({ client_id: kontoCfg.google, callback: r => social('google', r.credential), ux_mode: 'popup' });
      kontoCfg.bereit = true;
      google.accounts.id.renderButton(g, { theme: (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : '')) === 'dark' ? 'filled_black' : 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'de', width: Math.min(360, box.clientWidth || 320) });
    } catch { g.remove(); }
  }
  const or = document.createElement('p'); or.className = 'kor'; or.textContent = 'oder'; if (box.children.length) box.append(or); // Google blockiert? Dann ohne „oder“
}
function kontoOpen(view, msg) { kontoView(view || (konto ? 'me' : 'login'), msg); $('konto').classList.add('open'); }
// Der Notfall-Code ist nur einmal zu sehen: Das Fenster geht erst zu, wenn man ihn aufgeschrieben hat
function kontoZu() {
  if ($('kCodeShow') && $('konto').classList.contains('open') && !$('kOk').checked) { $('kErr').textContent = 'Schreib dir zuerst den Code auf und setz das Häkchen. Er wird nur dieses eine Mal gezeigt.'; return $('kErr').scrollIntoView({ block: 'nearest' }); }
  $('konto').classList.remove('open');
}
function kontoBind() {
  if (!$('kontoBtn')) return; // alte Ansicht (alt.html) ohne Konto
  $('kontoBtn').onclick = () => { limitNachLogin = false; kontoOpen(); };
  $('aboLogin').onclick = () => { limitNachLogin = false; kontoOpen(); };
  $('aboGo').onclick = () => aboCode();
  $('aboShow').onclick = () => { aboZeigen = true; aboUpd(); if (konto) $('aboIn').focus(); else { limitNachLogin = false; kontoOpen(); } };
  $('aboIn').addEventListener('keydown', e => { if (e.key === 'Enter') aboCode(); });
  $('kClose').onclick = kontoZu;
  $('konto').onclick = e => { if (e.target === $('konto')) kontoZu(); };
  addEventListener('keydown', e => { if (e.key === 'Escape') kontoZu(); });
  kontoShow();
  if (konto) kontoSync().catch(() => { });
}

// ---------- Bilder auf der Startseite (mit der echten Schrift gezeichnet) ----------
const HERO = `Liebe Mia,

danke für deine Karte! Am Samstag bringe ich die Lernzettel für Bio mit. Ich habe alles noch einmal zusammengefasst:

Die Zelle ist die kleinste Einheit des Lebens. Der Zellkern steuert alle Vorgänge, die Mitochondrien liefern Energie.

Bis bald, deine Lea`;
function demoOpts(o) { return { ...DEF, seed: 3, ...o }; }
function wordBox(page, from, to) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const g of page.slice(from, to)) for (const s of g) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}
function handText(ctx, text, font, x, base, sc, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const ch of text) {
    if (ch === ' ') { x += 70 * sc; continue; }
    const g = glyph(ch, font);
    if (!g) { x += 60 * sc; continue; }
    for (const s of g.slice(1)) {
      const pts = []; for (let i = 0; i < s.length; i += 2) pts.push([x + s[i] * sc, base + s[i + 1] * sc]);
      if (pts.length === 1) pts.push([pts[0][0] + 1, pts[0][1]]);
      trace(ctx, pts, 1);
    }
    x += g[0] * sc;
  }
  ctx.stroke();
}
// ---------- Startseite: Handschrift zum Zuschauen ----------
// Zeichnet Text als SVG, Strich für Strich animiert. k = Höhe von 100 Schrift-Einheiten in em.
// box = [oben, unten]: feste Höhe, damit beim Wechseln der Schrift nichts springt
function handSvg(text, font, { lead = 0, k = 0.5, sw = 8, underline = false, speed = 2400, fit = false, box = null } = {}) {
  const strokes = []; let x = 0, minY = -100, maxY = 0;
  for (const ch of text) {
    if (ch === ' ') { x += 70; continue; }
    const g = glyph(ch, font);
    if (!g) { x += 60; continue; }
    for (const s of g.slice(1)) {
      const pts = []; for (let i = 0; i < s.length; i += 2) pts.push([x + s[i], s[i + 1]]);
      if (pts.length === 1) pts.push([pts[0][0] + 1, pts[0][1]]);
      for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
      strokes.push(pts);
    }
    x += g[0];
  }
  if (underline) { const y = maxY + 22; strokes.push([[-6, y + 3], [x * 0.45, y - 4], [x + 6, y + 1]]); maxY = y + 4; }
  const r = v => Math.round(v * 10) / 10;
  let t = lead, out = '';
  for (const pts of strokes) {
    let d = `M${r(pts[0][0])} ${r(pts[0][1])}`, len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (pts.length === 2) d += `L${r(pts[1][0])} ${r(pts[1][1])}`;
    else {
      for (let i = 1; i < pts.length - 1; i++) { const [a, b] = pts[i], [c, e] = pts[i + 1]; d += `Q${r(a)} ${r(b)} ${r((a + c) / 2)} ${r((b + e) / 2)}`; }
      const l = pts[pts.length - 1]; d += `L${r(l[0])} ${r(l[1])}`;
    }
    const dur = Math.max(0.04, len / speed);
    out += `<path pathLength="1" d="${d}" style="--d:${t.toFixed(2)}s;--t:${dur.toFixed(2)}s"/>`;
    t += dur + 0.03;
  }
  if (box) [minY, maxY] = box;
  const p = sw * 1.5, vh = maxY - minY + 2 * p;
  const html = `<svg aria-hidden="true" viewBox="${r(-p)} ${r(minY - p)} ${r(x + 2 * p)} ${r(vh)}" ${fit ? '' : `style="height:${(vh / 100 * k).toFixed(3)}em;vertical-align:${(-(maxY + p) / 100 * k).toFixed(3)}em"`} stroke-width="${sw}">${out}</svg>`;
  return { html, end: t };
}
let heroFont = null;
// Überschrift „Handschrift.“ immer in der gewählten Schrift: Beim Antippen sieht man oben sofort, wie sie aussieht
function heroHand() {
  const w = $('hwWord');
  if (!F || !w || heroFont === S.font) return;
  w.innerHTML = '<span class="sr">Handschrift.</span>' + handSvg('Handschrift.', S.font, { k: 0.52, sw: 11, underline: true, lead: heroFont === null ? 0.15 : 0, speed: heroFont === null ? 2400 : 6000, box: [-175, 110] }).html;
  heroFont = S.font;
}
// Vier Handschriften zum Antippen unter der Überschrift. Die eigene Schrift steht vorn, eine im Menü gewählte andere an letzter Stelle.
const WAHL4 = ['r_a', 'r_c', 'r_d', 'e_allure'];
let obenAndere = '', obenBild = '';
function schriftWahl() {
  const el = $('fwahl');
  if (!F || !el) return;
  const ids = Object.keys(own).length ? ['own', WAHL4[0], WAHL4[1], WAHL4[3]] : [...WAHL4];
  if (!ids.includes(S.font)) obenAndere = S.font;
  if (obenAndere && !ids.includes(obenAndere)) ids[3] = obenAndere;
  const bild = ids.join() + (ids[0] === 'own' ? JSON.stringify([...'Halo'].map(c => own[c])) : '');
  if (bild !== obenBild) {
    obenBild = bild;
    el.innerHTML = ids.map(id => `<button type="button" data-v="${id}">${handSvg('Hallo', id, { sw: 10, fit: true }).html}<small>${id === 'own' ? 'Meine' : FONTS.find(f => f.id === id).name}</small></button>`).join('');
    for (const b of el.children) b.onclick = () => { S.font = b.dataset.v; fontList(); inkList(); schedule(); };
  }
  for (const b of el.children) b.setAttribute('aria-pressed', b.dataset.v === S.font);
}
function textWidth(text, font) { let w = 0; for (const ch of text) w += ch === ' ' ? 70 : glyph(ch, font)?.[0] ?? 60; return w; }
function renderDemos() {
  if (!F) return;
  // Bilder auf der Startseite immer in A4
  useFormat('a4');
  try { drawDemos(); } finally { useFormat(S.format, S.quer); }
}
function drawDemos() {
  const hero = $('heroCanvas');
  if (hero) { const o = demoOpts({ text: HERO, font: 'r_a', paper: 'breit', size: 44 }); renderPage(hero, layout(o)[0], o); }
  const gn = $('gnCanvas');
  if (gn) {
    const o = demoOpts({ text: 'Dieser Satz ist radierbar.', font: 'r_c', paper: 'kariert', size: 62, seed: 5 });
    const page = layout(o)[0], ctx = gn.getContext('2d');
    const all = wordBox(page, 0, page.length), f = gn.width / (all[2] - all[0] + 24);
    ctx.save(); ctx.translate(-(all[0] - 12) * f, -(all[1] - 14) * f);
    drawPaper(ctx, o, f); drawInk(ctx, page, o, f);
    const [x0, y0, x1, y1] = wordBox(page, 13, 22), p = 2.2;
    ctx.setLineDash([f * 1.2, f * 0.9]); ctx.strokeStyle = '#4a90e2'; ctx.lineWidth = f * 0.35;
    ctx.beginPath(); ctx.roundRect((x0 - p) * f, (y0 - p) * f, (x1 - x0 + 2 * p) * f, (y1 - y0 + 2 * p) * f, f * 2); ctx.stroke();
    ctx.setLineDash([]);
    const label = 'Radieren · Lasso · Farbe', fs = f * 2.6;
    ctx.font = `600 ${fs}px -apple-system, system-ui, sans-serif`;
    const tw = ctx.measureText(label).width, bx = (x0 - p) * f, by = (y1 + p + 2.5) * f;
    ctx.fillStyle = '#1c1c1e'; ctx.beginPath(); ctx.roundRect(bx, by, tw + fs * 1.6, fs * 2, fs * 0.5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, bx + fs * 0.8, by + fs * 1.35);
    ctx.restore();
  }
  const ownC = $('ownCanvas');
  if (ownC) {
    const ctx = ownC.getContext('2d'), W = ownC.width, H = ownC.height, xh = H / 4.2, base = H * 0.62;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const line = (y, c, dash) => { ctx.setLineDash(dash || []); ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); };
    line(base - 1.65 * xh, '#c9cee0', [14, 11]); line(base - xh, '#8fa3e6'); line(base, '#3a5bd9'); line(base + 0.85 * xh, '#c9cee0', [14, 11]);
    ctx.setLineDash([]);
    const font = Object.keys(own).length > 8 ? 'own' : 'schreib', txt = 'Meine Schrift';
    const sc = Math.min(xh / 100 * 1.25, (W * 0.86) / textWidth(txt, font));
    handText(ctx, txt, font, W * 0.07, base, sc, '#14183a', W / 160);
  }
  for (const cv of document.querySelectorAll('canvas.hw')) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, font = cv.dataset.font || 'r_a', txt = cv.dataset.text;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#d0d2d3';
    for (const y of [H * 0.38, H * 0.68]) ctx.fillRect(0, y, W, 2);
    const sc = Math.min(0.5, (W * 0.84) / textWidth(txt, font));
    handText(ctx, txt, font, (W - textWidth(txt, font) * sc) / 2, H * 0.68, sc, '#1f3a9e', 4.5);
  }
}

// ---------- Unterseiten (Impressum, Datenschutz) ----------
function route() {
  const h = location.hash.slice(1), legal = h === 'impressum' || h === 'datenschutz';
  const wasLegal = $('site').hidden;
  $('site').hidden = legal;
  for (const id of ['impressum', 'datenschutz']) $(id).classList.toggle('show', h === id);
  if (legal) scrollTo({ top: 0, behavior: 'instant' });
  else if (wasLegal) { const el = h && document.getElementById(h); el ? el.scrollIntoView() : scrollTo(0, 0); schedule(); }
}

// ---------- Zählen für die Statistik der Betreiberin (ki/statistik.js): ohne Cookies und ohne Kennung ----------
// Gemeldet wird nur, DASS etwas passiert ist: ein Besuch (und von welcher Seite), eine gespeicherte Datei, ein technischer Fehler
const MELDE_URL = 'https://schriftly-ki.schriftly.workers.dev/meldung';
let fehlerNr = 0;
function melden(o) {
  if (navigator.webdriver || navigator.globalPrivacyControl || konto?.admin) return; // keine Tests, nicht die eigenen Besuche
  fetch(MELDE_URL, { method: 'POST', keepalive: true, body: JSON.stringify(o) }).catch(() => { });
}
function besuchMelden() {
  if (/reload|back_forward/.test(performance.getEntriesByType('navigation')[0]?.type)) return;
  let von = new URLSearchParams(location.search).get('von') || ''; // für eigene Links, z. B. …/?von=tiktok
  try { const q = !von && document.referrer && new URL(document.referrer); if (q && q.host !== location.host) von = q.host; } catch { }
  melden({ art: 'besuch', von: von.toLowerCase(), touch: navigator.maxTouchPoints > 1 });
}
// Texte in Anführungszeichen fallen weg: Dort könnte etwas stehen, das jemand geschrieben hat
const fehlerMelden = t => { if (fehlerNr++ < 5) melden({ art: 'fehler', t: String(t).replace(/"[^"]*"?|'[^']*'?|„[^“]*“?/g, '…').slice(0, 150) }); };
addEventListener('error', e => { if (e.message && e.filename?.startsWith(location.origin)) fehlerMelden(`${e.message} – ${e.filename.split('/').pop().split('?')[0]}, Zeile ${e.lineno}`); });
addEventListener('unhandledrejection', e => { const r = e.reason; if (r instanceof Error && r.name !== 'AbortError') fehlerMelden(`${r.name}: ${r.message}`); });

// ---------- Sterne: nach jedem Speichern bewerten, Durchschnitt oben unter den Knöpfen ----------
const STERNE_URL = 'https://schriftly-ki.schriftly.workers.dev/bewertung';
let sterneOffen = false; // solange nicht bewertet wurde, bleibt das Speichern-Fenster offen (Wunsch der Nutzerin)
function sterneFragen() {
  sterneOffen = true; $('exportVeil').classList.add('fragt');
  $('sterne').hidden = false; $('danach').hidden = true; $('sterneT').textContent = 'Wie gefällt dir Schriftly?';
  for (const b of $('sterneB').children) { b.classList.remove('an'); b.disabled = false; }
  setTimeout(() => $('sterne').scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
}
function sterneZu() { sterneOffen = false; $('exportVeil').classList.remove('fragt'); $('sterne').hidden = true; }
function exportZu() {
  if (limitFrei && !busy) limitZurueck(); // „Teilen“ nicht mehr angetippt
  if (!sterneOffen) return $('exportVeil').classList.remove('open');
  $('sterneT').textContent = 'Bitte tippe noch kurz auf die Sterne.';
  $('sterne').classList.remove('ruck'); void $('sterne').offsetWidth; $('sterne').classList.add('ruck');
  $('sterne').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
// Zeile unter den großen Knöpfen: Durchschnitt und wie viele bewertet haben (die Nutzerzahl bleibt auf Wunsch weg)
function sterneZeigen(d) {
  if (!d?.n) return;
  const setze = (k, t) => { for (const e of document.querySelectorAll('.ehead .' + k)) e.textContent = t; };
  setze('bw1', d.schnitt.toFixed(1).replace('.', ','));
  setze('bw2', `aus ${d.n.toLocaleString('de-DE')} ${d.n === 1 ? 'Bewertung' : 'Bewertungen'}`);
  for (const e of document.querySelectorAll('.bws')) e.style.setProperty('--p', d.schnitt / 5 * 100 + '%');
  $('bw').hidden = false;
}
// Jedes Konto zählt einmal, darauf achtet der Dienst. alt: was dieses Gerät schon gemeldet hat, als es noch ohne Konto ging (bis 24.12.2026)
async function sterneMelden(sterne) {
  if (!konto) return;
  const alt = { sterne: store.get('schriftlytest.sterne') || 0, gezaehlt: !!store.get('schriftlytest.nutzer') }, k = konto;
  const r = await fetch(STERNE_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + k.token }, body: JSON.stringify({ sterne, alt }) });
  if (!r.ok) throw new Error('Bewertung');
  sterneZeigen(await r.json());
  store.set('schriftlytest.nutzer', null); if (sterne) store.set('schriftlytest.sterne', null);
  if (konto === k) { k.nutzer = 1; if (sterne) k.sterne = sterne; store.set('schriftlytest.konto', k); }
}
// Beim ersten Speichern einmal als Nutzer zählen
function nutzerZaehlen() { if (konto && !konto.nutzer) sterneMelden().catch(() => { }); }
async function sterneGeben(n) {
  sterneOffen = false; setTimeout(() => { if (!sterneOffen) $('exportVeil').classList.remove('fragt'); }, 1200);
  [...$('sterneB').children].forEach((b, i) => { b.classList.toggle('an', i < n); b.disabled = true; });
  $('sterneT').textContent = 'Danke für deine Bewertung!'; $('danach').hidden = false;
  if (konto?.sterne === n) return; // unverändert
  try { await sterneMelden(n); } catch { }
}
function sterneBind() {
  [...$('sterneB').children].forEach((b, i) => { b.onclick = () => sterneGeben(i + 1); });
  $('bw').onclick = () => { $('bwFrage').open = true; };
  fetch(STERNE_URL).then(r => r.ok ? r.json() : null).then(sterneZeigen).catch(() => { });
}

// ---------- Freunden zeigen und als App auf den Startbildschirm ----------
const alsApp = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
async function teilen(e) {
  const k = e.currentTarget, t = k.dataset.t ||= k.textContent, url = location.origin + location.pathname + '?von=freunde', text = 'Schriftly macht aus getipptem Text Handschrift, in GoodNotes sogar wegradierbar:';
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Schriftly', text, url }); return; } catch (x) { if (x.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text} ${url}`); k.textContent = 'Link kopiert ✓'; } catch { prompt('Kopiere den Link:', url); }
  setTimeout(() => { k.textContent = t; }, 2500);
}
let installieren = null; // Chrome und Edge bieten das Installieren selbst an, sonst zeigt die Seite die Schritte
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installieren = e; });
function appZeigen() {
  const u = navigator.userAgent, apfel = /iPhone|iPad|iPod/.test(u) || /Macintosh/.test(u) && navigator.maxTouchPoints > 1, android = /Android/.test(u), eingebaut = /TikTok|musical_ly|Bytedance|Instagram|Snapchat|FBAN|FBAV/i.test(u);
  const pfeil = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
  const schritte = alsApp || installieren ? [] : [
    ...(eingebaut ? [`Öffne diese Seite zuerst in ${apfel ? 'Safari' : 'Chrome'}. Hier in der App geht es nicht.`] : []),
    ...(apfel ? [`Tippe in Safari auf <b>Teilen</b> ${pfeil}. Manchmal steckt es hinter den drei Punkten.`, 'Wähle in der Liste <b>„Zum Home-Bildschirm“</b>. Vielleicht musst du etwas nach unten wischen.', 'Tippe oben auf <b>„Hinzufügen“</b>.']
      : android ? ['Tippe im Browser auf die <b>drei Punkte</b>.', 'Wähle <b>„Zum Startbildschirm hinzufügen“</b> oder <b>„App installieren“</b>.', 'Bestätige mit <b>„Hinzufügen“</b> oder <b>„Installieren“</b>.']
      : ['<b>Chrome oder Edge:</b> Öffne das Menü mit den drei Punkten und wähle, die Seite als App zu installieren.', '<b>Safari am Mac:</b> Wähle oben im Menü „Ablage“ und dann „Zum Dock hinzufügen“.'])];
  $('appP').textContent = alsApp ? 'Du benutzt Schriftly schon als App.' : 'Dann öffnet sich Schriftly mit einem Tipp, ohne Adresszeile.';
  $('appS').innerHTML = schritte.map(x => `<li>${x}</li>`).join(''); $('appS').hidden = !schritte.length; $('appLos').hidden = alsApp || !installieren;
  $('appH').textContent = apfel ? 'Die App hat auf iPad und iPhone einen eigenen Speicher. Melde dich dort einmal mit deinem Konto an, dann ist deine eigene Handschrift auch da.' : ''; $('appH').hidden = !$('appH').textContent;
  $('appVeil').classList.add('open');
}
function teilenBind() {
  if (!$('appVeil')) return;
  document.documentElement.classList.toggle('alsapp', alsApp);
  for (const k of ['fTeilen', 'dTeilen']) $(k).onclick = teilen;
  for (const k of ['fApp', 'dApp', 'qApp']) $(k).onclick = appZeigen;
  const zu = () => $('appVeil').classList.remove('open');
  $('appZu').onclick = zu; $('appVeil').onclick = e => { if (e.target === $('appVeil')) zu(); }; addEventListener('keydown', e => { if (e.key === 'Escape') zu(); });
  $('appLos').onclick = async () => { const p = installieren; installieren = null; zu(); try { await p.prompt(); } catch { } };
}

// ---------- Beispiel-Blatt: Ohne Abo sehen hier alle dasselbe Blatt, das sich vor den Augen ausfüllt (feste Antworten, ohne KI) ----------
const BSP = { w: 160, h: 158, felder: [
  // x, y = Schreiblinie, w, Text (alles in mm)
  { x: 34, y: 27, w: 90, t: 'Lea Müller' },
  { x: 57, y: 52, w: 20, t: '3x^2' }, { x: 135, y: 52, w: 14, t: '5' },
  { x: 111, y: 76, w: 40, t: 'DNA' },
  { x: 87.6, y: 100.6, w: 12, t: 'X' },
  { x: 12, y: 126, w: 138, t: 'Aus Licht, Wasser und CO2 entstehen Zucker und Sauerstoff.' },
] };
let bspLauf = 0, bspSchrift = ''; // bspSchrift: In dieser Schrift steht das Beispiel schon da
function bspBlatt(ctx, f) {
  const T = (t, x, y, g = 4.6, fett) => { ctx.font = `${fett ? 700 : 400} ${g * f}px Inter,system-ui,sans-serif`; ctx.fillText(t, x * f, y * f); };
  const L = (x0, x1, y) => ctx.fillRect(x0 * f, y * f, (x1 - x0) * f, Math.max(1, 0.25 * f));
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, BSP.w * f, BSP.h * f);
  ctx.fillStyle = '#1d1d1f';
  T('Übungsblatt – Abiturvorbereitung', 12, 14, 6, true);
  T('Name:', 12, 26); L(28, 118, 27);
  T('1. Leite ab.', 12, 40, 4.6, true); T('f(x) = x³', 12, 51); T('f ′(x) =', 38, 51); L(56, 78, 52); T('g(x) = 5x', 88, 51); T('g ′(x) =', 115, 51); L(134, 150, 52);
  T('2. Setze ein.', 12, 65, 4.6, true); T('Die Erbinformation der Zelle steckt in der', 12, 75); L(108, 146, 76); T('.', 147, 75);
  T('3. Wann entstand die Bundesrepublik? Kreuze an.', 12, 89, 4.6, true); T('1945', 21, 100); T('1949', 97, 100);
  ctx.strokeStyle = '#1d1d1f'; ctx.lineWidth = Math.max(1, 0.3 * f); for (const x of [12, 88]) ctx.strokeRect(x * f, 95.2 * f, 5.6 * f, 5.6 * f);
  T('4. Was passiert bei der Fotosynthese?', 12, 114, 4.6, true); for (let i = 0; i < 3; i++) L(12, 150, 126 + i * 10);
}
function bspStart() {
  const cv = $('bspC'), lauf = ++bspLauf, ctx = cv.getContext('2d'); bspSchrift = S.font;
  cv.width = Math.round(Math.min(560, cv.clientWidth || 340) * Math.min(2, devicePixelRatio || 1)); cv.height = Math.round(cv.width * BSP.h / BSP.w);
  const f = cv.width / BSP.w, o = { ...S, ink: '#1f3a9e' };
  const glyphs = BSP.felder.flatMap((b, i) => fieldGlyphs({ x: b.x, y: b.y - 7.7, w: b.w, h: 10, size: 10, text: b.t, seed: 11 + i }));
  const zeichne = n => { bspBlatt(ctx, f); drawInk(ctx, glyphs.slice(0, n), o, f); wasserzeichen(cv); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return zeichne(glyphs.length);
  zeichne(0);
  const t0 = performance.now() + 700, dauer = 5000; let zuletzt = 0;
  requestAnimationFrame(function tick(t) {
    if (lauf !== bspLauf) return;
    // weggeklickt? Dann gleich fertig malen
    const n = cv.offsetParent ? Math.max(0, Math.min(glyphs.length, Math.round((t - t0) / dauer * glyphs.length))) : glyphs.length;
    if (n !== zuletzt) zeichne(zuletzt = n);
    if (n < glyphs.length) requestAnimationFrame(tick);
  });
}

// ---------- Fenster (Speichern, Konto, App, eigene Handschrift) ----------
// Solange eins offen ist, ist die Seite dahinter gesperrt (inert): kein Scrollen, kein Antippen, kein Hinspringen mit Tab. Danach geht es dort weiter, wo man war.
const fensterHinten = () => document.querySelectorAll('#nav,#site,.legal,footer');
let fensterAuf = null, fensterVor = null, letzterKlick = null;
addEventListener('click', e => { letzterKlick = e.target.closest?.('button,a,summary'); }, true); // Safari gibt angetippten Knöpfen keinen Fokus
function fensterUpd() {
  const auf = document.querySelector('.veil.open'), root = document.documentElement;
  if (auf === fensterAuf) return;
  if (!fensterAuf) {
    fensterVor = document.activeElement === document.body ? letzterKlick : document.activeElement;
    root.style.paddingRight = innerWidth - root.clientWidth + 'px'; // Platz der Scroll-Leiste, sonst springt die Seite
  }
  fensterAuf = auf;
  root.classList.toggle('fenster', !!auf);
  for (const el of fensterHinten()) el.inert = !!auf;
  if (auf) { if (!auf.contains(document.activeElement)) auf.querySelector('.sheet').focus({ preventScroll: true }); return; }
  root.style.paddingRight = '';
  const vor = fensterVor?.isConnected ? fensterVor : fensterVor?.id && $(fensterVor.id); // der Knopf kann inzwischen neu gezeichnet sein
  vor?.focus?.({ preventScroll: true }); fensterVor = null;
}
function fensterBind() {
  const mo = new MutationObserver(fensterUpd);
  for (const v of document.querySelectorAll('.veil')) { v.querySelector('.sheet').tabIndex = -1; mo.observe(v, { attributes: true, attributeFilter: ['class'] }); }
}

// ---------- Start ----------
async function start() {
  bind();
  recBind();
  wsBind();
  kontoBind();
  sterneBind(); teilenBind(); fensterBind();
  $('bspNochmal').onclick = bspStart;
  einladungLesen(); setMode(S.mode); tabHolen();
  $('exportFromFine').onclick = () => $('openExport').click();
  $('openExport').onclick = () => {
    $('status').classList.remove('show'); sterneZu(); if (tippT) zeichneJetzt();
    // kleines Vorschaubild der aktuellen Seite
    const src = $('sheet'), th = $('xThumb'), show = !$('sheetWrap').hidden && src.width > 0;
    th.hidden = !show;
    if (show) { th.height = 300; th.width = Math.round(300 * src.width / src.height); th.getContext('2d').drawImage(src, 0, 0, th.width, th.height); }
    $('xInfo').textContent = show ? (pageCount === 1 ? '1 Seite' : `${pageCount} Seiten`) : '';
    const g = S.mode === 'blatt' ? wsGelb().length : 0; // Stellen, bei denen die KI unsicher war, vor dem Speichern noch einmal anbieten
    $('xGelb').hidden = !g; $('xGelb').textContent = g === 1 ? 'Eine gelbe Stelle noch prüfen' : `${g} gelbe Stellen noch prüfen`;
    if (limitFrei && !busy) limitZurueck();
    $('closeExport').textContent = 'Schließen'; // „Fertig“ erst, wenn wirklich gespeichert ist
    const nix = blattLeer(); $('exportVeil').classList.toggle('nix', nix); $('xLeer').hidden = !nix; if (nix) { const da = /[\p{L}\p{N}\p{So}]/u.test(S.text); $('xLeerT').textContent = da ? 'Diese Zeichen kann Schriftly nicht schreiben' : 'Dein Blatt ist noch leer'; $('xLeerP').textContent = da ? 'Emojis und Schriften wie Russisch, Arabisch oder Japanisch gehen leider nicht.' : 'Schreib zuerst etwas, dann kannst du es speichern.'; }
    limitHolen(); limitUpd(); $('exportVeil').classList.add('open');
  };
  const xLos = view => { exportZu(); limitNachLogin = true; kontoOpen(view); };
  $('xLogin').onclick = () => xLos('register'); $('xLogin2').onclick = () => xLos('login');
  $('xGoogle').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; await kontoAb(); b.disabled = false;
    exportZu(); limitNachLogin = true; kontoOpen('login', 'google');
  };
  $('xAbo').onclick = () => { exportZu(); limitNachLogin = false; kontoOpen('me'); $('kCodeB')?.click(); };
  $('xLeerB').onclick = () => { exportZu(); fensterUpd(); tabWahl('text'); $('txt').focus(); };
  $('xGelb').onclick = () => { exportZu(); wsGelbNext(); };
  $('closeExport').onclick = exportZu;
  $('exportVeil').onclick = e => { if (e.target === $('exportVeil')) exportZu(); };
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (WS.sel && !$('exportVeil').classList.contains('open') && !$('rec').classList.contains('open')) wsSelect(null); if ($('exportVeil').classList.contains('open')) exportZu(); if ($('rec').classList.contains('open')) $('recClose').click(); } });
  $('ownCta').onclick = openRecorder;
  addEventListener('hashchange', route); route(); besuchMelden();
  $('xGn').onclick = e => run(e.currentTarget, exportGoodnotes);
  $('xPdf').onclick = e => run(e.currentTarget, exportPdf);
  $('xPng').onclick = e => run(e.currentTarget, exportPng);
  const restored = wsRestore();
  try { F = await (await fetch('fonts.json?v=3')).json(); schriftenAnpassen(); }
  catch { $('count').textContent = 'Schriften fehlen – Seite neu laden'; return; }
  await restored;
  wsPanel(); tabHolen();
  fontList();
  inkList();
  renderAll();
  renderDemos();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', fontList);
  new MutationObserver(fontList).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}
// ---------- Hell / dunkel ----------
(function themeBind() {
  const btn = $('themeBtn'), menu = $('themeMenu'), root = document.documentElement, KEY = 'schriftlytest.theme';
  if (!btn) return;
  const icons = Object.fromEntries([...menu.querySelectorAll('[data-th]')].map(b => [b.dataset.th, b.querySelector('svg').outerHTML]));
  const cur = () => root.dataset.theme || 'auto';
  const show = () => {
    btn.innerHTML = icons[cur()];
    for (const b of menu.querySelectorAll('[data-th]')) b.setAttribute('aria-pressed', b.dataset.th === cur());
  };
  const open = v => { menu.hidden = !v; btn.setAttribute('aria-expanded', v); };
  btn.onclick = e => { e.stopPropagation(); open(menu.hidden); };
  for (const b of menu.querySelectorAll('[data-th]')) b.onclick = () => {
    const t = b.dataset.th;
    if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t;
    try { t === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, t); } catch {}
    show(); open(false);
  };
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
  show();
})();

if (location.hostname === 'localhost') window.Schriftly = { layout: o => layout({ ...S, ...o }), buildPdf, GN, S, WS }; // nur für Tests auf dem eigenen Rechner
start();
}
