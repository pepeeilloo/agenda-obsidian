"""Pruebas del motor, contra un vault de ejemplo en una carpeta temporal. Ejecutar: python -m unittest"""
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import unicodedata
import unittest
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path
from unittest import mock

TMP = Path(tempfile.mkdtemp(prefix="agenda-test-"))
os.environ["AGENDA_HOME"] = str(TMP / "home")
(TMP / "home").mkdir()

from agenda import demo, files, ics, state, update, web  # noqa: E402

TODAY = date.today()


def iso(n):
    return (TODAY + timedelta(days=n)).isoformat()


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.vault = TMP / "vault"
        shutil.rmtree(cls.vault, ignore_errors=True)
        state.save({"vault": "", **demo.build(cls.vault)})
        state.save({"vault": str(cls.vault)})
        cls.srv = web.Server(("127.0.0.1", 0), web.Handler)
        cls.srv.daemon_threads = True
        cls.url = f"http://127.0.0.1:{cls.srv.server_port}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def call(self, path, body=None, headers=None):
        req = urllib.request.Request(self.url + path, json.dumps(body).encode() if body is not None else None,
                                     {"Content-Type": "application/json", **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                raw = r.read()
                return r.status, json.loads(raw) if "json" in r.headers["Content-Type"] else raw.decode()
        except urllib.error.HTTPError as e:
            return e.code, json.load(e)

    def ok(self, path, body=None):
        code, out = self.call(path, body)
        self.assertEqual(code, 200, out)
        return out

    def data(self):
        return self.ok("/api/data")

    def snap(self):
        return {str(p.relative_to(self.vault)): p.read_bytes() for p in self.vault.rglob("*") if p.is_file()}

    def find(self, text, done=False):
        return next((t for t in self.data()["tasks"] if text in t["text"] and t["done"] == done), None)

    def read(self, name):
        return (self.vault / name).read_text(encoding="utf-8")

    @staticmethod
    def ref(t):
        return {k: t[k] for k in ("file", "line", "raw")}

    def undo_to(self, before, times=1):
        for _ in range(times):
            self.ok("/api/undo", {})
        self.assertEqual(self.snap(), before)


class Tasks(Base):
    def test_line_round_trip(self):
        from agenda.tasks import build_line, parse_task
        for line in ("- [ ] Clase #clase 🔁 every week 📅 2026-12-22 ⏰ 15:30", "- [x] Viaje #personal 🛫 2026-12-19 📅 2026-12-28 ✅ 2026-12-28",
                     "- [ ] Física · Tema 1 #estudio 📅 2026-12-22 ⏰ 10:30", "- [ ] Suelta"):
            self.assertEqual(build_line(parse_task(line)), line)

    def test_add_edit_undo(self):
        s0 = self.snap()
        self.ok("/api/add", {"text": "Comprar pan", "due": iso(1), "time": "17:30", "subs": [{"text": "integral"}], "notes": ["el de siempre"]})
        t = self.find("Comprar pan")
        self.assertEqual((t["due"], t["time"], t["subs"], t["notes"]), (iso(1), "17:30", [{"text": "integral", "done": False}], ["el de siempre"]))
        self.ok("/api/update", {**self.ref(t), "text": "Comprar leche", "time": None, "block": t["block"], "subs": [{"text": "entera", "done": True}], "notes": []})
        t = self.find("Comprar leche")
        self.assertEqual((t["time"], t["subs"], t["notes"]), (None, [{"text": "entera", "done": True}], []))
        self.undo_to(s0, 2)

    def test_rejects_bad_input(self):
        s0 = self.snap()
        for bad in ({"text": " "}, {"text": "a", "due": "2026-13-01"}, {"text": "a", "due": iso(0), "time": "25:00"}, {"text": "a", "kind": "otro"},
                    {"text": "a", "start": iso(3), "due": iso(1)}, {"text": "a", "repeat": "every week"}, {"text": "a", "subs": [{"text": f"x 📅 {iso(1)}"}]}):
            self.assertEqual(self.call("/api/add", bad)[0], 409, bad)
        self.assertEqual(self.snap(), s0)

    def test_names_with_split_accents(self):
        """El Finder de Mac puede guardar «á» como a + tilde: la asignatura y sus ficheros se reconocen igual."""
        nfd = lambda t: unicodedata.normalize("NFD", t)
        folder = self.vault / nfd("Química Analítica")
        folder.mkdir()
        (folder / nfd("Química Analítica.md")).write_text(nfd("# Química Analítica\n\nVolumetrías ácidas\n"), encoding="utf-8")
        (folder / nfd("Tema 1 - Ácidos.pdf")).write_bytes(b"%PDF")
        old = state.CFG["subjects"]
        try:
            self.ok("/api/settings", {"subjects": [*old, {"name": nfd("Química Analítica")}]})
            sid = self.data()["subjects"][-1]["id"]
            files = self.ok(f"/api/subject?id={sid}")["files"]
            self.assertEqual([f["name"] for f in files], ["Tema 1 - Ácidos.pdf"])
            self.assertIn("Volumetrías ácidas", [r["snippet"] for r in self.ok("/api/search?q=volumetrias")["results"]])
            self.ok("/api/add", {"text": nfd("Analítica: repasar química analítica"), "due": iso(3)})
            self.assertEqual([t["subject"] for t in self.data()["tasks"] if "repasar qu" in t["text"]], [sid])
            with mock.patch("agenda.setup.launch") as go:
                self.ok("/api/open", {"file": files[0]["file"]})
                self.assertTrue(go.call_args[0][0].is_file())
                for bad in ("../home/config.json", "no-existe.pdf"):
                    self.assertEqual(self.call("/api/open", {"file": bad})[0], 409)
        finally:
            state.save({"subjects": old})
            shutil.rmtree(folder)

    def test_pasted_folder_paths(self):
        from agenda.setup import check_vault
        folder = TMP / "Mis apuntes"
        folder.mkdir(exist_ok=True)
        want = str(folder.resolve())
        self.assertEqual({check_vault(x) for x in (f"{folder}", f" '{folder}' ", f'"{folder}"')}, {want})
        if os.name != "nt":
            self.assertEqual({check_vault(str(folder).replace(" ", "\\ ")), check_vault(folder.as_uri())}, {want})
        for bad in ("", None, "Mis apuntes"):
            self.assertRaises(ValueError, check_vault, bad)

    @unittest.skipIf(os.name == "nt", "permisos de Mac y Linux")
    def test_notes_keep_their_permissions(self):
        self.ok("/api/add", {"text": "Uno"})
        inbox = self.vault / state.CFG["inbox_file"]
        inbox.chmod(0o664)
        self.ok("/api/add", {"text": "Dos"})
        self.assertEqual(inbox.stat().st_mode & 0o777, 0o664)

    def test_says_when_it_cannot_read(self):
        self.assertFalse(self.data()["blocked"])
        real = os.scandir

        def closed(p="."):
            if str(p).startswith(str(state.VAULT)):
                raise PermissionError
            return real(p)
        with mock.patch("os.scandir", closed):
            d = self.data()
        self.assertEqual((d["blocked"], d["tasks"]), (True, []))

    @unittest.skipIf(os.name == "nt" or getattr(os, "geteuid", lambda: 0)() == 0, "permisos de Mac y Linux")
    def test_says_when_the_folder_is_closed(self):
        mode = self.vault.stat().st_mode
        self.vault.chmod(0)
        try:
            self.assertTrue(self.data()["blocked"])
        finally:
            self.vault.chmod(mode)
        self.assertTrue(self.data()["tasks"])

    def test_all_or_nothing(self):
        """Si falla el segundo fichero de un cambio, el primero vuelve a como estaba."""
        a, b = state.VAULT / "Uno.md", state.VAULT / "Dos.md"
        a.write_text("uno", encoding="utf-8")
        b.write_text("dos", encoding="utf-8")
        real = files.swap
        tx = files.Tx()
        tx.lines(a)[:] = ["cambiado"]
        tx.lines(b)[:] = ["cambiado"]
        n = len(files.UNDO)
        with mock.patch("agenda.files.swap", side_effect=lambda t, p: real(t, p) if p == a else (_ for _ in ()).throw(files.Busy("ocupada"))):
            self.assertRaises(files.Busy, tx.commit)
        self.assertEqual((a.read_text(encoding="utf-8"), b.read_text(encoding="utf-8"), len(files.UNDO)), ("uno", "dos", n))
        self.assertFalse(list(state.VAULT.glob(".agenda-*")))
        a.unlink()
        b.unlink()

    def test_note_open_in_another_program(self):
        with mock.patch("agenda.files.os.name", "nt"), mock.patch("agenda.files.os.replace", side_effect=PermissionError), \
                mock.patch("agenda.files.time.sleep"):
            self.assertRaises(files.Busy, files.swap, "x.tmp", "Nota.md")
        with mock.patch("agenda.tasks.Tx.commit", side_effect=files.Busy("La tiene abierta otro")):
            self.assertEqual(self.call("/api/add", {"text": "Hola"}), (409, {"error": "La tiene abierta otro"}))

    def test_folder_moved_keeps_subjects(self):
        """Si la carpeta cambia de sitio, se pregunta dónde está y no se pierden las asignaturas."""
        before, away = state.CFG["subjects"], self.vault.with_name("movida")
        self.vault.rename(away)
        try:
            state.reload()
            d = self.data()
            self.assertEqual((d["setup"], d["lost"], len(d["names"])), (True, state.CFG["vault"], len(before)))
            self.ok("/api/setup", {"vault": str(away), "subjects": [{"name": n} for n in d["names"]]})
            self.assertEqual(state.CFG["subjects"], before)
            self.assertTrue(self.data()["tasks"])
        finally:
            away.rename(self.vault)
            state.save({"vault": str(self.vault.resolve())})

    def test_broken_settings_file(self):
        good = state.CONFIG_PATH.read_bytes()
        state.CONFIG_PATH.write_text('{"port": 8765,,}', encoding="utf-8")
        try:
            self.assertRaises(SystemExit, state.reload)
        finally:
            state.CONFIG_PATH.write_bytes(good)
            state.reload()

    @unittest.skipUnless(sys.platform.startswith("linux"), "solo Linux admite nombres así")
    def test_names_that_are_not_text(self):
        bad = os.fsencode(self.vault) + b"/nota-\xff.md"
        with open(bad, "wb") as f:
            f.write("- [ ] Rara 📅 2030-01-01\n".encode())
        try:
            self.assertTrue(self.data()["tasks"])
        finally:
            os.unlink(bad)

    def test_mac_icon(self):
        from agenda import launcher
        self.assertEqual(launcher.applescript("/usr/bin/python3", '/Users/x/Mis "notas"/Agenda.pyw'),
                         'do shell script "/usr/bin/python3 \'/Users/x/Mis \\"notas\\"/Agenda.pyw\'"')
        for name in ("icon.icns", "icon-26.icns"):
            data = (state.ROOT / "web" / name).read_bytes()
            self.assertEqual((data[:4], int.from_bytes(data[4:8], "big")), (b"icns", len(data)))

    def test_first_time_without_folder(self):
        """Quien no tiene notas deja la ruta vacía y la Agenda crea la carpeta."""
        home, cfg = TMP / "persona", state.CONFIG_PATH.read_bytes()
        home.mkdir()
        try:
            state.save({"vault": "", "subjects": []})
            with mock.patch("agenda.setup.Path.home", return_value=home):
                self.ok("/api/setup", {"vault": " ", "subjects": [{"name": "Química"}]})
            self.assertEqual((state.VAULT, len(self.data()["subjects"])), ((home / "Agenda").resolve(), 1))
            self.ok("/api/add", {"text": "Hola", "due": iso(1)})
            self.assertEqual([t["text"] for t in self.data()["tasks"]], ["Hola"])
        finally:
            state.CONFIG_PATH.write_bytes(cfg)
            state.reload()

    def test_choosing_a_folder(self):
        done = mock.Mock(stdout="C:/Mis notas/Química\r\n".encode())
        with mock.patch("agenda.setup.subprocess.run", return_value=done):
            self.assertEqual(self.ok("/api/pickfolder", {})["path"], "C:/Mis notas/Química")
        with mock.patch("agenda.setup.subprocess.run", side_effect=FileNotFoundError):
            self.assertEqual(self.call("/api/pickfolder", {})[0], 409)

    def test_bringing_old_settings(self):
        """La app descargable trae los ajustes de la carpeta antigua más reciente, una sola vez."""
        from agenda import migrate
        a, b, new, bad = (TMP / n for n in ("vieja", "reciente", "nueva", "rota"))
        for p in (a, b, bad):
            p.mkdir()
        (bad / "config.json").write_text("{", encoding="utf-8")
        for p, port in ((a, 1), (b, 2)):
            (p / "config.json").write_text(json.dumps({"vault": "x", "port": port}), encoding="utf-8")
        os.utime(a / "config.json", (1, 1))
        (b / "repaso.json").write_text("{}", encoding="utf-8")
        with mock.patch.object(migrate, "HOME", new), mock.patch.object(state, "CONFIG_PATH", new / "config.json"):
            self.assertEqual(migrate.bring([a, bad, b, TMP / "no-existe"]), b)
            self.assertEqual((json.loads((new / "config.json").read_text(encoding="utf-8"))["port"], (new / "repaso.json").exists()), (2, True))
            self.assertIsNone(migrate.bring([a]))
        state.reload()

    def test_updating(self):
        from agenda import update

        def feed(tag, **asset):
            asset = {"name": "app", "digest": "sha256:" + "0" * 64, "browser_download_url": update.FILES + "app", **asset}
            return json.dumps({"tag_name": tag, "assets": [asset]}).encode()
        with mock.patch.object(update, "ASSET", "app"), mock.patch.object(update, "curl") as curl:
            for tag, newer in (("v99.0.0", True), ("v2.10.0", True), ("v2.0.9", False), ("v" + update.__version__, False)):
                curl.return_value = feed(tag)
                r = self.ok("/api/version", {})
                self.assertEqual((r["newer"], r["auto"]), (newer, False), tag)
            self.assertEqual(self.call("/api/install", {})[0], 409)              # desde el código no se instala nada
            with mock.patch.object(update, "FROZEN", True), mock.patch.object(update, "mac_app"), \
                    mock.patch.object(update, "mac") as mac, mock.patch.object(update, "windows") as win:
                for bad in ({"browser_download_url": "https://github.com/otro/x/releases/download/app"}, {"digest": None}):
                    curl.return_value = feed("v99.0.0", **bad)
                    self.assertRaises(LookupError, update.install)
                curl.side_effect = lambda url, out=None, timeout=0: out.write_bytes(b"otra cosa") if out else feed("v99.0.0")
                self.assertRaisesRegex(LookupError, "mal", update.install)       # la huella no coincide
                self.assertFalse(mac.called or win.called)
            curl.side_effect, curl.return_value = None, b"<html>"
            self.assertEqual(self.call("/api/version", {})[0], 409)

    def test_first_time(self):
        """Recién instalada no existe la carpeta de ajustes: hay que crearla antes de arrancar el servidor en ella."""
        from agenda import desktop
        with tempfile.TemporaryDirectory() as d, mock.patch.object(state, "HOME", Path(d) / "aún" / "no existe"), \
                mock.patch.object(desktop, "version_at", side_effect=[None, "9"]), mock.patch.object(desktop, "show") as show, \
                mock.patch.object(desktop.subprocess, "Popen", side_effect=lambda *a, cwd, **k: self.assertTrue(Path(cwd).is_dir())) as go:
            desktop.open_agenda(["servidor"])
        self.assertTrue(go.called and show.called)

    def test_store(self):
        """La app de Microsoft Store no se actualiza por su cuenta ni pregunta a GitHub."""
        from agenda import update
        with mock.patch.object(update, "STORE", True), mock.patch.object(update, "curl", side_effect=AssertionError("internet")):
            self.assertTrue(update.check()["store"])
            self.assertRaises(LookupError, update.install)

    def test_window_prefs(self):
        """La ventana propia recibe lo que había en el navegador; los demás no guardan nada."""
        from agenda import window
        keep = {"keep": {"agenda.goal": "9", "otra": "x", "agenda.n": 3}}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(window, "PREFS", Path(d) / "p.json"):
            self.assertEqual(self.ok("/api/prefs", keep)["prefs"], {})
            self.assertFalse(window.PREFS.exists())
            with mock.patch.object(window.sys, "platform", "darwin"), mock.patch("sys.frozen", True, create=True):
                window.prefs(keep)
                self.assertEqual(window.prefs(), {"prefs": {"agenda.goal": "9"}})

    def test_window_update(self):
        """Al actualizarse, la ventana propia se cierra y vuelve; quien usa el navegador sigue en él."""
        for own in (True, False):
            with mock.patch.object(update, "is_open", return_value=own), mock.patch.object(update.subprocess, "Popen") as go:
                update.windows(Path("C:/o'x/Agenda-Windows.exe"), None)
            ps = go.call_args[0][0][-1]
            self.assertIn(f"'/VENTANA={int(own)}'", ps)
            self.assertEqual("CloseMainWindow" in ps, own)
            self.assertIn("o''x", ps)

    @unittest.skipIf(os.name == "nt", "solo Mac y Linux")
    def test_window_mac(self):
        """En Mac, la ventana abierta tiene cogido su archivo: así solo hay una y se sabe cuál cerrar al actualizar."""
        from agenda import window
        with tempfile.TemporaryDirectory() as d, mock.patch.object(window, "HOME", Path(d)), mock.patch.object(window.sys, "platform", "darwin"):
            self.assertFalse(window.is_open())
            held = window._hold()
            self.assertEqual(window.is_open(), os.getpid())
            self.assertIsNone(window._hold())
            held.close()
            self.assertFalse(window.is_open())

    def test_opening_twice(self):
        """Con la Agenda ya abierta, --open enseña la que hay en vez de fallar por el puerto."""
        with mock.patch.dict(state.CFG, {"port": self.srv.server_port}), mock.patch("sys.argv", ["server.py", "--open"]), \
                mock.patch("webbrowser.open") as go, mock.patch("builtins.print"):
            web.main()
        go.assert_called_once()

    def test_rejects_half_typed_year(self):
        code, out = self.call("/api/add", {"text": "Analítica final", "due": "0002-01-15"})
        self.assertEqual(code, 409, out)
        self.assertFalse([t for t in self.data()["tasks"] if t["text"] == "Analítica final"])

    def test_steps_conflict(self):
        t = self.find("Entregar la práctica")
        code, out = self.call("/api/update", {**self.ref(t), "block": "otra cosa", "subs": []})
        self.assertEqual(code, 409)
        self.assertIn("cambiaron en Obsidian", out["error"])

    def test_steps_are_not_tasks(self):
        self.assertIsNone(self.find("Casos de prueba", True))
        self.assertEqual([x["done"] for x in self.find("Entregar la práctica")["subs"]], [True, True, False])

    def test_repeat(self):
        for rule, days in (("every day", 1), ("every week", 7), ("every 2 weeks", 14), ("every month", None), ("every year", None)):
            s0 = self.snap()
            self.ok("/api/add", {"text": "Rutina", "due": iso(0), "repeat": rule, "subs": [{"text": "paso", "done": True}]})
            self.ok("/api/toggle", self.ref(self.find("Rutina")))
            nxt, old = self.find("Rutina"), self.find("Rutina", True)
            self.assertTrue(old and nxt["due"] > iso(0), rule)
            if days:
                self.assertEqual(nxt["due"], iso(days))
            self.assertFalse(nxt["subs"][0]["done"])
            self.undo_to(s0, 2)

    def test_study_goes_to_plan_in_order(self):
        s0 = self.snap()
        self.ok("/api/add", {"text": "Física · Hueco nuevo", "kind": "estudio", "due": iso(3), "time": "12:20"})
        self.assertEqual(self.find("Hueco nuevo")["file"], "Plan de estudio.md")
        ses = [(t["due"], t["time"]) for t in self.data()["tasks"] if t["file"] == "Plan de estudio.md"]
        self.assertEqual(ses, sorted(ses))
        self.undo_to(s0)

    def test_many(self):
        s0 = self.snap()
        ts = [t for t in self.data()["tasks"] if t["kind"] == "personal" and not t["done"]]
        self.ok("/api/donemany", {"items": [self.ref(t) for t in ts if not t["repeat"]]})
        self.assertFalse([t for t in self.data()["tasks"] if t["kind"] == "personal" and not t["done"] and not t["repeat"]])
        self.undo_to(s0)
        self.ok("/api/deletemany", {"items": [self.ref(t) for t in ts]})
        self.assertFalse([t for t in self.data()["tasks"] if t["kind"] == "personal"])
        self.undo_to(s0)
        ses = [t for t in self.data()["tasks"] if t["kind"] == "estudio" and not t["done"]][:3]
        self.ok("/api/reschedule", {"items": [{**self.ref(t), "due": iso(40), "time": f"1{i}:00"} for i, t in enumerate(ses)]})
        self.assertEqual(sum(t["due"] == iso(40) for t in self.data()["tasks"]), 3)
        self.undo_to(s0)

    def test_duplicate_delete_with_steps(self):
        s0 = self.snap()
        self.ok("/api/duplicate", self.ref(self.find("Entregar la práctica")))
        self.assertEqual(self.read("Tareas.md").count("Memoria en PDF"), 2)
        self.undo_to(s0)
        self.ok("/api/delete", self.ref(self.find("Entregar la práctica")))
        self.assertNotIn("Memoria en PDF", self.read("Tareas.md"))
        self.undo_to(s0)

    def test_undo_refuses_after_outside_change(self):
        self.ok("/api/add", {"text": "Efímera"})
        p = self.vault / "Tareas.md"
        before = p.read_bytes()
        p.write_bytes(before + b"\ncambio en Obsidian\n")
        self.assertEqual(self.call("/api/undo", {})[0], 409)
        self.assertIn("cambio en Obsidian", self.read("Tareas.md"))
        p.write_bytes(before)
        self.ok("/api/delete", self.ref(self.find("Efímera")))


class Study(Base):
    def test_tests_and_review(self):
        d = self.data()
        prog = "programacion"
        q = next(x for x in d["tests"] if "Listas" in x["name"])
        self.assertEqual((q["n"], q["subject"]), (6, prog))
        t = self.ok("/api/test?file=" + urllib.parse.quote(q["file"]))
        self.assertEqual((len(t["questions"]), t["questions"][0]["ok"], t["exam"]), (6, "b", False))
        r = self.ok(f"/api/review?subject={prog}&n=5")["questions"]
        self.assertEqual(len(r), 5)
        self.ok("/api/cards", {"before": iso(2), "results": [{"name": x["test"], "n": x["n"], "ok": i > 0} for i, x in enumerate(r)]})
        s = self.data()["review"][prog]
        self.assertEqual((s["seen"], s["total"], s["due"]), (5, 12, 0))
        p = state.HOME / "repaso.json"
        c = json.loads(p.read_text(encoding="utf-8"))
        self.assertTrue(all(iso(0) < x["due"] <= iso(1) for x in c.values()))
        bad = f"{r[0]['test']}|{r[0]['n']}"
        c[bad]["due"] = iso(0)
        p.write_text(json.dumps(c), encoding="utf-8")
        again = self.ok(f"/api/review?subject={prog}&n=5")
        self.assertEqual((again["due"], again["questions"][0]["n"]), (1, r[0]["n"]))
        p.unlink()

    def test_flashcards(self):
        d = self.data()
        self.assertEqual([(x["n"], x["subject"]) for x in d["decks"]], [(5, "calculo")])
        r = self.ok("/api/review?subject=calculo&n=20")["questions"]
        self.assertTrue(len(r) == 5 and all(x["card"] and x["a"] for x in r))

    def test_new_test(self):
        s0 = self.snap()
        text = "```markdown\n# Algo\n" + demo.test_note("x").split("\n", 4)[4] + "\n```"
        out = self.ok("/api/newtest", {"subject": "fisica", "name": "Tema 1: ondas/luz", "text": text})
        self.assertEqual(out["n"], 6)
        self.assertTrue(out["file"].startswith("Asignaturas/Física/Test de Física/"))
        self.assertEqual(len(self.ok("/api/test?file=" + urllib.parse.quote(out["file"]))["questions"]), 6)
        self.undo_to(s0)
        self.assertEqual(self.call("/api/newtest", {"subject": "fisica", "name": "x", "text": "nada"})[0], 409)

    def test_log(self):
        s0 = self.snap()
        n = len(self.data()["log"]["focus"])
        self.ok("/api/log", {"type": "focus", "min": 45, "text": "Física · Trabajo"})
        self.ok("/api/log", {"type": "mix", "subject": "fisica", "ok": 8, "n": 10})
        g = self.data()["log"]
        self.assertEqual((len(g["focus"]), g["focus"][-1]["subject"], g["mix"][-1]["ok"]), (n + 1, "fisica", 8))
        (self.vault / "Registro de la Agenda.md").write_bytes(s0["Registro de la Agenda.md"])

    def test_grades(self):
        s0 = self.snap()
        g = {x["subject"]: x for x in self.data()["grades"]}
        self.assertEqual((len(g), g["calculo"]["min"], g["calculo"]["rows"][0]["value"], g["historia-del-arte"]["rows"][0]["est"]), (5, 4, 4.5, True))
        self.ok("/api/grade", {"subject": "fisica", "part": "Parcial", "value": 6.5, "est": True})
        self.assertIn("| Parcial | 20 | ~6,5 | no |", self.read("Notas del curso.md"))
        self.undo_to(s0)
        self.assertEqual(self.call("/api/grade", {"subject": "fisica", "part": "Parcial", "value": 11})[0], 409)
        rows = [{"part": "Trabajo", "weight": 50, "value": 7}, {"part": "Final", "weight": 50, "value": None, "final": True}]
        self.ok("/api/grades", {"subject": "fisica", "min": 3, "rows": rows})
        f = next(x for x in self.data()["grades"] if x["subject"] == "fisica")
        self.assertEqual((f["min"], [(r["part"], r["value"], r["final"]) for r in f["rows"]]), (3, [("Trabajo", 7, False), ("Final", None, True)]))
        self.assertEqual(len(self.data()["grades"]), 5)
        self.undo_to(s0)
        self.assertEqual(self.call("/api/grades", {"subject": "fisica", "rows": rows[:1]})[0], 409)

    def test_transcript(self):
        s0, p = self.snap(), self.vault / "Expediente.md"
        t = self.data()["transcript"]
        self.assertEqual((t["total"], len(t["rows"]), t["rows"][0]["credits"], t["rows"][0]["value"]), (240, 7, 9, 8.1))
        p.write_text(self.read("Expediente.md") + "\n\n## Mis cosas\nEsto no se toca.\n", encoding="utf-8")
        rows = [*t["rows"], {"name": "Física", "year": "2030/31", "credits": 6, "value": None}, {"name": " ", "credits": 6}]
        rows[1] = {**rows[1], "value": 7.25}
        self.ok("/api/transcript", {"total": 180, "rows": rows})
        n = self.data()["transcript"]
        self.assertEqual((n["total"], len(n["rows"]), n["rows"][1]["value"], n["rows"][-1]["value"]), (180, 8, 7.25, None))
        txt = self.read("Expediente.md")
        self.assertIn("| Física | 2030/31 | 6 |  |", txt)
        self.assertTrue(txt.endswith("## Mis cosas\nEsto no se toca.\n"))
        self.assertEqual(self.call("/api/transcript", {"total": 180, "rows": [{"name": "X", "credits": 6, "value": 11}]})[0], 409)
        self.assertEqual(self.read("Expediente.md"), txt)
        p.unlink()                                     # sin nota: se crea sola
        self.assertEqual(self.data()["transcript"], {"total": 240, "rows": []})
        self.ok("/api/transcript", {"total": 200, "rows": rows[:2]})
        n = self.data()["transcript"]
        self.assertEqual((n["total"], [r["name"] for r in n["rows"]]), (200, ["Álgebra", "Informática"]))
        p.write_bytes(s0["Expediente.md"])


class Days(Base):
    def test_habits(self):
        s0 = self.snap()
        self.ok("/api/habit", {"name": "Moverme", "date": iso(0)})
        self.ok("/api/habit", {"name": "Leer un rato", "date": iso(0)})
        self.assertEqual(self.data()["habits"]["days"][iso(0)], ["Moverme", "Leer un rato"])
        self.ok("/api/habit", {"name": "Moverme", "date": iso(0)})
        self.ok("/api/habit", {"name": "Leer un rato", "date": iso(0)})
        self.assertEqual(self.snap(), s0)
        self.ok("/api/habits", {"list": ["Agua", "Agua", " Correr, mucho "]})
        self.assertEqual(self.data()["habits"]["list"], ["Agua", "Correr mucho"])
        self.undo_to(s0, 5)

    def test_ideas_and_close(self):
        s0 = self.snap()
        self.ok("/api/idea", {"text": "Una  idea"})
        self.assertIn("· Una idea", self.read("Ideas.md"))
        self.undo_to(s0)
        self.ok("/api/close", {"text": "Bien", "done": ["Física"], "left": ["Arte"]})
        self.ok("/api/close", {"text": "Mejor", "done": ["Física", "Arte"], "left": []})
        note = self.read(self.data()["dailies"][iso(0)])
        self.assertEqual(note.count("Cierre del día"), 2)
        self.assertTrue("Mejor" in note and "Bien" not in note and "2 hechas y 0 sin hacer" in note)
        (self.vault / self.data()["dailies"][iso(0)]).unlink()

    def test_many_connections_at_once(self):
        srv = web.Server(("127.0.0.1", 0), web.Handler)        # sin atender todavía: tienen que esperar todas en la cola
        socks = []
        try:
            for _ in range(60):
                socks.append(socket.create_connection(srv.server_address, timeout=3))
            self.assertEqual(len(socks), 60)
        finally:
            for s in socks:
                s.close()
            srv.server_close()

    def test_close_yesterday(self):
        s0 = self.snap()
        left = ["Arte"]
        self.ok("/api/close", {"date": iso(-1), "time": "00:40", "text": "## Tarde,\npero hecho", "done": [], "left": left})
        c = self.data()["closings"][iso(-1)]
        self.assertEqual(c, {"time": "00:40", "text": "Tarde, pero hecho", "done": [], "left": left})
        self.assertNotIn(iso(0), self.data()["closings"])
        for bad in ({"date": iso(1)}, {"date": iso(-2)}, {"date": "ayer"}, {"date": iso(0), "time": "25:00"}):
            self.assertEqual(self.call("/api/close", {"text": "x", **bad})[0], 409)
        rel = self.data()["dailies"][iso(-1)]
        self.assertEqual(self.read(rel).count("Cierre del día\n"), 1)
        self.ok("/api/undo", {})
        if str(Path(rel)) not in s0:      # la nota no existía: la creó el cierre
            (self.vault / rel).unlink()
        self.assertEqual(self.snap(), s0)

    def test_rewinds(self):
        text = "# Rewind\n\n## Semana del 2030-03-04 al 2030-03-10\n\nBuena semana.\n\n- Una idea\n\n## Otra cosa\n\nNo cuenta.\n\n## Mes 2030-03\n\nBuen mes.\n"
        old = self.read("Rewind.md")
        (self.vault / "Rewind.md").write_text(text, encoding="utf-8")
        self.assertEqual(self.data()["rewinds"], {"2030-03-04": "Buena semana.\n\n- Una idea", "2030-03": "Buen mes."})
        (self.vault / "Rewind.md").unlink()
        self.assertEqual(self.data()["rewinds"], {})
        (self.vault / "Rewind.md").write_text(old, encoding="utf-8")

    def test_calendar(self):
        text = self.ok("/api/calendar.ics")
        self.assertTrue(all(len(l.encode()) <= 75 for l in text.split("\r\n")))
        back = ics.parse(text)
        mine = [t for t in self.data()["tasks"] if t["due"] and not t["done"]]
        key = lambda t: (t["text"], t["start"], t["due"], t["time"], t["repeat"])
        self.assertEqual(sorted(map(str, map(key, back))), sorted(map(str, map(key, mine))))
        other = ("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Entrega\\, parte 1\r\nDTSTART;TZID=Europe/Madrid:20270110T235900\r\nBEGIN:VALARM\r\n"
                 "DESCRIPTION:x\r\nEND:VALARM\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:Puente\r\nDTSTART;VALUE=DATE:20270110\r\nDTEND;VALUE=DATE:20270113\r\nEND:VEVENT\r\nEND:VCALENDAR")
        a, b = sorted(self.ok("/api/readics", {"text": other})["items"], key=lambda x: x["text"])
        self.assertEqual((a["text"], a["due"], a["time"], a["kind"]), ("Entrega, parte 1", "2027-01-10", "23:59", "entrega"))
        self.assertEqual((b["start"], b["due"]), ("2027-01-10", "2027-01-12"))
        s0 = self.snap()
        self.ok("/api/addmany", {"items": [a, b]})
        self.assertTrue(self.find("Puente"))
        self.undo_to(s0)

    def test_search_subject_backups(self):
        self.assertTrue(any(r["name"].startswith("Tema 2") for r in self.ok("/api/search?q=cinematica")["results"]) or
                        self.ok("/api/search?q=newton")["results"])
        self.assertEqual(self.ok("/api/subject?id=fisica")["index"], "Asignaturas/Física/Física.md")
        s0 = self.snap()
        self.ok("/api/add", {"text": "Otra"})
        day = self.ok("/api/backups")["days"][0]
        self.assertIn("Tareas.md", day["files"])
        self.ok("/api/undo", {})
        self.assertEqual(self.snap(), s0)
        self.assertEqual(self.call("/api/restore", {"day": day["day"], "file": "../config.md"})[0], 409)


class Safety(Base):
    def test_only_own_window(self):
        for h in ({"Host": "malo.com"}, {"Origin": "https://malo.com"}):
            self.assertEqual(self.call("/api/data", headers=h)[0], 403)
            self.assertEqual(self.call("/api/add", {"text": "x"}, h)[0], 403)
        self.assertEqual(self.call("/api/add", {"text": "x"}, {"Content-Type": "text/plain"})[0], 403)
        self.assertEqual(self.call("/../config.json")[0], 404)
        self.assertEqual(self.call("/..%2fserver.py")[0], 404)
        self.assertEqual(self.call("/api/test?file=../fuera.md")[0], 409)

    def test_web_behind_a_link(self):
        """En la app de Mac, web/ es un enlace a otra carpeta: la página tiene que salir igual."""
        from agenda import web
        root = TMP / "enlace"
        root.mkdir()
        (root / "secreto.txt").write_text("x", encoding="utf-8")
        if os.name == "nt":
            subprocess.run(["cmd", "/c", "mklink", "/J", str(root / "web"), str(web.ROOT / "web")], check=True, stdout=subprocess.DEVNULL)
        else:
            (root / "web").symlink_to(web.ROOT / "web", target_is_directory=True)
        with mock.patch.object(web, "ROOT", root):
            for p in ("/", "/app.css", "/js/core.js"):
                self.assertIsNotNone(web.static_file(p), p)
            for p in ("/../secreto.txt", "/js/../../secreto.txt", "/js", "/no-existe.js", "/C:/Windows/win.ini", "/..\\secreto.txt"):
                self.assertIsNone(web.static_file(p), p)
        (root / "web").rmdir() if os.name == "nt" else (root / "web").unlink()

    def test_settings(self):
        self.assertEqual(self.call("/api/settings", {"focus": {"min": 1, "break": 5, "goal": 0}})[0], 409)
        self.assertEqual(self.call("/api/settings", {"vault": "C:/no/existe"})[0], 409)
        subs = self.data()["subjects"]
        self.ok("/api/settings", {"subjects": [{**subs[0], "name": "Cálculo II"}, *subs[1:], {"name": "Química"}], "accent": "#3fb8d8"})
        d = self.data()
        self.assertEqual((d["subjects"][0]["id"], d["subjects"][0]["name"], d["subjects"][-1]["id"], d["settings"]["accent"]),
                         ("calculo", "Cálculo II", "quimica", "#3fb8d8"))
        self.assertEqual(self.ok("/api/subject?id=calculo")["index"], "Asignaturas/Cálculo/Cálculo.md")
        self.ok("/api/settings", {"subjects": subs, "accent": "#ffb52e", "tone": "loto"})
        self.assertEqual(self.data()["settings"]["tone"], "loto")
        self.assertEqual(self.call("/api/settings", {"tone": "fucsia"})[0], 409)
        self.ok("/api/settings", {"tone": "grafito"})
        for b in ("02-29", "12-24", ""):
            self.ok("/api/settings", {"birthday": b})
            self.assertEqual(self.data()["settings"]["birthday"], b)
        for b in ("13-01", "02-30", "hola"):
            self.assertEqual(self.call("/api/settings", {"birthday": b})[0], 409)


if __name__ == "__main__":
    unittest.main()
