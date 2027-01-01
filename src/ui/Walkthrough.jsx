// The first-visit walkthrough, run by Nate. One card stays on screen from step to step and resizes around each
// one; the last step ("Things to explore") takes the bar's place at the bottom.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { EASE, isTouch, useSize, useView } from './hooks'
import { SpotGrid } from './panels'
import { Up, Down, West, East } from './icons'
import { AiIcon } from './NateMark'

const demo = (name) => window.dispatchEvent(new CustomEvent('bar-demo', { detail: name }))
const i = (n) => ({ '--i': n })

// Each step waits for the visitor to actually do it (or, for Settings and the bar, plays itself).
// Returns true once the panel being taught is open ("tap again to close it").
function useStep(step, onDone, buttons) {
  const [closing, setClosing] = useState(false), touch = isTouch()
  const done = useRef(onDone); done.current = onDone
  useEffect(() => {
    setClosing(false)
    const timers = [], after = (ms, fn) => timers.push(window.setTimeout(fn, ms)), off = [], on = (n, f) => { window.addEventListener(n, f); off.push(() => window.removeEventListener(n, f)) }
    let over = false; const finish = (ms) => { if (!over) { over = true; after(ms, () => done.current()) } }
    if (buttons && (step === 'walk' || step === 'play' || step === 'settings')) {
      const want = { walk: 'work', play: 'life', settings: 'set' }[step]; let seen = false
      on('bar-panel', (e) => { if (e.detail === want) { seen = true; after(700, () => setClosing(true)) } else if (!e.detail && seen) finish(500) })
    } else if (step === 'walk') {
      on('keydown', (e) => { if (e.key.startsWith('Arrow') || (/^[wasd]$/i.test(e.key) && !e.target?.closest?.('input,textarea'))) finish(700) })
      on('joystick-move', () => finish(900))
    } else if (step === 'look') {
      let down = null, moved = 0
      on('pointerdown', (e) => { if (!e.target.closest?.('button,a,input,.surf')) { down = { x: e.clientX, y: e.clientY }; moved = 0 } })
      on('pointermove', (e) => { if (!down) return; moved += Math.hypot(e.clientX - down.x, e.clientY - down.y); down = { x: e.clientX, y: e.clientY }; if (moved > 18) finish(300) })
      on('pointerup', () => { down = null })
    } else if (step === 'settings') { // the panel opens out of its pill, stays a moment, and folds back as the next step comes
      after(150, () => demo('set')); after(3700, () => { if (!touch) demo(null) }); finish(3700)
      off.push(() => { if (!over) demo(null) })
    } else if (step === 'demo') { // the bar's places (phones, and narrow windows: the menus they live in)
      const menus = touch || !document.querySelector('.dk-places')
      if (menus) { after(touch ? 60 : 1100, () => demo('work')); if (touch) after(2000, () => demo('life')) }
      after(menus ? 4000 : 4300, () => demo(null)); finish(menus ? 4300 : 4300)
      off.push(() => demo(null))
    }
    return () => { timers.forEach(window.clearTimeout); off.forEach((f) => f()) }
  }, [step, buttons, touch])
  return closing
}

const Face = () => <span className="nate-face"><AiIcon size={13}/></span>
const Head = ({ t = 'Nate', n }) => <div className="in wk-head" style={i(0)}><Face/>{t}{n && <span>{n}</span>}</div>
const Arrows = ({ keys }) => <span className="wk-keys">{keys.map((k, x) => <kbd key={x} className="key" style={{ '--k': x }}>{k}</kbd>)}</span>
const VIS = {
  keys: <div className="in wk-vis" style={i(1)}><Arrows keys={[<Up size={13}/>, <West size={13}/>, <Down size={13}/>, <East size={13}/>]}/>or<Arrows keys={['W', 'A', 'S', 'D']}/></div>,
  mouse: <div className="in wk-vis wk-mouse" style={i(1)} aria-hidden="true"><i/></div>,
  swipe: <div className="in wk-vis wk-swipe" style={i(1)} aria-hidden="true"><i/></div>,
  joy: <div className="in wk-vis wk-joy" style={i(1)} aria-hidden="true"><i/></div>,
}
function content(step, { touch, buttons, closing }) {
  if (step === 'walk') return buttons
    ? closing ? ['Tap Work again to close it', 'These are the places you can visit'] : ['Tap Work below', 'See the places you can visit']
    : touch ? ['Use the joystick to walk', 'Try it now: drag the joystick', VIS.joy] : ['Use the arrow keys or WASD to walk', 'Try it now: press any of them', VIS.keys]
  if (step === 'play') return closing ? ['Tap Life again to close it', 'A few things from outside work'] : ['Now tap Life', 'The camera, the speaker and my dogs']
  if (step === 'look') return [touch ? 'Drag on the screen to look around' : 'Click and drag to look around', 'Try it now', touch ? VIS.swipe : VIS.mouse]
  if (step === 'settings') return !touch ? ['Change the time of day', 'Or let it follow your clock'] : [buttons ? (closing ? 'Tap Settings again to close it' : 'Now tap Settings') : 'Settings', 'Time of day, and how you move around']
  return touch ? ['The menu takes you anywhere', 'Every place, plus Life, Instructions and Settings'] : ['The bar takes you anywhere', 'Life has the camera, speaker and dogs']
}
const ORDER = { buttons: ['walk', 'play', 'settings', 'look', 'explore'], walk: ['walk', 'look', 'settings', 'demo', 'explore'] }

