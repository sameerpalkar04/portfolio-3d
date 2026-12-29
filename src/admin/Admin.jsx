import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SECTIONS, SECTION, SKILL_ICON_CDN } from './schema'
import { api, loadDraft, saveDraft, clearDraft, putFile, fileUrl, getFile, dropFiles, toBase64, shrinkImage, slug, same } from './lib'
import { SkillLogo } from '../MacOS'
import { diffUnits, wordDiff } from './diff'
import { SKILL_ICONS } from '../skillIcons'
import PROFILE from '../content/profile.json'

// the photo files already on the site (src/photos), for thumbnails
const PHOTO_URLS = Object.fromEntries(Object.entries(import.meta.glob('../photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true, query: '?url', import: 'default' })).map(([f, u]) => [f.replace(/^.*\//, ''), u]))

// ── icons (24px, 1.8 stroke) ──
const I = (d, s = 22) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
const ICON = {
  book: I(<><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></>),
  code: I(<path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5"/>),
  spark: I(<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>),
  badge: I(<><circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.3 7 21l5-2.5 5 2.5-1.5-7.7"/></>),
  trophy: I(<><path d="M7 3h10v6a5 5 0 0 1-10 0z"/><path d="M7 5H3v2a4 4 0 0 0 4 4M17 5h4v2a4 4 0 0 1-4 4M12 14v4M8 21h8"/></>),
  phone: I(<><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></>),
  camera: I(<><path d="M3 8a2 2 0 0 1 2-2h2.5L9 4h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.8"/></>),
  music: I(<><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></>),
  user: I(<><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>),
  chev: I(<path d="m9 6 6 6-6 6"/>, 18),
  back: I(<path d="m15 6-6 6 6 6"/>, 24),
  plus: I(<path d="M12 5v14M5 12h14"/>, 20),
  x: I(<path d="M6 6l12 12M18 6 6 18"/>, 16),
  up: I(<path d="m6 15 6-6 6 6"/>, 18),
  down: I(<path d="m6 9 6 6 6-6"/>, 18),
  grid: I(<><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></>),
  upload: I(<><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></>),
  image: I(<><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m21 16-5-5-9 9"/></>, 20),
  check: I(<path d="m5 12.5 4.5 4.5L19 7.5"/>, 20),
  out: I(<path d="M7 17 17 7M9 7h8v8"/>, 16),
  lock: I(<><rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3M12 14.5v2.2"/></>, 20),
  eye: I(<><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></>, 18),
  phoneSm: I(<><rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M11 18h2"/></>, 15),
  laptop: I(<><rect x="4.5" y="5" width="15" height="10" rx="1.5"/><path d="M2.5 19h19"/></>, 15),
  expand: I(<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>, 17),
  shrink: I(<path d="M4 14h6v6M20 10h-6V4M10 14l-7 7M14 10l7-7"/>, 17),
  globe: I(<><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5s1.2-6.2 3.6-8.5z"/></>, 20),
  signout: I(<><path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14"/><path d="M10 8l-4 4 4 4M6 12h9"/></>, 20),
  sort: I(<path d="M8 4v16M4.5 7.5 8 4l3.5 3.5M16 20V4M12.5 16.5 16 20l3.5-3.5"/>, 16),
  trash: I(<><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></>, 18),
}

// ── reading and writing inside the draft ──
const getIn = (v, path) => path.reduce((o, k) => (o == null ? o : o[k]), v)
function setIn(v, path, value) {
  if (!path.length) return value
  const [k, ...rest] = path, copy = Array.isArray(v) ? [...v] : { ...(v || {}) }
  copy[k] = setIn(copy[k], rest, value)
  if (value === undefined && !rest.length) { if (Array.isArray(copy)) copy.splice(k, 1); else delete copy[k] }
  return copy
}
// the schema node for a path inside a section
function nodeAt(schema, path) {
  let n = schema
  for (const k of path) {
    if (n.type === 'items') n = { type: 'object', fields: n.fields, item: n }
    else if (n.type === 'object') n = n.fields.find((f) => f.key === k)
    if (!n) return null
  }
  return n
}
const fileOf = (s) => `${s}.json`
const pretty = (n) => (n === 1 ? '1 change' : `${n} changes`)

// what changed in a section, in words: "Added ScriptSync", "Edited 2 entries"
function changesIn(id, before, after) {
  const sec = SECTION[id]; if (!sec || same(before, after)) return []
  const list = (s, a, b) => {
    const t = (x) => (s.title ? s.title(x) : 'item'), out = []
    const key = (x) => JSON.stringify(x)
    const bk = new Set(a.map(key)), ak = new Set(b.map(key))
    const added = b.filter((x) => !bk.has(key(x))), removed = a.filter((x) => !ak.has(key(x)))
    const titles = (xs) => xs.map(t)
    const edited = added.filter((x) => removed.some((y) => t(y) === t(x)))
    edited.forEach((x) => out.push(`Edited ${t(x)}`))
    added.filter((x) => !edited.includes(x)).forEach((x) => out.push(`Added ${t(x)}`))
    removed.filter((y) => !edited.some((x) => t(x) === t(y))).forEach((y) => out.push(`Removed ${t(y)}`))
    if (!out.length && !same(a, b)) out.push('Changed the order')
    return titles.length ? out : out
  }
  if (sec.schema.type === 'items') return list(sec.schema, before || [], after || [])
  const out = []
  for (const f of sec.schema.fields) {
    if (same(before?.[f.key], after?.[f.key])) continue
    if (f.type === 'items') out.push(...list(f, before?.[f.key] || [], after?.[f.key] || []).map((s) => `${f.label}: ${s}`))
    else out.push(`Edited ${f.label.toLowerCase()}`)
  }
  return out
}

export default function Admin() {
  const [auth, setAuth] = useState('checking'), [ended, setEnded] = useState(false)
  const [env, setEnv] = useState(null)
  const [draft, setDraftState] = useState(null) // { base, original, files, uploads: { repoPath: mime }, deletes: [] }
  const [loadErr, setLoadErr] = useState('')
  const [tab, setTab] = useState('content')
  const [stack, setStack] = useState([]) // [{ section, path }]
  const [toast, setToast] = useState('')
  const setDraft = useCallback((fn) => setDraftState((d) => { const n = typeof fn === 'function' ? fn(d) : fn; saveDraft(n); return n }), [])
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) }, [toast])

  const load = useCallback(async (keepDraft = true) => {
    setLoadErr('')
    try {
      const c = await api('content')
      const saved = keepDraft ? loadDraft() : null
      const dirty = saved && (!same(saved.files, saved.original) || Object.keys(saved.uploads || {}).length || saved.deletes?.length || saved.resume)
      if (dirty) setDraft({ ...saved, latest: c.head })
      else { setDraft({ base: c.head, original: c.files, files: c.files, uploads: {}, deletes: [] }); if (!keepDraft) dropFiles().catch(() => {}) }
    } catch (e) { setLoadErr(e.message) }
  }, [setDraft])
  useEffect(() => {
    // every visit starts signed out: whatever session was left from last time is ended, and the password is asked for again
    api('logout', {}).catch(() => {}).finally(() => setAuth('out'))
  }, [])
  useEffect(() => { if (auth === 'in') load() }, [auth, load])

  const changed = useMemo(() => (draft ? SECTIONS.filter((s) => !same(draft.files[fileOf(s.id)], draft.original[fileOf(s.id)])).map((s) => s.id) : []), [draft])
  const nChanges = changed.length + (draft?.deletes?.length ? 1 : 0) + (draft?.resume ? 1 : 0)

  // preview follows the cursor: the field (or list row) you're in, as a path inside the section
  const [pvFocus, setPvFocus] = useState(null)
  useEffect(() => setPvFocus(null), [JSON.stringify(stack[stack.length - 1] || null)])
  useEffect(() => {
    const pick = (el) => { const at = el?.closest?.('[data-pv]'); if (!at) return; try { setPvFocus(JSON.parse(at.dataset.pv)) } catch { /* ignore */ } }
    const onFocus = (e) => pick(e.target), onPoint = (e) => pick(e.detail)
    document.addEventListener('focusin', onFocus); window.addEventListener('pv-point', onPoint)
    return () => { document.removeEventListener('focusin', onFocus); window.removeEventListener('pv-point', onPoint) }
  }, [])
  if (auth === 'checking') return <div className="adm-splash"><Logo/></div>
  if (auth === 'out') return <Login ended={ended} onIn={() => api('me').then((d) => { setEnv({ ...d, expires: Date.now() + (d.left || 0) * 1000 }); setEnded(false); setAuth('in') })}/>

  const top = stack[stack.length - 1]
  const push = (r) => setStack((s) => [...s, r]), pop = () => setStack((s) => s.slice(0, -1))
  const ctx = { draft, setDraft, push, pop, setToast, env }
  const signOut = async () => { await api('logout', {}).catch(() => {}); setAuth('out') }
  return <div className="adm">
    <NameTag className="in-app"/>
    <main className="adm-main">
      {loadErr ? <div className="adm-page"><Header title="Admin"/><div className="adm-empty"><p>{loadErr}</p><button className="adm-btn" onClick={() => load()}>Try again</button></div></div>
        : !draft ? <div className="adm-splash"><span className="adm-spin"/></div>
        : tab === 'content' ? (top ? <div className="adm-split"><EditPage key={JSON.stringify(top)} {...ctx} route={top}/><Preview draft={draft} route={top} focus={pvFocus}/></div> : <Home {...ctx} changed={changed}/>)
        : <Publish {...ctx} changed={changed} onDone={() => load(false)} onDiscard={() => { clearDraft(); dropFiles().catch(() => {}); setStack([]); load(false) }}/>}
    </main>
    <nav className="adm-tabs">
      <button className={tab === 'content' ? 'on' : ''} onClick={() => { if (tab === 'content') setStack([]); setTab('content') }}>{ICON.grid}<span>Content</span></button>
      <button className={tab === 'publish' ? 'on' : ''} onClick={() => setTab('publish')}>{ICON.upload}<span>Publish</span>{nChanges > 0 && <i className="adm-badge">{nChanges}</i>}</button>
      {/* phones: at the right end of the bar */}
      <a className="adm-tab-side" href="/" target="_blank" rel="noreferrer" aria-label="Open the site">{ICON.globe}</a>
      <button className="adm-tab-side" onClick={signOut} aria-label="Sign out">{ICON.signout}</button>
    </nav>
    {/* computers: bottom right, level with the bar */}
    <nav className="adm-corner" aria-label="Site and account">
      <a href="/" target="_blank" rel="noreferrer">Open site {ICON.out}</a>
      <button onClick={signOut}>Sign out</button>
    </nav>
    {toast && <div className="adm-toast" role="status">{toast}</div>}
    <SessionTimer until={env?.expires} onEnd={() => { api('logout', {}).catch(() => {}).finally(() => { setEnded(true); setAuth('out') }) }}/>
  </div>
}

const pvPoint = (e) => window.dispatchEvent(new CustomEvent('pv-point', { detail: e.currentTarget }))

// ── live preview: the site's own views, drawn with the draft, in a frame beside the form (a sheet on phones) ──
// pending uploads are only in this browser, so they go across as in-browser URLs keyed by the value the content uses
async function pendingUrls(uploads = {}) {
  const out = {}
  await Promise.all(Object.keys(uploads).map(async (rp) => {
    const u = await fileUrl(rp).catch(() => null); if (!u) return
    out[rp.startsWith('src/photos/') ? rp.slice(11) : rp.startsWith('public/') ? rp.slice(6) : rp] = u
  }))
  return out
}
const DEVICES = { phone: { w: 390, h: 844, label: 'Phone' }, laptop: { w: 1440, h: 900, label: 'Laptop' } }
function Preview({ draft, route, focus }) {
  const frame = useRef(null), ready = useRef(false), last = useRef(null), stage = useRef(null), [open, setOpen] = useState(false), [big, setBig] = useState(false)
  const [wide, setWide] = useState(() => matchMedia('(min-width:1100px)').matches)
  const [mode, setModeState] = useState(() => { const fit = matchMedia('(max-width:720px)').matches ? 'phone' : 'laptop'; try { return localStorage.getItem('portfolio-admin-preview') || fit } catch { return fit } })
  const setMode = (m) => { if (m === mode) return; setModeState(m); ready.current = false; try { localStorage.setItem('portfolio-admin-preview', m) } catch { /* ignore */ } }
  const [box, setBox] = useState({ w: 0, h: 0 })
  useEffect(() => { const m = matchMedia('(min-width:1100px)'), on = () => setWide(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, [])
  const send = () => { if (ready.current && last.current) frame.current?.contentWindow?.postMessage(last.current, location.origin) }
  useEffect(() => {
    const on = (e) => { if (e.origin === location.origin && e.data?.type === 'preview-ready' && e.source === frame.current?.contentWindow) { ready.current = true; send() } }
    window.addEventListener('message', on); return () => window.removeEventListener('message', on)
  }, [])
  useEffect(() => {
    let dead = false
    const t = setTimeout(async () => {
      const blobs = await pendingUrls(draft.uploads); if (dead) return
      last.current = { type: 'preview', section: route.section, path: focus || route.path, files: draft.files, blobs }; send()
    }, 150)
    return () => { dead = true; clearTimeout(t) }
  }, [draft.files, draft.uploads, route, JSON.stringify(focus)])
  const shown = wide || open
  useEffect(() => { if (!shown) ready.current = false }, [shown])
  useEffect(() => { if (!big) return undefined; const k = (e) => { if (e.key === 'Escape') setBig(false) }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [big])
  // the frame is laid out at the device's real size and scaled down to fit the panel
  useEffect(() => {
    const el = stage.current; if (!el) return undefined
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect()
  }, [shown, big])
  const d = DEVICES[mode], k = box.w ? Math.min((box.w - 24) / d.w, (box.h - 24) / d.h) : 0
  // phones and small screens: the Preview button sits in the top row with Back / Reorder (it stays at the top as you
  // scroll), so it never covers a field
  const [slot, setSlot] = useState(null)
  useEffect(() => { setSlot(document.querySelector('.adm-split .adm-controls')) })
  const openBtn = <button className="adm-preview-btn" onClick={() => setOpen(true)}>{ICON.eye}<span>Preview</span></button>
  const panel = <aside className={`adm-preview${wide ? '' : ' sheet'}${big && wide ? ' big' : ''}`}>
      <div className="adm-preview-head">
        <b>Preview</b>
        <div className="adm-seg" role="tablist" aria-label="Preview size">
          {Object.entries(DEVICES).map(([id, x]) => <button key={id} role="tab" aria-selected={mode === id} className={mode === id ? 'on' : ''} onClick={() => setMode(id)}>{id === 'phone' ? ICON.phoneSm : ICON.laptop}{x.label}</button>)}
        </div>
        {wide ? <button className="adm-icon-btn" onClick={() => setBig((b) => !b)} aria-label={big ? 'Make the preview smaller' : 'Make the preview bigger'} title={big ? 'Smaller' : 'Bigger'}>{big ? ICON.shrink : ICON.expand}</button>
          : <button className="adm-icon-btn" onClick={() => setOpen(false)} aria-label="Close preview">{ICON.x}</button>}
      </div>
      <div className="adm-preview-stage" ref={stage}>
        {k > 0 && <div className={`adm-device ${mode}`} style={{ width: d.w * k, height: d.h * k }}>
          <iframe key={mode} ref={frame} src={`/admin/preview.html?m=${mode}`} title={`Preview on a ${mode}`} style={{ width: d.w, height: d.h, transform: `scale(${k})` }}/>
        </div>}
      </div>
      <p className="adm-preview-note">Click around, it works like the site. Changes show as you type.</p>
    </aside>
  return <>
    {!wide && (slot ? createPortal(openBtn, slot) : openBtn)}
    {shown && (big && wide ? createPortal(<><div className="adm-preview-scrim" onClick={() => setBig(false)}/>{panel}</>, document.body) : panel)}
  </>
}

// the site's name tag (name, role · city), with an "admin" pill so it's clear this is the admin side
const NameTag = ({ className = '' }) => <div className={`adm-nametag ${className}`}>
  <b>{PROFILE.name}<i className="adm-pill">admin</i></b><span>{PROFILE.role} · {PROFILE.cities[0]}</span>
</div>
const Logo = () => <img className="adm-logo" src="/sp-512.png" alt="Sameer Palkar"/>
function Header({ title, onBack, backLabel, right }) {
  // the Back / Reorder buttons sit in their own row above the title (on phones they float at the top while you scroll)
  return <>
    {(onBack || right) && <div className="adm-controls">
      {onBack && <button className="adm-back" onClick={onBack}>{ICON.back}<span>{backLabel || 'Back'}</span></button>}
      {right && <div className="adm-head-right">{right}</div>}
    </div>}
    <header className="adm-head"><h1>{title}</h1></header>
  </>
}

// a session lasts 10 minutes: reminders at 5, 3 and 1 minute left, then a countdown from 10, then it signs out
// (an unpublished draft stays on the device, so nothing is lost)
function SessionTimer({ until, onEnd }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t) }, [])
  const left = until ? Math.ceil((until - now) / 1000) : Infinity
  const over = left <= 0
  const endRef = useRef(onEnd); endRef.current = onEnd
  useEffect(() => { if (over) endRef.current() }, [over])
  if (!until || over) return null
  const text = left <= 10 ? `Session ending in ${left}…`
    : left <= 60 && left > 54 ? '1 minute left in this session'
    : left <= 180 && left > 174 ? '3 minutes left in this session'
    : left <= 300 && left > 294 ? '5 minutes left in this session' : null
  return text && <div className={`adm-session${left <= 10 ? ' is-final' : ''}`} role="status" aria-live="polite">{ICON.lock}<span>{text}</span></div>
}

function Login({ onIn, ended }) {
  const [pw, setPw] = useState(''), [show, setShow] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e) => {
    e.preventDefault(); if (!pw || busy) return
    setBusy(true); setErr('')
    try { await api('login', { password: pw }); onIn() } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return <div className="adm-login">
    <div className="adm-login-bg" aria-hidden="true"/>
    <form onSubmit={go} className="adm-login-card">
      <span className="adm-cue-ico">{ICON.lock}</span>
      <h1>Private</h1>
      <p className="adm-login-lede">This part of the site is just for {PROFILE.name.split(' ')[0]}.</p>
      {ended && <p className="adm-note">Your 10-minute session ended. Your unpublished changes are still here: sign in again to carry on.</p>}
      <input type="text" name="username" autoComplete="username" value="admin" readOnly hidden/>
      <label className="adm-field"><span className="adm-label">Password</span>
        <input className="adm-input" type={show ? 'text' : 'password'} name="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus/>
      </label>
      <label className="adm-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)}/><i/>Show password</label>
      {err && <p className="adm-err">{err}</p>}
      <div className="adm-login-btns">
        <button className="adm-btn primary" disabled={!pw || busy}>{busy ? 'Unlocking…' : 'Unlock'}</button>
        <a className="adm-btn" href="/">Back to the site</a>
      </div>
    </form>
    <NameTag/>
  </div>
}

function Home({ draft, setDraft, push, changed, env }) {
  const count = (id) => {
    const v = draft.files[fileOf(id)]
    if (id === 'book') return `${v.chapters.length} chapters`
    if (id === 'skills') return `${v.groups.reduce((a, g) => a + g.skills.length, 0)} skills`
    if (id === 'profile') return v.name
    return Array.isArray(v) ? `${v.length}` : ''
  }
  return <div className="adm-page home">
    <Header title="Content"/>
    {env?.local && <p className="adm-note">Development mode: changes are saved to the files on this computer, not to GitHub.</p>}
    <div className="adm-cards">
      {SECTIONS.map((s) => <button key={s.id} className="adm-card" onClick={() => push({ section: s.id, path: [] })}>
        <span className="adm-card-top"><span className="adm-ico big">{ICON[s.icon]}</span>{changed.includes(s.id) ? <i className="adm-dot" title="Edited, not published yet" aria-label="Edited, not published yet" role="img"/> : <span className="adm-count">{count(s.id)}</span>}</span>
        <b>{s.title}</b><small>{s.sub}</small>
      </button>)}
    </div>
    <ResumeCard draft={draft} setDraft={setDraft}/>
    <p className="adm-foot"><span>Changes stay on this device until you publish them.</span></p>
  </div>
}

// the résumé lives in Google Drive, not in the site's files. A new PDF waits in the draft like any other change, and
// publishing puts it in Drive (replacing the current one); the files on the shelf and the computer show it from the
// next page load
const RESUME_DRAFT = 'resume/new.pdf'
function ResumeCard({ draft, setDraft }) {
  const [st, setSt] = useState(null), [err, setErr] = useState('')
  const input = useRef(null)
  useEffect(() => { api('resume').then(setSt, (e) => setErr(e.message)) }, [])
  const when = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) }
  const kb = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)
  const waiting = draft?.resume
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    setErr('')
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return setErr('Pick a PDF file.')
    if (f.size > 3.2e6) return setErr('That PDF is over 3 MB. Export a smaller one and try again.')
    if (String.fromCharCode(...new Uint8Array(await f.slice(0, 5).arrayBuffer())) !== '%PDF-') return setErr('That file isn’t a PDF.')
    try { await putFile(RESUME_DRAFT, f) } catch { return setErr('Couldn’t keep the file on this device. Try again.') }
    setDraft((d) => ({ ...d, resume: { name: f.name, size: f.size } }))
  }
  const drop = () => setDraft((d) => { const n = { ...d }; delete n.resume; return n })
  return <section className="adm-resume">
    <span className="adm-ico big">{ICON.upload}</span>
    <div className="adm-resume-text">
      <b>Résumé{waiting && <i className="adm-dot" title="Changed, not published yet" aria-label="Changed, not published yet" role="img"/>}</b>
      <small>{!st ? (err ? 'Couldn’t check Google Drive' : 'Checking Google Drive…')
        : !st.connected ? 'Google Drive isn’t connected yet: add GOOGLE_SERVICE_ACCOUNT in Vercel’s settings.'
        : st.current ? `Live: ${st.current.name} · updated ${when(st.current.modified)}` : 'No PDF in the Drive folder yet.'}</small>
      {waiting && <small className="adm-resume-ok">New: {waiting.name} ({kb(waiting.size)}). It replaces the live one when you publish.</small>}
      {err && st && <small className="adm-resume-err">{err}</small>}
    </div>
    <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={pick}/>
    {waiting && <button className="adm-btn" onClick={drop}>Remove</button>}
    <button className="adm-btn" disabled={!st?.connected} onClick={() => input.current?.click()}>{waiting ? 'Choose another' : 'Upload new PDF'}</button>
  </section>
}

// one page of the editor: a list of items, or the fields of one thing
function EditPage(props) {
  const { draft, route, pop } = props
  const sec = SECTION[route.section], file = fileOf(route.section)
  const node = route.path.length ? nodeAt(sec.schema, route.path) : sec.schema
  const value = getIn(draft.files[file], route.path)
  // the Back button names the page it goes back to
  const titleAt = (path) => {
    const n = path.length ? nodeAt(sec.schema, path) : sec.schema, v = getIn(draft.files[file], path)
    if (!n) return 'Back'
    if (n.type === 'items') return path.length ? n.label : sec.title
    return n.item ? n.item.title(v || {}) : path.length ? n.label : sec.title
  }
  const parentTitle = route.path.length === 0 ? 'Content' : titleAt(route.path.slice(0, -1))
  if (!node || value === undefined) return <div className="adm-page"><Header title="Not found" onBack={pop}/></div>
  if (node.type === 'items') return <ListPage {...props} sec={sec} node={node} value={value || []} backLabel={parentTitle}/>
  const title = node.item ? node.item.title(value) : route.path.length ? node.label : sec.title
  return <FormPage {...props} sec={sec} node={node} value={value} title={title} backLabel={parentTitle}/>
}

function ListPage({ draft, setDraft, route, push, pop, setToast, sec, node, value, backLabel }) {
  const file = fileOf(route.section)
  const [order, setOrder] = useState(false), [adding, setAdding] = useState(false)
  const set = (v) => setDraft((d) => ({ ...d, files: { ...d.files, [file]: setIn(d.files[file], route.path, v) } }))
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= value.length) return; const v = [...value]; [v[i], v[j]] = [v[j], v[i]]; set(v) }
  const canAdd = !node.fixed && !(node.max && value.length >= node.max)
  const add = () => {
    if (node.song) { setAdding(true); return }
    const item = node.newItem(value); set([...value, item]); push({ section: route.section, path: [...route.path, value.length] })
  }
  const title = route.path.length ? node.label : sec.title
  return <div className="adm-page">
    <Header title={title} onBack={pop} backLabel={backLabel} right={value.length > 1 && !node.fixedOrder ? <button className={`adm-pill-btn${order ? ' on' : ''}`} onClick={() => setOrder((o) => !o)}>{order ? ICON.check : ICON.sort}{order ? 'Done' : 'Reorder'}</button> : null}/>
    {node.max && <p className="adm-note">{value.length} of {node.max}{route.section === 'awards' ? ' frames used' : ''}</p>}
    <ul className="adm-group">
      {value.map((item, i) => <li key={i} className="adm-li">
        <button className="adm-row" data-pv={JSON.stringify([...route.path, i])} onMouseEnter={pvPoint} onClick={() => !order && push({ section: route.section, path: [...route.path, i] })}>
          {node.thumb ? <Thumb value={node.thumb(item)} photo={node.photos} draft={draft}/> : node.color ? <span className="adm-swatch" style={{ background: node.color(item) }}/> : null}
          <span className="adm-row-text"><b>{node.title(item)}</b>{node.subtitle?.(item) && <small>{node.subtitle(item)}</small>}</span>
          {order ? <span className="adm-order"><span role="button" aria-label="Move up" onClick={(e) => { e.stopPropagation(); move(i, -1) }}>{ICON.up}</span><span role="button" aria-label="Move down" onClick={(e) => { e.stopPropagation(); move(i, 1) }}>{ICON.down}</span></span> : ICON.chev}
        </button>
      </li>)}
      {!value.length && <li className="adm-empty-row">Nothing here yet</li>}
    </ul>
    {canAdd && <button className="adm-btn wide add" onClick={add}>{ICON.plus}{node.addLabel || 'Add'}</button>}
    {adding && <SongSheet onClose={() => setAdding(false)} onAdd={(song) => { set([...value, song]); setAdding(false); setToast(`Added ${song.title}`) }}/>}
  </div>
}

function SongSheet({ onClose, onAdd }) {
  const [url, setUrl] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [song, setSong] = useState(null)
  const look = async () => { setBusy(true); setErr(''); try { setSong(await api('song', { url })) } catch (e) { setErr(e.message) } finally { setBusy(false) } }
  return <div className="adm-sheet-bg" onClick={onClose}><div className="adm-sheet" onClick={(e) => e.stopPropagation()}>
    <h2>Add a song</h2>
    <p className="adm-help">In Spotify: Share → Copy Song Link, then paste it here.</p>
    <input className="adm-input" placeholder="https://open.spotify.com/track/…" value={url} onChange={(e) => { setUrl(e.target.value); setSong(null) }} inputMode="url" autoFocus/>
    {err && <p className="adm-err">{err}</p>}
    {song && <div className="adm-song">{song.art && <img src={song.art} alt=""/>}<div><input className="adm-input" value={song.title} onChange={(e) => setSong({ ...song, title: e.target.value })} placeholder="Title"/><input className="adm-input" value={song.by} onChange={(e) => setSong({ ...song, by: e.target.value })} placeholder="Artist"/></div></div>}
    <div className="adm-sheet-btns">
      <button className="adm-btn" onClick={onClose}>Cancel</button>
      {song ? <button className="adm-btn primary" disabled={!song.title} onClick={() => onAdd(song)}>Add song</button>
        : <button className="adm-btn primary" disabled={!url || busy} onClick={look}>{busy ? 'Looking it up…' : 'Find song'}</button>}
    </div>
  </div></div>
}

function FormPage({ draft, setDraft, route, push, pop, setToast, sec, node, value, title, backLabel }) {
  const file = fileOf(route.section)
  const setField = (k, v) => setDraft((d) => ({ ...d, files: { ...d.files, [file]: setIn(d.files[file], [...route.path, k], v) } }))
  const ctx = { draft, setDraft, route, push, setToast }
  const remove = () => {
    if (!window.confirm(`Remove “${title}”? You can still discard this before publishing.`)) return
    const parent = route.path.slice(0, -1), i = route.path[route.path.length - 1]
    setDraft((d) => {
      let deletes = d.deletes || []
      // a photo that's on the site: its file goes too
      if (route.section === 'photos' && value.file && (d.original[file] || []).some((p) => p.file === value.file)) deletes = [...new Set([...deletes, `src/photos/${value.file}`])]
      const list = [...getIn(d.files[file], parent)]; list.splice(i, 1)
      return { ...d, deletes, files: { ...d.files, [file]: setIn(d.files[file], parent, list) } }
    })
    pop(); setToast('Removed')
  }
  return <div className="adm-page">
    <Header title={title} onBack={pop} backLabel={backLabel}/>
    <Fields fields={node.fields} value={value} setField={setField} ctx={ctx} path={route.path}/>
    {node.item && !node.item.fixed && <button className="adm-btn wide danger" onClick={remove}>{ICON.trash}Remove</button>}
  </div>
}

function Fields({ fields, value, setField, ctx, path }) {
  return <div className="adm-fields">{fields.filter((f) => !f.showIf || f.showIf(value)).map((f) => {
    const v = value?.[f.key], set = (nv) => setField(f.key, nv)
    if (f.type === 'object') return <section key={f.key} className="adm-fieldset" data-pv={JSON.stringify([...path, f.key])}><h3 className="adm-legend">{f.label}</h3>
      <Fields fields={f.fields} value={v || {}} setField={(k, nv) => set(setIn(v || {}, [k], nv === '' ? undefined : nv))} ctx={ctx} path={[...path, f.key]}/>
    </section>
    if (f.type === 'items') return <button key={f.key} className="adm-row framed" onClick={() => ctx.push({ section: ctx.route.section, path: [...path, f.key] })}>
      <span className="adm-row-text"><b>{f.label}</b><small>{(v || []).map((x) => f.title(x)).join(', ') || 'None yet'}</small></span><span className="adm-count">{(v || []).length}</span>{ICON.chev}
    </button>
    return <div key={f.key} className="adm-pv-at" data-pv={JSON.stringify([...path, f.key])}><Field f={f} v={v} set={set} ctx={ctx} value={value} setField={setField}/></div>
  })}</div>
}

function Field({ f, v, set, ctx, value, setField }) {
  const label = <span className="adm-label">{f.label}{f.help && <small>{f.help}</small>}</span>
  const blank = (x) => (x === '' ? undefined : x)
  switch (f.type) {
    case 'text': return <label className="adm-field">{label}<input className="adm-input" value={v ?? ''} placeholder={f.placeholder} onChange={(e) => set(blank(e.target.value))}/></label>
    case 'textarea': case 'markdown': return <label className="adm-field">{label}<AutoText className={`adm-input${f.type === 'markdown' ? ' mono' : ''}`} rows={f.type === 'markdown' ? 14 : f.rows || 3} value={v ?? ''} onChange={(x) => set(blank(x))}/></label>
    case 'select': return <label className="adm-field">{label}<select className="adm-input" value={v ?? ''} onChange={(e) => set(blank(e.target.value))}>{f.options.map(([o, l]) => <option key={o} value={o}>{l}</option>)}</select></label>
    case 'bool': return <label className="adm-field row">{label}<span className="adm-switch"><input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked || undefined)}/><i/></span></label>
    case 'color': return <label className="adm-field row">{label}<span className="adm-color"><input type="color" value={v || '#000000'} onChange={(e) => set(e.target.value)}/><code>{v}</code></span></label>
    case 'list': return <div className="adm-field">{label}<ListEditor items={v || []} set={set} chips={f.chips} long={f.long}/></div>
    case 'pairs': return <div className="adm-field">{label}<PairsEditor items={v || []} set={set} labels={f.labels} asObjects={f.asObjects} long={f.long}/></div>
    case 'image': return <div className="adm-field">{label}<ImageField f={f} v={v} set={set} ctx={ctx} setField={setField}/></div>
    case 'file': return <div className="adm-field">{label}<FileField f={f} v={v} set={set} ctx={ctx}/></div>
    case 'frame': return <div className="adm-field">{label}<FramePicker v={v} set={set} ctx={ctx}/></div>
    case 'skills': return <div className="adm-field">{label}<SkillsEditor items={v || []} set={set} ctx={ctx}/></div>
    default: return null
  }
}

