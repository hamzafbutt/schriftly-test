import { konto } from './konto.js';
// Schriftly-KI: liest ein Arbeitsblatt (Bild einer Seite) und schlägt Antworten für die markierten Schreibstellen vor.
// Die Seite schickt das Bild mit eingezeichneten Nummern [1], [2] … an den Schreibstellen und eine Liste dieser Stellen.
// Antwort: { antworten: { "1": "…", "2": "…" }, extra: [{ text, box: [y0, x0, y1, x1] }], ki }. Nichts wird gespeichert, nur ein Zähler je IP und Tag.
// Mit Secret GEMINI_KEY (Google AI Studio) liest Google Gemini das Blatt; ohne Schlüssel, bei Fehler oder voller
// Tagesmenge springt Workers AI (Llama) ein. Gemini darf zusätzlich übersehene Schreibstellen melden (extra, Kasten 0–1000).
const ORIGINS = ['https://hamzafbutt.github.io', 'http://localhost:8000', 'http://localhost:8765'];
const MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const PRO_IP = 40, GESAMT = 600; // Seiten pro Tag
const GEMINI = ['gemini-flash-latest', 'gemini-flash-lite-latest']; // der Reihe nach, bis eins klappt
let found = null; // passendes Modell aus der Liste von Google, falls die festen Namen fehlen
async function findModel(env) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': env.GEMINI_KEY } });
  const d = await r.json().catch(() => ({}));
  const ok = (d.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''))
    .filter(n => n.startsWith('gemini') && !/image|tts|live|audio|embed|exp|preview/.test(n));
  return ok.find(n => /flash/.test(n) && !/lite/.test(n)) || ok.find(n => /flash/.test(n)) || ok[0] || null;
}
async function geminiAsk(env, model, prompt, bild) {
  // wenig nachdenken = schnell; ältere Modelle kennen thinkingLevel nicht → dann thinkingBudget, dann ohne
  const ask = thinking => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: bild.slice(bild.indexOf(',') + 1) } }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 12000, ...(thinking ? { thinkingConfig: thinking } : {}) },
    }),
  });
  let r = await ask({ thinkingLevel: env.GEMINI_DENKEN || 'low' });
  if (r.status === 400) r = await ask({ thinkingBudget: 512 });
  if (r.status === 400) r = await ask(null);
  return r;
}
async function gemini(env, prompt, bild) {
  const list = env.GEMINI_MODEL ? [env.GEMINI_MODEL] : [...new Set([found, ...GEMINI].filter(Boolean))];
  let last = '', all404 = true; const codes = [];
  for (let i = 0; i <= list.length; i++) {
    let model = list[i];
    if (!model) { if (!all404 || env.GEMINI_MODEL) break; model = found = await findModel(env); if (!model || list.includes(model)) break; }
    const r = await geminiAsk(env, model, prompt, bild);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      last = 'Gemini ' + r.status + ' (' + model + '): ' + (d.error?.message || '').slice(0, 160); codes.push(r.status + ':' + model);
      if (r.status !== 404) all404 = false;
      if (r.status === 404 && model === found) found = null;
      if ([404, 429, 500, 503].includes(r.status)) continue; // anderes Modell versuchen
      throw Object.assign(new Error(last), { codes });
    }
    const t = (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    const m = t.match(/\{[\s\S]*\}/);
    if (!m) { last = 'Gemini (' + model + '): keine Antwort'; all404 = false; continue; }
    return { out: JSON.parse(m[0]), model, codes };
  }
  throw Object.assign(new Error(last || 'Gemini: kein Modell'), { codes });
}
// Zähl-Seite: wie oft Gemini ausgefüllt hat und wie oft die Ersatz-KI einspringen musste (je Tag, 8 Tage lang)
const LEER = { n: 0, gemini: 0, ersatz: 0, grenze: 0, ueberlastet: 0, gfehler: 0, fehler: 0, abgelehnt: 0, modelle: {}, abgewiesen: {} };
async function statistik(env) {
  const tage = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  const rows = await Promise.all(tage.map(async t => ({ t, ...LEER, ...JSON.parse(await env.ZAEHLER.get('st:' + t) || '{}') })));
  const de = t => new Date(t + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'Europe/Berlin' }).replace(',', '');
  const h = rows[0], ampel = !h.gemini && !h.ersatz ? ['grau', 'Heute wurde noch nichts ausgefüllt.'] : h.grenze ? ['rot', 'Die Gemini-Tagesgrenze war heute erreicht – danach hat die Ersatz-KI ausgefüllt. Morgen geht es wieder normal (neuer Tag bei Google: gegen 9 Uhr deutscher Zeit).'] : h.ersatz ? ['gelb', 'Gemini war heute ab und zu überlastet; dann hat die Ersatz-KI ausgefüllt. Das ist normal.'] : ['gruen', 'Alles gut: Heute hat immer Gemini ausgefüllt.'];
  const td = v => `<td>${v || '–'}</td>`;
  const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Schriftly-KI – Zähler</title>
