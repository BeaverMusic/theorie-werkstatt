# Theorie-Werkstatt

Erstellt Arbeitsblätter zur Musiktheorie (DIN A4) mit Lösungsblatt: Noten lesen und
schreiben, Intervalle, Drei- und Vierklänge, Rhythmus, Tonleitern und Kadenzen.

Stand: **Version 0.3**. Enthalten sind Editor mit Live-Vorschau, sechs Aufgabentypen
mit vielen Einstellungen, Voreinstellungen je Klassenstufe (5–13), Gruppen A–F, PDF-Export,
Bilder einzelner Aufgaben, Vorlagen, Blattcodes sowie Installation, Update und
Deinstallation für macOS, Windows und Arch Linux.

---

## Installation

Die App braucht nur **Python 3.10 oder neuer**, ohne Zusatzpakete.

Für PDFs und Bilder nutzt sie einen unsichtbaren Chromium:

- Ist **Chrome, Chromium, Edge, Brave oder Vivaldi** installiert, nutzt sie
  diesen und lädt nichts herunter. Die App öffnet sich dann als eigenes
  Fenster ohne Adressleiste.
- Hat **Stück der Woche** schon einen Chromium geladen, nutzt die App diesen mit.
- Ansonsten wird Chromium während der Installation heruntergeladen (ca. 100 MB, direkt
  von Google). Er liegt im Einstellungsordner der App und taucht nicht als
  weiterer Browser auf. Die App öffnet sich dann im Standardbrowser, z. B.
  Firefox oder Safari.
- Den eigenen Chromium gibt es auch auf Wunsch: `bash install.sh --chromium`
  oder in der App unter Einstellungen → Allgemein → „Chromium laden“.

### macOS mit dem Installationsabbild

1. **„Theorie-Werkstatt-0.3.dmg“** von der Releases-Seite
   (github.com/BeaverMusic/theorie-werkstatt) doppelklicken. Im Fenster liegen
   die App, eine Verknüpfung zu „Programme“ und eine kurze Anleitung.
2. **„Theorie-Werkstatt“ doppelklicken.** Die App bietet an, sich selbst nach
   „Programme“ zu kopieren, und startet dann von dort. Man kann sie auch von
   Hand auf „Programme“ ziehen.
3. **Beim ersten Öffnen** meldet macOS, dass die App nicht überprüft werden
   kann, weil sie nicht bei Apple registriert ist. „Fertig“ klicken,
   **Systemeinstellungen → Datenschutz & Sicherheit** öffnen, ganz nach unten
   scrollen und bei „Theorie-Werkstatt“ **„Dennoch öffnen“** klicken. Das ist
   nur einmal nötig.
4. Fehlt Python, fragt die App, ob sie es installieren soll. Sie lädt dann das
   offizielle Paket von python.org, prüft die Signatur und installiert es mit
   der üblichen Passwortabfrage.

Danach findet Spotlight die App: **Cmd+Leertaste**, „Theorie“ tippen, Enter.
Erscheint sie dort nicht, unter Systemeinstellungen → Spotlight prüfen, ob
„Apps“ eingeschaltet ist, oder den Mac einmal neu starten. Mit **Cmd-Leertaste+1**
wird direkt nach Apps gesucht und die App zuverlässiger gefunden.

Für ein Update das neue Abbild öffnen und wieder Schritt 2 ausführen. Blätter,
Vorlagen und Einstellungen bleiben erhalten.

Das Abbild entsteht mit `python3 paket/mac/build_dmg.py` (auf dem Mac mit
hdiutil, sonst als ISO-Abbild, das macOS genauso öffnet).

### macOS mit dem Terminal

1. Die ZIP-Datei entpacken, z. B. in „Downloads“.
2. Im **Terminal** `cd ` mit Leerzeichen eintippen, den Ordner
   `theorie-werkstatt` ins Fenster ziehen und Enter drücken.
3. `bash install.sh` eintippen und Enter drücken.

Fehlt Python 3.10 oder neuer, lädt die Einrichtung das offizielle Paket von
python.org, prüft die Signatur und installiert es. Dafür und beim ersten Anlegen
der App in „Programme“ fragt der Mac nach deinem Passwort. Beim Tippen
erscheinen keine Zeichen, das ist normal.

Die App liegt danach in **„Programme“** und ist über Spotlight zu finden. Den
entpackten Ordner braucht man nicht mehr. Eine ältere Version unter
Benutzerordner → Programme entfernt die Einrichtung selbst.

### Windows 10 und 11

