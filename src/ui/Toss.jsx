// Paper toss: the score, and the way out of the game (Esc does the same on a laptop). One pill in the bottom right
// corner on a laptop (above the bar when the window is narrow); the top right corner on a phone.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { isTouch } from './hooks'

export function TossBar() {
  const touch = isTouch(), [st, setSt] = useState({ playing: false, held: false }), [score, setScore] = useState(null)
  useEffect(() => {
    const on = (e) => setSt(e.detail || { playing: false, held: false }), sc = (e) => { const d = e.detail || {}; setScore(d.reset ? null : d.made) }
    window.addEventListener('paper-state', on); window.addEventListener('paper-score', sc)
    return () => { window.removeEventListener('paper-state', on); window.removeEventListener('paper-score', sc) }
  }, [])
  const y = touch ? -10 : 12
  return <AnimatePresence>{(st.playing || score != null) && <motion.div key="toss" className={`toss${touch ? ' is-touch' : ''}`} initial={{ opacity: 0, y }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y, transition: { duration: .18 } }} transition={{ duration: .4, ease: [.2, .9, .25, 1] }}>
    <div className="surf toss-pill" role="status" aria-label={`Paper toss: ${score || 0} of 5 in the bin`}>
      <span>Paper toss</span><span className="cu-count"><b key={score || 0}>{score || 0}</b><i> / 5</i></span>
      {!touch && st.playing && <Exit held={st.held}/>}
    </div>
    {touch && st.playing && <Exit held={st.held} touch/>}
  </motion.div>}</AnimatePresence>
}
const Exit = ({ held, touch }) => <button type="button" className={`bt toss-exit${touch ? ' surf' : ''}`} onClick={() => window.dispatchEvent(new CustomEvent('paper-put-back'))} aria-label={held ? 'Put the paper back and leave the game' : 'Leave the paper toss game'}>{held ? 'Put it back' : 'Exit game'}</button>