function AutoText({ value, onChange, rows, className }) {
  const ref = useRef(null)
  useEffect(() => { const t = ref.current; if (!t) return; t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight + 2, 640)}px` }, [value])
  return <textarea ref={ref} className={className} rows={rows} value={value} onChange={(e) => onChange(e.target.value)}/>
}

function ListEditor({ items, set, chips, long }) {
  const [add, setAdd] = useState('')
  const put = () => { const t = add.trim(); if (!t) return; set([...items, t]); setAdd('') }
  if (chips) return <div className="adm-chips">
    {items.map((t, i) => <span key={i} className="adm-chip">{t}<button aria-label={`Remove ${t}`} onClick={() => set(items.filter((_, j) => j !== i))}>{ICON.x}</button></span>)}
    <input className="adm-chip-in" placeholder="Add…" value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); put() } }} onBlur={put}/>
  </div>
  return <div className="adm-list">
    {items.map((t, i) => <div key={i} className="adm-list-row">
      <AutoText className="adm-input" rows={long ? 2 : 1} value={t} onChange={(x) => set(items.map((y, j) => (j === i ? x : y)))}/>
      <span className="adm-list-tools">
        <button aria-label="Move up" disabled={!i} onClick={() => { const v = [...items]; [v[i - 1], v[i]] = [v[i], v[i - 1]]; set(v) }}>{ICON.up}</button>
        <button aria-label="Remove" onClick={() => set(items.filter((_, j) => j !== i))}>{ICON.x}</button>
      </span>
    </div>)}
    <button className="adm-link add" onClick={() => set([...items, ''])}>{ICON.plus}Add a line</button>
  </div>
}

function PairsEditor({ items, set, labels, asObjects, long }) {
  const rows = asObjects ? items.map((o) => [o[asObjects[0]] ?? '', o[asObjects[1]] ?? '']) : items
  const out = (r) => set(asObjects ? r.map(([a, b]) => ({ [asObjects[0]]: a, [asObjects[1]]: b })) : r)
  return <div className="adm-list">
    {rows.map(([a, b], i) => <div key={i} className={`adm-pair${long ? ' long' : ''}`}>
      <input className="adm-input" placeholder={labels[0]} value={a} onChange={(e) => out(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))}/>
      {long ? <AutoText className="adm-input" rows={2} value={b} onChange={(x) => out(rows.map((r, j) => (j === i ? [r[0], x] : r)))}/> : <input className="adm-input" placeholder={labels[1]} value={b} onChange={(e) => out(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))}/>}
      <button className="adm-icon-btn" aria-label="Remove" onClick={() => out(rows.filter((_, j) => j !== i))}>{ICON.x}</button>
    </div>)}
    <button className="adm-link add" onClick={() => out([...rows, ['', '']])}>{ICON.plus}Add a row</button>
  </div>
}

// where a file lives in the repository, from the value stored in the content
const repoPath = (f, v) => (f.photo ? `src/photos/${v}` : v && v.startsWith(f.serve) ? `${f.dir}${v.slice(f.serve.length).split('?')[0]}` : null)
function useSrc(f, v, draft) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let dead = false; const rp = v && repoPath(f, v)
    if (rp && draft.uploads?.[rp]) fileUrl(rp).then((u) => { if (!dead) setSrc(u) })
    else setSrc(f.photo ? PHOTO_URLS[v] || null : v || null)
    return () => { dead = true }
  }, [f, v, draft.uploads])
  return src
}
function Thumb({ value, photo, draft }) {
  const src = useSrc(photo ? { photo: true } : { serve: '/', dir: 'public/' }, value, draft)
  const [bad, setBad] = useState(false)
  useEffect(() => setBad(false), [src])
  return <span className="adm-thumb">{src && !bad ? <img src={src} alt="" loading="lazy" onError={() => setBad(true)}/> : ICON.image}</span>
}

function ImageField({ f, v, set, ctx, setField }) {
  const src = useSrc(f, v, ctx.draft), input = useRef(null), [busy, setBusy] = useState(false)
  const pick = async (file) => {
    if (!file) return
    setBusy(true)
    try {
      const { blob, aspect, ext } = await shrinkImage(file, f.max || 1800, f.png)
      const base = slug(file.name.replace(/\.\w+$/, '')), tag = Date.now().toString(36).slice(-4)
      let name = `${base}-${tag}.${ext}`
      if (f.photo) { const nums = ctx.draft.files['photos.json'].map((p) => parseInt(p.file, 10)).filter((n) => n > 0); name = `${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')}-${base}-${tag}.${ext}` }
      const rp = `${f.dir}${name}`
      await putFile(rp, blob)
      ctx.setDraft((d) => ({ ...d, uploads: { ...d.uploads, [rp]: blob.type } }))
      set(f.photo ? name : `${f.serve}${name}`)
      if (f.aspectKey) setField(f.aspectKey, aspect)
    } catch (e) { ctx.setToast(e.message) } finally { setBusy(false) }
  }
  return <div className="adm-image">
    <button className="adm-image-box" onClick={() => input.current?.click()}>{src ? <img src={src} alt=""/> : <span>{ICON.image}<b>Choose a photo</b></span>}{busy && <i className="adm-spin"/>}</button>
    <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }}/>
    {src && <button className="adm-link" onClick={() => input.current?.click()}>Replace</button>}
  </div>
}

