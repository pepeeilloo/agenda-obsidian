"""Tareas en Markdown, compatibles con el plugin Tasks de Obsidian:

    - [ ] Entregar práctica 3 #entrega 🔁 every week 🛫 2026-11-18 📅 2026-11-20 ⏰ 23:59
"""
import re
from datetime import date, datetime, timedelta

from . import state as S
from .files import Tx, front, safe_path, section_bounds

KINDS = ["examen", "entrega", "clase", "personal", "estudio"]
TASK_RE = re.compile(r"^(\s*)[-*] \[([ xX])\] (.*)$")
DUE_RE = re.compile(r"\s*📅\s*(\d{4}-\d{2}-\d{2})")
START_RE = re.compile(r"\s*🛫\s*(\d{4}-\d{2}-\d{2})")   # inicio de un evento de varios días
TIME_RE = re.compile(r"\s*⏰\s*(\d{1,2}:\d{2})")
REPEAT_RE = re.compile(r"\s*🔁\s*([^🛫📅⏰✅#]+)")      # se repite: «every week», como en el plugin Tasks
RULE_RE = re.compile(r"every (?:(\d{1,2}) )?(day|weekday|week|month|year)s?")
DONE_RE = re.compile(r"\s*✅\s*(\d{4}-\d{2}-\d{2})")
TAG_RE = re.compile(r"(?<![\w/])#([\w\-/áéíóúñÁÉÍÓÚÑ]+)")
KIND_RE = re.compile(r"\s*(?<![\w/])#(" + "|".join(KINDS) + r")\b", re.I)


def parse_task(line):
    m = TASK_RE.match(line)
    if not m:
        return None
    body = m.group(3)
    due, tm, dn = DUE_RE.search(body), TIME_RE.search(body), DONE_RE.search(body)
    start = START_RE.search(body)
    rep = REPEAT_RE.search(body)
    kind = KIND_RE.search(body)
    text = body
    for r in (REPEAT_RE, DUE_RE, START_RE, TIME_RE, DONE_RE, KIND_RE):
        text = r.sub("", text)
    return {
        "indent": m.group(1),
        "done": m.group(2).lower() == "x",
        "start": start.group(1) if start else None,
        "due": due.group(1) if due else None,
        "time": tm.group(1) if tm else None,
        "doneDate": dn.group(1) if dn else None,
        "repeat": rep.group(1).strip() if rep else None,
        "kind": kind.group(1).lower() if kind else None,
        "tags": TAG_RE.findall(body),
        "text": text.strip(),
    }


def build_line(t):
    s = f"{t.get('indent', '')}- [{'x' if t['done'] else ' '}] {t['text'].strip()}"
    if t.get("kind"):
        s += f" #{t['kind']}"
    if t.get("repeat"):
        s += f" 🔁 {t['repeat']}"
    if t.get("start") and t.get("due"):
        s += f" 🛫 {t['start']}"
    if t.get("due"):
        s += f" 📅 {t['due']}"
    if t.get("time"):
        s += f" ⏰ {t['time']}"
    if t["done"]:
        s += f" ✅ {t.get('doneDate') or date.today().isoformat()}"
    return s


def check_fields(data):
    for k in ("due", "start"):
        if data.get(k):
            if datetime.strptime(data[k], "%Y-%m-%d").year < 2000:
                raise ValueError("Revisa el año de la fecha")
    if data.get("start") and not data.get("due"):
        raise ValueError("Un evento de varios días necesita fecha de fin")
    if data.get("start") and data["start"] > data["due"]:
        raise ValueError("La fecha de fin es anterior a la de inicio")
    if data.get("time") and not re.fullmatch(r"([01]?\d|2[0-3]):[0-5]\d", data["time"]):
        raise ValueError("Hora no válida")
    if data.get("kind") and data["kind"] not in KINDS:
        raise ValueError("Tipo no válido")
    if data.get("repeat") and not data.get("due"):
        raise ValueError("Para que se repita hace falta una fecha")


