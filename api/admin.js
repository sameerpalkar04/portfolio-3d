// The admin app's server: one function for everything, so the site stays well under Vercel's function limit.
//   POST /api/admin?a=login    { password }        → sets the session cookie: 10 minutes, then it's over (the admin page
//                                                     counts down and signs out, and also signs out each time it's opened)
//   POST /api/admin?a=logout
//   GET  /api/admin?a=me                           → { ok, left } when signed in (left: seconds until the session ends)
//   GET  /api/admin?a=content                      → { head, files: { 'profile.json': {...}, … }, photos: [...] }
//   POST /api/admin?a=blob     { path, data }      → uploads one file (base64), returns { sha } to publish later
//   POST /api/admin?a=publish  { base, files, uploads, deletes, message } → one commit on the site's branch
//   GET  /api/admin?a=status&sha=…                 → { state: 'pending' | 'success' | 'failure', url }
//   POST /api/admin?a=song     { url }             → a Spotify track's id, title, artist and cover art
//   GET  /api/admin?a=resume                       → { connected, current: { name, modified, size } } (the résumé in Google Drive)
//   POST /api/admin?a=resume   { data }            → replaces the résumé in Google Drive with this PDF (base64); live at once
//
// Settings (Vercel → Settings → Environment Variables, or .env.local in development):
//   ADMIN_PASSWORD   the admin password
//   GITHUB_TOKEN     a fine-grained GitHub token with "Contents: read and write" on this repository only
//   GITHUB_REPO      owner/name (default sameerpalkar04/portfolio-3d)   GITHUB_BRANCH (default main)
//   GOOGLE_SERVICE_ACCOUNT (or GOOGLE_CLIENT_ID/SECRET/REFRESH_TOKEN)   to upload the résumé to Drive: see _drive.js
// In development (npm run dev) everything reads and writes the files on disk instead of GitHub.
import crypto from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { canWrite, latestByApi, replaceResume } from './_drive.js'

const REPO = process.env.GITHUB_REPO || 'sameerpalkar04/portfolio-3d'
const BRANCH = process.env.GITHUB_BRANCH || 'main'
// dev: the project folder (set by vite.config.js once it knows it's serving in development)
const local = () => process.env.ADMIN_LOCAL_ROOT || ''
const CONTENT_DIR = 'src/content'
const SECTIONS = ['profile', 'book', 'projects', 'skills', 'certifications', 'awards', 'contacts', 'photos', 'songs']
// where uploads may go (nothing outside these folders can be written)
const UPLOAD_DIRS = ['src/photos/', 'public/certs/', 'public/achievements/', 'public/about/', 'public/projects/']
const SESSION = 600 // seconds an admin session lasts
const SAFE_NAME = /^[a-z0-9][a-z0-9._-]{0,80}\.(jpe?g|png|webp|pdf|mp4)$/i

// ── sessions ──
const keyFor = () => crypto.createHash('sha256').update(`admin:${process.env.ADMIN_PASSWORD || ''}:${process.env.ADMIN_SECRET || process.env.GITHUB_TOKEN || local()}`).digest()
const sign = (v) => crypto.createHmac('sha256', keyFor()).update(v).digest('base64url')
const cookieOf = (req) => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))] }))
function signedIn(req) {
  const t = cookieOf(req).adm || '', [exp, mac] = t.split('.')
  if (!exp || !mac || !process.env.ADMIN_PASSWORD) return false
  const want = sign(exp)
  return mac.length === want.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want)) && Number(exp) > Date.now() / 1000
}
const sessionCookie = (req, value, maxAge) => `adm=${value}; Path=/api/admin; HttpOnly; SameSite=Strict${maxAge == null ? '' : `; Max-Age=${maxAge}`}${req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL ? '; Secure' : ''}`
const fails = new Map() // ip → [count, since] (per instance: slows guessing down)

