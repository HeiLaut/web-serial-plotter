# Web Serial Plotter

Live-Darstellung von Messdaten (z.B. Sensorboxen/Arduino) über die serielle Schnittstelle –
gedacht für Demonstrationen im Physikunterricht.
*Live plotting of serial data (e.g. Arduino sensor boxes) for classroom demonstrations.*

Online: https://heilaut.github.io/web-serial-plotter/
Originalversion (v1): [`v001/`](v001/)

## Voraussetzungen / Requirements
- Aktueller **Firefox, Chrome oder Edge** (Desktop) mit Web-Serial-Unterstützung. Safari unterstützt Web Serial nicht.
- Offline: Ordner herunterladen und `index.html` öffnen, oder die Online-Version im Browser
  „installieren“ (App-Symbol in der Adressleiste) – danach läuft sie ohne Internet.

## Datenformat / Data format
Eine Zeile pro Messung, Name und Wert abwechselnd, durch Komma getrennt, Zeilenende `\n`:

```
t,0.020,s,9.87,v,-1.23
```

Der erste Kanal ist üblicherweise die Zeit. Arduino-Beispiel:

```cpp
void setup() { Serial.begin(115200); }
void loop() {
  Serial.print("t,");  Serial.print(millis() / 1000.0, 3);
  Serial.print(",U,"); Serial.println(analogRead(A0) * 5.0 / 1023.0, 3);
  delay(20);
}
```

## Funktionen
- Diagramm mit frei wählbarer x-, y- und zweiter y-Achse (y2), Zoom per Maus, Doppelklick = zurücksetzen
- Verschiebbare Wertanzeigen je Kanal, alle gleich groß; Schriftgröße global (A+/A− bzw. +/−), Nachkommastellen, Nullpunkt/Tara und minimieren je Anzeige – Anordnung wird gespeichert
- **Messrate** einstellbar (alle Werte, 50/s … 0,2/s); die Wertanzeigen bleiben immer live
- **Messreihen sichern** und im selben Diagramm vergleichen (z.B. verschiedene Massen)
- **Messwerttabelle**: einzelne Messpunkte per Leertaste übernehmen, mit eigener Spalte (z.B. Abstand)
- **Export**: CSV (Deutsch: `;` und Dezimalkomma → Excel öffnet direkt), alle Messreihen, Tabelle, Diagramm als PNG
- Themes Hell / Dunkel / **Beamer** (großer Kontrast, große Schrift), Vollbild, Sprache DE/EN
- Automatisches Wiederverbinden beim Einstecken; Baudrate wählbar
- **Demo-Modus** ohne Gerät (`index.html?demo` startet ihn direkt)

## Tastenkürzel / Shortcuts
| Taste | Funktion |
|---|---|
| P | Pause / Weiter |
| R | Daten der aktuellen Messung löschen |
| N | Neustart: x-Achse auf 0, Daten löschen |
| S | Aktuelle Messung als Messreihe sichern |
| Leertaste | Messpunkt in Tabelle übernehmen |
| D | Diagramm ein/aus |
| T | Messwerttabelle (links) ein/aus |
| E | Einstellungen (rechts) ein/aus |
| + / − | Alle Wertanzeigen größer / kleiner |
| F | Vollbild |
| ? | Hilfe |

## Aufbau
`index.html`, `css/style.css`, `js/` (i18n, serial, channels, plot, displays, export, demo, app),
`lib/` (Plotly, lokal), `sw.js` + `manifest.json` (Offline/PWA). Keine Build-Tools nötig.
