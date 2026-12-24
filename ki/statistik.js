// Statistik für die Betreiberin (statistik.html) und die Tagesgrenzen der KI – genau gezählt in einem Durable Object.
// Gespeichert wird je Tag nur, WIE OFT etwas passiert ist: keine Blätter, keine Texte, keine IP-Adressen. Besucher werden ohne Cookies
// gezählt: aus Internetanschluss und Browser entsteht mit einer Zufallszahl, die jeden Tag neu ist, ein Prüfwert (am nächsten Tag gelöscht).
// Alles, was zu einem Konto gehört, steht in konten.js.
import { DurableObject } from 'cloudflare:workers';
import { fest, nochmal, tagIn } from './konten.js';
import { sterneSummen } from './bewertung.js';
import { daten, anschluss } from './anfrage.js';
export const GRATIS = 10000, DOLLAR_JE_1000 = 0.011, EURO = 0.9; // Gratis-„Neuronen“ am Tag (Weltzeit), Preis darüber hinaus, 1 $ ≈ 0,90 €
const PRO_KONTO = 30, NEU_PRO_KONTO = 60, GESAMT = 600, PROBE_NEU = 5, PROBE_IP = 30, FEHLVERSUCHE = 6, IP_SPAR = 1500, IP_MAX = 3000; // am Tag: Seiten je Konto mit Abo, ✨ je Konto, alles zusammen; ohne Abo 1 Gratis-Seite für immer, dazu 5× ✨, höchstens 30 Gratis-Seiten je Internetanschluss; nach 6 Anfragen, bei denen nichts herauskam, ist für heute Schluss
// IP_SPAR/IP_MAX: So viele „Neuronen“ verbrauchen alle Konten ohne Abo an einem Internetanschluss am Tag, bis nur noch die sparsame KI antwortet bzw. Schluss ist.
// Sonst könnte einer allein mit vielen Gratis-Konten die ganze Tagesmenge aller aufbrauchen. Zählt auch, wenn nichts herauskam.
// Die Gratis-Menge beginnt um Mitternacht Weltzeit neu, das ist bei uns 1 Uhr (im Sommer 2 Uhr) nachts
export const AUSLASTUNG = () => `Die KI ist für heute ausgelastet. Ab ${new Date(new Date().setUTCHours(24, 0, 0, 0)).toLocaleTimeString('de-DE', { hour: 'numeric', timeZone: 'Europe/Berlin' }).replace(/\D/g, '').replace(/^0/, '')} Uhr nachts geht es weiter. Selbst ausfüllen geht immer: Tippe einfach auf eine Stelle.`;

