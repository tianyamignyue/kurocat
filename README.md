# BetaCat

BetaCat 是一只透明置顶的桌面猫。你敲键盘、移动鼠标时，它会跟着动作；同时运行多个 AI 编程会话时，可以看它举爪指向刚刚更新的任务条。

[English](docs/i18n/README.en.md) · [繁體中文](docs/i18n/README.zh-TW.md) · [日本語](docs/i18n/README.ja.md) · [한국어](docs/i18n/README.ko.md) · [Español](docs/i18n/README.es.md) · [Português](docs/i18n/README.pt-BR.md) · [Русский](docs/i18n/README.ru.md) · [Deutsch](docs/i18n/README.de.md)

## V5.2.4_r01

本次合并引入了钢琴演奏、节奏模式、水族箱、技能广场、皮肤广场和阿拉伯语界面。上游功能说明与贡献者名单见 [KuroCat](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/README.md)。

## V5.1.9_r01 版新增与改进

![BetaCat V5.1.9_r01 功能演示](docs/betacat-v5.1.9-r01-demo.gif)

| 功能 | 这一版的变化 |
| --- | --- |
| AI 会话任务条 | 每个会话单独显示客户端图标、会话名和状态。任务完成时移到顶部，猫咪举右爪指向更新，用左爪横扫来展开或收起列表。可单独关闭 AI 自动敲键。 |
| 87 键键盘 | 新增 TKL 配列，按实际键盘宽深比调整三维外壳。45° 透视镜头按键盘宽度取景，正面视角下各键行保持水平。 |
| 前爪与尾巴 | 尾巴按固定节段弯曲敲键，够不到的键交给前爪。前爪带动肩部和躯干，也用于钓鱼时的握竿、摇轮和捧鱼动作。 |
| 三维绒毛 | 桌宠和 OBS 选中「绒毛」后，按当前时间和北京经纬度自动计算日月光照、环境光和软阴影。瞳孔随受光变化，轮廓毛和外层绒毛带有毛丝高光。日落后，桌宠右上角会出现灯泡，点击可开关补光。日出时自动关灯并隐藏图标。 |
| 桌面体验 | Codex 状态通知复用 MCP 连接。修复 Windows 拖动松手时的窗口闪烁，以及猫咪低头时项圈遮挡口鼻的问题。 |

## 从源码运行

准备 Node.js、Rust 及当前平台的 Tauri 2 构建依赖。在仓库根目录执行：

```sh
npm ci
npm run tauri:dev
```

右键点击桌宠打开设置，可选择渲染模式、键盘布局和 AI 自动敲键。单独运行 `npm run dev` 可预览前端；打开 `http://localhost:1420/preview/fur.html` 可对照不同花色的毛层。

## 接入 AI 客户端

启动桌宠后，在支持 HTTP MCP 的客户端添加 `http://127.0.0.1:27420/mcp`。需要自动显示会话进度时，从桌宠的 AI 伴侣设置复制对应客户端的接入说明，按提示配置事件钩子。使用 Stdio 的客户端可将 BetaCat 可执行文件设为命令，参数为 `--mcp`。

## 版本与来源

**V5.2.4_r01** 中，`5.2.4` 表示上游基线，`r01` 表示 BetaCat 在该基线上的第一个修订版。下一次基于同一版本发版时使用 `V5.2.4_r02`。运行 `npm run tauri:build` 可生成当前平台的桌面安装包。[项目发布页](https://github.com/tianyamignyue/kurocat/releases)

BetaCat 源自 [KuroCat](https://github.com/qianyiai/KuroCat)，沿用 [MIT 许可证](LICENSE)。
