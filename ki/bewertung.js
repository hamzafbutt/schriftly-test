// Sterne nach dem Speichern: die Summen, genau gezählt in einem Durable Object, auch wenn viele gleichzeitig bewerten.
// Bewerten geht seit dem 24.12.2026 nur mit Konto, und jedes Konto zählt einmal: Was es zuletzt gegeben hat, steht im Konto (konten.js).
// Hier liegen nur die Anzahl je Stern (1–5) und die Zahl der Nutzer (Konten, die schon einmal gespeichert haben, dazu die Geräte von früher).
import { DurableObject } from 'cloudflare:workers';
import { fest, nochmal } from './konten.js';
import { daten } from './anfrage.js';
export class Bewertungen extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS sterne (s INTEGER PRIMARY KEY, n INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS zahl (k TEXT PRIMARY KEY, n INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS frueher (s INTEGER PRIMARY KEY, n INTEGER NOT NULL); DROP TABLE IF EXISTS ip;`);
    // frueher = Bewertungen aus der Zeit ohne Konto (je Gerät). Bewertet so ein Gerät jetzt mit Konto, wird seine alte dagegen getauscht
    if (!this.zahl('umgestellt')) this.sql.exec("INSERT INTO frueher SELECT s, n FROM sterne; INSERT INTO zahl VALUES ('umgestellt', 1);");
  }
  zahl(k) { return this.sql.exec('SELECT n FROM zahl WHERE k = ?', k).toArray()[0]?.n || 0; }
  stand() {
    const je = [0, 0, 0, 0, 0];
    for (const r of this.sql.exec('SELECT s, n FROM sterne')) je[r.s - 1] = r.n;
    const n = je.reduce((a, b) => a + b, 0);
    return { n, nutzer: Math.max(n, this.zahl('nutzer')), schnitt: n ? Math.round(je.reduce((a, b, i) => a + b * (i + 1), 0) / n * 10) / 10 : 0, je };
  }
  // sterne: neue Bewertung, vorher: bisherige desselben Kontos (beides weiß der Dienst), alt: Bewertung dieses Geräts von früher, nutzer: +1 oder −1
  // zurueck: Das Konto wird gelöscht und hatte eine frühere Bewertung eingetauscht. Die zählt dann wieder, sonst könnte man fremde verschwinden lassen
  aendern({ sterne = 0, vorher = 0, alt = 0, zurueck = 0, nutzer = 0 }) {
    const gesamt = this.stand().nutzer; let getauscht = 0;
    if (sterne && !vorher && alt && this.sql.exec('UPDATE frueher SET n = n - 1 WHERE s = ? AND n > 0 RETURNING s', alt).toArray().length) vorher = getauscht = alt;
    if (vorher) this.sql.exec('UPDATE sterne SET n = n - 1 WHERE s = ? AND n > 0', vorher);
    if (sterne) this.sql.exec('INSERT INTO sterne VALUES (?, 1) ON CONFLICT (s) DO UPDATE SET n = n + 1', sterne);
    if (zurueck) for (const t of ['sterne', 'frueher']) this.sql.exec(`INSERT INTO ${t} VALUES (?, 1) ON CONFLICT (s) DO UPDATE SET n = n + 1`, zurueck);
    if (nutzer) this.sql.exec("INSERT INTO zahl VALUES ('nutzer', ?) ON CONFLICT (k) DO UPDATE SET n = excluded.n", Math.max(0, gesamt + nutzer));
    return { d: this.stand(), getauscht };
  }
}
export const sterneSummen = env => env.BEWERTUNGEN.get(env.BEWERTUNGEN.idFromName('seite'));
let merk = { t: 0 }; // die Zahlen stehen auf jeder Seite: höchstens alle 20 Sekunden neu holen
// POST { sterne: 1–5 } nach dem Speichern; ohne sterne zählt das Konto nur als Nutzer. alt: { sterne, gezaehlt } = was dieses Gerät schon früher ohne Konto gemeldet hat
export async function bewertung(req, env, json, wer) {
  if (req.method === 'GET') { if (Date.now() - merk.t > 20000) merk = { t: Date.now(), d: await nochmal(() => sterneSummen(env).stand()) }; return json(merk.d); }
  if (req.method !== 'POST') return json({ fehler: 'Unbekannte Adresse.' }, 404);
  if (!wer || wer.extra || wer.gesperrt) return json({ fehler: 'Bitte melde dich an.' }, 401);
  const b = await daten(req), ok = v => [1, 2, 3, 4, 5].includes(v), s = b.sterne, alt = b.alt || {};
  if (s !== undefined && !ok(s)) return json({ fehler: 'Bitte 1 bis 5 Sterne.' }, 400);
  const r = await fest(env).bewerten({ name: wer.name, sterne: s || 0, gezaehlt: alt.gezaehlt === true });
  if (!r) return json({ fehler: 'Das war sehr oft hintereinander. Bitte warte kurz.' }, 429);
  const { d, getauscht } = await sterneSummen(env).aendern({ sterne: s || 0, vorher: s ? r.vorher : 0, alt: ok(alt.sterne) ? alt.sterne : 0, nutzer: r.neu && alt.gezaehlt !== true ? 1 : 0 });
  if (getauscht) await fest(env).aendern(wer.name, { alt: getauscht });
  merk = { t: Date.now(), d };
  return json(d);
}
