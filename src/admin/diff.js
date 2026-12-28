// Before/after for the Publish page: every change in a section as its own unit, with a way to undo just it.
// A unit is { crumbs: ['Projects', 'ScriptSync', 'Tagline'], kind, minus: [values], plus: [values], undo(json) → json }.
// Lists of things are matched by their id (or name/title) so an edit to one item isn't shown as remove + add.

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x)
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const keyOf = (x) => (isObj(x) ? x.id ?? x.credentialId ?? x.app ?? x.file ?? x.url ?? x.title ?? x.name ?? null : JSON.stringify(x))
export const nameOf = (x, i) => (isObj(x) ? x.plate || x.title || x.name || x.caption || x.app || x.file || `Item ${i + 1}` : String(x))

const getIn = (v, path) => path.reduce((o, k) => (o == null ? o : o[k]), v)
function setIn(v, path, value) {
  if (!path.length) return value
  const [k, ...rest] = path, copy = Array.isArray(v) ? [...v] : { ...(v || {}) }
  if (!rest.length && value === undefined) { if (Array.isArray(copy)) copy.splice(k, 1); else delete copy[k]; return copy }
  copy[k] = setIn(copy[k], rest, value)
  return copy
}
const update = (json, path, fn) => setIn(json, path, fn(getIn(json, path)))

// the main text fields of a whole item, for "added" / "removed" units
function summary(x, label) {
  if (!isObj(x)) return [x]
  return Object.entries(x).filter(([k, v]) => k !== 'id' && v !== '' && v != null && typeof v !== 'object' && typeof v !== 'boolean')
    .slice(0, 6).map(([k, v]) => `${label(k)}: ${v}`)
}

export function diffUnits(before, after, label = (k) => k) {
  const out = []
  const walk = (a, b, path, crumbs) => {
    if (eq(a, b)) return
    if (Array.isArray(a) && Array.isArray(b)) {
      const objs = [...a, ...b].some(isObj)
      if (!objs) {
        // a list of words (tags, chips, bullet points): each one added or removed is a change
        a.forEach((x, i) => { if (!b.some((y) => eq(x, y))) out.push({ crumbs, kind: 'removed', minus: [x], plus: [], undo: (j) => update(j, path, (l = []) => { const c = [...l]; c.splice(Math.min(i, c.length), 0, x); return c }) }) })
        b.forEach((x) => { if (!a.some((y) => eq(x, y))) out.push({ crumbs, kind: 'added', minus: [], plus: [x], undo: (j) => update(j, path, (l = []) => l.filter((y) => !eq(y, x))) }) })
        if (a.length === b.length && a.every((x) => b.some((y) => eq(x, y))) && !eq(a, b)) out.push({ crumbs, kind: 'order', minus: [a.join(', ')], plus: [b.join(', ')], undo: (j) => setIn(j, path, a) })
        return
      }
      const ka = a.map((x, i) => keyOf(x) ?? `#${i}`), kb = b.map((x, i) => keyOf(x) ?? `#${i}`)
      b.forEach((x, i) => {
        const at = ka.indexOf(kb[i]), name = nameOf(x, i)
        if (at < 0) out.push({ crumbs: [...crumbs, name], kind: 'added', minus: [], plus: summary(x, label), undo: (j) => update(j, path, (l = []) => l.filter((y, n) => (keyOf(y) ?? `#${n}`) !== kb[i])) })
        else walk(a[at], x, [...path, i], [...crumbs, name])
      })
      a.forEach((x, i) => {
        if (kb.includes(ka[i])) return
        out.push({ crumbs: [...crumbs, nameOf(x, i)], kind: 'removed', minus: summary(x, label), plus: [], undo: (j) => update(j, path, (l = []) => { const c = [...l]; c.splice(Math.min(i, c.length), 0, x); return c }) })
      })
      const kept = ka.filter((k) => kb.includes(k)), keptNow = kb.filter((k) => ka.includes(k))
      if (!eq(kept, keptNow)) out.push({
        crumbs, kind: 'order', minus: kept.map((k) => nameOf(a[ka.indexOf(k)], 0)), plus: keptNow.map((k) => nameOf(b[kb.indexOf(k)], 0)),
        undo: (j) => update(j, path, (l = []) => [...l].sort((x, y) => { const ix = kept.indexOf(keyOf(x)), iy = kept.indexOf(keyOf(y)); return (ix < 0 ? 1e9 : ix) - (iy < 0 ? 1e9 : iy) })),
      })
      return
    }
    if (isObj(a) && isObj(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], [...path, k], [...crumbs, label(k)])
      return
    }
    // one value
    out.push({ crumbs, kind: a == null || a === '' ? 'added' : b == null || b === '' ? 'removed' : 'edited', minus: a == null || a === '' ? [] : [a], plus: b == null || b === '' ? [] : [b], undo: (j) => setIn(j, path, a) })
  }
  walk(before, after, [], [])
  return out
}

// word-level highlight for a text edited in place: [[text, changed?], …] for before and after
export function wordDiff(a, b) {
  const A = String(a).split(/(\s+)/), B = String(b).split(/(\s+)/)
  if (A.length * B.length > 250000) return [[[a, true]], [[b, true]]]
  const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1))
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const ra = [], rb = [], push = (r, t, c) => { const l = r[r.length - 1]; if (l && l[1] === c) l[0] += t; else r.push([t, c]) }
  let i = 0, j = 0
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { push(ra, A[i], false); push(rb, B[j], false); i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) push(ra, A[i++], true)
    else push(rb, B[j++], true)
  }
  while (i < A.length) push(ra, A[i++], true)
  while (j < B.length) push(rb, B[j++], true)
  return [ra, rb]
}
