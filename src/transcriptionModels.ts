export const transcriptionModels = [
  { id: 'Xenova/whisper-tiny', name: '极速', detail: '首次使用需获取模型；占用最小，适合试剪和配置一般的电脑。' },
  { id: 'Xenova/whisper-base', name: '均衡', detail: '首次使用需获取模型；中文准确率与等待时间更平衡。' },
  { id: 'Xenova/whisper-small', name: '精细', detail: '首次获取和运行占用更大，适合对准确率要求更高的素材。' },
] as const

export type TranscriptionModelId = (typeof transcriptionModels)[number]['id']
export const defaultTranscriptionModel: TranscriptionModelId = 'Xenova/whisper-base'

export function isTranscriptionModel(value: string): value is TranscriptionModelId {
  return transcriptionModels.some((model) => model.id === value)
}

export type ModelCache = '未下载' | '缓存不完整' | '已缓存' | '缓存不可用'

// Match the keys written by Transformers.js for the browser WASM/q8 pipeline.
export function modelCacheState(model: TranscriptionModelId, urls: string[]): ModelCache {
  const prefix = 'https://huggingface.co/' + model + '/resolve/main/'
  const files = new Set(urls.filter((url) => url.startsWith(prefix)).map((url) => url.slice(prefix.length)))
  if (!files.size) return '未下载'
  const required = [
    'config.json',
    'tokenizer.json',
    'tokenizer_config.json',
    'preprocessor_config.json',
    'onnx/encoder_model_quantized.onnx',
    'onnx/decoder_model_merged_quantized.onnx',
  ]
  return required.every((file) => files.has(file)) ? '已缓存' : '缓存不完整'
}

export async function readModelCache(): Promise<Record<string, ModelCache>> {
  try {
    const urls = (await (await caches.open('transformers-cache')).keys()).map((request) => request.url)
    return Object.fromEntries(transcriptionModels.map(({ id }) => [id, modelCacheState(id, urls)]))
  } catch {
    return Object.fromEntries(transcriptionModels.map(({ id }) => [id, '缓存不可用']))
  }
}

export function normalizeProgress(value: number) {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value > 1 ? value / 100 : value))
}

export type TranscriptionWorkerRequest =
  | { type: 'prepare'; model: TranscriptionModelId }
  | { type: 'transcribe'; model: TranscriptionModelId; audio: Float32Array }

export type TranscriptionWorkerResponse =
  | { type: 'progress'; progress: number; status: string }
  | { type: 'complete'; transcript: Array<{ start: number; end: number; text: string }> }
  | { type: 'ready'; model: TranscriptionModelId }
  | { type: 'error'; message: string }
