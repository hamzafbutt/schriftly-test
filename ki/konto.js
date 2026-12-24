// Konto der TESTSEITE (getrennt von der echten Seite): Benutzername + Passwort, dazu Anmelden mit Google und Apple.
// KV „KONTO“ (eigener Speicher nur für die Testseite):
//   (jeder Eintrag u:<name> kann zusätzlich haben: abo: { seit, art } = Arbeitsblätter frei; probe: Zeitpunkt = Gratis-Blatt verbraucht;
//    admin: true = Betreiberin, sieht statistik.html). Immer mit putKonto() speichern: Die Kurzangaben für die Konten-Liste gehen mit.
//   u:<name>   → { salt, hash, rsalt, rhash, created }  bzw. { via: 'google'|'apple', email, anzeige, created }
//   s:<sha256> → <name>  (Sitzung, 90 Tage);  h:<name> → eigene Handschrift;  f:<name> → Fehlversuche
// Namen von Google-/Apple-Konten: „google:<sub>“ bzw. „apple:<sub>“.
import { kontoInfo } from './statistik.js';
const ITER = 100000, SESSION_TTL = 90 * 24 * 3600, MAX_FONT = 1_500_000, MAX_FAIL = 10;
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
const normName = n => String(n || '').trim().toLowerCase();
const validName = n => /^[a-z0-9äöüß._-]{3,30}$/.test(n);
const validPw = p => typeof p === 'string' && p.length >= 8 && p.length <= 200;
// Notfall-Code: 4×4 Zeichen ohne leicht verwechselbare (0/O, 1/I/L)
const recoveryCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const r = rand(16); return [...r].map((v, i) => (i && i % 4 === 0 ? '-' : '') + A[v % A.length]).join(''); };
const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');


// ---- Anmelden mit Google / Apple: ID-Token (JWT) prüfen ----
const JWKS = { google: 'https://www.googleapis.com/oauth2/v3/certs', apple: 'https://appleid.apple.com/auth/keys' };
const ISS = { google: ['accounts.google.com', 'https://accounts.google.com'], apple: ['https://appleid.apple.com'] };
const keyCache = {};
const b64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
async function verifyJwt(token, prov, aud) {
  const [h, p, sig] = String(token || '').split('.');
  if (!h || !p || !sig) return null;
  const dec = s => JSON.parse(new TextDecoder().decode(b64url(s)));
  const head = dec(h), pay = dec(p);
  if (head.alg !== 'RS256') return null;
  let ks = keyCache[prov];
  if (!ks || Date.now() - ks.t > 3600e3 || !ks.k.some(k => k.kid === head.kid)) { const r = await fetch(JWKS[prov]); ks = keyCache[prov] = { t: Date.now(), k: (await r.json()).keys || [] }; }
  const jwk = ks.k.find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(sig), enc.encode(h + '.' + p))) return null;
  const auds = Array.isArray(pay.aud) ? pay.aud : [pay.aud];
  if (!ISS[prov].includes(pay.iss) || !auds.includes(aud) || !(pay.exp * 1000 > Date.now() - 60000) || !pay.sub) return null;
  return pay;
}

