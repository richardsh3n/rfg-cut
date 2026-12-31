import { useEffect, useRef, useState } from 'react'
import { createProject, parseProject, type Project } from './project'

const storageKey = 'rfg-cut-workspace/v1'
type Workspace = { projects: Project[]; activeId: string; recovery?: string }
function initialWorkspace(): Workspace {
  let recovery: string | undefined
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved !== null) {
      recovery = saved
      const raw = JSON.parse(saved)
      if (Array.isArray(raw?.projects) && raw.projects.length) {
        const projects: Project[] = []
        for (const draft of raw.projects) {
          try {
            projects.push(parseProject(draft))
          } catch {
            /* Keep the original in the recovery copy. */
          }
        }
        if (projects.length) {
          return {
            projects,
            activeId: projects.some((p) => p.id === raw.activeId) ? raw.activeId : projects[0].id,
            recovery: projects.length === raw.projects.length ? undefined : saved,
          }
        }
      }
    }
  } catch {
    /* A malformed draft must not prevent opening the app. */
  }
  const project = createProject()
  return { projects: [project], activeId: project.id, recovery }
}

export function useProject() {
  const [workspace, setWorkspace] = useState(initialWorkspace)
  const original = useRef(workspace.recovery)
  const recoveryKey = useRef(storageKey + '/recovery-' + workspace.activeId)
  const [saveState, setSaveState] = useState('正在恢复本机草稿')
  const history = useRef<{ past: Project[]; future: Project[] }>({ past: [], future: [] })
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false })
  const touchHistory = () =>
    setHistoryAvailability({ canUndo: history.current.past.length > 0, canRedo: history.current.future.length > 0 })
  const project = workspace.projects.find((p) => p.id === workspace.activeId) ?? workspace.projects[0]
  const projectRef = useRef(project)
  useEffect(() => {
    projectRef.current = project
  }, [project])

  useEffect(() => {
    const save = () => {
      try {
        if (original.current !== undefined) {
          if (localStorage.getItem(recoveryKey.current) !== null) recoveryKey.current += '-' + crypto.randomUUID()
          localStorage.setItem(recoveryKey.current, original.current)
          original.current = undefined
        }
        const { activeId, projects } = workspace
        localStorage.setItem(storageKey, JSON.stringify({ activeId, projects }))
        setSaveState(workspace.recovery !== undefined ? '已恢复可用项目，异常草稿已另存到本机' : '已保存到本机')
      } catch {
        setSaveState('浏览器存储已满，请下载项目备份')
      }
    }
    const timer = window.setTimeout(save, 300)
    window.addEventListener('pagehide', save)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', save)
    }
  }, [workspace])

  const replace = (next: Project) => {
    const updated = { ...next, updatedAt: new Date().toISOString() }
    projectRef.current = updated
    setWorkspace((current) => ({
      ...current,
      projects: current.projects.map((p) => (p.id === updated.id ? updated : p)),
    }))
    setSaveState('保存中…')
  }
  const update = (updater: (project: Project) => Project) => {
    const current = projectRef.current
    history.current = { past: [...history.current.past.slice(-49), current], future: [] }
    replace(updater(current))
    touchHistory()
  }
  const undo = () => {
    const next = history.current.past.pop()
    if (next) {
      history.current.future.push(projectRef.current)
      replace(next)
      touchHistory()
    }
  }
  const redo = () => {
    const next = history.current.future.pop()
    if (next) {
      history.current.past.push(projectRef.current)
      replace(next)
      touchHistory()
    }
  }
  const switchProject = (id: string) => {
    history.current = { past: [], future: [] }
    setWorkspace((current) => ({ ...current, activeId: id }))
    touchHistory()
  }
  const addProject = (value?: Project) => {
    const next = value ? { ...value, id: crypto.randomUUID() } : createProject()
    history.current = { past: [], future: [] }
    setWorkspace((current) => ({ projects: [...current.projects, next], activeId: next.id }))
    touchHistory()
  }
  return {
    project,
    projects: workspace.projects,
    update,
    undo,
    redo,
    ...historyAvailability,
    switchProject,
    addProject,
    saveState,
  }
}
