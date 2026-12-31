#!/usr/bin/env node
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { createRfgServer } from './server/local-server.mjs'
import { loadStaticApp } from './server/static-app.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.RFG_CUT_PORT ?? 8791)
const serveApp = await loadStaticApp(resolve(root, 'dist')).catch(() => {
  console.error('找不到编译好的工作台。请在源码目录先运行 npm run build，或解压完整的本地版。')
  process.exit(1)
})
const service = await createRfgServer({
  dataDir: process.env.RFG_CUT_DATA_DIR ?? resolve(root, '.rfg-cut'),
  webPort: port,
  serveApp,
})
service.server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE' ? `端口 ${port} 已占用，可使用 RFG_CUT_PORT 指定另一个端口。` : error.message,
  )
  process.exitCode = 1
})
service.server.listen(port, '127.0.0.1', () => {
  const address = `http://127.0.0.1:${service.server.address().port}/`
  console.log(`RFG Cut 本地版已启动，请打开 ${address}`)
  if (process.platform === 'darwin' && process.argv.includes('--open')) {
    spawn('open', [address], { stdio: 'ignore' }).on('error', () => console.log('请在浏览器中打开上方网址。'))
  }
})
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, async () => {
    await service.close()
    process.exit(0)
  })
}
