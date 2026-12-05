# -*- coding: utf-8 -*-
"""Capítulo 1 de «Recuperá tu energía en 90 días» · correcciones de Rosana (5 dic 2026).

El código que armó el PDF del 19 nov no está en el repo. Para no rehacer las 23 páginas, este script
parte de ese PDF (base-2026-11-19.pdf) y, en las páginas que cambian, borra solo el texto y vuelve a
escribirlo encima con WeasyPrint, con las mismas letras, tamaños y colores. Lo demás (fondos, íconos,
tarjetas, casilleros y campos para completar en pantalla) queda tal cual.

    python3 correcciones.py            # escribe ../../capitulo-1-recupera-tu-energia.pdf

Para cambiar un texto: se edita PAGINAS más abajo y se vuelve a correr.
"""
import io, os, sys
import pdfplumber
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ContentStream, NameObject
from weasyprint import HTML

AQUI = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.join(AQUI, "base-2026-11-19.pdf")
SALIDA = os.environ.get("SALIDA", os.path.join(AQUI, "..", "..", "capitulo-1-recupera-tu-energia.pdf"))
W, H = 481.889764, 680.314961

TINTA, TERRA, TERRA_D, GRIS, GRIS2, ROSA_Q = "#1a1a1a", "#e8472a", "#c53a1e", "#6b7280", "#5f6672", "#f6a29a"

FONTS = f"""
@font-face{{font-family:DMS;src:url(file://{AQUI}/fonts/DMSans-Regular.ttf);font-weight:400}}
@font-face{{font-family:DMS;src:url(file://{AQUI}/fonts/DMSans-Medium.ttf);font-weight:500}}
@font-face{{font-family:DMS;src:url(file://{AQUI}/fonts/DMSans-Bold.ttf);font-weight:700}}
@font-face{{font-family:DMD;src:url(file://{AQUI}/fonts/DMDisplay-Bold.ttf);font-weight:700}}
@font-face{{font-family:SM;src:url(file://{AQUI}/fonts/SpaceMono-Regular.woff);font-weight:400}}
@font-face{{font-family:SM;src:url(file://{AQUI}/fonts/SpaceMono-Bold.woff);font-weight:700}}
"""

# ---------- piezas ----------
def label(texto, y=58.0):
    return dict(x=74.8, y=y, f="SM", s=11.5, c=TERRA_D, ls=".06em", t=texto)

def pagina_n(n):
    return dict(x=0, y=649.0, w=W, f="SM", s=11.5, c=GRIS, al="center", t=str(n))

def parrafos(x, y, w, textos, s=14.0, lh=21.0, gap=9.7, f="DMS", wt=400, c=TINTA):
    html = "".join(f'<p style="margin:0 0 {gap}pt">{t}</p>' for t in textos)
    return dict(x=x, y=y, w=w, f=f, wt=wt, s=s, lh=lh, c=c, t=html)

def debajo(gap, x, w, textos, **kw):
    """Párrafos que siguen a la pieza anterior, con gap pt de aire entre una y otra."""
    p = parrafos(x, None, w, textos, **kw)
    p["gap"] = gap
    return p

def capitular(letra, x, y, w, primeras, resto, y_resto):
    """Letra capital de 62 pt y las dos primeras líneas a 17 pt, como abren las historias."""
    return [dict(x=x, y=y, f="DMD", wt=700, s=62, c=TERRA, t=letra),
            dict(x=x + 52.1, y=y - 2.0, w=w - 52.1, f="DMS", s=17, lh=23.8, c=TINTA, t=primeras),
            parrafos(x, y_resto, w, resto)]

