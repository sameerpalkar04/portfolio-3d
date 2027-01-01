// The bar along the bottom. Laptop: separate pills; click one and the others step away while it widens, grows
// and becomes its panel. Phones: one bar (joystick: Interact and the menu; buttons: Work, Life, Settings, Help)
// that grows into its panel the same way, and becomes the close-up's bar when something is open.
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BarCtx, EASE, isTouch, useSize, useView } from './hooks'
import { ALL_SPOTS, FUN_SPOTS, SPOTS, barName } from './spots'
import { HelpContent, PlacesContent, SettingsContent } from './panels'
import { Back, Burger, Cross, SunMoon, Rotate } from './icons'

const fire = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }))

// what both bars share: which panel is open, where you're headed, and who can open what
function useDock({ hotspot: hotspotNow, onGo: goNow, interacting }) {
  // picking a place from the bar: until the camera gets there, the bar shows that place (not whatever the camera
  // sweeps past on the way); the moment it settles there, hand back to the live spot
  const [goingTo, setGoingTo] = useState(null)
  useEffect(() => { if (!goingTo) return undefined; const t = window.setTimeout(() => setGoingTo(null), 2200); return () => window.clearTimeout(t) }, [goingTo])
  useEffect(() => { if (goingTo && hotspotNow === goingTo) setGoingTo(null) }, [goingTo, hotspotNow])
  const [panel, setPanel] = useState(null), root = useRef(null)
  const onGo = (id) => { setPanel(null); setGoingTo(id); goNow(id) }
  useEffect(() => { fire('bar-panel', panel) }, [panel])
  // the walkthrough opens and closes panels itself
  useEffect(() => { const on = (e) => setPanel(e.detail); window.addEventListener('bar-demo', on); return () => window.removeEventListener('bar-demo', on) }, [])
  useEffect(() => { setPanel(null) }, [interacting])
  useEffect(() => {
    if (!panel) return undefined
    const away = (e) => { if (!root.current?.contains(e.target) && !document.body.classList.contains('touring')) setPanel(null) }
    const esc = (e) => { if (e.key === 'Escape') setPanel(null) }
    window.addEventListener('pointerdown', away); window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc) }
  }, [panel])
  return { root, panel, setPanel, onGo, goingTo, hotspot: goingTo || hotspotNow }
}
// true for a moment after a panel closes, while everything makes its way back
function useJustClosed(open, ms = 1150) {
  const [on, setOn] = useState(false), was = useRef(open)
  useLayoutEffect(() => {
    if (was.current && !open) { setOn(true); was.current = open; const t = window.setTimeout(() => setOn(false), ms); return () => window.clearTimeout(t) }
    was.current = open; if (open) setOn(false)
    return undefined
  }, [open, ms])
  return on || (was.current && !open)
}

// Opening something: INTERACT fades, the row slides over (if it needs to) so that everything together stays centred,
// then what's open brings in its own controls. Back is the same thing in reverse. (The timings are in ui.css.)
const OUT = 240 // ms: the controls stay that long while they fade
// what a bar was showing at the last moment something was open, kept while it fades
function useKept(on, v) { const r = useRef(v); if (on) r.current = v; return r.current }
// true once the sequence has played: later changes inside a close-up don't wait for it again
function useSettled(on, ms = 1150) {
  const [v, setV] = useState(false)
  useEffect(() => { if (!on) { setV(false); return undefined } const t = window.setTimeout(() => setV(true), ms); return () => window.clearTimeout(t) }, [on, ms])
  return v
}

const H = 44, FOOT = 56, W = { set: 44, help: 96, life: 52, work: 56, places: 388, go: 118 }, GAP = 8 // the pills' height, a panel's bottom row, and the pills' widths

// where a card of this width ends up when it's the end of the row (or above it, when the two don't fit side by side)
// (`nudge`: with the certificates' card the whole row sits a little to the right, as far as there's room)
const nudgeBy = (vw, total) => Math.max(0, Math.min(48, (vw - 32 - total) / 2))
export const cardSpot = (vw, w) => { const row = (vw < 760 ? W.work : W.places) + W.set + W.help + W.life + 3 * GAP, all = row + GAP + w, stack = all > vw - 32; return { stack, left: stack ? (vw - w) / 2 : (vw - all) / 2 + row + GAP + nudgeBy(vw, all) } }

