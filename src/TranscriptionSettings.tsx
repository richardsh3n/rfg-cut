import { Dialog } from './Dialog'
import { transcriptionModels, type ModelCache, type TranscriptionModelId } from './transcriptionModels'

type Props = {
  model: TranscriptionModelId
  cache: Record<string, ModelCache>
  busy: string
  progress: number
  error: string
  onModel: (model: TranscriptionModelId) => void
  onPrepare: () => void
  onImport: () => void
  onCancel: () => void
  onClose: () => void
}
export function TranscriptionSettings({
  model,
  cache,
  busy,
  progress,
  error,
  onModel,
  onImport,
  onPrepare,
  onCancel,
  onClose,
}: Props) {
  const cached = cache[model] === '已缓存'
  return (
    <Dialog
      title="转写设置"
      description="中文识别在本机运行。只有主动预下载或补齐缓存时才会联网获取模型。"
      onClose={onClose}
      locked={!!busy}
    >
      <button type="button" className="import-alt" disabled={!!busy} onClick={onImport}>
        导入带时间码逐字稿 <span>无需下载模型</span>
      </button>
      <h3>Whisper 模型</h3>
      <div className="model-list" role="radiogroup" aria-label="Whisper 模型">
        {transcriptionModels.map((item) => (
          <label key={item.id} className={model === item.id ? 'model-option selected' : 'model-option'}>
            <input
              type="radio"
              name="model"
              value={item.id}
              checked={model === item.id}
              disabled={!!busy}
              onChange={() => onModel(item.id)}
            />
            <span>
              <strong>
                {item.name} · {item.id.split('-').at(-1)}
              </strong>
              <small>{item.detail}</small>
            </span>
            <em>{cache[item.id] ?? '检查中'}</em>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      {busy ? (
        <div className="model-progress" role="status">
          <span>
            {busy} · {Math.floor(progress * 100)}%
          </span>
          <progress value={progress} max="1" />
          <button type="button" onClick={onCancel}>
            取消下载
          </button>
        </div>
      ) : (
        <div className="settings-note">
          <p>
            {cache[model] === '缓存不可用'
              ? '当前浏览器不能保存模型，请使用逐字稿导入。'
              : '缓存按当前浏览器和网址保存，清理后需要重新下载。'}
          </p>
          <button
            type="button"
            className="primary"
            disabled={!cache[model] || cache[model] === '缓存不可用'}
            onClick={onPrepare}
          >
            {cached ? '检查并补齐缓存' : '预下载模型'}
          </button>
        </div>
      )}
    </Dialog>
  )
}
