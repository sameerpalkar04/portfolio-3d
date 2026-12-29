import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import resume from './api/resume.js'
import preview from './api/preview.js'
import nate from './api/nate.js'
import admin from './api/admin.js'

// In development, serve the /api routes the same way the Vercel functions do in production.
const devApi = () => ({
  name: 'dev-api',
  configureServer(server) {
    server.middlewares.use('/api/resume', (req, res) => resume(req, res))
    server.middlewares.use('/api/preview', (req, res) => preview(req, res))
    server.middlewares.use('/api/nate', (req, res) => nate(req, res))
    server.middlewares.use('/api/admin', (req, res) => admin(req, res))
    // /admin → the admin app's page (in production Vercel serves admin/index.html)
    server.middlewares.use((req, res, next) => { if (req.url === '/admin') { res.statusCode = 302; res.setHeader('Location', '/admin/'); res.end() } else next() })
  },
})

export default defineConfig(({ mode }) => {
  // the /api functions read their secrets (GEMINI_API_KEY for Nate) from .env.local in development
  const env = loadEnv(mode, process.cwd(), '')
  for (const k of ['GEMINI_API_KEY', 'NATE_MODEL', 'NATE_EMBED_MODEL', 'ADMIN_PASSWORD', 'ADMIN_MODEL', 'GOOGLE_SERVICE_ACCOUNT', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'RESUME_FOLDER_ID']) if (env[k] && !process.env[k]) process.env[k] = env[k]
  // the admin app edits the files on disk while developing (on Vercel it commits to GitHub)
  if (mode === 'development') process.env.ADMIN_LOCAL_ROOT = process.cwd()
  return {
    plugins: [react(), devApi()],
    // two pages: the site, and the admin app at /admin/
    build: { rollupOptions: { input: { main: 'index.html', admin: 'admin/index.html', preview: 'admin/preview.html' } } },
  }
})
