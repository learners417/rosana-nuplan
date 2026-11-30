// Anota cada chequeo y termina con el resumen «Nombre · ok=N mal=M».
function nuevo(nombre) {
  const R = { ok: 0, mal: [], flujo: "" };
  return {
    R,
    flujo(f) { R.flujo = f; },
    ch(texto, cond, detalle) {
      const l = "[" + R.flujo + "] " + texto + (detalle !== undefined && !cond ? " · " + JSON.stringify(detalle).slice(0, 500) : "");
      if (cond) { R.ok++; console.log("  ok  " + l); } else { R.mal.push(l); console.log("  MAL " + l); }
    },
    fin() {
      console.log(`\n${nombre} · ok=${R.ok} mal=${R.mal.length}`);
      process.exitCode = R.mal.length ? 1 : 0;
    },
  };
}
module.exports = { nuevo };
