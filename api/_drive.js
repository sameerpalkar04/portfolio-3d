// Google Drive access for the résumé (used by api/resume.js and api/admin.js; the leading _ keeps Vercel from
// turning this file into a function of its own).
//
// The résumé is the newest PDF in one Drive folder. Reading it needs nothing (the folder is shared publicly), but
// replacing it from the admin app needs the server to sign in to Google, with ONE of these (Vercel → Settings →
// Environment Variables, or .env.local in development):
//   GOOGLE_SERVICE_ACCOUNT   the JSON key of a Google Cloud service account (the whole file's text, or it in base64),
//                            with the résumé folder shared with the account's email as an Editor
//   GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET + GOOGLE_REFRESH_TOKEN   an OAuth client and a refresh token for your
//                            own Google account (Drive scope)
// RESUME_FOLDER_ID can point it at another folder.
import crypto from 'node:crypto'

export const FOLDER_ID = process.env.RESUME_FOLDER_ID || '1sgq8lfSGFAmdZKAaU9Vs4himyTGpabjX'
export const FILE_NAME = 'Sameer-Palkar-Resume.pdf'
const SCOPE = 'https://www.googleapis.com/auth/drive'
const API = 'https://www.googleapis.com/drive/v3'

function serviceAccount() {
  const raw = (process.env.GOOGLE_SERVICE_ACCOUNT || '').trim()
  if (!raw) return null
  try { return JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')) } catch { return null }
}
const oauth = () => (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REFRESH_TOKEN ? true : null)
export const canWrite = () => !!(serviceAccount()?.private_key || oauth())

// an access token, kept until a minute before it runs out
let cached = null
async function token() {
  if (cached && cached.until > Date.now()) return cached.token
  let body
  const sa = serviceAccount()
  if (sa?.private_key) {
    const now = Math.floor(Date.now() / 1000)
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
    const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: sa.client_email, scope: SCOPE, aud: sa.token_uri || 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`
    const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url')
    body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` })
  } else if (oauth()) {
    body = new URLSearchParams({ grant_type: 'refresh_token', client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, refresh_token: process.env.GOOGLE_REFRESH_TOKEN })
  } else throw Object.assign(new Error('Google Drive isn’t connected yet (no GOOGLE_SERVICE_ACCOUNT or GOOGLE_REFRESH_TOKEN setting).'), { status: 503 })
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.access_token) throw Object.assign(new Error(`Google sign-in failed: ${d.error_description || d.error || r.status}`), { status: 502 })
  cached = { token: d.access_token, until: Date.now() + ((d.expires_in || 3600) - 60) * 1000 }
  return cached.token
}

async function drive(path, init = {}) {
  const r = await fetch(path.startsWith('http') ? path : `${API}${path}`, { ...init, headers: { authorization: `Bearer ${await token()}`, ...(init.headers || {}) } })
  if (!r.ok) {
    const d = await r.json().catch(() => null)
    throw Object.assign(new Error(`Google Drive ${r.status}: ${d?.error?.message || 'request failed'}`), { status: r.status === 404 || r.status === 403 ? 502 : r.status })
  }
  return r
}

// the newest PDF in the folder: { id, name, modified (ISO time), size }
export async function latestByApi() {
  const q = encodeURIComponent(`'${FOLDER_ID}' in parents and mimeType = 'application/pdf' and trashed = false`)
  const d = await (await drive(`/files?q=${q}&orderBy=modifiedTime desc&pageSize=1&fields=files(id,name,modifiedTime,size)&supportsAllDrives=true&includeItemsFromAllDrives=true`)).json()
  const f = d.files?.[0]
  if (!f) throw Object.assign(new Error('no PDF in the résumé folder'), { status: 502 })
  return { id: f.id, name: f.name, modified: f.modifiedTime, size: Number(f.size) || 0 }
}

export const downloadByApi = async (id) => Buffer.from(await (await drive(`/files/${id}?alt=media&supportsAllDrives=true`)).arrayBuffer())

// replace the current résumé's content with this PDF (same file, same link), named as the site expects
export async function replaceResume(pdf) {
  const cur = await latestByApi()
  await drive(`https://www.googleapis.com/upload/drive/v3/files/${cur.id}?uploadType=media&supportsAllDrives=true`, { method: 'PATCH', headers: { 'content-type': 'application/pdf' }, body: pdf })
  if (cur.name !== FILE_NAME) await drive(`/files/${cur.id}?supportsAllDrives=true`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: FILE_NAME }) })
  return latestByApi()
}
