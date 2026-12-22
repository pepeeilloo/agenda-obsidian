"""Tests, tarjetas, repaso espaciado, notas del curso y registro de estudio."""
import json
import os
import re
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path

from . import state as S
from .state import HOME, fold, nfc, subjects
from .files import Tx, append_item, atomic_write, decode, encode, front, list_files, read_lines, rel, safe_path
from .notes import TESTQ_RE, flashcards, note, subject_of

OPTION_RE = re.compile(r"^- ([a-e])\) (.+?)\s*$", re.M)
ANSWER_RE = re.compile(r"^> \*\*([a-e])\)\*\*[^\n]*\n((?:>[^\n]*\n?)*)", re.M)
KEY_RE = re.compile(r"^> \*\*(\d+)\. ([a-e])\)\*\* (.*)$", re.M)     # simulacros: soluciones juntas al final


def read_test(file):
    p = safe_path(file)
    if not p.exists():
        raise LookupError("No encuentro ese test")
    questions, exam = parse_questions(nfc("\n".join(decode(p.read_bytes())[0])))
    return {"name": nfc(p.stem), "file": file, "exam": exam, "questions": questions}


def parse_questions(text):
    """Preguntas de una nota de test, y si es un simulacro (soluciones juntas al final)."""
    marks = list(TESTQ_RE.finditer(text))
    keys = {int(m[1]): (m[2], m[3].split(" — ", 1)[-1].strip() if " — " in m[3] else "") for m in KEY_RE.finditer(text)}
    out = []
    for i, m in enumerate(marks):
        chunk = text[m.end(): marks[i + 1].start() if i + 1 < len(marks) else len(text)]
        ans = ANSWER_RE.search(chunk)
        head = chunk.split("> [!success]")[0]
        opts = OPTION_RE.findall(head)
        num = int(m.group(1))
        if len(opts) < 2 or not (ans or num in keys):
            continue
        extra = OPTION_RE.sub("", head).strip()
        if ans:
            good, why = ans.group(1), " ".join(l.lstrip("> ").strip() for l in ans.group(2).splitlines()).strip()
        else:
            good, why = keys[num]
        out.append({"n": num, "q": m.group(2), "extra": extra,
                    "options": [{"k": k, "t": t} for k, t in opts], "ok": good, "why": why})
    return out, bool(keys)


def new_test(data):
    """Guarda como nota un test pegado."""
    sj = next((x for x in subjects() if x["id"] == data.get("subject")), None)
    topic = re.sub(r'[\\/:*?"<>|#^\[\]]+', " ", str(data.get("name") or "")).strip()[:80]
    if not sj or not topic:
        raise ValueError("Elige la asignatura y ponle un nombre")
    text = str(data.get("text") or "").replace("\r\n", "\n").strip()
    text = re.sub(r"\A```\w*\n|\n```\Z", "", text)
    text = re.sub(r"\A---\n.*?\n---\n", "", text, flags=re.S)
    text = re.sub(r"\A\s*# .*\n", "", text).strip()
    questions, _ = parse_questions(text + "\n")
    if not questions:
        raise ValueError("No encuentro preguntas con el formato de las instrucciones")
    # con los demás tests de la asignatura; si no hay, junto a su nota índice
    found = list_files()
    homes = Counter()
    for path, name, mtime, size in found:
        if name.endswith(".md") and subject_of(name[:-3]) == sj["id"] and (n := note(path, (mtime, size))) and n["questions"]:
            homes[Path(path).parent] += 1
    index = next((Path(p) for p, n, _, _ in found if n == sj["index"] + ".md" and "archive" not in p.lower()), None)
    folder = homes.most_common(1)[0][0] if homes else (index.parent if index else S.VAULT) / f"Test de {sj['name']}"
    p = safe_path(rel(folder / f"Test {sj['name']} - {topic}.md"))
    if p.exists():
        raise ValueError("Ya hay un test con ese nombre")
    link = [f"Asignatura: [[{sj['index']}]]", ""] if index else []
    tx = Tx()
    tx.lines(p, [*front("reference"), f"# {p.stem}", "", *link]).extend([*text.split("\n"), ""])
    tx.commit()
    return {"file": rel(p), "name": p.stem, "n": len(questions)}

LOG_HEAD = {"test": "## Tests", "focus": "## Bloques de estudio"}
LOG_TEST_RE = re.compile(r"^- (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) · \[\[(.+?)\]\] · (\d+)/(\d+)(?: · fallé: ([\d, ]+))?")
LOG_MIX_RE = re.compile(r"^- (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) · Repaso de (.+) · (\d+)/(\d+)$")
LOG_FOCUS_RE = re.compile(r"^- (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) · (\d+) min · (.+)$")