def next_date(due, rule):
    """Siguiente fecha de una tarea que se repite; None si la regla no es de las sencillas."""
    m = RULE_RE.fullmatch((rule or "").strip().lower())
    if not m:
        return None
    n, unit = int(m[1] or 1), m[2]
    first = d = datetime.strptime(due, "%Y-%m-%d").date()
    k = 0
    while d <= first or d < date.today():
        k += 1
        if unit in ("month", "year"):
            y, mo = divmod(first.month - 1 + n * k * (12 if unit == "year" else 1), 12)
            y, mo = first.year + y, mo + 1
            last = (date(y + mo // 12, mo % 12 + 1, 1) - timedelta(days=1)).day
            d = date(y, mo, min(first.day, last))
        elif unit == "weekday":
            d += timedelta(days=1)
            while d.weekday() > 4:
                d += timedelta(days=1)
        else:
            d = first + timedelta(days=n * k * (7 if unit == "week" else 1))
    return d


def width(line):
    pad = line[:len(line) - len(line.lstrip(" \t"))]
    return sum(4 if c == "\t" else 1 for c in pad)


def block_end(lines, i):
    """Primera línea después de la tarea i y de todo lo que cuelga de ella con más sangría."""
    j = i + 1
    while j < len(lines) and lines[j].strip() and width(lines[j]) > width(lines[i]):
        j += 1
    return j


def children(lines, i):
    """(pasos, notas, bloque, sencillo): sencillo = un solo nivel, así que se puede editar desde la Agenda."""
    kids = lines[i + 1:block_end(lines, i)]
    subs, notes = [], []
    for l in kids:
        m = TASK_RE.match(l)
        if m:
            subs.append({"text": m[3], "done": m[2].lower() == "x"})
        else:
            notes.append(re.sub(r"^[-*] ", "", l.strip()))
    simple = len({width(l) for l in kids}) <= 1 and not any(DUE_RE.search(l) for l in kids)
    return subs, notes, "\n".join(kids), simple


def detail_lines(pad, data):
    """Pasos y notas de una tarea, como líneas con sangría."""
    def clean(t):
        return re.sub(r"\s+", " ", str(t)).strip()
    new = [f"{pad}- [{'x' if x.get('done') else ' '}] {clean(x['text'])}" for x in data.get("subs") or [] if clean(x.get("text", ""))]
    new += [f"{pad}- {clean(n)}" for n in data.get("notes") or [] if clean(n)]
    if any(DUE_RE.search(l) for l in new):
        raise ValueError("Un paso no puede llevar fecha")
    return new


def apply_details(lines, i, data):
    """Cambia los pasos y las notas de la tarea i, si nadie los tocó en Obsidian mientras tanto."""
    _, _, block, simple = children(lines, i)
    if block != (data.get("block") or ""):
        raise LookupError("Los pasos cambiaron en Obsidian. Vuelve a abrir la tarea.")
    if not simple:
        raise ValueError("Esta tarea tiene varios niveles. Edítala en Obsidian.")
    pad = re.match(r"[ \t]*", lines[i])[0] + "\t"
    lines[i + 1:block_end(lines, i)] = detail_lines(pad, data)


def find_line(lines, line_no, raw):
    """Localiza la línea aunque el fichero haya cambiado desde la última lectura."""
    if 0 <= line_no < len(lines) and lines[line_no] == raw:
        return line_no
    hits = [i for i, l in enumerate(lines) if l == raw]
    if len(hits) == 1:
        return hits[0]
    raise LookupError("La tarea cambió en Obsidian. Vuelve a intentarlo.")


def insert_in_section(lines, heading, new_line, kids=()):
    start, end = section_bounds(lines, heading)
    if start is None:
        if lines and lines[-1].strip():
            lines.append("")
        lines += [heading, new_line, *kids]
        return
    last = start
    for j in range(start + 1, end):
        if TASK_RE.match(lines[j]):
            last = max(last, block_end(lines, j) - 1)
    lines[last + 1:last + 1] = [new_line, *kids]


def insert_by_date(lines, t, kids=()):
    """Mete una sesión en el plan en su sitio, por día y hora. False si el plan no tiene sesiones."""
    key = lambda x: (x["due"], (x["time"] or "99:99").zfill(5))
    before = after = None
    for i, l in enumerate(lines):
        x = parse_task(l)
        if x and x["due"] and x["kind"] == "estudio":
            if key(x) <= key(t):
                before = block_end(lines, i)
            elif after is None:
                after = i
    at = before if before is not None else after
    if at is None:
        return False
    lines[at:at] = [build_line(t), *kids]
    return True


def locate(tx, ref):
    p = safe_path(ref["file"])
    lines = tx.lines(p)
    i = find_line(lines, int(ref["line"]), ref["raw"])
    return p, lines, i


def blank_inbox():
    return [*front("plan"), "# Tareas", "", S.CFG["inbox_open_heading"], "", S.CFG["inbox_done_heading"], ""]


def put(tx, data):
    """Escribe una tarea nueva donde toca: las sesiones de estudio en el plan y lo demás en la lista de tareas."""
    text = re.sub(r"\s+", " ", str(data.get("text") or "")).strip()
    if not text:
        raise ValueError("Escribe qué tienes que hacer")
    check_fields(data)
    kids = detail_lines("\t", data)
    t = {"text": text, "done": False, "kind": data.get("kind"), "start": data.get("start"),
         "due": data.get("due"), "time": data.get("time"), "repeat": data.get("repeat")}
    plan = safe_path(S.CFG["plan_file"])
    if t["kind"] == "estudio" and t["due"] and not t["start"] and not t["repeat"] and plan.exists():
        if insert_by_date(tx.lines(plan), t, kids):
            return
    lines = tx.lines(safe_path(S.CFG["inbox_file"]), blank_inbox())
    insert_in_section(lines, S.CFG["inbox_open_heading"], build_line(t), kids)


def add_task(data):
    tx = Tx()
    put(tx, data)
    tx.commit()


def add_many(data):
    """Varias tareas de golpe (por ejemplo, de un calendario .ics); se deshacen juntas."""
    if not data.get("items"):
        raise ValueError("No has elegido nada")
    tx = Tx()
    for t in data["items"][:500]:
        put(tx, t)
    tx.commit()


def update_task(data):
    check_fields(data)
    tx = Tx()
    _, lines, i = locate(tx, data)
    t = parse_task(lines[i])
    for k in ("text", "kind", "start", "due", "time", "repeat"):
        if k in data:
            t[k] = (data[k] or "").strip() or None if k != "text" else data[k].strip()
    if not t["text"]:
        raise ValueError("La tarea no puede quedar vacía")
    check_fields(t)
    lines[i] = build_line(t)
    if "subs" in data or "notes" in data:
        apply_details(lines, i, data)
    tx.commit()


def toggle_task(data):
    tx = Tx()
    toggle(tx, data)
    tx.commit()


def toggle(tx, data):
    _, lines, i = locate(tx, data)
    t = parse_task(lines[i])
    t["done"] = not t["done"]
    t["doneDate"] = date.today().isoformat() if t["done"] else None
    end = block_end(lines, i)
    kids = lines[i + 1:end]
    again = None                       # si se repite, deja puesta la siguiente
    nxt = next_date(t["due"], t["repeat"]) if t["done"] and t["repeat"] and t["due"] else None
    if nxt:
        again = {**t, "done": False, "doneDate": None, "due": nxt.isoformat()}
        if t["start"]:
            length = datetime.strptime(t["due"], "%Y-%m-%d") - datetime.strptime(t["start"], "%Y-%m-%d")
            again["start"] = (nxt - length).isoformat()
    fresh = [re.sub(r"^(\s*[-*] )\[[xX]\]", r"\1[ ]", k) for k in kids]
    if data["file"] == S.CFG["inbox_file"]:
        # En la lista de prioridades, mover entre "abiertas" y "completadas"
        del lines[i:end]
        t["indent"] = ""
        heading = S.CFG["inbox_done_heading"] if t["done"] else S.CFG["inbox_open_heading"]
        insert_in_section(lines, heading, build_line(t), kids)
        if again:
            insert_in_section(lines, S.CFG["inbox_open_heading"], build_line({**again, "indent": ""}), fresh)
    else:
        lines[i] = build_line(t)
        if again:
            lines[i:i] = [build_line(again), *fresh]


def delete_task(data):
    delete_many({"items": [data]})


def from_bottom(items):
    """De abajo arriba en cada nota, para que al quitar una línea no se muevan las que faltan."""
    return sorted(items, key=lambda x: (x["file"], int(x["line"])), reverse=True)


def delete_many(data):
    tx = Tx()
    for item in from_bottom(data["items"]):
        _, lines, i = locate(tx, item)
        del lines[i:block_end(lines, i)]
    tx.commit()


def done_many(data):
    tx = Tx()
    for item in from_bottom(data["items"]):
        toggle(tx, item)
    tx.commit()


def duplicate_task(data):
    tx = Tx()
    _, lines, i = locate(tx, data)
    t = parse_task(lines[i])
    end = block_end(lines, i)
    t.update({"done": False, "doneDate": None})
    kids = [re.sub(r"^(\s*[-*] )\[[xX]\]", r"\1[ ]", k) for k in lines[i + 1:end]]
    lines[end:end] = [build_line(t), *kids]
    tx.commit()


def reschedule(data):
    """Cambia día y hora de varias tareas de una vez; se deshace todo junto."""
    if not data.get("items"):
        raise ValueError("No hay nada que mover")
    tx = Tx()
    for item in data["items"]:
        check_fields({"due": item["due"], "time": item.get("time")})
        _, lines, i = locate(tx, item)
        t = parse_task(lines[i])
        t.update({"due": item["due"], "time": item.get("time") or t["time"]})
        lines[i] = build_line(t)
    tx.commit()


def move_many(data):
    """Cambia la fecha de varias tareas a la vez (p. ej. «pasar atrasadas a hoy»)."""
    check_fields({"due": data.get("due")})
    tx = Tx()
    for ref in data["items"]:
        _, lines, i = locate(tx, ref)
        t = parse_task(lines[i])
        t["due"] = data.get("due") or None
        lines[i] = build_line(t)
    tx.commit()
