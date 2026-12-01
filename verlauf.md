# Verlauf der Überarbeitung

## Stand 30.11.2026 – Version 2

Ziel: Den Plotter für den Einsatz durch Lehrkräfte zur Demonstration im Unterricht
funktionaler und robuster machen. Diagrammdarstellung (x / y / y2) und Achsenauswahl
bleiben wie in Version 1, ebenso das Datenformat `name0,wert0,name1,wert1,...\n`.

### Sicherung
- Originalversion (v1) unverändert in `v001/` gesichert (läuft dort weiterhin).

### Neuaufbau
- p5.js und makeabilitylab-`serial.js` entfernt; eigener Code in `js/`:
  - `serial.js` – Web-Serial-Anbindung, zeilenweises Lesen, Auto-Reconnect beim Einstecken, Baudrate wählbar
  - `channels.js` – Datenmodell (Kanäle, aktuelle Messung, Messreihen, Messwerttabelle, Offset, Messrate)
  - `plot.js` – Plotly-Diagramm (gleiche Darstellung wie v1)
  - `displays.js` – verschiebbare Wertanzeigen als HTML-Karten
  - `export.js` – CSV- und PNG-Export
  - `i18n.js` – Oberfläche Deutsch/Englisch umschaltbar
  - `demo.js` – Demo-Modus ohne Gerät (gedämpfte Schwingung)
  - `app.js` – Verdrahtung der Oberfläche, Tastenkürzel
- Plotly + deutsche Locale lokal in `lib/`; `manifest.json` + `sw.js` → offline/installierbar (PWA)
- Alte Dateien `sketch.js`, `window.js`, `values.js`, `plots.js` entfernt (Kopien in `v001/`)
- `README.md` neu (DE/EN, Datenformat, Arduino-Beispiel, Tastenkürzel), `.gitattributes` für einheitliche Zeilenenden

### Behobene Fehler aus v1
- Diagramm wurde 60×/s komplett neu erzeugt → jetzt `Plotly.react`, max. ~20 Updates/s, Zoom bleibt erhalten
- Achsenauswahl wertete nur das erste Zeichen aus (Fehler ab Kanal 10)
- Kanäle wurden nur einmal nach 2 s angelegt; anderes Gerät nach Reconnect nicht erkannt → jetzt automatisch, einzelne gestörte Zeilen werden ignoriert
- Werte wurden als Text gespeichert, Offset als Array; ungültige Zeilen nicht aussortiert
- Feste Pixelpositionen → responsives Layout

### Neue Funktionen
- Messreihen sichern (Taste S) und gestrichelt im selben Diagramm vergleichen
- Messwerttabelle: Messpunkt per Leertaste übernehmen, mit eigener Spalte (z.B. Abstand), Marker im Diagramm
- Export: CSV mit `;` und Dezimalkomma (Excel-tauglich) für aktuelle Messung, alle Messreihen oder Tabelle; Diagramm als PNG
- Themes Hell / Dunkel / Beamer, Vollbild (F), Diagramm ein/aus (D), Hilfe (?)
- Demo-Modus, direkt startbar mit `index.html?demo`
- Einstellungen (Achsen, Theme, Sprache, Anordnung der Anzeigen …) werden im Browser gespeichert

### Geändertes Verhalten gegenüber v1
- „Trennen“ löscht die Daten nicht mehr (Export nach dem Abstecken möglich)
- „Neustart t=0“ setzt den Nullpunkt des Kanals auf der x-Achse (nicht fest Kanal 0)

### Nachbesserungen nach erstem Test
- Schriftgröße der Wertanzeigen gilt global für alle Karten (A+/A− auf jeder Karte oder Tasten +/−)
- Alle Wertanzeigen gleich breit und hoch; lange Namen werden mit „…“ gekürzt
- Messrate einstellbar: alle Werte, 50, 20, 10, 5, 2, 1, 0,5, 0,2 Werte/s (Wertanzeigen bleiben live)
- Achsentitel überlappten bei breiten Zahlen (z.B. 0,0165) mit der Tick-Beschriftung → `automargin` in Plotly