# ---------- lo que cambia, página por página (las de la base, contadas desde 1) ----------
HISTORIA_1 = [
    "Ponía muchísimo esmero en cada plan: calculado, prolijo, impecable, con cada detalle en su lugar. "
    "Y funcionaba, al menos durante las primeras semanas. Al tercer mes, la persona empezaba a perder constancia. "
    "Al cuarto, faltaba a una consulta. Al sexto, ya no volvía.",
    "Los planes terminaban guardados en un cajón, uno tras otro, y yo no lograba entender por qué.",
    "Llegué a pensar seriamente en abandonar la profesión. No le encontraba sentido a cobrar una consulta "
    "sabiendo cuál sería el destino de ese papel.",
]
HISTORIA_2 = [
    "No la abandoné. Justo en ese momento empecé mi posgrado en Nutrición Clínica en la Universidad Favaloro. "
    "Allí tuve como docente a una psicóloga especialista en trastornos de la conducta alimentaria, y nunca olvidé "
    "una frase suya: «La comida es la llave para entrar al conflicto».",
    "Ese fue el comienzo. A partir de entonces me especialicé en trastornos de la alimentación en el Hospital Durand, "
    "y mi manera de trabajar cambió para siempre.",
    "Una consulta dejó de ser, para mí, una pregunta sobre <i>qué</i> come una persona. Empezó a ser una pregunta "
    "sobre <i>por qué</i> come y <i>cómo</i> lo hace. De ese cambio de mirada nació todo lo que vas a leer en este libro.",
]
H_SUB = dict(f="DMS", wt=700, s=16, c=TERRA_D)
LABORATORIO = [
    "Hubo otra experiencia que me transformó, y la viví en mi propio cuerpo.",
    "Atravesé una etapa de mucha exigencia. Trabajaba sin descanso, comía lo que podía y cuando podía, y llegaba "
    "a la noche agotada, sin energía para mi familia y sin ganas de nada. Yo era la nutricionista y, sin embargo, "
    "no lograba resolver lo que me pasaba.",
    "Fue entonces cuando empecé a probar en mí misma lo que hoy aplico con las mujeres que acompaño: comer "
    "respetando mis ritmos y prestar atención al estrés, no solamente al plato. En ese camino me ayudó mucho el "
    "ayurveda. Lejos de ser algo místico, es una tradición de miles de años que observa los ritmos del cuerpo: a qué "
    "hora pide alimento, en qué momentos rendimos más y cuándo nuestra energía decae. Mi formación occidental no me "
    "había dado esa mirada.",
    "Y la energía volvió. Por eso, cuando una mujer me cuenta lo que le pasa, no la escucho solo desde la teoría: "
    "la escucho desde la experiencia.",
]
LA_HOJA = [
    "Hay una tercera historia, y es la que más indignación me provocó.",
    "A una amiga con tiroiditis de Hashimoto la atendieron en cuatro minutos. Le entregaron una hoja con un plan "
    "y salió de la consulta peor de lo que había entrado: esa hoja le despertó una relación compulsiva con la "
    "comida que antes no tenía.",
    "No culpo a quien la atendió. Cuestiono la forma de atender a la que nos acostumbramos: consultas rápidas, la "
    "misma hoja para todas y, enseguida, la próxima paciente. Cuatro minutos, una hoja y nada más. En ese apuro se "
    "olvida que detrás de cada hoja hay una persona.",
    "Este libro está escrito para esa persona.",
]
FIRMA = "Rosana Roldán · Lic. en Nutrición"

def cita(texto):
    return [dict(x=48.2, y=136.2, f="DMD", wt=700, s=150, c=ROSA_Q, t="«"),
            dict(x=48.2, y=259.5, w=410, f="DMD", wt=700, s=32, lh=36.5, c=TERRA_D, t=texto),
            dict(x=48.2, y=353.9, f="SM", s=12, c=GRIS2, t=FIRMA)]

def dimension(nombre, texto):
    return f"<b>{nombre}.</b> {texto}"

def chip(x, texto, c="#fff"):
    return dict(x=x, y=92.7, f="SM", s=11.5, c=c, t=texto)

JUEGO = [  # (escena, solución) · la 1 entra en tres líneas, las demás en dos (las filas del original)
    ("Llegás a las seis de la tarde sin energía, y lo único que te levanta es algo dulce.",
     "Energética: es tu energía que cae a última hora de la tarde."),
    ("Después de una discusión te comés un paquete entero.",
     "Emocional: la discusión fue antes que el paquete."),
    ("Almorzás un sándwich y a la hora ya tenés hambre.",
     "Física: al plato le faltó algo que te sostenga."),
    ("Comés una factura y pensás: «ya arruiné el día».",
     "Mental: lo que pesa es lo que te decís, no la factura."),
    ("Salteás el almuerzo y a la noche comés de más.",
     "Energética, y también física: el horario cambia lo que pasa después."),
    ("Estás aburrida y buscás algo para picar.",
     "Emocional: el aburrimiento también se come."),
    ("Antes de empezar ya pensás: «no voy a poder».",
     "Mental: es tu voz interna, antes de que empieces."),
    ("Tu almuerzo es un plato de fideos y nada más.",
     "Física: lo concreto del plato, y lo que le falta."),
]