// step: the one on screen, or null. mini: the short how-to shown the first time you switch controls later on.
export function WalkCard({ step, onDone, onStart, moveMode, mini = false }) {
  const touch = isTouch(), buttons = touch && moveMode === 'buttons', { W, H } = useView()
  const closing = useStep(step, onDone, buttons)
  const [ref, size] = useSize()
  // it keeps its last step while it fades away
  const last = useRef(step); if (step) last.current = step
  const s = step || last.current
  // shown for the first time: it fades in where it belongs; after that it glides and resizes between steps
  const [live, setLive] = useState(false)
  useLayoutEffect(() => { if (!step) { setLive(false); return undefined } const r = window.setTimeout(() => setLive(true), 60); return () => window.clearTimeout(r) }, [!step]) // eslint-disable-line react-hooks/exhaustive-deps
  // the steps that play themselves keep hold of the bar; what Settings shows is there to look at, not to use yet
  useEffect(() => {
    const b = document.body.classList
    b.toggle('touring', !buttons && (step === 'settings' || step === 'demo')); b.toggle('tour-look', step === 'settings')
    return () => b.remove('touring', 'tour-look')
  }, [step, buttons])
  if (!s) return null
  const explore = s === 'explore', order = ORDER[buttons ? 'buttons' : 'walk'], n = order.indexOf(s) + 1, total = mini ? (buttons ? 2 : 1) : 5
  const w = touch ? W - (explore ? 24 : 32) : explore ? Math.min(760, W - 32) : 340, h = size.h
  // laptop: the middle of the screen; phones: under the name, clear of the thumbs. The last one takes the bar's place
  const top = explore ? H - (touch ? 24 : 22) - h : touch ? 84 : Math.round((H - h) / 2)
  const [title, sub, vis] = explore ? [] : content(s, { touch, buttons, closing })
  const glide = live && step ? `height .45s ${EASE}, width .45s ${EASE}, left .45s ${EASE}, top .45s ${EASE}, ` : ''
  return <div className={`surf wk${step && h ? ' on' : ''}${explore ? ' is-explore' : ''}${touch ? ' is-touch' : ''}`} role="status" inert={!step} style={{ width: w, height: h || undefined, left: (W - w) / 2, top, transition: `${glide}opacity .3s ease, transform .35s cubic-bezier(.2,.8,.2,1)` }}>
    <div ref={ref} key={`${s}${closing}`} className="wk-in" style={{ width: w }}>
      {explore ? <>
        <Head t="Things to explore" n="5 / 5"/><SpotGrid n={2} cls="in"/>
        <div className="in wk-foot" style={i(4)}><span>{touch ? (buttons ? 'Pick one under Work or Life' : 'Walk up to one, or use the menu') : 'Walk up to one, or use the bar'}</span><button className="bt wk-start" onClick={onStart}>Start exploring →</button></div>
      </> : <>
        <Head n={total > 1 ? `${mini ? Math.min(n, total) : n} / ${total}` : null}/>{vis}
        <b className="in wk-t" style={i(1)}>{title}</b><small className="in" style={i(2)}>{sub}</small>
        {total > 1 && <span className="in wk-prog" style={i(3)} aria-hidden="true">{Array.from({ length: total }, (_, k) => <i key={k} className={k < n ? 'on' : ''}/>)}</span>}
      </>}
    </div>
  </div>
}

// Phones, first thing: how do you want to get around — a joystick, or buttons that take you to each spot?
export function ModeChoice({ show, onPick }) {
  return <AnimatePresence>{show && <motion.div className="surf wk-mode" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { duration: .35, ease: [.2, .8, .2, 1] } }} exit={{ opacity: 0, y: 8, transition: { duration: .2 } }}>
    <Head/>
    <b className="in wk-t" style={i(1)}>How would you like to move around?</b>
    <div className="in wk-opts" style={i(2)}>
      <button className="bt" onClick={() => onPick('joystick')}><span className="wk-joy"><i/></span><b>Joystick</b><small>Walk around freely</small></button>
      <button className="bt" onClick={() => onPick('buttons')}><span className="wk-tabs"><i/><i/><i/><i/></span><b>Buttons</b><small>Tap to go to each spot</small></button>
    </div>
  </motion.div>}</AnimatePresence>
}