1. **„Theorie-Werkstatt-…-Setup.exe“** von der Releases-Seite
   (github.com/BeaverMusic/theorie-werkstatt) herunterladen und doppelklicken.
2. **Meldet Windows „Der Computer wurde durch Windows geschützt“**, auf
   **„Weitere Informationen“** und dann auf **„Trotzdem ausführen“** klicken.
   Die Meldung kommt, weil das Programm nicht digital signiert ist.
3. Wählen, ob die App **nur für dich** oder **für alle Benutzer** installiert
   wird. „Nur für dich“ braucht keine Administratorrechte, und Updates laufen
   dann ohne Rückfrage.
4. Speicherort und Startmenü-Ordner übernehmen, bei Bedarf „Desktop-Verknüpfung
   erstellen“ anhaken und **Installieren** klicken.

Python ist im Installationsprogramm enthalten, sonst muss nichts installiert
werden. Das App-Fenster öffnet sich in Edge oder im Standardbrowser.

### Arch Linux, Variante A: install.sh

1. ZIP entpacken und im Terminal in den Ordner `theorie-werkstatt` wechseln.
2. `bash install.sh` ausführen. Fehlt Python, installiert die Einrichtung es
   mit `sudo pacman -S python`.

Das Programm landet in `~/.local/share/theorie-werkstatt/programm`, „Theorie-
Werkstatt“ steht im Anwendungsmenü, und im Terminal startet die App mit
`theorie-werkstatt`. Den entpackten Ordner kann man danach löschen.

### Arch Linux, Variante B: pacman-Paket

```
cd theorie-werkstatt/paket/arch
makepkg -si
```

Das Paket installiert die App nach `/opt/theorie-werkstatt`, mit Eintrag im
Anwendungsmenü und dem Befehl `theorie-werkstatt`. Entfernen geht mit
`sudo pacman -R theorie-werkstatt`. Bitte nur **eine** der beiden Varianten
nutzen, sonst steht die App zweimal im Menü.

Fehlt der Chromium für PDFs und Bilder (etwa bei Variante B ohne installierten
Browser), lässt er sich jederzeit in der App laden: Einstellungen → Allgemein →
**„Chromium laden“**.

## Update auf eine neue Version

**In der App:** Gibt es eine neue Version, erscheint oben „Version … ist da“.
„Aktualisieren …“ zeigt die Neuerungen, „Jetzt aktualisieren“ lädt die neue
Version, prüft sie anhand der veröffentlichten Prüfsumme und startet die App
neu. Von Hand suchen kann man unter Einstellungen → Hilfe & Updates → „Jetzt
nach Updates suchen“, dort lässt sich die automatische Suche auch abschalten.
Die App fragt dabei nur bei GitHub nach der neuesten Version und überträgt
sonst nichts.

Unter Windows lädt die App das neue Installationsprogramm und führt es aus. Das
Fenster bleibt offen und verbindet sich danach mit der neuen Version. Ist die
App für alle Benutzer installiert, fragt Windows nach Administratorrechten.

**Von Hand:** Auf dem Mac das neue `.dmg` öffnen und die App doppelklicken,
unter Windows die neue `Setup.exe` ausführen. Unter Linux die neue Version
entpacken und darin wieder `bash install.sh` ausführen (bei Variante B
`makepkg -si` im neuen Ordner). Eine laufende App wird dabei beendet.

**Blätter, Vorlagen, PDFs, Bilder und Einstellungen bleiben erhalten**, weil sie
getrennt vom Programm liegen. Welche Version wo installiert ist, steht unter
Einstellungen → Hilfe & Updates.

## Deinstallieren

```
bash ~/.local/share/theorie-werkstatt/programm/deinstallieren.sh          # Linux
bash /Applications/Theorie-Werkstatt.app/Contents/Resources/programm/deinstallieren.sh   # macOS
```

Das Skript fragt, ob auch Einstellungen und der
Chromium entfernt werden sollen. Auf dem Mac reicht es auch, die App aus
„Programme“ in den Papierkorb zu ziehen.

**Windows:** Einstellungen → Apps → „Theorie-Werkstatt“ → Deinstallieren.
Einstellungen bleiben in `%APPDATA%\TheorieWerkstatt` liegen. Den
Ordner bei Bedarf selbst löschen.

**Deine Blätter, Vorlagen, PDFs und Bilder werden nie gelöscht.** Der Ordner
`Dokumente/Theorie-Werkstatt` kann bei Bedarf selbst gelöscht werden.

## Starten und Beenden

- **macOS:** Cmd+Leertaste, „Theorie-Werkstatt“ tippen, Enter. Oder im Finder
  unter „Programme“ doppelklicken bzw. einmal ins Dock ziehen.
