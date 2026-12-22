"""Vault de ejemplo con datos inventados y fechas relativas a hoy. Sirve para probar la Agenda, para los tests y para las capturas."""
import random
from datetime import date, timedelta
from pathlib import Path

from .journal import DIAS, MESES

SUBJECTS = [("Cálculo", "Cálc", 12), ("Física", "Fís", 16), ("Programación", "Prog", 19), ("Historia del Arte", "Arte", 23), ("Estadística", "Est", 27)]
TOPICS = {
    "Cálculo": ["Límites y continuidad", "Derivadas: regla de la cadena", "Integrales por partes", "Series numéricas", "Simulacro de examen"],
    "Física": ["Cinemática en dos dimensiones", "Leyes de Newton con rozamiento", "Trabajo y energía", "Movimiento armónico", "Problemas del curso pasado"],
    "Programación": ["Listas y diccionarios", "Funciones y parámetros", "Ordenación y búsqueda", "Clases y objetos", "Examen de otro año"],
    "Historia del Arte": ["Románico y gótico", "Renacimiento italiano", "Barroco español", "Vanguardias", "Comentar cinco láminas"],
    "Estadística": ["Probabilidad condicionada", "Variables aleatorias", "Distribución normal", "Contraste de hipótesis", "Repaso de fórmulas"],
}
QUESTIONS = [
    ("¿Qué complejidad tiene la búsqueda binaria?", ["O(n)", "O(log n)", "O(n log n)", "O(1)"], "b", "En cada paso se descarta la mitad de la lista."),
    ("¿Qué necesita siempre una función recursiva para terminar?", ["Un bucle", "Una variable global", "Un caso base", "Dos parámetros"], "c", "Sin caso base se llama a sí misma sin fin."),
    ("¿Qué estructura saca primero lo último que entró?", ["Cola", "Pila", "Árbol", "Diccionario"], "b", "Es LIFO: last in, first out."),
    ("¿Cuál de estas ordenaciones es O(n log n) en el peor caso?", ["Burbuja", "Inserción", "Selección", "Mezcla"], "d", "Quicksort puede llegar a O(n²); la mezcla, no."),
    ("¿Qué devuelve len([1, [2, 3]])?", ["1", "2", "3", "Un error"], "b", "La lista de dentro cuenta como un solo elemento."),
    ("¿Qué guarda un diccionario?", ["Pares de clave y valor", "Solo números", "Elementos ordenados", "Funciones"], "a", "Se accede al valor por su clave."),
]
FLASH = ["Teorema del valor medio :: Hay un punto donde la derivada es igual a la pendiente media del intervalo.",
         "Derivada de ln(x) :: 1/x", "Integral de cos(x) :: sen(x) + C", "Serie armónica :: Diverge, aunque sus términos tienden a cero.",
         "Regla de L'Hôpital :: Para 0/0 o ∞/∞: se derivan numerador y denominador por separado."]


def test_note(title, start=0):
    out = ["---", "type: reference", "---", f"# {title}", ""]
    for i, (q, opts, ok, why) in enumerate(QUESTIONS[start:] + QUESTIONS[:start], 1):
        good = opts["abcd".index(ok)]
        out += [f"**{i}. {q}**", *(f"- {k}) {t}" for k, t in zip("abcd", opts)), "", "> [!success]- Solución", f"> **{ok})** {good}", f"> {why}", ""]
    return "\n".join(out)


