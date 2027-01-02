import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import OfficeScene from './OfficeScene'
import Loader from './Loader'
import { viewW, viewH, phoneLandscape, setPortraitLock, isLocked } from './orientation'
import { ACHIEVEMENTS } from './achievements'
const AWARD_LIST = ACHIEVEMENTS
import { DesktopOS, MAC_DOCK } from './MacOS'
import { RESUME_URL, RESUME_VIEW, RESUME_DOWNLOAD, RESUME_NAME, loadResume } from './resume'
import { PLACES as NATE_PLACES } from './nate/places'
import { describeScreen } from './nate/screen'
import NateTour from './nate/NateTour'
import { isTouch, BarCtx, BAR_H, useSize, useView } from './ui/hooks'
import { systemHour } from './ui/time'
import { SPOTS, FUN_SPOTS, barName } from './ui/spots'
import { TimeSlider } from './ui/panels'
import { cardSpot, LaptopDock, PhoneDock, CloseUpBar, CornerBar, BarName, Count } from './ui/Dock'
import { NateCue } from './ui/Cues'
import { NateTip, Hint, tipSeen } from './ui/NateTip'
import { NateParty } from './ui/NateParty'
import { WalkCard, ModeChoice } from './ui/Walkthrough'
import { TossBar } from './ui/Toss'
import { AiIcon } from './ui/NateMark'
import { Left, Right, Download, Out, Zoom, Rotate, Back, Play, Pause, Next, Globe, Chevron, Grid, Expand, Code } from './ui/icons'

import PROFILE from './content/profile.json'
const SITE_PROFILE = PROFILE
import { PROJECTS } from './projects'
import BOOK from './content/book.json'
import CONTACT_DATA from './content/contacts.json'
import SONG_DATA from './content/songs.json'
import PHOTO_DATA from './content/photos.json'


// Name intro: pops up large in the middle, then settles into its corner (laptop: bottom left, phones: top left).
function NameTag({ phase, profile: PROFILE = SITE_PROFILE }) {
  const CITIES = PROFILE.cities
  // The name is drawn at its big size (so it stays sharp) and scaled down into the corner.
  // A hidden copy at corner size holds the layout. The move to the corner is one eased transform.
  const holderRef = useRef(null), bigRef = useRef(null)
  const [geo, setGeo] = useState(null)
  useLayoutEffect(() => {
    const measure = () => {
      const holder = holderRef.current, big = bigRef.current; if (!holder || !big) return
      const wrap = holder.parentElement
      const left = wrap.offsetLeft + holder.offsetLeft, top = wrap.offsetTop + holder.offsetTop
      const W = big.offsetWidth, H = big.offsetHeight
      // scale from the two font sizes, not the measured widths: widths measured while the web font was
      // still loading (one copy in the fallback font, one in Inter Tight) gave a wrong, too-small scale
      const k = parseFloat(getComputedStyle(holder).fontSize) / parseFloat(getComputedStyle(big).fontSize)
      setGeo({ k, x: viewW() / 2 - W / 2 - left, y: viewH() / 2 - H / 2 - top })
    }
    measure()
    document.fonts?.ready.then(measure) // the web font changes the width once it loads
    document.fonts?.load?.("800 22px 'Inter Tight'").then(measure).catch(() => {})
    const ro = new ResizeObserver(measure); if (holderRef.current) ro.observe(holderRef.current)
    window.addEventListener('resize', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure) }
  }, [])
  const inCenter = phase === 'center'
  // where I'm based: Bengaluru and Gurugram take turns every 10 seconds
  const [city, setCity] = useState(0)
  useEffect(() => { const t = window.setInterval(() => setCity((c) => (c + 1) % CITIES.length), 10000); return () => window.clearInterval(t) }, [])
  const fontSize = Math.min(128, Math.max(46, viewW() * .09))
  return <>
    <AnimatePresence>
      {inCenter && <motion.div key="scrim" className="name-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .9 } }} transition={{ duration: .6 }}/>}
    </AnimatePresence>
    <div className="name-tag">
      <h1 ref={holderRef} className="name-holder" aria-hidden="true">{PROFILE.name}</h1>
      <motion.h1 ref={bigRef} className="name-big" style={{ fontSize, transformOrigin: '0 0' }}
        initial={geo ? { x: geo.x, y: geo.y, scale: 1, opacity: 0 } : { opacity: 0 }}
        animate={!geo ? { opacity: 0 } : inCenter ? { x: geo.x, y: geo.y, scale: 1, opacity: 1 } : { x: 0, y: 0, scale: geo.k, opacity: 1 }}
        transition={inCenter ? { opacity: { duration: .6 }, default: { duration: 0 } } : { duration: 1.15, ease: [.65, 0, .35, 1] }}>{PROFILE.name}</motion.h1>
      <motion.p initial={{ opacity: 0, y: 4 }} animate={inCenter ? { opacity: 0, y: 4 } : { opacity: 1, y: 0 }} transition={{ delay: inCenter ? 0 : 1.1, duration: .45 }}>{PROFILE.role}, <span className="nt-city"><AnimatePresence mode="wait" initial={false}><motion.span key={CITIES[city]} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .35 }}>{CITIES[city]}</motion.span></AnimatePresence></span></motion.p>
    </div>
  </>
}

// Nate being pulled in from the edge, as a drop of water: the body clings to the edge, a neck forms and thins,
// and his head (the bubble) swells at the end of it. d is how far the finger is from the edge.
function NateDrop({ side, d, y }) {
  const L = Math.max(24, d + 26), t = clampN((L - 58) / 64, 0, 1)
  const r = Math.min(26, L * .62), hx = Math.max(r * .4, L - r), cy = 32
  const base = 2 * r + (34 - 2 * r) * t, neck = 2 * r + (9 - 2 * r) * Math.min(1, t * 1.25), mx = Math.max(2, (hx - r * .5) * .55)
  const path = `M0 ${cy - base / 2} C${mx * .5} ${cy - base / 2} ${mx * .6} ${cy - neck / 2} ${mx} ${cy - neck / 2} C${(mx + hx) / 2} ${cy - neck / 2} ${hx - r * .7} ${cy - r} ${hx} ${cy - r} A${r} ${r} 0 1 1 ${hx} ${cy + r} C${hx - r * .7} ${cy + r} ${(mx + hx) / 2} ${cy + neck / 2} ${mx} ${cy + neck / 2} C${mx * .6} ${cy + neck / 2} ${mx * .5} ${cy + base / 2} 0 ${cy + base / 2} Z`
  const w = L + 40
  return <div className={`nate-drop is-${side}`} style={{ top: y - 6, width: w }} aria-hidden="true">
    <svg viewBox={`0 0 ${w} 64`} width={w} height="64" style={side === 'right' ? { transform: 'scaleX(-1)' } : undefined}>
      <path d={path} fill="#e2673f" stroke="#fff" strokeWidth="3" strokeLinejoin="round"/>
      {/* the way he's coming: an arrow just ahead of him, fading as he's about to pop free */}
      <path d={`M${L + 10} ${cy - 7}l7 7-7 7`} fill="none" stroke="#e2673f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity={Math.max(0, 1 - t * 1.1)}/>
    </svg>
    <span className="nate-drop-face" style={side === 'left' ? { left: hx - 13, transform: `scale(${r / 26})` } : { right: hx - 13, transform: `scale(${r / 26})` }}><AiIcon size={26}/></span>
  </div>
}
// Nate: Sameer's assistant. The App holds the conversation (it survives closing the panel) and what Nate
// can do (describe the screen, walk you somewhere, the tour); the panel just shows it.
const NateCtx = createContext(null)
// Where an answer's sources live: skills → the Skills note on the computer, a project → its page,
// an award → its certificate, anything else → its place in the room.
const PROJECT_NAMES = Object.fromEntries(PROJECTS.map((p) => [p.id, p.name || p.title]))
function nateTarget(cites = []) {
  for (const c of cites || []) {
    const id = c.id || ''
    if (id.startsWith('skills-')) return { place: 'projects', open: { note: 'skills' }, label: 'Skills' }
    const pm = id.match(/^proj-(.+?)(?:-how|-paper|-\d+)?$/)
    if (pm) { const pid = pm[1] === 'ieee' ? 'geospatial-segmentation' : pm[1]; return PROJECT_NAMES[pid] ? { place: 'projects', open: { project: pid }, label: PROJECT_NAMES[pid] } : { place: 'projects' } }
    if (id.startsWith('award-')) { const cert = id.slice(6); return { place: 'achievements', open: { cert }, label: ACHIEVEMENTS.find((x) => x.id === cert)?.title || 'Achievements' } }
    if (c.place && NATE_PLACES[c.place]) return { place: c.place }
  }
  return null
}
// while Nate's chat is open (or a text field has focus) the keyboard is his: close-ups ignore it
const natesKeys = (e) => document.body.classList.contains('nate-open') || !!e.target?.closest?.('input,textarea,[contenteditable="true"]')
const HoldIcon = () => <svg className="nate-hold-ico" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="9" r="3.2"/><circle cx="12" cy="9" r="7" strokeDasharray="3 3"/><path d="M12 13v8"/></svg>
// Nate, the cursor buddy. A small orange dot rides beside the pointer (phones: it rests at the screen's right
// edge). Press N (phones: tap the dot, or press and hold anywhere on the room) and a pill opens to ask him
// something. He answers in a box; when the answer is about a place in the room that's on screen, the dot
// flies there and rings it. He only explains: getting there is up to the visitor.
const NATE_PILL_ASKS = ['What does he do?', 'What’s on my screen?', 'How do I contact him?']
// inside a close-up: what it is, and questions about it
const NATE_CLOSEUP = {
  projects: { label: 'Projects', asks: ['Which project should I start with?', 'What does he build with?', 'What’s on my screen?'] },
  about: { label: 'About me', asks: ['Sum up this page', 'Where does he work now?', 'What did he study?'] },
  achievements: { label: 'Achievements', asks: ['What has he won?', 'What’s this one for?', 'Which hackathons did he do?'] },
  resume: { label: 'Résumé', asks: ['Sum up his résumé', 'What’s his current role?', 'What are his main skills?'] },
  contact: { label: 'Contact', asks: ['How do I reach him?', 'Where is he based?', 'What does he do?'] },
  photos: { label: 'Photos', asks: ['What’s in this photo?', 'Where was this taken?', 'Does he shoot often?'] },
  music: { label: 'Song picks', asks: ['What music does he like?', 'Tell me about this song', 'What does he do?'] },
  pets: { label: 'Rio & Bruno', asks: ['Who are Rio and Bruno?', 'What breed are they?', 'What does he do?'] },
}
// asked from a cue in the room ("Ask me about it"): questions about that thing, without having opened it
const NATE_ROOM = {
  projects: { label: 'Projects', asks: ['Which project should I start with?', 'What does he build with?'] },
  about: { label: 'About me', asks: ['Where does he work now?', 'What did he study?'] },
  achievements: { label: 'Achievements', asks: ['What has he won?', 'Which hackathons did he do?'] },
  resume: { label: 'Résumé', asks: ['What’s his current role?', 'What are his main skills?'] },
  contact: { label: 'Contact', asks: ['How do I reach him?', 'Where is he based?'] },
  photos: { label: 'Photos', asks: ['What does he shoot?', 'Does he shoot often?'] },
  music: { label: 'Song picks', asks: ['What music does he like?', 'What does he do?'] },
  pets: { label: 'Rio & Bruno', asks: ['Who are Rio and Bruno?', 'What breed are they?'] },
}
const HOLD_MS = 550
// Paper toss: what Nate says (his bubble pops up by the bin). Picked at random so it doesn't repeat itself.
const pick = (a) => a[Math.floor(Math.random() * a.length)]
function tossLine(d) {
  if (d.pickup) return pick(['Paper toss? I like it.', 'The bin is by the plant. No pressure.', 'Let’s see that arm.'])
  if (d.done) return d.count === 5 ? 'Five for five. Legend.' : d.count >= 3 ? `${d.count} of 5. Not bad at all.` : d.count ? `${d.count} of 5. Warm-up round?` : '0 of 5. The bin wins this one.'
  if (d.made) return pick(d.count > 1 ? ['Swish!', 'Nothing but bin.', 'Clean.', 'And another one.'] : ['Swish!', 'Nothing but bin.', 'Clean. Sameer would be proud.'])
  if (d.close) return pick(['Ooh, so close!', 'Rim and out. Painful.', 'Almost had it.'])
  if (d.miss) return pick(['Paper 1, you 0.', 'The floor says thanks.', 'Not quite. Again?'])
  return null
}

// Paper toss score: shows from the first throw until the round resets. Laptops: beside the bottom bar, where the
// Nate button used to be. Phones: the top row, at the right end (level with the name).
// A hand-drawn loop round a box: one pen stroke that goes a little more than once around, slightly wobbly, drawn
// in as if by hand. Used for the how-to steps (blue) and for what an answer points at in the room (orange).
function loopPath(w, h, seed = 1) {
  const cx = w / 2, cy = h / 2, rx = w / 2, ry = h / 2, n = 72, turns = 1.14, a0 = -2.1
  const rnd = (k) => Math.sin(k * 12.9898 + seed * 78.233) * .5 + .5
  const ph1 = rnd(1) * 6.28, ph2 = rnd(2) * 6.28
  let d = ''
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + t * turns * Math.PI * 2
    // a pen never quite closes a circle: it wobbles a little and the second pass sits just outside the first
    const wob = 1 + .035 * Math.sin(3 * a + ph1) + .02 * Math.sin(5 * a + ph2) + .05 * Math.max(0, t - .82) / .18
    const x = cx + Math.cos(a) * rx * wob, y = cy + Math.sin(a) * ry * wob
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
  }
  return d
}
function HandLoop({ x, y, w, h, color, pad = 10, drawKey, delay = 0 }) {
  // round things (a spot in the room) get a circle; buttons get an oval that hugs them
  const W = w + pad * 2, H = h + pad * 2, m = 8
  const d = useMemo(() => loopPath(W, H, (drawKey || 0) + 3), [W, H, drawKey])
  return <svg className="nate-loop" aria-hidden="true" width={W + m * 2} height={H + m * 2} viewBox={`${-m} ${-m} ${W + m * 2} ${H + m * 2}`}
    style={{ left: x - pad - m, top: y - pad - m, '--loop': color }}>
    <path key={drawKey} d={d} pathLength="1" className="nate-loop-glow" style={{ animationDelay: `${delay}s` }}/>
    <path key={`s${drawKey}`} d={d} pathLength="1" className="nate-loop-stroke" style={{ animationDelay: `${delay}s` }}/>
  </svg>
}
// Steps with no button to circle get a sketch instead, drawn the same way: a swipe arrow across the room ("drag to
// look around") or the arrow keys
const wob = (x, y, k) => [x + Math.sin(k * 7.1) * 1.2, y + Math.cos(k * 5.3) * 1.2].map((v) => v.toFixed(1)).join(' ')
const keyPath = (x, y, s, k) => `M${wob(x + 6, y, k)} L${wob(x + s - 6, y, k + 1)} Q${x + s} ${y} ${wob(x + s, y + 6, k + 2)} L${wob(x + s, y + s - 6, k + 3)} Q${x + s} ${y + s} ${wob(x + s - 6, y + s, k + 4)} L${wob(x + 6, y + s, k + 5)} Q${x} ${y + s} ${wob(x, y + s - 6, k + 6)} L${wob(x, y + 6, k + 7)} Q${x} ${y} ${wob(x + 7, y - .5, k + 8)}`
function HandSketch({ kind, x, y, w, h, color, drawKey }) {
  const paths = kind === 'keys'
    ? (() => { const s = 38, g = 8, x0 = (w - (s * 3 + g * 2)) / 2, y0 = (h - (s * 2 + g)) / 2
      const keys = [[x0 + s + g, y0], [x0, y0 + s + g], [x0 + s + g, y0 + s + g], [x0 + (s + g) * 2, y0 + s + g]]
      const arrows = [[0, -1], [-1, 0], [0, 1], [1, 0]]
      return keys.flatMap(([kx, ky], i) => { const cx = kx + s / 2, cy = ky + s / 2, [ax, ay] = arrows[i]
        return [keyPath(kx, ky, s, i * 9), `M${cx - ax * 7} ${cy - ay * 7} L${cx + ax * 7} ${cy + ay * 7} M${cx + ax * 7 - ay * 5 - ax * 5} ${cy + ay * 7 + ax * 5 - ay * 5} L${cx + ax * 7} ${cy + ay * 7} L${cx + ax * 7 + ay * 5 - ax * 5} ${cy + ay * 7 - ax * 5 - ay * 5}`] }) })()
    : [`M8 ${h * .62} Q${w / 2} ${h * .05} ${w - 8} ${h * .62}`, `M22 ${h * .38} L8 ${h * .62} L32 ${h * .74}`, `M${w - 22} ${h * .38} L${w - 8} ${h * .62} L${w - 32} ${h * .74}`]
  return <svg className="nate-loop" aria-hidden="true" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ left: x, top: y, '--loop': color }}>
    {paths.map((d, i) => <g key={`${drawKey}-${i}`}><path d={d} pathLength="1" className="nate-loop-glow" style={{ animationDelay: `${i * .06}s` }}/><path d={d} pathLength="1" className="nate-loop-stroke" style={{ animationDelay: `${i * .06}s` }}/></g>)}
  </svg>
}

// What Nate can point at: the controls on screen right now, each with a short id. The list goes with every
// question; for a how-to, his steps name these ids and the site highlights the matching control.
const NATE_UI = { map: new Map() }
const NATE_UI_SEL = 'button, a[href], [role="button"], input, .joystick'
const hiddenEl = (el) => !!el.closest('[inert]') // (inside a closed panel)
function uiMap() {
  const W = window.innerWidth, H = window.innerHeight, out = [], map = new Map()
  let n = 0
  for (const el of document.querySelectorAll(NATE_UI_SEL)) {
    if (el.closest('.nate-buddy')) continue
    if (hiddenEl(el)) continue
    const cue = el.closest('.cue')
    const r = el.getBoundingClientRect()
    if (r.width < 4 || r.height < 4 || r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H || r.width * r.height > W * H * .5) continue
    const cs = window.getComputedStyle(el)
    if (cs.visibility === 'hidden' || +cs.opacity < .05) continue
    const label = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 70)
    if (!label) continue
    const cy = r.top + r.height / 2, cx = r.left + r.width / 2
    const where = `${cy < H / 3 ? 'top' : cy > H * 2 / 3 ? 'bottom' : 'middle'} ${cx < W / 3 ? 'left' : cx > W * 2 / 3 ? 'right' : 'centre'}`
    const kind = cue && el.matches('.cue-row') ? 'hint card (click to expand)' : el.matches('.joystick') ? 'joystick' : el.tagName === 'A' ? 'link' : el.tagName === 'INPUT' ? 'field' : 'button'
    const id = `u${++n}`
    map.set(id, el); out.push({ id, label, kind, where })
    if (n >= 45) break
  }
  // controls that aren't on screen yet but come up after an earlier step (a place in the Work or Life list once
  // that list is open, INTERACT once you've arrived): listed too, so a how-to can point at each step's real
  // control; the step finds it on screen when it appears
  const shown = out.map((u) => u.label), has = (re) => shown.some((l) => re.test(l))
  const find = (sel, label) => () => [...document.querySelectorAll(sel)].find((b) => !hiddenEl(b) && b.innerText.replace(/^–/, '').trim() === label) || null
  const pill = (name) => find('.pm .lb, .pd-nav .bt, .pd-tabs .bt', name), menu = () => document.querySelector('.pd .pd-menu')
  const later = [], phoneMenu = !!document.querySelector('.pd.is-joystick')
  const listed = (list, name) => list.forEach((p) => { const l = barName(p); if (!shown.includes(l)) later.push(phoneMenu
    ? [`${l} (in the menu: tap the menu button first${name === 'Work' ? '' : `, then ${name}`})`, find('.big', l), () => pill(name)() || menu()]
    : [`${l} (in the ${name} list: ${document.querySelector('.pd') ? 'tap' : 'click'} ${name} first)`, find('.big', l), pill(name)]) })
  if (phoneMenu || has(/^Work$/)) listed(SPOTS, 'Work')
  if (phoneMenu || has(/^Life$/)) listed(FUN_SPOTS, 'Life')
  if (phoneMenu && !has(/^Settings$/)) ['Instructions', 'Settings'].forEach((l) => later.push([`${l} (in the menu: tap the menu button first)`, pill(l), menu]))
  const go = () => [...document.querySelectorAll('.dk-go, .pd-go, .pd-interact')].find((b) => !hiddenEl(b) && !b.disabled) || null
  const back = () => [...document.querySelectorAll('.dk-back, .pd-back')].find((b) => !hiddenEl(b) && b.getBoundingClientRect().width > 0) || null
  if (!has(/^interact/i) && !has(/^Back$/)) later.push(['INTERACT (shows once you reach a place)', go])
  if (!has(/^Back$/)) later.push(['Back (shows once a place is open)', back])
  later.forEach(([label, find, opens], i) => { const id = `l${i + 1}`; map.set(id, { find, opens }); out.push({ id, label, kind: 'button', where: 'appears later' }) })
  NATE_UI.map = map
  return out
}
// a step's control on screen right now (one listed as appearing later is looked for again until it shows)
const uiEl = (target) => { const v = NATE_UI.map.get(target); if (!v) return null; const el = v.find ? v.find() : v; return el && el.isConnected ? el : null }
// …and until it shows, the button that brings it up (Work, Life, the menu)
const uiOpener = (target) => { const el = NATE_UI.map.get(target)?.opens?.(); return el && el.isConnected ? el : null }

