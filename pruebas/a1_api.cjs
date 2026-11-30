// Servidor: alta de una consultante (/api/alta) y avisos a la comunidad de GHL (/api/comunidad),
// con Supabase y GHL simulados. Revisa permisos, teléfono, que nada salga dos veces y qué viaja a GHL.
const path = require("path");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
const { levantar } = require("./lib/sitio.cjs");
const { crearDB, token, tabla } = require("./lib/supa.cjs");
const T = require("./lib/chequeo.cjs").nuevo("A1 alta y comunidad");
const { ch } = T;
const fs = require("fs");

(async () => {
  const db = crearDB({
    usuarios: [{ email: "ro@nuplan.com.ar" }, { email: "otra@x.com" }, { email: "lu@x.com" }, { email: "sin@x.com" }],
    profiles: [], programa_altas: [],
  });
  const [ro, otra, lu, sin] = db.usuarios;
  tabla(db, "profiles").push({ id: ro.id, role: "admin", first_name: "Rosana" }, { id: otra.id, role: "pending" });
  const s = await levantar({ raiz: RAIZ, db, puerto: 8841 });
  const post = async (fn, cuerpo, { quien = ro, origen = s.base } = {}) => {
    const h = { "content-type": "application/json" };
    if (origen) h.origin = origen;
    if (quien) h.authorization = "Bearer " + token(quien);
    const r = await fetch(s.base + "/api/" + fn, { method: "POST", headers: h, body: JSON.stringify(cuerpo) });
    let j = null; try { j = await r.json(); } catch {}
    return { st: r.status, j };
  };

  T.flujo("ALTA");
  let r = await post("alta", { nombre: "Lucía  Fernández Paz", email: "LU@x.com ", telefono: "011 5555-1234" });
  ch("Ro da de alta: 200", r.st === 200 && r.j.ok, r);
  ch("sin clave de mail, lo dice («sin_config») y no se cae", r.j.mail === "sin_config", r.j);
  ch("la comunidad recibe el alta", r.j.comunidad === "ok" && s.ghl.length === 1, { r: r.j, ghl: s.ghl });
  const g = s.ghl[0] && s.ghl[0].cuerpo;
  ch("a GHL va solo evento, mail, nombre, apellido, celular y día", g && JSON.stringify(Object.keys(g).sort()) === JSON.stringify(["apellido", "dia", "email", "evento", "nombre", "telefono"]), g);
  ch("mail en minúscula, nombre partido, celular +549…", g && g.email === "lu@x.com" && g.nombre === "Lucía" && g.apellido === "Fernández Paz" && g.telefono === "+5491155551234", g);
  const fila = tabla(db, "programa_altas").find((f) => f.email === "lu@x.com");
  ch("queda guardada con nombre y celular", fila && fila.nombre === "Lucía Fernández Paz" && fila.telefono === "+5491155551234", fila);
  ch("el link lleva a su app con el mail", /\/mi-plan\/\?m=lu%40x\.com$/.test(r.j.link), r.j.link);
  r = await post("alta", { nombre: "Lucía Fernández Paz", email: "lu@x.com" });
  ch("«mandarle el acceso de nuevo» no repite el aviso en GHL", r.st === 200 && r.j.comunidad === "ya" && s.ghl.length === 1, { r: r.j, n: s.ghl.length });
  r = await post("alta", { nombre: "Lucía Fernández Paz", email: "lu@x.com", telefono: "+54 9 11 4444 0000" });
  ch("si cambia el celular, sí avisa", r.j.comunidad === "ok" && s.ghl.length === 2 && s.ghl[1].cuerpo.telefono === "+5491144440000", s.ghl.map((x) => x.cuerpo.telefono));
  r = await post("alta", { nombre: "Ana Sosa", email: "ana@x.com", telefono: "11 15 5555 1234" });
  ch("celular con 15: 400 (así lo pide el texto)", r.st === 400, r);
  r = await post("alta", { nombre: "Ana Sosa", email: "ana@x.com", telefono: "123" });
  ch("celular que no se entiende: 400 con el ejemplo", r.st === 400 && /11 5555 1234/.test(r.j.error), r);
  r = await post("alta", { nombre: "A", email: "a@x.com" });
  ch("sin nombre: 400", r.st === 400 && /nombre/.test(r.j.error), r);
  r = await post("alta", { nombre: "Ana Sosa", email: "ana@x" });
  ch("mail mal escrito: 400", r.st === 400 && /mail/i.test(r.j.error), r);
  r = await post("alta", { nombre: "Ana Sosa", email: "ana@x.com" }, { quien: otra });
  ch("una cuenta pendiente no da de alta: 403", r.st === 403, r);
  r = await post("alta", { nombre: "Ana Sosa", email: "ana@x.com" }, { quien: null });
  ch("sin sesión: 401", r.st === 401, r);
  r = await post("alta", { nombre: "Ana Sosa", email: "ana@x.com" }, { origen: "https://otro-sitio.com" });
  ch("desde otra página: 403", r.st === 403, r);
  const antes = s.ghl.length;
  db.columnas = { programa_altas: ["email", "nombre", "creado_por", "mail_enviado", "id", "created_at"] };
  r = await post("alta", { nombre: "Ana Sosa", email: "ana@x.com", telefono: "11 3333 2222" });
  ch("base sin la columna del celular: se guarda igual", r.st === 200 && tabla(db, "programa_altas").some((f) => f.email === "ana@x.com" && !("telefono" in f)), r);
  ch("y a la comunidad le llega con el celular", s.ghl.length === antes + 1 && s.ghl[antes].cuerpo.telefono === "+5491133332222");
  delete db.columnas;
  db.faltan = ["programa_altas"];
  r = await post("alta", { nombre: "Eva Ruiz", email: "eva@x.com" });
  ch("sin la tabla: 503 y dice qué falta", r.st === 503 && /SQL/.test(r.j.error), r);
  delete db.faltan;
  db.ghlFalla = true;
  r = await post("alta", { nombre: "Eva Ruiz", email: "eva@x.com" });
  ch("GHL caído: el alta se guarda y avisa «error» en comunidad", r.st === 200 && r.j.comunidad === "error", r.j);
  db.ghlFalla = false;
  r = await post("alta", { nombre: "Eva Ruiz", email: "eva@x.com" });
  ch("al reintentar, sale", r.j.comunidad === "ok", r.j);

  T.flujo("HITOS");
  const n0 = s.ghl.length;
  r = await post("comunidad", { evento: "inicio", dia: 1 }, { quien: lu });
  ch("la consultante avisa que empezó", r.st === 200 && r.j.estado === "ok" && s.ghl.length === n0 + 1, r);
  const h = s.ghl[n0] && s.ghl[n0].cuerpo;
  ch("con su nombre y celular de la alta, y el día", h && h.evento === "inicio" && h.nombre === "Lucía" && h.telefono === "+5491144440000" && h.dia === 1, h);
  r = await post("comunidad", { evento: "inicio", dia: 2 }, { quien: lu });
  ch("el mismo hito no sale dos veces", r.st === 200 && r.j.estado === "ya" && s.ghl.length === n0 + 1, r);
  r = await post("comunidad", { evento: "unir", dia: 3 }, { quien: lu });
  ch("un hito antes de su día: 400", r.st === 400, r);
  r = await post("comunidad", { evento: "unir", dia: 15 }, { quien: lu });
  ch("Unir el día 15: sale", r.st === 200 && r.j.estado === "ok", r);
  r = await post("comunidad", { evento: "inventado", dia: 20 }, { quien: lu });
  ch("un aviso que no existe: 400", r.st === 400, r);
  r = await post("comunidad", { evento: "inicio", dia: 1 }, { quien: sin });
  ch("sin alta de Ro: 403 sin_alta", r.st === 403 && r.j.sin_alta === true, r);
  r = await post("comunidad", { evento: "inicio", dia: 1 }, { quien: null });
  ch("sin sesión: 401", r.st === 401, r);
  db.ghlFalla = true;
  r = await post("comunidad", { evento: "personalizar", dia: 29 }, { quien: lu });
  ch("GHL caído: 502 y se reintenta", r.st === 502 && r.j.reintentar === true, r);
  db.ghlFalla = false;
  r = await post("comunidad", { evento: "personalizar", dia: 30 }, { quien: lu });
  ch("después sale", r.st === 200 && r.j.estado === "ok", r);
  const salud = s.ghl.filter((x) => Object.keys(x.cuerpo || {}).some((k) => !["evento", "email", "nombre", "apellido", "telefono", "dia"].includes(k)));
  ch("ningún aviso lleva otros datos", salud.length === 0, salud);

  T.flujo("PAGINAS");
  const paginas = ["herramientas/index.html", "mi-plan/index.html"].map((f) => fs.readFileSync(path.join(RAIZ, f), "utf8")).join("");
  ch("la dirección del webhook no está en las páginas", !/leadconnectorhq|webhook-trigger/.test(paginas));
  ch("ni la clave de servicio", !/service_role|sb_secret_/.test(paginas));

  await s.cerrar();
  T.fin();
})().catch((e) => { console.error(e); process.exit(2); });
