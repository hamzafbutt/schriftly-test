// Konto der TESTSEITE (getrennt von der echten Seite): Benutzername + Passwort, dazu Anmelden mit Google und Apple.
// Hier stehen die Adressen /konto/…; gespeichert wird alles in konten.js (Datenbank nur in der EU).
// Namen von Google-/Apple-Konten: „google:<sub>“ bzw. „apple:<sub>“. E-Mail-Adressen werden nicht gespeichert.
// Die Betreiberin hat admin: true im Konto (nur von Hand gesetzt) und sieht damit statistik.html.
import { fest } from './konten.js';
import { lies, daten, anschluss } from './anfrage.js';
import { sterneSummen } from './bewertung.js';
const ITER = 100000, TAG = 864e5, MAX_FONT = 800_000; // mehr Runden für PBKDF2 erlaubt Cloudflare nicht; eine ganze Schrift braucht rund 90 000 Zeichen
export const GESPERRT = 'Dieses Konto wurde gesperrt. Fragen? Schreib an schriftly@gmail.com.';
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
async function pbkdf2(pw, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(salt), c => c.charCodeAt(0)), iterations: ITER }, key, 256));
}
const sha = async s => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
// zeitkonstanter Vergleich
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const normName = n => String(n || '').normalize('NFC').trim().toLowerCase();
const validName = n => /^[a-z0-9äöüß._-]{3,30}$/.test(n);
const validPw = p => typeof p === 'string' && p.length >= 8 && p.length <= 200;
// Passwörter, die man zuerst ausprobiert: häufige Wörter mit ein paar Zahlen daran, Zahlenreihen und Geburtstage, der eigene Name
const HAEUFIG = new Set('passwort password passwor hallo hallohallo hallodu qwertz qwertzui qwertzuiop qwerty qwertyui qwertyuiop asdfghjk asdfghjkl asdfasdf yxcvbnm abcdefg abcdefgh abcdefghi abcabc abc test testtest tester geheim geheimnis schatz schatzi schatzii ichliebedich ichliebdich iloveyou loveyou liebe fussball fußball football baseball basketball schalke bayern bayernmünchen bayernmuenchen dortmund borussia handball volleyball minecraft fortnite roblox pokemon tiktok instagram snapchat youtube internet computer laptop samsung iphone apple google schriftly goodnotes sommer winter frühling fruehling herbst urlaub ferien weihnachten sonne sonnenschein sunshine princess prinzessin dragon drache monster superman batman starwars master letmein welcome willkommen admin administrator user arschloch scheisse scheiße ficken fickdich michael daniel thomas andreas stefan christian alexander sebastian jennifer jessica nicole sandra schule schuleistdoof hausaufgaben lehrer lehrerin mathe deutsch baum blume katze hund pferd mausi engel hallowelt qwer qwerasdf wasdwasd nichts keinpasswort keins'.split(' '));
const schwach = (p, name) => {
  const t = p.toLowerCase(), wort = t.replace(/^[\d\W_]+|[\d\W_]+$/g, '');
  return new Set(t).size < 4 || /^\d{8,11}$/.test(t) || t.length < 14 && (HAEUFIG.has(wort) || HAEUFIG.has(t)) || /^1q2w3e|^1qay2wsx|^q1w2e3/.test(t) || name.length > 3 && t.replace(name, '').length < 5;
};
const ZU_LEICHT = 'Dieses Passwort errät man zu leicht. Nimm am besten drei Wörter, die nicht zusammengehören.';
// Notfall-Code: 4×4 Zeichen ohne leicht verwechselbare (0/O, 1/I/L)
const recoveryCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const r = rand(16); return [...r].map((v, i) => (i && i % 4 === 0 ? '-' : '') + A[v % A.length]).join(''); };
const LEER_SALZ = 'AAAAAAAAAAAAAAAAAAAAAA=='; // zum Mitrechnen, wenn es ein Konto nicht gibt
const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 60);