// Nate never lands on top of the site's own UI: these are the boxes he steers clear of (cards, cues, bars,
// panels, buttons), read fresh from the page each time he places something
const NATE_AVOID = '.surf, .blk, .pd-go, .name-tag, .joystick, .cert-card, .cert-box, .rotate-back-card'
function uiRects(kb = 0, noStick = false, noCue = false) {
  const W = window.innerWidth, H = window.innerHeight - kb, out = []
  for (const el of document.querySelectorAll(NATE_AVOID)) {
    if (el.closest('.nate-buddy') || hiddenEl(el) || (noStick && el.closest('.joystick')) || (noCue && el.closest('.nc'))) continue
    let r = el.getBoundingClientRect()
    // a phone's bar on its way to a new height counts as already there, so Nate makes room as it grows, not after
    if (el.dataset.h && !isLocked()) r = new DOMRect(r.left, r.bottom - el.dataset.h, r.width, +el.dataset.h)
    if (r.width < 4 || r.height < 4 || r.right <= 0 || r.bottom <= 0 || r.left >= W || r.top >= H) continue
    if (r.width * r.height > W * H * .5) continue // a full-screen layer, not a box
    const cs = window.getComputedStyle(el)
    if (cs.visibility === 'hidden' || +cs.opacity < .05) continue
    out.push(r)
  }
  return out
}
// everything in a box except one element (and what leads to it): for fading the rest around it
function fadeAllBut(root, keep) {
  const out = []
  const walk = (n) => { for (const c of n.children) { if (c === keep) continue; if (keep && c.contains(keep)) walk(c); else out.push(c) } }
  if (root) walk(root)
  return out
}
const clampN = (v, a, b) => Math.max(a, Math.min(b, v))
const hitArea = (a, rs, pad = 8) => rs.reduce((t, r) => t + Math.max(0, Math.min(a.x + a.w, r.right + pad) - Math.max(a.x, r.left - pad)) * Math.max(0, Math.min(a.y + a.h, r.bottom + pad) - Math.max(a.y, r.top - pad)), 0)
// the first spot (in order of preference) that covers nothing; failing that, the one that covers least
function pickSpot(w, h, cands, rs, bottom = 0) {
  const W = window.innerWidth, H = window.innerHeight - bottom
  let best = null
  cands.forEach((c, i) => {
    const x = clampN(c.x, 12, W - w - 12), y = clampN(c.y, 12, H - h - 12)
    const score = hitArea({ x, y, w, h }, rs) + i * 40 + Math.hypot(x - c.x, y - c.y) * 4
    if (!best || score < best.score) best = { x, y, score, i }
  })
  return best
}
// laptop: the answer box grows wider (not taller) with the answer, so it never needs to scroll
const boxWidth = (t = '') => Math.min(window.innerWidth - 32, t.length < 120 ? 320 : t.length < 260 ? 400 : t.length < 420 ? 480 : 560)
// where the press-and-hold ring goes: a little above the finger, so the finger doesn't cover it; near the top of the
// screen, beside it instead (on the side with more room)
const holdSpot = (h) => {
  const top = h.y - 86 - 40 // the ring's middle 86px above the finger
  if (top >= 8) return { left: h.x - 40, top }
  return { left: h.x + (h.x < window.innerWidth / 2 ? 78 : -78) - 40, top: Math.max(8, h.y - 40) }
}
// one motion language for Nate and the bar: everything that slides uses the iPhone keyboard's own curve and pace, so
// the keyboard, his box and the menus move as one; with Reduce Motion on, things fade instead of travelling
const GLIDE_EASE = 'cubic-bezier(.38,.7,.125,1)', GLIDE_MS = 360
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Nate's text boxes. On phones the keyboard's actual text box sits, invisible, along the very top of the screen,
// where the keyboard can never cover it: so Safari has no reason to scroll the page up when the keyboard opens (that
// was the whole site jumping up and back). The box you see shows what's typed, with a caret, and slides up to sit
// just above the keyboard. Laptops get a plain text box.
function TypeField({ inputRef, value, onChange, placeholder, label, readOnly, onEnter, touch }) {
  const id = useId(), shown = useRef(null), [focused, setFocused] = useState(false)
  useLayoutEffect(() => { const el = shown.current; if (el) el.scrollLeft = el.scrollWidth }, [value, focused])
  if (!touch) return <input ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} enterKeyHint="send" autoComplete="off" readOnly={readOnly}/>
  return <>
    {createPortal(<input id={id} ref={inputRef} className="kb-proxy" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} enterKeyHint="send" autoComplete="off" readOnly={readOnly}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter() } }}/>, document.body)}
    <span ref={shown} className={`kb-shown${focused ? ' is-focused' : ''}`} aria-hidden="true" onTouchEnd={(e) => { e.preventDefault(); inputRef.current?.focus({ preventScroll: true }) }} onMouseDown={(e) => { e.preventDefault(); inputRef.current?.focus({ preventScroll: true }) }}>
      {value ? <><span>{value}</span><i className="kb-caret"/></> : <><i className="kb-caret"/><span className="kb-ph">{placeholder}</span></>}
    </span>
  </>
}