def read_log():
    lines = read_lines(S.CFG["registro_file"])
    out = {"tests": [], "focus": [], "mix": [], "file": S.CFG["registro_file"] if lines else None}
    for l in lines:
        m = LOG_TEST_RE.match(l)
        if m:
            out["tests"].append({"date": m[1], "time": m[2], "name": m[3], "ok": int(m[4]), "n": int(m[5]),
                                 "failed": [int(x) for x in re.findall(r"\d+", m[6] or "")]})
            continue
        m = LOG_MIX_RE.match(l)
        if m:
            out["mix"].append({"date": m[1], "time": m[2], "ok": int(m[4]), "n": int(m[5]), "subject": subject_of(m[3])})
            continue
        m = LOG_FOCUS_RE.match(l)
        if m:
            out["focus"].append({"date": m[1], "time": m[2], "min": int(m[3]), "text": m[4], "subject": subject_of(m[4])})
    return out


def write_log(data):
    now = datetime.now()
    stamp = f"- {now:%Y-%m-%d %H:%M} · "
    if data.get("type") == "test":
        name = nfc(Path(data["file"]).stem)
        ok, n = int(data["ok"]), int(data["n"])
        failed = sorted({int(x) for x in data.get("failed", [])})
        if not 0 <= ok <= n or not n:
            raise ValueError("Resultado no válido")
        line = f"{stamp}[[{name}]] · {ok}/{n}" + (f" · fallé: {', '.join(map(str, failed))}" if failed else "")
    elif data.get("type") == "mix":
        ok, n = int(data["ok"]), int(data["n"])
        sj = next((x["name"] for x in subjects() if x["id"] == data.get("subject")), None)
        if not 0 <= ok <= n or not n or not sj:
            raise ValueError("Resultado no válido")
        line = f"{stamp}Repaso de {sj} · {ok}/{n}"
    elif data.get("type") == "focus":
        mins = int(data["min"])
        text = re.sub(r"\s+", " ", str(data.get("text") or "Estudio")).strip()
        if not 1 <= mins <= 600:
            raise ValueError("Duración no válida")
        line = f"{stamp}{mins} min · {text}"
    else:
        raise ValueError("Registro no válido")
    p = safe_path(S.CFG["registro_file"])
    if p.exists():
        lines, nl, bom = decode(p.read_bytes())
    else:
        nl, bom = "\n", False
        lines = [*front("log"), "# Registro de la Agenda", "",
                 "Lo escribe la Agenda sola: los bloques que estudias con el temporizador y las notas de los test. "
                 "Sirve para ver qué temas flojean.", "", LOG_HEAD["test"], "", LOG_HEAD["focus"], ""]
    append_item(lines, LOG_HEAD["focus" if data["type"] == "focus" else "test"], line)
    atomic_write(p, encode(lines, nl, bom))


# ---------- notas del curso ----------

ROW_RE = re.compile(r"^\|(.*)\|\s*$")
MIN_RE = re.compile(r"M[íi]nimo en el final:\D*(\d+(?:[.,]\d+)?)")


def number(t):
    t = t.replace("~", "").replace("%", "").strip().replace(",", ".")
    try:
        return float(t)
    except ValueError:
        return None


def grade_rows(lines):
    """(línea, asignatura, celdas) de cada fila de las tablas de la nota de notas."""
    sj = None
    for i, l in enumerate(lines):
        if l.startswith("## "):
            sj = subject_of(l[3:])
        m = ROW_RE.match(l)
        if m and sj:
            c = [x.strip() for x in m[1].split("|")]
            if len(c) >= 4 and number(c[1]) is not None:
                yield i, sj, c


def read_grades():
    lines = read_lines(S.CFG["grades_file"])
    out, sj = {}, None
    for l in lines:
        if l.startswith("## "):
            sj = subject_of(l[3:])
            if sj:
                out[sj] = {"subject": sj, "min": 0, "rows": []}
        m = MIN_RE.search(l)
        if m and sj:
            out[sj]["min"] = number(m[1])
    for _, sj, c in grade_rows(lines):
        out[sj]["rows"].append({"part": c[0], "weight": number(c[1]), "value": number(c[2]),
                                "est": c[2].startswith("~"), "final": fold(c[3]).startswith("si")})
    return [g for g in out.values() if g["rows"]]


def spell(v):
    return f"{float(v):.3f}".rstrip("0").rstrip(".").replace(".", ",")


def set_grade(data):
    """Pone la nota de una parte."""
    v = data.get("value")
    if v is not None and not 0 <= float(v) <= 10:
        raise ValueError("La nota va de 0 a 10")
    tx = Tx()
    lines = tx.lines(safe_path(S.CFG["grades_file"]))
    for i, sj, c in grade_rows(lines):
        if sj == data["subject"] and c[0] == data["part"]:
            c[2] = "" if v is None else ("~" if data.get("est") else "") + spell(v)
            lines[i] = "| " + " | ".join(c) + " |"
            return tx.commit()
    raise LookupError("No encuentro esa parte en tus notas del curso")


