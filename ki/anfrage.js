// Anfragen sicher lesen. Größer als max wird gar nicht erst eingelesen: Sonst könnte jeder den Dienst mit riesigen Paketen verstopfen.
export async function lies(req, max = 20000) {
  const zuGross = () => Object.assign(new Error('Das ist zu groß.'), { status: 413 });
  if (+req.headers.get('Content-Length') > max) throw zuGross();
  const teile = []; let n = 0;
  if (req.body) for await (const t of req.body) { n += t.length; if (n > max) throw zuGross(); teile.push(t); }
  const alles = new Uint8Array(n); let o = 0; for (const t of teile) { alles.set(t, o); o += t.length; }
  return new TextDecoder().decode(alles);
}
// Immer ein Objekt, auch wenn Unsinn ankommt
export async function daten(req, max) { const t = await lies(req, max); try { const d = JSON.parse(t); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; } }
// Internetanschluss für die Grenzen gegen Missbrauch. Mit IPv6 hat jeder Anschluss unzählige Adressen: Es zählt nur der Teil, der für alle gleich ist (/64)
export function anschluss(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '?'; if (!ip.includes(':')) return ip;
  const [a, b] = ip.split('::'), t = s => s ? s.split(':') : [], l = t(a), r = t(b);
  return [...l, ...Array(Math.max(0, b === undefined ? 0 : 8 - l.length - r.length)).fill('0'), ...r].slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':');
}
