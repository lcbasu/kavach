import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Content-Security-Policy for the built page. Amplify serves the static HTML itself and
// cannot add response headers to it, so the policy ships as a <meta> tag (which cannot
// carry frame-ancestors). Every origin below is one the app really uses; nothing else loads.
function csp(env: Record<string, string>): Plugin {
  const region = env.TRANSCRIBE_REGION || env.AWS_REGION || 'ap-south-1' // same fallback as server/transcribe.ts
  const film = env.VITE_FILM_BASE ? new URL(env.VITE_FILM_BASE).origin : ''
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "worker-src 'self' blob:", // the service worker, and hls.js's worker
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    `img-src 'self' data: blob: ${film}`.trim(), // screenshot previews in Check, the film's poster
    `media-src 'self' data: blob: ${film}`.trim(), // warning voice, the silent unlock sound, MSE video
    `connect-src 'self' wss://transcribestreaming.${region}.amazonaws.com:8443 ${film}`.trim(),
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join('; ')
  return {
    name: 'kavach-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }],
  }
}

// In development the API runs beside Vite (npm run dev) on 8787; deployed, Amplify routes /api to the server.
// `aws amplifygen3 local run` passes PORT for the web dev server.
export default defineConfig(({ mode }) => {
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') } as Record<string, string>
  return {
    plugins: [react(), csp(env)],
    server: {
      port: Number(process.env.PORT) || 5173,
      strictPort: !!process.env.PORT,
      proxy: { '/api': 'http://localhost:8787' },
    },
  }
})
