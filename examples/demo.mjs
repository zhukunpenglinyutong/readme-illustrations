// Rebuild both images from the offline app without modifying any bundled assets.
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const pages = join(root, 'artifacts', 'pages')

function run(script, ...args) {
  execFileSync(process.execPath, [`scripts/${script}.mjs`, ...args], { cwd: root, stdio: 'inherit' })
}

await mkdir(pages, { recursive: true })
for (const file of ['base.css', 'feature.html']) {
  await copyFile(join(root, 'templates', file), join(pages, file))
}
run('capture', 'examples/scene.mjs', '--out', join(pages, 'sample'))
run('render', join(pages, 'feature.html'), '--out', 'artifacts/images')
