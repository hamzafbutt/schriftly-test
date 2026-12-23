// Sterne nach dem Speichern: zählt genau (Durable Object mit kleiner Datenbank), auch wenn viele gleichzeitig bewerten.
// Gespeichert wird nur die Anzahl je Stern (1–5). Gegen Missbrauch dazu je Internetanschluss ein Tageszähler (Prüfwert der IP), am nächsten Tag gelöscht.
import { DurableObject } from 'cloudflare:workers';
const PRO_IP = 60; // Bewertungen pro Tag und Internetanschluss (Schul-WLAN: viele Leute, eine IP)
export class Bewertungen extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS sterne (s INTEGER PRIMARY KEY, n INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS ip (tag TEXT, h TEXT, n INTEGER NOT NULL, PRIMARY KEY (tag, h));');
  }
  stand() {
    const je = [0, 0, 0, 0, 0];
    for (const r of this.sql.exec('SELECT s, n FROM sterne')) je[r.s - 1] = r.n;
    const n = je.reduce((a, b) => a + b, 0);
    return { n, schnitt: n ? Math.round(je.reduce((a, b, i) => a + b * (i + 1), 0) / n * 10) / 10 : 0, je };
  }
  neu(s, tag, h) {
    this.sql.exec('DELETE FROM ip WHERE tag <> ?', tag);
    const [r] = this.sql.exec('INSERT INTO ip VALUES (?, ?, 1) ON CONFLICT (tag, h) DO UPDATE SET n = n + 1 RETURNING n', tag, h).toArray();
    if (r.n > PRO_IP) return null;
    this.sql.exec('INSERT INTO sterne VALUES (?, 1) ON CONFLICT (s) DO UPDATE SET n = n + 1', s);
    return this.stand();
  }
}
export async function bewertung(req, env, origin, json) {
  // Tests auf dem eigenen Rechner zählen in einem getrennten Speicher
  const o = env.BEWERTUNGEN.get(env.BEWERTUNGEN.idFromName(origin.startsWith('http://localhost') ? 'probe' : 'seite'));
  if (req.method === 'GET') return json(await o.stand());
  if (req.method !== 'POST') return json({ fehler: 'Unbekannte Adresse.' }, 404);
  const s = (await req.json().catch(() => ({})))?.sterne;
  if (![1, 2, 3, 4, 5].includes(s)) return json({ fehler: 'Bitte 1 bis 5 Sterne.' }, 400);
  const tag = new Date().toISOString().slice(0, 10);
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tag + (req.headers.get('CF-Connecting-IP') || '?'))))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  const d = await o.neu(s, tag, h);
  return d ? json(d) : json({ fehler: 'Heute wurden von diesem Internetanschluss schon sehr viele Bewertungen abgegeben.' }, 429);
}
