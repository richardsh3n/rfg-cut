import { Dialog } from './Dialog'
type Props = {
  mode: 'new' | 'rename'
  value: string
  onChange: (value: string) => void
  onClose: () => void
  onSubmit: () => void
}
export function ProjectDialog({ mode, value, onChange, onClose, onSubmit }: Props) {
  return (
    <Dialog
      className="project-dialog"
      title={mode === 'new' ? '新建项目' : '重命名项目'}
      onClose={onClose}
      description={mode === 'new' ? '素材保存在本机，剪辑草稿保存在当前浏览器。' : '不会移动或重新导入素材。'}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <label className="field">
          项目名称
          <input
            type="text"
            value={value}
            maxLength={100}
            onChange={(event) => onChange(event.target.value)}
            placeholder="例如：车主采访 01"
          />
        </label>
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="primary" disabled={!value.trim()}>
            {mode === 'new' ? '创建项目' : '保存名称'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