function FileField({ f, v, set, ctx }) {
  const input = useRef(null), [busy, setBusy] = useState(false)
  const pick = async (file) => {
    if (!file) return
    if (file.size > 3.1e6) { ctx.setToast('That file is over 3 MB. Make it smaller first.'); return }
    setBusy(true)
    try {
      const ext = (file.name.match(/\.(\w+)$/)?.[1] || 'pdf').toLowerCase(), name = `${slug(file.name.replace(/\.\w+$/, ''))}-${Date.now().toString(36).slice(-4)}.${ext}`, rp = `${f.dir}${name}`
      await putFile(rp, file); ctx.setDraft((d) => ({ ...d, uploads: { ...d.uploads, [rp]: file.type } })); set(`${f.serve}${name}`)
    } finally { setBusy(false) }
  }
  return <div className="adm-file">
    <span className="adm-file-name">{v ? v.split('/').pop() : 'No file'}</span>
    <button className="adm-btn small" onClick={() => input.current?.click()} disabled={busy}>{busy ? 'Adding…' : v ? 'Replace' : 'Choose file'}</button>
    {v && <button className="adm-icon-btn" aria-label="Remove file" onClick={() => set(undefined)}>{ICON.x}</button>}
    <input ref={input} type="file" accept={f.accept} hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }}/>
  </div>
}

