import { createContext, useLayoutEffect, useState } from 'react'
import { viewW, viewH } from '../orientation'

export const isTouch = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
// the curve every bar, panel and card opens and closes on
export const EASE = 'cubic-bezier(.65,0,.35,1)'

// the app's own size (a phone held sideways keeps its portrait layout: see orientation.js)
export function useView() {
  const [v, setV] = useState(() => ({ W: viewW(), H: viewH() }))
  useLayoutEffect(() => {
    const on = () => setV((p) => { const n = { W: viewW(), H: viewH() }; return p.W === n.W && p.H === n.H ? p : n })
    on(); window.addEventListener('resize', on); window.addEventListener('portrait-lock', on)
    return () => { window.removeEventListener('resize', on); window.removeEventListener('portrait-lock', on) }
  }, [])
  return v
}
// an element's laid-out size, kept current (not affected by transforms)
export function useSize() {
  const [el, ref] = useState(null), [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    if (!el) return undefined
    const on = () => setSize((p) => (p.w === el.offsetWidth && p.h === el.offsetHeight ? p : { w: el.offsetWidth, h: el.offsetHeight }))
    on(); const ro = new ResizeObserver(on); ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [ref, size]
}
// What a close-up needs from the bar: where its own controls go, the way back, and (phones, joystick) the menu.
// null outside the site (the admin's preview), where a close-up shows its controls in a bar of its own.
export const BarCtx = createContext(null)
// room a close-up leaves at the bottom for the bar
export const BAR_H = { laptop: 66, phone: 84 }
