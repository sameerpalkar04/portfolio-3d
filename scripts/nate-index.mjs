// Builds Nate's knowledge index (api/_nate-index.json): the passages from api/_nate-passages.js (made from
// src/content/*.json, the content the admin app edits), plus an embedding for each when GEMINI_API_KEY is set
// (in .env.local or the shell), for search by meaning. api/nate.js builds the same passages itself at
// start-up and reuses these embeddings for any passage whose text hasn't changed, embedding the rest on
// its first question, so this only needs running now and then:  npm run nate:index
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { buildPassages } from '../api/_nate-passages.js'

const root = new URL('..', import.meta.url)
const read = (n) => JSON.parse(readFileSync(new URL(`src/content/${n}.json`, root), 'utf8'))
const chunks = buildPassages(Object.fromEntries(['profile', 'book', 'projects', 'awards', 'skills', 'contacts', 'certifications', 'songs', 'photos'].map((n) => [n, read(n)])))

// ── embeddings (optional) ──
const envFile = new URL('.env.local', root)
const env = existsSync(envFile) ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^['"]|['"]$/g, '')])) : {}
const KEY = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY
const EMBED = process.env.NATE_EMBED_MODEL || env.NATE_EMBED_MODEL || 'gemini-embedding-001'
let embedded = false
if (KEY) try {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${EMBED}:batchEmbedContents`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({ requests: chunks.map((c) => ({ model: `models/${EMBED}`, content: { parts: [{ text: `${c.title}\n${c.text}${c.k ? `\n(${c.k})` : ''}` }] }, taskType: 'RETRIEVAL_DOCUMENT', title: c.title, outputDimensionality: 768 })) }),
  })
  const d = await r.json()
  if (r.ok && d.embeddings?.length === chunks.length) { d.embeddings.forEach((e, i) => { chunks[i].v = e.values.map((x) => +x.toFixed(5)) }); embedded = true }
  else console.warn('embeddings skipped:', r.status, d?.error?.message)
} catch (e) { console.warn('embeddings skipped (no network?):', e.message, '— Nate will embed the passages himself on his first question') }
writeFileSync(new URL('api/_nate-index.json', root), JSON.stringify({ model: embedded ? EMBED : null, dims: embedded ? 768 : 0, chunks }))
console.log(`api/_nate-index.json: ${chunks.length} passages${embedded ? `, embedded with ${EMBED}` : ' (no embeddings in the file — Nate adds them on his first question when GEMINI_API_KEY is set)'}`)
