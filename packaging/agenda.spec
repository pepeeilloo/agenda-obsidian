# pyinstaller packaging/agenda.spec: crea Agenda.app en Mac y la carpeta Agenda en Windows
import os
import sys

sys.path.insert(0, os.path.dirname(SPECPATH))
from agenda import __version__

root, mac = os.path.dirname(SPECPATH), sys.platform == "darwin"
a = Analysis([os.path.join(SPECPATH, "app.py")], pathex=[root], datas=[(os.path.join(root, "web"), "web")],
             hiddenimports=["agenda.demo", "agenda.migrate"], excludes=["tkinter", "unittest", "pydoc", "test"])
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, exclude_binaries=True, name="Agenda", console=False, upx=False,
          icon=os.path.join(root, "web", "icon.ico" if not mac else "icon.icns"), target_arch="universal2" if mac else None)
col = COLLECT(exe, a.binaries, a.datas, name="Agenda", upx=False)
if mac:
    why = "La Agenda necesita leer y guardar tus notas en esta carpeta."
    app = BUNDLE(col, name="Agenda.app", icon=os.path.join(root, "web", os.environ.get("AGENDA_ICNS", "icon.icns")),
                 bundle_identifier="io.github.pepeeilloo.agenda", version=__version__,
                 info_plist={"LSUIElement": True, "CFBundleDisplayName": "Agenda", "NSHighResolutionCapable": True,
                             "NSDocumentsFolderUsageDescription": why, "NSDesktopFolderUsageDescription": why,
                             "NSDownloadsFolderUsageDescription": why, "NSRemovableVolumesUsageDescription": why,
                             "NSFileProviderDomainUsageDescription": why})