const putKonto = (env, name, u) => env.KONTO.put('u:' + name, JSON.stringify(u), { metadata: kontoInfo(name, u) });
// Wer fragt an, und hat das Konto ein Abo? (für die KI im Worker)
export async function nutzer(req, env) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { value: name, metadata } = t.length < 20 ? {} : await env.KONTO.getWithMetadata('s:' + await sha(t));
  const u = name && JSON.parse(await env.KONTO.get('u:' + name) || 'null');
  // Der Speicher (KV) zeigt Änderungen bis zu einer Minute verzögert – kurz nach dem Freischalten zählt der Vermerk an der neuen Sitzung
  return u ? { name, abo: !!u.abo || Date.now() - (metadata?.abo || 0) < 300000, probe: !!u.probe, admin: u.admin === true, statistik: metadata?.statistik || 0 } : null;
}
// Gratis-Blatt als verbraucht merken
export async function probeWeg(env, name) {
  const u = JSON.parse(await env.KONTO.get('u:' + name) || 'null');
  if (u && !u.probe) { u.probe = Date.now(); await putKonto(env, name, u); return true; }
}
// zaehl({ … }): Zähler für die Statistik (neue Konten, Freischaltungen)
export async function konto(req, env, path, json, fail, zaehl, st) {
    const KV = env.KONTO;
    const body = async () => { try { return await req.json(); } catch { return {}; } };
    const session = async () => {
      const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      if (t.length < 20) return null;
      const n = await KV.get('s:' + await sha(t));
      return n && await KV.get('u:' + n) ? n : null;
    };
    const newSession = async (name, metadata, expirationTtl = SESSION_TTL) => { const t = b64(rand(32)); await KV.put('s:' + await sha(t), name, { expirationTtl, metadata }); return t; };
    const tooMany = async name => +(await KV.get('f:' + name) || 0) >= MAX_FAIL;
    const failed = async name => { const n = +(await KV.get('f:' + name) || 0) + 1; await KV.put('f:' + name, String(n), { expirationTtl: 900 }); };

    try {
      if (path === '/registrieren' && req.method === 'POST') {
        const { name: raw, passwort } = await body(), name = normName(raw);
        if (!validName(name)) return fail('Der Benutzername braucht 3 bis 30 Zeichen: Buchstaben, Zahlen, Punkt, Strich.');
        if (!validPw(passwort)) return fail('Das Passwort braucht mindestens 8 Zeichen.');
        if (await KV.get('u:' + name)) return fail('Diesen Benutzernamen gibt es schon. Such dir bitte einen anderen aus.', 409);
        const code = recoveryCode(), salt = b64(rand(16)), rsalt = b64(rand(16));
        await putKonto(env, name, { salt, hash: await pbkdf2(passwort, salt), rsalt, rhash: await pbkdf2(normCode(code), rsalt), created: Date.now() });
        zaehl({ 'konto:neu': 1 });
        return json({ name, token: await newSession(name), notfallcode: code });
      }
      if (path === '/anmelden' && req.method === 'POST') {
        const { name: raw, passwort } = await body(), name = normName(raw);
        if (!validName(name) || typeof passwort !== 'string') return fail('Benutzername oder Passwort stimmt nicht.', 401);
        if (await tooMany(name)) return fail('Zu viele Versuche. Bitte warte 15 Minuten.', 429);
        const u = JSON.parse(await KV.get('u:' + name) || 'null');
        if (!u || !same(await pbkdf2(passwort, u.salt), u.hash)) { await failed(name); return fail('Benutzername oder Passwort stimmt nicht.', 401); }
        return json({ name, token: await newSession(name) });
      }
      if (path === '/zuruecksetzen' && req.method === 'POST') {
        const { name: raw, notfallcode, passwort } = await body(), name = normName(raw);
        if (!validPw(passwort)) return fail('Das neue Passwort braucht mindestens 8 Zeichen.');
        if (!validName(name) || await tooMany(name)) return fail('Benutzername oder Notfall-Code stimmt nicht.', 401);
        const u = JSON.parse(await KV.get('u:' + name) || 'null');
        if (!u || !same(await pbkdf2(normCode(notfallcode), u.rsalt), u.rhash)) { await failed(name); return fail('Benutzername oder Notfall-Code stimmt nicht.', 401); }
        // neues Passwort und neuer Notfall-Code (der alte ist damit verbraucht)
        const code = recoveryCode(); u.salt = b64(rand(16)); u.hash = await pbkdf2(passwort, u.salt); u.rsalt = b64(rand(16)); u.rhash = await pbkdf2(normCode(code), u.rsalt);
        await putKonto(env, name, u);
        return json({ name, token: await newSession(name), notfallcode: code });
      }
      if (path === '/config' && req.method === 'GET') return json({ google: env.GOOGLE_CLIENT_ID || null, apple: env.APPLE_SERVICE_ID || null });
      if ((path === '/google' || path === '/apple') && req.method === 'POST') {
        const prov = path.slice(1), aud = prov === 'google' ? env.GOOGLE_CLIENT_ID : env.APPLE_SERVICE_ID;
        if (!aud) return fail(`Anmelden mit ${prov === 'google' ? 'Google' : 'Apple'} ist noch nicht eingerichtet.`, 503);
        const { token, vorname, statistik } = await body();
        const pay = await verifyJwt(token, prov, aud);
        if (!pay) return fail('Die Anmeldung hat nicht geklappt. Bitte nochmal versuchen.', 401);
        const name = prov + ':' + pay.sub;
        const da = JSON.parse(await KV.get('u:' + name) || 'null');
        // Passwort der Statistik-Seite festlegen: Hier weist sich die Betreiberin nur aus (15 Minuten gültig). Legt nie ein Konto an.
        if (statistik) return da?.admin === true ? json({ mail: env.STATISTIK_MAIL, nachweis: await newSession(name, { nachweis: Date.now() }, 900) }) : fail('Dieses Google-Konto darf die Statistik nicht sehen. Nimm das Konto, mit dem du dich auch bei Schriftly anmeldest.', 403);
        const u = da || { via: prov, created: Date.now() };
        u.email = pay.email || u.email || '';
        u.anzeige = String(pay.given_name || pay.name || vorname || u.anzeige || u.email || (prov === 'google' ? 'Google-Konto' : 'Apple-Konto')).slice(0, 60);
        await putKonto(env, name, u);
        if (!da) zaehl({ 'konto:neu': 1 });
        return json({ name, anzeige: u.anzeige, token: await newSession(name) });
      }
      // ---- Eigene Anmeldung der Statistik-Seite: E-Mail + Passwort (getrennt von allen Konten) ----
      if (path === '/statistik' && req.method === 'GET') return json({ gesetzt: !!await st.zugang() });
      if (path === '/statistik' && req.method === 'POST') {
        const { mail, passwort } = await body(), ip = req.headers.get('CF-Connecting-IP') || '?', falsch = 'E-Mail oder Passwort stimmt nicht.';
        if (typeof mail !== 'string' || typeof passwort !== 'string' || passwort.length > 200) return fail(falsch, 401);
        const { gesperrt, zugang: z } = await st.zugangVersuch({ ip });
        if (gesperrt) return fail('Zu viele falsche Versuche. Morgen geht es wieder, oder du legst ein neues Passwort fest.', 429);
        if (!z) return fail('Es ist noch kein Passwort festgelegt.', 409);
        const passt = same(await pbkdf2(passwort, z.salt), z.hash); // immer rechnen, damit die Dauer nichts über die E-Mail verrät
        if (!passt || mail.trim().toLowerCase() !== env.STATISTIK_MAIL) return fail(falsch, 401);
        await st.zugangVersuch({ ip, richtig: true });
        return json({ token: await newSession(z.name, { statistik: Math.max(Date.now(), z.seit) }, 30 * 86400) });
      }
      if (path === '/statistik' && req.method === 'PUT') {
        const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), s = 's:' + await sha(t), { value: wer, metadata } = await KV.getWithMetadata(s), wer2 = await nutzer(req, env);
        if (!wer || !wer2?.admin || !(Date.now() - metadata?.nachweis < 900000)) return fail('Bitte weise dich noch einmal mit Google aus.', 401);
        const { passwort } = await body();
        if (typeof passwort !== 'string' || passwort.length < 10 || passwort.length > 200) return fail('Das Passwort braucht mindestens 10 Zeichen.');
        const salt = b64(rand(16));
        const seit = await st.zugangSetzen({ name: wer, salt, hash: await pbkdf2(passwort, salt) }); // ältere Anmeldungen der Statistik-Seite gelten damit nicht mehr
        await KV.delete(s);
        return json({ token: await newSession(wer, { statistik: Math.max(Date.now(), seit) }, 30 * 86400) });
      }
      const name = await session();
      if (!name) return fail('Bitte melde dich an.', 401);
      if (path === '/schrift' && req.method === 'GET') { const u = JSON.parse(await KV.get('u:' + name) || '{}'); return json({ name, anzeige: u.anzeige || name, abo: !!u.abo, probe: !!u.probe, ...(u.admin ? { admin: true } : {}), schrift: JSON.parse(await KV.get('h:' + name) || 'null') }); }
      if (path === '/schrift' && req.method === 'PUT') {
        const text = await req.text();
        if (text.length > MAX_FONT) return fail('Die Schrift ist zu groß.', 413);
        let data; try { data = JSON.parse(text); } catch { return fail('Ungültige Daten.'); }
        if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('Ungültige Daten.');
        await KV.put('h:' + name, JSON.stringify(data));
        return json({ ok: true });
      }
      // Abo freischalten: bis es eine Bezahlung gibt, mit einem Code (Secret ABO_CODE im Worker, nicht im Repository)
      if (path === '/abo' && req.method === 'POST') {
        if (await tooMany('abo:' + name)) return fail('Zu viele Versuche. Bitte warte 15 Minuten.', 429);
        const code = normCode((await body()).code), soll = normCode(env.ABO_CODE);
        if (soll.length < 12 || !same(await sha(code), await sha(soll))) { await failed('abo:' + name); return fail('Der Code stimmt nicht.', 403); }
        const u = JSON.parse(await KV.get('u:' + name) || '{}');
        if (!u.abo) zaehl({ 'abo:code': 1 });
        u.abo = { seit: Date.now(), art: 'code' };
        await putKonto(env, name, u);
        return json({ abo: true, token: await newSession(name, { abo: Date.now() }) });
      }
      // Gratis-Blatt ohne KI ausgefüllt und gespeichert: zählt auch
      if (path === '/probe' && req.method === 'POST') { if (await probeWeg(env, name)) zaehl({ probe: 1 }); return json({ probe: true }); }
      if (path === '/abmelden' && req.method === 'POST') {
        const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
        await KV.delete('s:' + await sha(t));
        return json({ ok: true });
      }
      if (path === '/konto' && req.method === 'DELETE') {
        const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
        await Promise.all([KV.delete('u:' + name), KV.delete('h:' + name), KV.delete('s:' + await sha(t))]);
        zaehl({ 'konto:weg': 1 });
        return json({ ok: true });
      }
      return fail('Unbekannte Adresse.', 404);
    } catch (e) {
      return fail('Fehler im Dienst. Bitte später nochmal versuchen.', 500);
    }
}
