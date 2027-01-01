// What's inside the bar's panels: the time of day (Settings on phones, with the controls), Instructions, and the Work / Life places.
// Each line carries its place in the order (--i), so the text arrives one line after another (ui.css: .lk).
import { useEffect, useRef, useState } from 'react'
import { fracAlong, isLocked } from '../orientation'
import { PHASES, sliderToHour, hourToSlider, clock } from './time'
import { ALL_SPOTS, barName } from './spots'
import { Up, Down, West, East } from './icons'

const i = (n) => ({ '--i': n })

// A slider built from plain elements so dragging works the same with a mouse, a finger or a pen
// (the native range input fights with touch scrolling on phones). Arrow keys also work.
export function TimeSlider({ value, onChange, onInput, label = 'Time of day', turned = false }) {
  const track = useRef(null), dragging = useRef(false), raf = useRef(0), pending = useRef(null), last = useRef(null)
  // while dragging, the thumb follows the finger from local state at once; the room (an App-wide re-render and
  // the lighting) is updated at most once a frame, so a burst of pointer moves can't pile up and stall the drag
  const [drag, setDrag] = useState(null)
  const shown = drag ?? value
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  // (turned: drawn a quarter turn round, as on the computer's screen on a phone; upright again once the phone is sideways)
  const at = (x, y) => { const b = track.current.getBoundingClientRect(); return Math.min(5, Math.max(0, (turned ? (isLocked() ? (x - b.left) / b.width : (y - b.top) / b.height) : fracAlong(b, x, y)) * 5)) }
  const push = (v) => {
    pending.current = v
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; if (pending.current != null) { const p = pending.current; pending.current = null; onChange(p) } })
  }
  // with onInput, a drag only reports live values (cheap) and commits once on release
  const move = (e) => { const v = at(e.clientX, e.clientY); last.current = v; setDrag(v); if (onInput) onInput(v); else push(v) }
  const end = () => {
    if (!dragging.current) return
    dragging.current = false
    if (onInput) { if (last.current != null) onChange(last.current); last.current = null; setDrag(null); return }
    if (pending.current != null) { cancelAnimationFrame(raf.current); raf.current = 0; const p = pending.current; pending.current = null; onChange(p) }
    setDrag(null)
  }
  const pct = `${shown / 5 * 100}%`
  return <div ref={track} className={`tslider${drag != null ? ' dragging' : ''}`} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={5} aria-valuenow={+shown.toFixed(2)}
    onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the pointer is already gone */ } dragging.current = true; move(e) }}
    onPointerMove={(e) => { if (dragging.current) move(e) }}
    onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); onChange(Math.min(5, Math.max(0, value + (e.key === 'ArrowRight' ? .1 : -.1)))) } }}>
    <span className="tslider-rail"><i style={{ width: pct }}/></span>
    <span className="tslider-thumb" style={{ left: pct }}/>
  </div>
}

export function SettingsContent({ hour, auto, onHour, onAuto, moveMode, onMoveMode, controls = false, from = 0 }) {
  // while dragging: this panel and the room's lighting follow (cheap); the rest of the site updates once, on release
  const [live, setLive] = useState(null)
  const shownHour = live ?? hour, value = hourToSlider(shownHour)
  // in auto mode show the real system time, kept current
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 5000); return () => window.clearInterval(t) }, [])
  let n = from
  return <div className="p-set">
    <div className="lk p-time" style={i(n++)}><b>{PHASES[Math.min(5, Math.round(value))][0]}</b><span>{auto && live == null ? now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : clock(shownHour)}</span></div>
    <div className="lk p-slide" style={i(n++)}>
      <TimeSlider value={value}
        onInput={(v) => { const h = sliderToHour(v); setLive(h); window.dispatchEvent(new CustomEvent('time-live', { detail: h })) }}
        onChange={(v) => { setLive(null); onHour(sliderToHour(v)) }}/>
      <button className={`bt p-auto${auto ? ' on' : ''}`} onClick={onAuto} aria-pressed={auto} title="Follow your clock">Auto</button>
    </div>
    {controls && <div className="lk p-controls" style={i(n++)}><span>Controls</span><div className="seg" role="group" aria-label="Controls">
      {[['joystick', 'Joystick'], ['buttons', 'Buttons']].map(([id, label]) => <button key={id} className={`bt${moveMode === id ? ' on' : ''}`} aria-pressed={moveMode === id} onClick={() => onMoveMode(id)}>{label}</button>)}
    </div></div>}
  </div>
}

