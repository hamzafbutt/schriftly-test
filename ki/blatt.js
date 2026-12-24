// Füllt eine Seite eines Arbeitsblatts aus: Bild mit roten Nummern [1], [2] … an den Schreibstellen + Liste der Stellen → Antworten.
// Ablauf („zwei lesen, eine prüft“): Qwen löst das Blatt und schreibt Rechnungen vorher kurz auf. Gleichzeitig löst es die sehr
// sparsame Gemma. Wo sich beide bei einer kurzen Antwort nicht einig sind, löst Qwen genau diese Stellen noch einmal in Ruhe.
// Was danach noch unsicher ist, wird gemeldet (pruefen) und auf der Seite gelb markiert. Läuft auch in Node (zum Messen).
// Sparsamer Ablauf (opt.ablauf = 'mehrfach'): Gemma löst das Blatt zweimal, was verschieden ist, ein drittes Mal. Zwei gleiche Antworten
// gewinnen. Nur wo alle drei verschieden sind, entscheidet Qwen. Kostet ungefähr ein Drittel.
export const QWEN = '@cf/qwen/qwen3.8-27b', GEMMA = '@cf/google/gemma-4-26b-a4b-it';
export const MAX_STELLEN = 130;

// Antwort der KI lesen – auch, wenn das JSON kleine Fehler hat oder am Ende abgeschnitten ist
export function lesen(c) {
  if (c && typeof c === 'object') return c;
  const t = String(c || ''), a = t.indexOf('{');
  if (a < 0) return null;
  const roh = t.slice(a, t.lastIndexOf('}') + 1 || undefined);
  // echte Zeilenumbrüche in Texten sind in JSON nicht erlaubt; überzählige Kommas auch nicht
  const heil = roh.replace(/"(?:[^"\\]|\\.)*"/gs, s => s.replace(/\r?\n/g, '\\n').replace(/\t/g, ' ').replace(/\\(?!["\\/bfnrtu])/g, '\\\\')).replace(/,\s*([}\]])/g, '$1');
  for (const s of [roh, heil]) try { return JSON.parse(s); } catch { }
  const pruefung = [...t.matchAll(/\{[^{}]*"nr"\s*:\s*\d+[^{}]*\}/g)].flatMap(m => { try { return [JSON.parse(m[0].replace(/\r?\n/g, ' '))]; } catch { return []; } });
  if (pruefung.length) return { pruefung };
  const antworten = {}, i = t.indexOf('"antworten"');
  for (const m of t.slice(Math.max(0, i)).matchAll(/"(\d{1,3})"\s*:\s*"((?:[^"\\]|\\.)*)"/gs)) try { antworten[m[1]] = JSON.parse(`"${m[2].replace(/\r?\n/g, '\\n')}"`); } catch { }
  return Object.keys(antworten).length ? { antworten } : null;
}
// max: Obergrenze für die Länge der Antwort (Tokens) – jede Anfrage hat eine, damit sich die KI nie „festschreiben“ und viel kosten kann.
// Nach ms Millisekunden oder mit ab (AbortController) wird die Anfrage wirklich abgebrochen, nicht nur ignoriert.
async function frage(env, model, prompt, bild, { max, ms = 60000, warm = 0.1, ab = new AbortController(), denken = false }) {
  const uhr = setTimeout(() => ab.abort(), ms);
  try {
    const r = await Promise.race([
      env.AI.run(model, {
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...(bild ? [{ type: 'image_url', image_url: { url: bild } }] : [])] }],
        max_tokens: Math.round(max) + (denken ? 2500 : 0), temperature: warm, chat_template_kwargs: { enable_thinking: denken }, // sonst ohne langes Nachdenken: 5 statt 60 Sekunden
      }, { signal: ab.signal }),
      new Promise((_, no) => ab.signal.addEventListener('abort', () => no(new Error('Zeit abgelaufen')))),
    ]);
    const neuronen = Number(r?.usage?.neurons) || 0, out = lesen(r?.choices?.[0]?.message?.content ?? r?.response);
    if (!out) throw Object.assign(new Error('keine Antwort'), { neuronen });
    return { out, neuronen };
  } finally { clearTimeout(uhr); }
}

