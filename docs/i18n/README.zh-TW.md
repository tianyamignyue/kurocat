# BetaCat

[简体中文](../../README.md)

BetaCat 是會跟著鍵盤與滑鼠動作的透明桌寵，也能顯示各個 AI 程式設計工作階段的進度。

## V5.2.4_r01

本次合併加入鋼琴演奏、節奏模式、水族箱、技能廣場、造型廣場及阿拉伯語介面。上游功能說明與貢獻者名單見 [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.zh-TW.md)。

## V5.1.9_r01 版變更

- 每個工作階段各有一條具名狀態列。貓咪會抬爪指出狀態變化，並用揮爪動作收起列表；自動敲鍵可獨立開關。
- 新增 87 鍵 TKL 配置。尾巴和前爪分工敲鍵，釣魚時前爪會握竿、搖輪和捧魚。
- 桌寵與 OBS 畫面都能切換經典或雙層絨毛渲染，鏡頭依鍵盤寬度取景。

## 本機執行

安裝 Node.js、Rust 及 Tauri 2 平台相依套件，依序執行 `npm ci`、`npm run tauri:dev`。右鍵點選貓咪開啟設定。MCP 位址為 `http://127.0.0.1:27420/mcp`。

原專案 · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