function NateBuddy({ locked, onAsk, spotAt, room, hello = null, closeUp = null, onHelloLock, onTour }) {
  const touch = isTouch()
  const closeUpRef = useRef(closeUp); closeUpRef.current = closeUp
  const dot = useRef(null), mouse = useRef({ x: -100, y: -100, seen: false }), pos = useRef(null)
  const input = useRef(null), boxRef = useRef(null), pillRef = useRef(null), root = useRef(null)
  const [mode, setMode] = useState('idle') // idle | hello (once, after the walkthrough) | bubble (phones: popped up where you held) | ask | busy | answer | guide (how-to steps)
  const [bub, setBub] = useState(null) // phones: where the bubble sits
  const fromBub = useRef(null), folding = useRef(false), touch0 = useRef(null) // the box growing out of / folding into the bubble
  const [text, setText] = useState('')
  const [at, setAt] = useState(null) // where the pill sits (laptop: by the cursor; phones: above the keyboard / bar)
  const [ans, setAns] = useState(null) // { q, text, links, error, ring: {x, y, r} | null, anchor: {x, y} }
  const [boxAt, setBoxAt] = useState(null)
  const boxGlide = useRef(false)
  const [tick, setTick] = useState(0) // bumps when something of the site's moved under him
  const [hold, setHold] = useState(null) // phones: the finger, while a press is filling
  const [kb, setKb] = useState(0) // phones: how much of the screen the keyboard covers (0 when it's down)
  const foldNow = useRef(null), minNow = useRef(null) // (fold / minimise, for the tap handler set up before them)
  const [tapHint, setTapHint] = useState(null) // phones: 'press and hold to close', after a tap while he's up
  const modeRef = useRef(mode); modeRef.current = mode
  const ansRef = useRef(ans); ansRef.current = ans
  // minimised: the answer card folded into the bubble with the conversation kept, so tapping him brings it back
  const parked = useRef(false)
  const hlRef = useRef(null)

  // busy with you in any way: he isn't giving the room's cues as well (phones: waiting in his bubble doesn't count)
  useEffect(() => { document.body.classList.toggle('nate-busy', mode !== 'idle' && mode !== 'bubble'); return () => document.body.classList.remove('nate-busy') }, [mode])
  const [about, setAbout] = useState(null) // what he was asked about from its cue
  useEffect(() => { if (mode === 'idle') setAbout(null) }, [mode])
  // while he's being asked, the keyboard is his (the room and close-ups ignore it)
  useEffect(() => { const on = mode === 'ask' || mode === 'busy'; document.body.classList.toggle('nate-open', on); return () => document.body.classList.remove('nate-open') }, [mode])
  useEffect(() => { if (locked) { setMode((m) => (m === 'hello' ? m : 'idle')); setAns(null) } }, [locked])
  const asking = () => modeRef.current === 'hello' && helloNow.current?.kind === 'start'
  // after Start exploring: he floats up once, says how to call him, and goes after 3 s
  const helloRef = useRef(null)
  // while his end-of-walkthrough "Need me? Press N" is up, the room doesn't walk (arrow keys / WASD)
  // the "Need me?" hello after the walkthrough: until it's gone, the site isn't open yet (no walking, the bar greyed out)
  const lockRef = useRef(onHelloLock); lockRef.current = onHelloLock
  const lockOn = useRef(false)
  // (it only reports the change: the site locks the bar itself from Start exploring until this hello first shows)
  useEffect(() => { const on = mode === 'hello' && hello?.kind === 'end'; if (on !== lockOn.current) { lockOn.current = on; lockRef.current?.(on) } document.body.classList.toggle('nate-hello-lock', on); return () => document.body.classList.remove('nate-hello-lock') }, [mode, hello])
  // a game comment by the bin always comes up from below it; the hellos come from the top on phones
  const helloFromTop = touch && !(hello?.kind === 'say' && hello?.at)
  const [helloAt, setHelloAt] = useState(null)
  useEffect(() => {
    if (!hello?.n) return undefined
    if (hello.kind === 'say' && modeRef.current !== 'idle' && modeRef.current !== 'hello') return undefined // he's busy talking with you
    setHelloAt(null); setMode('hello')
    if (hello.kind === 'start') return undefined // (the first hello waits for an answer: Skip, or Show me around)
    const t = window.setTimeout(() => setMode((m) => (m === 'hello' ? 'idle' : m)), hello.kind === 'skip' ? 6000 : hello.kind === 'say' ? (hello.ms || (hello.long ? 4000 : 3400)) : touch ? 3400 : 2800)
    return () => window.clearTimeout(t)
  }, [hello])

  const open = useCallback(() => {
    if (locked) return
    setAt(null); setAns(null); setText(''); setMode('ask')
  }, [locked])
  useEffect(() => { const on = (e) => { setAbout(e.detail); open() }; window.addEventListener('nate-ask', on); return () => window.removeEventListener('nate-ask', on) }, [open])
  const close = useCallback(() => { parked.current = false; setMode('idle'); setAns(null); setText(''); moved.current = false }, [])
  // dragging: the phone bubble, and the laptop pill. A press that doesn't travel stays a plain tap / click.
  const moved = useRef(false) // the pill was put somewhere by hand: leave it there
  const [dragging, setDragging] = useState(false)
  const dragEndAt = useRef(0), tapAt = useRef(0)
  const drag = (e, from, size, onMove, onTap, onDrop) => {
    if (e.button > 0) return
    const sx = e.clientX, sy = e.clientY, el = e.currentTarget
    let live = false
    const trail = [] // the last few moves, for how fast it was going when let go (a flick)
    const mv = (ev) => {
      trail.push({ x: ev.clientX, y: ev.clientY, t: performance.now() }); if (trail.length > 6) trail.shift()
      const dx = ev.clientX - sx, dy = ev.clientY - sy
      if (!live && Math.hypot(dx, dy) < 6) return
      if (!live) { live = true; setDragging(true); try { el.setPointerCapture(e.pointerId) } catch { /* fine */ } }
      ev.preventDefault()
      onMove({ x: size.loose ? clampN(from.x + dx, 14 - size.w, window.innerWidth - 14) : clampN(from.x + dx, 8, window.innerWidth - size.w - 8), y: clampN(from.y + dy, 8, window.innerHeight - size.h - 8) })
    }
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      setDragging(false); if (live) dragEndAt.current = performance.now()
      if (!live) { onTap?.(); return }
      const now = performance.now(), recent = trail.filter((p) => now - p.t < 90), a = recent[0], b = recent[recent.length - 1]
      const dt = a && b ? Math.max(16, b.t - a.t) : 0
      onDrop?.(dt ? { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt } : { vx: 0, vy: 0 })
    }
    window.addEventListener('pointermove', mv, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }

  // laptop: the dot follows the pointer
  useEffect(() => {
    if (touch) return undefined
    const move = (e) => { if (e.pointerType && e.pointerType !== 'mouse') return; mouse.current = { x: e.clientX, y: e.clientY, seen: true } }
    const leave = () => { mouse.current = { ...mouse.current, seen: false } }
    window.addEventListener('pointermove', move); document.documentElement.addEventListener('pointerleave', leave)
    return () => { window.removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', leave) }
  }, [touch])
  // N opens him and N closes him (Esc closes too). In his box, N is just a letter once you've started typing.
  useEffect(() => {
    const k = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const md = modeRef.current
      if (asking()) return
      if (e.key === 'Escape' && md !== 'idle') { e.preventDefault(); close(); return }
      if (e.key !== 'n' && e.key !== 'N') return
      // in his empty box, a capital N (Shift+N) is a letter, so a question can still start with N
      const mine = e.target === input.current
      if (!mine && e.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return
      if (md === 'ask' || md === 'busy') { if (mine && (input.current.value || e.shiftKey)) return; e.preventDefault(); close(); return }
      e.preventDefault()
      if (md === 'bubble' && parked.current && ansRef.current) { restoreRef.current?.(); return }
      open()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [open, close])
  // laptop: a click anywhere outside him closes him, like Esc (phones: a tap doesn't; pressing and holding again does)
  const helloNow = useRef(hello); helloNow.current = hello
  // the paper put back: his how-to for the game goes with it
  useEffect(() => {
    const on = () => { if (modeRef.current === 'hello' && helloNow.current?.sticky) setMode('idle') }
    // five out of five: whatever he was still saying goes at once, so the one leaping out of the bin is the only Nate
    const five = (e) => { if (e.detail?.count === 5 && modeRef.current === 'hello') setMode('idle') }
    window.addEventListener('paper-quit', on); window.addEventListener('paper-toss', five)
    return () => { window.removeEventListener('paper-quit', on); window.removeEventListener('paper-toss', five) }
  }, [])
  useEffect(() => {
    if (mode === 'idle' || mode === 'bubble' || touch) return undefined
    const down = (e) => {
      if (asking() || (modeRef.current === 'hello' && helloNow.current?.sticky)) return // the paper-toss how-to stays put while you click to turn and aim
      if (!e.target?.closest?.('.nate-pill-wrap, .nate-box, .nate-bubble') && !guideEl.current?.contains(e.target)) close()
    }
    window.addEventListener('pointerdown', down, true)
    return () => window.removeEventListener('pointerdown', down, true)
  }, [mode, close, touch])
  // phones: press and hold anywhere on the room, or anywhere inside a close-up (the book, the computer, the camera…).
  // Inside a close-up a long press belongs to Nate alone: once it fires, whatever the press had started underneath
  // is cancelled (a pointercancel goes to it) and the click its release would make is swallowed.
  useEffect(() => {
    if (!touch) return undefined
    let t = 0, ringT = 0, start = null
    const cancel = (e) => {
      // a quick tap (not on a button) while he's up: the text box folds back into the bubble, the answer card
      // minimises into it (the conversation kept); otherwise a short reminder that holding closes him
      if (e?.type === 'pointerup' && start && t && !start.onControl && (modeRef.current === 'ask' || modeRef.current === 'answer')) {
        if (modeRef.current === 'ask') foldNow.current?.(); else minNow.current?.()
      } else if (e?.type === 'pointerup' && start && t && modeRef.current !== 'idle' && !start.onControl) {
        const p = { x: start.x, y: start.y }
        setTapHint({ ...pickSpot(210, 34, [{ x: p.x - 105, y: p.y - 70 }, { x: p.x - 105, y: p.y + 36 }, { x: p.x - 220, y: p.y - 17 }, { x: p.x + 12, y: p.y - 17 }], uiRects()), k: Date.now() })
      }
      window.clearTimeout(t); window.clearTimeout(ringT); t = 0; start = null; setHold(null)
    }
    // what the press started is called off, and its release does nothing
    const takeOver = (s0) => {
      try { s0.target.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: s0.id, pointerType: 'touch', isPrimary: true, clientX: s0.x, clientY: s0.y })) } catch { /* old browser */ }
      const eat = (ev) => { ev.stopPropagation(); ev.preventDefault() }
      const done = () => { window.removeEventListener('click', eat, true); window.removeEventListener('contextmenu', eat, true) }
      window.addEventListener('click', eat, true); window.addEventListener('contextmenu', eat, true)
      const up = (ev) => { if (ev.pointerId !== s0.id) return; window.removeEventListener('pointerup', up, true); window.setTimeout(done, 350) }
      window.addEventListener('pointerup', up, true)
      window.setTimeout(() => { window.removeEventListener('pointerup', up, true); done() }, 8000)
    }
    // (inside a close-up the ring only starts after 2 s of holding, so ordinary taps and presses on its own
    // controls never set it off; in the room it starts at once)
    const begin = (e) => {
      if (locked || e.__toss || document.documentElement.hasAttribute('data-lock')) return
      const wait = closeUpRef.current ? 2000 : 0
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, target: e.target, onControl: !!e.target?.closest?.('button,a') }
      if (wait) { const s1 = start; ringT = window.setTimeout(() => { if (start === s1) setHold({ x: s1.x, y: s1.y, k: Date.now() }) }, wait) }
      else setHold({ x: start.x, y: start.y, k: Date.now() })
      t = window.setTimeout(() => {
        const s0 = start
        takeOver(s0)
        // he's already up: holding again sends him away
        if (modeRef.current !== 'idle') { t = 0; start = null; setHold(null); navigator.vibrate?.(8); close(); return }
        // he pops up as a small bubble just above the finger, somewhere that covers none of the site's UI
        const f = s0, S = 52, ring = holdSpot(f), rc = { x: ring.left + 40, y: ring.top + 40 }, best = pickSpot(S, S, [
          { x: rc.x - S / 2, y: rc.y - S / 2 }, { x: f.x - S / 2, y: f.y - S - 34 }, { x: f.x - S - 30, y: f.y - S - 20 }, { x: f.x + 30, y: f.y - S - 20 },
          { x: f.x - S - 34, y: f.y - S / 2 }, { x: f.x + 34, y: f.y - S / 2 }, { x: f.x - S / 2, y: f.y + 34 },
        ], uiRects())
        t = 0; start = null; setHold(null); navigator.vibrate?.(12); parked.current = false; setAns(null); setText(''); setBub({ x: best.x, y: best.y, fx: rc.x - best.x - S / 2, fy: rc.y - best.y - S / 2 }); setMode('bubble')
      }, wait + HOLD_MS)
    }
    // the room: after the 3D scene has had its say (a press on the paper is the paper's, not Nate's)
    const down = (e) => { if (e.target?.tagName === 'CANVAS') begin(e) }
    // a close-up: first, before the page's own controls can keep the press to themselves. The site's own bar,
    // cues and text boxes (and sliders, which are held to drag) stay theirs.
    const downIn = (e) => {
      if (!closeUpRef.current || e.target?.tagName === 'CANVAS' || !e.target?.closest) return
      if (e.target.closest('.nate-buddy, .dk, .pd, .pd-go, .cue, .cu-corner, input, textarea, select, [contenteditable="true"], [role="slider"]')) return
      begin(e)
    }
    const move = (e) => { if (start && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel() } // a drag, not a tap
    const up = (e) => { if (!start || e.pointerId === start.id) cancel(e) }
    // phones show their own menu on a long press (copy, save image…): not here
    const menu = (e) => { if (!e.target?.closest?.('input, textarea, [contenteditable="true"]')) e.preventDefault() }
    window.addEventListener('pointerdown', down); window.addEventListener('pointerdown', downIn, true)
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true)
    window.addEventListener('contextmenu', menu)
    return () => {
      cancel(); window.removeEventListener('pointerdown', down); window.removeEventListener('pointerdown', downIn, true)
      window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true)
      window.removeEventListener('contextmenu', menu)
    }
  }, [touch, locked, close])
  useEffect(() => { if (!tapHint) return undefined; const t = window.setTimeout(() => setTapHint(null), 1800); return () => window.clearTimeout(t) }, [tapHint])
  useEffect(() => { if (mode === 'idle') setTapHint(null) }, [mode])
  // phones: the keyboard slides up over the site (the bar goes behind it) and Nate's box slides up with it, sitting
  // just above it. kb is how far up from the bottom the keyboard reaches: measured as where the visible part of the
  // screen ends, so it's right however the browser sizes its viewports.
  useEffect(() => {
    const vv = window.visualViewport; if (!touch || !vv) return undefined
    const on = () => {
      const typing = !!document.activeElement?.matches?.('input,textarea,[contenteditable="true"]')
      const k = Math.round(window.innerHeight - (vv.offsetTop + vv.height))
      setKb(typing && Math.abs((vv.scale || 1) - 1) < .02 && k > 120 ? k : 0)
    }
    const later = () => window.setTimeout(on, 60)
    on(); vv.addEventListener('resize', on); vv.addEventListener('scroll', on)
    window.addEventListener('focusin', later); window.addEventListener('focusout', later)
    return () => { vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on); window.removeEventListener('focusin', later); window.removeEventListener('focusout', later) }
  }, [touch])
  useEffect(() => { if (mode === 'ask') { const t = window.setTimeout(() => input.current?.focus({ preventScroll: true }), 30); return () => window.clearTimeout(t) } return undefined }, [mode])

  // the dot: beside the pointer (phones: at the right edge), or on its way to what he's pointing at
  useEffect(() => {
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const el = dot.current; if (!el) return
      const W = window.innerWidth, H = window.innerHeight, a = ansRef.current, m = mouse.current, md = modeRef.current
      let x = null, y = null, show = !locked
      if (touch && md !== 'guide' && !(md === 'answer' && a?.ring)) show = false
      else if (md === 'answer' && a?.ring) { x = a.ring.x + a.ring.r * .72; y = a.ring.y - a.ring.r * .72 }
      else if (md === 'answer' && a?.anchor) { x = a.anchor.x; y = a.anchor.y }
      else if (md === 'guide') { const g = hlRef.current; if (g) { x = g.x + g.w + 4; y = g.y - 4 } else show = false }
      else if (md === 'ask' || md === 'busy' || md === 'bubble' || md === 'hello') show = false
      else if (touch) show = false // phones: no dot (press and hold calls him)
      else { x = m.x + 16; y = m.y + 18; show = show && m.seen }
      // (only touch the DOM when something changed: a still dot costs nothing)
      const op = x == null || !show ? '0' : '1'
      if (el.style.opacity !== op) el.style.opacity = op
      if (x == null) return
      const p = pos.current || { x, y }, f = md === 'answer' ? .14 : .35
      const nx = p.x + (x - p.x) * f, ny = p.y + (y - p.y) * f
      if (Math.abs(nx - p.x) < .05 && Math.abs(ny - p.y) < .05 && pos.current) return
      p.x = nx; p.y = ny; pos.current = p
      el.style.transform = `translate(${p.x - 7}px, ${p.y - 7}px)`
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [locked, touch])

  const send = async (q) => {
    const v = (q ?? text).trim(); if (!v || mode === 'busy') return
    setText(v); setMode('busy')
    const r = await onAsk(v) || { reply: 'Something went wrong on my end. Try asking again?', error: true }
    let ring = null
    if (room && r.target?.place) {
      const s = spotAt?.(r.target.place)
      if (s) ring = { x: s.x, y: s.y, r: Math.max(26, Math.min(80, window.innerHeight * .24 / Math.max(.8, s.dist))) }
    }
    if (ring && hitArea({ x: ring.x - ring.r, y: ring.y - ring.r, w: ring.r * 2, h: ring.r * 2 }, uiRects(0), 4) > 0) ring = null // (never over the interface)
    const m = mouse.current
    const anchor = touch ? { x: window.innerWidth - 22, y: window.innerHeight * .32 } : { x: m.x + 16, y: m.y + 18 }
    setText('')
    if (r.steps) { startGuide(r.steps, v); return }
    setAns({ q: v, text: r.reply, error: !!r.error, ring, anchor })
    setBoxAt(null); setMode('answer')
  }
  // keep talking: a follow-up asked from the answer box. The box stays where it is and fills in the new answer
  // (he remembers the conversation so far)
  const [follow, setFollow] = useState('')
  const [followBusy, setFollowBusy] = useState(false)
  const followRef = useRef(null)
  useEffect(() => { if (mode !== 'answer' && !(mode === 'bubble' && parked.current)) { setFollow(''); setFollowBusy(false) } }, [mode])
  const sendFollow = async () => {
    const v = follow.trim(); if (!v || followBusy) return
    setFollowBusy(true)
    const r = await onAsk(v) || { reply: 'Something went wrong on my end. Try asking again?', error: true }
    const away = modeRef.current === 'bubble' && parked.current
    if (modeRef.current !== 'answer' && !away) return
    if (r.steps) { parked.current = false; setFollow(''); setFollowBusy(false); startGuide(r.steps, v); return }
    let ring = null
    if (room && r.target?.place) {
      const sp = spotAt?.(r.target.place)
      if (sp) ring = { x: sp.x, y: sp.y, r: Math.max(26, Math.min(80, window.innerHeight * .24 / Math.max(.8, sp.dist))) }
    }
    if (ring && hitArea({ x: ring.x - ring.r, y: ring.y - ring.r, w: ring.r * 2, h: ring.r * 2 }, uiRects(0), 4) > 0) ring = null
    setAns((a) => ({ ...a, q: v, text: r.reply, error: !!r.error, ring: ring || (r.target ? null : a.ring) }))
    setFollow(''); setFollowBusy(false)
    if (away) { setBub((b) => (b ? { ...b, news: true } : b)); return } // (the bubble shows a dot: there's a reply)
    window.setTimeout(() => followRef.current?.focus({ preventScroll: true }), 30)
  }
  // HOW-TO STEPS: he highlights one control at a time (an outline round it) with the step beside it. Using the
  // control itself moves on to the next step; so do Next and Back. Done (or N, Esc, a click elsewhere) ends it.
  const [guide, setGuide] = useState(null) // { q, steps: [{ target, text }], i }
  const [hl, setHl] = useState(null) // the highlighted control's box on screen
  hlRef.current = hl
  const [guideAt, setGuideAt] = useState(null)
  const guideRef = useRef(null), guideEl = useRef(null), atRef = useRef(null)
  // while what he's about to circle is still moving (the menu opening, say) he waits; `lost`: it never turned up
  const [lost, setLost] = useState(false)
  const rise = useRef({ bar: null, y: null, off: 0 }) // phones: the card rides on top of the bar, whatever height that is
  function startGuide(steps, q) { rise.current = { bar: null, y: null, off: 0 }; setGuide({ q, steps, i: 0 }); setGuideAt(null); setHl(null); setLost(false); setMode('guide') }
  const stepTo = useCallback((i) => setGuide((g) => {
    if (!g) return g
    if (i >= g.steps.length) { window.setTimeout(close, 0); return g }
    return { ...g, i: Math.max(0, i) }
  }), [close])
  useEffect(() => { if (mode !== 'guide') { document.body.classList.remove('nate-steps'); setGuide(null); setHl(null); guideEl.current = null } }, [mode])
  // follow the highlighted control around (it may move, open or close)
  useEffect(() => {
    if (mode !== 'guide' || !guide) return undefined
    const st = guide.steps[guide.i]
    guideEl.current = uiEl(st.target)
    setLost(false)
    if (!touch) setGuideAt(null)
    // done in the room itself, or with the keys: a sketch in the middle of the room, the box beside it
    if (st.target === 'room' || st.target === 'keys') {
      // (what's drawn follows what the step says: keys for the keyboard, a swipe for dragging)
      const k = !touch && (st.target === 'keys' || /arrow key|wasd|keyboard|\bkeys?\b/i.test(st.text)) ? 'keys' : 'room'
      // somewhere clear of the site's UI (an open panel, the bar, cues), and it moves if something opens under it
      const place = () => {
        const W = window.innerWidth, H = window.innerHeight, w = k === 'keys' ? 150 : Math.min(320, W * .62), h = k === 'keys' ? 100 : 74
        const box = guideRef.current?.getBoundingClientRect()
        const rs = uiRects(touch ? kb : 0); if (box && box.width) rs.push(box)
        const cands = [[.5, .44], [.5, .32], [.5, .56], [.75, .44], [.25, .44], [.75, .3], [.25, .3], [.75, .58], [.25, .58], [.5, .2], [.5, .68]]
          .map(([fx, fy]) => ({ x: W * fx - w / 2, y: H * fy - h / 2 }))
        const best = pickSpot(w, h, cands, rs, touch ? kb : 0)
        const n = { x: Math.round(best.x), y: Math.round(best.y), w, h, sketch: k }
        setHl((p) => (p && p.sketch === k && Math.abs(p.x - n.x) < 2 && Math.abs(p.y - n.y) < 2 ? p : n))
      }
      place()
      const iv = window.setInterval(place, 400)
      return () => window.clearInterval(iv)
    }
    setHl(null)
    let raf = 0, n = 0, opener = null, was = null, since = 0, shown = false, then = performance.now()
    const began = then
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(50, Math.max(0, now - then)); then = now
      // not on screen yet (a list that isn't open), or it went away: look again now and then; meanwhile the
      // button that brings it up is circled
      if ((!guideEl.current || !guideEl.current.isConnected) && n++ % 10 === 0) { guideEl.current = uiEl(st.target); opener = guideEl.current ? null : uiOpener(st.target) }
      const e = guideEl.current || opener
      const r = e && e.isConnected ? e.getBoundingClientRect() : null
      const pd = touch ? document.querySelector('.pd') : null, bar = pd?.getBoundingClientRect()
      const growing = !!bar && !isLocked() && Math.abs(bar.height - pd.dataset.h) > 1.5
      // phones: the card sits just above the bar and rides up and down with it, frame by frame
      const card = guideRef.current, R = rise.current
      if (touch && card) {
        if (e) R.bar = !!pd && pd.contains(e)
        const ch = card.offsetHeight, over = bar && bar.top - 14 - ch > 12
        const to = R.bar && over ? bar.top - 14 - ch : atRef.current?.y ?? null
        const kind = R.bar && over ? 'bar' : 'spot'
        if (to != null) {
          if (R.y == null) R.off = 0
          else if (R.kind !== kind || (kind === 'spot' && Math.abs(to - R.to) > 2)) R.off = R.y - to // (a new place: glide there)
          R.off *= Math.exp(-dt / 90); if (Math.abs(R.off) < .4 || reducedMotion()) R.off = 0
          if (R.kind !== kind) document.body.classList.toggle('nate-steps', kind === 'bar') // (the joystick steps aside for it)
          R.kind = kind; R.to = to; R.y = to + R.off
          card.style.translate = `0 ${R.y.toFixed(1)}px`
        }
      }
      const ok = r && r.width > 2 && r.height > 2 && !growing
      // his circle waits until the thing has stopped moving, then it's drawn once, in the right place
      const still = ok && was && Math.abs(was.x - r.left) < .6 && Math.abs(was.y - r.top) < .6 && Math.abs(was.w - r.width) < .6
      if (!still) since = now
      was = ok ? { x: r.left, y: r.top, w: r.width } : null
      if (!ok && now - began > 1200) setLost(true)
      if (ok && !shown) { if (now - since < 110) return; shown = true }
      if (!ok) shown = false
      setHl((p) => {
        if (!ok) return p ? null : p
        const n = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), bar: !!pd && pd.contains(e) }
        return p && p.x === n.x && p.y === n.y && p.w === n.w && p.h === n.h ? p : n
      })
    }
    raf = requestAnimationFrame(tick)
    // using the highlighted control (tapping Work, say) moves on to the next step
    const used = (e) => { const c = guideEl.current; if (c && c.matches('button, a[href], [role="button"]') && c.contains(e.target)) {
      // phones: straight on, so the card changes as the menu moves; after the last one he's out of the way at once
      if (touch) { cancelAnimationFrame(raf); setHl(null) }
      window.setTimeout(() => stepTo(guide.i + 1), touch ? 0 : 450)
    } }
    window.addEventListener('click', used, true)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('click', used, true) }
  }, [mode, guide, stepTo, touch])
  // where the step box goes: beside the highlighted control, covering none of the site's other UI
  useLayoutEffect(() => {
    if (mode !== 'guide' || !guide || (!hl && !lost)) return
    const el = guideRef.current; if (!el) return
    const W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight, gap = 16, pad = 6
    const t = hl ? { l: hl.x - pad, t: hl.y - pad, r: hl.x + hl.w + pad, b: hl.y + hl.h + pad } : null
    const rs = uiRects(touch ? kb : 0).filter((r) => !t || !(r.left >= t.l - 1 && r.top >= t.t - 1 && r.right <= t.r + 1 && r.bottom <= t.b + 1))
    if (t) rs.push(new DOMRect(t.l, t.t, t.r - t.l, t.b - t.t))
    const cx = t ? (t.l + t.r) / 2 : W / 2, cy = t ? (t.t + t.b) / 2 : H / 2
    const cands = !t
      ? (touch ? [{ x: 16, y: H * .16 }, { x: 16, y: H * .4 }] : [{ x: W / 2 - w / 2, y: H * .3 - h / 2 }, { x: W / 2 - w / 2, y: H * .5 - h / 2 }])
      : touch
        ? [{ x: 16, y: t.b + gap }, { x: 16, y: t.t - gap - h }, { x: 16, y: 90 }, { x: 16, y: H * .4 }]
        : [{ x: t.r + gap, y: cy - h / 2 }, { x: t.l - gap - w, y: cy - h / 2 }, { x: cx - w / 2, y: t.t - gap - h }, { x: cx - w / 2, y: t.b + gap },
          { x: t.r + gap, y: t.t }, { x: t.l - gap - w, y: t.t }, { x: t.r + gap, y: t.b - h }, { x: t.l - gap - w, y: t.b - h },
          { x: W / 2 - w / 2, y: 24 }, { x: W / 2 - w / 2, y: H * .3 }]
    const bar = touch && hl?.bar ? document.querySelector('.pd')?.getBoundingClientRect() : null
    const best = bar && bar.top - 14 - h > 12 ? { x: 16, y: bar.top - 14 - h } : pickSpot(w, h, cands, rs, touch ? kb : 0)
    let tail = null, tx = 0, ty = 0
    if (t) {
      const { x, y } = best
      if (x >= t.r - 2) { tail = 'left'; ty = clampN(cy - y - 7, 14, h - 28) }
      else if (x + w <= t.l + 2) { tail = 'right'; ty = clampN(cy - y - 7, 14, h - 28) }
      else if (y >= t.b - 2) { tail = 'up'; tx = clampN(cx - x - 7, 14, w - 28) }
      else if (y + h <= t.t + 2) { tail = 'down'; tx = clampN(cx - x - 7, 14, w - 28) }
      if (tail && Math.hypot(clampN(cx, x, x + w) - cx, clampN(cy, y, y + h) - cy) > Math.max(t.r - t.l, t.b - t.t) / 2 + 70) tail = null
    }
    const n = { x: Math.round(best.x), y: Math.round(best.y), tail, tx: Math.round(tx), ty: Math.round(ty) }
    setGuideAt((p) => (p && p.x === n.x && p.y === n.y && p.tail === n.tail && p.tx === n.tx && p.ty === n.ty ? p : n))
  }, [mode, guide, hl, lost, touch, kb, tick])
  atRef.current = guideAt

  // where his hello goes: centred; on a laptop just above the bottom bar (he rises from the bottom), on a phone
  // just under the name at the top (he drops in from the top)
  useLayoutEffect(() => {
    if (mode !== 'hello' || helloAt) return
    const el = helloRef.current; if (!el) return
    const W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight
    // never on top of the site's own UI (cue cards included): the preferred spot first, then step away from it
    const rs = uiRects(), cx = W / 2 - w / 2, cands = []
    if (hello?.kind === 'say' && hello.at) {
      // a comment in the game: just above the bin, else beside / further up
      const ax = clampN(hello.at.x - w / 2, 12, W - w - 12), ay = hello.at.y - h
      for (let k = 0; k < 6; k++) cands.push({ x: ax, y: ay - k * 44 })
      cands.push({ x: ax - w * .7, y: ay }, { x: ax + w * .7, y: ay })
    } else if (touch) {
      const name = document.querySelector('.name-tag')?.getBoundingClientRect()
      const y0 = (name && name.bottom > 0 && name.bottom < H / 2 ? name.bottom : 64) + 18
      for (let k = 0; k < 8; k++) cands.push({ x: cx, y: y0 + k * 46 })
    } else {
      const y0 = H - BAR_H.laptop - 16 - h
      for (let k = 0; k < 10; k++) cands.push({ x: cx, y: y0 - k * 44 })
    }
    const best = pickSpot(w, h, cands, rs)
    setHelloAt({ x: Math.round(best.x), y: Math.round(best.y) })
  })
  // where the pill goes: by the cursor (phones: just above the keyboard, or above the bar), clear of the site's UI
  const side = document.querySelector('.pd.is-buttons') ? 28 : 16 // phones: his text box is exactly as wide as the bar under it (buttons), or lines up with the menu button (joystick)
  const chips = mode === 'ask' && !text
  const ctx = NATE_CLOSEUP[closeUp] || NATE_ROOM[about] || null, asks = ctx ? ctx.asks : NATE_PILL_ASKS
  useLayoutEffect(() => {
    if (mode !== 'ask' && mode !== 'busy') return
    const el = pillRef.current; if (!el) return
    const W = window.innerWidth, H = window.innerHeight, w = el.offsetWidth, h = el.offsetHeight
    if (touch) {
      // slide up from the keyboard (or the bottom) until nothing is underneath
      const rs = uiRects(kb, true), x = side // (the joystick steps away while he's open: its place is free)
      let y = H - kb - 12 - h
      for (let k = 0; k < 8; k++) {
        const hit = rs.filter((r) => hitArea({ x, y, w, h }, [r], 6) > 0)
        if (!hit.length) break
        y = Math.min(...hit.map((r) => r.top)) - 10 - h
      }
      if (folding.current) return // (shrinking back into the bubble: stay exactly where he is)
      const ny = Math.max(12, y), nb = Math.round(H - ny - h) // held by its bottom edge, so a change in height (the
      // questions leaving) grows or shrinks it upward and the text box itself never moves
      if (!at || Math.abs(at.b - nb) > 1) setAt({ x, y: ny, b: nb }) // (it glides there: see pillStyle)
      return
    }
    if (at || moved.current) return // placed once when he opens; it stays put while you type and he thinks
    const m = mouse.current.seen ? mouse.current : { x: W / 2, y: H * .4 }
    const best = pickSpot(w, h, [
      { x: m.x + 16, y: m.y + 14 }, { x: m.x + 16, y: m.y - h - 14 }, { x: m.x - w - 16, y: m.y + 14 }, { x: m.x - w - 16, y: m.y - h - 14 },
      { x: W / 2 - w / 2, y: H * .22 }, { x: W / 2 - w / 2, y: 24 },
    ], uiRects())
    if (!at || Math.abs(at.x - best.x) > 1 || Math.abs(at.y - best.y) > 1) setAt({ x: best.x, y: best.y })
  }, [mode, kb, chips, touch, tick]) // eslint-disable-line react-hooks/exhaustive-deps

  // where the answer box goes: beside the ring (or the dot), on screen and clear of the site's UI and the ring
  useLayoutEffect(() => {
    if (mode !== 'answer' || !ans || !boxRef.current) return
    const W = window.innerWidth, H = window.innerHeight, el = boxRef.current, w = el.offsetWidth, h = el.offsetHeight, gap = 18
    if (touch) {
      if (folding.current) return // (minimising: stay exactly where it is)
      const rs = uiRects(kb, true) // (the joystick steps away here too)
      let y = H - kb - 12 - h
      for (let k = 0; k < 8; k++) {
        const hit = rs.filter((r) => hitArea({ x: 16, y, w, h }, [r], 6) > 0)
        if (!hit.length) break
        y = Math.min(...hit.map((r) => r.top)) - 10 - h
      }
      const b = Math.round(H - Math.max(12, y) - h)
      if (!boxAt || boxAt.b == null || Math.abs(boxAt.b - b) > 1) setBoxAt({ b, tail: null })
      return
    }
    const c = ans.ring || { ...ans.anchor, r: touch ? 10 : 6 }
    const rs = [...uiRects(), new DOMRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2)]
    const cands = touch
      ? [{ x: 16, y: c.y + c.r + gap }, { x: 16, y: c.y - c.r - gap - h }, { x: 16, y: 90 }, { x: 16, y: H * .4 }]
      : [{ x: c.x + c.r + gap, y: c.y - 40 }, { x: c.x - c.r - gap - w, y: c.y - 40 },
        { x: c.x + c.r + gap, y: c.y - h / 2 }, { x: c.x - c.r - gap - w, y: c.y - h / 2 },
        { x: c.x + c.r + gap, y: c.y - h + 40 }, { x: c.x - c.r - gap - w, y: c.y - h + 40 },
        { x: c.x - w / 2, y: c.y + c.r + gap }, { x: c.x - w / 2, y: c.y - c.r - gap - h },
        // nothing free beside it: somewhere clear further off (no tail then)
        { x: W / 2 - w / 2, y: 24 }, { x: 24, y: 24 }, { x: W - w - 24, y: 24 }, { x: 24, y: H / 2 - h / 2 }, { x: W - w - 24, y: H / 2 - h / 2 }]
    const { x, y } = pickSpot(w, h, cands, rs, touch ? kb : 0)
    // the tail points from the side that faces the ring, when it's right beside it
    let tail = null, tx = 0, ty = 0
    if (x >= c.x + c.r - 2) { tail = 'left'; ty = clampN(c.y - y - 7, 18, h - 30) }
    else if (x + w <= c.x - c.r + 2) { tail = 'right'; ty = clampN(c.y - y - 7, 18, h - 30) }
    else if (y >= c.y) { tail = 'up'; tx = clampN(c.x - x - 7, 18, w - 30) }
    else if (y + h <= c.y) { tail = 'down'; tx = clampN(c.x - x - 7, 18, w - 30) }
    if (touch && !ans.ring) tail = null
    if (tail && Math.hypot(clampN(c.x, x, x + w) - c.x, clampN(c.y, y, y + h) - c.y) > c.r + 60) tail = null // too far for a tail
    setBoxAt({ left: x, top: y, tail, tx, ty })
  }, [mode, ans, touch, tick, kb])
  // the site's cues come and go while he's open: if one lands under him, he moves out of its way
  useEffect(() => {
    if (mode === 'idle') return undefined
    const t = window.setInterval(() => {
      if (mode === 'bubble') return
      if (mode === 'hello') { const el = helloRef.current, r = el?.getBoundingClientRect(); if (r && r.left > -1000 && hitArea({ x: r.left, y: r.top, w: r.width, h: r.height }, uiRects(), 2) > 0) setHelloAt(null); return }
      // phones: the pill keeps re-checking its spot, so it slides back down once whatever pushed it up is gone
      if (touch && mode !== 'guide') { setTick((n) => n + 1); return }
      if (moved.current && mode !== 'answer') return // you put him there
      const el = mode === 'answer' ? boxRef.current : mode === 'guide' ? guideRef.current : pillRef.current; if (!el) return
      const r = el.getBoundingClientRect(); if (r.left < -1000) return
      if (hitArea({ x: r.left, y: r.top, w: r.width, h: r.height }, uiRects(touch ? kb : 0), 2) > 0) {
        if (mode !== 'answer' && mode !== 'guide') setAt(null)
        setTick((n) => n + 1)
      }
    }, 450)
    return () => window.clearInterval(t)
  }, [mode, touch, kb])

  // folding back: the box closes in to a circle around his face, then the bubble takes over in that very spot
  const fold = useCallback(() => {
    const el = pillRef.current, face = el?.querySelector('.nate-face')?.getBoundingClientRect(), box = el?.getBoundingClientRect()
    input.current?.blur()
    if (!el || !face || !face.width) { setMode('bubble'); return }
    const cx = face.left + face.width / 2, cy = face.top + face.height / 2
    setBub({ x: Math.round(cx - 26), y: Math.round(cy - 26), fx: 0, fy: 0, quiet: true })
    if (reducedMotion()) { setMode('bubble'); return }
    folding.current = true
    const ox = cx - box.left, oy = cy - box.top, R = Math.hypot(Math.max(ox, box.width - ox), Math.max(oy, box.height - oy)) + 8
    const a = el.animate([{ clipPath: `circle(${R}px at ${ox}px ${oy}px)` }, { clipPath: `circle(26px at ${ox}px ${oy}px)` }], { duration: 380, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' })
    a.onfinish = () => { folding.current = false; setMode((m) => (m === 'ask' ? 'bubble' : m)) }
  }, [])
  // minimise: the card closes in to a circle round his face and the bubble takes over there; the conversation
  // (and any follow-up still on its way) waits in it
  const minimise = useCallback(() => {
    const el = boxRef.current, face = el?.querySelector('.nate-box-head .nate-face')?.getBoundingClientRect(), box = el?.getBoundingClientRect()
    followRef.current?.blur()
    parked.current = true
    const W = window.innerWidth, H = window.innerHeight
    const cx = face?.width ? face.left + face.width / 2 : W - 46, cy = face?.width ? face.top + face.height / 2 : H * .5
    setBub({ x: Math.round(clampN(cx - 26, 8, W - 60)), y: Math.round(clampN(cy - 26, 8, H - 60)), fx: 0, fy: 0, quiet: true })
    if (!el || !face?.width || reducedMotion()) { setMode('bubble'); return }
    folding.current = true
    // softly: the words fade first, his little face swells to the bubble's size, and the card closes in round it,
    // ending as exactly the bubble (orange face in a white ring), which then simply takes its place
    const ox = cx - box.left, oy = cy - box.top, R = Math.hypot(Math.max(ox, box.width - ox), Math.max(oy, box.height - oy)) + 8
    const soft = 'cubic-bezier(.45,0,.15,1)', D = 600, fEl = el.querySelector('.nate-box-head .nate-face'), s = 52 / (face.width || 20)
    fadeAllBut(el, fEl).forEach((n) => n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }))
    el.parentElement?.querySelectorAll(':scope > .nate-loop').forEach((n) => n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' })) // (the ring round what he pointed at)
    fEl?.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 0 #fff' }, { transform: `scale(${s})`, boxShadow: `0 0 0 ${3 / s}px #fff` }], { duration: D, easing: soft, fill: 'forwards' })
    const a = el.animate([{ clipPath: `circle(${R}px at ${ox}px ${oy}px)` }, { clipPath: `circle(29px at ${ox}px ${oy}px)` }], { duration: D, easing: soft, fill: 'forwards' })
    a.onfinish = () => { folding.current = false; setMode((m) => (m === 'answer' ? 'bubble' : m)) }
  }, [])
  // the bubble tapped: back to the minimised conversation if there is one, otherwise a fresh question
  const bubNow = useRef(bub); bubNow.current = bub
  const restore = useCallback(() => {
    const b = bubNow.current
    if (b) fromBub.current = { x: b.x + 26, y: b.y + 26 }
    if (parked.current && ansRef.current) { parked.current = false; setAns((a) => ({ ...a, back: true })); setBoxAt(null); setMode('answer'); return }
    parked.current = false; setAns(null); setAt(null); setMode('ask')
  }, [])
  const restoreRef = useRef(restore); restoreRef.current = restore
  // phones: the bubble can be pushed off either side. More than half off when let go and it tucks away there,
  // leaving a small tab with an arrow at the edge; pulling the tab in draws him out like a drop of water (it
  // stretches from the edge, a neck forms and thins, and he pops free as a bubble that wobbles round)
  const [pull, setPull] = useState(null) // { side, d, y } while the tab is being pulled
  const tuckIfOff = useCallback((v) => {
    const W = window.innerWidth
    const flick = v && Math.abs(v.vx) > .55 && Math.abs(v.vx) > Math.abs(v.vy) * 1.3 ? (v.vx < 0 ? 'left' : 'right') : null
    setBub((b) => {
      if (!b || b.stash) return b
      if (flick) return { ...b, stash: flick, pop: null, quiet: true, tucked: false, fling: flick === 'left' ? b.x + 60 : W - b.x + 8 }
      const side = b.x < -18 ? 'left' : b.x > W - 34 ? 'right' : null
      if (side) return { ...b, stash: side, pop: null, quiet: true, tucked: false, fling: 0 }
      if (b.x < 8 || b.x > W - 60) return { ...b, x: clampN(b.x, 8, W - 60) } // (partly off: back on)
      return b
    })
  }, [])
  const pullTab = (e) => {
    if (e.button > 0 || !bub?.stash) return
    e.preventDefault()
    const side = bub.stash, W = window.innerWidth, H = window.innerHeight, sx = e.clientX, sy = e.clientY, y0 = bub.y
    let popped = false, far = 0
    const edgeD = (x) => (side === 'left' ? x : W - x)
    const mv = (ev) => {
      ev.preventDefault()
      far = Math.max(far, Math.hypot(ev.clientX - sx, ev.clientY - sy))
      const d = Math.max(0, edgeD(ev.clientX)), y = clampN(y0 + ev.clientY - sy, 8, H - 60)
      if (!popped) {
        // close to the edge: the tab just slides up and down it, staying tucked away
        if (d < 40) { setPull(null); setBub((b) => (b.y === y ? b : { ...b, y })); return }
        if (d < 96 && !reducedMotion()) { setPull({ side, d, y }); return }
        popped = true; setPull(null); navigator.vibrate?.(8)
        setBub((b) => ({ ...b, stash: null, quiet: false, news: b.news, pop: side, x: clampN(ev.clientX - 26, 8, W - 60), y: clampN(ev.clientY - 26, 8, H - 60) }))
        return
      }
      setBub((b) => ({ ...b, x: clampN(ev.clientX - 26, -38, W - 14), y: clampN(ev.clientY - 26, 8, H - 60) }))
    }
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      if (popped) { window.setTimeout(tuckIfOff, 0); return }
      setPull(null)
      if (far < 8) { // a tap on the tab: he slides out by himself
        setBub((b) => ({ ...b, stash: null, quiet: false, pop: side, x: side === 'left' ? 12 : W - 64 }))
      }
    }
    window.addEventListener('pointermove', mv, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  // the card growing back out of the bubble, the same way the pill does
  useLayoutEffect(() => {
    const from = fromBub.current, el = boxRef.current
    if (!from || !boxAt || mode !== 'answer' || !el) return
    fromBub.current = null
    const face = el.querySelector('.nate-box-head .nate-face')?.getBoundingClientRect(), box = el.getBoundingClientRect()
    if (!face || !face.width || reducedMotion()) return
    const ox = face.left + face.width / 2 - box.left, oy = face.top + face.height / 2 - box.top
    const R = Math.hypot(Math.max(ox, box.width - ox), Math.max(oy, box.height - oy)) + 8
    const fEl = el.querySelector('.nate-box-head .nate-face'), s = 52 / (face.width || 20)
    el.animate([
      { transform: `translate(${from.x - (box.left + ox)}px, ${from.y - (box.top + oy)}px)`, clipPath: `circle(29px at ${ox}px ${oy}px)` },
      { transform: 'translate(0, 0)', clipPath: `circle(${R}px at ${ox}px ${oy}px)` },
    ], { duration: 540, easing: GLIDE_EASE })
    fEl?.animate([{ transform: `scale(${s})`, boxShadow: `0 0 0 ${3 / s}px #fff` }, { transform: 'scale(1)', boxShadow: '0 0 0 0 #fff' }], { duration: 540, easing: GLIDE_EASE })
    fadeAllBut(el, fEl).forEach((n) => n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200, easing: 'ease-out', fill: 'backwards' }))
  }, [boxAt, mode])
  // phones, card up: a menu opening waits for it to glide out of the way, as it does for the pill
  useEffect(() => { const on = touch && mode === 'answer'; document.body.classList.toggle('nate-card', on); return () => document.body.classList.remove('nate-card') }, [touch, mode])
  foldNow.current = fold; minNow.current = minimise
  // phones: open but left alone for 10 s (nothing typed), the box folds back into the bubble, right where his face
  // was in it; whatever was typed stays for when you tap him again
  useEffect(() => {
    if (!touch || mode !== 'ask') return undefined
    const t = window.setTimeout(fold, 10000)
    return () => window.clearTimeout(t)
  }, [touch, mode, text, fold])
  // phones: a menu opening or closing under him (Work, Life, Settings…): he moves at once, not on the next check
  useEffect(() => {
    if (!touch || (mode !== 'ask' && mode !== 'busy' && mode !== 'answer')) return undefined
    let raf = 0
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setTick((n) => n + 1))
    }), bar = document.querySelector('.pd')
    if (bar) mo.observe(bar, { attributes: true, attributeFilter: ['data-h'] })
    return () => { mo.disconnect(); cancelAnimationFrame(raf) }
  }, [touch, mode])
  // the box growing out of the bubble: once it's placed, it starts as a bubble-sized circle around his face, sitting
  // where the bubble was, and opens out to the full box as it travels to its spot
  useLayoutEffect(() => {
    const from = fromBub.current, el = pillRef.current
    if (!touch || !from || !at || (mode !== 'ask' && mode !== 'busy') || !el) return
    fromBub.current = null
    const face = el.querySelector('.nate-face')?.getBoundingClientRect(), box = el.getBoundingClientRect()
    if (!face || !face.width) return
    if (reducedMotion()) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 }); return }
    const ox = face.left + face.width / 2 - box.left, oy = face.top + face.height / 2 - box.top
    const R = Math.hypot(Math.max(ox, box.width - ox), Math.max(oy, box.height - oy)) + 8
    el.animate([
      { transform: `translate(${from.x - (box.left + ox)}px, ${from.y - (box.top + oy)}px)`, clipPath: `circle(26px at ${ox}px ${oy}px)` },
      { transform: 'translate(0, 0)', clipPath: `circle(${R}px at ${ox}px ${oy}px)` },
    ], { duration: 440, easing: GLIDE_EASE })
  }, [at, mode, touch])
  // once placed, any later move (a cue comes or goes, the keyboard opens or closes) glides instead of jumping
  const placed = useRef(false)
  useEffect(() => { placed.current = !!at }, [at])
  useEffect(() => { boxGlide.current = !!boxAt }, [boxAt])
  const glide = !placed.current || !at || dragging || reducedMotion() ? 'none' : touch ? `bottom ${GLIDE_MS}ms ${GLIDE_EASE}` : 'top .38s cubic-bezier(.2,.8,.2,1), left .38s cubic-bezier(.2,.8,.2,1)'
  const pillStyle = at ? (touch ? { left: side, right: side, bottom: at.b, top: 'auto', transition: glide } : { left: at.x, top: at.y, transition: glide }) : { left: -9999, top: 0, ...(touch ? { width: `calc(100vw - ${side * 2}px)` } : {}) }
  return <div ref={root} className={`nate-buddy${touch ? ' is-touch' : ''}`}>
    <AnimatePresence custom={fromBub.current ? 'hand' : bub?.stash ? { side: bub.stash, fling: bub.fling || 0 } : ''}>{mode === 'bubble' && bub && !bub.stash && <motion.button key="bubble" className={`nate-bubble${dragging ? ' is-dragging' : ''}${bub.news ? ' has-news' : ''}`} style={{ left: bub.x, top: bub.y }} aria-label={parked.current && ans ? 'Back to your conversation with Nate (drag to move)' : 'Ask Nate (drag to move)'}
      onPointerDown={(e) => drag(e, { x: bub.x, y: bub.y }, { w: 52, h: 52, loose: touch }, (p) => setBub((b) => ({ ...b, ...p })), e.pointerType === 'touch' ? null : () => { tapAt.current = performance.now(); restore() }, touch ? tuckIfOff : undefined)}
      onTouchStart={(e) => { const t = e.touches[0]; touch0.current = t ? { x: t.clientX, y: t.clientY } : null }}
      onTouchEnd={(e) => {
        const t = e.changedTouches[0], s0 = touch0.current
        if (!t || !s0 || Math.hypot(t.clientX - s0.x, t.clientY - s0.y) >= 6) return // a drag
        e.preventDefault(); tapAt.current = performance.now(); restore()
      }}
      // (a plain click, from a screen reader say, opens it too; not the click that ends a drag or follows a tap)
      onClick={() => { const now = performance.now(); if (now - dragEndAt.current < 400 || now - tapAt.current < 400) return; restore() }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); restore() } }}
      // a droplet: it beads up under the finger, rises, swells past its size and settles with a soft wobble
      // (folded back from the box: it's simply there, the box having closed in to it; Reduce Motion: a fade)
      initial={bub.quiet ? false : reducedMotion() ? { opacity: 0 } : bub.pop ? { opacity: 1, x: bub.pop === 'left' ? -18 : 18, y: 0, scaleX: 1.32, scaleY: .74 } : { opacity: 0, x: bub.fx, y: bub.fy, scaleX: .18, scaleY: .18 }}
      animate={bub.quiet || reducedMotion() ? { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1 } : bub.pop ? { opacity: 1, x: 0, y: 0, scaleX: [1.32, .86, 1.07, .98, 1], scaleY: [.74, 1.14, .95, 1.02, 1] } : { opacity: [0, 1, 1, 1, 1], x: [bub.fx, bub.fx * .35, 0, 0, 0], y: [bub.fy, bub.fy * .35, 0, 0, 0], scaleX: [.18, .62, 1.14, .95, 1], scaleY: [.18, .8, .88, 1.04, 1] }}
      // opening: the box grows out of it right here, so it hands over at once; sent away: it shrinks off
      variants={{ gone: (how) => (how === 'hand' ? { opacity: 0, transition: { duration: 0 } }
        // tucked away: it squeezes flat against the edge as it goes
        // flicked: it keeps going the way it was thrown, stretched by the speed, and is gone off the side
        : how?.fling ? { x: (how.side === 'left' ? -1 : 1) * how.fling, scaleX: [1, 1.28, 1.1], scaleY: [1, .8, .9], transition: { duration: .3, ease: [.25, .8, .35, 1] } }
        : how?.side ? { x: how.side === 'left' ? -34 : 34, scaleX: .5, scaleY: 1.12, opacity: 0, transition: { duration: .24, ease: [.4, 0, 1, 1] } }
        : { opacity: 0, scaleX: .4, scaleY: .4, transition: { duration: .22, ease: [.4, 0, 1, 1] } }) }} exit="gone"
      transition={bub.quiet || reducedMotion() ? { duration: .18 } : bub.pop ? { duration: .62, times: [0, .3, .58, .8, 1], ease: [.22, .9, .3, 1] } : { duration: .78, times: [0, .32, .6, .8, 1], ease: [.22, .9, .3, 1] }}>
      <span className="nate-face is-bubble"><AiIcon size={28}/></span>
    </motion.button>}</AnimatePresence>
    <AnimatePresence>{mode === 'bubble' && bub?.stash && !pull && <motion.button key={`tab-${bub.stash}`} type="button" className={`nate-tab is-${bub.stash}${bub.news ? ' has-news' : ''}`} style={{ top: bub.y - 8 }}
      aria-label="Nate is tucked away: pull or tap to bring him back" onPointerDown={pullTab}
      onTouchEnd={(e) => e.preventDefault()} onClick={(e) => { if (e.detail === 0) setBub((b) => ({ ...b, stash: null, quiet: false, pop: b.stash, x: b.stash === 'left' ? 12 : window.innerWidth - 64 })) }}
      initial={bub.tucked ? false : { x: bub.stash === 'left' ? -38 : 38 }} animate={{ x: 0 }} onAnimationComplete={() => setBub((b) => (b && b.stash && !b.tucked ? { ...b, tucked: true } : b))} exit={{ opacity: 0, transition: { duration: .1 } }} transition={{ duration: .32, delay: .12, ease: [.2, .9, .3, 1.2] }}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d={bub.stash === 'left' ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'}/></svg>
    </motion.button>}</AnimatePresence>
    {pull && <NateDrop {...pull}/>}
    <AnimatePresence>{tapHint && <motion.span key={tapHint.k} className="nate-taphint" style={{ left: tapHint.x, top: tapHint.y }} role="status"
      initial={{ opacity: 0, y: 6, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: .2 } }} transition={{ duration: .22, ease: [.2, .8, .2, 1] }}>
      <HoldIcon/>Press and hold to close Nate</motion.span>}</AnimatePresence>
    <AnimatePresence>{mode === 'hello' && <motion.div key={hello?.kind === 'say' ? `say${hello.n}` : 'hello'} ref={helloRef} className={`nate-hello${helloFromTop ? ' from-top' : ' from-bottom'}`} role="status" style={helloAt ? { left: helloAt.x, top: helloAt.y } : { left: -9999, top: 0 }}
      exit={{ opacity: 0, y: helloFromTop ? -10 : 10, transition: { duration: .35, ease: [.4, 0, .2, 1] } }}>
      {/* the bubble: floats in (up from the bottom on a laptop, down from the top on a phone), settles like a droplet, then bobs */}
      <motion.span className="nate-hello-bubble" initial={{ opacity: 0, y: helloFromTop ? -90 : 90, scaleX: .55, scaleY: .55 }}
        animate={{ opacity: [0, 1, 1, 1, 1], y: [helloFromTop ? -90 : 90, helloFromTop ? -14 : 14, 0, 0, 0], scaleX: [.55, .8, 1.1, .96, 1], scaleY: [.55, .95, .9, 1.03, 1] }}
        transition={{ duration: .9, times: [0, .4, .66, .84, 1], ease: [.22, .9, .3, 1] }}>
        <motion.span className="nate-face is-bubble" animate={{ y: [0, -4, 0] }} transition={{ duration: 1.8, delay: .9, repeat: Infinity, ease: 'easeInOut' }}><AiIcon size={28}/></motion.span>
      </motion.span>
      <motion.div className="nate-box nate-hello-box" initial={{ opacity: 0, y: helloFromTop ? -6 : 6, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: .3, delay: .6, ease: [.2, .8, .2, 1] }}>
        <span className={`nate-tail ${helloFromTop ? 'is-up' : 'is-down'}`} aria-hidden="true"/>
        <span className="nate-box-head"><b>Nate</b></span>
        <p>{hello?.kind === 'say' ? hello.text
          : hello?.kind === 'start'
          ? <>Hi! I’m Nate, and I’ll show you how to navigate Sameer’s portfolio.</>
          : hello?.kind === 'skip' ? hello.text
          : touch ? <>Need me? Press and hold anywhere.</> : <>Need me? Press <kbd className="nate-key">N</kbd> anytime.</>}</p>
        {hello?.kind === 'start' && <span className="nate-ask"><button type="button" className="bt" onClick={() => { setMode('idle'); onTour?.(false) }}>Skip</button><button type="button" className="bt" onClick={() => { setMode('idle'); onTour?.(true) }}>Show me around</button></span>}
      </motion.div>
    </motion.div>}</AnimatePresence>
    {mode === 'guide' && hl && guide && (hl.sketch
      ? <HandSketch kind={hl.sketch} x={hl.x} y={hl.y} w={hl.w} h={hl.h} color="#e2673f" drawKey={guide.i}/>
      : <HandLoop x={hl.x} y={hl.y} w={hl.w} h={hl.h} pad={Math.max(8, Math.min(16, hl.h * .28))} color="#e2673f" drawKey={guide.i * 1000 + hl.w}/>)}
    <AnimatePresence>{mode === 'guide' && guide && <motion.div key="guide" ref={guideRef} className="nate-box nate-guide-box" role="dialog" aria-label="Nate's steps"
      style={{ ...(guideAt ? { left: guideAt.x, top: touch ? 0 : guideAt.y } : { left: -9999, top: 0 }), width: touch ? 'calc(100vw - 32px)' : 300 }}
      initial={{ opacity: 0, scale: .97 }} animate={{ opacity: guideAt ? 1 : 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: .14 } }} transition={{ duration: .2 }}>
      {guideAt?.tail && (!touch || hl) && <span className={`nate-tail is-${guideAt.tail}`} style={guideAt.tail === 'left' || guideAt.tail === 'right' ? { top: guideAt.ty } : { left: guideAt.tx }} aria-hidden="true"/>}
      <span className="nate-box-head"><span className="nate-face"><AiIcon size={13}/></span><b>Nate</b>{guide.steps.length > 1 && <span className="nate-step-n">Step {guide.i + 1} of {guide.steps.length}</span>}<button type="button" className="nate-x" onClick={close} aria-label="Close Nate" title="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span>
      <AnimatePresence mode="wait"><motion.p key={guide.i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .16 }}>{guide.steps[guide.i].text}</motion.p></AnimatePresence>
      <div className="nate-guide-actions">
        {guide.i > 0 && <button type="button" className="nate-back" onClick={() => stepTo(guide.i - 1)}>Back</button>}
        <button type="button" className="nate-next" onClick={() => stepTo(guide.i + 1)}>{guide.i + 1 < guide.steps.length ? 'Next' : 'Done'}</button>
      </div>
    </motion.div>}</AnimatePresence>
    <span ref={dot} className="nate-dot" aria-hidden="true"/>
    <AnimatePresence>{hold && <motion.svg key={hold.k} className="nate-hold" style={holdSpot(hold)} viewBox="0 0 80 80" width="80" height="80" aria-hidden="true"
      initial={{ opacity: 0, scale: .8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: .15 }}>
      <circle cx="40" cy="40" r="26" className="nate-hold-touch"/><circle cx="40" cy="40" r="34" className="nate-hold-track"/>
      <circle cx="40" cy="40" r="34" className="nate-hold-fill" style={{ animationDuration: `${HOLD_MS}ms` }}/>
    </motion.svg>}</AnimatePresence>
    <AnimatePresence>{(mode === 'ask' || mode === 'busy') && <motion.form key="pill" ref={pillRef} className={`nate-pill-wrap${!touch ? ' is-draggable' : ''}${dragging ? ' is-dragging' : ''}`} style={pillStyle}
      onPointerDown={touch ? undefined : (e) => { if (!at || e.target.closest('input, button')) return; drag(e, at, { w: e.currentTarget.offsetWidth, h: e.currentTarget.offsetHeight }, (p) => { moved.current = true; setAt(p) }, null, () => input.current?.focus()) }} onSubmit={(e) => { e.preventDefault(); send() }}
      initial={touch ? false : { opacity: 0, scale: .94, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={touch && bub?.quiet ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: .96, transition: { duration: .12 } }} transition={{ duration: .2, ease: [.2, .8, .2, 1] }}>
      <AnimatePresence initial={false}>{touch && chips && <motion.div key="chips" className="nate-chips-row" exit={reducedMotion() ? { opacity: 0, transition: { duration: .12 } } : { opacity: 0, y: 8, height: 0, marginBottom: -10, transition: { duration: .22, ease: [.4, 0, .2, 1] } }}>{ctx && <span className="nate-ctx">{ctx.label}</span>}{asks.slice(0, 2).map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</motion.div>}</AnimatePresence>
      {!touch && <span className="nate-exit">Press N or Esc to exit</span>}
      <label className="nate-pill" onTouchEnd={touch ? (e) => { if (e.target.closest?.('button')) return; e.preventDefault(); input.current?.focus({ preventScroll: true }) } : undefined}>
        <span className="nate-face is-big"><AiIcon size={touch ? 26 : 22}/></span>
        <TypeField touch={touch} inputRef={input} value={text} onChange={setText} placeholder={ctx ? 'Ask about this…' : 'Ask Nate anything…'} label="Ask Nate" readOnly={mode === 'busy'} onEnter={() => send()}/>
        {mode === 'busy'
          ? <span className="nate-typing" aria-label="Nate is thinking"><i/><i/><i/></span>
          : <>
            <button type="submit" className="nate-send" disabled={!text.trim()} aria-label="Send">{touch
              ? <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>
              : <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 10l-5 5 5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>}</button></>}
      </label>
      <AnimatePresence initial={false}>{!touch && chips && <motion.div key="chips" className="nate-chips-row" exit={reducedMotion() ? { opacity: 0, transition: { duration: .12 } } : { opacity: 0, y: -6, height: 0, marginTop: -10, transition: { duration: .2, ease: [.4, 0, .2, 1] } }}>{ctx && <span className="nate-ctx">{ctx.label}</span>}{asks.map((q) => <button key={q} type="button" onClick={() => send(q)}>{q}</button>)}</motion.div>}</AnimatePresence>
    </motion.form>}</AnimatePresence>
    {mode === 'answer' && ans?.ring && <HandLoop x={ans.ring.x - ans.ring.r} y={ans.ring.y - ans.ring.r} w={ans.ring.r * 2} h={ans.ring.r * 2} pad={4} color="#e2673f" drawKey={Math.round(ans.ring.x + ans.ring.y)} delay={.2}/>}
    <AnimatePresence>{mode === 'answer' && ans && <motion.div key="box" ref={boxRef} className={`nate-box${ans.error ? ' is-error' : ''}`} role="status" aria-live="polite"
      style={{ ...(boxAt ? (touch
        ? { left: 16, bottom: boxAt.b, top: 'auto', maxHeight: window.innerHeight - (kb ? kb + 24 : 110), transition: boxGlide.current && !reducedMotion() ? `bottom ${GLIDE_MS}ms ${GLIDE_EASE}` : 'none' }
        : { left: boxAt.left, top: boxAt.top, transition: boxGlide.current ? 'top .38s cubic-bezier(.2,.8,.2,1), left .38s cubic-bezier(.2,.8,.2,1)' : 'none' }) : { left: -9999, top: 0 }), width: touch ? 'calc(100vw - 32px)' : boxWidth(ans.text) }}
      initial={ans.back ? false : { opacity: 0, y: 6 }} animate={{ opacity: boxAt ? 1 : 0, y: 0 }} exit={{ opacity: 0, transition: { duration: .12 } }} transition={{ duration: .22, delay: ans.ring ? .3 : 0 }}>
      {boxAt?.tail && <span className={`nate-tail is-${boxAt.tail}`} style={boxAt.tail === 'left' || boxAt.tail === 'right' ? { top: boxAt.ty } : { left: boxAt.tx }} aria-hidden="true"/>}
      <span className="nate-box-head"><span className="nate-face"><AiIcon size={13}/></span><b>Nate</b>{ans.q && <small>· you asked “{ans.q.length > 42 ? ans.q.slice(0, 40) + '…' : ans.q}”</small>}<button type="button" className="nate-x nate-min" onClick={minimise} aria-label="Minimise Nate (tap the bubble to come back)" title="Minimise"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 12h12"/></svg></button><button type="button" className="nate-x" onClick={close} aria-label="Close Nate" title="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span>
      <p>{ans.text}</p>
      <form className="nate-follow" onSubmit={(e) => { e.preventDefault(); sendFollow() }} onTouchEnd={touch ? (e) => { if (e.target.closest?.('button')) return; e.preventDefault(); followRef.current?.focus({ preventScroll: true }) } : undefined}>
        <TypeField touch={touch} inputRef={followRef} value={follow} onChange={setFollow} placeholder={followBusy ? 'Thinking…' : 'Ask a follow-up…'} label="Ask Nate a follow-up" readOnly={followBusy} onEnter={() => sendFollow()}/>
        {followBusy
          ? <span className="nate-typing" aria-label="Nate is thinking"><i/><i/><i/></span>
          : <button type="submit" className="nate-send" disabled={!follow.trim()} aria-label="Send"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>}
      </form>
    </motion.div>}</AnimatePresence>
  </div>
}

// Close-ups: a click on the empty space around them goes back to the room on a laptop; on a phone stray touches
// are ignored, only the Back button does that.
const backdropClose = (onClose) => (e) => { if (!isTouch()) onClose(e) }
// Phone held sideways outside the close-ups that are meant for it: ask to turn it upright.
// Rendered outside the (possibly turned) app so it reads the right way up.
function RotateBack() {
  return createPortal(<motion.div className="rotate-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .25 }}>
    <div className="rotate-back-card">
      <svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="26" width="24" height="15" rx="2.5" strokeDasharray="3 3" opacity=".5"/><rect x="27" y="5" width="15" height="25" rx="2.5"/><path d="M32.5 25.5h4"/><path d="M8 20a14 14 0 0 1 13-13"/><path d="m17.5 4.5 3.5 2.5-2.5 3.5"/></svg>
      <b>Turn your phone upright</b>
      <small>This room is best explored in portrait</small>
    </div>
  </motion.div>, document.body)
}
// The iPhone on the desk: wakes up to a lock screen whose notifications are the ways to reach me.
const CONTACT_LOOK = {
  Mail: { tile: '#1a82fb',
    icon: <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg> },
  LinkedIn: { tile: '#0a66c2',
    icon: <svg viewBox="0 0 24 24" width="20" height="20" fill="#fff"><path d="M5.3 8.6h3v10h-3zM6.8 4.3a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5zM10.2 8.6h2.9V10c.4-.8 1.4-1.6 3-1.6 3.1 0 3.7 2 3.7 4.7v5.5h-3v-4.9c0-1.2 0-2.7-1.6-2.7s-1.9 1.3-1.9 2.6v5h-3.1z"/></svg> },
  GitHub: { tile: '#1b1f24',
    icon: <svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M12 2.5a9.6 9.6 0 0 0-3 18.7c.5.1.7-.2.7-.5v-1.7c-2.7.6-3.2-1.2-3.2-1.2-.4-1.1-1.1-1.4-1.1-1.4-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.1-.2-4.4-1.1-4.4-4.8 0-1 .4-1.9 1-2.6-.1-.3-.4-1.2.1-2.6 0 0 .8-.3 2.6 1a9 9 0 0 1 4.8 0c1.8-1.3 2.6-1 2.6-1 .5 1.4.2 2.3.1 2.6.6.7 1 1.6 1 2.6 0 3.7-2.3 4.6-4.4 4.8.3.3.7.9.7 1.8v2.6c0 .3.2.6.7.5A9.6 9.6 0 0 0 12 2.5z"/></svg> },
}
const CONTACTS = CONTACT_DATA.map((c) => ({ ...c, ...(CONTACT_LOOK[c.app] || { tile: '#3a3a3c', icon: null }) }))
function PhoneScreen({ onClose, getRect, contacts = CONTACTS }) {
  const [now, setNow] = useState(new Date())
  const [rect, setRect] = useState(null)
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 15000); return () => window.clearInterval(t) }, [])
  // Follow the phone's screen in the 3D view (it appears once the camera has settled over it).
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const r = getRect()
      setRect((prev) => (!r ? null : prev && Math.abs(prev.left - r.left) + Math.abs(prev.top - r.top) + Math.abs(prev.width - r.width) < 1 ? prev : r))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getRect])
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?[AP]M$/i, '')
  const date = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
  return <motion.div className="phone-overlay" onClick={backdropClose(onClose)} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    {rect && <div className="phone-live" onClick={(e) => e.stopPropagation()} style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height, borderRadius: rect.radius }}>
      <motion.div className="phone-wall" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .1, duration: .6 }}/>
      <div className="phone-island"/>
      <motion.div className="phone-ui" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .3, duration: .4 }}>
        <div className="phone-status"><span>{time}</span><span className="phone-sys"><svg viewBox="0 0 18 12" width="17" height="11" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg viewBox="0 0 26 12" width="24" height="11" fill="none" stroke="currentColor"><rect x=".5" y=".5" width="22" height="11" rx="3.2"/><rect x="2.5" y="2.5" width="16" height="7" rx="1.6" fill="currentColor" stroke="none"/><path d="M24.5 4v4" strokeWidth="1.5" strokeLinecap="round"/></svg></span></div>
        <div className="phone-clock"><span>{date}</span><b>{time}</b></div>
      </motion.div>
      <div className="phone-notes">
        {contacts.map((c, i) => <motion.a key={c.app} className="phone-note" href={c.href} target={c.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer"
          initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .55 + i * .12, duration: .45, ease: [.2, .8, .2, 1] }}
          whileHover={{ y: -1, transition: { duration: .15 } }} whileTap={{ scale: .98, transition: { duration: .1 } }}>
          <span className="note-icon" style={{ background: c.tile }}>{c.icon}</span>
          <span className="note-text"><span className="note-head"><b>{c.app}</b><small>{i === 0 ? 'now' : `${i * 3}m ago`}</small></span><span>{c.line}</span></span>
        </motion.a>)}
      </div>
      <div className="phone-home"/>
    </div>}
    <CloseUpBar><div className="surf cu-pill is-words"><BarName sub={<Hint app="contact">{isTouch() ? 'Tap a notification' : null}</Hint>}>Contact</BarName></div></CloseUpBar>
  </motion.div>
}

