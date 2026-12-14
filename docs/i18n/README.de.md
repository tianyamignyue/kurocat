# BetaCat

[简体中文](../../README.md)

Eine transparente Desktop-Katze reagiert auf Tastatur und Maus und zeigt den Fortschritt einzelner KI-Programmiersitzungen an.

## V5.2.4_r02

Wähle auf dem Desktop oder in OBS **Fell**. Der Sonnen- und Mondstand richtet sich nach der aktuellen Uhrzeit und den Koordinaten Pekings. Abends weiten sich die Pupillen und die Schatten auf Tastatur und Maus wandern. Nach Sonnenuntergang schaltest du das Licht über die Glühbirne rechts oben auf dem Desktop ein. Bei Sonnenaufgang erlischt es automatisch.

| Tageslicht und Nachtbeleuchtung | Klassisches 3D und Fell |
| :---: | :---: |
| [![Tageslicht und Nachtbeleuchtung](../betacat-daylight.gif)](../betacat-daylight.gif) | [![Klassisches 3D und Fell](../betacat-fur.gif)](../betacat-fur.gif) |

Beim Wechsel der Fellzeichnung oder Entfernen einer eigenen Textur bleibt die Beleuchtung des aktiven Modus erhalten. Die Vorschau zeigt dieselben Glanzlichter an der Silhouette und im Deckhaar wie die Desktop-Katze.

Die Codex-Leiste zeigt jetzt das Projekt und die aktuelle Aktion an. Je nach Rückmeldung des Clients erscheinen auch Ergebnis, Dauer oder Exitcode. Die Aufnahmen zeigen Beispielsitzungen.

| Codex-Aktionen und Ergebnisse · V5.2.4_r02 | Parallele KI-Sitzungen · V5.1.9_r01 |
| :---: | :---: |
| [![Codex-Aktionen und Ergebnisse](../betacat-codex.gif)](../betacat-codex.gif) | [![Parallele KI-Sitzungen](../betacat-sessions.gif)](../betacat-sessions.gif) |

## Änderungen in V5.1.9_r01

- Jede Sitzung erhält eine eigene Statusleiste mit Namen. Die Katze zeigt mit der Pfote auf Änderungen und wischt die Leisten weg. Automatisches Tippen lässt sich separat einschalten.
- Neu ist eine TKL-Tastatur mit 87 Tasten. Pfoten und Schwanz teilen sich die Tasten. Beim Angeln halten die Vorderpfoten die Rute und drehen die Rolle.
- Auf dem Desktop und in OBS lässt sich zwischen klassischer Darstellung und zweilagigem Fell wechseln. Die Kamera richtet den Bildausschnitt an der Tastaturbreite aus.

| Pfoten und Schwanz auf 87 Tasten | Den Fang einholen |
| :---: | :---: |
| [![Pfoten und Schwanz auf 87 Tasten](../betacat-keyboard.gif)](../betacat-keyboard.gif) | [![Den Fang einholen](../betacat-fishing.gif)](../betacat-fishing.gif) |

## Neuerungen aus KuroCat

Diese Version enthält Klavier- und Rhythmusmodi, ein Aquarium, Community-Skills und Skins sowie eine arabische Oberfläche. Funktionen und Mitwirkende finden Sie bei [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.de.md).

## Lokal starten

Node.js, Rust und die Build-Voraussetzungen von Tauri 2 installieren. Anschließend `npm ci` und `npm run tauri:dev` ausführen. Ein Rechtsklick auf die Katze öffnet die Einstellungen. Der MCP-Endpunkt lautet `http://127.0.0.1:27420/mcp`.

Starte `npm run dev` und öffne die [Vorschau](http://localhost:1420/preview/fur.html), um das Fell zu vergleichen, Ort und Zeit zu ändern oder eine Bewegung erneut abzuspielen.

Für die Nachtszene wähle die schwarz-weiße Katze, Peking und den 14. September 2026 um 20:00 Uhr. Lass die Belichtung auf Automatik und klicke auf die Glühbirne.

[Fellvorschau](../betacat-preview.gif) · [V5.1.9_r01](../betacat-v5.1.9-r01-demo.gif)

Ursprungsprojekt · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
