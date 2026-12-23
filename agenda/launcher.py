"""El icono de la Agenda en el escritorio del Mac: una app pequeña que abre Agenda.pyw, con su logo."""
import platform
import plistlib
import shlex
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from .state import ROOT


def applescript(python, script):
    """El programa de la app: ejecuta Agenda.pyw con este mismo Python."""
    cmd = f"{shlex.quote(str(python))} {shlex.quote(str(script))}"
    return 'do shell script "' + cmd.replace("\\", "\\\\").replace('"', '\\"') + '"'


def make_app(folder=None):
    """Crea Agenda.app (o la cambia por la nueva) y devuelve dónde está."""
    if sys.platform != "darwin":
        raise LookupError("Esta opción es solo para Mac")
    app = Path(folder or Path.home() / "Desktop") / "Agenda.app"
    if app.exists() and not (app / "Contents/Resources/Scripts/main.scpt").exists():
        raise LookupError(f"Ya hay otra app en {app} y no es la de la Agenda. Muévela y vuelve a probar")
    with tempfile.TemporaryDirectory() as tmp:
        new = Path(tmp) / "Agenda.app"
        subprocess.run(["osacompile", "-o", str(new), "-e", applescript(sys.executable, ROOT / "Agenda.pyw")],
                       check=True, stderr=subprocess.DEVNULL)
        res, info = new / "Contents/Resources", new / "Contents/Info.plist"
        new_mac = int(platform.mac_ver()[0].split(".")[0] or 0) >= 26      # desde ahí, el icono clásico sale con un marco gris
        shutil.copyfile(ROOT / "web" / ("icon-26.icns" if new_mac else "icon.icns"), res / "loto.icns")
        for old in ("applet.icns", "Assets.car"):      # el icono genérico
            (res / old).unlink(missing_ok=True)
        plist = plistlib.loads(info.read_bytes())
        plist.pop("CFBundleIconName", None)
        plist.update(CFBundleIconFile="loto", CFBundleName="Agenda", CFBundleIdentifier="local.agenda-obsidian")
        info.write_bytes(plistlib.dumps(plist))
        subprocess.run(["codesign", "--force", "--sign", "-", str(new)], check=True, stderr=subprocess.DEVNULL)
        if app.exists():
            shutil.rmtree(app)
        shutil.copytree(new, app, symlinks=True)
    return app
