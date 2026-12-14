# BetaCat

[简体中文](../../README.md)

キーボードやマウスの操作に反応し、AI コーディングのセッションごとの進行状況を知らせる透明なデスクトップ猫です。

## V5.2.4_r01

デスクトップや OBS で「産毛」を選ぶと、現在時刻と北京の緯度・経度から太陽と月の位置を計算します。夕方には瞳孔が開き、キーボードやマウスの影も動きます。日没後はデスクトップの猫の右上にある電球をクリックすると照明がつき、日の出とともに消えます。

| 昼夜の光と夜の照明 | クラシック 3D と産毛 |
| :---: | :---: |
| [![昼夜の光と夜の照明](../betacat-daylight.gif)](../betacat-daylight.gif) | [![クラシック 3D と産毛](../betacat-fur.gif)](../betacat-fur.gif) |

Codex のステータスバーにプロジェクト名と作業内容が表示されます。クライアントからの情報に応じて、結果、所要時間、終了コードも確認できます。下の図はサンプルセッションです。

| Codex の操作と結果 · V5.2.4_r01 | 複数の AI セッション · V5.1.9_r01 |
| :---: | :---: |
| [![Codex の操作と結果](../betacat-codex.gif)](../betacat-codex.gif) | [![複数の AI セッション](../betacat-sessions.gif)](../betacat-sessions.gif) |

## V5.1.9_r01 の変更点

- セッション名付きのステータスバーを表示します。猫は前足で更新を指し、バーを払いのけます。自動タイピングは個別に切り替えられます。
- 87 キーのテンキーレス配列を追加しました。前足としっぽでキーを打ち分け、釣りでは前足で竿やリールを操作します。
- デスクトップと OBS で従来の描画と二層の毛並みを切り替えられます。カメラはキーボードの幅に合わせて構図を調整します。

| 前足としっぽで打つ 87 キー | リールを巻いて魚を抱える |
| :---: | :---: |
| [![前足としっぽで打つ 87 キー](../betacat-keyboard.gif)](../betacat-keyboard.gif) | [![リールを巻いて魚を抱える](../betacat-fishing.gif)](../betacat-fishing.gif) |

## KuroCat からの更新

ピアノ演奏、リズムモード、水族館、コミュニティのスキルとスキン、アラビア語表示を追加しました。機能の詳細と貢献者一覧は [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/docs/i18n/README.ja.md) をご覧ください。

## 起動方法

Node.js、Rust、Tauri 2 のビルド環境を用意し、`npm ci`、`npm run tauri:dev` の順に実行します。猫を右クリックすると設定が開きます。MCP の接続先は `http://127.0.0.1:27420/mcp` です。

`npm run dev` を実行し、[プレビュー](http://localhost:1420/preview/fur.html)で毛並みの比較、場所や時刻の変更、動作の再生ができます。

[毛並みのプレビュー](../betacat-preview.gif) · [V5.1.9_r01](../betacat-v5.1.9-r01-demo.gif)

派生元 · [KuroCat](https://github.com/qianyiai/KuroCat) · [MIT](../../LICENSE)
