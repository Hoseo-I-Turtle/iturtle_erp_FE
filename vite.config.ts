import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// @jemin6372 @gaeul2854
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.BACKEND_URL || 'http://localhost:8080'

  const pageOrBackend = {
    target,
    changeOrigin: true,
    bypass: (req: { method?: string; headers: Record<string, string | string[] | undefined> }) => {
      const accept = String(req.headers.accept ?? '')
      return req.method === 'GET' && accept.includes('text/html') ? '/index.html' : undefined
    },
  }
  const backend = { target, changeOrigin: true }

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': backend,
        '/public': backend,
        '/login': pageOrBackend,
        '/logout': pageOrBackend,
        '/oauth2': backend,
        '/.well-known': backend,
        '/connect': backend,
        '/userinfo': backend,
        '/mcp': backend,
        '/webhooks': backend,
      },
    },
  }
})
