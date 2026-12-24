// Code der Statistik-Seite (statistik.html). Eigene Datei, damit die Seite nur Code aus eigenen Dateien ausführen darf (Content-Security-Policy).
'use strict';
const DIENST = 'https://schriftly-ki.schriftly.workers.dev/admin', KONTO = 'https://schriftly-ki.schriftly.workers.dev/konto';
const $ = id => document.getElementById(id);
// Baut ein Element; Texte kommen immer als reiner Text hinein (Namen von Konten sind fremde Eingaben)
const h = (tag, o = {}, ...kinder) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(o)) k in e && k !== 'style' && k !== 'list' ? e[k] = v : e.setAttribute(k, v); e.append(...kinder.flat().filter(x => x != null)); return e; };
const zahl = (n, st = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: st }).format(n), euro = (cent, st = 2) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: st, maximumFractionDigits: st }).format((Math.round(cent) || 0) / 100).replace('-', '−');
const mehr = (n, eins, viele) => `${zahl(n)} ${n === 1 ? eins : viele}`;
const datum = (tag, o = { day: 'numeric', month: 'long' }) => new Date(tag + 'T12:00:00').toLocaleDateString('de-DE', o), tagVor = (tag, n) => { const d = new Date(tag + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const monatName = m => new Date(m + '-15T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }), monatPlus = (m, n) => { const [j, x] = m.split('-').map(Number), d = new Date(Date.UTC(j, x - 1 + n, 15)); return d.toISOString().slice(0, 7); };
let D = null, echt = null, monat = '', tage = 30, art = 'ausgabe', alleKonten = false, alleZahlungen = false;
// Eigene Anmeldung nur für diese Seite, getrennt vom Konto auf der Testseite
const SCHLUESSEL = 'schriftlytest.statistik'; let sitzung = ''; try { sitzung = localStorage.getItem(SCHLUESSEL) || ''; } catch { }
const token = () => sitzung, merken = t => { sitzung = t; try { t ? localStorage.setItem(SCHLUESSEL, t) : localStorage.removeItem(SCHLUESSEL); } catch { } };

async function hole(pfad = '/statistik', o = {}) {
  const r = await fetch(DIENST + pfad, { ...o, headers: { Authorization: 'Bearer ' + token(), ...(o.body ? { 'Content-Type': 'application/json' } : {}) } });
  const d = await r.json().catch(() => ({ fehler: 'Der Dienst antwortet gerade nicht.' }));
  if (!r.ok) throw Object.assign(new Error(d.fehler || 'Das hat nicht geklappt.'), { status: r.status });
  return d;
}
function sperre(t, p, nochmal) { $('alles').hidden = $('raus').hidden = $('sG').hidden = $('sF').hidden = $('sE').hidden = $('sL').hidden = true; $('sperre').hidden = false; $('sT').textContent = t; $('sP').textContent = p; $('sB').hidden = !nochmal; $('sB').onclick = nochmal || null; }
const meldung = t => { $('sE').textContent = t; $('sE').hidden = !t; }, KEIN_NETZ = 'Das hat nicht geklappt. Bitte prüfe dein Internet.';
const frage = async (pfad, art, inhalt, t) => {
  const r = await fetch(KONTO + pfad, { method: art, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: JSON.stringify(inhalt) }), d = await r.json();
  if (!r.ok) throw Object.assign(new Error(d.fehler || KEIN_NETZ), { status: r.status }); return d;
};
// Formular mit E-Mail und Passwort: zum Anmelden, oder (mit neu = E-Mail) um ein Passwort festzulegen
function formular(neu, fertig) {
  $('sF').hidden = false; $('sMail').readOnly = !!neu; $('sMail').value = neu || ''; $('sPw').value = ''; $('sAuge').checked = false; $('sPw').type = 'password';
  $('sPw').autocomplete = neu ? 'new-password' : 'current-password'; $('sPw').minLength = neu ? 10 : 0; $('sPwT').textContent = neu ? 'Neues Passwort, mindestens 10 Zeichen' : 'Passwort'; $('sOk').textContent = neu ? 'Passwort speichern' : 'Anmelden';
  $('sF').onsubmit = async e => {
    e.preventDefault(); meldung(''); $('sOk').disabled = true;
    try { merken((await fertig($('sMail').value, $('sPw').value)).token); $('sPw').value = ''; laden(); } catch (x) { meldung(x.status ? x.message : KEIN_NETZ); } finally { $('sOk').disabled = false; }
  };
}
$('sAuge').onchange = () => { $('sPw').type = $('sAuge').checked ? 'text' : 'password'; };
const link = (t, f) => { $('sL').textContent = t; $('sL').hidden = !t; $('sL').onclick = f; };
async function anmelden(t = 'Statistik', p = 'Nur für die Betreiberin von Schriftly.') {
  merken(''); D = echt = null; sperre(t, p);
  try { if (!(await (await fetch(KONTO + '/statistik')).json()).gesetzt) return ausweisen(); } catch { return sperre(t, KEIN_NETZ, () => anmelden()); }
  formular('', (mail, passwort) => frage('/statistik', 'POST', { mail, passwort })); link('Passwort vergessen?', () => ausweisen(true));
}
// Passwort festlegen (beim ersten Mal oder wenn es vergessen wurde): Vorher zeigt ein Google-Konto, dass es wirklich die Betreiberin ist
async function ausweisen(zurueck) {
  sperre('Passwort festlegen', 'Zeig einmal, dass du es bist: mit dem Google-Konto, mit dem du dich bei Schriftly anmeldest. Danach legst du dein Passwort fest.');
  link(zurueck ? 'Zurück' : '', () => anmelden());
  try {
    const cfg = await (await fetch(KONTO + '/config')).json();
    if (!window.google?.accounts) await new Promise((ok, nein) => document.head.append(h('script', { src: 'https://accounts.google.com/gsi/client?hl=de', onload: ok, onerror: nein })));
    google.accounts.id.initialize({ client_id: cfg.google, ux_mode: 'popup', callback: async g => {
      meldung('');
      try {
        const d = await frage('/google', 'POST', { token: g.credential, statistik: true });
        sperre('Passwort festlegen', 'Denk dir ein neues Passwort nur für diese Seite aus. Nimm nicht das Passwort von deinem Gmail.');
        formular(d.mail, (_, passwort) => frage('/statistik', 'PUT', { passwort }, d.nachweis));
      } catch (x) { meldung(x.status ? x.message : KEIN_NETZ); }
    } });
    $('sG').replaceChildren(); $('sG').hidden = false;
    google.accounts.id.renderButton($('sG'), { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'de', width: 280 });
  } catch { sperre('Passwort festlegen', 'Die Google-Anmeldung lädt gerade nicht. Bitte prüfe dein Internet.', () => ausweisen(zurueck)); }
}
$('raus').onclick = () => { fetch(KONTO + '/abmelden', { method: 'POST', headers: { Authorization: 'Bearer ' + token() } }).catch(() => { }); anmelden('Du bist abgemeldet', 'Zum Ansehen der Statistik melde dich wieder an.'); };
async function laden() {
  if (!token()) return anmelden();
  if (!D) sperre('Einen Moment …', 'Die Zahlen werden geladen.');
  $('alles').classList.add('laden'); $('neu').disabled = true;
  try { zeige(await hole()); } catch (e) {
    if (e.status === 401 || e.status === 403) anmelden('Bitte neu anmelden', 'Deine Anmeldung ist abgelaufen.');
    else sperre('Gerade nicht erreichbar', e.status ? e.message : 'Bitte prüfe dein Internet.', laden);
  } finally { $('alles').classList.remove('laden'); $('neu').disabled = false; }
}
// Summe eines Zählers: an einem Tag, über die letzten n Tage oder alle, die mit einem Anfang beginnen
const wert = (tag, k) => D.karte.get(tag + '|' + k) || 0;
const reihe = (ks, n) => Array.from({ length: n }, (_, i) => { const tag = tagVor(D.tag, n - 1 - i); return { tag, n: ks.reduce((s, k) => s + wert(tag, k), 0) }; });
const summe = (ks, n) => reihe(ks, n).reduce((s, r) => s + r.n, 0);
const KI = ['ki:qwen', 'ki:gemma', 'ki:gemini'], DATEI = ['datei:text:goodnotes', 'datei:text:pdf', 'datei:text:png', 'datei:blatt:goodnotes', 'datei:blatt:pdf', 'datei:blatt:png'];

function zeige(d, bsp) {
  D = d; D.karte = new Map(d.tage.map(r => [r.tag + '|' + r.k, r.n])); if (!bsp) echt = d;
  monat ||= d.tag.slice(0, 7);
  $('sperre').hidden = true; $('alles').hidden = $('raus').hidden = false; $('bspInfo').hidden = !bsp;
  $('stand').textContent = bsp ? 'Beispiel, keine echten Zahlen' : `Nur du siehst diese Seite. Stand: ${new Date(d.jetzt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
  kurz(); ki(); geld(); nutzung(); codes(); konten(); fehler();
}
const kachel = (t, n, u, klasse = '') => h('div', { className: 'karte zahl ' + klasse }, h('div', { className: 't' }, t), h('div', { className: 'n' }, n), h('div', { className: 'leise' }, u));
const gestern = (ks, eins, viele) => { const n = ks.reduce((s, k) => s + wert(tagVor(D.tag, 1), k), 0); return n ? 'gestern ' + zahl(n) : 'gestern keine'; };
function kurz() {
  const m = D.tag.slice(0, 7), g = rechnen(m), v = rechnen(monatPlus(m, -1)), abos = D.konten.filter(k => k.abo && !k.admin && !k.zu), bezahlt = abos.filter(k => !['code', 'gratis', ''].includes(k.wie)).length;
  $('kurz').replaceChildren(
    kachel('Gewinn im ' + datum(D.tag, { month: 'short' }), euro(g.gewinn), v.ein || v.aus ? 'Vormonat ' + euro(v.gewinn) : 'Einnahmen minus Kosten'),
    kachel('Abos', zahl(abos.length), abos.length ? `${zahl(bezahlt)} bezahlt, ${zahl(abos.length - bezahlt)} gratis` : 'noch keine'),
    kachel('Besucher heute', zahl(wert(D.tag, 'besucher')), gestern(['besucher'])),
    kachel('Arbeitsblätter heute', zahl(KI.reduce((s, k) => s + wert(D.tag, k), 0)), 'mit KI ausgefüllt, ' + gestern(KI)));
}
function ki() {
  const n = wert(D.utc, 'neuronen'), p = Math.min(1, n / D.gratis), leer = wert(D.tag, 'ki:leer') && n > D.gratis * .5 || p >= 1, spar = !leer && n >= D.qwenBis;
  const seiten = summe(KI, 30), je = seiten >= 5 ? Math.max(60, D.tage.filter(r => r.k === 'neuronen' && r.tag > tagVor(D.tag, 30)).reduce((s, r) => s + r.n, 0) / seiten) : 400, rest = Math.max(0, Math.floor((D.qwenBis - n) / je));
  const uhr = new Date(new Date(D.jetzt).setUTCHours(24, 0, 0, 0)).getHours();
  $('ki').replaceChildren(
    h('div', { className: 'summe-r' }, h('h3', {}, 'KI heute'), h('span', { className: 'leise' }, `${zahl(p * 100)} % der Gratis-Menge verbraucht`)),
    h('div', { className: 'balken', role: 'img', ariaLabel: `${zahl(p * 100)} Prozent verbraucht` }, h('i', { style: `width:${Math.max(.5, p * 100)}%;${leer ? 'background:var(--rot)' : spar ? 'background:var(--warn)' : ''}` })),
    h('div', { style: 'display:flex;align-items:baseline' }, h('span', { className: 'punkt', style: `background:${leer ? 'var(--rot)' : spar ? 'var(--warn)' : '#0aac23'}` }),
      h('span', {}, leer ? `Aufgebraucht. Ab ${uhr} Uhr nachts geht es weiter, es kostet dich nichts.` : spar ? 'Fast aufgebraucht. Heute füllt nur noch die einfache KI aus.' : `Alles gut. Reicht heute noch für etwa ${mehr(rest, 'Blatt', 'Blätter')} mit der genauen KI.`)));
}

// ---------- Geld ----------
// Rechnet einen Monat zusammen (Beträge in Cent)
function rechnen(m) {
  let ein = 0, geb = 0, aus = 0;
  for (const g of D.geld) {
    const gm = g.tag.slice(0, 7);
    if (g.art === 'einnahme') { if (gm === m) { ein += g.cent; geb += g.gebuehr; } }
    else if (g.monatlich ? gm <= m && (!g.ende || g.ende.slice(0, 7) > m) : gm === m) aus += g.cent;
  }
  const kiC = (D.ueber.find(r => r.m === m)?.n || 0) / 1000 * D.euroJe1000 * 100;
  return { ein, geb, aus, ki: kiC, gewinn: ein - geb - aus - kiC };
}
function geld() {
  const jetzt = D.tag.slice(0, 7), r = rechnen(monat), erster = [...D.geld.map(g => g.tag.slice(0, 7)), jetzt].sort()[0];
  $('mT').textContent = monatName(monat); $('mZ').disabled = monat <= erster; $('mV').disabled = monat >= jetzt;
  $('gewinn').replaceChildren(h('div', { className: 't' }, r.gewinn < 0 ? 'Verlust' : 'Gewinn'), h('div', { className: 'n' }, euro(Math.abs(r.gewinn))));
  const z = (a, b, k) => h('tr', { className: k || '' }, h('td', {}, a), h('td', { className: 'r' }, b));
  $('rechnung').replaceChildren(z('Einnahmen', euro(r.ein)), ...(r.geb ? [z('Gebühren der Zahlungen', '−' + euro(r.geb))] : []), z('Ausgaben', r.aus ? '−' + euro(r.aus) : euro(0)), z('KI über der Gratis-Menge', r.ki >= .5 ? '−' + euro(r.ki) : euro(0)), z('Bleibt', euro(r.gewinn), 'summe'));
  const l = D.geld.filter(g => g.tag.slice(0, 7) === monat || g.monatlich && g.tag.slice(0, 7) <= monat && (!g.ende || g.ende.slice(0, 7) > monat));
  const bsp = !$('bspInfo').hidden;
  if (!l.length) $('geldListe').replaceChildren(h('p', { className: 'leise', style: 'margin:6px 0' }, D.geld.length ? 'In diesem Monat gibt es keine Zahlungen.' : 'Noch keine Zahlungen. Sobald das Bezahlen eingebaut ist, erscheint hier jede Zahlung von selbst. Kosten wie Cloudflare kannst du jetzt schon eintragen.'),
    ...(D.geld.length ? [] : [h('button', { type: 'button', className: 'link', onclick: () => { monat = ''; zeige(beispiel(), true); scrollTo(0, 0); } }, 'Beispiel mit erfundenen Zahlen ansehen')]));
  else $('geldListe').replaceChildren(h('table', { className: 'tab' }, h('tbody', {}, l.slice(0, alleZahlungen ? 500 : 8).map(g => h('tr', {},
    h('td', { style: 'white-space:nowrap;width:1%;padding-right:14px' }, datum(g.tag, { day: '2-digit', month: '2-digit' })),
    h('td', {}, g.was, g.monatlich ? h('div', { className: 'leise' }, g.ende ? 'monatlich, beendet' : 'jeden Monat') : null),
    h('td', { className: 'r' }, (g.art === 'einnahme' ? '+' : '−') + euro(g.cent)),
    h('td', { className: 'r', style: 'width:1%' }, bsp || g.ende || /^stripe/.test(g.id) ? null : weg(g)))))),
    ...(l.length > 8 && !alleZahlungen ? [h('button', { type: 'button', className: 'link', onclick: () => { alleZahlungen = true; geld(); } }, `Alle ${zahl(l.length)} anzeigen`)] : []));
  // Alle Monate
  const ms = []; for (let m = jetzt; m >= erster && ms.length < 24; m = monatPlus(m, -1)) ms.push(m);
  $('monate').hidden = !(D.geld.length && ms.length > 1);
  if (!$('monate').hidden) $('monate').replaceChildren(h('h3', {}, 'Alle Monate'), h('table', { className: 'tab', style: 'margin-top:6px' }, h('thead', {}, h('tr', {}, h('th', {}, 'Monat'), h('th', { className: 'r', style: 'text-align:right' }, 'Einnahmen'), h('th', { className: 'r', style: 'text-align:right' }, 'Kosten'), h('th', { className: 'r', style: 'text-align:right' }, 'Gewinn'))),
    h('tbody', {}, ms.map(m => { const x = rechnen(m); return h('tr', {}, h('td', {}, monatName(m)), h('td', { className: 'r' }, euro(x.ein)), h('td', { className: 'r' }, euro(x.geb + x.aus + x.ki)), h('td', { className: 'r' }, euro(x.gewinn))); }))));
}
// Knopf, der erst beim zweiten Tippen etwas tut
function sicher(text, name, tun, klasse = '') {
  const b = h('button', { type: 'button', className: 'weg ' + klasse, ariaLabel: `${name} ${text.toLowerCase()}` }, text), bsp = !$('bspInfo').hidden;
  b.onclick = async () => {
    if (bsp) { b.textContent = 'Nur ein Beispiel'; setTimeout(() => { b.textContent = text; }, 1500); return; }
    if (!klasse && !b.classList.contains('sicher')) { b.classList.add('sicher'); b.textContent = 'Wirklich?'; setTimeout(() => { if (b.isConnected && !b.disabled) { b.classList.remove('sicher'); b.textContent = text; } }, 4000); return; }
    b.disabled = true;
    try { zeige(await tun()); } catch (e) { b.disabled = false; b.classList.remove('sicher'); b.textContent = e.status ? e.message : 'Klappt nicht'; setTimeout(() => { if (b.isConnected) b.textContent = text; }, 4000); }
  };
  return b;
}
// Löschen braucht zweimal Tippen; eine monatliche Ausgabe aus früheren Monaten wird nur beendet
function weg(g) {
  const ende = g.monatlich && g.tag.slice(0, 7) < D.tag.slice(0, 7), b = h('button', { type: 'button', className: 'weg', ariaLabel: `${g.was} ${ende ? 'beenden' : 'löschen'}` }, ende ? 'Beenden' : 'Löschen');
  b.onclick = async () => {
    if (!b.classList.contains('sicher')) { b.classList.add('sicher'); b.textContent = 'Wirklich?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sicher'); b.textContent = ende ? 'Beenden' : 'Löschen'; } }, 4000); return; }
    b.disabled = true;
    try { zeige(await hole('/geld?id=' + encodeURIComponent(g.id), { method: 'DELETE' })); } catch { b.disabled = false; b.textContent = 'Klappt nicht'; }
  };
  return b;
}
$('mZ').onclick = () => { monat = monatPlus(monat, -1); geld(); };
$('mV').onclick = () => { monat = monatPlus(monat, 1); geld(); };
$('fAuf').onclick = () => { const auf = $('geldForm').hidden; $('geldForm').hidden = !auf; $('fAuf').setAttribute('aria-expanded', auf); $('fAuf').textContent = auf ? 'Schließen' : 'Eintragen'; $('fTag').value ||= D.tag; $('fErr').textContent = ''; if (auf) $('fWas').focus(); };
for (const b of document.querySelectorAll('[data-art]')) b.onclick = () => { art = b.dataset.art; for (const x of document.querySelectorAll('[data-art]')) x.setAttribute('aria-pressed', x === b); $('fMonL').hidden = art !== 'ausgabe'; $('fWas').placeholder = art === 'ausgabe' ? 'z. B. Cloudflare' : 'z. B. Abo von Mia'; };
$('geldForm').onsubmit = async e => {
  e.preventDefault();
  const roh = $('fEuro').value.replace(/[€\s]/g, ''), n = Number(/,\d{1,2}$/.test(roh) ? roh.replace(/\./g, '').replace(',', '.') : roh.replace(',', '.'));
  $('fErr').textContent = '';
  if (!(n > 0)) { $('fErr').textContent = 'Bitte gib einen Betrag ein, zum Beispiel 4,99.'; return $('fEuro').focus(); }
  if (!$('fTag').value) { $('fErr').textContent = 'Bitte wähle ein Datum.'; return; }
  $('fOk').disabled = true;
  try {
    const d = await hole('/geld', { method: 'POST', body: JSON.stringify({ art, was: $('fWas').value, euro: n, tag: $('fTag').value, monatlich: art === 'ausgabe' && $('fMon').checked }) });
    monat = $('fTag').value.slice(0, 7) > d.tag.slice(0, 7) ? d.tag.slice(0, 7) : $('fTag').value.slice(0, 7);
    $('fWas').value = $('fEuro').value = $('fTag').value = ''; $('fMon').checked = false; $('fAuf').click(); zeige(d);
  } catch (x) { $('fErr').textContent = x.status ? x.message : 'Keine Verbindung. Bitte nochmal versuchen.'; } finally { $('fOk').disabled = false; }
};

// ---------- Nutzung ----------
const NS = 'http://www.w3.org/2000/svg', s = (tag, o = {}, t) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(o)) e.setAttribute(k, v); if (t != null) e.textContent = t; return e; };
// Säulen je Tag: ein Wert, eine Farbe; Maus, Finger oder Pfeiltasten zeigen den genauen Wert
function saeulen(titel, rows, eins, viele) {
  const ges = rows.reduce((a, r) => a + r.n, 0), box = h('div', { className: 'chart' }), karte = h('div', { className: 'karte' }, h('div', { className: 'summe-r' }, h('h3', {}, titel), h('b', {}, zahl(ges))), box);
  if (!ges) { box.append(h('p', { className: 'leise', style: 'margin:22px 0' }, 'Noch nichts in diesem Zeitraum.')); return karte; }
  const max0 = Math.max(...rows.map(r => r.n)), st = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 1e4, 2e4, 5e4, 1e5].find(x => x * 2 >= max0) || max0 / 2, max = st * 2;
  const malen = () => {
    const W = box.clientWidth, H = 168, L = Math.max(24, String(zahl(max)).length * 7.5 + 8), O = 8, U = 22, bw = (W - L) / rows.length, y = v => O + (H - O - U) * (1 - v / max);
    if (W < 60) return;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, tabindex: 0, role: 'img', 'aria-label': `${titel}: ${zahl(ges)} insgesamt. Mit den Pfeiltasten die Tage ansehen.` });
    for (const v of [st, max]) svg.append(s('line', { x1: L, x2: W, y1: y(v), y2: y(v), stroke: 'var(--grid)' }), s('text', { x: L - 7, y: y(v) + 4, 'text-anchor': 'end' }, zahl(v)));
    svg.append(s('text', { x: L - 7, y: y(0) + 4, 'text-anchor': 'end' }, '0'));
    const w = Math.max(1.5, Math.min(24, bw - 2)), bars = rows.map((r, i) => {
      const x = L + bw * i + (bw - w) / 2, hh = y(0) - y(r.n), rr = Math.min(4, w / 2, hh);
      const p = s('path', { class: 's', d: r.n ? `M${x} ${y(0)}V${y(r.n) + rr}Q${x} ${y(r.n)} ${x + rr} ${y(r.n)}H${x + w - rr}Q${x + w} ${y(r.n)} ${x + w} ${y(r.n) + rr}V${y(0)}Z` : '' }); svg.append(p); return p;
    });
    svg.append(s('line', { x1: L, x2: W, y1: y(0) + .5, y2: y(0) + .5, stroke: 'var(--axis)' }));
    // Beschriftung: bei 7 Tagen jeder Tag, sonst Anfang, Mitte, Ende
    const nr = rows.length <= 7 ? rows.map((_, i) => i) : [0, Math.floor((rows.length - 1) / 2), rows.length - 1];
    for (const i of nr) svg.append(s('text', { x: rows.length > 7 && !i ? L : rows.length > 7 && i === rows.length - 1 ? W : L + bw * (i + .5), y: H - 5, 'text-anchor': rows.length > 7 && !i ? 'start' : rows.length > 7 && i === rows.length - 1 ? 'end' : 'middle' }, rows.length <= 7 ? datum(rows[i].tag, { weekday: 'short' }).replace('.', '') : i === rows.length - 1 ? 'heute' : datum(rows[i].tag, { day: 'numeric', month: 'short' })));
    const tip = h('div', { className: 'tip', hidden: true }); let an = -1;
    const auf = i => { if (i === an) return; bars[an]?.classList.remove('an'); an = i; tip.hidden = i < 0; if (i < 0) return; bars[i].classList.add('an'); tip.replaceChildren(h('b', {}, mehr(rows[i].n, eins, viele)), datum(rows[i].tag, { weekday: 'short', day: 'numeric', month: 'long' })); const hb = tip.offsetWidth / 2; tip.style.left = Math.max(hb, Math.min(W - hb, L + bw * (i + .5))) + 'px'; tip.style.top = Math.max(tip.offsetHeight - 14, y(rows[i].n) - 6) + 'px'; };
    const bei = e => { const x = e.clientX - svg.getBoundingClientRect().left - L; auf(x < 0 ? -1 : Math.min(rows.length - 1, Math.floor(x / bw))); };
    svg.addEventListener('pointermove', bei); svg.addEventListener('pointerdown', bei); svg.addEventListener('pointerleave', () => auf(-1)); svg.addEventListener('blur', () => auf(-1));
    svg.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); auf(Math.max(0, Math.min(rows.length - 1, (an < 0 ? rows.length : an) + d))); } });
    box.replaceChildren(svg, tip);
  };
  let breite = 0; new ResizeObserver(() => { if (box.clientWidth !== breite) { breite = box.clientWidth; malen(); } }).observe(box);
  karte.append(h('details', {}, h('summary', {}, 'Als Tabelle'), h('table', { className: 'tab' }, h('tbody', {}, rows.slice().reverse().filter(r => r.n).map(r => h('tr', {}, h('td', {}, datum(r.tag, { weekday: 'short', day: 'numeric', month: 'long' })), h('td', { className: 'r' }, zahl(r.n))))))));
  return karte;
}
function anteil(titel, rows, leer, fuss) {
  rows = rows.filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]); const max = Math.max(1, ...rows.map(r => r[1]));
  return h('div', { className: 'karte' }, h('h3', {}, titel), rows.length ? h('div', { className: 'anteil' }, rows.slice(0, 7).flatMap(([t, n]) => [h('span', {}, t), h('i', { style: `width:${n / max * 100}%` }), h('b', {}, zahl(n))])) : h('p', { className: 'leise', style: 'margin:12px 0 4px' }, leer), fuss ? h('p', { className: 'leise', style: 'margin:12px 0 0' }, fuss) : null);
}
const HERKUNFT = [[/^freunde$/, 'Link von Freunden'], [/^app$/, 'Symbol auf dem Startbildschirm'], [/tiktok/, 'TikTok'], [/instagram/, 'Instagram'], [/youtu/, 'YouTube'], [/snapchat/, 'Snapchat'], [/whatsapp/, 'WhatsApp'], [/google/, 'Google'], [/bing/, 'Bing'], [/duckduckgo/, 'DuckDuckGo'], [/ecosia/, 'Ecosia'], [/chatgpt|openai/, 'ChatGPT'], [/claude/, 'Claude'], [/t\.co$|twitter|^x\.com/, 'X'], [/reddit/, 'Reddit'], [/pinterest/, 'Pinterest'], [/discord/, 'Discord'], [/facebook/, 'Facebook']];
function nutzung() {
  for (const b of $('zeit').children) b.setAttribute('aria-pressed', +b.dataset.n === tage);
  $('charts').replaceChildren(saeulen('Besucher', reihe(['besucher'], tage), 'Besucher', 'Besucher'), saeulen('Arbeitsblätter mit KI', reihe(KI, tage), 'Seite', 'Seiten'), saeulen('Gespeicherte Dateien', reihe(DATEI, tage), 'Datei', 'Dateien'));
  const ab = tagVor(D.tag, tage - 1), von = {}, S = k => summe([k], tage);
  for (const r of D.tage) if (r.tag >= ab && r.k.startsWith('von:')) { const q = r.k.slice(4), n = HERKUNFT.find(([x]) => x.test(q))?.[1] || q; von[n] = (von[n] || 0) + r.n; }
  const andere = S('besuch') - Object.values(von).reduce((a, b) => a + b, 0);
  const stellen = S('ki:stellen'), gelb = S('ki:gelb'), fehl = S('ki:fehler') + S('ki:leer'), neu = S('ki:neu');
  $('anteile').replaceChildren(
    anteil('Woher die Leute kommen', [...Object.entries(von), ['Link oder Lesezeichen', andere]], 'Noch keine Besuche gezählt.'),
    anteil('Womit sie kommen', [['Handy', S('geraet:handy')], ['Tablet', S('geraet:tablet')], ['Computer', S('geraet:computer')]], 'Noch keine Besuche gezählt.'),
    anteil('Was sie speichern', [['GoodNotes', S('datei:text:goodnotes') + S('datei:blatt:goodnotes')], ['PDF', S('datei:text:pdf') + S('datei:blatt:pdf')], ['Bild', S('datei:text:png') + S('datei:blatt:png')]], 'Noch keine Dateien gezählt.'),
    h('div', { className: 'karte', style: 'grid-column:1/-1' }, h('h3', {}, 'So gut arbeitet die KI'), h('p', { style: 'margin:8px 0 0' }, stellen || fehl ? [
      `${mehr(stellen, 'Antwort', 'Antworten')} eingetragen, davon ${mehr(gelb, 'gelb markiert', 'gelb markiert')} (unsicher${stellen ? ', ' + zahl(gelb / stellen * 100, 1) + ' %' : ''}). `,
      `${mehr(neu, 'Antwort', 'Antworten')} neu schreiben lassen. ${fehl ? mehr(fehl, 'Anfrage hat', 'Anfragen haben') + ' nicht geklappt.' : 'Alle Anfragen haben geklappt.'} `,
      S('ki:abgelehnt') ? `${mehr(S('ki:abgelehnt'), 'Anfrage wurde', 'Anfragen wurden')} abgelehnt, weil eine Grenze erreicht war (Gratis-Blatt verbraucht oder Tagesmenge).` : ''].join('') : 'Noch keine Zahlen in diesem Zeitraum.')));
  $('seit').textContent = D.alt ? `Gezählt wird seit dem ${datum(D.alt, { day: 'numeric', month: 'long', year: 'numeric' })}. Von früher gibt es nur die KI-Seiten.` : '';
}
for (const b of $('zeit').children) b.onclick = () => { tage = +b.dataset.n; nutzung(); };

// ---------- Konten ----------
// ---------- Gratis-Codes ----------
const mitStrich = c => c.replace(/(.{4})(?=.)/g, '$1-'), einladung = c => new URL('./?code=' + mitStrich(c), location.href).href, tagKurz = t => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
const kopieren = async (b, t) => { const alt = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = 'Kopiert ✓'; } catch { b.textContent = 'Klappt nicht'; } setTimeout(() => { if (b.isConnected) b.textContent = alt; }, 2000); };
// Link zum Verschicken: öffnet Schriftly und trägt den Code schon ein. Am Handy und Tablet mit dem Teilen-Menü
async function verschicken(b, c) {
  const url = einladung(c.code), text = `Hier ist dein Gratis-Code für Schriftly: ${mitStrich(c.code)}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) try { return await navigator.share({ title: 'Schriftly', text, url }); } catch (e) { if (e?.name === 'AbortError') return; }
  kopieren(b, text + '\n' + url);
}
let anzahl = 1, alleCodes = false, letzter = '';
for (const b of document.querySelectorAll('[data-a]')) b.onclick = () => { anzahl = +b.dataset.a; for (const x of document.querySelectorAll('[data-a]')) x.setAttribute('aria-pressed', x === b); };
$('cForm').onsubmit = async e => {
  e.preventDefault(); $('cErr').textContent = '';
  const fuer = $('cFuer').value.trim();
  if (!$('bspInfo').hidden) { $('cErr').textContent = 'Das ist nur das Beispiel. Tippe oben auf „Zurück zu deinen Zahlen“.'; return; }
  if (!fuer) { $('cErr').textContent = 'Bitte schreib dazu, für wen der Code ist.'; return $('cFuer').focus(); }
  $('cOk').disabled = true;
  try {
    const d = await hole('/codes', { method: 'POST', body: JSON.stringify({ fuer, anzahl }) }), c = d.codes.find(x => x.code === d.neu);
    $('cFuer').value = ''; zeige(d); if (c) neuerCode(c);
  } catch (x) { $('cErr').textContent = x.status ? x.message : KEIN_NETZ; } finally { $('cOk').disabled = false; }
};
function neuerCode(c) {
  letzter = c.code;
  const k = h('button', { type: 'button', className: 'btn' }, 'Kopieren'), v = h('button', { type: 'button', className: 'btn blau' }, 'Verschicken');
  k.onclick = () => kopieren(k, mitStrich(c.code)); v.onclick = () => verschicken(v, c);
  $('cNeu').replaceChildren(h('span', { className: 'leise' }, 'Code für ', h('b', {}, c.fuer)), h('span', { className: 'code' }, mitStrich(c.code)), h('div', { className: 'zwei' }, k, v)); $('cNeu').hidden = false;
}
function codes() {
  if (!$('bspInfo').hidden || !(D.codes || []).some(c => c.code === letzter && !c.gesperrt)) $('cNeu').hidden = true;
  const l = D.codes || [], wer = new Map(D.konten.map(k => [k.id, k])), zeigen = alleCodes ? l : l.slice(0, 8);
  const zeile = c => {
    const test = c.code === 'TEST', da = (D.codenutzer || []).filter(n => n.code === c.code), n = Math.max(c.benutzt, da.length), voll = !test && n >= c.anzahl;
    const kop = h('button', { type: 'button', className: 'weg auf' }, 'Verschicken'); kop.onclick = () => verschicken(kop, c);
    const abo = (x, an) => hole('/abo', { method: 'PUT', body: JSON.stringify({ id: x.konto, code: c.code, an }) }); // einer einzelnen Person wegnehmen oder zurückgeben
    const person = x => {
      const k = wer.get(x.konto), name = k ? k.name : 'Konto gerade erst angelegt';
      return h('li', { className: x.aus ? 'ohne' : '' }, h('span', {}, name + (k?.admin ? ' (du)' : ''), h('span', { className: 'leise' }, ` · ${[x.aus ? 'Abo weg seit ' + tagKurz(x.aus) : 'seit ' + tagKurz(x.seit), k ? mehr(k.seiten, 'Blatt', 'Blätter') : '', k?.zuletzt ? 'zuletzt ' + tagKurz(k.zuletzt + 'T12:00:00') : ''].filter(Boolean).join(', ')}`), k?.zu ? h('span', { className: 'chip zu', style: 'margin-left:6px' }, 'Konto gesperrt') : null),
        k?.admin || c.gesperrt ? null : x.aus ? sicher('Abo zurückgeben', name, () => abo(x, true), 'auf') : sicher('Abo wegnehmen', name, () => abo(x, false)));
    };
    return h('div', { className: 'czeile' },
      h('div', {}, h('b', {}, c.fuer), c.gesperrt ? h('span', { className: 'chip zu' }, 'gesperrt') : n ? h('span', { className: 'chip an' }, test ? `${n}× benutzt` : c.anzahl === 1 ? 'eingelöst' : `${n} von ${c.anzahl}`) : h('span', { className: 'chip' }, 'noch offen'),
        h('div', { className: test ? 'leise' : 'code', style: test ? '' : 'font-size:14.5px;margin-top:4px;color:var(--sec)' }, test ? 'Nur zum Testen: Wer ihn kennt, kann ihn mit jedem neuen Konto einlösen' : mitStrich(c.code))),
      h('div', { className: 'tun' }, !test && !voll && !c.gesperrt ? kop : null,
        c.gesperrt ? sicher('Entsperren', c.fuer, () => hole('/codes', { method: 'PUT', body: JSON.stringify({ code: c.code, sperren: false }) }), 'auf') : sicher('Sperren', c.fuer, () => hole('/codes', { method: 'PUT', body: JSON.stringify({ code: c.code, sperren: true }) })),
        !test && (c.gesperrt || !n) ? sicher('Löschen', c.fuer, () => hole('/codes?code=' + encodeURIComponent(c.code), { method: 'DELETE' })) : null),
      da.length ? h('ul', {}, da.slice(0, 100).map(person)) : null);
  };
  $('codes').replaceChildren(h('h3', { style: 'margin-bottom:4px' }, 'Deine Codes'), ...(l.length ? zeigen.map(zeile) : [h('p', { className: 'leise', style: 'margin:6px 0 0' }, 'Noch keine Codes. Erstelle links den ersten, zum Beispiel für eine Freundin. Hier siehst du dann, wer ihn eingelöst hat.')]),
    ...(l.length > 8 && !alleCodes ? [h('button', { type: 'button', className: 'link', onclick: () => { alleCodes = true; codes(); } }, `Alle ${zahl(l.length)} anzeigen`)] : []));
}
// ---------- Konten ----------
function konten() {
  const k = D.konten.slice().sort((a, b) => b.seit - a.seit), w = Date.now() - 7 * 864e5;
  $('kZahlen').replaceChildren(kachel('Konten', zahl(k.length), `${zahl(k.filter(x => x.seit > w).length)} neu in 7 Tagen`), kachel('Gratis-Blatt benutzt', zahl(k.filter(x => x.probe).length), 'Konten ohne Abo'),
    kachel('Bewertung', D.sterne.n ? '★ ' + D.sterne.schnitt.toLocaleString('de-DE', { minimumFractionDigits: 1 }) : '–', D.sterne.n ? `aus ${mehr(D.sterne.n, 'Bewertung', 'Bewertungen')}, ${mehr(D.sterne.nutzer, 'Nutzer', 'Nutzer')}` : 'noch keine'));
  const l = alleKonten ? k : k.slice(0, 10), abo = x => x.zu ? h('span', { className: 'chip zu' }, 'gesperrt') : x.admin || !x.abo ? '–' : h('span', { className: 'chip an' }, x.wie === 'gratis' ? 'Gratis-Code' : x.wie === 'code' ? 'Test-Code' : 'bezahlt');
  const kopf = [['Name'], ['Dabei seit', 'breit'], ['Anmeldung', 'breit'], ['Abo'], ['Blätter mit KI'], ['']];
  $('konten').replaceChildren(k.length ? h('table', { className: 'tab' }, h('thead', {}, h('tr', {}, kopf.map(([t, c]) => h('th', { className: c || '' }, t)))),
    h('tbody', {}, l.map(x => h('tr', {}, h('td', {}, x.name, x.admin ? ' (du)' : ''), h('td', { className: 'breit', style: 'white-space:nowrap' }, x.seit ? new Date(x.seit).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '–'), h('td', { className: 'breit' }, { google: 'Google', apple: 'Apple' }[x.art] || 'Passwort'), h('td', {}, abo(x)), h('td', {}, x.seiten ? zahl(x.seiten) : x.probe ? '1 gratis' : '–'),
      h('td', { className: 'r', style: 'width:1%' }, x.admin ? null : x.zu ? sicher('Entsperren', x.name, () => hole('/konto', { method: 'PUT', body: JSON.stringify({ id: x.id, sperren: false }) }), 'auf') : sicher('Sperren', x.name, () => hole('/konto', { method: 'PUT', body: JSON.stringify({ id: x.id, sperren: true }) }))))))) : h('p', { className: 'leise', style: 'margin:0' }, 'Noch keine Konten.'),
    ...(k.length > 10 && !alleKonten ? [h('button', { type: 'button', className: 'link', onclick: () => { alleKonten = true; konten(); } }, `Alle ${zahl(k.length)} anzeigen`)] : []));
  $('konten').append(h('p', { className: 'leise', style: 'margin:10px 0 0' }, 'Ein gesperrtes Konto kann sich nicht mehr anmelden und die KI nicht benutzen. Text in Handschrift geht auch ohne Konto.'));
}
function fehler() {
  $('fehler').replaceChildren(...(D.fehler.length ? [h('p', { className: 'leise', style: 'margin:0 0 6px' }, 'Hier melden sich Geräte, bei denen etwas nicht geklappt hat. Schick Claude ein Bild davon, dann kann es behoben werden.'), h('table', { className: 'tab' }, h('tbody', {}, D.fehler.map(f => h('tr', {}, h('td', { style: 'white-space:nowrap;width:1%;padding-right:14px' }, datum(f.tag, { day: '2-digit', month: '2-digit' })), h('td', {}, f.t), h('td', { className: 'r' }, f.n + '×')))))] : [h('p', { style: 'margin:0;display:flex;align-items:center' }, h('span', { className: 'punkt', style: 'background:#0aac23' }), 'Keine Fehler gemeldet.')]));
}

// ---------- Beispiel (erfundene Zahlen, damit man sieht, wie die Seite später aussieht) ----------
function beispiel() {
  let z = 7; const zuf = (a, b) => { z = (z * 16807) % 2147483647; return a + Math.floor((b - a + 1) * (z / 2147483647)); };
  const t = echt?.tag || new Date().toISOString().slice(0, 10), m = t.slice(0, 7), rows = [], geld = [], konten = [], namen = ['Mia', 'Ben', 'Emilia', 'Noah', 'Lina', 'Elif', 'Paul', 'Aylin', 'Jonas', 'Sofia', 'Ali', 'Marie', 'Finn', 'Nora', 'Leon', 'Zoe', 'Emir', 'Ida', 'Luis', 'Hanna', 'Theo', 'Amira', 'Max', 'Lotte'];
  for (let i = 0; i < 90; i++) {
    const tag = tagVor(t, i), f = Math.max(.15, 1 - i / 95) * ([0, 6].includes(new Date(tag + 'T12:00:00').getDay()) ? .7 : 1), b = Math.round(zuf(60, 110) * f), s = Math.round(zuf(18, 34) * f), g = Math.round(b * .4);
    for (const [k, n] of Object.entries({ besucher: b, besuch: Math.round(b * 1.4), 'geraet:handy': Math.round(b * .5), 'geraet:tablet': Math.round(b * .65), 'geraet:computer': Math.round(b * .25), 'von:tiktok.com': Math.round(b * .6), 'von:google.com': Math.round(b * .2), 'von:l.instagram.com': Math.round(b * .1), 'ki:qwen': s, 'ki:stellen': s * 14, 'ki:gelb': Math.round(s * .4), 'ki:neu': Math.round(s * .3), 'ki:abgelehnt': zuf(0, 3), 'datei:text:goodnotes': g, 'datei:text:pdf': Math.round(g * .4), 'datei:blatt:goodnotes': s, 'datei:text:png': zuf(1, 5), neuronen: i ? s * 380 : 5600 })) if (n) rows.push({ tag, k, n });
  }
  for (const [i, v] of [3, 9, 16].entries()) for (let j = 0; j < v; j++) { const mm = monatPlus(m, i - 2), tg = `${mm}-${String(1 + (j * 5) % (mm === m ? Math.max(1, +t.slice(8)) : 28)).padStart(2, '0')}`; geld.push({ id: 'b' + i + j, tag: tg, art: 'einnahme', was: 'Abo ' + namen[(i * 5 + j) % namen.length], cent: 499, gebuehr: 36, monatlich: 0 }); }
  geld.push({ id: 'c', tag: monatPlus(m, -2) + '-01', art: 'ausgabe', was: 'Cloudflare', cent: 450, gebuehr: 0, monatlich: 1 }, { id: 'd', tag: monatPlus(m, -2) + '-03', art: 'ausgabe', was: 'Internetadresse (1 Jahr)', cent: 1200, gebuehr: 0, monatlich: 0 });
  geld.sort((a, b) => a.tag < b.tag ? 1 : -1);
  const C1 = 'K7MPW3QZT9RX', C2 = 'B4HNY8DFUA6E', C3 = 'V2JRK5CSGM7W', T = Date.now(), gc = { 1: C1, 4: C2, 7: C2, 10: C3 };
  namen.forEach((n, i) => konten.push({ id: 'b' + i, name: n, art: i % 3 ? 'google' : 'passwort', seit: T - i * 2.6 * 864e5, abo: i % 3 === 1 && i !== 10, wie: gc[i] ? 'gratis' : 'stripe', code: gc[i] || '', probe: i % 4 !== 3, zu: i === 11, seiten: i % 3 === 1 ? zuf(4, 60) : 0, zuletzt: i % 3 === 1 ? tagVor(t, zuf(0, 5)) : '' }));
  const codes = [{ code: 'E6TQX9WMB3PH', fuer: 'Jana', seit: T, anzahl: 1, benutzt: 0, gesperrt: 0 }, { code: C1, fuer: 'Ben', seit: T - 3 * 864e5, anzahl: 1, benutzt: 1, gesperrt: 0 }, { code: C2, fuer: 'Klasse 12b', seit: T - 9 * 864e5, anzahl: 30, benutzt: 2, gesperrt: 0 }, { code: C3, fuer: 'Ali', seit: T - 20 * 864e5, anzahl: 1, benutzt: 1, gesperrt: T - 864e5 }];
  const codenutzer = Object.entries(gc).map(([i, code]) => ({ konto: 'b' + i, code, seit: T - i * 1.7 * 864e5 }));
  return { jetzt: Date.now(), tag: t, utc: t, alt: '', tage: rows, monate: [], ueber: [{ m, n: 21000 }], geld, konten, codes, codenutzer, fehler: [], sterne: { n: 87, nutzer: 412, schnitt: 4.7 }, gratis: 10000, qwenBis: 8500, euroJe1000: .0099 };
}
$('bspZu').onclick = () => { monat = ''; zeige(echt); };
$('neu').onclick = () => { if (!$('bspInfo').hidden) { monat = ''; $('bspInfo').hidden = true; } laden(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && echt && $('bspInfo').hidden && $('geldForm').hidden && !$('cFuer').value && Date.now() - echt.jetzt > 300000) laden(); });
laden();
