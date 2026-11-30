// Plan por porciones (plan/porciones-ro.js): reparto según las calorías, desayuno de Ro, grupos con sus nombres,
// opciones propias, macronutrientes y menú de la semana. Sin navegador.
const path = require("path");
const RAIZ = process.env.SITIO || path.join(__dirname, "..", "nuplan-vercel");
require(path.join(RAIZ, "plan", "porciones-ro.js"));
const P = globalThis.NPPorc;
const T = require("./lib/chequeo.cjs").nuevo("U1 porciones");
const { ch } = T;

T.flujo("REPARTO");
for (const kcal of [1200, 1500, 1800, 2200, 2800]) {
  const p = P.nuevo({ kcal });
  const e = P.estado(p);
  ch(`${kcal}: la suma queda cerca del objetivo (±7 %)`, e.ok, e);
  ch(`${kcal}: el desayuno no tiene lácteo suelto ni grasa fija`, !p.comidas.desayuno.lac && !p.comidas.desayuno.gra, p.comidas.desayuno);
  ch(`${kcal}: el desayuno lleva proteína (lácteos y huevo)`, (p.comidas.desayuno.prot || 0) >= 1, p.comidas.desayuno);
  ch(`${kcal}: la cena sin carbohidrato por defecto`, !p.comidas.cena.carb, p.comidas.cena);
  ch(`${kcal}: almuerzo y cena con proteína`, p.comidas.almuerzo.prot >= 1 && p.comidas.cena.prot >= 1);
}
const cc = P.nuevo({ kcal: 1800, cenaSinCarbo: false });
ch("con «cena con carbohidrato», la cena lo lleva", cc.comidas.cena.carb >= 1, cc.comidas.cena);
ch("sin valor calórico arranca en 1500 y lo avisa", P.nuevo({}).kcal === 1500 && P.nuevo({}).sinValor === true);
const mas = P.cambiar(P.nuevo({ kcal: 1500 }), "almuerzo", "prot", 9);
ch("subir porciones mueve la suma y el estado lo dice", P.estado(mas).dif > 0 && !P.estado(mas).ok, P.estado(mas));
ch("no pasa de 12 por grupo", P.cambiar(mas, "almuerzo", "prot", 40).comidas.almuerzo.prot === 12);
ch("en 0 el grupo se va de la comida", !("prot" in P.cambiar(mas, "almuerzo", "prot", 0).comidas.almuerzo));
const re = P.rearmar(mas, 2000);
ch("«repartir de nuevo» vuelve al reparto del valor nuevo", re.kcal === 2000 && P.estado(re).ok, P.estado(re));

T.flujo("NOMBRES");
ch("grupos con los nombres de Ro", P.GRUPOS.map((g) => g.t).join("|") === "lácteos|carbohidratos|proteínas|vitaminas y minerales|grasa saludable", P.GRUPOS.map((g) => g.t));
ch("desayuno: «proteínas (lácteos y huevo)»", P.rotulo(2, "prot", "desayuno", { dieta: "n" }) === "2 porciones de proteínas (lácteos y huevo)");
ch("desayuno vegano: sin «lácteos y huevo»", P.rotulo(1, "prot", "desayuno", { dieta: "g" }) === "1 porción de proteínas");
ch("almuerzo: «proteínas» a secas", P.rotulo(2, "prot", "almuerzo", {}) === "2 porciones de proteínas");
ch("fruta: «vitaminas y minerales (frutas)»", P.rotulo(1, "fru", "mm", {}) === "1 porción de vitaminas y minerales (frutas)");
ch("grasa: «grasa saludable»", P.rotulo(3, "gra", "cena", {}) === "3 porciones de grasa saludable");
const todos = JSON.stringify(P.diario(P.nuevo({ kcal: 1600 })));
ch("el texto del plan ya no dice «grasa buena» ni «lácteo» suelto en el desayuno", !/grasa buena/.test(todos) && /proteínas \(lácteos y huevo\)/.test(todos));

