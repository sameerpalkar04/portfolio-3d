import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const roundedRect = (w, h, r) => {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y)
  return s
}

// A phone lying face up (≈ 71.5 × 147 × 7.8 mm), screen off. Origin at the bottom centre; the top
// (camera island) is local -Z. PHONE describes the display so the lock screen can be laid exactly over it.
export const PHONE = { W: .0715, L: .147, T: .0078, R: .0112, displayW: .0715 - .0046, displayL: .147 - .0046, displayR: .0112 - .0023 }
export function createPhone() {
  const phone = new THREE.Group(); phone.name = 'desk-phone'
  const { W, L, T, R } = PHONE, bevel = .0011
  // titanium frame: a rounded slab with softened edges
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRect(W - bevel * 2, L - bevel * 2, R - bevel), { depth: T - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 })
  bodyGeo.rotateX(-Math.PI / 2); bodyGeo.translate(0, bevel, 0)
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: '#5b2a34', metalness: .75, roughness: .36 }))
  body.castShadow = true; body.receiveShadow = true; phone.add(body)
  // cover glass (black bezel) and the display beneath it, both following the frame's corners
  const glassGeo = new THREE.ShapeGeometry(roundedRect(W - .0018, L - .0018, R - .0009), 14); glassGeo.rotateX(-Math.PI / 2)
  const glass = new THREE.Mesh(glassGeo, new THREE.MeshPhysicalMaterial({ color: '#050506', roughness: .08, metalness: 0, clearcoat: 1, clearcoatRoughness: .04 }))
  glass.position.y = T + .0002; phone.add(glass)
  const displayGeo = new THREE.ShapeGeometry(roundedRect(PHONE.displayW, PHONE.displayL, PHONE.displayR), 14)
  // UVs 0..1 across the display (the shape's own UVs are in metres), top of the screen = island end
  { const uv = displayGeo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / PHONE.displayW + .5, uv.getY(k) / PHONE.displayL + .5); uv.needsUpdate = true }
  displayGeo.rotateX(-Math.PI / 2)
  // always-on display: a black screen with a small, dim grey clock (kept to the real time)
  const aod = document.createElement('canvas'); aod.width = 360; aod.height = 740
  const aodTex = new THREE.CanvasTexture(aod); aodTex.colorSpace = THREE.SRGBColorSpace; aodTex.anisotropy = 8
  // same layout as the phone's lock screen (App: .phone-clock): the short date, then the tall, condensed time
  const drawAod = () => {
    const g = aod.getContext('2d'), now = new Date(), W = aod.width
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, aod.height)
    g.textAlign = 'center'; g.textBaseline = 'top'
    g.fillStyle = '#76777d'; g.font = `600 ${Math.round(W * .056)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", Helvetica, Arial, sans-serif`
    g.fillText(now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }), W / 2, aod.height * .105)
    const t = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?[AP]M$/i, '')
    g.save(); g.translate(W / 2, aod.height * .105 + W * .085); g.scale(1, 1.75)
    g.fillStyle = '#86878d'; g.font = `600 ${Math.round(W * .3)}px -apple-system, BlinkMacSystemFont, "SF Pro Display", Helvetica, Arial, sans-serif`
    if ('letterSpacing' in g) g.letterSpacing = `${-W * .009}px`
    g.fillText(t, 0, 0); g.restore()
    aodTex.needsUpdate = true
  }
  drawAod(); const aodTimer = setInterval(drawAod, 20000)
  const display = new THREE.Mesh(displayGeo, new THREE.MeshPhysicalMaterial({ color: '#000000', emissive: '#ffffff', emissiveMap: aodTex, emissiveIntensity: .55, roughness: .05, metalness: 0, clearcoat: 1, clearcoatRoughness: .03 }))
  display.position.y = T + .0003; phone.add(display)
  phone.userData.dispose = () => clearInterval(aodTimer)
  // Dynamic Island: a slim pill
  const islandGeo = new THREE.ShapeGeometry(roundedRect(.0125, .0048, .0024), 6); islandGeo.rotateX(-Math.PI / 2)
  const island = new THREE.Mesh(islandGeo, new THREE.MeshBasicMaterial({ color: '#000000' }))
  island.position.set(0, T + .0005, -L / 2 + .0095); phone.add(island)
  return phone
}

// Knitted acoustic mesh: a fine diamond weave (two sets of diagonal threads), tileable.
function fabricTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const ctx = c.getContext('2d'); ctx.fillStyle = '#3c3c3c'; ctx.fillRect(0, 0, 128, 128) // the gaps between threads
  ctx.lineWidth = 4.2; ctx.lineCap = 'round'
  for (const dir of [1, -1]) {
    ctx.strokeStyle = dir > 0 ? '#c4c4c4' : '#a8a8a8'
    for (let i = -128; i <= 256; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + dir * 128, 128); ctx.stroke() }
  }
  // soft knots where the threads cross
  ctx.fillStyle = '#dadada'
  for (let y = 0; y <= 128; y += 8) for (let x = (y / 8) % 2 ? 8 : 0; x <= 128; x += 16) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill() }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(34, 14); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

// Smart speaker in the style of a mesh-wrapped home speaker (≈ 13 cm wide, 16 cm tall): a soft
// cylinder with a generously rounded base, slightly full sides, rounded shoulders and a recessed
// glass top. Origin at the bottom centre.
export function createSpeaker() {
  const speaker = new THREE.Group(); speaker.name = 'cabinet-speaker'
  const R = .066, H = .158
  const pts = [new THREE.Vector2(0, .003)]
  // base: a deep quarter-ellipse, so it sits on a small footprint and curves up into the sides
  const bx = .024, by = .046
  for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + (i / 16) * Math.PI / 2; pts.push(new THREE.Vector2(R - bx + Math.cos(a) * bx, .003 + by + Math.sin(a) * by)) }
  // sides: very slightly full in the middle
  const sy0 = .003 + by, sy1 = H - .026
  for (let i = 1; i < 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(R + Math.sin(Math.PI * t) * .0016, sy0 + (sy1 - sy0) * t)) }
  // shoulders: rounded into the top rim
  const tx = .016, ty = .026
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI / 2; pts.push(new THREE.Vector2(R - tx + Math.cos(a) * tx, sy1 + Math.sin(a) * ty)) }
  // a thin rim, then down a step into the recessed top
  const topR = R - tx - .003, topY = H - .0028
  pts.push(new THREE.Vector2(topR, H), new THREE.Vector2(topR - .0008, topY), new THREE.Vector2(0, topY))
  const mesh = fabricTexture(), bump = mesh.clone(); bump.colorSpace = THREE.NoColorSpace; bump.needsUpdate = true
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 96),
    new THREE.MeshStandardMaterial({ map: mesh, bumpMap: bump, bumpScale: 1.2, color: '#a9adb3', roughness: .85 }))
  body.castShadow = true; body.receiveShadow = true; speaker.add(body)
  // black glass top, set into the rim
  const top = new THREE.Mesh(new THREE.CircleGeometry(topR - .0008, 64), new THREE.MeshPhysicalMaterial({ color: '#0b0b0d', roughness: .18, clearcoat: 1, clearcoatRoughness: .1 }))
  top.rotation.x = -Math.PI / 2; top.position.y = topY + .0004; speaker.add(top)
  const glow = new THREE.Mesh(new THREE.RingGeometry(topR * .32, topR * .42, 48), new THREE.MeshBasicMaterial({ color: '#d9e4ff', transparent: true, opacity: .55 }))
  glow.rotation.x = -Math.PI / 2; glow.position.y = topY + .001; speaker.add(glow)
  // "on" glow: a swirl of teal / violet / magenta light across the top, faded in while music is open
  const c = document.createElement('canvas'); c.width = c.height = 256; const ctx = c.getContext('2d')
  const cg = ctx.createConicGradient ? ctx.createConicGradient(0, 128, 128) : null
  if (cg) { [['#22d3ee', 0], ['#6366f1', .25], ['#e040fb', .5], ['#38bdf8', .75], ['#22d3ee', 1]].forEach(([col, t]) => cg.addColorStop(t, col)); ctx.fillStyle = cg } else ctx.fillStyle = '#7c8cff'
  ctx.beginPath(); ctx.arc(128, 128, 128, 0, Math.PI * 2); ctx.fill()
  const fade = ctx.createRadialGradient(128, 128, 10, 128, 128, 128); fade.addColorStop(0, 'rgba(0,0,0,.85)'); fade.addColorStop(.45, 'rgba(0,0,0,.25)'); fade.addColorStop(.8, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,.6)')
  ctx.fillStyle = fade; ctx.fill()
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  const onMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  const on = new THREE.Mesh(new THREE.CircleGeometry(topR - .002, 64), onMat); on.rotation.x = -Math.PI / 2; on.position.y = topY + .0014; speaker.add(on)
  speaker.userData.glow = { on, onMat, idle: glow.material, level: 0 }
  speaker.userData.height = H
  return speaker
}

// ---- Picture light ---------------------------------------------------------
// Black bar lamp with brass end caps on a wall mount (like a gallery picture light).
// Built along local X; the wall is behind it (−Z) and it shines down/forward (+Z).
// Returns { group, glow } — `glow` is the emissive strip material to fade on and off.
export function createPictureLight(length = .55) {
  const group = new THREE.Group(); group.name = 'picture-light'
  const black = new THREE.MeshStandardMaterial({ color: '#141414', roughness: .45, metalness: .3 })
  const brass = new THREE.MeshStandardMaterial({ color: '#c8963e', roughness: .3, metalness: .85 })
  const glow = new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffcf8a', emissiveIntensity: 0, roughness: .4 })
  const mount = new THREE.Mesh(new RoundedBoxGeometry(.13, .055, .045, 3, .02), black)
  mount.position.set(0, 0, .0225); group.add(mount)
  for (const x of [-.022, .022]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .13, 12), brass)
    arm.rotation.x = Math.PI / 2 - .55; arm.position.set(x, .045, .09); group.add(arm)
  }
  const barY = .085, barZ = .145, R = .017
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(R, R, length, 24, 1, false, Math.PI * .1, Math.PI * 1.15), black)
  bar.rotation.z = Math.PI / 2; bar.position.set(0, barY, barZ); group.add(bar)
  const strip = new THREE.Mesh(new THREE.CylinderGeometry(R * .96, R * .96, length * .98, 24, 1, false, Math.PI * 1.25, Math.PI * .85), glow)
  strip.rotation.z = Math.PI / 2; strip.position.set(0, barY, barZ); group.add(strip)
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass)
    cap.rotation.z = -s * Math.PI / 2; cap.position.set(s * length / 2, barY, barZ); group.add(cap)
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = true })
  strip.castShadow = false
  return { group, glow, lightPoint: new THREE.Vector3(0, barY - .01, barZ) }
}

// ---- LED strip under a shelf ---------------------------------------------------
export function createLedStrip(length) {
  const glow = new THREE.MeshStandardMaterial({ color: '#fff4e0', emissive: '#ffd59c', emissiveIntensity: 0, roughness: .5 })
  const strip = new THREE.Mesh(new THREE.BoxGeometry(.012, .005, length), glow)
  strip.name = 'shelf-led'
  return { strip, glow }
}

// ---- Potted plant ----------------------------------------------------------
function leafTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, '#3f8f2c'); g.addColorStop(1, '#2d6e1f')
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256)
  let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 26; i++) { // golden variegation streaks, like pothos
    ctx.strokeStyle = `rgba(214,226,120,${.25 + rand() * .35})`; ctx.lineWidth = 2 + rand() * 7
    const x = rand() * 256, y = rand() * 256
    ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + 30 * rand(), y - 40, x + 60 * rand(), y - 20, x + 90 * rand(), y - 70 * rand()); ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(220,235,150,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(128, 256); ctx.lineTo(128, 10); ctx.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

function leafGeometry() {
  // heart-shaped leaf, tip at +Y, base at origin, slightly cupped along the midrib
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(.045, -.012, .06, .03, .045, .065)
  s.bezierCurveTo(.032, .095, .012, .115, 0, .13)
  s.bezierCurveTo(-.012, .115, -.032, .095, -.045, .065)
  s.bezierCurveTo(-.06, .03, -.045, -.012, 0, 0)
  const geo = new THREE.ShapeGeometry(s, 12)
  const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i)
    pos.setZ(i, Math.abs(x) * Math.abs(x) * 6 - y * y * .6) // cup + droop
    uv[i * 2] = x / .12 + .5; uv[i * 2 + 1] = y / .13
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.computeVertexNormals()
  return geo
}

// Pothos-style plant in a glossy white pot on a round wooden tray. Origin at the bottom centre.
export function createPlant() {
  const plant = new THREE.Group(); plant.name = 'pothos-plant'
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .014, 48),
    new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: .6 }))
  tray.position.y = .007; plant.add(tray)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(.147, .006, 8, 48), tray.material)
  lip.rotation.x = Math.PI / 2; lip.position.y = .016; plant.add(lip)
  const potProfile = [[0, 0], [.068, 0], [.072, .004], [.088, .135], [.092, .15], [.086, .152], [.08, .14], [0, .14]].map(([x, y]) => new THREE.Vector2(x, y))
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potProfile, 48),
    new THREE.MeshPhysicalMaterial({ color: '#f7f7f5', roughness: .18, clearcoat: .8, clearcoatRoughness: .15 }))
  pot.position.y = .014; plant.add(pot)
  const soil = new THREE.Mesh(new THREE.CircleGeometry(.08, 32), new THREE.MeshStandardMaterial({ color: '#2b1d14', roughness: 1 }))
  soil.rotation.x = -Math.PI / 2; soil.position.y = .148; plant.add(soil)

  const stemMat = new THREE.MeshStandardMaterial({ color: '#4f7f2a', roughness: .7 })
  // a touch of emissive keeps leaves that face away from the light from turning black
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: .45, side: THREE.DoubleSide, emissive: '#1d3a12', emissiveIntensity: .35 })
  const leafGeo = leafGeometry()
  let seed = 5; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const LEAVES = 22
  for (let i = 0; i < LEAVES; i++) {
    const a = i * 2.4 + rand() * .4                     // golden-angle spiral around the pot
    const h = .16 + .12 + rand() * .2                   // leaf height above the tray
    const reach = .05 + (1 - (h - .28) / .2) * .13 + rand() * .04
    const tip = new THREE.Vector3(Math.cos(a) * reach, h, Math.sin(a) * reach)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * .015, .15, Math.sin(a) * .015),
      new THREE.Vector3(Math.cos(a) * reach * .4, h * .8, Math.sin(a) * reach * .4),
      tip,
    ])
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, .0028, 6), stemMat); plant.add(stem)
    const leaf = new THREE.Mesh(leafGeo, leafMat)
    const s = 1 + rand() * .6; leaf.scale.setScalar(s)
    leaf.position.copy(tip)
    // face outward and tilt the leaf tip up-and-out
    leaf.rotation.order = 'YXZ'
    leaf.rotation.y = -a - Math.PI / 2
    leaf.rotation.x = -.6 - rand() * .5
    leaf.rotation.z = (rand() - .5) * .5
    leaf.castShadow = true; plant.add(leaf)
  }
  plant.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return plant
}