// The open book on the cabinet: once the camera settles over it, the pages about me appear on it.
// Two spreads (four pages): sketch + intro with an index, then work experience + education.
// ← → buttons (and arrow keys) turn pages. On an upright phone the book is shown sideways.
// The book is laid out from content/book.json: the sketch, the intro (with the contents and languages), then
// each chapter starting on a new page, then "fin". `breaks` says where pages break inside each chapter: an
// entry with newPage starts a page; BookPages adds more breaks if a page would overflow.
const NUM_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
const defaultBreaks = (book = BOOK) => book.chapters.map((c) => c.entries.map((e, i) => i > 0 && !!e.newPage))
function bookLayout(breaks, book = BOOK) {
  const pages = [{ kind: 'sketch' }, { kind: 'intro' }]
  book.chapters.forEach((ch, ci) => {
    let cur = null
    ch.entries.forEach((e, i) => { if (!cur || breaks[ci]?.[i]) { cur = { kind: 'chapter', ci, first: !cur, entries: [] }; pages.push(cur) } cur.entries.push(i) })
    if (!cur) pages.push({ kind: 'chapter', ci, first: true, entries: [] })
  })
  if ((pages.length + 1) % 2) pages.push({ kind: 'blank' }) // "fin" always on a right-hand page
  pages.push({ kind: 'end' })
  const index = [[book.intro.indexLabel || 'About me', 2, 0], ...book.chapters.map((c, ci) => { const n = pages.findIndex((pg) => pg.kind === 'chapter' && pg.ci === ci && pg.first) + 1; return [c.title, n, (n - 1) >> 1] })]
  return { pages, index, last: (pages.length >> 1) - 1, book }
}
const BookEntry = ({ e, ei, layout }) => <article data-ei={ei} className={layout === 'experience' ? 'edu exp' : layout === 'activities' ? `edu xc${e.logo ? '' : ' xc-more'}` : 'edu'}>
  {e.logo && <img src={e.logo} alt={e.logoAlt || ''} draggable="false"/>}
  <div>
    {e.title && <b>{e.title}</b>}
    {e.org && <span>{e.org}</span>}
    {e.role ? <span className="xc-role"><strong>{e.role}</strong>{e.date && <em>{e.date}</em>}</span> : e.date && <span className="edu-meta">{e.date}</span>}
    {e.degree && <span className="degree">{e.degree}{e.grade && <> <em className="cgpa">{e.grade}</em></>}</span>}
    {e.chipsLabel && <span className="edu-label">{e.chipsLabel}</span>}
    {e.chips?.length > 0 && <span className="chips">{e.chips.map((c) => <i key={c}>{c}</i>)}</span>}
    {e.text && <span>{e.text}</span>}
    {e.note && <span className="edu-note">{e.note}</span>}
    {e.points?.length > 0 && <ul className={layout === 'experience' ? 'xc-points exp-points' : 'xc-points'}>{e.points.map((pt) => <li key={pt}>{pt}</li>)}</ul>}
  </div>
