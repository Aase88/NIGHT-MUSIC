<div align="center">
  <img src="assets/icon.png" width="112" alt="NIGHT MUSIC 图标" />
  <h1>NIGHT MUSIC</h1>
  <p><strong>把夜晚留给音乐。</strong></p>
  <p>极夜之光工作室（NYEG Studio）出品 · Windows 与 Android 音乐播放器</p>
  <p>
    <a href="https://github.com/Aase88/NIGHT-MUSIC/releases/latest"><img src="https://img.shields.io/github/v/release/Aase88/NIGHT-MUSIC?label=release&color=9ee800" alt="最新版本"></a>
    <img src="https://img.shields.io/badge/Windows-0.2.6%20Portable-512BD4" alt="Windows 0.2.6 Portable" />
    <img src="https://img.shields.io/badge/Android-v0.2.3%20%E6%A8%AA%E5%B1%8F-3DDC84" alt="Android v0.2.3 横屏" />
  </p>
</div>

---

NIGHT MUSIC 是一个以极夜深色与高亮青柠 / 荧光绿为视觉语言的音乐播放器项目。Windows 端提供单文件便携版，包含迷你播放器、全局快捷键与桌面歌词；Android 端基于 WebView 容器维护手机横屏适配版。

本仓库由 **Aase88** 与 **linyu1334** 共同维护，是原 `Aase88/NIGHT-MUSIC` 与 `linyu1334/NIGHT-MUSIC` 两个仓库合并后的统一主仓库。

## 下载

