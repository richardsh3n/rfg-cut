import type { EditSegment } from './project.ts'

export function sequenceTiming(segments: EditSegment[]) {
  let duration = 0
  const clips = segments
    .filter((s) => s.enabled)
    .map((segment) => {
      const offset = duration
      const length = Math.max(0, segment.end - segment.start)
      duration += length
      return { segment, offset, length }
    })
  return { clips, duration }
}

export function locateClip(timing: ReturnType<typeof sequenceTiming>, seconds: number) {
  const target = Math.min(timing.duration, Math.max(0, seconds))
  // Adjacent cuts can differ by a floating point rounding error after reordering.
  const index = timing.clips.findIndex((clip) => clip.offset + clip.length > target + 1e-8)
  const clip = timing.clips[index < 0 ? timing.clips.length - 1 : index]
  if (!clip) return null
  const sourceTime = Math.min(clip.segment.end, clip.segment.start + Math.max(0, target - clip.offset))
  return { id: clip.segment.id, sourceTime, outputTime: target }
}

export function moveClip(segments: EditSegment[], id: string, to: number) {
  const from = segments.findIndex((segment) => segment.id === id)
  if (from < 0 || to < 0 || to >= segments.length || from === to) return segments
  const next = [...segments]
  next.splice(to, 0, ...next.splice(from, 1))
  return next.map((segment) => ({ ...segment, confirmed: false }))
}

export function updateClip(
  segments: EditSegment[],
  id: string,
  patch: Partial<Pick<EditSegment, 'enabled' | 'start' | 'end'>>,
) {
  return segments.map((segment) => ({ ...segment, ...(segment.id === id ? patch : {}), confirmed: false }))
}
