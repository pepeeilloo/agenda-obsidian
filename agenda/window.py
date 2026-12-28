"""Ventana propia de la app descargable, con el motor web del sistema. Si no puede, la Agenda usa el navegador.
Aquí está la de Windows (WebView2). La de Mac, en window_mac.py."""
import ctypes
import json
import os
import subprocess
import sys
import urllib.request
import webbrowser
from pathlib import Path

from .state import CFG, HOME, ROOT, log

PREFS = HOME / "navegador.json"        # lo que la Agenda guardaba en el navegador antes de tener ventana propia


def _mutex():
    return f"Local\\AgendaVentana{int(CFG['port'])}"


def _hold():
    """En Mac, el archivo que tiene cogido la ventana abierta, con su número de proceso. None si ya lo tiene otra."""
    import fcntl
    HOME.mkdir(parents=True, exist_ok=True)
    f = open(HOME / "ventana.pid", "a+", encoding="utf-8")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    f.truncate(0)
    f.write(str(os.getpid()))
    f.flush()
    return f


def _mac_pid():
    """Número de proceso de la ventana de Mac abierta, o 0."""
    import fcntl
    try:
        with open(HOME / "ventana.pid", encoding="utf-8") as f:
            try:
                fcntl.flock(f, fcntl.LOCK_SH | fcntl.LOCK_NB)
                return 0
            except OSError:
                return int(f.read() or 0)
    except (OSError, ValueError):
        return 0


def is_open():
    """¿Hay una ventana propia abierta? En Mac, dice qué proceso es."""
    if sys.platform == "darwin":
        return _mac_pid()
    if os.name != "nt":
        return False
    k = ctypes.WinDLL("kernel32")
    k.OpenMutexW.restype = ctypes.c_void_p
    h = k.OpenMutexW(0x100000, False, _mutex())
    if h:
        k.CloseHandle(ctypes.c_void_p(h))
    return bool(h)


def bring_front():
    """Trae delante la ventana que ya está abierta."""
    from ctypes import wintypes as w
    u, k = ctypes.WinDLL("user32"), ctypes.WinDLL("kernel32")
    k.OpenProcess.restype = w.HANDLE

    @ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def look(hwnd, _):
        if not u.IsWindowVisible(hwnd) or not u.GetWindowTextLengthW(hwnd):
            return True
        pid, size, path = w.DWORD(), w.DWORD(1024), ctypes.create_unicode_buffer(1024)
        u.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        h = k.OpenProcess(0x1000, False, pid)
        if not h:
            return True
        k.QueryFullProcessImageNameW(w.HANDLE(h), 0, path, ctypes.byref(size))
        k.CloseHandle(w.HANDLE(h))
        if path.value.lower() != sys.executable.lower():
            return True
        if u.IsIconic(hwnd):
            u.ShowWindow(hwnd, 9)
        u.SetForegroundWindow(hwnd)
        return False

    u.EnumWindows(look, 0)


def outside(uri):
    """Los enlaces a Obsidian y a otras webs se abren en su programa, no dentro de la Agenda."""
    try:
        if uri.startswith("obsidian:"):
            os.startfile(uri)
        elif uri.startswith(("https://", "http://")):
            webbrowser.open(uri)
    except OSError as e:
        log(f"no pude abrir {uri.split(':')[0]}: {e}")


def run(url):
    """Abre la ventana y espera a que se cierre. False si este ordenador no puede: entonces toca el navegador."""
    if sys.platform == "darwin":
        return _run_mac(url)
    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.CreateMutexW.restype = ctypes.c_void_p
    mine = k.CreateMutexW(None, False, _mutex())
    if ctypes.get_last_error() == 183:         # ya hay una
        bring_front()
        return True
    try:
        return _window(url)
    except Exception as e:  # noqa: BLE001
        log(f"sin ventana propia, uso el navegador: {type(e).__name__}: {e}")
        return False
    finally:
        k.CloseHandle(ctypes.c_void_p(mine))


def _run_mac(url):
    held = _hold()
    if not held:                       # ya hay una: el Mac la trae delante
        subprocess.run(["/usr/bin/open", str(Path(sys.executable).resolve().parents[2])])
        return True
    try:
        from .window_mac import run as mac
        return mac(url)
    except Exception as e:  # noqa: BLE001
        log(f"sin ventana propia, uso el navegador: {type(e).__name__}: {e}")
        return False
    finally:
        held.close()


def _window(url):
    import webview
    from webview.platforms import winforms
    if not winforms.is_chromium:
        log("sin ventana propia, uso el navegador: falta WebView2")
        return False
    from Microsoft.Web.WebView2.Core import CoreWebView2PermissionKind, CoreWebView2PermissionState
    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.settings["ALLOW_FILE_URLS"] = False
    if os.environ.get("AGENDA_PRUEBA_ACTUALIZAR"):       # solo en las pruebas: preguntar a la página desde fuera
        webview.settings["REMOTE_DEBUGGING_PORT"] = 9333
    worked = []

    def ready(form, view, args):
        if not args.IsSuccess:
            log(f"sin ventana propia, uso el navegador: {args.InitializationException}")
            form.Close()
            return
        core = view.CoreWebView2

        def going(_, a):
            uri = str(a.Uri)
            if not uri.startswith((url, "about:", "data:")):
                a.Cancel = True
                outside(uri)

        def titled(*_):
            form.Text = core.DocumentTitle or "Agenda"      # durante un bloque, la cuenta atrás

        def asked(_, a):
            if str(a.Uri).startswith(url) and a.PermissionKind == CoreWebView2PermissionKind.Notifications:
                a.State = CoreWebView2PermissionState.Allow

        core.NavigationStarting += going
        core.DocumentTitleChanged += titled
        core.PermissionRequested += asked
        core.Settings.AreDefaultContextMenusEnabled = True     # copiar y pegar con el botón derecho
        core.Settings.AreBrowserAcceleratorKeysEnabled = True
        core.Navigate(url)
        worked.append(True)

    def prepare(window):
        form = window.native
        form.webview.CoreWebView2InitializationCompleted += lambda s, a: ready(form, s, a)

    win = webview.create_window("Agenda", width=1280, height=860, min_size=(400, 500), maximized=True,
                                background_color="#1a1a1c", text_select=True)
    win.events.before_show += prepare
    webview.start(gui="edgechromium", private_mode=False, storage_path=str(HOME / "ventana"), icon=str(ROOT / "web/icon.ico"))
    if worked:
        try:
            urllib.request.urlopen(urllib.request.Request(url + "api/bye", b"bye"), timeout=2).close()
        except OSError:
            pass                       # ya se había apagado, por ejemplo al actualizarse
    return bool(worked)


def prefs(data=None):
    """Guarda lo que había en el navegador, o lo devuelve para la ventana propia. Solo en la app descargable."""
    keep = (data or {}).get("keep")
    if sys.platform not in ("win32", "darwin") or not getattr(sys, "frozen", False):
        return {"prefs": {}}
    if isinstance(keep, dict):
        ok = {k: v for k, v in keep.items() if k.startswith("agenda.") and isinstance(v, str)}
        PREFS.write_text(json.dumps(ok, ensure_ascii=False), encoding="utf-8")
        return {}
    try:
        return {"prefs": json.loads(PREFS.read_text(encoding="utf-8"))}
    except (OSError, ValueError):
        return {"prefs": {}}