def save_grades(data):
    """Escribe entera la tabla de una asignatura: partes, pesos, notas y mínimo del final."""
    sj = next((x for x in subjects() if x["id"] == data.get("subject")), None)
    if not sj:
        raise ValueError("Elige una asignatura")
    rows, total = [], 0
    for r in data.get("rows", []):
        part = re.sub(r"[|\s]+", " ", str(r.get("part") or "")).strip()
        w, v = float(r.get("weight") or 0), r.get("value")
        if not part:
            continue
        if not 0 < w <= 100 or (v is not None and not 0 <= float(v) <= 10):
            raise ValueError("El peso va de 0 a 100 y la nota de 0 a 10")
        total += w
        rows.append(f"| {part} | {spell(w)} | {'' if v is None else ('~' if r.get('est') else '') + spell(v)} | {'sí' if r.get('final') else 'no'} |")
    if rows and abs(total - 100) > 0.5:
        raise ValueError(f"Los pesos suman {spell(total)} y tienen que sumar 100")
    low = float(data.get("min") or 0)
    if not 0 <= low <= 10:
        raise ValueError("El mínimo va de 0 a 10")
    tx = Tx()
    lines = tx.lines(safe_path(S.CFG["grades_file"]), [
        *front("reference"), "# Notas del curso", "",
        "Lo que vale cada parte y lo que llevas. La Agenda lo lee para decirte qué necesitas en cada final.", "",
        "Peso en % de la asignatura y nota sobre 10. Vacía si está pendiente, y con `~` delante si es una suposición (`~7`).", ""])
    a = next((i for i, l in enumerate(lines) if l.startswith("## ") and subject_of(l[3:]) == sj["id"]), None)
    if a is None:
        while lines and not lines[-1].strip():
            lines.pop()
        lines += ["", f"## {sj['name']}", ""]
        a = len(lines) - 2
    b = next((j for j in range(a + 1, len(lines)) if lines[j].startswith("#")), len(lines))
    keep = [l for l in lines[a + 1:b] if l.strip() and not ROW_RE.match(l) and not MIN_RE.search(l)]
    body = [f"Mínimo en el final: {spell(low)}", ""] if low else [""]
    lines[a + 1:b] = [*body, "| Parte | Peso | Nota | Final |", "|---|---|---|---|", *rows, "", *(keep + [""] if keep else [])]
    tx.commit()


# ---------- expediente: las asignaturas ya cursadas, para la nota media ----------

TOTAL_RE = re.compile(r"(Cr[ée]ditos de la carrera:\D*)(\d+(?:[.,]\d+)?)")


def transcript_table(lines):
    """Líneas (principio, fin) de la tabla de asignaturas, o None."""
    for i, l in enumerate(lines):
        m = ROW_RE.match(l)
        if m and [fold(c.strip()) for c in m[1].split("|")][:4] == ["asignatura", "curso", "creditos", "nota"]:
            return i, next((j for j in range(i, len(lines)) if not ROW_RE.match(lines[j])), len(lines))
    return None


def read_transcript():
    lines, rows, total = read_lines(S.CFG["transcript_file"]), [], 240
    m = next((m for l in lines if (m := TOTAL_RE.search(l))), None)
    if m:
        total = number(m[2]) or total
    a, b = transcript_table(lines) or (0, 0)
    for l in lines[a + 1:b]:
        c = [x.strip() for x in ROW_RE.match(l)[1].split("|")]
        if len(c) >= 4 and number(c[2]):
            rows.append({"name": c[0], "year": c[1], "credits": number(c[2]), "value": number(c[3])})
    return {"total": total, "rows": rows}


