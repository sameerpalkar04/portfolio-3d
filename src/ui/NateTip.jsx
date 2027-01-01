// The first time you open something, Nate shows you what to do in there: he flies to it (laptop: from the pointer;
// phones: he pops up by it), circles it, hops out beside the bar and says it, then drops into the bar and leaves his
// line there for good (Hint). He does it once for each thing; after that the line is simply there.
import { useContext, useEffect, useRef, useState } from 'react'
import { BarCtx, isTouch, useSize } from './hooks'
import { AiIcon } from './NateMark'

const all = (sel, dim = .5) => [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 3 && r.height > 3 && !e.closest('[inert]') && +getComputedStyle(e).opacity > dim })
const around = (els) => { if (!els.length) return null; const rs = els.map((e) => e.getBoundingClientRect()), l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top)), r = Math.max(...rs.map((q) => q.right)), b = Math.max(...rs.map((q) => q.bottom)); return { x: l, y: t, w: r - l, h: b - t } }
const arrows = () => around(all('.dk-slot .cu-ic, .pd-slot .cu-ic, .cu-br .cu-ic', .1))
// what he says (laptop, phone), and what he circles
const TIPS = {
  about: { say: ['Click the arrows to turn pages', 'Tap the arrows to turn pages'], at: arrows },
  photos: { say: ['Click the arrows to flip through photos', 'Tap the arrows to flip through photos'], at: arrows },
  projects: { say: ['Double-click to open projects and skills', 'Tap to open projects and skills'], at: () => around(all('.desk-icon').filter((e) => /^(projects|skills)$/i.test(e.innerText.trim()))) },
  contact: { say: ['Click a notification to get in touch', 'Tap a notification to get in touch'], at: () => around(all('.phone-note').slice(0, 1)) },
  achievements: { say: ['Click a certificate to see it up close', 'Tap a certificate to see it up close'], at: (scene) => scene?.wallBox?.() || null },
  resume: { say: ['Download it, or open it in a new tab', 'Download it, or open it in a new tab'], at: () => around(all('.dk-slot :is(.cu-ic,.cu-tab), .pd-slot .cu-ic')) },
  music: { say: ['Click a song to play it', 'Tap a song to play it'], at: () => around(all('.music-row').slice(0, 1)) },
}
const mem = new Set()
export const tipSeen = (app) => { if (!TIPS[app] || mem.has(app)) return true; try { return !!JSON.parse(localStorage.getItem('nate-tips') || '{}')[app] } catch { return false } }
const keep = (app) => { mem.add(app); try { localStorage.setItem('nate-tips', JSON.stringify({ ...JSON.parse(localStorage.getItem('nate-tips') || '{}'), [app]: 1 })) } catch { /* private mode: for this visit */ } }
if (import.meta.env?.DEV && typeof window !== 'undefined') window.__tips = () => { mem.clear(); localStorage.removeItem('nate-tips') }

// His line in the bar: there from the start once he's said it; the first time, it unrolls as he drops in.
// (the admin's preview has no Nate, so there it just shows)
export function Hint({ app, children }) {
  const site = useContext(BarCtx), [on, setOn] = useState(() => !site || tipSeen(app)), [ref, size] = useSize()
  useEffect(() => { const f = (e) => { if (e.detail === app) setOn(true) }; window.addEventListener('nate-tip', f); return () => window.removeEventListener('nate-tip', f) }, [app])
  const text = children || TIPS[app].say[isTouch() ? 1 : 0]
  return <span className={`tip-hint${on ? ' on' : ''}`} style={{ width: on ? size.w || undefined : 0 }}><span ref={ref}>{text}</span></span>
}

const NS = 'http://www.w3.org/2000/svg', A0 = .7, TURNS = 1.14 * Math.PI * 2, DOT = .43
const loopAt = (f, rx, ry) => { const a = A0 + f * TURNS, w = 1 + .035 * Math.sin(3 * a + 1.9) + .02 * Math.sin(5 * a + 4.1) + .05 * Math.max(0, f - .82) / .18; return [Math.cos(a) * rx * w, Math.sin(a) * ry * w] }

