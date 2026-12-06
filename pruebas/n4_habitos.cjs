// NuPlan · cuestionario de hábitos (la dinámica de la app del principio, Ro 25/11): preguntas con puntaje, perfil de
// hábitos con barras, micro hábitos marcados según el perfil, su día con horarios; en el plan, en el impreso, en el mail
// y en la app de la consultante. En compu y en celular. Más la lógica sola (plan/habitos-ro.js).
const path = require("path");
const { chromium } = require("playwright");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
const { levantar } = require("./lib/sitio.cjs");
const { crearDB, tabla } = require("./lib/supa.cjs");
const { contexto, vigilar } = require("./lib/nav.cjs");
require(path.join(RAIZ, "plan", "habitos-ro.js"));
const H = globalThis.NPHab;
const T = require("./lib/chequeo.cjs").nuevo("N4 cuestionario de hábitos");
const { ch } = T;
const OUT = path.join(__dirname, "out"); require("fs").mkdirSync(OUT, { recursive: true });

T.flujo("LOGICA");
ch("11 preguntas, cada una con 4 opciones de 0 a 3 puntos", H.PREGUNTAS.length === 11 && H.PREGUNTAS.every((q) => q.o.length === 4 && q.o.map((o) => o[1]).join() === "0,1,2,3"));
ch("cada área del perfil tiene al menos una pregunta", H.AREAS.every((a) => H.PREGUNTAS.some((q) => q.a === a.k)));
ch("los micro hábitos que sugiere son de la lista de Ro", H.AREAS.every((a) => a.mh.every((m) => ["Realizar mínimo las 4 comidas", "Sumar volumen a tus comidas", "Sumar más fibra en tu día", "Sumar proteínas en cada comida", "Una porción de vegetales en almuerzo y cena", "Cenar al menos dos horas antes de dormir", "Comer sin pantallas, masticando despacio", "Planificar las comidas del día a la mañana", "Llevar vianda o snack al trabajo", "Caminar 20 minutos por día", "Dormir 7 horas"].includes(m))));
const r = { comidas: 0, desayuno: 1, agua: 2, vegetales: 3, fibra: 0, proteinas: 3, cena: 3, sueno: 2, calma: 1, movimiento: 3, plan: 0 };
const pt = H.puntaje(r);
ch("puntaje: suma de los puntos sobre 33", pt.pts === 18 && pt.max === 33 && pt.respondidas === 11, pt);
const emp = H.paraEmpezar(r).map((x) => x.k);
ch("para empezar: las tres áreas más bajas", JSON.stringify(emp) === JSON.stringify(["fibra", "plan", "comidas"]), emp);
ch("sugiere un micro hábito por área para empezar", JSON.stringify(H.sugeridos(r)) === JSON.stringify(["Sumar más fibra en tu día", "Planificar las comidas del día a la mañana", "Realizar mínimo las 4 comidas"]), H.sugeridos(r));
ch("con todo bien, no sugiere nada", H.sugeridos(Object.fromEntries(H.PREGUNTAS.map((q) => [q.id, 3]))).length === 0);
const hs = H.horarios("07:00", "23:00");
ch("su día: desayuno media hora después de levantarse y cena dos horas antes de dormir", hs.desayuno === "07:30" && hs.cena === "21:00" && hs.almuerzo >= "12:30" && hs.almuerzo <= "13:30", hs);
ch("las comidas quedan en orden", hs.desayuno < hs.mm && hs.mm < hs.almuerzo && hs.almuerzo < hs.merienda && hs.merienda < hs.cena, hs);
const tarde = H.horarios("10:00", "02:00");
ch("se acuesta después de medianoche: cena a las 00:00", tarde && tarde.cena === "00:00" && tarde.desayuno === "10:30", tarde);
ch("horarios imposibles (menos de 10 horas despierta): no los arma", H.horarios("08:00", "14:00") === null);
ch("sin responder ni tocar horarios, no se guarda nada en el plan", H.resumen({}, "07:00", "23:00", false) === null);
ch("respuestas raras se descartan", H.puntaje({ comidas: 9, inventada: 1, agua: "2" }).respondidas === 1);