// ---- Linear pendant light ------------------------------------------------------
// Matte black bar hung on two thin wires; the underside is an opal diffuser.
// Origin at the ceiling attachment point; the bar runs along local Z.
export function createPendant(length = 1, drop = .55) {
  const group = new THREE.Group(); group.name = 'linear-pendant'
  const black = new THREE.MeshStandardMaterial({ color: '#111111', roughness: .55, metalness: .25 })
  const glow = new THREE.MeshStandardMaterial({ color: '#fbf3e6', emissive: '#ffe2b0', emissiveIntensity: 0, roughness: .6 })
  const W = .05, H = .045
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, length), black)
  body.position.y = -drop - H / 2; body.castShadow = true; group.add(body)
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(W * .82, .004, length * .97), glow)
  diffuser.position.y = -drop - H - .001; group.add(diffuser)
  const wireMat = new THREE.MeshBasicMaterial({ color: '#2a2a2a' })
  for (const z of [-length * .38, length * .38]) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(.0012, .0012, drop, 6), wireMat)
    wire.position.set(0, -drop / 2, z); group.add(wire)
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .012, 24), black)
    canopy.position.set(0, -.006, z); group.add(canopy)
  }
  // cover plate over the hole left by the old downlight
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .008, 32), black)
  plate.position.y = -.004; group.add(plate)
  return { group, glow }
}

// ---- Bonsai ------------------------------------------------------------------
// Small juniper-style bonsai in a shallow glazed pot. Origin at the bottom centre.
// A juniper bonsai in the classic style: a twisting trunk streaked with pale deadwood, several branches
// reaching out to flat "cloud" pads of dark blue-green foliage (one cascading down on the right), in an
// oval glazed pot with little feet on a slate stand. Origin at the bottom centre of the stand.
function needleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const ctx = c.getContext('2d'); let s = 5; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647
  ctx.lineCap = 'round'
  for (let i = 0; i < 70; i++) { // a sprig: fine needles fanning from the centre
    const a = rand() * Math.PI * 2, len = 22 + rand() * 38, x0 = 64 + Math.cos(a) * 6, y0 = 64 + Math.sin(a) * 6
    ctx.strokeStyle = `rgba(${200 + rand() * 55 | 0},${225 + rand() * 30 | 0},${200 + rand() * 55 | 0},1)`; ctx.lineWidth = 2 + rand() * 1.6
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(64 + Math.cos(a) * len, 64 + Math.sin(a) * len); ctx.stroke()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
// a tube whose radius follows r(t); `twist` turns a deadwood stripe around it
function bonsaiTube(curve, r, mat, seg = 36, rad = 10, ridge = .1) {
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false)
  const pos = g.attributes.position, fr = curve.computeFrenetFrames(seg, false), v = new THREE.Vector3()
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t), rr = r(t)
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2, k = 1 + ridge * Math.sin(a * 3 + t * 11)
      v.copy(fr.normals[i]).multiplyScalar(-Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)).multiplyScalar(rr * k).add(c)
      pos.setXYZ(i * (rad + 1) + j, v.x, v.y, v.z)
    }
  }
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true
  return m
}
export function createBonsai() {
  const tree = new THREE.Group(); tree.name = 'bonsai'
  let seed = 31; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const add = (o) => { tree.add(o); return o }
  // slate stand
  const slate = new THREE.MeshStandardMaterial({ color: '#4a4d50', roughness: .85 })
  add(new THREE.Mesh(new RoundedBoxGeometry(.27, .012, .17, 2, .004), slate)).position.y = .006
  // oval pot: a shallow glazed dish with a rolled rim and four feet
  const glaze = new THREE.MeshPhysicalMaterial({ color: '#6b4540', roughness: .45, clearcoat: .4, clearcoatRoughness: .4 })
  const footY = .012, potH = .038, potY = footY + .008
  for (const [x, z] of [[-.075, -.035], [.075, -.035], [-.075, .035], [.075, .035]]) {
    const f = add(new THREE.Mesh(new THREE.CylinderGeometry(.011, .013, .008, 12), glaze)); f.position.set(x, footY + .004, z)
  }
  const body = add(new THREE.Mesh(new THREE.CylinderGeometry(.118, .102, potH, 48), glaze)); body.scale.z = .58; body.position.y = potY + potH / 2
  const rim = add(new THREE.Mesh(new THREE.TorusGeometry(.116, .0045, 8, 48), glaze)); rim.rotation.x = Math.PI / 2; rim.scale.y = .58; rim.position.y = potY + potH
  const soilY = potY + potH + .002
  const soil = add(new THREE.Mesh(new THREE.CircleGeometry(.112, 40), new THREE.MeshStandardMaterial({ color: '#3d3226', roughness: 1 })))
  soil.rotation.x = -Math.PI / 2; soil.scale.y = .58; soil.position.y = soilY
  // moss in patches
  const moss = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true }), 260)
  const mm = new THREE.Matrix4(), mq = new THREE.Quaternion(), ms = new THREE.Vector3(), mp = new THREE.Vector3(), mc = new THREE.Color()
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * .1, r = .0025 + rand() * .004
    mp.set(Math.cos(a) * d, soilY + .001, Math.sin(a) * d * .55)
    moss.setMatrixAt(i, mm.compose(mp, mq.setFromEuler(new THREE.Euler(rand(), rand() * 3, rand())), ms.set(r, r * .45, r)))
    moss.setColorAt(i, mc.set(['#6f8f3a', '#82a046', '#5e7d32', '#9aae58'][i % 4]))
  }
  add(moss)
  // trunk: reddish bark twisting up in an S
  const barkMat = new THREE.MeshStandardMaterial({ color: '#6a4637', roughness: .9 })
  const trunk = new THREE.CatmullRomCurve3([V(.015, soilY - .004, 0), V(.028, soilY + .04, .005), V(-.008, soilY + .085, -.005), V(-.05, soilY + .115, .007), V(-.035, soilY + .16, 0), V(.008, soilY + .19, -.006), V(-.01, soilY + .235, 0)])
  const rT = (t) => .02 * (1 - .55 * t) + .012 * Math.max(0, 1 - t * 5)
  add(bonsaiTube(trunk, rT, barkMat, 48, 12, .14))
  // foliage pads: flat clouds, wider than tall; the right one cascades below the crown
  const pads = [
    { at: .98, c: V(-.005, soilY + .285, 0), r: [.07, .03, .05] },     // apex
    { at: .78, c: V(-.115, soilY + .215, .01), r: [.06, .022, .045] },  // left
    { at: .9, c: V(.085, soilY + .25, -.01), r: [.06, .024, .045] },    // right, upper
    { at: .6, c: V(.16, soilY + .16, .015), r: [.055, .024, .04] },     // right, cascading low
    { at: .72, c: V(.02, soilY + .225, -.065), r: [.045, .02, .035] },  // back
    { at: .68, c: V(-.04, soilY + .19, .06), r: [.042, .018, .032] },   // front
  ]
  for (const pad of pads) {
    const from = trunk.getPointAt(pad.at), to = pad.c.clone().add(V(0, -pad.r[1] * .6, 0))
    const mid = from.clone().lerp(to, .5).add(V(0, .018, 0))
    add(bonsaiTube(new THREE.QuadraticBezierCurve3(from, mid, to), (t) => .0065 * (1 - .6 * t), barkMat, 12, 6, .08))
    // a few twigs inside the pad
    for (let k = 0; k < 3; k++) {
      const tip = pad.c.clone().add(V((rand() - .5) * pad.r[0] * 1.4, -pad.r[1] * .2, (rand() - .5) * pad.r[2] * 1.4))
      add(bonsaiTube(new THREE.QuadraticBezierCurve3(to, to.clone().lerp(tip, .5).add(V(0, .006, 0)), tip), (t) => .0028 * (1 - .7 * t), barkMat, 6, 5, 0))
    }
  }
  // needles: sprig cards over each pad, densest on top, a dark blue-green
  const N = 2100
  const sprigs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: needleTexture(), alphaTest: .45, side: THREE.DoubleSide, roughness: .8 }), N)
  const greens = ['#7cb342', '#8bc34a', '#6fa83a', '#9ccc65', '#81b94a'] // light, fresh greens
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3(), col = new THREE.Color(), zAxis = V(0, 0, 1)
  for (let i = 0; i < N; i++) {
    const pad = pads[i % pads.length]
    const u = rand() * Math.PI * 2, w = Math.acos(1 - rand() * 1.45), d = .65 + rand() * .35
    n.set(Math.sin(w) * Math.cos(u), Math.cos(w), Math.sin(w) * Math.sin(u))
    p.set(n.x * pad.r[0] * d, n.y * pad.r[1] * d, n.z * pad.r[2] * d).add(pad.c)
    q.setFromUnitVectors(zAxis, n.clone().add(V((rand() - .5) * 1.1, (rand() - .5) * .6 + .3, (rand() - .5) * 1.1)).normalize())
    q.multiply(new THREE.Quaternion().setFromAxisAngle(zAxis, rand() * Math.PI * 2))
    const s = .014 + rand() * .01
    sprigs.setMatrixAt(i, m.compose(p, q, sc.set(s, s, s)))
    sprigs.setColorAt(i, col.set(greens[Math.floor(rand() * greens.length)]).multiplyScalar(.7 + .4 * Math.max(0, n.y)))
  }
  sprigs.castShadow = true; add(sprigs)
  tree.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return tree
}

// ---- Shelf contents: books and box files ------------------------------------------
const BOOK_SPINES = ['#2f3e46', '#b5523b', '#d9a441', '#6b8f71', '#e6dfd2', '#3b3b3d', '#8c5e3c', '#9fb2c4', '#c97c5d', '#5b4b6b', '#a4a08a', '#1f4e5f', '#7a2e2e', '#f0ebe0']
const FILE_COLORS = ['#20242a', '#2f4a6b', '#e9e6df', '#8a8d91', '#3c5a46']

// Fill the free stretches of a shelf with rows of upright books and lever-arch files.
// shelf: { top, back, front (x or z of the edges), from, to (run along the shelf),
//          alongZ (true if the shelf runs along Z), maxHeight }, occupied: [[a, b], ...]
export function createShelfContents({ top, back, front, from, to, alongZ, maxHeight, occupied = [], seed = 1 }) {
  const group = new THREE.Group(); group.name = 'shelf-books'
  let s = seed * 7919 + 13; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647
  const mats = new Map(), mat = (color, rough = .7) => {
    const key = color + rough; if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough })); return mats.get(key)
  }
  const labelMat = mat('#f4f1ea', .8), holeMat = mat('#111111', .6), bandMat = mat('#d8c48a', .4)
  const depthSign = Math.sign(front - back) // +1 if the room side is the larger coordinate
  // free intervals along the shelf
  const busy = occupied.map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort((p, q) => p[0] - q[0])
  const free = []; let cursor = from
  for (const [a, b] of busy) { if (a > cursor + .08) free.push([cursor, a]); cursor = Math.max(cursor, b) }
  if (to > cursor + .08) free.push([cursor, to])

  const place = (mesh, along, depthOffset, y) => {
    const d = back + depthSign * depthOffset
    if (alongZ) mesh.position.set(d, y, along); else mesh.position.set(along, y, d)
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh)
  }
  for (const [a, b] of free) {
    let p = a + .02
    while (p < b - .03) {
      // a run of 5–12 items, then a small breathing gap
      const run = 5 + Math.floor(rand() * 8)
      const useFiles = rand() < .3
      for (let i = 0; i < run && p < b - .03; i++) {
        if (useFiles) {
          const w = .06 + rand() * .015, h = Math.min(maxHeight - .02, .3 + rand() * .02), d = .27
          if (p + w > b) break
          const color = FILE_COLORS[Math.floor(rand() * FILE_COLORS.length)]
          const box = new THREE.Mesh(alongZ ? new THREE.BoxGeometry(d, h, w) : new THREE.BoxGeometry(w, h, d), mat(color, .55))
          box.name = 'box-file'
          box.userData = { w, h, d, alongZ, depthSign, color }
          place(box, p + w / 2, d / 2 + .01, top + h / 2)
          // spine label and finger hole on the room-facing side (children, so they move with the file)
          const label = new THREE.Mesh(new THREE.PlaneGeometry(w * .62, h * .28), labelMat)
          const hole = new THREE.Mesh(new THREE.CircleGeometry(w * .17, 20), holeMat)
          for (const [m, yy] of [[label, h * .16], [hole, -h * .22]]) {
            if (alongZ) { m.rotation.y = depthSign > 0 ? Math.PI / 2 : -Math.PI / 2; m.position.set(depthSign * (d / 2 + .0012), yy, 0) }
            else { m.rotation.y = depthSign > 0 ? 0 : Math.PI; m.position.set(0, yy, depthSign * (d / 2 + .0012)) }
            box.add(m)
          }
          p += w + .002
        } else {
          const w = .018 + rand() * .03, h = Math.min(maxHeight - .02, .19 + rand() * .1), d = .14 + rand() * .07
          if (p + w > b) break
          const color = BOOK_SPINES[Math.floor(rand() * BOOK_SPINES.length)]
          const lean = (i === run - 1 && rand() < .35) ? .18 : 0 // the last book sometimes leans
          const book = new THREE.Mesh(alongZ ? new THREE.BoxGeometry(d, h, w) : new THREE.BoxGeometry(w, h, d), mat(color, .75))
          place(book, p + w / 2 + (lean ? h * Math.sin(lean) / 2 : 0), d / 2 + .01, top + h / 2 * Math.cos(lean))
          if (lean) { if (alongZ) book.rotation.x = -lean; else book.rotation.z = lean }
          if (!lean && rand() < .45) { // a pale title band on some spines
            const band = new THREE.Mesh(new THREE.PlaneGeometry(w * .7, .012), rand() < .5 ? bandMat : labelMat)
            const yy = top + h * (.72 + rand() * .12)
            if (alongZ) { band.rotation.y = depthSign > 0 ? Math.PI / 2 : -Math.PI / 2; band.position.set(back + depthSign * (d + .0105), yy, p + w / 2) }
            else { band.rotation.y = depthSign > 0 ? 0 : Math.PI; band.position.set(p + w / 2, yy, back + depthSign * (d + .0105)) }
            group.add(band)
          }
          p += w + (lean ? h * Math.sin(lean) : .001)
        }
      }
      p += .06 + rand() * .12
    }
  }
  return group
}

// ---- Plug-in style wall night light ------------------------------------------------
// Slim brass-framed panel with an opal diffuser and a small motion-sensor dot.
// Origin at the wall, facing +Z. Returns { group, glow, lightPoint }.
export function createNightLight() {
  const group = new THREE.Group(); group.name = 'night-light'
  const W = .065, H = .115, D = .014
  const brass = new THREE.MeshStandardMaterial({ color: '#c49a4a', roughness: .32, metalness: .8 })
  const frame = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 3, .005), brass)
  frame.position.z = D / 2; group.add(frame)
  const glow = new THREE.MeshStandardMaterial({ color: '#fbf4e6', emissive: '#ffcf8a', emissiveIntensity: 0, roughness: .5 })
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(W * .72, H * .66), glow)
  panel.position.set(0, H * .1, D + .0006); group.add(panel)
  const sensor = new THREE.Mesh(new THREE.CircleGeometry(.0055, 20), new THREE.MeshPhysicalMaterial({ color: '#1a1a1a', roughness: .1, clearcoat: 1 }))
  sensor.position.set(0, -H * .36, D + .0006); group.add(sensor)
  frame.castShadow = true
  return { group, glow, lightPoint: new THREE.Vector3(0, H * .1, D + .02) }
}

