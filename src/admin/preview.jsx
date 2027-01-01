// The admin's live preview: the site's own views (same components, same stylesheet) shown with the draft.
// The admin page sends { section, path, files, blobs } with postMessage whenever something changes;
// blobs maps the paths of files picked but not yet published to their in-browser URLs.
import { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BookPages, PhoneScreen, CameraView, MusicPanel, AchievementsView, NameTag, bookLayout, defaultBreaks, CONTACT_LOOK, ComputerView } from '../App.jsx'
import { CERTS } from '../MacOS.jsx'
import { SKILL_ICONS, SKILL_GROUPS } from '../skillIcons'
import { PROJECTS } from '../projects'
import ORIGINAL_AWARDS from '../content/awards.json'
import RECTS from './frames.json'
import '../styles.css'
import '../ui/ui.css'
import './preview.css'

const PHOTO_URLS = Object.fromEntries(Object.entries(import.meta.glob('../photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true, query: '?url', import: 'default' })).map(([f, u]) => [f.replace(/^.*\//, ''), u]))
const noop = () => {}
const PHONE = new URLSearchParams(location.search).get('m') === 'phone'
const fill = (arr, list) => { arr.splice(0, arr.length, ...list) }
// where the site puts each close-up, measured on the real site at these two sizes (frames.json), and a picture of
// the room at that moment (public/admin/frames) for what's around it: the book's cover, the phone, the camera, the iMac
const MODE = PHONE ? 'phone' : 'laptop', AT = RECTS[MODE] || {}
const Frame = ({ name, style }) => <img className="pv-frame" src={`/admin/frames/${MODE}-${name}.jpg`} alt="" style={style} draggable={false}/>
// an award's spot on the wall goes by its frame number
const certSpot = (a) => {
  const same = ORIGINAL_AWARDS.find((x) => x.frame === a.frame)
  return same && AT[`cert:${same.id}`] ? same.id : ORIGINAL_AWARDS.find((x) => AT[`cert:${x.id}`])?.id
}
// phones show one page of the book at a time; the view moves across when the page turns
function BookPreview({ book, page }) {
  const [side, setSide] = useState(-1), right = PHONE && side === 1 && AT['about-right']
  const rect = right || AT.about
  return <>
    <Frame name={right ? 'about-right' : 'about'}/>
    <BookPages key="book" book={book} page={page} getRect={() => rect} onClose={noop} setSide={setSide}/>
  </>
}

// swap every file path that's only in the draft for its in-browser URL
const withBlobs = (v, blobs) => {
  if (typeof v === 'string') return blobs[v] || v
  if (Array.isArray(v)) return v.map((x) => withBlobs(x, blobs))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withBlobs(x, blobs)]))
  return v
}

