import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultTranscriptionModel,
  isTranscriptionModel,
  normalizeProgress,
  transcriptionModels,
  modelCacheState,
  readModelCache,
} from '../src/transcriptionModels.ts'

test('cache status requires every selected q8 model file and ignores other models', async () => {
  const model = 'Xenova/whisper-tiny'
  const files = [
    'config.json',
    'tokenizer.json',
    'tokenizer_config.json',
    'preprocessor_config.json',
    'onnx/encoder_model_quantized.onnx',
    'onnx/decoder_model_merged_quantized.onnx',
  ]
  const urls = files.map((file) => 'https://huggingface.co/' + model + '/resolve/main/' + file)
  assert.equal(modelCacheState(model, []), '未下载')
  assert.equal(modelCacheState(model, urls), '已缓存')
  assert.equal(modelCacheState('Xenova/whisper-base', urls), '未下载')
  for (const url of urls)
    assert.equal(
      modelCacheState(
        model,
        urls.filter((u) => u !== url),
      ),
      '缓存不完整',
    )
  if (!('caches' in globalThis)) assert.equal((await readModelCache())[model], '缓存不可用')
})

test('default transcription model is one of the selectable models', () => {
  assert.ok(isTranscriptionModel(defaultTranscriptionModel))
  assert.equal(new Set(transcriptionModels.map((model) => model.id)).size, transcriptionModels.length)
})

test('model ids are checked strictly', () => {
  assert.equal(isTranscriptionModel('Xenova/whisper-tiny'), true)
  assert.equal(isTranscriptionModel('Xenova/whisper-large'), false)
  assert.equal(isTranscriptionModel(''), false)
})

test('progress is always normalized to the zero-to-one range', () => {
  assert.equal(normalizeProgress(0.42), 0.42)
  assert.equal(normalizeProgress(42), 0.42)
  assert.equal(normalizeProgress(-2), 0)
  assert.equal(normalizeProgress(250), 1)
  assert.equal(normalizeProgress(Number.NaN), 0)
  assert.equal(normalizeProgress(Number.POSITIVE_INFINITY), 0)
})
