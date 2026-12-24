import { bewertung, Bewertungen } from './bewertung.js';
import { konto, nutzer, probeWeg, GESPERRT } from './konto.js';
import { Statistik, stat, fest, meldung, admin, AUSLASTUNG } from './statistik.js';
import { blatt } from './blatt.js';
export { Bewertungen, Statistik };
// Schriftly-KI: Dienst der Testseite (Cloudflare Worker).
//   /ausfuellen  liest ein Arbeitsblatt (Bild einer Seite mit Nummern [1], [2] … an den Schreibstellen) und schlägt Antworten vor (blatt.js)
//   /konto/…     Anmelden, eigene Handschrift, Abo (konto.js)      /bewertung  Sterne nach dem Speichern (bewertung.js)
//   /meldung     Besuche und gespeicherte Dateien zählen            /admin/…    Zahlen für die Betreiberin (statistik.js)
// Antwort von /ausfuellen: { antworten: { "1": "…" }, extra: [{ text, box: [y0, x0, y1, x1] }], pruefen: [nr], selbst, ki }.
// Mit strom: true kommen zwei JSON-Zeilen: zuerst die Antworten (vorlaeufig: true), nach der Prüfung das Ergebnis.
// Bilder und Antworten werden nicht gespeichert, nur gezählt.
const SEITE = 'https://hamzafbutt.github.io', ORIGINS = [SEITE, 'http://localhost:8000', 'http://localhost:8765'];
export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '', path = new URL(req.url).pathname;
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : SEITE, 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
    const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    const nein = (m, st = 400) => json({ fehler: m }, st);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const st = stat(env, origin), spaeter = p => ctx.waitUntil(Promise.resolve(p).catch(e => console.log('zaehlen', e.message)));
    if (path.startsWith('/konto/')) return konto(req, env, path.slice(6), json, nein, o => spaeter(st.zaehl(o)), st);
    if (path === '/statistik') return Response.redirect(SEITE + '/schriftly-test/statistik.html', 302); // (frühere Zähl-Seite)
    if (path === '/bewertung' && req.method === 'GET') return bewertung(req, env, origin, json);
    if (!ORIGINS.includes(origin)) return nein('Nicht erlaubt.', 403);
    if (path === '/bewertung') return bewertung(req, env, origin, json);
    if (path === '/meldung' && req.method === 'POST') { await meldung(req, env, origin).catch(e => console.log('meldung', e.message)); return new Response(null, { status: 204, headers: cors }); }
    if (path.startsWith('/admin/')) { const wer = await nutzer(req, env); return wer?.admin && wer.statistik && wer.statistik >= ((await st.zugang())?.seit || Infinity) ? admin(req, env, path.slice(6), origin, json) : nein(wer && !wer.admin ? 'Diese Seite ist nur für die Betreiberin.' : 'Bitte melde dich an.', wer && !wer.admin ? 403 : 401); } // nur mit der eigenen Anmeldung der Statistik-Seite
    if (path !== '/ausfuellen' || req.method !== 'POST') return nein('Unbekannte Adresse.', 404);

    const wer = await nutzer(req, env);
    if (!wer) return nein('Bitte melde dich an.', 401);
    if (wer.gesperrt) return nein(GESPERRT, 403);
    let b;
    try { b = await req.json(); } catch { return nein('Ungültige Anfrage.'); }
    if (typeof b.bild !== 'string' || !b.bild.startsWith('data:image/jpeg;base64,') || b.bild.length > 2_500_000) return nein('Das Bild fehlt oder ist zu groß.');
    if (!Array.isArray(b.stellen)) b.stellen = [];
    const was = b.extra === true ? 'seiten' : 'neu';
    if (!b.stellen.length && was === 'neu') return json({ antworten: {} });
    const f = { konto: wer.name, ip: req.headers.get('CF-Connecting-IP') || '?', was, abo: wer.abo };
    const d = await st.darf({ ...f, probe: wer.probe, test: origin !== SEITE }); // Tests auf dem eigenen Rechner: getrennt gezählt und eng begrenzt
    if (d.fehler) return nein(d.fehler, d.status);
    // Ist die Gratis-Menge des Tages fast leer, füllt nur noch die sehr sparsame KI aus
    const opt = { sparsam: d.neuronen >= (+env.QWEN_BIS || 8500) };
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
  },
};
