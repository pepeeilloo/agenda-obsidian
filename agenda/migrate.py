"""Al estrenar la app descargable, trae los ajustes de quien ya usaba la Agenda desde la carpeta del proyecto."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

from . import state as S
from .state import HOME, log


def old_homes():
    """Carpetas donde podía estar. En Mac pregunta a Spotlight: así no salen avisos de permisos por carpetas que no hacen falta."""
    home = Path.home()
    places = [home / n for n in ("agenda-obsidian", "agenda-obsidian-main")]
    if sys.platform == "darwin":
        try:
            out = subprocess.run(["/usr/bin/mdfind", "-onlyin", str(home), "kMDItemFSName == 'Agenda.pyw'"],
                                 capture_output=True, text=True, timeout=8).stdout
            places += [Path(x).parent for x in out.splitlines() if x]
        except (OSError, subprocess.SubprocessError):
            pass
    else:
        for base in ("Desktop", "Documents", "Downloads", "OneDrive/Desktop", "OneDrive/Documents"):
            places += [home / base / n for n in ("agenda-obsidian", "agenda-obsidian-main", "agenda-obsidian-main/agenda-obsidian-main")]
    return list(dict.fromkeys(places))


def bring(places=None):
    """Copia ajustes, tarjetas y copias de seguridad de la más reciente. No toca la carpeta antigua."""
    if S.CONFIG_PATH.exists():
        return None
    found = []
    for p in old_homes() if places is None else places:
        try:
            cfg = p / "config.json"
            if json.loads(cfg.read_text(encoding="utf-8-sig")).get("vault"):
                found.append((cfg.stat().st_mtime, p))
        except (OSError, ValueError, AttributeError):
            continue
    if not found:
        return None
    src = max(found)[1]
    try:
        HOME.mkdir(parents=True, exist_ok=True)
        if (src / "repaso.json").is_file() and not (HOME / "repaso.json").exists():
            shutil.copy2(src / "repaso.json", HOME / "repaso.json")
        if (src / "backups").is_dir():
            shutil.copytree(src / "backups", HOME / "backups", dirs_exist_ok=True)
        shutil.copy2(src / "config.json", S.CONFIG_PATH)      # lo último: si algo falla antes, se vuelve a intentar
    except OSError as e:
        log(f"no pude traer los ajustes de {src}: {e}")
        return None
    log(f"ajustes traídos de {src}")
    S.reload()
    return src
