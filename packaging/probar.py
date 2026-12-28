"""Instala la app de verdad y la usa: ajustes de antes, abrir dos veces y actualizarse. Solo para las máquinas de prueba.
Uso: python packaging/probar.py <instalador> <instalador de una versión 9.9.9>"""
import base64
import functools
import hashlib
import http.server
import json
import os
import re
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


def page():
    """La página y todo lo que carga, como los pide el navegador."""
    def get(path):
        with urllib.request.urlopen(URL + path, timeout=30) as r:
            return r.read()
    files = re.findall(r'(?:src|href)="(/[^"]+)"', get("/").decode("utf-8"))
    assert len(files) > 15 and all(get(f) for f in files), files
    print(f"  la página sale entera, con sus {len(files)} archivos")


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


feed = Path("feed").resolve()
feed.mkdir(exist_ok=True)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(feed)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
FEED = f"http://127.0.0.1:{srv.server_port}/"
env = {**os.environ, "AGENDA_PRUEBA_ACTUALIZAR": FEED}
OPEN = 2                               # el servidor y la ventana


def js_mac(code, secs=50):
    out, t0 = DATA / "prueba.json", time.time()
    out.unlink(missing_ok=True)
    (DATA / "prueba.tmp.js").write_text(code, encoding="utf-8")
    (DATA / "prueba.tmp.js").replace(DATA / "prueba.js")
    while time.time() - t0 < secs:
        if out.exists():
            r = json.loads(out.read_text(encoding="utf-8"))
            if "value" in r:
                return r["value"]
            time.sleep(1)              # la página aún se está cargando
            out.unlink()
            (DATA / "prueba.js").write_text(code, encoding="utf-8")
        time.sleep(0.2)
    photo("fallo")
    print(subprocess.run(["ps", "-axo", "pid,ppid,lstart,command"], capture_output=True, text=True).stdout[-6000:])
    raise SystemExit(f"La ventana no responde a {code}\n{r if 'r' in locals() else ''}\n{(DATA / 'agenda.log').read_text(encoding='utf-8')}")


def js(code):
    """Pregunta a la página de la ventana."""
    if MAC:
        return js_mac(code)
    for _ in range(100):
        r = subprocess.run(["node", str(Path(__file__).with_name("ventana.mjs")), code], capture_output=True, text=True, encoding="utf-8")
        if r.returncode == 0:
            return json.loads(r.stdout)
        time.sleep(0.5)
    photo("fallo")
    print(windows(), subprocess.run(["powershell", "-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe' or Name='Agenda.exe'\" | "
                                     "ForEach-Object { '{0:HH:mm:ss} {1}' -f $_.CreationDate, $_.CommandLine }"], capture_output=True, text=True).stdout)
    raise SystemExit(f"La ventana no responde: {r.stderr}\n{(DATA / 'agenda.log').read_text(encoding='utf-8')}")


def windows():
    """Ventanas visibles de la Agenda: (identificador, clase, título, minimizada)."""
    import ctypes
    from ctypes import wintypes as w
    u, out = ctypes.windll.user32, []
    pids = {int(x.split('","')[1]) for x in subprocess.run(["tasklist", "/FI", "IMAGENAME eq Agenda.exe", "/NH", "/FO", "CSV"],
                                                          capture_output=True, text=True).stdout.splitlines() if x.startswith('"')}

    @ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def look(h, _):
        pid, cls, title = w.DWORD(), ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(200)
        u.GetWindowThreadProcessId(h, ctypes.byref(pid))
        if pid.value in pids and u.IsWindowVisible(h):
            u.GetClassNameW(h, cls, 200)
            u.GetWindowTextW(h, title, 200)
            out.append((h, cls.value, title.value, bool(u.IsIconic(h))))
        return True
    u.EnumWindows(look, 0)
    return out


def until(test, what, secs=30):
    t0 = time.time()
    while not test():
        if time.time() - t0 > secs:
            raise SystemExit(f"No pasa: {what}\n{(DATA / 'agenda.log').read_text(encoding='utf-8')}")
        time.sleep(0.5)


def photo(name):
    """Lo que se ve en la pantalla, para mirarlo en el registro."""
    if MAC:
        subprocess.run(["screencapture", "-x", "-t", "jpg", "/tmp/foto.jpg"], check=False)
        subprocess.run(["sips", "-Z", "1100", "/tmp/foto.jpg"], check=False, stdout=subprocess.DEVNULL)
        if Path("/tmp/foto.jpg").exists():
            print(f"FOTO {name} " + base64.b64encode(Path("/tmp/foto.jpg").read_bytes()).decode())
        return
    ps = ("Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.SystemInformation]::VirtualScreen; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; "
          "[Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size); $m=New-Object IO.MemoryStream; "
          "$i.Save($m,[Drawing.Imaging.ImageFormat]::Jpeg); [Convert]::ToBase64String($m.ToArray())")
    print(f"FOTO {name} " + subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True).stdout.strip())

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


