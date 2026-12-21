<div align="center">
  <img src="assets/icon.png" width="112" alt="NIGHT MUSIC 图标" />
  <h1>NIGHT MUSIC</h1>
  <p><strong>把夜晚留给音乐。</strong></p>
  <p>原生 Windows 桌面播放器 · Android 手机横屏适配版</p>
  <p>
    <a href="https://github.com/linyu1334/NIGHT-MUSIC/releases/latest"><img src="https://img.shields.io/github/v/release/linyu1334/NIGHT-MUSIC?label=release&color=9ee800" alt="最新版本"></a>
    <img src="https://img.shields.io/badge/Windows-.NET%208%20%2F%20WPF-512BD4" alt="Windows" />
    <img src="https://img.shields.io/badge/Android-0.2.0%20%E6%A8%AA%E5%B1%8F%E7%89%88-3DDC84" alt="Android" />
  </p>
</div>

---

NIGHT MUSIC 是一个以深色和高亮青柠色为视觉语言的音乐播放器项目。桌面端使用 **C# / .NET 8 + WPF** 原生重写，不依赖 Electron、WebView 或网页容器；Android 端基于原 8.10 应用完成**手机横屏适配**，针对高度较低的横屏屏幕重新排布首页、播放页、搜索、设置和扫码登录。

## 下载

