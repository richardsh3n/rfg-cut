import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { EditSegment, MediaSource } from './project'
import { formatTime } from './transcription'
import { sequenceTiming } from './timeline'

export type PlayerControl = {
  seek: (start: number, end?: number) => void
  cue: (seconds: number) => void
  playSequence: () => void
}
type Props = {
  source: MediaSource | null
  segments: EditSegment[]
  onError: (message: string) => void
  onPosition: (time: number) => void
  onImport: () => void
  disabled: boolean
}
type Playback = { clips: ReturnType<typeof sequenceTiming>['clips']; index: number }
export const MediaPlayer = forwardRef<PlayerControl, Props>(function MediaPlayer(
  { source, segments, onError, onPosition, onImport, disabled },
  ref,
) {
  const media = useRef<HTMLVideoElement | null>(null)
  const sequence = useRef<Playback | null>(null)
  const stopAt = useRef<number | null>(null)
  const [time, setTime] = useState(0)
  const [sequenceLabel, setSequenceLabel] = useState('原片预览')
  const rangeKey = segments
    .filter((s) => s.enabled)
    .map((s) => s.start + ':' + s.end)
    .join('|')
  useEffect(() => {
    sequence.current = null
    stopAt.current = null
    media.current?.pause()
    const frame = requestAnimationFrame(() => {
      setSequenceLabel('原片预览')
      onPosition(0)
    })
    return () => cancelAnimationFrame(frame)
  }, [rangeKey, source?.id, onPosition])

  const startAt = (start: number, play = true) => {
    const player = media.current
    if (!player) return
    if (!play) player.pause()
    player.currentTime = start
    if (play)
      void player.play().catch((error) => {
        if (error.name !== 'AbortError') onError('浏览器无法播放该媒体，请尝试 MP4 / H.264。')
      })
  }
  useImperativeHandle(ref, () => ({
    cue(start) {
      sequence.current = null
      stopAt.current = null
      setSequenceLabel('成片定位')
      startAt(start, false)
    },
    seek(start, end) {
      sequence.current = null
      stopAt.current = end ?? null
      setSequenceLabel(end === undefined ? '原片预览' : '单段试听')
      startAt(start)
    },
    playSequence() {
      const { clips } = sequenceTiming(segments)
      if (!clips.length) return
      sequence.current = { clips, index: 0 }
      stopAt.current = null
      onPosition(0)
      setSequenceLabel('成片顺序 · 1 / ' + clips.length)
      startAt(clips[0].segment.start)
    },
  }))

  const progress = () => {
    const player = media.current
    if (!player || player.seeking) return
    const seconds = player.currentTime
    setTime(seconds)
    if (stopAt.current !== null && (seconds >= stopAt.current || player.ended)) {
      player.pause()
      stopAt.current = null
      setSequenceLabel('单段试听完成')
    }
    const queue = sequence.current
    if (!queue) return
    const { segment, offset, length } = queue.clips[queue.index]
    onPosition(offset + Math.max(0, Math.min(length, seconds - segment.start)))
    if (!player.ended && seconds < segment.end - 0.005) return
    if (queue.index + 1 < queue.clips.length) {
      queue.index++
      setSequenceLabel('成片顺序 · ' + (queue.index + 1) + ' / ' + queue.clips.length)
      startAt(queue.clips[queue.index].segment.start)
    } else {
      player.pause()
      onPosition(offset + length)
      sequence.current = null
      setSequenceLabel('顺序试听完成')
    }
  }
  // Native timeupdate events can be 250 ms apart. Check cut boundaries at display
  // cadence while playing, without repainting the full editor on every frame.
  useEffect(() => {
    const video = media.current
    if (!video) return
    let frame = 0
    const tick = () => {
      if (video.paused || video.ended) return
      const queue = sequence.current
      const end = queue ? queue.clips[queue.index].segment.end : stopAt.current
      if (end !== null && !video.seeking && video.currentTime >= end) {
        video.dispatchEvent(new Event('timeupdate'))
      }
      frame = requestAnimationFrame(tick)
    }
    const start = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(tick)
    }
    video.addEventListener('playing', start)
    return () => {
      cancelAnimationFrame(frame)
      video.removeEventListener('playing', start)
    }
  }, [source?.id])
  if (!source)
    return (
      <div className="player-empty">
        <img src="/brand/rfg-cut-mark.svg" alt="" />
        <h2>导入采访或口播</h2>
        <p>拖入视频或录音，已有逐字稿可直接配对。</p>
        <button type="button" className="primary" disabled={disabled} onClick={onImport}>
          选择本机素材
        </button>
      </div>
    )
  return (
    <section className="player-area" aria-label="媒体预览">
      <div className="player-meta">
        <span>{sequenceLabel}</span>
        <time>
          {formatTime(time, true)} / {formatTime(source.duration, true)}
        </time>
      </div>
      <video
        ref={media}
        key={source.id}
        src={source.url}
        controls
        preload="metadata"
        playsInline
        onTimeUpdate={progress}
        onEnded={progress}
        onError={() => onError('媒体无法播放，请检查本机素材是否存在，或更换浏览器支持的编码。')}
      />
    </section>
  )
})
