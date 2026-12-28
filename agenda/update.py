"""Buscar e instalar la versión nueva, solo cuando se pide. Usa curl, que viene con Mac y con Windows."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from . import __version__
from .desktop import FROZEN, QUIET, detached
from .state import HOME, STORE, log
from .window import is_open

REPO = "pepeeilloo/agenda-obsidian"
PAGE = f"https://github.com/{REPO}/releases/latest"
FEED = f"https://api.github.com/repos/{REPO}/releases/latest"
FILES = f"https://github.com/{REPO}/releases/download/"
TEST = os.environ.get("AGENDA_PRUEBA_ACTUALIZAR", "")            # las pruebas usan un servidor propio, siempre en este ordenador
if re.fullmatch(r"http://127\.0\.0\.1:\d+/", TEST):
    FEED, FILES = TEST + "latest.json", TEST
ASSET = {"darwin": "Agenda-Mac.dmg", "win32": "Agenda-Windows.exe"}.get(sys.platform)
BUSY = threading.Lock()
QUIT = threading.Event()               # el servidor se apaga al activarse


def numbers(v):
    return tuple(int(n) for n in re.findall(r"\d+", str(v))[:3])


def run(cmd, timeout=120):
    flags = {"creationflags": 0x08000000} if os.name == "nt" else {}
    return subprocess.run([str(c) for c in cmd], check=True, capture_output=True, timeout=timeout, **flags).stdout


def curl(url, out=None, timeout=30):
    exe = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/curl.exe" if os.name == "nt" else "curl"
    try:
        return run([exe, "-fsSL", "--proto", "=http" if TEST else "=https", "--max-time", timeout, "-A", "agenda", *(["-o", out] if out else []), url], timeout + 10)
    except (OSError, subprocess.SubprocessError) as e:
        log(f"actualizar: {e}")
        raise LookupError("No he podido conectar con GitHub. Comprueba tu conexión y vuelve a intentarlo") from None


def latest():
    try:
        d = json.loads(curl(FEED))
        tag, assets = str(d["tag_name"]), {a["name"]: a for a in d.get("assets", [])}
    except (ValueError, KeyError, TypeError):
        raise LookupError("GitHub ha respondido algo que no entiendo. Prueba más tarde") from None
    return tag.lstrip("v"), assets.get(ASSET) if ASSET else None


def check(_data=None):
    if STORE:                          # sin preguntar a GitHub
        return {"current": __version__, "store": True}
    v, asset = latest()
    return {"current": __version__, "latest": v, "newer": numbers(v) > numbers(__version__), "auto": bool(FROZEN and asset), "window": bool(is_open()), "page": PAGE}


def install(_data=None):
    if not BUSY.acquire(blocking=False):
        raise LookupError("Ya se está instalando")
    try:
        return replace_app()
    finally:
        BUSY.release()


def replace_app():
    if STORE:
        raise LookupError("De actualizarla se encarga Microsoft Store")
    if not FROZEN:
        raise LookupError("Esta Agenda se actualiza con «git pull» o descargándola otra vez")
    v, asset = latest()
    if numbers(v) <= numbers(__version__) or not asset:
        raise LookupError("Ya tienes la última versión")
    url, digest = str(asset.get("browser_download_url")), str(asset.get("digest"))
    if not url.startswith(FILES) or not digest.startswith("sha256:"):
        raise LookupError("No puedo comprobar que la descarga sea buena, así que no la instalo")
    if sys.platform == "darwin":
        mac_app()                      # antes de descargar nada, que se pueda cambiar
    HOME.mkdir(parents=True, exist_ok=True)
    tmp, done = Path(tempfile.mkdtemp(prefix="actualizar-", dir=HOME)), False
    try:
        got = tmp / ASSET
        curl(url, got, 900)
        if hashlib.sha256(got.read_bytes()).hexdigest() != digest[7:]:
            raise LookupError("La descarga ha llegado mal. Vuelve a intentarlo")
        (mac if sys.platform == "darwin" else windows)(got, tmp)
        done = True
    except (OSError, subprocess.SubprocessError) as e:
        log(f"actualizar: {type(e).__name__}: {e}")
        raise LookupError("No he podido instalar la versión nueva. Descárgala desde GitHub; tus datos no se pierden") from None
    finally:
        if not done or sys.platform == "darwin":         # en Windows lo borra quien instala, al acabar
            shutil.rmtree(tmp, ignore_errors=True)
    log(f"actualizada de {__version__} a {v}")
    threading.Timer(0.8, QUIT.set).start()
    return {"latest": v}


def mac_app():
    app = Path(sys.executable).resolve().parents[2]              # Agenda.app/Contents/MacOS/Agenda
    if app.suffix != ".app" or "/AppTranslocation/" in str(app) or str(app).startswith("/Volumes/"):
        raise LookupError("Primero arrastra la Agenda a la carpeta Aplicaciones y ábrela desde ahí")
    if not os.access(app.parent, os.W_OK):
        raise LookupError("No tengo permiso para cambiar la app. Descarga la nueva desde GitHub y arrástrala a Aplicaciones")
    return app


def mac(dmg, tmp):
    app, mnt, new, old = mac_app(), tmp / "disco", tmp / "Agenda.app", tmp / "anterior.app"
    mnt.mkdir()
    run(["/usr/bin/hdiutil", "attach", dmg, "-nobrowse", "-readonly", "-mountpoint", mnt])
    try:
        run(["/usr/bin/ditto", mnt / "Agenda.app", new])
    finally:
        try:
            run(["/usr/bin/hdiutil", "detach", mnt, "-force"])
        except subprocess.SubprocessError:
            pass
    run(["/usr/bin/codesign", "--verify", "--deep", "--strict", new])
    shutil.move(app, old)
    try:
        shutil.move(new, app)
    except OSError:
        shutil.rmtree(app, ignore_errors=True)
        shutil.move(old, app)          # se queda la que había
        raise
    # Cierra la ventana si la había, espera a que se apague esta Agenda y abre la nueva igual que estaba.
    # La ventana, primero: si arrancó ella este servidor, no termina de irse mientras siga abierta
    own = is_open()
    subprocess.Popen(["/bin/sh", "-c", 'for p in $3 "$1"; do kill -0 "$p" 2>/dev/null && [ "$p" != "$1" ] && kill "$p"; '
                      'while kill -0 "$p" 2>/dev/null; do sleep 0.2; done; done; exec /usr/bin/open -n "$2" ${4:+--args "$4"}',
                      "sh", str(os.getpid()), str(app), str(own or ""), "" if own else QUIET], cwd="/", **detached())


def windows(setup, _tmp):
    # Espera a que esta Agenda se cierre, instala sin preguntas y el instalador la vuelve a abrir, con su ventana si la tenía
    q, me = (str(x).replace("'", "''") for x in (setup, sys.executable))
    own = is_open()
    close = (f"Get-Process Agenda -ErrorAction SilentlyContinue | Where-Object Path -eq '{me}' | ForEach-Object {{ "
             "[void]$_.CloseMainWindow(); if (-not $_.WaitForExit(6000)) { $_.Kill() } }; ") if own else ""
    failed = f"if ($p.ExitCode -ne 0) {{ Start-Process -FilePath '{me}' }}; " if own else ""
    ps = (f"Wait-Process -Id {os.getpid()} -Timeout 60 -ErrorAction SilentlyContinue; {close}"
          f"$p = Start-Process -FilePath '{q}' -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/VENTANA={int(own)}' -PassThru; $p.WaitForExit(); {failed}"
          f"Remove-Item -LiteralPath '{q}' -Force; Remove-Item -LiteralPath (Split-Path -Parent '{q}') -Force")
    exe = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    subprocess.Popen([str(exe), "-NoProfile", "-NonInteractive", "-Command", ps], cwd=HOME, **detached())