PAGINAS = {
    3: [label("ANTES DEL DÍA 1"),
        dict(x=48.2, y=89.5, w=310, f="DMD", wt=700, s=32, lh=34.6, c=TINTA, ls="-.015em",
             t="Cuatro minutos,<br>una hoja y nada más"),
        *capitular("C", 48.2, 169.0, 385.5, "uando me recibí, creía que era la nutricionista perfecta.",
                   HISTORIA_1 + HISTORIA_2[:1], 224.0),
        pagina_n(3)],
    4: [parrafos(48.2, 56.6, 385.5, HISTORIA_2[1:]),
        dict(x=48.2, y=None, after=0, gap=13, w=385.5, lh=21, t="Mi cuerpo, mi primer laboratorio", **H_SUB),
        debajo(11, 48.2, 385.5, LABORATORIO[:3]),
        pagina_n(4)],
    5: [parrafos(48.2, 56.6, 385.5, LABORATORIO[3:]),
        dict(x=48.2, y=None, after=0, gap=13, w=385.5, lh=21, t="La hoja", **H_SUB),
        debajo(11, 48.2, 385.5, LA_HOJA),
        pagina_n(5)],
    6: cita("¿Qué estás comiendo de<br>verdad?"),
    7: [label("LO QUE HAY DEBAJO"),
        chip(74.6, "Física"), chip(153.6, "Emocional"), chip(253.8, "Energética"), chip(361.0, "Mental"),
        dict(x=48.2, y=134.4, w=385.5, f="DMS", wt=700, s=18, lh=23.4, c=TINTA,
             t="Comer tiene cuatro dimensiones, y una hoja mira solo una."),
        debajo(12, 48.2, 385.5, [
            dimension("Física", "Qué comés, cuánto y en qué momento. Es la única dimensión que contempla una hoja."),
            dimension("Emocional", "Qué te impulsa a comer: el cansancio, el enojo, el aburrimiento, la soledad."),
            dimension("Energética", "Cómo llegás al final del día: tus ritmos, tu descanso y el momento en que tu energía empieza a decaer."),
            dimension("Mental", "Lo que te decís antes de comer, mientras comés y, sobre todo, después."),
            "Todo lo que probaste hasta hoy se ocupó únicamente de la primera. Es como pintar una pared con humedad: "
            "durante unas semanas luce impecable, pero tarde o temprano la mancha vuelve a aparecer.",
            "En NuPlan trabajamos las cuatro dimensiones, siguiendo un orden: primero observar, luego comprender, "
            "después construir tu plan y, finalmente, sostenerlo con autonomía."]),
        pagina_n(7)],
    12: "dia1",
    14: "juego",
    15: [label("CAPÍTULO 1 · SEMANA 1"),
         dict(x=48.2, y=88.0, w=300, f="DMD", wt=700, s=34, lh=35.4, c=TINTA, ls="-.01em",
              t="Lo que se come<br>cuando nadie mira"),
         dict(x=48.2, y=167.1, f="SM", s=11.5, c=GRIS2, t="Una historia del consultorio"),
         *capitular("E", 48.2, 208.5, 385.5,
                    "n mis comienzos atendía en el interior, en mi pueblo, donde todos nos conocíamos.", [
             "Por eso no era raro que me cruzara con mis consultantes en la panadería. Y más de una vez las vi "
             "esconder todo lo que compraban apenas me veían.",
             "Durante un tiempo creí que se escondían de mí, de la nutricionista que seguramente les iba a decir algo.",
             "Hasta que un día lo comprendí: no se escondían de mí. Se escondían de ellas mismas.",
             "Esas mujeres no necesitaban que yo les recordara que las facturas no estaban en el plan. Lo sabían de "
             "memoria. Lo que les pasaba era otra cosa: comían con vergüenza. Y lo que se come con vergüenza se come "
             "rápido, a escondidas, sin prestarle atención. Al día siguiente, es como si nunca hubiera existido.",
             "Y lo que no se mira no se puede cambiar."], 264.2),
         pagina_n(15)],
    16: cita("No se escondían de mí. Se<br>escondían de ellas mismas."),
    17: [label("LO QUE HAY DEBAJO"),
         chip(74.6, "Física", GRIS2), chip(153.6, "Emocional"), chip(253.8, "Energética", GRIS2), chip(361.0, "Mental"),
         dict(x=48.2, y=134.4, w=385.5, f="DMS", wt=700, s=18, lh=23.4, c=TINTA,
              t="Esta semana hiciste algo que parece fácil y no lo es: mirar sin cambiar nada. Tu plato antes del "
                "primer bocado, las veces que comiste parada, los lugares donde comiste."),
         debajo(12, 48.2, 385.5, [
             "No es para que yo te controle. Es para que dejes de esconderte de vos.",
             "Mirar sin juzgarte es el primer paso de todo el método. Y cuando mires tu semana, no busques errores: "
             "buscá lo que se repite."]),
         pagina_n(17)],
    18: "checklist",
    20: [label("UNA PREGUNTA PARA VOS"),
         dict(x=48.2, y=88.1, w=385.5, f="DMD", wt=700, s=26, lh=29.9, c=TERRA_D,
              t="¿Hay alimentos que comés<br>con culpa o con vergüenza?"),
         dict(x=93.0, y=315.6, f="SM", s=11.5, c=TERRA_D, ls=".06em", t="TU REGLA · 01"),
         dict(x=66.3, y=342.2, f="DMD", wt=700, s=20, c=TINTA, t="Mi regla de esta semana"),
         dict(x=66.3, y=436.5, f="DMS", s=12, c=GRIS2, t="Una frase, con tus palabras: algo que vas a hacer."),
         dict(x=77.2, y=506.5, f="SM", s=9.5, c="#fff", ls=".06em", t="SEMANA"),
         dict(x=84.4, y=520.0, f="DMD", wt=700, s=26, c="#fff", t="01"),
         dict(x=145.7, y=501.1, f="DMS", wt=700, s=14, c=TINTA, t="Sello de la semana"),
         dict(x=180.3, y=524.8, w=230, f="DMS", s=12.5, lh=16.2, c=TINTA,
              t="Hice mis invitaciones, leí el capítulo y<br>escribí mi regla."),
         pagina_n(20)],
    21: [label("SOLUCIONES"),
         dict(x=48.2, y=87.4, f="DMD", wt=700, s=26, c=TINTA, t="Juego 1 · ¿Qué dimensión es?"),
         *[x for i, (_, sol) in enumerate(JUEGO) for x in (
             dict(x=59.5, y=127.8 + i * 15.77, f="SM", wt=700, s=11, c=TERRA_D, t=f"{i + 1}."),
             dict(x=75.7, y=127.2 + i * 15.77, w=350, f="DMS", s=11, c=TINTA, t=sol))],
         pagina_n(21)],
}


