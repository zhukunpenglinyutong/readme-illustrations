<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/feature-dark.webp">
  <img src="./assets/feature-light.webp" alt="README Illustrations 将波形预览与生成这条曲线的调节面板组合成一张配图。" width="100%">
</picture>

# README Illustrations

[English](README.md) · **简体中文** · [浅色预览](assets/feature-light.webp) · [深色预览](assets/feature-dark.webp)

用真实产品截图制作 GitHub README 头图和功能介绍图。这个 Skill 让编程助手编写 Playwright 截图脚本、选择裁剪区域、安排文案。随附的 Node.js 工具从同一份 HTML 导出深浅两版 WebP。产品界面更新后，沿用场景脚本和排版就能重新出图。

## 从截图到配图

在 [JetBrains CC GUI](https://github.com/zhukunpenglinyutong/jetbrains-cc-gui) 的例子里，左图是完整的 IDE 聊天面板。右图从中取出测试结果和文件改动列表，读者可以同时看到改了哪些文件、测试是否通过。

<table>
  <tr><th width="25%">原始截图</th><th width="75%">README 功能介绍图</th></tr>
  <tr>
    <td><img src="./assets/showcase/edits-zh.png" alt="含文件改动、测试、输入框和工具栏的完整 IDE 面板"></td>
    <td><img src="./assets/showcase/jetbrains-zh.webp" alt="上方展示通过的测试，下方列出本次会话修改的文件"></td>
  </tr>
</table>

| [Desktop CC GUI](https://github.com/zhukunpenglinyutong/desktop-cc-gui) · 提交前检查 | [VS Code CC GUI](https://github.com/zhukunpenglinyutong/vscode-cc-gui) · 用量趋势 |
| --- | --- |
| ![待提交的文件和逐行差异](assets/showcase/desktop-zh.webp) | ![用演示数据呈现 Token 总量和每日用量](assets/showcase/vscode-zh.webp) |

## 让 AI 帮你安装

把这段话发给 Codex 或 Claude Code。

```text
帮我按仓库说明，把这个 Skill 装到当前助手的个人技能目录。
装好依赖后跑一下自带的示例，把生成的浅色和深色两张图给我看看。
https://github.com/zhukunpenglinyutong/readme-illustrations
```

看到两张图后，就可以直接[给自己的项目配图](#配合编程助手使用)了。

## 先跑一次示例

准备 **Node.js 20 或更高版本**、npm 和 Google Chrome。使用其他 Chromium 浏览器时，把环境变量 `CHROMIUM_PATH` 设为可执行文件的完整路径。脚本依赖 `playwright-core`，安装时不会下载浏览器。

```sh
git clone https://github.com/zhukunpenglinyutong/readme-illustrations.git
cd readme-illustrations
npm ci --prefix scripts --ignore-scripts
npm run demo --prefix scripts
```

打开 `artifacts/images/feature-light.webp` 和 `artifacts/images/feature-dark.webp` 就能看到结果。示例会操作自带的[波形编辑器](examples/contour.html)，调节滑块，截取深浅两版界面，再生成本页头图。装好依赖后可离线运行，无需账号、API Key 或 AI 助手。不同系统的字体和显示效果可能略有差异。

## 配合编程助手使用

如果助手已经装好了 Skill，打开要配图的项目，新开一个会话，按下表调用。手动安装时，将仓库克隆到对应的个人安装目录，再进入该目录安装依赖。

| 编程助手 | 个人安装目录 | 在新会话中调用 |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/readme-illustrations` | `$readme-illustrations` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `~/.claude/skills/readme-illustrations` | `/readme-illustrations` |

其他助手可以直接读取 [SKILL.md](SKILL.md)，请保留整个目录。调用时，告诉助手你想展示哪项功能。

> 用 README Illustrations 做一张介绍代码审查的配图。启动本地网页，用演示数据展示如何选中文件、预览差异。分别导出浅色和深色版本，先给我看图，暂时别改 README。

> 用我提供的两张已脱敏截图，把设置面板放在效果预览前面，配上简短的中文标题和说明。保留排版文件，方便下次更新。

助手会根据你的界面调整操作步骤、文案和裁剪坐标。如果产品只有原生窗口，且没有浏览器可访问的预览，可以直接提供截图。

## 直接使用脚本

**已有截图时**，可以先用[模板](templates/feature.html)和自带素材验证渲染。

```sh
node scripts/render.mjs templates/feature.html --out artifacts/images
```

将 `templates/feature.html` 和 `templates/base.css` 复制到独立工作目录，把两处 `sample/main-*.png` 改成该目录下的实际图片路径。用 `--shot-w` 和 `--shot-h` 设置截图时的 CSS 视口宽高，然后调整每块裁剪的位置。比如，2 倍截图的原图为 2240 × 1280 像素，对应的 CSS 视口是 1120 × 640。

**需要反复截图时**，安装好依赖后，在仓库根目录执行以下命令。截图脚本会创建 `artifacts/pages/sample`。首次运行时将 HTML 和 CSS 复制到它的上级目录，之后界面变化时只需重跑截图和渲染两步。

```sh
node scripts/capture.mjs examples/scene.mjs --out artifacts/pages/sample
cp -n templates/feature.html templates/base.css artifacts/pages/
node scripts/render.mjs artifacts/pages/feature.html --out artifacts/images
```

为自己的项目配图时，请新建空目录，参照 [examples/scene.mjs](examples/scene.mjs) 填写预览地址和界面操作，同时更新图片名称、视口尺寸和裁剪坐标，避免误用演示图。

| 参数 | 作用 |
| --- | --- |
| `--themes light` 或 `--themes dark` | 仅输出指定主题，默认两种都生成。 |
| `--scale 2` | 设置截图或渲染的设备缩放倍数。 |
| `--only main` | 只拍摄指定名称的截图，多个名称用英文逗号分隔。 |
| `--skip-seed` | 跳过演示数据初始化。新一轮运行不会继承上次的浏览器存储。 |
| `--timeout 120000` | 设置每次截图或初始化的超时时间，单位为毫秒。 |
| `--quality 0.88` | 设置 WebP 质量，取值为 0 到 1。 |

场景钩子、配色和裁剪细节见[排版指南](references/layouts.md)。两个脚本都支持 `--help`。运行 `npm test --prefix scripts` 可执行浏览器测试。

## 放进 README

把检查过的 WebP 成图复制到目标项目的 `assets/` 目录。按 README 所在位置调整相对路径，并在 `alt` 中写明图片展示的内容。

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/feature-dark.webp">
  <img src="./assets/feature-light.webp" alt="波形预览和振幅、线条数量、相位三个调节控件">
</picture>
```

## 隐私和常见问题

- **原始截图保留整个视口。** 使用临时账号和演示数据，妥善保存原始 PNG 和 `*-failed.png` 失败截图。CSS 裁剪不会清除原图里的信息。发布前检查目标项目中准备提交的文件。
- **截图失败时**，命令行会提示出错步骤，省略可能含有凭据的浏览器和场景异常原文。请检查对应步骤，在本地查看可能生成的失败截图。自行编写的场景也要避免把敏感信息写入日志。
- **执行前先检查场景脚本。** 它以本机 Node.js 权限运行，可以操作应用并访问网络。排版页面也应来自可信来源。渲染器会在浏览器内提供本地素材，拦截外部 HTTP 资源和 WebSocket 连接。
- **提示缺图或裁剪为空。** 确认素材位于 HTML 同级或子目录，核对深浅两套路径和裁剪尺寸。批量渲染中途失败时，之前的文件仍可能保留。发布前建议用空目录重新导出。
- **Chrome 启动失败。** 检查浏览器安装位置和 `CHROMIUM_PATH`。如果是产品页面加载较慢，在 `prepare(page)` 中等待目标控件出现，并查看可能生成的失败截图。

## 许可

[MIT](LICENSE)。CC GUI 案例使用上方所列项目的演示界面。相关商标和产品名称归各自权利人所有。
