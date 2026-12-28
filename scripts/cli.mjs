import { randomUUID } from 'node:crypto'
import { open, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parseArgs as parse } from 'node:util'

export function launchOptions() {
  const executablePath = process.env.CHROMIUM_PATH
  return executablePath ? { executablePath } : { channel: 'chrome' }
}

// Replace rather than truncate an older output so a recapture gets fresh permissions.
export async function saveImage(path, bytes, mode = 0o644) {
  const temp = join(dirname(path), `.${randomUUID()}.tmp`)
  const file = await open(temp, 'wx', mode)
  try {
    try {
      await file.writeFile(bytes)
    } finally {
      await file.close()
    }
    await rename(temp, path)
  } catch (error) {
    await rm(temp, { force: true }).catch(() => {})
    throw error
  }
}

function list(value, flag) {
  const items = value.split(',').map((part) => part.trim())
  if (items.includes('') || new Set(items).size !== items.length) {
    throw new Error(`--${flag} requires distinct, non-empty comma-separated values.`)
  }
  return items
}

function number(value, flag, min, max) {
  const n = Number(value)
  if (!value.trim() || !Number.isFinite(n) || n < min || n > max) {
    throw new Error(`--${flag} must be a number between ${min} and ${max}.`)
  }
  return n
}

export function parseArgs(tool, args) {
  const capture = tool === 'capture'
  const input = capture ? '<scene.mjs>' : '<page.html | directory> [...]'
  const defaultOut = capture ? 'shots' : 'illustrations-out'
  const usage = `Usage: node scripts/${tool}.mjs ${input} [options]`
  const { values, positionals: inputs } = parse({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      out: { type: 'string', default: defaultOut },
      themes: { type: 'string', default: 'dark,light' },
      scale: { type: 'string', default: '2' },
      ...(capture
        ? {
            only: { type: 'string' },
            'skip-seed': { type: 'boolean', default: false },
            timeout: { type: 'string', default: '120000' },
          }
        : { quality: { type: 'string', default: '0.88' } }),
    },
  })
  if (values.help) {
    console.log(`${usage}
  --out DIR              Output directory (default: ${defaultOut})
  --themes dark,light    One or both themes
  --scale 2              Device scale factor, 0.1 to 4
${capture
    ? '  --only NAME,...        Select shots by name\n  --skip-seed            Skip the scene seed step\n  --timeout 120000       Time limit in ms per shot or seed'
    : '  --quality 0.88         WebP quality, 0 to 1'}
  CHROMIUM_PATH          Optional path to a Chromium executable`)
    process.exit(0)
  }
  if (!inputs.length || (capture && inputs.length !== 1) || inputs.some((path) => !path.trim())) {
    throw new Error(usage)
  }
  if (!values.out.trim()) throw new Error('--out requires a directory.')
  const themes = list(values.themes, 'themes')
  if (themes.some((theme) => !['light', 'dark'].includes(theme))) {
    throw new Error('--themes accepts light, dark or dark,light.')
  }
  const options = { out: values.out, themes, scale: number(values.scale, 'scale', 0.1, 4) }
  if (capture) {
    options.only = values.only === undefined ? undefined : list(values.only, 'only')
    options.skipSeed = values['skip-seed']
    options.timeout = number(values.timeout, 'timeout', 1, 2_147_483_647)
    if (!Number.isInteger(options.timeout)) throw new Error('--timeout must be an integer in milliseconds.')
  } else {
    options.quality = number(values.quality, 'quality', 0, 1)
  }
  return { options, inputs }
}
