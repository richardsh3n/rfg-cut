import { useState } from 'react'
import type { EditSegment } from './project'
import { formatTime } from './transcription'
import { locateClip, moveClip, sequenceTiming, updateClip } from './timeline'

type Props = {
  segments: EditSegment[]
  selectedId?: string
  onChange: (segments: EditSegment[]) => void
  onSelect: (id: string) => void
  onPlay: (start: number, end: number) => void
}
type TimelineProps = Props & {
  position: number
  onSeek: (sourceTime: number, outputTime: number) => void
  hasVideo: boolean
  hasAudio: boolean
  sourceName?: string
  errors: string[]
}
const time = (seconds: number) =>
  formatTime(seconds, true)
    .slice(seconds >= 3600 ? 0 : 3, -1)
    .replace(',', '.')
export function EditSequence({
  segments,
  selectedId,
  onSelect,
  onChange,
  onSeek,
  position,
  hasVideo,
  hasAudio,
  sourceName,
  errors,
}: TimelineProps) {
  const [zoom, setZoom] = useState(1)
  const timing = sequenceTiming(segments)
  const { clips, duration } = timing
  const [drag, setDrag] = useState('')
  const excluded = segments.filter((s) => !s.enabled)
  const seek = (seconds: number) => {
    const hit = locateClip(timing, seconds)
    if (!hit) return
    onSelect(hit.id)
    onSeek(hit.sourceTime, hit.outputTime)
  }
  const divisions = 6 * zoom
  return (
    <section className="timeline-panel" aria-label="成片时间线">
      <div className="timeline-heading">
        <strong>时间线</strong>
        <span>{clips.length} 个片段</span>
        <time>
          {time(position)} / {time(duration)}
        </time>
        <div className="spacer" />
        {excluded.length > 0 && (
          <select aria-label="查看已排除片段" value="" onChange={(e) => onSelect(e.target.value)}>
            <option value="" disabled>
              已排除 {excluded.length} 段
            </option>
            {excluded.map((s) => (
              <option key={s.id} value={s.id}>
                {s.text}
              </option>
            ))}
          </select>
        )}
        <button disabled={zoom === 1} aria-label="缩小时间线" onClick={() => setZoom((z) => z / 2)}>
          −
        </button>
        <button disabled={zoom === 1} onClick={() => setZoom(1)}>
          适应窗口
        </button>
        <button disabled={!clips.length || zoom >= 8} aria-label="放大时间线" onClick={() => setZoom((z) => z * 2)}>
          ＋
        </button>
      </div>
      {errors.length > 0 && segments.length > 0 && <div className="warning timeline-error">{errors[0]}</div>}
      <div className="tracks">
        <div className="track-names">
          <span>轨道</span>
          <span>{hasVideo ? 'V1  画面' : hasAudio ? 'A1  录音' : 'V1  原片'}</span>
          <span>T1 原话</span>
        </div>
        <div className="track-scroll">
          <div className="time-strip" style={{ width: zoom * 100 + '%' }}>
            <div className="ruler">
              {duration > 0 &&
                Array.from({ length: divisions + 1 }, (_, i) => (
                  <span key={i}>{time((duration * i) / divisions)}</span>
                ))}
              <input
                type="range"
                aria-label="成片播放头"
                min="0"
                max={duration || 1}
                step="0.01"
                disabled={!duration}
                value={Math.min(position, duration)}
                onChange={(event) => seek(Number(event.target.value))}
              />
            </div>
            {duration > 0 ? (
              <>
                <div className="edit-list">
                  {clips.map(({ segment: s, length }, index) => (
                    <button
                      key={s.id}
                      className="clip"
                      style={{ width: (length / duration) * 100 + '%' }}
                      aria-pressed={selectedId === s.id}
                      aria-label={'片段 ' + (index + 1) + ' ' + s.text}
                      title={s.text}
                      draggable
                      onDragStart={(e) => {
                        setDrag(s.id)
                        e.dataTransfer.setData('text/plain', s.id)
                      }}
                      onDragEnd={() => setDrag('')}
                      onDragOver={(e) => {
                        if (drag) e.preventDefault()
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        if (drag) onChange(moveClip(segments, drag, segments.indexOf(s)))
                        setDrag('')
                      }}
                      onClick={() => {
                        onSelect(s.id)
                        onSeek(s.start, clips[index].offset)
                      }}
                    >
                      <span className="clip-name">
                        <b>{String(index + 1).padStart(2, '0')}</b> {sourceName ?? '待配对原片'}
                      </span>
                      <span className="clip-time">
                        {time(s.start)} – {time(s.end)} · {length.toFixed(2)} s
                      </span>
                      <span className="clip-quote">{s.text}</span>
                    </button>
                  ))}
                </div>
                <div
                  className="playhead"
                  style={{ left: Math.min(100, Math.max(0, (position / duration) * 100)) + '%' }}
                />
              </>
            ) : (
              <div className="empty-state">
                {excluded.length
                  ? '从上方「已排除」中选择片段，再在检查器中恢复。'
                  : '从逐字稿加入原话，或用「按稿剪」生成时间线。'}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

export function ClipInspector({ segments, selectedId, onChange, onPlay, duration }: Props & { duration: number }) {
  const index = segments.findIndex((s) => s.id === selectedId)
  const segment = segments[index]
  const [draft, setDraft] = useState<{ key: 'start' | 'end'; value: string } | null>(null)
  const [error, setError] = useState('')
  if (!segment)
    return (
      <section className="inspector-section">
        <h3>片段属性</h3>
        <p>选中时间线片段后，可在这里调整入点、出点和顺序。</p>
      </section>
    )
  const commit = (key: 'start' | 'end', value: string) => {
    setDraft(null)
    const seconds = Number(value)
    if (
      !value.trim() ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > duration ||
      (key === 'start' ? segment.end - seconds : seconds - segment.start) < 0.04 - 1e-8
    ) {
      setError('切点未保存，请在原片范围内保留至少 0.04 秒。')
      return
    }
    setError('')
    if (segment[key] !== seconds) onChange(updateClip(segments, segment.id, { [key]: seconds }))
  }
  return (
    <section className="inspector-section">
      <div className="line">
        <h3>片段 {String(index + 1).padStart(2, '0')}</h3>
        <button onClick={() => onPlay(segment.start, segment.end)}>单段试听</button>
      </div>
      <blockquote>{segment.text}</blockquote>
      <p>{segment.reason}</p>
      <div className="range-fields">
        {(['start', 'end'] as const).map((key) => (
          <label key={key}>
            {key === 'start' ? '原片入点' : '原片出点'} / 秒
            <input
              type="number"
              min={0}
              max={duration}
              step="0.01"
              value={draft?.key === key ? draft.value : segment[key]}
              onChange={(e) => setDraft({ key, value: e.target.value })}
              onBlur={(e) => commit(key, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
                if (e.key === 'Escape') setDraft(null)
              }}
            />
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      <div className="move-actions">
        <button disabled={index === 0} onClick={() => onChange(moveClip(segments, segment.id, index - 1))}>
          左移
        </button>
        <button
          disabled={index === segments.length - 1}
          onClick={() => onChange(moveClip(segments, segment.id, index + 1))}
        >
          右移
        </button>
        <button onClick={() => onChange(updateClip(segments, segment.id, { enabled: !segment.enabled }))}>
          {segment.enabled ? '排除片段' : '恢复片段'}
        </button>
      </div>
    </section>
  )
}