// app: what's open and ready to use, or null
export function NateTip({ app, scene }) {
  const touch = isTouch(), R = touch ? 24 : 22
  const ring = useRef(null), body = useRef(null), face = useRef(null), [open, setOpen] = useState(false), [line, setLine] = useState('')
  const [textRef, text] = useSize()
  useEffect(() => {
    if (!app || tipSeen(app)) return undefined
    const tip = TIPS[app], cls = document.body.classList, calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let over = false, hurry = false; const live = []
    const el = body.current, wait = (ms) => new Promise((r) => { const t0 = performance.now(), f = () => { if (over) return; if (performance.now() - t0 >= ms || (hurry && ms > 900)) r(); else window.setTimeout(f, 40) }; f() })
    const at = (x, y, s) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s})`
    const play = (node, frames, o) => { const a = node.animate(frames, { fill: 'forwards', ...o, duration: calm ? 1 : o.duration }); live.push(a); return a.finished.catch(() => new Promise(() => {})) }
    const home = () => { const d = !touch && document.querySelector('.nate-dot'), m = d && /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(d.style.transform); return m && +d.style.opacity > 0 ? { x: +m[1] + 7, y: +m[2] + 7 } : null }
    const touched = (e) => { if (e.isTrusted !== false) hurry = true } // you've got it: he wraps up
    const run = async () => {
      let box = null
      for (let t = 0; t < 110 && !box; t++) { await wait(150); if (!cls.contains('nate-busy') && !cls.contains('menu-open')) box = tip.at(scene.current) }
      if (!box) return
      await wait(650); box = tip.at(scene.current); if (!box || cls.contains('nate-busy')) return
      window.addEventListener('pointerdown', touched, true); window.addEventListener('keydown', touched, true)
      setLine(tip.say[touch ? 1 : 0]); cls.add('nate-cueing')
      const W = window.innerWidth, H = window.innerHeight, pad = Math.min(14, box.h * .3) + 5, padY = box.w > box.h * 4 ? 5 : pad // (a wide row: close to it, so it stays clear of the next one)
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2, rx = box.w / 2 + pad, ry = box.h / 2 + padY
      const pts = Array.from({ length: 49 }, (_, i) => loopAt(i / 48, rx, ry).map((v, k) => v + (k ? cy : cx)))
      const svg = document.createElementNS(NS, 'svg'), d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')
      const lines = ['nc-glow', 'nc-line'].map((c) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', c); p.setAttribute('d', d); p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '0 2'; svg.append(p); return p })
      svg.setAttribute('class', 'nc-ring tip-ring'); ring.current.replaceChildren(svg)
      // to it, and round it
      const from = home(), [sx, sy] = pts[0]; el.style.visibility = 'visible'
      await play(el, from ? [{ transform: at(from.x, from.y, DOT) }, { transform: at(sx, sy, DOT) }] : [{ transform: at(sx, sy, 0) }, { transform: at(sx, sy, DOT) }], { duration: from ? Math.min(520, 260 + Math.hypot(from.x - sx, from.y - sy) * .3) : 180, easing: 'cubic-bezier(.45,0,.3,1)' })
      const ms = Math.min(820, 480 + (rx + ry) * .9), ease = 'cubic-bezier(.4,.1,.4,1)'
      lines.forEach((p) => play(p, [{ strokeDasharray: '0 2' }, { strokeDasharray: '1 2' }], { duration: ms, easing: ease }))
      await play(el, pts.map(([x, y]) => ({ transform: at(x, y, DOT) })), { duration: ms, easing: ease })
      // out beside the bar, where he says it
      const bar = touch ? null : document.querySelector('.dk-tail')?.getBoundingClientRect(), tall = bar && bar.height > 90
      const X = touch ? W / 2 : tall ? Math.max(190, bar.left / 2) : Math.min(W - 190, bar ? bar.left + bar.width / 2 : W / 2), Y = touch ? 84 + R : tall ? H - 110 : (bar ? bar.top : H - 66) - 16 - R
      const [ex, ey] = pts[48]
      play(face.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: calm ? 0 : 160 })
      await play(el, [0, .25, .5, .75, 1].map((k) => ({ transform: at(ex + (X - ex) * k, ey + (Y - ey) * k - Math.sin(Math.PI * k) * (touch ? 0 : 34), DOT + (1 - DOT) * k), offset: k })), { duration: 440, easing: 'cubic-bezier(.4,0,.3,1)' })
      play(el, [1, 1.12, .95, 1].map((s, i) => ({ transform: `${at(X, Y, 1)} scale(${s},${2 - s})`, offset: [0, .35, .7, 1][i] })), { duration: 300 })
      setOpen(true); keep(app)
      await wait(3400)
      // and into the bar, where it stays
      lines.forEach((p) => play(p, [{ strokeDasharray: '1 2', strokeDashoffset: 0 }, { strokeDasharray: '0 2', strokeDashoffset: -1 }], { duration: 300, easing: 'ease-out' }))
      setOpen(false); await wait(240)
      const spot = document.querySelector('.tip-hint')?.parentElement?.getBoundingClientRect() || null
      play(face.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, delay: calm ? 0 : 120 })
      if (spot && spot.height) {
        const tx = spot.left + 8, ty = spot.top + spot.height / 2
        await play(el, [0, .3, .6, 1].map((k) => ({ transform: at(X + (tx - X) * k, Y + (ty - Y) * k - Math.sin(Math.PI * k) * 22, 1 + (DOT - 1) * k), offset: k })), { duration: 380, easing: 'cubic-bezier(.5,0,.6,1)' })
        window.dispatchEvent(new CustomEvent('nate-tip', { detail: app }))
        const to = home()
        await play(el, to ? [{ transform: at(tx, ty, DOT) }, { transform: at(to.x, to.y, DOT) }] : [{ transform: at(tx, ty, DOT) }, { transform: at(tx, ty, 0) }], { duration: to ? 340 : 200, delay: 60, easing: 'cubic-bezier(.45,0,.3,1)' })
      } else { window.dispatchEvent(new CustomEvent('nate-tip', { detail: app })); await play(el, [{ transform: at(X, Y, 1) }, { transform: at(X, Y, 0) }], { duration: 200, easing: 'ease-in' }) }
      tidy()
    }
    const tidy = () => {
      over = true; window.removeEventListener('pointerdown', touched, true); window.removeEventListener('keydown', touched, true)
      cls.remove('nate-cueing'); live.forEach((a) => a.cancel()); ring.current?.replaceChildren(); el.style.visibility = 'hidden'; setOpen(false)
    }
    // he's called for something else, or the menu opens: he leaves it at that
    const mo = new MutationObserver(() => { if (!over && el.style.visibility === 'visible' && (cls.contains('nate-busy') || cls.contains('menu-open'))) { tidy(); if (tipSeen(app)) window.dispatchEvent(new CustomEvent('nate-tip', { detail: app })) } })
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] })
    run()
    return () => { mo.disconnect(); if (!over) tidy() }
  }, [app, scene, touch])
  const w = open ? 48 + text.w + 20 : R * 2
  return <div className={`nc nc-tip${touch ? ' is-touch' : ''}`} role="status">
    <div ref={ring} aria-hidden="true"/>
    <div ref={body} className="nc-body"><div className={`surf cue${open ? ' on' : ''}`} style={{ width: w, height: R * 2, left: -w / 2, top: -R }}>
      <span className="nate-face nc-face"><i ref={face} style={{ opacity: 0 }}><AiIcon size={touch ? 21 : 19}/></i></span>
      <span className="cue-row"><b ref={textRef}>{line}</b></span>
    </div></div>
  </div>
}
