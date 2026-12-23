"""Instala la app de verdad y la usa: ajustes de antes, abrir dos veces y actualizarse. Solo para las máquinas de prueba.
Uso: python packaging/probar.py <instalador> <instalador de una versión 9.9.9>"""
import functools
import hashlib
import http.server
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

if not os.environ.get("CI"):
    sys.exit("Instala y borra cosas de verdad: solo en las máquinas de prueba")
MAC = sys.platform == "darwin"
now, new = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
URL = "http://127.0.0.1:8765"
home = Path.home()
DATA = home / "Library/Application Support/Agenda" if MAC else Path(os.environ["APPDATA"]) / "Agenda"
EXE = Path("/Applications/Agenda.app/Contents/MacOS/Agenda") if MAC else Path(os.environ["LOCALAPPDATA"]) / "Programs/AgendaObsidian/Agenda.exe"
WANT = (Path(__file__).resolve().parent.parent / "agenda/__init__.py").read_text(encoding="utf-8").split('"')[-2]


def call(path, body=None):
    req = urllib.request.Request(URL + path, None if body is None else json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return {"code": e.code, **json.load(e)}


def version(want, secs=60):
    t0, got = time.time(), None
    while time.time() - t0 < secs:
        try:
            got = call("/api/ping")["version"]
        except (OSError, ValueError):
            got = None
        if got == want:
            print(f"  responde la {want} en {time.time() - t0:.1f} s")
            return
        time.sleep(0.3)
    log = DATA / "agenda.log"
    raise SystemExit(f"Esperaba la {want} y hay {got}.\n{log.read_text(encoding='utf-8') if log.exists() else 'sin registro'}")


def copies():
    out = subprocess.run(["pgrep", "-f", str(EXE)] if MAC else ["tasklist", "/FI", "IMAGENAME eq Agenda.exe", "/NH"], capture_output=True, text=True).stdout
    return len(out.split()) if MAC else out.count("Agenda.exe")


# Quien ya usaba la Agenda desde la carpeta del proyecto
old, notes = home / "agenda-obsidian", home / "Mis notas"
for d in (old, notes):
    d.mkdir(exist_ok=True)
(old / "Agenda.pyw").write_text("", encoding="utf-8")
(notes / "Tareas.md").write_text("- [ ] Analítica final #examen 📅 2031-01-15\n", encoding="utf-8")
(old / "config.json").write_text(json.dumps({"vault": str(notes), "subjects": [{"id": "ana", "name": "Química Analítica", "short": "Ana", "color": "#4b97f5", "aliases": []}]}), encoding="utf-8")
(old / "repaso.json").write_text("{}", encoding="utf-8")

feed = Path("feed").resolve()
feed.mkdir(exist_ok=True)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(feed)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
FEED = f"http://127.0.0.1:{srv.server_port}/"
env = {**os.environ, "AGENDA_PRUEBA_ACTUALIZAR": FEED}

print("Instalar")
if MAC:
    mnt = Path("disco").resolve()
    subprocess.run(["hdiutil", "attach", str(now), "-nobrowse", "-readonly", "-mountpoint", str(mnt)], check=True, stdout=subprocess.DEVNULL)
    assert (mnt / "Aplicaciones").is_symlink()
    subprocess.run(["ditto", str(mnt / "Agenda.app"), "/Applications/Agenda.app"], check=True)
    subprocess.run(["hdiutil", "detach", str(mnt), "-force"], check=True, stdout=subprocess.DEVNULL)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", "/Applications/Agenda.app"], check=True)
else:
    subprocess.run([str(now), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], check=True, env=env)
    links = [Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Agenda.lnk"]
    assert all(p.exists() for p in links), links


def launch():
    if MAC:
        subprocess.run(["open", "--env", f"AGENDA_PRUEBA_ACTUALIZAR={FEED}", "/Applications/Agenda.app"], check=True)
    else:
        subprocess.Popen([str(EXE)], env=env)


print("Abrir")
launch()
version(WANT)
d = call("/api/data")
assert [s["name"] for s in d["subjects"]] == ["Química Analítica"] and len(d["tasks"]) == 1, d
assert (DATA / "config.json").exists() and (DATA / "repaso.json").exists() and (old / "config.json").exists()
print("  ajustes traídos de la carpeta antigua")
time.sleep(4)
assert copies() == 1, f"quedan {copies()} programas abiertos"      # el que abre la ventana ya terminó: así se puede volver a abrir
launch()
time.sleep(5)
assert copies() == 1, f"quedan {copies()} programas abiertos"
r = call("/api/add", {"text": "Desde la app", "due": "2031-01-16"})
assert r.get("ok") and "Desde la app" in (notes / "Tareas.md").read_text(encoding="utf-8"), r
print("  abre dos veces y guarda")

print("Actualizar")
shutil.copy(new, feed / new.name)


def publish(digest):
    (feed / "latest.json").write_text(json.dumps({"tag_name": "v9.9.9", "assets": [
        {"name": new.name, "digest": "sha256:" + digest, "browser_download_url": FEED + new.name}]}), encoding="utf-8")


publish("0" * 64)
r = call("/api/version", {})
assert r["newer"] and r["auto"], r
r = call("/api/install", {})
assert r.get("code") == 409 and "mal" in r["error"], r
version(WANT)
print("  rechaza una descarga alterada")
publish(hashlib.sha256(new.read_bytes()).hexdigest())
r = call("/api/install", {})
assert r.get("ok"), (r, (DATA / "agenda.log").read_text(encoding="utf-8"))
version("9.9.9", 120)
d = call("/api/data")
assert len(d["tasks"]) == 2 and [s["name"] for s in d["subjects"]] == ["Química Analítica"], d
time.sleep(4)
assert copies() == 1, copies()
assert not list(DATA.glob("actualizar-*")), list(DATA.iterdir())
print("  actualizada, con sus tareas y ajustes")
if MAC:
    subprocess.run(["codesign", "--verify", "--deep", "--strict", "/Applications/Agenda.app"], check=True)
else:
    subprocess.run([str(EXE.parent / "unins000.exe"), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", f"/LOG={Path('quitar.log').resolve()}"], check=True)
    for _ in range(60):
        if not EXE.exists():
            break
        time.sleep(1)
    if EXE.exists():
        print(Path("quitar.log").read_text(encoding="utf-8", errors="replace")[-5000:])
    assert not EXE.exists() and (DATA / "config.json").exists() and (notes / "Tareas.md").exists()
    print("  se desinstala y no toca los datos")
print((DATA / "agenda.log").read_text(encoding="utf-8"))
print("Todo bien")
os._exit(0)
