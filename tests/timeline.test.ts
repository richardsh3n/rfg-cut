import assert from 'node:assert/strict'
import test from 'node:test'
import { sequenceTiming, locateClip, moveClip, updateClip } from '../src/timeline.ts'
import { validateSegments, makeEditedSrt, collectCleanupCandidates, matchTargetScript } from '../src/editing.ts'
import { createProject, serializeProject, parseProject, type EditSegment } from '../src/project.ts'
import { matchesContext } from '../src/agentBridge.ts'
import { parseTimestampedTranscript } from '../src/script.ts'

const lines = [
  { start: 0, end: 2.4, text: '城市试驾。' },
  { start: 3, end: 5.4, text: '嗯，其实我们没有提速。' },
  { start: 6, end: 8.4, text: '低速很安静。' },
  { start: 9, end: 11.4, text: '适合通勤。' },
]
const segments: EditSegment[] = [3, 0, 2].map((i) => ({
  ...lines[i],
  id: String(i + 1),
  enabled: true,
  confirmed: true,
  reason: '',
}))

test('output times resolve to original frames, including exact fractional cut boundaries', () => {
  const timing = sequenceTiming(segments)
  assert.ok(Math.abs(timing.duration - 7.2) < 1e-8)
  assert.equal(locateClip(timing, -3)?.sourceTime, 9)
  assert.equal(locateClip(timing, 2.4)?.sourceTime, 0)
  assert.equal(locateClip(timing, 4.8)?.sourceTime, 6)
  assert.equal(locateClip(timing, 40)?.sourceTime, 8.4)
  assert.equal(locateClip(sequenceTiming([]), 0), null)
})
test('moving, trimming, excluding and restoring invalidate prior export approval', () => {
  const moved = moveClip(segments, '4', 2)
  assert.deepEqual(
    moved.map((s) => s.id),
    ['1', '3', '4'],
  )
  assert.ok(!moved.some((s) => s.confirmed))
  assert.ok(segments.every((s) => s.confirmed))
  const excluded = updateClip(segments, '1', { enabled: false })
  assert.ok(!excluded.some((s) => s.confirmed))
  assert.equal(locateClip(sequenceTiming(excluded), 2.4)?.sourceTime, 6)
  assert.doesNotMatch(makeEditedSrt(excluded, lines), /城市试驾/u)
  assert.ok(!updateClip(excluded, '1', { enabled: true }).some((s) => s.confirmed))
  const trimmed = updateClip(segments, '4', { start: 9.4 })
  assert.ok(!trimmed.some((s) => s.confirmed))
  assert.match(makeEditedSrt(trimmed, lines), /00:00:00,000 --> 00:00:02,000\n适合通勤。/u)
})
test('minimum length is 40 ms even when floating-point subtraction rounds down', () => {
  assert.deepEqual(validateSegments([{ ...segments[0], end: 9.04 }], 12), [])
  assert.match(validateSegments([{ ...segments[0], end: 9.039 }], 12).join(), /0.04/u)
  assert.match(
    validateSegments(
      Array.from({ length: 301 }, (_, i) => ({ ...segments[0], id: String(i), start: i, end: i + 1 })),
      302,
    ).join(),
    /300/u,
  )
})
test('project backups only reattach the same local media and audio', () => {
  const source = {
    id: 'local',
    name: 'test.mp4',
    duration: 12,
    hasVideo: true,
    hasAudio: true,
    url: '/api/media/local',
    audioUrl: '/api/media/local/audio',
  }
  const project = { ...createProject('采访'), source, transcript: lines, segments }
  assert.deepEqual(parseProject(serializeProject(project)), project)
  for (const path of [
    { url: '/api/media/other' },
    { url: 'https://example.org/movie' },
    { audioUrl: '/api/media/other/audio' },
  ]) {
    assert.throws(() => parseProject({ ...project, source: { ...source, ...path } }), /本机素材库/u)
  }
})
test('MCP recovery checks source, script, Brief, timecodes and original wording', () => {
  const source = {
    id: 'local',
    name: 'test.mp4',
    duration: 12,
    hasVideo: true,
    hasAudio: true,
    url: '/api/media/local',
  }
  const project = { ...createProject('采访'), source, transcript: lines, segments }
  const context = {
    projectId: project.id,
    sourceId: source.id,
    sourceMedia: source.name,
    briefing: project.briefing,
    hasActualTranscript: true,
    transcript: lines.map((l, i) => ({ ...l, id: String(i) })),
  }
  assert.ok(matchesContext(project, context))
  for (const patch of [
    { projectId: 'other' },
    { sourceId: 'other' },
    { hasActualTranscript: false },
    { targetScript: '改稿' },
    { briefing: { ...project.briefing, goal: '不同' } },
    { transcript: lines.map((l) => ({ ...l, start: l.start + 0.05 })) },
    { transcript: lines.map((l) => ({ ...l, text: '改写' })) },
  ]) {
    assert.equal(matchesContext(project, { ...context, ...patch }), false)
  }
})
test('a changed negative and duplicate original cues are never inserted automatically', () => {
  assert.equal(matchTargetScript('嗯，其实我们提速。', lines).segments.length, 0)
  assert.equal(
    matchTargetScript('适合通勤。', [...lines, { ...lines[3], start: 12, end: 14 }]).matches[0].status,
    'ambiguous',
  )
  const candidates = collectCleanupCandidates(lines)
  assert.deepEqual(
    candidates.map((c) => c.precision),
    ['gap', 'utterance', 'gap', 'gap'],
  )
  assert.ok(candidates.every((c) => c.reviewRequired))
})
test('VTT and timestamped TXT preserve speech, reject overlap and enforce source duration', () => {
  assert.deepEqual(parseTimestampedTranscript('WEBVTT\n\n00:00.000 --> 00:02.400 align:start\n城市试驾。'), [lines[0]])
  assert.deepEqual(parseTimestampedTranscript('00:00 - 00:02.4 城市试驾。'), [lines[0]])
  assert.throws(() => parseTimestampedTranscript('00:00 - 00:05 一\n00:04 - 00:07 二'), /重叠/u)
  assert.throws(() => parseTimestampedTranscript('00:00 - 00:05 一', 4), /超出/u)
})