export class Statistik extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tage (tag TEXT, k TEXT, n REAL NOT NULL, PRIMARY KEY (tag, k));
      CREATE TABLE IF NOT EXISTS zaehler (tag TEXT, k TEXT, n INTEGER NOT NULL, PRIMARY KEY (tag, k)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS werte (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS fehler (tag TEXT, t TEXT, n INTEGER NOT NULL, PRIMARY KEY (tag, t));
      CREATE TABLE IF NOT EXISTS geld (id TEXT PRIMARY KEY, tag TEXT NOT NULL, art TEXT NOT NULL, was TEXT NOT NULL, cent INTEGER NOT NULL, gebuehr INTEGER NOT NULL DEFAULT 0, monatlich INTEGER NOT NULL DEFAULT 0, ende TEXT);`);
    if (this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'heute'").toArray().length) this.sql.exec('INSERT OR IGNORE INTO zaehler SELECT tag, k, n FROM heute; DROP TABLE heute;'); // hieß bis 24.12.2026 so
  }
  plus(o, tag = tagIn()) { for (const [k, n] of Object.entries(o)) if (n) this.sql.exec('INSERT INTO tage VALUES (?, ?, ?) ON CONFLICT (tag, k) DO UPDATE SET n = n + excluded.n', tag, String(k).slice(0, 80), n); }
  wert(k) { const r = this.sql.exec('SELECT v FROM werte WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  setze(k, v) { this.sql.exec('INSERT INTO werte VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  // Zählstand nur für heute (Besucher, Grenzen); alles von gestern wird einmal am Tag gelöscht
  // (nicht bei jedem Aufruf: Das Suchen kostet gelesene Zeilen, und davon gibt es nur 5 Millionen am Tag gratis)
  heute(k, plus = 0) {
    const tag = tagIn();
    if (this.putz !== tag) { this.sql.exec('DELETE FROM zaehler WHERE tag < ?', tag); this.putz = tag; }
    if (plus > 0) this.sql.exec('INSERT INTO zaehler VALUES (?, ?, ?) ON CONFLICT (tag, k) DO UPDATE SET n = n + excluded.n', tag, k, plus);
    else if (plus) this.sql.exec('UPDATE zaehler SET n = MAX(0, n + ?) WHERE tag = ? AND k = ?', plus, tag, k);
    return this.sql.exec('SELECT n FROM zaehler WHERE tag = ? AND k = ?', tag, k).toArray()[0]?.n || 0;
  }
  // Schutz vor einer Flut von Anfragen: höchstens max am Tag für k. Steht nur im Arbeitsspeicher, denn gespeichert werden dürfen nur 100000 Zeilen am Tag
  zuviel(k, max) {
    const tag = tagIn(); if (this.viele?.tag !== tag) this.viele = { tag, m: new Map() };
    const m = this.viele.m, n = (m.get(k) || 0) + 1; if (n > 1 || m.size < 100000) m.set(k, n);
    return n > max;
  }
  async flut(wer, netz) { return this.zuviel(await this.pruefwert('netz|' + netz), 3000) || this.zuviel(await this.pruefwert(wer), 200); }
  async pruefwert(t) {
    let z = this.wert('salz');
    if (z?.tag !== tagIn()) { z = { tag: tagIn(), s: crypto.randomUUID() + crypto.randomUUID() }; this.setze('salz', z); }
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(z.s + t)))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  }
  neuronenHeute() { return this.sql.exec("SELECT n FROM tage WHERE tag = ? AND k = 'neuronen'", tagIn('UTC')).toArray()[0]?.n || 0; }

  async besuch({ wer, netz, geraet, von }) {
    if (await this.flut(wer, netz)) return;
    const h = await this.pruefwert(wer);
    this.plus({ besuch: 1, besucher: this.heute('b:' + h, 1) === 1 ? 1 : 0, ['geraet:' + geraet]: 1 });
    if (von && (this.sql.exec("SELECT COUNT(*) c FROM tage WHERE tag = ? AND k LIKE 'von:%'", tagIn()).one().c < 40)) this.plus({ ['von:' + von]: 1 });
  }
  async ereignis({ wer, netz, k }) { if (!await this.flut(wer, netz)) this.plus({ [k]: 1 }); }
  async fehlerText({ wer, netz, t }) {
    if (await this.flut(wer, netz)) return;
    this.sql.exec('DELETE FROM fehler WHERE tag < ?', tagIn('Europe/Berlin', Date.now() - 30 * 864e5));
    if (this.sql.exec('SELECT COUNT(*) c FROM fehler WHERE tag = ?', tagIn()).one().c < 60) this.sql.exec('INSERT INTO fehler VALUES (?, ?, 1) ON CONFLICT (tag, t) DO UPDATE SET n = n + 1', tagIn(), t);
  }

  // Darf dieses Konto heute noch eine Seite (was = 'seiten') oder ✨ (was = 'neu')? Zählt gleich mit, auch bei gleichzeitigen Anfragen genau.
  async darf({ konto, ip, was, abo, probe }) {
    if (this.zuviel('ki|' + konto, 400)) return { fehler: 'Das waren heute sehr viele Anfragen. Morgen geht es weiter.', status: 429 };
    const h = await this.pruefwert(ip), kIp = 'ip:' + h, kN = 'ipn:' + h, kK = `${was}:${konto}`;
    const nein = (fehler, status = 429) => { this.plus({ 'ki:abgelehnt': 1 }); return { fehler, status }; };
    if (this.heute('alle') >= GESAMT || Date.now() - (this.wert('leer') || 0) < 600000) return nein(AUSLASTUNG());
    if (this.heute(kK) >= (was === 'seiten' ? PRO_KONTO : NEU_PRO_KONTO)) return nein(`Für heute hast du schon ${was === 'seiten' ? PRO_KONTO + ' Seiten ausgefüllt' : NEU_PRO_KONTO + ' Antworten neu schreiben lassen'}. Morgen geht es weiter.`);
    if (this.heute('nichts:' + konto) >= FEHLVERSUCHE) return nein('Das hat heute schon ein paarmal nicht geklappt. Morgen geht es wieder. Selbst ausfüllen geht immer: Tippe einfach auf eine Stelle.');
    let sparsam = false, vor = 0;
    if (!abo) {
      const zuViel = 'Von diesem Internetanschluss wurden heute schon viele Gratis-Blätter ausgefüllt. Bitte versuch es morgen wieder.', n = this.heute(kN);
      if (was === 'seiten' && (probe || this.heute(kK))) return nein('Dein Gratis-Blatt ist schon verbraucht. Weitere Blätter gibt es im Abo.', 402);
      if (was === 'neu' && this.heute(kK) >= PROBE_NEU) return nein('Beim Gratis-Blatt kannst du 5 Antworten neu schreiben lassen. Mehr gibt es im Abo.', 402);
      if (n >= IP_MAX || was === 'seiten' && this.heute(kIp) >= PROBE_IP) return nein(zuViel);
      if (was === 'seiten') this.heute(kIp, 1);
      sparsam = n >= IP_SPAR; vor = sparsam ? 35 : 350; this.heute(kN, vor); // erst geschätzt, in fertig() dann genau: So hilft es auch nichts, alles gleichzeitig zu schicken
    }
    this.heute('alle', 1); this.heute(kK, 1);
    return { neuronen: this.neuronenHeute(), sparsam, vor };
  }
  // Ergebnis einer KI-Anfrage; hat es nicht geklappt oder kam nichts heraus, zählt sie für das Konto nicht
  async fertig({ konto, ip, was, abo, ok, ki, vor = 0, neuronen = 0, stellen = 0, gelb = 0, leer }) {
    this.plus({ neuronen }, tagIn('UTC'));
    if (!abo) this.heute('ipn:' + await this.pruefwert(ip), Math.round(neuronen) - vor);
    if (ok) this.plus({ [was === 'seiten' ? 'ki:' + ki : 'ki:neu']: 1, 'ki:stellen': stellen, 'ki:gelb': gelb });
    else { this.plus({ [leer ? 'ki:leer' : 'ki:fehler']: 1 }); if (leer) this.setze('leer', Date.now()); } // Gratis-Menge weg: 10 Minuten lang nicht mehr fragen
    if (!ok || was === 'seiten' && !stellen) { if (!leer) this.heute('nichts:' + konto, 1); this.heute(`${was}:${konto}`, -1); if (!abo && was === 'seiten') this.heute('ip:' + await this.pruefwert(ip), -1); }
  }
  zaehl(o) { this.plus(o); }

  // Für den Umzug nach konten.js (24.12.2026): was früher hier zu den Konten stand
  kontenAlt() {
    const q = t => this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", t).toArray().length ? this.sql.exec(`SELECT * FROM ${t}`).toArray() : [];
    return { codes: q('codes'), nutzer: q('codenutzer'), gesperrt: q('gesperrt'), nutzung: q('nutzung'), zettel: q('zettel') };
  }
  // Bremse gegen Ausprobieren: zählt Versuche in Blöcken von 15 Minuten (oder am Tag), genau auch bei vielen gleichzeitigen Anfragen.
  // Vor dem Prüfen zählen (n = 1), nach einem richtigen Versuch wieder abziehen (n = -1). true = zu viele.
  // eng: Grenze für k zusammen mit dem Internetanschluss. Ist sie erreicht, zählt k selbst nicht weiter – sonst könnte einer allein das Konto für alle sperren
  async bremse({ ip, k, n, max = 10, maxIp = 80, eng = 0, tag = false }) {
    const z = tag ? 'tag' : Math.floor(Date.now() / 900000), zaehle = async t => this.heute(`v:${await this.pruefwert(t)}:${z}`, n);
    if (n > 0 && this.zuviel('b|' + await this.pruefwert('ip|' + ip), 1500)) return true;
    if (eng && await zaehle(k + '|' + ip) > eng) return true;
    if (!tag && await zaehle('ip|' + ip) > maxIp) return true;
    return await zaehle(k) > max;
  }

  // Zugang zur Statistik-Seite: eine E-Mail (STATISTIK_MAIL) mit eigenem Passwort. Gespeichert wird nur ein Prüfwert des Passworts.
  zugang() { return this.wert('zugang'); }
  zugangSetzen(z) { const seit = Date.now(); this.setze('zugang', { ...z, seit }); this.sql.exec("DELETE FROM zaehler WHERE tag = ? AND k LIKE 'pw:%'", tagIn()); return seit; }
  // Vor jedem Anmeldeversuch: höchstens 10 falsche am Tag je Internetanschluss und 200 insgesamt. War er richtig, zählt er nicht.
  async zugangVersuch({ ip, richtig }) {
    const k = 'pw:' + await this.pruefwert(ip);
    if (richtig) { this.heute(k, -1); this.heute('pw:alle', -1); return; }
    if (this.heute(k) >= 10 || this.heute('pw:alle') >= 200) return { gesperrt: true };
    this.heute(k, 1); this.heute('pw:alle', 1);
    return { zugang: this.zugang() };
  }

  // Geld: Zahlungen (später automatisch von Stripe) und von Hand eingetragene Einnahmen/Ausgaben
  geldNeu({ tag, art, was, cent, gebuehr = 0, monatlich, id }) { this.sql.exec('INSERT INTO geld (id, tag, art, was, cent, gebuehr, monatlich) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING', id || crypto.randomUUID(), tag, art, was, cent, gebuehr, monatlich ? 1 : 0); }
  geldWeg(id) {
    // Monatliche Ausgabe aus früheren Monaten: nur beenden, damit die alten Monate stimmen
    const r = this.sql.exec('SELECT * FROM geld WHERE id = ?', id).toArray()[0], m = tagIn().slice(0, 7);
    if (r?.monatlich && !r.ende && r.tag.slice(0, 7) < m) this.sql.exec('UPDATE geld SET ende = ? WHERE id = ?', tagIn(), id);
    else this.sql.exec('DELETE FROM geld WHERE id = ?', id);
  }
  alles() {
    const ab = tagIn('Europe/Berlin', Date.now() - 92 * 864e5);
    return {
      jetzt: Date.now(), tag: tagIn(), utc: tagIn('UTC'), alt: this.wert('alt'),
      tage: this.sql.exec('SELECT tag, k, n FROM tage WHERE tag >= ?', ab).toArray(),
      monate: this.sql.exec("SELECT substr(tag, 1, 7) m, k, SUM(n) n FROM tage WHERE k NOT LIKE 'von:%' GROUP BY m, k").toArray(),
      // Neuronen über der Gratis-Menge (nur mit dem bezahlten Cloudflare-Plan möglich)
      ueber: this.sql.exec("SELECT substr(tag, 1, 7) m, SUM(MAX(0, n - ?)) n FROM tage WHERE k = 'neuronen' GROUP BY m", GRATIS).toArray(),
      geld: this.sql.exec('SELECT * FROM geld ORDER BY tag DESC, id LIMIT 500').toArray(),
      fehler: this.sql.exec('SELECT tag, t, n FROM fehler ORDER BY tag DESC, n DESC LIMIT 40').toArray(),
    };
  }
}
export const stat = env => env.STATISTIK.get(env.STATISTIK.idFromName('seite'));
const geraet = req => { const u = req.headers.get('User-Agent') || ''; return /iPad|Tablet|Android(?!.*Mobile)/i.test(u) ? 'tablet' : /iPhone|iPod|Mobile|Android/i.test(u) ? 'handy' : 'computer'; };
const DATEIEN = ['text:goodnotes', 'text:pdf', 'text:png', 'blatt:goodnotes', 'blatt:pdf', 'blatt:png'];
// Meldungen der Seite: { art: 'besuch', von } | { art: 'datei', k } | { art: 'fehler', t }. Antwort immer leer.
export async function meldung(req, env) {
  const b = await daten(req, 4000), s = stat(env), netz = anschluss(req), wer = netz + '|' + (req.headers.get('User-Agent') || '').slice(0, 300);
  if (b.art === 'besuch') {
    // Die Apps nennen keine Herkunft, verraten sich aber im Namen ihres eingebauten Browsers; iPads melden sich als Mac
    const app = (req.headers.get('User-Agent') || '').match(/TikTok|musical_ly|Bytedance|Instagram|Snapchat|FBAN|FBAV|Pinterest/i)?.[0].toLowerCase(), von = /^[a-z0-9.-]{2,60}$/.test(b.von || '') ? b.von.replace(/^www\./, '') : '';
    await s.besuch({ wer, netz, geraet: b.touch && geraet(req) === 'computer' ? 'tablet' : geraet(req), von: von || (app ? { musical_ly: 'tiktok', bytedance: 'tiktok', fban: 'facebook', fbav: 'facebook' }[app] || app : '') });
  }
  else if (b.art === 'datei' && DATEIEN.includes(b.k)) await s.ereignis({ wer, netz, k: 'datei:' + b.k });
  else if (b.art === 'fehler' && typeof b.t === 'string') await s.fehlerText({ wer, netz, t: b.t.replace(/\s+/g, ' ').slice(0, 160) + ` (${geraet(req)})` });
}
// Nur für die Betreiberin (Konto mit admin: true)
export async function admin(req, env, path, json) {
  const s = stat(env), K = fest(env); let neu;
  if (path === '/geld' && req.method === 'POST') {
    const b = await daten(req), cent = Math.round(+b.euro * 100);
    if (!['einnahme', 'ausgabe'].includes(b.art) || !(cent > 0 && cent < 1e8) || !/^\d{4}-\d\d-\d\d$/.test(b.tag || '')) return json({ fehler: 'Bitte Betrag und Datum prüfen.' }, 400);
    await s.geldNeu({ tag: b.tag, art: b.art, was: String(b.was || '').trim().slice(0, 80) || (b.art === 'einnahme' ? 'Einnahme' : 'Ausgabe'), cent, monatlich: b.art === 'ausgabe' && b.monatlich === true });
  } else if (path === '/geld' && req.method === 'DELETE') await s.geldWeg(String(new URL(req.url).searchParams.get('id') || ''));
  else if (path === '/codes' && req.method === 'POST') {
    const b = await daten(req), fuer = String(b.fuer || '').replace(/\s+/g, ' ').trim().slice(0, 40), anzahl = Math.round(+b.anzahl);
    if (!fuer) return json({ fehler: 'Bitte schreib dazu, für wen der Code ist.' }, 400);
    if (!(anzahl >= 1 && anzahl <= 100)) return json({ fehler: 'Bitte wähle, wie viele Personen den Code benutzen dürfen.' }, 400);
    neu = zufallsCode(12);
    if (!await K.codeNeu({ code: neu, fuer, anzahl })) return json({ fehler: 'Es gibt schon 500 Codes. Bitte lösche zuerst alte.' }, 400);
  } else if (path === '/codes' && req.method === 'PUT') { const b = await daten(req); await K.codeSperren({ code: String(b.code || ''), zu: b.sperren === true }); }
  else if (path === '/abo' && req.method === 'PUT') {
    const b = await daten(req);
    if (!await K.aboGeben({ konto: String(b.id || ''), code: String(b.code || ''), an: b.an === true })) return json({ fehler: 'Der Code ist gesperrt. Entsperre ihn zuerst.' }, 400);
  } else if (path === '/codes' && req.method === 'DELETE') await K.codeWeg(String(new URL(req.url).searchParams.get('code') || ''));
  else if (path === '/konto' && req.method === 'PUT') {
    const b = await daten(req), u = typeof b.id === 'string' && b.id && b.id.length < 200 ? await K.konto(b.id) : null;
    if (!u) return json({ fehler: 'Dieses Konto gibt es nicht mehr.' }, 404);
    if (u.admin) return json({ fehler: 'Dein eigenes Konto kannst du nicht sperren.' }, 400);
    await K.kontoSperren({ konto: b.id, zu: b.sperren === true });
  } else if (path !== '/statistik' || req.method !== 'GET') return json({ fehler: 'Unbekannte Adresse.' }, 404);
  const [d, c, liste, sterne] = await Promise.all([nochmal(() => s.alles()), K.codesAlle(), K.liste(), nochmal(() => sterneSummen(env).stand())]);
  const code = new Map(c.codes.map(x => [x.code, x])), zu = new Set(c.gesperrt.map(x => x.konto)), nutzung = new Map(c.nutzung.map(x => [x.konto, x]));
  const gilt = new Map(); // Konto → der Code, über den es das Abo gerade hat (dieselbe Regel wie stand() in konten.js)
  for (const x of c.nutzer) if (!x.aus && code.has(x.code) && !code.get(x.code).gesperrt && (x.code !== 'TEST' || !gilt.has(x.konto))) gilt.set(x.konto, x.code);
  const konten = liste.map(({ abo, ...k }) => {
    const g = gilt.get(k.id), nu = nutzung.get(k.id), bezahlt = abo?.art === 'stripe';
    return { ...k, abo: !!g || bezahlt, wie: bezahlt ? abo.art : g === 'TEST' ? 'code' : g ? 'gratis' : '', zu: zu.has(k.id), seiten: nu?.seiten || 0, zuletzt: nu?.zuletzt || '' };
  });
  return json({ ...d, konten, codes: c.codes, codenutzer: c.nutzer, ...(neu ? { neu } : {}), sterne, gratis: GRATIS, qwenBis: +env.QWEN_BIS || 8500, euroJe1000: DOLLAR_JE_1000 * EURO });
}
// Code ohne leicht verwechselbare Zeichen (0/O, 1/I/L)
const zufallsCode = n => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', aus = []; while (aus.length < n) for (const v of crypto.getRandomValues(new Uint8Array(32))) if (v < 248 && aus.length < n) aus.push(A[v % 31]); return aus.join(''); };
