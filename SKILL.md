---
name: readme-illustrations
description: Create or refresh GitHub README hero images, feature cards and before/after graphics from real product screenshots. Use for README 配图、功能介绍图、项目头图 and product screenshot layouts, including light and dark WebP exports.
license: MIT
---

# README Illustrations

Show one user-visible outcome per picture. Start with the project's README, its UI and any screenshots or style references the user supplied. Match their language, themes and scope. Reuse an existing scene or layout when possible.

## Choose the input

- **Existing screenshots** — Use the approved originals, including their real UI text. Skip capture. If only one theme is available, reuse the same image on both backgrounds or render just that theme. Describe the result accurately.
- **Browser-accessible app or WebView** — Use its real UI with a disposable profile and public demo data. Write a trusted Playwright scene using [the offline example](examples/scene.mjs). A native-only window needs a supplied capture or a separate approved screenshot workflow.
- **No usable UI yet** — Identify the missing input. A diagram can explain a concept, but label it as a diagram. Never present a recreated screen as captured product UI.

Keep the scene, crops and copy reproducible. Keep full PNGs and failure screenshots in a private working directory. Check names, terminal prompts, file paths, credentials, chat content and third-party marks before any publication. Use fictional records that accurately represent the feature. Avoid live customer data or actions that change a real account.

## Capture and compose

`SKILL` is the absolute directory containing this file. `PAGES` is a dedicated working directory containing only the layout and its local assets. `OUT` is a separate output directory. Use quotes around paths.

1. Check for Node.js 20+, npm and Chrome. Set `CHROMIUM_PATH` if using a different Chromium executable. Install the locked dependency once if missing with `npm ci --prefix "$SKILL/scripts" --ignore-scripts`.
2. For live capture, review the scene before running it. It executes as local Node.js code. Set the viewport and locale explicitly. Wait for a meaningful UI state in each `prepare(page)`. See [scene hooks and layout recipes](references/layouts.md).
   ```sh
   node "$SKILL/scripts/capture.mjs" "$PAGES/_scene.mjs" --out "$PAGES/shots"
   ```
3. Inspect the full captures. Copy [base.css](templates/base.css) and [feature.html](templates/feature.html) into the page directory, using a new filename for each illustration. **Replace the sample URLs** with `shots/main-light.png` and `shots/main-dark.png` or the names actually captured. Set `--shot-w` and `--shot-h` to the original viewport in CSS pixels. Update the text, crop coordinates and positions together.
4. Render the directory. Use `--themes light` or `--themes dark` on both commands for a single theme. The renderer expects self-contained pages. Keep fonts, icons and images inside each page's directory.
   ```sh
   node "$SKILL/scripts/render.mjs" "$PAGES" --out "$OUT"
   ```
5. Check both themes at README width. Fix cropped text, overlapping panels, inaccurate labels and loading states. Review small text, overflow and size warnings. A failed batch can leave earlier files, so use a fresh output folder and check the expected names.

## Deliver

When README edits are requested, copy the reviewed WebPs into the project and use relative paths from the README. Keep important claims in searchable text. Describe what the screenshot demonstrates in the alt text.

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/feature-dark.webp">
  <img src="./assets/feature-light.webp" alt="A wave preview updates as the amplitude slider moves">
</picture>
```

For one theme, use a single image. Verify the paths, list generated files and mention any demo data or UI state that still needs review. Keep unrelated changes intact and leave publishing to the user unless explicitly requested.
