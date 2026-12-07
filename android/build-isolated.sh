#!/usr/bin/env bash
set -euo pipefail
umask 077
variant="${1:-owner}"
case "$variant" in
  owner) port="${SISYPHUS_ANDROID_PORT:-18089}";  output_name=sisyphus-android-2.9;;
  fixture) port="${SISYPHUS_FIXTURE_PORT:-18090}";  output_name=sisyphus-android-2.9-fixture;;
  *) echo 'Expected owner or fixture' >&2; exit 2;;
esac
repo="$(cd "$(dirname "$0")/.." && pwd)"
export JAVA_HOME="${SISYPHUS_JAVA_HOME:?Set JDK directory}"
export PATH="$JAVA_HOME/bin:$PATH"
build_tools="${SISYPHUS_ANDROID_BUILD_TOOLS:?Set Android build-tools directory}"
platform="${SISYPHUS_ANDROID_PLATFORM:?Set Android platform jar}"
signed="${SISYPHUS_ANDROID_OUTPUT:?Set private output directory}"
mkdir -p "$signed"
key="${SISYPHUS_ANDROID_KEY:?Set dedicated QA signing key path}"
key_file="${SISYPHUS_ANDROID_KEY_PASSWORD_FILE:?Set signing password file path}"
work="$(mktemp -d "$signed/build.XXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work"/{classes,dex,res,assets/next}
cp -r "$repo/android/src/res/." "$work/res/"
cd "$repo"
for item in '/ home' '/capture capture'; do
  read -r path asset <<< "$item"
  curl -fsS "http://127.0.0.1:$port$path" > "$work/assets/next/$asset.html"
done
cp "$repo/android/src/AndroidManifest.xml" "$work/AndroidManifest.xml"
cp "$repo/android/src/java/org/sisyphus/NextActivity.java" "$work/NextActivity.java"
sed -i "s/18089/$port/g" "$work/NextActivity.java"
if [[ "$variant" = fixture ]]; then
  sed -i -e 's/org.sisyphus.app.next/org.sisyphus.app.next.fixture/' -e 's/android:label="Sisyphus"/android:label="Sisyphus 测试数据"/' "$work/AndroidManifest.xml"
  sed -i -e "s/18089/$port/g" -e '/web = new WebView(this);/a\        WebView.setWebContentsDebuggingEnabled(true);' "$work/NextActivity.java"
fi
"$build_tools/aapt2" compile --dir "$work/res" -o "$work/compiled.zip"
"$build_tools/aapt2" link -I "$platform" --manifest "$work/AndroidManifest.xml" -A "$work/assets" -o "$work/base.apk" "$work/compiled.zip"
javac -encoding UTF-8 --release 8 -classpath "$platform" -d "$work/classes" "$work/NextActivity.java"
jar cf "$work/classes.jar" -C "$work/classes" .
"$build_tools/d8" --release --min-api 26 --lib "$platform" --output "$work/dex" "$work/classes.jar"
python3 - "$work" <<'PY'
from pathlib import Path
from zipfile import ZipFile
from sys import argv
work = Path(argv[1])
with ZipFile(work / 'base.apk', 'a') as apk:
    for dex in sorted((work / 'dex').glob('classes*.dex')):
        apk.write(dex, dex.name)
PY
"$build_tools/zipalign" -f -p 4 "$work/base.apk" "$work/aligned.apk"
"$build_tools/apksigner" sign --ks "$key" --ks-key-alias sisyphus-isolated --ks-pass "file:$key_file" --out "$work/signed.apk" "$work/aligned.apk"
"$build_tools/apksigner" verify --verbose "$work/signed.apk"
"$build_tools/aapt2" dump badging "$work/signed.apk" | sed -n '1,8p'
install -m 600 "$work/signed.apk" "$signed/$output_name.apk"
sha256sum "$signed/$output_name.apk"
