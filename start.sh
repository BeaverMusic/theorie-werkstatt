#!/usr/bin/env bash
# Startet „Theorie-Werkstatt“.  Mit  ./start.sh --browser  als Tab im Standardbrowser.
cd "$(dirname "$0")"
exec python3 theorie_werkstatt.py "$@"
