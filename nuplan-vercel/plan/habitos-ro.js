/* NuPlan · Cuestionario de hábitos (la dinámica de la app del principio, pedido de Ro del 25/11):
   preguntas con puntaje → perfil de hábitos por área → micro hábitos para empezar → su día con horarios.
   Lo usan NuPlan (/herramientas/) y la app de la consultante (/mi-plan/, solo los horarios).
   Los textos se cambian acá y en ningún otro lado. */
(function (g) {
  "use strict";

  /* Áreas del perfil, en el orden en que se muestran, y los micro hábitos de Ro que les corresponden */
  var AREAS = [
    { k: "comidas", t: "Comidas del día", mh: ["Realizar mínimo las 4 comidas"] },
    { k: "agua", t: "Hidratación", mh: [] },
    { k: "vegetales", t: "Vegetales", mh: ["Una porción de vegetales en almuerzo y cena", "Sumar volumen a tus comidas"] },
    { k: "fibra", t: "Fibra", mh: ["Sumar más fibra en tu día"] },
    { k: "proteinas", t: "Proteínas", mh: ["Sumar proteínas en cada comida"] },
    { k: "descanso", t: "Descanso", mh: ["Cenar al menos dos horas antes de dormir", "Dormir 7 horas"] },
    { k: "calma", t: "Comer con calma", mh: ["Comer sin pantallas, masticando despacio"] },
    { k: "movimiento", t: "Movimiento", mh: ["Caminar 20 minutos por día"] },
    { k: "plan", t: "Planificación", mh: ["Planificar las comidas del día a la mañana", "Llevar vianda o snack al trabajo"] }
  ];

  /* Cada pregunta: id, área, texto y opciones [texto, puntos] de menos a más */
  var PREGUNTAS = [
    { id: "comidas", a: "comidas", t: "¿Cuántas comidas hace por día?", o: [["1 o 2", 0], ["3", 1], ["4", 2], ["5 o más", 3]] },
    { id: "desayuno", a: "comidas", t: "¿Desayuna?", o: [["Casi nunca", 0], ["A veces", 1], ["Casi siempre", 2], ["Todos los días", 3]] },
    { id: "agua", a: "agua", t: "¿Cuánta agua toma por día?", o: [["Menos de 2 vasos", 0], ["2 a 4 vasos", 1], ["5 a 7 vasos", 2], ["8 vasos o más", 3]] },
    { id: "vegetales", a: "vegetales", t: "¿Come vegetales en el almuerzo y en la cena?", o: [["Casi nunca", 0], ["En una de las dos", 1], ["En las dos, poquito", 2], ["En las dos, la mitad del plato", 3]] },
    { id: "fibra", a: "fibra", t: "¿Frutas, legumbres o cereales integrales?", o: [["Casi nunca", 0], ["Algunas veces por semana", 1], ["Casi todos los días", 2], ["Todos los días", 3]] },
    { id: "proteinas", a: "proteinas", t: "¿Hay proteína en sus comidas? (carne, huevo, lácteos, legumbres)", o: [["Casi nunca", 0], ["En una comida", 1], ["En el almuerzo y la cena", 2], ["En casi todas", 3]] },
    { id: "cena", a: "descanso", t: "¿Cuánto antes de dormir cena?", o: [["Se acuesta enseguida", 0], ["Una hora antes", 1], ["Dos horas antes", 2], ["Más de dos horas antes", 3]] },
    { id: "sueno", a: "descanso", t: "¿Cuántas horas duerme?", o: [["Menos de 5", 0], ["5 a 6", 1], ["6 a 7", 2], ["7 o más", 3]] },
    { id: "calma", a: "calma", t: "¿Cómo come la mayoría de las veces?", o: [["A las corridas, sin sentarse", 0], ["Con el celular o la tele", 1], ["En la mesa, a veces con pantalla", 2], ["En la mesa, sin pantallas", 3]] },
    { id: "movimiento", a: "movimiento", t: "¿Cuánto se mueve por semana?", o: [["Casi nada", 0], ["Menos de 1 hora", 1], ["De 1 a 2 horas y media", 2], ["Más de 2 horas y media", 3]] },
    { id: "plan", a: "plan", t: "¿Planifica lo que va a comer?", o: [["Nunca", 0], ["A veces", 1], ["Casi siempre", 2], ["Todos los días", 3]] }
  ];
  var MAXP = 3;

  function area(k) { return AREAS.filter(function (x) { return x.k === k; })[0]; }
  function pregunta(id) { return PREGUNTAS.filter(function (x) { return x.id === id; })[0]; }
  function puntosTxt(n) { return n === 1 ? "1 pt" : n + " pts"; }

  /* resp = { idPregunta: índice de la opción } → solo las respuestas válidas */
  function limpias(resp) {
    var r = {};
    Object.keys(resp || {}).forEach(function (id) {
      var q = pregunta(id), i = parseInt(resp[id], 10);
      if (q && i >= 0 && i < q.o.length) r[id] = i;
    });
    return r;
  }
  function puntaje(resp) {
    var r = limpias(resp), s = 0, n = 0;
    Object.keys(r).forEach(function (id) { s += pregunta(id).o[r[id]][1]; n++; });
    return { pts: s, max: PREGUNTAS.length * MAXP, respondidas: n, total: PREGUNTAS.length };
  }
  /* Perfil: por área, el % de lo que suman sus preguntas respondidas (null si no respondió ninguna) */
  function perfil(resp) {
    var r = limpias(resp);
    return AREAS.map(function (a) {
      var qs = PREGUNTAS.filter(function (q) { return q.a === a.k && r[q.id] != null; });
      if (!qs.length) return { k: a.k, t: a.t, pct: null };
      var s = 0; qs.forEach(function (q) { s += q.o[r[q.id]][1]; });
      var pct = Math.round(s * 100 / (qs.length * MAXP));
      return { k: a.k, t: a.t, pct: pct, nivel: pct < 34 ? "Para trabajar" : pct < 67 ? "En camino" : "Bien" };
    });
  }
  /* Las áreas para empezar: las tres más bajas (con algo para trabajar), de menor a mayor */
  function paraEmpezar(resp) {
    return perfil(resp).filter(function (x) { return x.pct != null && x.pct < 67; })
      .sort(function (a, b) { return a.pct - b.pct || AREAS.indexOf(area(a.k)) - AREAS.indexOf(area(b.k)); }).slice(0, 3);
  }
  /* Micro hábitos sugeridos: el primero de cada área para empezar; si sobra lugar, el segundo de la más baja */
  function sugeridos(resp, max) {
    max = max || 3;
    var out = [], areas = paraEmpezar(resp);
    areas.forEach(function (a) { var m = area(a.k).mh[0]; if (m && out.indexOf(m) < 0 && out.length < max) out.push(m); });
    areas.forEach(function (a) { area(a.k).mh.slice(1).forEach(function (m) { if (out.indexOf(m) < 0 && out.length < max) out.push(m); }); });
    return out;
  }

  /* ---- su día: los horarios de las cinco comidas según a qué hora se levanta y se acuesta */
  function aMin(h) { var m = String(h || "").match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; }
  function aHora(min) { min = ((Math.round(min / 15) * 15) % 1440 + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0"); }
  function horarios(despierta, duerme) {
    var a = aMin(despierta), b = aMin(duerme);
    if (a == null || b == null) return null;
    if (b <= a) b += 1440;
    if (b - a < 10 * 60) return null; // menos de 10 horas despierta: no se arma solo
    var des = a + 30, cena = b - 120;
    var alm = des + (cena - des) * 0.42, mm = (des + alm) / 2, mer = (alm + cena) / 2;
    return { desayuno: aHora(des), mm: aHora(mm), almuerzo: aHora(alm), merienda: aHora(mer), cena: aHora(cena) };
  }
  function horasTxt(h) { return h ? h + " hs" : ""; }

  /* Lo que se guarda en el plan (null si no hay nada cargado) */
  function resumen(resp, despierta, duerme, tocoHorario) {
    var r = limpias(resp), p = puntaje(r);
    var hs = tocoHorario || p.respondidas ? horarios(despierta, duerme) : null;
    if (!p.respondidas && !hs) return null;
    return { v: 1, resp: r, puntaje: p.pts, max: p.max, respondidas: p.respondidas, perfil: perfil(r), empezar: paraEmpezar(r).map(function (x) { return x.k; }),
      despierta: hs ? despierta : null, duerme: hs ? duerme : null, horarios: hs };
  }

  g.NPHab = { AREAS: AREAS, PREGUNTAS: PREGUNTAS, MAXP: MAXP, area: area, pregunta: pregunta, puntosTxt: puntosTxt, limpias: limpias,
    puntaje: puntaje, perfil: perfil, paraEmpezar: paraEmpezar, sugeridos: sugeridos, horarios: horarios, horasTxt: horasTxt, aMin: aMin, aHora: aHora, resumen: resumen };
})(typeof window !== "undefined" ? window : globalThis);