- **Arch Linux:** Im Anwendungsmenü „Theorie-Werkstatt“ wählen oder im Terminal
  `theorie-werkstatt` eingeben.
- **Windows:** Im Startmenü „Theorie-Werkstatt“ wählen oder die
  Desktop-Verknüpfung nehmen.

Schließt man das Fenster, beendet sich die App nach ein paar Sekunden. Das
passiert auch, wenn sie 30 Minuten lang nichts vom Fenster hört. Ruhezustand
und ein geschlossenes Terminal stören nicht. Reißt die Verbindung doch einmal
ab, zeigt die App das oben an. Dann die App neu starten, offene Änderungen
werden nachgespeichert.

Die App arbeitet nur mit dem Fenster, das sie selbst geöffnet hat (siehe
„Sicherheit“ unten). Wer die Adresse von Hand eintippt oder ein altes
Lesezeichen nimmt, sieht nur „Dieses Fenster ist nicht mit der App verbunden“.
Dann die App über ihr Symbol öffnen.

Als Tab im normalen Browser startet sie mit `theorie-werkstatt --browser`, ohne
Installation im entpackten Ordner mit `./start.sh --browser`.

## Bedienung in Kürze

**Neues Blatt:** Links „+ Neues Blatt“, einen Titel eingeben und die gewünschten
Aufgaben ankreuzen, oder mit einer Vorlage beginnen. Die Klasse (z. B. „7b“) ist
freiwillig: Sie steht dann im Kopf des Blatts, und beginnt sie mit der
Klassenstufe, bekommen neue Aufgaben deren Voreinstellungen. Jede Aufgabe lässt
sich danach einzeln einstellen.

**Klassenstufen:** Unter Einstellungen → Klassenstufen stehen für Klasse 5 bis 13
(und „Standard“) die Werte, mit denen neue Aufgaben beginnen, z. B. Schlüssel,
Vorzeichen oder Anzahl. Geänderte Werte gelten nur für neue Aufgaben. Im Editor
wählt „Voreinstellungen für neue Aufgaben“ die Stufe eines Blatts; bei einer
einzelnen Aufgabe lädt „Voreinstellungen laden“ die Werte einer Stufe.

**Aufgaben:** Jede Aufgabe ist ein eigener Block. Ein Klick auf den Block klappt
seine Einstellungen auf, z. B. Schlüssel, Tonbereich, Vorzeichen, welche
Intervalle oder Akkorde vorkommen und wie viele Aufgaben es sind. Über den Griff
links lassen sich Blöcke verschieben (auch mit den Pfeiltasten), ebenso in der
Vorschau, indem man die Überschrift einer Aufgabe greift und an eine andere
Stelle zieht. Auch einzelne Teilaufgaben (z. B. Note 3 oder Rhythmus 2) lassen
sich in der Vorschau greifen und innerhalb ihrer Aufgabe an eine andere Stelle
ziehen; die Nummern passen sich an. Das Kreuz entfernt einen Block. Unter „Überschrift, Arbeitsanweisung, Voreinstellungen“
lassen sich die Texte auf dem Blatt ändern; leere Felder bekommen einen passenden
Standardtext.

**Notenschrift:** Jede Aufgabe kann statt der klassischen Notenschrift die
handschriftliche Jazz-Schrift Petaluma verwenden, z. B. für Vierklänge mit
Akkordsymbolen (die Symbole stehen dann ebenfalls in Jazz-Schrift).

**Nummerierung:** Im Editor unter „Nummerierung“ lassen sich die Nummern der
Aufgaben (im Kreis, 1., I., A) oder keine) und der Teilaufgaben (1, 2, 3,
a), b), c) oder keine) einstellen. „beginnt mit“ setzt die erste Nummer, etwa
wenn ein Blatt an ein anderes anschließt.

**Aufgabentypen:**

- **Noten lesen und schreiben:** Noten benennen oder angegebene Töne notieren, mit
  oder ohne Oktavbezeichnung. Unter „Vorzeichen“ lassen sich Stammtöne, Töne mit
  Vorzeichen oder beides wählen, unter „Welche Vorzeichen“ nur ♯ oder nur ♭
  (gilt ebenso für Intervalle und Akkorde). Seltene Töne wie eis, his, ces und fes lassen sich
  zuschalten.
