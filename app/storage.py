"""Speicherung von Einstellungen, Arbeitsblättern und Vorlagen.

    <Datenordner>/blaetter/<id>.json    ein Arbeitsblatt (Bausteine, Einstellungen, Seed)
    <Datenordner>/vorlagen/<id>.json    eine Vorlage (Zusammenstellung ohne feste Aufgaben)
    <Datenordner>/PDF/                  ausgegebene PDFs
    <Datenordner>/Bilder/               einzelne Aufgaben als PNG oder JPG

Gelöschte Blätter und Vorlagen werden nicht sofort entfernt, sondern in
<Datenordner>/papierkorb/ verschoben.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import uuid
from datetime import datetime
from pathlib import Path

_lock = threading.Lock()

ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,80}$")


# ---------------------------------------------------------------- Ordner


_documents_cache: list = []


def _documents_dir() -> Path:
    """Dokumente-Ordner des Benutzers, wird nur einmal ermittelt (unter Linux wird dafür
    ein Hilfsprogramm gefragt)."""
    if not _documents_cache:
        _documents_cache.append(_find_documents_dir())
    return _documents_cache[0]


def _find_documents_dir() -> Path:
    home = Path.home()
    if sys.platform.startswith("linux"):
        try:
            out = subprocess.run(
                ["xdg-user-dir", "DOCUMENTS"], capture_output=True, text=True, timeout=3
            ).stdout.strip()
            if out and Path(out).is_dir() and Path(out) != home:
                return Path(out)
        except Exception:
            pass
        for name in ("Dokumente", "Documents"):
            if (home / name).is_dir():
                return home / name
    return home / "Documents"


def config_dir() -> Path:
    override = os.environ.get("THEORIE_CONFIG_DIR")
    if override:
        return Path(override)
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "TheorieWerkstatt"
    if sys.platform == "win32":
        base = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
        return Path(base) / "TheorieWerkstatt"
    base = os.environ.get("XDG_CONFIG_HOME") or str(Path.home() / ".config")
    return Path(base) / "theorie-werkstatt"


DEFAULT_SETTINGS = {
    "data_dir": "",  # leer = Standard (Dokumente/Theorie-Werkstatt)
    "export_dir": "",  # leer = <Datenordner>/PDF
    "image_dir": "",  # leer = <Datenordner>/Bilder (Einzelaufgaben als PNG/JPG)
    "browser_path": "",  # leer = automatisch suchen
    "update_auto": "1",  # beim Start nach neuen Versionen auf GitHub schauen
    "update_repo": "",  # anderes GitHub-Repository („Konto/Name“), leer = Standard
    "theme": "",  # Erscheinungsbild der App: "" = wie das System, "light", "dark"
    # Musiktheorie
    "octave_style": "",  # Oktavbezeichnungen: "" = Striche (c', c''), "hochzahlen" (c¹, c²)
    "chord_names": "",  # Akkordsymbole: "" = deutsch (H, B), "international" (B, Bb)
    # Gestaltung der Blätter
    "font_body": "",  # Schrift für Überschriften und Anweisungen (leer = Standard)
    "staff_size": "",  # Größe der Notensysteme in Prozent (leer = 100)
    "header_school": "",  # z. B. Name der Schule, erscheint klein oben rechts
    # Eigene Voreinstellungen je Klassenstufe (JSON, nur Abweichungen): {"7": {"noten": {...}}, ...}
    "level_presets": "",
}

BODY_FONTS = {"DM Sans", "Source Sans 3", "Open Sans", "Lato", "Nunito", "Atkinson Hyperlegible", "Andika",
              "Merriweather", "Lora", "Helvetica"}  # müssen zu FONTS in web/sheet.js passen
SIZE_LIMITS = {"staff_size": (70, 150)}


def _clean_setting(key: str, value: str) -> str:
    """Prüft Werte, die im Blatt landen: nur Bekanntes zulassen."""
    if key == "theme":
        return value if value in ("light", "dark") else ""
    if key == "octave_style":
        return value if value == "hochzahlen" else ""
    if key == "chord_names":
        return value if value == "international" else ""
    if key == "font_body":
        return value if value in BODY_FONTS else ""
    if key == "header_school":
        return " ".join(value.split())[:80]
    if key == "level_presets":
        return _clean_presets(value)
    if key in SIZE_LIMITS:
        try:
            num = float(value.replace(",", "."))
        except ValueError:
            return ""
        lo, hi = SIZE_LIMITS[key]
        return f"{round(min(hi, max(lo, num)) / 5) * 5:g}"
    return value


PRESET_LEVELS = {"standard"} | {str(g) for g in range(5, 14)}
PRESET_TYPES = {"noten", "intervalle", "akkorde", "rhythmus", "tonleitern", "kadenzen"}


def _clean_presets(value: str) -> str:
    """Nur bekannte Stufen und Aufgabentypen; die Werte prüft die App beim Einlesen (normalize)."""
    try:
        data = json.loads(value) if value else {}
    except ValueError:
        return ""
    if not isinstance(data, dict):
        return ""
    out = {}
    for level, types in data.items():
        if str(level) not in PRESET_LEVELS or not isinstance(types, dict):
            continue
        kept = {t: o for t, o in types.items() if t in PRESET_TYPES and isinstance(o, dict) and o}
        if kept:
            out[str(level)] = kept
    return json.dumps(out, ensure_ascii=False, separators=(",", ":")) if out else ""


_settings_cache: dict = {"key": None, "value": None}
_settings_lock = threading.RLock()  # zwei gleichzeitige Speichervorgänge dürfen sich nicht überschreiben


def load_settings() -> dict:
    """Liest die Einstellungen, aus dem Speicher, solange sich die Datei nicht geändert hat."""
    path = config_dir() / "settings.json"
    with _settings_lock:
        try:
            st = path.stat()
            key = (str(path), st.st_mtime_ns, st.st_size)
        except OSError:
            key = (str(path), None, None)
        if _settings_cache["key"] == key and _settings_cache["value"] is not None:
            return dict(_settings_cache["value"])
        settings = dict(DEFAULT_SETTINGS)
        if key[1] is not None:
            try:
                settings.update(json.loads(path.read_text("utf-8")))
            except Exception:
                pass
        _settings_cache.update(key=key, value=dict(settings))
        return settings


def save_settings(new: dict) -> dict:
    with _settings_lock:
        settings = load_settings()
        for key in DEFAULT_SETTINGS:
            if key in new and isinstance(new[key], str):
                limit = 200000 if key == "level_presets" else 20000
                settings[key] = _clean_setting(key, new[key].strip()[:limit])
        path = config_dir() / "settings.json"
        _private_dir(path.parent)
        tmp = path.with_suffix(".tmp")
        # Nur für den eigenen Benutzer lesbar
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(settings, ensure_ascii=False, indent=2))
        os.chmod(tmp, 0o600)
        tmp.replace(path)
        _settings_cache.update(key=None, value=None)
        return settings


def _private_dir(d: Path) -> None:
    d.mkdir(parents=True, exist_ok=True)
    try:
        os.chmod(d, 0o700)
    except OSError:
        pass


def secure_config() -> None:
    """Beim Start: Einstellungsordner und -datei nur für den eigenen Benutzer."""
    d = config_dir()
    if d.exists():
        _private_dir(d)
        f = d / "settings.json"
        try:
            if f.exists() and f.stat().st_mode & 0o077:
                os.chmod(f, 0o600)
        except OSError:
            pass


KINDS = ("blaetter", "vorlagen")  # Arten gespeicherter Dateien (Unterordner im Datenordner)


def data_dir() -> Path:
    custom = load_settings().get("data_dir")
    d = Path(custom).expanduser() if custom else _documents_dir() / "Theorie-Werkstatt"
    for kind in KINDS:
        (d / kind).mkdir(parents=True, exist_ok=True)
    return d


def export_dir() -> Path:
    custom = load_settings().get("export_dir")
    d = Path(custom).expanduser() if custom else data_dir() / "PDF"
    d.mkdir(parents=True, exist_ok=True)
    return d


def image_dir() -> Path:
    custom = load_settings().get("image_dir")
    d = Path(custom).expanduser() if custom else data_dir() / "Bilder"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _kind_dir(kind: str) -> Path:
    if kind not in KINDS:
        raise ValueError("Unbekannte Art")
    return data_dir() / kind


def _file(kind: str, item_id: str) -> Path:
    if not ID_RE.match(item_id or ""):
        raise ValueError("Ungültige ID")
    return _kind_dir(kind) / f"{item_id}.json"


# ---------------------------------------------------------------- Hilfen


def slugify(text: str) -> str:
    text = (text or "").lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        text = text.replace(a, b)
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text[:40] or "blatt"


def file_stem(text: str) -> str:
    """Lesbarer Dateiname (für PDFs und Bilder): Umlaute bleiben, Unerlaubtes wird ersetzt."""
    text = re.sub(r'[\\/:*?"<>|\x00-\x1f]+', " ", text or "")
    text = "_".join(text.split())
    return text[:60].strip("._") or "Blatt"


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _new_id(title: str) -> str:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    return f"{stamp}-{slugify(title)}-{uuid.uuid4().hex[:4]}"


def _write_json(path: Path, data: dict) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), "utf-8")
    tmp.replace(path)


# ---------------------------------------------------------------- Blätter und Vorlagen


_summary_cache: dict = {}
_summary_lock = threading.Lock()  # Blätter und Vorlagen werden gleichzeitig abgefragt


def _summary(item_id: str, data: dict) -> dict:
    blocks = data.get("blocks") if isinstance(data.get("blocks"), list) else []
    return {
        "id": item_id,
        "title": str(data.get("title", "")),
        "klasse": str(data.get("klasse", "") or "")[:40],
        "types": [str(b.get("type", "")) for b in blocks if isinstance(b, dict)][:20],
        "updated": str(data.get("updated", "")),
        "created": str(data.get("created", "")),
    }


def list_items(kind: str) -> list[dict]:
    """Übersicht aller Blätter bzw. Vorlagen. Unveränderte Dateien werden nicht erneut gelesen."""
    with _summary_lock:
        return _list_items(kind)


def _list_items(kind: str) -> list[dict]:
    result, seen = [], set()
    for f in _kind_dir(kind).glob("*.json"):
        if not ID_RE.match(f.stem):
            continue
        try:
            st = f.stat()
        except OSError:
            continue
        key = str(f)
        seen.add(key)
        hit = _summary_cache.get(key)
        if hit and hit[0] == (st.st_mtime_ns, st.st_size):
            result.append(dict(hit[1]))
            continue
        try:
            data = json.loads(f.read_text("utf-8"))
        except Exception:
            continue
        summary = _summary(f.stem, data if isinstance(data, dict) else {})
        _summary_cache[key] = ((st.st_mtime_ns, st.st_size), summary)
        result.append(dict(summary))
    for key in [k for k in _summary_cache if k.startswith(str(_kind_dir(kind)))]:
        if key not in seen:
            del _summary_cache[key]
    result.sort(key=lambda s: s["updated"], reverse=True)
    return result


def load_item(kind: str, item_id: str) -> dict:
    data = json.loads(_file(kind, item_id).read_text("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Die Datei ist beschädigt.")
    data["id"] = item_id
    return data


def save_item(kind: str, data: dict) -> dict:
    if not isinstance(data, dict):
        raise ValueError("Ungültige Daten")
    with _lock:
        item_id = data.get("id")
        if item_id:
            path = _file(kind, str(item_id))
            # Ein gelöschtes Blatt darf nicht durch ein verspätetes Speichern zurückkehren
            if not path.is_file():
                raise ValueError("Dieses Blatt wurde gelöscht." if kind == "blaetter" else "Diese Vorlage wurde gelöscht.")
        else:
            item_id = _new_id(str(data.get("title") or ""))
            path = _file(kind, item_id)
        data["id"] = item_id
        data.setdefault("created", _now())
        data["updated"] = _now()
        _write_json(path, data)
        return data


def duplicate_item(kind: str, item_id: str) -> dict:
    data = load_item(kind, item_id)
    data.pop("id", None)
    data.pop("created", None)
    data["title"] = (str(data.get("title") or "Ohne Titel")) + " (Kopie)"
    return save_item(kind, data)


def trash_dir() -> Path:
    return data_dir() / "papierkorb"


def delete_item(kind: str, item_id: str) -> str:
    """Verschiebt die Datei in den Papierkorb. Gibt den Namen des Eintrags dort zurück."""
    src = _file(kind, item_id)
    with _lock:
        if not src.exists():
            return ""
        trash = trash_dir()
        trash.mkdir(exist_ok=True)
        name = f"{kind}--{item_id}-{uuid.uuid4().hex[:4]}"
        target = trash / f"{name}.json"
        shutil.move(str(src), str(target))
        try:
            os.utime(target)  # Zeitpunkt des Löschens
        except OSError:
            pass
        return name


TRASH_RE = re.compile(r"^(blaetter|vorlagen)--([a-z0-9][a-z0-9-]{0,80})-[0-9a-f]{4}$")


def _trash_entry(name: str) -> tuple[Path, str, str]:
    m = TRASH_RE.match(name or "")
    if not m:
        raise ValueError("Ungültiger Eintrag im Papierkorb")
    path = trash_dir() / f"{name}.json"
    if not path.is_file():
        raise ValueError("Dieser Eintrag liegt nicht mehr im Papierkorb.")
    return path, m.group(1), m.group(2)


def list_trash() -> list[dict]:
    """Gelöschte Blätter und Vorlagen, zuletzt gelöschte zuerst."""
    result = []
    trash = trash_dir()
    if not trash.is_dir():
        return result
    for f in trash.glob("*.json"):
        m = TRASH_RE.match(f.stem)
        if not m:
            continue
        try:
            data = json.loads(f.read_text("utf-8"))
            deleted = datetime.fromtimestamp(f.stat().st_mtime).isoformat(timespec="seconds")
        except Exception:
            continue
        result.append({"name": f.stem, "kind": m.group(1), "title": str(data.get("title", "")), "deleted": deleted})
    result.sort(key=lambda s: s["deleted"], reverse=True)
    return result


def restore_item(name: str) -> dict:
    """Holt ein Blatt oder eine Vorlage aus dem Papierkorb zurück."""
    with _lock:
        src, kind, item_id = _trash_entry(name)
        if _file(kind, item_id).exists():
            item_id = _new_id(json.loads(src.read_text("utf-8")).get("title", ""))
        shutil.move(str(src), str(_file(kind, item_id)))
    return {**load_item(kind, item_id), "kind": kind}


def purge_trash(name: str = "") -> int:
    """Löscht einen Eintrag (oder mit leerem Namen alle) endgültig. Gibt die Anzahl zurück."""
    with _lock:
        if name:
            _trash_entry(name)[0].unlink()
            return 1
        count = 0
        trash = trash_dir()
        for f in list(trash.glob("*.json")) if trash.is_dir() else []:
            if TRASH_RE.match(f.stem):
                f.unlink(missing_ok=True)
                count += 1
        return count


# ---------------------------------------------------------------- Bilder einzelner Aufgaben


def free_path(folder: Path, stem: str, ext: str, overwrite: str) -> tuple[Path, bool]:
    """Zielpfad für eine Ausgabe. Gibt es die Datei schon, entscheidet ``overwrite``:
    "ask" = (Pfad, True) zurückgeben, damit nachgefragt wird, "replace" = ersetzen,
    "new" = neuen Namen mit Nummer wählen."""
    target = folder / f"{stem}{ext}"
    if target.exists():
        if overwrite == "new":
            n = 2
            while (folder / f"{stem}_{n}{ext}").exists():
                n += 1
            return folder / f"{stem}_{n}{ext}", False
        if overwrite != "replace":
            return target, True
    return target, False


# ---------------------------------------------------------------- Protokoll und Ordner


def log_file() -> Path:
    return config_dir() / "protokoll.txt"


def _redact(text: str) -> str:
    """Zugangsdaten tauchen nie im Protokoll auf (es soll weitergegeben werden können)."""
    return re.sub(r"(?i)(key=|token=|secret=|bearer\s+|x-api-key:\s*)[^\s&\"']+", r"\1•••", text)


def log(source: str, message: str) -> None:
    """Schreibt Fehler in ein Protokoll, das man bei Problemen weitergeben kann."""
    try:
        path = log_file()
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and path.stat().st_size > 1_000_000:
            text = path.read_text("utf-8", errors="replace")
            path.write_text(text[-500_000:], "utf-8")
        with open(path, "a", encoding="utf-8") as f:
            f.write(f"[{_now()}] {source}: {_redact(message.strip())}\n")
    except Exception:
        pass


def open_folder(path: Path) -> None:
    path = Path(path)
    if not path.is_dir():  # nur Ordner öffnen, niemals Dateien oder Programme
        raise ValueError("Ordner nicht gefunden")
    if sys.platform == "darwin":
        subprocess.Popen(["open", str(path)])
    elif sys.platform == "win32":
        os.startfile(str(path))
    else:
        subprocess.Popen(["xdg-open", str(path)])
