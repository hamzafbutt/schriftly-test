// Neues Textfeld für Schriftly, vorerst nur zum Testen mit ?editor=neu: Überschriften und Unterstrichenes sehen direkt so aus, ohne #, ## oder _.
// Der Text selbst bleibt überall wie bisher (S.text mit # und _), alte Texte gehen also weiter. Dieses Feld zeigt ihn nur anders und vertritt das alte Feld #txt:
// app.js benutzt weiter $('txt').value, .selectionStart … und merkt keinen Unterschied. Zum Entfernen: diese Datei, ihr Aufruf in app.js und der CSS-Block „Neues Textfeld“ in index.html.
window.SchriftlyEditor = function (ta, { aufraeumen, textBefore, undo, hBtn, uBtn, pBtn }) {
  const edi = document.createElement('div'), alt = ta.value, label = document.querySelector('label[for=txt]');
  edi.id = 'edi'; edi.contentEditable = 'true'; edi.spellcheck = true;
  label.id = 'txtL'; label.onclick = () => edi.focus();
  for (const [k, v] of Object.entries({ role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': 'txtL', 'aria-placeholder': ta.placeholder, 'data-ph': ta.placeholder, autocapitalize: 'sentences' })) edi.setAttribute(k, v);

  // ---------- Text ↔ Zeilen ----------
  // Eine Zeile: { p: Zeichen am Anfang (# oder >), s: neue Seite, z: [{ c: Zeichen, u: unterstrichen, m: _ , __ oder ** }] }
  const zeichen = t => { // gleiche Regeln wie auszeichnen() in app.js
    t = t.replace(/\*\*(\S|\S.*?\S)\*\*/g, '\x01$1\x02').replace(/__([^\s_]|[^\s_].*?[^\s_])__/g, '\x03$1\x02').replace(/(^|[^\p{L}\d_])_([^\s_]|[^\s_][^_]*[^\s_])_(?![\p{L}\d_])/gu, '$1\x04$2\x02');
    const z = [], m = [], art = { '\x01': '**', '\x03': '__', '\x04': '_' };
    for (const c of t.split('')) if (art[c]) m.push(art[c]); else if (c === '\x02') m.pop(); else z.push({ c, u: m.length > 0, m: m[0] });
    return z;
  };
  const zeile = t => {
    if (/^\s*-{3,}\s*$/.test(t)) return { p: t, s: true, z: [] };
    let p = '', m = t.match(/^\s*>\s?/);
    if (m) { p = m[0]; t = t.slice(p.length); }
    m = t.match(/^\s*#+\s*/); // ein einzelnes # beim Tippen bleibt stehen, bis etwas folgt
    if (m && (/#\s/.test(m[0]) || m[0].length < t.length)) { p += m[0]; t = t.slice(m[0].length); }
    return { p, z: zeichen(t) };
  };
  const W = /[\p{L}\d_]/u, passt = {
    _: (w, a, b) => !w.includes('_') && !W.test(a) && !W.test(b),
    __: (w, a, b) => !/^_|_$|__/.test(w) && a !== '_' && b !== '_',
    '**': (w, a, b) => !/^\*|\*$|\*\*/.test(w) && a !== '*' && b !== '*',
  };
  // Zeile → { t: Text mit Zeichen, v[i]/n[i]: Stelle in t vor/nach dem i-ten sichtbaren Zeichen }
  const text = l => {
    const z = l.z, v = [], n = []; let t = l.p, i = 0;
    const roh = (x, y) => { for (; x < y; x++) { v[x] = t.length; t += z[x].c; n[x] = t.length; } };
    while (i < z.length) {
      let j = i; while (j < z.length && !!z[j].u === !!z[i].u) j++;
      if (!z[i].u) { roh(i, j); i = j; continue; }
      let a = i, e = j; while (a < e && /\s/.test(z[a].c)) a++; while (e > a && /\s/.test(z[e - 1].c)) e--; // Leerzeichen am Rand gehören nicht unter den Strich
      roh(i, a);
      if (a < e) {
        const w = z.slice(a, e).map(q => q.c).join(''), vor = t.length > l.p.length ? t.slice(-1) : '', nach = z[e]?.c || '';
        const m = [z[a].m, '_', '__', '**'].find(k => k && passt[k](w, vor, nach)) || '__';
        t += m; roh(a, e); t += m;
      }
      roh(e, j); i = j;
    }
    return { t, v, n };
  };
  const sicht = l => l.z.map(q => q.c).join(''), kasten = p => p.match(/^\s*>\s?/)?.[0] || '', rauten = p => (p.match(/#/g) || []).length;

  // ---------- Zeilen ↔ Seite ----------
  const bau = l => {
    const d = document.createElement('div'), k = l.s ? 0 : rauten(l.p);
    d.className = 'z' + (l.s ? ' seite' : '') + (k ? ' k' + Math.min(3, k) : '') + (!l.s && kasten(l.p) ? ' kasten' : '');
    d.dataset.p = l.p;
    for (let i = 0, j; i < l.z.length; i = j) {
      for (j = i; j < l.z.length && !!l.z[j].u === !!l.z[i].u; j++);
      const t = document.createTextNode(l.z.slice(i, j).map(q => q.c).join(''));
      if (l.z[i].u) { const u = document.createElement('u'); if (l.z[i].m) u.dataset.m = l.z[i].m; u.append(t); d.append(u); } else d.append(t);
    }
    if (!l.z.length) d.append(document.createElement('br'));
    return d;
  };
  // Gelesene Zeilen merken; was sich auf der Seite ändert, meldet der Beobachter
  const merk = new WeakMap(), zeileVon = k => { while (k && k.parentNode !== edi) k = k.parentNode; return k; };
  const neuLesen = r => { for (const x of r) if (x.target !== edi) { const d = zeileVon(x.target); if (d) merk.delete(d); } };
  const mo = new MutationObserver(neuLesen);
  const strichOb = k => k.parentElement.closest('#edi u') || (k.parentElement !== edi && /underline/.test(k.parentElement.style.textDecoration) ? k.parentElement : null);
  const lies = d => {
    let l = merk.get(d);
    if (l) return l;
    l = { p: d.dataset.p || '', s: d.classList.contains('seite'), z: [] };
    const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
    for (let k; (k = w.nextNode());) { const u = strichOb(k); for (let o = 0; o < k.data.length; o++) if (!/[\u200b\ufeff]/.test(k.data[o])) l.z.push({ c: k.data[o], u: !!u, m: u?.dataset.m, k, o }); }
    if (l.s && l.z.length) l.p += '\n'; // in die Trennlinie getippt: gehört in die Zeile darunter
    Object.assign(l, text(l));
    // x: Die Zeile muss neu gebaut werden, weil gerade # oder _ getippt wurde oder fremde Formatierung hineingekommen ist
    const n = zeile(l.t);
    l.x = l.p !== n.p || sicht(l) !== sicht(n) || l.z.some(q => q.c === '\n') || [...d.querySelectorAll('*')].some(k => k.nodeName !== 'U' && (k.nodeName !== 'BR' || (l.z.length && k.nextSibling)));
    merk.set(d, l); return l;
  };
  const heil = () => edi.childNodes.length > 0 && [...edi.childNodes].every(d => d.nodeName === 'DIV' && d.classList.contains('z'));
  const stand = () => { neuLesen(mo.takeRecords()); return heil() ? [...edi.children].map(lies) : roh(); };
  // Notfall: Der Browser hat selbst umgebaut (z. B. Android beim Tippen über mehrere Zeilen). Dann alle Zeilen aus dem herauslesen, was da ist.
  const roh = () => {
    const L = []; let c = null, p = '';
    const neu = () => { L.push(c = { p, z: [] }); p = ''; };
    const geh = k => {
      if (k.nodeType === 3) { const u = strichOb(k); for (let o = 0; o < k.data.length; o++) { if (!c) neu(); if (k.data[o] === '\n') c = null; else if (!/[\u200b\ufeff]/.test(k.data[o])) c.z.push({ c: k.data[o], u: !!u, m: u?.dataset.m, k, o }); } }
      else if (k.nodeName === 'BR') { if (!c) neu(); c = null; }
      else if (/^(DIV|P|LI|UL|OL|H\d|BLOCKQUOTE|PRE)$/.test(k.nodeName)) { const n = L.length; c = null; p = k.dataset.p || ''; k.childNodes.forEach(geh); if (L.length === n) neu(); c = null; p = ''; }
      else k.childNodes.forEach(geh);
    };
    edi.childNodes.forEach(geh);
    if (!L.length) neu();
    for (const l of L) Object.assign(l, text(l));
    return L;
  };
  const wert = () => stand().map(l => l.t).join('\n');
  // Nur die geänderten Zeilen austauschen. Gibt die letzte geänderte Zeile zurück.
  const zeige = neu => {
    neuLesen(mo.takeRecords());
    const da = heil() ? [...edi.children] : [], gleich = (d, t) => { const l = lies(d); return l.t === t && !l.x; };
    if (!da.length) edi.textContent = '';
    let a = 0, b = 0;
    while (a < da.length && a < neu.length && gleich(da[a], neu[a])) a++;
    while (b < da.length - a && b < neu.length - a && gleich(da[da.length - 1 - b], neu[neu.length - 1 - b])) b++;
    const f = document.createDocumentFragment(), danach = da[da.length - b] || null;
    for (const t of neu.slice(a, neu.length - b)) f.append(bau(zeile(t)));
    for (const d of da.slice(a, da.length - b)) d.remove();
    edi.insertBefore(f, danach); neuLesen(mo.takeRecords()); leer();
    return Math.max(0, neu.length - b - 1);
  };
  const leer = () => edi.classList.toggle('leer', edi.childNodes.length < 2 && !edi.textContent && !edi.firstElementChild?.dataset.p);

  // ---------- Cursor ----------
  // Stelle: { l: Zeile, i: wie viele sichtbare Zeichen davor, u: im Unterstrichenen }
  const aktiv = () => document.activeElement === edi;
  let letzte = null; // letzte Auswahl als Stellen im Text, auch wenn das Feld gerade nicht offen ist
  const vorher = (z, k, o) => { // Zeichen vor der Stelle (k, o) zählen
    let i = 0;
    if (k.nodeType === 3) { while (i < z.length && z[i].k !== k && z[i].k.compareDocumentPosition(k) & 4) i++; while (i < z.length && z[i].k === k && z[i].o < o) i++; return i; }
    const kind = k.childNodes[o];
    while (i < z.length && (kind ? z[i].k.compareDocumentPosition(kind) & 4 : k.contains(z[i].k) || z[i].k.compareDocumentPosition(k) & 4)) i++;
    return i;
  };
  const ort = (L, k, o) => {
    if (!heil()) { for (let l = 0; l < L.length; l++) if (L[l].z.some(q => q.k === k)) return { l, i: vorher(L[l].z, k, o) }; return { l: L.length - 1, i: L[L.length - 1].z.length }; }
    if (k === edi) return o < L.length ? { l: o, i: 0 } : { l: L.length - 1, i: L[L.length - 1].z.length };
    const l = [...edi.children].indexOf(zeileVon(k));
    return { l, i: vorher(L[l].z, k, o), u: !!(k.nodeType === 3 ? k.parentElement : k).closest('#edi u') };
  };
  const wahl = L => {
    const s = getSelection();
    if (!s.rangeCount || !edi.contains(s.anchorNode) || !edi.contains(s.focusNode)) { const [a, e] = letzte || [1e9, 1e9]; return { a: raus(L, a), e: raus(L, e) }; }
    const a = ort(L, s.anchorNode, s.anchorOffset), e = ort(L, s.focusNode, s.focusOffset);
    return a.l > e.l || (a.l === e.l && a.i > e.i) ? { a: e, e: a } : { a, e };
  };
  const rein = (L, { l, i, u }) => { // Stelle → Zahl im Text
    const x = L[l], n = x.z.length; let o = 0;
    for (let k = 0; k < l; k++) o += L[k].t.length + 1;
    if (u && i && x.z[i - 1].u) return o + x.n[i - 1];
    if (i < n && (u || !x.z[i].u)) return o + x.v[i];
    if (i && !x.z[i - 1].u) return o + x.n[i - 1];
    return o + (!i ? x.p.length : i >= n ? x.t.length : x.n[i - 1]);
  };
  const raus = (L, o) => { // Zahl im Text → Stelle
    for (let l = 0; l < L.length; l++) {
      const x = L[l], n = x.z.length;
      if (o > x.t.length && l < L.length - 1) { o -= x.t.length + 1; continue; }
      for (let i = 0; i <= n; i++) {
        const li = i ? x.n[i - 1] : x.p.length, re = i < n ? x.v[i] : x.t.length;
        if (o <= re || i === n) return { l, i, u: !!((i && x.z[i - 1].u && o <= li) || (i < n && x.z[i].u && o === re)) };
      }
    }
  };
  const punkt = ({ l, i, u }) => {
    const d = edi.children[l], z = lies(d).z, x = z[i - 1], y = z[i];
    if (!z.length) return [d, 0];
    return x && (!y || !!x.u === !!u || !!y.u !== !!u) ? [x.k, x.o + 1] : [y.k, y.o];
  };
  const setz = (a, e = a) => {
    const L = stand(); letzte = [rein(L, a), rein(L, e)];
    if (!aktiv()) return;
    getSelection().setBaseAndExtent(...punkt(a), ...punkt(e));
    // Direkt hinter etwas Unterstrichenem soll normal weitergeschrieben werden (und umgekehrt)
    if (a === e && document.queryCommandState('underline') !== !!a.u) document.execCommand('underline');
    const r = (getSelection().rangeCount && getSelection().getRangeAt(0).getClientRects()[0]) || edi.children[e.l].getBoundingClientRect(), R = edi.getBoundingClientRect();
    if (r.bottom > R.bottom - 14) edi.scrollTop += r.bottom - R.bottom + 14; else if (r.top < R.top + 14) edi.scrollTop -= R.top + 14 - r.top;
  };

  // ---------- Ändern ----------
  let tippStrich = false; // „Unterstreichen“ ohne Wort angetippt: Was man jetzt schreibt, wird unterstrichen
  const melden = () => { ta.dispatchEvent(new Event('input')); knoepfe(); };
  // Zeilen von..bis durch neue ersetzen, Cursor setzen, app.js Bescheid geben
  const tausch = (L, von, bis, neu, a, e) => { const t = L.map(l => l.t); t.splice(von, bis - von + 1, ...neu.map(l => text(l).t)); zeige(t.length ? t : ['']); const max = edi.children.length - 1, k = s => ({ ...s, l: Math.min(s.l, max) }); a = k(a); setz(a, e ? k(e) : a); melden(); };
  // Was nach dem Löschen der Auswahl übrig bleibt
  const rest = (L, a, e) => { const A = L[a.l], E = L[e.l], r = E.z.slice(e.i); return a.l === e.l ? { p: A.p, s: A.s, z: [...A.z.slice(0, a.i), ...r] } : { p: a.i ? A.p : r.length ? E.p : '', z: [...A.z.slice(0, a.i), ...r] }; };
  const loeschen = (L, { a, e }) => tausch(L, a.l, e.l, [rest(L, a, e)], { ...a, u: false });
  const enter = () => {
    const L = stand(), { a, e } = wahl(L), A = L[a.l], eine = a.l === e.l, r = L[e.l].z.slice(e.i), leereZeile = { p: '', z: [] };
    if (A.s) return tausch(L, a.l, e.l, [A, { p: '', z: r }], { l: a.l + 1, i: 0 });
    if (eine && !A.z.length && A.p) return tausch(L, a.l, a.l, [leereZeile], { l: a.l, i: 0 }); // leere Überschrift oder leerer Kasten: zurück zu normalem Text
    if (eine && !a.i && r.length && rauten(A.p)) return tausch(L, a.l, a.l, [{ p: kasten(A.p), z: [] }, { p: A.p, z: r }], { l: a.l + 1, i: 0 });
    tausch(L, a.l, e.l, [{ p: A.p, z: A.z.slice(0, a.i) }, { p: kasten(A.p), z: r }], { l: a.l + 1, i: 0, u: !!r[0]?.u });
  };
  const einfuegen = neu => {
    neu = neu.replace(/\r\n?/g, '\n');
    const L = stand(), w = wahl(L), { a, e } = w, N = neu.split('\n');
    if (L[a.l].s && a.l === e.l) { const n = N.map(zeile), z = n[n.length - 1]; return tausch(L, a.l, a.l, [{ p: L[a.l].p, s: true, z: [] }, ...n], { l: a.l + N.length, i: z.z.length }); }
    const R = rest(L, a, e), li = R.z.slice(0, a.i), re = R.z.slice(a.i), im = !!a.u && li.length > 0, mit = z => im ? z.map(q => ({ ...q, u: true })) : z;
    if (N.length === 1) { // eine Zeile: mitten hinein
      const n = !R.z.length ? zeile(neu) : { p: '', z: zeichen(neu) }, p = n.s ? '' : n.p || R.p, z = mit(n.s ? zeichen(neu) : n.z);
      if (n.s && !R.p) return tausch(L, a.l, e.l, [n, { p: '', z: [] }], { l: a.l + 1, i: 0 });
      return tausch(L, a.l, e.l, [{ p, z: [...li, ...z, ...re] }], { l: a.l, i: li.length + z.length, u: im });
    }
    const vorn = !li.length && re.length > 0, n = N.map(zeile), kopf = li.length || (R.p && !vorn) ? { p: R.p, z: [...li, ...zeichen(N[0])] } : n[0], z = n[n.length - 1];
    tausch(L, a.l, e.l, [kopf, ...n.slice(1, -1), z.s ? z : { p: z.p || (vorn && !z.z.length ? R.p : ''), z: [...z.z, ...re] }, ...(z.s ? [{ p: '', z: re }] : [])], { l: a.l + n.length - (z.s ? 0 : 1), i: z.s ? 0 : z.z.length });
  };
  // Rücktaste am Zeilenanfang
  const rueck = (L, l) => {
    const A = L[l], V = L[l - 1], hier = { l, i: 0 };
    if (A.s) return tausch(L, l, l, L.length > 1 ? [] : [{ p: '', z: [] }], l ? { l: l - 1, i: V.z.length } : hier);
    if (V && !V.s && !V.z.length && !V.p) return tausch(L, l - 1, l - 1, [], { l: l - 1, i: 0 }); // leere Zeile darüber weg, Überschrift bleibt
    if (A.p) return tausch(L, l, l, [{ p: rauten(A.p) ? kasten(A.p) : '', z: A.z }], hier);
    if (!V) return;
    if (V.s) return tausch(L, l - 1, l - 1, [], { l: l - 1, i: 0 });
    tausch(L, l - 1, l, [{ p: V.p, z: [...V.z, ...A.z] }], { l: l - 1, i: V.z.length });
  };
  // Entf-Taste am Zeilenende
  const vor = (L, l) => {
    const A = L[l], N = L[l + 1];
    if (A.s) return rueck(L, l);
    if (!N) return;
    if (N.s) return tausch(L, l + 1, l + 1, [], { l, i: A.z.length });
    tausch(L, l, l + 1, [{ p: A.z.length || A.p ? A.p : N.p, z: [...A.z, ...N.z] }], { l, i: A.z.length });
  };
  // Feld öffnen und dort weitermachen, wo der Cursor zuletzt stand (Safari vergisst das beim Schließen der Tastatur)
  const auf = () => { if (aktiv()) return; const m = letzte; edi.focus({ preventScroll: true }); const L = stand(), x = raus(L, m ? m[0] : 1e9); setz(x, !m || m[0] === m[1] ? x : raus(L, m[1])); };
  const ueberschrift = () => {
    auf();
    const L = stand(), { a } = wahl(L), A = L[a.l], k = rauten(A.p);
    if (A.s) return;
    tausch(L, a.l, a.l, [{ p: kasten(A.p) + (!k ? '# ' : k === 1 ? '## ' : ''), z: A.z }], a);
  };
  const neueSeite = () => {
    auf();
    const L = stand(), l = wahl(L).e.l, A = L[l], weg = !A.z.length && !A.p, um = { p: '---', s: true, z: [] }, neu = [...(weg ? [] : [A]), um, ...(L[l + 1] ? [] : [{ p: '', z: [] }])];
    tausch(L, l, l, neu, { l: l + (weg ? 1 : 2), i: 0 });
  };
  const strich = () => {
    auf();
    const L = stand(), { a, e } = wahl(L), malen = (l, x, y, u) => ({ p: L[l].p, s: L[l].s, z: L[l].z.map((q, i) => i >= x && i < y ? { c: q.c, u } : q) });
    if (a.l === e.l && a.i === e.i) {
      const z = L[a.l].z; let x = a.i, y = a.i;
      if (tippStrich) { tippStrich = false; if (a.u) return setz({ ...a, u: false }), knoepfe(); return document.execCommand('underline'), knoepfe(); }
      if (z[x - 1]?.u || z[x]?.u) { while (x > 0 && z[x - 1].u) x--; while (y < z.length && z[y].u) y++; return tausch(L, a.l, a.l, [malen(a.l, x, y, false)], { ...a, u: false }); }
      while (x > 0 && /[\p{L}\d-]/u.test(z[x - 1].c)) x--; while (y < z.length && /[\p{L}\d-]/u.test(z[y].c)) y++;
      if (x === y || z.slice(x, y).every(q => q.c === '-')) { document.execCommand('underline'); tippStrich = true; return knoepfe(); }
      return tausch(L, a.l, a.l, [malen(a.l, x, y, true)], { ...a, u: a.i < y });
    }
    const b = []; // je Zeile der Bereich ohne Leerzeichen am Rand und ohne Listenpunkt
    for (let l = a.l; l <= e.l; l++) {
      const z = L[l].z; let x = l === a.l ? a.i : 0, y = l === e.l ? e.i : z.length;
      if (!x) x = Math.min(y, sicht(L[l]).match(/^\s*(?:[-•] |\d+[.)] )?/)[0].length);
      while (x < y && /\s/.test(z[x].c)) x++; while (y > x && /\s/.test(z[y - 1].c)) y--;
      b.push([l, x, y]);
    }
    if (b.every(([, x, y]) => x === y)) return;
    const an = !b.every(([l, x, y]) => L[l].z.slice(x, y).every(q => q.u || /\s/.test(q.c)));
    tausch(L, a.l, e.l, b.map(([l, x, y]) => malen(l, x, y, an)), { ...a, u: an }, { ...e, u: an });
  };
  // Nach dem Tippen: Wurde gerade „# “ oder „_Wort_“ fertig, gleich umwandeln; Fremdes aufräumen
  const pruefen = () => {
    const L = stand();
    if (!heil() || L.some(l => l.x)) { const w = wahl(L), a = rein(L, w.a), e = rein(L, w.e); zeige(L.map(l => l.t).join('\n').split('\n')); const N = stand(), x = raus(N, a); setz(x, a === e ? x : raus(N, e)); }
    leer();
  };
  const knoepfe = () => {
    const L = stand(), A = L[wahl(L).a.l];
    hBtn.setAttribute('aria-pressed', !A.s && rauten(A.p) > 0);
    uBtn.setAttribute('aria-pressed', aktiv() && document.queryCommandState('underline'));
  };

  // ---------- Tasten, Einfügen, Diktieren ----------
  let tippt = false;
  edi.addEventListener('beforeinput', e => {
    if (!e.cancelable) return; // lässt sich nicht aufhalten: Der Browser ändert selbst, pruefen() räumt danach auf
    const t = e.inputType, halt = f => { e.preventDefault(); f?.(); };
    if (t === 'historyUndo') return halt(undo);
    if (t === 'formatUnderline') return halt(strich);
    if (t === 'historyRedo' || /^format|^insert(Ordered|Unordered|Horizontal|Link|FromDrop)/.test(t)) return halt();
    if (t === 'insertParagraph' && !e.isComposing && heil()) { // in normalem Text macht der Browser das selbst, dann passen Großschreibung und Scrollen auf iPhone und iPad
      const L = stand(), { a, e: b } = wahl(L), A = L[a.l];
      if (a.l === b.l && !A.p && !A.s && !A.z[a.i - 1]?.u && !document.queryCommandState('underline')) return;
    }
    if (t === 'insertParagraph' || t === 'insertLineBreak') return halt(enter);
    if (t === 'insertFromPaste') return halt(() => { const n = e.dataTransfer?.getData('text/plain'); if (n) einfuegen(aufraeumen(n)); });
    if (e.isComposing || /omposition/.test(t)) return; // Wortvorschläge und Akzente macht der Browser selbst
    const L = stand();
    if (!heil()) return;
    const w = wahl(L), { a, e: b } = w, zu = a.l === b.l && a.i === b.i;
    if (/^delete/.test(t)) {
      if (!zu) { if (a.l !== b.l) halt(() => loeschen(L, w)); return; }
      if (/Forward/.test(t) ? a.i === L[a.l].z.length : !a.i) halt(() => /Forward/.test(t) ? vor(L, a.l) : rueck(L, a.l));
    } else if (t === 'insertText' && e.data && (a.l !== b.l || L[a.l].s)) halt(() => einfuegen(e.data));
  });
  edi.addEventListener('input', e => { if (!e.isComposing && !tippt) pruefen(); else leer(); melden(); });
  edi.addEventListener('compositionstart', () => { tippt = true; });
  edi.addEventListener('compositionend', () => { tippt = false; pruefen(); melden(); });
  // Kopieren innerhalb von Schriftly behält Überschriften und Striche; andere Apps bekommen sauberen Text
  const EIGEN = 'application/x-schriftly';
  const kopieren = e => {
    const L = stand(), w = wahl(L), { a, e: b } = w;
    if (a.l === b.l && a.i === b.i) return;
    e.preventDefault();
    const T = L.slice(a.l, b.l + 1).map((l, k) => { const x = k ? 0 : a.i, y = a.l + k === b.l ? b.i : l.z.length; return { p: x ? '' : l.p, s: l.s, z: l.z.slice(x, y) }; });
    e.clipboardData.setData('text/plain', T.map(sicht).join('\n')); e.clipboardData.setData(EIGEN, T.map(l => text(l).t).join('\n'));
    if (e.type === 'cut') { textBefore(); loeschen(L, w); }
  };
  edi.addEventListener('copy', kopieren); edi.addEventListener('cut', kopieren);
  edi.addEventListener('paste', e => {
    e.preventDefault(); // nie fremde Formatierung oder Bilder übernehmen
    const eigen = e.clipboardData?.getData(EIGEN), t = eigen || aufraeumen(e.clipboardData?.getData('text/plain') || '');
    if (t) { textBefore(); einfuegen(t); }
  });
  edi.addEventListener('dragstart', e => e.preventDefault());
  edi.addEventListener('drop', e => {
    e.preventDefault();
    const t = aufraeumen(e.dataTransfer?.getData('text/plain') || ''), p = document.caretPositionFromPoint?.(e.clientX, e.clientY), r = !p && document.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (!t) return;
    textBefore(); edi.focus({ preventScroll: true });
    const k = p ? p.offsetNode : r?.startContainer; if (k && edi.contains(k)) getSelection().collapse(k, p ? p.offset : r.startOffset);
    einfuegen(t);
  });
  edi.addEventListener('focus', () => ta.dispatchEvent(new Event('focus')));
  edi.addEventListener('blur', () => { tippStrich = false; ta.dispatchEvent(new Event('blur')); });
  edi.addEventListener('pointerdown', () => { tippStrich = false; });
  edi.addEventListener('keydown', e => { if (/^(Arrow|Home|End|Page)/.test(e.key)) tippStrich = false; });
  let bild = 0;
  document.addEventListener('selectionchange', () => {
    if (!aktiv() || tippt) return;
    cancelAnimationFrame(bild); bild = requestAnimationFrame(() => { if (!aktiv() || tippt) return; const L = stand(), w = wahl(L); letzte = [rein(L, w.a), rein(L, w.e)]; knoepfe(); });
  });
  hBtn.onclick = ueberschrift; uBtn.onclick = strich; pBtn.onclick = neueSeite;

  // ---------- Das alte Feld vertreten ----------
  const auswahl = () => { const L = stand(); if (aktiv()) { const w = wahl(L); return [rein(L, w.a), rein(L, w.e)]; } return letzte || [1e9, 1e9].map(() => wert().length); };
  Object.defineProperties(ta, {
    value: { configurable: true, get: wert, set: t => { const l = zeige(String(t ?? '').replace(/\r\n?/g, '\n').split('\n')); setz({ l, i: stand()[l].z.length }); knoepfe(); } },
    selectionStart: { configurable: true, get: () => auswahl()[0] },
    selectionEnd: { configurable: true, get: () => auswahl()[1] },
  });
  ta.setSelectionRange = (a, e) => { const L = stand(), x = raus(L, a); setz(x, a === e ? x : raus(L, e)); };
  ta.focus = o => edi.focus(o); ta.blur = () => edi.blur(); ta.feld = edi;
  mo.observe(edi, { childList: true, characterData: true, subtree: true });
  zeige(alt.split('\n'));
  ta.hidden = true; ta.after(edi);
};
