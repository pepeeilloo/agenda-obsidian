"""Leer y escribir notas sin riesgo: copias, escritura atómica y deshacer."""
import os
import re
import shutil
import tempfile
import time
from datetime import date, timedelta
from pathlib import Path

from . import state as S
from .state import HOME, log, nfc

SKIP_DIRS = {"node_modules", "__pycache__", "site-packages", "venv", "env", "dist", "build"}
KEEP_DAYS = 14


def skip_dir(name):
    """Carpetas ocultas, de librerías o que tú has dejado fuera en config.json (skip_folders)."""
    return name.startswith(".") or name in SKIP_DIRS or any(x.lower() in name.lower() for x in S.CFG.get("skip_folders", []) if x)


def blocked():
    """¿El sistema no deja leer la carpeta de las notas? En Mac pasa si la Terminal no tiene permiso."""
    try:
        with os.scandir(S.VAULT) as it:
            next(it, None)
        return False
    except PermissionError:
        return True
    except OSError:
        return False


def list_files(folder=None):
    """Todos los ficheros del vault (ruta, nombre, fecha, tamaño) sin abrir ninguno."""
    out, stack = [], [str(folder or S.VAULT)]
    while stack:
        try:
            with os.scandir(stack.pop()) as it:
                for e in it:
                    try:
                        e.name.encode()        # en Linux puede haber nombres que no son texto: se saltan
                        if e.is_dir(follow_symlinks=False):
                            if not skip_dir(e.name):
                                stack.append(e.path)
                        elif not e.name.startswith("."):
                            st = e.stat()
                            out.append((e.path, nfc(e.name), st.st_mtime_ns, st.st_size))
                    except (OSError, UnicodeEncodeError):
                        continue
        except OSError:
            continue
    return out


def safe_path(r):
    """Ruta de una nota dentro del vault. Nunca fuera, y solo .md."""
    p = (S.VAULT / r).resolve()
    if S.VAULT not in p.parents:
        raise ValueError("Ruta fuera del vault")
    if p.suffix.lower() != ".md":
        raise ValueError("Solo se editan notas .md")
    return p


def rel(p):
    return Path(p).relative_to(S.VAULT).as_posix()


def decode(raw):
    bom = raw.startswith(b"\xef\xbb\xbf")
    text = raw.decode("utf-8-sig")
    nl = "\r\n" if "\r\n" in text else "\n"
    return text.split(nl), nl, bom


def encode(lines, nl, bom):
    data = nl.join(lines).encode("utf-8")
    return (b"\xef\xbb\xbf" + data) if bom else data


def read_lines(r):
    """Líneas de una nota, o [] si no existe o no se puede leer."""
    try:
        return decode((S.VAULT / r).read_bytes())[0]
    except (OSError, UnicodeDecodeError):
        return []


def front(kind):
    """Cabecera YAML de las notas que crea la Agenda."""
    extra = [f"{k}: {v}" for k, v in S.CFG["frontmatter"].items()]
    return ["---", *extra, f"type: {kind}", f"created: {date.today().isoformat()}", "---"]


# ---------- copias de seguridad ----------

def safety_copy(p):
    """Antes del primer cambio del día en una nota, guarda una copia en backups/."""
    try:
        base = HOME / "backups"
        day = base / date.today().isoformat()
        dst = day / rel(p)
        if not p.exists() or dst.exists():
            return
        if not day.exists() and base.exists():
            limit = (date.today() - timedelta(days=KEEP_DAYS)).isoformat()
            for old in base.iterdir():
                if re.fullmatch(r"\d{4}-\d{2}-\d{2}", old.name) and old.name < limit:
                    shutil.rmtree(old, ignore_errors=True)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dst)
    except OSError as e:
        log(f"No pude guardar la copia de {p.name}: {e}")


def list_backups():
    base, out = HOME / "backups", []
    for day in sorted((d for d in base.iterdir() if d.is_dir()), reverse=True) if base.exists() else []:
        files = sorted(f.relative_to(day).as_posix() for f in day.rglob("*.md"))
        if files:
            out.append({"day": day.name, "files": files})
    return out


