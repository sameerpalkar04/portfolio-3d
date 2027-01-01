// Five out of five in the paper toss: Nate leaps out of the bin, throws his hat in the air, catches it, and everything
// goes up in confetti (scraps of the paper you threw, mostly).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AiIcon } from './NateMark'

const COLORS = ['#ffffff', '#ffffff', '#f4efe4', '#e2673f', '#6d9886', '#f0c04a', '#141414']
const rnd = (a, b) => a + Math.random() * (b - a)

export function NateParty() {
  const [go, setGo] = useState(null), root = useRef(null), jump = useRef(null), face = useRef(null), say = useRef(null), bits = useRef(null)
  useEffect(() => {
    const on = (e) => { const d = e.detail || {}; if (d.done && d.count === 5) setGo({ k: Date.now(), at: d.at }) }
    window.addEventListener('paper-toss', on); return () => window.removeEventListener('paper-toss', on)
  }, [])
  // (before the first paint: he's never seen anywhere but coming out of the bin)
  useLayoutEffect(() => {
    if (!go) return undefined
    const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, W = window.innerWidth, H = window.innerHeight, S = Math.min(128, W * .3)
    const live = [], timers = [], after = (ms, f) => timers.push(window.setTimeout(f, ms))
    const play = (el, frames, o) => { const a = el.animate(frames, { fill: 'both', ...o }); live.push(a); return a }
    document.body.classList.add('nate-busy', 'nate-cueing', 'nate-party')
    const bin = go.at || { x: W / 2, y: H * .62 }
    // he comes down somewhere with room around him: over the bin, but never off the edge or under the bar
    const X = Math.min(W - S, Math.max(S, bin.x + (W / 2 - bin.x) * .35)), Y = Math.min(H - S - 120, Math.max(S + 90, bin.y - 20))
    const at = (x, y, s = 1, r = 0, q = 1) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r}deg) scale(${(s * q).toFixed(3)},${(s * (2 - q)).toFixed(3)})`
    const burst = (n, power, x = X, y = Y) => {
      for (let i = 0; i < n; i++) {
        const el = document.createElement('i'), c = COLORS[i % COLORS.length], paper = i % 7 < 3, w = paper ? rnd(13, 23) : rnd(8, 13), h = paper ? w * rnd(.8, 1.1) : rnd(14, 24)
        el.style.cssText = `width:${w}px;height:${h}px;background:${c};border-radius:${paper ? '46% 54% 50% 50% / 55% 45% 58% 42%' : '2px'};${paper ? 'box-shadow:inset -2px -2px 3px rgba(0,0,0,.12),0 1px 2px rgba(0,0,0,.15)' : ''}`
        bits.current.append(el)
        const a = rnd(-Math.PI * .96, -Math.PI * .04), v = rnd(.45, 1) * power, vx = Math.cos(a) * v, vy = Math.sin(a) * v * 1.25, T = rnd(1.7, 2.7), g = 1050, r = rnd(-720, 720), ax = rnd(-1, 1), ay = rnd(-1, 1)
        const f = Array.from({ length: 13 }, (_, k) => { const t = T * k / 12, drag = 1 - .18 * (k / 12); return { transform: `translate3d(${(x + vx * t * drag + Math.sin(t * 5 + i) * 9).toFixed(1)}px,${(y + vy * t + g * t * t / 2 * (paper ? .8 : .62)).toFixed(1)}px,0) rotate3d(${ax.toFixed(2)},${ay.toFixed(2)},1,${(r * t).toFixed(0)}deg)`, opacity: k < 9 ? 1 : 1 - (k - 8) / 4 } })
        play(el, f, { duration: T * 1000, easing: 'linear' }).onfinish = () => el.remove()
      }
    }
    if (calm) { play(jump.current, [{ transform: at(X, Y), opacity: 0 }, { transform: at(X, Y), opacity: 1 }], { duration: 200 }); play(say.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 }) } else {
      const up = (h) => Y - h, E = 'cubic-bezier(.2,.7,.4,1)', D = 'cubic-bezier(.6,0,.9,.5)'
      // [ms, height off the ground, scale, turn, squash, easing to the next]
      const J = [[0, bin.y - 0, .2, -30, 1, E], [420, up(110), 1, 8, .94, D], [700, Y, 1, 0, 1.18, E], [780, Y, 1, 0, .98, E], [1060, up(86), 1, -14, .95, D], [1340, Y, 1, 0, 1.16, E], [1420, Y, 1, 0, .98, E], [1780, up(120), 1, 360, .95, D], [2120, Y, 1, 360, 1.18, E], [2230, Y, 1, 360, .97, E], [2330, Y, 1, 360, 1, 'ease'], [2900, Y, 1, 360, 1, 'ease'], [3050, Y, 1, 352, 1, 'ease'], [3200, Y, 1, 366, 1, 'ease'], [3350, Y, 1, 360, 1, 'ease'], [4050, Y, 1, 360, 1, 'ease'], [4130, Y, 1, 360, 1.12, E], [4330, up(60), .9, 372, 1, D], [4620, bin.y + 10, .1, 420, 1, 'linear']], T = 4620
      play(jump.current, J.map(([t, y, s, r, q, easing]) => ({ transform: at(t === 0 || t === T ? bin.x : X, y, s, r, q), offset: t / T, easing })), { duration: T })
      // the hat: off at the top of the second hop, up it spins, and back on as he lands the third
      const hat = face.current.querySelector('.ai-hat'), top = face.current.querySelector('.ai-top')
      play(hat, [
        { transform: 'translate(0,0) rotate(0deg)', easing: 'cubic-bezier(.15,.7,.4,1)' }, { transform: 'translate(0,-60px) rotate(40deg)', offset: .1, easing: 'cubic-bezier(.15,.7,.45,1)' },
        { transform: 'translate(60px,-1500px) rotate(560deg)', offset: .5, easing: 'cubic-bezier(.55,0,.85,.4)' }, { transform: 'translate(0,-50px) rotate(1040deg)', offset: .93 }, { transform: 'translate(0,0) rotate(1080deg)' },
      ], { duration: 1250, delay: 1000, fill: 'none' })
      play(top, [{ opacity: 0 }, { opacity: 1, offset: .06 }, { opacity: 1, offset: .95 }, { opacity: 0 }], { duration: 1250, delay: 1000, fill: 'none' })
      play(say.current, [{ opacity: 0, transform: `translate(${X}px,${Y + S / 2 + 22}px) translate(-50%,0) scale(.7)` }, { opacity: 1, transform: `translate(${X}px,${Y + S / 2 + 22}px) translate(-50%,0) scale(1)` }], { duration: 420, delay: 560, easing: 'cubic-bezier(.2,1.3,.4,1)' })
      after(3950, () => play(say.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 }))
      burst(26, 620, bin.x, bin.y); after(700, () => burst(38, 760)); after(1340, () => burst(30, 820)); after(2120, () => burst(54, 980))
    }
    if (calm) say.current.style.transform = `translate(${X}px,${Y + S / 2 + 22}px) translate(-50%,0)`
    after(calm ? 3000 : 5300, () => setGo(null))
    return () => { timers.forEach(window.clearTimeout); live.forEach((a) => a.cancel()); document.body.classList.remove('nate-busy', 'nate-cueing', 'nate-party') }
  }, [go])
  if (!go) return null
  const S = Math.min(128, window.innerWidth * .3)
  return <div ref={root} key={go.k} className="party" role="status">
    <div ref={bits} className="party-bits" aria-hidden="true"/>
    <div ref={jump} className="party-nate" aria-hidden="true"><span ref={face} className="nate-face" style={{ width: S, height: S, margin: -S / 2 }}><AiIcon size={Math.round(S * .58)}/></span></div>
    <div ref={say} className="surf party-say"><b>Five for five!</b><span>Legend.</span></div>
  </div>
}
