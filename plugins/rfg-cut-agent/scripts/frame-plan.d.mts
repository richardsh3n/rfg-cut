export const FPS: number
export type FrameOptions = { mode: 'align' | 'frames' | 'cap'; value?: number }
export type FrameRequest = FrameOptions & { approved: true; target: number }
export type FrameInfo = { sourceFrames: number }
export type FramePlan = {
  target: number
  seconds: number
  base: number
  changes: number
  cuts: Array<{ start: number; end: number; first: number; after: number; priorFirst: number; priorAfter: number }>
}
export function planFrameExport(
  segments: { start: number; end: number }[],
  options: FrameOptions,
  sourceFrames: number
): FramePlan
