import { konto } from './konto.js';
// Schriftly-KI: liest ein Arbeitsblatt (Bild einer Seite) und schlägt Antworten für die markierten Schreibstellen vor.
// Die Seite schickt das Bild mit eingezeichneten Nummern [1], [2] … an den Schreibstellen und eine Liste dieser Stellen.
// Antwort: { antworten: { "1": "…", "2": "…" } }. Nichts wird gespeichert, nur ein Zähler je IP und Tag.
const ORIGINS = ['https://hamzafbutt.github.io', 'http://localhost:8000', 'http://localhost:8765'];
const MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const PRO_IP = 40, GESAMT = 600; // Seiten pro Tag
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
    const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const path = new URL(req.url).pathname;
    // Konto der Testseite (Anmelden, eigene Handschrift speichern)
    if (path.startsWith('/konto/')) return konto(req, env, path.slice(6), json, (m, st = 400) => json({ fehler: m }, st));
    if (path !== '/ausfuellen' || req.method !== 'POST') return json({ fehler: 'Unbekannte Adresse.' }, 404);
    if (!ORIGINS.includes(origin)) return json({ fehler: 'Nicht erlaubt.' }, 403);
    // Tageszähler
    const tag = new Date().toISOString().slice(0, 10), ip = req.headers.get('CF-Connecting-IP') || '?';
    const kIp = `ip:${tag}:${ip}`, kAll = `all:${tag}`;
    const [nIp, nAll] = await Promise.all([env.ZAEHLER.get(kIp), env.ZAEHLER.get(kAll)]).then(a => a.map(v => +(v || 0)));
    if (nIp >= PRO_IP || nAll >= GESAMT) return json({ fehler: 'Die KI ist für heute ausgelastet. Bitte morgen wieder versuchen oder die Antworten selbst einfügen.' }, 429);
    let b;
    try { b = await req.json(); } catch { return json({ fehler: 'Ungültige Anfrage.' }, 400); }
    const bild = String(b.bild || ''), stellen = Array.isArray(b.stellen) ? b.stellen.slice(0, 40) : [];
    if (!bild.startsWith('data:image/jpeg;base64,') || bild.length > 2_500_000) return json({ fehler: 'Das Bild fehlt oder ist zu groß.' }, 400);
    if (!stellen.length) return json({ antworten: {} });
    await Promise.all([env.ZAEHLER.put(kIp, String(nIp + 1), { expirationTtl: 90000 }), env.ZAEHLER.put(kAll, String(nAll + 1), { expirationTtl: 90000 })]);
    const art = s => {
      const z = Math.max(1, +s.zeilen || 1), n = Math.max(5, +s.zeichen || 60);
      if (s.art === 'ankreuzen') return 'Ankreuzfeld: "X", wenn es angekreuzt werden muss, sonst ""';
      if (s.art === 'luecke') return `Lücke im Text: nur das fehlende Wort oder die Zahl, höchstens etwa ${n} Zeichen`;
      if (s.art === 'kasten') return `Kästchen oder Tabellenfeld: ${z} Zeile(n), höchstens etwa ${n} Zeichen`;
      return `Schreiblinie(n): ${z} Zeile(n), höchstens etwa ${n} Zeichen`;
    };
    const liste = stellen.map(s => `[${+s.nr}] ${art(s)}`).join('\n');
    const hinweis = String(b.hinweis || '').slice(0, 500);
    const text = String(b.text || '').slice(0, 6000);
    const prompt = `Du bist eine gute Schülerin und füllst dieses deutsche Arbeitsblatt aus.
Auf dem Bild sind die Stellen, an die geschrieben werden soll, mit roten Nummern wie [1], [2] markiert. Die Aufgabe zu einer Stelle steht meistens direkt darüber oder links daneben. Bei einer Lücke im Text gehört das fehlende Wort in den Satz, in dem die Lücke steht. Bei einer Tabelle ergeben Zeilen- und Spaltenüberschrift zusammen, was ins Feld gehört. Ein Ankreuzfeld gehört zu dem Text rechts daneben.
Schreibstellen:
${liste}
${text ? `\nGedruckter Text des Arbeitsblatts (zur Hilfe):\n${text}\n` : ''}${hinweis ? `\nWunsch der Schülerin (hat Vorrang, z. B. Sprache, Länge, Klassenstufe): ${hinweis}\n` : ''}
Regeln:
- Beantworte jede Aufgabe richtig, auf Deutsch (außer der Wunsch sagt etwas anderes), wie eine Schülerin schreiben würde: auf Linien in ganzen, einfachen Sätzen, in Lücken und Tabellenfeldern nur das passende Wort, die Zahl oder ein kurzer Stichpunkt.
- Rechne Matheaufgaben sorgfältig Schritt für Schritt im Kopf nach und schreib das Ergebnis (mit Einheit, wenn nötig).
- Bei Ankreuzaufgaben kreuze nur die richtigen Antworten an.
- Halte dich an die Länge der Stelle (Zeilen und Zeichen). Verteile lange Antworten nicht auf andere Nummern.
- Gehört eine Aufgabe zu mehreren Nummern (z. B. drei Linien untereinander mit je eigener Nummer), schreib die Antwort in die erste und setze die übrigen auf "".
- Für Name schreib "{NAME}", für Datum "{DATUM}", für Klasse "{KLASSE}". Wenn du nicht erkennst, was an eine Stelle gehört, schreib "".
- Schreib die Aufgabe selbst nicht ab und keine Nummern vor die Antwort.
Antworte NUR mit JSON in dieser Form: {"1": "Antwort", "2": "Antwort"}`;
    try {
      const r = await env.AI.run(MODEL, {
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: bild } }] }],
        max_tokens: 1500, temperature: 0.2,
      });
      let out = r.response;
      if (typeof out !== 'object') { const m = String(out || '').match(/\{[\s\S]*\}/); out = m ? JSON.parse(m[0]) : {}; }
      const antworten = {};
      for (const s of stellen) { const v = out[String(s.nr)] ?? out[s.nr]; if (typeof v === 'string') antworten[s.nr] = v.trim().slice(0, 1200); }
      return json({ antworten });
    } catch (e) {
      return json({ fehler: 'Die KI konnte das Blatt gerade nicht lesen. Bitte nochmal versuchen.' }, 502);
    }
  },
};
