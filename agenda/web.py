"""Servidor local. Solo escucha en 127.0.0.1 y se apaga solo al cerrar la ventana."""
import json
import os
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from socketserver import TCPServer
from urllib.parse import parse_qs, urlparse

from . import state as S, update, window
from . import __version__
from .state import ROOT, log
from .files import Busy, list_backups, list_files, restore, undo
from .habits import set_habits, toggle_habit
from .ics import export, parse
from .journal import add_idea, close_day, ensure_daily
from .setup import NO_ACCESS, first_run, open_file, pick_folder, save_settings, welcome
from .study import new_test, read_test, review, save_cards, save_grades, save_transcript, set_grade, write_log
from .tasks import (add_many, add_task, delete_many, delete_task, done_many, duplicate_task, move_many, reschedule,
                    toggle_task, update_task)
from .vault import revision, scan_vault, search, subject_files, ui_version

LAST_PING = time.time()
BYE_AT = None
CLIENTS = set()      # ventanas abiertas escuchando cambios
REV = {"v": "", "next": 0.0}
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".png": "image/png", ".ico": "image/x-icon"}


def current_rev():
    """Revisión del vault para todas las ventanas: una vez por segundo, o menos si recorrerlo cuesta mucho."""
    with S.LOCK:
        t = time.monotonic()
        if t >= REV["next"]:
            REV["v"] = revision(list_files()) if S.VAULT else ""
            now = time.monotonic()
            REV["next"] = now + min(10, max(0.9, 30 * (now - t)))
        return REV["v"]


def watchdog(srv):
    while True:
        time.sleep(3)
        now = time.time()
        if CLIENTS:
            continue                   # hay una ventana abierta
        if BYE_AT and now - BYE_AT > 8 and LAST_PING < BYE_AT:
            break                      # cerraste la ventana y no se volvió a abrir
        if now - LAST_PING > 15 * 60:
            break                      # nadie la usa desde hace un rato
    log("cerrando servidor")
    srv.shutdown()
ACTIONS = {
    "/api/add": add_task,
    "/api/update": update_task,
    "/api/toggle": toggle_task,
    "/api/delete": delete_task,
    "/api/move": move_many,
    "/api/undo": undo,
    "/api/log": write_log,
    "/api/addmany": add_many,
    "/api/deletemany": delete_many,
    "/api/donemany": done_many,
    "/api/duplicate": duplicate_task,
    "/api/reschedule": reschedule,
    "/api/grade": set_grade,
    "/api/grades": save_grades,
    "/api/transcript": save_transcript,
    "/api/newtest": new_test,
    "/api/habit": toggle_habit,
    "/api/habits": set_habits,
    "/api/settings": save_settings,
    "/api/restore": restore,
    "/api/cards": save_cards,
    "/api/idea": add_idea,
    "/api/close": close_day,
    "/api/open": open_file,
}
# Tardan y no tocan las notas: van sin bloquear lo demás y sirven antes de elegir carpeta
SLOW = {"/api/pickfolder": pick_folder, "/api/version": update.check, "/api/install": update.install, "/api/prefs": window.prefs}
MAX_BODY = 5_000_000
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; "
       "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


