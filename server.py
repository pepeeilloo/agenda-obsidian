"""Arranca el servidor de la Agenda. Con --open abre además el navegador; con --icono, crea el icono en el escritorio del Mac."""
import sys

if sys.version_info < (3, 10):
    sys.exit("La Agenda necesita Python 3.10 o posterior. Descárgalo en https://www.python.org/downloads/")

from agenda.web import main  # noqa: E402

if __name__ == "__main__":
    main()
