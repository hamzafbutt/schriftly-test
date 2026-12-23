import { bewertung, Bewertungen } from './bewertung.js';
export { Bewertungen };
import { konto, nutzer, probeWeg } from './konto.js';
// Schriftly-KI: liest ein Arbeitsblatt (Bild einer Seite) und schlägt Antworten für die markierten Schreibstellen vor.
// Die Seite schickt das Bild mit eingezeichneten Nummern [1], [2] … an den Schreibstellen und eine Liste dieser Stellen.
// Antwort: { antworten: { "1": "…", "2": "…" }, extra: [{ text, box: [y0, x0, y1, x1] }], ki }. Nichts wird gespeichert, nur ein Zähler je Konto und Tag.
// Die KI läuft bei Cloudflare (Workers AI, kein Schlüssel nötig): Qwen füllt aus; ist die Tagesmenge fast leer oder
// Qwen gestört, übernimmt das viel sparsamere Gemma. Die KI darf übersehene Schreibstellen melden (extra, Kasten 0–1000).
const ORIGINS = ['https://hamzafbutt.github.io', 'http://localhost:8000', 'http://localhost:8765'];
const QWEN = '@cf/qwen/qwen3.8-27b', GEMMA = '@cf/google/gemma-4-26b-a4b-it';
const PRO_KONTO = 30, NEU_PRO_KONTO = 60, GESAMT = 600, PROBE_NEU = 5, PROBE_IP = 30; // pro Tag: Seiten je Konto mit Abo, „Antwort neu schreiben“ je Konto, alles zusammen;
// ohne Abo: 1 Gratis-Seite je Konto (für immer), dazu 5× neu schreiben; höchstens 30 Gratis-Seiten je Internetanschluss und Tag
const GRATIS = 10000; // „Neuronen“ (Recheneinheiten) pro Tag, die Cloudflare gratis gibt; Qwen braucht rund 160 je Seite, Gemma 15
async function frage(env, model, prompt, bild) {
  const r = await Promise.race([
    env.AI.run(model, {
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: bild } }] }],
      max_tokens: 3500, temperature: 0.2, chat_template_kwargs: { enable_thinking: false }, // ohne langes Nachdenken: 5 statt 60 Sekunden
    }),
    new Promise((_, no) => setTimeout(() => no(new Error('Zeit abgelaufen')), 45000)),
  ]);
  const c = r?.choices?.[0]?.message?.content ?? r?.response, m = typeof c === 'string' ? c.match(/\{[\s\S]*\}/) : null;
  const out = c && typeof c === 'object' ? c : m ? JSON.parse(m[0]) : null;
  if (!out) throw new Error('keine Antwort');
  return { out, neuronen: Number(r.usage?.neurons) || 0 };
}
// Zähl-Seite: wie viele Seiten ausgefüllt wurden und wie viel von der Gratis-Menge weg ist (je Tag, 8 Tage lang)
const LEER = { n: 0, qwen: 0, gemma: 0, neuronen: 0, leer: 0, fehler: 0, abgelehnt: 0, gemini: 0, ersatz: 0 }; // gemini/ersatz: ältere Tage
async function statistik(env) {
  const tage = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  const rows = await Promise.all(tage.map(async t => ({ t, ...LEER, ...JSON.parse(await env.ZAEHLER.get('st:' + t) || '{}') })));
  const de = t => new Date(t + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'Europe/Berlin' }).replace(',', '');
  const h = rows[0], spar = +env.QWEN_BIS || 8500, pz = Math.min(100, Math.round(h.neuronen / GRATIS * 100));
  const ampel = h.leer ? ['rot', 'Die Gratis-Menge von Cloudflare ist für heute aufgebraucht. Um Mitternacht (Weltzeit) geht es weiter.'] : !h.n ? ['grau', 'Heute wurde noch nichts ausgefüllt.'] : h.neuronen >= spar ? ['gelb', 'Die Gratis-Menge ist fast leer – jetzt füllt die sparsame KI (Gemma) aus.'] : ['gruen', 'Alles gut: Es ist noch genug Gratis-Menge da.'];
  const td = v => `<td>${v || '–'}</td>`;
  const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Schriftly-KI – Zähler</title>
