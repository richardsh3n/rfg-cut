import { copyFile, cp, mkdir, mkdtemp, chmod, writeFile } from 'node:fs/promises'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(repo, 'output/playwright/acceptance')
await mkdir(out, { recursive: true })
const stage = await mkdtemp(join(tmpdir(), 'rfg-cut-mac-'))
const name = 'RFG-Cut-0.3.0'
const dest = join(stage, name)
const copy = async (from, to = from) => {
  const path = join(dest, to)
  await mkdir(dirname(path), { recursive: true })
  await cp(join(repo, from), path, { recursive: true, filter: (file) => !file.endsWith('.DS_Store') })
}
for (const path of [
  'dist/index.html',
  'dist/assets',
  'dist/brand',
  'dist/site.webmanifest',
  'scripts/local.mjs',
  'scripts/server',
  'plugins/rfg-cut-agent',
  'README.md',
  'docs',
  'public/demo/rfg-cut-export-preview.mp4',
])
  await copy(path)
const launcher = '启动 RFG Cut.command'
await copy('scripts/launch-mac.command', launcher)
await chmod(join(dest, launcher), 0o755)
for (const dep of [
  'react',
  'react-dom',
  'scheduler',
  '@huggingface/transformers',
  '@huggingface/jinja',
  '@huggingface/tokenizers',
]) {
  await copy('node_modules/' + dep + '/LICENSE', 'licenses/' + dep.replace('/', '-') + '.txt')
}
await writeFile(
  join(dest, 'licenses', 'onnxruntime.txt'),
  'ONNX Runtime Web — MIT License\nCopyright (c) Microsoft Corporation. All rights reserved.\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\n',
)
await writeFile(
  join(dest, '使用说明.txt'),
  [
    'RFG Cut 0.3.0 · Mac 本地工作台',
    '',
    '本机需要 Node.js 22 和 FFmpeg（含 ffprobe）。',
    '完整解压后，双击「启动 RFG Cut.command」，请保持终端打开。',
    '也可以在本目录运行 node scripts/local.mjs，打开 http://127.0.0.1:8791/。',
    '退出前请等待导出完成并下载成片。按 Control + C 关闭服务。',
    '',
    '用「＋」创建项目，选本机视频，直接导入 SRT 或 VTT 可跳过 Whisper。',
    '「按稿剪」中每行粘贴一句目标原话。生成顺序，试听后点右上角「导出」。',
    '「AI 整理」依赖已配置的 Codex 插件和同一个本机媒体端口，复制的任务需要交给 Codex。',
    '当前仅处理单一原片。剪映交接 JSON 供对照，视频与字幕可单独下载。',
    '',
    '浏览器保存工程与识别模型。媒体副本、导出和本机 AI 上下文保存在本目录下的 .rfg-cut。',
    '请勿直接删除工作目录，或把使用过的文件夹当作空白发行包发给别人。',
  ].join('\n') + '\n',
)
const archive = name + '-Mac.zip'
execFileSync('/usr/bin/zip', ['-q', '-r', archive, name], { cwd: stage })
await copyFile(join(stage, archive), join(out, archive))
console.log(join(out, archive))