print("Alguien que nunca la ha usado")
notes = home / "Mis notas"
assert not DATA.exists() or not MAC, "la carpeta de ajustes ya estaba"
if MAC:
    launch()                           # en Windows la abre el instalador
version(WANT)
assert call("/api/data").get("setup"), "no sale la bienvenida"
page()
if not MAC:
    launch()
until(lambda: js("DATA.setup") is True, "que la ventana enseñe la bienvenida")
photo("bienvenida")
r = call("/api/setup", {"vault": "", "subjects": [{"name": "Física"}]})
assert r.get("ok") and (home / "Agenda").is_dir(), r
r = call("/api/add", {"text": "Mi primera tarea", "due": "2031-01-16"})
assert r.get("ok") and [x["text"] for x in call("/api/data")["tasks"]] == ["Mi primera tarea"], r
print("  se abre, crea la carpeta y guarda su primera tarea")
subprocess.run(["pkill", "-f", str(EXE)] if MAC else ["taskkill", "/F", "/T", "/IM", "Agenda.exe"], stdout=subprocess.DEVNULL)
until(lambda: copies() == 0, "cerrar la Agenda")
time.sleep(2)
for d in (DATA, home / "Agenda"):
    shutil.rmtree(d)

# Quien ya usaba la Agenda desde la carpeta del proyecto
old = home / "agenda-obsidian"
for d in (old, notes):
    d.mkdir(exist_ok=True)
(old / "Agenda.pyw").write_text("", encoding="utf-8")
(notes / "Tareas.md").write_text("- [ ] Analítica final #examen 📅 2031-01-15\n", encoding="utf-8")
(old / "config.json").write_text(json.dumps({"vault": str(notes), "subjects": [{"id": "ana", "name": "Química Analítica", "short": "Ana", "color": "#4b97f5", "aliases": []}]}), encoding="utf-8")
(old / "repaso.json").write_text("{}", encoding="utf-8")

print("Abrir")
# Quien actualiza desde el navegador: la Agenda guarda lo que había en él
subprocess.Popen([str(EXE), "--sin-ventana"], env=env)
version(WANT)
if MAC:
    shutil.rmtree(home / "Library/WebKit/io.github.pepeeilloo.agenda", ignore_errors=True)      # lo de la primera ventana de esta prueba
call("/api/prefs", {"keep": {"agenda.goal": "9", "agenda.welcomed3": "1", "otra": "x"}})
launch()
version(WANT)
d = call("/api/data")
assert [s["name"] for s in d["subjects"]] == ["Química Analítica"] and len(d["tasks"]) == 1, d
assert (DATA / "config.json").exists() and (DATA / "repaso.json").exists() and (old / "config.json").exists()
print("  ajustes traídos de la carpeta antigua")
time.sleep(4)
assert copies() == OPEN, f"hay {copies()} programas abiertos"      # el que abre la ventana ya terminó: así se puede volver a abrir
launch()
time.sleep(5)
assert copies() == OPEN, f"hay {copies()} programas abiertos"
r = call("/api/add", {"text": "Desde la app", "due": "2031-01-16"})
assert r.get("ok") and "Desde la app" in (notes / "Tareas.md").read_text(encoding="utf-8"), r
print("  abre dos veces y guarda")