// A tall ficus (weeping fig) in a grey cement pot, ≈ 1.65 m. Origin at the bottom centre.
export function createFloorPlant() {
  const plant = new THREE.Group(); plant.name = 'floor-ficus'
  let seed = 23; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // cement pot: slightly tapered cylinder with a rolled lip, mottled grey
  const potProfile = [[0, 0], [.135, 0], [.14, .01], [.165, .3], [.172, .31], [.168, .318], [.155, .312], [.15, .29], [0, .29]].map(([x, y]) => new THREE.Vector2(x, y))
  const potTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const ctx = c.getContext('2d')
    ctx.fillStyle = '#8e8d89'; ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 900; i++) { const v = 110 + rand() * 60 | 0; ctx.fillStyle = `rgba(${v},${v},${v - 4},${.12 + rand() * .2})`; ctx.beginPath(); ctx.arc(rand() * 256, rand() * 256, 2 + rand() * 9, 0, Math.PI * 2); ctx.fill() }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); return t
  })()
  const pot = new THREE.Mesh(new THREE.LatheGeometry(potProfile, 56), new THREE.MeshStandardMaterial({ map: potTex, color: '#a9a8a4', roughness: .92 }))
  pot.name = 'ficus-pot'; plant.add(pot)
  const soil = new THREE.Mesh(new THREE.CircleGeometry(.15, 40), new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 1 }))
  soil.rotation.x = -Math.PI / 2; soil.position.y = .285; plant.add(soil)

  // two slender trunks twisting around each other
  const bark = new THREE.MeshStandardMaterial({ color: '#7b5a41', roughness: .85 })
  const top = 1.32
  for (const phase of [0, Math.PI]) {
    const pts = []
    for (let i = 0; i <= 10; i++) { const t = i / 10, a = phase + t * 3.2, r = .012 * (1 - t * .6); pts.push(new THREE.Vector3(Math.cos(a) * r + t * .02, .27 + t * (top - .27), Math.sin(a) * r)) }
    plant.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .011, 7), bark))
  }
  // twigs fanning out from the upper trunk; leaves gather along and around their ends
  const twigTips = []
  const twigMat = new THREE.MeshStandardMaterial({ color: '#6d5a3c', roughness: .85 })
  for (let i = 0; i < 18; i++) {
    const h = .62 + rand() * .72, a = i * 2.39 + rand() * .5, reach = .16 + rand() * .2 * (1 - Math.abs(h - 1.05) * .9)
    const start = new THREE.Vector3(.01, h, 0), end = new THREE.Vector3(Math.cos(a) * reach, h + .06 + rand() * .12, Math.sin(a) * reach)
    const mid = start.clone().lerp(end, .5).add(new THREE.Vector3(0, .03, 0))
    plant.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, mid, end]), 8, .004, 5), twigMat))
    twigTips.push({ start, end })
  }
  // leaves: small glossy ovals, two greens, drooping slightly
  const s = new THREE.Shape(); s.moveTo(0, 0)
  s.bezierCurveTo(.022, .01, .024, .045, 0, .075); s.bezierCurveTo(-.024, .045, -.022, .01, 0, 0)
  const leafGeo = new THREE.ShapeGeometry(s, 6)
  const pos = leafGeo.attributes.position
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, x * x * 5 - y * y * .9) }
  leafGeo.computeVertexNormals()
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .42, side: THREE.DoubleSide, emissive: '#16300f', emissiveIntensity: .3 })
  const COUNT = 760, leaves = new THREE.InstancedMesh(leafGeo, leafMat, COUNT)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color()
  const greens = ['#2f6b2a', '#3d7f31', '#4f9a3a', '#285e25', '#5aa645']
  for (let i = 0; i < COUNT; i++) {
    const tw = twigTips[i % twigTips.length], t = .35 + rand() * .75
    p.copy(tw.start).lerp(tw.end, Math.min(1, t))
    p.x += (rand() - .5) * .2; p.y += (rand() - .5) * .16; p.z += (rand() - .5) * .2
    const out = Math.atan2(p.z, p.x)
    e.set(-.5 - rand() * .9, -out + Math.PI / 2 + (rand() - .5) * 1.4, (rand() - .5) * .8, 'YXZ'); q.setFromEuler(e)
    const k = .8 + rand() * .45; sc.set(k, k, k)
    m.compose(p, q, sc); leaves.setMatrixAt(i, m)
    leaves.setColorAt(i, col.set(greens[(rand() * greens.length) | 0]))
  }
  leaves.instanceMatrix.needsUpdate = true; leaves.instanceColor.needsUpdate = true
  plant.add(leaves)
  plant.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return plant
}

// An open hardcover book lying flat, ≈ 34 × 24 cm open. Origin at the bottom centre; the top
// edge of the pages is local −Z. BOOK describes the two-page spread so pages can be laid over it.
export const BOOK = { W: .34, L: .236, pageY: .0165, pagesW: .328, pagesL: .226 }
export function createOpenBook() {
  const book = new THREE.Group(); book.name = 'open-book'
  const cover = new THREE.Mesh(new THREE.BoxGeometry(BOOK.W + .008, .005, BOOK.L + .01), new THREE.MeshStandardMaterial({ color: '#7d1d22', roughness: .6 }))
  cover.position.y = .0025; book.add(cover)
  // two page blocks: thick near the spine, thinning toward the outer edges, with a soft gutter
  const paper = new THREE.MeshStandardMaterial({ color: '#f7f4ec', roughness: .9 })
  const edge = new THREE.MeshStandardMaterial({ color: '#e9e3d4', roughness: .95 })
  for (const side of [-1, 1]) {
    const seg = 24, w = BOOK.pagesW / 2, l = BOOK.pagesL
    const geo = new THREE.PlaneGeometry(w, l, seg, 1); geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + w / 2 // 0 at the spine side … w at the outer edge (before mirroring)
      const u = x / w
      pos.setY(i, BOOK.pageY - .004 * u + (u < .12 ? -.006 * (1 - u / .12) ** 2 : 0))
      pos.setX(i, side * (x + .001))
    }
    geo.computeVertexNormals()
    const page = new THREE.Mesh(geo, paper); page.name = 'book-page'; if (side < 0) page.scale.x = 1; book.add(page)
    // page edges (the paper block seen from the side)
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, .009, l), edge)
    block.position.set(side * (w / 2 + .001), .0095, 0); book.add(block)
  }
  // ribbon bookmark down the gutter
  const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(.006, BOOK.L + .03), new THREE.MeshStandardMaterial({ color: '#b3202a', roughness: .6, side: THREE.DoubleSide }))
  ribbon.rotation.x = -Math.PI / 2; ribbon.position.set(.004, BOOK.pageY - .005, .012); book.add(ribbon)
  book.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return book
}

// A desk model of a twin-engine airliner on a chrome stand with a dark wooden base (plain livery).
// Nose points along local +Z. About 30 cm long.
export function createModelAirplane() {
  const plane = new THREE.Group(); plane.name = 'model-airplane'
  const white = new THREE.MeshPhysicalMaterial({ color: '#f4f5f7', roughness: .32, clearcoat: .6, clearcoatRoughness: .2 })
  const navy = new THREE.MeshStandardMaterial({ color: '#0f1f3d', roughness: .4 })
  const grey = new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: .6, roughness: .3 })
  const dark = new THREE.MeshStandardMaterial({ color: '#1a1c20', roughness: .5 })
  const craft = new THREE.Group()
  // fuselage: lathe profile along Y, then laid along Z
  const prof = [[0, -.15], [.008, -.145], [.014, -.13], [.017, -.1], [.017, .09], [.0165, .11], [.014, .127], [.009, .14], [.003, .148], [0, .15]].map(([r, y]) => new THREE.Vector2(r, y))
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), white); body.rotation.x = Math.PI / 2; body.scale.set(1, 1, 1); craft.add(body)
  // tail sweeps upward: shift the rear section by squashing
  // cockpit windows and the line of cabin windows
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(.016, .004, .008), dark); cockpit.position.set(0, .011, .133); cockpit.rotation.x = -.5; craft.add(cockpit)
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(.0004, .0022, .17), dark); strip.position.set(s * .0168, .006, .005); craft.add(strip)
  }
  // swept main wings
  const wingShape = new THREE.Shape([new THREE.Vector2(0, .03), new THREE.Vector2(.135, -.03), new THREE.Vector2(.135, -.045), new THREE.Vector2(0, -.015)])
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: .0025, bevelEnabled: false }); wingGeo.rotateX(Math.PI / 2)
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, white); wing.scale.x = s; wing.position.set(0, -.006, .01); wing.rotation.z = s * .07; craft.add(wing)
    // engine under each wing
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(.0105, .009, .045, 24, 1, true), white); eng.rotation.x = Math.PI / 2; eng.position.set(s * .05, -.018, .03); craft.add(eng)
    const lip = new THREE.Mesh(new THREE.TorusGeometry(.0102, .0016, 8, 24), grey); lip.position.set(s * .05, -.018, .0525); craft.add(lip)
    const fan = new THREE.Mesh(new THREE.CircleGeometry(.0098, 24), dark); fan.position.set(s * .05, -.018, .051); craft.add(fan)
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(.003, .01, .03), white); pylon.position.set(s * .05, -.01, .022); craft.add(pylon)
    // horizontal stabiliser
    const stab = new THREE.Mesh(wingGeo, white); stab.scale.set(s * .42, 1, .5); stab.position.set(0, .004, -.128); craft.add(stab)
  }
  // vertical fin in navy
  const finShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(.05, 0), new THREE.Vector2(.075, .058), new THREE.Vector2(.058, .058)])
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: .002, bevelEnabled: false }); finGeo.rotateY(Math.PI / 2)
  const fin = new THREE.Mesh(finGeo, navy); fin.position.set(-.001, .01, -.095); craft.add(fin)
  // tail cone in navy
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(.012, .004, .03, 24), navy); cone.rotation.x = -Math.PI / 2; cone.position.set(0, .002, -.135); craft.add(cone)
  // landing gear
  for (const [x, z] of [[0, .11], [-.02, 0], [.02, 0]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.0012, .0012, .018, 6), grey); leg.position.set(x, -.024, z); craft.add(leg)
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0045, .004, 12), dark); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, -.034, z); craft.add(wheel)
  }
  craft.rotation.x = -.16 // nose-up, climbing
  craft.position.y = .17
  plane.add(craft)
  // stand: angled chrome rod on a wooden base
  const base = new THREE.Mesh(new THREE.BoxGeometry(.075, .018, .11), new THREE.MeshStandardMaterial({ color: '#4a1f1b', roughness: .45 }))
  base.position.set(0, .009, -.02); plane.add(base)
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .165, 10), new THREE.MeshStandardMaterial({ color: '#d8dade', metalness: .9, roughness: .2 }))
  rod.position.set(0, .095, -.005); rod.rotation.x = .28; plane.add(rod)
  plane.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return plane
}

