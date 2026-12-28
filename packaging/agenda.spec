# pyinstaller packaging/agenda.spec: crea Agenda.app en Mac y la carpeta Agenda en Windows
import os
import sys

sys.path.insert(0, os.path.dirname(SPECPATH))
from agenda import __version__

root, mac = os.path.dirname(SPECPATH), sys.platform == "darwin"
extra, licenses = [], []
if sys.platform == "win32":            # la ventana propia, con las licencias de lo que usa
    from PyInstaller.utils.hooks import copy_metadata
    extra = ["webview", "webview.platforms.winforms", "webview.platforms.edgechromium", "clr"]
    licenses = [x for p in ("pywebview", "pythonnet", "clr_loader", "bottle", "proxy_tools", "typing_extensions") for x in copy_metadata(p)]
if mac:
    from PyInstaller.utils.hooks import copy_metadata
    extra = ["agenda.window_mac", "objc", "AppKit", "Foundation", "WebKit", "UserNotifications", "PyObjCTools.AppHelper"]
    licenses = [x for p in ("pyobjc-core", "pyobjc-framework-Cocoa", "pyobjc-framework-WebKit", "pyobjc-framework-UserNotifications") for x in copy_metadata(p)]
a = Analysis([os.path.join(SPECPATH, "app.py")], pathex=[root], datas=[(os.path.join(root, "web"), "web"), *licenses],
             hiddenimports=["agenda.demo", "agenda.migrate", "agenda.window", *extra], excludes=["tkinter", "unittest", "pydoc", "test"])
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, exclude_binaries=True, name="Agenda", console=False, upx=False,
          icon=os.path.join(root, "web", "icon.ico" if not mac else "icon.icns"), target_arch="universal2" if mac else None)
col = COLLECT(exe, a.binaries, a.datas, name="Agenda", upx=False)
if mac:
    why = "La Agenda necesita leer y guardar tus notas en esta carpeta."
    app = BUNDLE(col, name="Agenda.app", icon=os.path.join(root, "web", os.environ.get("AGENDA_ICNS", "icon.icns")),
                 bundle_identifier="io.github.pepeeilloo.agenda", version=__version__,
                 info_plist={"NSAppTransportSecurity": {"NSAllowsLocalNetworking": True}, "CFBundleDisplayName": "Agenda", "NSHighResolutionCapable": True,
                             "NSDocumentsFolderUsageDescription": why, "NSDesktopFolderUsageDescription": why,
                             "NSDownloadsFolderUsageDescription": why, "NSRemovableVolumesUsageDescription": why,
                             "NSFileProviderDomainUsageDescription": why})