if not MAC:
    import ctypes
    u = ctypes.windll.user32
    print("Ventana propia")
    until(lambda: js("DATA.tasks.length") == 2, "que la ventana enseñe las tareas")
    assert js("[!!window.chrome.webview, document.title, localStorage['agenda.goal'], localStorage.otra ?? null]") == [True, "Agenda", "9", None]
    photo("abierta")
    main = [x for x in windows() if x[2]]
    assert len(main) == 1 and main[0][2] == "Agenda", windows()
    js("document.title = '12:34 Redes'")
    until(lambda: any(x[2] == "12:34 Redes" for x in windows()), "que el título siga al temporizador")
    u.ShowWindow(main[0][0], 6)
    until(lambda: windows()[0][3], "minimizar")
    launch()
    until(lambda: not windows()[0][3], "que el icono traiga delante la ventana")
    until(lambda: copies() == OPEN, "que no quede otro programa abierto")
    print("  una sola ventana, y el icono la trae delante")
    js("setTimeout(() => { const a = document.createElement('a'); a.href = '/api/calendar.ics'; a.download = 'agenda.ics'; document.body.append(a); a.click(); })")
    until(lambda: any(x[1] == "#32770" for x in windows()), "que pregunte dónde guardar el calendario")
    photo("guardar")
    u.PostMessageW(next(x[0] for x in windows() if x[1] == "#32770"), 0x10, 0, 0)
    until(lambda: not any(x[1] == "#32770" for x in windows()), "cerrar la pregunta")
    js("setTimeout(() => { location.href = 'https://example.com/' })")
    time.sleep(3)
    assert js("location.href") == URL + "/", js("location.href")
    print("  descarga el calendario y los enlaces salen fuera")
    js("localStorage['agenda.prueba'] = 'sigue'")
    time.sleep(1)
    u.PostMessageW(main[0][0], 0x10, 0, 0)
    until(lambda: copies() == 0, "que al cerrar la ventana se apague todo", 40)
    launch()
    version(WANT)
    assert js("localStorage['agenda.prueba']") == "sigue"
    print("  al cerrarla se apaga, y al volver recuerda lo suyo")

if MAC:
    print("Ventana propia")

    def seen():
        """Lo que el Mac sabe de la Agenda: sus programas con icono y la ventana."""
        code = ("ObjC.import('AppKit'); const a = $.NSRunningApplication.runningApplicationsWithBundleIdentifier('io.github.pepeeilloo.agenda').js; "
                "JSON.stringify(a.map(x => ({pid:x.processIdentifier, dock:x.activationPolicy == 0, front:x.active, hidden:x.hidden})))")
        return json.loads(subprocess.run(["osascript", "-l", "JavaScript", "-e", code], capture_output=True, text=True, check=True).stdout)

    until(lambda: js("DATA.tasks.length") == 2, "que la ventana enseñe las tareas")
    assert js("[typeof agendaMac, document.title, localStorage['agenda.goal'], localStorage.otra ?? null]") == ["function", "Agenda", "9", None]
    apps = seen()
    assert len(apps) == 1 and apps[0]["dock"], apps
    print("  un solo icono en el Dock", apps, js("[innerWidth, innerHeight, Notification.permission, navigator.userAgent]"))
    photo("abierta")
    subprocess.run(["osascript", "-e", 'tell application "Finder" to activate'], check=False)
    time.sleep(2)
    launch()
    until(lambda: seen()[0]["front"], "que el icono traiga delante la ventana")
    time.sleep(2)
    assert copies() == OPEN and len(seen()) == 1, (copies(), seen())
    subprocess.Popen([str(EXE)], env=env)      # aunque se arranque de otra forma
    time.sleep(6)
    assert copies() == OPEN, copies()
    print("  una sola ventana, y el icono la trae delante")
    js("setTimeout(() => { const a = document.createElement('a'); a.href = '/api/calendar.ics'; a.download = 'agenda.ics'; document.body.append(a); a.click(); })")
    until(lambda: any("BEGIN:VCALENDAR" in p.read_text(encoding="utf-8") for p in DATA.glob("descarga-*")), "que descargue el calendario")
    js("setTimeout(() => { location.href = 'https://example.com/' })")
    js("void setTimeout(() => { window.open('https://example.org/', '_blank', 'noopener') })")
    time.sleep(3)
    assert js("location.href") == URL + "/", js("location.href")
    print("  descarga el calendario y los enlaces salen fuera")
    js("void new Notification('Prueba', {body:'Fin del bloque'})")
    js("localStorage['agenda.prueba'] = 'sigue'")
    time.sleep(2)
    subprocess.run(["osascript", "-e", 'tell application id "io.github.pepeeilloo.agenda" to quit'], check=True)
    until(lambda: copies() == 0, "que al salir se apague todo", 40)
    launch()
    version(WANT)
    assert js("localStorage['agenda.prueba']") == "sigue"
    print("  al salir se apaga, y al volver recuerda lo suyo")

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
page()
d = call("/api/data")
assert len(d["tasks"]) == 2 and [s["name"] for s in d["subjects"]] == ["Química Analítica"], d
time.sleep(4)
assert copies() == OPEN, copies()
assert not list(DATA.glob("actualizar-*")), list(DATA.iterdir())
print("  actualizada, con sus tareas y ajustes")
assert js("[DATA.tasks.length, localStorage['agenda.prueba']]") == [2, "sigue"]
photo("actualizada")
print("  y vuelve con su ventana")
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
