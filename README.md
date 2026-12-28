<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/feature-dark.webp">
  <img src="./assets/feature-light.webp" alt="README Illustrations pairs a wave preview with the controls that produced it." width="100%">
</picture>

# README Illustrations

**English** · [简体中文](README.zh-CN.md) · [Light preview](assets/feature-light.webp) · [Dark preview](assets/feature-dark.webp)

An agent skill for turning real product screenshots into GitHub README graphics. Let your coding agent write a Playwright scene, choose the crops and compose a headline. The included Node.js scripts render the layout as light and dark WebP files. Keep the scene and HTML to refresh the images when your UI changes.

## See what changes

This [JetBrains CC GUI](https://github.com/zhukunpenglinyutong/jetbrains-cc-gui) example brings the test result and the list of edits together. Both crops come from the same screen.

<table>
  <tr><th width="25%">Original screenshot</th><th width="75%">README feature graphic</th></tr>
  <tr>
    <td><img src="./assets/showcase/edits-en.png" alt="Full IDE chat panel with file edits, tests, input and toolbars"></td>
    <td><img src="./assets/showcase/jetbrains-en.webp" alt="A passing test run above the list of files changed in the session"></td>
  </tr>
</table>

| [Desktop CC GUI](https://github.com/zhukunpenglinyutong/desktop-cc-gui) · Git review | [VS Code CC GUI](https://github.com/zhukunpenglinyutong/vscode-cc-gui) · Usage trends |
| --- | --- |
| ![A file list beside the staged changes](assets/showcase/desktop-en.webp) | ![Token totals and a daily usage chart with example data](assets/showcase/vscode-en.webp) |

## Install with Codex or Claude Code

Send this prompt to your coding agent.

```text
Follow the instructions in this repository to install the skill
in your personal skills directory. Install the dependencies,
run the bundled demo, and show me the light and dark images.
https://github.com/zhukunpenglinyutong/readme-illustrations
```

Once you see both images, skip ahead to [using the skill in your project](#use-with-an-agent).

## Try the demo

You need **Node.js 20+**, npm and Google Chrome. To use another Chromium build, set `CHROMIUM_PATH` to its executable. The scripts use `playwright-core` and do not download a browser.

```sh
git clone https://github.com/zhukunpenglinyutong/readme-illustrations.git
cd readme-illustrations
npm ci --prefix scripts --ignore-scripts
npm run demo --prefix scripts
```

Open `artifacts/images/feature-light.webp` and `artifacts/images/feature-dark.webp`. The demo adjusts a slider in the bundled [wave editor](examples/contour.html), captures both themes and rebuilds the cover above. After installation the demo runs locally without an account, API key or AI agent. Fonts and pixels can vary by system.

## Use with an agent

If your agent installed the skill, open your project in a new session and use the command below. For a manual installation, clone into the folder for your agent and install the dependencies from that folder.

| Agent | Clone destination | Invoke in a new session |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/readme-illustrations` | `$readme-illustrations` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `~/.claude/skills/readme-illustrations` | `/readme-illustrations` |

Other agents can read [SKILL.md](SKILL.md) directly. Keep the entire folder together. When you invoke the skill, describe the feature you want to show.

> Use README Illustrations to show how a reviewer selects files and previews a diff. Run the local web app with demo data, make a light and a dark version, and show me the results before editing the README.

> Use the two approved screenshots I supplied. Put the settings panel in front of the preview and write the caption in Chinese. Save the layout so we can update it later.

The agent adapts the scene, copy and crop coordinates to your UI. For a native app without a browser preview, supply screenshots from the app.

## Use the scripts directly

**Already have screenshots?** Start by rendering [the template](templates/feature.html) with its bundled images.

```sh
node scripts/render.mjs templates/feature.html --out artifacts/images
```

Copy `templates/feature.html` and `templates/base.css` to a clean working folder. Replace the two `sample/main-*.png` URLs with paths to your images inside that folder. Set `--shot-w` and `--shot-h` to the original CSS viewport and adjust each crop. A 2240 × 1280 screenshot taken at 2× uses 1120 × 640 CSS pixels.

**Want repeatable captures?** After installing dependencies, run these commands from the repository root. Capture creates `artifacts/pages/sample`. Copy the layout and CSS into its parent once, then repeat the capture and render steps whenever the UI changes.

```sh
node scripts/capture.mjs examples/scene.mjs --out artifacts/pages/sample
cp -n templates/feature.html templates/base.css artifacts/pages/
node scripts/render.mjs artifacts/pages/feature.html --out artifacts/images
```

For your own app, start in a fresh folder and adapt [examples/scene.mjs](examples/scene.mjs) to its preview URL and controls. Update image names, viewport and crops together to avoid reusing demo images.

| Option | Effect |
| --- | --- |
| `--themes light` or `--themes dark` | Export one theme. Both run by default. |
| `--scale 2` | Set the device scale for either script. |
| `--only main` | Capture a named shot. Separate multiple names with commas. |
| `--skip-seed` | Skip creating demo data. New runs start without previous browser storage. |
| `--timeout 120000` | Set the time budget in milliseconds for each capture or seed step. |
| `--quality 0.88` | Set WebP quality from 0 to 1. |

See the [scene and layout guide](references/layouts.md) for hooks, colors and crop placement. Both scripts support `--help`. Run `npm test --prefix scripts` for the browser tests.

## Embed the results

Copy only the reviewed exports into your project's `assets/` directory. Adapt the paths and alt text to the README.

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/feature-dark.webp">
  <img src="./assets/feature-light.webp" alt="Wave preview and its amplitude, line count and phase controls">
</picture>
```

## Privacy and troubleshooting

- **Captures contain the entire viewport.** Use a disposable account with demo data. Protect raw PNGs and `*-failed.png` diagnostics. A CSS crop leaves the source file intact. Check Git's file list in the target project before publishing.
- **Capture failed?** The CLI reports the step and omits raw browser and scene errors that may contain credentials. Check the named step and any private diagnostic PNG. Keep secrets out of your own scene logs.
- **Review the scene first.** It runs as local Node.js code and can interact with the app and its network. Use trusted layouts too. The renderer intercepts page requests for local files and blocks external HTTP assets and WebSockets.
- **Missing image or empty crop?** Keep the assets under the page directory, check both theme paths, and verify crop dimensions. A failed batch can leave previous exports in place. Use a fresh output directory for release checks.
- **Chrome won't start?** Check the installed browser or `CHROMIUM_PATH`. If the target app loads slowly, wait for a specific UI element in `prepare(page)`. Inspect the failure PNG if one was saved.

## License

[MIT](LICENSE). The CC GUI showcase uses demo screens from the projects linked above. Their trademarks and product names belong to their respective owners.
