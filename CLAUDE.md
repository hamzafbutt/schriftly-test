# Schriftly – Testversion

Schriftly verwandelt getippten Text in Handschrift: als radierbare GoodNotes-Datei, als PDF (Notes Plus, Notability & Co.) oder als PNG. Alles läuft im Browser, ohne Server.

- **Dieses Repository:** `hamzafbutt/schriftly-test` → https://hamzafbutt.github.io/schriftly-test/
- **Echte Seite (live):** `hamzafbutt/schriftly` → https://hamzafbutt.github.io/schriftly/

## Wichtigste Regeln

1. **Nur hier im Test arbeiten.** Das Repository `hamzafbutt/schriftly` (echte Seite) und dessen Zweig `v1-stabil` nie ändern. Erst wenn die Nutzerin ausdrücklich sagt „auf die echte Seite übernehmen“, darf eine Änderung dorthin.
2. **Speicher getrennt halten:** Die Testseite speichert im Browser unter `schriftlytest.v2` (Einstellungen) und `schriftlytest.schrift` (eigene Handschrift). Diese Schlüssel nicht auf die der echten Seite (`federleicht.*`) zurückstellen – beide Seiten liegen auf derselben Domain.
3. **Veröffentlichen:** Änderungen auf `main` pushen. GitHub Pages zeigt `main` nach 1–2 Minuten an. Bei jeder Änderung an `app.js` die Zahl in `<script src="app.js?v=…">` in `index.html` erhöhen, sonst lädt der Browser die alte Datei.
4. **Die Nutzerin programmiert nicht.** Auf Deutsch, kurz und einfach antworten. Kleine Schritte, nach jedem Schritt sagen, was sich geändert hat, und den Link zur Testseite nennen.
5. **Lizenzhinweise in der Fußzeile und im README bleiben stehen** (Pflicht: UJIpenchars2 steht unter CC BY 4.0).
6. **Die echte Seite ist mit Zugangscode gesperrt** („Bald verfügbar“; den Code kennt die Nutzerin, er steht absichtlich nirgends im Repository). Dort liegt nur die Sperrseite `index.html` und die verschlüsselte `schriftly.enc`. Beim Übernehmen nie `app.js`/`fonts.json` unverschlüsselt dorthin kopieren, sondern mit `node werkzeug/verschluesseln.mjs <Ordner> "<Code>"` (im Repository `schriftly`) neu verschlüsseln. Die Testseite bleibt auf Wunsch offen.