// ── GitHub ──
async function gh(p, init = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}${p}`, { ...init, headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(init.body ? { 'content-type': 'application/json' } : {}) } })
  const d = r.status === 204 ? null : await r.json().catch(() => null)
  if (!r.ok) throw Object.assign(new Error(`GitHub ${r.status}: ${d?.message || 'request failed'}`), { status: r.status === 404 || r.status === 401 || r.status === 403 ? 502 : r.status })
  return d
}
const headSha = async () => (await gh(`/git/ref/heads/${BRANCH}`)).object.sha

async function readContent() {
  if (local()) {
    const files = {}
    for (const s of SECTIONS) files[`${s}.json`] = JSON.parse(await fs.readFile(path.join(local(), CONTENT_DIR, `${s}.json`), 'utf8'))
    return { head: 'local', files }
  }
  const head = await headSha()
  const entries = await Promise.all(SECTIONS.map(async (s) => {
    const d = await gh(`/contents/${CONTENT_DIR}/${s}.json?ref=${head}`)
    return [`${s}.json`, JSON.parse(Buffer.from(d.content, 'base64').toString('utf8'))]
  }))
  return { head, files: Object.fromEntries(entries) }
}

function checkUploadPath(p) {
  if (typeof p !== 'string' || p.includes('..') || !UPLOAD_DIRS.some((d) => p.startsWith(d)) || !SAFE_NAME.test(p.split('/').pop())) throw Object.assign(new Error(`can't write to ${p}`), { status: 400 })
}
async function putBlob(p, data) {
  checkUploadPath(p)
  const buf = Buffer.from(data, 'base64')
  if (!buf.length || buf.length > 3.2e6) throw Object.assign(new Error('file is empty or larger than 3 MB'), { status: 413 })
  if (local()) { const sha = crypto.createHash('sha1').update(buf).digest('hex'); const dir = path.join(os.tmpdir(), 'portfolio-admin-blobs'); await fs.mkdir(dir, { recursive: true }); await fs.writeFile(path.join(dir, sha), buf); return { sha } }
  return { sha: (await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: data, encoding: 'base64' }) })).sha }
}