def dia1():
    out = [label("TU RECORRIDO · NUTRIR"),
           dict(x=48.2, y=87.3, f="DMD", wt=700, s=50, c=TERRA, t="01"),
           dict(x=103.6, y=114.7, f="SM", s=11, c=GRIS2, t="días 1 a 7"),
           dict(x=350.5, y=156.1, f="SM", s=9.5, c=TERRA_D, ls=".06em", t="ESTÁS ACÁ"),
           dict(x=48.2, y=179.7, f="DMD", wt=700, s=23, c=TINTA, t="Descubrí tu forma de comer"),
           dict(x=68.6, y=212.6, f="SM", s=10, c=GRIS2, t="Tu invitación · 5 a 10 min")]
    for y0, n, xn, verbo, texto in [
        (242.5, "1", 69.0, "OBSERVÁ", "Antes del primer bocado del día, mirá tu plato tres segundos. No lo cambies ni lo juzgues: solo miralo."),
        (336.3, "2", 66.2, "OBSERVÁ", "Contá cuántas veces comiste parada hoy.<br>No cambies nada: solo contá."),
        (413.5, "3", 65.9, "JUGÁ", 'Jugá a «¿Qué dimensión es?». <span style="font-family:SM;font-weight:400;font-size:10.5pt;color:%s">· pág. 14</span>' % TERRA_D)]:
        out += [dict(x=62.6, y=y0, f="SM", s=9.5, c=GRIS, ls=".06em", t="DÍA"),
                dict(x=xn, y=y0 + 11.9, f="DMD", wt=700, s=25, c=TERRA, t=n),
                dict(x=117.4, y=y0 + 7.3, f="SM", s=10, c=TERRA_D, ls=".06em", t=verbo),
                dict(x=117.4, y=y0 + 21.5, w=280, f="DMS", wt=700, s=13, lh=16.5, c=TINTA, t=texto)]
    return out + [pagina_n(12)]