const platz = s => {
  const z = Math.max(1, +s.zeilen || 1), n = Math.max(3, +s.zeichen || 60);
  if (s.art === 'ankreuzen') return 'Kästchen: "X" = ankreuzen, "" = leer lassen; bei „nummeriere“ oder „ordne zu“ die Zahl oder der Buchstabe';
  if (s.art === 'luecke') return `Lücke: nur das fehlende Wort oder die Zahl, bis ${n} Zeichen`;
  if (s.art === 'kasten') return z > 1 ? `Kasten: ${z} Zeilen, zusammen bis ${n} Zeichen` : `Feld: 1 Zeile, bis ${n} Zeichen`;
  return `Linien: ${z} ${z > 1 ? `Zeilen, zusammen bis ${n}` : `Zeile, bis ${n}`} Zeichen`;
};
const REGELN = `Regeln:
- Lies zu jeder Nummer die ganze Aufgabe: Sie steht meistens direkt darüber oder links daneben, bei einer Lücke im selben Satz, bei einer Tabelle ergeben Zeile und Spalte zusammen, was hineingehört. Ein Kästchen gehört zum Text direkt daneben. Beachte Beispiele, Wortlisten und Texte auf dem Blatt.
- Antworte fachlich richtig und so, wie es verlangt ist (ganze Sätze, Stichpunkte, Anzahl, Sprache, Rechenweg). Auf Linien stehen ganze, einfache Sätze, in Lücken und Tabellenfeldern nur das Wort, die Zahl oder ein Stichpunkt.
- Steht hinter der Stelle schon eine Einheit oder ein Wort gedruckt („___ km“), schreib sie nicht noch einmal. Sonst gehört die Einheit dazu.
- Ankreuzen: genau die richtigen Kästchen, alle anderen "".
- Rechenweg: jede Rechnung in eine eigene Zeile (mit \\n trennen), Umformungen mit „|“ ans Zeilenende (5x − 7 = 13 | +7), das Ergebnis in der letzten Zeile.
- Halte dich an den Platz. Schreib die Aufgabe nicht ab und keine Nummer vor die Antwort. Formeln mit normalen Zeichen (x², H₂O, √, ≈, ·), kein LaTeX.
- Gehört eine Aufgabe zu mehreren Nummern, verteile die Antworten der Reihe nach; ist es eine einzige Antwort, schreib sie in die erste Nummer und setz die übrigen auf "".
- Erfinde keinen Namen und kein Datum: Schreib bei „Name“ genau {NAME} und bei „Datum“ genau {DATUM}, mit den geschweiften Klammern; das wird später ersetzt. Klasse: die Klasse aus dem Wunsch, sonst {KLASSE}. Für Note, Punkte und Unterschrift "".
- Persönliche Fragen (Hobbys, Meinung) beantworte natürlich und passend; nutze den Wunsch.`;

