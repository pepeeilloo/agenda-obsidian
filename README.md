# Agenda para Obsidian

Una agenda de estudio que vive en tu ordenador y guarda todo en tu vault de Obsidian. Sin cuenta y sin nube: se descarga, se abre y listo.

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
- **Plan de estudio con un chat:** te hace unas preguntas, escribe el texto para ChatGPT, Claude o Gemini y añade al calendario el `.ics` que te devuelva.
- **Calendarios `.ics`:** importa los de tu universidad y exporta el tuyo.
- **Tema claro y oscuro, con seis fondos**, y `Ctrl+Z` para deshacer cualquier cambio.

| | |
|---|---|
| ![Cerrar el día: Hoy se acabó](docs/noche.jpg) | ![Rewind de la semana](docs/rewind.jpg) |
| ![Reorganizar](docs/reorganizar.jpg) | ![Qué nota necesito](docs/notas.jpg) |
| ![Progreso](docs/progreso.jpg) | ![Mes, en tema oscuro](docs/mes.jpg) |

## Empezar

| | |
|---|---|
| **Mac** (Intel o Apple Silicon) | **[Descargar Agenda-Mac.dmg](https://github.com/pepeeilloo/agenda-obsidian/releases/latest/download/Agenda-Mac.dmg)** |
| **Windows** 10 u 11 | **[Descargar Agenda-Windows.exe](https://github.com/pepeeilloo/agenda-obsidian/releases/latest/download/Agenda-Windows.exe)** |
| **Linux** | [Desde el código](#desde-el-código) |

No hay que instalar nada más. Tiene su propia ventana. Si tu Mac no está al día, se abre en el navegador, que debe ser de 2024 o más nuevo (Safari 17.5).

### En Mac

1. Abre el archivo descargado y arrastra **Agenda** a **Aplicaciones**.
2. Ábrela desde Aplicaciones. La primera vez el Mac dirá que no puede comprobar quién la ha hecho: pulsa **OK** o **Aceptar**, no «Trasladar a la papelera».
3. Ve a **Ajustes del Sistema → Privacidad y seguridad**, baja hasta el final y pulsa **Abrir igualmente**. Solo hace falta una vez.

El aviso sale porque la app no está registrada en Apple, que cobra 99 dólares al año por ello.

### En Windows

Abre el archivo descargado. Si sale «Windows protegió su PC», pulsa **Más información → Ejecutar de todas formas**. Después tendrás la Agenda en el escritorio y en el menú Inicio.

### La primera vez

Elige la carpeta de tus notas y escribe tus asignaturas. Si no tienes ninguna carpeta, deja ese hueco vacío y la Agenda crea una. Si solo quieres mirar, pulsa **Probar con datos de ejemplo**. No hace falta tener Obsidian.

Para actualizarla: **Más → Buscar actualizaciones**.

### Si en Mac sale vacía

**Si no aparecen las tareas que has añadido, casi siempre es un permiso.** El Mac protege Escritorio, Documentos, Descargas e iCloud Drive.

1. Si al abrirla pregunta si la Agenda puede acceder a esa carpeta, pulsa **Permitir**. Puede volver a preguntarlo después de actualizarla.
2. Si ya dijiste que no, ve a **Ajustes del Sistema → Privacidad y seguridad → Archivos y carpetas**, busca **Agenda** y activa la carpeta de tus notas. Si la usas desde el código, busca **Terminal** o **Python**.
3. Cierra la ventana de la Agenda, espera unos segundos y vuelve a abrirla.

Si no aparece en esa lista, añádela en **Acceso total al disco**. Ese permiso es más amplio: deja leer todo tu disco. Otra opción es guardar las notas en una carpeta que el Mac no protege, por ejemplo `~/Agenda`.

### Desde el código

Con [Python](https://www.python.org/downloads/) 3.10 o posterior:

```
git clone https://github.com/pepeeilloo/agenda-obsidian.git
cd agenda-obsidian
python3 server.py --open
```

En Windows también vale con doble clic en `Agenda.pyw`. En Mac, `python3 server.py --icono` deja un icono en el escritorio.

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
- La Agenda no envía tus datos a ningún sitio. Solo se conecta a internet cuando pulsas **Buscar actualizaciones**, para preguntar a GitHub.
- Está explicado en la [política de privacidad](PRIVACIDAD.md).
- Antes del primer cambio del día en una nota guarda una copia en `backups/`, durante 14 días. Se recuperan desde Ajustes.
- Tus ajustes, copias y resultados se quedan en `config.json`, `backups/` y `repaso.json`: en Mac, en `~/Library/Application Support/Agenda`; en Windows, en `%APPDATA%\Agenda`; desde el código, en la carpeta del proyecto, y Git los ignora.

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

Python sin dependencias en `agenda/` y JavaScript sin compilar en `web/`. Las apps se construyen en `packaging/` con PyInstaller, y al subir una etiqueta `v…` GitHub las prueba y las publica.

```
python -m unittest
node --test tests/interfaz.test.js
npm install --no-save playwright && npx playwright install chromium && node tests/navegador.mjs chromium   # opcional: en un navegador de verdad
```

Las propuestas y los avisos de fallos son bienvenidos en *Issues*.

## In English

A local-first study planner that stores everything as plain Markdown inside your Obsidian vault: calendar, tasks (compatible with the Tasks plugin), exam countdowns, the grade you need to pass, quizzes and flashcards with spaced repetition, a focus timer and habits. No account, no cloud.

Download it for [Mac](https://github.com/pepeeilloo/agenda-obsidian/releases/latest/download/Agenda-Mac.dmg) or [Windows](https://github.com/pepeeilloo/agenda-obsidian/releases/latest/download/Agenda-Windows.exe). The apps are not notarized: on a Mac, open it once, then go to **System Settings → Privacy & Security → Open Anyway**; on Windows, choose **More info → Run anyway**. On Linux, run `python3 server.py --open` with Python 3.10+. The interface is in Spanish for now; translations are welcome.

**On a Mac, if the planner looks empty even after adding tasks**, it probably lacks permission to read your notes folder. Allow **Agenda** in **System Settings → Privacy & Security → Files and Folders** and open it again.

## Licencia

[MIT](LICENSE): puedes usarla, cambiarla y compartirla, también para cosas comerciales, siempre que mantengas el aviso de licencia.

La ventana de Windows usa [pywebview](https://github.com/r0x0r/pywebview) (BSD) y el motor WebView2 de Microsoft.
