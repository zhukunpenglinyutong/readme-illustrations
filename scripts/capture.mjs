#!/usr/bin/env node
/**
 * Capture each scene in a fresh browser context for each theme.
 *   node capture.mjs scene.mjs --out shots [--only main] [--skip-seed] [--timeout 120000]
 *
 * Run only trusted scenes. They execute as local Node modules. Use a demo account
 * and keep the full PNGs, including failure diagnostics, out of version control.
 *
 *   export const url = 'http://127.0.0.1:3000/' // or an async function returning the URL
 *   export const viewport = { width: 1280, height: 800 } // optional, in CSS pixels
 *   export const shots = [
 *     { name: 'main', async prepare(page) { await page.getByRole('button', { name: 'Open' }).click() } },
 *   ]
 *   export async function setup(page) { ... } // optional, after each load, including seed
 *   export async function seed(page) { ... }  // optional, once before the first shot
 */

import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, errors } from 'playwright-core'
import { launchOptions, parseArgs, saveImage } from './cli.mjs'

const SETTLE_MS = 600
const CLEANUP_MS = 2_000
const SHOT_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_.-]*$/u

// Only errors constructed here may supply details for the public step summary.
// Playwright messages can include signed URLs, fill() arguments and DOM snippets.
class StepError extends Error {}

// Validate the entire batch before a seed or prepare hook can change application data.
function selectShots(scene, only) {
  if (typeof scene.url !== 'function' && !(typeof scene.url === 'string' && scene.url.trim())) {
    throw new Error('Scene must export a URL string or function named url.')
  }
  for (const hook of ['setup', 'seed']) {
    if (scene[hook] !== undefined && typeof scene[hook] !== 'function') {
      throw new Error(`Scene ${hook} must be a function.`)
    }
  }
  if (!Array.isArray(scene.shots) || !scene.shots.length) throw new Error('Scene must export a non-empty shots array.')

  const names = new Set()
  for (const shot of scene.shots) {
    if (typeof shot?.name !== 'string' || !SHOT_NAME.test(shot.name)) {
      throw new Error('Invalid shot name. Start with a letter or digit and use only letters, digits, dots, _ or -.')
    }
    const key = shot.name.normalize().toLowerCase()
    if (names.has(key)) throw new Error(`Duplicate shot name: ${shot.name}`)
    names.add(key)
    if (typeof shot.prepare !== 'function') throw new Error(`Shot ${shot.name} needs a prepare(page) function.`)
  }
  if (!only) return scene.shots
  const missing = only.filter((name) => !scene.shots.some((shot) => shot.name === name))
  if (missing.length) throw new Error(`Unknown shot(s) in --only: ${missing.join(', ')}`)
  return scene.shots.filter((shot) => only.includes(shot.name))
}

async function withTimeout(ms, run) {
  const controller = new AbortController()
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new StepError(`timed out after ${ms} ms`)
      controller.abort(error)
      reject(error)
    }, ms)
  })
  try {
    return await Promise.race([run(controller.signal), deadline])
  } finally {
    clearTimeout(timer)
  }
}

async function runStep(browser, scene, options, { theme, shot, storageState }) {
  const name = shot ? `${shot.name}-${theme}` : 'seed'
  const output = join(resolve(options.out), name)
  let context, page
  let stage = 'browser context'

  // A deadline covers navigation, hooks and the screenshot together. Do not start
  // another hook after expiry or let a late screenshot overwrite a successful PNG.
  async function execute(signal) {
    context = await browser.newContext({
      storageState,
      viewport: scene.viewport ?? { width: 1280, height: 800 },
      deviceScaleFactor: options.scale,
      colorScheme: theme,
      locale: scene.locale ?? 'zh-CN',
    })
    // Keep individual Playwright operations from expiring before the overall deadline.
    context.setDefaultTimeout(options.timeout)
    page = await context.newPage()
    signal.throwIfAborted()
    stage = 'URL resolution'
    const url = typeof scene.url === 'function' ? await scene.url() : scene.url
    signal.throwIfAborted()
    stage = 'navigation'
    const response = await page.goto(url)
    if (response && !response.ok()) throw new StepError(`returned HTTP ${response.status()}`)
    try {
      await page.waitForLoadState('networkidle', { timeout: Math.min(30_000, options.timeout / 4) })
    } catch (error) {
      // Long-polling apps can rely on their own readiness checks.
      if (error.name !== 'TimeoutError') throw error
    }
    signal.throwIfAborted()
    stage = 'setup'
    await scene.setup?.(page)
    signal.throwIfAborted()
    if (!shot) {
      stage = 'seed'
      await scene.seed(page)
      return context.storageState()
    }
    stage = 'prepare'
    await shot.prepare(page)
    signal.throwIfAborted()
    stage = 'screenshot'
    await page.mouse.move(0, 0)
    await page.waitForTimeout(SETTLE_MS)
    return page.screenshot({ animations: 'disabled' })
  }

  try {
    const result = await withTimeout(options.timeout, execute)
    if (!shot) return result
    stage = 'saving screenshot'
    await saveImage(`${output}.png`, result, 0o600)
    console.log(`${output}.png`)
  } catch (error) {
    let reason = 'failed'
    if (error instanceof StepError) reason = error.message
    else if (error instanceof errors.TimeoutError) reason = 'timed out'
    let diagnostic = ''
    if (page && !page.isClosed()) {
      const failed = `${output}-failed.png`
      try {
        const png = await page.screenshot({ timeout: CLEANUP_MS, animations: 'disabled' })
        await saveImage(failed, png, 0o600)
        diagnostic = `. See ${name}-failed.png in the output directory.`
      } catch {
        // A closed or crashed page may prevent diagnostics. Keep the original failure.
      }
    }
    throw new Error(`${name}: ${stage} ${reason}${diagnostic}`)
  } finally {
    if (context) await withTimeout(CLEANUP_MS, () => context.close()).catch(() => {})
  }
}

async function main() {
  const { options, inputs } = parseArgs('capture', process.argv.slice(2))
  const scene = await import(pathToFileURL(resolve(inputs[0])).href).catch(() => {
    throw new Error('Could not load scene. Check the module path, syntax and dependencies.')
  })
  const shots = selectShots(scene, options.only)
  await mkdir(resolve(options.out), { recursive: true, mode: 0o700 })
  const browser = await chromium.launch(launchOptions()).catch(() => {
    throw new Error('Could not launch Chrome. Check your installation or CHROMIUM_PATH.')
  })
  try {
    // Seed cookies and localStorage stay in memory. --skip-seed only reuses server-side data.
    let storageState
    if (scene.seed && !options.skipSeed) storageState = await runStep(browser, scene, options, { theme: 'light' })
    for (const theme of options.themes) {
      for (const shot of shots) await runStep(browser, scene, options, { theme, shot, storageState })
    }
  } finally {
    await withTimeout(CLEANUP_MS, () => browser.close()).catch(() => {})
    // Chrome helpers on macOS can hold Playwright's pipe open after Chrome
    // closes. All hooks and writes have settled. Allow a normal exit first.
    setTimeout(() => process.exit(), CLEANUP_MS).unref()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
