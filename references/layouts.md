# Scene and layout guide

## Capture contract

Use [examples/scene.mjs](../examples/scene.mjs) as a working starting point. The scene is an ES module. The example resolves `./contour.html` relative to the scene file. If you move the scene, update the URL. Keep the app outside the folder of layouts so the renderer does not treat it as a graphic. Only run trusted code. A normal capture opens the page, runs `setup`, calls the shot's `prepare` and captures the viewport.

| Export | Contract |
| --- | --- |
| `url` | A URL string or a function returning one, optionally asynchronous. |
| `viewport` | Optional CSS dimensions. Default 1280 × 800. |
| `locale` | Optional browser locale. Default `zh-CN`. Set it explicitly for each language. |
| `setup(page)` | Optional. Runs after navigation in every context, including the seed. |
| `seed(page)` | Optional. Runs once in a light context. Cookies and local storage carry into the fresh shot contexts in memory. |
| `shots` | Non-empty array of `{ name, prepare(page) }`. Use unique names starting with a letter or digit. Use letters, digits, dots, hyphens or underscores. |

Use the app's own controls to select its theme if it ignores the browser preference. Keep each shot independent. For example, a second shot can open a settings menu after the first shows the dashboard. Wait for the selected menu item or a populated table, especially in an app that polls in the background.

```js
export const url = 'http://127.0.0.1:3000/'
export const locale = 'en-US'
export const viewport = { width: 1280, height: 800 }
export const shots = [
  {
    name: 'main',
    async prepare(page) {
      await page.getByRole('button', { name: 'Settings' }).click()
      await page.getByRole('heading', { name: 'Appearance' }).waitFor()
    },
  },
]
```

Adapt the URL and selectors to the app. Use `--only main` to recapture that shot. `--skip-seed` reuses existing server data but starts with empty browser storage. A failure can leave `seed-failed.png` or `main-light-failed.png`. Protect these files like full screenshots.

## Position a crop

In [the starter template](../templates/feature.html), `--shot` selects the image and `--shot-w` / `--shot-h` give its full viewport dimensions. In the default 2× capture, a 2240 × 1280 PNG represents 1120 × 640 CSS pixels. Divide coordinates measured in the original PNG by two. If the image viewer resizes the PNG, convert back to original pixels first.

```css
.stage {
  --shot: url(shots/main-light.png);
  --shot-w: 1120px;
  --shot-h: 640px;
}
@media (prefers-color-scheme: dark) {
  .stage { --shot: url(shots/main-dark.png) }
}
.controls {
  --x: 764px;
  --y: 128px;
  --w: 312px;
  --h: 316px;
  --k: 0.91;
  left: 358px;
  top: 260px;
}
```

Apply both `crop` and `controls` to the element. `--x` and `--y` pick the top left **in the screenshot**. `--w` and `--h` select its area. `left` and `top` place the scaled result **on the stage**. `--k` defaults to 1 and is independent of the capture's device scale.

## Layout choices

The canvas is 1200 × 600 CSS pixels, or 1200 × 680 with `class="tall"`. `.copy` reserves the first 400 pixels of text width and `.stage` starts at x = 500. Choose a `data-tint` of `blue`, `green`, `violet`, `peach` or `sky`, or override the tint and accent variables on the canvas.

| Goal | Composition |
| --- | --- |
| Introduce a product | Put a wide preview behind a smaller crop of the control that changes it. Leave the result visible. |
| Compare states | Align two matching regions and label them with `.crop-label`. Avoid hiding the difference under the overlap. |
| Explain an action | Use one focused crop. Add a short `.toast` only when it clarifies the visible result. |
| Show a series | Keep margins and heading sizes consistent. Give each page a unique basename. Render the whole directory after changing shared CSS. |

Prefer two distinct details over a full screen repeated as a zoom. Keep crop boundaries on panel edges, align their corner radii, and avoid scales below 0.8 when the UI contains text. Keep brand names together with `.nowrap`.

## Review the result

- Open the WebP at about 880 pixels wide. Check both themes and every locale, including the last line of each caption.
- The renderer warns about HTML text below 13 CSS pixels, some horizontal clipping and files over 450 KiB. It cannot judge text embedded in a PNG or whether one crop covers another.
- For the template's single, non-repeating image with pixel offsets and dimensions, a crop completely outside the screenshot fails rendering. A partially overlapping crop produces a warning. Check `--x` and `--y` against the original CSS viewport.
- A missing local image or blocked resource fails rendering. Keep assets beside the HTML or in a subdirectory, with no links to private files or third-party URLs.
- Keep raw sources out of published assets. A CSS crop changes only the exported composition. The full PNG still contains everything in the captured viewport.