| 平台 | 最新构建 | 版本与说明 |
| --- | --- | --- |
| Windows 10/11 x64 | [NIGHT-MUSIC-0.2.6-Portable.exe](https://github.com/Aase88/NIGHT-MUSIC/releases/latest/download/NIGHT-MUSIC-0.2.6-Portable.exe) | **0.2.6** · 单文件便携版，约 94.1 MiB，未签名 |
| Android | [NIGHT_MUSIC_0.2.3_Android_Landscape.apk](https://github.com/Aase88/NIGHT-MUSIC/releases/latest/download/NIGHT_MUSIC_0.2.3_Android_Landscape.apk) | **v0.2.3**（versionCode 74）· 手机横屏，约 665 KiB |

更多历史版本、校验值与更新说明见 [Releases](https://github.com/Aase88/NIGHT-MUSIC/releases)。

> 下载时如果浏览器自动给 APK 加上了 `.1` 后缀，请重命名去掉 `.1` 后再安装。

## 最新更新

### Windows 0.2.6

0.2.6 是播放兼容与歌词鼠标穿透修复版，包含 0.2.5 的全部功能。

- **LX 解析地址失效自动回退**：解析地址 7 秒内没有音频数据或发生加载错误时，自动丢弃该地址并回退到平台直连接口，不再无提示卡住。
- **更明确的播放提示**：QQ VIP 曲目在未登录且没有可用 LX 解析源时，会明确提示需要登录 / 会员；咪咕等可用直连的来源可自动回退播放。
- **桌面歌词默认鼠标穿透**：开启桌面歌词后默认锁定歌词位置，不再挡住主窗口点击；需要拖动时在「设置 → 界面设置」取消勾选「锁定歌词位置」。旧配置会迁移为锁定状态。
- **迷你播放器**：显示封面、歌名、歌手、上一首 / 播放暂停 / 下一首与进度条；可拖动、置顶，并可一键恢复主窗口。
- **全局快捷键**：见下方「全局快捷键」。
- **桌面歌词**：可选 1 / 2 / 3 行、歌词颜色、字号 18–48px；当前行按进度填充高亮，支持翻译行。

### Android v0.2.3

- 手机横屏适配版，包名 `com.nightmusic.app`，仅横屏显示。
- `versionName` 为 `v0.2.3`，`versionCode` 为 74，`minSdk` 24 / `targetSdk` 34。
- 下载后请在手机上允许「安装未知应用」。

## 功能亮点

- **本地音乐**：导入文件 / 文件夹，读取标题、歌手、专辑、封面与时长，匹配 `.lrc` 歌词。
- **在线搜索与播放**：支持网易云 / QQ / 酷狗 / 咪咕等渠道；在线曲库与 VIP 曲目的可用性取决于平台接口、账号权益与解析源状态。
- **自定义音源**：兼容原 APK 的 JS 音源脚本（`search` / `getUrl` / `getLyric`），Windows 版支持洛雪 LX 解析源并在失效时自动回退直连。
- **平台账号**：设置内提供平台登录入口，登录凭据仅保存在本机。
- **歌单与播放**：列表循环 / 单曲循环 / 随机播放、播放队列、进度与音量、歌词同步、漫游、我的喜欢。
- **桌面体验**：迷你播放器、置顶、全局快捷键、桌面歌词。
- **界面风格**：极夜黑底、磨砂冷光、荧光绿 / 青柠强调色；3D 倾斜封面、双语歌词、底部胶囊控制台。

## 安装说明

### Windows

1. 下载并运行 `NIGHT-MUSIC-0.2.6-Portable.exe`，无需安装。
2. 本版本未做代码签名，SmartScreen 可能提示未知发布者；请先核对下方 SHA-256，再选择「更多信息 → 仍要运行」。
3. 用户数据与登录凭据保存在本机，不会上传到仓库。

### Android

1. 下载 `NIGHT_MUSIC_0.2.3_Android_Landscape.apk`，允许「安装未知应用」后安装。
2. 本包仅支持手机横屏布局，建议在横屏方向使用。
3. 如系统提示签名不一致或无法覆盖安装，请先备份本地数据并卸载旧版本，再安装本版本。

## 全局快捷键（Windows）

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl + Alt + Space` | 播放 / 暂停 |
| `Ctrl + Alt + ←` | 上一首 |
| `Ctrl + Alt + →` | 下一首 |
| `Ctrl + Alt + ↑` | 音量加 |
| `Ctrl + Alt + ↓` | 音量减 |
| `Ctrl + Alt + Shift + M` | 显示 / 隐藏迷你窗口（迷你与主窗口间切换） |

## 文件校验（v0.2.6 发布）

| 文件 | 大小 | SHA-256 |
| --- | --- | --- |
| `NIGHT-MUSIC-0.2.6-Portable.exe` | 98,660,880 字节 | `071c6612bf7e5867f1968d5e66cb41c801af0479bedee237d3f548cc9784f19f` |
| `NIGHT_MUSIC_0.2.3_Android_Landscape.apk` | 680,488 字节 | `8c74c082df4d73c4e662b03d9ca165c0a4328252f28a112211ee42d53547e1b2` |

Windows 可在 PowerShell 中执行 `Get-FileHash .\NIGHT-MUSIC-0.2.6-Portable.exe -Algorithm SHA256`；Android 发布包请在下载后核对一致再去安装，或直接对照同版本 Release 中的 `SHA256SUMS-0.2.6.txt`。

## 团队与仓库历史

- **Aase88**：项目发起、Android 端适配与发布。
- **linyu1334**：Windows 端重构与更新，本仓库共同维护者。
- 本仓库的 `main` 分支已合并 `linyu1334/NIGHT-MUSIC` 的主线历史、界面截图与设计资料；`resources/app/` 保留早期 Electron / WebView 0.1.0 源码，`Android` 分支保留早期 Android 适配阶段资源。
- 旧仓库 `linyu1334/NIGHT-MUSIC` 已设置为只读归档，并在 README 顶部保留了迁移说明；后续开发、发布与问题反馈统一在本仓库进行。
- `assets/icon.png` 与 `docs/screenshots/`（收起侧边栏、平台扫码登录等）一并归档自 `linyu1334/NIGHT-MUSIC`，作为界面设计资料保留；实际发布内容以下载区与 Releases 为准。
- 早期 `0.1.0` 的标签与发布记录、`linyu1334` 仓库的历史标签均予保留。

<details>
<summary>历史界面设计资料（来自 linyu1334/NIGHT-MUSIC）</summary>

<p align="center">
  <img src="docs/screenshots/home.png" alt="NIGHT MUSIC 首页界面存档" width="880" />
</p>
<p align="center"><sub>Windows 原生重构阶段的首页界面资料</sub></p>

| 收起侧边栏 | 平台账号扫码登录 |
| --- | --- |
| <img src="docs/screenshots/sidebar-collapsed.png" alt="收起侧边栏" /> | <img src="docs/screenshots/settings-accounts.png" alt="平台账号与扫码登录" /> |

</details>

## 说明与已知限制

- 本项目目前为测试版；在线曲库的可用性、VIP 曲目播放与歌词获取取决于对应平台接口、账号权益及自定义音源状态，不保证所有歌曲都能播放或长期可用。
- 自定义音源脚本在本机执行并可访问网络，请只导入可信来源的脚本。
- Windows 便携版未做代码签名，Android 安装包使用测试签名；Windows SmartScreen 或手机安全软件可能提示风险，请核对 SHA-256 后自行决定是否运行。
- 当前仓库主要用于项目介绍与构建发布，暂未添加开源许可证；使用与分发前请确认拥有相应授权。

---

<p align="center">
  <strong>NIGHT MUSIC</strong> · 把夜晚留给音乐。<br>
  <sub>NYEG · 极夜之光工作室 · 黑暗中的一道光</sub><br>
  <sub>欢迎在 <a href="https://github.com/Aase88/NIGHT-MUSIC/issues">Issues</a> 反馈问题或提出建议。</sub>
</p>
