"""Calendario .ics: llevar la Agenda al móvil y traer eventos de otros calendarios."""
import hashlib
import re
from datetime import date, datetime, timedelta, timezone

FREQ = {"day": "DAILY", "week": "WEEKLY", "month": "MONTHLY", "year": "YEARLY"}
UNIT = {v: k for k, v in FREQ.items()}


def escape(s):
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def unescape(s):
    return re.sub(r"\\(.)", lambda m: "\n" if m[1] in "nN" else m[1], s)


def fold_line(s):
    """Las líneas de un .ics no pueden pasar de 75 bytes."""
    out, cur = [], ""
    for c in s:
        if len((cur + c).encode()) > 73:
            out.append(cur)
            cur = " "
        cur += c
    return "\r\n".join([*out, cur])


def rrule(rule):
    m = re.fullmatch(r"every (?:(\d{1,2}) )?(day|weekday|week|month|year)s?", (rule or "").lower())
    if not m:
        return None
    if m[2] == "weekday":
        return "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"
    return f"FREQ={FREQ[m[2]]}" + (f";INTERVAL={m[1]}" if m[1] else "")


def export(tasks, minutes=45):
    now = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Agenda//ES", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Agenda"]
    seen = {}
    for t in tasks:
        if not t["due"] or t["done"]:
            continue
        key = f"{t['text']}|{t['due']}|{t['time']}"
        seen[key] = seen.get(key, 0) + 1
        uid = hashlib.sha1(f"{key}|{seen[key]}".encode()).hexdigest()[:20]
        d = datetime.strptime(t["due"], "%Y-%m-%d")
        out += ["BEGIN:VEVENT", f"UID:{uid}@agenda", f"DTSTAMP:{now}"]
        if t["time"] and not t["start"]:
            h, m = map(int, t["time"].split(":"))
            a = d + timedelta(hours=h, minutes=m)
            out += [f"DTSTART:{a:%Y%m%dT%H%M%S}", f"DTEND:{a + timedelta(minutes=minutes):%Y%m%dT%H%M%S}"]
            warn = 24 * 60 if t["kind"] == "examen" else 10
            alarm = ["BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{escape(t['text'])}", f"TRIGGER:-PT{warn}M", "END:VALARM"]
        else:
            a = datetime.strptime(t["start"], "%Y-%m-%d") if t["start"] else d
            out += [f"DTSTART;VALUE=DATE:{a:%Y%m%d}", f"DTEND;VALUE=DATE:{d + timedelta(days=1):%Y%m%d}"]
            alarm = []
        r = rrule(t["repeat"])
        if r:
            out.append(f"RRULE:{r}")
        out += [f"SUMMARY:{escape(t['text'])}", *alarm, "END:VEVENT"]
    out.append("END:VCALENDAR")
    return "\r\n".join(map(fold_line, out)) + "\r\n"


def when(name, value):
    """(fecha, hora o None) de un DTSTART/DTEND."""
    if "VALUE=DATE" in name.upper().replace("VALUE=DATE-TIME", "") or len(value) == 8:
        return datetime.strptime(value[:8], "%Y%m%d").date(), None
    d = datetime.strptime(value[:15], "%Y%m%dT%H%M%S")
    if value.endswith("Z"):
        d = d.replace(tzinfo=timezone.utc).astimezone().replace(tzinfo=None)
    return d.date(), f"{d:%H:%M}"


def parse(text):
    """Eventos de un .ics, con el formato de las tareas. Los repetidos raros se quedan en una sola vez."""
    text = re.sub(r"\r?\n[ \t]", "", text)
    out, cur, depth = [], None, 0
    for line in text.splitlines():
        if line == "BEGIN:VEVENT":
            cur, depth = {}, 0
        elif cur is None:
            continue
        elif line.startswith("BEGIN:"):
            depth += 1
        elif line == "END:VEVENT":
            if cur.get("start") and cur.get("text"):
                out.append(finish(cur))
            cur = None
        elif line.startswith("END:"):
            depth -= 1
        elif depth == 0 and ":" in line:
            name, value = line.split(":", 1)
            key = name.split(";")[0].upper()
            try:
                if key == "DTSTART":
                    cur["start"] = when(name, value)
                elif key == "DTEND":
                    cur["end"] = when(name, value)
                elif key == "SUMMARY":
                    cur["text"] = re.sub(r"\s+", " ", unescape(value)).strip()
                elif key == "RRULE":
                    cur["rule"] = dict(p.split("=", 1) for p in value.upper().split(";") if "=" in p)
            except ValueError:
                continue
    out.sort(key=lambda t: (t["start"] or t["due"], t["time"] or ""))
    return out


def finish(e):
    (d0, tm), (d1, t1) = e["start"], e.get("end", (None, None))
    last = d1 or d0
    if d1 and d1 > d0 and (t1 is None or t1 == "00:00"):
        last = d1 - timedelta(days=1)      # el final de un .ics no cuenta
    if tm and d1 and (d1 - d0).days == 1 and (t1 or "00:00") <= tm:
        last = d0                          # acaba de madrugada: sigue siendo cosa de un día
    many = last > d0
    rule, r = e.get("rule") or {}, None
    if rule.get("FREQ") in UNIT and "UNTIL" not in rule and "COUNT" not in rule and "," not in rule.get("BYDAY", ""):
        n = rule.get("INTERVAL", "1")
        r = f"every {UNIT[rule['FREQ']]}" if n == "1" else f"every {n} {UNIT[rule['FREQ']]}s"
    t = e["text"].lower()
    kind = "examen" if re.search(r"\bexam", t) else "entrega" if re.search(r"\b(entrega|deadline|vence|assignment)", t) else None
    return {"text": e["text"][:200], "start": d0.isoformat() if many else None, "due": last.isoformat(),
            "time": None if many else tm, "repeat": r, "kind": kind, "past": last < date.today()}
