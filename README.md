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
- **Kadenzen** notieren und bestimmen: als Dreiklänge oder vierstimmig mit
  Stimmführungsregeln (Klavier- oder Chorsatz), in Dur und Moll, mit
  Funktionen oder Stufen
- Notenschrift wahlweise klassisch oder im Jazz-Stil (Petaluma)

Jedes Blatt trägt einen kurzen **Blattcode**, mit dem es sich genau so wieder
erzeugen lässt. Einzelne Aufgaben lassen sich als Bild (PNG oder JPG) speichern,
etwa für Klassenarbeiten in Word.

## Kadenzen

- **Grundstellung:** Alle Akkorde stehen in Grundstellung, der Bass hat immer den
  Grundton. Moll steht immer mit Dur-Dominante (harmonisches Moll, Leitton erhöht).
  T – Sp – D – T und der Trugschluss gibt es nur in Dur.
- **Regeln der Lösung:** Der vierstimmige Satz entsteht durch eine Suche über alle
  erlaubten Lagen; gewählt wird der Satz mit den kürzesten Wegen, gemeinsame Töne
  bleiben liegen. Verboten sind Quint- und Oktavparallelen (auch in Gegenbewegung),
  verdeckte Quinten und Oktaven zwischen Sopran und Bass bei Sprung im Sopran,
  Stimmkreuzungen, übermäßige Sekunden und Tritonus-Sprünge. Der Leitton steigt
  zum Grundton, die Septime des D⁷ geht schrittweise abwärts. Im Trugschluss ist die
  Terz der Tp verdoppelt. Jede Lösung wird vor dem Anzeigen nach denselben Regeln
  geprüft.
- **D⁷:** Entweder vollständig mit Auflösung in eine Tonika ohne Quinte (dreifacher
  Grundton) oder ohne Quinte mit Auflösung in eine vollständige Tonika. Der D⁷ steht
  nur direkt vor der Tonika, nicht im Trugschluss.
- **Sp:** Verdopplung der Terz oder des Grundtons, wählbar.
- **Nicht jede Kombination ist in enger Lage möglich.** Ein vollständiger D⁷ lässt
  sich nur dann ohne Parallelen und ohne zwei Stimmen auf demselben Ton auflösen,
  wenn seine Terz oben liegt. Mit fester Anfangslage geht deshalb z. B. die
  Grundkadenz mit vollständigem D⁷ in Quintlage nicht, ebenso der Trugschluss in
  Quintlage; mit Sp (Terz verdoppelt) und vollständigem D⁷ geht der Klaviersatz in
  keiner Anfangslage. Bei solchen Einstellungen nimmt das Programm eine andere der
  gewählten Kadenzen, eine andere Tonart oder – bei zufälliger Anfangslage – eine
  andere Lage. Eine gewählte Kadenz kann in einer bestimmten Lage also nie
  vorkommen. Geht gar nichts, erklärt eine Meldung im Editor, was sich ändern lässt
  (andere Anfangslage, „D⁷ ohne Quinte“, andere Verdopplung, weitere Kadenzen).
- **Kein Einklang:** Zwei Stimmen auf demselben Ton sind ausgeschlossen, auch im
  Chorsatz. Damit fällt auch die Auflösung des vollständigen D⁷ in Terzlage weg, bei
  der zwei Stimmen auf demselben Grundton landen.
- **Chorsatz:** ganze Noten, zwei Stimmen je System (Sopran/Alt, Tenor/Bass), ohne
  Notenhälse. Die Stimmen unterscheiden sich nur durch die Tonhöhe. Der Tenor liegt
  möglichst um a, damit im Bassschlüssel wenige Hilfslinien nötig sind.
- **Beispiellösungen:** Ist die Oktave oder die Anfangslage nicht vorgegeben, sind
  mehrere Lösungen richtig. Das Lösungsblatt zeigt dann eine davon mit dem Hinweis
  „Beispiellösung – auch in anderer Oktave richtig“ bzw. „… andere Lagen sind auch
  richtig“. Ist der erste Akkord vorgegeben, ist die Lösung eindeutig.
- **Doppeldominante:** Für den vierstimmigen Satz gibt es dafür noch keine sicheren
  Regeln. Die Aufgabe wird erzeugt, im Lösungsblatt steht „Lösung durch die
  Lehrkraft“. Als Dreiklänge (ohne Stimmführung) hat sie eine normale Lösung. Beim
  Bestimmen im vierstimmigen Satz kommt sie nicht vor.
- **Beschriftung:** Funktionen (T, S, D, D⁷, Sp, Tp, DD; in Moll t und s klein) oder
  Stufen (I, IV, V, V⁷, ii, vi, V/V; Moll- und verminderte Akkorde klein). Die
  Lösung nennt zusätzlich die Akkorde (z. B. G, Am, D7), liegende Töne sind
  gestrichelt verbunden.
- **Voreinstellungen je Klassenstufe:** Klasse 5–7 Grundkadenz als Dreiklänge,
  Klasse 8–9 mit vorgegebenem Bass und T – D – T / T – S – T, Klasse 10 vierstimmig
  auch in Moll, Klasse 11–13 zusätzlich Sp, Trugschluss und D⁷.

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