def juego():
    out = [label("JUEGO 1 · SEMANA 1"),
           dict(x=48.2, y=87.4, f="DMD", wt=700, s=26, c=TINTA, t="¿Qué dimensión es?"),
           dict(x=48.2, y=124.4, w=385.5, f="DMS", s=14.5, lh=20.3, c=TINTA,
                t="Marcá en qué dimensión pasa cada escena. A veces son<br>dos: también vale."),
           *[dict(x=x, y=172.1, f="DMS", s=12, c=GRIS2, t=t) for x, t in
             [(67.5, "Física ·"), (127.1, "Emocional ·"), (212.9, "Energética ·"), (300.0, "Mental")]],
           *[dict(x=x, y=219.3, f="SM", s=10, c=TERRA_D, ls=".06em", t=t) for x, t in
             [(271.7, "FÍS"), (315.4, "EMO"), (359.0, "ENE"), (402.7, "MEN")]]]
    for i, (esc, _) in enumerate(JUEGO):
        n = [255.7, 303.1, 343.0, 383.0, 422.9, 462.9, 502.8, 542.7][i]   # dónde va el número de cada fila
        out += [dict(x=58.0, y=n, f="SM", wt=700, s=11.5, c=TERRA_D, t=str(i + 1)),
                dict(x=78.2, y=n + 5.2, w=172, f="DMS", s=11.8, lh=14.85, c=TINTA, t=esc, vc=1)]
    out += [dict(x=48.2, y=583.1, f="DMD", wt=700, s=17, c=TINTA, t="Acertaste"),
            dict(x=188.8, y=583.1, f="DMD", wt=700, s=17, c=TINTA, t="de 8"),
            dict(x=312.5, y=588.6, f="DMS", s=12, c=TINTA,
                 t='Soluciones <span style="font-family:SM;font-size:10.5pt;color:%s">· pág. 21</span>' % TERRA_D),
            pagina_n(14)]
    return out


def checklist():
    out = [label("ANTES DE SEGUIR"),
           dict(x=48.2, y=87.4, f="DMD", wt=700, s=26, c=TINTA, t="Marcá lo que te pasa")]
    for y, t in [(142.7, "Como parada o en el auto"), (186.9, "Como lo que queda en el plato de otro"),
                 (231.1, "Hay cosas que como y no cuento"), (275.2, "Como distinto cuando alguien me mira"),
                 (319.4, "Como más cuando estoy sola")]:
        out.append(dict(x=97.5, y=y, f="DMS", s=14, c=TINTA, t=t))
    out += [dict(x=74.8, y=368.0, f="SM", s=11.5, c=TERRA_D, ls=".06em", t="COMPLETÁ LA FRASE"),
            dict(x=48.2, y=398.3, f="DMS", wt=700, s=15, c=TINTA, t="Cuando como a escondidas, después me digo…"),
            dict(x=48.2, y=488.3, f="DMS", wt=700, s=15, c=TINTA, t="Lo que más se repitió en mi diario esta semana fue…"),
            pagina_n(18)]
    return out


ESPECIALES = {"dia1": dia1, "juego": juego, "checklist": checklist}

# ---------- armado ----------
# Cada pieza va en una caja con posición absoluta. «y» es dónde queda el borde de arriba de las letras
# (la misma medida que da pdfplumber), así se calca la posición del original. Una pieza con y=None va
# debajo de la anterior (gap = espacio entre la última línea y la primera de esta).
ASC = {}   # corrección por letra y tamaño: arriba de la caja → arriba de las letras (se mide)


