#!/usr/bin/env python3
"""Führt die JS-Tests (tests/js/tests.html) in einem unsichtbaren Chromium aus.

Aufruf:  python3 tests/run_js_tests.py
Chromium: wie beim PDF-Export (eigener Pfad in THEORIE_BROWSER, sonst der von der App
geladene oder ein installierter Chromium-Browser).
"""

from __future__ import annotations

import json
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app import browser  # noqa: E402


def main() -> int:
    exe = browser.find_pdf_engine()
    if not exe:
        print("Kein Chromium gefunden (THEORIE_BROWSER setzen oder in der App „Chromium laden“).")
        return 2
    page = (ROOT / "tests" / "js" / "tests.html").as_uri()
    with tempfile.TemporaryDirectory(prefix="tw-tests-", ignore_cleanup_errors=True) as profile:
        pipe = browser._Pipe(exe, profile)
        try:
            target = pipe.call("Target.createTarget", {"url": "about:blank"})["targetId"]
            session = pipe.call("Target.attachToTarget", {"targetId": target, "flatten": True})["sessionId"]
            pipe.call("Runtime.enable", {}, session)
            pipe.call("Page.navigate", {"url": page}, session)
            deadline = time.time() + 120
            while True:
                res = pipe.call("Runtime.evaluate", {
                    "expression": "window.__testsDone ? JSON.stringify(window.__testResults) : (window.__loadError || '')",
                    "returnByValue": True}, session)
                value = res.get("result", {}).get("value") or ""
                if value.startswith("["):
                    results = json.loads(value)
                    break
                if value:
                    print("Fehler beim Laden:", value)
                    return 1
                if time.time() > deadline:
                    print("Die Tests sind nicht fertig geworden.")
                    return 1
                time.sleep(0.2)
        finally:
            pipe.close()
    failed = [r for r in results if not r["ok"]]
    for r in failed:
        print(f"✗ {r['name']}: {r['error']}")
    print(f"{len(results) - len(failed)} von {len(results)} JS-Tests bestanden.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
