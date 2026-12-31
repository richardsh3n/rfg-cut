import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRfgServer } from '../scripts/server/local-server.mjs'
import { planFrameExport } from '../plugins/rfg-cut-agent/scripts/frame-plan.mjs'
import { runProcess } from '../plugins/rfg-cut-agent/scripts/media-engine.mjs'

// Thirty shuffled clips with both short and long takes. No customer data or media.
function mixedEdit() {
  const lengths = [8, 34, 103, 13, 168, 23, 7, 287, 16, 86, 127, 12, 15, 52, 239, 29, 9, 143, 21, 62, 242, 19, 27, 81, 29, 45, 102, 13, 67, 134]
  let cursor = 56
  const source = lengths.map((frames) => {
    const first = cursor
    cursor += frames + 13
    return [first, first + frames]
  })
  return lengths.map((_, i) => {
    const [a, b] = source[i % 3 === 0 ? i + 2 : i - 1]
    return {
      start: (Math.round(a * 1001 / 30) - (i % 2 ? 8 : 27)) / 1000,
      end: (Math.round(b * 1001 / 30) - (i % 2 ? 19 : 5) - Number(i < 4)) / 1000,
    }
  })
}

test('30 shuffled segments preserve source frames or meet a reviewed frame target and cap', () => {
  const ranges = mixedEdit()
  const original = structuredClone(ranges)
  for (const [mode, value, target, changes] of [
    ['align', undefined, 2213, 0], ['cap', 74, 2217, 4], ['frames', 2220, 2220, 7], ['cap', 100, 2213, 0],
  ]) {
    const q = planFrameExport(ranges, { mode, value }, 2848)
    assert.equal(q.target, target)
    assert.equal(q.changes, changes)
    assert.equal(q.cuts.reduce((n, r) => n + r.after - r.first, 0), target)
    const ordered = [...q.cuts].sort((x, y) => x.first - y.first)
    assert.ok(ordered.every((e, i) => (!i || ordered[i - 1].after <= e.first) && e.after - e.first >= 2))
    for (const c of q.cuts) {
      assert.ok(Math.abs(c.first - c.priorFirst) <= 1)
      assert.ok(Math.abs(c.after - c.priorAfter) <= 1)
    }
    assert.equal(planFrameExport(q.cuts, { mode: 'align' }, 2848).target, target)
    if (mode === 'cap') assert.ok(q.seconds <= value)
  }
  assert.deepEqual(ranges, original)
})

test('frame planning rejects impossible durations, overlaps, missing frames and wrong settings', () => {
  const s = mixedEdit()
  const align = { mode: 'align' }
  for (const opt of [{ mode: 'foo' }, { mode: 'frames', value: 200 }, { mode: 'frames', value: 2217.5 },
    { mode: 'cap', value: -1 }, { mode: 'cap', value: Infinity }]) {
    assert.throws(() => planFrameExport(s, opt, 2848))
  }
  assert.throws(() => planFrameExport([s[0], s[0]], align, 2848), /重叠/u)
  assert.throws(() => planFrameExport(s, align, 200), /超出/u)
  assert.throws(() => planFrameExport([{ start: .008, end: .049 }], align, 80), /不足/u)
})

test('30-cut real export locks both tracks and rejects unapproved or stale plans', { timeout: 60000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'rfg-frame-lock-'))
  const service = await createRfgServer({ dataDir: join(dir, 'data') })
  try {
    await new Promise((r) => service.server.listen(0, '127.0.0.1', r))
    const root = 'http://127.0.0.1:' + service.server.address().port + '/api'
    const input = join(dir, 'source.mp4')
    await runProcess('ffmpeg', [
      '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=128x72:rate=30000/1001:duration=95',
      '-f', 'lavfi', '-i', 'sine=frequency=470:sample_rate=48000:duration=95',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '32', '-pix_fmt', 'yuv420p', '-c:a', 'aac', input,
    ])
    const response = await fetch(root + '/media?name=source.mp4', { method: 'POST', body: await readFile(input) })
    assert.equal(response.status, 201)
    const source = await response.json()
    const info = await (await fetch(root + '/media/' + source.id + '/frame-info')).json()
    assert.ok(info.sourceFrames >= 2800)
    const segments = mixedEdit()
    const post = (frameLock) => fetch(root + '/exports', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmed: true, projectId: 'fixed', sourceId: source.id, segments, frameLock }),
    })
    const approved = { mode: 'frames', value: 2220, target: 2220, approved: true }
    assert.equal((await post({ ...approved, approved: false })).status, 400)
    assert.equal((await post({ ...approved, target: 2219 })).status, 409)
    assert.equal((await post({ ...approved, value: 8000 })).status, 400)
    for (const request of [approved, { mode: 'cap', value: 74, target: 2217, approved: true }]) {
      const submitted = await post(request)
      assert.equal(submitted.status, 202)
      let job = await submitted.json()
      for (let n = 0; n < 450 && !['completed', 'failed'].includes(job.status); n++) {
        await new Promise((r) => setTimeout(r, 80))
        job = await (await fetch(root + '/exports/' + job.id)).json()
      }
      assert.equal(job.status, 'completed', job.error)
      assert.equal(job.frameLock.target, request.target)
      const output = join(dir, request.mode + '.mp4')
      await writeFile(output, Buffer.from(await (await fetch(root + '/exports/' + job.id + '/download')).arrayBuffer()))
      const { stdout } = await runProcess('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', output])
      const { streams: [video, audio], format } = JSON.parse(stdout)
      assert.equal(Number(video.nb_frames), request.target)
      assert.equal(Number(audio.duration_ts), Math.round(request.target * 1001 * 48000 / 30000))
      if (request.mode === 'frames') assert.equal(Number(format.duration), 74.074)
      else assert.ok(Number(format.duration) <= 74)
    }
  } finally {
    await service.close()
    await rm(dir, { recursive: true, force: true })
  }
})
