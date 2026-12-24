"""Recorre el vault: tareas, asignaturas, buscador y material."""
import re
from datetime import date
from pathlib import Path

from . import state as S
from .state import ROOT, fold, subjects
from .files import UNDO, blocked, list_files, rel
from .habits import read_habits
from .study import note_subject, read_grades, read_log, read_transcript, review_summary
from .notes import CACHE, note, subject_of
from .setup import in_obsidian
from .journal import DAILY_RE, closing, read_rewinds


def revision(files):
    """Cambia en cuanto se toca, crea o borra una nota."""
    return format(hash(tuple(sorted((p, m, z) for p, n, m, z in files if n.endswith(".md")))) & 0xFFFFFFFFFFFF, "x")


def scan_vault():
    tasks, dailies, closings, tests, decks = [], {}, {}, [], []
    inbox, template = S.CFG["inbox_file"], S.CFG["daily_template"]
    files = list_files()
    seen = set()
    for path, name, mtime, size in files:
        if not name.endswith(".md"):
            continue
        r = rel(Path(path))
        if r == template:
            continue
        seen.add(path)
        dm = DAILY_RE.match(name)
        if dm:
            dailies[dm.group(1)] = r
        n = note(path, (mtime, size))
        if not n:
            continue
        if dm:
            if "closing" not in n:
                n["closing"] = closing(n["text"])
            if n["closing"]:
                closings[dm.group(1)] = n["closing"]
        is_inbox = r == inbox
        for t in n["tasks"]:
            # Sin fecha: solo las de la lista de prioridades (si no, sale ruido de apuntes)
            if t["due"] or is_inbox:
                tasks.append({**t, "file": r, "inbox": is_inbox, "subject": subject_of(t["text"])})
        if n["questions"]:
            tests.append({"file": r, "name": name[:-3], "n": n["questions"], "subject": note_subject(path, name)})
        if n["cards"]:
            decks.append({"file": r, "name": name[:-3], "n": n["cards"], "subject": note_subject(path, name)})
    for gone in set(CACHE) - seen:
        del CACHE[gone]
    tests.sort(key=lambda x: x["name"])
    cfg = S.CFG
    return {"tasks": tasks, "dailies": dailies, "vaultName": S.VAULT.name, "obsidian": in_obsidian(), "blocked": blocked(),
            "today": date.today().isoformat(), "canUndo": bool(UNDO), "rev": revision(files),
            "tests": tests, "decks": decks, "log": read_log(), "grades": read_grades(), "transcript": read_transcript(), "habits": read_habits(),
            "closings": closings, "rewinds": read_rewinds(),
            "review": review_summary(tests, decks), "ui": ui_version(),
            "settings": {k: cfg[k] for k in ("plan_rules", "focus", "accent", "tone", "city", "birthday", "vault", "grades_file", "habits_file",
                                             "registro_file", "ideas_file")},
            "subjects": [{k: x[k] for k in ("id", "name", "short", "color")} for x in subjects()]}


def ui_version():
    """Cambia cuando se actualiza la interfaz, para que la ventana se recargue sola."""
    return str(max(p.stat().st_mtime_ns for p in (ROOT / "web").rglob("*") if p.is_file()))


# ---------- buscador ----------

def search(q):
    words = fold(q).split()
    if not words:
        return []
    found = []
    for path, name, mtime, size in list_files():
        ext = name.rsplit(".", 1)[-1].lower()
        if ext not in ("md", "pdf"):
            continue
        r = rel(Path(path))
        title = fold(name)
        n = note(path, (mtime, size)) if ext == "md" else None
        body = n["plain"] if n else ""
        if not all(w in title or w in body for w in words):
            continue
        hits = sum(w in title for w in words)
        score = hits * 10 + (5 if title.startswith(words[0]) else 0) + (2 if n else 0)
        if "archive" in r.lower():
            score -= 12
        snippet = ""
        if n and hits < len(words):
            i = min((body.find(w) for w in words if w in body), default=0)
            a = max(0, n["text"].rfind("\n", 0, i) + 1, i - 50)
            snippet = n["text"][a:a + 140].split("\n")[0].strip()
        found.append((-score, -mtime, {"file": r, "name": name[:-3] if n else name, "kind": ext, "snippet": snippet}))
    found.sort(key=lambda x: x[:2])
    return [x[2] for x in found[:14]]


def subject_files(sid):
    """Notas y PDF de una asignatura, para abrirlos desde la Agenda."""
    sj = next((x for x in subjects() if x["id"] == sid), None)
    if not sj:
        raise LookupError("No conozco esa asignatura")
    idx = [Path(p) for p, n, _, _ in list_files() if n == sj["index"] + ".md"]
    idx.sort(key=lambda p: "archive" in str(p).lower())
    if not idx:
        return {"index": None, "files": []}
    folder = idx[0].parent
    out = []
    for p, n, _, _ in list_files(folder):
        if n.lower().endswith((".md", ".pdf")) and Path(p) != idx[0]:
            sub_ = Path(p).parent.relative_to(folder).as_posix()
            out.append({"file": rel(Path(p)), "name": n[:-3] if n.endswith(".md") else n,
                        "kind": n.rsplit(".", 1)[-1].lower(), "folder": "" if sub_ == "." else sub_})
    natural = lambda t: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", fold(t))]
    out.sort(key=lambda x: (natural(x["folder"]), natural(x["name"])))
    return {"index": rel(idx[0]), "files": out}