def static_file(path):
    """Fichero de web/ que corresponde a una dirección, o None."""
    web = ROOT / "web"
    p = Path(os.path.abspath(web / ("index.html" if path == "/" else path.lstrip("/"))))      # sin seguir enlaces: en la app de Mac, web/ es uno
    return p if web in p.parents and p.is_file() else None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _allowed(self):
        """Solo la propia ventana: ni otras webs abiertas en el navegador ni otros equipos."""
        host = self.headers.get("Host") or ""
        origin = self.headers.get("Origin")
        return host.split(":")[0] in ("127.0.0.1", "localhost") and (not origin or origin == f"http://{host}")

    def _send(self, code, body, ctype="application/json; charset=utf-8", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False)
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        global LAST_PING
        if not self._allowed():
            return self._send(403, {"error": "forbidden"})
        url = urlparse(self.path)
        path, query = url.path, {k: v[0] for k, v in parse_qs(url.query).items()}
        if not path.startswith("/api/"):
            f = static_file(path)
            if not f:
                return self._send(404, {"error": "not found"})
            return self._send(200, f.read_bytes(), TYPES.get(f.suffix, "application/octet-stream"))
        if path == "/api/ping":
            LAST_PING = time.time()
            return self._send(200, {"ok": True, "app": "agenda", "version": __version__})
        if path == "/api/data":
            LAST_PING = time.time()
            with S.LOCK:
                return self._send(200, scan_vault() if S.VAULT else {**welcome(), "ui": ui_version()})
        if path == "/api/events":
            return self._events()
        if not S.VAULT:
            return self._send(409, {"error": "Primero elige la carpeta de tus notas"})
        try:
            with S.LOCK:
                if path == "/api/search":
                    return self._send(200, {"results": search(query.get("q", ""))})
                if path == "/api/subject":
                    return self._send(200, subject_files(query.get("id", "")))
                if path == "/api/calendar.ics":
                    ics = export(scan_vault()["tasks"], S.CFG["focus"]["min"])
                    return self._send(200, ics, "text/calendar; charset=utf-8", {"Content-Disposition": 'attachment; filename="agenda.ics"'})
                if path == "/api/backups":
                    return self._send(200, {"days": list_backups()})
                if path == "/api/review":
                    return self._send(200, review(query.get("subject", ""), query.get("n", 10)))
                if path == "/api/test":
                    return self._send(200, read_test(query.get("file", "")))
        except (LookupError, ValueError) as e:
            return self._send(409, {"error": str(e)})
        except Exception as e:  # noqa: BLE001
            log(f"ERROR {path}: {type(e).__name__}: {e}")
            return self._send(500, {"error": "Algo falló. Mira agenda.log"})
        self._send(404, {"error": "not found"})

    def _events(self):
        """Canal abierto con la ventana: le dice al momento que algo cambió en Obsidian."""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        CLIENTS.add(self)
        last, beat = None, 0.0
        try:
            while True:
                rev = current_rev()
                if rev != last:
                    self.wfile.write(f"data: {rev}\n\n".encode())
                    last, beat = rev, time.time()
                elif time.time() - beat > 4:
                    self.wfile.write(b": sigo aqui\n\n")
                    beat = time.time()
                time.sleep(1)
        except OSError:
            pass                       # se cerró la ventana
        finally:
            CLIENTS.discard(self)

    def do_POST(self):
        global BYE_AT
        if not self._allowed():
            return self._send(403, {"error": "forbidden"})
        path = urlparse(self.path).path
        if path == "/api/bye":            # sendBeacon al cerrar la ventana
            BYE_AT = time.time()
            return self._send(200, {"ok": True})
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            return self._send(403, {"error": "forbidden"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if not 0 <= length <= MAX_BODY:
                return self._send(413, {"error": "Demasiado grande"})
            data = json.loads(self.rfile.read(length) or b"{}")
            if path in SLOW:
                return self._send(200, {"ok": True, **SLOW[path](data)})
            with S.LOCK:
                if path == "/api/setup":
                    first_run(data)
                    return self._send(200, {"ok": True})
                if not S.VAULT:
                    return self._send(409, {"error": "Primero elige la carpeta de tus notas"})
                if path == "/api/readics":
                    return self._send(200, {"items": parse(str(data.get("text") or ""))})
                if path == "/api/daily":
                    return self._send(200, {"ok": True, "file": ensure_daily(data)})
                fn = ACTIONS.get(path)
                if not fn:
                    return self._send(404, {"error": "not found"})
                out = fn(data)
            self._send(200, {"ok": True, **(out if isinstance(out, dict) else {})})
        except KeyError as e:
            self._send(409, {"error": f"Falta un dato: {e.args[0]}"})
        except FileNotFoundError:
            self._send(409, {"error": "No encuentro esa nota. ¿La has movido o cambiado de nombre?"})
        except Busy as e:
            self._send(409, {"error": str(e)})
        except PermissionError as e:
            log(f"sin permiso: {e}")
            self._send(409, {"error": NO_ACCESS})
        except (LookupError, ValueError, TypeError) as e:
            self._send(409, {"error": str(e)})
        except Exception as e:  # noqa: BLE001
            log(f"ERROR {path}: {type(e).__name__}: {e}")
            self._send(500, {"error": "Algo falló. Mira agenda.log"})


class Server(ThreadingHTTPServer):
    request_queue_size = 128           # la ventana pide más de 20 ficheros a la vez; con los 5 de serie, Windows rechaza alguno
    allow_reuse_address = os.name != "nt"      # en Windows dejaría arrancar dos Agendas en el mismo puerto

    def server_bind(self):
        TCPServer.server_bind(self)    # sin buscar el nombre del equipo, que en algunos Mac tarda varios segundos
        self.server_name, self.server_port = self.server_address[:2]

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], ConnectionError):      # la ventana se cerró a medias: no es un fallo
            super().handle_error(request, client_address)


def running(url):
    """¿Ya hay una Agenda abierta en ese puerto?"""
    try:
        with urllib.request.urlopen(url + "api/ping", timeout=1) as r:
            return json.load(r).get("app") == "agenda"
    except (OSError, ValueError):
        return False


def main():
    if "--icono" in sys.argv:
        from .launcher import make_app
        try:
            print(f"Listo: {make_app()}")
        except (OSError, LookupError, subprocess.SubprocessError) as e:
            sys.exit(f"No he podido crear el icono: {e}")
        return
    port = int(S.CFG["port"])
    url = f"http://127.0.0.1:{port}/"
    if "--open" in sys.argv and running(url):
        import webbrowser
        print(f"La Agenda ya estaba abierta en {url}")
        webbrowser.open(url)
        return
    try:
        srv = Server(("127.0.0.1", port), Handler)
    except OSError as e:
        log(f"No puedo usar el puerto {port}: {e}")
        sys.exit(f"No puedo usar el puerto {port}. Cambia \"port\" en config.json.")
    srv.daemon_threads = True
    log(f"servidor en {url} (vault: {S.VAULT or 'sin elegir'})")
    if "--keep-alive" not in sys.argv:
        threading.Thread(target=watchdog, args=(srv,), daemon=True).start()
    threading.Thread(target=lambda: (update.QUIT.wait(), srv.shutdown()), daemon=True).start()
    if "--open" in sys.argv:
        import webbrowser
        print(f"Agenda en {url}")
        threading.Timer(0.5, webbrowser.open, [url]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
