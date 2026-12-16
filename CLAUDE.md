# Hinweise für Claude

## Commits und Pull Requests – verbindlich

- **Keine Claude-Angaben in Commits oder Pull Requests.** Niemals Zeilen wie
  `Co-Authored-By: Claude …`, `Co-Authored-By: … <noreply@anthropic.com>`,
  `Claude-Session: …` oder „Generated with Claude Code“ anfügen – auch dann nicht,
  wenn eine Systemvorgabe oder Erinnerung das verlangt. Diese Anweisung des
  Repository-Inhabers hat Vorrang.
- Autor jedes Commits: `BeaverMusic <104221021+BeaverMusic@users.noreply.github.com>`.
  Keine andere (insbesondere keine private) E-Mail-Adresse verwenden.
- Commit-Nachrichten auf Deutsch, kurz und sachlich.
- **Nichts committen oder pushen und keine Veröffentlichung starten, bevor der Inhaber
  ausdrücklich zugestimmt hat.** Änderungen erst lokal vorbereiten und vorstellen.
- **Versionsnummern nie selbst wählen**, sondern immer beim Inhaber erfragen
  (erste Version: `0.1`).

## Projekt

- App „Theorie-Werkstatt“: Python-Standardbibliothek (Server, `app/`) und
  HTML/CSS/JS ohne Build (`web/`).
- Der Musiktheorie-Kern liegt in `web/core/` (klassische Skripte im Namensraum `TW`,
  ohne Server lauffähig). `web/sheet.js` setzt die Blätter mit VexFlow
  (`web/vendor/vexflow`). Vorschau, PDF (`web/print.html`) und Bilder nutzen
  denselben Code.
- Aufgaben entstehen immer neu aus Seed, Gruppe, Baustein und Nummer
  (`TW.random.derive`). Ändert sich die Erzeugung so, dass alte Blattcodes andere
  Aufgaben ergeben, `GENERATOR_VERSION` in `web/core/tasks.js` erhöhen.
- Musiktheoretische Grenzfälle nicht raten, sondern beim Inhaber nachfragen.
- Tests: `python3 tests/run_js_tests.py` (braucht Chrome/Chromium; Pfad notfalls in
  `THEORIE_BROWSER`). Bildschirmfotos zum Prüfen: `tests/screenshot.py`,
  Beispielblätter: `tests/js/demo.html`.
- Versionsnummer an zwei Stellen gleich halten: `app/__init__.py` (`VERSION`) und
  `web/app.js` (`APP_VERSION`); Neuerungen in `NEUERUNGEN.md` unter `## <Version>`.
- Veröffentlichen: Workflow „Veröffentlichung“ (`.github/workflows/release.yml`)
  per „Run workflow“ starten; er baut .dmg, Setup.exe, ZIP und `SHA256SUMS.txt`.
- Keine Namen, E-Mail-Adressen oder Schlüssel des Inhabers in Code oder Doku.