def css_pieza(p, top):
    lh = p.get("lh", p["s"] * 1.2)
    st = [f"left:{p['x']}pt", f"top:{top}pt", f"font-family:{p['f']}", f"font-weight:{p.get('wt', 400)}",
          f"font-size:{p['s']}pt", f"line-height:{lh}pt", f"color:{p['c']}"]
    if p.get("w"): st.append(f"width:{p['w']}pt")
    else: st.append("white-space:nowrap")
    if p.get("al"): st.append(f"text-align:{p['al']}")
    if p.get("ls"): st.append(f"letter-spacing:{p['ls']}")
    return ";".join(st)


def html_pagina(piezas, offs, alturas):
    out, prev_bottom = [], 0.0
    for i, p in enumerate(piezas):
        lh = p.get("lh", p["s"] * 1.2)
        alto = alturas.get(i, lh)
        if p.get("y") is None:
            box = prev_bottom + p.get("gap", 10)
        else:
            box = p["y"] - offs.get(i, 0.0)
            if p.get("vc"):   # centrado vertical en la fila: y es el centro de la caja
                box = p["y"] - alto / 2
        out.append(f'<div class="p" id="p{i}" style="{css_pieza(p, box)}">{p["t"]}</div>')
        prev_bottom = box + alto
    return "".join(out)


def render(piezas, offs, alturas):
    doc = f"""<html><head><style>{FONTS}
@page{{size:{W}pt {H}pt;margin:0}} html,body{{margin:0;background:transparent}}
.p{{position:absolute}} p{{orphans:1;widows:1}} b{{font-weight:700}}
</style></head><body>{html_pagina(piezas, offs, alturas)}</body></html>"""
    return HTML(string=doc).render()


def cajas_de(d):
    cajas = {}
    def walk(b):
        el = getattr(b, "element", None)
        if el is not None and el.get("class") == "p" and hasattr(b, "position_y"):
            k = int(el.get("id")[1:])   # la caja más alta de ese div es el bloque entero
            if k not in cajas or b.margin_height() > cajas[k].margin_height():
                cajas[k] = b
        for c in getattr(b, "children", None) or []:
            walk(c)
    walk(d.pages[0]._page_box)
    return cajas


def medir(piezas):
    """Primera pasada: mide la altura de cada caja y dónde caen las letras; segunda: corrige la posición."""
    offs, alturas = {}, {}
    d = render(piezas, offs, alturas)
    for i, b in cajas_de(d).items():
        alturas[i] = b.margin_height() * 0.75
    d = render(piezas, offs, alturas)
    chars = pdfplumber.open(io.BytesIO(d.write_pdf())).pages[0].chars
    for i, b in cajas_de(d).items():
        p = piezas[i]
        if p.get("y") is None or p.get("vc"): continue
        x0, x1, y0 = b.position_x * .75, (b.position_x + b.margin_width()) * .75, b.position_y * .75
        dentro = [c for c in chars if x0 - 1 <= c["x0"] <= x1 + 1 and y0 - 3 <= c["top"] <= y0 + p.get("lh", p["s"] * 1.2)
                  and abs(c["size"] - p["s"]) < 0.6]
        if dentro:
            offs[i] = min(c["top"] for c in dentro) - y0
    return render(piezas, offs, alturas)


def sin_texto(pagina, reader):
    cs = ContentStream(pagina.get_contents(), reader)
    ops, dentro = [], False
    for operandos, op in cs.operations:
        if op == b"BT": dentro = True; continue
        if op == b"ET": dentro = False; continue
        if not dentro: ops.append((operandos, op))
    cs.operations = ops
    pagina[NameObject("/Contents")] = cs


def main():
    reader = PdfReader(BASE)
    writer = PdfWriter(clone_from=reader)
    for n, piezas in sorted(PAGINAS.items()):
        if isinstance(piezas, str):
            piezas = ESPECIALES[piezas]()
        capa = PdfReader(io.BytesIO(medir(piezas).write_pdf())).pages[0]
        pag = writer.pages[n - 1]
        sin_texto(pag, writer)
        pag.merge_page(capa)
        print("página", n, "lista")
    writer.add_metadata({"/Title": "Recuperá tu energía en 90 días · Capítulo 1", "/Author": "Rosana Roldán"})
    writer.compress_identical_objects(remove_identicals=True, remove_orphans=True)
    with open(SALIDA, "wb") as f:
        writer.write(f)
    print("→", os.path.abspath(SALIDA))


if __name__ == "__main__":
    main()
