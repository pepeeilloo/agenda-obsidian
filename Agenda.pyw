"""Abre la Agenda con doble clic."""
import sys
from pathlib import Path

from agenda.desktop import alert, open_agenda

if __name__ == "__main__":
    if sys.version_info < (3, 10):
        alert("La Agenda necesita Python 3.10 o posterior.\n\nDescárgalo en https://www.python.org/downloads/")
    open_agenda([sys.executable, str(Path(__file__).resolve().parent / "server.py")])
