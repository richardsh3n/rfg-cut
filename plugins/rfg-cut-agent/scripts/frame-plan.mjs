// Shared by the browser preview and the loopback export endpoint. No editing state is mutated.
export const FPS = 30000 / 1001
const eps = 1e-7
const toFrames = (s) => {
  const x = s * FPS
  return Math.abs(x - Math.round(x)) < eps ? Math.round(x) : x
}
const toSeconds = (n) => n * 1001 / 30000
const fail = (message) => { throw new Error(message) }

export function planFrameExport(segments, options, sourceFrames) {
  const { mode, value } = options ?? {}
  if (!['align', 'frames', 'cap'].includes(mode)) fail('请选择有效的帧对齐方式。')
  if (!Array.isArray(segments) || !segments.length || segments.length > 300) fail('请选择 1 至 300 个片段。')
  if (!Number.isSafeInteger(sourceFrames) || sourceFrames < 2) fail('未取得有效的可用源帧数。')
  const rows = segments.map(({ start, end }, i) => {
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end - start < .04 - 1e-8) {
      fail('第 ' + (i + 1) + ' 段范围无效，片段至少需要 0.04 秒。')
    }
    return { i, a: toFrames(start), b: toFrames(end) }
  })

  // Where consecutive source cuts divide a single frame, reserve it for the earlier
  // source interval. This prevents a reordered edit from using the same frame twice.
  let previousEnd = 0
  for (const row of [...rows].sort((a, b) => a.a - b.a)) {
    if (row.a < previousEnd - eps) fail('源片段有重叠，请先调整切点。')
    if (Math.ceil(row.b) > sourceFrames) fail('第 ' + (row.i + 1) + ' 段对齐后超出音画共同覆盖范围，请缩短出点。')
    row.first = Math.max(Math.ceil(previousEnd), Math.floor(row.a))
    previousEnd = row.b
  }

  let raw = 0, base = 0, low = 0, high = 0
  for (const row of rows) {
    const { a, b, first, i } = row
    raw += b - a
    row.cumulative = raw
    const inFrame = Math.ceil(a), outFrame = Math.ceil(b)
    base += outFrame - inFrame
    const choices = []
    for (let start = mode === 'align' ? inFrame : first; start <= inFrame; start++) {
      for (let end = mode === 'align' ? outFrame : Math.floor(b); end <= outFrame; end++) {
        if (end - start < 2) continue
        choices.push({
          start, end, frames: end - start,
          changes: Number(start !== inFrame) + Number(end !== outFrame),
          cost: (start - a) ** 2 + (end - b) ** 2,
        })
      }
    }
    if (!choices.length) fail('第 ' + (i + 1) + ' 段不足两个可用源帧，请调整切点。')
    row.choices = choices
    low += Math.min(...choices.map((x) => x.frames))
    high += Math.max(...choices.map((x) => x.frames))
  }
  let target = base
  if (mode === 'frames') {
    if (!Number.isSafeInteger(value) || value <= 0) fail('请填写正整数目标帧数。')
    target = value
  }
  if (mode === 'cap') {
    if (!Number.isFinite(value) || value <= 0) fail('请填写有效的时长上限。')
    // Leave the selected frames alone when there is already room. At an exact cap,
    // fit the nearest complete frames without ever exceeding the requested seconds.
    const cap = Math.floor(toFrames(value))
    target = raw < toFrames(value) - eps && base <= cap ? base : Math.min(cap, high)
    if (toSeconds(target) > value + 1e-10 || Math.round(toSeconds(target) * 48000) / 48000 > value + 1e-10) target--
  }
  if (target < low || target > high) fail('在相邻帧内可调至 ' + low + '–' + high + ' 帧。请修改目标或先调整时间线。')
  if (toSeconds(target) > 21600) fail('导出时长不可超过 6 小时。')

  // Minimize changed boundaries first, then cumulative timing error and local displacement.
  let states = new Map([[0, { total: 0, cost: 0, changes: 0 }]])
  for (const row of rows) {
    const next = new Map()
    for (const prev of states.values()) {
      for (const c of row.choices) {
        const total = prev.total + c.frames
        if (total > target) continue
        const changes = prev.changes + c.changes
        const cost = prev.cost + c.cost + 4 * (total - row.cumulative * target / raw) ** 2
        const old = next.get(total)
        if (old && (old.changes < changes || (old.changes === changes && old.cost <= cost))) continue
        next.set(total, { prev, c, row, total, changes, cost })
      }
    }
    states = next
  }
  let state = states.get(target)
  if (!state) fail('目标无法通过相邻帧调整达到，请手动修改。')
  const changes = state.changes
  const cuts = []
  while (state.prev) {
    const { c, row } = state
    cuts.unshift({
      start: toSeconds(c.start), end: toSeconds(c.end),
      first: c.start, after: c.end, priorFirst: Math.ceil(row.a), priorAfter: Math.ceil(row.b),
    })
    state = state.prev
  }
  return { target, seconds: toSeconds(target), base, changes, cuts }
}
