// Navegador para las pruebas: Supabase simulado (las páginas llaman a *.supabase.co), la librería de
// Supabase servida desde node_modules, sin tipografías ni nada de afuera. Junta errores de consola.
const path = require("path"), fs = require("fs");
const { atender } = require("./supa.cjs");
const SUPA_JS = fs.readFileSync(path.join(__dirname, "..", "node_modules/@supabase/supabase-js/dist/umd/supabase.js"), "utf8");

async function contexto(browser, s, { vp = { width: 1366, height: 900 }, storage = [], movil } = {}) {
  const esMovil = movil != null ? movil : vp.width < 500;
  const ctx = await browser.newContext({ viewport: vp, isMobile: esMovil, hasTouch: esMovil, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires",
    storageState: { cookies: [], origins: storage.length ? [{ origin: s.base, localStorage: storage }] : [] } });
  await ctx.route("**/*", async (rt) => {
    const req = rt.request(); const u = new URL(req.url());
    if (u.hostname === "localhost") return rt.continue();
    if (/\.supabase\.co$/.test(u.hostname)) {
      const h = await req.allHeaders();
      const r = await atender(s.db, { method: req.method(), url: req.url(), headers: h, body: req.postData() || "" });
      return rt.fulfill({ status: r.status, headers: r.headers, body: r.body });
    }
    if (u.hostname === "cdn.jsdelivr.net" && /supabase-js/.test(u.pathname)) return rt.fulfill({ status: 200, contentType: "text/javascript", body: SUPA_JS });
    if (/fonts\.(googleapis|gstatic)\.com/.test(u.hostname)) return rt.fulfill({ status: 200, contentType: "text/css", body: "" });
    return rt.abort();
  });
  return ctx;
}
function vigilar(page, errores, etiqueta) {
  page.on("pageerror", (e) => errores.push({ donde: etiqueta(), texto: "pageerror: " + String(e.message).slice(0, 300) }));
  page.on("console", (m) => { if (m.type() === "error") { const t = m.text(); if (!/favicon|Failed to load resource|net::ERR|ERR_FAILED/.test(t)) errores.push({ donde: etiqueta(), texto: t.slice(0, 300) }); } });
  page.on("dialog", (d) => d.accept().catch(() => {}));
}
module.exports = { contexto, vigilar };