T.flujo("OPCIONES");
const des = P.opciones({ dieta: "n" }, "desayuno", "prot").join(" | ");
ch("desayuno: leche, yogur, port salut, untable, 1 huevo, 2 claras, ricota", ["leche descremada", "yogur", "port salut", "untable", "1 huevo", "2 claras", "ricota"].every((x) => des.includes(x)), des);
ch("desayuno: sin queso fresco", !/queso fresco/.test(des), des);
const veg = P.opciones({ dieta: "g" }, "desayuno", "prot").join(" | ");
ch("desayuno vegano: sin lácteos ni huevo", !/leche descremada|yogur descremado|huevo|claras|ricota/.test(veg) && /soja|tofu|hummus/.test(veg), veg);
const gra = P.opciones({}, "mm", "gra").join(" | ");
ch("grasa saludable fuera de almuerzo y cena: frutos secos, palta y semillas", /almendras/.test(gra) && /palta/.test(gra) && /semillas/.test(gra), gra);
const propia = { opciones: { "desayuno.prot": ["1 vaso de kéfir", "  ", "2 claras"] } };
ch("las opciones de Ro mandan (y se limpian las vacías)", JSON.stringify(P.opciones(propia, "desayuno", "prot")) === JSON.stringify(["1 vaso de kéfir", "2 claras"]));
ch("en el desayuno no se agrega lácteo suelto", !P.agregables("desayuno", {}).some((g) => g.k === "lac"));
ch("en la merienda sí", P.agregables("merienda", {}).some((g) => g.k === "lac"));

T.flujo("MACROS");
const p = P.nuevo({ kcal: 1600 }), m = P.macros(p);
ch("proteínas, carbohidratos y grasas en gramos", m.p > 0 && m.c > 0 && m.g > 0, m);
ch("los % suman 100 (±2)", Math.abs(m.pct.p + m.pct.c + m.pct.g - 100) <= 2, m.pct);
ch("cierran con las calorías de las porciones (±5 %)", Math.abs(m.kcal - P.kcalDe(p.comidas)) <= P.kcalDe(p.comidas) * 0.05, { m: m.kcal, porc: P.kcalDe(p.comidas) });
const p2 = P.cambiar(p, "almuerzo", "prot", (p.comidas.almuerzo.prot || 0) + 1);
ch("una porción más de proteína suma 10 g", P.macros(p2).p - m.p === 10, { antes: m.p, ahora: P.macros(p2).p });

T.flujo("MENU");
const dias = [0, 1, 2, 3, 4, 5, 6].map((d) => P.menuDia(p, d, "desayuno"));
ch("el desayuno de cada día empieza con la infusión", dias.every((t) => /^Infusión · /.test(t)), dias[0]);
ch("cambia de un día a otro", new Set(dias).size >= 5, new Set(dias).size);
const n = Object.values(p.comidas.desayuno).reduce((a, b) => a + b, 0);
ch("tantos alimentos como porciones", dias.every((t) => t.replace(/^Infusión · /, "").split(" + ").length === n), { n, ej: dias[0] });
const conKefir = Object.assign({}, p, { opciones: { "desayuno.prot": ["1 vaso de kéfir"] } });
ch("la opción que suma Ro aparece en la semana", [0, 1, 2, 3, 4, 5, 6].some((d) => /kéfir/.test(P.menuDia(conKefir, d, "desayuno"))));
ch("almuerzo y cena no salen de acá (son las ideas de Ro)", !P.menuDia(p, 0, "almuerzo") || P.PRINCIPAL.almuerzo === 1);

T.flujo("PALABRAS");
const textos = []; (function junta(x) { if (typeof x === "string") textos.push(x); else if (x && typeof x === "object") Object.values(x).forEach(junta); })([P.GRUPOS, P.diario(P.nuevo({ kcal: 2000 })), P.VEGETALES, ["desayuno", "mm", "almuerzo", "merienda", "cena"].flatMap((mo) => P.GRUPOS.map((g) => P.opciones({}, mo, g.k)))]);
const todo = textos.join(" | ");
const prohibidas = todo.match(/\b(dieta|calor[íi]as?|kcal|kilos?|adelgazar|paciente|gente|prohibid[oa]|permitid[oa])\b/gi);
ch("lo que lee la consultante no tiene palabras prohibidas", !prohibidas, prohibidas);
T.fin();
