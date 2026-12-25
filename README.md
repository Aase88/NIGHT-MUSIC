![NIGHT MUSIC](./splash.png)

# NIGHT MUSIC

> 极夜之光工作室（NYEG Studio）出品 · 把夜晚留给音乐。

NIGHT MUSIC 是以极夜深色与高亮青柠/荧光绿为视觉语言的音乐播放器项目。Windows 端基于 C# / .NET 8 + WPF 进行原生重构，不依赖 Electron 或 WebView；Android 端沿用 WebView 网页套壳方案，在原生容器内运行 HTML/CSS/JS 界面，针对手机横屏完成布局与交互适配，兼顾轻量与美观。

## 平台与分工

| 平台 | 当前版本 | 维护 / 提供者 | 说明 |
| --- | --- | --- | --- |
| Windows 原生版 | v0.2.0+ | [linyu1334](https://github.com/linyu1334/NIGHT-MUSIC) | C# / .NET 8 + WPF 原生重构，不依赖 Electron / WebView；三平台扫码登录、本地音乐、JS / 洛雪 LX 自定义音源 |
| Windows 早期版 | v0.1.0 | Aase88（本仓库） | Electron / WebView 套壳源码与便携版，保留作历史与基础参考 |
| Android 版 | Beta1 / 持续适配 | Aase88 / NYEG 技术担当 | 基于原 APK 与 WebView 资源维护，做横屏/交互/歌词/界面修复 |

> Windows 原生版由 **linyu1334** 提供，源码与后续更新见：[linyu1334/NIGHT-MUSIC](https://github.com/linyu1334/NIGHT-MUSIC)
> linyu1334 保留了本仓库早期 `Aase88/NIGHT-MUSIC` 的提交历史与初代源码。

## 视觉与设计

- 黑底 / 磨砂 / 冷光，极夜黑 + 荧光绿 / 青柠强调色
- 3D 倾斜封面、双语大歌词、底部胶囊控制台、顶部磨砂导航
- 液态玻璃克制使用：只准一层，文字与控制台不跟着扭，低配自动降级固态亚克力

- 交互：PC 封面鼠标视差；移动端手滑倾斜带阻尼；控制台 / 导航固定

## 核心功能

- 本地音乐导入：文件 / 文件夹，读取标题、歌手、专辑、封面、时长，匹配 `.lrc` 歌词
- 在线搜索与播放：网易云 / QQ / 酷狗 / 汽水等渠道折腾史很长，当前按可用接口走
- 自定义音源：支持原 APK 的 JS 音源脚本（`search` / `getUrl` / `getLyric`）；Windows 0.4.0+ 另支持洛雪 LX 解析源
- 平台扫码登录：Windows 原生版内置网易云 / QQ / 酷狗扫码协议，凭据只存本机
- 歌单与播放：列表循环 / 单曲 / 随机、播放队列、进度与音量、歌词同步、漫游、我的喜欢
- 外观与检查更新：黑底极夜风；更新走 GitHub Releases API，比对 `tag_name` 与当前版本

## 下载与 Releases

- 本仓库 Releases：提供早期 Windows 便携版（v0.1.0）与 Android APK
- Windows（原生 v0.1.0+）：可在 [linyu1334/NIGHT-MUSIC Releases](https://github.com/linyu1334/NIGHT-MUSIC/releases) 下载 `NIGHT_MUSIC_Setup_0.4.0.exe`
- Android：群文件 / Releases 获取 APK；安装未知应用记得允许

## 历史与说明

- 项目起源于极夜之光工作室（NYEG Studio），英文 New Year's Eve Gala，G 谐音“极 / 光”
- 早期 `Aase88/NIGHT-MUSIC` 的 Electron 源码、`resources/app/` 与 `assets/www` 作为历史保留
- Android 由极夜之光工作室（NYEG Studio）独立开发，Aase88 发布；Windows 原生重构由 linyu1334 提供
- 自定义音源脚本在本机执行并可访问网络，只导入可信来源脚本
- 测试包可能未做正式签名，系统提示风险时请自行核对文件

---

**NIGHT MUSIC · 把夜晚留给音乐。**
NYEG · 极夜之光工作室 · 黑暗中的一道光
