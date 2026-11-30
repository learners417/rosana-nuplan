// Todas las páginas cargan sin pedir archivos que no existen ni errores, y las rutas de vercel.json hacen lo que deben.
const path = require("path");
const { chromium } = require("playwright");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
const { levantar } = require("./lib/sitio.cjs");
const { crearDB } = require("./lib/supa.cjs");
const { contexto, vigilar } = require("./lib/nav.cjs");
const T = require("./lib/chequeo.cjs").nuevo("H1 páginas y rutas");
const { ch } = T;
(async () => {
  const s = await levantar({ raiz: RAIZ, db: crearDB({ forms: [] }), puerto: 8891 });
  T.flujo("RUTAS");
  const st = async (p) => { const r = await fetch(s.base + p, { redirect: "manual" }); return { st: r.status, loc: r.headers.get("location") }; };
  let r = await st("/"); ch("«/» lleva a NuPlan", r.st >= 300 && r.st < 400 && r.loc === "/herramientas/", r);
  r = await st("/empresas"); ch("«/empresas» lleva a NuPlan", r.loc === "/herramientas/", r);
  r = await st("/respaldo-empresas"); ch("la app anterior ya no está", r.st === 404, r);
  r = await st("/public/form/feria-ml"); ch("los QR de los formularios abren el formulario", r.st === 200, r);
  const browser = await chromium.launch(); const errores = [];
  T.flujo("PAGINAS");
  for (const p of ["/herramientas/", "/mi-plan/", "/public/form/feria-ml", "/barca/", "/zona-de-equilibrio/", "/parte-glotona/", "/menu-de-palabras/", "/registro/"]) {
    const ctx = await contexto(browser, s, { vp: { width: 390, height: 844 } }); const page = await ctx.newPage(); vigilar(page, errores, () => p);
    const faltan = []; page.on("response", (x) => { const u = new URL(x.url()); if (u.hostname === "localhost" && x.status() === 404) faltan.push(u.pathname); });
    const res = await page.goto(s.base + p, { waitUntil: "load" }); await page.waitForTimeout(700);
    ch(p + " carga (200) sin archivos que falten", res.status() === 200 && faltan.length === 0, { st: res.status(), faltan });
    ch(p + " entra en el celular sin correrse", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await ctx.close();
  }
  ch("sin errores en la consola", errores.length === 0, errores.slice(0, 5));
  await browser.close(); await s.cerrar(); T.fin();
})().catch((e) => { console.error(e); process.exit(2); });