// files: { 'book.json': {...} } (the sections that changed); uploads: [{ path, sha }]; deletes: [path]
async function publish({ base, files = {}, uploads = [], deletes = [], message }) {
  const names = Object.keys(files)
  for (const n of names) if (!SECTIONS.includes(n.replace(/\.json$/, ''))) throw Object.assign(new Error(`unknown section ${n}`), { status: 400 })
  uploads.forEach((u) => checkUploadPath(u.path)); deletes.forEach(checkUploadPath)
  if (!names.length && !uploads.length && !deletes.length) throw Object.assign(new Error('nothing to publish'), { status: 400 })
  const text = (v) => JSON.stringify(v, null, 2) + '\n'
  if (local()) {
    for (const n of names) await fs.writeFile(path.join(local(), CONTENT_DIR, n), text(files[n]))
    for (const u of uploads) { const to = path.join(local(), u.path); await fs.mkdir(path.dirname(to), { recursive: true }); await fs.copyFile(path.join(os.tmpdir(), 'portfolio-admin-blobs', u.sha), to) }
    for (const d of deletes) await fs.rm(path.join(local(), d), { force: true })
    return { sha: 'local', local: true }
  }
  const head = await headSha()
  // someone else changed the same files since this draft was loaded: don't overwrite their edit
  if (base && base !== head) {
    const cmp = await gh(`/compare/${base}...${head}`)
    const mine = new Set([...names.map((n) => `${CONTENT_DIR}/${n}`), ...uploads.map((u) => u.path), ...deletes])
    const clash = (cmp.files || []).map((f) => f.filename).filter((f) => mine.has(f))
    if (clash.length) throw Object.assign(new Error(`These changed on GitHub since you opened the admin: ${clash.join(', ')}. Reload to get the latest, then redo your edit.`), { status: 409 })
  }
  const baseTree = (await gh(`/git/commits/${head}`)).tree.sha
  const tree = [
    ...names.map((n) => ({ path: `${CONTENT_DIR}/${n}`, mode: '100644', type: 'blob', content: text(files[n]) })),
    ...uploads.map((u) => ({ path: u.path, mode: '100644', type: 'blob', sha: u.sha })),
    ...deletes.map((d) => ({ path: d, mode: '100644', type: 'blob', sha: null })),
  ]
  const t = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: baseTree, tree }) })
  const c = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: (message || 'Update portfolio content').slice(0, 200) + '\n\nPublished from the admin app.', tree: t.sha, parents: [head] }) })
  await gh(`/git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) })
  return { sha: c.sha }
}

// Vercel reports each build back to GitHub as a deployment
async function deployStatus(sha) {
  if (local() || sha === 'local') return { state: 'success', local: true }
  const deps = await gh(`/deployments?sha=${sha}&per_page=5`)
  const prod = deps.find((d) => /production/i.test(d.environment)) || deps[0]
  if (prod) {
    const st = (await gh(`/deployments/${prod.id}/statuses?per_page=1`))[0]
    const s = st?.state
    return { state: s === 'success' ? 'success' : s === 'failure' || s === 'error' ? 'failure' : 'pending', url: st?.environment_url || st?.target_url || '' }
  }
  const c = await gh(`/commits/${sha}/status`)
  return { state: c.state === 'success' ? 'success' : c.state === 'failure' || c.state === 'error' ? 'failure' : 'pending', url: '' }
}

// a Spotify track from its link: id, title, artist(s) and cover
async function songFrom(url) {
  const id = String(url).match(/track[/:]([A-Za-z0-9]{22})/)?.[1] || (String(url).match(/^[A-Za-z0-9]{22}$/) || [])[0]
  if (!id) throw Object.assign(new Error('That doesn’t look like a Spotify song link'), { status: 400 })
  const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'
  const html = await fetch(`https://open.spotify.com/embed/track/${id}`, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' } }).then((r) => (r.ok ? r.text() : ''))
  const json = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1]
  let title = '', by = '', art = ''
  try {
    const e = JSON.parse(json).props.pageProps.state.data.entity
    title = e.name || e.title || ''; by = (e.artists || []).map((a) => a.name).join(', ')
    const imgs = e.visualIdentity?.image || e.coverArt?.sources || []
    art = (imgs.find((i) => (i.maxWidth || i.width) >= 250 && (i.maxWidth || i.width) <= 400) || imgs[0] || {}).url || ''
  } catch { /* fall back to oEmbed below */ }
  if (!title || !art) {
    const o = await fetch(`https://open.spotify.com/oembed?url=https://open.spotify.com/track/${id}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
    title = title || o.title || ''; art = art || o.thumbnail_url || ''
  }
  return { id, title, by, art }
}

const readBody = (req, limit = 4.4e6) => (req.body && typeof req.body === 'object' ? Promise.resolve(req.body) : new Promise((ok, no) => {
  let raw = '', size = 0
  req.on('data', (c) => { size += c.length; if (size > limit) { no(Object.assign(new Error('request too large'), { status: 413 })); req.destroy() } else raw += c })
  req.on('end', () => { try { ok(JSON.parse(raw || '{}')) } catch { ok({}) } })
}))
const send = (res, status, data, headers = {}) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); for (const [k, v] of Object.entries(headers)) res.setHeader(k, v); res.end(JSON.stringify(data)) }

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost'), a = url.searchParams.get('a') || ''
  try {
    if (a === 'login' && req.method === 'POST') {
      if (!process.env.ADMIN_PASSWORD) return send(res, 503, { error: 'ADMIN_PASSWORD isn’t set yet (Vercel → Settings → Environment Variables)' })
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0]
      const [n, since] = fails.get(ip) || [0, Date.now()]
      if (n >= 8 && Date.now() - since < 15 * 60e3) return send(res, 429, { error: 'Too many tries. Wait 15 minutes.' })
      const { password = '' } = await readBody(req, 1e4)
      const a1 = crypto.createHash('sha256').update(String(password)).digest(), a2 = crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest()
      if (!crypto.timingSafeEqual(a1, a2)) { fails.set(ip, [n + 1, n ? since : Date.now()]); await new Promise((r) => setTimeout(r, 700)); return send(res, 401, { error: 'Wrong password' }) }
      fails.delete(ip)
      const exp = String(Math.floor(Date.now() / 1000) + SESSION)
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, `${exp}.${sign(exp)}`, SESSION) })
    }
    if (a === 'logout') return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) })
    if (!signedIn(req)) return send(res, 401, { error: 'Not signed in' })
    // everything below changes or reads private state: only from this site's own pages
    if (req.method === 'POST' && req.headers['x-admin'] !== '1') return send(res, 403, { error: 'Bad request' })
    if (a === 'me') return send(res, 200, { ok: true, local: !!local(), repo: REPO, branch: BRANCH, left: Math.max(0, Number((cookieOf(req).adm || '').split('.')[0]) - Math.floor(Date.now() / 1000)) })
    if (!local() && !process.env.GITHUB_TOKEN && ['content', 'blob', 'publish', 'status'].includes(a)) return send(res, 503, { error: 'GITHUB_TOKEN isn’t set yet (Vercel → Settings → Environment Variables)' })
    if (a === 'content') return send(res, 200, await readContent())
    if (a === 'blob' && req.method === 'POST') { const { path: p, data } = await readBody(req); return send(res, 200, await putBlob(p, data)) }
    if (a === 'publish' && req.method === 'POST') return send(res, 200, await publish(await readBody(req)))
    if (a === 'status') return send(res, 200, await deployStatus(url.searchParams.get('sha') || ''))
    if (a === 'resume' && req.method === 'GET') return send(res, 200, { connected: canWrite(), current: canWrite() ? await latestByApi().catch(() => null) : null })
    if (a === 'resume' && req.method === 'POST') {
      const { data = '' } = await readBody(req)
      const pdf = Buffer.from(String(data), 'base64')
      if (pdf.subarray(0, 5).toString() !== '%PDF-') return send(res, 400, { error: 'That file isn’t a PDF.' })
      if (pdf.length > 3.2e6) return send(res, 413, { error: 'That PDF is over 3 MB. Export a smaller one and try again.' })
      return send(res, 200, { current: await replaceResume(pdf) })
    }
    if (a === 'song' && req.method === 'POST') return send(res, 200, await songFrom((await readBody(req, 1e4)).url))
    return send(res, 404, { error: 'Unknown action' })
  } catch (err) {
    return send(res, err.status || 500, { error: err.message || 'Something went wrong' })
  }
}