def restore(data):
    """Devuelve una nota a como estaba al empezar un día. Se puede deshacer."""
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data["day"]):
        raise ValueError("Día no válido")
    p = safe_path(data["file"])
    src = (HOME / "backups" / data["day"] / rel(p)).resolve()
    if not src.is_file():
        raise LookupError("No encuentro esa copia")
    raw = src.read_bytes()
    before = p.read_bytes() if p.exists() else None
    if before == raw:
        raise LookupError("La nota ya está igual que esa copia")
    atomic_write(p, raw)
    UNDO.append([(p, before, raw)])


class Busy(Exception):
    """Otro programa tiene la nota abierta y no deja escribir en ella."""


def swap(tmp, p):
    """os.replace, con paciencia: en Windows, el antivirus o la nube bloquean la nota unos instantes."""
    for wait in (0.05, 0.1, 0.2, 0.4, None):
        try:
            return os.replace(tmp, p)
        except PermissionError as e:
            if os.name != "nt":
                raise
            if wait is None:
                raise Busy(f"Otro programa tiene abierta «{os.path.basename(p)}» y no me deja guardar. Vuelve a intentarlo") from e
            time.sleep(wait)


def atomic_write(p, data):
    safety_copy(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=p.parent, prefix=".agenda-", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        if p.exists():
            shutil.copymode(p, tmp)      # si no, en Mac y Linux la nota quedaría con otros permisos
        else:
            os.chmod(tmp, 0o644)
        swap(tmp, p)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


# ---------- cambios que se pueden deshacer ----------

UNDO = []


class Tx:
    """Agrupa cambios en uno o varios ficheros para poder deshacerlos de golpe."""

    def __init__(self):
        self.files = {}  # path -> [before_bytes, lines, nl, bom]

    def lines(self, p, new=None):
        """Líneas editables de una nota. Si no existe y se da `new`, se creará con ese contenido."""
        if p not in self.files:
            if new is not None and not p.exists():
                self.files[p] = [None, list(new), "\n", False]
            else:
                raw = p.read_bytes()
                self.files[p] = [raw, *decode(raw)]
        return self.files[p][1]

    def commit(self):
        entry = []
        try:
            for p, (before, lines, nl, bom) in self.files.items():
                after = encode(lines, nl, bom)
                if after != before:
                    atomic_write(p, after)
                    entry.append((p, before, after))
        except Exception:
            put_back(entry)            # o se guarda todo o no se guarda nada
            raise
        if entry:
            UNDO.append(entry)
            del UNDO[:-30]


def put_back(entry):
    for p, before, _after in reversed(entry):
        if before is None:
            p.unlink(missing_ok=True)  # la había creado la Agenda
        else:
            atomic_write(p, before)


def undo(_data):
    if not UNDO:
        raise LookupError("No hay nada que deshacer")
    entry = UNDO[-1]
    for p, _before, after in entry:
        if not p.exists() or p.read_bytes() != after:
            UNDO.pop()
            raise LookupError("La nota cambió en Obsidian; no se puede deshacer")
    put_back(entry)
    UNDO.pop()


# ---------- secciones ----------

def section_bounds(lines, heading):
    start = next((i for i, l in enumerate(lines) if l.strip() == heading), None)
    if start is None:
        return None, None
    end = next((j for j in range(start + 1, len(lines)) if lines[j].startswith("#")), len(lines))
    return start, end


def append_item(lines, heading, line):
    """Añade «- …» al final de la lista de una sección; crea la sección si falta."""
    start, end = section_bounds(lines, heading)
    if start is None:
        while lines and not lines[-1].strip():
            lines.pop()
        lines += ["", heading, line, ""]
        return
    last = max((j for j in range(start + 1, end) if lines[j].startswith("- ")), default=start)
    lines.insert(last + 1, line)
