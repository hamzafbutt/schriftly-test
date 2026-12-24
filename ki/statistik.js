// Statistik für die Betreiberin (statistik.html) und die Tagesgrenzen der KI – genau gezählt in einem Durable Object.
// Gespeichert wird je Tag nur, WIE OFT etwas passiert ist: keine Blätter, keine Texte, keine IP-Adressen. Besucher werden ohne Cookies
// gezählt: aus Internetanschluss und Browser entsteht mit einer Zufallszahl, die jeden Tag neu ist, ein Prüfwert (am nächsten Tag gelöscht).
import { DurableObject } from 'cloudflare:workers';
export const GRATIS = 10000, DOLLAR_JE_1000 = 0.011, EURO = 0.9; // Gratis-„Neuronen“ am Tag (Weltzeit), Preis darüber hinaus, 1 $ ≈ 0,90 €
const PRO_KONTO = 30, NEU_PRO_KONTO = 60, GESAMT = 600, PROBE_NEU = 5, PROBE_IP = 30; // am Tag: Seiten je Konto mit Abo, ✨ je Konto, alles zusammen; ohne Abo 1 Gratis-Seite für immer, dazu 5× ✨, höchstens 30 Gratis-Seiten je Internetanschluss
export const tagIn = (zone = 'Europe/Berlin', t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: zone }); // 2026-12-24
// Die Gratis-Menge beginnt um Mitternacht Weltzeit neu, das ist bei uns 1 Uhr (im Sommer 2 Uhr) nachts
export const AUSLASTUNG = () => `Die KI ist für heute ausgelastet. Ab ${new Date(new Date().setUTCHours(24, 0, 0, 0)).toLocaleTimeString('de-DE', { hour: 'numeric', timeZone: 'Europe/Berlin' }).replace(/\D/g, '').replace(/^0/, '')} Uhr nachts geht es weiter. Selbst ausfüllen geht immer: Tippe einfach auf eine Stelle.`;

