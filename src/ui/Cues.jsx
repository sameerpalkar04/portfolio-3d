// What you're standing at, in one line; tap it for how to open it. Laptop: just above the bar. Phones: under the name.
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { EASE, isTouch, useSize } from './hooks'
import { CUES, cap } from './spots'
import { Chevron } from './icons'

// it pops in on a spring: rises, overshoots a little and settles
const pop = {
  initial: { opacity: 0, y: 26, scale: .8 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 520, damping: 16, mass: .9, opacity: { duration: .16 } } },
  exit: { opacity: 0, y: 8, scale: .94, transition: { duration: .16 } },
}

export function SpotCue({ id }) {
  const touch = isTouch(), cue = CUES[id], [open, setOpen] = useState(false)
  const [rowRef, row] = useSize(), [moreRef, more] = useSize()
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!e.target?.closest?.('.cue')) setOpen(false) }
    window.addEventListener('pointerdown', away); return () => window.removeEventListener('pointerdown', away)
  }, [open])
  if (!cue) return null
  // the computer and the certificates above it share a spot: each says where the other one is
  const also = { projects: 'Look up for the certificates.', achievements: 'Look down for the computer.' }[id]
  return <motion.div className={`cue-at${touch ? ' is-touch' : ''}`} {...pop}>
    <button type="button" className={`bt surf cue${open ? ' open' : ''}`} aria-expanded={open} onClick={(e) => { e.currentTarget.blur(); setOpen((o) => !o) }}
      style={{ width: touch ? undefined : open ? Math.max(row.w, more.w) : row.w || undefined, height: open ? (touch ? 48 : 44) + more.h : touch ? 48 : 44, transition: `width .42s ${EASE}, height .45s ${EASE}` }}>
      <span className="cue-row" ref={rowRef}><b>{cue.name}</b><span>{cap(cue.does)}</span><Chevron size={16} className="chev"/></span>
      <span className="cue-more" ref={moreRef} aria-hidden={!open}>{touch
        ? <>Tap {cue.it}, or press Interact, to {cue.does}.{also && ` ${also}`}</>
        : <>Press <kbd className="key">↵</kbd> or Interact to {cue.does}{also && <><br/>{also}</>}</>}</span>
    </button>
  </motion.div>
}