function semilla() {
  const db = crearDB({ usuarios: [{ email: "ro@nuplan.com.ar", password: "clave-ro" }], profiles: [], companies: [{ id: "c1", name: "Galeno", type: "fija" }],
    patients: [], sessions: [], generated_documents: [], lab_results: [], forms: [], form_responses: [], programa_altas: [], programa_planes: [], programa_mensajes: [], programa_estado: [] });
  tabla(db, "profiles").push({ id: db.usuarios[0].id, role: "admin", first_name: "Rosana" });
  tabla(db, "patients").push({ id: "p1", first_name: "Marcela", last_name: "Prueba", sex: "Femenino", birth_date: "1978-05-10", initial_weight: 70, height: 165, status: "En Progreso", email: "marce@x.com", company: "Galeno", created_at: "2026-10-01T10:00:00Z" });
  tabla(db, "sessions").push({ id: "s1", patient_id: "p1", session_date: "2026-11-10", created_at: "2026-11-10T12:00:00Z", weight: 70, height: 165, girth_waist: 82, consultation_reason: "Descenso de peso", session_type: "Consulta", company: "Galeno" });
  tabla(db, "programa_altas").push({ email: "marce@x.com", nombre: "Marcela Prueba" });
  return db;
}

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  let puerto = 8901;
  for (const [vk, vp] of [["cel", { width: 390, height: 844 }], ["pc", { width: 1366, height: 900 }]]) {
    const db = semilla(), s = await levantar({ raiz: RAIZ, db, puerto: puerto++ });
    const ctx = await contexto(browser, s, { vp });
    const page = await ctx.newPage(); vigilar(page, errores, () => T.R.flujo);
    await page.goto(s.base + "/herramientas/");
    await page.fill("#login-mail", "ro@nuplan.com.ar"); await page.fill("#login-pass", "clave-ro"); await page.click("#btn-entrar");
    await page.waitForSelector("#p-inicio:not(.oculto)", { timeout: 10000 });
    await page.click(".tarjeta >> text=Plan alimentario");
    await page.fill("#busca-paciente", "marce"); await page.waitForSelector("#lista-pacientes li:not(.nueva)");
    await page.click("#lista-pacientes li:not(.nueva):not(.otra-emp)");
    await page.waitForSelector("#btn-p1:not([disabled])"); await page.click("#btn-p1");
    await page.click("#plan-2 >> text=Siguiente"); await page.click("#plan-3 >> text=Siguiente"); await page.waitForSelector("#plan-4:not(.oculto)");

    T.flujo("PASO-" + vk);
    const preg = await page.$$eval("#hq-preguntas .hq-preg", (p) => p.map((x) => ({ t: x.querySelector("p").textContent, ops: [...x.querySelectorAll("button")].map((b) => b.innerText.replace(/\s+/g, " ").trim()) })));
    ch("en el paso 4, las 11 preguntas con sus puntos a la vista", preg.length === 11 && preg.every((q) => q.ops.length === 4 && /0 pts$/.test(q.ops[0]) && /1 pt$/.test(q.ops[1]) && /3 pts$/.test(q.ops[3])), preg[0]);
    ch("sin responder, no hay perfil y no se marca nada", (await page.$eval("#hq-perfil", (e) => e.innerHTML)) === "" && (await page.$$("#chips-habitos .chip.on")).length === 0);
    for (const [id, i] of Object.entries(r)) await page.click(`#hq-preguntas button[data-q="${id}"][data-i="${i}"]`);
    ch("cada respuesta queda marcada (y es un grupo de opciones para el lector de pantalla)", (await page.$$("#hq-preguntas button.on[aria-checked=true]")).length === 11 && (await page.$$('#hq-preguntas [role="radiogroup"]')).length === 11);
    const total = (await page.textContent("#hq-perfil .hq-total")).replace(/\s+/g, " ");
    ch("el puntaje se suma en vivo: 18 de 33", /18\s*de 33 puntos/.test(total), total);
    const barras = await page.$$eval("#hq-perfil .barra", (b) => b.map((x) => ({ n: x.querySelector(".n").textContent, v: x.querySelector(".v").textContent, e: x.classList.contains("empezar"), w: x.querySelector(".pista i").style.width })));
    ch("perfil: una barra por área, con su %", barras.length === 9 && barras.every((b) => /^\d+ %$/.test(b.v)), barras.slice(0, 3));
    ch("las áreas para empezar se marcan (fibra, planificación, comidas)", barras.filter((b) => b.e).map((b) => b.n).sort().join("|") === ["Comidas del día", "Fibra", "Planificación"].sort().join("|"), barras.filter((b) => b.e));
    const mh = await page.$$eval("#chips-habitos .chip.on", (c) => c.map((x) => x.dataset.v));
    ch("se marcan solos los micro hábitos de esas áreas", mh.length === 3 && mh.includes("Sumar más fibra en tu día") && mh.includes("Realizar mínimo las 4 comidas"), mh);
    ch("y lo dice", /según su perfil/.test(await page.textContent("#hab-aviso")));
    await page.click('#hq-preguntas button[data-q="fibra"][data-i="0"]');
    ch("tocar de nuevo una respuesta la saca (y dice cuántas faltan)", !(await page.$('#hq-preguntas button[data-q="fibra"].on')) && /18\s*de 33 puntos · 10 de 11 preguntas/.test((await page.textContent("#hq-perfil .hq-total")).replace(/\s+/g, " ")), await page.textContent("#hq-perfil .hq-total"));
    await page.click('#hq-preguntas button[data-q="fibra"][data-i="0"]');
    await page.click('#chips-habitos .chip[data-v="Planificar las comidas del día a la mañana"]', { force: true });
    await page.click('#chips-habitos .chip[data-v="Dormir 7 horas"]', { force: true });
    await page.click('#hq-preguntas button[data-q="agua"][data-i="0"]');
    const mh2 = await page.$$eval("#chips-habitos .chip.on", (c) => c.map((x) => x.dataset.v));
    ch("si Ro cambia los micro hábitos, el cuestionario ya no se los pisa", mh2.includes("Dormir 7 horas") && !mh2.includes("Planificar las comidas del día a la mañana"), mh2);
    await page.click('#hq-preguntas button[data-q="agua"][data-i="2"]');
    let dia = await page.$$eval("#hq-dia li", (l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
    ch("su día con los horarios por defecto (7 a 23)", dia.length === 5 && /^07:30 Desayuno/.test(dia[0]) && /^21:00 Cena/.test(dia[4]), dia);
    await page.fill("#hq-despierta", "06:00"); await page.fill("#hq-duerme", "22:00");
    dia = await page.$$eval("#hq-dia li", (l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
    ch("cambia la hora de levantarse y de acostarse, cambian las comidas", /^06:30 Desayuno/.test(dia[0]) && /^20:00 Cena/.test(dia[4]), dia);
    ch("el paso entra en la pantalla sin correrse", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    const chicos = await page.evaluate(() => [...document.querySelectorAll("#hq-caja button")].filter((b) => b.getBoundingClientRect().height < 43.5).length);
    ch("botones de 44 px o más", chicos === 0, chicos);
    const letra = await page.evaluate(() => [...document.querySelectorAll("#hq-caja *")].filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1) && parseFloat(getComputedStyle(e).fontSize) < 15.5).map((e) => e.tagName + ":" + e.textContent.trim().slice(0, 20)));
    ch("letra de 16 px", letra.length === 0, letra.slice(0, 4));
    if (vk === "cel") await page.locator("#hq-caja").screenshot({ path: path.join(OUT, "n4-cuestionario-cel.png") }).catch(() => {});

    T.flujo("PLAN-" + vk);
    await page.click("#btn-porciones"); await page.waitForSelector("#porciones .porc-comida", { timeout: 10000 });
    await page.waitForFunction(() => /Guardado/.test((document.getElementById("plan-guardado") || {}).textContent || ""), null, { timeout: 10000 }).catch(() => {});
    ch("la hoja del plan trae «Tu perfil de hábitos» con el puntaje", /Tu perfil de hábitos/.test(await page.textContent("#plan-resultado")) && /18\s*de 33 puntos/.test((await page.textContent("#perfil-hab")).replace(/\s+/g, " ")));
    const tu = await page.$$eval("#tu-dia li", (l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
    ch("y «Tu día»: cinco comidas con hora y un ejemplo", tu.length === 5 && /^06:30 Desayuno Infusión · /.test(tu[0]) && /^20:00 Cena liviana \S/.test(tu[4]), tu);
    const horas = await page.$$eval("#porciones .porc-cab .hora", (h) => h.map((x) => x.textContent));
    ch("cada comida de las porciones dice su hora", horas[0] === "06:30 hs" && horas[4] === "20:00 hs", horas);
    const doc = tabla(db, "generated_documents").filter((d) => d.type === "meal_plan").slice(-1)[0];
    ch("se guarda con el plan (respuestas, puntaje, perfil y horarios)", doc && doc.output.habitos && doc.output.habitos.puntaje === 18 && doc.output.habitos.horarios.cena === "20:00" && Object.keys(doc.output.habitos.resp).length === 11, doc && doc.output.habitos);
    const mpl = doc.output.microHabits.map((m) => m.habit);
    ch("los micro hábitos del plan son los que quedaron marcados", mpl.includes("Dormir 7 horas"), mpl);
    const mail = await page.evaluate(() => htmlPlanParaMail());
    ch("el mail lleva el perfil y su día", /Tu perfil de hábitos/.test(mail.html) && /Tu día/.test(mail.html) && /06:30/.test(mail.texto), mail.texto.slice(0, 120));
    await page.emulateMedia({ media: "print" });
    const visibles = await page.evaluate(() => ["perfil-hab", "tu-dia"].map((id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== "none"; }));
    ch("se imprimen", visibles.every(Boolean), visibles);
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    const hojas = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    ch("el plan impreso sigue en 6 hojas o menos", hojas > 0 && hojas <= 6, hojas);
    await page.emulateMedia({ media: "screen" });
    if (vk === "pc") await page.locator("#perfil-hab").screenshot({ path: path.join(OUT, "n4-perfil.png") }).catch(() => {});
    if (vk === "pc") await page.locator("#tu-dia").screenshot({ path: path.join(OUT, "n4-tu-dia.png") }).catch(() => {});

    T.flujo("EDITAR-DIA-" + vk);
    await page.click("text=Editar el plan");
    const editable = await page.$$eval("#tu-dia [data-ruta]", (e) => e.filter((x) => x.isContentEditable).length);
    ch("con «Editar el plan», «Tu día» se puede cambiar (apertura + hora, comida y ejemplo de cada una)", editable === 16, editable);
    const pon = async (sel, txt) => { await page.click(sel); await page.keyboard.press("Control+A"); await page.keyboard.type(txt); };
    await pon('#tu-dia li[data-tudia="desayuno"] [data-ruta="h"]', "8:15");
    await pon('#tu-dia li[data-tudia="desayuno"] [data-ruta="e"]', "Café con leche y dos tostadas con queso");
    await pon('#tu-dia li[data-tudia="almuerzo"] [data-ruta="t"]', "Almuerzo en la oficina");
    await page.click('#tu-dia li[data-tudia="mm"] .quitar-tarjeta');
    await page.click("#tu-dia >> text=+ agregar una comida");
    await page.keyboard.type("23:00"); await pon('#tu-dia li[data-tudia="x"] [data-ruta="t"]', "Antes de dormir");
    await pon('#tu-dia li[data-tudia="x"] [data-ruta="e"]', "Un té de tilo");
    const hayIdeas = !!(await page.$('ul[data-lista="menuIdeas.carbsIdeas"]'));
    ch("el menú de la semana se puede escribir a mano (un campo por almuerzo y cena)", (await page.$$eval("#semana [data-semana]", (e) => e.filter((x) => x.isContentEditable && x.offsetParent).length)) >= 10);
    await pon('#semana [data-semana="0|almuerzo"]', "Tarta de zapallitos con ensalada");
    if (hayIdeas) await pon('ul[data-lista="menuIdeas.carbsIdeas"] li:first-child [data-texto]', "Wok de arroz yamaní con verduras");
    if (vk === "pc") { await page.locator("#tu-dia").screenshot({ path: path.join(OUT, "n4-tu-dia-editando.png") }).catch(() => {}); await page.locator("#semana").screenshot({ path: path.join(OUT, "n4-semana-editando.png") }).catch(() => {}); }
    await page.click("#acciones-editar >> text=Guardar cambios");
    await page.waitForFunction(() => /Cambios guardados/.test((document.getElementById("plan-guardado") || {}).textContent || ""), null, { timeout: 10000 });
    const tu2 = await page.$$eval("#tu-dia li", (l) => l.map((x) => x.innerText.replace(/×\s*sacar/, "").replace(/\s+/g, " ").trim()));
    ch("se ven los cambios: hora, ejemplo, nombre, una comida menos y una propia", tu2.length === 5 && tu2[0] === "08:15 Desayuno Café con leche y dos tostadas con queso" && /^\S+ Almuerzo en la oficina/.test(tu2[1]) && tu2[4] === "23:00 Antes de dormir Un té de tilo", tu2);
    const doc2 = tabla(db, "generated_documents").filter((d) => d.type === "meal_plan").slice(-1)[0].output;
    ch("se guarda: la hora nueva en los horarios y lo demás en tuDia (lo no tocado sigue la propuesta)", doc2.habitos.horarios.desayuno === "08:15" && doc2.tuDia.length === 5 && doc2.tuDia[0].t === null && doc2.tuDia[0].e === "Café con leche y dos tostadas con queso" && !doc2.tuDia.some((f) => f.k === "mm"), doc2.tuDia);
    const lun = doc2.weeklyMenu[0].comidas.find((c) => c.k === "almuerzo");
    ch("el plato escrito a mano se guarda en el menú (y ya no cuenta como plato de la lista)", lun.t === "Tarta de zapallitos con ensalada" && lun.id === "" && lun.propio === true, lun);
    ch("y se ve en el menú y como ejemplo del almuerzo en «Tu día»", /Tarta de zapallitos/.test(await page.textContent("#semana")) && /Tarta de zapallitos/.test(await page.textContent("#tu-dia")));
    ch("los otros platos del menú no cambian", doc2.weeklyMenu[1].comidas.every((c) => c.id), doc2.weeklyMenu[1]);
    if (hayIdeas) ch("las ideas de menú se pueden cambiar", doc2.menuIdeas.carbsIdeas[0] === "Wok de arroz yamaní con verduras", doc2.menuIdeas);
    else ch("(este plan no trae ideas de menú)", true);
    const h2 = await page.$$eval("#porciones .porc-cab .hora", (h) => h.map((x) => x.textContent));
    ch("la hora cambiada también se ve en las porciones", h2[0] === "08:15 hs", h2);
    const mail2 = await page.evaluate(() => htmlPlanParaMail());
    ch("el mail lleva «Tu día» como quedó, sin botones de edición", /Antes de dormir/.test(mail2.texto) && !/agregar una comida|× sacar/.test(mail2.texto + mail2.html), mail2.texto.slice(0, 200));
    await page.evaluate(() => pintarPlan(JSON.parse(JSON.stringify(plan.resultado))));
    const tu3 = await page.$$eval("#tu-dia li", (l) => l.length);
    ch("al volver a abrir el plan, «Tu día» queda como Ro lo dejó", tu3 === 5 && /Antes de dormir/.test(await page.textContent("#tu-dia")), tu3);

    T.flujo("APP-" + vk);
    await page.click("#btn-plan-app"); await page.waitForSelector('#pa-lista input[name="pa-c"]:checked', { timeout: 8000 });
    await page.click("#pa-ok"); await page.waitForFunction(() => /^Listo/.test((document.getElementById("pa-est") || {}).textContent || ""), null, { timeout: 8000 });
    const pp = tabla(db, "programa_planes").slice(-1)[0];
    ch("a la app de la consultante le llegan los horarios (y no el puntaje)", pp && pp.plan.horarios && pp.plan.horarios.desayuno === "08:15" && !/puntaje|perfil/.test(JSON.stringify(pp.plan)), pp && pp.plan.horarios);

    T.flujo("SIN-" + vk);
    await page.evaluate(() => otraPaciente());
    await page.fill("#busca-paciente", "marce"); await page.waitForSelector("#lista-pacientes li:not(.nueva)");
    await page.click("#lista-pacientes li:not(.nueva):not(.otra-emp)"); await page.waitForTimeout(400);
    ch("plan para otra persona: el cuestionario arranca vacío", (await page.$$("#hq-preguntas button.on")).length === 0 && (await page.inputValue("#hq-despierta")) === "07:00");
    await ctx.close(); await s.cerrar();
  }
  T.flujo("Z");
  ch("sin errores en la consola", errores.length === 0, errores.slice(0, 5));
  await browser.close();
  T.fin();
})().catch((e) => { console.error(e); process.exit(2); });
