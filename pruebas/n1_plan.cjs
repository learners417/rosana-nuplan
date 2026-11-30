// NuPlan (/herramientas/): Ro entra, arma un plan por porciones para una persona, lo edita (porciones y opciones),
// lo guarda, ve macros y la semana, lo manda a la app de la consultante y lo imprime. En compu y en celular.
const path = require("path");
const { chromium } = require("playwright");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
const { levantar } = require("./lib/sitio.cjs");
const { crearDB, tabla } = require("./lib/supa.cjs");
const { contexto, vigilar } = require("./lib/nav.cjs");
const T = require("./lib/chequeo.cjs").nuevo("N1 plan por porciones");
const { ch } = T;
const OUT = path.join(__dirname, "out"); require("fs").mkdirSync(OUT, { recursive: true });

function semilla() {
  const db = crearDB({ usuarios: [{ email: "ro@nuplan.com.ar", password: "clave-ro" }], profiles: [], companies: [{ id: "c1", name: "Galeno", type: "fija" }, { id: "c2", name: "Swiss Medical", type: "fija" }],
    patients: [], sessions: [], generated_documents: [], lab_results: [], forms: [], form_responses: [], programa_altas: [], programa_planes: [], programa_mensajes: [], programa_estado: [] });
  const ro = db.usuarios[0];
  tabla(db, "profiles").push({ id: ro.id, role: "admin", first_name: "Rosana" });
  tabla(db, "patients").push({ id: "p1", first_name: "Marcela", last_name: "Prueba", sex: "Femenino", birth_date: "1978-05-10", initial_weight: 70, height: 165, status: "En Progreso", email: "marce@x.com", phone: null, area: "Administración", company: "Galeno", created_at: "2026-10-01T10:00:00Z" });
  tabla(db, "sessions").push({ id: "s1", patient_id: "p1", session_date: "2026-11-10", created_at: "2026-11-10T12:00:00Z", weight: 70, height: 165, girth_waist: 82, consultation_reason: "Descenso de peso", session_type: "Consulta", company: "Galeno" });
  tabla(db, "programa_altas").push({ email: "marce@x.com", nombre: "Marcela Prueba" });
  return db;
}

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  let puerto = 8851;
  for (const [vk, vp] of [["pc", { width: 1366, height: 900 }], ["cel", { width: 390, height: 844 }]]) {
    const db = semilla();
    const s = await levantar({ raiz: RAIZ, db, puerto: puerto++ });
    const ctx = await contexto(browser, s, { vp });
    const page = await ctx.newPage(); vigilar(page, errores, () => T.R.flujo);

    T.flujo("ENTRAR-" + vk);
    await page.goto(s.base + "/");
    ch("«/» abre NuPlan", /\/herramientas\/$/.test(page.url()), page.url());
    await page.fill("#login-mail", "ro@nuplan.com.ar"); await page.fill("#login-pass", "mala");
    await page.click("#btn-entrar"); await page.waitForTimeout(500);
    ch("contraseña mala: lo dice en castellano", /Revisá mail y contraseña/.test(await page.textContent("#login-aviso")));
    await page.fill("#login-pass", "clave-ro"); await page.click("#btn-entrar");
    await page.waitForSelector("#p-inicio:not(.oculto)", { timeout: 10000 });
    ch("entra al inicio", true);

    T.flujo("PLAN-" + vk);
    await page.click(".tarjeta >> text=Plan alimentario");
    await page.fill("#busca-paciente", "marce");
    await page.waitForSelector("#lista-pacientes li:not(.nueva)", { timeout: 8000 });
    await page.click("#lista-pacientes li:not(.nueva):not(.otra-emp)");
    await page.waitForSelector("#btn-p1:not([disabled])"); await page.click("#btn-p1");
    await page.click("#plan-2 >> text=Siguiente");
    const habs = await page.$$eval("#chips-habitos .chip", (c) => c.map((x) => x.textContent.trim()));
    ch("micro hábitos: la lista de Ro (11)", habs.length === 11 && habs.includes("Realizar mínimo las 4 comidas") && habs.includes("Sumar proteínas en cada comida") && !habs.some((h) => /agua al despertar|primera hora|merienda/.test(h)), habs);
    await page.$eval('#chips-habitos .chip[data-v="Sumar más fibra en tu día"]', (b) => b.click());
    ch("el objetivo viene marcado desde la consulta", await page.$eval("#chips-objetivo", (e) => /Descenso de peso/.test((e.querySelector(".chip.on") || {}).textContent || "")));
    await page.click("#plan-3 >> text=Siguiente"); await page.waitForSelector("#plan-4:not(.oculto)");
    await page.click("#btn-porciones"); await page.waitForSelector("#porciones .porc-comida", { timeout: 10000 });
    await page.waitForFunction(() => /Guardado/.test((document.getElementById("plan-guardado") || {}).textContent || ""), null, { timeout: 10000 }).catch(() => {});
    ch("se guarda solo", /Guardado/.test(await page.textContent("#plan-guardado")) && tabla(db, "generated_documents").some((d) => d.type === "meal_plan"));
    const DES = '.porc-comida[data-porc-k="desayuno"]';
    const gDes = await page.$$eval(`${DES} .porc-g`, (x) => x.map((y) => y.textContent.trim()));
    ch("desayuno: «proteínas (lácteos y huevo)», sin lácteo suelto ni grasa", gDes.some((t) => /de proteínas \(lácteos y huevo\)/.test(t)) && !gDes.some((t) => /lácteos$|grasa/.test(t)), gDes);
    const todo = await page.textContent("#porciones");
    ch("los grupos con sus nombres: vitaminas y minerales (frutas), grasa saludable, carbohidratos", /vitaminas y minerales \(frutas\)/.test(todo) && /grasa saludable/.test(todo) && /carbohidratos/.test(todo) && !/grasa buena/.test(todo));
    const mac = await page.$$eval("#porc-mac .mac", (m) => m.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
    ch("macros: proteínas, carbohidratos y grasas en g y %", mac.length === 3 && /^Proteínas \d+ g \d+ %/.test(mac[0]) && /g\/kg/.test(mac[0]), mac);
    ch("los macros no se imprimen", await page.$eval("#porc-mac", (e) => !!e.closest(".no-imprimir")));
    const sel = '.porc-sel[data-k="almuerzo"][data-g="prot"]';
    const antes = await page.$eval(sel, (x) => +x.value);
    const sumaAntes = await page.textContent("#porc-suma");
    await page.selectOption(sel, String(antes + 1)); await page.waitForTimeout(400);
    ch("subir una porción cambia la suma", (await page.textContent("#porc-suma")) !== sumaAntes);
    const dias = await page.$$eval("#semana .dia-menu", (d) => d.map((x) => ({ moms: [...x.querySelectorAll(".mom")].map((y) => y.textContent), botones: x.querySelectorAll("button.plato-btn").length })));
    ch("semana: lunes a domingo, de desayuno a cena", dias.length === 7 && dias.every((d) => d.moms[0] === "Desayuno" && d.moms[d.moms.length - 1] === "Cena"), dias.slice(0, 1));
    ch("almuerzo y cena se tocan para cambiarlos", dias.every((d) => d.botones === 2));

    T.flujo("EDITAR-" + vk);
    await page.click("text=Editar el plan");
    await page.waitForTimeout(300);
    ch("con «Editar el plan» abierto, las porciones se pueden cambiar", await page.$eval(sel, (x) => !x.disabled && getComputedStyle(x).pointerEvents !== "none"));
    const ag = await page.$$eval(`${DES} .porc-mas select option`, (o) => o.map((x) => x.textContent.trim()));
    ch("«+ Agregar» del desayuno con los grupos de Ro, sin lácteos", ag[0] === "+ Agregar" && ag.includes("Vitaminas y minerales: frutas") && ag.includes("Grasa saludable: frutos secos, semillas, palta") && !ag.some((t) => /^Lácteo/.test(t)), ag);
    await page.selectOption(`${DES} .porc-mas select`, "gra"); await page.waitForTimeout(300);
    ch("agregar grasa saludable al desayuno: 1 porción, con frutos secos, palta y semillas", /1 porción de grasa saludable/.test(await page.textContent(DES)) && /semillas/.test(await page.textContent(`${DES} .porc.g-gra`)));
    await page.click(`${DES} .porc.g-prot .agregar-item`); await page.keyboard.type("1 vaso de kéfir");
    await page.click("#acciones-editar >> text=Guardar cambios"); await page.waitForTimeout(1200);
    ch("la opción nueva queda en el plan", /kéfir/.test(await page.textContent(`${DES}`)));
    ch("y aparece en la semana", /kéfir/.test(await page.textContent("#semana")));
    const doc = tabla(db, "generated_documents").filter((d) => d.type === "meal_plan").slice(-1)[0];
    ch("se guarda con sus opciones", !!(doc && doc.output && doc.output.porciones && JSON.stringify(doc.output.porciones.opciones || {}).includes("kéfir")), doc && doc.output && doc.output.porciones);
    const mail = await page.evaluate(() => htmlPlanParaMail());
    ch("el mail lleva los grupos de Ro y no los macros", /proteínas \(lácteos y huevo\)/.test(mail.html) && !/Macronutrientes|g\/kg/.test(mail.html + mail.texto));

    T.flujo("APP-" + vk);
    await page.click("#btn-plan-app"); await page.waitForSelector('#pa-lista input[name="pa-c"]', { timeout: 8000 });
    ch("viene marcada la consultante de la ficha", await page.$eval('input[name="pa-c"]:checked', (x) => x.value) === "marce@x.com");
    await page.click("#pa-ok"); await page.waitForFunction(() => /^Listo/.test((document.getElementById("pa-est") || {}).textContent || ""), null, { timeout: 8000 });
    const pp = tabla(db, "programa_planes")[0];
    ch("queda en programa_planes con las porciones y sus opciones, sin calorías", pp && pp.email === "marce@x.com" && pp.plan.porciones.opciones && !/kcal|calor/i.test(JSON.stringify(pp.plan)), pp && Object.keys(pp.plan));

    T.flujo("VER-" + vk);
    ch("entra en la pantalla sin correrse", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    const chica = await page.evaluate(() => [...document.querySelectorAll("#plan-resultado *")].filter((e) => e.offsetParent && e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2) && parseFloat(getComputedStyle(e).fontSize) < 15.5).map((e) => e.className + ":" + getComputedStyle(e).fontSize + ":" + e.textContent.trim().slice(0, 30)).slice(0, 5));
    ch("letra de 16 px (sin nada menor a 15,5)", chica.length === 0, chica);
    if (vk === "pc") await page.locator("#porciones").screenshot({ path: path.join(OUT, "n1-porciones.png") }).catch(() => {});
    await page.emulateMedia({ media: "print" });
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    const hojas = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    ch("impreso en 6 hojas o menos", hojas > 0 && hojas <= 6, hojas);
    await page.emulateMedia({ media: "screen" });
    await ctx.close(); await s.cerrar();
  }
  T.flujo("Z");
  ch("sin errores en la consola", errores.length === 0, errores.slice(0, 5));
  await browser.close();
  T.fin();
})().catch((e) => { console.error(e); process.exit(2); });
