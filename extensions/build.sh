#!/bin/sh
# Rebuilds every extensions/<name>/<name>.zip from its src/ folder.
# After changing an extension: bump "version" in its src/manifest.json (grand change +1.0.0, major +0.1.0,
# minor +0.0.1, the rule from RTS), add a line to its src/CHANGELOG.md, run this, then update extensions.json.
cd "$(dirname "$0")" || exit 1
for dir in */; do
  name=${dir%/}
  [ -d "$name/src" ] || continue
  rm -f "./$name/$name.zip"
  (cd "$name/src" && zip -q -r -X "../$name.zip" . -x '.*')
  echo "built $name/$name.zip"
done
