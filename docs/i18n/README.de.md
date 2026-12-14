# BetaCat

[简体中文](../../README.md)

Eine transparente Desktop-Katze reagiert auf Tastatur und Maus und zeigt den Fortschritt einzelner KI-Programmiersitzungen an.

## V5.2.4_r01

Diese Version enthält Klavier- und Rhythmusmodi, ein Aquarium, Community-Skills und Skins sowie eine arabische Oberfläche. Funktionen und Mitwirkende finden Sie bei [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.de.md).

## Änderungen in V5.1.9_r01

- Jede Sitzung erhält eine eigene Statusleiste mit Namen. Die Katze zeigt mit der Pfote auf Änderungen und wischt die Leisten weg. Automatisches Tippen lässt sich separat einschalten.
- Neu ist eine TKL-Tastatur mit 87 Tasten. Pfoten und Schwanz teilen sich die Tasten. Beim Angeln halten die Vorderpfoten die Rute und drehen die Rolle.
- Auf dem Desktop und in OBS lässt sich zwischen klassischer Darstellung und zweilagigem Fell wechseln. Die Kamera richtet den Bildausschnitt an der Tastaturbreite aus.

## Lokal starten

Node.js, Rust und die Build-Voraussetzungen von Tauri 2 installieren. Anschließend `npm ci` und `npm run tauri:dev` ausführen. Ein Rechtsklick auf die Katze öffnet die Einstellungen. Der MCP-Endpunkt lautet `http://127.0.0.1:27420/mcp`.

Ursprungsprojekt · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
