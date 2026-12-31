#!/usr/bin/env bash
# Build every model and texture, or just the ones named:  blender/run.sh classic350 surfaces
# The leaf sheets come first: the trees are made from them. Set BLENDER if blender is not on PATH.
cd "$(dirname "$0")" || exit 1
B="${BLENDER:-blender}"; command -v "$B" >/dev/null || B="/e/Program Files/blender.exe"
run() { "$B" --background --factory-startup --python "$1.py" -- "${@:2}" 2>&1 | grep -E "^KIT|Error|rror:|line [0-9]+|OVER|over budget" | sed "s/^/[$1] /"; }
if [ $# -eq 0 ]; then
  run foliage & run south_foliage & wait
  set -- $(ls *.py | grep -vE 'helpers|bikekit|texkit|tools|foliage' | sed 's/\.py//')
fi
# Arguments after -- go to a single script, for example:  blender/run.sh surfaces -- rock bark
if [ "$2" = "--" ]; then run "$1" "${@:3}"; exit; fi
for s in "$@"; do run "$s" & done; wait
