# BetaCat

[简体中文](../../README.md)

BetaCat 是會跟著鍵盤與滑鼠動作的透明桌寵，也能顯示各個 AI 程式設計工作階段的進度。

## V5.2.4_r02

在桌寵或 OBS 選擇「絨毛」，日月位置會依目前時間與北京經緯度計算。傍晚時瞳孔逐漸放大，鍵盤和滑鼠的光影也跟著變化。日落後點選桌寵右上角的燈泡即可補光，日出時自動關燈。

| 日夜光影與夜間補光 | 經典 3D 與絨毛對照 |
| :---: | :---: |
| [![日夜光影與夜間補光](../betacat-daylight.gif)](../betacat-daylight.gif) | [![經典 3D 與絨毛對照](../betacat-fur.gif)](../betacat-fur.gif) |

切換花色或移除自訂貼圖後，會保留目前渲染模式的光照。預覽與桌寵預設都會顯示輪廓毛和外層絨毛的高光。

Codex 狀態列新增專案名稱和目前操作，並依用戶端回傳的資料顯示結果、耗時或結束代碼。下圖使用範例工作階段。

| Codex 操作與結果 · V5.2.4_r02 | 多個 AI 工作階段 · V5.1.9_r01 |
| :---: | :---: |
| [![Codex 操作與結果](../betacat-codex.gif)](../betacat-codex.gif) | [![多個 AI 工作階段](../betacat-sessions.gif)](../betacat-sessions.gif) |

## V5.1.9_r01 版變更

- 每個工作階段各有一條具名狀態列。貓咪會抬爪指出狀態變化，並用揮爪動作收起列表；自動敲鍵可獨立開關。
- 新增 87 鍵 TKL 配置。尾巴和前爪分工敲鍵，釣魚時前爪會握竿、搖輪和捧魚。
- 桌寵與 OBS 畫面都能切換經典或雙層絨毛渲染，鏡頭依鍵盤寬度取景。

| 前爪與尾巴敲擊 87 鍵鍵盤 | 收線與捧魚 |
| :---: | :---: |
| [![前爪與尾巴敲擊 87 鍵鍵盤](../betacat-keyboard.gif)](../betacat-keyboard.gif) | [![收線與捧魚](../betacat-fishing.gif)](../betacat-fishing.gif) |

## 來自 KuroCat 的更新

本次合併加入鋼琴演奏、節奏模式、水族箱、技能廣場、造型廣場及阿拉伯語介面。上游功能說明與貢獻者名單見 [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.zh-TW.md)。

## 本機執行

安裝 Node.js、Rust 及 Tauri 2 平台相依套件，依序執行 `npm ci`、`npm run tauri:dev`。右鍵點選貓咪開啟設定。MCP 位址為 `http://127.0.0.1:27420/mcp`。

執行 `npm run dev` 並開啟[毛皮預覽頁](http://localhost:1420/preview/fur.html)，即可比較毛層、切換地點和時間，或重播動作。

要重現夜景，請選擇黑白貓、北京、2026 年 9 月 14 日 20:00，保持自動曝光，再點選燈泡比較開燈前後的變化。

[毛皮預覽](../betacat-preview.gif) · [V5.1.9_r01](../betacat-v5.1.9-r01-demo.gif)

原專案 · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
