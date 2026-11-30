// NuPlan · Nueva consulta (lo que el equipo usa en consultorio, ferias y empresas): buscar en todas las empresas,
// cargar a alguien nuevo ahí mismo, escalas con botones, cintura obligatoria o «No se pudo medir hoy», laboratorio
// con valores posibles, fecha válida. En celular y en compu.
const path = require("path");
const { chromium } = require("playwright");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
const { levantar } = require("./lib/sitio.cjs");
const { crearDB, tabla } = require("./lib/supa.cjs");
const { contexto, vigilar } = require("./lib/nav.cjs");
const T = require("./lib/chequeo.cjs").nuevo("N2 nueva consulta");
const { ch } = T;

function semilla() {
  const db = crearDB({ usuarios: [{ email: "equipo@nuplan.com.ar", password: "clave-eq" }], profiles: [], companies: [{ id: "c1", name: "Galeno", type: "fija" }, { id: "c2", name: "Mercado Libre", type: "feria" }],
    patients: [], sessions: [], lab_results: [], generated_documents: [], forms: [], form_responses: [] });
  tabla(db, "profiles").push({ id: db.usuarios[0].id, role: "nutritionist", first_name: "Equipo" });
  tabla(db, "patients").push(
    { id: "p1", first_name: "Marcela", last_name: "Prueba", sex: "Femenino", birth_date: "1978-05-10", initial_weight: 70, height: 165, status: "En Progreso", company: "Galeno", created_at: "2026-10-01T10:00:00Z" },
    { id: "p2", first_name: "Laura", last_name: "Feria", sex: "Femenino", birth_date: "1985-02-02", initial_weight: 60, height: 160, status: "En Progreso", company: "Mercado Libre", created_at: "2026-10-01T10:00:00Z" });
  tabla(db, "sessions").push({ id: "s1", patient_id: "p1", session_date: "2026-11-10", created_at: "2026-11-10T12:00:00Z", weight: 70, height: 165, girth_waist: 82, session_type: "Consulta", company: "Galeno" },
    { id: "s2", patient_id: "p2", session_date: "2026-11-12", created_at: "2026-11-12T12:00:00Z", weight: 60, height: 160, girth_waist: 76, session_type: "Consulta", company: "Mercado Libre" });
  return db;
}
async function escalas(page) {
  const n = await page.$$eval("#con-escalas .escala-b", (cs) => cs.filter((c) => c.offsetParent).length);
  for (let i = 0; i < n; i++) await page.locator("#con-escalas .escala-b:visible").nth(i).locator("button").nth(1).click();
  return n;
}

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  let puerto = 8871;
  for (const [vk, vp] of [["cel", { width: 390, height: 844 }], ["pc", { width: 1366, height: 900 }]]) {
    const db = semilla(), s = await levantar({ raiz: RAIZ, db, puerto: puerto++ });
    const ctx = await contexto(browser, s, { vp, storage: [{ name: "nutriapp.selectedCompany", value: "Galeno" }] });
    const page = await ctx.newPage(); vigilar(page, errores, () => T.R.flujo);
    await page.goto(s.base + "/herramientas/");
    await page.fill("#login-mail", "equipo@nuplan.com.ar"); await page.fill("#login-pass", "clave-eq"); await page.click("#btn-entrar");
    await page.waitForSelector("#p-inicio:not(.oculto)", { timeout: 10000 });

    T.flujo("BUSCAR-" + vk);
    await page.click(".tarjeta >> text=Nueva consulta");
    await page.fill("#busca-paciente-con", "laura"); await page.waitForTimeout(600);
    const otra = await page.$$eval("#lista-pacientes-con li", (l) => l.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
    ch("la búsqueda encuentra a alguien de otra empresa y dice cuál", otra.some((t) => /Laura Feria/.test(t) && /Mercado Libre/.test(t)), otra);

    T.flujo("NUEVA-" + vk);
    await page.fill("#busca-paciente-con", "Juana Pérez"); await page.waitForTimeout(500);
    await page.click("#lista-pacientes-con li.nueva");
    await page.waitForSelector("#con-nueva:not(.oculto)");
    ch("persona nueva: nombre y apellido ya escritos", (await page.inputValue("#cn-nombre")) === "Juana" && (await page.inputValue("#cn-apellido")) === "Pérez");
    await page.click('#cn-sexo button[data-v="Femenino"]');
    await page.fill("#c-peso", "64.5"); await page.fill("#c-talla", "162");
    await page.click("#btn-guardar-consulta"); await page.waitForTimeout(300);
    ch("sin las escalas no guarda y lo dice", /asterisco/.test(await page.textContent("#c-aviso")));
    const n = await escalas(page);
    ch("las escalas son botones a la vista (sin adherencia en la primera consulta)", n === 5, n);
    await page.click("#btn-guardar-consulta"); await page.waitForTimeout(300);
    ch("sin cintura no guarda y ofrece «No se pudo medir hoy»", /No se pudo medir hoy/.test(await page.textContent("#c-aviso")));
    await page.click("text=Cargar análisis"); await page.fill("#lab-glucose", "9999");
    await page.check("#c-sin-cintura");
    await page.click("#btn-guardar-consulta"); await page.waitForTimeout(400);
    ch("laboratorio imposible: lo frena con el rango", /no parece un valor posible/.test(await page.textContent("#c-aviso")), await page.textContent("#c-aviso"));
    await page.fill("#lab-glucose", "95");
    await page.click("#btn-guardar-consulta");
    await page.waitForSelector("#con-listo:not(.oculto)", { timeout: 8000 }).catch(() => {});
    const pac = tabla(db, "patients").find((p) => p.first_name === "Juana");
    const ses = pac && tabla(db, "sessions").find((x) => x.patient_id === pac.id);
    const lab = pac && tabla(db, "lab_results").find((x) => x.patient_id === pac.id);
    ch("guarda la persona en la empresa de hoy", !!pac && pac.company === "Galeno" && pac.last_name === "Pérez", pac);
    ch("y su consulta: peso con decimales, sin cintura, escalas", !!ses && ses.weight === 64.5 && ses.girth_waist == null && ses.energy_level != null && ses.session_type === "Consulta", ses);
    ch("y el laboratorio", !!lab && lab.glucose === 95, lab);

    T.flujo("OTRA-EMP-" + vk);
    await page.click(".marca, #btn-inicio, text=Inicio").catch(() => {});
    await page.evaluate(() => abrirConsulta()); await page.waitForTimeout(300);
    await page.fill("#busca-paciente-con", "laura"); await page.waitForTimeout(500);
    await page.click("#lista-pacientes-con li:has-text('Laura Feria')");
    await page.waitForTimeout(600);
    await page.fill("#c-cintura", "75"); await escalas(page);
    const nAd = await page.$$eval("#con-escalas .escala-b", (cs) => cs.filter((c) => c.offsetParent).length);
    ch("en su segunda consulta sí pide adherencia", nAd === 6, nAd);
    await page.fill("#c-fecha", "2031-01-01");
    await page.click("#btn-guardar-consulta"); await page.waitForTimeout(300);
    ch("fecha futura: no guarda", /fecha/.test(await page.textContent("#c-aviso")));
    await page.evaluate(() => { const d = new Date(); document.getElementById("c-fecha").value = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
    await page.click("#btn-guardar-consulta");
    await page.waitForSelector("#con-listo:not(.oculto)", { timeout: 8000 }).catch(() => {});
    const s2 = tabla(db, "sessions").filter((x) => x.patient_id === "p2" && x.id !== "s2");
    ch("la consulta queda en la empresa de la persona (Mercado Libre)", s2.length === 1 && s2[0].company === "Mercado Libre" && s2[0].girth_waist === 75 && s2[0].adherence != null, s2);
    ch("entra en la pantalla sin correrse", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await ctx.close(); await s.cerrar();
  }
  T.flujo("Z");
  ch("sin errores en la consola", errores.length === 0, errores.slice(0, 5));
  await browser.close();
  T.fin();
})().catch((e) => { console.error(e); process.exit(2); });