export function LaptopDock(p) {
  const { interacting, onBack, onOpen, locked, spotsLocked = locked, preview, hidden, hint, ownBack, setSlot } = p
  const { W: vw, H: vh } = useView()
  const d = useDock(p), { panel, setPanel, hotspot } = d
  const here = locked || d.goingTo ? null : ALL_SPOTS.find((s) => s.id === hotspot)
  const fold = vw < 760 // narrow windows: the five places fold into Work
  useEffect(() => { if (!fold && panel === 'work') setPanel(null) }, [fold, panel, setPanel])
  const [tailRef, tail] = useSize()
  // paper toss: INTERACT steps away and the row takes the middle; the score is in the corner (Toss.jsx)
  const [game, setGame] = useState(false)
  useEffect(() => { const on = (e) => setGame(!!e.detail?.playing); window.addEventListener('paper-state', on); return () => window.removeEventListener('paper-state', on) }, [])
  const tailW = interacting ? tail.w : game ? -GAP : W.go
  const row = ['set', 'help', 'life', fold ? 'work' : 'places'], baseW = row.reduce((t, k) => t + W[k] + GAP, -GAP)
  // a close-up's own controls sit at the end of the row, or above it when the window is too narrow for both
  const stack = interacting && baseW + GAP + tailW > vw - 32
  let x = -(stack ? baseW : baseW + GAP + tailW) / 2 + (p.nudge && interacting && !stack ? nudgeBy(vw, baseW + GAP + tailW) : 0)
  const at = {}; row.forEach((k) => { at[k] = x; x += W[k] + GAP }); const tailX = stack ? -tailW / 2 : x
  const goX = (baseW + GAP - W.go) / 2 // INTERACT's place at the end of the row, in the room
  const leaving = useJustClosed(interacting, OUT), settled = useSettled(interacting) && interacting
  const end0 = useKept(interacting, { left: `calc(50% + ${tailX}px)`, bottom: stack ? 74 : 22 }), own = useKept(interacting, ownBack)
  const open = hidden ? 'none' : panel, closing = useJustClosed(!!open)
  const menus = [
    { id: 'set', label: <SunMoon size={21}/>, aria: 'Time of day', title: 'Time of day', w: 420, off: locked, body: <SettingsContent {...p}/> },
    { id: 'help', label: 'Instructions', title: 'Instructions', w: 960, body: <HelpContent/> },
    { id: 'life', label: 'Life', title: 'Life', w: 420, off: spotsLocked, body: <PlacesContent list={FUN_SPOTS} here={hotspot} onGo={d.onGo}/> },
    ...(fold ? [{ id: 'work', label: 'Work', title: 'Work', w: 420, off: spotsLocked, body: <PlacesContent list={SPOTS} here={hotspot} onGo={d.onGo}/> }] : []),
  ]
  // where you are: a green pill behind its name, which slides along as you move. Nothing else changes, so the other
  // places still read as buttons (grey is only for when they can't be used)
  const cur = interacting || here || d.goingTo ? hotspot : null
  const on = (id) => !p.touring && (id === 'life' ? FUN_SPOTS : id === 'work' ? SPOTS : []).some((s) => s.id === cur)
  const nav = useRef(null), [mark, setMark] = useState(null), curPlace = SPOTS.some((s) => s.id === cur) ? cur : null
  useLayoutEffect(() => {
    const b = curPlace && nav.current?.querySelector('[aria-current]')
    setMark((m) => (b ? { left: b.offsetLeft, width: b.offsetWidth, on: true, still: !m?.on } : m && { ...m, on: false }))
  }, [curPlace, fold])
  return <div className={`dk${preview ? ' is-preview' : ''}${stack ? ' is-stack' : ''}${settled ? ' is-settled' : ''}`} ref={d.root} style={{ '--bar': `${stack ? 118 : 66}px` }}>
    {menus.map((m) => <Shell key={m.id} {...m} x={at[m.id]} width={W[m.id]} open={open === m.id} hid={!!open && open !== m.id} closing={closing} grey={!!p.touring} on={on(m.id)} hi={hint && m.id === 'help'} vw={vw} vh={vh} wait={settled ? 0 : .2}
      onOpen={() => setPanel(m.id)} onShut={() => setPanel(null)}/>)}
    {!fold && <nav ref={nav} className={`surf dk-places oth${open ? ' hid' : ''}`} inert={!!open} aria-label="Go to" style={{ left: `calc(50% + ${at.places}px)`, width: W.places }}>
      {mark && <span className={`dk-mark${mark.on ? ' on' : ''}${mark.still ? ' still' : ''}`} style={{ left: mark.left, width: mark.width }} aria-hidden="true"/>}
      {SPOTS.map((s) => <button key={s.id} className="bt" disabled={spotsLocked} aria-current={cur === s.id || undefined} onClick={() => d.onGo(s.id)}
        title={spotsLocked ? undefined : `Go to the ${s.object.toLowerCase()} · ${s.opens}`}>{barName(s)}</button>)}
      {preview && <span className="sweep" aria-hidden="true"/>}
    </nav>}
    {(interacting || leaving) && <div ref={tailRef} className={`dk-tail oth${open ? ' hid' : ''}${leaving ? ' leaving' : ''}${settled ? ' settled' : ''}`} inert={!!open || leaving} style={end0}>
      <div className="dk-slot" ref={setSlot}/>
      {!own && <button className="bt blk dk-back" onClick={onBack} title="Back to the room"><Back size={15}/>Back</button>}
    </div>}
    <button className={`bt blk dk-go oth${open ? ' hid' : ''}${interacting || game ? ' away' : ''}`} inert={!!open || interacting || game} style={{ left: `calc(50% + ${goX}px)`, width: W.go }} onClick={onOpen} disabled={!here}
          title={here ? (here.id === 'pets' ? 'Pet Rio & Bruno' : `Open ${here.opens.toLowerCase()}`) : locked ? undefined : 'Walk up to something first'}>INTERACT →</button>
  </div>
}

