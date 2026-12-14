# BetaCat

[简体中文](../../README.md)

A transparent desktop cat that reacts to your keyboard and mouse and shows what each AI coding session is doing.

## V5.2.4_r02

Choose **Fur** on the desktop or in OBS. The sun and moon follow the current time at Beijing’s coordinates. Watch the pupils widen at dusk and the shadows move across the keyboard. After sunset, click the bulb on the desktop to light the cat and its accessories. It switches off at sunrise.

| Daylight and night light | Classic 3D and Fur |
| :---: | :---: |
| [![Daylight and night light](../betacat-daylight.gif)](../betacat-daylight.gif) | [![Classic 3D and Fur](../betacat-fur.gif)](../betacat-fur.gif) |

Changing coats or removing a custom texture now preserves the lighting of the active render mode. The preview uses the same highlights on the silhouette and outer fur as the desktop cat.

The Codex bar now shows the project and current action. When available, it also shows the result, duration or exit code. The examples below use sample sessions.

| Codex actions and results · V5.2.4_r02 | AI sessions in parallel · V5.1.9_r01 |
| :---: | :---: |
| [![Codex actions and results](../betacat-codex.gif)](../betacat-codex.gif) | [![AI sessions in parallel](../betacat-sessions.gif)](../betacat-sessions.gif) |

## What changed in V5.1.9_r01

- Each AI session gets a named status bar. The cat points at updates and sweeps the bars away. Automatic typing can be toggled independently.
- The 87-key TKL layout has a matching 3D case. Paws and tail reach for individual keys, and the front paws also grip the fishing rod and reel.
- Switch between classic rendering and double-layer plush fur on the desktop or in OBS. The camera frames the cat using the keyboard width.

| Typing on 87 keys | Reeling in a catch |
| :---: | :---: |
| [![Typing on 87 keys](../betacat-keyboard.gif)](../betacat-keyboard.gif) | [![Reeling in a catch](../betacat-fishing.gif)](../betacat-fishing.gif) |

## From KuroCat

This build adds piano and rhythm modes, an aquarium, community skills and skins, and an Arabic interface. For features and credits, see [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.en.md).

## Run locally

With Node.js, Rust and the Tauri 2 prerequisites installed, run `npm ci` and `npm run tauri:dev`. Right-click the cat for settings. The local MCP endpoint is `http://127.0.0.1:27420/mcp`.

Run `npm run dev` and [open the preview](http://localhost:1420/preview/fur.html) to compare coats, change the location and time, or replay an action.

To recreate the night scene, select the tuxedo cat, Beijing, 14 September 2026 and 20:00. Use automatic exposure and toggle the bulb.

[Try the fur preview](../betacat-preview.gif) · [V5.1.9_r01](../betacat-v5.1.9-r01-demo.gif)

Upstream project · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
