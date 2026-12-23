"""Entrada de la app descargable: sin argumentos abre la Agenda; con --servidor, es el servidor."""
import os
import sys

if sys.stdout is None or sys.stderr is None:          # sin consola en Windows
    sys.stdout = sys.stderr = open(os.devnull, "w", encoding="utf-8")

if "--servidor" in sys.argv:
    from agenda.web import main
    main()
else:
    from agenda.desktop import alert, open_agenda
    try:
        open_agenda([sys.executable, "--servidor"])
    except Exception as e:  # noqa: BLE001
        from agenda.state import HOME, log
        log(f"ERROR al abrir: {type(e).__name__}: {e}")
        alert(f"No se pudo abrir la Agenda.\n\n{e}\n\nMás detalles en:\n{HOME / 'agenda.log'}")
