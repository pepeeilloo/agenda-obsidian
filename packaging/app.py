"""Entrada de la app descargable: sin argumentos abre la Agenda; con --servidor, es el servidor."""
import os
import sys

if sys.stdout is None or sys.stderr is None:          # sin consola en Windows
    sys.stdout = sys.stderr = open(os.devnull, "w", encoding="utf-8")

if "--servidor" in sys.argv:
    from agenda.web import main
    main()
else:
    from agenda.desktop import open_agenda
    open_agenda([sys.executable, "--servidor"])
