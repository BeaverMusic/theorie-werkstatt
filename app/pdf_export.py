"""PDF-Export über den installierten Chromium-Browser (unsichtbar).

Die Druckseite (web/print.html) erzeugt das Blatt mit demselben Programmcode wie die
Vorschau im Editor und aus demselben Seed. Dadurch sieht das PDF genau wie die Vorschau aus.
"""

from __future__ import annotations

import re
import threading
from urllib.parse import quote

from . import browser, chromium, storage, zugang

_lock = threading.Lock()

A4_MM = (210, 297)
# Ein Teil: Gruppe (A–F) und ob es das Lösungsblatt ist, z. B. "A", "A-L", "B", "B-L"
PART_RE = re.compile(r"^[A-F](-L)?$")


def export(base_url: str, sheet_id: str, parts: list[str], name: str, overwrite: str = "ask") -> dict:
    """Erstellt ein PDF aus einem oder mehreren Teilen eines Blatts (Arbeitsblatt, Lösung,
    Gruppen). Gibt es die Datei schon, entscheidet ``overwrite``: "ask" = nichts tun und
    nachfragen lassen, "replace" = ersetzen, "new" = neuer Name."""
    parts = [p for p in parts if PART_RE.match(p)][:12]
    if not parts:
        raise ValueError("Nichts zum Ausgeben ausgewählt")
    sheet = storage.load_item("blaetter", sheet_id)  # prüft auch, ob es das Blatt gibt
    stem = storage.file_stem(name or sheet.get("title") or "Arbeitsblatt")
    target, exists = storage.free_path(storage.export_dir(), stem, ".pdf", overwrite)
    if exists:
        return {"exists": True, "name": target.name}

    url = f"{base_url}/print.html?id={quote(sheet_id)}&parts={quote(','.join(parts))}"
    with _lock:
        # Der unsichtbare Browser weist sich mit dem Zugangsschlüssel aus (als Kopfzeile,
        # nicht in der Adresse, die wäre in der Prozessliste sichtbar).
        browser.print_pdf(url, target, *A4_MM, headers={"X-App-Key": zugang.current_key()})
    return {"path": str(target), "name": target.name}


def image(base_url: str, sheet_id: str, block: int, group: str, solution: bool, fmt: str,
          name: str, overwrite: str = "ask", heading: bool = True) -> dict:
    """Speichert einen Baustein eines Blatts als Bild (300 dpi) für Word und Co."""
    if not re.fullmatch(r"[A-F]", group or ""):
        raise ValueError("Ungültige Gruppe")
    fmt = "jpeg" if fmt in ("jpg", "jpeg") else "png"
    sheet = storage.load_item("blaetter", sheet_id)
    blocks = sheet.get("blocks") or []
    if not (0 <= block < len(blocks)):
        raise ValueError("Diese Aufgabe gibt es auf dem Blatt nicht mehr.")
    stem = storage.file_stem(name or "Aufgabe")
    target, exists = storage.free_path(storage.image_dir(), stem, ".jpg" if fmt == "jpeg" else ".png", overwrite)
    if exists:
        return {"exists": True, "name": target.name}
    url = (f"{base_url}/print.html?id={quote(sheet_id)}&block={block}&parts={group}{'-L' if solution else ''}"
           f"&head={1 if heading else 0}")
    with _lock:
        data = browser.capture_image(url, fmt, 300, headers={"X-App-Key": zugang.current_key()})
    tmp = target.with_name(target.name + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(target)
    return {"path": str(target), "name": target.name}


def refresh_chromium() -> str:
    """Lädt den aktuellen Chromium für den PDF-Export; alte Versionen werden erst
    entfernt, wenn gerade kein PDF entsteht."""
    exe = chromium.download(show=False, cleanup=False)
    with _lock:
        chromium.cleanup_old(exe)
    return exe