function useSize() {
  const [s, set] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => { const on = () => set({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  return s
}
function MacPreview({ target, getRect }) {
  const key = JSON.stringify(target)
  useEffect(() => {
    if (!target) return
    window.__macOpen = { ...target, at: Date.now() }
    window.dispatchEvent(new CustomEvent('mac-open', { detail: target }))
  }, [key])
  return <ComputerView key="computer" getRect={getRect} onClose={noop}/>
}

// the name tag as a visitor first sees it: big in the middle, then it moves to the corner
function Intro({ profile }) {
  const [phase, setPhase] = useState('center'), [run, setRun] = useState(0)
  useEffect(() => { setPhase('center'); const t = setTimeout(() => setPhase('corner'), 1600); return () => clearTimeout(t) }, [run])
  return <div className="pv-room">
    <NameTag key={run} phase={phase} profile={profile}/>
    <button className="pv-replay" onClick={() => setRun((n) => n + 1)}>Replay intro</button>
  </div>
}

function Preview({ msg }) {
  const { w, h } = useSize()
  const { section, path = [], files: raw = {}, blobs = {} } = msg
  const files = useMemo(() => withBlobs(raw, blobs), [raw, blobs])
  const get = (n) => files[`${n}.json`]
  const i = typeof path[0] === 'number' ? path[0] : 0
  switch (section) {
    case 'book': {
      const book = get('book')
      // open on the page that has what's being edited
      let page = 1
      if (path[0] === 'chapters' && typeof path[1] === 'number') {
        const L = bookLayout(defaultBreaks(book), book), ei = path[2] === 'entries' && typeof path[3] === 'number' ? path[3] : null
        const n = L.pages.findIndex((pg) => pg.kind === 'chapter' && pg.ci === path[1] && (ei == null ? pg.first : pg.entries.includes(ei)))
        if (n >= 0) page = n
      } else if (path[0] === 'end') page = 99
      else if (path[0] === 'intro' && /^sketch/.test(path[1] || '')) page = 0
      return <BookPreview book={book} page={page}/>
    }
    case 'contacts': {
      const list = get('contacts').map((c) => ({ ...c, ...(CONTACT_LOOK[c.app] || { tile: '#3a3a3c', icon: null }) }))
      return <><Frame name="contact"/><PhoneScreen key="phone" contacts={list} getRect={() => AT.contact} onClose={noop}/></>
    }
    case 'photos': {
      const list = raw['photos.json'].filter((p) => p.file)
      const photos = list.map((p) => blobs[p.file] || PHOTO_URLS[p.file] || ''), info = list.map((p) => (p.caption ? [p.caption, p.when || '', p.focus, p.mirror] : null))
      return <><Frame name="photos"/><CameraView key="camera" photos={photos} info={info} start={Math.min(i, Math.max(0, photos.length - 1))} getRect={() => AT.photos} onClose={noop}/></>
    }
    case 'songs': return <><Frame name="music"/><MusicPanel key="music" songs={get('songs')} onClose={noop} onMusic={noop}/></>
    case 'awards': {
      const awards = get('awards'), a = awards[i] || awards[0]
      if (!a) return <p className="pv-empty">No awards yet</p>
      const spot = certSpot(a), r = spot && AT[`cert:${spot}`], rect = r && { ...r, id: a.id }
      if (!rect) return <p className="pv-empty">No preview for this frame yet</p>
      return <>
        <Frame name={`cert-${spot}`}/>
        {/* the certificate's picture on the wall: the draft's, laid exactly over the one in the photo */}
        {a.image && <img className="pv-cert" src={a.image} alt="" style={{ left: r.left, top: r.top, width: r.width, height: r.height }}/>}
        <AchievementsView key={a.id} awards={awards} certId={a.id} getRect={() => rect} onNext={noop} onPrev={noop} onBack={noop}/>
      </>
    }
    case 'projects': case 'skills': case 'certifications': {
      // the computer, as on the site: the real desktop (Finder, Projects, Notes), clickable, with the draft's data
      fill(PROJECTS, get('projects').map((p, k) => ({ ...p, links: p.links || {}, fig: String(k + 1).padStart(2, '0') })))
      fill(CERTS, get('certifications').map((c) => ({ ...c, id: c.credentialId })))
      const sk = get('skills'); fill(SKILL_GROUPS, sk.groups.map((g) => [g.name, g.skills])); Object.assign(SKILL_ICONS, sk.icons || {})
      // open what's being edited, the way Nate's "take me to" does: a project's page, or the Skills / Certifications note
      const target = section === 'skills' ? { note: 'skills' } : section === 'certifications' ? { note: 'certs' } : typeof path[0] === 'number' && PROJECTS[path[0]]?.id ? { project: PROJECTS[path[0]].id } : null
      return <><Frame name="projects"/><MacPreview target={target} getRect={() => AT.projects}/></>
    }
    case 'profile': return <Intro profile={get('profile')}/>
    default: return <p className="pv-empty">Pick something to edit to see it here</p>
  }
}

function App() {
  const [msg, setMsg] = useState(null)
  useEffect(() => {
    const on = (e) => { if (e.origin === location.origin && e.data?.type === 'preview') setMsg(e.data) }
    window.addEventListener('message', on)
    window.parent?.postMessage({ type: 'preview-ready' }, location.origin)
    return () => window.removeEventListener('message', on)
  }, [])
  return <div className={`pv pv-is-${msg?.section || 'none'}`}>{msg ? <Preview msg={msg}/> : <p className="pv-empty">Loading…</p>}</div>
}
createRoot(document.getElementById('root')).render(<App/>)