// one pill and the panel it becomes
function Shell({ id, label, aria, title, w, off, body, x, width, open, hid, closing, grey, on, hi, vw, vh, wait, onOpen, onShut }) {
  const [ref, size] = useSize(), panelW = Math.min(w, vw - 32)
  const h = Math.min(size.h + FOOT, vh - 44)
  return <div className={`surf pm${open ? ' open' : ''}${hi && !open ? ' hi' : ''}${hid ? ' is-hid' : ''}`} data-panel={id} style={{
    left: open ? `calc(50% - ${panelW / 2}px)` : `calc(50% + ${x}px)`, width: open ? panelW : width, height: open ? h : H,
    transition: open ? `left .42s ${EASE} .2s, width .42s ${EASE} .2s, height .52s ${EASE} .5s`
      : hid ? 'opacity .2s ease, transform .24s ease'
      : closing ? `height .42s ${EASE} .1s, left .36s ${EASE} .44s, width .36s ${EASE} .44s, opacity .3s ease .72s, transform .35s ease .72s`
      : `left .42s ${EASE} ${wait}s, opacity .3s ease, transform .35s ease, box-shadow .3s ease`,
  }}>
    <div className="pn" inert={!open} role="dialog" aria-label={title} style={{ width: panelW, marginLeft: -panelW / 2 }}><div ref={ref} className={`pn-in in-${id}`}>{body}</div></div>
    <button className={`bt lb${grey ? ' dim' : ''}${on ? ' on' : ''}`} disabled={off} inert={open || hid} aria-label={aria} title={aria} aria-expanded={open} onClick={onOpen}>{label}</button>
    <div className="ft" inert={!open}><span>{title}</span><button className="bt x" onClick={onShut} aria-label={`Close ${title}`}><Cross/></button></div>
  </div>
}

const TABS = { joystick: [['work', 'Work'], ['life', 'Life'], ['help', 'Instructions'], ['set', 'Settings']], buttons: [['work', 'Work'], ['life', 'Life'], ['set', 'Settings'], ['help', 'Help']] }

