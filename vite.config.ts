import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const port = Number(process.env.RFG_CUT_WEB_PORT ?? 5173)
const proxy = { '/api': 'http://127.0.0.1:' + Number(process.env.RFG_CUT_PORT ?? 8791) }
export default defineConfig({
  plugins: [react()],
  // Avoid a dev-server reload when the worker is opened for the first time.
  optimizeDeps: { include: ['@huggingface/transformers'] },
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    proxy,
  },
  preview: { host: '127.0.0.1', port, strictPort: true, proxy },
})
