import { useEffect, useMemo, useState } from 'react'
import { planFrameExport, type FrameInfo, type FrameOptions, type FrameRequest } from '../plugins/rfg-cut-agent/scripts/frame-plan.mjs'
import { Dialog } from './Dialog'
import { api, type ExportJob } from './api'
import { downloadText, downloadJson } from './handoff'
import { makeEditedSrt } from './editing'
import { transcriptToSrt, formatTime } from './transcription'
import type { EditSegment, Project } from './project'

export type ExportSelection = { ranges: EditSegment[]; frameLock?: FrameRequest }
type Mode = 'original' | FrameOptions['mode']
export type Delivery = { projectId: string; sourceId: string; name: string; srt: string; job: ExportJob }
type Props = {
  project: Project
  confirmed: boolean
  validation: string[]
  duration: number
  available: boolean
  pending: boolean
  delivery: Delivery | null
  onConfirm: () => void
  onExport: (selection: ExportSelection) => void
  onClose: () => void
  error: string
}
export function DeliveryDialog({
  project,
  confirmed,
  validation,
  duration,
  available,
  pending,
  delivery,
  onConfirm,
  onExport,
  onClose,
  error,
}: Props) {
  const selected = useMemo(() => project.segments.filter((s) => s.enabled), [project.segments])
  const sourceId = project.source?.id
  const [mode, setMode] = useState<Mode>('original')
  const [value, setValue] = useState('')
  const [approved, setApproved] = useState('')
  const [info, setInfo] = useState<{ id: string; frames?: number; error?: string } | null>(null)
  const active = mode !== 'original'
  useEffect(() => {
    if (!active || !sourceId || !available) return
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])
    void api<FrameInfo>('/media/' + sourceId + '/frame-info', { signal })
      .then((r) => { if (!controller.signal.aborted) setInfo({ id: sourceId, frames: r.sourceFrames }) })
      .catch((e: Error) => { if (!controller.signal.aborted) setInfo({ id: sourceId, error: e.message }) })
    return () => controller.abort()
  }, [active, sourceId, available])
  const preview = useMemo(() => {
    if (mode === 'original') return null
    if (!sourceId || !available) return { error: '需要先连接本机服务并导入有声视频。' }
    if (info?.id !== sourceId) return { error: '正在检查原片帧率与音轨…' }
    if (info.error) return { error: info.error }
    const options: FrameOptions = mode === 'align' ? { mode } : { mode, value: Number(value) }
    try {
      const plan = planFrameExport(selected, options, info.frames!)
      const ranges = selected.map((s, i) => ({ ...s, start: plan.cuts[i].start, end: plan.cuts[i].end }))
      const token = JSON.stringify([sourceId, options, ranges.map((r) => [r.id, r.start, r.end])])
      const frameLock: FrameRequest = { ...options, target: plan.target, approved: true }
      return { plan, token, ranges, frameLock }
    } catch (e) {
      return { error: e instanceof Error ? e.message : '无法对齐到指定帧数。' }
    }
  }, [mode, sourceId, available, info, value, selected])
  const ready = !active || (!!preview?.plan && approved === preview.token)
  const ranges = preview?.ranges ?? selected
  const choose = (next: Mode) => {
    setMode(next)
    setApproved('')
    setValue(next === 'frames' ? String(Math.round(duration * 30000 / 1001)) : duration.toFixed(6))
  }
  const valid = !validation.length && !!selected.length
  const job = delivery?.job
  const handoff = () =>
    downloadJson(project.name + '-剪映交接.json', {
      format: 'rfg-cut-handoff/v2',
      project: { id: project.id, name: project.name, source: project.source },
      briefing: project.briefing,
      targetScript: project.targetScript,
      transcript: project.transcript,
      orderedSegments: ranges,
      ...(preview?.plan ? { frameLock: preview.frameLock } : {}),
      warnings: project.warnings,
      confirmed,
      note: '按 orderedSegments 顺序落剪，start/end 为原片秒数。供人工复核，非剪映原生草稿。',
    })
  return (
    <Dialog
      title="导出成片"
      description={project.name + ' · ' + selected.length + ' 段 · ' + formatTime(duration, true)}
      onClose={onClose}
    >
      {project.warnings.map((item) => (
        <p className="warning" key={item}>
          {item}
        </p>
      ))}
      {validation.slice(0, 2).map((item) => (
        <p className="warning" key={item}>
          {item}
        </p>
      ))}
      {!available && <p className="warning">请连接本机服务并确认已导入原片。</p>}
      <fieldset className="frame-export" disabled={pending}>
        <legend>本次导出的切点</legend>
        <div className="frame-inputs">
          <label>处理方式
            <select value={mode} onChange={(e) => choose(e.target.value as Mode)}>
              <option value="original">原切点（默认）</option>
              <option value="align">按帧对齐，保留原选帧</option>
              <option value="frames">固定总帧数</option>
              <option value="cap">不超过指定秒数</option>
            </select>
          </label>
          {(mode === 'frames' || mode === 'cap') && (
            <label>{mode === 'frames' ? '目标帧数' : '时长上限（秒）'}
              <input type="number" min="0" step={mode === 'frames' ? 1 : 'any'} value={value}
                onChange={(e) => { setValue(e.target.value); setApproved('') }} />
            </label>
          )}
        </div>
        {!active && <p>按当前时间线导出。29.97p 恒帧率和 48 kHz 音轨可选帧对齐。</p>}
        {preview?.error && <p role="alert" className="warning">{preview.error}</p>}
        {preview?.plan && (
          <>
            <strong>{preview.plan.target} 帧 · {preview.plan.seconds.toFixed(6)} 秒</strong>
            <p>原选画面 {preview.plan.base} 帧 · 改动 {preview.plan.changes} 处选帧边界。音频按共同切点调整，字幕随此次导出更新。</p>
            <details className="frame-rows">
              <summary>核对 {selected.length} 段切点（源帧从 0 起，出帧不含）</summary>
              <ol>{preview.plan.cuts.map((cut, i) => (
                <li key={selected[i].id}>
                  {cut.priorFirst !== cut.first || cut.priorAfter !== cut.after
                    ? <strong>{cut.priorFirst}–{cut.priorAfter} → {cut.first}–{cut.after}</strong>
                    : <span>{cut.first}–{cut.after}</span>}
                  <span>{cut.start.toFixed(4)} – {cut.end.toFixed(4)} 秒</span>
                </li>
              ))}</ol>
            </details>
            <label className="frame-approve">
              <input type="checkbox" checked={ready}
                onChange={(e) => setApproved(e.target.checked ? preview.token! : '')} />
              确认仅此份导出采用上述切点，保留项目原时间线
            </label>
          </>
        )}
      </fieldset>
      <button
        className="full"
        type="button"
        disabled={!valid || !project.source || confirmed || pending}
        onClick={onConfirm}
      >
        {confirmed ? '已确认当前顺序' : '我已试听，确认当前剪辑顺序'}
      </button>
      <button
        type="button"
        className="primary full"
        disabled={!valid || !available || !confirmed || !ready || pending}
        onClick={() => onExport({ ranges, frameLock: preview?.frameLock })}
      >
        {pending ? '导出中…' : '导出 MP4'}
      </button>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      {job && delivery && (
        <div className="export-status" role="status">
          {job.status === 'completed' ? (
            <>
              <a className="download-link" href={'/api/exports/' + job.id + '/download'} download>
                下载 MP4
              </a>
              {delivery.srt && (
                <button
                  onClick={() => downloadText(delivery.name + '-导出版本.srt', delivery.srt, 'application/x-subrip')}
                >
                  下载配套字幕
                </button>
              )}
              {job.frameLock && <small>已核对 {job.frameLock.target} 帧 · {job.duration?.toFixed(6)} 秒</small>}
              <small>上次导出的版本，之后的修改需重新导出。</small>
            </>
          ) : job.status === 'failed' ? (
            <p className="warning">{job.error ?? '导出失败，请检查素材后重试。'}</p>
          ) : (
            <>
              <span>正在生成成片…</span>
              <progress value={job.progress} max="1" />
            </>
          )}
        </div>
      )}
      <h3>单独下载</h3>
      <div className="button-row">
        <button
          disabled={!valid || !ready || !project.transcript.length}
          onClick={() =>
            downloadText(
              project.name + '-成片.srt',
              makeEditedSrt(ranges, project.transcript),
              'application/x-subrip',
            )
          }
        >
          成片字幕
        </button>
        <button disabled={!valid || !ready} onClick={handoff}>
          剪映交接 JSON
        </button>
      </div>
      <button
        className="full"
        disabled={!project.transcript.length}
        onClick={() =>
          downloadText(project.name + '-原片.srt', transcriptToSrt(project.transcript), 'application/x-subrip')
        }
      >
        原片逐字稿 SRT
      </button>
    </Dialog>
  )
}