export function PhoneDock(p) {
  const { interacting, onBack, onOpen, locked, spotsLocked = locked, workLocked = spotsLocked, playLocked = spotsLocked, teach, buttonsMode, moveMode, onMoveMode, hidden, hint, ownBack, corner, turnHint, songs, tall, landed, setSlot, setTop } = p
  const { W: vw, H: vh } = useView()
  const d = useDock(p), { panel, setPanel, hotspot } = d
  const here = locked || d.goingTo || interacting ? null : ALL_SPOTS.find((s) => s.id === hotspot)
  const open = hidden ? null : panel, closing = useJustClosed(!!open, 760)
  // opened fresh (the bar grows, then the text arrives) or switched between tabs (the text swaps at once)
  const [fresh, setFresh] = useState(true), was = useRef(null)
  useLayoutEffect(() => { if (open) setFresh(!was.current || was.current === open); was.current = open }, [open])
  const [ref, size] = useSize(), last = useRef('work'); if (open) last.current = open
  const tab = open || last.current
  // while the menu is open, the close-up's corner controls and the joystick step aside
  useEffect(() => { document.body.classList.toggle('menu-open', !!open); return () => document.body.classList.remove('menu-open') }, [open])
  // a close-up's controls go in the bar, which widens for them; the camera and the computer have theirs in the corners,
  // so there the bar just lets go of Interact and its menu button stays exactly where it is
  const cueOn = interacting && turnHint && !buttonsMode // the camera and the computer: "Rotate to enlarge", beside the menu button
  const close = interacting && !corner, leaving = useJustClosed(close, OUT), offSide = useJustClosed(interacting && corner, 900), late = useJustClosed(close, 900) || (offSide && !interacting), own = useKept(close, ownBack)
  const [topRef, top] = useSize(), topEl = useCallback((el) => { topRef(el); setTop?.(el) }, [topRef, setTop])
  const grown = close && songs && landed ? top.h : 0 // the speaker: the songs, above its controls
  const wide = useKept(!!open || close || cueOn || !closing, close || cueOn) // opened from (or closing back to) a bar that's wide already
  // tapped again while it was still on its way: it turns round from wherever it is, in one move, with no waiting
  const turn = useRef({ open: false, at: 0, mid: false }), T = turn.current
  if (!!open !== T.open) { const t = performance.now(); T.mid = t - T.at < 1050; T.open = !!open; T.at = t }
  const oneMove = wide || T.mid
  const frame = open ? 'open' : close ? 'close' : 'room'
  const head = 64, foot = 64 // the row that stays at the bottom while something is open: always the bar's own height
  const h = open ? Math.min(size.h + head, vh - 40) : close ? foot + grown : 64
  const w = open ? (buttonsMode ? vw - 24 : Math.min(358, vw - 32)) : close ? vw - (buttonsMode ? 24 : 32) : buttonsMode ? vw - 56 : here ? 178 : cueOn ? vw - 104 : 64
  const right = open ? (buttonsMode ? 12 : 16) : close ? (buttonsMode ? 12 : 16) : buttonsMode ? 28 : 16
  const all = (t) => ['right', 'width', 'height', 'border-radius'].map((k) => `${k} ${t}`).join(', ')
  const transition = oneMove && (open || closing) && fresh ? `${all(T.mid ? `.46s cubic-bezier(.3,.7,.2,1)` : `.52s ${EASE} .1s`)}, opacity .2s ease`
    : open ? !fresh ? `height .5s ${EASE}`
      : buttonsMode ? `right .3s ${EASE}, width .3s ${EASE}, height .5s ${EASE} .22s, border-radius .5s ${EASE} .22s, opacity .2s ease`
      : `right .38s ${EASE} .24s, width .38s ${EASE} .24s, height .55s ${EASE} .52s, border-radius .55s ${EASE} .52s, opacity .2s ease`
    : closing ? (buttonsMode ? `height .4s ${EASE}, border-radius .4s ${EASE}, right .3s ${EASE} .3s, width .3s ${EASE} .3s, opacity .2s ease .5s`
      : `height .4s ${EASE} .1s, border-radius .4s ${EASE} .1s, right .32s ${EASE} .42s, width .32s ${EASE} .42s, opacity .2s ease .6s`)
    : `${all(`${grown ? '.56s' : '.42s'} ${EASE}${close || late || cueOn ? ' .18s' : ''}`)}, opacity .25s ease${buttonsMode && late ? ' .3s' : ''}`
  const off = { work: workLocked, life: playLocked, set: locked && teach !== 'set', help: false }
  const group = locked ? null : SPOTS.some((s) => s.id === hotspot) ? 'work' : FUN_SPOTS.some((s) => s.id === hotspot) ? 'life' : null
  const list = tab === 'life' ? FUN_SPOTS : SPOTS
  // (the joystick's menu has its tabs on top, so the lines under them start one later)
  const body = tab === 'set' ? <SettingsContent {...p} controls from={1} onMoveMode={(m) => { setPanel(null); onMoveMode?.(m) }}/>
    : tab === 'help' ? <HelpContent touch moveMode={moveMode} from={1}/>
    : <PlacesContent list={list} here={locked ? null : hotspot} preview={!!teach || spotsLocked} from={1} onGo={d.onGo}/>
  const gone = hidden || (buttonsMode && corner && !open)
  return <>
    {buttonsMode && <button className={`bt pd-go${here && !open && !hidden ? '' : ' hid'}${late || closing ? ' late' : ''}`} inert={!here || !!open} onClick={onOpen}>INTERACT →</button>}
    <div ref={d.root} className={`surf pd is-${frame} ${buttonsMode ? 'is-buttons' : 'is-joystick'}${open ? ' open' : ''}${oneMove ? ' wide' : ''}${fresh ? '' : ' switched'}${gone ? ' gone' : ''}${hint && !open && !buttonsMode ? ' hi' : ''}`} inert={gone} data-h={h}
      style={{ width: w, height: h, right, borderRadius: open || grown ? 28 : h / 2, transition }}>
      <div className="pn" inert={!open} role="dialog" aria-label={TABS[buttonsMode ? 'buttons' : 'joystick'].find((t) => t[0] === tab)[1]} style={{ width: buttonsMode ? vw - 24 : Math.min(358, vw - 32), bottom: head }}>
        <div ref={ref} className={`pn-in in-${tab}`}>
          {!buttonsMode && <div className="lk pd-tabs" style={{ '--i': 0 }}>{TABS.joystick.map(([id, label]) => <button key={id} className={`bt${tab === id ? '' : ' dim'}`} aria-current={tab === id || undefined} disabled={locked} onClick={() => setPanel(id)}>{label}</button>)}</div>}
          <div key={tab} className="sw">{body}</div>
        </div>
      </div>
      {(close || leaving) && <div ref={topEl} className={`pd-top${leaving ? ' leaving' : ''}${grown ? ' on' : ''}`} inert={!!open || !grown} style={{ width: vw - (buttonsMode ? 24 : 32), bottom: foot, maxHeight: tall ? 'none' : Math.round(vh * .56) - foot }}/>}
      {(close || leaving) && <div className={`pd-close${leaving ? ' leaving' : ''}`} inert={!!open || leaving}><div className="pd-slot" ref={setSlot}/>{!own && <button className="bt pd-back" onClick={onBack}>Back</button>}</div>}
      {buttonsMode
        ? <nav className={`pd-nav${close && !open ? ' away' : ''}${late ? ' late' : ''}`} inert={close && !open} aria-label="Controls">{TABS.buttons.map(([id, label]) => <button key={id} className={`bt${open ? (open === id ? '' : ' dim') : group && group !== id ? ' dim' : ''}${teach === id ? ' teach' : ''}${hint && id === 'help' ? ' hint' : ''}`} disabled={off[id]} aria-expanded={open === id} onClick={() => setPanel(open === id ? null : id)}>{label}</button>)}</nav>
        : <>
            <div className={`pd-hint${cueOn && !open ? ' on' : ''}`} style={{ width: vw - 168 }} aria-hidden={!cueOn}><Rotate size={19}/>Rotate to enlarge</div>
            <button className={`bt pd-interact${here ? '' : ' off'}${late || closing ? ' late' : ''}`} inert={!here || !!open} onClick={onOpen}>Interact</button>
            <button className="bt pd-menu" disabled={locked} onClick={() => setPanel(open ? null : 'work')} aria-expanded={!!open} aria-label={open ? 'Close menu' : 'Open menu'}><Burger className="h" size={26}/><Cross className="c" size={24}/></button>
          </>}
    </div>
  </>
}

