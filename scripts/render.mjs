#!/usr/bin/env node
/**
 * Render an HTML page or directory to one transparent WebP per page and color scheme.
 * Each page needs one visible #canvas. Switch styles with prefers-color-scheme.
 * All assets must live inside the page directory. Run with --help for options.
 */
import { mkdir, readFile, readdir, realpath, stat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { launchOptions, parseArgs, saveImage } from './cli.mjs'

const MIN_FONT_PX = 13
const MAX_BYTES = 450 * 1024
const ORIGIN = 'http://127.0.0.1'

async function collectPages(inputs) {
  const pages = new Map()
  for (const input of inputs) {
    const path = resolve(input)
    const files = (await stat(path)).isDirectory()
      ? (await readdir(path))
          .filter((name) => !/^[._]/.test(name) && name.endsWith('.html'))
          .sort()
          .map((name) => join(path, name))
      : [path]
    if (!files.length) throw new Error(`No .html pages found in ${input}.`)
    for (const file of files) {
      const name = basename(file)
      if (name.startsWith('.') || extname(name) !== '.html' || !(await stat(file)).isFile()) {
        throw new Error(`Expected an .html file: ${file}`)
      }
      // All jobs share one output directory, including on case-insensitive filesystems.
      const key = name.normalize().toLowerCase()
      if (pages.has(key)) throw new Error(`Output collision: ${file} and ${pages.get(key)}`)
      pages.set(key, file)
    }
  }
  return pages.values()
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}

function assertLocal(path) {
  if (isAbsolute(path) || path.split(/[\\/]/).some((part) => part.startsWith('.'))) {
    throw new Error('outside page directory or hidden')
  }
}

async function readAsset(root, pathname) {
  const name = decodeURIComponent(pathname).slice(1)
  assertLocal(name)
  const file = await realpath(resolve(root, name))
  assertLocal(relative(root, file))
  const contentType = MIME[extname(file).toLowerCase()]
  if (!contentType || !(await stat(file)).isFile()) throw new Error('unsupported asset')
  return { contentType, body: await readFile(file) }
}

/**
 * A virtual HTTP origin lets Chrome load masks and fonts without a listening
 * server. Intercept all pages in the context, including frames and popups.
 */
async function routeAssets(context, pagePath) {
  const root = await realpath(dirname(pagePath))
  const errors = new Set()
  const images = new Set()
  await context.routeWebSocket(/.*/, (socket) => {
    errors.add('WebSockets are blocked')
    return socket.close()
  })
  await context.route(/.*/, async (route) => {
    const request = route.request()
    let label = 'invalid URL'
    try {
      const url = new URL(request.url())
      label = url.origin === ORIGIN ? url.pathname : url.origin
      if (url.origin !== ORIGIN || request.method() !== 'GET') {
        throw new Error('only local GET requests are allowed')
      }
      const asset = await readAsset(root, url.pathname)
      if (request.resourceType() === 'image') images.add(url.href)
      await route.fulfill(asset)
    } catch (error) {
      const reason = error.code === 'ENOENT' ? 'file not found' : (error.code ?? error.message)
      errors.add(`${label}: ${reason}`)
      await route.abort().catch(() => {})
    }
  })
  context.on('weberror', (event) => errors.add(event.error().message))
  return {
    images,
    check() {
      if (errors.size) throw new Error(`Failed to load page assets:\n${[...errors].join('\n')}`)
    },
  }
}

// Read the final CSS after resize. Inline images never pass through routeAssets.
async function collectCssImages() {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const urls = new Set()
  for (const el of document.querySelectorAll('#canvas, #canvas *')) {
    if (!el.getClientRects().length) continue
    for (const pseudo of [null, '::before', '::after']) {
      const style = getComputedStyle(el, pseudo)
      if (style.visibility === 'hidden' || (pseudo && style.content === 'none')) continue
      for (const value of [style.backgroundImage, style.maskImage]) {
        // Chromium serializes url() with double quotes. SVG data can contain parentheses.
        for (const match of value.matchAll(/url\("((?:[^"\\]|\\.)*)"\)/g)) {
          const url = match[1].replace(/\\(["\\])/g, '$1')
          if (url && !url.startsWith('#')) urls.add(url)
        }
      }
    }
  }
  return [...urls]
}

function checkCrops() {
  const warnings = []
  for (const crop of document.querySelectorAll('#canvas .crop')) {
    const style = getComputedStyle(crop)
    if (!crop.getClientRects().length || style.visibility === 'hidden') continue
    const label = `.${[...crop.classList].join('.')}`
    const { width, height } = crop.getBoundingClientRect()
    if (!width || !height || style.backgroundImage === 'none') {
      return { error: `Empty screenshot crop (${label}). Check --shot and crop dimensions.` }
    }

    // The template uses a single non-repeating image. Its computed offsets and
    // size already include --k. Don't guess at cover, percentages or tiled art.
    if (style.backgroundRepeat !== 'no-repeat') continue
    const values = [style.backgroundPositionX, style.backgroundPositionY, ...style.backgroundSize.split(' ')]
    if (values.length !== 4 || !values.every((v) => v.endsWith('px') || v === '0%')) continue
    const [left, top, w, h] = values.map(parseFloat)
    const right = left + w
    const bottom = top + h
    const cw = crop.clientWidth
    const ch = crop.clientHeight
    if (!w || !h || right <= 0 || bottom <= 0 || left >= cw || top >= ch) {
      return { error: `Crop (${label}) is outside the screenshot. Check --x, --y and the shot dimensions.` }
    }
    // clientWidth and clientHeight round fractional CSS pixels.
    if (left > 0.5 || top > 0.5 || right < cw - 0.5 || bottom < ch - 0.5) {
      warnings.push(`crop (${label}) is partially outside the screenshot`)
    }
  }
  return { warnings }
}

/** A successful HTTP response alone does not prove a CSS background or mask decodes. */
async function findAssetError(urls) {
  await document.fonts.ready
  for (const font of document.fonts) {
    if (font.status === 'error') return `Could not load font: ${font.family}`
  }
  for (const img of document.images) {
    if (img.currentSrc || img.src) urls.push(img.currentSrc || img.src)
  }
  async function decode(url) {
    const image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch {
      const label = url.startsWith('data:') ? 'inline image' : decodeURI(new URL(url).pathname)
      return `Could not decode image: ${label}`
    }
  }
  return (await Promise.all([...new Set(urls)].map(decode))).find(Boolean)
}

/** Text below MIN_FONT_PX becomes unreadable once GitHub shrinks the image to its column. */
function findTinyText(minPx) {
  const tiny = []
  const walker = document.createTreeWalker(document.getElementById('canvas'), NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim()
    const element = node.parentElement
    if (!text || !element || element.closest('[data-allow-small]')) continue
    const size = parseFloat(getComputedStyle(element).fontSize)
    if (size < minPx && element.getClientRects().length > 0) tiny.push(`${size}px "${text.slice(0, 24)}"`)
  }
  return tiny
}

/** Elements whose content is wider than their box are usually clipped Chinese lines. */
function findOverflow() {
  return [...document.querySelectorAll('#canvas *')]
    .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'hidden')
    .filter((el) => getComputedStyle(el).textOverflow !== 'ellipsis')
    .map((el) => `<${el.tagName.toLowerCase()} class="${el.className}">`)
}

/** Chrome encodes WebP itself, which keeps this script free of native image libraries. */
async function encodeWebp(page, png, quality) {
  const dataUrl = await page.evaluate(
    async ({ base64, q }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${base64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', q)
    },
    { base64: png.toString('base64'), q: quality },
  )
  if (!dataUrl.startsWith('data:image/webp;base64,')) throw new Error('Could not encode canvas as WebP.')
  return Buffer.from(dataUrl.split(',')[1], 'base64')
}

async function renderOne(browser, pagePath, theme, options) {
  const context = await browser.newContext({
    deviceScaleFactor: options.scale,
    colorScheme: theme,
    serviceWorkers: 'block',
  })
  try {
    const assets = await routeAssets(context, pagePath)
    const page = await context.newPage()
    await page.goto(`${ORIGIN}/${encodeURIComponent(basename(pagePath))}`)
    await page.waitForLoadState('networkidle')
    assets.check()
    const canvas = page.locator('#canvas')
    if ((await canvas.count()) !== 1 || !(await canvas.isVisible())) {
      throw new Error('Expected one visible #canvas element.')
    }
    const box = await canvas.boundingBox()
    await page.setViewportSize({ width: Math.ceil(box.x * 2 + box.width), height: Math.ceil(box.y * 2 + box.height) })
    const cssImages = await page.evaluate(collectCssImages)
    const issue = await page.evaluate(findAssetError, [...assets.images, ...cssImages])
    assets.check()
    if (issue) throw new Error(issue)
    const crops = await page.evaluate(checkCrops)
    if (crops.error) throw new Error(crops.error)
    const warnings = [
      ...crops.warnings,
      ...(await page.evaluate(findTinyText, MIN_FONT_PX)).map((t) => `small text ${t}`),
      ...(await page.evaluate(findOverflow)).map((t) => `clipped content ${t}`),
    ]
    const png = await canvas.screenshot({ omitBackground: true, animations: 'disabled' })
    const webp = await encodeWebp(page, png, options.quality)
    assets.check()
    const outPath = join(resolve(options.out), `${basename(pagePath, '.html')}-${theme}.webp`)
    await saveImage(outPath, webp)
    return { outPath, bytes: webp.length, warnings }
  } catch (error) {
    throw new Error(`${basename(pagePath)} (${theme}): ${error.message}`, { cause: error })
  } finally {
    await context.close()
  }
}

function report({ outPath, bytes, warnings }) {
  const kb = Math.round(bytes / 1024)
  const sizeNote = bytes > MAX_BYTES ? `  ! larger than ${MAX_BYTES / 1024}KB` : ''
  console.log(`${outPath}  ${kb}KB${sizeNote}`)
  for (const warning of [...new Set(warnings)]) console.log(`  ! ${warning}`)
}

async function main() {
  const { options, inputs } = parseArgs('render', process.argv.slice(2))
  const pages = await collectPages(inputs)
  await mkdir(resolve(options.out), { recursive: true })
  const browser = await chromium.launch(launchOptions())
  try {
    for (const pagePath of pages) {
      for (const theme of options.themes) {
        report(await renderOne(browser, pagePath, theme, options))
      }
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