// A compact digital camera (point-and-shoot) in black, ≈ 10.5 × 6 × 3 cm. Origin at the bottom
// centre; the lens points along local +Z.
// Where the camera's rear screen sits (local coords, facing −Z), so photos can be laid over it.
export const CAMERA_SCREEN = { w: .062, h: .042, x: .01, y: .031, z: -.0146 }
export function createDigitalCamera() {
  const cam = new THREE.Group(); cam.name = 'desk-camera'
  const W = .105, H = .06, D = .028, bevel = .004
  const black = new THREE.MeshStandardMaterial({ color: '#141416', roughness: .5, metalness: .15 })
  const satin = new THREE.MeshStandardMaterial({ color: '#2a2b2f', roughness: .35, metalness: .6 })
  const glass = new THREE.MeshPhysicalMaterial({ color: '#07090d', roughness: .05, clearcoat: 1, clearcoatRoughness: .02 })
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRect(W - bevel * 2, H - bevel * 2, .008), { depth: D - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 })
  bodyGeo.translate(0, H / 2, -D / 2 + bevel)
  const body = new THREE.Mesh(bodyGeo, black); cam.add(body)
  // lens: stepped barrel with a glass element, slightly right of centre
  const lx = .016, ly = H / 2 - .002, front = D / 2
  const barrel1 = new THREE.Mesh(new THREE.CylinderGeometry(.021, .022, .008, 40), satin); barrel1.rotation.x = Math.PI / 2; barrel1.position.set(lx, ly, front + .004); cam.add(barrel1)
  const barrel2 = new THREE.Mesh(new THREE.CylinderGeometry(.016, .017, .01, 40), black); barrel2.rotation.x = Math.PI / 2; barrel2.position.set(lx, ly, front + .012); cam.add(barrel2)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.0135, .0018, 8, 40), satin); ring.position.set(lx, ly, front + .0172); cam.add(ring)
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.0125, 40), glass); lens.position.set(lx, ly, front + .0171); cam.add(lens)
  const glint = new THREE.Mesh(new THREE.CircleGeometry(.0035, 20), new THREE.MeshBasicMaterial({ color: '#3a4a66', transparent: true, opacity: .55 })); glint.position.set(lx - .004, ly + .004, front + .0173); cam.add(glint)
  // flash window and a small sensor dot on the front
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(.014, .007), new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: .2, emissive: '#2a2a28' })); flash.position.set(-.03, H - .013, front + .0005); cam.add(flash)
  const dot = new THREE.Mesh(new THREE.CircleGeometry(.0018, 12), new THREE.MeshStandardMaterial({ color: '#6b4a1a', roughness: .3 })); dot.position.set(-.012, H - .013, front + .0005); cam.add(dot)
  // grip strip on the left of the front
  const grip = new THREE.Mesh(new THREE.BoxGeometry(.012, H * .62, .003), satin); grip.position.set(-.04, H * .45, front + .0012); cam.add(grip)
  // top: shutter button with a zoom ring, power button and mode dial
  const top = H
  const zoomRing = new THREE.Mesh(new THREE.CylinderGeometry(.0065, .0065, .002, 24), satin); zoomRing.position.set(.03, top + .001, 0); cam.add(zoomRing)
  const shutter = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0048, .004, 24), satin); shutter.position.set(.03, top + .003, 0); cam.add(shutter)
  const power = new THREE.Mesh(new THREE.CylinderGeometry(.0028, .0028, .0015, 16), black); power.position.set(.012, top + .0008, 0); cam.add(power)
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(.0075, .0075, .004, 24), black); dial.position.set(-.028, top + .002, 0); cam.add(dial)
  // back: LCD screen (photos are shown over it) and a few buttons beside it
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(CAMERA_SCREEN.w + .004, CAMERA_SCREEN.h + .004), new THREE.MeshPhysicalMaterial({ color: '#050608', roughness: .08, clearcoat: 1 }))
  lcd.rotation.y = Math.PI; lcd.position.set(CAMERA_SCREEN.x, CAMERA_SCREEN.y, CAMERA_SCREEN.z + .0002); cam.add(lcd)
  // the controls beside the screen: MENU and playback, a four-way wheel with OK in the middle, DISP and
  // delete, plus a little status light. Lighter metal than the body so they catch the light, with printed
  // white symbols on a decal just in front.
  // matte dark-grey rubber keys, no shine
  const key = new THREE.MeshStandardMaterial({ color: '#4a4b50', roughness: .92, metalness: 0 })
  const keyLight = new THREE.MeshStandardMaterial({ color: '#55565b', roughness: .92, metalness: 0 })
  const back = -D / 2
  // the control column, lined up with the screen: its middle (the wheel) level with the screen's middle, the top
  // and bottom pairs level with the screen's top and bottom edges, and centred in the flat space beside the screen
  const scrEdge = CAMERA_SCREEN.x - CAMERA_SCREEN.w / 2 - .002, flatEdge = -W / 2 + .004
  const COL = (scrEdge + flatEdge) / 2
  const wheelY = CAMERA_SCREEN.y, rowTop = wheelY + CAMERA_SCREEN.h / 2 - .0034, rowLow = wheelY - CAMERA_SCREEN.h / 2 + .0034, bxL = COL + .0068, bxR = COL - .0068
  const button = (x, y, r, depth, mat) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, depth, 28), mat); b.rotation.x = Math.PI / 2; b.position.set(x, y, back - depth / 2); cam.add(b); return b }
  // wheel: a raised ring, a recessed well and the OK button
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(.0083, .0017, 12, 40), key); wheel.position.set(COL, wheelY, back - .0012); wheel.rotation.y = Math.PI; cam.add(wheel)
  const well = new THREE.Mesh(new THREE.CircleGeometry(.0072, 36), new THREE.MeshStandardMaterial({ color: '#202126', roughness: .6 })); well.rotation.y = Math.PI; well.position.set(COL, wheelY, back - .0004); cam.add(well)
  button(COL, wheelY, .0039, .0022, keyLight)
  for (const [x, y] of [[bxL, rowTop], [bxR, rowTop], [bxL, rowLow], [bxR, rowLow]]) button(x, y, .0034, .0018, key)
  // status light (green)
  const led = new THREE.Mesh(new THREE.CircleGeometry(.0012, 12), new THREE.MeshStandardMaterial({ color: '#2fd36b', emissive: '#2fd36b', emissiveIntensity: 1.4 })); led.rotation.y = Math.PI; led.position.set(COL, rowTop, back - .0003); cam.add(led)
  // printed symbols: canvas decal over the column (canvas left = the screen side)
  const DW = .031, DH = H, PX = 12000, SHARP = 3, c = document.createElement('canvas'); c.width = Math.round(DW * PX * SHARP); c.height = Math.round(DH * PX * SHARP)
  const g = c.getContext('2d'); g.scale(SHARP, SHARP); const P = (x, y) => [(COL + DW / 2 - x) * PX, (H - y) * PX]
  g.fillStyle = g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const label = (t, x, y, size = 20) => { const [px, py] = P(x, y); g.font = `600 ${size}px Helvetica, Arial, sans-serif`; g.fillText(t, px, py) }
  // wheel arrows (up / right / down / left) and small icons on the ring
  const [wx, wy] = P(COL, wheelY), rr = .0055 * PX // between OK and the raised ring
  const tri = (ang) => { g.save(); g.translate(wx, wy); g.rotate(ang); g.beginPath(); g.moveTo(0, -rr - 6); g.lineTo(-7, -rr + 5); g.lineTo(7, -rr + 5); g.closePath(); g.fill(); g.restore() }
  ;[0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(tri)
  label('OK', COL, wheelY, 22)
  // playback ▶ and MENU, DISP and delete
  { const [px, py] = P(bxL, rowTop); g.beginPath(); g.moveTo(px - 8, py - 11); g.lineTo(px + 11, py); g.lineTo(px - 8, py + 11); g.closePath(); g.fill() }
  label('MENU', bxR, rowTop, 16)
  label('DISP', bxL, rowLow, 16)
  { const [px, py] = P(bxR, rowLow); g.beginPath(); g.moveTo(px - 11, py - 8); g.lineTo(px + 11, py - 8); g.moveTo(px - 4, py - 8); g.lineTo(px - 3, py - 12); g.lineTo(px + 3, py - 12); g.lineTo(px + 4, py - 8); g.moveTo(px - 8, py - 4); g.lineTo(px - 6, py + 12); g.lineTo(px + 6, py + 12); g.lineTo(px + 8, py - 4); g.moveTo(px - 2.5, py - 1); g.lineTo(px - 2, py + 8); g.moveTo(px + 2.5, py - 1); g.lineTo(px + 2, py + 8); g.stroke() }
  const decalTex = new THREE.CanvasTexture(c); decalTex.colorSpace = THREE.SRGBColorSpace; decalTex.anisotropy = 8
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
  decal.rotation.y = Math.PI; decal.position.set(COL, H / 2, back - .0026); decal.renderOrder = 2; cam.add(decal)
  cam.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return cam
}


// A modern square table lamp: low wooden plinth, slim brass post and a tall square linen shade
// that glows warm at night.
export function createTableLamp() {
  const group = new THREE.Group(); group.name = 'table-lamp'
  const wood = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: .55 })
  const brass = new THREE.MeshStandardMaterial({ color: '#c9a35a', roughness: .3, metalness: .85 })
  const base = new THREE.Mesh(new RoundedBoxGeometry(.11, .028, .11, 3, .004), wood); base.position.y = .014; group.add(base)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .05, 12), brass); post.position.y = .05; group.add(post)
  const c = document.createElement('canvas'); c.width = c.height = 128; const ctx = c.getContext('2d')
  ctx.fillStyle = '#eee4cf'; ctx.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 1600; i++) { ctx.fillStyle = `rgba(${150 + Math.random() * 60},${130 + Math.random() * 50},${100 + Math.random() * 40},.12)`; ctx.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1) }
  const linen = new THREE.CanvasTexture(c); linen.colorSpace = THREE.SRGBColorSpace; linen.wrapS = linen.wrapT = THREE.RepeatWrapping; linen.repeat.set(2, 3)
  const glow = new THREE.MeshStandardMaterial({ map: linen, color: '#f3ead6', emissive: '#ffc777', emissiveMap: linen, emissiveIntensity: 0, roughness: .95, side: THREE.DoubleSide })
  const H = .25, S = .1
  const shadeGeo = new THREE.CylinderGeometry(S / Math.SQRT2, S / Math.SQRT2, H, 4, 1, true); shadeGeo.rotateY(Math.PI / 4)
  const shade = new THREE.Mesh(shadeGeo, glow); shade.position.y = .07 + H / 2; group.add(shade)
  group.traverse((o) => { if (o.isMesh) { o.castShadow = o !== shade; o.receiveShadow = true } })
  return { group, glow, lightPoint: new THREE.Vector3(0, .07 + H * .45, 0) }
}