### Tests
- Automatische Tests (Node) für Parser, Datenmodell, Offset, Messreihen, Messrate und CSV-Export
- Oberfläche im Demo-Modus mit Firefox geprüft (headless Screenshots)
- Mit echten Sensorboxen in Firefox getestet: funktioniert (Firefox unterstützt Web Serial)
- Chromium (Flatpak): funktionierte zunächst nicht, später ohne Änderung doch. Ursache unklar.

### 01.12.2026 – Chrome-Verbindungsproblem
- Beobachtung (anderes System): Sensor liefert in Chrome erst Daten, nachdem das Gerät
  einmal in der Arduino-IDE verbunden war. Firefox läuft dort in einer Sandbox, Seite lädt nicht richtig.
- Vermutete Ursache: Chrome setzt beim Öffnen DTR/RTS nicht; die Arduino-IDE schon (bleibt danach bis zum Abstecken aktiv).
- Änderung: `serial.js` setzt nach `port.open()` DTR und RTS per `setSignals` (half nicht, bleibt drin).
- Tatsächliche Ursache (Steam Deck, Flatpak-Chromium, CH340 an `/dev/ttyUSB0`): Chrome hinterlässt
  den Port mit ungültiger Baudrate (`ospeed 0 / ispeed 50`). Der CH340 bleibt dann auf 9600 (Standard nach
  dem Einstecken), der Sketch sendet 115200 → Datenmüll. Die Arduino-IDE stellt 115200 korrekt ein, der Chip
  behält das bis zum Abstecken → danach ging es auch mit Chrome.
- Workaround 1 (bestätigt): nach dem Einstecken `stty -F /dev/ttyUSB0 115200`, dann im Plotter verbinden.
- Workaround 2 (Versuch): Baudrate-Option „115200 (Linux-Fix)“ = 115201, damit Chrome den Weg für
  nicht-standardmäßige Baudraten nimmt. Noch zu testen.
- Diagnose-Ausgaben in der Konsole (Port-Info, Signale, erste empfangene Bytes); Manifest nur noch über http(s).

### 01.12.2026 – Layout
- Messwerttabelle als linke Seitenleiste, ein-/ausblendbar (Taste T, Button „Tabelle“, ✕)
- Einstellungen (Achsen x/y/y2, Messrate, Datenpunkte, Messreihen) als rechte, ausklappbare
  Seitenleiste (Taste E, Button „Einstellungen“, ✕); Leiste unter dem Diagramm entfällt
- Zustand wird gespeichert; schmale Bildschirme: alles untereinander
- Geprüft per headless-Screenshot (Chromium), breit und schmal

### Offene Ideen
- Wertanzeigen bei Vergrößerung automatisch neu anordnen (überlappen sonst ggf.)
- Baudrate unter Linux automatisch +1 statt eigener Option „115200 (Linux-Fix)“
- Mehrere Geräte gleichzeitig (z.B. zwei Sensorboxen) – technisch möglich, Web Serial erlaubt mehrere offene Ports:
  - `serial.js`: Liste von Verbindungen statt einer, je eigener Status / Trennen-Button
  - Kanalnamen pro Gerät mit Präfix (z.B. `A: s(cm)`, `B: s(cm)`) oder frei wählbarem Gerätenamen
  - `channels.js`: Zeilen kommen je Gerät unabhängig und mit verschiedener Rate → Datenmodell erweitern
  - Gemeinsame Zeitachse: Zeitstempel des Browsers beim Empfang (Fehler wenige ms durch USB-Puffer;
    reicht für Bewegung/Temperatur, ungenau bei schnellen Vorgängen > ~10 Hz). Alternative: jedes Gerät gegen eigene Zeit
  - Problem: gleiche CH340-Boxen sind für den Browser nicht unterscheidbar (nur Vendor-/Product-ID) → nach
    Reconnect Zuordnung A/B unsicher; Abhilfe: Gerätekennung im Sketch mitsenden oder manuell zuordnen
  - Hardware-Alternative: beide Sensoren an einen Arduino, eine Zeile → exakt synchron, keine Änderung nötig
- Nichts committet; Arbeitsstand auf Branch `offset`