// the 6 certificate frames on the wall: which one this award hangs in
const FRAMES = ['Top left (wide)', 'Top middle (small, tall)', 'Top right (wide)', 'Bottom left', 'Middle', 'Bottom right']
function FramePicker({ v, set, ctx }) {
  const list = ctx.draft.files['awards.json'], used = new Map(list.map((a) => [a.frame, a.plate || a.title]))
  return <div className="adm-frames">{FRAMES.map((label, i) => {
    const who = used.get(i), mine = v === i
    return <button key={i} className={`adm-frame f${i}${mine ? ' on' : ''}`} disabled={!!who && !mine} onClick={() => set(i)} title={who && !mine ? `Used by ${who}` : label}>
      <b>{i + 1}</b><small>{mine ? 'This one' : who ? 'Taken' : 'Free'}</small>
    </button>
  })}<p className="adm-help">{FRAMES[v] || 'Pick a free frame'}</p></div>
}

// skills: chips with their logos; new names get a logo from Simple Icons when there is one
let siIndex = null
async function findIcon(name) {
  siIndex ||= fetch(`${SKILL_ICON_CDN}/data/simple-icons.json`).then((r) => r.json()).catch(() => [])
  const list = await siIndex, n = name.trim().toLowerCase()
  const hit = list.find((x) => x.title.toLowerCase() === n) || list.find((x) => (x.aliases?.aka || []).some((a) => a.toLowerCase() === n))
  if (!hit) return null
  const s = hit.slug || hit.title.toLowerCase().replace(/\+/g, 'plus').replace(/\./g, 'dot').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '')
  const svg = await fetch(`${SKILL_ICON_CDN}/icons/${s}.svg`).then((r) => (r.ok ? r.text() : '')).catch(() => '')
  const d = svg.match(/<path d="([^"]+)"/)?.[1]
  return d ? { hex: hit.hex, path: d } : null
}
function SkillsEditor({ items, set, ctx }) {
  const [add, setAdd] = useState(''), [busy, setBusy] = useState(false)
  const icons = ctx.draft.files['skills.json'].icons || {}
  const put = async () => {
    const t = add.trim(); if (!t || items.includes(t)) { setAdd(''); return }
    set([...items, t]); setAdd('')
    if (!SKILL_ICONS[t] && !icons[t]) {
      setBusy(true)
      const ic = await findIcon(t); setBusy(false)
      if (ic) ctx.setDraft((d) => ({ ...d, files: { ...d.files, 'skills.json': { ...d.files['skills.json'], icons: { ...(d.files['skills.json'].icons || {}), [t]: ic } } } }))
    }
  }
  return <div className="adm-chips">
    {items.map((t, i) => <span key={t} className="adm-chip logo"><i>{icons[t] ? <svg viewBox="0 0 24 24" width="100%" height="100%"><path d={icons[t].path} fill={`#${icons[t].hex}`}/></svg> : <SkillLogo name={t}/>}</i>{t}<button aria-label={`Remove ${t}`} onClick={() => set(items.filter((_, j) => j !== i))}>{ICON.x}</button></span>)}
    <input className="adm-chip-in" placeholder={busy ? 'Finding logo…' : 'Add a skill…'} value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); put() } }} onBlur={put}/>
  </div>
}