// ---- Anmelden mit Google / Apple: ID-Token (JWT) prüfen ----
const JWKS = { google: 'https://www.googleapis.com/oauth2/v3/certs', apple: 'https://appleid.apple.com/auth/keys' };
const ISS = { google: ['accounts.google.com', 'https://accounts.google.com'], apple: ['https://appleid.apple.com'] };
const keyCache = {};
const b64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
async function verifyJwt(token, prov, aud) {
  const [h, p, sig] = String(token || '').split('.');
  if (!h || !p || !sig) return null;
  let head, pay, sg; try { const dec = s => JSON.parse(new TextDecoder().decode(b64url(s))); head = dec(h); pay = dec(p); sg = b64url(sig); } catch { return null; }
  if (head?.alg !== 'RS256' || !pay) return null;
  // Schlüssel von Google/Apple höchstens einmal in der Minute neu holen, auch wenn jemand erfundene Kennungen schickt
  let ks = keyCache[prov];
  if (!ks || Date.now() - ks.t > 3600e3 || !ks.k.some(k => k.kid === head.kid) && Date.now() - ks.t > 60000) { const r = await fetch(JWKS[prov]); ks = keyCache[prov] = { t: Date.now(), k: (await r.json()).keys || [] }; }
  const jwk = ks.k.find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sg, enc.encode(h + '.' + p))) return null;
  const auds = Array.isArray(pay.aud) ? pay.aud : [pay.aud];
  if (!ISS[prov].includes(pay.iss) || !auds.includes(aud) || !(pay.exp * 1000 > Date.now() - 60000) || !pay.sub) return null;
  return pay;
}

