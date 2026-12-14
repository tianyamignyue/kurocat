# BetaCat

BetaCat 是一只透明置顶的桌面猫，基于 [KuroCat](https://github.com/qianyiai/KuroCat) 开发。你打字时，它用前爪和尾巴一起敲键。多个 AI 编程任务同时进行时，它会举爪指向刚刚更新的会话。

[下载 BetaCat](https://github.com/tianyamignyue/kurocat/releases) · [从源码运行](#从源码运行) · [接入 AI 客户端](#接入-ai-客户端)

[English](docs/i18n/README.en.md) · [繁體中文](docs/i18n/README.zh-TW.md) · [日本語](docs/i18n/README.ja.md) · [한국어](docs/i18n/README.ko.md) · [Español](docs/i18n/README.es.md) · [Português](docs/i18n/README.pt-BR.md) · [Русский](docs/i18n/README.ru.md) · [Deutsch](docs/i18n/README.de.md)

## V5.2.4_r01 · 昼夜光照与 Codex 操作详情

右键点击桌宠，将「渲染模式」设为**绒毛**。白天，奶牛猫脚边的影子会随着太阳移动。到了傍晚，它的瞳孔会逐渐放大。入夜后，点右上角的灯泡，猫脸、键盘和鼠标会一起被暖光照亮。日出时灯会自动关闭，图标也会隐藏。

| 从早到晚的桌面光影 · 加速演示 | 经典 3D 与绒毛 · 同一姿势对照 |
| :---: | :---: |
| [![奶牛猫在日照下的投影随时间转向，夜间开灯后键鼠和猫咪一起变暖](docs/betacat-daylight.gif)](docs/betacat-daylight.gif) | [![橘猫、布偶猫和奶牛猫从经典 3D 切换到绒毛，展示脸颊边缘和眼睛的变化](docs/betacat-fur.gif)](docs/betacat-fur.gif) |

- **日月光照**只在绒毛模式下启用。桌宠和 OBS 根据当前时间与北京经纬度计算日月位置。投影离猫咪越远，边缘越柔和，最深处的不透明度为 50%。
- **毛发和配件**共享同一套光照。侧光下能看见脸颊、前臂和尾巴边缘的毛丝高光。项圈、键鼠、触控板、数位板、手柄，以及钓鱼时的鱼竿、鱼和水面也会随光线变化。

### Codex 正在做什么

上一版能看出哪个会话在忙，这一版还能看到 Codex 在哪个项目里做了什么。图中，Codex 修改了 `scene.ts`，随后构建前端，任务条显示「构建前端 · 成功 · 2.4 秒」。需要回答问题或批准操作时，任务条会提示你。

| 本版新增 · Codex 操作与结果 | 上版新增 · 多会话任务条 |
| :---: | :---: |
| [![Codex 搜索代码、修改文件、构建前端并等待回答](docs/betacat-codex.gif)](docs/betacat-codex.gif) | [![两个 AI 会话分别更新，猫咪举爪指向任务条并挥爪收起列表](docs/betacat-sessions.gif)](docs/betacat-sessions.gif) |

演示使用示例会话。接入自己的项目时，请先[同步 AI 任务状态](#接入-ai-客户端)。操作结果、耗时和失败退出码取决于客户端回传的信息。

## V5.1.9_r01 · 猫爪、尾巴和任务条

| 87 键 TKL · 前爪和尾巴分工 | 钓鱼 · 握竿、摇轮、捧鱼 |
| :---: | :---: |
| [![左右前爪交替敲键，尾巴伸向 Insert 键](docs/betacat-keyboard.gif)](docs/betacat-keyboard.gif) | [![黑猫用前爪握住鱼竿、转动卷线器，钓起鲑鱼后用双爪捧住](docs/betacat-fishing.gif)](docs/betacat-fishing.gif) |

- **87 键键盘**按实物比例建模，45° 透视镜头按键盘宽度取景。尾巴可以弯起来按 Insert，够不到的键由前爪接手。前爪伸出去时，肩膀和身体也会跟着动。钓鱼时，同一套动作控制让爪子贴住鱼竿和卷线器。
- **多会话任务条**分别显示客户端图标、会话名和状态。完成的任务移到顶部，猫咪用右爪指向更新，用左爪横扫展开或收起列表。只想看进度时，可以关闭「AI 工作时自动敲键」。
- 桌宠和 OBS 从这一版开始支持在经典 3D 和**双层绒毛**之间切换。轮廓毛勾出脸颊和身体的边缘，毛尖反光随视角变化。上方的花色对照录自 V5.2.4_r01。

这一版还让 Codex 通知复用 MCP 连接，修复了 Windows 拖动结束时的闪烁和低头时项圈遮挡口鼻的问题。[观看 V5.1.9_r01 原版演示](docs/betacat-v5.1.9-r01-demo.gif)

## 从源码运行

准备好 Node.js、Rust 和当前平台的 Tauri 2 构建依赖，在仓库根目录运行以下命令。

```sh
npm ci
npm run tauri:dev
```

### 在浏览器里对比毛发和光照

运行 `npm run dev`，打开[毛皮预览页](http://localhost:1420/preview/fur.html)。勾选「定格对比」后切换花色和毛层，就能在同一个姿势下比较效果。也可以选择地点和日期，拖动「当地时间」观察影子，或选择动作后点击「播放」。这些设置只影响预览。

[![毛皮预览页切换三花猫的毛层和光照，在东京入夜后开灯，最后播放开心动作](docs/betacat-preview.gif)](docs/betacat-preview.gif)

## 接入 AI 客户端

1. 启动 BetaCat。在支持 HTTP MCP 的客户端中添加 `http://127.0.0.1:27420/mcp`。使用 Stdio 时，将 BetaCat 可执行文件设为命令，参数为 `--mcp`。
2. 在桌宠设置中打开「AI 任务联动 & MCP」，点击「同步 AI 任务状态」，按对应客户端的说明配置事件钩子。
3. 在客户端发起任务，查看猫咪上方的会话任务条。并行打开另一个会话，可以看到两条独立的进度更新。

## 版本与来源

**V5.2.4_r01** 中的 `5.2.4` 是 KuroCat 上游版本，`r01` 是 BetaCat 在该版本上的第一次修订。同一基线的下一次修订为 `V5.2.4_r02`。运行 `npm run tauri:build` 可生成当前平台的安装包。桌宠只从 [BetaCat 发布页](https://github.com/tianyamignyue/kurocat/releases) 检查正式版更新。

钢琴演奏、节奏模式、水族箱、技能广场、皮肤广场和阿拉伯语界面来自本次同步的 [KuroCat 上游版本](https://github.com/qianyiai/KuroCat/blob/9c36c2280d9a8015676aabfae67f3facd1123a65/README.md)，功能说明和贡献者名单见原项目。BetaCat 沿用 [MIT 许可证](LICENSE)。
