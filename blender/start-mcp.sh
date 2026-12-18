#!/bin/sh
set -eu
if /usr/sbin/lsof -nP -iTCP:9876 -sTCP:LISTEN; then
  echo "Port 9876 sudah dipakai. Periksa sesi Blender yang aktif."
  exit 0
fi
cd "$(dirname "$0")"
open -n -a Blender --args --factory-startup --online-mode "$PWD/scenes/probe.blend" --python-expr 'import addon_utils; addon_utils.enable("bl_ext.user_default.mcp", default_set=True, persistent=True)'