<style>body{font:16px/1.45 -apple-system,system-ui,sans-serif;margin:0;padding:24px;background:#f5f5f7;color:#1d1d1f}main{max-width:760px;margin:auto}h1{font-size:26px;margin:0 0 4px}p{margin:6px 0}
.box{background:#fff;border-radius:16px;padding:16px 18px;margin:16px 0;box-shadow:0 1px 3px #0001}.am{display:flex;gap:12px;align-items:flex-start}.dot{flex:none;width:16px;height:16px;border-radius:50%;margin-top:4px}
.gruen{background:#34c759}.gelb{background:#ffcc00}.rot{background:#ff3b30}.grau{background:#aeaeb2}.big{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}.big div{background:#f5f5f7;border-radius:12px;padding:10px;text-align:center}.big b{display:block;font-size:28px}
.tw{overflow-x:auto;margin:0 -6px}table{width:100%;border-collapse:collapse;font-size:15px}th,td{white-space:nowrap;padding:8px 6px;text-align:right;border-bottom:1px solid #e5e5ea}th:first-child,td:first-child{text-align:left}th{font-size:13px;color:#6e6e73;font-weight:600}.s{font-size:13px;color:#6e6e73}
@media(max-width:480px){body{padding:14px}.box{padding:14px 12px}th,td{padding:7px 3px;font-size:14px}th{font-size:12px}}@media(prefers-color-scheme:dark){body{background:#000;color:#f5f5f7}.box{background:#1c1c1e}.big div{background:#2c2c2e}th,td{border-color:#38383a}}</style></head><body><main>
<h1>Schriftly-KI – Zähler</h1><p class="s">Testseite · Stand ${new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })} · Seite neu laden zum Aktualisieren</p>
<div class="box"><div class="am"><span class="dot ${ampel[0]}"></span><p><b>Heute:</b> ${ampel[1]}</p></div>
<div class="big"><div><b>${h.n}</b>Seiten ausgefüllt</div><div><b>${pz} %</b>der Gratis-Menge weg</div><div><b>≈ ${Math.max(0, Math.floor((spar - h.neuronen) / 160))}</b>Seiten mit Qwen übrig</div></div></div>
<div class="box"><div class="tw"><table><tr><th>Tag</th><th>Seiten</th><th>Qwen</th><th>Gemma</th><th>Menge</th><th>Fehler</th></tr>
${rows.map(r => `<tr><td>${de(r.t)}</td>${td(r.n)}${td(r.qwen)}${td(r.gemma)}<td>${r.neuronen ? Math.round(r.neuronen / GRATIS * 100) + ' %' : '–'}</td>${td(r.fehler)}</tr>`).join('')}</table></div></div>
<div class="box s"><p><b>Seiten</b> = so oft wurde „Mit KI ausfüllen“ oder ✨ benutzt (je Seite einmal; bis zum 23.12.2026 mit Gemini). <b>Qwen</b> = die gute KI. <b>Gemma</b> = die sparsame KI, sie springt ein, wenn die Gratis-Menge fast leer oder Qwen gestört ist. <b>Menge</b> = verbrauchter Anteil der Gratis-Menge eines Tages. ${h.abgelehnt ? `Heute ${h.abgelehnt}× abgelehnt, weil Schriftlys eigene Tagesgrenze erreicht war.` : ''}</p>
<p>Gezählt wird ungefähr (bei gleichzeitigen Anfragen kann einmal eine fehlen). Es werden keine Blätter oder Texte gespeichert.</p></div>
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
    if (path === '/bewertung') { if (req.method === 'POST' && !ORIGINS.includes(origin)) return json({ fehler: 'Nicht erlaubt.' }, 403); return bewertung(req, env, origin, json); }
    if (path === '/statistik' && req.method === 'GET') return statistik(env);
    if (path !== '/ausfuellen' || req.method !== 'POST') return json({ fehler: 'Unbekannte Adresse.' }, 404);
    if (!ORIGINS.includes(origin)) return json({ fehler: 'Nicht erlaubt.' }, 403);
    // Tageszähler
    const wer = await nutzer(req, env);
    if (!wer) return json({ fehler: 'Bitte melde dich an.' }, 401);
    const tag = new Date().toISOString().slice(0, 10);
    const kK = `a:${tag}:${wer.name}`, kSt = `st:${tag}`;
    const [vK, vSt] = await Promise.all([env.ZAEHLER.get(kK), env.ZAEHLER.get(kSt)]);
    const zk = { seiten: 0, neu: 0, ...JSON.parse(vK || '{}') }, st = { ...LEER, ...JSON.parse(vSt || '{}') };
    // erst jetzt frisch lesen und erhöhen: Während die KI arbeitet, können andere Anfragen mitgezählt haben
    const zaehl = (k, neuronen = 0) => ctx.waitUntil((async () => {
      const z = { ...LEER, ...JSON.parse(await env.ZAEHLER.get(kSt) || '{}') };
      z[k]++; if (k !== 'abgelehnt' && k !== 'leer') z.n++; z.neuronen += neuronen;
      await env.ZAEHLER.put(kSt, JSON.stringify(z), { expirationTtl: 9 * 86400 });
    })().catch(() => {}));
    if (st.n >= GESAMT) { zaehl('abgelehnt'); return json({ fehler: 'Die KI ist für heute ausgelastet. Bitte morgen wieder versuchen oder die Antworten selbst einfügen.' }, 429); }
    let b;
    try { b = await req.json(); } catch { return json({ fehler: 'Ungültige Anfrage.' }, 400); }
    const bild = String(b.bild || ''), stellen = Array.isArray(b.stellen) ? b.stellen.slice(0, 40) : [];
    if (!bild.startsWith('data:image/jpeg;base64,') || bild.length > 2_500_000) return json({ fehler: 'Das Bild fehlt oder ist zu groß.' }, 400);
    if (!stellen.length && b.extra !== true) return json({ antworten: {} });
    const was = b.extra === true ? 'seiten' : 'neu';
    if (zk[was] >= (was === 'seiten' ? PRO_KONTO : NEU_PRO_KONTO)) return json({ fehler: `Für heute hast du schon ${was === 'seiten' ? PRO_KONTO + ' Seiten ausgefüllt' : NEU_PRO_KONTO + ' Antworten neu schreiben lassen'}. Morgen geht es weiter.` }, 429);
    if (!wer.abo) {
      if (was === 'seiten' && wer.probe) return json({ fehler: 'Dein Gratis-Blatt ist schon verbraucht. Weitere Blätter gibt es im Abo.' }, 402);
      if (was === 'neu' && zk.neu >= PROBE_NEU) return json({ fehler: 'Beim Gratis-Blatt kannst du 5 Antworten neu schreiben lassen. Mehr gibt es im Abo.' }, 402);
      if (was === 'seiten') {
        const kIp = `p:${tag}:${req.headers.get('CF-Connecting-IP') || '?'}`, n = +(await env.ZAEHLER.get(kIp) || 0);
        if (n >= PROBE_IP) return json({ fehler: 'Von diesem Internetanschluss wurden heute schon viele Gratis-Blätter ausgefüllt. Bitte versuch es morgen wieder.' }, 429);
        ctx.waitUntil(env.ZAEHLER.put(kIp, String(n + 1), { expirationTtl: 90000 }));
      }
    }
    zk[was]++; ctx.waitUntil(env.ZAEHLER.put(kK, JSON.stringify(zk), { expirationTtl: 90000 }));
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
    let grund = '';
    for (const model of st.neuronen < (+env.QWEN_BIS || 8500) ? [QWEN, GEMMA] : [GEMMA, QWEN]) {
      try {
        const { out, neuronen } = await frage(env, model, promptG, bild);
        const ex = (Array.isArray(out.extra) ? out.extra : []).slice(0, 30)
          .filter(e => typeof e?.text === 'string' && e.text.trim() && Array.isArray(e.box) && e.box.length === 4 && e.box.every(v => Number.isFinite(+v)))
          .map(e => ({ text: e.text.trim().slice(0, 1200), box: e.box.map(v => Math.max(0, Math.min(1000, Math.round(+v)))) }));
        const ki = model === QWEN ? 'qwen' : 'gemma';
        zaehl(ki, neuronen);
        const antworten = pick(out);
        // Gratis-Blatt nur verbrauchen, wenn wirklich etwas ausgefüllt wurde
        const weg = !wer.abo && was === 'seiten' && (ex.length > 0 || Object.values(antworten).some(Boolean));
        if (weg) await probeWeg(env, wer.name).catch(() => {});
        return json({ antworten, extra: extra ? ex : [], ki, ...(weg ? { probe: true } : {}) });
      } catch (e) {
        grund = String(e.message).slice(0, 200); console.log(model, grund);
        if (/3036|daily free allocation|account limited/i.test(grund)) { zaehl('leer'); return json({ fehler: 'Die KI ist für heute ausgelastet. Bitte morgen wieder versuchen oder die Antworten selbst einfügen.' }, 429); }
      }
    }
    zaehl('fehler');
    return json({ fehler: 'Die KI konnte das Blatt gerade nicht lesen. Bitte nochmal versuchen.' }, 502);
  },
};
