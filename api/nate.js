// Nate: a RAG agent on Gemini (free tier). Nothing is hard-coded: every message goes to the model, which
// searches Sameer's content (api/_nate-index.json, built by scripts/nate-index.mjs) with a tool, answers
// only from what it finds, and cites it. It can also move the visitor around the room or start the tour.
//
// POST /api/nate  { messages: [{ role: 'user' | 'assistant', content }], screen: 'what the visitor sees' }
//   → { reply, citations: [{ id, title, place, url }], action, meta: { model, tokens, calls } }
//   action: null | { type: 'go', place } | { type: 'suggest', place } | { type: 'tour' }
//
// Needs GEMINI_API_KEY (free, aistudio.google.com) — Vercel → Settings → Environment Variables, and
// .env.local for development. NATE_MODEL picks the model (default: Google's current Flash-Lite).
import INDEX from './_nate-index.json' with { type: 'json' }
import { buildPassages } from './_nate-passages.js'
import profile from '../src/content/profile.json' with { type: 'json' }
import book from '../src/content/book.json' with { type: 'json' }
import projects from '../src/content/projects.json' with { type: 'json' }
import awards from '../src/content/awards.json' with { type: 'json' }
import skills from '../src/content/skills.json' with { type: 'json' }
import contacts from '../src/content/contacts.json' with { type: 'json' }
import certifications from '../src/content/certifications.json' with { type: 'json' }
import songs from '../src/content/songs.json' with { type: 'json' }
import photos from '../src/content/photos.json' with { type: 'json' }

// the passages always come from the published content; embeddings saved in the index file are reused for
// passages whose text hasn't changed, and the rest are embedded on the first question
const CHUNKS = buildPassages({ profile, book, projects, awards, skills, contacts, certifications, songs, photos })
const SAVED = new Map((INDEX.chunks || []).filter((c) => c.v).map((c) => [`${c.title}\n${c.text}`, c.v]))

const MODELS = [process.env.NATE_MODEL, 'gemini-flash-lite-latest', 'gemini-flash-latest'].filter(Boolean)
const API = 'https://generativelanguage.googleapis.com/v1beta/models'
const PLACES = ['about', 'projects', 'achievements', 'resume', 'contact', 'music', 'photos', 'pets']
const MAX_CALLS = 5

