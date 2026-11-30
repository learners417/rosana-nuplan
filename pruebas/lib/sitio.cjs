// Sirve nuplan-vercel como Vercel (vercel.json: rewrites y redirects), corre las funciones de /api con
// Request/Response de verdad, atiende el Supabase simulado en /supa y el webhook de GHL en /ghl.
// Uso: const s = await levantar({ raiz, db, puerto }); … s.cerrar()
const http = require("http"), fs = require("fs"), path = require("path");
const { pathToFileURL } = require("url");
const { atender } = require("./supa.cjs");

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };

function patron(src) {
  // /public/:path* → regex
  const rx = "^" + src.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\/:(\w+)\*/g, "(?:/(.*))?").replace(/:(\w+)/g, "([^/]+)") + "/?$";
  return new RegExp(rx);
}

function leerCuerpo(req) {
  return new Promise((ok) => { const p = []; req.on("data", (c) => p.push(c)); req.on("end", () => ok(Buffer.concat(p))); });
}

// Supabase y GHL simulados viven en un solo puerto por proceso: las funciones de /api leen la dirección al cargarse
// (y Node guarda los módulos), así que la dirección no cambia; cambia la base a la que apunta.
const ACTUAL = { db: null, ghl: [] };
let servicios = null;
const PUERTO_SERVICIOS = +(process.env.PUERTO_SERVICIOS || 8890);
async function levantarServicios() {
  if (servicios) return servicios;
  servicios = http.createServer(async (req, res) => {
    const u = new URL(req.url, `http://localhost:${PUERTO_SERVICIOS}`);
    const body = (await leerCuerpo(req)).toString();
    if (u.pathname.startsWith("/supa/")) {
      const h = {}; for (const [k, v] of Object.entries(req.headers)) h[k.toLowerCase()] = String(v);
      const r = await atender(ACTUAL.db, { method: req.method, url: u.href, headers: h, body });
      res.writeHead(r.status, r.headers); return res.end(r.body);
    }
    if (u.pathname.startsWith("/ghl/")) {
      let j = null; try { j = JSON.parse(body); } catch {}
      ACTUAL.ghl.push({ hook: u.pathname.slice(5), cuerpo: j });
      res.writeHead(ACTUAL.db && ACTUAL.db.ghlFalla ? 500 : 200, { "content-type": "application/json" }); return res.end('{"ok":true}');
    }
    res.writeHead(404); res.end();
  });
  await new Promise((ok) => servicios.listen(PUERTO_SERVICIOS, ok));
  servicios.unref();
  return servicios;
}

async function levantar({ raiz, db, puerto }) {
  await levantarServicios();
  const vercel = JSON.parse(fs.readFileSync(path.join(raiz, "vercel.json"), "utf8"));
  const rewrites = (vercel.rewrites || []).map((r) => ({ rx: patron(r.source), dest: r.destination }));
  const redirects = (vercel.redirects || []).map((r) => ({ rx: patron(r.source), dest: r.destination }));
  const ghl = [];
  ACTUAL.db = db; ACTUAL.ghl = ghl;
  const env = {
    NUPLAN_SUPABASE_URL: `http://localhost:${PUERTO_SERVICIOS}/supa`,
    SUPABASE_SERVICE_ROLE_KEY: "sb_secret_prueba",
    GHL_WEBHOOK_COMUNIDAD: `http://localhost:${PUERTO_SERVICIOS}/ghl/comunidad`,
    GHL_WEBHOOK_AVISOS: `http://localhost:${PUERTO_SERVICIOS}/ghl/avisos`,
    APP_URL: `http://localhost:${puerto}`,
  };
  Object.assign(process.env, env);
  for (const k of ["RESEND_API_KEY", "ANTHROPIC_API_KEY", "CRON_SECRET"]) delete process.env[k];
  const funciones = {};

  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, `http://localhost:${puerto}`);
      let p = decodeURIComponent(u.pathname);
      // Supabase simulado
      if (p.startsWith("/supa/")) {
        const body = (await leerCuerpo(req)).toString();
        const h = {}; for (const [k, v] of Object.entries(req.headers)) h[k.toLowerCase()] = String(v);
        const r = await atender(ACTUAL.db, { method: req.method, url: u.href, headers: h, body });
        res.writeHead(r.status, r.headers); return res.end(r.body);
      }
      // GHL simulado
      if (p.startsWith("/ghl/")) {
        const body = (await leerCuerpo(req)).toString();
        let j = null; try { j = JSON.parse(body); } catch {}
        ACTUAL.ghl.push({ hook: p.slice(5), cuerpo: j });
        const st = db.ghlFalla ? 500 : 200;
        res.writeHead(st, { "content-type": "application/json" }); return res.end('{"ok":true}');
      }
      // funciones
      const mf = p.match(/^\/api\/([\w-]+)$/);
      if (mf) {
        const archivo = path.join(raiz, "api", mf[1] + ".mjs");
        if (!fs.existsSync(archivo)) { res.writeHead(404); return res.end("no"); }
        const mod = funciones[archivo] || (funciones[archivo] = await import(pathToFileURL(archivo).href + "?v=" + Date.now()));
        const fn = mod[req.method] || (mod.default && mod.default[req.method]) || mod.default;
        if (typeof fn !== "function") { res.writeHead(405); return res.end(""); }
        const body = req.method === "GET" || req.method === "HEAD" ? undefined : await leerCuerpo(req);
        const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) headers.set(k, String(v));
        const pedido = new Request(u.href, { method: req.method, headers, body });
        const r = await fn(pedido);
        const hs = {}; r.headers.forEach((v, k) => (hs[k] = v));
        res.writeHead(r.status, hs); return res.end(Buffer.from(await r.arrayBuffer()));
      }
      for (const r of redirects) if (r.rx.test(p)) { res.writeHead(307, { location: r.dest }); return res.end(); }
      let f = path.join(raiz, p);
      if (!f.startsWith(raiz)) { res.writeHead(403); return res.end(); }
      const existe = (x) => fs.existsSync(x) && fs.statSync(x).isFile();
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
      if (!existe(f)) { const rw = rewrites.find((r) => r.rx.test(p)); if (rw) f = path.join(raiz, rw.dest); }
      if (!existe(f) && existe(f + ".html")) f = f + ".html";
      if (!existe(f)) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("NOT_FOUND"); }
      res.writeHead(200, { "content-type": TIPOS[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(f).pipe(res);
    } catch (e) {
      console.error("sitio:", e);
      res.writeHead(500); res.end(String(e && e.stack || e));
    }
  });
  await new Promise((ok) => srv.listen(puerto, ok));
  return { base: `http://localhost:${puerto}`, ghl, db, cerrar: () => new Promise((ok) => srv.close(ok)) };
}
module.exports = { levantar };
