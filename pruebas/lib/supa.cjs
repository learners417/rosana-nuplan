// Supabase simulado para las pruebas de NuPlan: una base en memoria con lo que usan las apps
// (PostgREST: select/insert/update/upsert/delete con filtros, orden, límites y conteo; auth con
// contraseña y con código; las funciones rpc que llaman las apps y el servidor).
// Lo usan las páginas (Playwright intercepta *.supabase.co) y las funciones de /api (por NUPLAN_SUPABASE_URL).
const crypto = require("crypto");

function uuid() { return crypto.randomUUID(); }
function b64url(o) { return Buffer.from(JSON.stringify(o)).toString("base64url"); }
function token(u, segundos = 3600) {
  const exp = Math.floor(Date.now() / 1000) + segundos;
  return [b64url({ alg: "HS256", typ: "JWT" }), b64url({ sub: u.id, email: u.email, role: "authenticated", exp }), "firma"].join(".");
}
function deToken(t) {
  try { const p = JSON.parse(Buffer.from(String(t).split(".")[1], "base64url").toString()); return p.exp * 1000 > Date.now() ? p : null; } catch { return null; }
}

function crearDB(semilla = {}) {
  const db = { tablas: {}, usuarios: [], codigos: {}, avisos: {}, usos: {}, log: [], falla: {} };
  for (const [k, v] of Object.entries(semilla)) {
    if (k === "usuarios") db.usuarios = v.map((u) => Object.assign({ id: uuid(), password: "clave" }, u));
    else db.tablas[k] = v.map((f) => Object.assign({}, f));
  }
  return db;
}
function tabla(db, n) { return (db.tablas[n] = db.tablas[n] || []); }

// ---- valores y filtros
function valorDe(fila, col) {
  // col puede ser json: input->patientData, output->>x
  const partes = col.split(/->>?/);
  let v = fila[partes[0]];
  for (let i = 1; i < partes.length; i++) v = v == null ? undefined : v[partes[i]];
  return v;
}
function lit(s) {
  if (s === "null") return null;
  if (s === "true") return true;
  if (s === "false") return false;
  return s;
}
function cmp(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  const na = Number(a), nb = Number(b);
  if (typeof a !== "boolean" && a !== "" && b !== "" && isFinite(na) && isFinite(nb) && !/^\d{4}-\d\d-\d\d/.test(String(a))) return na - nb;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}