7. **Konto nur auf der echten Seite** (Wunsch der Nutzerin, nicht für die Testseite): Anmelden mit Benutzername + Passwort, eigene Handschrift wird im Konto gespeichert. Dienst: Cloudflare Worker `schriftly-konto` (https://schriftly-konto.schriftly.workers.dev), Quelltext in `hamzafbutt/schriftly` unter `konto/`, Daten im Cloudflare-KV. Hochladen mit `npx wrangler deploy` im Ordner `konto` (Cloudflare-API-Token liegt als Netzwerk-Geheimnis in der Cloud-Umgebung „Schriftly“). Quelldateien der echten Seite zurückholen: `node werkzeug/entschluesseln.mjs <Ordner außerhalb des Repos> "<Code>"`.
   **Ausnahme (Wunsch der Nutzerin): Die Testseite hat ein eigenes Konto**, getrennt von der echten Seite: Quelltext `ki/konto.js`, läuft im Worker `schriftly-ki` unter `/konto/…` (https://schriftly-ki.schriftly.workers.dev/konto), eigener KV `KONTO` (id 6d790341fae64950857d064a5f163f40), im Browser unter `schriftlytest.konto`. Benutzername + Passwort wie auf der echten Seite, dazu Anmelden mit Google (`/konto/google`) und Apple (`/konto/apple`): Der Worker prüft das ID-Token (JWT) gegen die öffentlichen Schlüssel. Die Knöpfe erscheinen erst, wenn in `ki/wrangler.toml` unter `[vars]` `GOOGLE_CLIENT_ID` bzw. `APPLE_SERVICE_ID` eingetragen ist (öffentliche Kennungen, keine Geheimnisse); Apple braucht ein bezahltes Apple-Developer-Konto.

8. **KI-Ausfüllhilfe (nur Testseite):** Knopf „Jetzt ausfüllen“ beim Arbeitsblatt. Die Seite schickt je Seite ein Bild mit roten Nummern [1], [2] … an den freien Schreibstellen (aus `wsSpots`), dazu den gedruckten Text mit denselben Nummern (`kiText`), an den Cloudflare Worker `schriftly-ki` (https://schriftly-ki.schriftly.workers.dev/ausfuellen, Quelltext in `ki/`, Workers AI ohne Schlüssel).
   - **Ablauf (`ki/blatt.js`):** Qwen (`@cf/qwen/qwen3.8-27b`) füllt aus und schreibt dabei zuerst seine Überlegung auf, Gemma (`@cf/google/gemma-4-26b-a4b-it`) antwortet gleichzeitig. Nur Stellen mit verschiedenen Antworten löst Qwen noch einmal; bleibt es unsicher, kommt die Nummer in `pruefen`, und die Seite zeigt das Feld gelb. Die Antwort kommt in zwei JSON-Zeilen (`strom: true`): zuerst Qwens Antworten (`vorlaeufig`), dann das geprüfte Ergebnis. `{NAME}`/`{VORNAME}`/`{NACHNAME}`/`{DATUM}` ersetzt der Browser. **Jede KI-Anfrage braucht `max_tokens` und einen Abbruch:** Am 24.12.2026 hat eine Anfrage ohne enge Grenze die ganze Tagesmenge verbraucht.
   - **Kosten:** rund 300–450 „Neuronen“ je Seite, gratis sind 10000 am Tag (neu um 0 Uhr Weltzeit). Ab `QWEN_BIS` (`ki/wrangler.toml`) füllt nur noch Gemma aus (rund 35 je Seite). Gemini wurde am 23.12.2026 entfernt (die Gratis-Stufe ist für Nutzer in Europa und unter 18 nicht erlaubt); nicht wieder einbauen.
   - Die KI meldet auch übersehene Schreibstellen (`extra`, Bereich 0–1000), die Seite legt dort Felder an. Erkannt werden Schreiblinien (`art` linie/luecke), Kästchen und Tabellenfelder (`kasten`) und Ankreuzfelder (`ankreuzen`, Antwort „X“); dazu ein freiwilliger Wunsch (`hinweis`).
   - **Nur mit Abo (Wunsch der Nutzerin):** Die ganze Arbeitsblatt-Funktion ist gesperrt, bis das Konto `abo` hat (`u:<name>.abo`, geprüft im Worker und in der Seite über `hatAbo()`). Jedes Konto hat **1 Gratis-Blatt** (eine KI-Seite, `u:<name>.probe`; in der Seite `darfBlatt()`), dazu 5× ✨; höchstens 30 Gratis-Seiten je Internetanschluss und Tag. Bezahlen gibt es noch nicht (geplant 4,99 € im Monat); freigeschaltet wird mit einem Code (Secret `ABO_CODE` im Worker, nie ins Repository schreiben). Grenzen am Tag (`ki/statistik.js`): 30 Seiten und 60× ✨ je Konto, 600 gesamt. Hochladen: `npx wrangler deploy` im Ordner `ki` (Token wie bei Regel 7).

9. **Bewertungen (nur Testseite, Wunsch der Nutzerin):** Nach jedem Speichern muss man 1–5 Sterne geben (`sterneFragen()`, das Speichern-Fenster schließt erst danach). Gezählt wird im Worker `schriftly-ki` unter `/bewertung` (`ki/bewertung.js`, Durable Object `Bewertungen`; `localhost` zählt getrennt). Unter den großen Knöpfen steht eine Zeile (`#bw`), ab 1260 px Breite stattdessen links die Note und rechts die Nutzer (`.bwx`): Durchschnitt, Nutzer (Geräte mit mindestens einem Speichern), wie viele bewertet haben (je Gerät zählt die neueste Bewertung); sichtbar ab der ersten Bewertung. Der Hinweis in den Fragen (`#bwFrage`), dass Bewertungen nicht geprüft werden, bleibt stehen (Pflicht nach § 5b UWG). Zahlen nie fälschen.

10. **Statistik-Seite (nur Testseite, Wunsch der Nutzerin):** `statistik.html`, nur mit einem Konto mit `admin: true` (`u:<name>.admin` im KV `KONTO`, nur von Hand gesetzt: das Google-Konto der Nutzerin). Die Seite hat eine **eigene Anmeldung** (Wunsch der Nutzerin): E-Mail `STATISTIK_MAIL` (`ki/wrangler.toml`) + eigenes Passwort, 30 Tage, im Browser unter `schriftlytest.statistik`; Adressen `/konto/statistik` (GET gesetzt?, POST anmelden, PUT Passwort festlegen), Prüfwert des Passworts im Durable Object. Festlegen oder vergessen: einmal mit dem Google-Konto ausweisen. Die normale Anmeldung der Testseite reicht für `/admin/…` nicht. Daten: Durable Object `Statistik` (`ki/statistik.js`), Adressen `/admin/statistik` und `/admin/geld` (Zahlungen; `geldNeu()` ist für eine spätere automatische Eintragung durch den Zahlungsdienst vorbereitet). Die Seite meldet über `melden()` Besuche, gespeicherte Dateien und technische Fehler an `/meldung`: ohne Cookies, ohne Kennung, nur Anzahlen; Besuche der Betreiberin und automatische Tests zählen nicht. Kommt etwas Neues dazu, auch den Datenschutz-Text „Statistik ohne Cookies“ anpassen. Links für Werbung: `?von=tiktok` anhängen. Zahlen nie erfinden (das Beispiel auf der Seite ist als solches beschriftet).

11. **App und Teilen (nur Testseite, Wunsch der Nutzerin):** `manifest.webmanifest` + `icon-*.png` machen die Seite zur App auf dem Startbildschirm (`appZeigen()` zeigt je nach Gerät die Schritte), `teilen()` ist der Knopf „Freunden zeigen“ (nach den Sternen und in der Fußzeile). `vorschau.png` ist das Bild, das WhatsApp & Co. beim Link zeigen. Besuche darüber zählen als `von=app` und `von=freunde`. Bei einer neuen Internetadresse die `og:`-Zeilen in `index.html` anpassen.

## Aufbau

Reines HTML/CSS/JavaScript, kein Build-Schritt, nichts minifizieren.

- `index.html` – **vereinfachte Oberfläche** (Wunsch der Nutzerin: wenig Kram): oben Überschrift, eine Zeile und zwei große Knöpfe „Text schreiben / Arbeitsblatt ausfüllen“; Generator mit nur drei Reitern Text / Schrift / Papier (Feinschliff steckt unter „Mehr Einstellungen“ im Reiter Schrift, `tab-fine` bleibt leer im Code); unten 5 Fragen. Die alten Abschnitte Start, „So geht's“, GoodNotes, eigene Schrift, Apps sind mit `hidden` ausgeblendet, bleiben aber im Code, weil `app.js` sie anspricht. Außerdem Impressum/Datenschutz (Hash-Ansichten `#impressum`, `#datenschutz`, noch mit gelben Platzhaltern), Export-Fenster, Aufnahme-Fenster für die eigene Handschrift.
- `app.js` – alles in einem Block, Abschnitte mit `// ---------- … ----------`:
  - **Zeichen:** `variants()` / `glyph()` holen ein Zeichen; echte Handschriften haben 2 Varianten je Zeichen, eine wird zufällig gewählt.
  - **Papier:** GoodNotes-Vorlagen in A4 (`PAPERS`: liniert schmal/breit, kariert, gepunktet, blanko; `PAPER_COLORS`), Maße in Punkt ab oben links.
  - **Layout:** `layout(o)` → Seiten → Buchstaben → Striche `[[x,y],…]` in mm. Kennt `# Überschrift` (größer, von Hand unterstrichen) und `---` (neue Seite). Zufall per Startwert `seed`, Verwackeln über „Unordentlich“.
  - **PDF:** eigener kleiner PDF-Schreiber `buildPdf()`; Schrift wahlweise als Ink-Anmerkungen (je Buchstabe eine) oder fest.
  - **GoodNotes:** `GN.build()` baut eine `.goodnotes`-Datei (ZIP + Protobuf). Aufbau bewusst identisch zu einer aus GoodNotes exportierten Notiz: `document.info.pb`, `index.search.pb`, `index.notes.pb`, `search/<id>`, `notes/<id>`, `index.events.pb` (Ereignisse 30, 6, 2, 54 je Seite, 105), `thumbnail.jpg`, `index.attachments.pb`, `attachments/<id>` (Papier als unkomprimiertes PDF), `schema.pb`. Striche als Kugelschreiber im „tpl“/bv41-Format. **Getestet: Import klappt auf iPad und iPhone. GoodNotes für Windows/Web nimmt .goodnotes grundsätzlich nicht an** (auch Dateien anderer Seiten nicht). Diesen Teil nur mit gutem Grund ändern und danach auf dem iPad testen lassen.
  - **Speichern:** `saveFile()` – in der Claude-Vorschau über die `downloads`-Fähigkeit (dort ist `.goodnotes` nicht erlaubt → Rückfall auf `.goodnotes.zip`), auf GitHub Pages über Teilen-Menü bzw. normalen Download.
  - **Eigene Handschrift:** `own` (Zeichen) + `ownMeta` (`schriftlytest.schriftMeta`: je Zeichen Zeit der letzten Änderung, dazu das Konto). `kontoSync()` führt Gerät und Konto je Zeichen zusammen (neuer gewinnt, im Dienst als `_z` mitgespeichert); nie wieder einfach das eine mit dem anderen überschreiben, sonst gehen Zeichen verloren. Fehlende Zeichen kommen von „Lena“ (`r_a`) und stehen in den Vorschauen blass. `duenner()` lässt überflüssige Stiftpunkte weg, und `drawInk()` zeichnet in kleinen Stücken: Safari auf dem iPad zeichnet einen einzigen Strich mit sehr vielen Punkten (über 100.000) gar nicht und zeigt dann das alte Bild.
  - **Eigene Handschrift aufnehmen**, **Startseiten-Bilder** (`renderDemos`), **Unterseiten** (`route`).
- `alt.html` + `alt-app.js` – aufbewahrte alte Version der Testseite, eingefroren (ohne Arbeitsblätter); nicht mit `app.js` verbinden.
- `fonts.json` – Schriften. Schlüssel `r_a`…`r_l` = 12 echte Handschriften (UJIpenchars2, CC BY 4.0, aufbereitet von Schriftbot, MIT), `schreib` = Hershey Script, `felix` = EMS Felix (Ersatz für fehlende Zeichen). Format: `{ font: { zeichen: [[vorschub, [x,y,x,y…], …], …] } }`, x-Höhe ≈ 100 Einheiten, y nach unten, Grundlinie 0. Namen der Schriften (Lena, Paul, Emma …) stehen in `FONTS` in `app.js`.
- `apple-touch-icon.png`, Logo als SVG direkt in `index.html`.

## Testen

```bash
node --check app.js
python3 -m http.server 8000   # dann http://localhost:8000 öffnen
```

Nach dem Push die Testseite im Browser prüfen (Konsole ohne Fehler, Vorschau zeigt Handschrift, Export-Knöpfe reagieren).

## Offene Ideen

- **Arbeitsblätter ausfüllen**, in Stufen:
  1. PDF/Foto hochladen, auf eine Stelle tippen, Text eintippen → erscheint dort in Handschrift; Feld verschieben/größer ziehen; GoodNotes-Export mit dem Arbeitsblatt als Papier (Anhang-PDF), Schrift radierbar darüber. **Damit anfangen.**
  2. Schreiblinien, Kästen und Lücken automatisch erkennen und als Felder vorschlagen.
  3. Aufgabennummern erkennen und eingefügte Antworten („1. … 2. …“) automatisch verteilen (schwer; zuverlässig nur mit KI-Server, den GitHub Pages nicht bietet).
- Impressum und Datenschutz ausfüllen (Angaben kommen von der Nutzerin).