- **Intervalle:** bestimmen oder notieren; Grobbestimmung (Terz, Sexte) oder
  Feinbestimmung (große Terz, verminderte Quinte …), bis zur Doppeloktave,
  auf- und abwärts, nacheinander (melodisch) oder übereinander (harmonisch).
  Doppelvorzeichen gibt es nur, wenn sie eingeschaltet sind.
- **Drei- und Vierklänge:** bestimmen oder notieren, mit oder ohne Umkehrungen.
  Benennung als Grundton und Akkordart (C-Dur, verminderter Dreiklang auf h), als
  Akkordsymbol (C, Am, G7), als Stufe (I–VII) oder als Funktion (T, S, D, Tp …) in
  einer Tonart.
- **Tonleitern:** notieren (vom vorgegebenen Grundton aus) oder bestimmen; Dur
  und Moll natürlich, harmonisch und melodisch (abwärts natürlich), aufwärts
  oder auf- und abwärts, mit Versetzungszeichen oder Generalvorzeichen. Die
  Lösung zeigt die Ganz- und Halbtonschritte: Ganztonschritte mit eckiger
  Klammer (1), Halbtonschritte als Dach (½), die übermäßige Sekunde im
  harmonischen Moll als Dach mit 1½; auf Wunsch sollen die Schülerinnen und Schüler sie selbst
  kennzeichnen.
- **Kadenzen:** T – S – D – T und weitere Kadenzen (T – D – T, T – S – T,
  T – S – T – D – T, T – Sp – D – T, Trugschluss, mit Doppeldominante), alle
  Akkorde in Grundstellung, in Dur und Moll (mit Dur-Dominante), wahlweise mit D⁷.
  Beschriftung mit Funktionen (T, s, D⁷) oder Stufen (I, iv, V⁷). Ohne
  Stimmführung als Dreiklänge (ohne Bass, mit vorgegebenem Bass oder Bass selbst
  schreiben); mit Stimmführung vierstimmig im Klaviersatz oder Chorsatz (enge
  oder weite Lage). Vorgeben lassen sich nichts, der erste Basston, alle
  Basstöne oder der erste Akkord, dazu die Anfangslage (Oktav-, Terz-,
  Quintlage). Wählbar sind auch der vollständige oder unvollständige D⁷ und die
  Verdopplung in der Sp. Die Lösung entsteht mit den Regeln (keine Quint- und
  Oktavparallelen, gemeinsame Töne liegen lassen, Leitton aufwärts, Septime
  abwärts) und wird vor dem Anzeigen geprüft; liegende Töne sind gestrichelt
  verbunden. Für die Doppeldominante gibt es im vierstimmigen Satz noch keine
  sicheren Regeln: Dort steht im Lösungsblatt „Lösung durch die Lehrkraft“.
- **Rhythmus:** fehlende Notenwerte in einen Takt eintragen, Taktstriche setzen
  oder die Taktart bestimmen. Taktarten von 2/4 bis 12/8, auch 5/4 und 7/8 mit
  wählbarer Gruppierung. Pausen, Sechzehntel, Punktierungen, Haltebögen, Triolen
  und Synkopen lassen sich einzeln zuschalten. Leichter wird es mit „Auswahl
  vorgeben“: Dann stehen mögliche Notenwerte unter der Aufgabe.

**Vorschau:** Rechts steht das Blatt so, wie es gedruckt wird. Oben lässt sich
zwischen Arbeitsblatt und Lösung und zwischen den Gruppen wechseln.

**Aufgaben tauschen:** „Einzelne tauschen“ einschalten und in der Vorschau auf
eine Aufgabe klicken: Sie wird durch eine neue ersetzt. Das Würfelsymbol an einem
Block ersetzt alle Aufgaben des Blocks, „Alle Aufgaben neu“ die des ganzen
Blatts. Jeder Tausch lässt sich in der Meldung unten rückgängig machen.

**Gruppen:** Bei 2 bis 6 Gruppen bekommt jede Gruppe andere Aufgaben mit
denselben Einstellungen, z. B. für Klassenarbeiten mit Gruppe A und B.

**PDF:** Oben „PDF …“ wählen, Arbeitsblatt und/oder Lösung und die Gruppen
ankreuzen und entscheiden, ob alles in eine Datei kommt. „Drucken …“ öffnet
stattdessen den Druckdialog des Browsers (geht auch ohne Chromium).

**Aufgabe als Bild:** Das Bildsymbol an einem Block speichert die Aufgabe als PNG
oder JPG in 300 dpi, auf Wunsch zusätzlich die Lösung. In Word über Einfügen →
Bilder einfügen.

