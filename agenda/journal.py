"""Notas diarias, ideas rápidas, cierre del día y resúmenes de semana y mes."""
import re
from datetime import date, datetime, timedelta
from pathlib import Path

from . import state as S
from .files import Tx, append_item, atomic_write, front, list_files, read_lines, rel, safe_path, section_bounds

MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio",
         "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
DAILY_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})\.md$")
CLOSE_RE = re.compile(r"^## Sesión \d+ — (?:(\d{1,2}:\d{2}): )?Cierre del día\s*$")
REWIND_RE = re.compile(r"^## (?:Semana del (\d{4}-\d{2}-\d{2})|Mes (\d{4}-\d{2}))\b")
NOTHING = "Nada apuntado."


def scan_dailies():
    return {m.group(1): rel(Path(p)) for p, n, _, _ in list_files() if (m := DAILY_RE.match(n))}


def ensure_daily(data):
    d = datetime.strptime(data["date"], "%Y-%m-%d").date()
    existing = scan_dailies().get(d.isoformat())
    if existing:
        return existing
    folder = Path(S.CFG["daily_folder"]) / f"{d.month:02d} - {MESES[d.month - 1]} {d.year}"
    r = (folder / f"{d.isoformat()}.md").as_posix()
    p = safe_path(r)
    p.parent.mkdir(parents=True, exist_ok=True)
    tpl_path = S.VAULT / S.CFG["daily_template"]
    titulo = f"{DIAS[d.weekday()]}, {d.day} de {MESES[d.month - 1].lower()} de {d.year}"
    if tpl_path.is_file():
        tpl = tpl_path.read_text(encoding="utf-8-sig")
        tpl = re.sub(r"<!-- Cada nota diaria se crea.*?-->\n*", "", tpl)
        tpl = re.sub(r"^created: .*$", f"created: {d.isoformat()}", tpl, flags=re.M)
        tpl = tpl.replace("[Día de la semana], [día] de [mes] de [año]", titulo)
        tpl = tpl.replace("{{date}}", d.isoformat()).replace("{{title}}", d.isoformat())
    else:
        tpl = "\n".join([*front("log"), f"# {titulo}", ""])
    atomic_write(p, tpl.encode("utf-8"))
    return r


def add_idea(data):
    text = re.sub(r"\s+", " ", str(data.get("text") or "")).strip()
    if not text:
        raise ValueError("Escribe la idea")
    tx = Tx()
    lines = tx.lines(safe_path(S.CFG["ideas_file"]), [*front("log"), "# Ideas", ""])
    append_item(lines, "## Ideas rápidas", f"- {datetime.now():%Y-%m-%d %H:%M} · {text}")
    tx.commit()


def close_day(data):
    """Escribe el cierre en la nota diaria, con la estructura del vault. Si ese día ya tenía uno, lo sustituye.

    Pasada la medianoche se cierra el día anterior, así que también vale la fecha de ayer."""
    now = datetime.now()
    day = date.fromisoformat(str(data.get("date") or now.date()))
    if not now.date() - timedelta(days=1) <= day <= now.date():
        raise ValueError("Solo se puede cerrar el día de hoy o el de ayer")
    at = str(data.get("time") or f"{now:%H:%M}")
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", at):
        raise ValueError("Hora no válida")
    is_new = day.isoformat() not in scan_dailies()
    tx = Tx()
    lines = tx.lines(safe_path(ensure_daily({"date": day.isoformat()})))
    if is_new:                          # recién creada: fuera los huecos de ejemplo de la plantilla
        cut = next((i for i, l in enumerate(lines) if l.startswith("## Sesión 1")), len(lines))
        while cut and (lines[cut - 1].startswith("<!--") or not lines[cut - 1].strip()):
            cut -= 1
        lines[cut:] = [""]
        lines[:] = [l for l in lines if "[Sesión/tema]" not in l and not l.startswith("<!-- Una línea por sesión")]
    items = lambda k: [re.sub(r"\s+", " ", str(x)).strip() for x in data.get(k, []) if str(x).strip()]
    done, left, text = items("done"), items("left"), re.sub(r"\s+", " ", str(data.get("text") or "")).lstrip(" #").strip()
    # quitar el cierre anterior de ese día
    old = next((i for i, l in enumerate(lines) if CLOSE_RE.match(l)), None)
    if old is not None:
        end = next((j for j in range(old + 1, len(lines)) if lines[j].startswith("## ")), len(lines))
        del lines[old:end]
    lines[:] = [l for l in lines if not l.startswith("- **Cierre del día** — ")]
    num = max([int(m[1]) for l in lines if (m := re.match(r"## Sesión (\d+)", l))], default=0) + 1
    result = f"{len(done)} hecha{'s' if len(done) != 1 else ''} y {len(left)} sin hacer."
    start, end = section_bounds(lines, "## Index")
    if start is None:
        title = next((i for i, l in enumerate(lines) if l.startswith("# ")), len(lines) - 1)
        lines[title + 1:title + 1] = ["", "## Index"]
        if title + 3 < len(lines) and lines[title + 3].strip():
            lines.insert(title + 3, "")
    append_item(lines, "## Index", f"- **Cierre del día** — {result}")
    while lines and not lines[-1].strip():
        lines.pop()
    lines += ["", f"## Sesión {num} — {at}: Cierre del día", ""]
    if text:
        lines += [text, ""]
    lines += ["### Lo que se hizo", *(f"- {x}" for x in done or [NOTHING]), ""]
    if left:
        lines += ["### Lo que queda en marcha", *(f"- {x}" for x in left), ""]
    tx.commit()


def closing(text):
    """El cierre de una nota diaria: {time, text, done, left}, o None si ese día no se cerró."""
    lines = text.split("\n")
    start = next((i for i, l in enumerate(lines) if CLOSE_RE.match(l)), None)
    if start is None:
        return None
    out = {"time": CLOSE_RE.match(lines[start])[1] or "", "text": "", "done": [], "left": []}
    part, words = "text", []
    for l in lines[start + 1:]:
        if l.startswith("## "):
            break
        if l.startswith("### "):
            part = {"### Lo que se hizo": "done", "### Lo que queda en marcha": "left"}.get(l.strip())
        elif part == "text" and l.strip():
            words.append(l.strip())
        elif part in ("done", "left") and l.startswith("- ") and l[2:].strip() != NOTHING:
            out[part].append(l[2:].strip())
    out["text"] = " ".join(words)
    return out


def read_rewinds():
    """Resúmenes escritos de cada semana o mes: {"2026-12-21": texto, "2026-12": texto}. La Agenda solo los lee."""
    out, key = {}, None
    for l in read_lines(S.CFG["rewind_file"]):
        if l.startswith("## "):
            m = REWIND_RE.match(l)
            key = m and (m[1] or m[2])
            if key:
                out[key] = []
        elif key:
            out[key].append(l)
    return {k: "\n".join(v).strip() for k, v in out.items() if "".join(v).strip()}