// ── retrieval: keyword (BM25) + meaning (embeddings, when the index has them) ──
const STOP = new Set('a an the and or of to in on for with is are was were be been his he him sameer what which who how does did do can could tell me about i you your it its this that has have had at by from as any some'.split(' '))
const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '')
const terms = (t) => t.toLowerCase().replace(/[^a-z0-9+#.\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)).map(stem)
const DOCS = CHUNKS.map((c) => terms(`${c.title} ${c.title} ${c.text} ${c.k || ''}`))
const AVG = DOCS.reduce((a, d) => a + d.length, 0) / DOCS.length
const DF = new Map(); for (const d of DOCS) for (const w of new Set(d)) DF.set(w, (DF.get(w) || 0) + 1)
function bm25(query) {
  const q = terms(query), N = DOCS.length
  return DOCS.map((d) => q.reduce((s, w) => {
    const f = d.filter((x) => x === w).length; if (!f) return s
    const idf = Math.log(1 + (N - DF.get(w) + .5) / (DF.get(w) + .5))
    return s + idf * (f * 2.2) / (f + 1.2 * (.25 + .75 * d.length / AVG))
  }, 0))
}
// search by meaning: if the index file has no embeddings yet, the passages are embedded on the first
// question (one batch call) and kept in memory for as long as this server instance lives
const EMBED = process.env.NATE_EMBED_MODEL || INDEX.model || 'gemini-embedding-001', DIMS = 768
let docVecs = INDEX.model && CHUNKS.every((c) => SAVED.has(`${c.title}\n${c.text}`)) ? CHUNKS.map((c) => SAVED.get(`${c.title}\n${c.text}`)) : null, docJob = null
function ensureDocVecs(key) {
  if (docVecs || docJob) return docJob
  docJob = fetch(`${API}/${EMBED}:batchEmbedContents`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ requests: CHUNKS.map((c) => ({ model: `models/${EMBED}`, content: { parts: [{ text: `${c.title}\n${c.text}${c.k ? `\n(${c.k})` : ''}` }] }, taskType: 'RETRIEVAL_DOCUMENT', title: c.title, outputDimensionality: DIMS })) }) })
    .then((r) => r.json()).then((d) => { if (d.embeddings?.length === CHUNKS.length) docVecs = d.embeddings.map((e) => e.values); else console.warn('nate: embeddings unavailable', d?.error?.message) })
    .catch((e) => console.warn('nate: embeddings unavailable', e.message)).finally(() => { docJob = null })
  return docJob
}
async function embed(text, key) {
  await ensureDocVecs(key); if (!docVecs) return null
  const r = await fetch(`${API}/${EMBED}:embedContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ content: { parts: [{ text }] }, taskType: 'RETRIEVAL_QUERY', outputDimensionality: DIMS }) })
  if (!r.ok) return null
  return (await r.json()).embedding?.values || null
}
const cos = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i] } return d / Math.sqrt(x * y) }
const norm = (s) => { const m = Math.max(...s); return m > 0 ? s.map((v) => v / m) : s }
// fast: keyword-only unless the passage embeddings are already in memory (they're fetched in the
// background, so a cold start doesn't wait on them)
async function search(query, key, k = 5, { fast = false } = {}) {
  if (fast && !docVecs) ensureDocVecs(key)
  const kw = norm(bm25(query)), qv = fast && !docVecs ? null : await embed(query, key).catch(() => null)
  const sem = qv && docVecs ? docVecs.map((v) => (v ? Math.max(0, cos(qv, v)) : 0)) : null
  const score = CHUNKS.map((_, i) => (sem ? .65 * sem[i] + .35 * kw[i] : kw[i]))
  return score.map((s, i) => [s, i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, k)
    .map(([, i]) => { const { id, title, text, place, url } = CHUNKS[i]; return { id, title, text, place, url } })
}

// ── the agent ──
const SYSTEM = (screen, pre, ui = '', device = 'laptop') => `You are Nate (named after Nathan Drake from the Uncharted games), the AI guide on Sameer Palkar's portfolio, a 3D model of his home office. Visitors (often recruiters) ask you about Sameer. Talk about him in the third person.

How you work:
- Passages already found for this question are listed at the end. If they answer it, reply straight away from them; only call search_portfolio when they don't cover the question (you may search more than once with different wording).
- Answer ONLY from those passages, what search_portfolio returns, and the screen description. Never invent employers, dates, numbers, skills, roles or opinions, and don't characterise him beyond what the passages say (no "he leans towards X" unless a passage says so). If the results don't say, say you don't know and suggest reaching him through the phone on the desk (Contact in the bar).
- Cite every fact with the source id in square brackets right after it, e.g. "He studied at VIT [edu-vit]." Only cite ids from the passages or search results.
- For contact details (email, LinkedIn, GitHub), never write out his email address, a phone number or any link, even if a passage has it: tell them his phone on the desk (Contact in the bar) has all of them, and point at it (suggest_place contact). Your replies are plain text only.
- If asked whether he fits a role, give an honest verdict first (fit / partial fit / not a fit) with the reasons, then the evidence.
- Voice: crisp, plain and friendly. Say the fact and stop. No filler, no flourish and no praise or spin about him ("his knack for shipping code", "a trophy moment from his coding adventures", "impressive", "passionate"): just what he did, where, and when. No jokes unless the visitor jokes first. Never claim to be Nathan Drake himself.
- Format: one short paragraph of plain sentences, usually 1 to 3 sentences. Never use bullet points, numbered lists, markdown, headings or bold; when listing a few things, put them in one sentence separated by commas. Never use em dashes or en dashes; use a comma, a colon or a full stop instead. Reply in the visitor's language. Understand typos and loose phrasing.
- Stay on Sameer and this website; steer anything else back politely.

Pointing (you never move the visitor or open anything yourself):
- go_to(place): when the visitor wants to see, open or go somewhere ("take me to his projects", "show me the dogs"). This only circles the place on their screen. Reply with where it is and what to do: "Rio and Bruno are on the window seat. Walk up to them, or pick Rio & Bruno under Life in the bar."
- suggest_place(place): after answering a question, circle the one place that shows more.
- Never say you have taken, brought, walked or moved them anywhere, or that you opened something. They do the walking and the clicking; you point and tell them how.
- The bar's real names (use exactly these): on a laptop the bar has Time of day (the button with a sun and moon), Instructions, Life (with Photos, Song picks, Rio & Bruno) and Projects, About, Achievements, Résumé, Contact. On a phone in buttons mode it has Work (Projects, About, Achievements, Résumé, Contact), Life (Photos, Song picks, Rio & Bruno), Settings and Help; in joystick mode a green menu button opens the same lists under Work, Life, Instructions and Settings. INTERACT opens what the visitor is standing at, and Back leaves a close-up. Things in the room: the iMac (projects), the books (about him), the awards wall (achievements), the files (resume), the phone on the desk (contact), the speaker (song picks), the camera (photos), the dogs on the window seat (Rio & Bruno).
- start_tour(): when they ask how to use the site, how it works, or for a tour.
Places: about (the books: about him, experience, education, extracurriculars), projects (the iMac: projects, skills, certifications), achievements (the awards wall: hackathon wins), resume (the files), contact (the phone: email, LinkedIn, GitHub), music (the speaker), photos (the camera), pets (his dogs Rio & Bruno).
For "what's on my screen" / "what am I looking at" / "explain this", answer from the screen description (no search needed) in 2 to 4 plain sentences, as one paragraph: what this place is, what's showing right now in specifics (on a project page: what it is, what it does, key tools or numbers; on a book page: the roles, places and dates; on a certificate: what it was for), then the one thing they can do next. No bullet points.

What the visitor sees right now: ${screen}

Showing how (the visitor is on a ${device}: say ${device === 'phone' ? 'tap' : 'click'}):
When they ask HOW to do something on this site (how to navigate the site, move around, use this section, open or leave something, find something, contact him through the site), call show_steps with 1 to 5 steps in order (one step when a single tap or click does it), then write one short line of reply. Give ONE path only: pick the most direct route through the controls on screen and never offer alternatives, so no step says "or" and no two steps are different ways to do the same thing (for contacting him: the Contact control, not also the phone in the room). Every step is one action on one control, and that control gets circled while the step shows. Each step points at one control from the list below by its id, and its text is one short instruction (at most 14 words) naming the control the way it reads on screen. Use "room" for something done in the 3D room itself (drag to look around${device === 'phone' ? ', tap a thing to walk to it' : ', click a thing to walk to it'})${device === 'phone' ? '' : ' and "keys" for the keyboard (arrow keys or WASD to walk, Enter to open, Backspace to close)'}. Point at real controls from the list wherever one fits (for navigating the site that means the shortcuts and buttons in the bar); use room or keys for at most one step. Only use ids from the list; if what they need isn't on screen yet, point at the control that gets them there. Controls marked "appears later" aren't on screen yet but show up after an earlier step (a place in the Work or Life list once that list is open, INTERACT once they arrive): use them for the steps after, in order, rather than a room step, so every step points at exactly what they'll tap next. Each step's text names the control it points at, as it reads on screen ("Tap Projects", not "Tap the computer"). Questions about Sameer himself (what he did, where he worked) are not how-to questions: answer those normally.
Controls on screen now:
${ui || '(none listed)'}

Passages already found for this question:
${pre}`

const TOOLS = [{ functionDeclarations: [
  { name: 'search_portfolio', description: 'Search Sameer\'s portfolio content (experience, education, projects, achievements, skills, contact, interests, the website). Returns passages with ids to cite.', parameters: { type: 'OBJECT', properties: { query: { type: 'STRING', description: 'What to look for, in plain words' } }, required: ['query'] } },
  { name: 'go_to', description: 'Point the visitor at a place in the room they want to see or open.', parameters: { type: 'OBJECT', properties: { place: { type: 'STRING', enum: PLACES } }, required: ['place'] } },
  { name: 'suggest_place', description: 'Point at the place in the room that shows more about your answer.', parameters: { type: 'OBJECT', properties: { place: { type: 'STRING', enum: PLACES } }, required: ['place'] } },
  { name: 'start_tour', description: 'Start the guided tour of the website\'s controls.' },
  { name: 'show_steps', description: 'Walk the visitor through a how-to on this site: each step highlights one control on screen and says what to do with it.', parameters: { type: 'OBJECT', properties: { steps: { type: 'ARRAY', description: '1 to 5 steps, in order: one path, one action on one control per step, no alternatives', items: { type: 'OBJECT', properties: { target: { type: 'STRING', description: 'id of a control from the list, or room, or keys' }, text: { type: 'STRING', description: 'one short instruction, at most 14 words' } }, required: ['target', 'text'] } } }, required: ['steps'] } },
] }]

async function callModel(key, body) {
  let last
  for (const model of MODELS) {
    const r = await fetch(`${API}/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (r.ok) return { d, model: d.modelVersion || model }
    // a model that doesn't take the "no thinking" setting: same model again without it
    if (r.status === 400 && body.generationConfig?.thinkingConfig) {
      const { thinkingConfig, ...gen } = body.generationConfig; body = { ...body, generationConfig: gen }
      const r2 = await fetch(`${API}/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) })
      const d2 = await r2.json().catch(() => ({}))
      if (r2.ok) return { d: d2, model: d2.modelVersion || model }
      last = { status: r2.status, msg: d2?.error?.message }; if (r2.status !== 404 && r2.status !== 400) break; continue
    }
    last = { status: r.status, msg: d?.error?.message }
    if (r.status !== 404 && r.status !== 400) break // only try the next model when this one doesn't exist
  }
  const e = new Error(last?.msg || 'model failed'); e.status = last?.status; throw e
}

// a light per-instance limit, so the free quota can't be drained from one address
const hits = new Map()
const limited = (ip) => { const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 60000); list.push(now); hits.set(ip, list); return list.length > 12 }
const readBody = (req) => (req.body && typeof req.body === 'object' ? Promise.resolve(req.body) : new Promise((ok) => {
  let raw = ''; req.on('data', (c) => { raw += c; if (raw.length > 50000) req.destroy() }); req.on('end', () => { try { ok(JSON.parse(raw || '{}')) } catch { ok({}) } })
}))
const send = (res, code, data) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)) }

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' })
  const key = process.env.GEMINI_API_KEY
  if (!key) return send(res, 503, { error: 'no-key' })
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0]
  if (limited(ip)) return send(res, 429, { error: 'slow-down' })
  const body = await readBody(req)
  const contents = (Array.isArray(body.messages) ? body.messages : []).slice(-10)
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content.slice(0, 1200) }] }))
  while (contents.length && contents[0].role !== 'user') contents.shift()
  if (!contents.length || contents[contents.length - 1].role !== 'user') return send(res, 400, { error: 'no question' })
  const screen = String(body.screen || 'the office').slice(0, 3200)
  // the controls on the visitor's screen right now (ids the client can highlight), for how-to steps
  const device = body.device === 'phone' ? 'phone' : 'laptop'
  const uiList = (Array.isArray(body.ui) ? body.ui : []).slice(0, 50)
    .map((u) => ({ id: String(u?.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 6), label: String(u?.label || '').replace(/\s+/g, ' ').slice(0, 70), kind: String(u?.kind || '').slice(0, 12), where: String(u?.where || '').slice(0, 20) }))
    .filter((u) => u.id && u.label)
  const targets = new Set([...uiList.map((u) => u.id), 'room', ...(device === 'laptop' ? ['keys'] : [])])
  const uiText = uiList.map((u) => `${u.id}: ${u.kind} "${u.label}" (${u.where})`).join('\n')
  let steps = null
  // a plain how-to about using the site ("how do I…", "how to…", "navigate", "get around", "where do I click"):
  // the first model call must answer with steps, so these always come back highlighted
  const lastQ = String(contents[contents.length - 1].parts[0].text || '')
  const howTo = /\b(how|hwo|hw|hiw) (do|can|should|would|to|i) ?(i|you|we|one)?\b|\bhow to\b|\bnavigat|\bget around|\bmove around|\bwhere (do|can|should) i\b|\bwhat (do|should) i (click|tap|press)\b|\bhow does (this|the) (site|website|section|page) work/i.test(lastQ)
    && !/\bhow (did|does|has|is|was) (he|sameer)\b/i.test(lastQ)

  const found = new Map() // passages the agent has seen, by id (for citations)
  let action = null, reply = '', tokens = 0, calls = 0, model = MODELS[0]
  try {
    // speed: retrieve for the question up front and hand the passages to the model with it, so most answers
    // take one model call instead of two (search, then answer). The last two user turns make follow-ups work.
    const asked = body.messages.filter((m) => m.role === 'user').slice(-2).map((m) => String(m.content)).join(' ')
    const pre = await search(asked, key, 6, { fast: true })
    pre.forEach((h) => found.set(h.id, h))
    const preText = pre.map((h) => `[${h.id}] ${h.title}: ${h.text}`).join('\n') || '(none)'
    while (calls < MAX_CALLS) {
      const force = howTo && calls === 0 ? { toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['show_steps'] } } } : {}
      const { d, model: used } = await callModel(key, { systemInstruction: { parts: [{ text: SYSTEM(screen, preText, uiText, device) }] }, contents, tools: TOOLS, ...force, generationConfig: { temperature: .2, maxOutputTokens: 900, thinkingConfig: { thinkingBudget: 0 } } })
      calls++; model = used; tokens += d.usageMetadata?.totalTokenCount || 0
      const parts = d.candidates?.[0]?.content?.parts || []
      const text = parts.filter((p) => p.text).map((p) => p.text).join('').trim()
      const fns = parts.filter((p) => p.functionCall).map((p) => p.functionCall)
      if (text) reply = text
      if (!fns.length) break
      contents.push({ role: 'model', parts })
      const responses = []
      for (const fn of fns) {
        const a = fn.args || {}
        if (fn.name === 'search_portfolio') {
          const hits = await search(String(a.query || ''), key)
          hits.forEach((h) => found.set(h.id, h))
          responses.push({ functionResponse: { name: fn.name, response: { results: hits.map(({ id, title, text }) => ({ id, title, text })) } } })
        } else {
          if (fn.name === 'go_to' && PLACES.includes(a.place)) action = { type: 'go', place: a.place }
          else if (fn.name === 'suggest_place' && PLACES.includes(a.place) && !action) action = { type: 'suggest', place: a.place }
          else if (fn.name === 'start_tour') action = { type: 'tour' }
          else if (fn.name === 'show_steps' && Array.isArray(a.steps)) {
            const clean = (t) => String(t || '').replace(/(\d)\s*\u2013\s*(\d)/g, '$1 to $2').replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, 140)
            const list = a.steps.map((x) => ({ target: String(x?.target || ''), text: clean(x?.text) })).filter((x) => targets.has(x.target) && x.text).slice(0, 5)
            // one path only: a room step that offers a second way ("the phone on the desk or…") goes when a real control already does it
            const real = list.some((x) => x.target !== 'room' && x.target !== 'keys')
            const one = list.filter((x) => !(real && x.target === 'room' && /\bor\b/i.test(x.text)))
            if (one.length) steps = one
          }
          responses.push({ functionResponse: { name: fn.name, response: { ok: true } } })
        }
      }
      contents.push({ role: 'user', parts: responses })
      // a room action with its line already written: done (no need for another call)
      if ((action || steps) && reply && fns.every((f) => f.name !== 'search_portfolio')) break
    }
  } catch (e) {
    console.error('nate:', e.status, e.message); if (process.env.NATE_DEBUG) return send(res, 502, { error: 'ai-failed', detail: e.message })
    return send(res, e.status === 429 ? 429 : 502, { error: e.status === 429 ? 'quota' : 'ai-failed' })
  }
  // citations: the [ids] the answer used, in order; markers come out of the text
  const cited = []
  reply = reply.replace(/\s*\[([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*)\]/gi, (m, ids) => {
    for (const id of ids.split(/\s*,\s*/)) if (found.has(id) && !cited.includes(id)) cited.push(id)
    return '' // source tags never show in the text (made-up ones are simply dropped)
  }).trim()
  // he only points: drop any sentence that claims he took them somewhere or opened something
  reply = reply.split(/(?<=[.!?])\s+/).filter((x) => !/\bI(?:'ve| have| just)? (?:taken|took|brought|walked|moved|opened|teleported)\b|\bI(?:'ll| will) (?:take|walk|bring|move) you\b|\btaking you\b|\bhere you are\b/i.test(x)).join(' ').trim() || reply
  // house style, whatever the model did: no dashes as punctuation, no bullet lists (lines become one paragraph)
  reply = reply.replace(/(\d)\s*\u2013\s*(\d)/g, '$1 to $2').replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/,\s*([.,!?;:])/g, '$1')
  if (/^\s*(?:[-*\u2022\u00b7]|\d+[.)])\s+/m.test(reply)) reply = reply.split(/\n+/).map((l) => l.replace(/^\s*(?:[-*\u2022\u00b7]|\d+[.)])\s+/, '').trim()).filter(Boolean).map((l) => /[.!?:]$/.test(l) ? l : l + '.').join(' ')
  const citations = cited.map((id) => { const { title, place, url } = found.get(id); return { id, title, place, url } })
  send(res, 200, { reply: reply || (steps ? 'Here’s how.' : 'Hmm, I lost my train of thought. Try asking again?'), citations, action, steps, meta: { model, tokens, calls } })
}
export { search } // for testing retrieval
