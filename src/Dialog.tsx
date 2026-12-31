import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  description: string
  children: ReactNode
  onClose: () => void
  locked?: boolean
  className?: string
}
export function Dialog({ title, description, children, onClose, locked, className }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    const trigger = document.activeElement
    element.showModal()
    const input = element.querySelector('input[type=text]')
    if (input instanceof HTMLInputElement) input.select()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      className={'modal-card ' + (className ?? '')}
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!locked) onClose()
      }}
      onClick={(event) => {
        if (event.target === dialog.current && !locked) onClose()
      }}
    >
      <div className="modal-content">
        <div className="modal-heading">
          <div>
            <h2 id="modal-title">{title}</h2>
            <p>{description}</p>
          </div>
          <button type="button" className="icon-button" disabled={locked} onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
