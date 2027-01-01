// What you're standing at, told by Nate. He flies to it (laptop: from the pointer, where he lives; phones: he pops up
// there), draws a circle round it, hops to the cue's place (laptop: above the bar; phones: under the name) and the cue
// opens out of him: what it is, and how to open it. Tap the cue for more. Walk or look away and it's all gone in a
// blink: the circle rubs itself out, the cue folds back into him and he goes.
//
// His circle goes behind everything on screen, never over it. When the thing itself is mostly behind a button or a card
// (or above or below the view), he doesn't circle it at all and just gives the cue; if it comes clear, it's drawn then.
//
// The circle and his flight are worked out afresh every frame from where the object is on screen at that moment (the
// room has just been drawn), so they stay on it however the camera moves.
import { useEffect, useRef, useState } from 'react'
import { isTouch, useSize, useView } from './hooks'
import { CUES } from './spots'
import { Chevron } from './icons'
import { AiIcon } from './NateMark'

const DOT = .43 // his dot, as a share of the cue's circle
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k
const out = (k) => 1 - (1 - k) ** 3, soft = (k) => k * k * (3 - 2 * k)
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const seen = new Set() // the first time at each thing he takes his time; after that he's quicker

// The hand-drawn loop (the same one he points with): a little more than once round, slightly wobbly.
const N = 72, TURNS = 1.14 * Math.PI * 2, A0 = .7
function loopAt(f, rx, ry) {
  const a = A0 + f * TURNS, w = 1 + .035 * Math.sin(3 * a + 1.9) + .02 * Math.sin(5 * a + 4.1) + .05 * Math.max(0, f - .82) / .18
  return [Math.cos(a) * rx * w, Math.sin(a) * ry * w]
}
const NS = 'http://www.w3.org/2000/svg'
class Ring {
  constructor(id, root) {
    this.id = id; this.head = 0; this.tail = 0; this.rx = -1; this.ry = -1; this.gone = 0; this.box = null
    const s = this.svg = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'nc-ring')
    this.paths = ['nc-glow', 'nc-line'].map((c) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); s.append(p); return p })
    root.append(s)
  }
  // follow the object; the line itself is only worked out again when its size on screen has changed
  place(box) {
    if (box) this.box = box; const b = this.box; if (!b) return
    this.svg.style.transform = `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0)`
    if (Math.abs(b.rx - this.rx) < .5 && Math.abs(b.ry - this.ry) < .5) return
    this.rx = b.rx; this.ry = b.ry; this.len = [0]; let d = '', px = 0, py = 0
    for (let i = 0; i <= N; i++) { const [x, y] = loopAt(i / N, b.rx, b.ry); if (i) this.len.push(this.len[i - 1] + Math.hypot(x - px, y - py)); d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; px = x; py = y }
    this.paths.forEach((p) => p.setAttribute('d', d))
  }
  at(f) { const i = Math.min(N - 1, Math.floor(f * N)), u = f * N - i; return mix(this.len[i], this.len[i + 1], u) }
  // how far round he is after drawing this share of the line (so the pen keeps an even speed on wide circles too)
  along(u) { const L = this.len, d = u * L[N]; let i = 1; while (i < N && L[i] < d) i++; return (i - 1 + (d - L[i - 1]) / (L[i] - L[i - 1])) / N }
  draw() {
    if (!this.len) return
    const a = this.at(this.tail), b = this.at(this.head), v = `${Math.max(0, b - a).toFixed(1)} 9999`
    this.paths.forEach((p) => { p.style.strokeDasharray = v; p.style.strokeDashoffset = (-a).toFixed(1); p.style.visibility = b - a > .5 ? 'visible' : 'hidden' })
  }
  remove() { this.svg.remove() }
}

