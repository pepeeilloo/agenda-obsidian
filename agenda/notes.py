"""Contenido ya analizado de cada nota y a qué asignatura pertenece."""
import re
import zlib
from pathlib import Path

from .state import fold, nfc, subjects
from .files import decode
from .tasks import block_end, children, parse_task

CACHE = {}    # ruta -> {sig, tasks, text, plain}: solo se vuelven a leer las notas que cambian


def note(path, sig):
    """Contenido ya analizado de una nota; None si no se puede leer."""
    hit = CACHE.get(path)
    if hit and hit["sig"] == sig:
        return hit
    try:
        lines, _, _ = decode(Path(path).read_bytes())
    except (OSError, UnicodeDecodeError):
        return None
    tasks, inside = [], 0
    for i, line in enumerate(lines):
        t = parse_task(line)
        if t and (i >= inside or t["due"]):      # los pasos sin fecha van con su tarea
            subs, notes, block, simple = children(lines, i)
            t.update({"line": i, "raw": line})
            if block:
                t.update({"subs": subs, "notes": notes, "block": block, "simple": simple})
            tasks.append(t)
            inside = max(inside, block_end(lines, i))
    text = nfc("\n".join(lines))
    hit = {"sig": sig, "tasks": tasks, "text": text, "plain": fold(text),
           "questions": len(TESTQ_RE.findall(text)) if "[!success]" in text else 0,
           "cards": len(flashcards(text)) if " :: " in text else 0}
    CACHE[path] = hit
    return hit


def flashcards(text):
    """Tarjetas «pregunta :: respuesta», fuera de bloques de código. Devuelve (clave, pregunta, respuesta)."""
    out, code = [], False
    for l in text.split("\n"):
        if l.lstrip().startswith(("```", "~~~")):
            code = not code
        elif not code and " :: " in l and not l.lstrip().startswith(("|", ">", "#", "import ", "using ")):
            q, a = l.split(" :: ", 1)
            q, a = re.sub(r"^[-*] (\[.\] )?", "", q.strip()).strip(), a.strip()
            if q and a and "`" not in q + a:
                out.append((zlib.crc32(fold(q).encode()), q, a))
    return out


def subject_of(text):
    """Asignatura de una tarea o nota: primero lo que hay antes de « · », luego cualquier mención."""
    f = fold(text)
    head = f.split(" · ")[0] if " · " in f else ""
    for part in (head, f):
        for sj in subjects():
            if part and sj["match"].search(part):
                return sj["id"]
    return None
TESTQ_RE = re.compile(r"^\*\*(\d+)\. (.+?)\*\*\s*$", re.M)