// An instant (Polaroid-style) print lying flat, ≈ 8.8 × 10.7 cm, with a painted snapshot.
// Origin at the bottom centre; the thick bottom margin of the frame is toward local +Z.
const POLAROID_SCENES = [
  // sunset over the sea
  (ctx, w, h) => {
    let g = ctx.createLinearGradient(0, 0, 0, h * .62); g.addColorStop(0, '#3d4f8a'); g.addColorStop(.55, '#e98a5c'); g.addColorStop(1, '#ffd58a')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h * .62)
    ctx.fillStyle = '#fff1c4'; ctx.beginPath(); ctx.arc(w * .58, h * .6, w * .11, Math.PI, 0); ctx.fill()
    g = ctx.createLinearGradient(0, h * .62, 0, h); g.addColorStop(0, '#d9835f'); g.addColorStop(1, '#2c3b62')
    ctx.fillStyle = g; ctx.fillRect(0, h * .62, w, h * .38)
    ctx.fillStyle = 'rgba(255,230,170,.55)'; for (let i = 0; i < 14; i++) ctx.fillRect(w * .58 - w * (.12 - i * .006), h * (.64 + i * .024), w * (.24 - i * .012), 2)
  },
  // mountains over a lake
  (ctx, w, h) => {
    let g = ctx.createLinearGradient(0, 0, 0, h * .55); g.addColorStop(0, '#7fb2d8'); g.addColorStop(1, '#dbe9ef')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    const ridge = (col, base, amp, seed) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h * .6); for (let x = 0; x <= w; x += w / 12) ctx.lineTo(x, h * (base - amp * Math.abs(Math.sin(x / w * 5.3 + seed)))); ctx.lineTo(w, h * .6); ctx.fill() }
    ridge('#8a9bb0', .42, .2, 1); ridge('#4f6a6a', .52, .12, 2.4); ridge('#2f4a3c', .58, .06, 4)
    g = ctx.createLinearGradient(0, h * .6, 0, h); g.addColorStop(0, '#5d8193'); g.addColorStop(1, '#2a4552')
    ctx.fillStyle = g; ctx.fillRect(0, h * .6, w, h * .4)
    ctx.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 9; i++) ctx.fillRect(w * Math.random(), h * (.66 + Math.random() * .3), w * .2, 1.5)
  },
  // a city skyline at dusk
  (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1d2347'); g.addColorStop(.6, '#7b4f7a'); g.addColorStop(1, '#f0a36b')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    let x = 0, k = 7
    while (x < w) {
      const bw = w * (.07 + ((k * 37) % 9) / 90), bh = h * (.25 + ((k * 53) % 11) / 22)
      ctx.fillStyle = '#16182a'; ctx.fillRect(x, h - bh, bw - 2, bh)
      ctx.fillStyle = 'rgba(255,214,140,.85)'
      for (let wy = h - bh + 6; wy < h - 6; wy += 9) for (let wx = x + 4; wx < x + bw - 6; wx += 7) if (((wx * 13 + wy * 7 + k) % 5) < 2) ctx.fillRect(wx, wy, 3, 4)
      x += bw; k++
    }
  },
]
export function createPolaroid(scene = 0) {
  const W = .088, L = .107, T = .0009
  const c = document.createElement('canvas'); c.width = 352; c.height = 428; const ctx = c.getContext('2d')
  ctx.fillStyle = '#f6f4ee'; ctx.fillRect(0, 0, c.width, c.height)
  const m = 22, pw = c.width - m * 2, ph = pw // square photo, thick margin below
  ctx.save(); ctx.translate(m, m); ctx.beginPath(); ctx.rect(0, 0, pw, ph); ctx.clip()
  POLAROID_SCENES[scene % POLAROID_SCENES.length](ctx, pw, ph)
  const v = ctx.createRadialGradient(pw / 2, ph / 2, pw * .3, pw / 2, ph / 2, pw * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,10,0,.35)')
  ctx.fillStyle = v; ctx.fillRect(0, 0, pw, ph)
  for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '0,0,0'},.06)`; ctx.fillRect(Math.random() * pw, Math.random() * ph, 1, 1) }
  ctx.restore()
  ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.strokeRect(m, m, pw, ph)
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const paper = new THREE.MeshStandardMaterial({ color: '#f1efe8', roughness: .85 })
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: .45 })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(W, T, L), [paper, paper, face, paper, paper, paper])
  mesh.position.y = T / 2; mesh.castShadow = true; mesh.receiveShadow = true
  const g = new THREE.Group(); g.name = 'polaroid'; g.add(mesh)
  return g
}

// A desk globe: domed brushed-steel foot, slim stem, a dark graduated meridian half-ring and an earth
// ball tilted 23.5°. About 29 cm tall. Origin at the bottom centre. The map is /globe-map.jpg.
export function createGlobe() {
  const group = new THREE.Group(); group.name = 'desk-globe'
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: .28, metalness: .92 })
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: .45, metalness: .6 })
  // foot: a low dome flaring to a lip
  const prof = [[0, 0], [.074, 0], [.076, .004], [.074, .009], [.06, .014], [.04, .022], [.022, .032], [.012, .044], [.009, .056], [0, .056]].map(([x, y]) => new THREE.Vector2(x, y))
  const foot = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), steel); group.add(foot)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.0065, .008, .03, 20), steel); stem.position.y = .07; group.add(stem)
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .006, 20), steel); collar.position.y = .086; group.add(collar)
  const R = .1, cy = .086 + .003 + R + .012
  const tilt = new THREE.Group(); tilt.position.y = cy; tilt.rotation.z = THREE.MathUtils.degToRad(23.5); group.add(tilt)
  const map = new THREE.TextureLoader().load('/globe-map.jpg'); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48), new THREE.MeshPhysicalMaterial({ map, roughness: .35, clearcoat: .6, clearcoatRoughness: .25 }))
  ball.name = 'globe-ball'; tilt.add(ball)
  // meridian half-ring on one side, pole to pole, with pins at the poles
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + .009, .0035, 10, 72, Math.PI), dark); ring.rotation.z = -Math.PI / 2; ring.scale.z = 1.8; tilt.add(ring)
  for (const s of [1, -1]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.0022, .0022, .016, 10), steel); pin.position.y = s * (R + .004); tilt.add(pin)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.0045, 14, 10), steel); knob.position.y = s * (R + .013); tilt.add(knob)
  }
  // short arm from the collar up to the bottom of the ring
  const bottom = new THREE.Vector3(0, -(R + .009), 0).applyEuler(tilt.rotation).add(tilt.position)
  const from = new THREE.Vector3(0, .089, 0), len = from.distanceTo(bottom)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.004, .005, len, 12), steel)
  arm.position.copy(from).add(bottom).multiplyScalar(.5); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bottom.clone().sub(from).normalize()); group.add(arm)
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return group
}

// An achievements wall: a salon-style cluster of thin black frames holding certificates, a plaque and a
// badge. Built in the XY plane facing +Z, centred on the origin, ≈ 1.1 × .66 m.
function certificateArt(kind, accent) {
  const c = document.createElement('canvas'); const ctx = c.getContext('2d')
  const W = c.width = kind === 'portrait' ? 400 : kind === 'square' ? 400 : 560, H = c.height = kind === 'portrait' ? 520 : kind === 'square' ? 400 : 400
  if (kind === 'plaque') {
    ctx.fillStyle = '#121214'; ctx.fillRect(0, 0, W, H)
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#f1d58a'); g.addColorStop(.5, '#b8862f'); g.addColorStop(1, '#f6e2a6')
    ctx.fillStyle = g
    ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 34 : 80; ctx.lineTo(W / 2 + Math.cos(a) * r, 150 + Math.sin(a) * r) } ctx.fill()
    ctx.fillRect(W * .18, 270, W * .64, 70); ctx.fillStyle = '#3a2a0c'; for (let i = 0; i < 3; i++) ctx.fillRect(W * .26, 286 + i * 16, W * (.48 - i * .1), 5)
  } else if (kind === 'square') {
    ctx.fillStyle = accent; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 10; ctx.lineJoin = 'round'
    // a trophy outline
    ctx.beginPath(); ctx.moveTo(140, 110); ctx.lineTo(260, 110); ctx.quadraticCurveTo(262, 220, 200, 236); ctx.quadraticCurveTo(138, 220, 140, 110); ctx.stroke()
    ctx.beginPath(); ctx.arc(140, 150, 30, Math.PI / 2, Math.PI * 1.5); ctx.stroke(); ctx.beginPath(); ctx.arc(260, 150, 30, -Math.PI / 2, Math.PI / 2); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(200, 236); ctx.lineTo(200, 270); ctx.moveTo(160, 290); ctx.lineTo(240, 290); ctx.stroke()
  } else {
    ctx.fillStyle = '#fbf8f1'; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = accent; ctx.lineWidth = 8; ctx.strokeRect(18, 18, W - 36, H - 36); ctx.lineWidth = 2; ctx.strokeRect(32, 32, W - 64, H - 64)
    ctx.fillStyle = '#2a2a2e'; ctx.textAlign = 'center'
    ctx.font = `600 ${kind === 'portrait' ? 34 : 38}px Georgia, serif`; ctx.fillText('CERTIFICATE', W / 2, kind === 'portrait' ? 110 : 96)
    ctx.font = '500 15px Georgia, serif'; ctx.fillStyle = accent; ctx.fillText('OF ACHIEVEMENT', W / 2, kind === 'portrait' ? 138 : 122)
    ctx.fillStyle = '#c9c4b8'; const y0 = kind === 'portrait' ? 200 : 170
    ctx.fillRect(W * .2, y0, W * .6, 3); for (let i = 0; i < 3; i++) ctx.fillRect(W * (.25 + i * .02), y0 + 40 + i * 22, W * (.5 - i * .04), 3)
    // gold seal with ribbons, bottom right; signature line bottom left
    const sx = W - 110, sy = H - (kind === 'portrait' ? 110 : 90)
    ctx.fillStyle = '#9c1c24'; ctx.beginPath(); ctx.moveTo(sx - 22, sy); ctx.lineTo(sx - 34, sy + 62); ctx.lineTo(sx - 16, sy + 50); ctx.lineTo(sx - 4, sy + 66); ctx.lineTo(sx, sy); ctx.fill()
    ctx.beginPath(); ctx.moveTo(sx + 22, sy); ctx.lineTo(sx + 34, sy + 62); ctx.lineTo(sx + 16, sy + 50); ctx.lineTo(sx + 4, sy + 66); ctx.lineTo(sx, sy); ctx.fill()
    const sg = ctx.createRadialGradient(sx - 8, sy - 8, 4, sx, sy, 36); sg.addColorStop(0, '#f6dd92'); sg.addColorStop(1, '#b07d26')
    ctx.fillStyle = sg; ctx.beginPath(); for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16, r = i % 2 ? 32 : 36; ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r) } ctx.fill()
    ctx.fillStyle = '#c9c4b8'; ctx.fillRect(70, sy + 20, 130, 2)
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
export function createCertificateWall({ certs = [] } = {}) {
  const wall = new THREE.Group(); wall.name = 'achievements-wall'
  const frameMat = new THREE.MeshStandardMaterial({ color: '#121214', roughness: .45, metalness: .2 })
  const matMat = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: .9 })
  // [x, y, art width, art height, kind, accent]
  const layout = [
    // ≈ 5 cm between frames, 6 cm between the rows
    [-.376, .2, .34, .243, 'landscape', '#1f3c6e'],
    [0, .2, .16, .215, 'plaque', ''],
    [.376, .2, .34, .243, 'landscape', '#7a5a1c'],
    // below them, a zig-zag: trophy · Riviera 2025 · trophy along the top, Riviera 2026 and graVITas'24 tucked
    // in between, lower down (slots 3–5 the recognitions, 6–7 the trophy prints)
    [-.15, -.355, .19, .134, 'landscape', '#2f6f5e'],
    [0, -.122, .19, .134, 'landscape', '#8a1c2b'],
    [.15, -.355, .19, .134, 'landscape', '#1f3c6e'],
    [-.261, -.122, .12, .12, 'square', '#2f6f5e'],
    [.261, -.122, .12, .12, 'square', '#1f3c6e'],
  ]
  const F = .016, M = .022, D = .018
  const loader = new THREE.TextureLoader(), frames = []
  // the two hackathon wins hang in gold frames; everything else in black
  const goldMat = new THREE.MeshStandardMaterial({ color: '#c9a24e', roughness: .32, metalness: .85, emissive: '#3a2a08', emissiveIntensity: .25 })
  layout.forEach(([x, y, w, h, kind, accent], slot) => {
    // a real certificate in this slot: its scan, sized to its own proportions
    const cert = certs.find((c) => c.frame === slot)
    if (cert) h = Math.min(h, w / cert.aspect)
    const g = new THREE.Group(); g.position.set(x, y, 0); g.name = 'cert-frame'
    const ow = w + 2 * (M + F), oh = h + 2 * (M + F)
    for (const [bw, bh, bx, by] of [[ow, F, 0, (oh - F) / 2], [ow, F, 0, -(oh - F) / 2], [F, oh - 2 * F, -(ow - F) / 2, 0], [F, oh - 2 * F, (ow - F) / 2, 0]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, D), cert?.kind === 'win' ? goldMat : frameMat); bar.position.set(bx, by, D / 2); g.add(bar)
    }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(ow - 2 * F, oh - 2 * F), kind === 'plaque' || kind === 'square' ? frameMat : matMat); back.position.z = .004; g.add(back)
    let map
    if (cert) { map = loader.load(cert.image); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true } else map = certificateArt(kind, accent)
    // real certificates: lit a little from within too, so the print reads clean and true to colour under the warm room light
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial(cert ? { map, roughness: .75, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .32 } : { map, roughness: .7 })); art.position.z = .005; g.add(art)
    g.userData = { slot, cert: cert?.id || null, art, outer: { w: ow, h: oh } }
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ow - 2 * F, oh - 2 * F), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .06, roughness: .05, clearcoat: 1 })); glass.position.z = D - .002; g.add(glass)
    g.traverse((o) => { if (o.isMesh) { o.castShadow = o !== glass; o.receiveShadow = true } })
    // the hackathon wins get a small engraved brass plate underneath ("1st place · Yantra 2024")
    if (cert?.kind === 'win' && cert.plate) {
      const pw = .15, ph = .022, cv = document.createElement('canvas'); cv.width = 768; cv.height = 112
      const c = cv.getContext('2d'), gr = c.createLinearGradient(0, 0, 0, 112)
      gr.addColorStop(0, '#e8cf8a'); gr.addColorStop(.5, '#c9a253'); gr.addColorStop(1, '#a8823c'); c.fillStyle = gr; c.fillRect(0, 0, 768, 112)
      c.strokeStyle = 'rgba(90,62,20,.55)'; c.lineWidth = 6; c.strokeRect(10, 10, 748, 92)
      c.fillStyle = '#3d2a0c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = "600 50px 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
      c.fillText(cert.plate, 384, 58)
      const pt = new THREE.CanvasTexture(cv); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8
      const plate = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, .003), [frameMat, frameMat, frameMat, frameMat, new THREE.MeshStandardMaterial({ map: pt, metalness: .55, roughness: .38, emissive: '#ffffff', emissiveMap: pt, emissiveIntensity: .12 }), frameMat])
      plate.position.set(0, -oh / 2 - .007 - ph / 2, .0015); plate.castShadow = true; g.add(plate)
    }
    wall.add(g); frames.push(g)
  })
  wall.userData.frames = frames
  wall.userData.size = { w: 1.2, h: .84, cy: -.05 } // cy: the frames' vertical centre, a little below the wall's origin
  return wall
}

// The résumé file pulled off the shelf: a lever-arch file that opens like a book.
// Local frame: the résumé sheet is centred at the origin on z = 0, facing +z; the spine is on -x.
export const FOLDER = { sheetW: .19, sheetX: .012 }
export function createFileFolder({ color = '#2f4a6b', thickness = .065, height = .3, width = .27 } = {}) {
  const T = thickness, H = height, D = width
  const g = new THREE.Group(); g.name = 'resume-folder'
  const shell = new THREE.MeshStandardMaterial({ color, roughness: .55 })
  const lining = new THREE.MeshStandardMaterial({ color: '#B1D3B9', emissive: '#B1D3B9', emissiveIntensity: .45, roughness: .85 }) // inside: pale pastel green (lifted so the room light doesn't dull it)
  const metal = new THREE.MeshStandardMaterial({ color: '#c3c7cd', metalness: .35, roughness: .35 })
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m }
  // Built like a book lying open-side up: the back cover is flat at the back, the résumé lies on it
  // (z = 0), and the spine and front cover fold over it. Opening lays both flat to the left,
  // in the same plane as the back cover.
  const L = T // closed thickness: back cover to front cover
  add(new THREE.BoxGeometry(D, H, .004), [shell, shell, shell, shell, lining, shell], 0, 0, -.004)
  // lever-arch mechanism beside the sheet
  add(new THREE.BoxGeometry(.026, H * .62, .003), metal, -D / 2 + .026, 0, -.0005)
  for (const y of [-H * .2, H * .2]) {
    const ring = add(new THREE.TorusGeometry(.011, .0018, 8, 20, Math.PI), metal, -D / 2 + .026, y, 0)
    ring.rotation.x = Math.PI / 2
  }
  // the résumé (unlit, so it reads like the overlay laid on it later)
  const sheetMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  const sheet = add(new THREE.PlaneGeometry(1, 1), sheetMat, FOLDER.sheetX, 0, .0004)
  sheet.castShadow = false; sheet.scale.set(FOLDER.sheetW, FOLDER.sheetW * 1.4142, 1)
  // spine, hinged at the back cover's edge, with its label and finger hole
  const spine = new THREE.Group(); spine.position.set(-D / 2, 0, -.006); g.add(spine)
  add(new THREE.BoxGeometry(.004, H, L), [shell, shell, shell, shell, shell, shell], -.002, 0, L / 2, spine)
  const label = add(new THREE.PlaneGeometry(T * .62, H * .28), new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: .8 }), -.0042, H * .16, L / 2, spine)
  const hole = add(new THREE.CircleGeometry(T * .17, 20), new THREE.MeshStandardMaterial({ color: '#111111', roughness: .6 }), -.0042, -H * .22, L / 2, spine)
  label.rotation.y = hole.rotation.y = -Math.PI / 2
  // front cover, hinged at the spine's other edge
  const cover = new THREE.Group(); cover.position.set(0, 0, L); spine.add(cover)
  add(new THREE.BoxGeometry(D, H, .004), [shell, shell, shell, shell, shell, lining], D / 2, 0, -.002, cover)
  let tex = null
  g.userData = {
    sheet,
    depth: L, width: D, height: H, // closed: from z = -.006 to L - .006
    openCenter: -(L + D) / 2, // middle of the opened file along x
    open(k) { spine.rotation.y = -Math.PI / 2 * k; cover.rotation.y = -Math.PI / 2 * k },
    setPage(canvas, aspect) {
      tex?.dispose(); tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
      sheetMat.map = tex; sheetMat.needsUpdate = true
      sheet.scale.y = FOLDER.sheetW * Math.min(aspect, (H - .03) / FOLDER.sheetW)
    },
    dispose() { tex?.dispose(); g.traverse((o) => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose()) }) },
  }
  return g
}

// ── Shih tzus ───────────────────────────────────────────────────────────────────────────────────
// The sculpted shih tzu (public/models/shih-tzu.glb: decimated from the 3D-print STL to 70k triangles,
// bows removed, meshopt-compressed). It carries no colours, only a region id per vertex in the red
// channel (×16): 0 body, 1 head, 2 muzzle, 3 ears, 4 legs, 5 tail, 6 eyes, 7 nose, 8 tongue, 9 mouth,
// 10 bandana (6 is now the rim round each eye; the eyes themselves are glossy spheres added here). Each dog paints those regions from its own palette. Model units are mm, standing, facing +Z,
// origin at the floor centre.
export const DOG_COATS = {
  // [body, head, muzzle, ears, legs, tail, eye rims, nose, tongue, lips/mouth, bandana] — from photos of Rio and Bruno
  // Rio: cream all over, with light brown ears
  white: ['#eee5d5', '#ebe1cf', '#e8dfd1', '#b48c62', '#f1eadf', '#ece2d1', '#3a2c26', '#141111', '#e8818c', '#1c1615', '#141414'],
  // Bruno: black and brown, a near-black head, face and ears, a brown body with black running through it
  bruno: ['#86593a', '#3d2d22', '#2a211b', '#4d3727', '#8a5f3f', '#6a4932', '#1c1411', '#141111', '#e8818c', '#1d1512', '#141414'],
}
const GLOSSY = new Set([6, 7, 8])
export function createShihTzu(srcMesh, { coat = DOG_COATS.white, height = .27, frost = null, sheen = coat === DOG_COATS.bruno ? '#9a7a5c' : '#fff4e2', mix = coat === DOG_COATS.bruno ? '#211814' : null } = {}) {
  // plain float geometry in model space (the file's positions/normals are quantized)
  srcMesh.updateWorldMatrix(true, false)
  const src = srcMesh.geometry, n = src.attributes.position.count, M = srcMesh.matrixWorld, NM = new THREE.Matrix3().getNormalMatrix(M)
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), region = new Uint8Array(n)
  const v = new THREE.Vector3(), c = new THREE.Color(), pal = coat.map((h) => new THREE.Color(h)), mixC = mix && new THREE.Color(mix)
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(M); pos.set([v.x, v.y, v.z], i * 3)
    v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(NM).normalize(); nor.set([v.x, v.y, v.z], i * 3)
    const r = Math.min(10, Math.round(src.attributes.color.getX(i) * 255 / 16)); region[i] = r
    // a little variation through the coat so it doesn't read as plastic
    const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2]
    // hair runs downwards, so the variation is long vertical streaks plus finer strand-to-strand noise
    const streak = Math.sin(px * 1.7 + Math.sin(py * .11) * 3) * Math.sin(pz * 1.3 + Math.cos(py * .09) * 2.4)
    const fine = Math.sin(px * 7.1 + pz * 5.3 + py * .6) * Math.sin(px * 4.3 - pz * 6.7)
    const j = GLOSSY.has(r) || r === 10 ? 1 : .94 + .04 * streak + .02 * fine
    c.copy(pal[r]).multiplyScalar(j)
    // a two-tone coat (Bruno): black running through the brown in long clumps, darker along the back
    if (mix && (r === 0 || r === 4 || r === 5)) {
      const back = THREE.MathUtils.smoothstep(py, 40, 75) * (r === 0 ? 1 : .5)
      const k = Math.min(.55, THREE.MathUtils.smoothstep(streak + fine * .5, -.1, .6) * .4 + back * .25)
      c.lerp(mixC, k)
    }
    col.set([c.r, c.g, c.b], i * 3)
  }
  // the mouth: only a thin, soft black lip line right along the edge of the (tucked-away) tongue; the
  // rest of the mouth area is muzzle fur, so the mouth reads as closed
  const tongueAt = []; for (let i = 0; i < n; i++) if (region[i] === 8) tongueAt.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
  // like the photos: the mouth sits in a shadowy grey beard; black right at the lips, greying out into the fur
  let tongueMidY = 0; for (let k = 1; k < tongueAt.length; k += 3) tongueMidY += tongueAt[k]; tongueMidY /= Math.max(1, tongueAt.length / 3)
  const lip = pal[9], muzzleC = pal[2], beard = new THREE.Color(pal[2]).lerp(pal[9], .55)
  for (let i = 0; i < n; i++) {
    if (region[i] !== 9 && region[i] !== 2) continue
    let d = Infinity; const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
    for (let k = 0; k < tongueAt.length; k += 3) { const dx = x - tongueAt[k], dy = y - tongueAt[k + 1], dz = z - tongueAt[k + 2]; const q = dx * dx + dy * dy + dz * dz; if (q < d) d = q }
    d = Math.sqrt(d)
    // the lower lip gets a wider black band than the upper one, so it reads clearly
    const lower = region[i] === 9 && y < tongueMidY
    const black = 1 - THREE.MathUtils.smoothstep(d, lower ? 1.95 : 1.1, lower ? 2.2 : 2.6), grey = 1 - THREE.MathUtils.smoothstep(d, 1.2, lower ? 2.6 : region[i] === 9 ? 5.5 : 4)
    const strand = .75 + .25 * Math.sin(x * 2.3 + Math.sin(y * .9) * 2.5) // a little streaking, like hair
    c.copy(muzzleC).lerp(beard, grey * strand).lerp(lip, black * .95); col.set([c.r, c.g, c.b], i * 3)
  }
  // grey/white strands through the top of the head (Bruno has these)
  if (frost) {
    const fc = new THREE.Color(frost)
    for (let i = 0; i < n; i++) {
      if (region[i] !== 1 && region[i] !== 3) continue
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
      const top = THREE.MathUtils.smoothstep(y, 88, 104) * (region[i] === 3 ? .5 : 1)
      const streak = THREE.MathUtils.smoothstep(Math.sin(x * 1.1 + Math.sin(z * .35) * 2.2) + Math.sin(x * 2.7 - z * .5) * .5, .35, 1.1)
      const k = top * streak * .7; if (k <= 0) continue
      c.setRGB(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]).lerp(fc, k); col.set([c.r, c.g, c.b], i * 3)
    }
  }
  // fur first, then the glossy bits (eye rims, nose), then the tongue on its own (it pokes out when petted)
  const idx = src.index.array, fur = [], gloss = [], tongue = [], scarf = []
  for (let f = 0; f < idx.length; f += 3) {
    const r0 = region[idx[f]], r1 = region[idx[f + 1]]
    ;(r0 === 8 && r1 === 8 ? tongue : r0 === 10 && r1 === 10 ? scarf : GLOSSY.has(r0) && GLOSSY.has(r1) ? gloss : fur).push(idx[f], idx[f + 1], idx[f + 2])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(new (n > 65535 ? THREE.Uint32BufferAttribute : THREE.Uint16BufferAttribute)([...fur, ...gloss, ...tongue, ...scarf], 1))
  g.addGroup(0, fur.length, 0); g.addGroup(fur.length, gloss.length, 1); g.addGroup(fur.length + gloss.length, tongue.length, 2); g.addGroup(fur.length + gloss.length + tongue.length, scarf.length, 3)
  g.computeBoundingBox()
  const mats = [
    // soft, velvety fur: a sheen lobe gives the bright rim real fur has instead of a plastic highlight
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .92, metalness: 0, side: THREE.DoubleSide, sheen: 1, sheenRoughness: .55, sheenColor: new THREE.Color(sheen) }),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .18, clearcoat: 1, clearcoatRoughness: .08 }),
    // resting: the tongue is tucked away, showing as glossy black lips; petting turns it pink as it comes out
    new THREE.MeshPhysicalMaterial({ color: coat[9], roughness: .8, clearcoat: 0, clearcoatRoughness: .25 }),
    // the bandana: plain matte black cloth, no fur sheen or colour variation
    new THREE.MeshStandardMaterial({ color: coat[10], roughness: .9, metalness: 0, side: THREE.DoubleSide }),
  ]
  // a two-bone rig so only the head turns: everything of the head (and the ears hanging off it) follows a
  // head bone pivoting at the neck, blended over the neck so nothing tears
  const PIVOT = new THREE.Vector3(0, 70, 16)
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const y = pos[i * 3 + 1], z = pos[i * 3 + 2], r = region[i]
    let w = 0
    // a long, soft blend from the chest up so lifting the head never opens a gap under the chin
    // one weight formula for every region, so the seams between regions (ears, bandana, face) never split
    w = THREE.MathUtils.smoothstep(y, 52, 88) * THREE.MathUtils.smoothstep(z, -16, 8)
    si[i * 4] = 0; si[i * 4 + 1] = 1; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w
    if (r === 8) { si[i * 4] = 2; si[i * 4 + 1] = 0; sw[i * 4] = 1; sw[i * 4 + 1] = 0 } // the tongue rides its own bone
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
  const mesh = new THREE.SkinnedMesh(g, mats); mesh.castShadow = true; mesh.receiveShadow = true
  const root = new THREE.Bone(), head = new THREE.Bone(); head.position.copy(PIVOT); head.rotation.order = 'YXZ'; root.add(head)
  // the tongue's bone sits at its root inside the mouth; scaling it tucks the tongue in or lets it out
  const tongueBone = new THREE.Bone(); tongueBone.position.set(0, 82, 58).sub(PIVOT); head.add(tongueBone)
  mesh.add(root); mesh.bind(new THREE.Skeleton([root, head, tongueBone]))
  tongueBone.scale.set(.8, .4, .2)
  // big, all-dark eyes filling the socket, each with a little catchlight (they ride on the head bone)
  const eyeGeo = new THREE.SphereGeometry(4.1, 32, 20), eyeMat = new THREE.MeshPhysicalMaterial({ color: '#070504', roughness: .06, clearcoat: 1, clearcoatRoughness: .02 })
  const glint = new THREE.Mesh(new THREE.SphereGeometry(.75, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }))
  for (const x of [-14.7, 14.3]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.set(x, 96.2, 48.8).sub(PIVOT); head.add(e)
    const gl = glint.clone(); gl.position.set(x + Math.sign(x) * 1.3, 98, 48.8 + 3.75).sub(PIVOT); head.add(gl)
  }
  const dog = new THREE.Group(); dog.name = 'shih-tzu'; dog.add(mesh)
  const b = g.boundingBox; mesh.position.y = -b.min.y
  dog.scale.setScalar(height / (b.max.y - b.min.y))
  dog.userData.head = head
  dog.userData.tongue = { bone: tongueBone, mat: mats[2], rest: new THREE.Color(coat[9]), out: new THREE.Color('#e8818c') }
  return dog
}

// ── Dog bowl ────────────────────────────────────────────────────────────────────────────────────
// A sky-blue melamine bowl (paw prints and bone outlines round the side) heaped with bone biscuits.
// Origin at the floor centre; about 19 cm across.
function bowlDecal() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128
  const x = c.getContext('2d'); x.fillStyle = '#5cc6e4'; x.fillRect(0, 0, 1024, 128)
  const paw = (cx, cy, s) => {
    x.fillStyle = '#141414'; x.beginPath(); x.ellipse(cx, cy + 8 * s, 15 * s, 12 * s, 0, 0, Math.PI * 2); x.fill()
    for (const [dx, dy, r] of [[-15, -8, 5.5], [-6, -17, 6], [6, -17, 6], [15, -8, 5.5]]) { x.beginPath(); x.ellipse(cx + dx * s, cy + dy * s, r * s, r * 1.25 * s, 0, 0, Math.PI * 2); x.fill() }
  }
  const bone = (cx, cy, s) => {
    x.save(); x.translate(cx, cy); x.rotate(-.5); x.strokeStyle = '#141414'; x.lineWidth = 3.2; x.fillStyle = '#5cc6e4'
    x.beginPath(); x.roundRect(-20 * s, -5 * s, 40 * s, 10 * s, 3); x.fill(); x.stroke()
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { x.beginPath(); x.arc(sx * 21 * s, sy * 6 * s, 7 * s, 0, Math.PI * 2); x.fill(); x.stroke() }
    x.beginPath(); x.rect(-18 * s, -3.4 * s, 36 * s, 6.8 * s); x.fill(); x.restore()
  }
  for (let i = 0; i < 8; i++) (i % 2 ? bone : paw)(64 + i * 128, 66, 1.35)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping
  return t
}
let bowlTex = null
export function createDogBowl({ seed = 1 } = {}) {
  bowlTex ||= bowlDecal()
  const g = new THREE.Group(); g.name = 'dog-bowl'
  const R = .095, r = .08, H = .062
  const blue = new THREE.MeshPhysicalMaterial({ color: '#5cc6e4', roughness: .32, clearcoat: .6, clearcoatRoughness: .25 })
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(R, r, H, 64, 1, true), new THREE.MeshPhysicalMaterial({ map: bowlTex, roughness: .32, clearcoat: .6, clearcoatRoughness: .25 }))
  outer.position.y = H / 2; g.add(outer)
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R - .008, r - .016, H - .006, 48, 1, true), new THREE.MeshPhysicalMaterial({ color: '#5cc6e4', roughness: .3, clearcoat: .6, side: THREE.BackSide }))
  inner.position.y = H / 2 + .003; g.add(inner)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R - .004, .0045, 10, 64), blue); rim.rotation.x = Math.PI / 2; rim.position.y = H; g.add(rim)
  const base = new THREE.Mesh(new THREE.CircleGeometry(r, 48), blue); base.rotation.x = Math.PI / 2; base.position.y = .001; g.add(base)
  // the biscuits: a capsule with two knobs at each end, heaped into a dome above the rim
  const biscuit = new THREE.MeshStandardMaterial({ color: '#c98b4a', roughness: .85 })
  const parts = [new THREE.CapsuleGeometry(.0058, .028, 4, 10).rotateZ(Math.PI / 2)]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(new THREE.SphereGeometry(.0072, 10, 8).translate(sx * .0175, 0, sz * .0058))
  const boneGeo = mergeGeos(parts); boneGeo.scale(1, .75, 1)
  let s = seed * 7919; const rand = () => (s = (s * 16807) % 2147483647) / 2147483647
  const N = 72, im = new THREE.InstancedMesh(boneGeo, biscuit, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color()
  for (let i = 0; i < N; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (R - .02)
    const top = H + .002 + .03 * (1 - (d / R) ** 2)
    p.set(Math.cos(a) * d, top - rand() * .03, Math.sin(a) * d)
    e.set((rand() - .5) * .9, rand() * Math.PI * 2, (rand() - .5) * .9); q.setFromEuler(e)
    const k = .9 + rand() * .25; im.setMatrixAt(i, m.compose(p, q, sc.set(k, k, k)))
    im.setColorAt(i, col.set('#ffffff').multiplyScalar(.85 + rand() * .25))
  }
  im.castShadow = true; im.receiveShadow = true; g.add(im)
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return g
}
// merge plain non-indexed copies of a few geometries (position + normal only)
function mergeGeos(list) {
  const flat = list.map((g) => g.index ? g.toNonIndexed() : g)
  const n = flat.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3)
  let o = 0; for (const g of flat) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  return out
}

// ── Plush duck ──────────────────────────────────────────────────────────────────────────────────
// A soft yellow squeaky duck: round body, round head, orange bill, little wings and tail. Origin at the
// bottom centre, facing +Z, about 13 cm tall.
export function createPlushDuck() {
  const g = new THREE.Group(); g.name = 'plush-duck'
  const plush = new THREE.MeshStandardMaterial({ color: '#f6cf2c', roughness: 1 })
  const bill = new THREE.MeshStandardMaterial({ color: '#f08a24', roughness: .95 })
  const eye = new THREE.MeshStandardMaterial({ color: '#111111', roughness: .4 })
  const add = (geo, mat, [x, y, z], [sx, sy, sz] = [1, 1, 1], rot = [0, 0, 0]) => {
    const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(...rot); o.castShadow = o.receiveShadow = true; g.add(o); return o
  }
  const ball = new THREE.SphereGeometry(1, 32, 24)
  add(ball, plush, [0, .045, -.005], [.058, .045, .066])                 // body
  add(ball, plush, [0, .1, .02], [.04, .038, .038])                       // head
  add(ball, plush, [0, .07, -.07], [.02, .022, .02], [-.7, 0, 0])         // tail tuft
  add(ball, plush, [.052, .05, -.01], [.014, .028, .042], [0, 0, -.25])   // wings
  add(ball, plush, [-.052, .05, -.01], [.014, .028, .042], [0, 0, .25])
  add(ball, bill, [0, .094, .058], [.022, .009, .02])                    // bill
  add(ball, eye, [.019, .108, .05], [.0055, .0065, .004])
  add(ball, eye, [-.019, .108, .05], [.0055, .0065, .004])
  return g
}

// ── Interlocking cube shelf with model cars ──
// Four dark-wood frames that overlap like the classic "intersecting cubes" wall shelf, each with a warm
// LED strip under its top board and die-cast cars parked inside; small potted plants sit on top.
// Local frame: x along the wall, y up, z out from the wall (back of the shelf at z = 0).
function modelCar(color, len = .085) {
  const car = new THREE.Group(), w = len * .45, h = len * .2
  const paint = new THREE.MeshStandardMaterial({ color, roughness: .28, metalness: .55 })
  const dark = new THREE.MeshStandardMaterial({ color: '#16181c', roughness: .25, metalness: .3 })
  const tyre = new THREE.MeshStandardMaterial({ color: '#111', roughness: .8 })
  const rim = new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: .3, metalness: .9 })
  const body = new THREE.Mesh(new RoundedBoxGeometry(len, h, w, 2, h * .35), paint); body.position.y = h * .5 + len * .06; car.add(body)
  // cabin: a tapered glasshouse set a little back from the middle
  const cab = new THREE.Mesh(new RoundedBoxGeometry(len * .48, h * .8, w * .86, 2, h * .3), dark); cab.position.set(-len * .05, h + len * .06 + h * .3, 0); cab.scale.set(1, 1, 1); car.add(cab)
  const roof = new THREE.Mesh(new RoundedBoxGeometry(len * .34, h * .14, w * .8, 1, h * .06), paint); roof.position.set(-len * .07, h + len * .06 + h * .72, 0); car.add(roof)
  const r = len * .1
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w * .2, 16), tyre); t.rotation.x = Math.PI / 2; t.position.set(sx * len * .32, r, sz * w * .46); car.add(t)
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * .6, r * .6, w * .21, 12), rim); m.rotation.x = Math.PI / 2; m.position.copy(t.position); car.add(m)
  }
  return car
}
function pottedPlant(kind = 'grass') {
  const g = new THREE.Group()
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.032, .026, .05, 24), new THREE.MeshStandardMaterial({ color: '#f2f0ec', roughness: .5 })); pot.position.y = .025; g.add(pot)
  const soil = new THREE.Mesh(new THREE.CircleGeometry(.029, 20), new THREE.MeshStandardMaterial({ color: '#3a2b20', roughness: 1 })); soil.rotation.x = -Math.PI / 2; soil.position.y = .047; g.add(soil)
  const leaf = new THREE.MeshStandardMaterial({ color: kind === 'grass' ? '#6f9a52' : '#7f9a5a', roughness: .7, side: THREE.DoubleSide })
  const n = kind === 'grass' ? 16 : 9
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + i * .7, tilt = kind === 'grass' ? .35 + (i % 4) * .12 : .55 + (i % 3) * .15, len = kind === 'grass' ? .09 + (i % 5) * .012 : .055 + (i % 3) * .01
    const geo = new THREE.ConeGeometry(kind === 'grass' ? .004 : .011, len, 4, 1, true); geo.translate(0, len / 2, 0)
    const b = new THREE.Mesh(geo, leaf); b.position.y = .047; b.rotation.set(Math.cos(a) * tilt, 0, Math.sin(a) * tilt); g.add(b)
  }
  return g
}
// a little gold cup on a dark plinth
function trophy(h = .15) {
  const g = new THREE.Group()
  const gold = new THREE.MeshStandardMaterial({ color: '#d6a63d', roughness: .28, metalness: 1 })
  const plinth = new THREE.MeshStandardMaterial({ color: '#1d1a18', roughness: .5 })
  const base = new THREE.Mesh(new RoundedBoxGeometry(h * .5, h * .16, h * .5, 2, h * .02), plinth); base.position.y = h * .08; g.add(base)
  const step = new THREE.Mesh(new THREE.CylinderGeometry(h * .14, h * .18, h * .06, 24), gold); step.position.y = h * .19; g.add(step)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(h * .035, h * .06, h * .22, 16), gold); stem.position.y = h * .33; g.add(stem)
  const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector2(h * (.06 + .2 * Math.sin(t * Math.PI * .5) ** .8), h * (.44 + t * .42))) }
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), gold); g.add(cup)
  for (const sx of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(h * .09, h * .018, 8, 20, Math.PI), gold); hd.rotation.z = sx * Math.PI / 2; hd.position.set(sx * h * .25, h * .7, 0); g.add(hd) }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(h * .3, h * .07, .002), gold); plate.position.set(0, h * .08, h * .251); g.add(plate)
  return g
}
// Box UVs in metres (so a wood texture keeps its grain size whatever the board's shape)
function woodUVs(geo, w, h, d, scale = .9) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k) + w / 2, y = pos.getY(k) + h / 2, z = pos.getZ(k) + d / 2, nx = Math.abs(nor.getX(k)), ny = Math.abs(nor.getY(k))
    const [u, v] = nx > .5 ? [z, y] : ny > .5 ? [x, z] : [x, y]
    // grain runs along the board's long side
    uv.setXY(k, (w >= h ? u : v) / scale, (w >= h ? v : u) / scale)
  }
  uv.needsUpdate = true; return geo
}
// opts.wood: the room's own wood material (so it matches the desk and wall shelves)
export function createCubeShelf({ wood } = {}) {
  const shelf = new THREE.Group(); shelf.name = 'car-shelf'
  wood = wood || new THREE.MeshStandardMaterial({ color: '#c9a77c', roughness: .65 })
  const glow = new THREE.MeshStandardMaterial({ color: '#fff4e0', emissive: '#ffd59c', emissiveIntensity: 0, roughness: .5 })
  const T = .02, D = .15
  // [left, bottom, width, height] of each frame, metres, in the wall plane
  const frames = [[.14, .6, .24, .24], [.3, .4, .38, .3], [0, .14, .4, .36], [.34, -.04, .3, .26]]
  const board = (x, y, w, h) => { const m = new THREE.Mesh(woodUVs(new THREE.BoxGeometry(w, h, D), w, h, D), wood); m.position.set(x, y, D / 2); shelf.add(m) }
  const lights = []
  for (const [l, b, w, h] of frames) {
    board(l + w / 2, b + T / 2, w, T); board(l + w / 2, b + h - T / 2, w, T)
    board(l + T / 2, b + h / 2, T, h - 2 * T); board(l + w - T / 2, b + h / 2, T, h - 2 * T)
    // LED strip tucked under the top board, toward the front, like the long wall shelves
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * T - .01, .005, .012), glow); strip.position.set(l + w / 2, b + h - T - .003, D - .025); shelf.add(strip)
    lights.push({ x: l + w / 2, y: b + h - T - .006, z: D / 2, w: w - 2 * T, d: D * .8 })
  }
  // contents: cars in the wide upper box and the bottom box, a trophy in the big left box, a vase up top
  const cars = [[1, .475, '#c8102e'], [1, .6, '#e8e8ea'], [3, .42, '#2357c9'], [3, .56, '#1b1d22']]
  for (const [fi, x, color] of cars) { const [, b] = frames[fi], c = modelCar(color, .108); c.position.set(x, b + T, D * .52); c.rotation.y = (fi + x * 10) % 2 < 1 ? .18 : -.18; shelf.add(c) }
  const cup = trophy(.2); cup.position.set(.2, .14 + T, D * .5); shelf.add(cup)
  const vase = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.022, .002], [.03, .03], [.026, .06], [.012, .085], [.014, .095]].map(([x, y]) => new THREE.Vector2(x, y)), 24), new THREE.MeshStandardMaterial({ color: '#f1efea', roughness: .45 }))
  vase.position.set(.26, .6 + T, D * .5); shelf.add(vase)
  // plants on top of the left and middle frames
  const p1 = pottedPlant('grass'); p1.position.set(.08, .14 + .36, D * .5); shelf.add(p1)
  const p2 = pottedPlant('succulent'); p2.position.set(.55, .4 + .3, D * .5); shelf.add(p2)
  shelf.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  shelf.userData.size = { w: .68, h: .88, minY: -.04 }
  shelf.userData.glow = glow; shelf.userData.lights = lights
  return shelf
}

// ── A minimal black backpack, standing upright (front faces local +z, bottom at y = 0) ──
export function createBackpack() {
  const bag = new THREE.Group(); bag.name = 'desk-backpack'
  const W = .29, H = .41, D = .13
  const canvas = new THREE.MeshStandardMaterial({ color: '#161617', roughness: .92 })
  const leather = new THREE.MeshStandardMaterial({ color: '#1b1b1c', roughness: .55 })
  const trim = new THREE.MeshStandardMaterial({ color: '#0e0e0f', roughness: .6 })
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 4, .045), canvas); body.position.y = H / 2; bag.add(body)
  // front panel, slightly raised, with a smooth lower pocket
  const panel = new THREE.Mesh(new RoundedBoxGeometry(W * .82, H * .8, .02, 3, .03), canvas); panel.position.set(0, H * .5, D / 2 + .004); bag.add(panel)
  const pocket = new THREE.Mesh(new RoundedBoxGeometry(W * .84, H * .36, .03, 3, .02), leather); pocket.position.set(0, H * .2, D / 2 + .01); bag.add(pocket)
  const seam = new THREE.Mesh(new THREE.BoxGeometry(W * .8, .004, .004), trim); seam.position.set(0, H * .38, D / 2 + .026); bag.add(seam)
  // zip pulls: two on the main zip (top left), one on the pocket
  const pull = (x, y, z, len = .035) => { const p = new THREE.Mesh(new RoundedBoxGeometry(.008, len, .005, 1, .002), trim); p.position.set(x, y, z); bag.add(p) }
  pull(-W / 2 + .012, H * .78, D * .2); pull(-W * .36, H * .72, D / 2 + .02); pull(-W * .34, H * .3, D / 2 + .028, .03)
  // top grab handle
  const handle = new THREE.Mesh(new THREE.TorusGeometry(.03, .006, 8, 20, Math.PI), trim); handle.position.set(0, H - .004, -D * .1); bag.add(handle)
  // side pockets
  for (const s of [-1, 1]) { const sp = new THREE.Mesh(new RoundedBoxGeometry(.018, H * .32, D * .8, 2, .008), canvas); sp.position.set(s * (W / 2 + .004), H * .2, 0); bag.add(sp) }
  // shoulder straps down the back
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new RoundedBoxGeometry(.05, H * .75, .016, 2, .007), trim); st.position.set(s * .07, H * .5, -D / 2 - .006); bag.add(st) }
  bag.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return bag
}

// ── A pen stand: a matte cup with a few pens and pencils leaning in it (bottom at y = 0) ──
export function createPenStand() {
  const g = new THREE.Group(); g.name = 'pen-stand'
  const R = .036, H = .1
  const cupMat = new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: .7, metalness: .2 })
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(R, R * .95, H, 32, 1, true), cupMat); cup.position.y = H / 2; g.add(cup)
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(R * .93, R * .88, H - .004, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: .85, side: THREE.BackSide })); inner.position.y = H / 2 + .002; g.add(inner)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R * .95, R * .95, .006, 32), cupMat); base.position.y = .003; g.add(base)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * .965, .0022, 8, 40), cupMat); lip.rotation.x = Math.PI / 2; lip.position.y = H; g.add(lip)
  // [body colour, tip colour, length, lean angle, lean direction, radius]
  const pens = [['#1f4fa8', '#d9dade', .175, .18, 0, .0045], ['#e8c547', '#f0d7a8', .2, .14, 1.9, .0042], ['#141414', '#c8c9cc', .18, .22, 3.6, .0045], ['#c8102e', '#e9e9eb', .17, .12, 5, .004], ['#f4f4f2', '#2b2b2b', .165, .2, 2.7, .005]]
  pens.forEach(([body, tip, L, lean, dir, r], k) => {
    const pen = new THREE.Group()
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, k === 1 ? 6 : 12), new THREE.MeshStandardMaterial({ color: body, roughness: k === 1 ? .6 : .35 })); shaft.position.y = L / 2; pen.add(shaft)
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r, r * 3, 12), new THREE.MeshStandardMaterial({ color: tip, roughness: .4, metalness: k === 1 ? 0 : .5 })); cap.position.y = L + r * 1.5; pen.add(cap)
    const off = R * .45
    pen.position.set(Math.cos(dir) * off * .5, .008, Math.sin(dir) * off * .5)
    pen.rotation.set(Math.sin(dir) * lean, 0, -Math.cos(dir) * lean)
    g.add(pen)
  })
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return g
}

// A pad of yellow sticky notes, "Contact Me" written on the top sheet by hand, its corner curling up.
// About 7.6 cm square and 1.2 cm thick. The handwriting is Caveat (loaded on demand; drawn again once it arrives).
export function createStickyNotes(text = 'Contact Me') {
  const g = new THREE.Group(); g.name = 'sticky-notes'
  const S = .076, H = .012
  // the stack: sheet edges as fine lines down the sides
  const side = document.createElement('canvas'); side.width = 256; side.height = 64
  const sc = side.getContext('2d'); sc.fillStyle = '#e8c53a'; sc.fillRect(0, 0, 256, 64)
  for (let y = 2; y < 64; y += 3) { sc.fillStyle = y % 2 ? 'rgba(255,240,150,.55)' : 'rgba(170,130,20,.18)'; sc.fillRect(0, y, 256, 1) }
  const sideTex = new THREE.CanvasTexture(side); sideTex.colorSpace = THREE.SRGBColorSpace
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: .9 })
  const plain = new THREE.MeshStandardMaterial({ color: '#f2d24a', roughness: .9, emissive: '#f2d24a', emissiveIntensity: .12 })
  const stack = new THREE.Mesh(new THREE.BoxGeometry(S, H - .0006, S), [sideMat, sideMat, plain, plain, sideMat, sideMat])
  stack.position.y = (H - .0006) / 2; g.add(stack)
  // the top sheet, with the writing
  const cv = document.createElement('canvas'); cv.width = cv.height = 512
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const draw = () => {
    const c = cv.getContext('2d')
    c.fillStyle = '#f7d94e'; c.fillRect(0, 0, 512, 512)
    const grad = c.createLinearGradient(0, 0, 0, 512); grad.addColorStop(0, 'rgba(255,255,255,.10)'); grad.addColorStop(1, 'rgba(0,0,0,.04)')
    c.fillStyle = grad; c.fillRect(0, 0, 512, 512)
    c.save(); c.translate(256, 250); c.rotate(-.06)
    c.fillStyle = '#1f2a44'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.font = "700 118px Caveat, 'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive"
    const [a, b] = text.split(' ')
    if (b) { c.fillText(a, -6, -58); c.fillText(b, 12, 62) } else c.fillText(a, 0, 0)
    c.restore()
    tex.needsUpdate = true
  }
  draw()
  if (typeof document !== 'undefined' && document.fonts) {
    const tryLoad = (n) => document.fonts.load("700 118px Caveat").then((f) => { if (f.length) draw(); else if (n > 0) setTimeout(() => tryLoad(n - 1), 1000) }).catch(() => {})
    let l = document.getElementById('caveat-font')
    if (!l) { l = document.createElement('link'); l.id = 'caveat-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@700&display=swap'; document.head.appendChild(l) }
    l.addEventListener('load', () => tryLoad(30)) // the stylesheet can arrive late while the room is still downloading
    tryLoad(30)
  }
  // the sheet is the square minus its lifted corner; the corner curls up as a separate flap
  const C = .022 // size of the curled corner
  const sh = new THREE.Shape(); sh.moveTo(-S / 2, -S / 2); sh.lineTo(S / 2 - C, -S / 2); sh.lineTo(S / 2, -S / 2 + C); sh.lineTo(S / 2, S / 2); sh.lineTo(-S / 2, S / 2); sh.closePath()
  const sheetGeo = new THREE.ShapeGeometry(sh)
  const uv = sheetGeo.attributes.uv, pos = sheetGeo.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / S + .5, pos.getY(i) / S + .5)
  sheetGeo.rotateX(-Math.PI / 2)
  const sheet = new THREE.Mesh(sheetGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: .85, emissive: '#ffe680', emissiveMap: tex, emissiveIntensity: .18 }))
  sheet.position.y = H; g.add(sheet)
  // the curl: a small bent flap lifting off the corner (front side yellow, its underside a shade darker)
  const flapGeo = new THREE.BufferGeometry(), seg = 10, verts = [], idx = []
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, lift = Math.sin(t * Math.PI * .5) * .009, curve = t * t * .004
    // a strip across the fold line, from the diagonal edge towards the corner
    const ax = S / 2 - C + t * C * .5 - curve, az = -S / 2 + t * C * .5 - curve
    const bx = S / 2 - t * C * .5 + curve * .2, bz = -S / 2 + C - t * C * .5 + curve * .2
    verts.push(ax, H + lift, -az, bx, H + lift, -bz)
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  }
  flapGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); flapGeo.setIndex(idx); flapGeo.computeVertexNormals()
  const flap = new THREE.Mesh(flapGeo, new THREE.MeshStandardMaterial({ color: '#efcb3e', roughness: .85, side: THREE.DoubleSide }))
  g.add(flap)
  // under the curl the next sheet shows
  const under = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(S / 2 - C, -S / 2), new THREE.Vector2(S / 2, -S / 2), new THREE.Vector2(S / 2, -S / 2 + C)])), new THREE.MeshStandardMaterial({ color: '#f0d045', roughness: .9 }))
  under.geometry.rotateX(-Math.PI / 2); under.position.y = H - .0005; g.add(under)
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return g
}

// A coir welcome mat (about 55 × 36 cm): rough fibre texture, a darker border and WELCOME across it.
export function createWelcomeMat(text = 'WELCOME') {
  const W = .55, D = .36, T = .014
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 672
  const c = cv.getContext('2d')
  c.fillStyle = '#a97a45'; c.fillRect(0, 0, cv.width, cv.height)
  // coir fibres: thousands of short strokes in browns
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * cv.width, y = rnd() * cv.height, l = 3 + rnd() * 7, a = rnd() * Math.PI
    const t = rnd(); c.strokeStyle = t < .45 ? 'rgba(120,80,40,.55)' : t < .8 ? 'rgba(196,150,95,.5)' : 'rgba(80,52,26,.45)'
    c.lineWidth = 1 + rnd() * 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke()
  }
  // border
  c.strokeStyle = 'rgba(58,36,18,.85)'; c.lineWidth = 26; c.strokeRect(34, 34, cv.width - 68, cv.height - 68)
  // lettering, pressed into the fibre (slightly rough edges)
  c.fillStyle = 'rgba(48,30,15,.92)'; c.textAlign = 'center'; c.textBaseline = 'middle'
  // sized to sit well inside the border, with room on every side
  let size = 150; const face = (px) => `800 ${px}px 'Iowan Old Style', 'Palatino Linotype', Georgia, serif`
  c.font = face(size); const maxW = cv.width - 2 * 150
  if (c.measureText(text).width > maxW) { size = Math.floor(size * maxW / c.measureText(text).width); c.font = face(size) }
  c.fillText(text, cv.width / 2, cv.height / 2 + size * .06)
  c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 2600; i++) { const x = rnd() * cv.width, y = rnd() * cv.height; c.fillStyle = `rgba(0,0,0,${.05 + rnd() * .12})`; c.fillRect(x, y, 2, 2) }
  c.globalCompositeOperation = 'source-over'
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })
  const edge = new THREE.MeshStandardMaterial({ color: '#6e4a26', roughness: 1 })
  // the long side runs along x before rotating; the canvas's top edge is the mat's far (-z) side
  const mat = new THREE.Mesh(new RoundedBoxGeometry(W, T, D, 2, .006), [edge, edge, top, edge, edge, edge])
  mat.position.y = T / 2; mat.receiveShadow = true
  const g = new THREE.Group(); g.name = 'welcome-mat'; g.add(mat)
  return g
}

// ---- Event ID cards hung on the wall (decoration only) ---------------------------------
// One card on a wall hook: a small steel hook, the lanyard looped over it and hanging down in a narrow V to a
// swivel clip, and the card below. Local axes: +z out of the wall, +y up, +x along the wall; the origin is where
// the hook meets the wall. strap: a straightened lanyard print (strapRatio = its height / width in pixels), or
// none for a plain lanyard in strapColor. tilt swings everything below the hook a little about it.
export function createIdBadge({ card, cardAspect = .67, cardH = .14, strap = null, strapRatio = 20, strapColor = '#f4f4f2', tilt = 0, drop = .2, peg = false, maxAniso = 16 }) {
  const g = new THREE.Group(); g.name = 'id-badge'
  const loader = new THREE.TextureLoader()
  const tex = (url, fn) => loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; fn(t) })
  const steel = new THREE.MeshStandardMaterial({ color: '#c6cace', metalness: .85, roughness: .3 })
  const shade = (m) => { m.castShadow = true; m.receiveShadow = true; return m }
  // the hook: a little plate screwed to the wall, an arm sticking out, and an upturned tip so nothing slides off
  // on a wall: a little plate screwed on; on a pegboard: the wire goes straight into a hole (no plate)
  if (!peg) { const plate = shade(new THREE.Mesh(new RoundedBoxGeometry(.016, .026, .003, 2, .002), steel)); plate.position.set(0, 0, .0015); g.add(plate) }
  const arm = shade(new THREE.Mesh(new THREE.CylinderGeometry(.0022, .0022, .032, 12), steel)); arm.rotation.x = Math.PI / 2; arm.position.set(0, -.004, .019); g.add(arm)
  const tipM = shade(new THREE.Mesh(new THREE.CylinderGeometry(.0022, .0022, .011, 12), steel)); tipM.position.set(0, .0005, .034); g.add(tipM)
  if (!peg) for (const y of [.008, -.008]) { const screw = new THREE.Mesh(new THREE.CylinderGeometry(.0018, .0018, .001, 10), steel); screw.rotation.x = Math.PI / 2; screw.position.set(0, y, .0032); g.add(screw) }
  // everything that hangs: pivots on top of the arm, where the lanyard rests
  const hang = new THREE.Group(); hang.position.set(0, -.0016, .026); hang.rotation.z = tilt; g.add(hang)
  const strapMat = new THREE.MeshStandardMaterial({ color: strap ? '#ffffff' : strapColor, roughness: .85, side: THREE.DoubleSide })
  if (strap) tex(strap, (t) => { t.wrapT = THREE.RepeatWrapping; strapMat.map = t; strapMat.needsUpdate = true })
  const W = .016, cardZ = -.017 // the card rests about 9 mm off the wall
  // one side of the lanyard: a flat band from the hook down to the clip, its print running along it
  const band = (top, bottom, v0) => {
    const d = bottom.clone().sub(top), len = d.length(), side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 0, 1)).normalize().multiplyScalar(W / 2)
    const p = [top.clone().sub(side), top.clone().add(side), bottom.clone().sub(side), bottom.clone().add(side)]
    const v1 = v0 + (len / W) / strapRatio
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p.flatMap((q) => [q.x, q.y, q.z]), 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1 - v0, 1, 1 - v0, 0, 1 - v1, 1, 1 - v1], 2))
    geo.setIndex([0, 2, 1, 1, 2, 3]); geo.computeVertexNormals()
    return shade(new THREE.Mesh(geo, strapMat))
  }
  const clipY = -drop
  hang.add(band(new THREE.Vector3(-.0125, 0, .002), new THREE.Vector3(-.0028, clipY, cardZ + .003), 0))
  hang.add(band(new THREE.Vector3(.0125, 0, -.002), new THREE.Vector3(.0028, clipY, cardZ + .002), .31))
  // where it folds over the hook arm
  const fold = shade(new THREE.Mesh(new THREE.BoxGeometry(.03, .0025, .009), strapMat)); fold.position.set(0, .0012, 0); hang.add(fold)
  // the swivel clip: a ring the lanyard passes through, then a small metal clasp holding the card's slot
  const ring = shade(new THREE.Mesh(new THREE.TorusGeometry(.0045, .0011, 8, 20), steel)); ring.position.set(0, clipY - .002, cardZ + .002); hang.add(ring)
  const clasp = shade(new THREE.Mesh(new RoundedBoxGeometry(.008, .02, .0035, 2, .0012), steel)); clasp.position.set(0, clipY - .016, cardZ + .0015); hang.add(clasp)
  // the card
  const cardW = cardH * cardAspect
  const cardMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .42, metalness: 0, transparent: true, alphaTest: .5 })
  tex(card, (t) => { cardMat.map = t; cardMat.emissiveMap = t; cardMat.emissive.set('#ffffff'); cardMat.emissiveIntensity = .14; cardMat.needsUpdate = true })
  const face = shade(new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), cardMat)); face.name = 'id-card'
  face.position.set(0, clipY - .024 - cardH / 2, cardZ); hang.add(face)
  return g
}

// ---- A small pegboard: the event IDs on wire hooks, plus enamel pins of things I like -----------------------
// Local axes as for the badges (+z out of the wall, +y up); the origin is the middle of the board's back.
// The holes are a repeating texture; the pins are little discs with an icon drawn on canvas.
const PIN_ICONS = {
  camera: { bg: '#e76f51', paths: ['M4 8h3l1.6-2.2h6.8L17 8h3v11H4z', 'M15.4 13.3a3.4 3.4 0 1 1-6.8 0a3.4 3.4 0 1 1 6.8 0'] },
  game: { bg: '#6d4bd8', paths: ['M6 12h4M8 10v4', 'M15 13h.01M17.5 10.5h.01', 'M17.3 6H6.7a4 4 0 0 0-4 3.6c-.1.6-.5 3.9-.5 4.3a3 3 0 0 0 5.4 1.8l.9-1.1a2 2 0 0 1 1.6-.8h3.8a2 2 0 0 1 1.6.8l.9 1.1a3 3 0 0 0 5.4-1.8c0-.4-.4-3.7-.5-4.3a4 4 0 0 0-4-3.6z'] },
  music: { bg: '#2a9d8f', paths: ['M9 18V5l12-2v13', 'M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0', 'M21 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0'] },
  paw: { bg: '#f4a6b8', paw: true },
  code: { bg: '#264653', paths: ['m16 18 6-6-6-6', 'M8 6l-6 6 6 6', 'M14 4l-4 16'] },
  pen: { bg: '#e9c46a', ink: '#3a2e12', paths: ['M12 19l7-7 3 3-7 7z', 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18z', 'M2 2l7.6 7.6', 'M13 11a2 2 0 1 1-4 0a2 2 0 1 1 4 0'] },
  plane: { bg: '#4a90d9', paths: ['M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z'] },
  heart: { bg: '#fdf0e6', ink: '#e63946', fill: true, paths: ['M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z'] },
}
function pinTexture(kind) {
  const ic = PIN_ICONS[kind], S = 256, c = document.createElement('canvas'); c.width = c.height = S
  const x = c.getContext('2d')
  // enamel face with a gold rim
  x.fillStyle = '#d9b45a'; x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); x.fill()
  x.fillStyle = ic.bg; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 14, 0, Math.PI * 2); x.fill()
  const ink = ic.ink || '#ffffff', k = 6.4, o = S / 2 - 12 * k
  x.save(); x.translate(o, o); x.scale(k, k); x.strokeStyle = ink; x.fillStyle = ink; x.lineWidth = 2.1; x.lineCap = 'round'; x.lineJoin = 'round'
  if (ic.paw) {
    x.beginPath(); x.ellipse(12, 15.5, 4.4, 3.6, 0, 0, Math.PI * 2); x.fill()
    for (const [px, py] of [[6, 10.2], [9.6, 6.4], [14.4, 6.4], [18, 10.2]]) { x.beginPath(); x.arc(px, py, 1.9, 0, Math.PI * 2); x.fill() }
  } else for (const d of ic.paths) { const p = new Path2D(d); if (ic.fill) x.fill(p); else x.stroke(p) }
  x.restore()
  // the disc's face maps its picture a quarter-turn round: turn it back upright
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.center.set(.5, .5); t.rotation = -Math.PI / 2; return t
}
export function createPinboard({ width = .8, height = .46, badges = [], pins = [], maxAniso = 16 }) {
  const g = new THREE.Group(); g.name = 'pinboard'
  const D = .014 // board thickness, standing slightly off the wall on its mounts
  // the board: a dark panel with a grid of holes (a small tile repeated across the face)
  const tile = document.createElement('canvas'); tile.width = tile.height = 64
  const tx = tile.getContext('2d'); tx.fillStyle = '#25272e'; tx.fillRect(0, 0, 64, 64)
  tx.fillStyle = '#0c0d10'; tx.beginPath(); tx.arc(32, 32, 9, 0, Math.PI * 2); tx.fill()
  tx.strokeStyle = 'rgba(255,255,255,.07)'; tx.lineWidth = 2; tx.beginPath(); tx.arc(32, 33.5, 10, Math.PI * .15, Math.PI * .85); tx.stroke()
  const holes = new THREE.CanvasTexture(tile); holes.colorSpace = THREE.SRGBColorSpace; holes.wrapS = holes.wrapT = THREE.RepeatWrapping
  const pitch = .025; holes.repeat.set(width / pitch, height / pitch); holes.anisotropy = maxAniso
  const body = new THREE.Mesh(new RoundedBoxGeometry(width, height, D, 3, .006), new THREE.MeshStandardMaterial({ color: '#22242a', roughness: .7 }))
  body.position.z = .006 + D / 2; body.castShadow = true; body.receiveShadow = true; g.add(body)
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width - .012, height - .012), new THREE.MeshStandardMaterial({ map: holes, roughness: .75 }))
  face.position.z = .006 + D + .0004; face.receiveShadow = true; g.add(face)
  // a soft warm glow from an LED strip behind the board, like a backlit display
  const gc = document.createElement('canvas'); gc.width = 256; gc.height = 160; const gx = gc.getContext('2d')
  gx.shadowColor = 'rgba(255,214,170,1)'; gx.shadowBlur = 26; gx.shadowOffsetX = 2000; gx.fillStyle = '#000'
  gx.fillRect(28 - 2000, 28, 200, 104)
  const glowTex = new THREE.CanvasTexture(gc)
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.28, height * 1.45), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }))
  glow.position.z = .002; g.add(glow)
  const front = .006 + D + .0008
  // the IDs on wire hooks along the top
  for (const b of badges) { const badge = createIdBadge({ ...b, peg: true, maxAniso }); badge.position.set(b.x, b.y, front); g.add(badge) }
  // the pins: small enamel discs with a gold edge
  const rim = new THREE.MeshStandardMaterial({ color: '#c9a24a', metalness: .8, roughness: .35 })
  for (const p of pins) {
    const r = p.r || .027
    const face2 = new THREE.MeshStandardMaterial({ map: pinTexture(p.kind), roughness: .35, metalness: .05 })
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .0035, 40), [rim, face2, rim])
    pin.rotation.x = Math.PI / 2; pin.rotation.y = p.rot || 0; pin.position.set(p.x, p.y, front + .0018)
    pin.castShadow = true; g.add(pin)
  }
  return g
}

// Paper toss (an easter egg): a crumpled sheet of paper, and a wastepaper bin to throw it into.
export const PAPER = { r: .034 }
export function createPaperBall(seed = 1) {
  const g = new THREE.IcosahedronGeometry(PAPER.r, 2)
  const p = g.attributes.position, v = new THREE.Vector3()
  const rnd = (k) => { const x = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x) }
  // crumpled: every corner pushed in or out a little, so the faces catch the light like creased paper
  const seen = new Map()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`
    if (!seen.has(key)) seen.set(key, .72 + rnd(seen.size + 1) * .42)
    v.multiplyScalar(seen.get(key)); p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  const m = new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: .96, metalness: 0, flatShading: true })
  const ball = new THREE.Mesh(g, m); ball.name = 'paper-ball'; ball.castShadow = false; ball.receiveShadow = true
  return ball
}
export const BIN = { rTop: .13, rBottom: .105, h: .31 }
// a black wire-mesh wastepaper basket: see-through sides (so the paper inside shows), a solid rolled rim on top and
// a solid band round the base
function meshTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64)
  x.strokeStyle = '#fff'; x.lineWidth = 5.5; x.lineCap = 'square'
  for (const [a, b, d, e] of [[0, 0, 64, 64], [-32, 0, 32, 64], [32, 0, 96, 64], [64, 0, 0, 64], [32, 0, -32, 64], [96, 0, 32, 64]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke() }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8
  return t
}
export function createWasteBin() {
  const g = new THREE.Group(); g.name = 'paper-bin'
  const black = new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: .45, metalness: .35 })
  const tex = meshTexture(); tex.repeat.set(58, 24) // diamonds about 1.3 cm across
  const wire = new THREE.MeshStandardMaterial({ color: '#1f2022', roughness: .5, metalness: .4, alphaMap: tex, transparent: true, opacity: .96, side: THREE.DoubleSide, depthWrite: false })
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(BIN.rTop, BIN.rBottom, BIN.h - .03, 64, 1, true), wire)
  wall.position.y = .03 + (BIN.h - .03) / 2; wall.receiveShadow = true; wall.renderOrder = 2; g.add(wall)
  const band = new THREE.Mesh(new THREE.CylinderGeometry(BIN.rBottom + .001, BIN.rBottom + .003, .034, 64, 1, true), new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: .45, metalness: .35, side: THREE.DoubleSide }))
  band.position.y = .017; band.castShadow = true; band.receiveShadow = true; g.add(band)
  const base = new THREE.Mesh(new THREE.CircleGeometry(BIN.rBottom, 48), black)
  base.rotation.x = -Math.PI / 2; base.position.y = .004; base.receiveShadow = true; g.add(base)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(BIN.rTop, .007, 10, 64), new THREE.MeshStandardMaterial({ color: '#202124', roughness: .3, metalness: .5 }))
  rim.rotation.x = Math.PI / 2; rim.position.y = BIN.h - .004; rim.castShadow = true; g.add(rim)
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(BIN.rTop + .002, BIN.rTop - .002, .016, 64, 1, true), new THREE.MeshStandardMaterial({ color: '#202124', roughness: .3, metalness: .5, side: THREE.DoubleSide }))
  lip.position.y = BIN.h - .012; g.add(lip)
  g.userData.walk = wall
  return g
}