def build(folder, today=None):
    """Escribe el vault en `folder` y devuelve los ajustes que le tocan."""
    folder, t, rnd = Path(folder), today or date.today(), random.Random(7)
    def day(n):
        return (t + timedelta(days=n)).isoformat()
    def write(name, text):
        p = folder / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text.rstrip("\n") + "\n", encoding="utf-8", newline="\n")
    write("Tareas.md", f"""# Tareas

### Tareas abiertas
- [ ] Clase de Física #clase 🔁 every week 📅 {day(-13)} ⏰ 15:30
- [ ] Clase de Cálculo #clase 🔁 every week 📅 {day(-12)} ⏰ 16:30
- [ ] Entregar la práctica de Programación #entrega 📅 {day(2)} ⏰ 23:59
\t- [x] Función de ordenar
\t- [x] Casos de prueba
\t- [ ] Memoria en PDF
\t- La memoria, de dos páginas como mucho
- [ ] Gimnasio #personal 🔁 every week 📅 {day(0)} ⏰ 19:30
- [ ] Dentista #personal 📅 {day(1)} ⏰ 17:30
- [ ] Fin de semana en la montaña #personal 🛫 {day(5)} 📅 {day(7)}
- [ ] Cumpleaños de la abuela #personal 🔁 every year 📅 {day(9)}
- [ ] Pagar el piso #personal 🔁 every month 📅 {day(4)}
- [ ] Buscar prácticas de verano #personal
- [ ] Devolver los libros a la biblioteca #personal 📅 {day(-1)}
""" + "\n".join(f"- [ ] {n} · Examen final #examen 📅 {day(d)} ⏰ {'09:30' if i % 2 else '15:30'}" for i, (n, _, d) in enumerate(SUBJECTS)) + """

### Tareas completadas
""")
    plan = []
    slots = ["10:30", "11:25", "17:00"]
    used = {0: ["10:30", "11:25", "17:00"]}
    for at, tm, done, what in ((0, "10:30", True, "Cálculo · Problemas de límites"), (0, "17:00", False, "Programación · Recursividad y hacer «Test Programación - Listas y recursividad»"),
                               (0, "17:55", False, "Física · Fórmulas de cinemática, sin mirar"), (-2, "17:55", False, "Estadística · Combinatoria: diez problemas")):
        plan.append((at, tm, f"- [{'x' if done else ' '}] {what} #estudio 📅 {day(at)} ⏰ {tm}" + (f" ✅ {day(at)}" if done else "")))
    def free(n):
        for s in slots:
            if s not in used.setdefault(n, []):
                used[n].append(s)
                return s
    for i, (n, _, d) in enumerate(SUBJECTS):
        for k, topic in enumerate(TOPICS[n]):
            at = max(-9, d - 14 + k * 3 - i)
            while not (tm := free(at)):
                at += 1
            done = at < 0 and not (i == 1 and k == 0)
            plan.append((at, tm, f"- [{'x' if done else ' '}] {n} · {topic} #estudio 📅 {day(at)} ⏰ {tm}" + (f" ✅ {day(at)}" if done else "")))
    write("Plan de estudio.md", "# Plan de estudio\n\n## Sesiones\n" + "\n".join(x[2] for x in sorted(plan)))
    for n, _, _ in SUBJECTS:
        write(f"Asignaturas/{n}/{n}.md", f"# {n}\n\nApuntes y material de la asignatura. Plan en [[Plan de estudio]].\n")
        for k, topic in enumerate(TOPICS[n][:4], 1):
            cards = "\n\n## Tarjetas\n" + "\n".join(f"- {c}" for c in FLASH) if n == "Cálculo" and k == 1 else ""
            write(f"Asignaturas/{n}/Tema {k} - {topic.split(':')[0]}.md", f"# {topic}\n\nResumen del tema para repasar antes del examen.{cards}\n")
    write("Asignaturas/Programación/Tests/Test Programación - Listas y recursividad.md", test_note("Test Programación - Listas y recursividad"))
    write("Asignaturas/Programación/Tests/Test Programación - Ordenación.md", test_note("Test Programación - Ordenación", 3))
    log_t, log_f = [], []
    for n in range(-70, 1):
        if rnd.random() < 0.3:
            continue
        for h in rnd.sample([10, 11, 12, 17, 18, 19], rnd.choice([1, 1, 2, 2, 3])):
            sj = rnd.choice(SUBJECTS)[0]
            log_f.append(f"- {day(n)} {h}:{rnd.choice(['15', '30', '50'])} · {rnd.choice([25, 45, 45, 45, 50])} min · {sj} · {rnd.choice(TOPICS[sj])}")
    for n, ok in ((-20, 2), (-13, 3), (-6, 4), (-2, 5)):
        bad = ", ".join(map(str, sorted(rnd.sample(range(1, 7), 6 - ok))))
        log_t.append(f"- {day(n)} 12:10 · [[Test Programación - Listas y recursividad]] · {ok}/6 · fallé: {bad}")
    write("Registro de la Agenda.md", "# Registro de la Agenda\n\n## Tests\n" + "\n".join(log_t) + "\n\n## Bloques de estudio\n" + "\n".join(log_f))
    grades = {"Cálculo": (4, [("Parcial", 30, "4,5"), ("Entregas", 10, "8"), ("Examen final", 60, "")]),
              "Física": (4, [("Laboratorio", 20, "7,25"), ("Parcial", 20, ""), ("Examen final", 60, "")]),
              "Programación": (3.5, [("Prácticas", 40, "9"), ("Examen final", 60, "")]),
              "Historia del Arte": (0, [("Trabajo", 30, "~7"), ("Exposición", 20, "6,5"), ("Examen final", 50, "")]),
              "Estadística": (4, [("Parcial", 40, "2"), ("Examen final", 60, "")])}
    g = "# Notas del curso\n"
    for n, (low, rows) in grades.items():
        g += f"\n## {n}\n" + (f"Mínimo en el final: {str(low).replace('.', ',')}\n" if low else "") + "\n| Parte | Peso | Nota | Final |\n|---|---|---|---|\n"
        g += "\n".join(f"| {p} | {w} | {v} | {'sí' if p == 'Examen final' else 'no'} |" for p, w, v in rows) + "\n"
    write("Notas del curso.md", g)
    done = [("Álgebra", 8.1), ("Informática", 7.4), ("Química", 5.2), ("Dibujo técnico", 6.3), ("Empresa", 6.8), ("Inglés", 9), ("Física I", 4.1)]
    write("Expediente.md", "# Expediente\n\nCréditos de la carrera: 240\n\n| Asignatura | Curso | Créditos | Nota |\n|---|---|---|---|\n"
          + "\n".join(f"| {n} | {day(-300)[:4]}/{(int(day(-300)[:4]) + 1) % 100:02} | {9 if n == 'Álgebra' else 6} | {str(v).replace('.', ',')} |" for n, v in done))
    names = ["Dormir 8 horas", "Moverme", "Leer un rato"]
    days = []
    for n in range(-30, 0):
        did = [x for x in names if rnd.random() < 0.65]
        if did:
            days.append(f"- {day(n)} · {', '.join(did)}")
    write("Hábitos.md", "# Hábitos\n\n## Mis hábitos\n" + "\n".join(f"- {x}" for x in names) + "\n\n## Registro\n" + "\n".join(days))
    phrases = ["Buena mañana, por la tarde ya no rendía", "Entendí los bucles de una vez", "Poco, pero algo es algo", "Día de biblioteca, me cundió mucho", "No abrí los apuntes",
               "El tema era más corto de lo que pensaba", "Repasar con tarjetas me funciona", "Me distraje con el móvil toda la tarde", "Todo lo del plan, y a las siete ya estaba libre"]
    for i, n in enumerate(range(-33, 0)):
        if rnd.random() < 0.7:
            d = t + timedelta(days=n)
            write(f"Notas diarias/{d.month:02d} - {MESES[d.month - 1]} {d.year}/{d.isoformat()}.md",
                  f"# {DIAS[d.weekday()]}, {d.day} de {MESES[d.month - 1].lower()} de {d.year}\n\n## Sesión 1 — 21:{i + 10}: Cierre del día\n\n{phrases[i % len(phrases)]}\n\n### Lo que se hizo\n- Repasar apuntes")
    monday = t - timedelta(days=t.weekday() + 7)
    write("Rewind.md", f"# Rewind\n\n## Semana del {monday.isoformat()}\n\nLas mañanas te funcionan. Las tardes se te van en cuanto coges el móvil.\n\n- **Prueba esta semana:** dejarlo en otra habitación de cinco a siete.")
    return {"subjects": [{"name": n, "short": s} for n, s, _ in SUBJECTS]}
