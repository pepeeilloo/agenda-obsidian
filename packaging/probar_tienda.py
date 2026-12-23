"""Instala el paquete de Microsoft Store como lo haría la tienda y lo usa. Solo para las máquinas de prueba.
Uso: python packaging/probar_tienda.py dist/Agenda-Store.msix, y otra vez con --examen para pasarle el de Microsoft"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

if not os.environ.get("CI"):
    sys.exit("Instala y borra cosas de verdad: solo en las máquinas de prueba")
pkg = Path(sys.argv[1]).resolve()
home, URL = Path.home(), "http://127.0.0.1:8765"
REAL = Path(os.environ["APPDATA"]) / "Agenda"
manifest = (pkg.parent / "tienda/paquete/AppxManifest.xml").read_text(encoding="utf-8")
name, publisher, version = (re.search(rf'<Identity[^>]* {k}="([^"]+)"', manifest)[1] for k in ("Name", "Publisher", "Version"))


def ps(code, check=True):
    r = subprocess.run(["powershell", "-NoProfile", "-Command", "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue'; " + code], capture_output=True, text=True)
    if check and r.returncode:
        raise SystemExit(f"{code}\n{r.stdout}\n{r.stderr}")
    return r.stdout.strip()


def call(path, body=None):
    req = urllib.request.Request(URL + path, None if body is None else json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return {"code": e.code, **json.load(e)}


def alive():
    try:
        return call("/api/ping").get("version")
    except (OSError, ValueError):
        return None


def until(test, what, secs=60):
    t0 = time.time()
    while not test():
        if time.time() - t0 > secs:
            photo("fallo")
            logs = [p for p in (own() / "agenda.log", REAL / "agenda.log") if p.exists()]
            raise SystemExit(f"No pasa: {what}\n" + "\n".join(f"{p}\n{p.read_text(encoding='utf-8')}" for p in logs))
        time.sleep(0.5)


def photo(title):
    code = ("Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.SystemInformation]::VirtualScreen; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; "
            "[Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size); $m=New-Object IO.MemoryStream; "
            "$i.Save($m,[Drawing.Imaging.ImageFormat]::Jpeg); [Convert]::ToBase64String($m.ToArray())")
    print(f"FOTO {title} {ps(code, False)}")


def windows():
    return ps("(Get-Process Agenda -ErrorAction SilentlyContinue | Where-Object MainWindowTitle).MainWindowTitle", False).splitlines()


def install():
    ps(f"Add-AppxPackage -Path '{signed}'")
    return ps(f"(Get-AppxPackage -Name '{name}').PackageFamilyName")


def own():
    """Donde Windows guarda lo que la app cree en %APPDATA%."""
    return Path(os.environ["LOCALAPPDATA"]) / "Packages" / family / "LocalCache/Roaming/Agenda"


def launch():
    subprocess.run(["explorer.exe", rf"shell:AppsFolder\{family}!Agenda"])


def close():
    ps("Get-Process Agenda | Where-Object MainWindowTitle | ForEach-Object { [void]$_.CloseMainWindow() }")
    # Sin preguntarle nada: mientras alguien le habla, no se apaga
    until(lambda: not ps("(Get-Process Agenda -ErrorAction SilentlyContinue).Id", False), "que al cerrar la ventana se apague todo")
    time.sleep(2)


def exam():
    print("Examen de Microsoft (App Certification Kit)")
    kit = Path(r"C:\Program Files (x86)\Windows Kits\10\App Certification Kit\appcert.exe")
    report = pkg.with_name("examen.xml")
    subprocess.run([str(kit), "reset"], stdout=subprocess.DEVNULL)
    r = subprocess.run([str(kit), "test", "-appxpackagepath", str(pkg), "-reportoutputpath", str(report)], capture_output=True, text=True, errors="replace", timeout=900)
    if not report.exists():
        raise SystemExit(f"Sin informe: {r.returncode}\n{r.stdout[-3000:]}\n{r.stderr[-1000:]}")
    root, bad = ET.parse(report).getroot(), []
    print("  resultado:", root.get("OVERALL_RESULT"))
    for t in root.iter("TEST"):
        got = (t.findtext("RESULT") or "").strip()
        optional = (t.get("OPTIONAL") or "").upper() == "TRUE"
        print(f"  {got:8}{'(opcional) ' if optional else ''}{t.get('NAME')}")
        if got != "PASS":
            for m in t.iter("MESSAGE"):
                print("      ", (m.get("TEXT") or m.text or "")[:300])
            if got == "FAIL" and not optional:
                bad.append(t.get("NAME"))
    assert not bad, bad


if "--examen" in sys.argv:
    exam()
    sys.exit()

family = ""
signed = pkg.with_name("firmada.msix")
shutil.copy(pkg, signed)
print("Firmar e instalar")                 # en la tienda lo firma Microsoft
tool = sorted(Path(r"C:\Program Files (x86)\Windows Kits\10\bin").glob("10.*/x64/signtool.exe"))[-1]
thumb = ps(f"$c = New-SelfSignedCertificate -Type Custom -Subject '{publisher}' -KeyUsage DigitalSignature -CertStoreLocation Cert:\\CurrentUser\\My "
           "-TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3','2.5.29.19={text}'); Export-Certificate -Cert $c -FilePath prueba.cer | Out-Null; "
           "Import-Certificate -FilePath prueba.cer -CertStoreLocation Cert:\\LocalMachine\\TrustedPeople | Out-Null; $c.Thumbprint")
subprocess.run([str(tool), "sign", "/fd", "SHA256", "/sha1", thumb, str(signed)], check=True, stdout=subprocess.DEVNULL)
assert not REAL.exists(), "ya había ajustes"
family = install()

print("Alguien nuevo")
launch()
until(alive, "que se abra")
assert version == alive() + ".0", (version, alive())
until(lambda: "Agenda" in windows(), "que salga su ventana")
assert call("/api/data").get("setup"), "no sale la bienvenida"
time.sleep(4)
photo("bienvenida")
assert call("/api/version", {}).get("store"), call("/api/version", {})
assert call("/api/install", {}).get("code") == 409
r = call("/api/setup", {"vault": "", "subjects": [{"name": "Física"}]})
assert r.get("ok") and (home / "Agenda").is_dir(), r
r = call("/api/add", {"text": "Mi primera tarea", "due": "2031-01-16"})
assert r.get("ok"), r
time.sleep(3)
photo("abierta")
print("  ajustes en su sitio de la tienda:", (own() / "config.json").exists(), "| en el de siempre:", REAL.exists())
assert (own() / "config.json").exists() != (REAL / "config.json").exists()
log = next(p / "agenda.log" for p in (own(), REAL) if (p / "agenda.log").exists()).read_text(encoding="utf-8")
assert "sin ventana propia" not in log and "ERROR" not in log, log
launch()
time.sleep(4)
assert len(windows()) == 1, windows()
close()
launch()
until(alive, "que vuelva a abrirse")
assert [x["text"] for x in call("/api/data")["tasks"]] == ["Mi primera tarea"]
until(lambda: "Agenda" in windows(), "que vuelva su ventana")
close()
print("  se abre, guarda, se cierra y al volver sigue todo")
ps(f"Get-AppxPackage -Name '{name}' | Remove-AppxPackage")
assert not own().exists() and list((home / "Agenda").glob("*.md")), "al quitarla se tenían que quedar las notas"
print("  al desinstalarla se van sus ajustes y se quedan las notas")

print("Alguien que ya tenía la de GitHub")
notes = home / "Mis notas"
notes.mkdir()
REAL.mkdir(exist_ok=True)
(notes / "Tareas.md").write_text("- [ ] Analítica final #examen 📅 2031-01-15\n", encoding="utf-8")
(REAL / "config.json").write_text(json.dumps({"vault": str(notes), "subjects": [{"id": "ana", "name": "Química", "short": "Qui", "color": "#4b97f5", "aliases": []}]}), encoding="utf-8")
family = install()
launch()
until(alive, "que se abra")
d = call("/api/data")
assert [s["name"] for s in d["subjects"]] == ["Química"] and len(d["tasks"]) == 1, d
r = call("/api/settings", {"tone": "loto"})
print("  guardar ajustes:", r.get("ok"), "| tienda:", (own() / "config.json").exists(), "| de siempre:", "loto" in (REAL / "config.json").read_text(encoding="utf-8"))
assert call("/api/data")["settings"]["tone"] == "loto"
until(lambda: "Agenda" in windows(), "que salga su ventana")
time.sleep(3)
photo("conocida")
close()
launch()
until(alive, "que vuelva a abrirse")
assert call("/api/data")["settings"]["tone"] == "loto"
until(lambda: "Agenda" in windows(), "que vuelva su ventana")
close()
print("  encuentra sus ajustes y sus notas")
ps(f"Get-AppxPackage -Name '{name}' | Remove-AppxPackage")
assert (REAL / "config.json").exists() and (notes / "Tareas.md").exists()

print("Todo bien")
