type IconName = 'media' | 'transcript' | 'script' | 'ai' | 'settings' | 'export' | 'undo' | 'redo' | 'plus' | 'play' | 'edit'

const paths: Record<IconName, React.ReactNode> = {
  media: <><path d="M4 6.5h5l1.5 2H20v9H4z"/><path d="M4 9h16"/></>,
  transcript: <><path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6M9 16h4"/></>,
  script: <><path d="M5 5h14v14H5z"/><path d="M8 9h8M8 13h5"/><path d="m14 16 3-3"/></>,
  ai: <><path d="m12 3 1.35 4.15L17.5 8.5l-4.15 1.35L12 14l-1.35-4.15L6.5 8.5l4.15-1.35z"/><path d="m18 14 .7 2.3L21 17l-2.3.7L18 20l-.7-2.3L15 17l2.3-.7z"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></>,
  export: <><path d="M12 4v11M8 8l4-4 4 4"/><path d="M5 14v6h14v-6"/></>,
  undo: <><path d="m9 7-4 4 4 4"/><path d="M5 11h8a6 6 0 0 1 6 6"/></>,
  redo: <><path d="m15 7 4 4-4 4"/><path d="M19 11h-8a6 6 0 0 0-6 6"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  play: <path d="m9 6 9 6-9 6z"/>,
  edit: <><path d="m5 16-1 4 4-1L19 8l-3-3z"/><path d="m14 7 3 3"/></>,
}

export function EditorIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