</article>
function bookPage(L, n, goTo) {
  const BOOK = L.book
  const pg = L.pages[n], side = n % 2 ? 'right' : 'left', key = `${side[0]}${n >> 1}`, folio = <span className="folio">{n + 1}</span>
  if (!pg) return null
  if (pg.kind === 'sketch') return <section className={`book-page ${side} sketch-page`} key={key}>
    <img className="book-sketch" src={BOOK.intro.sketch} alt={BOOK.intro.sketchAlt} draggable="false"/>
    {folio}
  </section>
  if (pg.kind === 'intro') return <section className={`book-page ${side}`} key={key}>
    <small>chapter one</small>
    <h2>{BOOK.intro.title}</h2>
    <p className="lede">{BOOK.intro.lede}</p>
    <nav className="book-index" aria-label="Contents">
      <span className="book-index-title">Contents</span>
      {L.index.map(([label, num, spread]) => <button key={label} onClick={(e) => { e.stopPropagation(); goTo(spread, num) }}><span>{label}</span><i/><b>{num}</b></button>)}
    </nav>
    {BOOK.intro.languages?.length > 0 && <div className="book-langs">
      <span className="book-index-title">Spoken languages</span>
      <p>{BOOK.intro.languages.map(({ name, level }) => <span key={name}>{name} <em>({level})</em></span>)}</p>
    </div>}
    {folio}
  </section>
  if (pg.kind === 'end') return <section className={`book-page ${side} edu-page end-page`} key={key}>
    <span className="end-mark">{BOOK.end.mark}</span>
    <span className="end-note">{BOOK.end.note}</span>
    {folio}
  </section>
  if (pg.kind === 'blank') return <section className={`book-page ${side} edu-page`} key={key}>{folio}</section>
  const ch = BOOK.chapters[pg.ci]
  return <section className={`book-page ${side} edu-page${ch.layout === 'activities' ? ' xc-page' : ''}`} key={key} data-ci={pg.ci}>
    {pg.first && <><small>chapter {NUM_WORDS[pg.ci + 1] || pg.ci + 2}</small><h3>{ch.title}</h3></>}
    {pg.entries.map((i) => <BookEntry key={i} ei={i} e={ch.entries[i]} layout={ch.layout}/>)}
    {folio}
  </section>
}
const bookSpreadOf = (L, sp, goTo) => [bookPage(L, sp * 2, goTo), bookPage(L, sp * 2 + 1, goTo)]
const BOOK_DEFAULT = bookLayout(defaultBreaks())
// ← → keys, for the "use the arrows" cues
function BookPages({ onClose, getRect, setSide, book = BOOK, page = null }) {
  const [rect, setRect] = useState(null)
  const [idx, setIdx] = useState(0) // the page (0 … pages − 1); the spread is idx >> 1
  // the layout: the page breaks from the data, plus any more a page needs so nothing runs past its folio
  const [L, setL] = useState(() => (book === BOOK ? BOOK_DEFAULT : bookLayout(defaultBreaks(book), book)))
  // the admin's preview: a different book (as it's edited) starts the layout again
  const firstBook = useRef(book)
  useEffect(() => { if (book !== firstBook.current) { firstBook.current = book; setL(bookLayout(defaultBreaks(book), book)) } }, [book])
  const BOOK_PAGES = L.pages.length, BOOK_LAST = L.last
  const measure = useRef(null), [aspect, setAspect] = useState(null)
  useEffect(() => { if (rect) setAspect((a) => (a ? a : rect.height / rect.width)) }, [rect])
  useLayoutEffect(() => {
    const box = measure.current; if (!box || !aspect) return
    const breaks = L.breaks || defaultBreaks(L.book)
    let changed = false
    box.querySelectorAll('section.book-page[data-ci]').forEach((sec) => {
      const limit = sec.clientHeight - 1 // only when something would actually be cut off at the bottom of the page
      const arts = [...sec.querySelectorAll(':scope > article')]
      const over = arts.findIndex((a, k) => k > 0 && a.offsetTop + a.offsetHeight > limit)
      if (over > 0) { const ci = +sec.dataset.ci, ei = +arts[over].dataset.ei; if (!breaks[ci][ei]) { breaks[ci] = [...breaks[ci]]; breaks[ci][ei] = true; changed = true } }
    })
    if (changed) setL({ ...bookLayout(breaks, L.book), breaks })
  }, [L, aspect])
  useEffect(() => { setIdx((i) => Math.min(i, L.pages.length - 1)) }, [L])
  useEffect(() => { if (page != null) setIdx(Math.max(0, Math.min(page, L.pages.length - 1))) }, [page, L])
  const [flip, setFlip] = useState(null) // a page turning over: { from (spread), dir, key }
  const touch = isTouch()
  // upright phone: one page at a time (the camera pans across the real book); laptop: the whole spread
  const solo = touch && viewH() > viewW()
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const r = getRect()
      setRect((prev) => (!r ? null : prev && Math.abs(prev.left - r.left) + Math.abs(prev.top - r.top) + Math.abs(prev.width - r.width) < .5 ? prev : r))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getRect])
  const spread = idx >> 1
  // move to page n; crossing into another spread turns a page over
  const show = (n) => setIdx((i) => {
    n = Math.min(BOOK_PAGES - 1, Math.max(0, n)); if (n === i) return i
    if (n >> 1 !== i >> 1) setFlip({ from: i >> 1, dir: n > i ? 1 : -1, key: Date.now() })
    return n
  })
  const step = (d) => { show(solo ? idx + d : ((idx >> 1) + d) * 2) }
  const goTo = (sp, n) => show(solo && n ? n - 1 : sp * 2)
  useEffect(() => { if (solo) setSide?.(idx % 2 ? 1 : -1) }, [idx, solo, setSide])
  useEffect(() => {
    const key = (e) => { if (natesKeys(e)) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(e.key === 'ArrowRight' ? 1 : -1) } }
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true)
  })
  // phones: swipe left for the next page, right for the previous one
  const sw = useRef(null)
  const swipe = solo ? {
    onPointerDown: (e) => { sw.current = { x: e.clientX, y: e.clientY } },
    onPointerUp: (e) => { const s0 = sw.current; sw.current = null; if (!s0) return; const dx = e.clientX - s0.x, dy = e.clientY - s0.y; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) step(dx < 0 ? 1 : -1) },
    onPointerCancel: () => { sw.current = null },
  } : {}
  const first = idx === 0, last = solo ? idx === BOOK_PAGES - 1 : spread === BOOK_LAST
  const stop = (e) => e.stopPropagation()
  // the page turning over: forward, the old right page swings over to become the new left one; back, the reverse
  const leaf = flip && (() => {
    const old = bookSpreadOf(L, flip.from, goTo), now = bookSpreadOf(L, spread, goTo)
    const fwd = flip.dir > 0
    return <motion.div key={flip.key} className={`book-leaf ${fwd ? 'fwd' : 'back'}`} initial={{ rotateY: 0 }} animate={{ rotateY: fwd ? -180 : 180 }}
      transition={{ duration: .8, ease: [.4, .1, .25, 1] }} onAnimationComplete={() => setFlip((f) => (f && f.key === flip.key ? null : f))}>
      <div className="leaf-face front">{fwd ? old[1] : old[0]}</div>
      <div className="leaf-face back">{fwd ? now[0] : now[1]}</div>
    </motion.div>
  })()
  // under a turning page, the half it's leaving still shows the old spread until it has gone over
  const base = bookSpreadOf(L, spread, goTo)
  const under = flip ? (() => { const old = bookSpreadOf(L, flip.from, goTo); return flip.dir > 0 ? [old[0], base[1]] : [base[0], old[1]] })() : base
  return <motion.div className="phone-overlay" onClick={backdropClose(onClose)} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    {rect && <motion.div className="book-live" onClick={stop} {...swipe}
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .5 }}>
      <div className="book-spread">{under}</div>
      {leaf}
    </motion.div>}
    {aspect && <div ref={measure} className="book-measure" aria-hidden="true">{Array.from({ length: BOOK_LAST + 1 }, (_, sp) =>
      <div key={sp} className="book-live" style={{ position: 'fixed', left: -100000, top: 0, width: 1000, height: 1000 * aspect, visibility: 'hidden', pointerEvents: 'none' }}><div className="book-spread">{bookSpreadOf(L, sp, () => {})}</div></div>)}</div>}
    {/* phones: the arrows first, big, with where you are after them */}
    <CloseUpBar><div className="surf cu-pill" onClick={stop}>
      {!touch && <><BarName sub={<Hint app="about"/>}>About me</BarName><Count n={Math.min(BOOK_PAGES, spread * 2 + 2)} of={BOOK_PAGES}/></>}
      <button className="cu-ic o" disabled={first} onClick={() => step(-1)} aria-label="Previous page" title={touch ? undefined : 'Previous page (←)'}><Left/></button>
      <button className="cu-ic k" disabled={last} onClick={() => step(1)} aria-label="Next page" title={touch ? undefined : 'Next page (→)'}><Right/></button>
      {touch && <BarName sub={<><i>{solo ? idx + 1 : Math.min(BOOK_PAGES, spread * 2 + 2)}</i> / {BOOK_PAGES}</>}>About me</BarName>}
    </div></CloseUpBar>
  </motion.div>
}

// The iMac: a macOS-style desktop (Sonoma wallpaper) with live widgets: a photo of Rio & Bruno,
// Bengaluru weather, world clocks, today's calendar, a note, reminders and shortcuts, plus the dock.
// Laid out on a 1180-px-wide stage and scaled to whatever size the screen is.
const STAGE_W = 1180
const WX = { ico: (d, s = 14) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg> }
const AppleLogo = ({ s = 14 }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.2 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.4-1-2.4-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>
// weather glyphs (open-meteo weather codes)
const wxKind = (code, night) => code == null ? 'sun' : code === 0 ? (night ? 'moon' : 'sun') : code <= 2 ? (night ? 'moonc' : 'part') : code <= 3 || code === 45 || code === 48 ? 'cloud' : code >= 95 ? 'storm' : 'rain'
const WxIcon = ({ kind, s = 16 }) => {
  const sun = <><circle cx="12" cy="12" r="4.2" fill="#ffd54a" stroke="none"/>{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M12 2.8v2.4" stroke="#ffd54a" strokeWidth="1.8" strokeLinecap="round" transform={`rotate(${a} 12 12)`}/>)}</>
  const cloud = (x = 0, y = 0, c = '#fff') => <path d="M7.5 18.5h9.2a3.8 3.8 0 0 0 .4-7.6 5.2 5.2 0 0 0-10-1A4.3 4.3 0 0 0 7.5 18.5z" fill={c} transform={`translate(${x} ${y})`}/>
  return <svg viewBox="0 0 24 24" width={s} height={s} aria-hidden="true">
    {kind === 'sun' && sun}
    {kind === 'moon' && <path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z" fill="#f4f0d8"/>}
    {kind === 'part' && <><g transform="translate(-3 -3) scale(.85)">{sun}</g>{cloud(1.5, 1.5)}</>}
    {kind === 'moonc' && <><path d="M11 2.5a6 6 0 1 0 3.6 9.6A5 5 0 0 1 11 2.5z" fill="#f4f0d8"/>{cloud(1.5, 1.5)}</>}
    {kind === 'cloud' && cloud()}
    {kind === 'rain' && <>{cloud(0, -3)}{[8, 12, 16].map((x) => <path key={x} d={`M${x} 18l-1.2 3`} stroke="#9fd0ff" strokeWidth="1.8" strokeLinecap="round"/>)}</>}
    {kind === 'storm' && <>{cloud(0, -3, '#dfe6ee')}<path d="M12.5 15l-2.5 4h2.5l-1.5 3.5" stroke="#ffd54a" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"/></>}
  </svg>
}
const WX_LABEL = { sun: 'Sunny', moon: 'Clear', part: 'Partly Cloudy', moonc: 'Partly Cloudy', cloud: 'Cloudy', rain: 'Showers', storm: 'Thunderstorms' }
function useBengaluruWeather() {
  const [w, setW] = useState(null)
  useEffect(() => {
    let dead = false
    fetch('https://api.open-meteo.com/v1/forecast?latitude=12.97&longitude=77.59&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FKolkata&forecast_days=2')
      .then((r) => r.json()).then((d) => {
        if (dead || !d.current) return
        const nowIdx = d.hourly.time.findIndex((t) => t >= d.current.time.slice(0, 13))
        const hours = Array.from({ length: 6 }, (_, k) => nowIdx + 1 + k).filter((i) => d.hourly.time[i]).map((i) => ({
          t: new Date(d.hourly.time[i]).toLocaleTimeString('en-US', { hour: 'numeric' }).replace(' ', ''), temp: Math.round(d.hourly.temperature_2m[i]), kind: wxKind(d.hourly.weather_code[i], !d.hourly.is_day[i]) }))
        setW({ temp: Math.round(d.current.temperature_2m), kind: wxKind(d.current.weather_code, !d.current.is_day), night: !d.current.is_day, hi: Math.round(d.daily.temperature_2m_max[0]), lo: Math.round(d.daily.temperature_2m_min[0]), hours })
      }).catch(() => {})
    return () => { dead = true }
  }, [])
  return w
}
const CLOCKS = [['Bengaluru', 'Asia/Kolkata'], ['London', 'Europe/London'], ['New York', 'America/New_York'], ['Tokyo', 'Asia/Tokyo']]
function zoneParts(now, tz) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: 'numeric', second: 'numeric', day: 'numeric', hourCycle: 'h23' }).formatToParts(now)
  const g = (t) => +f.find((p) => p.type === t).value
  return { h: g('hour'), m: g('minute'), s: g('second'), d: g('day') }
}
function AnalogClock({ h, m, s, night }) {
  const hand = (deg, len, w, c) => <line x1="20" y1="20" x2={20 + len * Math.sin(deg * Math.PI / 180)} y2={20 - len * Math.cos(deg * Math.PI / 180)} stroke={c} strokeWidth={w} strokeLinecap="round"/>
  return <svg viewBox="0 0 40 40" className="wd-clock-face" aria-hidden="true">
    <circle cx="20" cy="20" r="19" fill={night ? '#1c1c1e' : '#fff'}/>
    {Array.from({ length: 12 }, (_, i) => <text key={i} x={20 + 14.6 * Math.sin(i * Math.PI / 6)} y={20 - 14.6 * Math.cos(i * Math.PI / 6) + 1.9} fontSize="5.2" textAnchor="middle" fill={night ? '#fff' : '#111'} fontWeight="600">{i || 12}</text>)}
    {hand((h % 12 + m / 60) * 30, 8.5, 2.2, night ? '#fff' : '#111')}
    {hand((m + s / 60) * 6, 13, 1.5, night ? '#fff' : '#111')}
    {hand(s * 6, 14, .7, '#f19a37')}
    <circle cx="20" cy="20" r="1.4" fill="#f19a37"/>
  </svg>
}
const REMINDERS = ['Walk Rio & Bruno', 'Push portfolio update']
const SHORTCUTS = [
  { label: 'Play my song picks', bg: '#f6b73c', icon: WX.ico(<><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></>) },
  { label: 'Turn on desk lamp', bg: '#f29a4a', icon: WX.ico(<><path d="M9 21h6M12 17v4M8 3l8 4-3 6-8-4z"/></>) },
  { label: 'Take a break', bg: '#3cc7d6', icon: WX.ico(<><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></>) },
  { label: 'Pet Rio & Bruno', bg: '#ee6060', icon: WX.ico(<><ellipse cx="12" cy="16" rx="4" ry="3.2"/><circle cx="6.5" cy="11" r="1.6"/><circle cx="9.8" cy="7.4" r="1.6"/><circle cx="14.2" cy="7.4" r="1.6"/><circle cx="17.5" cy="11" r="1.6"/></>) },
]
// The dock: Finder plus the desktop's five things. On a laptop it magnifies under the pointer like
// macOS (the icons nearest grow, pushing their neighbours apart) and names the app above it.
function MacDock() {
  const ref = useRef(null), raf = useRef(0), last = useRef(null), [near, setNear] = useState(-1)
  const BASE = 44, GAP = 7, PAD = 8, MAX = .6, REACH = 2.6, n = MAC_DOCK.length
  const fine = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
  const WIDTH = PAD * 2 + n * BASE + (n - 1) * GAP, center = (i) => PAD + i * (BASE + GAP) + BASE / 2
  // lay the icons out for a pointer at x (dock units from its left edge, as if unmagnified), straight on
  // the DOM, once a frame: no re-render, and measured from the dock's centre (which never moves), so the
  // dock growing can't feed back into where the pointer seems to be
  const paint = (x) => {
    const el = ref.current; if (!el) return
    const sc = MAC_DOCK.map((_, i) => x == null ? 1 : 1 + MAX * Math.max(0, Math.cos(Math.min(1, Math.abs(x - center(i)) / (BASE * REACH)) * Math.PI / 2)))
    const extra = sc.map((v) => (v - 1) * BASE), total = extra.reduce((a, b) => a + b, 0)
    let run = 0
    el.querySelectorAll('.dock-app').forEach((b, i) => { b.style.transform = `translateX(${run + extra[i] / 2 - total / 2}px) scale(${sc[i]})`; b.style.setProperty('--inv', 1 / sc[i]); run += extra[i] })
    el.style.setProperty('--grow', `${total / 2}px`)
    const best = x == null ? -1 : sc.indexOf(Math.max(...sc))
    setNear((v) => (v === best ? v : best))
  }
  const onMove = (e) => {
    if (!fine) return
    const el = ref.current, r = el.getBoundingClientRect(), k = r.width / el.offsetWidth
    last.current = (e.clientX - (r.left + r.width / 2)) / k + WIDTH / 2
    if (!el.classList.contains('is-mag')) { el.classList.add('is-in'); setTimeout(() => el.classList.remove('is-in'), 140) }
    el.classList.add('is-mag')
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; paint(last.current) })
  }
  const onLeave = () => { cancelAnimationFrame(raf.current); raf.current = 0; last.current = null; ref.current?.classList.remove('is-mag'); paint(null) }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  return <div ref={ref} className="mac-dock" onMouseMove={onMove} onMouseLeave={onLeave}>
    {MAC_DOCK.map((d, i) => <button key={d.id} className="dock-app" aria-label={d.name} onClick={() => window.dispatchEvent(new CustomEvent('mac-dock', { detail: d.id }))}>
      {d.icon(BASE)}{i === near && <span className="dock-label">{d.name}</span>}{d.id === 'finder' && <i className="dock-dot"/>}
    </button>)}
  </div>
}

