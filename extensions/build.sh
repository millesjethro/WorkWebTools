#!/bin/sh
# Rebuilds every extensions/<name>/<name>.zip from its src/ folder.
# After changing an extension: bump "version" in its src/manifest.json, run this, then update extensions.json.
# Keep the "key" line in each manifest.json as it is: it fixes the extension ID on every install.
cd "$(dirname "$0")" || exit 1
for dir in */; do
  name=${dir%/}
  [ -d "$name/src" ] || continue
  rm -f "./$name/$name.zip"
  (cd "$name/src" && zip -q -r -X "../$name.zip" . -x '.*')
  echo "built $name/$name.zip"
done
