#!/bin/bash
set -eu
set -o pipefail
cd /tmp
mkdir volume
unzip -q "/in/Paperday-Mac-$1.zip" -d volume
cd volume
chmod +x Paperday.app/Contents/Resources/app/ai/sherpa-onnx-darwin-*/*.{dylib,node}
rcodesign sign Paperday.app > /tmp/sign.log 2>&1 || { tail -40 /tmp/sign.log;exit 1; }
tail -4 /tmp/sign.log
rcodesign print-signature-info Paperday.app/Contents/MacOS/Electron >/tmp/signature.txt
head -16 /tmp/signature.txt
cd ..
python3 /src/image.py "$2"
fsck.hfsplus -fn disk.hfs
dmg dmg disk.hfs output.dmg >/tmp/convert.log 2>&1 || { tail -12 /tmp/convert.log;exit 1; }
dmg2img -s output.dmg checked.hfs >/tmp/check.log 2>&1
cmp disk.hfs checked.hfs
7z t output.dmg >/tmp/archive.log || { tail -25 /tmp/archive.log;exit 1; }
7z l output.dmg | grep -E 'Applications$|/Contents/MacOS/Electron$'
cp output.dmg "/out/Paperday-$2-Mac-$1.dmg"
echo "DMG $1 complete"
