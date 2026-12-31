import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}

// The portable build exposes only its compiled assets, never the project folder.
export async function loadStaticApp(directory) {
  const files = new Map()
  async function collect(subdirectory) {
    for (const entry of await readdir(join(directory, subdirectory), { withFileTypes: true })) {
      const type = types[extname(entry.name)]
      if (!entry.isFile() || !type) continue
      if (!subdirectory && !['index.html', 'site.webmanifest'].includes(entry.name)) continue
      const path = join(directory, subdirectory, entry.name)
      const { size } = await stat(path)
      files.set('/' + subdirectory + entry.name, { type, path, size })
    }
  }
  await Promise.all(['', 'assets/', 'brand/'].map(collect))
  if (!files.has('/index.html')) throw new Error('请先运行 npm run build 生成本地工作台。')
  return function serveApp(pathname, response) {
    const file = files.get(pathname === '/' ? '/index.html' : pathname)
    if (!file) return false
    response.writeHead(200, {
      'content-type': file.type,
      'content-length': file.size,
      'cache-control': pathname.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
    })
    const stream = createReadStream(file.path)
    response.on('close', () => stream.destroy())
    stream.on('error', () => response.destroy())
    stream.pipe(response)
    return true
  }
}
