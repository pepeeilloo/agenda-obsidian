"""Hábitos: una nota con la lista y una línea por día."""
import re

from . import state as S
from .files import Tx, front, read_lines, safe_path, section_bounds

LIST, DIARY = "## Mis hábitos", "## Registro"
DAY_RE = re.compile(r"^- (\d{4}-\d{2}-\d{2}) · (.+)$")


def blank():
    return [*front("log"), "# Hábitos", "", "Lo que quieres hacer casi cada día. Se marcan en la Agenda, en la vista Hoy.",
            "", LIST, "", DIARY, ""]


def read_habits():
    lines = read_lines(S.CFG["habits_file"])
    a, b = section_bounds(lines, LIST)
    names = [l[2:].strip() for l in lines[a + 1:b] if l.startswith("- ") and l[2:].strip()] if a is not None else []
    days = {m[1]: m[2].split(", ") for l in lines if (m := DAY_RE.match(l))}
    return {"list": names, "days": days}


def clean(name):
    return re.sub(r"\s+", " ", str(name).replace(",", " ")).strip()[:40]


def set_habits(data):
    names = list(dict.fromkeys(filter(None, map(clean, data.get("list", [])))))[:8]
    tx = Tx()
    lines = tx.lines(safe_path(S.CFG["habits_file"]), blank())
    a, b = section_bounds(lines, LIST)
    if a is None:
        lines += ["", LIST, ""]
        a, b = section_bounds(lines, LIST)
    rest = [l for l in lines[a + 1:b] if not l.startswith("- ")]
    lines[a + 1:b] = [f"- {n}" for n in names] + (rest or [""])
    tx.commit()


def toggle_habit(data):
    name, day = clean(data["name"]), data["date"]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
        raise ValueError("Día no válido")
    if name not in read_habits()["list"]:
        raise LookupError("Ese hábito ya no está en la lista")
    tx = Tx()
    lines = tx.lines(safe_path(S.CFG["habits_file"]), blank())
    at = next((i for i, l in enumerate(lines) if (m := DAY_RE.match(l)) and m[1] == day), None)
    if at is not None:
        did = DAY_RE.match(lines[at])[2].split(", ")
        did = [x for x in did if x != name] if name in did else did + [name]
        if did:
            lines[at] = f"- {day} · {', '.join(did)}"
        else:
            del lines[at]
        return tx.commit()
    a, b = section_bounds(lines, DIARY)
    if a is None:
        lines += ["", DIARY, ""]
        a, b = section_bounds(lines, DIARY)
    # en orden de fecha
    pos = max((i for i in range(a + 1, b) if (m := DAY_RE.match(lines[i])) and m[1] < day), default=a)
    lines.insert(pos + 1, f"- {day} · {name}")
    tx.commit()