// The lock screen the iMac rests on (the 3D screen shows the same): date and time up top, one user at the bottom.
// On Interact, once the camera has settled, the password fills in and it opens onto the desktop.
function LockScreen({ now, typed }) {
  return <motion.div className="mac-lock" initial={{ opacity: 1 }} exit={{ opacity: 0, filter: 'blur(6px)', scale: 1.04 }} transition={{ duration: .55, ease: [.4, 0, .2, 1] }}>
    <div className="lock-status"><span>IND</span>
      <svg viewBox="0 0 26 12" width="22" height="11" fill="none" stroke="currentColor" aria-hidden="true"><rect x=".5" y=".5" width="22" height="11" rx="3"/><rect x="2.5" y="2.5" width="15" height="7" rx="1.5" fill="currentColor" stroke="none"/><path d="M24.5 4v4" strokeWidth="1.5" strokeLinecap="round"/></svg>
      {WX.ico(<><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.2" r=".9" fill="currentColor"/></>, 15)}
    </div>
    <div className="lock-clock"><small>{now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</small>
      <strong>{now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')}</strong></div>
    <div className="lock-user">
      <span className="lock-avatar"><img src="/about/sameer-sketch.png?v=3" alt="" draggable="false"/></span>
      <b>Sameer</b>
      <span className={`lock-pass${typed ? ' typing' : ''}`}>{typed ? Array.from({ length: typed }, (_, i) => <i key={i}/>) : 'Enter Password'}</span>
    </div>
  </motion.div>
}
function PortfolioSystem({ stageH = 660, lockDelay = 0 }) {
  const [now, setNow] = useState(new Date())
  // lock → typing the password → desktop
  const [typed, setTyped] = useState(0), [home, setHome] = useState(false)
  useEffect(() => {
    const ts = []
    for (let i = 1; i <= 8; i++) ts.push(window.setTimeout(() => setTyped(i), lockDelay + 650 + i * 70))
    ts.push(window.setTimeout(() => setHome(true), lockDelay + 1450))
    return () => ts.forEach(window.clearTimeout)
  }, [])
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(t) }, [])
  const wx = useBengaluruWeather()
  const [done, setDone] = useState({})
  const here = zoneParts(now, 'Asia/Kolkata')
  const dayName = now.toLocaleDateString('en-GB', { weekday: 'long' }).toUpperCase()
  const menuDate = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + '  ' + now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  const night = wx ? wx.night : (here.h < 6 || here.h >= 18)
  return <motion.div className={`system-screen mac-desktop${home ? ' is-home' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <AnimatePresence>{!home && <LockScreen key="lock" now={now} typed={typed}/>}</AnimatePresence>
    <div className="mac-menu">
      <span className="apple-mark"><AppleLogo s={14}/></span><b>Finder</b>{['File', 'Edit', 'View', 'Go', 'Window', 'Help'].map((m) => <span key={m}>{m}</span>)}
      <span className="menu-right">
        <svg viewBox="0 0 26 12" width="22" height="11" fill="none" stroke="currentColor" aria-hidden="true"><rect x=".5" y=".5" width="22" height="11" rx="3"/><rect x="2.5" y="2.5" width="15" height="7" rx="1.5" fill="currentColor" stroke="none"/><path d="M24.5 4v4" strokeWidth="1.5" strokeLinecap="round"/></svg>
        {WX.ico(<><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.2" r=".9" fill="currentColor"/></>, 15)}
        {WX.ico(<><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></>, 14)}
        {WX.ico(<><rect x="3" y="5" width="18" height="5.5" rx="2.75"/><rect x="3" y="13.5" width="18" height="5.5" rx="2.75"/><circle cx="7.5" cy="7.75" r="1.6" fill="currentColor"/><circle cx="16.5" cy="16.25" r="1.6" fill="currentColor"/></>, 14)}
        <span>{menuDate}</span>
      </span>
    </div>
    <div className="desk-widgets">
      <figure className="wd wd-photo"><img src="/desktop/rio-bruno.jpg" alt="Rio and Bruno" draggable="false"/><figcaption>Rio &amp; Bruno</figcaption></figure>
      <section className={`wd wd-weather${night ? ' night' : ''}`}>
        <div className="wdw-top"><div><b>Bengaluru {WX.ico(<path d="m5 12 14-7-5 14-2-5z" fill="currentColor"/>, 9)}</b><strong>{wx ? wx.temp : 24}°</strong></div>
          <div className="wdw-now"><WxIcon kind={wx ? wx.kind : 'part'} s={18}/><span>{WX_LABEL[wx ? wx.kind : 'part']}</span><span>H:{wx ? wx.hi : 28}° L:{wx ? wx.lo : 19}°</span></div></div>
        <div className="wdw-hours">{(wx ? wx.hours : [['7PM', 23, 'moonc'], ['8PM', 22, 'moonc'], ['9PM', 22, 'cloud'], ['10PM', 21, 'cloud'], ['11PM', 21, 'moonc'], ['12AM', 20, 'moon']].map(([t, temp, kind]) => ({ t, temp, kind }))).map((h) =>
          <span key={h.t}><small>{h.t}</small><WxIcon kind={h.kind} s={15}/><b>{h.temp}°</b></span>)}</div>
      </section>
      <section className="wd wd-reminders">
        <header><b>Reminders</b><strong>{REMINDERS.filter((_, i) => !done[i]).length}</strong></header>
        <ul>{REMINDERS.map((r, i) => <li key={r} className={done[i] ? 'done' : ''} onClick={() => setDone((d) => ({ ...d, [i]: !d[i] }))}><i/>{r}</li>)}</ul>
      </section>
      <section className="wd wd-shortcuts">{SHORTCUTS.map((sc) => <span key={sc.label} style={{ background: sc.bg }}>{sc.icon}<b>{sc.label}</b></span>)}</section>
      <section className="wd wd-clocks">{CLOCKS.map(([city, tz]) => {
        const z = zoneParts(now, tz), diff = Math.round(((z.h + z.m / 60) - (here.h + here.m / 60) + (z.d !== here.d ? (z.d > here.d || (here.d > 27 && z.d === 1) ? 24 : -24) : 0)) * 2) / 2
        return <div key={city}><AnalogClock {...z} night={z.h < 6 || z.h >= 18}/><b>{city}</b><small>{z.d === here.d ? 'Today' : (diff > 0 ? 'Tomorrow' : 'Yesterday')}</small><small>{diff === 0 ? '+0HRS' : `${diff > 0 ? '+' : ''}${diff}HRS`}</small></div>
      })}</section>
      <section className="wd wd-calendar">
        <small>{dayName}</small><strong>{now.getDate()}</strong>
        <p className="ev" style={{ '--c': '#ff9f0a' }}><b>Walk Rio &amp; Bruno</b><span>7:00–7:30PM</span></p>
        <p className="ev" style={{ '--c': '#bf5af2' }}><b>Ship portfolio</b><span>9:00–10:00PM</span></p>
        <em>1 more event</em>
      </section>
      <section className="wd wd-notes">
        <header>{WX.ico(<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor"/>, 12)}<b>Notes</b></header>
        <b>Portfolio ideas</b><span>Add a pet corner 🐾</span><small>{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small>
      </section>
    </div>
    {home && <DesktopOS stageH={stageH}/>}
    <MacDock/>
  </motion.div>
}

// The computer: the camera sits down in front of the iMac and the desktop appears on its screen.
// The desktop is laid out at a fixed size and scaled onto the screen (smaller layout on phones, so
// the text comes out bigger). On an upright phone the screen is shown sideways.
function ComputerView({ onClose, getRect }) {
  const [rect, setRect] = useState(null)
  useEffect(() => {
    let raf = 0
    const tick = () => { const r = getRect(); setRect((p) => (!r ? null : p && p.rotated === r.rotated && Math.abs(p.left - r.left) + Math.abs(p.top - r.top) + Math.abs(p.width - r.width) + Math.abs(p.height - r.height) < 1 ? p : r)); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getRect])
  const long = rect ? (rect.rotated ? rect.height : rect.width) : 0, short = rect ? (rect.rotated ? rect.width : rect.height) : 0
  const DW = isTouch() ? 680 : 1180, scale = long / DW, DH = short / scale
  // phones: zoom buttons enlarge the screen; when zoomed in it scrolls, so you can look around
  // phones: one Zoom button opens a slider, from the normal size up to 2.5×
  const ZMAX = 2.5
  const [zoom, setZoomV] = useState(1), zi = zoom > 1.001 ? 1 : 0
  const [zoomOpen, setZoomOpen] = useState(false), bar = useContext(BarCtx), setZooming = bar?.setZooming
  // (joystick: the bar holds the "Rotate" hint, and draws in to make room for the slider)
  useEffect(() => { setZooming?.(zoomOpen); return () => setZooming?.(false) }, [zoomOpen, setZooming])
  const disp = useRef(null), centre = useRef([.5, .5])
  // phones: a tip about the zoom buttons on the lock screen; the screen stays locked a little longer so
  // the tip is gone before the desktop appears
  const LOCK_DELAY = isTouch() ? 2400 : 0
  const [zoomTip, setZoomTip] = useState(false), hasRect = !!rect
  useEffect(() => { if (!hasRect || !isTouch()) return undefined; setZoomTip(true); const t = setTimeout(() => setZoomTip(false), LOCK_DELAY + 300); return () => clearTimeout(t) }, [hasRect])
  // a short "drag to look around" cue each time you zoom in from the normal size
  const [dragCue, setDragCue] = useState(false)
  useEffect(() => { if (zi === 0) { setDragCue(false); return undefined } const t = setTimeout(() => setDragCue(false), 5000); return () => clearTimeout(t) }, [zi, dragCue])
  const setZoom = (v) => {
    v = Math.min(ZMAX, Math.max(1, v)); if (v > 1.001 && zoom <= 1.001) setDragCue(true)
    const el = disp.current
    if (el && el.scrollWidth) centre.current = [(el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, (el.scrollTop + el.clientHeight / 2) / el.scrollHeight]
    setZoomV(v)
  }
  // zoomed in: drag to move around the screen. A drag scrolls whatever it starts on (a window's page)
  // first, then the screen itself; a drag never counts as a tap.
  const panK = scale * zoom * DW / STAGE_W
  const pan = useRef(null)
  const panDown = (e) => {
    if (zoom === 1 || e.button > 0) return
    pan.current = { x: e.clientX, y: e.clientY, moved: false, target: e.target }
    const move = (ev) => {
      const p = pan.current; if (!p) return
      const dx = ev.clientX - p.x, dy = ev.clientY - p.y
      if (!p.moved && Math.hypot(dx, dy) < 6) return
      p.moved = true; p.x = ev.clientX; p.y = ev.clientY
      // finger movement on screen → scroll in the screen's own (possibly sideways) axes
      let sx = rect.rotated ? -dy : -dx, sy = rect.rotated ? dx : -dy
      for (let el = p.target; el && (sx || sy); el = el.parentElement) {
        const own = el === disp.current, k = own ? 1 : panK, cs = getComputedStyle(el)
        if (own || /(auto|scroll)/.test(cs.overflowY + cs.overflowX)) {
          const l = el.scrollLeft, t = el.scrollTop
          el.scrollLeft += sx / k; el.scrollTop += sy / k
          sx -= (el.scrollLeft - l) * k; sy -= (el.scrollTop - t) * k
        }
        if (own) break
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      if (pan.current?.moved) { const stop = (ev) => { ev.stopPropagation(); ev.preventDefault() }; window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50) }
      pan.current = null
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  useLayoutEffect(() => {
    const el = disp.current; if (!el) return
    const [cx, cy] = centre.current
    el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2; el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2
  }, [zoom])
  return <motion.div className="phone-overlay mac-overlay" onClick={backdropClose(onClose)} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    {rect && <>
      <motion.div ref={disp} className={`mac-display${zoom > 1 ? ' is-zoomed' : ''}`} onClick={(e) => e.stopPropagation()} onPointerDownCapture={panDown}
        style={rect.rotated
          ? { left: rect.left + rect.width / 2 - long / 2, top: rect.top + rect.height / 2 - short / 2, width: long, height: short, rotate: 90 }
          : { left: rect.left, top: rect.top, width: long, height: short }}
        initial={false} animate={{ opacity: 1 }}>
        <div className="mac-zoom" style={{ width: long * zoom, height: short * zoom }}>
          <div className="mac-frame" style={{ width: STAGE_W, height: DH * STAGE_W / DW, transform: `scale(${scale * zoom * DW / STAGE_W})` }}><PortfolioSystem onClose={onClose} stageH={DH * STAGE_W / DW} lockDelay={LOCK_DELAY}/></div>
        </div>
      </motion.div>
      <AnimatePresence>{zoomTip && !dragCue && <motion.div key="zoom-tip" className="mac-drag-cue-wrap"
        style={rect.rotated
          ? { left: rect.left + rect.width / 2 - long / 2, top: rect.top + rect.height / 2 - short / 2, width: long, height: short, rotate: 90 }
          : { left: rect.left, top: rect.top, width: long, height: short }}
        initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .3 } }}>
        <span className="mac-drag-cue"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5M10.5 7.5v6M7.5 10.5h6"/></svg>Text too small? Tap Zoom and slide to enlarge</span>
      </motion.div>}</AnimatePresence>
      <AnimatePresence>{dragCue && <motion.div key="drag-cue" className="mac-drag-cue-wrap"
        style={rect.rotated
          ? { left: rect.left + rect.width / 2 - long / 2, top: rect.top + rect.height / 2 - short / 2, width: long, height: short, rotate: 90 }
          : { left: rect.left, top: rect.top, width: long, height: short }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .3 }}>
        <span className="mac-drag-cue"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>Drag to look around</span>
      </motion.div>}</AnimatePresence>
      {isTouch() && <>
        <CornerBar>
          <button className="bt surf cu-round" onClick={() => setZoomOpen((o) => !o)} aria-expanded={zoomOpen} aria-label="Zoom"><Zoom size={22}/></button>
        </CornerBar>
        {/* the zoom slider stands upright above its button (to someone reading the screen sideways), where the hint was */}
        <AnimatePresence>{zoomOpen && <motion.div key="zoom" className="surf cu-zoom" initial={{ clipPath: 'inset(-40px 100% -40px -40px round 32px)', opacity: 0 }} animate={{ clipPath: 'inset(-40px -40px -40px -40px round 32px)', opacity: 1, transition: { duration: .42, ease: [.65, 0, .35, 1], delay: .16, opacity: { duration: .12, delay: .2 } } }} exit={{ clipPath: 'inset(-40px 100% -40px -40px round 32px)', opacity: 0, transition: { duration: .36, ease: [.65, 0, .35, 1], opacity: { duration: .1, delay: .26 } } }}>
          <TimeSlider label="Zoom" value={(zoom - 1) / (ZMAX - 1) * 5} onChange={(v) => setZoom(1 + v / 5 * (ZMAX - 1))}/><b>{zoom.toFixed(1)}×</b>
        </motion.div>}</AnimatePresence>
        {!bar?.joystick && <div className={`surf turn-cue${zoomOpen ? ' off' : ''}`}><Rotate size={18}/>Rotate to enlarge</div>}
      </>}
    </>}
    {!isTouch() && <CloseUpBar><div className="surf cu-pill is-words"><BarName sub={<Hint app="projects"/>}>Projects</BarName></div></CloseUpBar>}
  </motion.div>
}

// The description of one achievement (laptop: the card on the right; phone: the box under the certificate).
// the place badge: gold for 1st, silver for 2nd, bronze for 3rd
const placeTone = (place) => (/^1/.test(place) ? 'gold' : /^2/.test(place) ? 'silver' : /^3/.test(place) ? 'bronze' : /recogn/i.test(place) ? 'recog' : 'gold')
// What you can do with a certificate: three small buttons (on a laptop, their names show as you point at them)
function CertActions({ a, onFull }) {
  return <div className="cert-acts">
    {onFull && <button type="button" className="cert-act" onClick={() => onFull(true)} aria-label="Full screen"><Expand size={18}/></button>}
    <a className="cert-act" href={a.image} target="_blank" rel="noreferrer" aria-label="Open certificate"><Out size={18}/></a>
    {a.project && <a className="cert-act" href={a.project} target="_blank" rel="noreferrer" aria-label="View project"><Code size={19}/></a>}
  </div>
}
function CertDetails({ a, onFull }) {
  return <>
    <div className="cert-head">
      <span className={`cert-place ${placeTone(a.place)}`}>{a.place}</span><CertActions a={a} onFull={onFull}/>
    </div>
    <h3>{a.title}</h3>
    <p className="cert-meta">{a.event} · {a.date}</p>
    <p className="cert-summary">{a.summary}</p>
    {a.points.length > 0 && <ul className="cert-points">{a.points.map((p) => <li key={p}>{p}</li>)}</ul>}
  </>
}

// phone details box: everything fits in one box with no scrolling. The text starts at full size and
// steps down a little at a time until it fits the space between the certificate and the buttons.
function CertFit({ a, onFull, max }) {
  const ref = useRef(null)
  const [fs, setFs] = useState(1)
  useLayoutEffect(() => { setFs(1) }, [a, max])
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    if (el.scrollHeight > el.clientHeight + 1 && fs > .62) setFs((f) => Math.round((f - .04) * 100) / 100)
  })
  useEffect(() => { const on = () => setFs(1); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  return <div className="cert-box-fit" ref={ref} style={{ '--fs': fs, maxHeight: max }}>
    <CertDetails a={a} onFull={onFull}/>
  </div>
}

// Achievements: the camera faces the framed certificates above the iMac. Click (or tap) a certificate to
// see it up close with its description; Next pans out to the wall and in to the next one.
function AchievementsView({ certId, getRect, onNext, onPrev, onBack, awards: ACHIEVEMENTS = AWARD_LIST, full = false, onFull, onPick, setPad, setArea, getRatio }) {
  const bar = useContext(BarCtx), { W: vw, H: vh } = useView()
  const phone = isTouch() // phones: the wall is shown sideways; a certificate opens upright with its details below
  const [rect, setRect] = useState(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const r = getRect(); setRect((p) => (!r ? null : p && p.id === r.id && Math.abs(p.left - r.left) + Math.abs(p.top - r.top) + Math.abs(p.width - r.width) < 1 ? p : r))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getRect])
  const a = ACHIEVEMENTS.find((x) => x.id === certId)
  const shown = a && rect && rect.id === certId ? a : null
  // a certificate's buttons wait until it's on screen with the room blurred behind it (then stay put while you
  // flip between certificates); while one is open, Back leads to the wall first
  const [certReady, setCertReady] = useState(false)
  useEffect(() => { if (!certId) setCertReady(false); else if (shown) setCertReady(true) }, [certId, shown])
  // laptop: the keyboard's ← → do what the on-screen arrows do, on the two hackathon wins
  // (laptop: the card lists them all, so next and previous go round all of them; the camera travels along the wall)
  const step = (d) => { const i = ACHIEVEMENTS.findIndex((x) => x.id === certId); if (onPick) onPick(ACHIEVEMENTS[(i + d + ACHIEVEMENTS.length) % ACHIEVEMENTS.length].id); else (d > 0 ? onNext : onPrev)?.() }
  const certWin = !!certId && ACHIEVEMENTS.find((x) => x.id === certId)?.kind !== 'recognition'
  useEffect(() => {
    if (phone || !(certWin || onPick)) return undefined
    const key = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || /input|textarea|select/i.test(e.target?.tagName || '') || e.target?.isContentEditable) return
      if (document.body.classList.contains('menu-open')) return
      if (e.key === 'ArrowRight') { e.preventDefault(); e.stopImmediatePropagation(); step(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); step(-1) }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [phone, certWin, certId, onNext, onPrev, onPick]) // eslint-disable-line react-hooks/exhaustive-deps
  const wins = ACHIEVEMENTS.filter((x) => x.kind !== 'recognition').length
  // full screen: the description folds away and the certificate takes the view (tapping it does the same)
  const fullRef = useRef(full); fullRef.current = full
  useEffect(() => { if (!certId) onFull?.(false) }, [certId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const on = () => onFull?.(!fullRef.current); window.addEventListener('cert-tap', on); return () => window.removeEventListener('cert-tap', on) }, [onFull])
  // phones: the bar itself grows into the description, like the speaker's songs. Going to the next one, the text
  // changes once the card has folded
  const one = bar ? a : null, [card, setCard] = useState(null), [cardRef, cardSize] = useSize()
  useEffect(() => {
    if (!one || !card || card === one) { if (one) setCard(one); return undefined }
    const t = window.setTimeout(() => setCard(one), 220); return () => window.clearTimeout(t)
  }, [one, card])
  useEffect(() => {
    const pd = phone && card && cardSize.h ? document.querySelector('.pd') : null; if (!pd) return
    setPad?.(pd.offsetParent.clientHeight - pd.offsetTop - pd.offsetHeight + 64 + cardSize.h)
  }, [phone, card, cardSize.h, setPad])
  const room = card ? vh - 14 - (vw * .9) * (getRatio?.(card.id) ?? .8) - 10 - 24 - 64 : 0
  // laptop: one card at the end of the bar, like the speaker's. It comes once you've picked one off the wall: that one is
  // open at full size among the rest, and picking another takes the camera along the wall to it. The certificate on
  // screen takes the space that's left
  const cw = Math.min(620, Math.max(440, vw - 780)), spot = cardSpot(vw, cw), cardH = phone || full ? 0 : cardSize.h
  const edge = !phone && bar && certId ? (spot.stack ? cardH && vh - 74 - cardH - 68 - 16 : spot.left - 28) : 0
  useEffect(() => {
    if (!edge) return undefined
    const go = () => setArea?.(spot.stack ? { l: 24, t: 20, r: vw - 24, b: Math.max(160, edge) } : { l: 44, t: 20, r: edge, b: vh - 84 })
    if (!spot.stack) { go(); return undefined }
    const t = window.setTimeout(go, 120); return () => window.clearTimeout(t) // (its height is still changing)
  }, [edge, spot.stack, vw, vh, setArea])
  const atFoot = !phone && a && bar?.slot && createPortal(<div className={`mc-at${full ? ' is-folded' : ''}`} style={{ '--w': `${full ? 412 : cw}px` }}>
    <article className={`surf mc cert-mc${full ? ' is-folded' : ''}${certReady ? ' stay' : ''}`}>
      <div className="mc-fold" inert={full}><div className="mc-in" ref={cardRef}>
        <h2>Achievements</h2>
        <ul className="cert-list">{ACHIEVEMENTS.map((x) => { const on = x.id === certId; return <li key={x.id} className={on ? 'on' : ''}>
          <div className="cert-fold cert-shut" inert={on}><div><button type="button" className="cert-row" onClick={() => onPick?.(x.id)}>
            <img src={x.image} alt="" width="58" height="42"/><span><b>{x.title}</b><small>{x.kind === 'recognition' ? x.event.split(' · ')[0] : x.event}</small></span>
            {x.kind !== 'recognition' && <i className={`cert-place ${placeTone(x.place)}`}>{x.place}</i>}
          </button></div></div>
          <div className="cert-fold cert-open-one" inert={!on}><div><section><CertDetails a={x} onFull={onFull}/></section></div></div>
        </li> })}</ul>
      </div></div>
      <div className="mc-foot">
        <span className="mc-now"><b>{full ? a.title : `${ACHIEVEMENTS.length} certificates`}</b></span>
        {full && <><button className="bt cert-next" onClick={() => step(1)} aria-label="Next certificate" title="Next certificate (→)">Next<Right size={16}/></button>
          <button className="cu-ic" onClick={() => onFull(false)} aria-label="Show the description" title="Show the description"><Expand size={20}/></button></>}
        <button className="bt blk dk-back" onClick={onBack} aria-label="All certificates" title="Back to the whole wall"><Grid size={17}/>All</button>
      </div>
    </article>
  </div>, bar.slot)
  const inBar = phone && one && card && bar.top && createPortal(<article ref={cardRef} className="cert-box in-bar">
    <CertFit a={card} max={Math.max(200, Math.round(room))} onFull={onFull}/>
  </article>, bar.top)
  return <motion.div className="phone-overlay achv-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    {inBar}{atFoot}
    <AnimatePresence>{shown && !full && !phone && bar && !spot.stack && <motion.i key="scrim" className="cert-scrim" aria-hidden="true" style={{ left: spot.left - 24 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .25 }}/>}</AnimatePresence>
    <AnimatePresence>{shown && !full && phone && bar && <motion.i key={`s${shown.id}`} className="cert-scrim-phone" aria-hidden="true" style={{ top: rect.frameBottom + 4 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .25 }}/>}</AnimatePresence>
    <AnimatePresence>{shown && !full && !bar && (phone
      // phone: the framed certificate on the wall up top (the room stays in view), its details below
      ? <motion.div key={shown.id} className="cert-sheet" onClick={(e) => { if (e.target === e.currentTarget) onBack() }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .3 }}>
          {/* a soft blur over the room below the certificate (the frame itself stays sharp) */}
          <i className="cert-scrim-phone" aria-hidden="true" style={{ top: rect.frameBottom + 4 }}/>
          {/* fixed in place, equal gaps above and below; the text sizes itself to fit */}
          <article className="cert-box fixed" style={{ top: rect.frameBottom + 16 }}>
            <CertFit a={shown}/>
          </article>
        </motion.div>
      // laptop: the certificate on the left, this card on the right
      : <div key={shown.id} className="cert-card-wrap" style={{ left: rect.left + rect.width * 1.11 + 24 }}>
          <motion.i className="cert-scrim" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .35 }}/>
          <motion.article className="cert-card" initial={false} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} transition={{ duration: .35, ease: [.2, .8, .2, 1] }}>
            <CertDetails a={shown} onFull={onFull}/>
          </motion.article>
        </div>)}</AnimatePresence>
    {!(certId && !phone && bar) && <CloseUpBar>{!certId
      ? <div className="surf cu-pill is-words"><BarName sub={<Hint app="achievements">{phone ? 'Tap a certificate' : null}</Hint>}>Achievements</BarName></div>
      : certReady && <>
        {/* the hackathon wins: next / previous go between the two of them only. A certificate of recognition has
            just the way back to the whole wall (pick another there). */}
        <div className={`surf cu-pill${certWin && wins > 1 ? '' : ' is-words'}`}>{!(phone && (certWin || full)) && <BarName keep>{certWin ? 'Hackathon wins' : 'Recognition'}</BarName>}
          {certWin && wins > 1 && <><button className="cu-ic k" onClick={onNext} aria-label="Next certificate" title={phone ? undefined : 'Next certificate (→)'}><Right/></button></>}
          {phone && certWin && !full && <BarName sub="Wins">Hackathon</BarName>}
        </div>
        {onFull && phone && full && <button className="bt cert-more" onClick={() => onFull(false)}>Details</button>}
        {phone ? <button className="bt pd-back is-all" onClick={onBack} aria-label="All certificates"><Grid size={17}/>All</button>
          : <button className="bt blk dk-back" onClick={onBack}><Grid size={16}/>All certificates</button>}
      </>}</CloseUpBar>}
  </motion.div>
}

const SONGS = SONG_DATA // content/songs.json (at most 8)
const SONG_LIST = SONGS
// a line of text that scrolls continuously (one direction, looping) when it's too long to fit
// (artist names). Every long name uses the same timing, so they all move together.
function ScrollText({ text }) {
  const box = useRef(null), probe = useRef(null), [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const measure = () => { const b = box.current, p = probe.current; if (b && p) setLong(p.scrollWidth > b.clientWidth + 2) }
    measure(); const ro = new ResizeObserver(measure); if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [text])
  return <small ref={box} className={`scroll-text${long ? ' is-long' : ''}`}>
    <span ref={probe} className="st-probe" aria-hidden={long}>{text}</span>
    {long && <span className="st-track" aria-label={text}><span>{text}</span><span aria-hidden="true">{text}</span></span>}
  </small>
}
// little equaliser bars beside the song that's playing (heights follow the music: --l0 … --l2 on the card)
const Eq = () => <span className="eq" aria-hidden="true"><i/><i/><i/></span>

// The speaker: the camera glides to it and a card lists songs I keep on repeat. Each one plays its
// 30-second preview right here (api/preview.js); the speaker's top pulses with it and the room dims a little.
function MusicPanel({ onClose, onMusic, songs: SONGS = SONG_LIST, disco, onDisco }) {
  const bar = useContext(BarCtx)
  const audio = useRef(null), ctx = useRef(null), an = useRef(null), card = useRef(null)
  const [cur, setCur] = useState(0)
  const [playing, setPlaying] = useState(false), [started, setStarted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [noPreview, setNoPreview] = useState({})
  const [prog, setProg] = useState(0)
  const curRef = useRef(0); curRef.current = cur
  const playAt = (i) => {
    const a = audio.current, song = SONGS[i]; if (!a) return
    if (i === curRef.current && a.src && !a.ended && !noPreview[song.id]) { if (a.paused) a.play().catch(() => {}); else a.pause(); return }
    setCur(i); setProg(0); setLoading(true); setStarted(true)
    a.src = `/api/preview?id=${song.id}`
    // the level meter (and the speaker's pulse) reads the audio through Web Audio
    if (!ctx.current) {
      const C = window.AudioContext || window.webkitAudioContext
      if (C) { try { const c = new C(), src = c.createMediaElementSource(a), x = c.createAnalyser(); x.fftSize = 64; src.connect(x); x.connect(c.destination); ctx.current = c; an.current = x } catch { /* plays without the meter */ } }
    }
    ctx.current?.resume?.()
    a.play().catch(() => {})
  }
  const next = () => playAt((curRef.current + 1) % SONGS.length)
  const playRef = useRef(playAt); playRef.current = playAt
  useEffect(() => {
    const a = new Audio(); a.preload = 'none'; audio.current = a
    const on = (e, f) => a.addEventListener(e, f)
    on('play', () => setPlaying(true)); on('pause', () => setPlaying(false)); on('playing', () => setLoading(false))
    on('timeupdate', () => setProg(a.duration ? a.currentTime / a.duration : 0))
    // the song plays on repeat until another one is picked
    on('ended', () => { a.currentTime = 0; a.play().catch(() => {}) })
    on('error', () => { setLoading(false); setPlaying(false); setNoPreview((m) => ({ ...m, [SONGS[curRef.current].id]: true })) })
    // levels → the equaliser bars and the speaker
    let raf = 0, lv = 0
    const data = new Uint8Array(32)
    const tick = () => {
      let target = 0, b = [0, 0, 0]
      if (an.current && !a.paused) {
        an.current.getByteFrequencyData(data)
        b = [data[2], data[6], data[12]].map((v) => v / 255)
        target = (b[0] + b[1] + b[2]) / 3
      } else if (!a.paused) { const t = performance.now() / 260; b = [.5 + .4 * Math.sin(t), .5 + .4 * Math.sin(t * 1.3 + 1), .5 + .4 * Math.sin(t * .8 + 2)]; target = .5 }
      lv += (target - lv) * .25
      const el = card.current; if (el) b.forEach((v, k) => el.style.setProperty(`--l${k}`, Math.max(.15, v).toFixed(3)))
      onMusic?.({ level: lv, playing: !a.paused })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); a.pause(); a.removeAttribute('src'); a.load(); ctx.current?.close?.(); onMusic?.({ level: 0, playing: false }) }
  }, [onMusic])
  const song = SONGS[cur], missing = noPreview[song.id]
  const stop = (e) => e.stopPropagation()
  const phone = isTouch()
  // laptop: the list folds away and leaves just the player
  const [folded, setFolded] = useState(false), [inRef, inner] = useSize()
  // the songs, with what's playing, the controls and the way back along the foot of the same card
  const list = <div className="mc-fold" inert={folded} style={phone || !inner.h ? undefined : { height: folded ? 0 : inner.h }}><div className="mc-in" ref={inRef}>
      <header className="mc-head"><h3>On my speaker</h3>{onDisco && <button className={`bt mc-disco${disco ? ' on' : ''}`} onClick={onDisco} aria-pressed={disco} title={disco ? 'Turn off the disco lights' : 'Turn on the disco lights'}><Globe size={15}/>Disco</button>}</header>
      <ol className="mc-list">{SONGS.map((s, i) => <li key={s.id}>
        <div className={`music-row${i === cur ? ' on' : ''}${i === cur && playing ? ' is-playing' : ''}`} role="button" tabIndex={0} onClick={() => playAt(i)} onKeyDown={(e) => { if (e.key === 'Enter') playAt(i) }} aria-label={`Play ${s.title}`}>
          <span className="music-n">{i === cur && playing ? <Eq/> : i + 1}</span>
          <img src={s.art} alt="" loading="lazy" width="42" height="42"/>
          <span className="music-text"><b>{s.title}</b><ScrollText text={s.by}/></span>
          <a className="music-go" href={s.href || `https://open.spotify.com/track/${s.id}`} target="_blank" rel="noreferrer" onClick={stop}>Spotify <Out size={12}/></a>
        </div>
      </li>)}</ol>
    </div></div>
  const foot = <>
      {!phone && <img className="mc-art" src={song.art} alt="" width="44" height="44"/>}
      <span className="mc-now"><b>{started ? song.title : 'Song picks'}</b><small>{missing ? 'No preview for this one' : loading ? 'Loading…' : started ? song.by : <Hint app="music"/>}</small></span>
      {missing
        ? <a className="cu-ic o" href={`https://open.spotify.com/track/${song.id}`} target="_blank" rel="noreferrer" aria-label="Open in Spotify"><Out size={16}/></a>
        : <button className="cu-ic k mc-play" onClick={() => playAt(cur)} aria-label={playing ? 'Pause' : 'Play'}>{started && <svg className="mc-ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.5" style={{ strokeDashoffset: 141.4 * (1 - prog) }}/></svg>}{playing ? <Pause size={18}/> : <Play size={18}/>}</button>}
      <button className="cu-ic" onClick={next} aria-label="Next song"><Next/></button>
      {!phone && onDisco && <button className={`cu-ic mc-disco2${disco ? ' on' : ''}`} inert={!folded} onClick={onDisco} aria-pressed={disco} aria-label="Disco lights" title={disco ? 'Turn off the disco lights' : 'Turn on the disco lights'}><Globe size={20}/></button>}
      {!phone && <button className="cu-ic mc-flip" onClick={() => setFolded((f) => !f)} aria-expanded={!folded} aria-label={folded ? 'Show song list' : 'Hide song list'} title={folded ? 'Show song list' : 'Hide song list'}><Chevron size={22}/></button>}
      {bar && !phone && <button className="bt blk dk-back" onClick={bar.onBack} title="Back to the room"><Back size={16}/>Back</button>}
    </>
  const box = <article ref={card} className={`surf mc${phone ? ' is-touch' : folded ? ' is-folded' : ''}`} onClick={stop}>
    {list}<div className="mc-foot">{foot}</div>
  </article>
  // phones: the bar itself grows into the songs (its `top`), and the controls sit in it like any other close-up's
  const inBar = bar && phone && <>{bar.top && createPortal(<article ref={card} className="mc is-touch in-bar" onClick={stop}>{list}</article>, bar.top)}<CloseUpBar>{foot}</CloseUpBar></>
  return <motion.div className="phone-overlay music-overlay" onClick={backdropClose(onClose)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    {inBar || (!bar ? box : bar.slot && createPortal(<div className={`mc-at${folded ? ' is-folded' : ''}`}>{box}</div>, bar.slot))}
  </motion.div>
}

// The files: a box file comes off the shelf and opens; my résumé lies on top of the papers inside.
function ResumeView({ onClose, getRect, setInsets }) {
  const [rect, setRect] = useState(null)
  const [doc, setDoc] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => { loadResume().then(setDoc, () => setFailed(true)) }, [])
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const r = getRect(); setRect((p) => (!r ? null : p && Math.abs(p.left - r.left) + Math.abs(p.top - r.top) + Math.abs(p.width - r.width) + Math.abs(p.height - r.height) < 1 ? p : r))
      // laptop: keep the sheet clear of the bar (two rows of it when the window is narrow)
      const b = parseFloat(document.querySelector('.dk')?.style.getPropertyValue('--bar')) || 0
      setBarH((p) => (p === b ? p : b))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getRect])
  const [barH, setBarH] = useState(0)
  // pinch to zoom (and drag to pan when zoomed) on the sheet; double-tap resets
  const zoomEl = useRef(null), sheetEl = useRef(null), z = useRef({ s: 1, x: 0, y: 0 }), pts = useRef(new Map()), g = useRef(null), moved = useRef(false), lastTap = useRef(0)
  const applyZoom = () => {
    const el = zoomEl.current, box = sheetEl.current; if (!el || !box) return
    const c = z.current, w = box.clientWidth, h = box.clientHeight
    c.s = Math.min(4, Math.max(1, c.s)); c.x = Math.min(0, Math.max(-(c.s - 1) * w, c.x)); c.y = Math.min(0, Math.max(-(c.s - 1) * h, c.y))
    el.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.s})`
  }
  const local = (e) => { const r = sheetEl.current.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const startGesture = () => {
    const p = [...pts.current.values()], c = z.current
    if (p.length >= 2) g.current = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, mid: { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }, s: c.s, x: c.x, y: c.y }
    else if (p.length === 1) g.current = { px: p[0].x, py: p[0].y, x: c.x, y: c.y }
    else g.current = null
  }
  const zoomHandlers = {
    onPointerDown: (e) => { pts.current.set(e.pointerId, local(e)); if (pts.current.size === 1) moved.current = false; startGesture() },
    onPointerMove: (e) => {
      if (!pts.current.has(e.pointerId) || !g.current) return
      pts.current.set(e.pointerId, local(e))
      const p = [...pts.current.values()], c = z.current, s0 = g.current
      if (p.length >= 2 && s0.d) {
        const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), mid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }
        const ns = Math.min(4, Math.max(1, s0.s * d / s0.d)), cx = (s0.mid.x - s0.x) / s0.s, cy = (s0.mid.y - s0.y) / s0.s
        c.s = ns; c.x = mid.x - cx * ns; c.y = mid.y - cy * ns; moved.current = true; applyZoom()
      } else if (p.length === 1 && c.s > 1) {
        const dx = p[0].x - s0.px, dy = p[0].y - s0.py
        if (Math.abs(dx) + Math.abs(dy) > 4) moved.current = true
        c.x = s0.x + dx; c.y = s0.y + dy; applyZoom()
      }
    },
    onPointerUp: (e) => {
      pts.current.delete(e.pointerId); startGesture()
      if (!pts.current.size && !moved.current && e.pointerType === 'touch') {
        const now = performance.now()
        if (now - lastTap.current < 300) { z.current = { s: 1, x: 0, y: 0 }; applyZoom() }
        lastTap.current = now
      }
    },
    onPointerCancel: (e) => { pts.current.delete(e.pointerId); startGesture() },
    onClickCapture: (e) => { if (moved.current) { e.preventDefault(); e.stopPropagation() } }, // a drag isn't a tap on a link
  }
  const touch = isTouch()
  useEffect(() => {
    setInsets(barH ? { bottom: barH + 14, full: viewW() < 900 } : {})
  }, [barH, setInsets])
  useEffect(() => () => setInsets({}), [setInsets])
  const stop = (e) => e.stopPropagation()
  return <motion.div className="phone-overlay resume-overlay" onClick={backdropClose(onClose)} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    {rect && <>
      <motion.div ref={sheetEl} className="resume-sheet" onClick={stop} style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .35 }} {...zoomHandlers}>
        {doc ? <div className="resume-zoom" ref={zoomEl}>
          <img src={doc.url} alt="Résumé of Sameer Palkar" draggable="false"/>
          {doc.links.map((l, i) => <a key={i} className="resume-link" href={l.href} target={l.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" aria-label={l.href.replace(/^(mailto:|tel:|https?:\/\/)/, '')}
            style={{ left: `${l.left}%`, top: `${l.top}%`, width: `${l.width}%`, height: `${l.height}%` }}/>)}
        </div> : <div className="resume-wait">{failed ? <><b>Couldn’t load the résumé</b><span>Use the download button instead.</span></> : <><i className="resume-spin"/><span>Fetching the latest résumé…</span></>}</div>}
      </motion.div>
    </>}
    {/* phones: Google Drive's viewer, since some (Android) have no built-in PDF viewer and would just download it */}
    <CloseUpBar><div className="surf cu-pill" onClick={stop}><BarName sub={touch ? 'Pinch to zoom' : <Hint app="resume"/>}>Résumé</BarName>
      <a className={`cu-ic${touch ? '' : ' o'}`} href={RESUME_DOWNLOAD} download={RESUME_NAME} aria-label="Download résumé" title="Download résumé"><Download/></a>
      <a className={touch ? 'cu-ic' : 'bt cu-tab'} href={touch ? RESUME_VIEW : RESUME_URL} target="_blank" rel="noreferrer" aria-label="Open in a new tab" title="Open in a new tab">{touch ? <Out/> : 'New tab'}</a>
    </div></CloseUpBar>
  </motion.div>
}

// The photo files live in src/photos; content/photos.json says which ones show, in what order, with their captions.
const PHOTO_URLS = Object.fromEntries(Object.entries(import.meta.glob('./photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG}', { eager: true, query: '?url', import: 'default' })).map(([f, url]) => [f.replace(/^.*\//, ''), url]))
const PHOTO_LIST = PHOTO_DATA.filter((p) => PHOTO_URLS[p.file])
const PHOTOS = PHOTO_LIST.map((p) => PHOTO_URLS[p.file])
const PHOTO_SRCS = PHOTOS
const PHOTO_INFO = PHOTO_LIST.map((p) => (p.caption ? [p.caption, p.when || '', p.focus, p.mirror] : null))
const PHOTO_CAPS = PHOTO_INFO

// The camera, picked up: photos appear on its rear screen, with buttons to step through them.
function CameraView({ onClose, getRect, photos: PHOTOS = PHOTO_SRCS, info: PHOTO_INFO = PHOTO_CAPS, start = 0 }) {
  const bar = useContext(BarCtx)
  const [rect, setRect] = useState(null)
  const [i, setI] = useState(start)
  useEffect(() => { setI(start) }, [start])
  useEffect(() => {
    let raf = 0
    const tick = () => { const r = getRect(); setRect((p) => (!r ? null : p && Math.abs(p.left - r.left) + Math.abs(p.top - r.top) + Math.abs(p.width - r.width) < 1 ? p : r)); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getRect])
  const n = PHOTOS.length
  const step = (d) => { n && setI((v) => (v + d + n) % n) }
  useEffect(() => {
    const key = (e) => { if (natesKeys(e)) return; if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); step(-1) } if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); step(1) } }
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true)
  })
  return <motion.div className="phone-overlay" onClick={backdropClose(onClose)} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    {rect && <>
      {/* rear screen: on an upright phone the camera is turned sideways, so the picture is too */}
      <motion.div className="cam-screen" onClick={(e) => e.stopPropagation()}
        style={rect.rotated
          ? { left: rect.left + rect.width / 2 - rect.height / 2, top: rect.top + rect.height / 2 - rect.width / 2, width: rect.height, height: rect.width, rotate: 90 }
          : { left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .4 }}>
        {n ? <AnimatePresence initial={false} mode="popLayout"><motion.div key={i} className="cam-shot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .25 }}>
            {/* every shot fills the viewfinder; portrait ones are cropped around their subject */}
            <img className="cam-photo" src={PHOTOS[i]} alt={PHOTO_INFO[i]?.[0] || ''} style={{ objectPosition: PHOTO_INFO[i]?.[2] || '50% 50%', transform: PHOTO_INFO[i]?.[3] ? 'scaleX(-1)' : undefined }}/>
            {PHOTO_INFO[i] && <span className="cam-caption"><b>{PHOTO_INFO[i][0]}</b><small>{PHOTO_INFO[i][1]}</small></span>}
          </motion.div></AnimatePresence>
          : <div className="cam-empty"><b>No photos yet</b><span>more coming soon</span></div>}
        <span className="cam-hud">{n ? `${i + 1} / ${n}` : '0 / 0'}</span>
      </motion.div>
    </>}
    {(() => {
      const nav = <><button className={`cu-ic${isTouch() ? '' : ' o'}`} onClick={() => step(-1)} disabled={n < 2} aria-label="Previous photo" title={isTouch() ? undefined : 'Previous photo (←)'}><Left/></button>
        {isTouch() && <Count n={n ? i + 1 : 0} of={n}/>}
        <button className="cu-ic k" onClick={() => step(1)} disabled={n < 2} aria-label="Next photo" title={isTouch() ? undefined : 'Next photo (→)'}><Right/></button></>
      // phones: the camera fills the screen sideways, so its controls sit in the corners, turned with it
      return isTouch()
        ? rect && <><CornerBar><div className="surf cu-pill">{nav}</div></CornerBar>{!bar?.joystick && <div className="surf turn-cue"><Rotate size={18}/>Rotate to enlarge</div>}</>
        : <CloseUpBar><div className="surf cu-pill" onClick={(e) => e.stopPropagation()}><BarName sub={<Hint app="photos"/>}>Photos</BarName><Count n={n ? i + 1 : 0} of={n}/>{nav}</div></CloseUpBar>
    })()}
  </motion.div>
}

// Phones: an on-screen joystick. Push up/down to walk forward/back, left/right to turn; how far you push
// sets the speed. Letting go springs the knob back to the middle.
function Joystick({ onStick, away }) {
  const base = useRef(null), [knob, setKnob] = useState({ x: 0, y: 0, active: false })
  // switched to from Settings: the panel is still there, so it waits for it to shrink first
  const [late] = useState(() => document.body.classList.contains('menu-open'))
  const R = 33 // how far the knob travels from the centre (px)
  const move = (e) => {
    const r = base.current.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2
    let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy)
    if (d > R) { dx = dx / d * R; dy = dy / d * R }
    setKnob({ x: dx, y: dy, active: true })
    // a small dead zone in the middle, then a smooth ramp to full speed
    const ease = (v) => { const a = Math.abs(v); return a < .18 ? 0 : Math.sign(v) * ((a - .18) / .82) ** 1.3 }
    onStick(ease(dx / R), ease(-dy / R))
    window.dispatchEvent(new CustomEvent('joystick-move'))
  }
  const end = () => { setKnob({ x: 0, y: 0, active: false }); onStick(0, 0) }
  useEffect(() => () => onStick(0, 0), [onStick])
  // it stays put while something is open, out of sight, and comes back once the bar has made room for it
  return <div className={`joystick${late ? ' late' : ''}${away ? ' away' : ''}`} inert={away} aria-label="Movement joystick: drag to walk and turn">
    <div ref={base} className={`surf joy-base${knob.active ? ' on' : ''}`}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={(e) => { if (knob.active) move(e) }} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <span className="joy-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)`, transition: knob.active ? 'none' : 'transform .25s cubic-bezier(.2,.8,.2,1.2)' }}/>
    </div>
  </div>
}

