"""Crea dist/Agenda-Store.msix con lo que deja PyInstaller en dist/Agenda. Necesita Pillow y el SDK de Windows.
La identidad la da Partner Center al reservar el nombre: TIENDA_ID, TIENDA_EDITOR, TIENDA_EDITOR_NOMBRE y TIENDA_NOMBRE."""
import os
import shutil
import subprocess
import sys
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tools")]
from agenda import __version__  # noqa: E402
from make_icon import icon  # noqa: E402

DIST, STAGE = ROOT / "dist", ROOT / "dist/tienda"
FIELDS = {"ID": os.environ.get("TIENDA_ID") or "pepeeilloo.AgendaPrueba", "PUBLISHER": os.environ.get("TIENDA_EDITOR") or "CN=Agenda de prueba",
          "PUBLISHER_NAME": os.environ.get("TIENDA_EDITOR_NOMBRE") or "pepeeilloo", "NAME": os.environ.get("TIENDA_NOMBRE") or "Agenda Loto", "VERSION": __version__}


def sdk(name):
    found = sorted(Path(r"C:\Program Files (x86)\Windows Kits\10\bin").glob(f"10.*/x64/{name}.exe"), key=lambda p: [int(n) for n in p.parts[-3].split(".")])
    if not found:
        raise SystemExit(f"Falta el SDK de Windows ({name})")
    return str(found[-1])


def pictures(out):
    art = Image.open(ROOT / "tools/logo.webp").convert("RGB")
    out.mkdir(parents=True)

    def tile(name, w, h, share):
        for scale in (100, 200, 400) if w < 310 else (100, 200):       # la tienda no quiere iconos de más de 200 KB
            W, H = w * scale // 100, h * scale // 100
            side = round(H * share)
            img = Image.new("RGBA", (W, H))
            img.paste(icon(art, side, 1.12 if side <= 48 else 1), ((W - side) // 2, (H - side) // 2))
            img.save(out / f"{name}.scale-{scale}.png")
    tile("StoreLogo", 50, 50, 1)
    tile("Square44x44Logo", 44, 44, 1)
    tile("Square71x71Logo", 71, 71, .7)
    tile("Square150x150Logo", 150, 150, .64)
    tile("Wide310x150Logo", 310, 150, .64)
    tile("Square310x310Logo", 310, 310, .56)
    for size, zoom in {16: 1.28, 20: 1.28, 24: 1.26, 32: 1.22, 40: 1.18, 48: 1.12, 64: 1.06, 256: 1}.items():        # barra de tareas y menú Inicio
        for form in ("", "_altform-unplated", "_altform-lightunplated"):
            icon(art, size, zoom).save(out / f"Square44x44Logo.targetsize-{size}{form}.png")


def main():
    shutil.rmtree(STAGE, ignore_errors=True)
    pics = STAGE / "iconos"
    pictures(pics / "Assets")
    text = (ROOT / "packaging/AppxManifest.xml").read_text(encoding="utf-8")
    for k, v in FIELDS.items():
        text = text.replace("{" + k + "}", escape(v, {'"': "&quot;"}))
    (pics / "AppxManifest.xml").write_text(text, encoding="utf-8")
    run = lambda *a: subprocess.run([str(x) for x in a], check=True, stdout=subprocess.DEVNULL)  # noqa: E731
    run(sdk("makepri"), "createconfig", "/cf", STAGE / "pri.xml", "/dq", "es-ES", "/o")
    # Sin las opciones que lo partirían en varios archivos: es un solo paquete
    cfg = (STAGE / "pri.xml").read_text(encoding="utf-8-sig")
    if "<packaging>" in cfg:
        a, b = cfg.index("<packaging>"), cfg.index("</packaging>") + len("</packaging>")
        (STAGE / "pri.xml").write_text(cfg[:a] + cfg[b:], encoding="utf-8")
    run(sdk("makepri"), "new", "/pr", pics, "/cf", STAGE / "pri.xml", "/mn", pics / "AppxManifest.xml", "/of", pics / "resources.pri", "/o")
    shutil.copytree(DIST / "Agenda", STAGE / "paquete")
    shutil.copytree(pics, STAGE / "paquete", dirs_exist_ok=True)
    run(sdk("makeappx"), "pack", "/d", STAGE / "paquete", "/p", DIST / "Agenda-Store.msix", "/o")
    icon(Image.open(ROOT / "tools/logo.webp").convert("RGB"), 300).save(DIST / "logo-300.png")
    print(f"Agenda-Store.msix: {FIELDS['NAME']} {__version__}, {(DIST / 'Agenda-Store.msix').stat().st_size / 1e6:.1f} MB")


main()
