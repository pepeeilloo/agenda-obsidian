#!/bin/bash
# Crea dist/Agenda-Mac.dmg. Uso: packaging/mac.sh <python universal2 con pyinstaller>
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf build dist/Agenda dist/Agenda.app dist/disco
"$1" -m PyInstaller --noconfirm --log-level WARN packaging/agenda.spec
app=dist/Agenda.app
# El icono de macOS 26 en adelante. Los anteriores usan icon.icns
mkdir -p build/loto.icon/Assets build/car
"$1" - <<'P'
import struct
d = open("web/icon-26.icns", "rb").read()
i = 8
while i < len(d):                       # el PNG de 512 que hay dentro
    kind, n = d[i:i + 4], struct.unpack(">I", d[i + 4:i + 8])[0]
    if kind == b"ic09":
        open("build/loto.icon/Assets/loto.png", "wb").write(d[i + 8:i + n])
    i += n
P
sips -z 1024 1024 build/loto.icon/Assets/loto.png >/dev/null
cat > build/loto.icon/icon.json <<'J'
{"fill": {"solid": "srgb:0.80,0.50,0.57,1.0"},
 "groups": [{"layers": [{"glass": false, "image-name": "loto.png", "name": "loto"}],
             "shadow": {"kind": "none", "opacity": 0}, "translucency": {"enabled": false, "value": 0}}],
 "supported-platforms": {"squares": ["macOS"]}}
J
if xcrun actool build/loto.icon --compile build/car --app-icon loto --platform macosx --target-device mac \
     --minimum-deployment-target 11.0 --output-partial-info-plist build/car/p.plist >build/actool.txt 2>&1 && [ -f build/car/Assets.car ]; then
  cp build/car/Assets.car "$app/Contents/Resources/"
  /usr/libexec/PlistBuddy -c "Add :CFBundleIconName string loto" "$app/Contents/Info.plist"
else
  echo "::warning::sin icono nuevo de macOS 26"; cat build/actool.txt
fi
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
mkdir dist/disco && ditto "$app" dist/disco/Agenda.app && ln -s /Applications dist/disco/Aplicaciones
for i in 1 2 3; do hdiutil create -volname Agenda -srcfolder dist/disco -ov -format UDZO -quiet dist/Agenda-Mac.dmg && break; sleep 5; done
rm -rf dist/disco
ls -l dist/Agenda-Mac.dmg; lipo -archs "$app/Contents/MacOS/Agenda"
