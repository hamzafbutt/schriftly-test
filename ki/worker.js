import { bewertung, Bewertungen } from './bewertung.js';
import { konto, nutzer, probeWeg, GESPERRT } from './konto.js';
import { Konten, fest } from './konten.js';
import { Statistik, stat, meldung, admin, AUSLASTUNG } from './statistik.js';
import { daten, anschluss } from './anfrage.js';
import { blatt, MAX_STELLEN } from './blatt.js';
export { Bewertungen, Statistik, Konten };
// Schriftly-KI: Dienst der Testseite (Cloudflare Worker).
//   /ausfuellen  liest ein Arbeitsblatt (Bild einer Seite mit Nummern [1], [2] … an den Schreibstellen) und schlägt Antworten vor (blatt.js)
//   /konto/…     Anmelden, eigene Handschrift, Abo (konto.js)      /bewertung  Sterne nach dem Speichern (bewertung.js)
//   /meldung     Besuche und gespeicherte Dateien zählen            /admin/…    Zahlen für die Betreiberin (statistik.js)
// Antwort von /ausfuellen: { antworten: { "1": "…" }, extra: [{ text, box: [y0, x0, y1, x1] }], pruefen: [nr], selbst, ki }.
// Mit strom: true kommen zwei JSON-Zeilen: zuerst die Antworten (vorlaeufig: true), nach der Prüfung das Ergebnis.
// Bilder und Antworten werden nicht gespeichert, nur gezählt.
const SEITE = 'https://hamzafbutt.github.io';
export default {
  async fetch(req, env, ctx) {
    // Nur die eigene Seite darf den Dienst benutzen; der eigene Rechner nur, wenn der Dienst dort läuft (LOKAL)
    const origin = req.headers.get('Origin') || '', path = new URL(req.url).pathname, erlaubt = origin === SEITE || !!env.LOKAL && /^http:\/\/localhost:(8000|8765)$/.test(origin);
    const cors = { 'Access-Control-Allow-Origin': erlaubt ? origin : SEITE, 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
    const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    const nein = (m, st = 400) => json({ fehler: m }, st);
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (path === '/statistik') return Response.redirect(SEITE + '/schriftly-test/statistik.html', 302); // (frühere Zähl-Seite)
      if (path === '/bewertung' && req.method === 'GET') return await bewertung(req, env, json);
      if (!erlaubt) return nein('Nicht erlaubt.', 403);
      const st = stat(env), spaeter = p => ctx.waitUntil(Promise.resolve(p).catch(e => console.log('zaehlen', e.message)));
      if (path.startsWith('/konto/')) return await konto(req, env, path.slice(6), json, nein, o => spaeter(st.zaehl(o)), st);
      if (path === '/meldung' && req.method === 'POST') { await meldung(req, env).catch(e => console.log('meldung', e.message)); return new Response(null, { status: 204, headers: cors }); }
      const wer = await nutzer(req, env);
      if (path === '/bewertung') return await bewertung(req, env, json, wer);
      // nur mit der eigenen Anmeldung der Statistik-Seite
      if (path.startsWith('/admin/')) return wer?.admin && wer.statistik && wer.statistik >= ((await st.zugang())?.seit || Infinity) ? await admin(req, env, path.slice(6), json) : nein(wer && !wer.admin ? 'Diese Seite ist nur für die Betreiberin.' : 'Bitte melde dich an.', wer && !wer.admin ? 403 : 401);
      if (path !== '/ausfuellen' || req.method !== 'POST') return nein('Unbekannte Adresse.', 404);
      return await ausfuellen(req, env, ctx, { wer, st, spaeter, cors, json, nein });
    } catch (e) {
      if (e.status) return nein(e.message, e.status);
      console.log('dienst', path, e.message); return nein('Das hat gerade nicht geklappt. Bitte versuch es noch einmal.', 500);
    }
  },
};
async function ausfuellen(req, env, ctx, { wer, st, spaeter, cors, json, nein }) {
  if (!wer || wer.extra) return nein('Bitte melde dich an.', 401);
  if (wer.gesperrt) return nein(GESPERRT, 403);
  const b = await daten(req, 2_800_000);
  if (typeof b.bild !== 'string' || b.bild.length > 2_500_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.bild)) return nein('Das Bild fehlt oder ist zu groß.');
  const was = b.extra === true ? 'seiten' : 'neu';
  b.stellen = (Array.isArray(b.stellen) ? b.stellen : []).filter(s => s && typeof s === 'object').slice(0, was === 'neu' ? 1 : MAX_STELLEN);
  if (was === 'neu') { b.text = b.kontext = ''; if (!b.stellen.length) return json({ antworten: {} }); } // ✨ schreibt genau eine Antwort neu
  const f = { konto: wer.name, ip: anschluss(req), was, abo: wer.abo };
  const d = await st.darf({ ...f, probe: wer.probe });
  if (d.fehler) return nein(d.fehler, d.status);
  // Ist die Gratis-Menge des Tages fast leer, füllt nur noch die sehr sparsame KI aus
  const opt = { sparsam: d.sparsam || d.neuronen >= (+env.QWEN_BIS || 8500) }; f.vor = d.vor;
  const los = async () => {
    try {
      const r = await blatt(env, b, opt), n = Object.values(r.antworten).filter(Boolean).length + r.extra.length;
      spaeter(st.fertig({ ...f, ok: true, ki: r.ki, neuronen: r.neuronen, stellen: n, gelb: r.pruefen.length }));
      // Gratis-Blatt nur verbrauchen, wenn wirklich etwas ausgefüllt wurde
      const weg = !wer.abo && was === 'seiten' && n > 0;
      if (was === 'seiten' && n > 0) spaeter(fest(env).benutzt(wer.name));
      if (weg) { await probeWeg(env, wer.name).catch(() => { }); spaeter(st.zaehl({ probe: 1 })); }
      return { antworten: r.antworten, extra: r.extra, pruefen: r.pruefen, selbst: r.selbst, ki: r.ki, ...(weg ? { probe: true } : {}) };
    } catch (e) {
      const grund = String(e.message).slice(0, 200), leer = /3036|4006|daily free allocation|account limited/i.test(grund); console.log('KI', grund);
      spaeter(st.fertig({ ...f, ok: false, neuronen: e.neuronen || 0, leer }));
      return leer ? { fehler: AUSLASTUNG(), status: 429 } : { fehler: 'Die KI konnte das Blatt gerade nicht lesen. Bitte nochmal versuchen.', status: 502 };
    }
  };
  if (b.strom !== true) { const r = await los(); return json(r, r.status || 200); }
  const { readable, writable } = new TransformStream(), w = writable.getWriter(), zeile = o => w.write(new TextEncoder().encode(JSON.stringify(o) + '\n')).catch(() => { });
  opt.zwischen = r => zeile({ antworten: r.antworten, extra: r.extra, selbst: r.selbst, ki: r.ki, vorlaeufig: true });
  ctx.waitUntil(los().then(zeile).finally(() => w.close().catch(() => { })));
  return new Response(readable, { headers: { ...cors, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
}