// The places, in big type: the one you're at (else the first) leads with a dash, the rest wait in grey.
export function PlacesContent({ list, here, onGo, preview = false, from = 0 }) {
  const [over, setOver] = useState(null)
  const on = over || (list.some((s) => s.id === here) ? here : list[0].id)
  return <div className={`p-places${preview ? ' is-preview' : ''}`} onPointerLeave={() => setOver(null)}>
    {list.map((s, k) => <button key={s.id} className={`bt lk big${on === s.id ? ' on' : ''}`} style={i(k + from)} disabled={preview} aria-current={here === s.id || undefined}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(s.id) }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setOver(s.id) }} onBlur={() => setOver(null)}
      onClick={() => onGo(s.id)}><i aria-hidden="true">–</i>{barName(s)}</button>)}
  </div>
}

const Key = ({ children }) => <kbd className="key">{children}</kbd>
const Row = ({ n, k, children }) => <div className="lk p-row" style={i(n)}><span>{k}</span><span>{children}</span></div>
export const SpotGrid = ({ n, cls = 'lk' }) => <div className={`${cls} p-grid`} style={i(n)}>{ALL_SPOTS.map((s) => <div key={s.id}><b>{s.label}</b><span>{s.object}</span></div>)}</div>

export function HelpContent({ touch, moveMode, from = 0 }) {
  const f = from, buttons = moveMode === 'buttons'
  if (touch) return <div className="p-help is-touch">
    <section><h4 className="lk" style={i(f)}>{buttons ? 'Pick one under Work or Life to go there' : 'Walk up to one, or jump there from the menu'}</h4><SpotGrid n={f + 1}/></section>
    <section><hr className="lk" style={i(f + 2)}/><h4 className="lk" style={i(f + 2)}>Moving around</h4>
      {buttons ? <Row n={f + 3} k={<><Key>Work</Key><Key>Life</Key></>}>jump to a spot</Row> : <Row n={f + 3} k={<Key>Joystick</Key>}>walk and turn</Row>}
      <Row n={f + 4} k={<Key>Drag</Key>}>look around</Row><Row n={f + 5} k={<Key>Pinch</Key>}>zoom</Row></section>
    <section><hr className="lk" style={i(f + 6)}/><h4 className="lk" style={i(f + 6)}>Nate, your guide</h4>
      <Row n={f + 7} k={<Key>Hold</Key>}>open or close him</Row><Row n={f + 8} k={<Key>Tap</Key>}>ask, he shows you where</Row></section>
  </div>
  return <div className="p-help">
    <section><h4 className="lk" style={i(0)}>Walk up to one, or jump there from the bar</h4><SpotGrid n={1}/></section>
    <section><h4 className="lk" style={i(2)}>Moving around</h4>
      <Row n={3} k={<><Key><Up size={13}/></Key><Key><Down size={13}/></Key>or<Key>W</Key><Key>S</Key></>}>walk</Row>
      <Row n={4} k={<><Key><West size={13}/></Key><Key><East size={13}/></Key>or<Key>A</Key><Key>D</Key></>}>turn</Row>
      <Row n={5} k={<Key>Drag</Key>}>look around</Row><Row n={6} k={<Key>Scroll</Key>}>zoom</Row>
      <Row n={7} k={<Key>↵</Key>}>open what you’re facing</Row><Row n={8} k={<Key>⌫</Key>}>close it</Row></section>
    <section><h4 className="lk" style={i(9)}>Nate, your guide</h4>
      <Row n={10} k={<Key>N</Key>}>open or close him</Row><Row n={11} k={<Key>Type</Key>}>ask, he shows you where</Row><Row n={12} k={<Key>Click</Key>}>anywhere to close him</Row></section>
  </div>
}