// ── publish ──
function prepare(files) {
  const out = { ...files }
  // new projects get an id, a file name and a size from their name and write-up
  out['projects.json'] = files['projects.json'].map((p) => {
    if (p.id && p.file) return { ...p, size: p.markdown ? `${Math.max(1, Math.round(p.markdown.length / 1024))} KB` : p.size }
    const name = p.name || p.title || 'Project', id = p.id || slug(name)
    return { ...p, id, title: p.title || name, file: `${name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}.md`, size: `${Math.max(1, Math.round((p.markdown || '').length / 1024))} KB` }
  })
  return out
}
function problems(files) {
  const out = []
  files['photos.json'].forEach((p, i) => { if (!p.file) out.push(`Photo ${i + 1} has no image`) })
  files['awards.json'].forEach((a) => { if (!a.image) out.push(`Award “${a.plate || a.title || 'new'}” has no certificate image`); if (!(a.frame >= 0)) out.push(`Award “${a.plate || a.title}” has no frame`) })
  files['projects.json'].forEach((p, i) => { if (!(p.name || p.title)) out.push(`Project ${i + 1} has no name`) })
  files['songs.json'].length > 8 && out.push('At most 8 songs')
  return out
}
// ── the changes, GitHub style: each section a card, each change its old (red) and new (green) lines, each with a bin ──
const LABELS = (() => {
  const m = {}
  const walk = (n) => { if (!n) return; if (n.key && n.label && !m[n.key]) m[n.key] = n.label; (n.fields || []).forEach(walk); if (n.schema) walk(n.schema) }
  SECTIONS.forEach(walk)
  return m
})()
const labelOf = (k) => LABELS[k] || String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())
const IMG_RE = /\.(jpe?g|png|webp|gif|svg)$/i
function DiffImage({ v, draft }) {
  const [src, setSrc] = useState(null)
  useEffect(() => {
    let dead = false
    const rp = v.startsWith('/') ? `public${v}` : `src/photos/${v}`
    if (draft.uploads?.[rp]) fileUrl(rp).then((u) => { if (!dead) setSrc(u) })
    else setSrc(v.startsWith('/') ? v : PHOTO_URLS[v] || null)
    return () => { dead = true }
  }, [v, draft.uploads])
  return <span className="adm-diff-img">{src ? <img src={src} alt=""/> : ICON.image}<span>{v.split('/').pop()}</span></span>
}
const show = (v) => (typeof v === 'boolean' ? (v ? 'On' : 'Off') : Array.isArray(v) ? v.join(', ') : typeof v === 'object' && v ? JSON.stringify(v) : String(v))
const Words = ({ parts }) => parts.map(([t, c], n) => (c ? <mark key={n}>{t}</mark> : t))
function Val({ v, draft }) {
  if (typeof v === 'string' && IMG_RE.test(v)) {
    const at = /^[^/:]+: /.test(v) ? v.indexOf(': ') + 2 : 0
    return <span className="adm-ba-imgrow">{at > 0 && <span>{v.slice(0, at - 2)}</span>}<DiffImage v={v.slice(at)} draft={draft}/></span>
  }
  return show(v)
}
function BeforeAfter({ u, draft }) {
  const words = u.kind === 'edited' && typeof u.minus[0] === 'string' && typeof u.plus[0] === 'string' && !IMG_RE.test(u.plus[0]) ? wordDiff(u.minus[0], u.plus[0]) : null
  const box = (side, list, parts) => list.length > 0 && <div className={`adm-ba-box ${side}`}>
    <small>{side === 'before' ? (u.kind === 'removed' ? 'Removed' : 'Before') : (u.kind === 'added' ? 'New' : 'After')}</small>
    {parts ? <p><Words parts={parts}/></p> : list.map((v, k) => <p key={k}><Val v={v} draft={draft}/></p>)}
  </div>
  return <div className={`adm-ba${u.minus.length && u.plus.length ? ' two' : ''}`}>{box('before', u.minus, words?.[0])}{box('after', u.plus, words?.[1])}</div>
}
function Changes({ draft, setDraft, changed }) {
  const undo = (id, fn) => setDraft((d) => {
    const f = fileOf(id), files = { ...d.files, [f]: fn ? fn(d.files[f]) : d.original[f] }, json = JSON.stringify(files)
    // a photo brought back isn't deleted any more
    return { ...d, files, deletes: (d.deletes || []).filter((p) => !json.includes(JSON.stringify(p.replace(/^src\/photos\//, '')))) }
  })
  return <div className="adm-diffs">{changed.map((id) => {
    const sec = SECTION[id], units = diffUnits(draft.original[fileOf(id)], draft.files[fileOf(id)], labelOf)
    return <section key={id} className="adm-diff">
      <header className="adm-diff-head">
        <span className="adm-ico">{ICON[sec.icon]}</span><b>{sec.title}</b><small>{pretty(units.length)}</small>
        <button className="adm-bin" onClick={() => undo(id)} title={`Discard every change in ${sec.title}`} aria-label={`Discard every change in ${sec.title}`}>{ICON.trash}</button>
      </header>
      {units.map((u, n) => {
        return <div key={n} className="adm-diff-unit">
          <div className="adm-diff-where">
            <span>{u.crumbs.length ? u.crumbs.join(' · ') : sec.title}{u.kind === 'order' ? ' · order' : ''}</span>
            <button className="adm-bin" onClick={() => undo(id, u.undo)} title="Discard this change" aria-label="Discard this change">{ICON.trash}</button>
          </div>
          <BeforeAfter u={u} draft={draft}/>
        </div>
      })}
    </section>
  })}</div>
}

function Publish({ draft, setDraft, changed, onDone, onDiscard, env }) {
  const [msg, setMsg] = useState(''), [phase, setPhase] = useState(null), [err, setErr] = useState(''), [live, setLive] = useState(null)
  const json = JSON.stringify(draft.files)
  const uploads = Object.keys(draft.uploads || {}).filter((p) => json.includes(JSON.stringify(p.startsWith('src/photos/') ? p.slice(11) : p.replace(/^public/, ''))))
  const notes = changed.flatMap((id) => changesIn(id, draft.original[fileOf(id)], draft.files[fileOf(id)]).map((c) => `${SECTION[id].title}: ${c}`))
  const issues = problems(draft.files)
  const nothing = !changed.length && !draft.deletes?.length && !draft.resume
  const onlyResume = !!draft.resume && !changed.length && !draft.deletes?.length
  const go = async () => {
    setErr(''); setLive(null)
    try {
      if (draft.resume) {
        setPhase('Putting the new résumé in Google Drive…')
        const blob = await getFile(RESUME_DRAFT); if (!blob) throw new Error('The résumé PDF you picked is missing from this device. Pick it again under Content.')
        await api('resume', { data: await toBase64(blob) })
        setDraft((d) => { const n = { ...d }; delete n.resume; return n }) // done: a retry won't send it again
        if (onlyResume) { clearDraft(); dropFiles().catch(() => {}); setPhase(null); setLive({ state: 'success', resume: true }); onDone(); return }
      }
      const done = []
      for (let i = 0; i < uploads.length; i++) {
        setPhase(`Uploading files (${i + 1} of ${uploads.length})…`)
        const blob = await getFile(uploads[i]); if (!blob) throw new Error(`A file you added is missing from this phone (${uploads[i].split('/').pop()}). Pick it again.`)
        const { sha } = await api('blob', { path: uploads[i], data: await toBase64(blob) })
        done.push({ path: uploads[i], sha })
      }
      setPhase('Saving to GitHub…')
      const files = prepare(draft.files), changedFiles = Object.fromEntries(changed.map((id) => [fileOf(id), files[fileOf(id)]]))
      const message = msg.trim() || (notes.length ? notes.slice(0, 3).join('; ') + (notes.length > 3 ? ` and ${notes.length - 3} more` : '') : 'Update portfolio content')
      const r = await api('publish', { base: draft.base, files: changedFiles, uploads: done, deletes: draft.deletes || [], message })
      clearDraft(); dropFiles().catch(() => {})
      if (r.local) { setPhase(null); setLive({ state: 'success', local: true }); onDone(); return }
      setPhase('Building your site… usually about a minute')
      const t0 = Date.now()
      while (Date.now() - t0 < 6 * 60e3) {
        await new Promise((ok) => setTimeout(ok, 5000))
        const s = await api('status', undefined, 'GET', `&sha=${r.sha}`).catch(() => ({ state: 'pending' }))
        if (s.state !== 'pending') { setLive(s); break }
      }
      setPhase(null); onDone()
    } catch (e) { setErr(e.message); setPhase(null) }
  }
  return <div className="adm-page">
    <Header title="Publish"/>
    {live ? <div className={`adm-result ${live.state}`}>
      {live.state === 'success' ? <>{ICON.check}<b>{live.resume ? 'New résumé is live' : live.local ? 'Saved to your files' : 'Live on your site'}</b><p>{live.resume ? 'It’s in Google Drive now. The files on the shelf and the computer show it from the next page load.' : live.local ? 'The dev server has already reloaded with your changes.' : 'Open your site to see the changes. If you had it open, reload it.'}</p><a className="adm-btn primary" href="/" target="_blank" rel="noreferrer">View site {ICON.out}</a></>
        : live.state === 'failure' ? <><b>The build failed</b><p>Your changes are saved on GitHub, but Vercel couldn’t build the site, so visitors still see the previous version. Check the deployment in Vercel.</p></>
        : <><b>Still building</b><p>It’s taking longer than usual. Your changes are saved; they’ll appear when Vercel finishes.</p></>}
    </div>
      : nothing ? <div className="adm-empty"><p>No changes yet. Edit something under Content.</p></div>
      : <>
        {changed.length > 0 && <Changes draft={draft} setDraft={setDraft} changed={changed}/>}
        {draft.resume && <p className="adm-note">Résumé: {draft.resume.name} replaces the live one in Google Drive.</p>}
        {(draft.deletes?.length > 0 || uploads.length > 0) && <p className="adm-note">{[draft.deletes?.length > 0 && `${draft.deletes.length} photo file${draft.deletes.length > 1 ? 's' : ''} will be deleted`, uploads.length > 0 && `${uploads.length} new file${uploads.length > 1 ? 's' : ''} will be uploaded`].filter(Boolean).join(' · ')}</p>}
        {issues.length > 0 && <div className="adm-warn">{issues.map((x) => <p key={x}>{x}</p>)}</div>}
        {draft.latest && draft.latest !== draft.base && <p className="adm-note">The site has changed since you started this draft. Publishing keeps both, unless you edited the same part.</p>}
        <div className="adm-fields"><label className="adm-field">{<span className="adm-label">Note (optional)</span>}<input className="adm-input" placeholder={notes[0] || 'What changed'} value={msg} onChange={(e) => setMsg(e.target.value)}/></label></div>
        {err && <p className="adm-err">{err}</p>}
        <button className="adm-btn primary wide" disabled={!!phase || issues.length > 0} onClick={go}>{phase || (env?.local && !onlyResume ? 'Save to files' : 'Publish')}</button>
        {!phase && <button className="adm-btn wide discard" onClick={() => { if (window.confirm('Discard all unpublished changes?')) onDiscard() }}>{ICON.trash}Discard all changes</button>}
      </>}
  </div>
}
