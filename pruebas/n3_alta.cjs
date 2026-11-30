// NuPlan · Programa → «Dar de alta a una consultante», punta a punta: la página llama a /api/alta (servidor de
// verdad, Supabase y GHL simulados), queda en la lista, le llega a GHL con el celular y avisa si el celular está mal.
const path = require("path");
const { chromium } = require("playwright");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
const { levantar } = require("./lib/sitio.cjs");
const { crearDB, tabla } = require("./lib/supa.cjs");
const { contexto, vigilar } = require("./lib/nav.cjs");
const T = require("./lib/chequeo.cjs").nuevo("N3 alta desde NuPlan");
const { ch } = T;

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  let puerto = 8881;
  for (const [vk, vp] of [["cel", { width: 390, height: 844 }], ["pc", { width: 1366, height: 900 }]]) {
    const db = crearDB({ usuarios: [{ email: "ro@nuplan.com.ar", password: "clave-ro" }], profiles: [], companies: [{ id: "c1", name: "Galeno", type: "fija" }], patients: [], sessions: [], generated_documents: [], programa_altas: [], programa_estado: [], programa_mensajes: [], programa_planes: [] });
    tabla(db, "profiles").push({ id: db.usuarios[0].id, role: "admin", first_name: "Rosana" });
    const s = await levantar({ raiz: RAIZ, db, puerto: puerto++ });
    const ctx = await contexto(browser, s, { vp });
    const page = await ctx.newPage(); vigilar(page, errores, () => T.R.flujo);
    await page.goto(s.base + "/herramientas/");
    await page.fill("#login-mail", "ro@nuplan.com.ar"); await page.fill("#login-pass", "clave-ro"); await page.click("#btn-entrar");
    await page.waitForSelector("#p-inicio:not(.oculto)", { timeout: 10000 });

    T.flujo("ALTA-" + vk);
    await page.click(".tarjeta >> text=Programa de 90 días");
    await page.click("#prog-alta-abrir");
    await page.fill("#alta-nombre", "María José González"); await page.fill("#alta-mail", "mj@x.com"); await page.fill("#alta-tel", "11 15 5555 1234");
    await page.click("#alta-ok"); await page.waitForTimeout(300);
    ch("celular con 15: lo frena con el ejemplo, sin llamar al servidor", /11 5555 1234/.test(await page.textContent("#alta-est")) && tabla(db, "programa_altas").length === 0);
    await page.fill("#alta-tel", "11 5555 1234");
    await page.click("#alta-ok");
    await page.waitForFunction(() => !/Guardando/.test(document.getElementById("alta-est").textContent) && document.getElementById("alta-est").textContent.length > 5, null, { timeout: 10000 });
    const est = await page.textContent("#alta-est");
    ch("dice que quedó y que tiene la comunidad", /comunidad/.test(est) && !/error/.test(await page.getAttribute("#alta-est", "class")), est);
    const f = tabla(db, "programa_altas")[0];
    ch("queda en la base con el celular +549", f && f.email === "mj@x.com" && f.telefono === "+5491155551234", f);
    ch("GHL recibe el alta con nombre y apellido separados", s.ghl.length === 1 && s.ghl[0].cuerpo.nombre === "María" && s.ghl[0].cuerpo.apellido === "José González", s.ghl.map((x) => x.cuerpo));
    await page.waitForTimeout(600);
    ch("aparece en la lista del programa", /María José González|mj@x\.com/.test(await page.textContent("#prog-lista")));
    ch("entra en la pantalla sin correrse", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await ctx.close(); await s.cerrar();
  }
  T.flujo("Z");
  ch("sin errores en la consola", errores.length === 0, errores.slice(0, 5));
  await browser.close();
  T.fin();
})().catch((e) => { console.error(e); process.exit(2); });