| 平台 | 最新构建 | 说明 |
| --- | --- | --- |
| Windows 10/11 x64 | [NIGHT_MUSIC_Setup_0.4.0.exe](https://github.com/linyu1334/NIGHT-MUSIC/releases/latest/download/NIGHT_MUSIC_Setup_0.4.0.exe) | Inno Setup 安装包（约 50 MB），当前用户安装，可选桌面快捷方式 |
| Android | [NIGHT_MUSIC_0.2.0_Android_Landscape.apk](https://github.com/linyu1334/NIGHT-MUSIC/releases/latest/download/NIGHT_MUSIC_0.2.0_Android_Landscape.apk) | 手机横屏版（约 620 KB），仅横屏（sensorLandscape），minSdk 24 / targetSdk 34 |

> 为兼容 GitHub Release 的下载文件名，发布页中的两个文件分别命名为 `NIGHT_MUSIC_Setup_0.4.0.exe` 与 `NIGHT_MUSIC_0.2.0_Android_Landscape.apk`；它们对应 Windows 安装包 `NIGHT MUSIC Setup 0.4.0.exe` 和 Android 包 `NIGHT MUSIC_0.2.0_手机横屏版.apk`，文件内容未做改动。

也可以在 [Releases](https://github.com/linyu1334/NIGHT-MUSIC/releases) 页面查看全部版本、更新说明与校验值。

## 界面预览

<p align="center">
  <img src="docs/screenshots/home.png" alt="NIGHT MUSIC 桌面版首页" width="880" />
</p>
<p align="center"><sub>Windows 0.4.0 · 首页</sub></p>

| 收起侧边栏 | 平台账号扫码登录 |
| --- | --- |
| <img src="docs/screenshots/sidebar-collapsed.png" alt="收起侧边栏" /> | <img src="docs/screenshots/settings-accounts.png" alt="平台账号与扫码登录" /> |

## 功能亮点

### Windows 原生桌面版

- **原生界面**：C# / .NET 8 + WPF，不依赖 Electron 或 WebView；自包含发布，安装后无需另装 .NET 运行时。
- **本地音乐**：导入文件 / 文件夹或直接拖进窗口，读取标题、歌手、专辑、封面与时长，自动匹配同名 `.lrc` 歌词。
- **在线搜索与播放**：网易云音乐、QQ 音乐、酷狗音乐多渠道搜索；支持在线歌词（含网易云 / QQ 翻译）与在线音频缓存。
- **平台账号**：设置 → 账号内置三平台扫码登录，登录凭据只保存在本机。
- **自定义音源**：支持原 APK 格式的 JS 音源（搜索 / 播放 / 歌词），也支持 0.4.0 新增的**洛雪（LX Music）自定义解析源**；LX 源用于解析内置搜索得到的歌曲，不作为搜索源出现在搜索页。
- **播放体验**：列表循环 / 单曲循环 / 随机播放、播放队列、进度与音量、当前歌曲 / 专辑封面 / 歌词同步。
- **桌面适配**：侧边栏可收起为图标栏（`Ctrl+B`）、页面整页滑入动画、窗口位置与大小记忆、系统媒体键、任务栏进度、深色标题栏与完整键盘快捷键。

### Android 手机横屏版

- **横屏专用布局**：在 `640×360`、`844×390`、`915×412` 等短屏上保持首页双栏、播放页左右分栏和完整底部控制条。
- **扫码与设置**：扫码登录弹窗改为“左二维码 / 右信息”双栏；设置页保持左侧菜单 + 右侧面板。
- **原生修复**：修复 Android 14+ 注册广播未指定导出标志导致的启动崩溃；针对挖孔屏启用 `shortEdges` 全屏布局，并去除左右安全区留白。
- **触控与输入**：扩大可点区域、输入框使用 16px 字号避免输入法缩放、适配 `env(safe-area-inset-*)`。

> Android 版基于原 8.10 APK 的 WebView 壳与资源进行适配，仅发布横屏包。桌面版与 Android 版是同一项目的两条平台线，版本号独立：桌面 `0.4.0`，Android `0.2.0`。

## 最新更新

### Windows 0.4.0

- 新增 **洛雪（LX Music）自定义解析源**：设置 → 音源可导入 `lx-music-source-*.js`，内置解析失败时自动尝试已启用的 LX 源。
- 新增 **Inno Setup 安装包**：支持自定义安装目录、开始菜单 / 桌面快捷方式和卸载；默认当前用户安装，不需要管理员权限。
- 版本号升级为 `0.4.0`。

### Android 0.2.0

- 手机横屏布局全面适配：首页、播放页、扫码登录、设置、搜索、漫游、歌单与播放队列。
- 修复真机启动闪退（Android 14+ 广播导出标志）。
- 真机全屏：取消左右留白，适配挖孔屏；版本号 `0.2.0`（versionCode `70`）。

## 安装说明

### Windows

1. 下载并运行 `NIGHT_MUSIC_Setup_0.4.0.exe`。
2. 按向导选择安装目录；默认安装到 `%LOCALAPPDATA%\Programs\NIGHT MUSIC`，当前用户安装，无需管理员权限。
3. 安装程序可选择创建桌面快捷方式，并可从开始菜单启动。
4. 当前安装包**未做代码签名**。如果出现 SmartScreen 提示，请核对下方 SHA-256 后选择“更多信息 → 仍要运行”。

Windows 版用户数据保存在 `%APPDATA%\NIGHT MUSIC Native`，卸载不会删除用户数据。

### Android

1. 下载 APK 后在手机上允许“安装未知应用”。
2. 包名为 `com.nightmusic.app`，仅横屏显示；建议在手机横屏方向使用。
3. 若手机已安装原版 8.10，需要先卸载原版再安装（两者签名不同，无法覆盖升级；卸载会清除原应用的本地歌曲库、登录状态和设置）。

## 文件校验（v0.4.0 发布）

| 文件 | SHA-256 |
| --- | --- |
| `NIGHT_MUSIC_Setup_0.4.0.exe` | `89f0dfcfafe1b7467f82722cb9dfdeeb5e3fbd30b81955c301b5d5cddd574e56` |
| `NIGHT_MUSIC_0.2.0_Android_Landscape.apk` | `e2012252ef6c3559de2ca2338fde4739c6004e20b733caf19748f730264ece03` |

## 快捷键（Windows）

| 快捷键 | 作用 |
| --- | --- |
| `Space` | 播放 / 暂停 |
| `Ctrl+←` / `Ctrl+→` | 上一首 / 下一首 |
| `Ctrl+F` | 搜索 |
| `Ctrl+O` | 导入本地文件 |
| `Ctrl+B` | 收起 / 展开侧边栏 |
| `Ctrl+L` | 喜欢当前歌曲 |
| `Ctrl+1` … `Ctrl+5` | 首页 / 漫游 / 搜索 / 本地音乐 / 我的喜欢 |
| `Esc` | 返回 / 关闭浮层 |
| `F11` | 最大化 / 还原 |

## 技术栈与致谢

- 桌面界面与播放：C# / .NET 8、WPF、Windows 原生媒体组件
- 自定义音源运行时：[Jint](https://github.com/sebastienros/jint)、System.Text.Encoding.CodePages
- 本地音乐标签：[TagLibSharp](https://github.com/mono/taglib-sharp)
- 登录二维码：[QRCoder](https://github.com/codebude/QRCoder)
- 安装包制作：[Inno Setup](https://jrsoftware.org/isinfo.php)
- 平台扫码登录协议参考：[guohuiyuan/music-lib](https://github.com/guohuiyuan/music-lib)（MIT，仅移植协议步骤，未引入其运行时依赖）

## 仓库历史

本仓库已合并保留早期 [Aase88/NIGHT-MUSIC](https://github.com/Aase88/NIGHT-MUSIC) 的提交历史：

- `main` 分支包含完整的合并历史。`resources/app/` 保留了早期 Electron 版本的源码与资源（原 0.1.0），当前主线版本仍以本文档介绍的 0.4.0 / Android 0.2.0 构建为准。
- `Android` 分支保留了原 Android 适配阶段的 `assets/www` 资源。
- `0.1.0` 与 `v0.4.0` 的标签及发布记录均已保留，历史版本可在 [Releases](https://github.com/linyu1334/NIGHT-MUSIC/releases) 中查看。

> `Aase88/NIGHT-MUSIC` 原仓库保持不变；本次合并将历史、资源与发布记录整合在本仓库中。

## 说明与已知限制

- 本项目目前为测试版；在线曲库的可用性、VIP 曲目播放与歌词获取取决于对应平台接口、账号权益及自定义音源状态，不保证所有歌曲都能播放或长期可用。
- 自定义音源脚本在本机执行，并可通过网络请求访问接口；请只导入可信来源的脚本。
- Windows 安装包未签名，Android APK 使用测试签名；Windows SmartScreen 或手机安全软件可能提示风险。
- 当前仓库主要用于项目介绍与构建发布。原 NIGHT MUSIC 8.10 APK 的版权归原作者所有；桌面版为面向 Windows 的原生重构，Android 版为在原 APK 基础上进行的适配构建。仓库暂未添加开源许可证，使用与分发前请确认拥有相应授权。

---

<p align="center">
  <strong>NIGHT MUSIC</strong> · 把夜晚留给音乐。<br>
  <sub>欢迎在 <a href="https://github.com/linyu1334/NIGHT-MUSIC/issues">Issues</a> 反馈问题或提出建议。</sub>
</p>
