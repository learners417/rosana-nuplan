// App de la consultante (/mi-plan/): entra con su mail y un código; con su recorrido en marcha ve «Tu plan de Rosana»
// (porciones con los grupos de Ro, las opciones que sumó Ro, elige y arma compras), el botón de la comunidad de su
// etapa y el hito que se avisa una sola vez. En celular y en compu.
const path = require("path");
const { chromium } = require("playwright");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
const { levantar } = require("./lib/sitio.cjs");
const { crearDB, tabla, token, usuarioPublico } = require("./lib/supa.cjs");
const { contexto, vigilar } = require("./lib/nav.cjs");
require(path.join(RAIZ, "plan", "porciones-ro.js")); require(path.join(RAIZ, "plan", "menu-ro.js"));
const T = require("./lib/chequeo.cjs").nuevo("M1 app de la consultante");
const { ch } = T;
const OUT = path.join(__dirname, "out"); require("fs").mkdirSync(OUT, { recursive: true });

function isoHace(dias) { const d = new Date(Date.now() - 3 * 3600e3); d.setUTCDate(d.getUTCDate() - dias); return d.toISOString().slice(0, 10); }
function planDeRo() {
  const p = globalThis.NPPorc.nuevo({ kcal: 1600 });
  const sem = globalThis.NPMenu.armarSemana({ tipo: "n" }).map((d) => ({ dia: d.dia, comidas: d.comidas.filter((c) => c.k === "almuerzo" || c.k === "cena").map((c) => ({ k: c.k, id: c.id, t: c.t, tipo: c.tipo || "" })) }));
  return { v: 1, fecha: isoHace(2), porciones: { comidas: p.comidas, tips: p.tips, tipo: "n", celiaco: false, cenaSinCarbo: true, opciones: { "desayuno.prot": ["1 vaso de kéfir", "2 claras de huevo"] } },
    semana: sem, recomendaciones: [{ t: "Sumar fibra", c: "Legumbres, frutas con cáscara y cereales integrales." }], agua: { litros: 2, vasos: 8 },
    horarios: { desayuno: "06:30", mm: "09:15", almuerzo: "12:15", merienda: "16:00", cena: "20:00" } };
}
function semilla() {
  const db = crearDB({ usuarios: [{ email: "lu@x.com", meta: {} }, { email: "nueva@x.com" }], profiles: [], programa_altas: [], programa_planes: [], programa_estado: [], programa_mensajes: [] });
  tabla(db, "programa_altas").push({ email: "lu@x.com", nombre: "Lucía Fernández", telefono: "+5491155551234" }, { email: "nueva@x.com", nombre: "Nora Díaz" });
  tabla(db, "programa_planes").push({ id: "pl1", email: "lu@x.com", nombre: "Lucía Fernández", creado: new Date().toISOString(), plan: planDeRo() });
  return db;
}

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  let puerto = 8861;
  for (const [vk, vp] of [["cel", { width: 390, height: 844 }], ["pc", { width: 1280, height: 860 }]]) {
    // ---------- entrar con el mail y el código (consultante nueva: arranca el comienzo)
    let db = semilla(), s = await levantar({ raiz: RAIZ, db, puerto: puerto++ });
    let ctx = await contexto(browser, s, { vp }), page = await ctx.newPage(); vigilar(page, errores, () => T.R.flujo);
    T.flujo("ENTRAR-" + vk);
    await page.goto(s.base + "/mi-plan/?m=nueva%40x.com");
    await page.waitForSelector("#iMail", { state: "attached", timeout: 10000 });
    ch("el mail del link viene escrito", (await page.inputValue("#iMail").catch(() => "")) === "nueva@x.com");
    await page.click("#bCodigo"); await page.waitForSelector("#iCod", { state: "visible", timeout: 8000 });
    await page.fill("#iCod", "999999"); await page.click("#bEntrar"); await page.waitForTimeout(800);
    ch("código equivocado: lo dice", /código|venció|no es/i.test(await page.textContent("#estCod")), await page.textContent("#estCod"));
    await page.fill("#iCod", "123456"); await page.click("#bEntrar");
    await page.waitForFunction(() => { const o = document.getElementById("onbo"); return o && o.style.display !== "none" && o.offsetParent !== null; }, null, { timeout: 10000 }).catch(() => {});
    ch("entra y arranca el comienzo", await page.evaluate(() => { const o = document.getElementById("onbo"); return !!o && o.style.display !== "none"; }));
    const txt = await page.evaluate(() => document.body.innerText);
    ch("sin palabras prohibidas en lo que ve", !/\b(dieta|calor[íi]as|kcal|kilos|adelgazar|paciente|gente)\b/i.test(txt), (txt.match(/\b(dieta|calor[íi]as|kcal|kilos|adelgazar|paciente|gente)\b/gi) || []).slice(0, 3));
    await ctx.close(); await s.cerrar();

    // ---------- con su recorrido en marcha (día 33) y el plan de Ro
    db = semilla(); s = await levantar({ raiz: RAIZ, db, puerto: puerto++ });
    const lu = db.usuarios[0];
    const ses = { access_token: token(lu), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-" + lu.id, user: usuarioPublico(lu) };
    const S = { nombre: "Lucía", email: "lu@x.com", inicio: isoHace(32), onb: { listo: true, objetivo: "Tener energía a la tarde" }, hechos: {}, diario: {}, fotos: [], notas: {}, enviados: {}, checkins: {}, chat: [], rosana: false, corr: [], ej: {}, pausas: [], cola: [], t: {}, ver: 0, sucio: 0, cuenta: { id: lu.id, email: "lu@x.com" }, login: null, local: false, borrador: {}, onbPaso: 0, onbTexto: null };
    ctx = await contexto(browser, s, { vp, storage: [{ name: "nuplan_mi_plan_v1", value: JSON.stringify(S) }, { name: "nuplan-consultante", value: JSON.stringify(ses) }] });
    page = await ctx.newPage(); vigilar(page, errores, () => T.R.flujo);
    T.flujo("HOY-" + vk);
    await page.goto(s.base + "/mi-plan/");
    await page.waitForFunction(() => /33 de 90/.test((document.getElementById("pgN") || {}).textContent || ""), null, { timeout: 10000 }).catch(() => {});
    ch("abre en su día 33", /33 de 90/.test(await page.textContent("#pgN")), await page.textContent("#pgN"));
    await page.waitForSelector("button:has-text('Tu plan de Rosana')", { timeout: 8000 }).catch(() => {});
    const boton = await page.$("button:has-text('Tu plan de Rosana')");
    ch("en Hoy está «Tu plan de Rosana», con «nuevo»", !!boton && /nuevo/.test(await boton.textContent()));
    const com = await page.$$eval("a[href*='clientclub']", (a) => a.map((x) => ({ t: x.innerText.replace(/\s+/g, " ").trim(), u: x.getAttribute("href"), b: x.target })));
    const canal = com.find((x) => /Hablalo en la comunidad|Contá tu logro/.test(x.t));
    ch("botón de la comunidad con el canal de su etapa (P · Personalizar)", !!canal && /P · Personalizar/.test(canal.t) && /P-%C2%B7-Personalizar/.test(canal.u) && canal.b === "_blank", com);
    await page.waitForTimeout(1500);
    const hitos = s.ghl.filter((x) => x.hook === "comunidad");
    ch("avisa a la comunidad el hito de su etapa, uno solo", hitos.length === 1 && hitos[0].cuerpo.evento === "personalizar" && hitos[0].cuerpo.dia === 33, hitos.map((x) => x.cuerpo));

    T.flujo("PLAN-" + vk);
    await boton.click(); await page.waitForSelector("#plUI .plr-com", { timeout: 8000 });
    const comidas = await page.$$eval("#plUI .plr-com", (c) => c.map((x) => x.querySelector(".plr-cab b").textContent));
    ch("las cinco comidas con sus porciones", comidas.length === 5, comidas);
    const horas = await page.$$eval("#plUI .plr-cab span", (h) => h.map((x) => x.textContent));
    ch("cada comida con la hora de su día (la que armó Ro con el cuestionario)", horas[0] === "06:30 hs" && horas[4] === "20:00 hs", horas);
    const tx = await page.textContent("#plUI");
    ch("grupos con los nombres de Ro", /de proteínas \(lácteos y huevo\)/.test(tx) && /vitaminas y minerales \(frutas\)/.test(tx) && /grasa saludable/.test(tx) && /carbohidratos/.test(tx) && !/grasa buena/.test(tx));
    ch("en el desayuno, las opciones que sumó Ro", /1 vaso de kéfir/.test(tx) && /2 claras de huevo/.test(tx));
    ch("sin calorías a la vista", !/kcal|calor/i.test(tx));
    const prim = await page.$('#plUI [data-plr-eq^="desayuno|prot|"]');
    const nProt = await page.$$eval('#plUI .plr-g.g-prot', (g) => +g[0].querySelector(".plr-n").textContent);
    for (let i = 0; i < nProt; i++) await page.click('#plUI [data-plr-eq="desayuno|prot|0"]');
    ch("elige una opción (la misma dos veces cuenta ×2) y el grupo queda listo", /listo/.test(await page.textContent('#plUI .plr-g.g-prot')) && (nProt < 2 || /×2/.test(await page.textContent('#plUI .plr-g.g-prot'))), { nProt, t: await page.textContent('#plUI .plr-g.g-prot') });
    await page.click('#plUI [data-plr-tab="compras"]'); await page.waitForTimeout(300);
    ch("«Compras» con lo que eligió", /kéfir/.test(await page.textContent("#plUI")), (await page.textContent("#plUI")).slice(0, 200));
    await page.click('#plUI [data-plr-tab="ideas"]'); await page.waitForTimeout(300);
    ch("«Almuerzos y cenas» con las ideas de Ro, de lunes a domingo", (await page.$$("#plUI .pl-dias button")).length === 7 && (await page.$$("#plUI .pl-com")).length >= 2);
    ch("entra en la pantalla sin correrse", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    const chicos = await page.evaluate(() => [...document.querySelectorAll("#plUI button, #plUI a")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent.trim().slice(0, 30)).slice(0, 5));
    ch("botones de 44 px o más", chicos.length === 0, chicos);
    if (vk === "cel") await page.screenshot({ path: path.join(OUT, "m1-plan.png") }).catch(() => {});
    await page.reload(); await page.waitForTimeout(1500);
    ch("al volver a abrir, el hito no sale de nuevo", s.ghl.filter((x) => x.hook === "comunidad").length === 1);
    await ctx.close(); await s.cerrar();
  }
  T.flujo("Z");
  ch("sin errores en la consola", errores.length === 0, errores.slice(0, 5));
  await browser.close();
  T.fin();
})().catch((e) => { console.error(e); process.exit(2); });