// A close-up's own controls, in the bar. On the site they go into the bar that's already there; in the admin's
// preview there is none, so they get one to themselves.
export function CloseUpBar({ children }) {
  const bar = useContext(BarCtx)
  if (bar) return bar.slot ? createPortal(children, bar.slot) : null
  return <div className={`surf cu-alone${isTouch() ? ' is-touch' : ''}`}>{children}</div>
}
// what's open, in words, at the head of its controls. On a laptop the bar beside it already says so (the place is
// the dark one), so only the hint is left there, or nothing; `keep` is for names the bar doesn't have
export const BarName = ({ children, sub, keep }) => {
  const named = keep || isTouch()
  return named || sub ? <span className="cu-name">{named && <b>{children}</b>}{sub && <small>{sub}</small>}</span> : null
}
export const Count = ({ n, of }) => <span className="cu-count">{n}<i> / {of}</i></span>
// Camera and computer on a phone: they fill it sideways, so their controls sit in the corners, turned with them
export function CornerBar({ children }) {
  const bar = useContext(BarCtx), { W: vw, H: vh } = useView()
  return <div className="cu-corner" style={{ width: vh, height: vw, left: (vw - vh) / 2, top: (vh - vw) / 2 }}>
    <div className={`cu-tr${bar?.joystick ? ' is-joy' : ''}`}>{bar && <button className="bt pd-back" onClick={bar.onBack}><Back size={18}/>Back</button>}</div>
    <div className="cu-br">{children}</div>
  </div>
}
