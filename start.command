#!/usr/bin/env bash
# macOS: Startet die App, ohne dass das Terminal-Fenster offen bleiben muss.
# (Bequemer: die App „Theorie-Werkstatt“ im Ordner „Programme“ bzw. Cmd+Leertaste.)
APP="/Applications/Theorie-Werkstatt.app"
[ -d "$APP" ] || APP="$HOME/Applications/Theorie-Werkstatt.app"
if [ -d "$APP" ]; then
  open "$APP"
else
  cd "$(dirname "$0")" && nohup python3 theorie_werkstatt.py >/dev/null 2>&1 &
fi
echo "Theorie-Werkstatt wird gestartet – dieses Fenster kann geschlossen werden."
exit 0
