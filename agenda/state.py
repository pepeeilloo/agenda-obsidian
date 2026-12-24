"""Configuración y estado compartido."""
import json
import os
import re
import sys
import threading
import unicodedata
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent                 # el código


def from_store():
    """¿Es la app de Microsoft Store? Windows le da identidad de paquete, y de actualizarla se encarga la tienda."""
    if os.name != "nt" or not getattr(sys, "frozen", False):
        return False
    import ctypes
    return ctypes.windll.kernel32.GetCurrentPackageFullName(ctypes.byref(ctypes.c_uint32(0)), None) == 122      # 122: hay nombre


STORE = from_store()


def data_home():
    """Tus ajustes, copias y registro de errores: junto al código o, en la app descargable, donde no se pierdan al actualizar."""
    if os.environ.get("AGENDA_HOME"):
        return Path(os.environ["AGENDA_HOME"])
    if not getattr(sys, "frozen", False):
        return ROOT
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/Agenda"
    if os.name == "nt":
        return Path(os.environ.get("APPDATA") or Path.home()) / "Agenda"
    return Path.home() / ".local/share/agenda"


HOME = data_home().resolve()
CONFIG_PATH = HOME / "config.json"
LOCK = threading.RLock()

PALETTE = ["#4b97f5", "#16b3a0", "#f39332", "#e867ae", "#9b7ff8", "#93b52a", "#f0695c", "#3fb8d8", "#c9a227", "#8d9ad0"]

DEFAULTS = {
    "vault": "",
    "port": 8765,
    # Notas que usa la Agenda, dentro del vault. Se crean solas la primera vez que hacen falta.
    "inbox_file": "Tareas.md",
    "inbox_open_heading": "### Tareas abiertas",
    "inbox_done_heading": "### Tareas completadas",
    "plan_file": "Plan de estudio.md",
    "registro_file": "Registro de la Agenda.md",
    "grades_file": "Notas del curso.md",
    "transcript_file": "Expediente.md",
    "habits_file": "Hábitos.md",
    "ideas_file": "Ideas.md",
    "rewind_file": "Rewind.md",      # resúmenes de semana y mes; la Agenda solo los lee
    "daily_folder": "Notas diarias",
    "daily_template": "",
    "skip_folders": [],              # carpetas que la Agenda no abre nunca
    "frontmatter": {},               # campos extra para las notas que crea la Agenda
    # Asignaturas: {"id", "name", "short", "color", "index" (nota índice), "match" (expresión regular, opcional)}
    "subjects": [],
    "focus": {"min": 45, "break": 10, "goal": 90, "sound": "none"},
    "accent": "#ffb52e",
    "tone": "grafito",               # color del fondo: grafito, cafe, loto, bosque, pizarra o noche
    "city": {"name": "Madrid", "lat": 40.42, "lon": -3.70},   # para la salida y la puesta de sol
    "birthday": "",                  # MM-DD, si se quiere
    # Huecos que usa «Reorganizar». En "days" caben excepciones: {"2026-12-25": {"max": 0}}
    "plan_rules": {"morning": ["10:30", "11:25", "12:20"], "afternoon": ["17:00", "17:55"],
                   "max": 4, "trip_max": 1, "weekend": True, "days": {}},
}

TONES = ("grafito", "cafe", "loto", "bosque", "pizarra", "noche")

CFG = {}
VAULT = None          # Path del vault, o None mientras no se elige uno


def log(msg):
    try:
        HOME.mkdir(parents=True, exist_ok=True)
        with open(HOME / "agenda.log", "a", encoding="utf-8") as f:
            f.write(f"{datetime.now():%Y-%m-%d %H:%M:%S}  {msg}\n")
    except OSError:
        pass


def merged(base, extra):
    out = dict(base)
    for k, v in extra.items():
        out[k] = merged(base[k], v) if isinstance(v, dict) and isinstance(base.get(k), dict) and k != "days" else v
    return out


def read_config():
    if not CONFIG_PATH.exists():
        return {}
    try:
        data = json.loads(CONFIG_PATH.read_text(encoding="utf-8-sig"))
        if not isinstance(data, dict):
            raise ValueError
        return data
    except ValueError:
        sys.exit(f"No entiendo {CONFIG_PATH}: revisa las comas y las comillas.")


def reload():
    """Lee config.json. Sin fichero o sin vault, la Agenda arranca en el asistente inicial."""
    global VAULT
    data = read_config()
    CFG.clear()
    CFG.update(merged(DEFAULTS, data))
    VAULT = Path(CFG["vault"]).expanduser().resolve() if CFG["vault"] and Path(CFG["vault"]).expanduser().is_dir() else None
    _SUBJ.clear()


def save(changes):
    """Guarda en config.json solo lo que cambia; lo demás del fichero se queda como estaba."""
    data = merged(read_config(), changes)
    HOME.mkdir(parents=True, exist_ok=True)
    tmp = CONFIG_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    from .files import swap            # aquí dentro: files ya depende de este módulo
    swap(tmp, CONFIG_PATH)
    reload()


# ---------- asignaturas ----------

_SUBJ = []


def nfc(s):
    """Letras con su tilde en un solo carácter. En Mac, los nombres de fichero pueden traerla aparte."""
    return unicodedata.normalize("NFC", s)


def fold(s):
    """Minúsculas y sin acentos, con la misma longitud que nfc(s) (para poder recortar el texto original)."""
    if s.isascii():
        return s.lower()
    s, out = nfc(s), []
    for c in s:
        if ord(c) > 127:
            c = unicodedata.normalize("NFD", c)[0]
        low = c.lower()
        out.append(low if len(low) == 1 else c)
    return "".join(out)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", fold(name)).strip("-")[:40] or "x"


def subjects():
    """Asignaturas con todos sus campos. El orden importa: gana la primera que encaje en un texto."""
    if not _SUBJ and CFG.get("subjects"):
        for i, x in enumerate(CFG["subjects"]):
            name = nfc(x["name"].strip())
            short = (x.get("short") or name[:5]).strip()
            words = "|".join(rf"\b{re.escape(fold(w))}\b" for w in dict.fromkeys((name, short)) if w)
            _SUBJ.append({"id": x.get("id") or slug(name), "name": name, "short": short, "index": nfc(x.get("index") or name),
                          "color": x.get("color") or PALETTE[i % len(PALETTE)], "match": re.compile(x.get("match") or words)})
    return _SUBJ


reload()