// cover(box, more): how much of that box is under buttons and cards (0 to 1); `more`: the place his own cue will take.
// id: what you're standing at, or null. boxOf(id): where that is on screen right now ({x, y, rx, ry}), or null.
export function NateCue({ id, boxOf, cover }) {
  const touch = isTouch(), { W } = useView(), R = touch ? 24 : 22
  const [show, setShow] = useState({ id: null, open: false }), [more, setMore] = useState(false)
  const rings = useRef(null), slot = useRef(null), body = useRef(null), face = useRef(null), eng = useRef(null)
  const boxRef = useRef(boxOf); boxRef.current = boxOf; const coverRef = useRef(cover); coverRef.current = cover
  const [rowRef, row] = useSize(), [moreRef, moreSize] = useSize()

  useEffect(() => {
    const E = { phase: 'idle', want: null, on: null, x: 0, y: 0, s: 0, f: 0, t0: 0, dur: 1, from: null, rings: [], raf: 0, last: null, still: 0, cut: -9999, now: 0, clear: 0 }
    eng.current = E; if (body.current) body.current.style.visibility = 'hidden'
    const cls = document.body.classList
    const go = (phase, dur) => { E.phase = phase; E.t0 = E.now; E.dur = dur; E.from = { x: E.x, y: E.y, s: E.s, f: E.f } }
    const slotAt = () => { const e = slot.current; let x = 0, y = 0; for (let n = e; n && !n.classList?.contains('hud'); n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop } return { x: x + e.offsetWidth / 2, y: y + e.offsetHeight / 2 } }
    // laptop: the dot by the pointer (it keeps following the pointer while it's hidden and he's away)
    const home = () => { const m = !touch && /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(document.querySelector('.nate-dot')?.style.transform || ''); return m ? { x: +m[1] + 7, y: +m[2] + 7 } : null }
    const dotUp = () => !touch && +(document.querySelector('.nate-dot')?.style.opacity || 0) > 0
    const fold = () => { setMore(false); setShow((v) => (v.open ? { ...v, open: false } : v)) }
    const erase = () => E.rings.forEach((r) => { if (!r.gone) { r.gone = E.now; r.h0 = r.head; r.t0 = r.tail } })

    const hidden = (b) => {
      const p = slotAt(), cw = touch ? window.innerWidth - 32 : 250, l = touch ? p.x - R : p.x - cw / 2
      return b.out ? 1 : coverRef.current(b, { left: l, right: l + cw, top: p.y - R, bottom: p.y + R })
    }
    const ring = (b, auto) => { const r = new Ring(E.on, rings.current); r.place(b); r.auto = auto; E.rings.push(r); E.ring = r; return r }
    const step = (now) => {
      E.raf = 0; const dt = E.now ? Math.min(60, now - E.now) : 16; E.now = now
      const calm = reduced()
      // has the camera settled on it? Turning past something quickly shouldn't set him off
      const box = E.want ? boxRef.current?.(E.want) : null
      if (box) {
        const v = E.last && E.last.id === E.want ? Math.hypot(box.x - E.last.x, box.y - E.last.y) / dt * 1000 : 9999
        E.still = v < 380 ? E.still + dt : 0; E.last = { id: E.want, x: box.x, y: box.y }
      } else E.still = 0
      // (and when he's just been cut off, he waits for it to hold still properly: no stopping and starting)
      const ready = !!box && box.on && E.still > (now - E.cut < 1200 ? 240 : 90)

      // looked away, or opened it: everything goes, at once
      if (E.on && (E.want !== E.on || !box || box.off)) {
        E.cut = now; erase(); E.ring = null; E.on = null
        if (E.phase === 'open' || E.phase === 'land') { fold(); go('fold', 150) } else if (E.phase !== 'idle') go('free', 1)
      }
      if (E.phase === 'fold' && now - E.t0 >= E.dur) go('free', 1)
      if ((E.phase === 'idle' || E.phase === 'free' || E.phase === 'home') && ready) {
        E.on = E.want; const first = !seen.has(E.on); seen.add(E.on); E.pace = first ? 1 : .8
        setMore(false); setShow({ id: E.on, open: false })
        const plain = hidden(box) > .08
        if (E.phase === 'idle') { const h = dotUp() ? home() : null; if (h) { E.x = h.x; E.y = h.y; E.s = DOT } else if (plain) { const p = slotAt(); E.x = p.x; E.y = p.y; E.s = 0 } else { const [x, y] = loopAt(0, box.rx, box.ry); E.x = box.x + x; E.y = box.y + y; E.s = 0 } E.f = 0 }
        cls.add('nate-cueing')
        const r = plain ? null : ring(box); E.clear = 0
        if (calm) { if (r) { r.head = 1; r.svg.classList.add('fade') } const p = slotAt(); E.x = p.x; E.y = p.y; E.s = E.f = 1; go('land', 1) } else if (plain) go('hop', clamp(240 + Math.hypot(E.x - slotAt().x, E.y - slotAt().y) * .35, 260, 520)); else go('fly', E.s > .05 ? clamp(240 + Math.hypot(E.x - box.x, E.y - box.y) * .28, 260, 480) : 150)
      } else if (E.phase === 'free') { const h = home(); go('home', h ? clamp(180 + Math.hypot(E.x - h.x, E.y - h.y) * .3, 200, 400) : 130) }

      // something has come over it (or it's come clear): the circle goes (or is drawn), the cue stays
      if (E.on && box) {
        const c = hidden(box)
        if (E.ring && c > .14) { erase(); E.ring = null; E.clear = 0; if (E.phase === 'fly' || E.phase === 'draw') go('hop', 380) }
        else if (!E.ring && E.phase === 'open') { E.clear = c < .05 && E.still > 90 ? E.clear + dt : 0; if (E.clear > 300) { const r = ring(box, now); if (calm) { r.auto = 0; r.head = 1; r.svg.classList.add('fade') } } }
      }
      const k = clamp((now - E.t0) / E.dur), F = E.from
      if (E.phase === 'fly' || E.phase === 'draw') {
        const b = box || E.ring.box, e = E.phase === 'fly' ? 0 : clamp(E.ring.along(mix(k, soft(k), .6))), [lx, ly] = loopAt(e, b.rx, b.ry)
        if (E.phase === 'fly') { const q = soft(k); E.x = mix(F.x, b.x + lx, q); E.y = mix(F.y, b.y + ly, q) - Math.sin(Math.PI * k) * 16; E.s = mix(F.s, DOT, out(k)); E.f = mix(F.f, 0, clamp(k * 3)); if (k >= 1) go('draw', clamp(400 + (b.rx + b.ry) * 1.1, 460, 760) * E.pace) }
        else { E.x = b.x + lx; E.y = b.y + ly; E.s = DOT; E.f = 0; E.ring.head = e; if (k >= 1) go('hop', clamp(320 + Math.hypot(E.x - slotAt().x, E.y - slotAt().y) * .45, 380, 560)) }
      } else if (E.phase === 'hop') {
        const p = slotAt(); E.x = mix(F.x, p.x, soft(k)); E.y = mix(F.y, p.y, touch ? soft(k) : k * k * (1.9 * k - .9)); E.s = mix(F.s, 1, soft(k)); E.f = clamp((k - .45) / .35)
        if (k >= 1) { go('land', 300); setShow((v) => (v.id === E.on ? { ...v, open: true } : v)) }
      } else if (E.phase === 'land') {
        const p = slotAt(); E.x = p.x; E.y = p.y; E.s = E.f = 1
        if (calm) setShow((v) => (v.open || v.id !== E.on ? v : { ...v, open: true }))
        if (k >= 1) go('open', 1)
      } else if (E.phase === 'open') { const p = slotAt(); E.x = p.x; E.y = p.y }
      else if (E.phase === 'home') {
        const h = home(), q = soft(k)
        if (h) { E.x = mix(F.x, h.x, q); E.y = mix(F.y, h.y, q) - Math.sin(Math.PI * k) * 14; E.s = mix(F.s, DOT, out(k)) } else E.s = mix(F.s, 0, k)
        E.f = mix(F.f, 0, clamp(k * 2.5))
        if (k >= 1) { E.phase = 'idle'; E.s = 0; cls.remove('nate-cueing') }
      }
      // (landing: a small squash, then still)
      const sq = E.phase === 'land' && !calm ? Math.sin(k * Math.PI * 2) * (1 - k) * .13 : 0
      const el = body.current; if (el) {
        el.style.transform = `translate3d(${E.x.toFixed(2)}px,${E.y.toFixed(2)}px,0) scale(${(E.s * (1 + sq)).toFixed(3)},${(E.s * (1 - sq)).toFixed(3)})`
        el.style.visibility = E.s > .02 && E.phase !== 'idle' ? 'visible' : 'hidden'
        el.style.zIndex = E.phase === 'draw' ? -1 : 1
        if (face.current) face.current.style.opacity = E.f.toFixed(2)
      }
      E.rings = E.rings.filter((r) => {
        r.place(r.id === E.want ? box : boxRef.current?.(r.id))
        if (r.gone) { const q = clamp((now - r.gone) / 210); r.tail = mix(r.t0, r.h0, out(q)); if (calm) r.svg.style.opacity = 1 - q; if (q >= 1) { r.remove(); return false } }
        if (r.auto && !r.gone) r.head = clamp(r.along(soft(clamp((now - r.auto) / 560))))
        r.draw(); return true
      })
      if (E.want || E.phase !== 'idle' || E.rings.length) E.raf = requestAnimationFrame(step)
      else E.now = 0
    }
    E.wake = () => { if (!E.raf) E.raf = requestAnimationFrame(step) }
    return () => { cancelAnimationFrame(E.raf); E.rings.forEach((r) => r.remove()); cls.remove('nate-cueing'); setShow({ id: null, open: false }) }
  }, [touch])
  // while he's busy with you (asked something, showing the way) he can't be here as well
  useEffect(() => {
    const E = eng.current, set = () => {
      const c = document.body.classList, w = c.contains('nate-busy') || c.contains('toss-playing') ? null : id
      if (w === E.want) return
      E.want = w; E.still = 0; E.last = null; E.wake()
    }
    set(); const mo = new MutationObserver(set); mo.observe(document.body, { attributes: true, attributeFilter: ['class'] })
    return () => mo.disconnect()
  }, [id, touch])
  useEffect(() => {
    if (!more) return undefined
    const away = (e) => { if (!e.target?.closest?.('.cue')) setMore(false) }
    window.addEventListener('pointerdown', away); return () => window.removeEventListener('pointerdown', away)
  }, [more])

  const cue = CUES[show.id], open = show.open && !!cue, d = R * 2
  // the computer and the certificates above it share a spot: each says where the other one is
  const also = { projects: 'Look up for the certificates.', achievements: 'Look down for the computer.' }[show.id]
  const w = !open ? d : touch ? W - 32 : more ? Math.max(row.w, moreSize.w) : row.w, h = open && more ? d + moreSize.h : d
  return <div className={`nc${touch ? ' is-touch' : ''}`}>
    <div ref={rings} className="nc-rings" aria-hidden="true"/>
    <div className={`cue-at${touch ? ' is-touch' : ''}`} aria-hidden="true"><i ref={slot} style={{ width: d, height: d }}/></div>
    <div ref={body} className="nc-body">
      <div className={`surf cue${open ? ' on' : ''}${open && more ? ' open' : ''}`} inert={!open} style={{ width: w, height: h, left: touch ? -R : -w / 2, [touch ? 'top' : 'bottom']: -R }}>
        <span className="nate-face nc-face"><i ref={face}><AiIcon size={touch ? 21 : 19}/></i></span>
        {cue && <>
          <button type="button" ref={rowRef} className="bt cue-row" aria-expanded={more} onClick={(e) => { e.currentTarget.blur(); setMore((o) => !o) }}><b>{cue.name}</b><span>{touch ? 'Tap Interact' : 'Press Interact'}</span><Chevron size={16} className="chev"/></button>
          <div className="cue-more" ref={moreRef} inert={!more}>
            {touch ? <>Or tap {cue.it} to {cue.nate}.{also && ` ${also}`}</> : <>Or press <kbd className="key">↵</kbd> to {cue.nate}{also && <><br/>{also}</>}</>}
            <button type="button" className="bt cue-ask" onClick={() => { setMore(false); window.dispatchEvent(new CustomEvent('nate-ask', { detail: show.id })) }}>Ask me about {show.id === 'pets' ? 'them' : 'it'}</button>
          </div>
        </>}
      </div>
    </div>
  </div>
}
