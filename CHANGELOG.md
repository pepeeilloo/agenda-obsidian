# Cambios

## 2.8.0

**En Mac, la Agenda tiene su propia ventana.** Ya no se abre en Safari: sale con su nombre y su icono en el Dock.

- Si ya está abierta, el icono la trae delante en vez de abrir otra. Al cerrarla, se apaga.
- Conserva lo que tenías guardado en el navegador, como el tema o la nota objetivo. Para eso, actualiza desde **Más → Buscar actualizaciones** y, la primera vez, ciérrala en el navegador y ábrela con su icono.
- Los avisos los da el Mac: la primera vez te pide permiso otra vez.
- Si tu macOS es antiguo, se sigue abriendo en el navegador.

## 2.7.1

- **Arreglado: en Mac, la app descargada abría una página con el error «not found»** en vez de la Agenda. Tus notas no se tocan. Descárgala otra vez y arrástrala a Aplicaciones.

## 2.7.0

- **Arreglado: en Progreso, la etiqueta de «Cuándo estudias» se salía de la pantalla** y no se podía leer.
- **Hay un loto en el agua.** En Hoy se abre de día y se cierra de noche; cada cosa que tienes con hora es además su propio loto, en capullo hasta que la haces, en un lago entre montañas que cambia de luz con la hora. En el temporizador se abre según avanza el bloque, y al cerrar el día se duerme.
- El rewind del mes termina con un ramo: una flor por cada día de estudio.
- Puedes poner tu cumpleaños en Ajustes. Y hay algún secreto más que no contamos.
- Progreso es ahora una sola página, más tranquila: una frase que dice cómo vas, un estanque donde cada día que estudias crece un loto y, debajo, asignaturas, horas o test, de uno en uno.

## 2.6.0

- La Agenda se puede empaquetar para Microsoft Store. Esa versión la actualiza Windows; la de esta página sigue igual.
- Nueva [política de privacidad](PRIVACIDAD.md): la Agenda no recoge ni envía tus datos.

## 2.5.1

- **Arreglado: la Agenda no se abría en un ordenador donde nunca se había usado.** Salía un error al terminar de instalarla. Si te pasó, instala esta versión encima.
- Si algo falla al abrirla, lo explica con un mensaje claro.

## 2.5.0

**En Windows, la Agenda tiene su propia ventana.** Sale con su nombre y su icono, no como Microsoft Edge.

- Si ya está abierta, el icono la trae delante en vez de abrir otra.
- Conserva lo que tenías guardado en la ventana de antes: tema, nota objetivo y borradores. Para eso, actualiza desde **Más → Buscar actualizaciones**.
- Los enlaces a Obsidian se abren sin preguntar cada vez.
- Si a tu Windows le falta el motor que usa (WebView2, que viene con Windows 11), se abre en el navegador como hasta ahora.

## 2.4.0

- **Más → Crear un plan de estudio:** la Agenda te pregunta asignaturas, fechas, contenidos y horarios, y escribe un texto para pegarlo en ChatGPT, Claude, Gemini o el chat que uses. Rellena sola lo que ya sabe.
- Trae la respuesta, como archivo `.ics` o pegada, y la Agenda la revisa antes de añadirla: avisa de las sesiones que caen después del examen, se pisan o quedan fuera de tus horas.

## 2.3.0

**La Agenda ya es una app.** Descárgala, ábrela y listo: sin instalar Python y sin la Terminal.

- **Mac:** `Agenda-Mac.dmg`, para Intel y Apple Silicon. **Windows:** `Agenda-Windows.exe`.
- **Más → Buscar actualizaciones** instala la versión nueva. Tus tareas y ajustes se quedan como están.
- La carpeta de las notas se elige con un botón. Si no tienes ninguna, la Agenda la crea.
- Si ya usabas la Agenda desde la carpeta del proyecto, la app trae tus ajustes la primera vez que se abre.

La primera vez, el ordenador avisa de que no conoce al autor. En el [README](https://github.com/pepeeilloo/agenda-obsidian#empezar) está cómo abrirla.

## 2.2.1

- En Mac, `python3 server.py --icono` pone la Agenda en el escritorio con su logo. Se abre con doble clic, sin la Terminal.

## 2.2.0

Más resistente:

- Un cambio que toca varias notas se guarda entero o no se guarda.
- En Windows, si otro programa tiene la nota ocupada, la Agenda espera un momento y, si no puede, lo dice.
- Si mueves la carpeta de las notas, pregunta dónde está ahora y conserva tus asignaturas.
- Si una vista falla, explica qué ha pasado en vez de quedarse en blanco.
- Si `config.json` tiene una errata, lo dice al arrancar.
- Con carpetas muy grandes, comprueba los cambios con menos frecuencia para no cargar el ordenador.

Corregido:

- En ventanas estrechas, la semana escondía los viajes y los eventos de varios días.
- En navegadores sin selector de fecha, el primer clic en «Añadir» podía perderse.
- En Linux, un fichero con un nombre ilegible daba error.
- En Windows se podían abrir dos Agendas a la vez en el mismo puerto.

Se prueba sola en Windows, Mac y Linux con los motores de Chrome, Firefox y Safari, y en ocho versiones de Linux.

## 2.1.3

- Si el ordenador no deja leer la carpeta de las notas, la Agenda lo dice y explica cómo dar permiso, en vez de salir vacía.

## 2.1.2

Repaso para Mac:

- Corregido: las carpetas y notas con tilde creadas en el Finder no siempre se reconocían.
- Corregido: abrir la Agenda cuando ya estaba abierta daba error. Ahora enseña la que hay.
- `Agenda.pyw` también funciona en Mac y Linux.
- Sin Obsidian, las notas y los PDF se abren con el programa del ordenador.
- La ruta de la carpeta vale tal como la copia el Finder o la Terminal, y si falta permiso para entrar, lo dice.
- Los atajos salen con ⌘.

## 2.1.1

- Corregido: al teclear una fecha a mano, la tarea se guardaba en el año 2 y no salía en su día.

## 2.1.0

- Cerrar el día apaga «Hoy»: la pantalla pasa a ser esa noche, con tu frase, lo que hiciste y lo primero de mañana. Se puede cambiar la frase o volver a abrir el día. Pasada la medianoche se cierra el día anterior.
- Rewind de la semana y del mes, con la frase de cada día. Si la nota `Rewind.md` tiene un texto para ese periodo, también sale.
- Seis fondos para elegir en Ajustes: Grafito, Café, Loto, Bosque, Pizarra y Noche.
- Logo nuevo, que ya no ocupa sitio en la barra.
- Corregido: a veces la ventana se abría en blanco porque el servidor rechazaba parte de los ficheros.
- Corregido: en el calendario, los exámenes ya pasados se leían mal en el tema oscuro.
- Exámenes, «Cuánto queda»: una columna por día y cada sesión en su casilla. Se arrastra a otro día sin salir de su asignatura, y al pulsar un día se abre.
- Exámenes, «Nota media carrera»: la media del expediente, cómo quedaría según acabes las asignaturas de ahora y qué media necesitas para tu objetivo. Se guarda en `Expediente.md`.

## 2.0.0

Primera versión pública.

- Siete vistas: Hoy, Semana, Mes, Tareas, Exámenes, Estudiar y Progreso.
- Todo se guarda en notas de texto dentro de tu vault de Obsidian.
- «Reorganizar» recoloca las sesiones de estudio antes de cada examen.
- Test, tarjetas y repaso espaciado sacados de tus apuntes.
- Temporizador, hábitos, cierre del día e importación de calendarios `.ics`.