**Blattcode:** Unten auf jedem Blatt steht ein Code. „Blatt aus Code …“ (links)
erzeugt daraus genau dieses Blatt wieder, etwa um ein Blatt mit Kolleginnen und
Kollegen zu teilen oder eine Lösung später nachzudrucken. Der Code steht auch im
Editor unter „Schreibweisen und Blattcode“.

**Vorlagen und Aufgabenkanon:** „Als Vorlage …“ speichert die Zusammenstellung
eines Blatts. Mit einer Klasse wird die Vorlage zu deren Aufgabenkanon: Wer ein
neues Blatt für diese Klasse anlegt, bekommt sie oben angeboten. Unter
„Vorlagen“ (links) lassen sich Vorlagen öffnen und bearbeiten; neue Blätter aus
einer Vorlage bekommen jedes Mal frische Aufgaben. Gibt es Klassen, filtert die
Auswahl unter der Suche die Bibliothek nach einer Klasse.

**Löschen:** Gelöschte Blätter und Vorlagen landen im Papierkorb (links unten)
und lassen sich von dort wiederherstellen.

Tastenkürzel: Cmd/Strg+S speichert sofort (sonst speichert die App von selbst),
Cmd/Strg+P öffnet den PDF-Dialog.

## Kadenzen: Hinweise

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

## Wo liegen meine Daten?

Standardmäßig in `Dokumente/Theorie-Werkstatt/`:

- `blaetter/`: eine Datei pro Blatt
- `vorlagen/`: eine Datei pro Vorlage
- `PDF/`: die exportierten PDFs
- `Bilder/`: Bilder einzelner Aufgaben
- `papierkorb/`: gelöschte Blätter und Vorlagen

Zum Sichern diesen Ordner kopieren.

## Einstellungen

Das Zahnrad oben rechts öffnet die Einstellungen mit vier Reitern:

- **Allgemein:** hell oder dunkel (die Blätter bleiben immer weiß), Ordner für
  Blätter, PDFs und Bilder, eigener Browser-Pfad und Chromium
- **Musik:** Oktavbezeichnung mit Strichen (C, · C · c · c' · c'') oder Hochzahlen
  (C₁ · C · c · c¹ · c²), Akkordsymbole deutsch (H, B) oder international (B, B♭).
  Einzelne Blätter können unter „Schreibweisen und Blattcode“ davon abweichen.
- **Blätter:** Schrift, Größe der Notensysteme und eine Angabe oben rechts (z. B.
  Name der Schule)
- **Hilfe & Updates:** Version, Fehlerprotokoll, Updates

Unter Linux nutzt „Auswählen …“ `kdialog` (KDE) oder `zenity` (GNOME). Fehlt
beides, hilft `sudo pacman -S kdialog` bzw. `sudo pacman -S zenity`, oder man
tippt den Pfad selbst ein.

Bei Problemen bitte die Datei `protokoll.txt` mitschicken (Hilfe & Updates →
Fehlerprotokoll).

## Hinweise

- **Schriften und Noten:** Alle Schriften und der Notensatz (VexFlow mit der
  Notenschriften Bravura und Petaluma) liegen der App bei. Vorschau, PDF und Bilder sehen auch
  offline gleich aus.
- **Sicherheit:** Die App läuft nur auf deinem Rechner, von außen ist sie
  nicht erreichbar. Sie antwortet nur dem Fenster, das sie selbst geöffnet hat:
  Beim Start erzeugt sie einen zufälligen Zugangsschlüssel, den nur dieses
  Fenster bekommt. Andere Programme, andere Benutzer und Webseiten kommen so
  nicht an Blätter und Einstellungen.
- **Chromium:** Der heruntergeladene Chromium liegt unter
  `~/.config/theorie-werkstatt/chromium` (Linux),
  `~/Library/Application Support/TheorieWerkstatt/chromium` (macOS) bzw.
  `%APPDATA%\TheorieWerkstatt\chromium` (Windows). Die App erneuert ihn alle zwei
  Monate, wenn die automatische Update-Suche an ist. Zum Entfernen den Ordner
  löschen.

## Lizenz

Theorie-Werkstatt steht unter der European Union Public Licence (EUPL) v. 1.2,
siehe `LICENSE`. Copyright © 2026 BeaverMusic.

VexFlow (`web/vendor/vexflow`) steht unter der MIT-Lizenz, die Notenschriften
Bravura, Academico, Petaluma und Petaluma Script unter der SIL Open Font License 1.1; die Lizenztexte liegen
im selben Ordner. Die Schriften im Ordner `web/fonts` stehen unter der SIL Open
Font License 1.1, die Urheber stehen in `web/fonts/LIZENZ.txt`.