<style>body{font:16px/1.45 -apple-system,system-ui,sans-serif;margin:0;padding:24px;background:#f5f5f7;color:#1d1d1f}main{max-width:760px;margin:auto}h1{font-size:26px;margin:0 0 4px}p{margin:6px 0}
.box{background:#fff;border-radius:16px;padding:16px 18px;margin:16px 0;box-shadow:0 1px 3px #0001}.am{display:flex;gap:12px;align-items:flex-start}.dot{flex:none;width:16px;height:16px;border-radius:50%;margin-top:4px}
.gruen{background:#34c759}.gelb{background:#ffcc00}.rot{background:#ff3b30}.grau{background:#aeaeb2}.big{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}.big div{background:#f5f5f7;border-radius:12px;padding:10px;text-align:center}.big b{display:block;font-size:28px}
.tw{overflow-x:auto;margin:0 -6px}table{width:100%;border-collapse:collapse;font-size:15px}th,td{white-space:nowrap;padding:8px 6px;text-align:right;border-bottom:1px solid #e5e5ea}th:first-child,td:first-child{text-align:left}th{font-size:13px;color:#6e6e73;font-weight:600}.s{font-size:13px;color:#6e6e73}
@media(max-width:480px){body{padding:14px}.box{padding:14px 12px}th,td{padding:7px 3px;font-size:14px}th{font-size:12px}}@media(prefers-color-scheme:dark){body{background:#000;color:#f5f5f7}.box{background:#1c1c1e}.big div{background:#2c2c2e}th,td{border-color:#38383a}}</style></head><body><main>
<h1>Schriftly-KI – Zähler</h1><p class="s">Testseite · Stand ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} · Seite neu laden zum Aktualisieren</p>
<div class="box"><div class="am"><span class="dot ${ampel[0]}"></span><p><b>Heute:</b> ${ampel[1]}</p></div>
<div class="big"><div><b>${h.gemini}</b>von Gemini ausgefüllt</div><div><b>${h.ersatz}</b>von der Ersatz-KI</div><div><b>${h.grenze}</b>× Gemini-Grenze erreicht</div></div></div>
<div class="box"><div class="tw"><table><tr><th>Tag</th><th>Seiten</th><th>Gemini</th><th>Ersatz</th><th>Grenze</th><th>Voll</th><th>Fehler</th></tr>
${rows.map(r => `<tr><td>${de(r.t)}</td>${td(r.n)}${td(r.gemini)}${td(r.ersatz)}${td(r.grenze)}${td(r.ueberlastet)}${td(r.gfehler + r.fehler)}</tr>`).join('')}</table></div></div>
<div class="box s"><p><b>Seiten</b> = so oft wurde „Mit KI ausfüllen“ oder ✨ benutzt (je Seite einmal). <b>Gemini</b> = Gemini hat geantwortet. <b>Ersatz</b> = Gemini ging nicht, die einfache KI hat ausgefüllt. <b>Grenze</b> = Google meldete „zu viele Anfragen“ (Minuten- oder Tagesgrenze der Gratis-Stufe). <b>Voll</b> = Gemini war bei Google gerade überlastet. ${h.abgelehnt ? `Heute ${h.abgelehnt}× abgelehnt, weil Schriftlys eigene Tagesgrenze erreicht war.` : ''}</p>
<p>Gemini-Modelle heute: ${Object.entries(h.modelle).map(([m, n]) => `${m} (${n})`).join(', ') || '–'}.</p>
<p>Von Google abgewiesen heute (Schriftly hat dann das nächste Modell versucht): ${Object.entries(h.abgewiesen).map(([k, n]) => { const [c, m] = k.split(':'); return `${m} ${c === '429' ? 'Grenze erreicht' : c === '503' ? 'überlastet' : 'Fehler ' + c} (${n}×)`; }).join(', ') || '–'}.</p><p> Gezählt wird ungefähr (bei gleichzeitigen Anfragen kann einmal eine fehlen). Es werden keine Blätter oder Texte gespeichert.</p></div>
</main></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
    const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const path = new URL(req.url).pathname;
    // Konto der Testseite (Anmelden, eigene Handschrift speichern)
    if (path.startsWith('/konto/')) return konto(req, env, path.slice(6), json, (m, st = 400) => json({ fehler: m }, st));
    if (path === '/statistik' && req.method === 'GET') return statistik(env);
    if (path !== '/ausfuellen' || req.method !== 'POST') return json({ fehler: 'Unbekannte Adresse.' }, 404);
    if (!ORIGINS.includes(origin)) return json({ fehler: 'Nicht erlaubt.' }, 403);
    // Tageszähler
    const tag = new Date().toISOString().slice(0, 10), ip = req.headers.get('CF-Connecting-IP') || '?';
    const kIp = `ip:${tag}:${ip}`, kSt = `st:${tag}`;
    const [vIp, vSt] = await Promise.all([env.ZAEHLER.get(kIp), env.ZAEHLER.get(kSt)]);
    const nIp = +(vIp || 0), st = { ...LEER, ...JSON.parse(vSt || '{}') };
    st.modelle = { ...st.modelle }; st.abgewiesen = { ...st.abgewiesen };
    const abgew = c => { for (const x of (c || []).filter(x => !x.startsWith('404'))) st.abgewiesen[x] = (st.abgewiesen[x] || 0) + 1; };
    const zaehl = (...k) => { for (const x of k) st[x]++; ctx.waitUntil(env.ZAEHLER.put(kSt, JSON.stringify(st), { expirationTtl: 9 * 86400 })); };
    if (nIp >= PRO_IP || st.n >= GESAMT) { zaehl('abgelehnt'); return json({ fehler: 'Die KI ist für heute ausgelastet. Bitte morgen wieder versuchen oder die Antworten selbst einfügen.' }, 429); }
    let b;
    try { b = await req.json(); } catch { return json({ fehler: 'Ungültige Anfrage.' }, 400); }
    const bild = String(b.bild || ''), stellen = Array.isArray(b.stellen) ? b.stellen.slice(0, 40) : [];
    if (!bild.startsWith('data:image/jpeg;base64,') || bild.length > 2_500_000) return json({ fehler: 'Das Bild fehlt oder ist zu groß.' }, 400);
    if (!stellen.length && !(b.extra === true && env.GEMINI_KEY)) return json({ antworten: {} });
    ctx.waitUntil(env.ZAEHLER.put(kIp, String(nIp + 1), { expirationTtl: 90000 }));
    const art = s => {
      const z = Math.max(1, +s.zeilen || 1), n = Math.max(5, +s.zeichen || 60);
      if (s.art === 'ankreuzen') return 'Ankreuzfeld: "X", wenn es angekreuzt werden muss, sonst ""';
      if (s.art === 'luecke') return `Lücke im Text: nur das fehlende Wort oder die Zahl, höchstens etwa ${n} Zeichen`;
      if (s.art === 'kasten') return `Kästchen oder Tabellenfeld: ${z} Zeile(n), höchstens etwa ${n} Zeichen`;
      return `Schreiblinie(n): ${z} Zeile(n), höchstens etwa ${n} Zeichen`;
    };
    const liste = stellen.map(s => `[${+s.nr}] ${art(s)}`).join('\n');
    const hinweis = String(b.hinweis || '').slice(0, 800), extra = b.extra === true;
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
- Für Name schreib "{NAME}", für Datum "{DATUM}". Für Klasse die Klasse aus dem Wunsch, sonst "{KLASSE}". Wenn du nicht erkennst, was an eine Stelle gehört, schreib "".
- Persönliche Fragen (über die Schülerin, ihre Meinung, ihre Freizeit) beantworte natürlich und passend; nutze dafür, was im Wunsch steht.
- Schreib die Aufgabe selbst nicht ab und keine Nummern vor die Antwort.
Antworte NUR mit JSON in dieser Form: {"1": "Antwort", "2": "Antwort"}`;
    const promptG = prompt.replace(/Antworte NUR mit JSON[^\n]*$/, '') + (extra ? `Schau außerdem genau, ob es Stellen gibt, an die etwas geschrieben werden muss, die aber KEINE rote Nummer haben (z. B. „Name:“, „Klasse:“, „Datum:“ auf einer gemeinsamen Linie, eine Linie oder ein freier Platz direkt unter einer Frage). Gib für jede solche Stelle den Text und den Bereich zum Schreiben an: box = [ymin, xmin, ymax, xmax], Werte von 0 bis 1000 bezogen auf das ganze Bild; ymax liegt auf der Schreiblinie bzw. am unteren Rand des freien Platzes, xmin dort, wo die Schrift anfängt (rechts neben einer Beschriftung wie „Name:“). Melde keine Stelle, die schon eine rote Nummer hat.
Antworte NUR mit JSON in dieser Form: {"antworten": {"1": "Antwort", "2": "Antwort"}, "extra": [{"text": "Antwort", "box": [ymin, xmin, ymax, xmax]}]}` : `Antworte NUR mit JSON in dieser Form: {"antworten": {"1": "Antwort", "2": "Antwort"}}`);
    const pick = out => {
      const a = out && typeof out.antworten === 'object' ? out.antworten : out || {}, antworten = {};
      for (const s of stellen) { const v = a[String(s.nr)] ?? a[s.nr]; if (typeof v === 'string') antworten[s.nr] = v.trim().slice(0, 1200); }
      return antworten;
    };
    let geminiFehler = '';
    if (env.GEMINI_KEY) {
      try {
        const { out, model, codes } = await gemini(env, promptG, bild);
        abgew(codes);
        const ex = (Array.isArray(out.extra) ? out.extra : []).slice(0, 30)
          .filter(e => typeof e?.text === 'string' && e.text.trim() && Array.isArray(e.box) && e.box.length === 4 && e.box.every(v => Number.isFinite(+v)))
          .map(e => ({ text: e.text.trim().slice(0, 1200), box: e.box.map(v => Math.max(0, Math.min(1000, Math.round(+v)))) }));
        st.modelle[model] = (st.modelle[model] || 0) + 1; zaehl('n', 'gemini');
        return json({ antworten: pick(out), extra: extra ? ex : [], ki: 'gemini', modell: model });
      } catch (e) {
        console.log('gemini', e.message); geminiFehler = ((e.codes || []).join(',') + ' · ' + String(e.message)).slice(0, 220);
        const c = e.codes || []; abgew(c);
        st[c.some(x => x.startsWith('429')) ? 'grenze' : c.some(x => x >= '500') ? 'ueberlastet' : 'gfehler']++;
      }
    }
    try {
      const r = await env.AI.run(MODEL, {
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: bild } }] }],
        max_tokens: 1500, temperature: 0.2,
      });
      let out = r.response;
      if (typeof out !== 'object') { const m = String(out || '').match(/\{[\s\S]*\}/); out = m ? JSON.parse(m[0]) : {}; }
      const antworten = {};
      for (const s of stellen) { const v = out[String(s.nr)] ?? out[s.nr]; if (typeof v === 'string') antworten[s.nr] = v.trim().slice(0, 1200); }
      zaehl('n', 'ersatz');
      return json({ antworten, ki: 'llama', gemini: env.GEMINI_KEY ? 'fehler' : 'kein-schluessel', geminiFehler });
    } catch (e) {
      zaehl('n', 'fehler');
      return json({ fehler: 'Die KI konnte das Blatt gerade nicht lesen. Bitte nochmal versuchen.' }, 502);
    }
  },
};