def save_transcript(data):
    """Escribe la tabla del expediente. El resto de la nota se queda como está."""
    rows, total = [], float(data.get("total") or 0)
    if not 0 < total <= 1000:
        raise ValueError("Pon los créditos de la carrera")
    for r in data.get("rows", []):
        name, year = (re.sub(r"[|\s]+", " ", str(r.get(k) or "")).strip() for k in ("name", "year"))
        c, v = float(r.get("credits") or 0), r.get("value")
        if not name:
            continue
        if not 0 < c <= 100 or (v is not None and not 0 <= float(v) <= 10):
            raise ValueError(f"Revisa {name}: la nota va de 0 a 10 y los créditos, más de 0")
        rows.append(f"| {name} | {year} | {spell(c)} | {'' if v is None else spell(v)} |")
    tx = Tx()
    lines = tx.lines(safe_path(S.CFG["transcript_file"]), [
        *front("reference"), "# Expediente", "",
        "Las asignaturas que ya he cursado. La Agenda lo lee para calcular la nota media de la carrera.", "",
        "Créditos de la carrera: 240", ""])
    table = ["| Asignatura | Curso | Créditos | Nota |", "|---|---|---|---|", *rows]
    span = transcript_table(lines)
    if span:
        lines[span[0]:span[1]] = table
    else:
        while lines and not lines[-1].strip():
            lines.pop()
        lines += ["", *table, ""]
    i = next((i for i, l in enumerate(lines) if TOTAL_RE.search(l)), None)
    if i is not None:
        lines[i] = TOTAL_RE.sub(lambda m: m[1] + spell(total), lines[i])
    elif total != 240:
        at = transcript_table(lines)[0]
        lines[at:at] = [f"Créditos de la carrera: {spell(total)}", ""]
    tx.commit()


# ---------- repaso espaciado: cada pregunta vuelve justo cuando empiezas a olvidarla ----------

CARDS = HOME / "repaso.json"
STEPS = [1, 2, 4, 8, 16, 30]          # días hasta la siguiente vez, según las veces seguidas acertada


def load_cards():
    try:
        return json.loads(CARDS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_cards(data):
    """Apunta aciertos y fallos. Con `before` (día del examen), ninguna se deja para después."""
    cards, before = load_cards(), data.get("before")
    today = date.today()
    for r in data.get("results", []):
        k = f"{r['name']}|{int(r['n'])}"
        box = cards.get(k, {}).get("box", 0)
        box = 0 if not r["ok"] else box if r.get("half") else min(box + 1, len(STEPS))
        due = (today + timedelta(days=STEPS[box - 1] if box and not r.get("half") else 1)).isoformat()
        if before and before > today.isoformat():
            due = min(due, max((datetime.strptime(before, "%Y-%m-%d").date() - timedelta(days=1)).isoformat(),
                               (today + timedelta(days=1)).isoformat()))
        cards[k] = {"box": box, "due": due}
    tmp = CARDS.with_suffix(".tmp")
    tmp.write_text(json.dumps(cards, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, CARDS)


def is_mock(name):
    return "simulacro" in fold(name)


def review_summary(tests, decks):
    """Por asignatura: cuántas preguntas y tarjetas hay, cuántas has visto, cuántas dominas y cuántas tocan hoy."""
    cards, today, out = load_cards(), date.today().isoformat(), {}
    of = {t["name"]: t["subject"] for t in [*tests, *decks]}
    for t in [*tests, *decks]:
        if t["subject"] and not is_mock(t["name"]):
            out.setdefault(t["subject"], {"due": 0, "seen": 0, "known": 0, "total": 0})["total"] += t["n"]
    for k, c in cards.items():
        name = k.rsplit("|", 1)[0]
        o = out.get(of.get(name))
        if o is None:
            continue
        o["due"] += c["due"] <= today
        if not is_mock(name):
            o["seen"] += 1
            o["known"] += c["box"] >= 3
    return out


def review(sid, n=10):
    """Lo que toca repasar hoy: primero lo que vence (antes lo fallado) y luego lo nuevo, en orden de temario."""
    cards, today, due, new, sources = load_cards(), date.today().isoformat(), [], [], []
    for path, name, mtime, size in list_files():
        if not name.endswith(".md"):
            continue
        x = note(path, (mtime, size))
        if x and (x["questions"] or x["cards"]) and note_subject(path, name) == sid:
            sources.append((is_mock(name), [int(v) for v in re.findall(r"\d+", name)] or [50], name, path, x))
    for mock, _, name, path, x in sorted(sources, key=lambda s: s[:4]):
        items = read_test(rel(Path(path)))["questions"] if x["questions"] else []
        items += [{"n": k, "q": q, "a": a, "card": True} for k, q, a in (flashcards(x["text"]) if x["cards"] else [])]
        for q in items:
            q["test"] = name[:-3]
            c = cards.get(f"{q['test']}|{q['n']}")
            if c and c["due"] <= today:
                due.append((c["box"], c["due"], q))
            elif not c and not mock:           # las de los simulacros se guardan para el simulacro
                new.append(q)
    due.sort(key=lambda x: x[:2])
    return {"questions": ([q for _, _, q in due] + new)[:max(1, min(int(n), 40))], "due": len(due)}


def note_subject(path, name):
    """Asignatura de una nota: por su nombre o, si no, por la carpeta donde está."""
    return subject_of(name[:-3]) or next((s for part in reversed(Path(rel(path)).parts[:-1])
                                          if (s := subject_of(part.replace("-", " ")))), None)
