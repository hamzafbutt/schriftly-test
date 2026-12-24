// Alles, was zu einem Konto gehört: Konten, Anmeldungen, eigene Handschriften, Gratis-Codes, Sperren und das Limit fürs Speichern.
// Eine kleine Datenbank (Durable Object), die nur in der EU läuft und speichert. Jede Änderung gilt sofort und überall; der frühere
// Speicher (KV „KONTO“, bis 24.12.2026) zeigte sie bis zu einer Minute später. Passwörter liegen hier nur als Prüfwert, Anmeldungen
// nur als Prüfwert ihres Schlüssels: Wer diese Daten sähe, könnte sich damit nirgends anmelden.
import { DurableObject } from 'cloudflare:workers';
export const tagIn = (zone = 'Europe/Berlin', t = Date.now()) => new Date(t).toLocaleDateString('sv-SE', { timeZone: zone }); // 2026-12-24
const TABELLEN = { konten: 'name', sitzungen: 'name', schriften: 'name', codenutzer: 'konto', gesperrt: 'konto', nutzung: 'konto', zettel: 'konto' }; // Tabelle → Spalte mit dem Konto

export class Konten extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS konten (name TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sitzungen (h TEXT PRIMARY KEY, name TEXT NOT NULL, bis INTEGER NOT NULL, v TEXT NOT NULL) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS sitzungen_name ON sitzungen (name);
      CREATE TABLE IF NOT EXISTS schriften (name TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, fuer TEXT NOT NULL, seit INTEGER NOT NULL, anzahl INTEGER NOT NULL, benutzt INTEGER NOT NULL DEFAULT 0, gesperrt INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS codenutzer (konto TEXT, code TEXT, seit INTEGER NOT NULL, PRIMARY KEY (konto, code)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS gesperrt (konto TEXT PRIMARY KEY, seit INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS nutzung (konto TEXT PRIMARY KEY, seiten INTEGER NOT NULL, zuletzt TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS zettel (konto TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS werte (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID;`);
    ctx.blockConcurrencyWhile(async () => { await this.umzug(); this.entzug(); });
  }
  eins(q, ...a) { return this.sql.exec(q, ...a).toArray()[0]; }
  // Einmal (seit 24.12.2026): Spalte aus = wann einer Person das Abo aus diesem Code weggenommen wurde (0 = sie hat es).
  // Wer einen gerade gesperrten Code benutzt hat, hat es damit nicht mehr. Und auch der Test-Code steht jetzt immer in codenutzer.
  entzug() {
    if (/\baus\b/.test(this.eins("SELECT sql FROM sqlite_master WHERE name = 'codenutzer'").sql)) return;
    this.sql.exec('ALTER TABLE codenutzer ADD COLUMN aus INTEGER NOT NULL DEFAULT 0');
    for (const { name, v } of this.sql.exec('SELECT name, v FROM konten').toArray()) { const { abo } = JSON.parse(v); if (abo?.art === 'code') { this.testCode(); this.sql.exec("INSERT OR IGNORE INTO codenutzer (konto, code, seit) VALUES (?, 'TEST', ?)", name, abo.seit || Date.now()); } }
    this.sql.exec('UPDATE codenutzer SET aus = ? WHERE code IN (SELECT code FROM codes WHERE gesperrt > 0)', Date.now());
  }
  // Einmal beim ersten Start: Konten, Anmeldungen und Schriften aus dem früheren Speicher (KV) und die Codes aus der Statistik übernehmen.
  // Erst alles lesen, dann in einem Zug schreiben: Es klappt ganz oder gar nicht. Die alten Einträge bleiben dabei unverändert.
  async umzug() {
    if (this.eins("SELECT 1 FROM werte WHERE k = 'umzug'")) return;
    const KV = this.env.KONTO, alle = [], inhalt = {};
    for (let cursor; ;) { const l = await KV.list({ cursor }); alle.push(...l.keys); if (l.list_complete) break; cursor = l.cursor; }
    for (let i = 0; i < alle.length; i += 5) await Promise.all(alle.slice(i, i + 5).map(async k => { inhalt[k.name] = await KV.get(k.name); }));
    const c = await this.env.STATISTIK.get(this.env.STATISTIK.idFromName('seite')).kontenAlt(), zahl = { konten: 0, sitzungen: 0, schriften: 0 };
    for (const [k, v] of Object.entries(inhalt)) if (k.startsWith('u:') && v) { const { email, ...u } = JSON.parse(v); this.speichern(k.slice(2), u); zahl.konten++; } // E-Mail-Adressen von Google werden nicht mehr gespeichert
    for (const { name: k, expiration, metadata: m } of alle) {
      const v = inhalt[k]; if (!v) continue;
      if (k.startsWith('s:') && this.konto(v)) { this.sql.exec('INSERT OR IGNORE INTO sitzungen VALUES (?, ?, ?, ?)', k.slice(2), v, (expiration || Date.now() / 1e3 + 90 * 86400) * 1e3, JSON.stringify(m?.statistik ? { statistik: m.statistik } : {})); zahl.sitzungen++; }
      if (k.startsWith('h:') && this.konto(k.slice(2)) && v.length > 2) { this.sql.exec('INSERT OR IGNORE INTO schriften VALUES (?, ?)', k.slice(2), v); zahl.schriften++; }
    }
    for (const x of c.codes) this.sql.exec('INSERT OR IGNORE INTO codes VALUES (?, ?, ?, ?, ?, ?)', x.code, x.fuer, x.seit, x.anzahl, x.benutzt, x.gesperrt);
    for (const x of c.nutzer) this.sql.exec('INSERT OR IGNORE INTO codenutzer (konto, code, seit) VALUES (?, ?, ?)', x.konto, x.code, x.seit);
    for (const x of c.gesperrt) this.sql.exec('INSERT OR IGNORE INTO gesperrt VALUES (?, ?)', x.konto, x.seit);
    for (const x of c.nutzung) this.sql.exec('INSERT OR IGNORE INTO nutzung VALUES (?, ?, ?)', x.konto, x.seiten, x.zuletzt);
    for (const x of c.zettel) this.sql.exec('INSERT OR IGNORE INTO zettel VALUES (?, ?)', x.konto, x.v);
    this.sql.exec("INSERT INTO werte VALUES ('umzug', ?)", JSON.stringify({ wann: Date.now(), ...zahl, codes: c.codes.length }));
    // Zum Nachprüfen: Was steht jetzt wirklich im neuen Speicher? (nur Anzahlen, keine Namen)
    const n = t => this.eins(`SELECT COUNT(*) c FROM ${t}`).c, u = this.sql.exec('SELECT v FROM konten').toArray().map(r => JSON.parse(r.v));
    await KV.put('umzug', JSON.stringify({ ...Object.fromEntries(['konten', 'sitzungen', 'codes', 'codenutzer', 'gesperrt', 'nutzung', 'zettel'].map(t => [t, n(t)])), admin: u.filter(x => x.admin).length, abo: u.filter(x => x.abo).length, mitEmail: u.filter(x => x.email).length,
      schriften: this.sql.exec('SELECT v FROM schriften').toArray().map(r => [Object.keys(JSON.parse(r.v)).filter(k => k !== '_z').length, r.v.length]) }), { expirationTtl: 604800 }).catch(() => { });
  }

  // ---- Konten: v = { salt, hash, rsalt, rhash } bzw. { via: 'google'|'apple', anzeige }, dazu created, abo: { seit, art }, probe (Gratis-Blatt
  //      verbraucht), admin (Betreiberin), sterne (1–5), alt (frühere Bewertung ohne Konto, gegen die sterne
  //      getauscht wurde), nutzer (hat schon einmal gespeichert: 1 = dabei mitgezählt, 2 = das Gerät war schon gezählt) ----
  konto(name) { const r = this.eins('SELECT v FROM konten WHERE name = ?', name); return r ? JSON.parse(r.v) : null; }
  speichern(name, u) { this.sql.exec('INSERT INTO konten VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET v = excluded.v', name, JSON.stringify(u)); }
  // Einzelne Angaben ändern. Nur so wird geändert: Zwei Anfragen gleichzeitig überschreiben sich dann nicht gegenseitig.
  aendern(name, neu) { const u = this.konto(name); if (!u) return null; Object.assign(u, neu); this.speichern(name, u); return u; }
  // Neues Konto. false = den Namen gibt es schon (kam die Antwort auf denselben Versuch nur nicht an, gilt er als geglückt)
  neu({ name, u, sitzung }) {
    if (this.konto(name)) return !!this.eins('SELECT 1 FROM sitzungen WHERE h = ? AND name = ?', sitzung.h, name);
    this.speichern(name, u); return this.anmelden({ name, sitzung });
  }
  // Google/Apple: Beim ersten Mal entsteht das Konto. Antwort: war es neu?
  mitAnbieter({ name, via, anzeige, sitzung }) {
    const da = this.konto(name), u = da || { via, created: Date.now() };
    if (!this.ruhig('login|' + name, 20, 60)) return null;
    if (anzeige && u.anzeige !== anzeige || !da) { u.anzeige = anzeige || u.anzeige || (via === 'google' ? 'Google-Konto' : 'Apple-Konto'); this.speichern(name, u); }
    this.anmelden({ name, sitzung }); return { neu: !da, anzeige: u.anzeige };
  }
  // Neues Passwort: Damit sind alle bisherigen Anmeldungen ungültig, auch die eines Fremden, der das alte kannte
  passwort({ name, neu, sitzung }) { if (!this.aendern(name, neu)) return false; return this.ueberall({ name, sitzung }); }

  // ---- Anmeldungen: h = Prüfwert des Schlüssels, bis = Ablauf, v = { statistik } (nur für statistik.html) oder { nachweis } ----
  anmelden({ name, sitzung: { h, bis, v = {} } }) {
    if (!this.konto(name)) return false;
    if (this.putz !== tagIn()) { this.putz = tagIn(); this.sql.exec('DELETE FROM sitzungen WHERE bis < ?', Date.now()); }
    this.sql.exec('INSERT OR REPLACE INTO sitzungen VALUES (?, ?, ?, ?)', h, name, bis, JSON.stringify(v));
    this.sql.exec('DELETE FROM sitzungen WHERE name = ? AND h NOT IN (SELECT h FROM sitzungen WHERE name = ? ORDER BY bis DESC LIMIT 40)', name, name); // höchstens 40 Geräte
    return true;
  }
  // Anmelden mit Passwort; false = zu oft hintereinander
  einloggen(o) { return this.ruhig('login|' + o.name, 20, 60) && this.anmelden(o); }
  ueberall({ name, sitzung }) { this.sql.exec('DELETE FROM sitzungen WHERE name = ?', name); return this.anmelden({ name, sitzung }); }
  abmelden(h) { this.sql.exec('DELETE FROM sitzungen WHERE h = ?', h); }
  // Wer gehört zu dieser Anmeldung, und was darf das Konto? (ohne die Prüfwerte der Passwörter)
  sitzung(h) {
    const s = this.eins('SELECT name, bis, v FROM sitzungen WHERE h = ?', h), r = s && s.bis > Date.now() && this.konto(s.name);
    if (!r) return null;
    const { salt, hash, rsalt, rhash, ...u } = r;
    return { name: s.name, u, ...JSON.parse(s.v), ...this.stand(s.name) };
  }
  // Konto löschen: nichts bleibt übrig (ein benutzter Code zählt weiter als benutzt). Antwort: was bei den Sternen abzuziehen ist
  weg(name) {
    const u = this.konto(name); if (!u) return null;
    for (const [t, k] of Object.entries(TABELLEN)) this.sql.exec(`DELETE FROM ${t} WHERE ${k} = ?`, name);
    return { sterne: u.sterne || 0, alt: u.alt || 0, nutzer: u.nutzer === 1 };
  }
  liste() { return this.sql.exec('SELECT name, v FROM konten LIMIT 5000').toArray().map(r => { const u = JSON.parse(r.v); return { id: r.name, name: String(u.anzeige || (u.via ? 'Google-Konto' : r.name)).slice(0, 40), art: u.via || 'passwort', seit: u.created || 0, abo: u.abo, probe: !!u.probe, admin: u.admin === true }; }); }

  // ---- Eigene Handschrift: { zeichen: Striche, …, _z: { zeichen: Zeit der letzten Änderung } } ----
  schrift(name) { return this.eins('SELECT v FROM schriften WHERE name = ?', name)?.v || 'null'; }
  // Je Zeichen gewinnt das neuere. So geht auch dann nichts verloren, wenn zwei Geräte gleichzeitig speichern.
  schriftSpeichern(name, text, max) {
    if (!this.konto(name)) return 'weg';
    if (!this.ruhig('schrift|' + name, 60, 10)) return 'oft';
    const neu = JSON.parse(text), alt = JSON.parse(this.schrift(name)) || {}, zeit = x => x._z && typeof x._z === 'object' ? x._z : {}, nz = zeit(neu), az = zeit(alt), aus = Object.create(null), z = Object.create(null);
    for (const c of new Set([alt, neu, az, nz].flatMap(Object.keys))) {
      if (c === '_z' || c.length > 8) continue;
      const a = +az[c] || 0, n = +nz[c] || 0, von = n > a || n === a && neu[c] ? neu : alt;
      if (Array.isArray(von[c])) aus[c] = von[c];
      z[c] = Math.max(a, n);
    }
    aus._z = z; const v = JSON.stringify(aus);
    if (v.length > max) return 'gross';
    this.sql.exec('INSERT INTO schriften VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET v = excluded.v', name, v); return 'ok';
  }
  // Bremse nur im Arbeitsspeicher: höchstens max auf einmal, danach alle sek Sekunden eines
  ruhig(k, max, sek) {
    this.takt ||= new Map(); if (this.takt.size > 20000) this.takt.clear();
    const t = Date.now(), b = this.takt.get(k) || { n: max, t }; b.n = Math.min(max, b.n + (t - b.t) / 1000 / sek); b.t = t; this.takt.set(k, b);
    if (b.n < 1) return false; b.n--; return true;
  }

  // ---- Sterne: Jedes Konto zählt einmal. Die Summen stehen in bewertung.js; hier steht, was ein Konto zuletzt gegeben hat ----
  bewerten({ name, sterne, gezaehlt }) {
    const u = this.konto(name); if (!u || !this.ruhig('sterne|' + name, 20, 60)) return null;
    const vorher = u.sterne || 0, neu = !u.nutzer; if (sterne) u.sterne = sterne; if (neu) u.nutzer = gezaehlt ? 2 : 1;
    if (neu || sterne && sterne !== vorher) this.speichern(name, u);
    return { vorher, neu };
  }

  // ---- Gratis-Codes und gesperrte Konten ----
  // Ein Code schaltet das Abo für immer frei. Wird er gesperrt, endet es sofort bei allen, die ihn benutzt haben. Nach dem Entsperren
  // können ihn wieder neue Personen einlösen, die früheren bekommen das Abo aber nur einzeln zurück (aboGeben).
  // „TEST“ steht für den Test-Code aus dem Worker-Secret ABO_CODE (beliebig viele Konten).
  stand(konto) {
    const gibt = (q, ...a) => !!this.eins(q, ...a);
    return { gesperrt: gibt('SELECT 1 FROM gesperrt WHERE konto = ?', konto), code: gibt('SELECT 1 FROM codenutzer n JOIN codes c ON c.code = n.code WHERE n.konto = ? AND n.aus = 0 AND c.gesperrt = 0', konto) };
  }
  einloesen({ konto, code, test }) {
    if (test) this.testCode();
    const c = this.eins('SELECT * FROM codes WHERE code = ?', test ? 'TEST' : code), u = this.konto(konto);
    if (!c || !u || !test && c.code === 'TEST') return { falsch: true, fehler: 'Der Code stimmt nicht.' };
    if (c.gesperrt) return { fehler: 'Dieser Code ist gesperrt.' };
    const da = this.eins('SELECT aus FROM codenutzer WHERE konto = ? AND code = ?', konto, c.code);
    if (da?.aus) return { fehler: 'Dieser Code gilt für dein Konto nicht mehr.' };
    if (!da && c.anzahl && c.benutzt >= c.anzahl) return { fehler: 'Dieser Code wurde schon benutzt.' };
    if (!da) { this.sql.exec('INSERT INTO codenutzer (konto, code, seit) VALUES (?, ?, ?)', konto, c.code, Date.now()); this.sql.exec('UPDATE codes SET benutzt = benutzt + 1 WHERE code = ?', c.code); }
    if (u.abo?.art !== 'stripe') this.aendern(konto, { abo: { seit: Date.now(), art: test ? 'code' : 'gratis' } });
    return { ok: true, neu: !da };
  }
  testCode() { this.sql.exec("INSERT INTO codes VALUES ('TEST', 'Test-Code', ?, 0, 0, 0) ON CONFLICT (code) DO NOTHING", Date.now()); }
  codeNeu({ code, fuer, anzahl }) {
    if (this.eins('SELECT COUNT(*) c FROM codes').c >= 500) return false;
    this.sql.exec('INSERT INTO codes VALUES (?, ?, ?, ?, 0, 0) ON CONFLICT (code) DO NOTHING', code, fuer, Date.now(), anzahl); return true;
  }
  codeSperren({ code, zu }) {
    if (code === 'TEST') this.testCode();
    this.sql.exec('UPDATE codes SET gesperrt = ? WHERE code = ?', zu ? Date.now() : 0, code);
    if (zu) this.sql.exec('UPDATE codenutzer SET aus = ? WHERE code = ? AND aus = 0', Date.now(), code);
  }
  // Einer Person das Abo wegnehmen (aus allen Codes, sonst bliebe es über einen zweiten Code bestehen) oder über diesen Code zurückgeben
  aboGeben({ konto, code, an }) {
    if (!an) { this.sql.exec('UPDATE codenutzer SET aus = ? WHERE konto = ? AND aus = 0', Date.now(), konto); this.plaetzeZu(konto); }
    else if (!this.eins('SELECT 1 FROM codes WHERE code = ? AND gesperrt = 0', code)) return false;
    else this.sql.exec('UPDATE codenutzer SET aus = 0 WHERE konto = ? AND code = ?', konto, code);
    return true;
  }
  // Die Person kennt den Code noch: Ohne freie Plätze kommt sie auch mit einem zweiten Konto nicht wieder hinein
  // (der Test-Code hat keine Plätze, den muss die Betreiberin sperren)
  plaetzeZu(konto) { this.sql.exec("UPDATE codes SET anzahl = benutzt WHERE code <> 'TEST' AND benutzt BETWEEN 1 AND anzahl AND code IN (SELECT code FROM codenutzer WHERE konto = ?)", konto); }
  codeWeg(code) { if (code === 'TEST') return; this.sql.exec('DELETE FROM codenutzer WHERE code = ?', code); this.sql.exec('DELETE FROM codes WHERE code = ?', code); }
  kontoSperren({ konto, zu }) { if (zu) { this.sql.exec('INSERT INTO gesperrt VALUES (?, ?) ON CONFLICT (konto) DO NOTHING', konto, Date.now()); this.plaetzeZu(konto); } else this.sql.exec('DELETE FROM gesperrt WHERE konto = ?', konto); }
  // Je Konto nur: wie viele Seiten die KI schon ausgefüllt hat und an welchem Tag zuletzt (gegen Missbrauch von Gratis-Codes)
  benutzt(konto) { if (this.konto(konto)) this.sql.exec('INSERT INTO nutzung VALUES (?, 1, ?) ON CONFLICT (konto) DO UPDATE SET seiten = seiten + 1, zuletzt = excluded.zuletzt', konto, tagIn()); }
  codesAlle() {
    const q = s => this.sql.exec(s).toArray();
    return { codes: q('SELECT * FROM codes ORDER BY seit DESC'), nutzer: q('SELECT * FROM codenutzer ORDER BY seit'), gesperrt: q('SELECT * FROM gesperrt'), nutzung: q('SELECT * FROM nutzung') };
  }

  // Text in Handschrift ohne Abo: 2-mal speichern, danach 24 Stunden Pause. id ist eine Zufallsnummer von der Seite,
  // dieselbe Nummer zählt nur einmal. Vom Text kommt hier nichts an.
  zettel({ konto, id }) {
    const N = 2, ZEIT = 864e5, jetzt = Date.now(), alt = this.eins('SELECT v FROM zettel WHERE konto = ?', konto);
    let z = alt ? JSON.parse(alt.v) : { l: [], bis: 0 };
    if (z.bis && z.bis <= jetzt) z = { l: [], bis: 0 };
    if (!z.bis) z.l = z.l.filter(x => x.t > jetzt - ZEIT);
    if (id && z.l.length < N && !z.l.some(x => x.id === id)) {
      z.l.push({ id, t: jetzt }); if (z.l.length >= N) z.bis = jetzt + ZEIT;
      this.sql.exec('INSERT INTO zettel VALUES (?, ?) ON CONFLICT (konto) DO UPDATE SET v = excluded.v', konto, JSON.stringify(z));
    }
    return { rest: N - z.l.length, bis: z.bis };
  }
}
// Kurze Aussetzer von Cloudflare: bis zu dreimal versuchen (nicht, wenn der Speicher überlastet ist)
export async function nochmal(f) { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i > 1 || e.overloaded) throw e; await new Promise(r => setTimeout(r, 150 + 350 * i)); } }
// Es gibt genau einen Speicher für alle Konten. „eu“: läuft und speichert nur in der EU (auf dem eigenen Rechner gibt es das nicht).
export const fest = env => new Proxy({}, { get: (_, k) => (...a) => nochmal(() => { const n = env.LOKAL ? env.KONTEN : env.KONTEN.jurisdiction('eu'); return n.get(n.idFromName('konten'))[k](...a); }) });