export default function App() {
  const [loading, setLoading] = useState(true)
  const [sceneReady, setSceneReady] = useState(false)
  const [clockHour, setClockHour] = useState(systemHour)
  const [manualHour, setManualHour] = useState(null) // null = follow the system clock
  const hour = manualHour ?? clockHour
  const [hotspot, setHotspot] = useState(null)
  const [systemOpen, setSystemOpen] = useState(false)
  // phone held sideways: keep the portrait layout (turned back) in the book, camera, achievements and
  // computer close-ups. Everywhere else, ask to turn the phone upright.
  const [land, setLand] = useState(phoneLandscape)
  useEffect(() => {
    const on = () => setLand(phoneLandscape())
    window.addEventListener('resize', on); window.addEventListener('orientationchange', on)
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on) }
  }, [])
  const [systemApp, setSystemApp] = useState('about')
  const [certId, setCertId] = useState(null) // the certificate open on the achievements wall
  const landOK = systemOpen && ['photos', 'projects'].includes(systemApp) // (the book and the achievements wall are portrait only on phones) // (the achievements wall is portrait only on phones)
  // (the computer too: same portrait layout, turned back, as the book and the camera)
  useLayoutEffect(() => { setPortraitLock(land); window.dispatchEvent(new Event('portrait-lock')) }, [land])
  const sceneRef = useRef(null)
  const updateHotspot = useCallback((v) => setHotspot(v), [])
  const updateSystem = useCallback((open, app) => { if (open && app) setSystemApp(app); setSystemOpen(open) }, [])
  const updateReady = useCallback(() => setSceneReady(true), [])
  const updateCert = useCallback((id) => setCertId(id), [])
  const [load, setLoad] = useState({ progress: 0, loaded: 0, total: 0 })
  const updateProgress = useCallback((progress, loaded, total) => setLoad((prev) => (progress - prev.progress > .005 || progress >= 1 ? { progress, loaded, total } : prev)), [])
  const [introPhase, setIntroPhase] = useState('hidden') // hidden → center → corner
  const [showCue, setShowCue] = useState(false)
  // Nate's two hellos: 'start' opens the walkthrough, 'end' comes after Start exploring
  const [nateHello, setNateHello] = useState({ n: 0, kind: 'end' }), [helloLock, setHelloLock] = useState(false)
  useEffect(() => {
    let next = 0
    const say = (text, extra = {}) => setNateHello((h) => ({ n: h.n + 1, kind: 'say', text, ...extra }))
    const on = (e) => {
      const d = e.detail || {}, text = tossLine(d); if (!text || d.count === 5) { window.clearTimeout(next); return } // (the fifth one in: no comment, NateParty is about to start)
      window.clearTimeout(next)
      if (d.pickup) {
        // first pick-up: his opener, then how to play (for this device)
        say(text, { ms: 2600, sticky: true })
        next = window.setTimeout(() => say(isTouch()
          ? 'Face the bin by the plant. Press and hold to aim, let go when the arc lands in it.'
          : 'Take it to the bin by the plant. Press and hold to aim, let go when the arc lands in it.', { ms: 7000, sticky: true }), 2900)
        return
      }
      say(text, { at: d.at, long: !!d.done })
    }
    const quit = () => window.clearTimeout(next) // (put back before the how-to came up: it doesn't)
    window.addEventListener('paper-toss', on); window.addEventListener('paper-quit', quit)
    return () => { window.removeEventListener('paper-toss', on); window.removeEventListener('paper-quit', quit); window.clearTimeout(next) }
  }, [])
  const finishLoading = useCallback(() => {
    setLoading(false); setIntroPhase('center')
    window.setTimeout(() => setIntroPhase('corner'), 1500)
    window.setTimeout(() => setNateHello((h) => ({ n: h.n + 1, kind: 'start' })), 2400)
  }, [])
  // after the look-around cue goes, the list of things to explore shows once
  const [showExplore, setShowExplore] = useState(false)
  const [tourStep, setTourStep] = useState('walk') // walk → look → (explore card) → done
  // phones: 'joystick' (walk freely) or 'buttons' (the full bar stays open; tap a place to go there), picked
  // at the start of the walkthrough (null until then)
  const [moveMode, setMoveMode] = useState(null)
  const touchUI = isTouch(), buttonsMode = touchUI && moveMode === 'buttons'
  // a close-up's camera move: until it lands, only Back and Nate are on screen; the rest appears the moment it does
  const [camLanded, setCamLanded] = useState(false)
  const [certFull, setCertFull] = useState(false)
  useEffect(() => { sceneRef.current?.setCertFull?.(certFull) }, [certFull])
  const certPick = useCallback((id) => sceneRef.current?.hopCert?.(id), [])
  const setCertArea = useCallback((r) => sceneRef.current?.setCertArea?.(r), [])
  const setCertPad = useCallback((px) => sceneRef.current?.setCertPad?.(px), []), certRatio = useCallback((id) => sceneRef.current?.certRatio?.(id), [])
  // only the first move into a close-up hides the controls: once it has landed they stay put (page turns,
  // next certificate…) until you go back to the room
  const onCamSettled = useCallback((v) => { if (v) setCamLanded(true) }, [])
  useEffect(() => { if (!systemOpen) setCamLanded(false) }, [systemOpen])
  useEffect(() => { document.body.classList.toggle('cam-moving', systemOpen && !camLanded); return () => document.body.classList.remove('cam-moving') }, [systemOpen, camLanded])
  // phones: each control style is taught once per visit. The one picked at the start is taught by the
  // walkthrough; the first switch to the other one later shows just its own steps (never again after that)
  const taught = useRef(new Set())
  const [mini, setMini] = useState(null) // { mode, step } while a mini how-to is on screen
  const tourDone = tourStep === 'done'
  const changeMode = useCallback((m) => {
    setMoveMode(m); if (!m) return
    setMini(tourDone && !taught.current.has(m) ? { mode: m, step: 'walk' } : null)
    taught.current.add(m)
  }, [tourDone])
  // while that mini how-to runs, the menu is locked just like in the first walkthrough: in buttons mode only
  // the button being taught (Work, then Life) opens, as a preview; in joystick mode the menu waits
  const miniOn = !!(touchUI && mini && mini.mode === moveMode && tourDone)
  const miniDone = useCallback(() => setMini((x) => (x?.mode === 'buttons' && x.step === 'walk' ? { ...x, step: 'play' } : null)), [])
  // Nate's first question: Show me around, or Skip (phones still pick how to move; then he says where help is)
  const [skipped, setSkipped] = useState(false), [stuck, setStuck] = useState(false)
  const endSkip = useCallback((mode) => {
    setShowCue(false); setTourStep('done')
    window.setTimeout(() => { setStuck(true); setNateHello((h) => ({ n: h.n + 1, kind: 'skip', text: mode === 'joystick' ? 'No problem. If you get stuck, open the menu and tap Instructions.' : mode === 'buttons' ? 'No problem. If you get stuck, tap Help.' : 'No problem. If you get stuck, open Instructions.' })) }, 350)
    window.setTimeout(() => setStuck(false), 6400)
  }, [])
  const answerTour = useCallback((yes) => {
    if (yes) { window.setTimeout(() => setShowCue(true), 150); return }
    if (touchUI) { setSkipped(true); window.setTimeout(() => setShowCue(true), 150) } else endSkip(null)
  }, [touchUI, endSkip])
  const pickMode = useCallback((m) => { changeMode(m); if (skipped) endSkip(m) }, [changeMode, skipped, endSkip])
  useEffect(() => { const on = (e) => { if (e.detail) setStuck(false) }; window.addEventListener('bar-panel', on); return () => window.removeEventListener('bar-panel', on) }, [])
  // one step leads to the next; the card stays up and changes shape around each
  // (joystick and laptop: walk → look → settings → the bar; phones in buttons mode: Work → Life → Settings → look around)
  const dismissCue = useCallback(() => {
    const order = buttonsMode ? ['walk', 'play', 'settings', 'look'] : ['walk', 'look', 'settings', 'demo']
    const next = order[order.indexOf(tourStep) + 1]
    if (next) setTourStep(next); else setShowExplore(true)
  }, [tourStep, buttonsMode])
  // Start exploring: the bar stays greyed from now until Nate's "Need me?" hello has gone (with a backstop, in case it never shows)
  const dismissExplore = useCallback(() => { setHelloLock(true); window.setTimeout(() => setHelloLock(false), 12000); setShowExplore(false); setShowCue(false); setTourStep('done'); window.setTimeout(() => setNateHello((h) => ({ n: h.n + 1, kind: 'end' })), 700) }, [])
  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__nateHello = (kind = 'end') => setNateHello((h) => ({ n: h.n + 1, kind }))
    // dev only: skip the walkthrough (Nate is locked until it's done)
    window.__skipTour = () => { setShowCue(false); setShowExplore(false); setTourStep('done') }
    window.__moveMode = (m) => setMoveMode(m) // dev only: 'joystick' | 'buttons'
  }, [])
  // only the control being taught is live; after "Start exploring" everything is
  useEffect(() => {
    const scene = sceneRef.current; if (!scene?.setControls) return
    // nothing works until the first cue is on screen (the name intro plays first)
    scene.setControls(tourStep === 'done' ? (miniOn ? { walk: true, look: true, open: false } : { walk: true, look: true, open: true })
      : tourStep === 'walk' ? { walk: showCue && introPhase === 'corner' && (!touchUI || !!moveMode), look: false, open: false }
      : tourStep === 'play' ? { walk: true, look: false, open: false }
      : tourStep === 'look' && !showExplore ? { walk: buttonsMode, look: true, open: false }
      : { walk: false, look: false, open: false })
  }, [tourStep, showExplore, introPhase, showCue, moveMode, touchUI, buttonsMode, miniOn])
  const setStick = useCallback((x, y) => sceneRef.current?.setStick?.(x, y), [])
  // disco lights (at the speaker): on Back, the room returns to normal first, then the camera pans out
  const [disco, setDisco] = useState(false)
  useEffect(() => { sceneRef.current?.setDisco?.(disco) }, [disco])
  useEffect(() => { if (!(systemOpen && systemApp === 'music')) setDisco(false) }, [systemOpen, systemApp])
  const closeSystem = () => {
    if (disco) { setDisco(false); window.setTimeout(() => sceneRef.current?.closeSystem(), 1300); return }
    sceneRef.current?.closeSystem()
  }
  // ── Nate ──
  const [nateMsgs, setNateMsgs] = useState([]), [nateBusy, setNateBusy] = useState(false), [tourOn, setTourOn] = useState(false)
  // the first close-up someone opens: Nate says, once, that he can be asked about it from in here too
  useEffect(() => {
    if (!systemOpen || !camLanded || tourStep !== 'done' || tourOn || !tipSeen(nateNow.current.systemApp)) return undefined // (first time in here: he's showing how it works)
    try { if (localStorage.getItem('nate-closeup-tip')) return undefined } catch { /* private mode: just show it */ }
    const t = window.setTimeout(() => {
      try { localStorage.setItem('nate-closeup-tip', '1') } catch { /* fine */ }
      setNateHello((h) => ({ n: h.n + 1, kind: 'say', text: touchUI ? 'Press and hold anywhere to ask me about this.' : 'Press N anytime to ask me about this.', ms: touchUI ? 3600 : 3000 }))
    }, 1400)
    return () => window.clearTimeout(t)
  }, [systemOpen, camLanded, tourStep, tourOn, touchUI])
  const nateNow = useRef({}); nateNow.current = { msgs: nateMsgs, systemOpen, systemApp, buttonsMode, closeSystem }
  const screenNow = useCallback(() => describeScreen({ scene: sceneRef.current, systemOpen: nateNow.current.systemOpen, systemApp: nateNow.current.systemApp, touch: touchUI, buttonsMode: nateNow.current.buttonsMode }), [touchUI])
  // walk to a place and open it (leaving any close-up first)
  // `inside` goes one step further once the close-up is open: a note or project on the computer,
  // or one certificate on the awards wall
  const nateInside = useCallback((inside) => {
    if (!inside) return
    if (inside.note || inside.project) { window.__macOpen = { ...inside, at: Date.now() }; window.dispatchEvent(new CustomEvent('mac-open', { detail: inside })); return }
    if (inside.cert) {
      const t0 = Date.now()
      const wait = () => { if (Date.now() - t0 > 20000) return; if (nateNow.current.systemOpen && !sceneRef.current?.busy()) { sceneRef.current?.openCert?.(inside.cert); return } window.setTimeout(wait, 150) }
      window.setTimeout(wait, 600)
    }
  }, [])
  const nateGo = useCallback((place, inside) => {
    window.dispatchEvent(new CustomEvent('nate-close'))
    const sc = sceneRef.current, { systemOpen: open, systemApp: app } = nateNow.current; if (!sc) return
    if (open && app === place) { nateInside(inside); return }
    if (open) sc.switchTo(place); else sc.goTo(place)
    const t0 = Date.now()
    const wait = () => {
      if (Date.now() - t0 > 20000) return
      if (!nateNow.current.systemOpen && !sc.busy() && sc.hotspotId() === place) { sc.openSpot(); nateInside(inside); return }
      window.setTimeout(wait, 120)
    }
    window.setTimeout(wait, 350)
  }, [nateInside])
  const startTour = useCallback(() => {
    window.dispatchEvent(new CustomEvent('nate-close'))
    if (nateNow.current.systemOpen) { nateNow.current.closeSystem(); window.setTimeout(() => setTourOn(true), 1100) } else setTourOn(true)
  }, [])
  // every message goes to the agent (api/nate.js): it searches his content, answers with citations, and may act
  const nateSend = useCallback(async (text) => {
    const history = [...nateNow.current.msgs, { role: 'user', content: text }]
    setNateMsgs(history)
    const say = (content, extra = {}) => setNateMsgs((m) => [...m, { role: 'assistant', content, ...extra }])
    setNateBusy(true)
    try {
      const r = await fetch('/api/nate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: history.filter((m) => !m.error).map(({ role, content }) => ({ role, content })), screen: screenNow(), ui: uiMap(), device: touchUI ? 'phone' : 'laptop' }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        const why = { 'no-key': 'I’m offline right now: my AI isn’t connected yet.', quota: 'I’ve hit my free limit for the moment. Give me a minute and ask again.', 'slow-down': 'Easy, one at a time! Give me a few seconds.' }[d.error]
        const msg = why || 'Something went wrong on my end. Try asking again?'
        say(msg, { error: true }); return { reply: msg, error: true }
      }
      const a = d.action
      // what the answer is about (down to the note, project or certificate), else the place Nate suggested:
      // the buddy points at it if it's on screen
      const t = nateTarget(d.citations) || (a?.type === 'suggest' || a?.type === 'go' ? { place: a.place } : null)
      const target = t && a?.type === 'go' && a.place !== t.place ? { place: a.place } : t
      say(d.reply, target ? { place: target.place, open: target.open, label: target.label } : {})
      if (a?.type === 'tour') window.setTimeout(startTour, 1100)
      return { reply: d.reply, target, steps: Array.isArray(d.steps) && d.steps.length ? d.steps : null }
    } catch {
      const msg = 'I can’t reach my brain right now. Check your connection and try again?'
      say(msg, { error: true }); return { reply: msg, error: true }
    } finally { setNateBusy(false) }
  }, [nateGo, screenNow, startTour, touchUI])
  const nateCtx = { messages: nateMsgs, busy: nateBusy, send: nateSend, go: nateGo }
  // where a place in the room is on screen right now (null when it's out of view): for Nate to point at
  // how much of something in the room is under the interface (measured a few times a second): he doesn't circle that
  const coverAt = useRef({ t: 0, rs: [] })
  const cueCover = useCallback((b, more) => {
    const c = coverAt.current, t = performance.now(); if (t - c.t > 150) { c.t = t; c.rs = uiRects(0, false, true) }
    return hitArea({ x: b.x - b.rx, y: b.y - b.ry, w: b.rx * 2, h: b.ry * 2 }, [...c.rs, more], 3) / (b.rx * b.ry * 4)
  }, [])
  // (not while the file is still sliding back into the cabinet: Nate waits until it's in)
  const cueBox = useCallback((id) => (sceneRef.current?.puttingBack?.() ? null : sceneRef.current?.spotBox?.(id) || null), [])
  const nateSpot = useCallback((place) => sceneRef.current?.inView?.().find((x) => x.id === place) || null, [])
  const getTourSpot = useCallback(() => sceneRef.current?.inView?.()[0] || null, [])
  const getPhoneRect = useCallback(() => sceneRef.current?.phoneScreenRect() ?? null, [])
  const getCameraRect = useCallback(() => sceneRef.current?.cameraScreenRect() ?? null, [])
  const setMusic = useCallback((m) => sceneRef.current?.setMusic?.(m), [])
  const getCertRect = useCallback(() => sceneRef.current?.certRect?.() ?? null, [])
  const getComputerRect = useCallback(() => sceneRef.current?.computerScreenRect?.() ?? null, [])
  const setBookSide = useCallback((side) => sceneRef.current?.setBookSide?.(side), [])
  const getBookRect = useCallback(() => sceneRef.current?.focusRect('about') ?? null, [])
  const getResumeRect = useCallback(() => sceneRef.current?.resumeRect?.() ?? null, [])
  const setResumeInsets = useCallback((v) => sceneRef.current?.setResumeInsets?.(v), [])
  // fetch the résumé in the background once the room is up, so it's already on the sheet in the file
  // (after the loading screen has gone: rendering the PDF takes the browser a moment, which showed as a hitch in its animation)
  useEffect(() => {
    if (!sceneReady || loading) return
    const t = window.setTimeout(() => loadResume().then((r) => sceneRef.current?.setResumePage(r.canvas, r.aspect)).catch(() => {}), 2500)
    return () => window.clearTimeout(t)
  }, [sceneReady, loading])
  useEffect(() => { sceneRef.current?.setTimeOfDay(hour) }, [hour, sceneReady])
  // dragging the time slider lights the room directly, without re-rendering the whole app each move
  useEffect(() => { const on = (e) => sceneRef.current?.setTimeOfDay(e.detail); window.addEventListener('time-live', on); return () => window.removeEventListener('time-live', on) }, [])
  useEffect(() => { const timer = window.setInterval(() => setClockHour(systemHour()), 60000); return () => window.clearInterval(timer) }, [])
  // the bar: a close-up puts its own controls into it (slot), and gets its way back from it. `top` is the room above them (the speaker's songs, on a phone)
  const [slot, setSlot] = useState(null), [top, setTop] = useState(null), [zooming, setZooming] = useState(false)
  const bar = { slot, top, setZooming, onBack: closeSystem, joystick: touchUI && !buttonsMode }
  // phones: these fill the screen sideways, so their controls sit in the corners instead of in the bar, which stays as it is
  const corner = touchUI && systemOpen && ['photos', 'projects'].includes(systemApp)
  const Dock = touchUI ? PhoneDock : LaptopDock
  const cardStep = introPhase !== 'corner' || systemOpen ? null : showExplore ? 'explore' : showCue && (!touchUI || moveMode) && !tourDone ? tourStep : null
  const touring = !tourDone && !showExplore
  return <NateCtx.Provider value={nateCtx}><BarCtx.Provider value={bar}><main className="app-shell"><OfficeScene sceneRef={sceneRef} onHotspot={updateHotspot} onSystem={updateSystem} onReady={updateReady} onProgress={updateProgress} onCert={updateCert} onSettled={onCamSettled}/>
    <div className="ambient-vignette"/>
    <AnimatePresence>{loading && <Loader progress={load.progress} loaded={load.loaded} total={load.total} ready={sceneReady} onEnter={finishLoading}/>}</AnimatePresence>
    <AnimatePresence>{land && !landOK && <RotateBack key="rotate-back"/>}</AnimatePresence>
    <AnimatePresence>{systemOpen && (systemApp === 'contact'
      ? <PhoneScreen key="phone" onClose={closeSystem} getRect={getPhoneRect}/>
      : systemApp === 'about'
      ? <BookPages key="book" onClose={closeSystem} getRect={getBookRect} setSide={setBookSide}/>
      : systemApp === 'photos'
      ? <CameraView key="camera" onClose={closeSystem} getRect={getCameraRect}/>
      : systemApp === 'projects'
      ? <ComputerView key="system" onClose={closeSystem} getRect={getComputerRect}/>
      : systemApp === 'music'
      ? <MusicPanel key="music" onClose={closeSystem} onMusic={setMusic} disco={disco} onDisco={() => setDisco((d) => !d)}/>
      : systemApp === 'achievements'
      ? <AchievementsView key="achievements" certId={certId} getRect={getCertRect} onNext={() => sceneRef.current?.nextCert(1)} onPrev={() => sceneRef.current?.nextCert(-1)} onBack={() => sceneRef.current?.backToWall()} full={certFull} onFull={setCertFull} onPick={certPick} setPad={setCertPad} setArea={setCertArea} getRatio={certRatio}/>
      : <ResumeView key="resume" onClose={closeSystem} getRect={getResumeRect} setInsets={setResumeInsets}/>)}</AnimatePresence>
    {!loading && <div className={`hud${systemOpen ? ' is-interacting' : ''}`}>
      {introPhase !== 'hidden' && !systemOpen && <NameTag phase={introPhase}/>}
      {introPhase === 'corner' && (!touchUI || moveMode) && <>
        <Dock key={touchUI ? 'phone' : 'laptop'} hour={hour} auto={manualHour === null} onHour={setManualHour} onAuto={() => { setManualHour(null); setClockHour(systemHour()) }} hotspot={hotspot}
          onGo={(id) => { window.dispatchEvent(new CustomEvent('spot-go')); if (systemOpen) sceneRef.current?.switchTo(id); else sceneRef.current?.goTo(id) }} onOpen={() => sceneRef.current?.openSpot()}
          interacting={systemOpen} onBack={closeSystem} locked={tourStep !== 'done' || miniOn || helloLock}
          spotsLocked={(tourStep !== 'done' && !(tourStep === 'demo' && !showExplore)) || miniOn || helloLock}
          workLocked={(tourStep !== 'done' && !(buttonsMode && tourStep === 'walk')) || (miniOn && !(buttonsMode && mini.step === 'walk')) || helloLock}
          playLocked={(tourStep !== 'done' && !(buttonsMode && tourStep === 'play')) || (miniOn && !(buttonsMode && mini.step === 'play')) || helloLock}
          teach={buttonsMode && showCue && touring ? { walk: 'work', play: 'life', settings: 'set' }[tourStep] || null : miniOn && buttonsMode ? { walk: 'work', play: 'life' }[mini.step] || null : null}
          preview={showCue && tourStep === 'demo' && !showExplore} hidden={showExplore && !systemOpen} hint={stuck} touring={touring && tourStep !== 'demo'}
          buttonsMode={buttonsMode} moveMode={moveMode} onMoveMode={changeMode}
          ownBack={(systemOpen && !touchUI && systemApp === 'music') || !!certId} corner={corner} turnHint={corner && !land && !zooming} songs={systemOpen && (systemApp === 'music' || (!!certId && !certFull))} tall={!!certId} nudge={!!certId && !certFull} landed={camLanded} setSlot={setSlot} setTop={setTop}/>
        {touchUI && moveMode === 'joystick' && <Joystick onStick={setStick} away={systemOpen}/>}
      </>}
      {touchUI && <ModeChoice show={showCue && !moveMode && tourStep === 'walk' && introPhase === 'corner' && !systemOpen} onPick={pickMode}/>}
      <WalkCard step={cardStep || (miniOn && introPhase === 'corner' && !systemOpen ? mini.step : null)} onDone={miniOn ? miniDone : dismissCue} onStart={dismissExplore} moveMode={moveMode} mini={miniOn}/>
      {tourOn && <NateTour mode={touchUI ? (buttonsMode ? 'buttons' : 'joystick') : 'laptop'} getSpot={getTourSpot} onEnd={() => setTourOn(false)}/>}
      {introPhase === 'corner' && <NateCue id={!showCue && !showExplore && !mini && !helloLock && tourStep === 'done' && !systemOpen ? hotspot : null} boxOf={cueBox} cover={cueCover}/>}
      <NateTip app={systemOpen && camLanded && tourStep === 'done' && !tourOn && !certId ? systemApp : null} scene={sceneRef}/>
    </div>}
    {!loading && <TossBar/>}
    {!loading && <NateParty/>}
    <NateBuddy locked={loading || tourStep !== 'done' || introPhase !== 'corner'} onAsk={nateSend} room={!systemOpen} spotAt={nateSpot} hello={nateHello} closeUp={systemOpen ? systemApp : null} onHelloLock={setHelloLock} onTour={answerTour}/>
  </main></BarCtx.Provider></NateCtx.Provider>
}

// for the admin app's live preview (the same views, shown with the draft content)
export { BookPages, PhoneScreen, CameraView, MusicPanel, AchievementsView, NameTag, bookLayout, defaultBreaks, CONTACT_LOOK, ComputerView }