function likeRx(p, i) { return new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[%*]/g, ".*") + "$", i ? "i" : ""); }
function partirLista(s) {
  // a,b,"c,d"
  const out = []; let cur = "", q = false, prof = 0;
  for (const ch of s) {
    if (ch === '"') { q = !q; continue; }
    if (!q && ch === "(") prof++;
    if (!q && ch === ")") prof--;
    if (!q && prof === 0 && ch === ",") { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur !== "") out.push(cur);
  return out;
}
function cumple(fila, col, expr) {
  let neg = false;
  if (expr.startsWith("not.")) { neg = true; expr = expr.slice(4); }
  const i = expr.indexOf(".");
  const op = expr.slice(0, i), arg = expr.slice(i + 1);
  const v = valorDe(fila, col);
  let r;
  switch (op) {
    case "eq": r = v != null && String(v) === String(lit(arg)); if (typeof v === "boolean") r = v === lit(arg); break;
    case "neq": r = v != null && String(v) !== String(arg); break;
    case "gt": r = v != null && cmp(v, arg) > 0; break;
    case "gte": r = v != null && cmp(v, arg) >= 0; break;
    case "lt": r = v != null && cmp(v, arg) < 0; break;
    case "lte": r = v != null && cmp(v, arg) <= 0; break;
    case "like": r = v != null && likeRx(arg, false).test(String(v)); break;
    case "ilike": r = v != null && likeRx(arg, true).test(String(v)); break;
    case "is": r = arg === "null" ? v == null : arg === "true" ? v === true : arg === "false" ? v === false : false; break;
    case "in": { const l = partirLista(arg.replace(/^\(|\)$/g, "")); r = v != null && l.map(String).includes(String(v)); break; }
    case "cs": { try { const want = JSON.parse(arg); r = Array.isArray(v) ? [].concat(want).every((x) => v.includes(x)) : v && typeof v === "object" && Object.entries(want).every(([k, x]) => JSON.stringify(v[k]) === JSON.stringify(x)); } catch { r = false; } break; }
    default: r = true;
  }
  return neg ? !r : r;
}
function cumpleOr(fila, expr) {
  // (a.eq.1,b.ilike.*x*,and(c.eq.2,d.eq.3))
  const partes = partirLista(expr.replace(/^\(|\)$/g, ""));
  return partes.some((p) => {
    if (p.startsWith("and(")) return partirLista(p.slice(4, -1)).every((q) => { const j = q.indexOf("."); return cumple(fila, q.slice(0, j), q.slice(j + 1)); });
    const j = p.indexOf("."); return cumple(fila, p.slice(0, j), p.slice(j + 1));
  });
}
const RESERVADOS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function filtrar(filas, params) {
  let r = filas;
  for (const [k, v] of params) {
    if (RESERVADOS.has(k)) continue;
    if (k === "or") r = r.filter((f) => cumpleOr(f, v));
    else if (k === "and") r = r.filter((f) => partirLista(v.replace(/^\(|\)$/g, "")).every((q) => { const j = q.indexOf("."); return cumple(f, q.slice(0, j), q.slice(j + 1)); }));
    else r = r.filter((f) => cumple(f, k, v));
  }
  return r;
}
function ordenar(filas, order) {
  if (!order) return filas;
  const claves = order.split(",").map((o) => { const [c, dir, nulls] = o.split("."); return { c, desc: dir === "desc", nf: nulls === "nullsfirst" }; });
  return filas.slice().sort((a, b) => {
    for (const k of claves) {
      const va = valorDe(a, k.c), vb = valorDe(b, k.c);
      if (va == null || vb == null) { if (va == null && vb == null) continue; const x = va == null ? 1 : -1; return k.nf ? -x : (k.desc ? -x : x) * (k.desc ? -1 : 1); }
      const c = cmp(va, vb); if (c) return k.desc ? -c : c;
    }
    return 0;
  });
}
function proyectar(db, nombre, filas, select) {
  if (!select || select === "*") return filas.map((f) => Object.assign({}, f));
  const cols = partirLista(select.replace(/\s+/g, ""));
  return filas.map((f) => {
    const o = {};
    for (let c of cols) {
      const m = c.match(/^(?:(\w+):)?(\w+)(?:!\w+)?\((.*)\)$/);
      if (m) {
        const alias = m[1] || m[2], rel = m[2], sub = m[3];
        const fk = rel.replace(/s$/, "") + "_id";
        if (fk in f) { const x = tabla(db, rel).find((y) => y.id === f[fk]); o[alias] = x ? proyectar(db, rel, [x], sub)[0] : null; }
        else { const fk2 = nombre.replace(/s$/, "") + "_id"; o[alias] = proyectar(db, rel, tabla(db, rel).filter((y) => y[fk2] === f.id), sub); }
        continue;
      }
      if (c === "*") { Object.assign(o, f); continue; }
      const [orig, alias] = c.includes(":") ? c.split(":").reverse() : [c, c];
      const k = orig.split("::")[0];
      o[alias.split("::")[0].replace(/.*->>?/, "")] = valorDe(f, k);
    }
    return o;
  });
}
function completar(nombre, fila) {
  const f = Object.assign({}, fila);
  if (!("id" in f) && nombre !== "programa_estado") f.id = uuid();
  if (!f.created_at) f.created_at = new Date().toISOString();
  return f;
}

// ---- rpc
function rpc(db, nombre, p, u) {
  switch (nombre) {
    case "nuplan_aviso_tomar": { const a = db.avisos[p.p_id]; if (!a) { db.avisos[p.p_id] = "en_curso"; return "nuevo"; } return a === "enviado" ? "enviado" : "en_curso"; }
    case "nuplan_aviso_marcar": { if (p.p_enviado) db.avisos[p.p_id] = "enviado"; else delete db.avisos[p.p_id]; return null; }
    case "nuplan_uso_publico": { const k = p.p_funcion + "|" + p.p_clave; db.usos[k] = (db.usos[k] || 0) + 1; return db.usos[k] > p.p_tope_clave ? "tope_clave" : "ok"; }
    case "programa_mensajes_leidos": return null;
    case "es_equipo": { const p = u && tabla(db, "profiles").find((x) => x.id === u.id); return !!p && p.role !== "pending"; }
    case "programa_guardar": {
      if (!u) return { __error: 401, message: "sin sesión" };
      const t = tabla(db, "programa_estado"); let f = t.find((x) => x.user_id === u.id);
      if (f && (p.p_ver || 0) !== f.ver) return { ok: false, estado: f.estado, ver: f.ver, ahora: Date.now() };
      if (!f) { f = { user_id: u.id, email: u.email, ver: 0 }; t.push(f); }
      f.estado = p.p_estado; f.resumen = p.p_resumen; f.ver = (f.ver || 0) + 1; f.updated_at = new Date().toISOString();
      return { ok: true, ver: f.ver, ahora: Date.now() };
    }
    case "borrar_paciente": { const id = p.p_id || p.p_patient_id || p.id; for (const t of ["lab_results", "sessions", "form_responses"]) db.tablas[t] = tabla(db, t).filter((f) => f.patient_id !== id); db.tablas.patients = tabla(db, "patients").filter((f) => f.id !== id); return true; }
    default:
      if (db.rpc && db.rpc[nombre]) return db.rpc[nombre](p, u, db);
      return { __error: 404, message: `Could not find the function public.${nombre}` };
  }
}

function json(status, cuerpo, extra = {}) {
  return { status, headers: Object.assign({ "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" }, extra), body: cuerpo === undefined ? "" : JSON.stringify(cuerpo) };
}

// pedido: { method, url (string), headers (minúsculas), body (string) }
async function atender(db, pedido) {
  const url = new URL(pedido.url);
  const ruta = url.pathname.replace(/^\/supa/, "");
  const h = pedido.headers || {};
  if (pedido.method === "OPTIONS") return json(204);
  const auth = (h.authorization || "").replace(/^Bearer\s+/i, "");
  const yo = deToken(auth);
  const usuario = yo && db.usuarios.find((u) => u.id === yo.sub);
  let cuerpo = null;
  try { cuerpo = pedido.body ? JSON.parse(pedido.body) : null; } catch { cuerpo = null; }
  db.log.push({ m: pedido.method, r: ruta + url.search, cuerpo });

  // ---- auth
  if (ruta.startsWith("/auth/v1/")) {
    const sesion = (u) => ({ access_token: token(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-" + u.id, user: usuarioPublico(u) });
    if (ruta === "/auth/v1/token") {
      const g = url.searchParams.get("grant_type");
      if (g === "password") {
        const u = db.usuarios.find((x) => x.email === String(cuerpo.email).toLowerCase() && x.password === cuerpo.password);
        return u ? json(200, sesion(u)) : json(400, { error: "invalid_grant", error_description: "Invalid login credentials", code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      if (g === "refresh_token") { const u = db.usuarios.find((x) => "r-" + x.id === cuerpo.refresh_token); return u ? json(200, sesion(u)) : json(400, { error: "invalid_grant" }); }
    }
    if (ruta === "/auth/v1/otp") {
      const mail = String(cuerpo.email || "").toLowerCase();
      if (!db.usuarios.find((x) => x.email === mail)) { if (cuerpo.create_user === false) return json(422, { msg: "Signups not allowed for otp", code: "otp_disabled" }); db.usuarios.push({ id: uuid(), email: mail, password: null }); }
      db.codigos[mail] = "123456"; return json(200, {});
    }
    if (ruta === "/auth/v1/verify") {
      const mail = String(cuerpo.email || "").toLowerCase(); const u = db.usuarios.find((x) => x.email === mail);
      return u && db.codigos[mail] === String(cuerpo.token) ? json(200, sesion(u)) : json(403, { code: "otp_expired", msg: "Token has expired or is invalid" });
    }
    if (ruta === "/auth/v1/user") return usuario ? json(200, usuarioPublico(usuario)) : json(401, { msg: "invalid JWT" });
    if (ruta === "/auth/v1/logout") return json(204);
    if (ruta === "/auth/v1/recover") return json(200, {});
    return json(404, { msg: "auth simulado: " + ruta });
  }

  // ---- rpc
  const mr = ruta.match(/^\/rest\/v1\/rpc\/(\w+)/);
  if (mr) {
    const v = rpc(db, mr[1], cuerpo || {}, usuario);
    if (v && v.__error) return json(v.__error, { message: v.message, code: "PGRST202" });
    return json(200, v);
  }

  // ---- tablas
  const mt = ruta.match(/^\/rest\/v1\/(\w+)$/);
  if (!mt) return json(404, { message: "ruta simulada desconocida " + ruta });
  const nombre = mt[1];
  if (db.falla[nombre]) { const f = db.falla[nombre]; if (!f.metodo || f.metodo === pedido.method) return json(f.status || 500, { message: f.message || "falla simulada", code: f.code || "XX000" }); }
  if (db.faltan && db.faltan.includes(nombre)) return json(404, { message: `Could not find the table 'public.${nombre}' in the schema cache`, code: "PGRST205" });
  const t = tabla(db, nombre);
  const params = [...url.searchParams.entries()];
  const prefer = h.prefer || "";
  const unObjeto = /vnd\.pgrst\.object/.test(h.accept || "");
  const sel = url.searchParams.get("select");
  if (sel && db.columnas && db.columnas[nombre]) {
    const faltan = partirLista(sel.replace(/\s+/g, "")).filter((c) => !/[(*]/.test(c)).map((c) => c.split(":").pop().split("::")[0].split("->")[0]).filter((c) => !db.columnas[nombre].includes(c));
    if (faltan.length) return json(400, { message: `column ${nombre}.${faltan[0]} does not exist`, code: "42703" });
  }
  const devolver = (filas, status = 200) => {
    let todas = filas;
    if (unObjeto) {
      if (todas.length !== 1) return todas.length === 0 && /maybe/.test(h["x-client-info"] || "") ? json(200, null) : json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${todas.length} rows` });
      return json(status, todas[0]);
    }
    return json(status, todas);
  };

  if (pedido.method === "GET" || pedido.method === "HEAD") {
    let filas = ordenar(filtrar(t, params), url.searchParams.get("order"));
    const total = filas.length;
    let off = +url.searchParams.get("offset") || 0, lim = url.searchParams.get("limit");
    const rango = h.range && h.range.match(/(\d+)-(\d+)/);
    if (rango) { off = +rango[1]; lim = +rango[2] - +rango[1] + 1; }
    filas = filas.slice(off, lim != null ? off + +lim : undefined);
    const extra = /count=exact/.test(prefer) ? { "content-range": `${off}-${off + filas.length - 1}/${total}` } : {};
    if (pedido.method === "HEAD") return json(200, undefined, extra);
    const out = proyectar(db, nombre, filas, sel);
    if (unObjeto) {
      if (out.length === 1) return json(200, out[0], extra);
      return json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${out.length} rows` });
    }
    return json(200, out, extra);
  }
  if (db.columnas && db.columnas[nombre] && cuerpo && (pedido.method === "POST" || pedido.method === "PATCH")) {
    const extraCol = [].concat(cuerpo).flatMap((f) => Object.keys(f)).find((c) => !db.columnas[nombre].includes(c));
    if (extraCol) return json(400, { message: `Could not find the '${extraCol}' column of '${nombre}' in the schema cache`, code: "PGRST204" });
  }
  const repr = /return=representation/.test(prefer);
  if (pedido.method === "POST") {
    const filas = [].concat(cuerpo || []);
    const upsert = /resolution=merge-duplicates/.test(prefer);
    const conflicto = (url.searchParams.get("on_conflict") || "id").split(",");
    const hechas = [];
    for (const f of filas) {
      const previa = upsert && t.find((x) => conflicto.every((c) => x[c] != null && String(x[c]) === String(f[c])));
      if (previa) { Object.assign(previa, f, { updated_at: new Date().toISOString() }); hechas.push(previa); continue; }
      if (!upsert && db.unicos && db.unicos[nombre] && t.some((x) => db.unicos[nombre].every((c) => x[c] != null && String(x[c]) === String(f[c])))) return json(409, { code: "23505", message: "duplicate key value violates unique constraint" });
      const n = completar(nombre, f); t.push(n); hechas.push(n);
    }
    if (!repr) return json(201, undefined);
    return devolver(proyectar(db, nombre, hechas, sel), 201);
  }
  if (pedido.method === "PATCH") {
    const filas = filtrar(t, params);
    if (db.soloLectura && db.soloLectura.includes(nombre)) return repr ? devolver([], 200) : json(204);
    filas.forEach((f) => Object.assign(f, cuerpo));
    if (!repr) return json(204);
    return devolver(proyectar(db, nombre, filas, sel));
  }
  if (pedido.method === "DELETE") {
    const filas = filtrar(t, params);
    db.tablas[nombre] = t.filter((f) => !filas.includes(f));
    if (!repr) return json(204);
    return devolver(proyectar(db, nombre, filas, sel));
  }
  return json(405, { message: "método" });
}
function usuarioPublico(u) { return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: {}, user_metadata: u.meta || {}, created_at: "2026-01-01T00:00:00Z" }; }

module.exports = { crearDB, atender, token, uuid, usuarioPublico, tabla };
