import type { Briefing } from './handoff'
import type { TranscriptLine } from './transcription'
import type { Project } from './project'

export type CodexEditContext = {
  projectId?: string
  sourceId?: string
  contextId?: string
  sourceMedia: string
  briefing: Briefing
  transcript: TranscriptLine[]
  hasActualTranscript: boolean
  targetScript?: string
}

export type AgentCleanupCandidate = { type: string; start: number; end: number; reason: string; text?: string }
export type AgentHighlight = {
  id: string
  start: number
  end: number
  title: string
  reason: string
  transcript: string
}
export type AgentReviewPlan = {
  kind: 'rfg-cut-review-plan/v1'
  sourceMedia: string
  reviewRequired: true
  highlights: AgentHighlight[]
  cleanupCandidates: AgentCleanupCandidate[]
  nextStep: string
}

export type AgentNarrativeBeat = {
  id: string
  start: number
  end: number
  role: string
  sourceText: string
  editReason: string
}

export type AgentNarrativePlan = {
  kind: 'rfg-cut-narrative-plan/v1'
  sourceMedia: string
  title: string
  summary: string
  targetScript: string
  reviewRequired: true
  beats: AgentNarrativeBeat[]
  warnings: string[]
  nextStep: string
}

export type AgentBridgeSession = {
  revision: number
  updatedAt: string | null
  context: CodexEditContext | null
  reviewPlan: AgentReviewPlan | null
  narrativePlan: AgentNarrativePlan | null
}

// Server-generated line IDs and object key order are irrelevant to editorial identity.
export function matchesContext(project: Project, context?: CodexEditContext | null) {
  if (
    !context?.hasActualTranscript ||
    !project.source ||
    context.projectId !== project.id ||
    context.sourceId !== project.source.id ||
    project.targetScript !== (context.targetScript ?? '') ||
    !project.transcript.length ||
    context.transcript.length !== project.transcript.length
  )
    return false
  const fields = ['goal', 'audience', 'keyMessage', 'callToAction'] as const
  if (fields.some((key) => project.briefing[key] !== context.briefing?.[key])) return false
  return project.transcript.every(({ start, end, text }, i) => {
    const line = context.transcript[i]
    return line.start === start && line.end === end && line.text === text.trim()
  })
}
