"""Doble clic: arranca el servidor en segundo plano, si no está ya, y abre la ventana."""
import json
import os
import subprocess
import sys
import time
import urllib.request

FROZEN = bool(getattr(sys, "frozen", False))          # la app descargable, con Python dentro
QUIET = "--sin-ventana"                               # tras actualizarse: la ventana ya está abierta


def detached():
    """Opciones para que un programa siga vivo cuando este termine, sin ventana ni consola."""
    how = {"creationflags": 0x08000000} if os.name == "nt" else {"start_new_session": True}
    return {"stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "close_fds": True, **how}


def alert(msg):
    if os.name == "nt":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, msg, "Agenda", 0x10)
    elif sys.platform == "darwin":
        subprocess.run(["osascript", "-e", "on run a", "-e", 'display alert "Agenda" message (item 1 of a)', "-e", "end run", msg])
    sys.exit(msg)


def version_at(url):
    """Versión de la Agenda que ya está en marcha, o None."""
    try:
        with urllib.request.urlopen(url + "api/ping", timeout=0.6) as r:
            d = json.load(r)
            return d.get("version", "?") if d.get("app") == "agenda" else None
    except Exception:  # noqa: BLE001
        return None


def show(url):
    """El navegador. En Windows, en una ventana sin pestañas ni barra de direcciones."""
    if os.name == "nt":
        local = os.environ.get("LOCALAPPDATA", "")
        for exe in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                    r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
                    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                    os.path.join(local, r"Google\Chrome\Application\chrome.exe")):
            if os.path.exists(exe):
                subprocess.Popen([exe, f"--app={url}", "--start-maximized"])
                return
    if sys.platform == "darwin":
        subprocess.run(["/usr/bin/open", url])
        return
    import webbrowser
    webbrowser.open(url)


def open_agenda(command):
    """`command`: cómo se arranca el servidor."""
    try:
        from . import __version__, state as S
        if FROZEN:
            from .migrate import bring
            bring()
    except SystemExit as e:              # config.json con una errata
        alert(str(e))
    port = int(S.CFG["port"])
    url = f"http://127.0.0.1:{port}/"
    there = version_at(url)
    if there and FROZEN and there != __version__:
        for _ in range(60):              # la de antes se apaga sola al cerrar su ventana
            time.sleep(0.25)
            there = version_at(url)
            if there in (None, __version__):
                break
        else:
            alert(f"Ya hay otra Agenda abierta (la versión {there}).\n\nCierra su ventana del navegador, espera unos segundos y vuelve a abrir esta.")
    if not there:
        S.HOME.mkdir(parents=True, exist_ok=True)              # la primera vez no existe
        # En la app de la tienda, Windows guarda HOME en otro sitio y no vale como carpeta de trabajo
        subprocess.Popen(command, cwd=os.path.expanduser("~") if S.STORE else S.HOME, **detached())
        for _ in range(100):
            time.sleep(0.2)
            if version_at(url):
                break
        else:
            alert(f"No se pudo arrancar la Agenda.\n\nPuede que otro programa use el puerto {port}. Cámbialo en config.json.\n"
                  f"Más detalles en:\n{S.HOME / 'agenda.log'}")
    if QUIET in sys.argv:
        return
    if FROZEN and os.name == "nt":
        from .window import run
        if run(url):
            return
    show(url)
