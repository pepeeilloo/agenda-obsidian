"""Primer arranque y ajustes."""
import json
import os
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote

from . import state as S
from .files import rel
from .state import HOME, PALETTE, fold, nfc, slug

TIME = re.compile(r"([01]\d|2[0-3]):[0-5]\d")
DAY = re.compile(r"\d{4}-\d{2}-\d{2}")
NO_ACCESS = "El ordenador no me deja usar esa carpeta. " + (
    "Ve a Ajustes del Sistema, Privacidad y seguridad, Archivos y carpetas, y da permiso a la Agenda, a Terminal o a Python"
    if sys.platform == "darwin" else "Revisa sus permisos")


def find_vaults():
    """Vaults que Obsidian tiene apuntados en este ordenador."""
    home = Path.home()
    places = [Path(os.environ.get("APPDATA") or home) / "obsidian", home / "Library/Application Support/obsidian",
              home / ".config/obsidian"]
    out = []
    for p in places:
        try:
            data = json.loads((p / "obsidian.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        out += [v["path"] for v in data.get("vaults", {}).values() if Path(v.get("path", "")).is_dir()]
    return sorted(set(out))


def clean_subjects(items):
    """Asignaturas con identificador fijo. Conserva los campos que la ventana de ajustes no enseña."""
    old = {x.get("id") or slug(x["name"]): x for x in S.CFG["subjects"]}
    out, used = [], set()
    for x in items:
        name = nfc(re.sub(r"\s+", " ", str(x.get("name") or ""))).strip()[:60]
        if not name:
            continue
        sid = x.get("id") or slug(name)
        while sid in used:
            sid += "-2"
        used.add(sid)
        color = x.get("color") if re.fullmatch(r"#[0-9a-fA-F]{6}", x.get("color") or "") else PALETTE[len(out) % len(PALETTE)]
        keep = {k: v for k, v in old.get(sid, {}).items() if k in ("index", "match")}
        short = re.sub(r"\s+", " ", str(x.get("short") or "")).strip()[:8] or name[:5].strip()
        if sid in old and old[sid]["name"] != name:      # al cambiar el nombre, lo antiguo se sigue reconociendo
            keep.setdefault("index", old[sid]["name"])
            words = "|".join(rf"\b{re.escape(fold(w))}\b" for w in dict.fromkeys((name, short, old[sid]["name"])))
            keep["match"] = f"{keep['match']}|{words}" if "match" in keep else words
        out.append({"id": sid, "name": name, "short": short, "color": color, **keep})
    return out


def whole(v, low, high, what):
    v = int(v)
    if not low <= v <= high:
        raise ValueError(f"{what}: entre {low} y {high}")
    return v


def save_settings(data):
    new = {}
    if "focus" in data:
        f = data["focus"]
        new["focus"] = {"min": whole(f["min"], 5, 180, "Minutos por bloque"), "break": whole(f["break"], 1, 60, "Descanso"),
                        "goal": whole(f["goal"], 0, 900, "Objetivo diario"), "sound": str(f.get("sound", "none"))[:12]}
    if "accent" in data:
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", data["accent"]):
            raise ValueError("Color no válido")
        new["accent"] = data["accent"]
    if "tone" in data:
        if data["tone"] not in S.TONES:
            raise ValueError("Fondo no válido")
        new["tone"] = data["tone"]
    if "city" in data:
        c = data["city"]
        lat, lon = float(c["lat"]), float(c["lon"])
        if not (-65 <= lat <= 65 and -180 <= lon <= 180):
            raise ValueError("Esas coordenadas no me valen")
        new["city"] = {"name": str(c.get("name") or "")[:40], "lat": lat, "lon": lon}
    if "birthday" in data:
        b = str(data["birthday"] or "")
        try:
            new["birthday"] = b and datetime.strptime(f"2000-{b}", "%Y-%m-%d").strftime("%m-%d")
        except ValueError:
            raise ValueError("Esa fecha de cumpleaños no existe") from None
    if "plan_rules" in data:
        r = data["plan_rules"]
        slots = {k: sorted(set(r.get(k, []))) for k in ("morning", "afternoon")}
        if not all(TIME.fullmatch(t) for v in slots.values() for t in v):
            raise ValueError("Las horas van como 10:30")
        new["plan_rules"] = {**slots, "max": whole(r["max"], 1, 12, "Bloques al día"),
                             "trip_max": whole(r["trip_max"], 0, 6, "Bloques de viaje"), "weekend": bool(r.get("weekend", True))}
        if "days" in r:
            new["plan_rules"]["days"] = {k: v for k, v in r["days"].items() if DAY.fullmatch(k)}
    if "subjects" in data:
        new["subjects"] = clean_subjects(data["subjects"])
    if data.get("vault") and Path(data["vault"]).resolve() != S.VAULT:
        new["vault"] = check_vault(data["vault"])
    S.save(new)


def check_vault(path):
    text = str(path or "").strip().strip("\"'").strip()
    if text.startswith("file://"):
        text = unquote(text[7:])
    p = Path(text).expanduser()
    if os.name != "nt" and not p.is_dir():               # arrastrada a la Terminal: /Users/ana/Mis\\ notas
        p = Path(re.sub(r"\\(.)", r"\1", text)).expanduser()
    if not p.is_absolute() or not p.is_dir():
        raise ValueError("No encuentro esa carpeta")
    try:
        os.listdir(p)
    except PermissionError:
        raise ValueError(NO_ACCESS) from None
    return str(p.resolve())


def in_obsidian():
    """¿Tiene Obsidian apuntada esta carpeta como vault? Si no, las notas se abren con el programa del sistema."""
    return any(Path(v).resolve() == S.VAULT for v in find_vaults())


def open_file(data):
    """Abre una nota o un PDF del vault con el programa que tenga el ordenador."""
    p = (S.VAULT / str(data["file"])).resolve()
    if S.VAULT not in p.parents or p.suffix.lower() not in (".md", ".pdf") or not p.is_file():
        raise LookupError("No encuentro ese fichero")
    try:
        launch(p)
    except OSError:
        raise LookupError("Este ordenador no tiene ningún programa para abrir ese fichero") from None
    return {"file": rel(p)}


def launch(p):
    if os.name == "nt":
        os.startfile(p)
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", str(p)],
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def pick_folder(_data=None):
    """Ventana del sistema para elegir una carpeta. Sin elegir nada, `path` sale vacío."""
    ask = "Elige la carpeta de tus notas"
    if sys.platform == "darwin":
        cmds = [["osascript", "-e", "tell current application to activate", "-e", f'POSIX path of (choose folder with prompt "{ask}")']]
    elif os.name == "nt":
        ps = ("[Console]::OutputEncoding = [Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; "
              "$f = New-Object Windows.Forms.Form -Property @{TopMost=$true; ShowInTaskbar=$false; Opacity=0}; $f.Show(); $f.Activate(); "
              f"$d = New-Object Windows.Forms.FolderBrowserDialog; $d.Description = '{ask}'; "
              "if ($d.ShowDialog($f) -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }")
        cmds = [["powershell", "-NoProfile", "-STA", "-Command", ps]]
    else:
        cmds = [["zenity", "--file-selection", "--directory", f"--title={ask}"], ["kdialog", "--title", ask, "--getexistingdirectory"]]
    for cmd in cmds:
        try:
            out = subprocess.run(cmd, capture_output=True, stdin=subprocess.DEVNULL, timeout=600,
                                 **({"creationflags": 0x08000000} if os.name == "nt" else {})).stdout
            return {"path": out.decode("utf-8", "replace").strip()}
        except FileNotFoundError:
            continue
        except subprocess.TimeoutExpired:
            return {"path": ""}
    raise LookupError("Este ordenador no me deja abrir esa ventana. Escribe la ruta a mano")


def new_vault():
    """Carpeta para quien no tiene notas. En la carpeta personal: el Mac no la protege y no hace falta dar permisos."""
    p = Path.home() / "Agenda"
    p.mkdir(exist_ok=True)
    return p


def welcome():
    """Datos de la pantalla inicial. `lost`: la carpeta de antes, si ya había una y ahora no está."""
    return {"setup": True, "vaults": find_vaults(), "lost": S.CFG["vault"], "names": [x["name"] for x in S.CFG["subjects"]], "rev": ""}


def first_run(data):
    """Elige el vault del primer arranque: uno que ya existe o uno de ejemplo con datos inventados."""
    if S.VAULT:
        raise ValueError("La Agenda ya está configurada")
    if data.get("demo"):
        from .demo import build
        folder = HOME / "vault-de-ejemplo"
        if folder.exists():
            raise ValueError(f"Ya existe {folder}. Bórrala si quieres crearla de nuevo")
        return S.save({"vault": str(folder), **build(folder)})
    old, new = S.CFG["subjects"], data.get("subjects") or []
    same = not new or [str(x.get("name")).strip() for x in new] == [x["name"].strip() for x in old]
    S.save({"vault": check_vault(str(data.get("vault") or "").strip() or new_vault()), "subjects": old if same else clean_subjects(new)})
