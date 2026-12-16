#!/usr/bin/env python3
"""Lädt eine Seite im unsichtbaren Chromium und speichert ein Bildschirmfoto (zum Prüfen der Darstellung).

Aufruf:  python3 tests/screenshot.py <Datei oder URL> <ziel.png> [Breite] [Höhe] [Ausschnitt-y] [Ausschnitt-Höhe]
Die Seite meldet sich mit window.__shotReady = true fertig (oder nach 3 Sekunden).
Umgebungsvariable SHOT_STEPS: JSON-Liste mit JavaScript-Schnipseln, die danach nacheinander
(mit kurzer Pause) ausgeführt werden, z. B. Klicks. Fehler der Seite erscheinen im Log.
"""

from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app import browser  # noqa: E402


def main() -> int:
    src, target = sys.argv[1], Path(sys.argv[2])
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 900
    height = int(sys.argv[4]) if len(sys.argv) > 4 else 1200
    clip_y = int(sys.argv[5]) if len(sys.argv) > 5 else None
    clip_h = int(sys.argv[6]) if len(sys.argv) > 6 else 1150
    url = src if "://" in src else Path(src).resolve().as_uri()
    exe = browser.find_pdf_engine()
    if not exe:
        print("Kein Chromium gefunden.")
        return 2
    with tempfile.TemporaryDirectory(prefix="tw-shot-", ignore_cleanup_errors=True) as profile:
        pipe = browser._Pipe(exe, profile)
        try:
            tid = pipe.call("Target.createTarget", {"url": "about:blank"})["targetId"]
            s = pipe.call("Target.attachToTarget", {"targetId": tid, "flatten": True})["sessionId"]
            pipe.call("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False}, s)
            pipe.call("Page.enable", {}, s)
            pipe.call("Page.addScriptToEvaluateOnNewDocument", {"source": (
                "window.__log = window.__log || [];"
                "addEventListener('error', (e) => window.__log.push('Fehler: ' + e.message));"
                "addEventListener('unhandledrejection', (e) => window.__log.push('Fehler: ' + (e.reason && e.reason.message || e.reason)));")}, s)
            pipe.call("Page.navigate", {"url": url}, s)
            deadline = time.time() + 15
            started = time.time()
            while time.time() < deadline:
                v = pipe.call("Runtime.evaluate", {"expression": "window.__shotReady === true ? 'ok' : (window.__shotError || '')", "returnByValue": True}, s)
                val = v.get("result", {}).get("value") or ""
                if val == "ok":
                    break
                if val:
                    print("Fehler:", val)
                    break
                if time.time() - started > 3 and "demo.html" not in src:
                    break  # Seite ohne Fertigmeldung
                time.sleep(0.2)
            for step in json.loads(os.environ.get("SHOT_STEPS") or "[]"):
                pipe.call("Runtime.evaluate", {"expression": step, "awaitPromise": True}, s)
                time.sleep(1.5)
            log = pipe.call("Runtime.evaluate", {"expression": "JSON.stringify(window.__log || [])", "returnByValue": True}, s)
            print("Log:", log.get("result", {}).get("value"))
            params = {"format": "png", "captureBeyondViewport": True}
            if clip_y is not None:
                params["clip"] = {"x": 0, "y": clip_y, "width": width, "height": clip_h, "scale": 1}
            shot = pipe.call("Page.captureScreenshot", params, s)
        finally:
            pipe.close()
    target.write_bytes(base64.b64decode(shot["data"]))
    print("gespeichert:", target)
    return 0


if __name__ == "__main__":
    sys.exit(main())
