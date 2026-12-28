import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { launchOptions } from '../scripts/cli.mjs'

const exec = promisify(execFile)
const { chromium } = createRequire(new URL('../scripts/package.json', import.meta.url))('playwright-core')

async function fixture(t, timeout = 25_000) {
  const cwd = await mkdtemp(join(tmpdir(), 'readme illustrations-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))
  await mkdir(join(cwd, 'out'))

  function run(tool, ...args) {
    const script = fileURLToPath(new URL(`../scripts/${tool}.mjs`, import.meta.url))
    return exec(process.execPath, [script, ...args, '--out', 'out'], { cwd, timeout })
  }

  return {
    cwd,
    run,
    write: (file, data) => writeFile(join(cwd, file), data),
    read: (file) => readFile(join(cwd, file)),
    files: () => readdir(join(cwd, 'out')),
    mkdir: (dir) => mkdir(join(cwd, dir)),
  }
}

async function expectFailure(result, expected, forbidden) {
  await assert.rejects(result, (error) => {
    assert.equal(error.code, 1, error.message)
    assert.ok(error.stderr.trim(), 'The CLI should explain the failure')
    assert.doesNotMatch(error.stderr, /ERR_MODULE_NOT_FOUND|SyntaxError:/)
    if (expected) assert.match(error.stderr, expected)
    if (forbidden) assert.doesNotMatch(error.stdout + error.stderr, forbidden)
    return true
  })
}

async function serve(t, handler) {
  const server = createServer(handler)
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  return `http://127.0.0.1:${server.address().port}`
}

const card = `<!doctype html>
<style>
  #canvas { width: 80px; height: 60px; background: white }
  @media (prefers-color-scheme: dark) { #canvas { background: black } }
</style>
<div id="canvas"></div>`

const scene = `
  import { appendFileSync } from 'node:fs'
  export const url = 'data:text/html,<p>Demo</p>'
  export const viewport = { width: 80, height: 60 }
  export function seed() { appendFileSync('out/events', 'seed') }
  const shot = { name: 'main', async prepare() {} }
`

test('render writes two distinct, complete WebP files', async (t) => {
  const { run, write, read, files } = await fixture(t)
  await write('card.html', card)
  await write('_ignored.html', '<p>No canvas here</p>')
  await run('render', '.')
  assert.deepEqual((await files()).sort(), ['card-dark.webp', 'card-light.webp'])
  const light = await read('out/card-light.webp')
  const dark = await read('out/card-dark.webp')
  for (const image of [light, dark]) {
    assert.equal(image.toString('ascii', 0, 4), 'RIFF')
    assert.equal(image.toString('ascii', 8, 12), 'WEBP')
    assert.equal(image.readUInt32LE(4) + 8, image.length)
  }
  assert.notDeepEqual(light, dark)
})

test('render fails on missing CSS backgrounds and unreadable images', async (t) => {
  const { run, write, files } = await fixture(t)
  await write('card.html', card + '<style>#canvas { background-image: url(missing.png) }</style>')
  await expectFailure(run('render', 'card.html'))
  await write('broken.png', 'not a PNG')
  await write('card.html', card.replace('</div>', '<img src="broken.png"></div>'))
  await expectFailure(run('render', 'card.html'))
  assert.deepEqual(await files(), [])
})

test('empty inputs and colliding page names fail before writing', async (t) => {
  const { run, write, files, mkdir } = await fixture(t)
  await mkdir('other')
  await expectFailure(run('render', 'other'))
  await write('card.html', card)
  await write('other/card.html', card)
  await expectFailure(run('render', 'card.html', 'other/card.html'))
  assert.deepEqual(await files(), [])
})

test('render blocks requests to other origins before sending them', async (t) => {
  const { run, write, files } = await fixture(t)
  let contacted = false
  const origin = await serve(t, (_req, res) => {
    contacted = true
    res.end('body { color: red }')
  })
  await write('card.html', card + `<link rel="stylesheet" href="${origin}/style.css">`)
  await expectFailure(run('render', 'card.html'))
  assert.equal(contacted, false)
  assert.deepEqual(await files(), [])
})

test('render confines linked assets to the page directory', { skip: process.platform === 'win32' }, async (t) => {
  const { cwd, run, write, mkdir, files } = await fixture(t)
  await mkdir('pages')
  await write('style.css', '#canvas { background: red }')
  await symlink('../style.css', join(cwd, 'pages/link.css'))
  await write('pages/card.html', card + '<link rel="stylesheet" href="link.css">')
  await expectFailure(run('render', 'pages'))
  assert.deepEqual(await files(), [])
})

test('bad options reject valid input without producing output', async (t) => {
  const { run, write, files } = await fixture(t)
  await write('card.html', card)
  for (const args of [['--qualty', '1'], ['--quality', '2'], ['--scale', '0'], ['--themes', 'dark,dark']]) {
    await expectFailure(run('render', 'card.html', ...args))
  }
  assert.deepEqual(await files(), [])
})

test('capture rejects unknown selections and duplicate names before seeding', async (t) => {
  const { run, write, files } = await fixture(t)
  await write('scene.mjs', scene + 'export const shots = [shot]')
  await expectFailure(run('capture', 'scene.mjs', '--timeout', '0'))
  await expectFailure(run('capture', 'scene.mjs', '--only', 'main,missing'))
  await write('scene.mjs', scene + 'export const shots = [shot, { ...shot, name: "Main" }]')
  await expectFailure(run('capture', 'scene.mjs'))
  assert.deepEqual(await files(), [])
})

test('capture seeds once and only runs the requested shot', async (t) => {
  const { run, write, files, read } = await fixture(t)
  await write('scene.mjs', scene + 'export const shots = [shot, { ...shot, name: "other" }]')
  await run('capture', 'scene.mjs', '--only', 'main')
  assert.deepEqual((await files()).sort(), ['events', 'main-dark.png', 'main-light.png'])
  assert.equal((await read('out/events')).toString(), 'seed')
})

test('a stalled setup times out, saves the failure and exits', async (t) => {
  const { run, write, files, read } = await fixture(t)
  await write('scene.mjs', scene + `
    export const shots = [shot]
    export async function setup() {
      appendFileSync('out/events', 'setup')
      await new Promise(() => {})
    }
  `)
  await expectFailure(run('capture', 'scene.mjs', '--skip-seed', '--themes', 'light', '--timeout', '3000'),
    /setup.*3000 ms/i)
  assert.deepEqual((await files()).sort(), ['events', 'main-light-failed.png'])
  assert.equal((await read('out/events')).toString(), 'setup')
  assert.equal((await read('out/main-light-failed.png')).toString('ascii', 1, 4), 'PNG')
})

test('a visible crop must have a background and a nonzero size', async (t) => {
  const { run, write, files } = await fixture(t)
  for (const style of ['width:10px;height:10px;background:var(--missing)', 'background:linear-gradient(red,blue)']) {
    const crop = `<div class="crop" style="${style}"></div>`
    await write('card.html', card.replace('</div>', crop + '</div>'))
    await expectFailure(run('render', 'card.html', '--themes', 'light'))
  }
  assert.deepEqual(await files(), [])
})

test('recapture replaces a previous screenshot with a private file', { skip: process.platform === 'win32' }, async (t) => {
  const { cwd, run, write } = await fixture(t)
  const file = join(cwd, 'out/main-light.png')
  await write('scene.mjs', scene + 'export const shots = [shot]')
  await write('out/main-light.png', 'old')
  await chmod(file, 0o644)
  await run('capture', 'scene.mjs', '--themes', 'light')
  assert.equal((await stat(file)).mode & 0o777, 0o600)
})

test('capture omits URL secrets and keeps the failing step and HTTP status', async (t) => {
  const { run, write } = await fixture(t)
  const origin = await serve(t, (req, res) => {
    if (req.url.startsWith('/offline')) return res.destroy()
    // An empty error response can make Chrome navigate to its own error page.
    res.writeHead(503, { 'Content-Type': 'text/html' }).end('<p>Unavailable</p>')
  })
  for (const [path, expected] of [['offline', /main-light.*navigation/i], ['busy', /HTTP 503/]]) {
    await write('scene.mjs', `
      export const url = '${origin}/${path}?token=QUERY_MARKER#FRAGMENT_MARKER'
      export const shots = [{ name: 'main', prepare() {} }]
    `)
    await expectFailure(run('capture', 'scene.mjs', '--themes', 'light'), expected, /QUERY_MARKER|FRAGMENT_MARKER/)
  }
})

test('capture omits Playwright call logs, scene exceptions and import errors', async (t) => {
  const { run, write } = await fixture(t)
  const capture = () => run('capture', 'scene.mjs', '--themes', 'light')
  await write('scene.mjs', `
    export const url = 'data:text/html,<input type="password" disabled>'
    export const shots = [{ name: 'main', async prepare(page) {
      await page.locator('input').fill('PASSWORD_MARKER', { timeout: 500 })
    } }]
  `)
  await expectFailure(capture(), /main-light.*prepare.*timed out/i, /PASSWORD_MARKER|Call log:/)
  await write('scene.mjs', scene + `
    export const shots = [shot]
    export function setup() { throw new Error('SETUP_MARKER') }
  `)
  await expectFailure(capture(), /seed.*setup/i, /SETUP_MARKER/)
  await write('scene.mjs', `throw new Error('IMPORT_MARKER')`)
  await expectFailure(capture(), /load scene/i, /IMPORT_MARKER/)
})

test('capture exits after writing even if a handle stays open', async (t) => {
  const { run, write, files } = await fixture(t, 15_000)
  await write('scene.mjs', scene + `
    export const shots = [shot]
    export function setup() { setInterval(() => {}, 60_000) }
  `)
  const { stdout } = await run('capture', 'scene.mjs', '--skip-seed', '--themes', 'light')
  assert.match(stdout, /main-light\.png/)
  assert.deepEqual(await files(), ['main-light.png'])
})

test('capture allows navigation past 30 seconds within the step budget', async (t) => {
  const { run, write, files } = await fixture(t, 55_000)
  const origin = await serve(t, (req, res) => {
    if (req.url !== '/') return res.writeHead(204).end()
    const timer = setTimeout(() => res.writeHead(200, { 'Content-Type': 'text/html' }).end('<p>Ready</p>'), 31_000)
    res.once('close', () => clearTimeout(timer))
  })
  await write('scene.mjs', `
    export const url = '${origin}/'
    export const viewport = { width: 100, height: 80 }
    export const shots = [{ name: 'main', async prepare(page) { await page.locator('p').waitFor() } }]
  `)
  await run('capture', 'scene.mjs', '--themes', 'light', '--timeout', '45000')
  assert.deepEqual(await files(), ['main-light.png'])
})

test('render decodes backgrounds activated by the final viewport', async (t) => {
  const { run, write, files } = await fixture(t)
  await write('broken.png', 'not a PNG')
  await write('card.html', card + `<style>
    @media (max-width: 900px) { #canvas { background-image: url(broken.png) } }
  </style>`)
  await expectFailure(run('render', 'card.html', '--themes', 'light'), /decode image.*broken\.png/)
  assert.deepEqual(await files(), [])
})

test('render decodes inline CSS backgrounds and masks, including pseudo-elements', async (t) => {
  const { run, write, files } = await fixture(t)
  const inline = 'url(data:image/png;base64,AAAA)'
  for (const rule of [
    `.crop { width: 50px; height: 50px; background-image: ${inline} }`,
    `#canvas::after { content: ""; display: block; height: 50px; mask-image: ${inline} }`,
  ]) {
    const html = rule.startsWith('.crop') ? card.replace('</div>', '<div class="crop"></div></div>') : card
    await write('card.html', html + `<style>${rule}</style>`)
    await expectFailure(run('render', 'card.html', '--themes', 'light'), /decode image.*inline image/)
  }
  assert.deepEqual(await files(), [])
})

test('render rejects disjoint crops and warns only for partial overlap', async (t) => {
  const { run, write, files } = await fixture(t)
  await write('base.css', await readFile(new URL('../templates/base.css', import.meta.url)))
  await write('shot.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><circle r="50"/></svg>')
  async function render(x, y) {
    await write('card.html', `<!doctype html><link rel="stylesheet" href="base.css">
      <style>#canvas { width: 120px; height: 120px }
        .crop { --shot: url(shot.svg); --shot-w: 200px; --shot-h: 100px;
          --x: ${x}px; --y: ${y}px; --w: 100px; --h: 100px; --k: 0.75 }
      </style><div id="canvas"><div class="crop"></div></div>`)
    return run('render', 'card.html', '--themes', 'light')
  }
  await expectFailure(render(200, 0), /outside.*screenshot/i)
  await expectFailure(render(0, -100), /outside.*screenshot/i)
  assert.deepEqual(await files(), [])
  assert.match((await render(150, 0)).stdout, /partially outside/i)
  assert.doesNotMatch((await render(100, 0)).stdout, /outside/i)
})

test('clicking Reset restores all sliders, labels and wave geometry', async (t) => {
  const browser = await chromium.launch(launchOptions())
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.goto(new URL('../examples/contour.html', import.meta.url).href)
  const read = () => page.evaluate(() => ({
    values: [...document.querySelectorAll('input')].map(el => el.value),
    labels: [...document.querySelectorAll('output')].map(el => el.value),
    wave: document.querySelector('#wave g').innerHTML,
  }))
  const initial = await read()
  await page.locator('#amplitude').fill('88')
  assert.ok((await read()).wave !== initial.wave)
  await page.getByRole('button', { name: 'Reset' }).click()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())))
  const restored = await read()
  assert.deepEqual(restored.values, initial.values)
  assert.deepEqual(restored.labels, initial.labels)
  assert.ok(restored.wave === initial.wave)
})