const schluessel = req => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
// Neue Anmeldung: Das Gerät bekommt den Schlüssel, gespeichert wird nur sein Prüfwert
const neueSitzung = async (v = {}, dauer = 90 * TAG) => { const token = b64(rand(32)); return { token, sitzung: { h: await sha(token), bis: Date.now() + dauer, v } }; };
// Abo aktiv? x = Codes und Sperren aus konten.js: Ein gesperrter Code wirkt sofort
// u.abo.art 'gratis' und 'code' sagen nur, woher es einmal kam: Bei Codes zählt allein, ob einer davon für dieses Konto noch gilt.
// Alles andere als ein bezahltes Abo ergibt keins, auch ein unvollständiger Eintrag nicht.
const aboAktiv = (u, x) => u.admin === true || x.code || u.abo?.art === 'stripe';
// Wer fragt an, und hat das Konto ein Abo? (auch für die KI im Worker)
export async function nutzer(req, env) {
  const t = schluessel(req); if (t.length < 20 || t.length > 100) return null;
  const s = await fest(env).sitzung(await sha(t)); if (!s) return null;
  const { u } = s, admin = u.admin === true;
  // extra: Anmeldung nur für statistik.html (oder der kurze Nachweis dafür). Mit ihr geht sonst nichts.
  return { name: s.name, u, abo: aboAktiv(u, s), probe: !!u.probe, admin, gesperrt: s.gesperrt && !admin, statistik: s.statistik || 0, nachweis: s.nachweis || 0, extra: !!(s.statistik || s.nachweis) };
}
// Gratis-Blatt als verbraucht merken
export async function probeWeg(env, name) { const u = await fest(env).konto(name); if (u && !u.probe) { await fest(env).aendern(name, { probe: Date.now() }); return true; } }
// zaehl({ … }): Zähler für die Statistik (neue Konten, Freischaltungen)
export async function konto(req, env, path, json, fail, zaehl, st) {
    const K = fest(env), body = () => daten(req), wege = req.method + ' ' + path;
    const ip = anschluss(req), bremse = (k, n = 1, o = {}) => st.bremse({ ip, k, n, ...o });
    const PW_OFT = { max: 40, eng: 10 }; // je Konto und Anschluss 10 falsche in 15 Minuten, je Konto 40: So kann niemand ein fremdes Konto einfach aussperren
    const ZU_OFT = 'Zu viele Versuche. Bitte warte 15 Minuten.';
    // neues Passwort und neuer Notfall-Code (der alte ist damit verbraucht); alle bisherigen Anmeldungen enden
    const passwortNeu = async (name, passwort) => {
      const code = recoveryCode(), salt = b64(rand(16)), rsalt = b64(rand(16)), { token, sitzung } = await neueSitzung();
      await K.passwort({ name, neu: { salt, hash: await pbkdf2(passwort, salt), rsalt, rhash: await pbkdf2(normCode(code), rsalt) }, sitzung });
      return json({ name, token, notfallcode: code });
    };
    try {
      if (wege === 'POST /registrieren') {
        const { name: raw, passwort } = await body(), name = normName(raw);
        if (!validName(name)) return fail('Der Benutzername braucht 3 bis 30 Zeichen: Buchstaben, Zahlen, Punkt, Strich.');
        if (!validPw(passwort)) return fail('Das Passwort braucht mindestens 8 Zeichen.');
        if (schwach(passwort, name)) return fail(ZU_LEICHT);
        const weg = 'Diesen Benutzernamen gibt es schon. Such dir bitte einen anderen aus.';
        if (await bremse('neu|' + ip, 1, { max: 40 })) return fail('Von diesem Internetanschluss wurden gerade viele Konten angelegt. Bitte versuch es in 15 Minuten wieder.', 429);
        if (await K.konto(name)) return fail(weg, 409);
        if (await bremse('neutag|' + ip, 1, { max: 120, tag: true })) return fail('Von diesem Internetanschluss wurden heute schon sehr viele Konten angelegt. Versuch es mit einem anderen Netz oder morgen wieder.', 429);
        const code = recoveryCode(), salt = b64(rand(16)), rsalt = b64(rand(16)), { token, sitzung } = await neueSitzung();
        const u = { salt, hash: await pbkdf2(passwort, salt), rsalt, rhash: await pbkdf2(normCode(code), rsalt), created: Date.now() };
        if (!await K.neu({ name, u, sitzung })) return fail(weg, 409); // auch wenn zwei gleichzeitig denselben Namen wollen, bekommt ihn nur einer
        zaehl({ 'konto:neu': 1 });
        return json({ name, token, notfallcode: code });
      }
      if (wege === 'POST /anmelden') {
        const { name: raw, passwort } = await body(), name = normName(raw), falsch = 'Benutzername oder Passwort stimmt nicht.';
        if (!validName(name) || typeof passwort !== 'string' || passwort.length > 200) return fail(falsch, 401);
        if (await bremse('pw|' + name, 1, PW_OFT)) return fail(ZU_OFT, 429);
        const u = await K.konto(name), passt = same(await pbkdf2(passwort, u?.salt || LEER_SALZ), u?.hash || ''); // immer rechnen: Die Dauer verrät sonst, ob es den Namen gibt
        if (!u || !passt) return fail(falsch, 401);
        await bremse('pw|' + name, -1, PW_OFT);
        if ((await K.stand(name)).gesperrt) return fail(GESPERRT, 403);
        const { token, sitzung } = await neueSitzung();
        return await K.einloggen({ name, sitzung }) ? json({ name, token }) : fail(ZU_OFT, 429);
      }
      if (wege === 'POST /zuruecksetzen') {
        const { name: raw, notfallcode, passwort } = await body(), name = normName(raw), falsch = 'Benutzername oder Notfall-Code stimmt nicht.';
        if (!validPw(passwort)) return fail('Das neue Passwort braucht mindestens 8 Zeichen.');
        if (!validName(name)) return fail(falsch, 401);
        if (schwach(passwort, name)) return fail(ZU_LEICHT);
        if (await bremse('pw|' + name, 1, PW_OFT)) return fail(ZU_OFT, 429);
        const u = await K.konto(name), passt = same(await pbkdf2(normCode(notfallcode), u?.rsalt || LEER_SALZ), u?.rhash || '');
        if (!u || !passt) return fail(falsch, 401);
        await bremse('pw|' + name, -1, PW_OFT);
        if ((await K.stand(name)).gesperrt) return fail(GESPERRT, 403);
        return passwortNeu(name, passwort);
      }
      if (wege === 'GET /config') return json({ google: env.GOOGLE_CLIENT_ID || null, apple: env.APPLE_SERVICE_ID || null });
      if (wege === 'POST /google' || wege === 'POST /apple') {
        const prov = path.slice(1), aud = prov === 'google' ? env.GOOGLE_CLIENT_ID : env.APPLE_SERVICE_ID;
        if (!aud) return fail(`Anmelden mit ${prov === 'google' ? 'Google' : 'Apple'} ist noch nicht eingerichtet.`, 503);
        const { token: idToken, vorname, statistik } = await body(), pay = await verifyJwt(idToken, prov, aud);
        if (!pay) return fail('Die Anmeldung hat nicht geklappt. Bitte nochmal versuchen.', 401);
        const name = prov + ':' + pay.sub, da = await K.konto(name);
        // Passwort der Statistik-Seite festlegen: Hier weist sich die Betreiberin nur aus (15 Minuten gültig). Legt nie ein Konto an.
        if (statistik) {
          if (da?.admin !== true) return fail('Dieses Google-Konto darf die Statistik nicht sehen. Nimm das Konto, mit dem du dich auch bei Schriftly anmeldest.', 403);
          const { token, sitzung } = await neueSitzung({ nachweis: Date.now() }, 900e3); await K.anmelden({ name, sitzung });
          return json({ mail: env.STATISTIK_MAIL, nachweis: token });
        }
        if (da && !da.admin && (await K.stand(name)).gesperrt) return fail(GESPERRT, 403);
        const { token, sitzung } = await neueSitzung(), r = await K.mitAnbieter({ name, via: prov, anzeige: String(pay.given_name || pay.name || vorname || '').replace(/\s+/g, ' ').trim().slice(0, 60), sitzung });
        if (!r) return fail(ZU_OFT, 429);
        if (r.neu) zaehl({ 'konto:neu': 1 });
        return json({ name, anzeige: r.anzeige, token });
      }
      // ---- Eigene Anmeldung der Statistik-Seite: E-Mail + Passwort (getrennt von allen Konten) ----
      const zurStatistik = async (name, seit) => { const { token, sitzung } = await neueSitzung({ statistik: Math.max(Date.now(), seit) }, 30 * TAG); return await K.anmelden({ name, sitzung }) ? json({ token }) : fail('Bitte lege das Passwort neu fest.', 409); };
      if (wege === 'GET /statistik') return json({ gesetzt: !!await st.zugang() });
      if (wege === 'POST /statistik') {
        const { mail, passwort } = await body(), falsch = 'E-Mail oder Passwort stimmt nicht.';
        if (typeof mail !== 'string' || typeof passwort !== 'string' || passwort.length > 200) return fail(falsch, 401);
        const { gesperrt, zugang: z } = await st.zugangVersuch({ ip });
        if (gesperrt) return fail('Zu viele falsche Versuche. Morgen geht es wieder, oder du legst ein neues Passwort fest.', 429);
        if (!z) return fail('Es ist noch kein Passwort festgelegt.', 409);
        const passt = same(await pbkdf2(passwort, z.salt), z.hash); // immer rechnen, damit die Dauer nichts über die E-Mail verrät
        if (!passt || mail.trim().toLowerCase() !== env.STATISTIK_MAIL) return fail(falsch, 401);
        await st.zugangVersuch({ ip, richtig: true });
        return zurStatistik(z.name, z.seit);
      }
      const wer = await nutzer(req, env), name = wer?.name;
      if (wege === 'PUT /statistik') {
        if (!wer?.admin || !(Date.now() - wer.nachweis < 900000)) return fail('Bitte weise dich noch einmal mit Google aus.', 401);
        const { passwort } = await body();
        if (typeof passwort !== 'string' || passwort.length < 10 || passwort.length > 200) return fail('Das Passwort braucht mindestens 10 Zeichen.');
        if (schwach(passwort, 'schriftly')) return fail(ZU_LEICHT);
        const salt = b64(rand(16));
        const seit = await st.zugangSetzen({ name, salt, hash: await pbkdf2(passwort, salt) }); // ältere Anmeldungen der Statistik-Seite gelten damit nicht mehr
        await K.abmelden(await sha(schluessel(req)));
        return zurStatistik(name, seit);
      }
      if (!wer) return fail('Bitte melde dich an.', 401);
      if (wege === 'POST /abmelden') { await K.abmelden(await sha(schluessel(req))); return json({ ok: true }); }
      if (wer.extra) return fail('Bitte melde dich an.', 401);
      if (wer.gesperrt) return fail(GESPERRT, 401); // die Seite meldet sich damit ab
      if (wege === 'GET /schrift') { const u = wer.u; return json({ name, anzeige: u.anzeige || name, abo: wer.abo, probe: wer.probe, ...(wer.admin ? { admin: true } : {}), schrift: JSON.parse(await K.schrift(name)) }); }
      if (wege === 'PUT /schrift') {
        const text = await lies(req, 2 * MAX_FONT); let data; try { data = JSON.parse(text); } catch { }
        if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('Ungültige Daten.');
        const r = await K.schriftSpeichern(name, text, MAX_FONT);
        return r === 'ok' ? json({ ok: true }) : r === 'gross' ? fail('Die Schrift ist zu groß.', 413) : r === 'oft' ? fail('Das war sehr oft hintereinander. Bitte warte kurz.', 429) : fail('Bitte melde dich an.', 401);
      }
      // Passwort ändern (nur Konten mit Benutzername): Alle anderen Geräte werden dabei abgemeldet
      if (wege === 'POST /passwort') {
        if (wer.u.via) return fail('Dieses Konto meldet sich mit Google oder Apple an und hat kein eigenes Passwort.');
        const { alt, passwort } = await body();
        if (!validPw(passwort)) return fail('Das neue Passwort braucht mindestens 8 Zeichen.');
        if (schwach(passwort, name)) return fail(ZU_LEICHT);
        if (typeof alt !== 'string' || alt.length > 200) return fail('Das bisherige Passwort stimmt nicht.', 403);
        if (await bremse('pw|' + name, 1, PW_OFT)) return fail(ZU_OFT, 429);
        const u = await K.konto(name);
        if (!u || !same(await pbkdf2(alt, u.salt), u.hash)) return fail('Das bisherige Passwort stimmt nicht.', 403);
        await bremse('pw|' + name, -1, PW_OFT);
        return passwortNeu(name, passwort);
      }
      // Alle anderen Geräte abmelden; dieses bekommt einen neuen Schlüssel
      if (wege === 'POST /ueberall') { const { token, sitzung } = await neueSitzung(); await K.ueberall({ name, sitzung }); return json({ token }); }
      // Abo freischalten: mit einem Gratis-Code von statistik.html oder dem Test-Code (Secret ABO_CODE im Worker, nicht im Repository)
      if (wege === 'POST /abo') {
        if (await bremse('abo|' + name)) return fail(ZU_OFT, 429);
        const code = normCode((await body()).code), soll = normCode(env.ABO_CODE), test = soll.length >= 12 && same(await sha(code), await sha(soll));
        const r = await K.einloesen({ konto: name, code, test });
        if (r.fehler) return fail(r.fehler, 403);
        await bremse('abo|' + name, -1);
        if (r.neu) zaehl({ 'abo:code': 1 });
        return json({ abo: true, token: schluessel(req) });
      }
      // Gratis-Blatt ohne KI ausgefüllt und gespeichert: zählt auch
      if (wege === 'POST /probe') { if (await probeWeg(env, name)) zaehl({ probe: 1 }); return json({ probe: true }); }
      // Lernzettel speichern: GET = wie viele sind noch gratis, POST { id } = einer wurde gespeichert
      if (wege === 'GET /zettel' || wege === 'POST /zettel') {
        if (wer.abo) return json({ abo: true });
        const id = req.method === 'POST' ? String((await body()).id || '') : '';
        if (req.method === 'POST' && !/^[a-z0-9]{8,40}$/.test(id)) return fail('Ungültige Anfrage.');
        return json(await K.zettel({ konto: name, id }));
      }
      if (wege === 'DELETE /konto') {
        const r = await K.weg(name);
        if (r) await sterneSummen(env).aendern({ vorher: r.sterne, zurueck: r.alt, nutzer: r.nutzer ? -1 : 0 }); // die Bewertung verschwindet mit
        await Promise.all(['u:', 'h:'].map(p => env.KONTO.delete(p + name))).catch(() => { }); // Kopie aus der Zeit vor konten.js
        zaehl({ 'konto:weg': 1 });
        return json({ ok: true });
      }
      return fail('Unbekannte Adresse.', 404);
    } catch (e) {
      if (e.status) return fail(e.message, e.status);
      console.log('konto', path, e.message);
      await st.fehlerText({ netz: ip, wer: ip, t: `Konto ${path}: ${String(e.message).slice(0, 120)}` }).catch(() => { }); // steht dann auf der Statistik-Seite
      return fail('Das hat gerade nicht geklappt. Bitte tippe noch einmal.', 500);
    }
}
