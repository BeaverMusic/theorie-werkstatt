# Theorie-Werkstatt

Eine App für den Musikunterricht: Sie erstellt Arbeitsblätter zur Musiktheorie
(DIN A4) mit passendem Lösungsblatt, auf Wunsch in mehreren Gruppen (A, B, …).

- **Noten** lesen und schreiben, im Violin-, Bass- und Bratschenschlüssel, mit oder
  ohne Vorzeichen, Tonbereich einstellbar
- **Intervalle** bestimmen und notieren, grob (Terz, Sexte) oder genau (groß,
  klein, rein, vermindert, übermäßig), auf- und abwärts, melodisch und harmonisch
- **Drei- und Vierklänge** bestimmen und notieren, mit Umkehrungen, als
  Akkordart, Akkordsymbol, Stufe oder Funktion
- **Rhythmus**: Takte auffüllen, Taktstriche setzen, Taktart bestimmen, in allen
  gängigen Taktarten
- **Tonleitern** notieren und bestimmen: Dur, Moll natürlich, harmonisch und
  melodisch, mit Ganz- und Halbtonschritten in der Lösung
- Notenschrift wahlweise klassisch oder im Jazz-Stil (Petaluma)

Jedes Blatt trägt einen kurzen **Blattcode**, mit dem es sich genau so wieder
erzeugen lässt. Einzelne Aufgaben lassen sich als Bild (PNG oder JPG) speichern,
etwa für Klassenarbeiten in Word.

## Herunterladen

Unter **[Releases](../../releases/latest)**:

- **Mac:** `Theorie-Werkstatt-<Version>.dmg` öffnen und die App doppelklicken, sie
  kopiert sich selbst nach „Programme“. Beim ersten Öffnen eventuell unter
  Systemeinstellungen → Datenschutz & Sicherheit „Dennoch öffnen“ wählen.
- **Linux (z. B. CachyOS/Arch):** `theorie-werkstatt-<Version>.zip` entpacken und im
  Ordner `bash install.sh` ausführen.
- **Windows 10/11:** `Theorie-Werkstatt-<Version>-Setup.exe` ausführen. Meldet Windows
  „Der Computer wurde durch Windows geschützt“: „Weitere Informationen“ → „Trotzdem ausführen“.

Installierte Apps melden neue Versionen selbst und spielen sie auf Wunsch ein.

## Gut zu wissen

- Läuft auf dem eigenen Rechner und braucht nur Python 3. Auf dem Mac installiert
  die App es bei Bedarf, unter Windows ist es im Installationsprogramm dabei.
- Die App antwortet nur ihrem eigenen Fenster. Noten und Schriften liegen bei,
  aus dem Internet wird nichts geladen (außer der Suche nach Updates).
- Ausführliche Anleitung: [LIESMICH.md](LIESMICH.md) · Änderungen: [NEUERUNGEN.md](NEUERUNGEN.md)

## Lizenz

Copyright © 2026 BeaverMusic

Lizenziert unter der **European Union Public Licence (EUPL) v. 1.2**, siehe
[LICENSE](LICENSE). Die App darf genutzt, verändert und weitergegeben werden;
wer veränderte Fassungen weitergibt, muss deren Quellcode ebenfalls unter der
EUPL (oder einer der darin genannten verträglichen Lizenzen) bereitstellen.
Die EUPL gibt es in allen EU-Amtssprachen mit gleicher Gültigkeit, auch auf
Deutsch: <https://interoperable-europe.ec.europa.eu/collection/eupl/eupl-text-eupl-12>

Enthaltener fremder Code: VexFlow 5 (Notensatz, `web/vendor/vexflow`) steht unter
der MIT-Lizenz, die mitgelieferten Notenschriften Bravura, Academico, Petaluma und Petaluma Script unter der
SIL Open Font License 1.1 (Lizenztexte im selben Ordner). Die Schriften in
`web/fonts` stehen unter der SIL Open Font License 1.1 (siehe `web/fonts/LIZENZ.txt`).