export class Statistik extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tage (tag TEXT, k TEXT, n REAL NOT NULL, PRIMARY KEY (tag, k));
      CREATE TABLE IF NOT EXISTS heute (tag TEXT, k TEXT, n INTEGER NOT NULL, PRIMARY KEY (tag, k));
      CREATE TABLE IF NOT EXISTS werte (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS fehler (tag TEXT, t TEXT, n INTEGER NOT NULL, PRIMARY KEY (tag, t));
      CREATE TABLE IF NOT EXISTS geld (id TEXT PRIMARY KEY, tag TEXT NOT NULL, art TEXT NOT NULL, was TEXT NOT NULL, cent INTEGER NOT NULL, gebuehr INTEGER NOT NULL DEFAULT 0, monatlich INTEGER NOT NULL DEFAULT 0, ende TEXT);`);
  }
  plus(o, tag = tagIn()) { for (const [k, n] of Object.entries(o)) if (n) this.sql.exec('INSERT INTO tage VALUES (?, ?, ?) ON CONFLICT (tag, k) DO UPDATE SET n = n + excluded.n', tag, String(k).slice(0, 80), n); }
  wert(k) { const r = this.sql.exec('SELECT v FROM werte WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  setze(k, v) { this.sql.exec('INSERT INTO werte VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  // Zählstand nur für heute (Besucher, Grenzen); alles von gestern wird gelöscht
  heute(k, plus = 0) {
    const tag = tagIn();
    this.sql.exec('DELETE FROM heute WHERE tag <> ?', tag);
    if (plus > 0) this.sql.exec('INSERT INTO heute VALUES (?, ?, ?) ON CONFLICT (tag, k) DO UPDATE SET n = n + excluded.n', tag, k, plus);
    else if (plus) this.sql.exec('UPDATE heute SET n = MAX(0, n + ?) WHERE tag = ? AND k = ?', plus, tag, k);
    return this.sql.exec('SELECT n FROM heute WHERE tag = ? AND k = ?', tag, k).toArray()[0]?.n || 0;
  }
  async pruefwert(t) {
    let z = this.wert('salz');
    if (z?.tag !== tagIn()) { z = { tag: tagIn(), s: crypto.randomUUID() + crypto.randomUUID() }; this.setze('salz', z); }
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(z.s + t)))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  }
  neuronenHeute() { return this.sql.exec("SELECT n FROM tage WHERE tag = ? AND k = 'neuronen'", tagIn('UTC')).toArray()[0]?.n || 0; }

  async besuch({ wer, geraet, von }) {
    const h = await this.pruefwert(wer);
    if (this.heute('viel:' + h, 1) > 200) return; // Missbrauch
    this.plus({ besuch: 1, besucher: this.heute('b:' + h, 1) === 1 ? 1 : 0, ['geraet:' + geraet]: 1 });
    if (von && (this.sql.exec("SELECT COUNT(*) c FROM tage WHERE tag = ? AND k LIKE 'von:%'", tagIn()).one().c < 40)) this.plus({ ['von:' + von]: 1 });
  }
  async ereignis({ wer, k }) { const h = await this.pruefwert(wer); if (this.heute('viel:' + h, 1) <= 200) this.plus({ [k]: 1 }); }
  async fehlerText({ wer, t }) {
    const h = await this.pruefwert(wer);
    if (this.heute('viel:' + h, 1) > 200) return;
    this.sql.exec('DELETE FROM fehler WHERE tag < ?', tagIn('Europe/Berlin', Date.now() - 30 * 864e5));
    if (this.sql.exec('SELECT COUNT(*) c FROM fehler WHERE tag = ?', tagIn()).one().c < 60) this.sql.exec('INSERT INTO fehler VALUES (?, ?, 1) ON CONFLICT (tag, t) DO UPDATE SET n = n + 1', tagIn(), t);
  }

  // Darf dieses Konto heute noch eine Seite (was = 'seiten') oder ✨ (was = 'neu')? Zählt gleich mit, auch bei gleichzeitigen Anfragen genau.
  async darf({ konto, ip, was, abo, probe }) {
    const kIp = 'ip:' + await this.pruefwert(ip), kK = `${was}:${konto}`;
    const nein = (fehler, status = 429) => { this.plus({ 'ki:abgelehnt': 1 }); return { fehler, status }; };
    if (this.heute('alle') >= GESAMT || Date.now() - (this.wert('leer') || 0) < 600000) return nein(AUSLASTUNG());
    if (this.heute(kK) >= (was === 'seiten' ? PRO_KONTO : NEU_PRO_KONTO)) return nein(`Für heute hast du schon ${was === 'seiten' ? PRO_KONTO + ' Seiten ausgefüllt' : NEU_PRO_KONTO + ' Antworten neu schreiben lassen'}. Morgen geht es weiter.`);
    if (!abo) {
      if (was === 'seiten' && (probe || this.heute(kK))) return nein('Dein Gratis-Blatt ist schon verbraucht. Weitere Blätter gibt es im Abo.', 402);
      if (was === 'neu' && this.heute(kK) >= PROBE_NEU) return nein('Beim Gratis-Blatt kannst du 5 Antworten neu schreiben lassen. Mehr gibt es im Abo.', 402);
      if (was === 'seiten') { if (this.heute(kIp) >= PROBE_IP) return nein('Von diesem Internetanschluss wurden heute schon viele Gratis-Blätter ausgefüllt. Bitte versuch es morgen wieder.'); this.heute(kIp, 1); }
    }
    this.heute('alle', 1); this.heute(kK, 1);
    return { neuronen: this.neuronenHeute() };
  }
  // Ergebnis einer KI-Anfrage; hat es nicht geklappt oder kam nichts heraus, zählt sie für das Konto nicht
  async fertig({ konto, ip, was, abo, ok, ki, neuronen = 0, stellen = 0, gelb = 0, leer }) {
    this.plus({ neuronen }, tagIn('UTC'));
    if (ok) this.plus({ [was === 'seiten' ? 'ki:' + ki : 'ki:neu']: 1, 'ki:stellen': stellen, 'ki:gelb': gelb });
    else { this.plus({ [leer ? 'ki:leer' : 'ki:fehler']: 1 }); if (leer) this.setze('leer', Date.now()); } // Gratis-Menge weg: 10 Minuten lang nicht mehr fragen
    if (!ok || was === 'seiten' && !stellen) { this.heute(`${was}:${konto}`, -1); if (!abo && was === 'seiten') this.heute('ip:' + await this.pruefwert(ip), -1); }
  }
  zaehl(o) { this.plus(o); }

  // Zugang zur Statistik-Seite: eine E-Mail (STATISTIK_MAIL) mit eigenem Passwort. Gespeichert wird nur ein Prüfwert des Passworts.
  zugang() { return this.wert('zugang'); }
  zugangSetzen(z) { const seit = Date.now(); this.setze('zugang', { ...z, seit }); this.sql.exec("DELETE FROM heute WHERE k LIKE 'pw:%'"); return seit; }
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
  // Zählerstände aus der Zeit vor dieser Statistik (einmal)
  uebernehmen(rows) {
    if (this.wert('alt')) return;
    this.setze('alt', tagIn());
    for (const { tag, ...o } of rows) { this.plus({ 'ki:qwen': o.qwen || 0, 'ki:gemma': o.gemma || 0, 'ki:gemini': (o.gemini || 0) + (o.ersatz || 0), 'ki:fehler': o.fehler || 0 }, tag); this.plus({ neuronen: o.neuronen || 0 }, tag); }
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
// Tests auf dem eigenen Rechner (localhost) zählen in einem getrennten Speicher
export const stat = (env, origin) => env.STATISTIK.get(env.STATISTIK.idFromName(origin.startsWith('http://localhost') ? 'probe' : 'seite'));
const werIst = req => (req.headers.get('CF-Connecting-IP') || '?') + '|' + (req.headers.get('User-Agent') || '');
const geraet = req => { const u = req.headers.get('User-Agent') || ''; return /iPad|Tablet|Android(?!.*Mobile)/i.test(u) ? 'tablet' : /iPhone|iPod|Mobile|Android/i.test(u) ? 'handy' : 'computer'; };
const DATEIEN = ['text:goodnotes', 'text:pdf', 'text:png', 'blatt:goodnotes', 'blatt:pdf', 'blatt:png'];
// Meldungen der Seite: { art: 'besuch', von } | { art: 'datei', k } | { art: 'fehler', t }. Antwort immer leer.
export async function meldung(req, env, origin) {
  const b = await req.json().catch(() => null) || {}, s = stat(env, origin), wer = werIst(req);
  if (b.art === 'besuch') {
    // Die Apps nennen keine Herkunft, verraten sich aber im Namen ihres eingebauten Browsers; iPads melden sich als Mac
    const app = (req.headers.get('User-Agent') || '').match(/TikTok|musical_ly|Bytedance|Instagram|Snapchat|FBAN|FBAV|Pinterest/i)?.[0].toLowerCase(), von = /^[a-z0-9.-]{2,60}$/.test(b.von || '') ? b.von.replace(/^www\./, '') : '';
    await s.besuch({ wer, geraet: b.touch && geraet(req) === 'computer' ? 'tablet' : geraet(req), von: von || (app ? { musical_ly: 'tiktok', bytedance: 'tiktok', fban: 'facebook', fbav: 'facebook' }[app] || app : '') });
  }
  else if (b.art === 'datei' && DATEIEN.includes(b.k)) await s.ereignis({ wer, k: 'datei:' + b.k });
  else if (b.art === 'fehler' && typeof b.t === 'string') await s.fehlerText({ wer, t: b.t.replace(/\s+/g, ' ').slice(0, 160) + ` (${geraet(req)})` });
}
// Nur für die Betreiberin (Konto mit admin: true)
export async function admin(req, env, path, origin, json) {
  const s = stat(env, origin);
  if (path === '/geld' && req.method === 'POST') {
    const b = await req.json().catch(() => null) || {}, cent = Math.round(+b.euro * 100);
    if (!['einnahme', 'ausgabe'].includes(b.art) || !(cent > 0 && cent < 1e8) || !/^\d{4}-\d\d-\d\d$/.test(b.tag || '')) return json({ fehler: 'Bitte Betrag und Datum prüfen.' }, 400);
    await s.geldNeu({ tag: b.tag, art: b.art, was: String(b.was || '').trim().slice(0, 80) || (b.art === 'einnahme' ? 'Einnahme' : 'Ausgabe'), cent, monatlich: b.art === 'ausgabe' && b.monatlich === true });
  } else if (path === '/geld' && req.method === 'DELETE') await s.geldWeg(String(new URL(req.url).searchParams.get('id') || ''));
  else if (path !== '/statistik' || req.method !== 'GET') return json({ fehler: 'Unbekannte Adresse.' }, 404);
  let d = await s.alles();
  if (!d.alt && !origin.startsWith('http://localhost')) {
    const tage = Array.from({ length: 9 }, (_, i) => tagIn('UTC', Date.now() - i * 864e5));
    await s.uebernehmen((await Promise.all(tage.map(async tag => ({ tag, ...JSON.parse(await env.ZAEHLER.get('st:' + tag) || '{}') })))).filter(r => r.n)); d = await s.alles();
  }
  // Konten: steht alles in den Zusatzangaben der Einträge (fehlen sie bei alten Konten, werden sie hier nachgetragen)
  const konten = []; let cursor, nach = 30;
  do {
    const l = await env.KONTO.list({ prefix: 'u:', cursor });
    for (const k of l.keys) {
      let m = k.metadata;
      if (!m?.c && nach-- > 0) { const u = JSON.parse(await env.KONTO.get(k.name) || 'null'); if (u) { m = kontoInfo(k.name.slice(2), u); await env.KONTO.put(k.name, JSON.stringify(u), { metadata: m }); } }
      konten.push({ name: m?.n || k.name.slice(2, 14), art: m?.v || 'passwort', seit: m?.c || 0, abo: m?.a || 0, wie: m?.w || '', probe: !!m?.p, admin: !!m?.x });
    }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor && konten.length < 5000);
  const sterne = await env.BEWERTUNGEN.get(env.BEWERTUNGEN.idFromName('seite')).stand();
  return json({ ...d, konten, sterne, gratis: GRATIS, qwenBis: +env.QWEN_BIS || 8500, euroJe1000: DOLLAR_JE_1000 * EURO });
}
// Kurzangaben zu einem Konto (für die Liste): Name, erstellt, Anmeldung, Abo seit/wie, Gratis-Blatt weg, Betreiberin
export const kontoInfo = (name, u) => ({ n: String(u.anzeige || (u.via ? 'Google-Konto' : name)).slice(0, 40), c: u.created || 0, ...(u.via ? { v: u.via } : {}), ...(u.abo ? { a: u.abo.seit || 1, w: u.abo.art || '' } : {}), ...(u.probe ? { p: 1 } : {}), ...(u.admin ? { x: 1 } : {}) });
