# Agenda para Obsidian

Una agenda de estudio que vive en tu ordenador y guarda todo en tu vault de Obsidian. Sin cuenta, sin nube y sin instalar librerías: solo hace falta Python.

![Vista Hoy: el cielo marca la hora y debajo está lo que toca](docs/hoy.jpg)

*[English below](#in-english)*

## Qué hace

| Vista | Para qué sirve |
|---|---|
| **Hoy** | Lo que toca ahora, lo que viene y los días que faltan para cada examen. El sol sale y se pone a la hora de tu ciudad. |
| **Semana** y **Mes** | Calendario completo. Arrastra una tarea a otro día para moverla. |
| **Tareas** | Todo por fecha, con filtros. Puedes elegir varias y moverlas a la vez. |
| **Exámenes** | Cada día hasta el último final, qué nota necesitas en cada uno para aprobar y cómo queda la media de la carrera. |
| **Estudiar** | Repaso diario, test y tarjetas sacados de tus propias notas. Lo que fallas vuelve antes. |
| **Progreso** | Rachas, horas y notas de tus test. |

Además:

- **Escribe como hablas:** «dentista el jueves a las 17:30», «gimnasio cada martes a las 19».
- **Reorganizar** (tecla `R`): si te quedas atrás, busca hueco a lo pendiente antes de cada examen. Ves el resultado antes de aceptarlo.
- **Cerrar el día** (tecla `C`): guarda en tu nota diaria lo hecho y una frase tuya, recoloca lo que falta y Hoy se apaga hasta mañana.
- **Rewind** (tecla `V`): tu semana o tu mes, con la frase de cada día y lo que estudiaste.
- **Temporizador** con sonido de fondo, **hábitos**, tareas que se repiten y pasos dentro de cada tarea.
- **Buscador** (`Ctrl+K`) de notas, PDF, tareas y funciones.
- **Calendarios `.ics`:** importa los de tu universidad y exporta el tuyo.
- **Tema claro y oscuro, con seis fondos**, y `Ctrl+Z` para deshacer cualquier cambio.

| | |
|---|---|
| ![Cerrar el día: Hoy se acabó](docs/noche.jpg) | ![Rewind de la semana](docs/rewind.jpg) |
| ![Reorganizar](docs/reorganizar.jpg) | ![Qué nota necesito](docs/notas.jpg) |
| ![Progreso](docs/progreso.jpg) | ![Mes, en tema oscuro](docs/mes.jpg) |

## Empezar

Necesitas [Python](https://www.python.org/downloads/) 3.10 o posterior y un navegador de 2024 o más nuevo (en Mac, Safari 17.5).

1. Descarga el proyecto con **Code → Download ZIP** y descomprímelo, o clónalo:

   ```
   git clone https://github.com/pepeeilloo/agenda-obsidian.git
   ```

2. Ábrelo:
   - **Windows:** doble clic en `Agenda.pyw`. Se abre en su propia ventana.
   - **Mac y Linux:** `python3 server.py --open`. Se abre en el navegador.
   - **Mac, con icono:** `python3 server.py --icono` una sola vez. Te deja la Agenda en el escritorio y desde entonces se abre con doble clic, sin la Terminal. Si mueves la carpeta del proyecto, repítelo.

3. Elige la carpeta de tu vault y escribe tus asignaturas. Si solo quieres mirar, pulsa **Probar con datos de ejemplo**.

No hace falta tener Obsidian instalado: cualquier carpeta con notas `.md` sirve.

### En Mac: da permiso a la Terminal

**Si la Agenda sale vacía aunque hayas añadido tareas, casi siempre es esto.** El Mac protege Escritorio, Documentos, Descargas e iCloud Drive, y sin permiso la Agenda no puede leer tus notas.

1. Si al abrirla el Mac pregunta si la Terminal puede acceder a esa carpeta, pulsa **Permitir**.
2. Si ya dijiste que no, ve a **Ajustes del Sistema → Privacidad y seguridad → Archivos y carpetas**, busca **Terminal** y activa la carpeta donde están tus notas. Si la abres con doble clic, puede aparecer como **Python**.
3. Cierra la Terminal del todo (`⌘Q`) y vuelve a abrir la Agenda.

Si no aparece en esa lista, añádela en **Privacidad y seguridad → Acceso total al disco**. Ese permiso es más amplio: deja que la Terminal lea todo tu disco. Otra opción es guardar las notas en una carpeta que el Mac no protege, por ejemplo `~/Notas`.

## Cómo guarda las cosas

Las tareas usan el formato del complemento [Tasks](https://publish.obsidian.md/tasks/), así que también funcionan dentro de Obsidian:

```markdown
- [ ] Física · Leyes de Newton #estudio 📅 2027-01-12 ⏰ 10:30
- [ ] Gimnasio #personal 🔁 every week 📅 2027-01-12 ⏰ 19:30
- [ ] Entregar la práctica #entrega 📅 2027-01-15 ⏰ 23:59
	- [x] Función de ordenar
	- [ ] Memoria en PDF
```

Etiquetas: `#examen`, `#entrega`, `#clase`, `#estudio` y `#personal`.

**Test.** Cualquier nota con preguntas así aparece en Estudiar:

```markdown
**1. ¿Qué complejidad tiene la búsqueda binaria?**
- a) O(n)
- b) O(log n)

> [!success]- Solución
> **b)** O(log n)
> En cada paso se descarta la mitad de la lista.
```

**Tarjetas.** Una línea con `::` entre la pregunta y la respuesta:

```markdown
- Derivada de ln(x) :: 1/x
```

Lo que cambies en Obsidian aparece en la Agenda en un segundo, y al revés.

## Tus datos

- El servidor solo escucha en `127.0.0.1`: nadie más de tu red puede entrar.
- La Agenda no se conecta a internet ni envía nada a ningún sitio.
- Antes del primer cambio del día en una nota guarda una copia en `backups/`, durante 14 días. Se recuperan desde Ajustes.
- Tus ajustes, copias y resultados se quedan en `config.json`, `backups/` y `repaso.json`. Git los ignora.

## Ajustes

Casi todo se cambia desde la propia Agenda (tecla `,`). En `config.json` hay algunas opciones más:

| Clave | Qué cambia |
|---|---|
| `port` | El puerto, si el 8765 está ocupado. |
| `inbox_file`, `plan_file`… | En qué nota se guarda cada cosa. |
| `daily_folder`, `daily_template` | Dónde van las notas diarias y con qué plantilla. |
| `rewind_file` | La nota con los resúmenes de cada semana (`## Semana del 2030-03-04`) o mes (`## Mes 2030-03`). Los escribes tú, y salen en el rewind. |
| `skip_folders` | Carpetas que la Agenda no abre nunca. |
| `plan_rules` | Las horas de estudio y el máximo de sesiones al día. |

## Desarrollo

Python sin dependencias en `agenda/` y JavaScript sin compilar en `web/`.

```
python -m unittest
node --test tests/interfaz.test.js
npm install --no-save playwright && npx playwright install chromium && node tests/navegador.mjs chromium   # opcional: en un navegador de verdad
```

Las propuestas y los avisos de fallos son bienvenidos en *Issues*.

## In English

A local-first study planner that stores everything as plain Markdown inside your Obsidian vault: calendar, tasks (compatible with the Tasks plugin), exam countdowns, the grade you need to pass, quizzes and flashcards with spaced repetition, a focus timer and habits. No account, no cloud, no dependencies beyond Python 3.10+.

Double-click `Agenda.pyw` on Windows, or run `python3 server.py --open` on Mac and Linux. The interface is in Spanish for now; translations are welcome.

**On a Mac, if the planner looks empty even after adding tasks**, Terminal probably lacks permission to read your notes folder. Allow it in **System Settings → Privacy & Security → Files and Folders**, quit Terminal with `⌘Q` and open the planner again.

## Licencia

[MIT](LICENSE): puedes usarla, cambiarla y compartirla, también para cosas comerciales, siempre que mantengas el aviso de licencia.
