import { env, pipeline, type ProgressInfo } from '@huggingface/transformers'
import {
  isTranscriptionModel,
  normalizeProgress,
  type TranscriptionModelId,
  type TranscriptionWorkerRequest,
  type TranscriptionWorkerResponse,
} from './transcriptionModels'

type WhisperChunk = { text: string; timestamp: [number, number] }
type Transcriber = (
  audio: Float32Array,
  options: Record<string, unknown>,
) => Promise<{ chunks?: WhisperChunk[]; text: string }>
let transcriber: Transcriber | null = null
let loadedModel: TranscriptionModelId | null = null

function post(message: TranscriptionWorkerResponse) {
  self.postMessage(message)
}

async function loadModel(model: TranscriptionModelId, allowDownload: boolean) {
  if (transcriber && loadedModel === model) return transcriber
  post({ type: 'progress', progress: 0, status: '正在检查 Whisper 模型缓存' })
  // Vite bundles the ONNX runtime. Do not fetch a second copy from a CDN.
  if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = undefined
  // Transformers checks CacheStorage before calling env.fetch. Optional files may be absent.
  if (!allowDownload) env.fetch = async () => new Response(null, { status: 404 })
  transcriber = (await pipeline('automatic-speech-recognition', model, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (event: ProgressInfo) => {
      if (event.status !== 'progress_total') return
      post({
        type: 'progress',
        progress: normalizeProgress(event.progress / 100),
        status: allowDownload ? '正在准备 Whisper 模型' : '正在读取本机缓存',
      })
    },
  })) as unknown as Transcriber
  loadedModel = model
  post({ type: 'progress', progress: 1, status: 'Whisper 模型已就绪' })
  return transcriber
}

self.onmessage = async ({ data }: MessageEvent<TranscriptionWorkerRequest>) => {
  try {
    if (!isTranscriptionModel(data.model)) throw new Error('不支持所选的 Whisper 模型。')
    const model = data.model
    const activeTranscriber = await loadModel(model, data.type === 'prepare')
    if (data.type === 'prepare') {
      post({ type: 'ready', model })
      return
    }
    if (!data.audio.length) throw new Error('缺少需要转写的音频。')
    post({ type: 'progress', progress: 1, status: '模型已加载，正在本机转写音频' })
    const result = await activeTranscriber(data.audio, {
      language: 'chinese',
      task: 'transcribe',
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
    })
    const transcript = (result.chunks ?? [])
      .map((chunk) => ({ start: chunk.timestamp[0], end: chunk.timestamp[1], text: chunk.text.trim() }))
      .filter(
        (chunk) => chunk.text && Number.isFinite(chunk.start) && Number.isFinite(chunk.end) && chunk.end > chunk.start,
      )
    post({ type: 'complete', transcript })
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : 'Whisper 转写失败。' })
  }
}
