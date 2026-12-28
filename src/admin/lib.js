// Helpers for the admin: talking to /api/admin, keeping the draft, storing pending uploads, shrinking images.

export async function api(action, body, method = body ? 'POST' : 'GET', extra = '') {
  const r = await fetch(`/api/admin?a=${action}${extra}`, { method, headers: body ? { 'content-type': 'application/json', 'x-admin': '1' } : { 'x-admin': '1' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(d.error || `Request failed (${r.status})`), { status: r.status })
  return d
}

// ── the draft (text in localStorage, files in IndexedDB) ──
const KEY = 'portfolio-admin-draft-v1'
export const loadDraft = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null } }
export const saveDraft = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* full or private */ } }
export const clearDraft = () => { try { localStorage.removeItem(KEY) } catch { /* ignore */ } }

let dbp = null
const db = () => (dbp ||= new Promise((ok, no) => { const r = indexedDB.open('portfolio-admin', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }))
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('files', mode); const req = fn(t.objectStore('files')); t.oncomplete = () => ok(req?.result); t.onerror = () => no(t.error) }) }
export const putFile = (path, blob) => tx('readwrite', (s) => s.put(blob, path))
export const getFile = (path) => tx('readonly', (s) => s.get(path))
export const dropFiles = () => tx('readwrite', (s) => s.clear())
const urls = new Map()
export async function fileUrl(path) {
  if (urls.has(path)) return urls.get(path)
  const b = await getFile(path); if (!b) return null
  const u = URL.createObjectURL(b); urls.set(path, u); return u
}
export const toBase64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(blob) })

// Shrink a photo to at most `max` px on its long side (JPEG, or PNG for logos with transparency);
// also reports its proportions. iPhone HEIC photos are converted by Safari when picked.
export async function shrinkImage(file, max = 1800, png = false) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  if (!bmp) throw new Error('Couldn’t read that image')
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d'); if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h) }
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h)
  const blob = await new Promise((ok) => c.toBlob(ok, png ? 'image/png' : 'image/jpeg', .86))
  return { blob, aspect: Math.round((w / h) * 10000) / 10000, ext: png ? 'png' : 'jpg' }
}

export const slug = (s = '') => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'file'
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
