"""Abre la Agenda con doble clic: arranca el servidor en segundo plano (si no está ya) y abre su ventana."""
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get("AGENDA_HOME") or HERE)


def error(msg):
    if os.name == "nt":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, msg, "Agenda", 0x10)
    elif sys.platform == "darwin":
        subprocess.run(["osascript", "-e", "on run a", "-e", 'display alert "Agenda" message (item 1 of a)', "-e", "end run", msg])
    sys.exit(msg)


try:
    port = json.loads((HOME / "config.json").read_text(encoding="utf-8-sig")).get("port", 8765)
except FileNotFoundError:
    port = 8765              # primera vez: la propia Agenda pregunta dónde están las notas
except ValueError:
    error(f"No entiendo {HOME / 'config.json'}: revisa las comas y las comillas.")
URL = f"http://127.0.0.1:{port}/"


def alive():
    try:
        with urllib.request.urlopen(URL + "api/ping", timeout=0.6) as r:
            return json.load(r).get("app") == "agenda"
    except Exception:
        return False


if not alive():
    # CREATE_NO_WINDOW | DETACHED_PROCESS en Windows; sesión propia en Mac y Linux
    alone = {"creationflags": 0x08000000 | 0x00000008} if os.name == "nt" else {"start_new_session": True}
    subprocess.Popen([sys.executable, str(HERE / "server.py")], cwd=HERE, close_fds=True, stdin=subprocess.DEVNULL,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **alone)
    for _ in range(40):
        time.sleep(0.2)
        if alive():
            break
    else:
        error(f"No se pudo arrancar la Agenda.\n\nPuede que otro programa use el puerto {port}. Cámbialo en config.json.\n"
              f"Más detalles en:\n{HOME / 'agenda.log'}")

# Ventana propia, sin pestañas ni barra de direcciones
local = os.environ.get("LOCALAPPDATA", "")
candidates = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    os.path.join(local, r"Google\Chrome\Application\chrome.exe"),
]
for exe in candidates:
    if os.name == "nt" and os.path.exists(exe):
        subprocess.Popen([exe, f"--app={URL}", "--start-maximized"])
        break
else:
    import webbrowser
    webbrowser.open(URL)
