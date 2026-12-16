#!/usr/bin/env bash
# Entfernt „Theorie-Werkstatt“ (installiert mit install.sh).
# Deine Blätter und PDFs (Dokumente/Theorie-Werkstatt) werden NICHT gelöscht.
#
# Aufruf im Terminal:  bash deinstallieren.sh
#   bash deinstallieren.sh --alles   entfernt zusätzlich Einstellungen,
#                                    Zwischenspeicher und den heruntergeladenen Chromium
set -e
OS="$(uname)"
PORT=47130
ALLES=0
[ "$1" = "--alles" ] && ALLES=1

if [ "$OS" = "Darwin" ]; then
  APP="/Applications/Theorie-Werkstatt.app"
  OLD_APP="$HOME/Applications/Theorie-Werkstatt.app"
  CONFIG="$HOME/Library/Application Support/TheorieWerkstatt"
else
  SHARE="${XDG_DATA_HOME:-$HOME/.local/share}"
  CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}/theorie-werkstatt"
fi

echo "== Theorie-Werkstatt entfernen =="

if [ -f /usr/share/applications/theorie-werkstatt.desktop ] && command -v pacman >/dev/null 2>&1 \
   && pacman -Q theorie-werkstatt >/dev/null 2>&1; then
  echo "Hinweis: Die App ist auch als Paket installiert. Das Paket entfernst du mit:"
  echo "  sudo pacman -R theorie-werkstatt"
  echo
fi

# Laufende App beenden
if command -v python3 >/dev/null 2>&1; then
  python3 - "$PORT" "$CONFIG/zugang" <<'EOF' || true
import sys, urllib.request
headers = {"X-App": "1", "Content-Type": "application/json"}
try:  # Zugangsschlüssel der laufenden App (nur für den eigenen Benutzer lesbar)
    headers["X-App-Key"] = open(sys.argv[2], encoding="utf-8").read().strip()
except OSError:
    pass
try:
    req = urllib.request.Request(f"http://127.0.0.1:{sys.argv[1]}/api/quit", data=b"{}", method="POST", headers=headers)
    urllib.request.urlopen(req, timeout=2).read()
    print("Die laufende App wurde beendet.")
except Exception:
    pass
EOF
fi

if [ "$ALLES" = "0" ]; then
  printf "Auch Einstellungen und Chromium entfernen? [j/N] "
  read -r ANTWORT || ANTWORT=""
  case "$ANTWORT" in j|J|ja|Ja|JA) ALLES=1 ;; esac
fi

# Ort der Blätter merken, bevor die Einstellungen eventuell gelöscht werden
DATA=""
if [ -f "$CONFIG/settings.json" ] && command -v python3 >/dev/null 2>&1; then
  DATA="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("data_dir",""))' "$CONFIG/settings.json" 2>/dev/null || true)"
fi

if [ "$OS" = "Darwin" ]; then
  for A in "$APP" "$OLD_APP"; do
    [ -e "$A" ] || continue
    rm -rf "$A" 2>/dev/null || sudo rm -rf "$A"
    echo "Entfernt: $A"
  done
else
  rm -rf "$SHARE/theorie-werkstatt"
  rm -f "$HOME/.local/bin/theorie-werkstatt" \
        "$SHARE/applications/theorie-werkstatt.desktop" \
        "$SHARE/icons/hicolor/256x256/apps/theorie-werkstatt.png"
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q "$SHARE/applications" 2>/dev/null || true
  echo "Entfernt: Programm, Eintrag im Anwendungsmenü, Startbefehl"
fi

if [ "$ALLES" = "1" ]; then
  rm -rf "$CONFIG" && echo "Entfernt: Einstellungen und Chromium"
else
  echo "Behalten: Einstellungen ($CONFIG)"
fi

echo
echo "Deine Blätter und PDFs wurden nicht gelöscht:"
echo "  ${DATA:-Dokumente/Theorie-Werkstatt}"
echo "Fertig."