// Zwei kurze Antworten vergleichen: gleich gemeint?
const norm = t => String(t ?? '').normalize('NFKC').toLowerCase().replace(/[„“”"'‚‘’`´]/g, '').replace(/[−–—]/g, '-').replace(/\s+/g, ' ').replace(/[.!?;,:]+$/, '').trim();
const zahlen = t => (norm(t).replace(/(\d)\.(?=\d{3}\b)/g, '$1').replace(/(\d+)\s*\/\s*(\d+)/g, (_, a, b) => ' ' + (a / b).toFixed(4)).match(/-?\d+(?:[.,]\d+)?/g) || []).map(z => String(+(+z.replace(',', '.')).toFixed(4)));
export function gleich(a, b) {
  const x = norm(a), y = norm(b);
  if (x === y) return true;
  if (!x || !y) return false;
  const p = zahlen(a), q = zahlen(b), kurz = s => s.length <= 40 && s.split(' ').length <= 5;
  if (p.length && q.length) return kurz(x) && kurz(y) ? p.join() === q.join() || p.at(-1) === q.at(-1) && (p.length === 1 || q.length === 1) : p.includes(q.at(-1)) || q.includes(p.at(-1));
  if (!kurz(x) || !kurz(y)) return true; // ganze Sätze sind bei zwei Schülerinnen immer verschieden
  const k = s => s.replace(/[^\p{L}\d]/gu, '');
  return k(x) === k(y) || k(x).length > 3 && k(y).length > 3 && (k(x).includes(k(y)) || k(y).includes(k(x)));
}

// b: { bild, stellen: [{nr, art, zeilen, zeichen}], text, kontext, hinweis, extra } – opt.sparsam: nur Gemma; opt.einfach: ohne zweite Meinung; opt.ablauf: siehe oben; opt.denken: Gemma denkt vorher nach
export async function blatt(env, b, opt = {}) {
  const bild = b.bild, stellen = (b.stellen || []).slice(0, MAX_STELLEN), extra = b.extra === true;
  const text = String(b.text || '').slice(0, 8000), kontext = String(b.kontext || '').slice(0, 5000), hinweis = String(b.hinweis || '').slice(0, 800);
  let neuronen = 0;
  const blattText = `${text ? `\nText des Arbeitsblatts. Die Nummern stehen genau dort, wo geschrieben wird; „|“ trennt Spalten:\n${text}\n` : ''}${kontext ? `\nText der anderen Seiten (falls sich eine Aufgabe darauf bezieht):\n${kontext}\n` : ''}${hinweis ? `\nWunsch der Schülerin (hat Vorrang, z. B. Klasse, Sprache, Länge, Hobbys): ${hinweis}\n` : ''}`;
  const kopf = `Du bist eine sehr gute, sorgfältige Schülerin und füllst dieses Arbeitsblatt aus. Auf dem Bild ist jede Stelle, an die geschrieben wird, mit einer roten Nummer wie [1], [2] markiert.`;
  const form = extra ? `Schau außerdem, ob es Schreibstellen OHNE rote Nummer gibt (z. B. „Name:“, „Klasse:“, „Datum:“ auf einer gemeinsamen Linie, freier Platz unter einer Frage). Gib dafür in "extra" den Text und den Bereich an: box = [ymin, xmin, ymax, xmax], 0 bis 1000 bezogen auf das ganze Bild; ymax liegt auf der Schreiblinie bzw. am unteren Rand, xmin rechts neben der Beschriftung. Gibt es keine, dann [].
In "selbst" steht kurz, welche Aufgaben man nicht mit Schreiben lösen kann (malen, verbinden, messen, kleben), sonst "".
Schreib ZUERST in "weg" ganz knapp die Überlegung zu allem, was man rechnen, zählen, umformen oder herausfinden muss. Rechne jeden Zwischenschritt aus (bei Brüchen Zähler und Nenner einzeln, dann kürzen; bei Gleichungen die Probe durch Einsetzen). Nur Stichworte, zusammen höchstens 150 Wörter, nichts zu einfachen Stellen.
Antworte NUR mit JSON in dieser Form: {"weg": "…", "antworten": {"1": "…", "2": "…"}, "extra": [{"text": "…", "box": [0, 0, 0, 0]}], "selbst": ""}` : `Antworte NUR mit JSON in dieser Form: {"antworten": {"1": "…"}}`;
  const prompt = `${kopf}\n\nSchreibstellen und Platz:\n${stellen.map(s => `[${+s.nr}] ${platz(s)}`).join('\n') || '(keine erkannt)'}\n${blattText}\n${REGELN}\n\n${form}`;
  // Name und Datum stehen fest: im Text direkt davor („Name: [1]“)
  const fest = {};
  for (const [, was, nr] of text.matchAll(/(?:^|[\s|(])(vor- und nachname|vorname|nachname|familienname|name|datum)\s*:?\s*\[(\d+)\]/gim)) fest[nr] = { v: '{VORNAME}', n: '{NACHNAME}', f: '{NACHNAME}', d: '{DATUM}' }[/^(vor- |name)/i.test(was) ? '' : was[0].toLowerCase()] || '{NAME}';
  const nimm = out => {
    const a = out && typeof out.antworten === 'object' && out.antworten || out || {}, antworten = {};
    for (const s of stellen) { const v = a[String(s.nr)] ?? a[`[${s.nr}]`]; if (typeof v === 'string' || typeof v === 'number') antworten[s.nr] = String(v).trim().slice(0, 1200); if (fest[s.nr]) antworten[s.nr] = fest[s.nr]; }
    return antworten;
  };
  // Von der KI gefundene Stellen (ohne die, bei denen sie nur die Beschriftung „Name:“ selbst meldet)
  const kaesten = out => !extra || !Array.isArray(out?.extra) ? [] : out.extra.slice(0, 30)
    .filter(e => typeof e?.text === 'string' && e.text.trim() && !/^[\p{L} ]{2,20}:$/u.test(e.text.trim()) && Array.isArray(e.box) && e.box.length === 4 && e.box.every(v => Number.isFinite(+v)))
    .map(e => ({ text: e.text.trim().slice(0, 1200), box: e.box.map(v => Math.max(0, Math.min(1000, Math.round(+v)))) }));
  // So lang darf die Antwort höchstens werden: etwas Platz für die Überlegung und je Stelle das, was hineinpasst
  const max = Math.min(3800, 700 + stellen.reduce((n, s) => n + 14 + Math.min(600, +s.zeichen || 60) / 2.5, 0) + (extra ? 300 : 0));
  const los = (m, { mit = prompt, ...o } = {}) => frage(env, m, mit, bild, { max, ...o }).then(r => { neuronen += r.neuronen; return r.out; }, e => { neuronen += e.neuronen || 0; return e; });
  const fertig = (out, ki, mehr = {}) => ({ antworten: nimm(out), extra: kaesten(out), selbst: String(out?.selbst || '').trim().slice(0, 200), pruefen: [], ki, neuronen, ...mehr });

  // Name, Klasse, Datum nicht prüfen; sonst alles, was kurz und verschieden ist (höchstens 25, sonst hat eine von beiden das Blatt nicht verstanden)
  const uneinig = (A, B) => stellen.filter(s => !/^\{/.test(A[s.nr] ?? '') && !gleich(A[s.nr] ?? '', B[s.nr] ?? '')).map(s => +s.nr).slice(0, 25);
  // Einzelne Nummern noch einmal lösen. Mit A und B sieht die KI die beiden Antworten, ohne löst sie unvoreingenommen.
  // Antwort: { nr: Text } und die Nummern, bei denen sie selbst unsicher ist
  const einzeln = async (modell, nrn, A, B, o = {}) => {
    const liste = stellen.filter(s => nrn.includes(+s.nr)).map(s => { if (!A) return `[${+s.nr}] ${platz(s)}`; const [x, y] = s.nr % 2 ? [A, B] : [B, A]; return `[${+s.nr}] (${platz(s)})\n   Antwort 1: ${JSON.stringify(x[s.nr] ?? '')}\n   Antwort 2: ${JSON.stringify(y[s.nr] ?? '')}`; }).join('\n');
    const mit = `${kopf}\n${blattText}\n${A ? 'Zwei Schülerinnen haben das Blatt ausgefüllt. Bei diesen Nummern sind sie sich nicht einig' : 'Bearbeite nur diese Nummern, alle anderen sind schon fertig'}:\n${liste}

Löse genau diese Nummern ${A ? 'noch einmal selbst, ohne den Antworten zu glauben' : 'ganz in Ruhe'}: Such die Aufgabe, lies Zahlen und Zeichen (Brüche, Minus, Hochzahlen) genau ab und rechne oder überlege Schritt für Schritt.${A ? ' Entscheide dann, was richtig ist – eine der beiden Antworten oder eine dritte.' : ''}
${REGELN}

Antworte NUR mit JSON in dieser Form, für jede Nummer ein Eintrag, "weg" höchstens 40 Wörter: {"pruefung": [{"nr": 5, "weg": "Rechnung oder Begründung mit Probe", "antwort": "…", "sicher": true}]}`;
    const p = await los(modell, { mit, max: Math.min(2200, 200 + 150 * nrn.length), ms: 40000, ...o }), C = {}, unsicher = new Set();
    for (const e of Array.isArray(p?.pruefung) ? p.pruefung : []) if (nrn.includes(+e?.nr) && (typeof e.antwort === 'string' || typeof e.antwort === 'number')) { C[+e.nr] = String(e.antwort).trim().slice(0, 1200); if (e.sicher === false) unsicher.add(+e.nr); }
    return { C, unsicher };
  };
  // Qwens Entscheidung eintragen; ohne Entscheidung oder wenn sie zu keiner der beiden Antworten passt: gelb markieren
  const entscheiden = (res, nrn, A, B, { C, unsicher }) => {
    for (const n of nrn) {
      if (C[n] === undefined) { res.pruefen.push(n); continue; }
      const wieA = gleich(C[n], A[n] ?? ''), wieB = gleich(C[n], B[n] ?? '');
      if (!wieA) res.antworten[n] = C[n];
      if (unsicher.has(n) || !wieA && !wieB) res.pruefen.push(n);
    }
    res.neuronen = neuronen; return res;
  };

  if (opt.ablauf === 'mehrfach' && extra && stellen.length) {
    // Die zweite Frage ist absichtlich anders gestellt, damit nicht zweimal derselbe Fehler entsteht
    const mit = `Du bist Lehrerin und schreibst die Musterlösung für dieses Arbeitsblatt. Auf dem Bild ist jede Stelle, an die etwas gehört, mit einer roten Nummer wie [1], [2] markiert.\n${blattText}\n${REGELN}\n\nSo viel Platz ist an den Stellen:\n${stellen.map(s => `[${+s.nr}] ${platz(s)}`).join('\n')}\n\nGeh Aufgabe für Aufgabe vor. Schreib zuerst in "weg" ganz knapp jede Rechnung und jede Überlegung (höchstens 150 Wörter), dann die Lösungen.\nAntworte NUR mit JSON in dieser Form: {"weg": "…", "antworten": {"1": "…", "2": "…"}}`;
    const d = { denken: !!opt.denken }, zP = los(GEMMA, { mit, warm: 0.4, ms: 50000, ...d }), e = await los(GEMMA, d), eins = !(e instanceof Error);
    if (eins) opt.zwischen?.(fertig(e, 'mehrfach')); // schon zeigen, während geprüft wird
    const z = await zP, zwei = !(z instanceof Error);
    if (!eins || !zwei) { // eine ist ausgefallen: Qwen ist dann die zweite Meinung
      const q = await los(QWEN); if (q instanceof Error) { if (!eins && !zwei) throw Object.assign(q, { neuronen }); return fertig(eins ? e : z, 'gemma'); }
      if (!eins && !zwei) return fertig(q, 'qwen');
      const res = fertig(q, 'mehrfach'); res.pruefen = uneinig(res.antworten, nimm(eins ? e : z)); return res;
    }
    const A = nimm(e), B = nimm(z), res = fertig(e, 'mehrfach'), streit = uneinig(A, B);
    res.streit = streit.map(n => [n, A[n] ?? '', B[n] ?? '']);
    if (!streit.length) return res;
    const { C } = await einzeln(GEMMA, streit, null, null, { warm: 0.2, ...d }), rest = [];
    for (const n of streit) if (C[n] !== undefined && gleich(C[n], A[n] ?? '')) { /* 2 von 3 für die erste */ } else if (C[n] !== undefined && gleich(C[n], B[n] ?? '')) res.antworten[n] = B[n] ?? ''; else rest.push(n);
    res.rest = rest; res.neuronen = neuronen;
    return rest.length ? entscheiden(res, rest, A, B, await einzeln(QWEN, rest, A, B)) : res;
  }
  if (opt.sparsam) { const g = await los(GEMMA); if (g instanceof Error) throw g; return fertig(g, 'gemma'); }
  const zweit = extra && !opt.einfach && stellen.length > 0;
  const gAb = new AbortController(), gP = zweit ? los(GEMMA, { ms: 50000, ab: gAb }) : null, q = await los(QWEN, { warm: extra ? 0.1 : 0.6 });
  if (q instanceof Error) {
    // Qwen gestört: Gemmas Antwort ist schon unterwegs
    const g = await (gP || los(GEMMA)); if (g instanceof Error) throw Object.assign(q, { neuronen }); return fertig(g, 'gemma');
  }
  if (!zweit) return fertig(q, 'qwen');
  opt.zwischen?.(fertig(q, 'qwen')); // schon zeigen, während geprüft wird
  const g = await Promise.race([gP, new Promise(r => setTimeout(r, 14000, null))]); // auf die zweite Meinung nicht ewig warten
  if (!g) gAb.abort();
  const A = nimm(q), B = g && !(g instanceof Error) ? nimm(g) : null, res = fertig(q, 'qwen');
  if (!B) return res;
  const streit = uneinig(A, B);
  res.streit = streit.map(n => [n, A[n] ?? '', B[n] ?? '']);
  if (!streit.length || opt.ohnePruefung) return res;
  return entscheiden(res, streit, A, B, await einzeln(QWEN, streit, A, B));
}
