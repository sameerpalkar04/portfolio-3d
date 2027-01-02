import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createExteriorMaterial, WINDOW_UV } from './exteriorShader'
import { buildCollisionGrid, createWalkTester } from './collision'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { toLocal, isLocked } from './orientation'
import { ACHIEVEMENTS } from './achievements'
import { PHONE, BOOK, CAMERA_SCREEN, createOpenBook, createDigitalCamera, createTableLamp, createGlobe, createCertificateWall, createPolaroid, createModelAirplane, createPhone, createFloorPlant, createSpeaker, createPictureLight, createLedStrip, createPlant, createPendant, createBonsai, createShelfContents, createNightLight, createFileFolder, createShihTzu, DOG_COATS, createDogBowl, createPlushDuck, FOLDER, createCubeShelf, createBackpack, createPenStand, createStickyNotes, createWelcomeMat, createPinboard, createPaperBall, createWasteBin, PAPER, BIN } from './props'
import { createDesktopTexture, BEACH_PHOTO_URL } from './screens'

const MODEL_URL = '/models/home-office.glb?v=3'
const SPOT_RATIOS = [
  { x: .50, z: .16 }, // start at the far end of the room
  { x: .20, z: .94 }, // window-side corner
  { x: .80, z: .24 }, // opposite end of the room
  { x: .52, z: .90 }, // work desk
  { x: .48, z: .50 }, // center of the room
  { x: .80, z: .82 }, // opposite corner
]

const EYE_HEIGHT = 1.58         // metres above the floor (standing adult)
const DEFAULT_FOV = 80          // opening view: fully zoomed out (the widest the scroll allows)
const SUN_DAY = 4.6             // direct sunlight strength in day mode
const WALK_SPEED = 1.9          // metres per second
// laptops (mouse / trackpad): quicker walks to a spot and quicker zooms into things, so it feels snappy
const SNAPPY = typeof window !== 'undefined' && !window.matchMedia?.('(pointer: coarse)').matches
// Time of day → how dark it is outside (0 day … 1 night) and how warm/golden the light is.
// Lamps follow the darkness, the sky passes through a golden dusk around sunrise and sunset.
const DAY_KEYS = [ // [hour, night, warmth]
  [0, 1, 0], [5, 1, 0], [6, .5, .9], [7.5, .15, .45], [9, 0, 0], [14, 0, 0], [16.5, .05, .3],
  [18, .5, 1], [19.5, .78, .4], [20.5, .86, .12], [22, 1, 0], [24, 1, 0],
]
export function lightAt(hour) {
  const h = ((hour % 24) + 24) % 24
  for (let i = 0; i < DAY_KEYS.length - 1; i++) {
    const [h0, n0, w0] = DAY_KEYS[i], [h1, n1, w1] = DAY_KEYS[i + 1]
    if (h >= h0 && h <= h1) { const t = (h - h0) / (h1 - h0 || 1); return { night: n0 + (n1 - n0) * t, warm: w0 + (w1 - w0) * t } }
  }
  return { night: 1, warm: 0 }
}
// Plain cloth-bound colours that replace the printed book covers.
const BOOK_COLORS = ['#2f3e46', '#b5523b', '#d9a441', '#6b8f71', '#e6dfd2', '#3b3b3d', '#8c5e3c', '#9fb2c4', '#c97c5d', '#5b4b6b', '#a4a08a', '#1f4e5f']


// Flat UVs across a mesh's broad face, normalised to its bounds (the door has none).
function addPlanarUVs(mesh) {
  const geometry = mesh.geometry
  geometry.computeBoundingBox()
  const size = geometry.boundingBox.getSize(new THREE.Vector3()), min = geometry.boundingBox.min
  const axes = [0, 1, 2].sort((a, b) => size.getComponent(a) - size.getComponent(b))
  const uAxis = axes[1], vAxis = axes[2] // width, height (thinnest axis is the slab depth)
  const position = geometry.attributes.position, uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getComponent(i, uAxis) - min.getComponent(uAxis)) / (size.getComponent(uAxis) || 1)
    uv[i * 2 + 1] = (position.getComponent(i, vAxis) - min.getComponent(vAxis)) / (size.getComponent(vAxis) || 1)
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

// Light oak veneer door with recessed panel grooves (symmetrical, so orientation doesn't matter).
function createDoorTexture() {
  const W = 512, H = 1024
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  const x0 = 0, y0 = 0, w = W, h = H
  ctx.fillStyle = '#d2b48a'; ctx.fillRect(x0, y0, w, h)
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let x = x0; x < x0 + w; x += 3) {
    const tone = rand()
    ctx.strokeStyle = tone > .66 ? 'rgba(255,240,214,.16)' : tone > .33 ? 'rgba(140,100,60,.10)' : 'rgba(120,84,48,.06)'
    ctx.lineWidth = 1 + rand() * 1.5
    const bend = (rand() - .5) * 10
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.bezierCurveTo(x + bend, y0 + h * .33, x - bend, y0 + h * .66, x + bend * .3, y0 + h); ctx.stroke()
  }
  const groove = (x, y, gw, gh) => {
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(92,62,34,.45)'; ctx.strokeRect(x, y, gw, gh)
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,240,215,.35)'; ctx.strokeRect(x + 3, y + 3, gw - 6, gh - 6)
  }
  const gx = x0 + w * .14, gw = w * .72
  groove(gx, y0 + h * .08, gw, h * .39); groove(gx, y0 + h * .53, gw, h * .39)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
  return texture
}

function createScene(canvas, handlers) {
  let sceneBuilt = false, loaderDraw = 0
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // Performance: the sun's shadow map is redrawn a few times a second (or every frame while something is
  // being picked up), not on every frame
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
  // Performance: lights that are switched off (intensity 0) are left out of the shaders until they come on,
  // and while the camera is moving the room is drawn at a lighter resolution, back to full sharpness on stopping
  let dynLights = [], drawPR = pixelRatio, lastMove = 0
  // Which lights count changes every material's shader, and building a new set of shaders freezes the page (on a phone,
  // for a good while: that was the lag in the time slider, as lamps came on one after another). So while the light is
  // changing every lamp counts (that set is built behind the loading screen), and once it has settled the set without
  // the lamps that are off is built in the background, a little per frame, and swapped in when it's ready.
  let timeUntil = 0, litKey = '', building = null
  const litReady = new Set()
  const setLit = (key) => dynLights.forEach((l, i) => { l.visible = key[i] === '1' })
  const lightSets = (now, changing) => {
    const key = dynLights.map((l) => (changing || l.intensity > .001 ? '1' : '0')).join('')
    if (window.__loaderUp) litReady.add(key) // (behind the loading screen: just draw it)
    if (key === litKey) { building = null; return }
    if (litReady.has(key) || !dynLights.length) { litKey = key; building = null; setLit(key); return }
    if (!building || building.key !== key) {
      const seen = new Set(), todo = []
      scene.traverse((o) => { if (!o.material || !(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return; const ms = [].concat(o.material); if (ms.some((m) => !seen.has(m))) { ms.forEach((m) => seen.add(m)); todo.push(o) } })
      building = { key, todo, programs: [] }
    }
    const b = building
    if (b.todo.length) {
      const had = new Set(renderer.info.programs), t0 = performance.now(); setLit(key)
      try { while (b.todo.length && performance.now() - t0 < 3) { const o = b.todo.pop(), kids = o.children; o.children = []; renderer.compile(o, camera, scene); o.children = kids } } catch { b.todo = [] }
      setLit(litKey); renderer.info.programs.forEach((p) => { if (!had.has(p)) b.programs.push(p) })
    } else if (b.programs.every((p) => p.isReady())) { litReady.add(key); litKey = key; building = null; setLit(key) }
  }
  let camLanded = false // a close-up's camera move has finished (the UI waits for this before showing its controls)
  const scene = new THREE.Scene(), dayColor = new THREE.Color('#9ec7e2'), nightColor = new THREE.Color('#050b18')
  scene.background = nightColor.clone(); scene.fog = new THREE.Fog(dayColor, 48, 120)
  const camera = new THREE.PerspectiveCamera(DEFAULT_FOV, 1, .08, 180); camera.rotation.order = 'YXZ'
  const hemi = new THREE.HemisphereLight('#f3f7ff','#756b5d',1.05); scene.add(hemi)
  const sun = new THREE.DirectionalLight('#ffe7c4',SUN_DAY); sun.position.set(-20,27,12); sun.castShadow=true
  // The shadow camera is fitted to the room once the model loads, so sunlight through the
  // window falls as crisp patches on the seat, floor and chair.
  sun.shadow.mapSize.set(2048,2048); sun.shadow.camera.left=-90; sun.shadow.camera.right=90; sun.shadow.camera.top=90; sun.shadow.camera.bottom=-90; sun.shadow.camera.far=180; sun.shadow.bias=-.0004; sun.shadow.normalBias=.03
  scene.add(sun)
  const sunDay = new THREE.Color('#ffe7c4'), moonColor = new THREE.Color('#9fb6ff'), sunGold = new THREE.Color('#ff9a52')
  const fill = new THREE.AmbientLight('#dce7f2',.36); scene.add(fill)
  // Extra warm lights that only switch on at night: { light, max, glow?: material, glowMax }
  const nightLights = []
  // Lights that stay on day and night (the desk lamp): { light, max, glow?, glowMax }
  const alwaysOnLights = []
  // Daytime-only fill (dayFillLights) and the shelf LED mood lights (moodLights): { light, max, glow?, glowMax }
  const dayFillLights = [], moodLights = []
  // Disco mode (from the speaker): the room goes to night and the LED strips turn party colours.
  // `disco` eases 0 → 1.
  let discoOn = false, disco = 0
  // coveLights: disco-only glowing strips along the top of the long walls, with a soft additive glow on
  // the ceiling beside them (painted, not a real light, so it costs almost nothing to draw)
  let lastMix = 0
  const coveLights = []
  const fillBase = fill.color.clone(), discoPurple = new THREE.Color('#3a3fd9'), discoTmp = new THREE.Color()
  // a colour from the party palette: hue `h` (blue .64 · violet .74 · magenta .86) drifting a little over time
  const discoHue = (t, off, h = .84, amp = .06) => discoTmp.setHSL(((h + amp * Math.sin(t * .35 + off)) % 1 + 1) % 1, 1, .55)
  let windowSun=null
  const loader = new GLTFLoader()
  // Count every file the scene is still downloading (all of three's loaders report to its default manager), so the
  // loading screen only finishes once everything — dogs, photos, certificates, textures — is actually in the room
  const pending = new Map() // url -> how many of this scene's requests for it are still open
  const mgr = THREE.DefaultLoadingManager, prevStart = mgr.itemStart, prevEnd = mgr.itemEnd
  mgr.itemStart = function (url) { pending.set(url, (pending.get(url) || 0) + 1); return prevStart.call(this, url) }
  mgr.itemEnd = function (url) { const n = pending.get(url); if (n > 1) pending.set(url, n - 1); else pending.delete(url); return prevEnd.call(this, url) }
  let dogsPending = true
  const panoramaLoader = new THREE.TextureLoader()
  const wallCanvas = document.createElement('canvas'); wallCanvas.width=1024; wallCanvas.height=1024
  const wallTexture = new THREE.CanvasTexture(wallCanvas)
  wallTexture.colorSpace=THREE.SRGBColorSpace; wallTexture.wrapS=wallTexture.wrapT=THREE.RepeatWrapping; wallTexture.repeat.set(1.25,1.25); wallTexture.flipY=false
  const wallSource = panoramaLoader.load('/models/textures/wall-plaster.jpg', (loaded) => {
    const ctx=wallCanvas.getContext('2d'); ctx.fillStyle='#f0e4d5'; ctx.fillRect(0,0,1024,1024)
    ctx.globalAlpha=.12; ctx.drawImage(loaded.image,0,0,1024,1024); ctx.globalAlpha=1
    wallTexture.needsUpdate=true
  })
  const floorCanvas = document.createElement('canvas'); floorCanvas.width=1024; floorCanvas.height=1024
  const floorTexture = new THREE.CanvasTexture(floorCanvas)
  floorTexture.colorSpace=THREE.SRGBColorSpace; floorTexture.wrapS=floorTexture.wrapT=THREE.RepeatWrapping; floorTexture.flipY=false
  const cabinetCanvas=document.createElement('canvas');cabinetCanvas.width=1024;cabinetCanvas.height=1024
  const cabinetTexture=new THREE.CanvasTexture(cabinetCanvas)
  cabinetTexture.colorSpace=THREE.SRGBColorSpace;cabinetTexture.wrapS=cabinetTexture.wrapT=THREE.RepeatWrapping;cabinetTexture.flipY=false
  const doorTexture = createDoorTexture()
  const desktopTexture = createDesktopTexture()
  const screenMaterial = new THREE.MeshBasicMaterial({ map: desktopTexture, color: '#f2f2f2', toneMapped: false })
  const textureLoader = new THREE.TextureLoader(); textureLoader.setCrossOrigin('anonymous')
  const floorCtx=floorCanvas.getContext('2d'), plankW=128, plankH=512
  floorCtx.fillStyle='#e8d5b2';floorCtx.fillRect(0,0,1024,1024)
  for(let row=-1;row<3;row++) for(let col=-1;col<9;col++) {
    const x=col*plankW+(row%2?plankW/2:0),y=row*plankH
    floorCtx.fillStyle=(row+col)%3===0?'#efdfc2':(row+col)%3===1?'#e8d5b2':'#ecdabb';floorCtx.fillRect(x+2,y+2,plankW-4,plankH-4)
    floorCtx.strokeStyle='rgba(139,112,78,.20)';floorCtx.lineWidth=2;floorCtx.strokeRect(x+1,y+1,plankW-2,plankH-2)
    for(let grain=0;grain<7;grain++){
      const gx=x+18+grain*16, bend=(grain%3-1)*3
      floorCtx.strokeStyle=grain%2?'rgba(255,250,237,.24)':'rgba(164,132,92,.09)';floorCtx.lineWidth=1
      floorCtx.beginPath();floorCtx.moveTo(gx,y+8);floorCtx.bezierCurveTo(gx+bend,y+160,gx-bend,y+340,gx,y+plankH-8);floorCtx.stroke()
    }
  }
  floorTexture.needsUpdate=true
  const cabinetCtx=cabinetCanvas.getContext('2d');cabinetCtx.fillStyle='#ddc69e';cabinetCtx.fillRect(0,0,1024,1024)
  for(let x=0;x<1024;x+=12){cabinetCtx.strokeStyle=x%4?'rgba(255,248,231,.14)':'rgba(145,112,70,.07)';cabinetCtx.lineWidth=1;cabinetCtx.beginPath();cabinetCtx.moveTo(x,0);cabinetCtx.bezierCurveTo(x+2,280,x-3,690,x+1,1024);cabinetCtx.stroke()}
  cabinetTexture.needsUpdate=true

  // One garden photo for both day and night; the shader grades it into dusk and night.
  const panoramaMaterial = createExteriorMaterial({ side: THREE.BackSide, depthWrite: false })
  const windowImageMaterial = createExteriorMaterial({ ...WINDOW_UV, side: THREE.DoubleSide, depthWrite: false })
  const exteriorMaterials = [panoramaMaterial, windowImageMaterial]
  const panorama = new THREE.Mesh(new THREE.SphereGeometry(140, 48, 32), panoramaMaterial)
  panorama.renderOrder = -10; scene.add(panorama)
  const exteriorTexture = panoramaLoader.load('/exterior-campus.png', (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace
    exteriorMaterials.forEach((material) => { material.uniforms.dayMap.value = texture })
  })

  // paper toss (an easter egg): the balls, and the bin they go in
  const paperBalls = []; let paperBin = null
  let model = null, bounds = null, roomBounds = null, walkBounds = null, floorY = 0, desk = null, spots = [], meshColliders = [], ground = null, groundMaterial = null, windowGlassMaterials = [], loadError = false
  let grid = null, computer = null
  // Explorable spots (computer, phone, files, books, speaker) and an optional walk-to tween.
  let hotspots = [], travel = null
  // The files are in a wall cabinet with the almirah beside it: they only count when you're standing in the
  // walkway in front of the row of files (not off to one side), facing it, and nothing (like the almirah's side)
  // is between your eyes and them. The line-of-sight check runs a few times a second, not every frame.
  const sightRay = new THREE.Raycaster(), sightTmp = new THREE.Vector3(), sightDir = new THREE.Vector3()
  let sightAt = 0, sightOk = false, sightKey = ''
  const inFrontOf = (spot, ang) => {
    const f = spot.front; if (!f) return true
    const rx = state.x - spot.pos.x, rz = state.z - spot.pos.z
    const out = rx * f.normal.x + rz * f.normal.z, side = Math.abs(rx * f.along.x + rz * f.along.z)
    if (out < .25 || side > f.half + .3 || ang > .65) return false
    const now = performance.now(), key = `${state.x.toFixed(2)},${state.z.toFixed(2)},${state.yaw.toFixed(2)}`
    if (key !== sightKey && now - sightAt > 150) {
      sightKey = key; sightAt = now
      // looked at level, toward the open space just in front of the cabinet: the almirah's side blocks that from
      // beside it, but the cabinet's own shelf edge (seen from below when you stand close) doesn't count
      const eye = sightTmp.set(state.x, (roomBounds ? floorY + EYE_HEIGHT : EYE_HEIGHT), state.z)
      const ahead = Math.min(.35, out - .1); sightDir.set(spot.pos.x + f.normal.x * ahead - eye.x, 0, spot.pos.z + f.normal.z * ahead - eye.z); const d = sightDir.length()
      if (d < .05) { sightOk = true; return true }
      sightRay.set(eye, sightDir.normalize()); sightRay.far = d
      sightOk = !sightRay.intersectObjects(scene.children, true).some((h) => {
        const o = h.object; if (!o.isMesh || o.name === 'box-file') return false
        for (let p = o; p; p = p.parent) { if (!p.visible || p.name === 'shelf-books') return false }
        const m = Array.isArray(o.material) ? o.material[0] : o.material
        return !(m && m.transparent && m.opacity < .6) // see-through glass doesn't block the view
      })
    }
    return sightOk
  }
  let smoothTurn = 0, smoothFwd = 0 // eased walking input, so starts and stops glide instead of snapping
  // Rio and Bruno on the window seat: where to stand to pet them, and the hearts they send up
  let petSpot = null, petGroup = null, petT = -1; const hearts = []
  // controls start locked; the app unlocks them once the walkthrough's first cue is showing
  const state = { x: 0, z: 0, yaw: -Math.PI/2, pitch: 0, nearby: false, system: false, hotspot: null, allowWalk: false, allowLook: false, allowOpen: false }

  const { isFree, nearestFree } = createWalkTester(() => grid, () => walkBounds)

  loader.load(MODEL_URL, (gltf) => {
    if (disposed) return // an earlier copy of the scene that was already thrown away
    model = gltf.scene
    // The supplied FBX uses centimeters; scale it to meters before positioning it.
    model.scale.setScalar(.01)
    model.updateMatrixWorld(true)
    // three.js sanitises node names on load ('room base' → 'room_base', 'Icosphere.001' → 'Icosphere001').
    const find = (name) => model.getObjectByName(name) || model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name))
    const source = new THREE.Box3().setFromObject(model), center = source.getCenter(new THREE.Vector3())
    model.position.set(-center.x,-source.min.y,-center.z); model.updateMatrixWorld(true)
    bounds = new THREE.Box3().setFromObject(model)
    const roomBase = find('room base')
    roomBounds = roomBase ? new THREE.Box3().setFromObject(roomBase) : bounds.clone()
    floorY = roomBounds.min.y
    walkBounds = roomBounds.clone()
    // Hard limit just inside the walls; the collision grid handles the rest.
    const wallInset = .12
    walkBounds.min.x += wallInset; walkBounds.max.x -= wallInset
    walkBounds.min.z += wallInset; walkBounds.max.z -= wallInset
    const width = roomBounds.max.x-roomBounds.min.x, depth = roomBounds.max.z-roomBounds.min.z
    const spotInset = Math.min(.38, width*.16, depth*.10)
    const spotMinX = roomBounds.min.x+spotInset, spotMaxZ = roomBounds.max.z-spotInset
    const spotWidth = width-spotInset*2, spotDepth = depth-spotInset*2
    spots = SPOT_RATIOS.map((p) => ({ x: spotMinX+spotWidth*p.x, z: spotMaxZ-spotDepth*p.z }))
    desk = spots[3]
    model.traverse((object) => {
      if (!object.isMesh) return
      // Everything casts shadows: small parts like the ceiling downlights fill holes in the
      // ceiling, and without them sunlight leaked through as bright blobs on the far wall.
      object.castShadow=true; object.receiveShadow = true; meshColliders.push(object)
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      // Blender boolean cutters (CTRL_Hole…, CTRL_Baseboard…) were exported as white slabs; one of
      // them stood in front of the door and hid it. They are not meant to be seen.
      if (materials.some((m) => m?.name === 'hidden_material')) { object.visible = false; return }
      for (const material of materials) if (material) {
        const name=(material.name||'').toLowerCase()
        material.side = THREE.DoubleSide
        material.normalMap=null;material.bumpMap=null;material.roughnessMap=null;material.metalnessMap=null
        if (object.name.toLowerCase()==='window' && name==='glass') { windowGlassMaterials.push(material); material.roughness=.12; material.metalness=.08 }
        if (name === 'white wall') {
          material.map=wallTexture; material.color.set('#f7f1e9'); material.roughness=.88
        } else if (name === 'wod floring') {
          material.map=floorTexture; material.color.set('#fffefa'); material.roughness=.5 // a little sheen so sunlight reflects
        } else if (name === 'handle_material') {
          material.color.set('#b8b4ac'); material.metalness=.75; material.roughness=.32
        } else if (name.includes('door')) {
          material.map=cabinetTexture;material.color.set('#eee0c7');material.roughness=.74
        } else if (name === 'plywood' || name === 'plywood 1' || name === 'plywood 2') {
          material.map=cabinetTexture; material.color.set('#fff8eb'); material.roughness=.68
        } else if (name === 'glass') {               // iMac front glass (and window pane): clear, not milky
          material.transparent=true; material.opacity=.1; material.color.set('#ffffff'); material.roughness=.05; material.metalness=0
          material.transmission=0; material.thickness=0; material.depthWrite=false
        } else if (name === 'aluminium' || name === 'matt white plastic') { // iMac chin, back and stand: silver aluminium
          material.map=null; material.color.set('#dcdee1'); material.metalness=.18; material.roughness=.38
        } else if (name === 'display frame' || name === 'glass frame') { // iMac bezel: black glass
          material.color.set('#0a0a0b'); material.roughness=.35
        } else if (material.name === 'metal.001') {   // iMac Apple logo (the lamp's 'Metal.001' is left alone)
          material.color.set('#1d1d1f'); material.metalness=.2; material.roughness=.35
        } else if (name === 'material.002' || name === 'material.003') { // coffee mug: red glazed ceramic
          material.color.set('#c0161d'); material.roughness=.26; material.metalness=0
        } else if (name === 'material.001') {        // coffee in the mug
          material.color.set('#3b200f'); material.roughness=.12; material.metalness=0
        } else if (name === 'material.004') {        // glass over the standing photo: clear, so the picture shows
          material.transparent=true; material.opacity=.08; material.depthWrite=false; material.color.set('#ffffff'); material.roughness=.05; material.transmission=0
        } else if (name === 'frame') {               // standing photo frame on the cabinet: black border
          material.map=null; material.color.set('#111113'); material.roughness=.42; material.metalness=.1
        } else if (name === 'photo (big)') {         // wall photo: the beach picture is swapped in below
          material.color.set('#ffffff'); material.roughness=.4
        } else if (name === 'cushion') {
          material.color.set('#d5c1aa')
        } else if (name === 'pillow 1') {          // larger cushion: warm grey linen
          material.color.set('#a9a69f'); material.roughness=.92
        } else if (name === 'pillow 2') {          // smaller cushion: bright yellow
          material.color.set('#f4e01e'); material.roughness=.9
        } else if (/^material__6\d\d$/.test(name)) { // printed book covers → plain solid colours
          material.map=null; material.color.set(BOOK_COLORS[Number(name.slice(-3))%BOOK_COLORS.length]); material.roughness=.78
        }
        material.needsUpdate = true
      }
    })
    // iMac screen: a lit desktop (wallpaper, menu bar, dock) instead of a black panel.
    model.traverse((o) => { if (o.isMesh && o.material?.name === 'display') o.material = screenMaterial })
    // Book and magazine page edges: the model uses a streaky stock photo of paper; plain paper white reads cleaner
    const pageMaterial = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: .92, metalness: 0 })
    model.traverse((o) => { if (o.isMesh && o.material?.name === 'Material__41') { o.material.dispose(); o.material = pageMaterial } })
    // Wall photo: a beach scene. If the photo can't load, the original print stays.
    textureLoader.load(BEACH_PHOTO_URL, (beach) => {
      beach.colorSpace = THREE.SRGBColorSpace; beach.flipY = false; beach.anisotropy = 8
      beach.center.set(.5, .5); beach.rotation = -Math.PI / 2 // the print's UVs run sideways
      model.traverse((o) => { if (o.isMesh && o.material?.name === 'photo (big)') { o.material.map = beach; o.material.needsUpdate = true } })
    })
    // Standing photo frame on the cabinet: my photo. The print's UVs cover only part of the
    // texture square, so the picture is stretched onto exactly that patch.
    textureLoader.load('/photo-frame.jpg', (photo) => {
      photo.colorSpace = THREE.SRGBColorSpace; photo.flipY = false; photo.anisotropy = 8
      const u0 = .214, u1 = .799, v0 = .153, v1 = .843
      photo.repeat.set(1 / (u1 - u0), 1 / (v1 - v0)); photo.offset.set(-u0 / (u1 - u0), -v0 / (v1 - v0))
      model.traverse((o) => { if (o.isMesh && o.material?.name === 'photos') { o.material.map = photo; o.material.color.set('#ffffff'); o.material.roughness = .45
        // the print sits exactly on the mount board's face; nudge it forward so it isn't hidden behind it
        o.material.polygonOffset = true; o.material.polygonOffsetFactor = -2; o.material.polygonOffsetUnits = -4; o.material.needsUpdate = true } })
    })
    // The door and its frame come without UVs, so textures could not show. Give them
    // flat UVs and their own materials: oak veneer door, painted frame.
    const doorMesh = find('Door'), doorFrame = find('DoorFrame')
    if (doorMesh?.isMesh) {
      addPlanarUVs(doorMesh)
      doorMesh.material = new THREE.MeshStandardMaterial({ map: doorTexture, color: '#ffffff', roughness: .58, side: THREE.DoubleSide })
    }
    if (doorFrame?.isMesh) {
      addPlanarUVs(doorFrame)
      doorFrame.material = new THREE.MeshStandardMaterial({ color: '#efe7da', roughness: .55, side: THREE.DoubleSide })
    }
    const windowNode=find('Window')
    if(windowNode){
      const windowImage=new THREE.Mesh(new THREE.PlaneGeometry(1.24,1.9),windowImageMaterial)
      windowImage.rotation.x=Math.PI/2;windowImage.position.set(0,-.15,1.025);windowImage.renderOrder=10;windowImage.name='garden-window-view';windowNode.add(windowImage)
      // The pillows were modelled leaning back past the glass, so the garden view drew over
      // them. Slide each one into the room until it sits fully in front of the window.
      model.updateMatrixWorld(true)
      const planePoint=windowImage.getWorldPosition(new THREE.Vector3())
      const roomCenter=roomBounds.getCenter(new THREE.Vector3())
      const intoRoom=new THREE.Vector3(roomCenter.x-planePoint.x,0,roomCenter.z-planePoint.z)
      intoRoom.set(Math.abs(intoRoom.x)>Math.abs(intoRoom.z)?Math.sign(intoRoom.x):0,0,Math.abs(intoRoom.z)>=Math.abs(intoRoom.x)?Math.sign(intoRoom.z):0)
      for(const pillowName of ['pillow','pillow.001']){
        const pillow=find(pillowName); if(!pillow) continue
        const box=new THREE.Box3().setFromObject(pillow)
        const back=intoRoom.z? (intoRoom.z>0?box.min.z:box.max.z) : (intoRoom.x>0?box.min.x:box.max.x)
        const planeCoord=intoRoom.z?planePoint.z:planePoint.x
        const gap=(back-planeCoord)*(intoRoom.z||intoRoom.x), clearance=.06
        if(gap<clearance){
          const world=pillow.getWorldPosition(new THREE.Vector3()).addScaledVector(intoRoom,clearance-gap)
          pillow.position.copy(pillow.parent.worldToLocal(world)); pillow.updateMatrixWorld(true)
        }
      }
      // Black steel-look frame with divided lights: a centre mullion and a transom make four sashes, and
      // slim glazing bars split each sash into four panes (they cast a window-grid of sunlight into the room)
      const trimMaterial=new THREE.MeshStandardMaterial({color:'#17181a',roughness:.55,metalness:.12})
      const trimDepth=.075,trim=.06,windowW=1.24,windowH=1.9,bottom=.075,top=1.975,mid=1.06,frontY=-.163
      const bar=.022,bars=[]
      for(const [z0,z1] of [[bottom,mid],[mid,top]]) for(const [x0,x1] of [[-windowW/2,0],[0,windowW/2]]){ bars.push([(x0+x1)/2,(z0+z1)/2,bar,z1-z0],[(x0+x1)/2,(z0+z1)/2,x1-x0,bar]) }
      const rails=[[-windowW/2-trim/2,(top+bottom)/2,trim,top-bottom+trim*2],[windowW/2+trim/2,(top+bottom)/2,trim,top-bottom+trim*2],[0,bottom-trim/2,windowW,trim],[0,top+trim/2,windowW,trim],[0,mid,windowW,trim*.8],[0,(top+bottom)/2,trim*.8,top-bottom],...bars]
      for(const [x,z,w,h] of rails){const thin=w<=bar||h<=bar;const rail=new THREE.Mesh(new THREE.BoxGeometry(w,thin?trimDepth*.6:trimDepth,h),trimMaterial);rail.position.set(x,frontY+(thin?trimDepth*.2:0),z);rail.castShadow=true;rail.renderOrder=11;windowNode.add(rail)}
      const glassTint=new THREE.Mesh(new THREE.PlaneGeometry(windowW,windowH),new THREE.MeshBasicMaterial({color:'#dceaf0',transparent:true,opacity:.12,side:THREE.DoubleSide,depthTest:true,depthWrite:false}))
      glassTint.rotation.x=Math.PI/2;glassTint.position.set(0,-.158,1.025);glassTint.renderOrder=12;windowNode.add(glassTint)
      const sill=new THREE.Mesh(new THREE.BoxGeometry(windowW+.18,.18,.095),new THREE.MeshStandardMaterial({color:'#e4d4bb',roughness:.65}));sill.position.set(0,-.14,bottom-.08);sill.castShadow=true;windowNode.add(sill)
    }
    const groundTexture = panoramaLoader.load('/ground-grass.png')
    groundTexture.colorSpace=THREE.SRGBColorSpace; groundTexture.wrapS=groundTexture.wrapT=THREE.RepeatWrapping
    groundTexture.repeat.set(Math.ceil((width+420)/7),Math.ceil((depth+420)/7))
    groundMaterial = new THREE.MeshStandardMaterial({ map:groundTexture,roughness:1,color:'#d4d7c4' })
    ground = new THREE.Mesh(new THREE.PlaneGeometry(width+420,depth+420),groundMaterial)
    ground.rotation.x=-Math.PI/2; ground.position.set((roomBounds.min.x+roomBounds.max.x)/2,floorY-.045,(roomBounds.min.z+roomBounds.max.z)/2)
    ground.receiveShadow=true; scene.add(ground)
    const floorOverlayMaterial=new THREE.MeshStandardMaterial({map:floorTexture,color:'#fffefa',roughness:.74})
    const floorOverlay=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),floorOverlayMaterial)
    // Kept out of the scene: the floor mesh already carries this texture, and now that the
    // floor height is found correctly this plane would sit 3.5 cm above it.
    floorOverlay.rotation.x=-Math.PI/2;floorOverlay.position.set((roomBounds.min.x+roomBounds.max.x)/2,floorY+.035,(roomBounds.min.z+roomBounds.max.z)/2);floorOverlay.receiveShadow=true;floorOverlay.name='light-oak-floor-overlay'
    scene.add(model)
    model.updateMatrixWorld(true)
    const ceilingY = roomBounds.max.y-.24
    // Daylight bounce: soft, fixture-less fill so the far (door) end of the room isn't dark
    // by day. These fade out completely at night.
    for (const ratio of [.45, .85]) {
      const bounce = new THREE.PointLight('#fff5e8', 0, 7, 1.1)
      bounce.position.set((roomBounds.min.x+roomBounds.max.x)/2, ceilingY-.2, roomBounds.min.z+depth*ratio); scene.add(bounce)
      dayFillLights.push({ light: bounce, max: ratio > .6 ? 2.2 : 1.4 })
    }

    // ---- Night lighting ------------------------------------------------------
    const worldPos = (object) => object.getWorldPosition(new THREE.Vector3())
    // Desk lamp: on with the other lamps at dusk, off by day. The bulb glows, a soft point light warms the wall and a
    // spotlight throws a pool of light onto the desk below the shade.
    const filament = find('filament'), lampBase = find('base')
    const deskTopY = lampBase ? new THREE.Box3().setFromObject(lampBase).min.y : floorY + .77
    if (filament) {
      const bulb = new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffcf87', emissiveIntensity: 3, roughness: .3 })
      filament.traverse((o) => { if (o.isMesh) o.material = bulb })
      const p = worldPos(filament)
      const lamp = new THREE.PointLight('#ffc983', 0, 3, 1.7); lamp.position.copy(p).add(new THREE.Vector3(0, -.06, 0)); scene.add(lamp)
      nightLights.push({ light: lamp, max: 1.1, glow: bulb, glowMax: 2.2 }) // off by day, like the other lamps; softer
      const pool = new THREE.SpotLight('#ffcb88', 0, 2.2, .75, .7, 1.6); pool.position.copy(p).add(new THREE.Vector3(0, -.04, 0))
      pool.target.position.set(p.x, deskTopY, p.z); scene.add(pool); scene.add(pool.target)
      nightLights.push({ light: pool, max: 1.8 })
    }
    // A phone lying beside the lamp base, on the chair side of the desk.
    if (lampBase) {
      const b = new THREE.Box3().setFromObject(lampBase), phone = createPhone()
      const roomMidX = (roomBounds.min.x + roomBounds.max.x) / 2, towardChair = Math.sign(roomMidX - b.getCenter(new THREE.Vector3()).x) || -1
      const lampCenter = b.getCenter(new THREE.Vector3())
      phone.position.set(lampCenter.x + towardChair * ((b.max.x - b.min.x) / 2 + .1), b.min.y + .001, lampCenter.z - .06)
      phone.rotation.y = towardChair * Math.PI / 2 + .12 // top of the phone points away from whoever stands at the desk
      scene.add(phone)
      // a pad of sticky notes beside it: "Contact Me", in handwriting
      const notes = createStickyNotes('Contact Me')
      notes.position.set(phone.position.x + towardChair * .005, b.min.y + .0005, phone.position.z - .13)
      notes.rotation.y = phone.rotation.y - .2
      scene.add(notes)
    }
    // A fabric speaker on the low cabinet, next to the vase of white roses.
    const roses = find('white rose'), cabinet = find('Cube.009')
    if (roses && cabinet) {
      const rb = new THREE.Box3().setFromObject(roses), cb = new THREE.Box3().setFromObject(cabinet), speaker = createSpeaker()
      const cabinetMidX = (cb.min.x + cb.max.x) / 2
      speaker.position.set(cabinetMidX, cb.max.y, rb.min.z - .031); speaker.rotation.y = .4 // midway between the model plane and the plant
      scene.add(speaker)
    }
    // Ceiling lights: the model's two round downlights are swapped for black linear pendants
    // hung from the ceiling, at the same spots.
    const ceilingHit = new THREE.Raycaster(new THREE.Vector3(roomBounds.getCenter(new THREE.Vector3()).x, floorY + 1.5, roomBounds.getCenter(new THREE.Vector3()).z), new THREE.Vector3(0, 1, 0))
      .intersectObject(roomBase || model, true)[0]
    const ceilingSurfaceY = ceilingHit ? ceilingHit.point.y : floorY + 2.6
    for (const [bulbName, housings] of [['Icosphere', ['Cylinder', 'Cylinder.001']], ['Icosphere.001', ['Cylinder.002', 'Cylinder.003']]]) {
      const bulb = find(bulbName)
      if (!bulb) continue
      const p = worldPos(bulb)
      for (const n of [bulbName, ...housings]) { const o = find(n); if (o) o.visible = false }
      const { group, glow } = createPendant(1.0, .42)
      group.position.set(p.x, ceilingSurfaceY, p.z); scene.add(group)
      const lamp = new THREE.PointLight('#ffe2b4', 0, 6, 1.4); lamp.position.set(p.x, ceilingSurfaceY - .5, p.z); scene.add(lamp)
      nightLights.push({ light: lamp, max: 2.4, glow, glowMax: 2.4 })
    }
    // Low LED glow under the window seat.
    if (windowNode) {
      const windowBox = new THREE.Box3().setFromObject(windowNode), c = windowBox.getCenter(new THREE.Vector3())
      const roomMid = new THREE.Vector3((roomBounds.min.x+roomBounds.max.x)/2, 0, (roomBounds.min.z+roomBounds.max.z)/2)
      const inward = new THREE.Vector3(roomMid.x-c.x, 0, roomMid.z-c.z).normalize()
      const stripMat = new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffcf8f', emissiveIntensity: 0 })
      const strip = new THREE.Mesh(new THREE.BoxGeometry(Math.max(windowBox.max.x-windowBox.min.x, windowBox.max.z-windowBox.min.z)*.9, .015, .02), stripMat)
      strip.position.set(c.x+inward.x*.62, floorY+.47, c.z+inward.z*.62); strip.rotation.y = Math.atan2(inward.x, inward.z); scene.add(strip)
      nightLights.push({ light: null, max: 0, glow: stripMat, glowMax: 2.2, led: true }) // an LED strip: takes the RGB colours
      // Night light on the front of the window-seat base: a small brass-framed panel that is
      // visible (switched off) by day and at night throws a warm pool across the floor.
      // find the seat base's front face: cast from just in front of it (past the chair) toward the window
      const probe = new THREE.Vector3(c.x + inward.x * 1.15, floorY + .24, c.z + inward.z * 1.15)
      const faceHit = new THREE.Raycaster(probe, inward.clone().negate(), 0, 1.2).intersectObject(model, true).find((h) => h.object.visible)
      if (faceHit) {
        const { group: nightLamp, glow: nightGlow, lightPoint } = createNightLight()
        nightLamp.position.set(faceHit.point.x + inward.x * .002, floorY + .24, faceHit.point.z + inward.z * .002)
        nightLamp.position.addScaledVector(new THREE.Vector3(inward.z, 0, -inward.x), -.32) // off-centre, on the walkway side away from the chair
        nightLamp.rotation.y = Math.atan2(inward.x, inward.z); scene.add(nightLamp); nightLamp.updateMatrixWorld(true)
        const origin = nightLamp.localToWorld(lightPoint.clone())
        const pool = new THREE.SpotLight('#ffc983', 0, 2.6, .9, .85, 1.6); pool.position.copy(origin)
        pool.target.position.set(origin.x + inward.x * 1.1, floorY, origin.z + inward.z * 1.1); scene.add(pool); scene.add(pool.target)
        nightLights.push({ light: pool, max: 3.2, glow: nightGlow, glowMax: 2.6 })
        const halo = new THREE.PointLight('#ffcf8f', 0, .7, 2); halo.position.copy(origin).addScaledVector(inward, .03); scene.add(halo)
        nightLights.push({ light: halo, max: .35 })
      }
    }
    // Picture light above the beach photo: bar lamp on the wall, washing the print at night.
    const print = find('Cube.030')
    if (print) {
      const pb = new THREE.Box3().setFromObject(print), pc = pb.getCenter(new THREE.Vector3()), size = pb.getSize(new THREE.Vector3())
      const alongX = size.x > size.z, roomMid = roomBounds.getCenter(new THREE.Vector3())
      // wall normal pointing into the room
      const normal = alongX ? new THREE.Vector3(0, 0, Math.sign(roomMid.z - pc.z)) : new THREE.Vector3(Math.sign(roomMid.x - pc.x), 0, 0)
      const wallFace = alongX ? (normal.z > 0 ? pb.max.z : pb.min.z) : (normal.x > 0 ? pb.max.x : pb.min.x)
      const { group, glow, lightPoint } = createPictureLight(Math.max(size.x, size.z) * .9)
      group.position.set(alongX ? pc.x : wallFace, pb.max.y + .1, alongX ? wallFace : pc.z)
      group.rotation.y = Math.atan2(normal.x, normal.z); scene.add(group)
      group.updateMatrixWorld(true)
      const wash = new THREE.SpotLight('#ffd49c', 0, 2.4, .62, .75, 1.5)
      wash.position.copy(group.localToWorld(lightPoint.clone()))
      wash.target.position.copy(pc).addScaledVector(normal, .02); scene.add(wash); scene.add(wash.target)
      nightLights.push({ light: wash, max: 5, glow, glowMax: 3.2 })
      const halo = new THREE.PointLight('#ffd49c', 0, 1.2, 2); halo.position.copy(wash.position).addScaledVector(normal, .05); scene.add(halo)
      nightLights.push({ light: halo, max: .5 })
      // A tall ficus in the corner to the left of the photo (as you face it), clear of both walls.
      const left = new THREE.Vector3(-normal.z, 0, normal.x) // facing the wall (−normal), this points left
      const ficus = createFloorPlant()
      const along = alongX ? (left.x > 0 ? roomBounds.max.x : roomBounds.min.x) : (left.z > 0 ? roomBounds.max.z : roomBounds.min.z)
      const fx = alongX ? along - Math.sign(left.x) * .34 : wallFace + normal.x * .32
      const fz = alongX ? wallFace + normal.z * .32 : along - Math.sign(left.z) * .34
      ficus.position.set(fx, floorY, fz); ficus.rotation.y = .8; scene.add(ficus)
      ficus.updateMatrixWorld(true)
      const pot = ficus.getObjectByName('ficus-pot'); if (pot) meshColliders.push(pot) // can't walk through it
    }
    // LED mood strips under both wall shelves, washing the wall below with warm light.
    RectAreaLightUniformsLib.init()
    for (const shelfName of ['Cube.027', 'Cube.028']) {
      const shelf = find(shelfName); if (!shelf) continue
      const sb = new THREE.Box3().setFromObject(shelf), sc = sb.getCenter(new THREE.Vector3()), size = sb.getSize(new THREE.Vector3())
      const alongZ = size.z > size.x, length = (alongZ ? size.z : size.x) * .97
      const roomMid = roomBounds.getCenter(new THREE.Vector3())
      // the shelf's front edge is the side facing the room
      const front = alongZ ? (roomMid.x > sc.x ? sb.max.x : sb.min.x) : (roomMid.z > sc.z ? sb.max.z : sb.min.z)
      const back = alongZ ? (roomMid.x > sc.x ? sb.min.x : sb.max.x) : (roomMid.z > sc.z ? sb.min.z : sb.max.z)
      const { strip, glow } = createLedStrip(length)
      const inset = (front - back) * .1
      strip.position.set(alongZ ? front - inset : sc.x, sb.min.y - .003, alongZ ? sc.z : front - inset)
      if (!alongZ) strip.rotation.y = Math.PI / 2
      scene.add(strip)
      const holder = new THREE.Group(); holder.position.set(alongZ ? (front + back) / 2 : sc.x, sb.min.y - .006, alongZ ? sc.z : (front + back) / 2)
      if (alongZ) holder.rotation.y = Math.PI / 2
      const area = new THREE.RectAreaLight('#ffd29a', 0, length, Math.abs(front - back) * .8)
      area.rotation.x = -Math.PI / 2; holder.add(area); scene.add(holder)
      moodLights.push({ light: area, max: 7, glow, glowMax: 2.6 })
    }
    // Disco: ceiling cove strips along both long walls (pink → orange), each with a glow painted on the ceiling
    {
      const rb = roomBounds, mid = rb.getCenter(new THREE.Vector3()), size = rb.getSize(new THREE.Vector3())
      const long = size.z > size.x
      const gc = document.createElement('canvas'); gc.width = 4; gc.height = 64
      const gx = gc.getContext('2d'), grad = gx.createLinearGradient(0, 0, 0, 64)
      grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.35, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)')
      gx.fillStyle = grad; gx.fillRect(0, 0, 4, 64)
      const glowTex = new THREE.CanvasTexture(gc)
      ;[-1, 1].forEach((side, i) => {
        const len = (long ? size.z : size.x) * .94, y = ceilingSurfaceY - .035
        const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ff4fd8', emissiveIntensity: 0, roughness: .5 })
        const strip = new THREE.Mesh(new THREE.BoxGeometry(long ? .018 : len, .014, long ? len : .018), mat)
        const edge = long ? (side < 0 ? rb.min.x + .07 : rb.max.x - .07) : (side < 0 ? rb.min.z + .07 : rb.max.z - .07)
        if (long) strip.position.set(edge, y, mid.z); else strip.position.set(mid.x, y, edge)
        strip.visible = false; scene.add(strip)
        // the glow: a plane just under the ceiling, bright at the wall and fading into the room
        const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#ff4fd8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
        const glowW = .9, plane = new THREE.Mesh(new THREE.PlaneGeometry(len, glowW), glowMat)
        plane.rotation.x = Math.PI / 2 // face down
        if (long) { plane.rotation.z = side < 0 ? -Math.PI / 2 : Math.PI / 2; plane.position.set(edge - side * glowW / 2, ceilingSurfaceY - .004, mid.z) }
        else { plane.rotation.z = side < 0 ? Math.PI : 0; plane.position.set(mid.x, ceilingSurfaceY - .004, edge - side * glowW / 2) }
        plane.visible = false; scene.add(plane)
        coveLights.push({ strip, glow: mat, plane, glowMat, off: i * 2.4, h: i ? 1.0 : .9 })
      })
    }
    // The short book at the far end of the lower wall shelf floats 5 cm above the shelf and sinks into the
    // window wall; there's no room to stand it beside the others, so it goes (both its meshes).
    for (const n of ['Line028', 'Object026']) { const m = find(n); if (m) m.visible = false }
    // Fill both wall shelves with books and box files, around what's already on them
    // (storage boxes, book stacks, magazines) and stopping at the window wall.
    {
      const shelves = ['Cube.027', 'Cube.028'].map(find).filter(Boolean).map((o) => ({ o, box: new THREE.Box3().setFromObject(o) })).sort((p, q) => p.box.min.y - q.box.min.y)
      const windowWall = find('room 1'), wallBox = windowWall ? new THREE.Box3().setFromObject(windowWall) : null
      const roomMid = roomBounds.getCenter(new THREE.Vector3()), tmp = new THREE.Box3()
      shelves.forEach(({ o, box }, idx) => {
        const size = box.getSize(new THREE.Vector3()), alongZ = size.z > size.x
        const lo = alongZ ? box.min.z : box.min.x, hi = alongZ ? box.max.z : box.max.x
        const towardRoom = alongZ ? roomMid.x > box.getCenter(new THREE.Vector3()).x : roomMid.z > box.getCenter(new THREE.Vector3()).z
        const back = alongZ ? (towardRoom ? box.min.x : box.max.x) : (towardRoom ? box.min.z : box.max.z)
        const front = alongZ ? (towardRoom ? box.max.x : box.min.x) : (towardRoom ? box.max.z : box.min.z)
        let from = lo, to = hi
        // don't run into the thick window wall
        if (wallBox && alongZ) { if (wallBox.max.z > from && wallBox.max.z < to && wallBox.getCenter(new THREE.Vector3()).z < box.getCenter(new THREE.Vector3()).z) from = wallBox.max.z + .02 }
        const occupied = []
        model.traverse((m) => {
          if (!m.isMesh || !m.visible || m === o) return
          tmp.setFromObject(m)
          const onTop = tmp.min.y > box.max.y - .03 && tmp.min.y < box.max.y + .06 && tmp.max.y - tmp.min.y < .6
          const overlaps = alongZ ? (tmp.max.x > box.min.x && tmp.min.x < box.max.x && tmp.max.z > lo && tmp.min.z < hi)
                                  : (tmp.max.z > box.min.z && tmp.min.z < box.max.z && tmp.max.x > lo && tmp.min.x < hi)
          if (onTop && overlaps) occupied.push(alongZ ? [tmp.min.z - .03, tmp.max.z + .03] : [tmp.min.x - .03, tmp.max.x + .03])
        })
        const above = shelves[idx + 1]
        const maxHeight = above ? Math.min(.36, above.box.min.y - box.max.y - .03) : .33
        scene.add(createShelfContents({ top: box.max.y, back, front, from, to, alongZ, maxHeight, occupied, seed: idx + 3 }))
      })
    }
    // Replace the protea arrangement on the desk with a bonsai in a shallow glazed pot.
    const vase = find('Clay_Vase_01')
    if (vase) {
      const vb = new THREE.Box3().setFromObject(vase), vc = vb.getCenter(new THREE.Vector3())
      for (const n of ['Clay_Vase_01', 'Protea_1', 'Protea_002', 'BabyBreaths_01a', 'BabyBreaths_01a.001', 'BabyBreaths_01b', 'Gum_branch_01', 'Gum_branch_02']) { const o = find(n); if (o) o.visible = false }
      const bonsai = createBonsai()
      bonsai.position.set(vc.x, vb.min.y, vc.z); bonsai.rotation.y = Math.PI / 2 + .3
      scene.add(bonsai)
    }
    // Two shih tzus on the window-seat cushion (white, and Bruno in dark brown), away from the pillows,
    // facing into the room.
    {
      let cushion = null; const pillows = []
      model.traverse((o) => { if (!o.isMesh) return; const n = (o.material?.name || '').toLowerCase(); if (n === 'cushion') cushion = o; else if (n === 'pillow 1' || n === 'pillow 2') pillows.push(o) })
      if (cushion) {
        // nudge the front (yellow) pillow a little further onto the grey one, to make room for both dogs
        // (it sits in front of the back pillow, toward the room, rather than through it); the back pillow is orange
        for (const pl of pillows) {
          const nm = (pl.material?.name || '').toLowerCase()
          if (nm === 'pillow 1') { pl.material = pl.material.clone(); pl.material.color.set(pl.material.map ? '#f0a060' : '#d9773a') }
          if (nm !== 'pillow 2') continue
          const w = pl.getWorldPosition(new THREE.Vector3()); w.x -= .1; w.z += .13
          pl.parent.updateWorldMatrix(true, false); pl.position.copy(pl.parent.worldToLocal(w)); pl.updateMatrixWorld(true)
        }
        const cb = new THREE.Box3().setFromObject(cushion), cc = cb.getCenter(new THREE.Vector3()), mid = roomBounds.getCenter(new THREE.Vector3())
        const alongX = cb.max.x - cb.min.x > cb.max.z - cb.min.z
        const inward = alongX ? new THREE.Vector3(0, 0, Math.sign(mid.z - cc.z)) : new THREE.Vector3(Math.sign(mid.x - cc.x), 0, 0)
        const along = new THREE.Vector3(inward.z, 0, -inward.x), half = (alongX ? cb.max.x - cb.min.x : cb.max.z - cb.min.z) / 2
        // the pillows' side of the seat; the dogs go on the other half
        let side = 1
        if (pillows.length) { const pc = new THREE.Box3(); pillows.forEach((o) => pc.expandByObject(o)); side = -Math.sign(pc.getCenter(new THREE.Vector3()).sub(cc).dot(along)) || 1 }
        const depth = (alongX ? cb.max.z - cb.min.z : cb.max.x - cb.min.x)
        // drop each dog onto the cushion's top surface there
        const seatY = (x, z) => { const hit = new THREE.Raycaster(new THREE.Vector3(x, cb.max.y + .5, z), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(cushion, true)[0]; return hit ? hit.point.y : cb.max.y }
        const face = Math.atan2(inward.x, inward.z)
        // where each dog sits (known now, so the petting spot exists before the model arrives)
        const seats = [
          { name: 'Rio', at: .1, back: .03, turn: -.1, coat: DOG_COATS.white, height: .4 },
          { name: 'Bruno', at: .66, back: -.02, turn: -.16, coat: DOG_COATS.bruno, height: .43 },
        ].map((d) => { const p = cc.clone().addScaledVector(along, side * d.at * half).addScaledVector(inward, d.back * depth); p.y = seatY(p.x, p.z) - .003; return { ...d, p } })
        petGroup = new THREE.Group(); petGroup.name = 'pets'; scene.add(petGroup)
        // their plush duck on the cushion in front of them
        {
          const duck = createPlushDuck(), dp = seats[0].p.clone().add(seats[1].p).multiplyScalar(.5).addScaledVector(inward, depth * .34).addScaledVector(along, side * .02 * half)
          duck.position.set(dp.x, seatY(dp.x, dp.z) - .004, dp.z); duck.rotation.y = face - side * .25; duck.scale.setScalar(1.15); scene.add(duck)
        }
        petSpot = seats[0].p.clone().add(seats[1].p).multiplyScalar(.5).add(new THREE.Vector3(0, .22, 0))
        // the sculpted dog loads on its own (≈320 KB); both dogs share its shape, painted differently
        const dogLoader = new GLTFLoader(); dogLoader.setMeshoptDecoder(MeshoptDecoder)
        dogLoader.load('/models/shih-tzu.glb?v=5', (gltf) => {
          let src = null; gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o })
          if (src) buildDogs(src)
          dogsPending = false
        }, undefined, () => { dogsPending = false })
        const buildDogs = (src) => {
          for (const s of seats) {
            const d = createShihTzu(src, { coat: s.coat, height: s.height, frost: s.coat === DOG_COATS.bruno ? '#7a5a40' : null }); d.name = s.name
            d.position.copy(s.p); d.rotation.y = face + side * s.turn
            petGroup.add(d)
            // keep every paw on the cushion: if the dog pokes past its ends (the side wall) or its back edge
            // (the window), slide it back in with a little margin
            d.updateMatrixWorld(true)
            const db = new THREE.Box3().setFromObject(d), m = .025
            const dx = Math.max(0, cb.min.x + m - db.min.x) - Math.max(0, db.max.x - (cb.max.x - m))
            const dz = Math.max(0, cb.min.z + m - db.min.z) - Math.max(0, db.max.z - (cb.max.z - m))
            if (dx || dz) { d.position.x += dx; d.position.z += dz; d.position.y = seatY(d.position.x, d.position.z) - .003 }
            d.userData.base = { y: d.position.y, ry: d.rotation.y, h: s.height }
          }
        }
      }
    }
    // Replace the vase of white roses with a potted pothos on a wooden tray.
    if (roses && cabinet) {
      const rb = new THREE.Box3().setFromObject(roses), cb = new THREE.Box3().setFromObject(cabinet)
      roses.visible = false
      const plant = createPlant()
      // a little further toward the cabinet's end by the almirah, out of the way of the speaker
      const toEnd = Math.sign((rb.min.z + rb.max.z) / 2 - (cb.min.z + cb.max.z) / 2) || 1
      plant.position.set((cb.min.x + cb.max.x) / 2, cb.max.y, (rb.min.z + rb.max.z) / 2 + toEnd * .25); plant.rotation.y = .5
      scene.add(plant)
    }

    // Light switch beside the door: charcoal plate, black rockers.
    for (const [n, color] of [['Cube.018', '#3b3d41'], ['Cube.023', '#17181a'], ['Cube.024', '#17181a']]) {
      const o = find(n); if (!o) continue
      o.material = o.material.clone(); o.material.color.set(color); o.material.roughness = .5; o.material.map = null; o.material.needsUpdate = true
    }
    // Cabinet top by the photo frame: an open book, a model airliner, and a camera where the
    // single green book used to lie.
    let cameraSpot = null
    {
      const stack = find('Line023'), single = find('Line040.001')
      // The four things you can open along this cabinet (camera, book, speaker, and the files on the shelf above
      // the plant) sit about 0.8 m apart so their cues never crowd each other: the files can't move, so the book
      // stack (with the open book and plane placed from it) and the camera step back toward the window end.
      const roseAt = find('white rose') ? worldPos(find('white rose')) : null
      const awayFromFiles = roseAt && stack ? -Math.sign(roseAt.z - worldPos(stack).z) || -1 : -1
      const nudgeZ = (o, dz) => { if (!o) return; const w = o.getWorldPosition(new THREE.Vector3()); w.z += dz; o.position.copy(o.parent.worldToLocal(w)); o.updateMatrixWorld(true) }
      // (the books sit left of where the model had them, toward the almirah, keeping the camera end of the cabinet clear)
      for (const n of ['Line023', 'Line024', 'Line025', 'Line026', 'Line027', 'Object021', 'Object022', 'Object023', 'Object024', 'Object025']) nudgeZ(find(n), -awayFromFiles * .04)
      // the bottom book of the stack was the same pale tone as the cabinet top: a deep red cover instead
      const bottomBook = find('Line025')
      const redCover = (m) => { const c = m.clone(); c.map = null; c.color.set('#a3352b'); c.roughness = .7; c.needsUpdate = true; return c }
      if (bottomBook?.isMesh) bottomBook.material = Array.isArray(bottomBook.material) ? bottomBook.material.map(redCover) : redCover(bottomBook.material)
      // the stack's page edges: plain paper white, like the books on the shelves (the model used a streaky texture)
      const stackPages = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: .92, metalness: 0 })
      for (const n of ['Object021', 'Object022', 'Object023', 'Object024', 'Object025']) { const o = find(n); if (o?.isMesh) o.material = Array.isArray(o.material) ? o.material.map(() => stackPages) : stackPages }
      if (stack) {
        const sb = new THREE.Box3().setFromObject(stack), cab = find('Cube.008')
        const top = cab ? new THREE.Box3().setFromObject(cab).max.y : sb.min.y // cabinet top (the stack's own base sits higher)
        const sc = sb.getCenter(new THREE.Vector3())
        // the cabinet runs along Z against the wall at −X (or the mirror of that)
        const intoRoom = Math.sign(roomBounds.getCenter(new THREE.Vector3()).x - sc.x) || 1
        const book = createOpenBook()
        book.position.set(sc.x + intoRoom * .03, top, sb.max.z + .19)
        book.rotation.y = intoRoom > 0 ? Math.PI / 2 : -Math.PI / 2 // top of the pages toward the wall
        scene.add(book); meshColliders.push(book.children[0])
        const plane = createModelAirplane()
        plane.position.set(sc.x - intoRoom * .02, top, sb.max.z + .55); plane.rotation.y = intoRoom > 0 ? Math.PI / 2 - .5 : -Math.PI / 2 + .5
        scene.add(plane)
      }
      if (single) {
        const gb = new THREE.Box3().setFromObject(single), gc = gb.getCenter(new THREE.Vector3())
        for (const n of ['Line040.001', 'Object038.001']) { const o = find(n); if (o) o.visible = false }
        cameraSpot = new THREE.Vector3(gc.x, gb.min.y, gc.z - awayFromFiles * .165) // out of the corner by the globe, ~0.8 m from the book
        // a compact black digital camera, lens pointing straight out at whoever is looking
        const camModel = createDigitalCamera()
        camModel.position.copy(cameraSpot)
        camModel.rotation.y = Math.sign(roomBounds.getCenter(new THREE.Vector3()).x - cameraSpot.x) >= 0 ? Math.PI / 2 : -Math.PI / 2
        scene.add(camModel)
      }
      // table lamp in the corner at the window end of this cabinet
      const top = find('Cube.008')
      if (top) {
        const tb = new THREE.Box3().setFromObject(top)
        const wallX = Math.abs(tb.min.x - roomBounds.min.x) < Math.abs(tb.max.x - roomBounds.max.x) ? tb.min.x + .13 : tb.max.x - .13
        const towardEnd = Math.abs(tb.min.z - roomBounds.min.z) < Math.abs(tb.max.z - roomBounds.max.z) ? -1 : 1
        // the cabinet runs into the wall, so find where the wall actually is above the top
        const probe = new THREE.Raycaster(new THREE.Vector3((tb.min.x + tb.max.x) / 2, tb.max.y + .15, cameraSpot ? cameraSpot.z : (tb.min.z + tb.max.z) / 2), new THREE.Vector3(0, 0, towardEnd), 0, 6)
        const wallHit = probe.intersectObject(model, true).find((h) => h.object.visible)
        const endZ = (wallHit ? wallHit.point.z : (towardEnd < 0 ? tb.min.z : tb.max.z)) - towardEnd * .14
        // a desk globe in the corner, Africa / the Indian Ocean turned toward the room
        const globe = createGlobe()
        globe.position.set(wallX + (wallX < (tb.min.x + tb.max.x) / 2 ? .01 : -.01), tb.max.y, endZ - towardEnd * .01)
        globe.rotation.y = wallX < (tb.min.x + tb.max.x) / 2 ? Math.PI / 2 : -Math.PI / 2 // axis leans sideways as seen from the room
        const ball = globe.getObjectByName('globe-ball'); if (ball) ball.rotation.y = -Math.PI / 2
        scene.add(globe)
        // a small backlit pegboard on the wall between the photo frame and the globe: the three event IDs on wire
        // hooks, plus enamel pins of things I like (decoration only: no cue, nothing to open, not a collider)
        let photoMesh = null; model.traverse((o) => { if (o.isMesh && o.material?.name === 'photos') photoMesh = o })
        if (photoMesh) {
          const pb = new THREE.Box3().setFromObject(photoMesh), gb = new THREE.Box3().setFromObject(globe)
          const pz = (pb.min.z + pb.max.z) / 2, gz = (gb.min.z + gb.max.z) / 2
          const lo = gz < pz ? gb.max.z : pb.max.z, hi = gz < pz ? pb.min.z : gb.min.z
          const roomC = roomBounds.getCenter(new THREE.Vector3()), wallDir = Math.sign(((pb.min.x + pb.max.x) / 2) - roomC.x) || -1
          const surface = gb.min.y // the cabinet top the globe and photo stand on
          const W = Math.min(.82, (hi - lo) - .12), H = .5, cy = surface + .13 + H / 2 // board bottom 13 cm above the top
          // the board turns to face the room, so its +x is always the visitor's right: IDs read black, purple, white
          const cardH = .2, drop = .1, hookY = H / 2 - .045
          const X = (v) => v
          const badges = [
            { x: X(-.25), y: hookY, card: '/decor/id-riviera26.png?v=2', cardAspect: 1343 / 2048, strap: '/decor/strap-black.jpg', strapRatio: 934 / 64, tilt: .02 },
            { x: X(-.07), y: hookY, card: '/decor/id-riviera25.jpg?v=2', cardAspect: 1343 / 2048, strap: '/decor/strap-purple.jpg', strapRatio: 1727 / 64, tilt: -.015 },
            { x: X(.11), y: hookY, card: '/decor/id-organizer.jpg?v=2', cardAspect: 1433 / 2048, strapColor: '#f6f5f1', tilt: .01 },
          ].map((b) => ({ ...b, cardH, drop }))
          const pins = [
            { kind: 'camera', x: X(-.16), y: .17 }, { kind: 'game', x: X(.02), y: .17, rot: .2 },
            { kind: 'music', x: X(.26), y: .17 }, { kind: 'paw', x: X(.33), y: .07, rot: -.25 },
            { kind: 'code', x: X(.26), y: -.03 }, { kind: 'pen', x: X(.33), y: -.13, rot: .3 },
            { kind: 'plane', x: X(.24), y: -.19, rot: -.4 }, { kind: 'heart', x: X(-.345), y: .17, r: .022 },
          ]
          const board = createPinboard({ width: W, height: H, badges, pins, maxAniso: renderer.capabilities.getMaxAnisotropy() })
          const z = (lo + hi) / 2, wallRay = new THREE.Raycaster(new THREE.Vector3(roomC.x, cy, z), new THREE.Vector3(wallDir, 0, 0), 0, 6)
          const hit = wallRay.intersectObject(model, true).find((h) => h.object.visible)
          board.position.set((hit ? hit.point.x : (wallDir < 0 ? roomBounds.min.x : roomBounds.max.x)) - wallDir * .001, cy, z)
          board.rotation.y = wallDir < 0 ? Math.PI / 2 : -Math.PI / 2 // +z (out of the wall) faces the room
          scene.add(board)
        }
        // the standing photo frame moves with the books, so it still stands just behind the open book
        for (const o of [find('photoframe'), find('Cube002')]) nudgeZ(o, -awayFromFiles * .32)
        // a few instant prints scattered between the camera and the lamp
        if (cameraSpot) {
          const intoRoom = Math.sign(roomBounds.getCenter(new THREE.Vector3()).x - cameraSpot.x) || 1
          const face = intoRoom > 0 ? Math.PI / 2 : -Math.PI / 2 // bottom margin toward the room
          ;[[.13, .015, .25], [.2, -.03, -.35], [.165, .045, .05]].forEach(([dz, dx, rot], i) => {
            const p = createPolaroid(i)
            p.position.set(cameraSpot.x + intoRoom * dx, cameraSpot.y + .0004 + i * .0011, cameraSpot.z + towardEnd * dz)
            p.rotation.y = face + rot
            scene.add(p)
          })
        }
      }
    }
    // The desk chair: tucked a little further in under the desk so there's room to walk round it
    {
      const parts = ['bottom frame', 'leggy', 'metal frame', 'leather'].map(find).filter(Boolean), imacNode = find('Apple iMac 27 - display')
      if (parts.length && imacNode) {
        const cb = new THREE.Box3(); parts.forEach((o) => cb.expandByObject(o))
        const dir = Math.sign(imacNode.getWorldPosition(new THREE.Vector3()).x - cb.getCenter(new THREE.Vector3()).x) || 1
        const shift = new THREE.Vector3(dir * .2, 0, 0), w = new THREE.Vector3()
        for (const o of parts) { o.getWorldPosition(w).add(shift); o.parent.updateWorldMatrix(true, false); o.position.copy(o.parent.worldToLocal(w)); o.updateMatrixWorld(true) }
      }
    }
    // A second under-desk cabinet beside the first: one door as wide as the drawer above it (so its top is flush
    // with the drawer front), with a copy of the original handle
    {
      const door = find('Cube020'), handle = find('handle003'), drawer = find('Cube007')
      if (door && handle && drawer) {
        const db = new THREE.Box3().setFromObject(door), rb = new THREE.Box3().setFromObject(drawer), gap = .004
        const topY = rb.min.y - .006, h = topY - db.min.y, mat = door.material
        // the drawer sits on the far side of the original door (lower z here); the new doors fill the span under it
        const dir = Math.sign(rb.getCenter(new THREE.Vector3()).z - db.getCenter(new THREE.Vector3()).z) || -1
        const zA = dir < 0 ? db.min.z - gap : db.max.z + gap // next to the original door
        const zB = dir < 0 ? rb.min.z : rb.max.z // the drawer's far end: the cabinet's open side
        const span = Math.abs(zB - zA), w = span, lo = Math.min(zA, zB)
        const hb = new THREE.Box3().setFromObject(handle), hc = hb.getCenter(new THREE.Vector3())
        const handleOff = Math.min(hc.z - db.min.z, db.max.z - hc.z) // the handle's distance from its door edge
        const targetY = Math.min(hc.y, db.min.y + h * .62)
        for (let i = 0; i < 1; i++) { // one door, the full width of the drawer above it
          const z0 = lo + i * (w + gap), z1 = z0 + w
          const d = new THREE.Mesh(new THREE.BoxGeometry(db.max.x - db.min.x, h, w), mat)
          d.position.set((db.min.x + db.max.x) / 2, db.min.y + h / 2, (z0 + z1) / 2); d.castShadow = d.receiveShadow = true
          d.name = i ? 'desk-cabinet-2b' : 'desk-cabinet-2'; scene.add(d)
          // handle: on each door's lower-z edge, like the original
          const h2 = handle.clone(); h2.material = handle.material; handle.parent.add(h2); h2.updateMatrixWorld(true)
          const w0 = new THREE.Vector3(); h2.getWorldPosition(w0)
          h2.position.copy(h2.parent.worldToLocal(w0.add(new THREE.Vector3(0, targetY - hc.y, z0 + handleOff - hc.z)))); h2.updateMatrixWorld(true)
        }
        // carcass: the side panel on the open (knee-space) side, from the door fronts to the wall and down to the
        // floor, and a plywood toe-kick under the doors that ends inside it
        const zSide = dir < 0 ? lo : lo + span, inward = dir < 0 ? 1 : -1
        const back = db.max.x + .65, front = db.min.x, depth = back - front, full = h + (db.min.y - floorY)
        const side = new THREE.Mesh(new THREE.BoxGeometry(depth, full, .018), mat)
        side.position.set(front + depth / 2, floorY + full / 2, zSide + inward * .009); side.castShadow = side.receiveShadow = true; scene.add(side)
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(.018, db.min.y - floorY, span - .018), mat)
        plinth.position.set(db.max.x + .02, floorY + (db.min.y - floorY) / 2, lo + span / 2 + inward * .009); plinth.receiveShadow = true; scene.add(plinth)
      }
    }
    // A welcome mat inside the door, beside the potted ficus, its lettering facing into the room
    {
      const doorObj = find('Door'), pot = scene.getObjectByName('ficus-pot') || find('ficus-pot')
      if (doorObj) {
        const dbx = new THREE.Box3().setFromObject(doorObj), wm = createWelcomeMat()
        const intoRoom = Math.sign(((roomBounds.min.x + roomBounds.max.x) / 2) - dbx.getCenter(new THREE.Vector3()).x) || -1
        const potB = pot ? new THREE.Box3().setFromObject(pot) : null
        const zFar = potB ? potB.min.z - .04 : dbx.max.z, zNear = dbx.min.z + .03, zc = Math.min((zNear + zFar) / 2, dbx.max.z - .3)
        const faceX = intoRoom < 0 ? dbx.min.x : dbx.max.x
        wm.position.set(faceX + intoRoom * (.18 + .01), floorY + .0005, zc)
        wm.rotation.y = intoRoom < 0 ? -Math.PI / 2 : Math.PI / 2 // its long side along the door, WELCOME read from the room
        scene.add(wm)
      }
    }
    // PAPER TOSS: a wastepaper bin beside the ficus (on the side away from the door), and five crumpled sheets of
    // paper beside the book stack on the cabinet. No cue: it's for whoever finds it.
    {
      const pot = scene.getObjectByName('ficus-pot'), doorObj = find('Door'), stack = find('Line023'), cab = find('Cube.008')
      if (pot) {
        const pb = new THREE.Box3().setFromObject(pot), pc = pb.getCenter(new THREE.Vector3()), pr = Math.max(pb.max.x - pb.min.x, pb.max.z - pb.min.z) / 2
        const doorC = doorObj ? new THREE.Box3().setFromObject(doorObj).getCenter(new THREE.Vector3()) : null
        const doorBox = doorObj ? new THREE.Box3().setFromObject(doorObj).expandByScalar(.35) : null
        const d = pr + .06 + BIN.rTop, inset = BIN.rTop + .05
        let best = null
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = pc.x + dx * d, z = pc.z + dz * d
          if (x < roomBounds.min.x + inset || x > roomBounds.max.x - inset || z < roomBounds.min.z + inset || z > roomBounds.max.z - inset) continue
          if (doorBox && doorBox.containsPoint(new THREE.Vector3(x, doorBox.min.y + .1, z))) continue
          const away = doorC ? Math.hypot(x - doorC.x, z - doorC.z) : 0
          if (!best || away > best.away) best = { x, z, away }
        }
        if (best) {
          // set back against the nearest wall (not the pot's side), out of the way
          let slide = null
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (Math.sign(pc.x - best.x) === dx && dx || Math.sign(pc.z - best.z) === dz && dz) continue
            const h = new THREE.Raycaster(new THREE.Vector3(best.x, floorY + .5, best.z), new THREE.Vector3(dx, 0, dz), 0, .5).intersectObject(model, true).find((x) => x.object.visible)
            if (h && h.distance > BIN.rTop + .03 && (!slide || h.distance < slide.d)) slide = { d: h.distance, dx, dz }
          }
          if (slide) { best.x += slide.dx * (slide.d - BIN.rTop - .035); best.z += slide.dz * (slide.d - BIN.rTop - .035) }
          paperBin = createWasteBin(); paperBin.position.set(best.x, floorY, best.z); scene.add(paperBin)
          paperBin.updateMatrixWorld(true); meshColliders.push(paperBin.userData.walk) // can't walk through it
        }
      }
      if (stack && cab) {
        const sb = new THREE.Box3().setFromObject(stack), top = new THREE.Box3().setFromObject(cab).max.y, cb = new THREE.Box3().setFromObject(cab)
        // one neat row tucked against the side of the stack (away from the open book), leaving a clear gap before the
        // desk camera further along
        const x0 = Math.max(sb.min.x, cb.min.x) + .07, x1 = Math.min(sb.max.x, cb.max.x) - .045
        // a loose scatter, not a row: four on the cabinet beside the stack (still clear of the desk camera), one tossed
        // on top of the stack
        const lerp = (u) => x0 + (x1 - x0) * u
        const spots = [[lerp(.04), -.03], [lerp(.33), -.004], [lerp(.58), -.042], [lerp(.95), -.012], [lerp(.42), 'top']]
        spots.forEach(([x, jz], i) => {
          const b = createPaperBall(i + 1)
          const z = jz === 'top' ? sb.min.z + (sb.max.z - sb.min.z) * .3 : sb.min.z - PAPER.r - .012 + jz
          // sit it on whatever is actually under that spot (the cabinet top, normally)
          const hit = new THREE.Raycaster(new THREE.Vector3(x, top + .5, z), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(model, true).find((h) => h.object.visible)
          const y = (hit ? hit.point.y : top) + PAPER.r * .82
          b.position.set(x, y, z); b.rotation.set(i * 1.3, i * 2.1, i * .7); scene.add(b)
          // a bigger, invisible catch area (layer 5, so no other ray sees it) makes it easy to pick up, even with a finger
          const grab = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), new THREE.MeshBasicMaterial()); grab.visible = false; grab.layers.set(5); b.add(grab)
          paperBalls.push({ mesh: b, grab, rest: { pos: b.position.clone(), quat: b.quaternion.clone() }, mode: 'rest', vel: new THREE.Vector3(), spin: new THREE.Vector3(), t: 0 })
        })
      }
    }
    // A pen stand on the desk just beside the iMac, on the bonsai side, toward the wall
    {
      const imacN = find('Apple iMac 27 - display'), top = find('Cube001'), bonsaiObj = scene.getObjectByName('bonsai')
      if (imacN && top) {
        const ib = new THREE.Box3().setFromObject(imacN), tb = new THREE.Box3().setFromObject(top), stand = createPenStand()
        const bz = bonsaiObj ? new THREE.Box3().setFromObject(bonsaiObj).max.z : ib.min.z - .3
        const toBonsai = Math.sign(bz - ib.getCenter(new THREE.Vector3()).z) || -1
        const edge = toBonsai < 0 ? ib.min.z : ib.max.z
        stand.position.set(Math.min(tb.max.x - .09, ib.getCenter(new THREE.Vector3()).x + .03), tb.max.y, edge + toBonsai * .1)
        stand.rotation.y = .6; scene.add(stand)
      }
    }
    // A black backpack standing at the lamp end of the desk, its back to the wall, past the lamp
    {
      const top = find('Cube001'), lampObj = find('lamp')
      if (top) {
        const tb = new THREE.Box3().setFromObject(top), bag = createBackpack()
        const lampEnd = lampObj ? new THREE.Box3().setFromObject(lampObj).max.z : tb.max.z - .4
        bag.position.set(tb.max.x - .135, tb.max.y, Math.min(tb.max.z - .17, (lampEnd + tb.max.z) / 2 + .02))
        bag.rotation.y = -Math.PI / 2 - .3 // front toward the room, turned a touch toward the chair
        scene.add(bag)
      }
    }
    // the almirah is a deep box: only its panels would block, leaving a hollow inside you could end up walking
    // around in, so its whole footprint is solid
    const almirah = find('cardboard'); if (almirah) almirah.userData.solidFootprint = true
    grid = buildCollisionGrid(meshColliders, roomBounds, floorY)
    const imac = find('Apple iMac 27 - display')
    if (imac) { const p = imac.getWorldPosition(new THREE.Vector3()); computer = { x: p.x, z: p.z } }
    // Achievements: framed certificates on the wall above the iMac
    let achievementsWall = null
    if (imac) {
      const ib = new THREE.Box3().setFromObject(imac), ic = ib.getCenter(new THREE.Vector3())
      const toWall = new THREE.Vector3(ic.x - roomBounds.getCenter(new THREE.Vector3()).x, 0, 0).normalize()
      const probe = new THREE.Raycaster(new THREE.Vector3(ic.x, ib.max.y + .3, ic.z), toWall, 0, 2)
      const hit = probe.intersectObject(model, true).find((h) => h.object.visible)
      if (hit) {
        const wall = createCertificateWall({ certs: ACHIEVEMENTS })
        const n = toWall.clone().negate()
        wall.position.set(hit.point.x + n.x * .004, ib.max.y + .1 + wall.userData.size.h / 2 + .06, ic.z)
        wall.lookAt(wall.position.clone().add(n))
        scene.add(wall); achievementsWall = wall
        // the interlocking car shelf on the same wall, toward the door, level with the certificates
        {
          const shelf = createCubeShelf({ wood: find('Cube.027')?.material || find('Cube001')?.material }), along = new THREE.Vector3(0, 1, 0).cross(n).normalize(), sz = shelf.userData.size
          shelf.position.copy(wall.position).addScaledVector(along, wall.userData.size.w / 2 + .28).addScaledVector(n, -.002)
          shelf.position.y = wall.position.y - sz.h / 2 + .03
          shelf.lookAt(shelf.position.clone().add(n)); scene.add(shelf)
          // its LEDs work like the long wall shelves': dim by day, full when the lamps come on; the two big
          // boxes also get a real light shining down onto what's inside
          shelf.userData.lights.forEach((l, k) => {
            if (k === 1 || k === 2) {
              const area = new THREE.RectAreaLight('#ffd29a', 0, l.w, l.d); area.position.set(l.x, l.y, l.z); area.rotation.x = -Math.PI / 2; shelf.add(area)
              moodLights.push({ light: area, max: 5, glow: shelf.userData.glow, glowMax: 2.6 })
            }
          })
        }
        // a picture light over the cluster, like the one above the beach print
        const { group: pl, glow: plGlow, lightPoint: plPoint } = createPictureLight(.95)
        pl.quaternion.copy(wall.quaternion); pl.position.copy(wall.position).add(new THREE.Vector3(0, wall.userData.size.h / 2 + .09, 0))
        scene.add(pl); pl.updateMatrixWorld(true)
        const wash = new THREE.SpotLight('#ffd49c', 0, 2.4, .75, .75, 1.5)
        wash.position.copy(pl.localToWorld(plPoint.clone()))
        wash.target.position.copy(wall.position).addScaledVector(n, .02); scene.add(wash); scene.add(wash.target)
        nightLights.push({ light: wash, max: 5, glow: plGlow, glowMax: 3.2 })
        const halo = new THREE.PointLight('#ffd49c', 0, 1.2, 2); halo.position.copy(wash.position).addScaledVector(n, .05); scene.add(halo)
        nightLights.push({ light: halo, max: .5 })
      }
    }
    // Rio and Bruno's food bowls: on the floor in the corner at the window end of the desk, against that
    // end wall, one behind the other — the first just peeking out from under the desk, so both show
    if (imac) {
      const ib = new THREE.Box3().setFromObject(imac), ic = ib.getCenter(new THREE.Vector3()), mid = roomBounds.getCenter(new THREE.Vector3())
      const toWall = new THREE.Vector3(Math.sign(ic.x - mid.x), 0, 0), win = find('Window')
      const toWin = win ? Math.sign(new THREE.Box3().setFromObject(win).getCenter(new THREE.Vector3()).z - ic.z) || 1 : 1
      const fy = floorY + .036 // the oak floor overlay
      const hitAlong = (from, dir) => new THREE.Raycaster(from, dir, 0, 4).intersectObject(model, true).find((h) => h.object.visible)
      // the side wall behind the desk, and the end wall the desk runs into
      const wallX = toWall.x > 0 ? roomBounds.max.x : roomBounds.min.x // the room's inner wall face
      const endHit = hitAlong(new THREE.Vector3(wallX - toWall.x * .25, fy + .12, ic.z), new THREE.Vector3(0, 0, toWin))
      const endZ = endHit ? endHit.point.z : ic.z + toWin * 1.2
      // the desk's front edge there: step out from the wall until a ray from above reaches the floor
      let frontX = wallX - toWall.x * .6
      for (let d = .1; d < 1.2; d += .02) {
        const x = wallX - toWall.x * d, h = new THREE.Raycaster(new THREE.Vector3(x, fy + 1.3, ic.z + toWin * .45), new THREE.Vector3(0, -1, 0), 0, 2).intersectObject(model, true).find((o) => o.object.visible)
        if (h && h.point.y < fy + .2) { frontX = x; break }
      }
      const z = endZ - toWin * .115
      ;[[0, 3], [1, 7]].forEach(([i, seed]) => {
        const bowl = createDogBowl({ seed }); bowl.position.set(frontX - toWall.x * (i * .215 - .06), fy, z); bowl.rotation.y = i * 1.3 + .4
        scene.add(bowl)
      })
    }
    // Explorable spots: what each object opens, and where to stand to use it.
    {
      const centerX=(walkBounds.min.x+walkBounds.max.x)/2
      const at=(obj)=>obj?new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()):null
      // The files: a run of box files on the shelves, away from the speaker and the book stack.
      const filesSpot=()=>{
        const files=[]; scene.traverse((m)=>{ if(m.name==='box-file') files.push(m.getWorldPosition(new THREE.Vector3())) })
        if(!files.length) return null
        const avoid=[at(scene.getObjectByName('cabinet-speaker')),at(find('Line023'))].filter(Boolean)
        const score=(p)=>avoid.reduce((sum,a)=>sum+Math.min(1.5,Math.hypot(p.x-a.x,p.z-a.z)),0)-p.y*.4
        const best=files.reduce((a,b)=>score(b)>score(a)?b:a)
        const run=files.filter((p)=>Math.abs(p.y-best.y)<.05&&p.distanceTo(best)<.45)
        const c=run.reduce((s,p)=>s.add(p),new THREE.Vector3()).divideScalar(run.length)
        // which way the shelf faces (out into the room) and how far the row runs along it, so the files only
        // count when you're standing in front of the cabinet, not beside it (in front of the almirah)
        let box=null, bd=Infinity; scene.traverse((m)=>{ if(m.name==='box-file'){ const dd=m.getWorldPosition(new THREE.Vector3()).distanceTo(c); if(dd<bd){bd=dd;box=m} } })
        const ud=box?.userData||{}
        c.userData={
          normal:ud.alongZ?new THREE.Vector3(ud.depthSign||1,0,0):new THREE.Vector3(0,0,ud.depthSign||1),
          along:ud.alongZ?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0),
          half:run.reduce((m,p)=>Math.max(m,Math.abs(ud.alongZ?p.z-c.z:p.x-c.x)),0)+.05,
        }
        return c
      }
      const spots=[
        // obj / reach: what a tap has to land on (the object itself, or within reach of the spot)
        { id:'projects', app:'projects', label:'Computer', pos:at(imac), vertical:true, obj:imac, reach:.42 },
        { id:'achievements', app:'achievements', label:'Achievements', pos:achievementsWall?achievementsWall.position.clone():null, vertical:true, viewFrom:imac?at(imac):null, obj:achievementsWall, reach:.75 },
        { id:'contact', app:'contact', label:'Phone', pos:at(scene.getObjectByName('desk-phone')), obj:scene.getObjectByName('desk-phone'), reach:.14 },
        (()=>{ const pos=filesSpot(); return { id:'resume', app:'resume', label:'Files', pos, reach:.5, front:pos?.userData } })(),
        { id:'photos', app:'photos', label:'Camera', pos:cameraSpot ? cameraSpot.clone().add(new THREE.Vector3(0,.04,0)) : null, obj:scene.getObjectByName('desk-camera'), reach:.14 },
        { id:'about', app:'about', label:'Books', pos:at(scene.getObjectByName('open-book')) || at(find('Line023')), obj:scene.getObjectByName('open-book'), reach:.2 },
        { id:'music', app:'music', label:'Speaker', pos:at(scene.getObjectByName('cabinet-speaker')), obj:scene.getObjectByName('cabinet-speaker'), reach:.14 },
        { id:'pets', app:'pets', label:'Rio & Bruno', pos:petSpot, obj:petGroup, reach:.4 },
      ]
      hotspots=spots.filter((h)=>h.pos).map((h)=>{
        // stand in the walkway about an arm's length back from the object, facing it
        const base=h.viewFrom||h.pos
        const v=nearestFree(base.x+THREE.MathUtils.clamp(centerX-base.x,-1.15,1.15),base.z+.15)
        return {...h,view:v}
      })
    }
    // Opening view: stand at the door end of the room, centred, looking straight down the
    // room toward the window (shelves on the left, desk on the right).
    const windowAt = find('Window') ? new THREE.Box3().setFromObject(find('Window')).getCenter(new THREE.Vector3()) : new THREE.Vector3(spots[3].x, 0, spots[3].z)
    const farEnd = Math.abs(walkBounds.max.z - windowAt.z) > Math.abs(walkBounds.min.z - windowAt.z) ? walkBounds.max.z - .2 : walkBounds.min.z + .2
    const start = nearestFree((roomBounds.min.x + roomBounds.max.x) / 2, farEnd)
    state.x=start.x;state.z=start.z
    state.yaw=Math.atan2(-(windowAt.x-state.x),-(windowAt.z-state.z));state.pitch=0
    if(windowNode){
      const windowBox=new THREE.Box3().setFromObject(windowNode),windowCenter=windowBox.getCenter(new THREE.Vector3())
      const inward=new THREE.Vector3(state.x-windowCenter.x,0,state.z-windowCenter.z).normalize()
      if(inward.lengthSq()<.01)inward.set(0,0,1)
      // Aim the sun through the middle of the window, slightly from the side, at ~37° elevation.
      const side=new THREE.Vector3(inward.z,0,-inward.x), sunDir=inward.clone().addScaledVector(side,.22).add(new THREE.Vector3(0,-.62,0)).normalize()
      sun.position.copy(windowCenter).addScaledVector(sunDir,-9)
      sun.target.position.copy(windowCenter).addScaledVector(sunDir,4);scene.add(sun.target)
      const sc=sun.shadow.camera; sc.left=-4.5; sc.right=4.5; sc.top=4.5; sc.bottom=-4.5; sc.near=1; sc.far=22; sc.updateProjectionMatrix()
      // Glass and the garden backdrop must not block the sun.
      windowNode.traverse((o)=>{ if(o.isMesh&&o.name!==''&&!o.geometry?.type?.startsWith('Box')) o.castShadow=false })
      const backdrop=find('background'); if(backdrop) backdrop.traverse((o)=>{ if(o.isMesh) o.castShadow=false })
      windowSun=new THREE.PointLight('#fff1d6',2.1,7,1.3);windowSun.position.set(windowCenter.x+inward.x*.45,windowCenter.y+.2,windowCenter.z+inward.z*.45);scene.add(windowSun)
    }
    handlers.onPosition?.({ x:state.x,z:state.z,minX:walkBounds.min.x,maxX:walkBounds.max.x,minZ:walkBounds.min.z,maxZ:walkBounds.max.z })
    dynLights=[]; scene.traverse((o)=>{ if(o.isPointLight||o.isSpotLight||o.isRectAreaLight)dynLights.push(o) })
    // Only report ready once every other file has arrived and been placed (dogs, photos, certificates, textures),
    // then get every material compiled and every texture onto the GPU, all behind the loading screen
    const t0 = performance.now()
    const whenAllLoaded = () => {
      if (disposed) return
      if ((pending.size > 0 || (dogsPending && petGroup)) && performance.now() - t0 < 25000) { window.setTimeout(whenAllLoaded, 60); return }
      warmAndReady()
    }
    whenAllLoaded()
  }, (xhr) => { if (xhr.total) handlers.onProgress?.(xhr.loaded / xhr.total, xhr.loaded, xhr.total) }, (error) => { console.error('Unable to load the home-office model.',error); loadError=true; handlers.onReady?.() })
  const warmAndReady = () => {
    dynLights=[]; scene.traverse((o)=>{ if(o.isPointLight||o.isSpotLight||o.isRectAreaLight)dynLights.push(o) })
    try {
      renderer.compile(scene, camera)
      scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
        for (const m of ms) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap']) if (m[k]?.isTexture) renderer.initTexture(m[k]) })
    } catch (e) { console.warn('warm-up skipped', e) }
    renderer.shadowMap.needsUpdate = true
    sceneBuilt = true; window.__sceneWarm = 0; loaderDraw = 0
    handlers.onReady?.(); if (import.meta.env.DEV && !disposed) window.__dbg = { scene, camera, state, THREE, renderer }
  }

  // Phone close-up: the camera glides down to look straight onto the phone lying on the desk.
  let focus=null, speakerObj=null, pendantsHidden=false, musicLevel=0, musicSm=0, musicOn=false, musicDim=0
  const tmpM=new THREE.Matrix4(), tmpV=new THREE.Vector3(), tmpQ=new THREE.Quaternion(), tmpSize=new THREE.Vector2()
  // Close-ups: the camera glides down to look straight onto an object lying on a surface.
  const FOCUS = {
    contact: { name: 'desk-phone', y: PHONE.T, L: PHONE.L, W: PHONE.W, rect: { w: PHONE.displayW, l: PHONE.displayL, y: PHONE.T + .0003, r: PHONE.displayR }, fill: .97 },
    about: { name: 'open-book', y: BOOK.pageY, L: BOOK.L, W: BOOK.W, rect: { w: BOOK.pagesW, l: BOOK.pagesL, y: BOOK.pageY, r: 0 }, fill: .94 },
  }
  // Speaker close-up: a three-quarter view from the room side, the speaker on the left of the screen
  // (laptop) or in the top half (phone) so the song card has the rest.
  // A glide that keeps its subject in frame: instead of sliding the position and turning the head
  // separately (which, for a small object off to the side, swings it out of view mid-way and dips the
  // camera through whatever is in between), the camera eases along a gentle upward arc while its aim point
  // travels from where you were looking to the subject.
  const aimV=new THREE.Vector3(), aimQ=new THREE.Quaternion(), aimA=new THREE.Vector3(), aimB=new THREE.Vector3(), aimF=new THREE.Vector3()
  const aimPath=(p0,q0,p1,q1,pivot,e)=>{
    const d0=p0.distanceTo(pivot), d1=p1.distanceTo(pivot)
    aimA.copy(p0).add(aimF.set(0,0,-1).applyQuaternion(q0).multiplyScalar(d0))
    aimB.copy(p1).add(aimF.set(0,0,-1).applyQuaternion(q1).multiplyScalar(d1))
    // the aim point leads the position a little, so the subject comes into frame early and stays there
    const ea=Math.min(1,e*1.25)
    camera.position.lerpVectors(p0,p1,e); camera.position.y+=Math.sin(Math.PI*e)*Math.min(.18,p0.distanceTo(p1)*.12)
    aimF.lerpVectors(aimA,aimB,ea); camera.up.set(0,1,0); camera.lookAt(aimF)
    if(e>=1)camera.quaternion.copy(q1)
  }
  const speakerView=()=>{
    const obj=scene.getObjectByName('cabinet-speaker'); if(!obj)return null
    obj.updateWorldMatrix(true,false)
    const H=obj.userData.height||.16, target=new THREE.Vector3(0,H*.55,0).applyMatrix4(obj.matrixWorld)
    const W=canvas.clientWidth, Hh=canvas.clientHeight, aspect=W/Hh, fov=36, t=Math.tan(THREE.MathUtils.degToRad(fov/2))
    const portrait=aspect<1
    const toRoom=roomBounds.getCenter(new THREE.Vector3()).sub(target); toRoom.y=0; toRoom.normalize()
    // distance: the speaker (≈ .2 m tall incl. perspective) fills ≈ 70% of the height; on a phone, the space above the songs
    const dist=portrait?Math.max(.2/(.34*2*t),.14/(.74*2*t*aspect)):.2/(.7*2*t)
    const pitch=.42 // looking down a little
    const back=toRoom.clone().multiplyScalar(Math.cos(pitch)*dist)
    const pos=target.clone().add(back); pos.y+=Math.sin(pitch)*dist
    tmpM.lookAt(pos,target,new THREE.Vector3(0,1,0))
    const quat=new THREE.Quaternion().setFromRotationMatrix(tmpM)
    const right=new THREE.Vector3(1,0,0).applyQuaternion(quat), up=new THREE.Vector3(0,1,0).applyQuaternion(quat)
    // move the camera so the speaker lands at x≈26% (laptop) or y≈23% from the top (phone)
    if(portrait) pos.addScaledVector(up,-(.5-.23)*2*t*dist)
    else pos.addScaledVector(right,(.5-.26)*2*t*aspect*dist)
    return {pos,quat,fov,id:'music',pivot:target}
  }
  // phones: how far along the wall the view has been swiped (m from the centre; null = start at the left end)
  let wallPan=null, wallPanMax=0, wallPxPerM=1000
  const wallView=()=>{
    const wall=scene.getObjectByName('achievements-wall'); if(!wall)return null
    wall.updateWorldMatrix(true,false)
    const {w,h}=wall.userData.size, n=new THREE.Vector3(0,0,1).transformDirection(wall.matrixWorld)
    const W=canvas.clientWidth, H=canvas.clientHeight, aspect=W/H, fov=36, t=Math.tan(THREE.MathUtils.degToRad(fov/2))
    // the frames' centre (the zig-zag hangs a little lower than the wall's origin)
    const center=wall.getWorldPosition(new THREE.Vector3()).addScaledVector(new THREE.Vector3(0,1,0).transformDirection(wall.matrixWorld),wall.userData.size.cy||0)
    // never back out through the opposite wall: stay inside the room
    const back=new THREE.Raycaster(center.clone().addScaledVector(n,.05),n,0,10).intersectObject(model,true).find((x)=>x.object.visible)
    const maxDist=back?Math.max(.4,back.distance+.05-.25):2
    if(window.matchMedia?.('(pointer: coarse)').matches&&H>W){
      // upright phone: up close, so the certificates are big enough to tap, and the wall wider than the
      // screen: swipe sideways along it (wallPan, starting at its left end).
      const right=new THREE.Vector3(1,0,0).transformDirection(wall.matrixWorld), wUp=new THREE.Vector3(0,1,0).transformDirection(wall.matrixWorld)
      const top=110, bottom=130, usable=(H-top-bottom)/H
      let tt=t, dist=(h*.5)/(tt*usable) // the whole height of the wall, top row to the zig-zag below
      if(dist>maxDist){dist=maxDist;tt=(h*.5)/(dist*usable)} // no room to back off: a wider lens instead
      const visHalf=tt*aspect*dist
      wallPanMax=Math.max(0,w/2+.02-visHalf); wallPxPerM=W/(2*visHalf)
      if(wallPan==null)wallPan=-wallPanMax
      wallPan=THREE.MathUtils.clamp(wallPan,-wallPanMax,wallPanMax)
      const pos=center.clone().addScaledVector(n,dist).addScaledVector(right,wallPan).addScaledVector(wUp,((top-bottom)/H)*tt*dist)
      tmpM.lookAt(pos,pos.clone().sub(n),wUp)
      return {pos,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov:THREE.MathUtils.radToDeg(2*Math.atan(tt)),id:'achievements'}
    }
    const reserved=barRoom()
    const usable=(H-reserved-40)/H
    const dist=Math.min(maxDist,Math.max((h/2)/(t*usable*.92),(w/2)/(t*aspect*.92)))
    const pos=center.clone().addScaledVector(n,dist)
    pos.y-=((reserved-40)/2/(H/2))*t*dist // keep the frames clear of the bar
    tmpM.lookAt(pos,pos.clone().sub(n),new THREE.Vector3(0,1,0))
    return {pos,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov,id:'achievements'}
  }
  // The computer: sit in front of the iMac, looking straight at its (slightly tilted) screen.
  let screenCache=null
  const screenInfo=()=>{
    if(screenCache)return screenCache
    let mesh=null; scene.traverse((o)=>{ if(o.isMesh&&o.material===screenMaterial)mesh=o })
    if(!mesh)return null
    mesh.updateWorldMatrix(true,false)
    const pa=mesh.geometry.attributes.position, pts=[]
    for(let i=0;i<pa.count;i++)pts.push(new THREE.Vector3().fromBufferAttribute(pa,i).applyMatrix4(mesh.matrixWorld))
    const c=pts.reduce((a,p)=>a.add(p),new THREE.Vector3()).divideScalar(pts.length)
    const edges=pts.slice(1).map((p)=>p.clone().sub(pts[0])).sort((a,b)=>a.length()-b.length()).slice(0,2) // the two sides (not the diagonal)
    let [U,R]=Math.abs(edges[0].y)>Math.abs(edges[1].y)?edges:[edges[1],edges[0]]
    const h=U.length(), w=R.length(); U=U.clone().normalize(); if(U.y<0)U.negate(); R=R.clone().normalize()
    let n=new THREE.Vector3().crossVectors(R,U)
    if(n.dot(roomBounds.getCenter(new THREE.Vector3()).sub(c))<0){R.negate();n.negate()} // face into the room
    return (screenCache={c,R,U,n,w,h})
  }
  const screenView=()=>{
    const sc=screenInfo(); if(!sc)return null
    const W=canvas.clientWidth, H=canvas.clientHeight, aspect=W/H, fov=36, t=Math.tan(THREE.MathUtils.degToRad(fov/2))
    const coarse=window.matchMedia?.('(pointer: coarse)').matches
    if(sideways()){
      // upright phone: the screen turned sideways so its long side runs down the phone, as big as fits
      // above the controls (its top on the right; the visitor is asked to rotate the phone)
      const top=14, bottom=130, usable=(H-top-bottom)/H
      const dist=Math.max((sc.w/2)/(t*usable*.99),(sc.h/2)/(t*aspect*.98))
      const up=sc.R.clone().negate()
      const pos=sc.c.clone().addScaledVector(sc.n,dist).addScaledVector(sc.R,((bottom-top)/2/(H/2))*t*dist)
      tmpM.lookAt(pos,pos.clone().sub(sc.n),up)
      return {pos,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov,id:'projects',turn:true}
    }
    // laptop: the screen fills the view above the bar; phone held sideways: left of the buttons in its corners
    const reserved=coarse?16:barRoom()-4, left=coarse?14:24, right=coarse?(W>H?168:14):24
    const usable=(H-reserved-(coarse?12:28))/H, across=(W-left-right)/W
    const dist=Math.max((sc.h/2)/(t*usable),(sc.w/2)/(t*aspect*across))
    const pos=sc.c.clone().addScaledVector(sc.n,dist).addScaledVector(sc.U,-((reserved-(coarse?12:28))/2/(H/2))*t*dist)
      .addScaledVector(sc.R,((right-left)/2/(W/2))*t*aspect*dist)
    tmpM.lookAt(pos,pos.clone().sub(sc.n),sc.U)
    return {pos,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov,id:'projects'}
  }
  // One certificate, straight on: on the left of a laptop screen (its description card takes the right),
  // or near the top of an upright phone (description below).
  const certFrame=(id)=>scene.getObjectByName('achievements-wall')?.userData.frames.find((f)=>f.userData.cert===id)
  const certView=(id)=>{
    const f=certFrame(id); if(!f)return null
    f.updateWorldMatrix(true,false)
    const n=new THREE.Vector3(0,0,1).transformDirection(f.matrixWorld), right=new THREE.Vector3(1,0,0).transformDirection(f.matrixWorld), up=new THREE.Vector3(0,1,0).transformDirection(f.matrixWorld)
    const center=f.getWorldPosition(new THREE.Vector3()), {w:fw,h:fh}=f.userData.outer
    const W=canvas.clientWidth, H=canvas.clientHeight, aspect=W/H, fov=36, t=Math.tan(THREE.MathUtils.degToRad(fov/2))
    const back=new THREE.Raycaster(center.clone().addScaledVector(n,.05),n,0,10).intersectObject(model,true).find((x)=>x.object.visible)
    const maxDist=back?Math.max(.3,back.distance+.05-.25):2
    const phone=window.matchMedia?.('(pointer: coarse)').matches&&H>W
    // full screen: the certificate itself, as big as it goes above the bar (an upright phone: turned sideways, like
    // the computer and the photos, so its long side runs down the phone)
    if(certFull){
      const {width:aw,height:ah}=f.userData.art.geometry.parameters, top=phone?22:24, bottom=phone?104:88
      const along=phone?aw:ah, across=phone?ah:aw; let k=t, d=Math.max((along/2)/(k*(H-top-bottom)/H),(across/2)/(k*aspect*.95))
      if(d>maxDist){k*=d/maxDist;d=maxDist}
      const u=phone?right.clone().negate():up, p=center.clone().addScaledVector(n,d).addScaledVector(u,-((bottom-top)/H)*k*d)
      tmpM.lookAt(p,p.clone().sub(n),u)
      return {pos:p,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov:THREE.MathUtils.radToDeg(2*Math.atan(k)),id:'cert:'+id}
    }
    if(!phone&&certArea){
      const {l,t:tp,r,b}=certArea, hh=fh+(ACHIEVEMENTS.find((a)=>a.id===id)?.kind==='win'?.033:0) // (the wins have a brass plate underneath)
      const d=Math.min(maxDist,Math.max((fw/2)/(t*aspect*(r-l)/W),(hh/2)/(t*(b-tp)/H))*1.06)
      const p=center.clone().addScaledVector(n,d).addScaledVector(up,-(hh-fh)/2).addScaledVector(right,-((l+r)/W-1)*t*aspect*d).addScaledVector(up,-(1-(tp+b)/H)*t*d)
      tmpM.lookAt(p,p.clone().sub(n),up)
      return {pos:p,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov,id:'cert:'+id}
    }
    // where the frame's centre goes on screen (NDC) and how much of the screen it may fill
    const nx=phone?0:-.395, ny=phone?1-2*Math.max((certPad?14:24)+(W*.9*fh/fw)/2,certPad?(H-certPad)/2:0)/H:((100-24)/2)/(H/2)
    let tt=t, dist=phone?(fw/2)/(tt*aspect*.9):Math.max((fw/2)/(tt*aspect*.54),(fh/2)/(tt*.8))
    // phone: the frame itself fills the width (its details card goes below); with no room to back off
    // that far from the wall, a longer lens instead
    if(dist>maxDist){ if(phone)tt=(fw/2)/(maxDist*aspect*.9); dist=maxDist }
    const pos=center.clone().addScaledVector(n,dist).addScaledVector(right,-nx*tt*aspect*dist).addScaledVector(up,-ny*tt*dist)
    tmpM.lookAt(pos,pos.clone().sub(n),up)
    return {pos,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov:THREE.MathUtils.radToDeg(2*Math.atan(tt)),id:'cert:'+id}
  }
  // glide from wherever the camera is now to another view (keeping the walking fov to return to);
  // `chain` follows straight after (the "next certificate" move: out to the wall, then in to the next)
  const refocus=(to,chain=null,pan=false,soft=false)=>{
    if(!to)return
    focus={phase:'in',t:0,from:{pos:camera.position.clone(),quat:camera.quaternion.clone(),fov:camera.fov},to,chain,pan,soft,savedFov:focus?.savedFov??camera.fov}
  }
  let bookSide=-1 // phones: which page of the open book is on screen
  // the pull-back between two certificates: the whole wall
  const wallBackView=()=>wallView()
  let certSel=null
  // `certPad`: how much of an upright phone its card takes at the bottom (the certificate sits in the middle of the rest)
  let certFull=false, certPad=0, certArea=null // (laptop: the part of the screen its card leaves free)
  const reframeCert=()=>{
    if(!certSel||!focus)return
    if(focus.t<1||focus.chain){ if(focus.to.id==='cert:'+certSel)focus.to=certView(certSel); else if(focus.chain)focus.chain=certView(certSel); return }
    refocus(certView(certSel),null,false,true)
  }
  const certIds=()=>ACHIEVEMENTS.map((a)=>a.id).filter((id)=>certFrame(id))
  const openCert=(id)=>{ if(certSel===id)return; certSel=id; refocus(certView(id)); handlers.onCert?.(id) }
  const backToWall=()=>{ if(!certSel)return; const f=certFrame(certSel); if(f)wallPan=f.position.x; certSel=null; certFull=false; refocus(wallView()); handlers.onCert?.(null) }
  // Next goes round the same group: the hackathon wins, or the certificates of recognition
  const nextCert=(step=1)=>{
    const kind=(id)=>ACHIEVEMENTS.find((a)=>a.id===id)?.kind||'win'
    const all=certIds(); if(!all.length)return
    const ids=certSel?all.filter((id)=>kind(id)===kind(certSel)):all
    const j=ids[(ids.indexOf(certSel)+step+ids.length)%ids.length]
    if(!certSel){openCert(j);return}
    certSel=j; refocus(wallBackView(),certView(j)); handlers.onCert?.(j)
  }
  // straight to a given one, by way of the wall
  const hopCert=(id)=>{ if(!certSel){openCert(id);return} if(certSel===id||!certFrame(id))return; certSel=id; refocus(wallBackView(),certView(id)); handlers.onCert?.(id) }
  // laptop: what the bar takes at the bottom (two rows of it when the window is too narrow for one)
  const barRoom=()=>canvas.clientWidth<960?138:86
  const focusView=(id)=>{
    if(String(id).startsWith('cert:'))return certView(String(id).slice(5))
    if(id==='cert-back')return wallBackView()
    if(id==='music')return speakerView()
    if(id==='projects')return screenView()
    if(id==='achievements')return wallView()
    const spec=FOCUS[id], obj=spec&&scene.getObjectByName(spec.name); if(!obj)return null
    obj.updateWorldMatrix(true,false)
    const center=new THREE.Vector3(0,spec.y,0).applyMatrix4(obj.matrixWorld)
    const r={width:canvas.clientWidth,height:canvas.clientHeight}, fov=36, half=Math.tan(THREE.MathUtils.degToRad(fov/2))
    if(id==='about'&&sideways()){
      // upright phone: one page of the real book at a time, upright and filling the width (bookSide:
      // -1 left page, 1 right page); the camera pans across as the pages turn.
      const up=new THREE.Vector3(0,0,-1).transformDirection(obj.matrixWorld); up.y=0; up.normalize()
      const pw=spec.rect.w/2, pl=spec.rect.l, top=24, bottom=100, usable=(r.height-top-bottom)/r.height
      const h=Math.max((pw/2)/(half*(r.width/r.height)*.93),(pl/2)/(half*usable*.98))
      const c=new THREE.Vector3(bookSide*pw/2,spec.y,0).applyMatrix4(obj.matrixWorld)
      const shift=(((bottom-top)/2)/(r.height/2))*h*half
      const pos=c.addScaledVector(up,-shift); pos.y+=h
      const look=pos.clone(); look.y-=1
      tmpM.lookAt(pos,look,up)
      return {pos,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov,id}
    }
    const up=new THREE.Vector3(0,0,-1).transformDirection(obj.matrixWorld); up.y=0; up.normalize()
    const reserved=window.matchMedia?.('(pointer: coarse)').matches?120:barRoom() // keep clear of the bottom bar
    const usableH=Math.max(200,r.height-reserved-40), screenFrac=usableH/r.height
    const hForLength=(spec.L/2)/(half*screenFrac*spec.fill), hForWidth=(spec.W/2)/(half*(r.width/r.height)*.92)
    const h=Math.max(hForLength,hForWidth)
    const shiftPx=(reserved-40)/2, shift=(shiftPx/(r.height/2))*h*half
    const pos=center.clone().addScaledVector(up,-shift); pos.y+=h
    const look=pos.clone(); look.y-=1
    tmpM.lookAt(pos,look,up)
    return {pos,quat:new THREE.Quaternion().setFromRotationMatrix(tmpM),fov,id}
  }
  // Picking up the camera: it rises off the cabinet and turns its back screen to the visitor.
  let hold=null, disposed=false
  const HOLD_FOV=30 // zoom in while holding, so the camera can sit at arm's length without clipping
  // On a phone held upright the camera is shown turned sideways (landscape), so it can be big;
  // the visitor is asked to rotate the phone.
  const sideways=()=>window.matchMedia?.('(pointer: coarse)').matches && canvas.clientHeight>canvas.clientWidth
  const heldPose=()=>{
    const fov=THREE.MathUtils.degToRad(HOLD_FOV), H=canvas.clientHeight, W=canvas.clientWidth, t=Math.tan(fov/2)
    const coarse=window.matchMedia?.('(pointer: coarse)').matches, turn=sideways()
    let d, lift
    if(turn){
      // long side vertical, as big as fits: the full width, up against the top (its controls take the other end)
      const top=10, bottom=118, usable=(H-top-bottom)/H
      const dH=(.105/2)/(t*usable*.96), dW=(.06/2)/(t*(W/H)*.99)
      d=Math.max(dH,dW); lift=(((bottom-top)/2)/(H/2))*d*t // centred in the space above the controls
    }else{
      const reserved=coarse?172:barRoom()
      // body ≈ 62% of the view height, and narrow enough to leave room for the arrow buttons either side
      const side=2*(56+28), bodyFrac=Math.max(.42,Math.min(.62,(W-side)/W))
      // laptops: a bit bigger (≈ 64% of the height); phones keep the earlier size
      const dH=(.06/2)/(t*(coarse||W<=720?.5:.64)), dW=(.105/2)/(t*(W/H)*(coarse||W<=720?bodyFrac:Math.min(.7,(W-side)/W)))
      d=Math.max(dH,dW); lift=((reserved-20)/2/(H/2))*d*t
    }
    const q=camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI))
    if(turn)q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/2)) // top of the camera to the right
    // centre the camera body on the view
    const local=new THREE.Vector3(0,.03,CAMERA_SCREEN.z)
    const pos=new THREE.Vector3(0,lift,-d).applyQuaternion(camera.quaternion).add(camera.position).sub(local.applyQuaternion(q))
    return {pos,quat:q}
  }
  // The files: the nearest box file slides off the shelf, turns to face the visitor a little way off,
  // opens, then zooms in on the résumé. u runs 0 → 1 and back to 0 when closing.
  let folder=null, resumePage=null, resumeBottom=null, resumeFull=false // px kept free at the bottom (bar + buttons), from the UI
  const FOLDER_IN=2.9, FOLDER_OUT=2.1
  // far: how many times further than the reading distance; centerX: which local x lands mid-screen
  const folderPose=(far=1,centerX=FOLDER.sheetX,maxD=Infinity)=>{
    const W=canvas.clientWidth, H=canvas.clientHeight, aspect=W/H, t=Math.tan(THREE.MathUtils.degToRad(camera.fov/2))
    const sw=FOLDER.sheetW, sh=sw*(resumePage?.aspect||1.4142)
    const coarse=window.matchMedia?.('(pointer: coarse)').matches, narrow=W<=720
    // upright phone: the sheet uses the width; laptop: as tall as fits above the bar
    const top=narrow?24:28, bottom=resumeBottom??(narrow?(coarse?100:140):104), fW=narrow||resumeFull?.9:Math.min(.62,(W-400)/W)
    const fH=(H-top-bottom)/H*.97
    const d0=Math.max((sh/2)/(t*fH),(sw/2)/(t*aspect*fW)), d=Math.max(d0,Math.min(d0*far,maxD))
    const q=camera.quaternion.clone()
    const pos=new THREE.Vector3(0,((bottom-top)/2)/(H/2)*t*d,-d).applyQuaternion(q).add(camera.position)
      .sub(new THREE.Vector3(centerX,0,0).applyQuaternion(q))
    return {pos,quat:q}
  }
  // How far back the file can open: start at the preferred distance and come closer until the
  // fully opened file (cover laid out to the left) is clear of the furniture, i.e. nothing sits between
  // the eye and any of its corners.
  const folderRay=new THREE.Raycaster()
  const shown=(o)=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true}
  const pickFar=(f,want,maxD)=>{
    const ud=f.obj.userData, C=ud.openCenter, x0=-ud.width/2-ud.depth-ud.width, x1=ud.width/2, h=ud.height/2
    const targets=scene.children.filter((o)=>o!==f.obj&&!o.isLight)
    const m=new THREE.Matrix4(), p=new THREE.Vector3(), dir=new THREE.Vector3()
    for(let k=want;k>1;k-=.1){
      const pose=folderPose(k,C,maxD); m.compose(pose.pos,pose.quat,new THREE.Vector3(1,1,1))
      let clear=true
      for(const x of [x0,(x0+x1)/2,x1])for(const y of [-h,0,h])for(const z of [-.01,ud.width*.5]){ // z: the cover's swing toward the eye
        p.set(x,y,z).applyMatrix4(m); dir.subVectors(p,camera.position); const dist=dir.length()
        folderRay.set(camera.position,dir.normalize()); folderRay.far=dist+.02
        if(folderRay.intersectObjects(targets,true).some((hit)=>shown(hit.object))){clear=false;break}
      }
      if(clear)return k
    }
    return 1
  }
  const startFolder=()=>{
    if(folder){folder.dir=1;return}
    const spot=state.hotspot; let box=null, best=Infinity
    scene.traverse((m)=>{ if(m.name==='box-file'&&m.visible){ const dd=m.getWorldPosition(tmpV).distanceTo(spot.pos); if(dd<best){best=dd;box=m} } })
    if(!box)return
    const {w,h,d,alongZ,depthSign,color}=box.userData
    const obj=createFileFolder({color,thickness:w,height:h,width:d})
    const n=alongZ?new THREE.Vector3(depthSign,0,0):new THREE.Vector3(0,0,depthSign) // out of the shelf
    const x=n.clone().negate(), y=new THREE.Vector3(0,1,0), z=new THREE.Vector3().crossVectors(x,y)
    const quat=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z))
    const pos=box.getWorldPosition(new THREE.Vector3()).addScaledVector(z,-(obj.userData.depth/2-.006)) // file centred where the box was
    obj.position.copy(pos); obj.quaternion.copy(quat); scene.add(obj)
    if(resumePage)obj.userData.setPage(resumePage.canvas,resumePage.aspect)
    box.visible=false
    folder={obj,box,u:0,dir:1,rest:{pos,quat},out:pos.clone().addScaledVector(n,d+.06)}
    // never further back than where it came off the shelf, and only as far as there's free room
    const fwd=new THREE.Vector3(0,0,-1).applyQuaternion(camera.quaternion)
    folder.maxD=folder.out.clone().sub(camera.position).dot(fwd)-.12-obj.userData.depth
    folder.far=pickFar(folder,canvas.clientWidth<=720?3.2:2.5,folder.maxD)
  }
  // petting Rio and Bruno: no close-up, they just hop and send up hearts
  let heartTex=null
  const heartTexture=()=>{
    if(heartTex)return heartTex
    const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d')
    x.fillStyle='#ff4d6d';x.shadowColor='rgba(0,0,0,.18)';x.shadowBlur=6;x.beginPath()
    x.moveTo(64,108);x.bezierCurveTo(10,72,14,26,44,24);x.bezierCurveTo(56,23,62,32,64,40);x.bezierCurveTo(66,32,72,23,84,24);x.bezierCurveTo(114,26,118,72,64,108);x.fill()
    x.shadowColor='transparent';x.fillStyle='rgba(255,255,255,.55)';x.beginPath();x.ellipse(44,44,9,6,-.6,0,Math.PI*2);x.fill()
    heartTex=new THREE.CanvasTexture(c);heartTex.colorSpace=THREE.SRGBColorSpace;return heartTex
  }
  const petDogs=()=>{
    if(!petGroup)return
    petT=0
    for(const d of petGroup.children){
      const b=d.userData.base; if(!b)continue
      for(let i=0;i<6;i++){
        const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:heartTexture(),transparent:true,depthWrite:false,opacity:0}))
        const a=Math.random()*Math.PI*2, r=.03+Math.random()*.06
        sp.position.set(d.position.x+Math.cos(a)*r,b.y+b.h*.95+Math.random()*.04,d.position.z+Math.sin(a)*r)
        sp.userData={t:-i*.12-Math.random()*.08,life:1.5+Math.random()*.5,vx:(Math.random()-.5)*.05,vz:(Math.random()-.5)*.05,s:.045+Math.random()*.03,ph:Math.random()*6}
        sp.scale.setScalar(.001);sp.renderOrder=20;scene.add(sp);hearts.push(sp)
      }
    }
  }
  const tickPets=(dt)=>{
    // only their heads move: they turn to you and look up to your eye level, with a happy little head tilt,
    // then settle again (the bodies stay put on the cushion)
    if(petT>=0&&petGroup){
      petT+=dt
      const look=THREE.MathUtils.smoothstep(petT,0,.45)*(1-THREE.MathUtils.smoothstep(petT,2.3,2.9))
      petGroup.children.forEach((d,i)=>{
        const b=d.userData.base, h=d.userData.head; if(!b||!h)return
        const hp=h.getWorldPosition(new THREE.Vector3())
        const dx=camera.position.x-hp.x, dz=camera.position.z-hp.z
        let turn=Math.atan2(dx,dz)-b.ry; turn=THREE.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.6,.6)
        const up=THREE.MathUtils.clamp(Math.atan2(camera.position.y-hp.y,Math.hypot(dx,dz)),0,.24)
        const t=Math.max(0,(petT-.3)/1.1-i*.15)
        h.rotation.y=turn*look; h.rotation.x=-up*look
        h.rotation.z=t<1?Math.sin(t*Math.PI*4)*(1-t)*.16:0
        // the tongue comes out (and turns pink) while they're happy, then tucks back in
        const tg=d.userData.tongue; if(tg){ const k=THREE.MathUtils.smoothstep(look,0,1); tg.bone.scale.set(.8+.2*k,.4+.6*k,.2+.8*k); tg.mat.color.lerpColors(tg.rest,tg.out,Math.min(1,k*1.4)); tg.mat.roughness=.8-.45*k; tg.mat.clearcoat=.5*k }
      })
      if(petT>3){petT=-1;petGroup.children.forEach((d)=>{const h=d.userData.head;if(h)h.rotation.set(0,0,0);const tg=d.userData.tongue;if(tg){tg.bone.scale.set(.8,.4,.2);tg.mat.color.copy(tg.rest)}})}
    }
    for(let i=hearts.length-1;i>=0;i--){
      const h=hearts[i],u=h.userData; u.t+=dt
      if(u.t<0)continue
      const f=u.t/u.life
      if(f>=1){scene.remove(h);h.material.dispose();hearts.splice(i,1);continue}
      h.position.y+=dt*.16; h.position.x+=(u.vx+Math.sin(u.t*5+u.ph)*.03)*dt; h.position.z+=u.vz*dt
      h.scale.setScalar(u.s*Math.min(1,f*5))
      h.material.opacity=f<.15?f/.15:1-Math.max(0,(f-.55)/.45)
    }
  }
  // the files: opened from anywhere but the spot in front of the cabinet (e.g. at an angle, beside the almirah),
  // the camera first glides to that spot, then the file comes off the shelf, so it never opens into furniture
  let openAfter=null, arrived=false
  const enterSystem=()=>{
    if(state.hotspot?.id==='pets'&&!state.system){petDogs();return}
    if(!state.hotspot||state.system)return
    if(state.hotspot.id==='resume'&&state.hotspot.view){
      const sp=state.hotspot, v=sp.view, yaw=Math.atan2(-(sp.pos.x-v.x),-(sp.pos.z-v.z))
      const off=Math.hypot(v.x-state.x,v.z-state.z), turn=Math.abs(Math.atan2(Math.sin(yaw-state.yaw),Math.cos(yaw-state.yaw)))
      if(off>.18||turn>.18){ openAfter='resume'; goTo('resume',true); return }
    }
    state.system=true; keys.clear(); stick.x=stick.y=0; smoothTurn=smoothFwd=0; travel=null
    if(state.hotspot.id==='photos'){
      const obj=scene.getObjectByName('desk-camera')
      if(obj){ if(!obj.userData.rest)obj.userData.rest={pos:obj.position.clone(),quat:obj.quaternion.clone()}; hold={phase:'in',t:0,obj,from:{pos:obj.position.clone(),quat:obj.quaternion.clone(),fov:camera.fov},savedFov:camera.fov} }
    }
    if(state.hotspot.id==='resume')startFolder()
    if(state.hotspot.id==='about')bookSide=-1
    if(state.hotspot.id==='achievements')wallPan=null // phones: start at the wall's left end
    if(FOCUS[state.hotspot.id]||['music','achievements','projects'].includes(state.hotspot.id)){
      const to=focusView(state.hotspot.id)
      if(to)focus={phase:'in',t:0,from:{pos:camera.position.clone(),quat:camera.quaternion.clone(),fov:camera.fov},to,savedFov:camera.fov}
    }
    handlers.onSystem(true,state.hotspot.app)
  }
  // switching straight to another spot from the bar: the file goes back on the shelf first, then the
  // camera pulls out, then it walks to the new spot (one after another, not all at once)
  let pendingGo=null, pendingOut=false
  // Walk to one of the explorable spots and face it.
  const goTo=(id,force=false)=>{
    const spot=hotspots.find((h)=>h.id===id); if(!spot||state.system||(state.allowWalk===false&&!force))return // not during the walkthrough
    const view=spot.view, yaw=Math.atan2(-(spot.pos.x-view.x),-(spot.pos.z-view.z))
    const eyeY=floorY+EYE_HEIGHT, pitch=THREE.MathUtils.clamp(Math.atan2(spot.pos.y-eyeY,Math.hypot(spot.pos.x-view.x,spot.pos.z-view.z)),-.75,.5)
    const dYaw=Math.atan2(Math.sin(yaw-state.yaw),Math.cos(yaw-state.yaw))
    const far=Math.hypot(view.x-state.x,view.z-state.z)
    travel={t:0,duration:SNAPPY?Math.min(1.25,.5+far*.26):Math.min(1.45,.6+far*.28),from:{x:state.x,z:state.z,yaw:state.yaw,pitch:state.pitch},to:{x:view.x,z:view.z,pitch},dYaw}
  }
  const exitSystem=(sequential=false)=>{
    if(!state.system)return
    state.system=false
    if(certSel){certSel=null;certFull=false;handlers.onCert?.(null)}
    canvas.style.cursor=''
    if(focus){ if(sequential&&folder)pendingOut=true; else focus={...focus,phase:'out',t:0,from:{pos:camera.position.clone(),quat:camera.quaternion.clone(),fov:camera.fov}} }
    if(folder)folder.dir=-1
    if(hold)hold={...hold,phase:'out',t:0,from:{pos:hold.obj.position.clone(),quat:hold.obj.quaternion.clone(),fov:camera.fov}}
    handlers.onSystem(false)
  }
  const keys = new Set(), stick = { x: 0, y: 0 }
  // WASD walks too, same as the arrow keys (but not while typing in a text field)
  const WASD={w:'arrowup',a:'arrowleft',s:'arrowdown',d:'arrowright'}
  const typing=(event)=>!!event.target?.closest?.('input,textarea,[contenteditable="true"]')
  const keyOf=(event)=>{ const k=event.key.toLowerCase(); return WASD[k]&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&!typing(event)?WASD[k]:k }
  // keys belong to Nate while his chat is open (or to any text field being typed in): Enter sends the
  // message instead of opening what's nearby, and arrows / WASD move the caret instead of walking
  const natesKeys=(event)=>document.body.classList.contains('nate-open')||typing(event)
  const onDown = (event) => {
    if (natesKeys(event)) return
    const key=keyOf(event)
    if (state.system && ['backspace','delete','escape'].includes(key)) { event.preventDefault(); exitSystem(); return }
    if (!state.system && key==='escape' && tossPlaying) { event.preventDefault(); tossQuit(); return } // paper toss: Esc puts the paper back and ends the game
    if (!state.system && key==='enter' && state.hotspot && state.allowOpen!==false) { event.preventDefault(); enterSystem(); return }
    if (!state.system && ['arrowup','arrowdown','arrowleft','arrowright'].includes(key)) { event.preventDefault(); if(state.allowWalk===false)return
      // Nate's "Need me? Press N" at the end of the walkthrough: no walking until it's gone
      if(document.body.classList.contains('nate-hello-lock')){ keys.clear(); return }
      keys.add(key); travel=null }
  }
  const onUp=(event)=>{ const k=event.key.toLowerCase(); keys.delete(k); if(WASD[k])keys.delete(WASD[k]) }, clearKeys=()=>keys.clear()
  window.addEventListener('keydown',onDown); window.addEventListener('keyup',onUp); window.addEventListener('blur',clearKeys)
  let pointer=null
  const pointerDown=(event)=>{ if(event.button!==0)return; if(tossGrab(event))return; tossWatch(event); travel=null; pointer={id:event.pointerId,x:event.clientX,y:event.clientY,x0:event.clientX,y0:event.clientY,t0:performance.now()}; canvas.setPointerCapture?.(event.pointerId) }
  // Phones: a quick tap (not a drag) on the object the cue is about opens it, like the Interact button.
  const tapRay=new THREE.Raycaster(), tapNdc=new THREE.Vector2()
  const isPart=(o,root)=>{for(let p=o;p;p=p.parent)if(p===root)return true;return false}
  const visibleHit=(o)=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true}
  // pointer position → normalised device coords (the sideways phone has the app turned -90°)
  const setNdc=(event)=>{
    const r=canvas.getBoundingClientRect()
    if(isLocked()){ const lx=r.bottom-event.clientY, ly=event.clientX-r.left; tapNdc.set(lx/canvas.clientWidth*2-1,-(ly/canvas.clientHeight)*2+1) }
    else tapNdc.set((event.clientX-r.left)/r.width*2-1,-((event.clientY-r.top)/r.height)*2+1)
  }
  // which certificate (with a real achievement behind it) is under the pointer, if any
  const pickCert=(event)=>{
    const wall=scene.getObjectByName('achievements-wall'); if(!wall)return null
    setNdc(event); tapRay.setFromCamera(tapNdc,camera)
    const hit=tapRay.intersectObject(wall,true)[0]; if(!hit)return null
    for(let o=hit.object;o;o=o.parent)if(o.name==='cert-frame')return o.userData.cert
    return null
  }
  const inAchievements=()=>state.system&&state.hotspot?.id==='achievements'
  // ── PAPER TOSS ── press a sheet of paper to pick it up (it comes into your hand), press and hold to aim, let go to throw.
  // In the bin: a quiet "Swish!" by the bin. After five throws, the score, then the paper
  // goes back to the cabinet. Nothing announces any of it.
  // The paper stays in your hand after you pick it up, so you can walk over to the bin and turn to face it, then press
  // and hold anywhere to aim (a quick drag still just looks around). Holding on during the pick-up aims straight away.
  // Left in hand for a while, or when a close-up opens, it goes back to the cabinet.
  let tossActiveAt=0, tossGreeted=false, tossCarry=null, tossAim=null, tossCarryAt=0, tossThrows=0, tossMade=0, tossDoneAt=0
  const tossRay=new THREE.Raycaster(); tossRay.layers.set(5)
  const sceneRay=new THREE.Raycaster(), tv=new THREE.Vector3(), tv2=new THREE.Vector3()
  const tossSay=(detail)=>{
    let at=null
    if(paperBin){ const p=paperBin.position.clone(); p.y+=BIN.h+.12; p.project(camera); if(p.z<1&&Math.abs(p.x)<.95&&Math.abs(p.y)<.95){ const r=canvas.getBoundingClientRect(); at={x:r.left+(p.x+1)/2*r.width,y:r.top+(1-p.y)/2*r.height} } }
    window.dispatchEvent(new CustomEvent('paper-toss',{detail:{...detail,at}}))
  }
  // follow one press: where it went in the last moments, so its release speed is known
  const trackPress=(event,onMove,onUp)=>{
    const id=event.pointerId, samples=[{x:event.clientX,y:event.clientY,t:performance.now()}]
    const move=(e)=>{ if(e.pointerId!==id)return; samples.push({x:e.clientX,y:e.clientY,t:performance.now()}); while(samples.length>2&&samples[samples.length-1].t-samples[0].t>140)samples.shift(); onMove?.(e) }
    const up=(e)=>{ if(e.pointerId!==id)return; window.removeEventListener('pointermove',move,true); window.removeEventListener('pointerup',up,true); window.removeEventListener('pointercancel',up,true); onUp(e,samples) }
    window.addEventListener('pointermove',move,true); window.addEventListener('pointerup',up,true); window.addEventListener('pointercancel',up,true)
  }
  let tossHover=null, tossHoverAt=0
  const paperUnder=(event)=>{
    setNdc(event); tossRay.setFromCamera(tapNdc,camera)
    const h=tossRay.intersectObjects(paperBalls.filter((b)=>b.mode==='rest'||b.mode==='still').map((b)=>b.grab),false)[0]
    if(!h||h.distance>2.6)return null
    sceneRay.setFromCamera(tapNdc,camera); sceneRay.far=h.distance-.06
    if(sceneRay.intersectObject(model,true).some((x)=>visibleHit(x.object)))return null
    return paperBalls.find((x)=>x.grab===h.object)||null
  }
  const glow=(b,on)=>{ const m=b?.mesh.material; if(!m)return; poke(); m.emissive.set(on?'#e2673f':'#000000'); m.emissiveIntensity=on?1.15:1; m.color.set(on?'#f6c3ad':'#f2efe6') }
  const hoverPaper=(event)=>{
    if(event.pointerType!=='mouse'||pointer||state.system)return
    const now=performance.now(); if(now-tossHoverAt<60)return; tossHoverAt=now
    const b=paperBalls.length?paperUnder(event):null
    if(b!==tossHover){ glow(tossHover,false); glow(b,true); tossHover=b }
  }
  // a new round (five throws done, or left alone a while): each sheet shrinks away where it lies, then pops back up
  // in its place on the cabinet, one after another
  const tossRespawn=(b,i=0)=>{ if(!b.base)b.base=b.mesh.scale.clone(); b.mode='vanish'; b.t=reducedMotion?10:0; b.delay=reducedMotion?0:i*.09; // (Reduce Motion: straight back, no shrink or bounce)
    b.inBin=false; b.rim=false; b.vel.set(0,0,0); if(tossCarry===b)tossCarry=null }
  const tossHome=(b)=>{ b.mode='home'; b.t=0; b.from={pos:b.mesh.position.clone(),quat:b.mesh.quaternion.clone()}; b.inBin=false; if(tossCarry===b)tossCarry=null }
  const tossThrow=(b,vel,assist=false)=>{
    b.vel.copy(vel)
    // a light aim assist: a throw that would come down within ~35 cm of the bin is nudged partway toward its opening
    if(paperBin&&assist){
      const p0=b.mesh.position, topY=paperBin.position.y+BIN.h, g=9.8, a=-g/2, bq=b.vel.y, c=p0.y-topY, disc=bq*bq-4*a*c
      if(disc>0){ const t=(-bq-Math.sqrt(disc))/(2*a)
        if(t>.05){ const lx=p0.x+b.vel.x*t, lz=p0.z+b.vel.z*t, ex=paperBin.position.x-lx, ez=paperBin.position.z-lz, miss=Math.hypot(ex,ez)
          if(miss<.35){ const k=.65*(1-miss/.35*.4); b.vel.x+=ex*k/t; b.vel.z+=ez*k/t } } }
    }
    b.spin.set(Math.random()*8-4,Math.random()*8-4,Math.random()*8-4)
    tossActiveAt=performance.now()
    b.mode='fly'; b.t=0; b.inBin=false; b.rim=false; b.noDrag=false; tossThrows++; if(tossCarry===b)tossCarry=null; tossAim=null
    window.dispatchEvent(new CustomEvent('paper-score',{detail:{made:tossMade,throws:tossThrows}}))
  }
  // press on a sheet of paper: pick it up
  const tossGrab=(event)=>{
    if(!paperBalls.length||state.system||focus||hold||folder)return false
    setNdc(event); tossRay.setFromCamera(tapNdc,camera)
    const h=tossRay.intersectObjects(paperBalls.filter((b)=>b.mode==='rest'||b.mode==='still').map((b)=>b.grab),false)[0]
    if(!h||h.distance>2.6)return false
    sceneRay.setFromCamera(tapNdc,camera); sceneRay.far=h.distance-.06 // not through a wall or the furniture
    if(sceneRay.intersectObject(model,true).some((x)=>visibleHit(x.object)))return false
    const b=paperBalls.find((x)=>x.grab===h.object); if(!b)return false
    if(tossHover===b){ glow(b,false); tossHover=null }
    event.stopPropagation() // (nothing else treats this press as a press-and-hold or a drag)
    if(tossCarry&&tossCarry!==b)tossHome(tossCarry) // one in hand at a time
    if(!tossGreeted){ tossGreeted=true; tossSay({pickup:true}) }
    b.mode='held'; b.t=0; b.from={pos:b.mesh.position.clone(),quat:b.mesh.quaternion.clone()}; tossCarry=b; tossCarryAt=tossActiveAt=performance.now()
    tossAim={x:tapNdc.x,y:tapNdc.y}
    canvas.setPointerCapture?.(event.pointerId)
    if(event.pointerType==='mouse')trackPress(event,(e)=>{ setNdc(e); tossAim={x:tapNdc.x,y:tapNdc.y} },()=>{ tossAim=null })
    else{ event.__toss=true; tossAim=null; startCharge(event,b,380) } // phones: keep holding to aim straight away
    return true
  }
  // with paper in hand, any press is watched: press and hold (a moment, without moving) to start aiming. The dotted
  // arc lands wherever the pointer points, and the view holds still while you aim. Let go to throw. A quick drag
  // (moving before aiming starts) is still a look around. Phones aim a little above the finger, so the end of the
  // arc isn't hidden under it.
  let tossCharge=null, tossSwallowUntil=0, tossAiming=false, tossPlaying=false
  const reducedMotion=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // while aiming, Nate's dot (laptop: it follows the cursor) steps aside so the arc and the bin are all you see
  const aimClass=(on)=>document.body.classList.toggle('toss-aiming',on)
  const tossWatch=(event)=>{
    if(!tossCarry)return
    if(event.pointerType!=='mouse')event.__toss=true // (not a press-and-hold for Nate)
    startCharge(event,tossCarry,event.pointerType==='mouse'?170:220)
  }
  const aimNdc=(e)=>setNdc(e.pointerType==='mouse'?e:{clientX:e.clientX,clientY:e.clientY-70})
  const startCharge=(event,b,hold)=>{
    const was={yaw:state.yaw,pitch:state.pitch}, slop=event.pointerType==='mouse'?6:10
    aimNdc(event)
    tossCharge={b,t0:performance.now(),hold,touch:event.pointerType!=='mouse',ndc:tapNdc.clone(),x0:event.clientX,y0:event.clientY,was,moved:false,aiming:false}
    trackPress(event,(e)=>{
      const c=tossCharge; if(!c)return
      if(!c.aiming){ if(Math.hypot(e.clientX-c.x0,e.clientY-c.y0)>slop)c.moved=true; return }
      aimNdc(e); c.ndc.copy(tapNdc)
    },(e)=>{
      const c=tossCharge; tossCharge=null; tossAiming=false; aimClass(false)
      if(!c||!c.aiming||e.type==='pointercancel'||tossCarry!==b)return
      tossSwallowUntil=performance.now()+250
      const aim=aimSolve(c.ndc); tossThrow(b,aim.vel,false); b.noDrag=true
    })
  }
  // where the cursor points, and the throw that lands there: on the bin (its opening or its side), dead centre into it
  const aimRay=new THREE.Raycaster()
  const aimSolve=(ndc)=>{
    const from=tossCarry?.mesh.position||camera.position, g=9.8
    aimRay.setFromCamera(ndc,camera); aimRay.far=12; const o=aimRay.ray.origin, d=aimRay.ray.direction
    // the nearest thing under the cursor: the room, or the bin (its walls; or the plane of its opening, which you
    // can see into)
    const hm=aimRay.intersectObject(model,true).find((x)=>visibleHit(x.object))
    let target=hm?hm.point.clone():o.clone().addScaledVector(d,4), best=hm?hm.distance:Infinity
    if(paperBin){
      const hb=aimRay.intersectObject(paperBin,true)[0]; if(hb&&hb.distance<best){ target=hb.point.clone(); best=hb.distance }
      const bp=paperBin.position, topY=bp.y+BIN.h
      if(d.y<0){ const t=(topY-o.y)/d.y; if(t>0&&t<best){ const px=o.x+d.x*t, pz=o.z+d.z*t; if(Math.hypot(px-bp.x,pz-bp.z)<BIN.rTop){ target.set(px,topY,pz); best=t } } }
    }
    // not further than a good throw reaches
    const flat=Math.hypot(target.x-from.x,target.z-from.z); if(flat>6.5){ const k=6.5/flat; target.x=from.x+(target.x-from.x)*k; target.z=from.z+(target.z-from.z)*k }
    const dist=Math.hypot(target.x-from.x,target.z-from.z), T=THREE.MathUtils.clamp(.38+dist*.16,.38,1.15)
    const vel=new THREE.Vector3((target.x-from.x)/T,(target.y-from.y+.5*g*T*T)/T,(target.z-from.z)/T)
    return {vel,T,target,from}
  }
  // the dotted arc
  const arcMat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.92,depthTest:false})
  const ARC_OUT=new THREE.Color('#ffffff'), ARC_IN=new THREE.Color('#bdf0cc') // a pale mint when it's going in
  const ARC_MAX=140
  const arcDots=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),arcMat,ARC_MAX)
  arcDots.renderOrder=10; arcDots.frustumCulled=false; arcDots.visible=false; scene.add(arcDots)
  const dotM=new THREE.Matrix4(), dotP=new THREE.Vector3(), dotS=new THREE.Vector3(), arcPts=[]
  // the dotted arc: dots spaced evenly along the path (not in time), so it reads as one continuous dotted line from
  // your hand to where it lands
  const drawArc=({vel,T,from})=>{
    const g=9.8, steps=160; arcPts.length=0
    let len=0, prev=null
    // past the aim point it keeps falling: into the bin down to its bottom (seen through the mesh), or to the floor,
    // so you see where it ends up
    const bp=paperBin?.position, binBottom=bp?bp.y+PAPER.r+.01:-1e9, floorTop=floorY+PAPER.r
    let goesIn=false
    for(let i=0;i<=steps*2;i++){
      const t=T*i/steps, p=new THREE.Vector3(from.x+vel.x*t,from.y+vel.y*t-.5*g*t*t,from.z+vel.z*t)
      // coming down through the bin's opening, by the same rule the throw itself is judged by
      if(bp&&prev&&!goesIn&&prev.y>=bp.y+BIN.h&&p.y<bp.y+BIN.h){ const f=(prev.y-bp.y-BIN.h)/Math.max(prev.y-p.y,1e-6)
        goesIn=Math.hypot(prev.x+(p.x-prev.x)*f-bp.x,prev.z+(p.z-prev.z)*f-bp.z)<BIN.rTop+PAPER.r*.25 }
      if(t>T){ const inside=bp&&Math.hypot(p.x-bp.x,p.z-bp.z)<BIN.rTop; if(p.y<(inside?binBottom:floorTop))break }
      if(prev)len+=p.distanceTo(prev); arcPts.push({p,len}); prev=p
    }
    let n=0, next=.05, j=1
    while(j<arcPts.length&&n<ARC_MAX){
      while(j<arcPts.length&&arcPts[j].len<next)j++; if(j>=arcPts.length)break
      const a0=arcPts[j-1], a1=arcPts[j], k=(next-a0.len)/Math.max(a1.len-a0.len,1e-6); dotP.lerpVectors(a0.p,a1.p,k)
      // real size, like a trail of beads: bigger near you, smaller further off (perspective), evenly spaced
      dotS.setScalar(.0058); dotM.compose(dotP,camera.quaternion,dotS); arcDots.setMatrixAt(n++,dotM)
      next+=.045
    }
    arcDots.count=n; arcDots.instanceMatrix.needsUpdate=true; arcDots.visible=n>0
    arcMat.color.lerp(goesIn?ARC_IN:ARC_OUT,.3) // eases over in a few frames, no flicker at the edge
  }

  // not in the mood: the sheet in hand goes back where it came from, any thrown ones go back on the cabinet,
  // and the round (and its score) is over
  const tossQuit=()=>{
    tossCharge=null; tossAiming=false; aimClass(false)
    if(arcDots.visible){ arcDots.visible=false; arcMat.color.copy(ARC_OUT) }
    const held=tossCarry; if(held)tossHome(held)
    paperBalls.filter((x)=>x!==held&&x.mode!=='rest'&&x.mode!=='home'&&x.mode!=='vanish'&&x.mode!=='appear').forEach((x,i)=>tossRespawn(x,i))
    tossThrows=0; tossMade=0; tossDoneAt=0; tossGreeted=false
    window.dispatchEvent(new CustomEvent('paper-score',{detail:{reset:true}}))
    window.dispatchEvent(new CustomEvent('paper-quit'))
  }
  const onQuit=()=>tossQuit(); window.addEventListener('paper-put-back',onQuit)
  let tossSent=''
  const PAPER_WHITE=new THREE.Color('#f2efe6'), PAPER_HELD=new THREE.Color('#ffa070'), PAPER_GLOW=new THREE.Color('#ff9070') // (in the room's warm light these come out as #FFAA6E on screen)
  const tossStep=(dt)=>{
    if(tossCarry&&(state.system||focus||hold||performance.now()-tossCarryAt>45000))tossHome(tossCarry)
    const ch=tossCharge
    if(ch&&!ch.aiming&&!ch.moved&&tossCarry===ch.b&&performance.now()-ch.t0>ch.hold){ ch.aiming=true; tossAiming=true; aimClass(true); if(ch.touch)navigator.vibrate?.(8); state.yaw=ch.was.yaw; state.pitch=ch.was.pitch }
    if(ch&&ch.aiming)tossActiveAt=performance.now()
    if(ch&&ch.aiming&&tossCarry===ch.b){ const aim=aimSolve(ch.ndc); drawArc(aim);  }
    else if(arcDots.visible){ arcDots.visible=false; arcMat.color.copy(ARC_OUT) }
    let busy=!!tossCarry
    for(const b of paperBalls){
      const m=b.mesh
      // while you press and hold to aim it turns orange; let go and it's paper again
      const inHand=b.mode==='held'&&tossCharge?.aiming&&tossCharge.b===b?1:0; b.ink??=0
      if(b.ink!==inHand){ b.ink=Math.abs(inHand-b.ink)<.01?inHand:b.ink+(inHand-b.ink)*(1-Math.exp(-dt*11)); m.material.color.copy(PAPER_WHITE).lerp(PAPER_HELD,b.ink); m.material.emissive.copy(PAPER_GLOW).multiplyScalar(.35*b.ink); busy=true }
      if(b.mode==='held'){
        busy=true; b.t=Math.min(1,b.t+dt/.22); m.rotation.y+=dt*.6 // (placed in the hand by tossFollow, once the view has moved)
      }else if(b.mode==='vanish'){
        busy=true; b.t+=dt; const k=Math.min(1,b.t/.28); m.scale.copy(b.base).multiplyScalar(Math.max(.001,1-k*k))
        if(k>=1){ m.position.copy(b.rest.pos); m.quaternion.copy(b.rest.quat); m.scale.copy(b.base).multiplyScalar(.001); b.mode='appear'; b.t=-b.delay-.15 }
      }else if(b.mode==='appear'){
        busy=true; b.t+=reducedMotion?10:dt; const k=THREE.MathUtils.clamp(b.t/.34,0,1)
        // a small overshoot, like it was just set down
        const e=k<1?1+2.2*Math.pow(k-1,3)+1.2*Math.pow(k-1,2):1
        m.scale.copy(b.base).multiplyScalar(Math.max(.001,e)); if(k>=1){ m.scale.copy(b.base); b.mode='rest' }
      }else if(b.mode==='home'){
        busy=true; b.t=Math.min(1,b.t+dt/.8); const e=b.t<.5?4*b.t**3:1-Math.pow(-2*b.t+2,3)/2
        m.position.lerpVectors(b.from.pos,b.rest.pos,e); m.position.y+=Math.sin(Math.PI*e)*.18
        m.quaternion.copy(b.from.quat).slerp(b.rest.quat,e); if(b.t>=1)b.mode='rest'
      }else if(b.mode==='fly'){
        busy=true; b.t+=dt
        const n=4, h=dt/n, R=PAPER.r
        for(let k=0;k<n&&b.mode==='fly';k++){
          b.vel.y-=9.8*h; if(!b.noDrag)b.vel.multiplyScalar(1-.08*h) // a little air drag: paper is light (an aimed throw follows its arc exactly)
          const prev=m.position.clone(), next=prev.clone().addScaledVector(b.vel,h)
          // the bin: through the opening counts; the outside of the bin and its rim bounce it away
          if(paperBin){
            const bx=paperBin.position.x, bz=paperBin.position.z, by=paperBin.position.y, topY=by+BIN.h
            const dist=(p)=>Math.hypot(p.x-bx,p.z-bz)
            if(!b.inBin&&prev.y>=topY&&next.y<topY){ const f=(prev.y-topY)/Math.max(prev.y-next.y,1e-6), cx=prev.x+(next.x-prev.x)*f, cz=prev.z+(next.z-prev.z)*f
              const r=Math.hypot(cx-bx,cz-bz); if(r<BIN.rTop+R*.25)b.inBin=true; else if(r<BIN.rTop+R*1.3)b.rim=true }
            if(b.inBin){
              const rIn=BIN.rBottom-R*.9, r=dist(next)
              if(r>rIn){ next.x=bx+(next.x-bx)/r*rIn; next.z=bz+(next.z-bz)/r*rIn; b.vel.x*=-.3; b.vel.z*=-.3 }
              if(next.y<by+R+.004){ next.y=by+R+.004; b.vel.y=Math.abs(b.vel.y)*.2; b.vel.x*=.5; b.vel.z*=.5; if(b.vel.length()<.3){b.mode='in';b.vel.set(0,0,0)} }
            }else if(next.y<topY+R&&next.y>by){
              const r=dist(next); if(r<BIN.rTop+R&&r>BIN.rTop-R*1.2){ const nx=(next.x-bx)/r, nz=(next.z-bz)/r, vn=b.vel.x*nx+b.vel.z*nz
                if(vn<0){ b.vel.x-=1.45*vn*nx; b.vel.z-=1.45*vn*nz; b.vel.multiplyScalar(.6) } next.x=bx+nx*(BIN.rTop+R); next.z=bz+nz*(BIN.rTop+R); b.rim=true }
            }
          }
          // the room and its furniture
          if(b.mode==='fly'&&!b.inBin){
            const step=next.clone().sub(prev), len=step.length()
            if(len>1e-5){ sceneRay.set(prev,step.clone().divideScalar(len)); sceneRay.far=len+R
              const hit=sceneRay.intersectObject(model,true).find((x)=>visibleHit(x.object))
              if(hit&&hit.face){ const nrm=hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize(); if(nrm.dot(step)>0)nrm.negate()
                next.copy(hit.point).addScaledVector(nrm,R); const vn=b.vel.dot(nrm); b.vel.addScaledVector(nrm,-1.4*vn).multiplyScalar(.55)
                if(nrm.y>.6&&Math.abs(b.vel.y)<.5&&b.vel.length()<.35){ b.mode='still'; b.vel.set(0,0,0) } } }
            if(next.y<floorY+R){ next.y=floorY+R; b.vel.y=Math.abs(b.vel.y)*.3; b.vel.x*=.7; b.vel.z*=.7; if(b.vel.length()<.25){b.mode='still';b.vel.set(0,0,0)} }
            if(roomBounds){ const lo=roomBounds.min, hi=roomBounds.max
              if(next.x<lo.x+R){next.x=lo.x+R;b.vel.x=Math.abs(b.vel.x)*.35} if(next.x>hi.x-R){next.x=hi.x-R;b.vel.x=-Math.abs(b.vel.x)*.35}
              if(next.z<lo.z+R){next.z=lo.z+R;b.vel.z=Math.abs(b.vel.z)*.35} if(next.z>hi.z-R){next.z=hi.z-R;b.vel.z=-Math.abs(b.vel.z)*.35} }
          }
          m.position.copy(next)
        }
        m.rotation.x+=b.spin.x*dt; m.rotation.y+=b.spin.y*dt; m.rotation.z+=b.spin.z*dt; b.spin.multiplyScalar(1-dt*.6)
        if(b.t>7&&b.mode==='fly'){ b.mode='still'; b.vel.set(0,0,0) }
        if(b.mode==='in'){ tossMade++; tossSay({made:true,count:tossMade,throws:tossThrows}); window.dispatchEvent(new CustomEvent('paper-score',{detail:{made:tossMade,throws:Math.max(tossThrows,0)}})) }
        else if(b.mode==='still')tossSay({made:false,close:!!b.rim,miss:!b.rim,count:tossMade,throws:tossThrows})
        if(b.mode!=='fly'&&tossThrows>=5&&!paperBalls.some((x)=>x.mode==='fly'||x.mode==='held'))tossDoneAt=performance.now()
      }
    }
    // 30 s without touching the paper (picking it up, aiming, throwing): the round ends quietly. The score goes, and
    // the paper goes back to the cabinet for next time.
    if(!tossDoneAt&&(tossThrows>0||tossCarry)&&!paperBalls.some((x)=>x.mode==='fly'||x.mode==='home'||x.mode==='vanish'||x.mode==='appear')&&performance.now()-tossActiveAt>30000){
      tossThrows=0; tossMade=0; tossGreeted=false
      paperBalls.filter((x)=>x.mode!=='rest').forEach((x,i)=>tossRespawn(x,i))
      window.dispatchEvent(new CustomEvent('paper-score',{detail:{reset:true}}))
    }
    // five throws: the score, then all the paper goes back to the cabinet
    if(tossDoneAt){
      const since=performance.now()-tossDoneAt
      if(since>900&&tossThrows>=5){ tossSay({done:true,count:tossMade,throws:tossThrows}); tossThrows=-1 }
      if(since>(tossMade===5?6300:4200)){ tossDoneAt=0; tossThrows=0; tossMade=0; tossGreeted=false; paperBalls.filter((x)=>x.mode!=='rest').forEach((x,i)=>tossRespawn(x,i)); window.dispatchEvent(new CustomEvent('paper-score',{detail:{reset:true}})) }
    }
    // while a game is on (from picking up the first sheet until the round resets), the room's "Interact with…" cues
    // stay out of the way; close-ups keep theirs
    const playing=!state.system&&(!!tossCarry||tossThrows!==0||!!tossDoneAt||paperBalls.some((x)=>x.mode==='fly'||x.mode==='held'))
    if(playing!==tossPlaying){ tossPlaying=playing; document.body.classList.toggle('toss-playing',playing) }
    // (for the "Put it back" / "Exit game" button)
    const st=`${playing?1:0}${tossCarry?1:0}`
    if(st!==tossSent){ tossSent=st; window.dispatchEvent(new CustomEvent('paper-state',{detail:{playing,held:!!tossCarry}})) }
    return busy
  }
  // the paper in hand: placed after the camera has moved this frame, so it stays put in the view while you turn
  // (placed before, it trailed the view by a frame and shook as you panned)
  const tossFollow=()=>{
    if(!tossCarry||tossCarry.mode!=='held')return
    const b=tossCarry, m=b.mesh; camera.updateMatrixWorld()
    // in hand: low and to the right, like a real throwing hand, so it never covers what you're aiming at
    const aim=tossAim||{x:0,y:-.2}
    const want=camera.localToWorld(tv.set(.13+aim.x*.04,-.13+aim.y*.03,-.42))
    m.position.lerpVectors(b.from.pos,want,b.t<1?1-Math.pow(1-b.t,3):1); if(b.t>=1)m.position.copy(want)
  }
  const tapOpen=(event)=>{
    const spot=state.hotspot; if(!spot||state.system||state.allowOpen===false)return
    setNdc(event)
    tapRay.setFromCamera(tapNdc,camera)
    const hit=tapRay.intersectObjects(scene.children,true).find((h)=>h.object.isMesh&&visibleHit(h.object))
    if(!hit)return
    if((spot.obj&&isPart(hit.object,spot.obj))||hit.point.distanceTo(spot.pos)<Math.max(spot.reach||.2,.5))enterSystem() // fingers are big: anything around the object counts
  }
  const pointerUp=(event)=>{
    const p=pointer; pointer=null
    if(!p||event.type!=='pointerup')return
    const tap=Math.hypot(event.clientX-p.x0,event.clientY-p.y0)<10&&performance.now()-p.t0<(event.pointerType==='touch'?350:600)
    if(!tap)return
    if((event.pointerType==='mouse'&&tossCarry)||performance.now()<tossSwallowUntil)return // (a throw, or aiming one)
    // achievements: click / tap a certificate to see it; anywhere else goes back to the whole wall
    if(inAchievements()){ const id=pickCert(event); if(certSel&&(id===certSel||certFull))window.dispatchEvent(new CustomEvent('cert-tap')); else if(id)openCert(id); else backToWall(); return } // (tap the one you're at: full screen, and back)
    if(event.pointerType==='touch')tapOpen(event)
    else clickOpen(event)
  }
  // laptop: clicking an interactable object opens it, when you're in the space around it (where its cue shows)
  const STACK=/^(open-book|Line02[3-7]|Object02[1-5])$/
  const spotUnder=(event)=>{
    if(!hotspots.length)return null
    setNdc(event); tapRay.setFromCamera(tapNdc,camera)
    const hit=tapRay.intersectObjects(scene.children,true).find((h)=>h.object.isMesh&&visibleHit(h.object))
    if(!hit||hit.distance>6)return null
    for(let o=hit.object;o;o=o.parent){
      if(o.name==='box-file')return hotspots.find((h)=>h.id==='resume')||null
      if(STACK.test(o.name))return hotspots.find((h)=>h.id==='about')||null
      const h=hotspots.find((x)=>x.obj===o); if(h)return h
    }
    return null
  }
  const clickOpen=(event)=>{
    if(state.system||travel||state.allowOpen===false)return
    const spot=spotUnder(event); if(!spot)return
    if(spot!==state.hotspot){
      // only within the space around it where its cue would show: nothing happens for objects across the room
      if(Math.hypot(spot.pos.x-state.x,spot.pos.z-state.z)>1.6)return
      state.hotspot=spot; state.nearby=true; handlers.onHotspot?.(spot.id); handlers.onNearby?.(true)
    }
    enterSystem()
  }
  let hoverAt=0
  const hoverSpot=(event)=>{
    if(event.pointerType!=='mouse'||pointer||state.system||inAchievements())return
    const now=performance.now(); if(now-hoverAt<90)return; hoverAt=now
    const sp=state.allowOpen!==false&&!travel?spotUnder(event):null; canvas.style.cursor=sp&&(sp===state.hotspot||Math.hypot(sp.pos.x-state.x,sp.pos.z-state.z)<=1.6)?'pointer':''
  }
  // laptop: a hand cursor over the certificates that open
  const hoverCert=(event)=>{ if(pointer||event.pointerType!=='mouse'||!inAchievements())return; canvas.style.cursor=pickCert(event)?'pointer':'' }
  const pointerMove=(event)=>{
    // phones, on the achievements wall: swipe sideways to move along it (swipe left → further right)
    if(pointer&&pointer.id===event.pointerId&&inAchievements()&&!certSel&&wallPanMax>0){
      const [dx]=toLocal(event.clientX-pointer.x,event.clientY-pointer.y); pointer.x=event.clientX; pointer.y=event.clientY
      wallPan=THREE.MathUtils.clamp((wallPan??-wallPanMax)-dx/wallPxPerM,-wallPanMax,wallPanMax); return // swipe left → further right
    }
    if(!pointer||pointer.id!==event.pointerId||state.system||state.allowLook===false||tossAiming)return; const [dx,dy]=toLocal(event.clientX-pointer.x,event.clientY-pointer.y); pointer.x=event.clientX;pointer.y=event.clientY; const k=event.pointerType==='touch'?2.2:1 /* phones: a short swipe turns further */; state.yaw-=dx*.003*k;state.pitch=THREE.MathUtils.clamp(state.pitch-dy*.002*k,-.75,.32) }

  canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointermove',hoverCert);canvas.addEventListener('pointermove',hoverSpot);canvas.addEventListener('pointermove',hoverPaper);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp)
  const onWheel=(event)=>{event.preventDefault();camera.fov=THREE.MathUtils.clamp(camera.fov+Math.sign(event.deltaY)*2,46,80);camera.updateProjectionMatrix()}
  canvas.addEventListener('wheel',onWheel,{passive:false})
  const resize=()=>{const r={width:canvas.clientWidth,height:canvas.clientHeight};renderer.setSize(r.width,r.height,false);camera.aspect=r.width/Math.max(r.height,1);camera.updateProjectionMatrix()}
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize()
  const nowHour=new Date().getHours()+new Date().getMinutes()/60
  // `light` eases toward `lightTarget` (set from the time of day); `night` is the eased darkness.
  let frame=0,last=performance.now(),uiTime=0,lightTarget=lightAt(nowHour),light={...lightTarget},progress=light.night,night=light.night
  const walkDirection=new THREE.Vector3()
  // Frame pacing: at most 60 fps while something is happening (input in the last few seconds, the
  // camera moving, disco), 30 fps when the room is just sitting there. High-refresh screens would
  // otherwise draw 120 frames a second. If frames keep running slow, the resolution steps down a bit.
  let lastInput=performance.now(), lastDraw=0, lastShadow=0, slowFrames=0
  const poke=()=>{lastInput=performance.now()}
  // (a mouse just moving over the page changes nothing in the room: only presses, drags, keys and the wheel count,
  // so hovering over the bar or Nate doesn't make the room redraw at full rate for nothing)
  const pokeMove=(e)=>{ if(e.buttons||e.pointerType!=='mouse')poke() }
  ;['pointerdown','keydown','wheel','touchmove'].forEach((e)=>window.addEventListener(e,poke,{passive:true})); window.addEventListener('pointermove',pokeMove,{passive:true})
  // A card or panel opening over a room that's standing still gets the frames to itself: redrawing the room behind it
  // (a click counts as input, so it would be at full rate) is what made the cards stutter
  let cardUntil=0
  // (then it goes back to its idle pace, not the full rate the click asked for, while the card's text comes in)
  const onCard=(e)=>{ if((e.propertyName==='width'||e.propertyName==='height')&&e.target.matches?.('.pm,.pd,.wk,.cue,.mc,.mc-fold')){ cardUntil=performance.now()+(e.target.matches('.pm,.pd')?1100:600); lastInput=0 } }
  document.addEventListener('transitionrun',onCard)
  const lightSettled=()=>discoOn===(disco>.99)&&(discoOn||Math.abs(light.night-lightTarget.night)+Math.abs(light.warm-lightTarget.warm)<.004)
  const tick=(now)=>{
    // while the loading screen covers the room, draw it only twice a second (enough to get its shaders
    // compiled and textures uploaded early) so the loader's animation has the frame budget to itself
    // once it's been drawn a first time (shaders compiled), not at all until the loader goes
    if(window.__loaderUp){ if(window.__sceneWarm||now-loaderDraw<500){frame=requestAnimationFrame(tick);return} loaderDraw=now }
    if(now<cardUntil&&sceneBuilt&&!(pointer||travel||(focus&&!(focus.phase==='in'&&focus.t>=1&&!focus.chain))||hold||folder||pendingGo||pendingOut||keys.size||stick.x||stick.y||Math.abs(smoothTurn)>.001||Math.abs(smoothFwd)>.001||musicOn||tossPlaying||petT>=0||disco>.001)&&lightSettled()){frame=requestAnimationFrame(tick);return}
    const busy=now-lastInput<3000||now<timeUntil||pointer||travel||focus||hold||folder||keys.size||stick.x||stick.y||smoothTurn||smoothFwd||disco>.001||musicOn
    // busy: draw every frame the display gives us (a fixed 60 fps cap judders on 90/120 Hz phones); idle: ~30 fps
    if(!busy&&now-lastDraw<1000/30-2){frame=requestAnimationFrame(tick);return}
    const drawGap=now-lastDraw; lastDraw=now
    if(busy&&drawGap<200){ slowFrames=drawGap>24?slowFrames+1:Math.max(0,slowFrames-1); if(slowFrames>45&&pixelRatio>1){pixelRatio=Math.max(1,pixelRatio-.25);slowFrames=0} }
    // shadows don't move with the camera, so skip re-rendering them while walking (that spike every 250 ms was a stutter)
    // Shadows come from the sun alone, which never moves, so they only need redrawing when something that casts
    // one moves (a picked-up object, the résumé folder, the dogs being petted). While you walk or look around the
    // shadows don't change at all, so they're not recalculated mid-move (that was a dropped frame 4× a second);
    // a refresh once a second while standing still keeps them exact whatever else happens.
    const moving=travel||focus||keys.size||stick.x||stick.y||smoothTurn||smoothFwd||pointer||now<timeUntil
    // (petting: the dogs' shadows follow their hops ~10× a second, smoother than the old 4×, without a shadow pass every frame)
    if(hold||folder||(petT>=0&&now-lastShadow>95)||(!moving&&now-lastShadow>1000)){renderer.shadowMap.needsUpdate=true;lastShadow=now}
    const dt=Math.min((now-last)/1000,.04);last=now;uiTime+=dt
    tickPets(dt)
    if(tossStep(dt))lastInput=now
    // disco mode forces night; turning it off eases back to the time of day
    const lt=discoOn?{night:1,warm:0}:lightTarget
    // the time of day glides after the slider (~0.12 s), so the light never steps; only disco keeps its slow fade
    const lightRate=(discoOn||disco>.01)?2.2:8
    light.night=THREE.MathUtils.damp(light.night,lt.night,lightRate,dt); light.warm=THREE.MathUtils.damp(light.warm,lt.warm,lightRate,dt)
    disco+=((discoOn?1:0)-disco)*Math.min(1,dt*1.6); if(!discoOn&&disco<.002)disco=0
    progress=light.night
    night=progress*progress*(3-2*progress)
    const warm=light.warm
    scene.background.copy(dayColor).lerp(nightColor,night);scene.fog.color.copy(scene.background)
    exteriorMaterials.forEach((material)=>{material.uniforms.nightMix.value=progress;material.uniforms.time.value=now/1000})
    const lerp=THREE.MathUtils.lerp
    hemi.intensity=lerp(.95,.22,night);fill.intensity=lerp(.3,.12,night)
    sun.intensity=lerp(SUN_DAY,.3,night)*(1-warm*.25);sun.color.copy(sunDay).lerp(sunGold,warm).lerp(moonColor,night*(1-warm*.5))
    // Lamps come on during dusk, before it is fully dark.
    const lampsOn=THREE.MathUtils.smoothstep(progress,.3,.85)
    dayFillLights.forEach((entry)=>{entry.light.intensity=entry.max*(1-night)})
    // Shelf LEDs: a faint glow by day, full mood lighting at night.
    moodLights.forEach((entry)=>{const k=lerp(.12,1,lampsOn);entry.light.intensity=entry.max*k;entry.glow.emissiveIntensity=entry.glowMax*k})
    alwaysOnLights.forEach((entry)=>{entry.light.intensity=lerp(entry.day,entry.night,night)})
    nightLights.forEach((entry)=>{if(entry.light)entry.light.intensity=entry.max*lampsOn;if(entry.glow)entry.glow.emissiveIntensity=entry.glowMax*lampsOn})
    // Disco: the LED strips take party colours and pulse with the song; the warm lights go off.
    const mix=disco
    if(mix>.001||lastMix>0){
      lastMix=mix>.001?mix:0
      const t=now/1000, beat=musicOn?.7+.6*Math.min(1,musicSm*1.6):.9+.1*Math.sin(t*1.6)
      moodLights.forEach((entry,i)=>{
        entry.base??=entry.light.color.clone(); entry.glowBase??=entry.glow.emissive.clone()
        const c=discoHue(t,i*1.7,i%2?.6:.86,.05)
        entry.light.color.copy(entry.base).lerp(c,mix); entry.glow.emissive.copy(entry.glowBase).lerp(c,mix)
        entry.light.intensity=lerp(entry.light.intensity,entry.max*.9*beat,mix); entry.glow.emissiveIntensity=lerp(entry.glow.emissiveIntensity,3.6*beat,mix)
      })
      // RGB / disco: every warm light goes fully off (pendants, picture lights, the desk lamp)
      const warmOff=Math.min(1,mix)
      nightLights.forEach((entry)=>{
        if(entry.light)entry.light.intensity*=1-warmOff
        if(entry.glow&&!entry.led)entry.glow.emissiveIntensity*=1-warmOff
        if(entry.glow&&entry.led){entry.glowBase??=entry.glow.emissive.clone();entry.glow.emissive.copy(entry.glowBase).lerp(discoTmp.set('#22c8ff'),mix);entry.glow.emissiveIntensity=lerp(entry.glow.emissiveIntensity,3.4,mix)}
      })
      coveLights.forEach((d)=>{const c=discoHue(t,d.off,d.h,.05),on=mix>.001;d.strip.visible=d.plane.visible=on;d.glow.emissive.copy(c);d.glow.emissiveIntensity=4*mix*beat;d.glowMat.color.copy(c);d.glowMat.opacity=.85*mix*beat})
      alwaysOnLights.forEach((entry)=>{entry.light.intensity*=1-warmOff;if(entry.glow)entry.glow.emissiveIntensity=entry.glowMax*(1-warmOff)})
      fill.color.copy(fillBase).lerp(discoPurple,mix*.8); fill.intensity=lerp(fill.intensity,.14,mix)
      hemi.intensity*=1-.8*disco
    }
    if(windowSun){windowSun.intensity=lerp(2.1,.22,night);windowSun.color.copy(sunDay).lerp(sunGold,warm).lerp(moonColor,night*(1-warm*.5))}
    if (groundMaterial) groundMaterial.color.setRGB(1-.62*night,1-.58*night,1-.5*night)
    // keys, plus the phone's on-screen joystick (analog: a small push walks or turns slowly)
    const wantTurn=state.system?0:THREE.MathUtils.clamp(Number(keys.has('arrowright'))-Number(keys.has('arrowleft'))+stick.x,-1,1), wantFwd=state.system?0:THREE.MathUtils.clamp(Number(keys.has('arrowup'))-Number(keys.has('arrowdown'))+stick.y,-1,1)
    // laptop keys answer almost at once (~45 ms); turning lets go a touch faster still, so a tap doesn't overshoot
    const ease=1-Math.exp(-dt*(SNAPPY?22:9)), turnEase=1-Math.exp(-dt*(SNAPPY?(wantTurn?24:30):9)) // ~110 ms for the phone's stick
    smoothTurn+=(wantTurn-smoothTurn)*turnEase; smoothFwd+=(wantFwd-smoothFwd)*ease
    if(Math.abs(smoothTurn)<.004&&!wantTurn)smoothTurn=0; if(Math.abs(smoothFwd)<.004&&!wantFwd)smoothFwd=0
    const turn=smoothTurn, forward=smoothFwd
    if(turn&&!state.system)state.yaw-=turn*(SNAPPY?2.7:1.6)*dt // laptop: ~155° a second
    // Never inside furniture: if a glide to a place was cut short partway (the straight path can pass through the
    // almirah or a cabinet), step out to the nearest open floor at once, rather than letting you walk around inside
    if(!travel&&!state.system&&walkBounds&&!isFree(state.x,state.z)){const f=nearestFree(state.x,state.z);state.x=f.x;state.z=f.z}
    if(forward&&!state.system&&walkBounds){
      // forward = +1 walks ahead, -1 walks backwards.
      const step=WALK_SPEED*(SNAPPY?1.25:1)*dt // laptop walks a little faster
      walkDirection.set(-Math.sin(state.yaw)*forward,0,-Math.cos(state.yaw)*forward)
      const nextX=state.x+walkDirection.x*step, nextZ=state.z+walkDirection.z*step
      if(isFree(nextX,nextZ)){state.x=nextX;state.z=nextZ}
      else if(isFree(nextX,state.z))state.x=nextX   // slide along the obstacle
      else if(isFree(state.x,nextZ))state.z=nextZ
      if(walkBounds){state.x=THREE.MathUtils.clamp(state.x,walkBounds.min.x,walkBounds.max.x);state.z=THREE.MathUtils.clamp(state.z,walkBounds.min.z,walkBounds.max.z)}
    }
    // Walking to a spot from the shortcut buttons: ease position and view over ~1.2 s.
    if(travel){
      travel.t=Math.min(1,travel.t+dt/travel.duration); const e=travel.t<.5?4*travel.t**3:1-Math.pow(-2*travel.t+2,3)/2
      state.x=THREE.MathUtils.lerp(travel.from.x,travel.to.x,e); state.z=THREE.MathUtils.lerp(travel.from.z,travel.to.z,e)
      state.yaw=travel.from.yaw+travel.dYaw*e; state.pitch=THREE.MathUtils.lerp(travel.from.pitch,travel.to.pitch,e)
      if(travel.t>=1){travel=null;arrived=true}
    }
    // Which spot is the visitor at? The one in front of them and close enough (or right beside them).
    let active=null, best=Infinity, cands=[]
    // the computer and the certificates above it share a spot: whichever is nearer the line of sight wins
    // (split halfway between their elevations, nudged up so a level gaze favours the computer)
    const eyeY=floorY+EYE_HEIGHT, elevOf=(p)=>Math.atan2(p.y-eyeY,Math.max(.3,Math.hypot(p.x-state.x,p.z-state.z)))
    const vComp=hotspots.find((h)=>h.id==='projects'), vAch=hotspots.find((h)=>h.id==='achievements')
    const lookingUp=vComp&&vAch?state.pitch>(elevOf(vComp.pos)+elevOf(vAch.pos))/2+.08:false
    for(const spot of hotspots){
      const dx=spot.pos.x-state.x, dz=spot.pos.z-state.z, dist=Math.hypot(dx,dz)
      const ang=Math.abs(Math.atan2(Math.sin(Math.atan2(-dx,-dz)-state.yaw),Math.cos(Math.atan2(-dx,-dz)-state.yaw)))
      if(spot.front&&!inFrontOf(spot,ang))continue
      let score=dist+ang*1.2
      if(spot.vertical&&vComp&&vAch&&(spot.id==='achievements')!==lookingUp)continue
      const tight=spot.id==='music' // the speaker is small: you have to be facing it, close by
      if(tight?(dist<1.3&&ang<.45)||(dist<.9&&ang<.8):(dist<1.6&&ang<.55)||(dist<1.05&&ang<1))cands.push({spot,score,ang})
    }
    // the files (high on the shelf) and the speaker (on the cabinet top below them): where both would count, it's
    // where you look that decides, like the computer and the certificates (look up at the shelf: the files)
    const cFiles=cands.find((c)=>c.spot.id==='resume'), cSpeaker=cands.find((c)=>c.spot.id==='music')
    if(cFiles&&cSpeaker){
      // files straight ahead with the speaker well off to one side (standing right under the shelf): the files
      const up=cSpeaker.ang>cFiles.ang+.12||state.pitch>(elevOf(cFiles.spot.pos)+elevOf(cSpeaker.spot.pos))/2+.05 // the files win unless you're facing the speaker; look up for the files
      cands=cands.filter((c)=>c!==(up?cSpeaker:cFiles))
    }
    for(const c of cands)if(c.score<best){best=c.score;active=c.spot}
    // no flicker at the edge between two neighbours: the cue you have stays until another is clearly better
    const keep=state.hotspot&&cands.find((c)=>c.spot===state.hotspot)
    if(keep&&active!==state.hotspot&&keep.score<best+.15&&!(cFiles&&cSpeaker)){active=state.hotspot}
    // while the camera glides to a place picked from the bar (or the walkthrough demo), nothing it passes on the
    // way counts: no cue flashes up mid-pan; the destination's cue shows the moment it arrives
    if(travel)active=null
    // arrived in front of the cabinet after asking to open the files: open them now (a walk or drag on the way cancels it)
    if(openAfter&&!travel){
      const sp=arrived?hotspots.find((h)=>h.id===openAfter):null; openAfter=null
      if(sp){ active=sp; state.hotspot=sp; state.nearby=true; handlers.onHotspot?.(sp.id); handlers.onNearby?.(true); enterSystem() }
    }
    arrived=false
    if(active!==state.hotspot){state.hotspot=active;state.nearby=!!active;handlers.onHotspot?.(active?active.id:null);handlers.onNearby?.(!!active)}
    camera.position.set(state.x,roomBounds?floorY+EYE_HEIGHT:EYE_HEIGHT,state.z);camera.rotation.set(state.pitch,state.yaw,0)
    tossFollow()
    if(focus){
      const slow=focus.to.pivot?1.3:1 // the aimed glide (speaker) takes a little longer so it reads as one smooth move
      focus.t=Math.min(1,focus.t+dt/((focus.phase==='in'?(SNAPPY?.85:.95):(SNAPPY?.65:.72))*slow))
      let e=focus.t<.5?4*focus.t**3:1-Math.pow(-2*focus.t+2,3)/2
      if(focus.phase==='in'){
        if(focus.t>=1){const v=focusView(focus.to.id);if(v)focus.to=v} // follow window resizes
        // the next leg (Next certificate: wall → next one) starts here, from where this one ended
        if(focus.t>=1&&focus.chain){const c=focusView(focus.chain.id)||focus.chain; focus={...focus,t:0,from:{pos:focus.to.pos.clone(),quat:focus.to.quat.clone(),fov:focus.to.fov},to:c,chain:null}; e=0}
        if(focus.to.pivot)aimPath(focus.from.pos,focus.from.quat,focus.to.pos,focus.to.quat,focus.to.pivot,e)
        else{ camera.position.lerpVectors(focus.from.pos,focus.to.pos,e); tmpQ.copy(focus.from.quat).slerp(focus.to.quat,e); camera.quaternion.copy(tmpQ) }
        camera.fov=THREE.MathUtils.lerp(focus.from.fov,focus.to.fov,e)
      }else{
        tmpV.copy(camera.position); tmpQ.copy(camera.quaternion) // the normal walking view
        if(focus.to.pivot)aimPath(focus.from.pos,focus.from.quat,aimV.copy(tmpV),aimQ.copy(tmpQ),focus.to.pivot,e)
        else{ camera.position.lerpVectors(focus.from.pos,tmpV,e); camera.quaternion.copy(focus.from.quat).slerp(tmpQ,e) }
        camera.fov=THREE.MathUtils.lerp(focus.from.fov,focus.savedFov,e)
        if(focus.t>=1){camera.fov=focus.savedFov;focus=null}
      }
      camera.updateProjectionMatrix()
      // the desk lamp sits right beside the phone; ease the exposure down so the wood still reads
      renderer.toneMappingExposure=.9-.28*(focus&&!['music','achievements','projects'].includes(focus.to.id)&&!String(focus.to.id).startsWith('cert')?(focus.phase==='in'?e:1-e):0)
    } else renderer.toneMappingExposure=.9
    // a song playing on the speaker: the room dims a little
    musicDim+=((musicOn?1:0)-musicDim)*Math.min(1,dt*2.5)
    renderer.toneMappingExposure*=1-.16*musicDim
    // the ceiling pendants hang between the far end of the room and the certificate wall: hide their
    // fittings (not their light) while the wall close-up is on screen
    // (any close-up on the certificates: the pendants hang in front of the wall and read as a black bar)
    const hidePend=!!(focus&&(focus.to.id==='achievements'||String(focus.to.id).startsWith('cert')))
    if(hidePend!==pendantsHidden){pendantsHidden=hidePend;scene.traverse((o)=>{if(o.name==='linear-pendant')o.traverse((m)=>{if(m.isMesh)m.visible=!hidePend})})}
    // the speaker's top lights up while its song card is open
    if(!speakerObj)speakerObj=scene.getObjectByName('cabinet-speaker')
    const sg=speakerObj?.userData.glow
    if(sg){
      const want=state.system&&state.hotspot?.id==='music'?1:0
      sg.level+=(want-sg.level)*Math.min(1,dt*3)
      // while a song plays: the glow pulses with it and spins faster (the speaker itself stays put: the camera frames it)
      musicSm+=(musicLevel-musicSm)*Math.min(1,dt*10)
      sg.onMat.opacity=sg.level*(musicOn?.55+.45*Math.min(1,musicSm*1.8):1); sg.idle.opacity=.55*(1-sg.level)
      if(sg.level>.01)sg.on.rotation.z-=dt*(.7+(musicOn?2.4*musicSm:0))
    }
    if(uiTime>.12){handlers.onPosition?.({x:state.x,z:state.z,minX:walkBounds?.min.x??-1,maxX:walkBounds?.max.x??1,minZ:walkBounds?.min.z??-1,maxZ:walkBounds?.max.z??1});uiTime=0}
    if(hold){
      hold.t=Math.min(1,hold.t+dt/(hold.phase==='in'?1:.8))
      const e=hold.t<.5?4*hold.t**3:1-Math.pow(-2*hold.t+2,3)/2
      const to=hold.phase==='in'?heldPose():hold.obj.userData.rest
      hold.obj.position.lerpVectors(hold.from.pos,to.pos,e)
      // a small arc: rise a little more in the middle of the move
      if(hold.t<1)hold.obj.position.y+=Math.sin(Math.PI*e)*.05
      hold.obj.quaternion.copy(hold.from.quat).slerp(to.quat,e)
      camera.fov=THREE.MathUtils.lerp(hold.from.fov,hold.phase==='in'?HOLD_FOV:hold.savedFov,e); camera.updateProjectionMatrix()
      if(hold.phase==='out'&&hold.t>=1)hold=null
    }
    if(folder){
      const f=folder
      f.u=THREE.MathUtils.clamp(f.u+f.dir*dt/(f.dir>0?FOLDER_IN:FOLDER_OUT),0,1)
      const seg=(a,b)=>{const k=THREE.MathUtils.clamp((f.u-a)/(b-a),0,1);return k<.5?4*k**3:1-Math.pow(-2*k+2,3)/2}
      // slide out → turn to face the visitor, held back so the whole file shows → open → zoom in
      const s1=seg(0,.2), s2=seg(.2,.46), s3=seg(.46,.7), s4=seg(.7,1)
      // held back only as far as there's free room (worked out when it came off the shelf)
      const C=f.obj.userData.openCenter, far=f.far, maxD=f.maxD
      if(s4>0){const a=folderPose(far,C,maxD), b=folderPose(); f.obj.position.lerpVectors(a.pos,b.pos,s4); f.obj.quaternion.copy(b.quat)}
      else if(s2>0){const a=folderPose(far,C*s3,maxD); f.obj.position.lerpVectors(f.out,a.pos,s2); f.obj.position.y+=Math.sin(Math.PI*s2)*.03; f.obj.quaternion.copy(f.rest.quat).slerp(a.quat,s2)}
      else{f.obj.position.lerpVectors(f.rest.pos,f.out,s1); f.obj.quaternion.copy(f.rest.quat)}
      f.obj.userData.open(s3)
      if(f.dir<0&&f.u<=0){scene.remove(f.obj);f.obj.userData.dispose();f.box.visible=true;folder=null}
    }
    if(pendingOut&&!folder){ pendingOut=false; if(focus)focus={...focus,phase:'out',t:0,from:{pos:camera.position.clone(),quat:camera.quaternion.clone(),fov:camera.fov}} }
    if(pendingGo&&!folder&&!focus&&!hold&&!pendingOut&&!state.system){ const id=pendingGo; pendingGo=null; goTo(id) }
    // phones resize the page without always telling the observer (address bar, rotation)
    const size=renderer.getSize(tmpSize); if(Math.abs(size.x-canvas.clientWidth)>1||Math.abs(size.y-canvas.clientHeight)>1)resize()
        if(travel||keys.size||stick.x||stick.y||smoothTurn||smoothFwd||pointer)lastMove=now
        // a held close-up (the camera) is small and detailed: once it has landed, draw it at the screen's full sharpness
        const sharp=(hold&&hold.phase==='in'&&hold.t>=1)||(!SNAPPY&&certSel&&focus&&focus.t>=1&&now-focus.landedAt>800)
        if(focus&&focus.t>=1&&!focus.chain)focus.landedAt??=now
        const wantPR=now-lastMove<220||(SNAPPY&&certSel&&focus&&(focus.t<1||now-focus.landedAt<150))||(now<timeUntil&&!SNAPPY)?Math.min(pixelRatio,1):sharp?Math.min(window.devicePixelRatio||1,2):pixelRatio
        if(wantPR!==drawPR){drawPR=wantPR;renderer.setPixelRatio(drawPR);resize()}
        lightSets(now,now<timeUntil||!lightSettled()||(disco>.001&&disco<.999))
        // a close-up has landed once every camera / object move into it has finished (zoom, picked-up camera, résumé folder)
        const landed=state.system&&(!focus||(focus.phase==='in'&&(focus.t>=1||focus.soft)&&!focus.chain))&&(!hold||(hold.phase==='in'&&hold.t>=1))&&(!folder||(folder.dir>0&&folder.u>=1))
        if(landed!==camLanded){camLanded=landed;handlers.onSettled?.(landed)}
        renderer.render(scene,camera); if(sceneBuilt&&!window.__sceneWarm)window.__sceneWarm=performance.now() // first full draw done (shaders compiled)
        frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
  return {
    setTimeOfDay(hour){const t=lightAt(hour); if(Math.abs(t.night-lightTarget.night)+Math.abs(t.warm-lightTarget.warm)>.0005)timeUntil=performance.now()+1200; lightTarget=t},
    goTo(id){ goTo(id) },
    // the walkthrough's shortcut demo: walk to a spot even while walking is locked, then glide back
    getPose(){ return {x:state.x,z:state.z,yaw:state.yaw,pitch:state.pitch} },
    demoGo(id,duration){ goTo(id,true); if(travel&&duration)travel.duration=duration },
    goPose(p,duration=1.1){ if(!p||state.system)return; const dYaw=Math.atan2(Math.sin(p.yaw-state.yaw),Math.cos(p.yaw-state.yaw)); travel={t:0,duration,from:{x:state.x,z:state.z,yaw:state.yaw,pitch:state.pitch},to:{x:p.x,z:p.z,pitch:p.pitch},dYaw} },
    // from inside a close-up: close it (file back on the shelf, camera out) and only then walk to `id`
    switchTo(id){ if(!state.system){goTo(id);return} pendingGo=id; exitSystem(true) },
    openSpot(){ if(state.allowOpen!==false)enterSystem() },
    // for Nate: is the camera still on the move, and which places are on screen right now (nearest first)
    busy(){ return !!(travel||pendingGo||pendingOut||folder||(focus&&focus.phase==='out')||(hold&&hold.phase==='out')) },
    // something is still on its way back to its place (the file into the cabinet, the camera or the phone to the desk)
    puttingBack(){ return !!(folder||pendingOut||(hold&&hold.phase==='out')) },
    hotspotId(){ return state.hotspot?.id||null },
    inView(){
      const out=[]
      for(const h of hotspots){
        if(!h.pos)continue
        tmpV.copy(h.pos).project(camera)
        if(tmpV.z<1&&tmpV.x>-.95&&tmpV.x<.95&&tmpV.y>-.95&&tmpV.y<.95){
          const d=Math.hypot(h.pos.x-state.x,h.pos.z-state.z)
          out.push({id:h.id,dist:d,x:(tmpV.x+1)/2*canvas.clientWidth,y:(1-tmpV.y)/2*canvas.clientHeight})
        }
      }
      return out.sort((a,b)=>a.dist-b.dist)
    },
    // what Nate circles: where a place's object is on screen right now, and how big (null: behind you, or not there).
    // `on`: far enough into view to be worth circling; `off`: you've turned away from it; `out`: above or below the view
    spotBox(id){
      const h=hotspots.find((x)=>x.id===id); if(!h||!h.pos)return null
      const W=canvas.clientWidth, H=canvas.clientHeight
      if(!h.corners){ // its shape, measured once (these things stay where they are): a few hundred points off its surface
        const pts=[], meshes=[], bb=new THREE.Box3()
        if(h.obj){ h.obj.updateWorldMatrix(true,true); h.obj.traverse((m)=>{ if(m.isMesh&&m.visible&&m.geometry?.attributes?.position)meshes.push(m) }) }
        const all=meshes.reduce((n,m)=>n+m.geometry.attributes.position.count,0), every=Math.max(1,Math.floor(all/320))
        for(const m of meshes){ const n=m.geometry.attributes.position.count; for(let i=0;i<n;i+=Math.min(every,Math.max(1,n>>2)))pts.push(m.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(m.matrixWorld)) }
        if(!pts.length){ bb.setFromCenterAndSize(tmpV.copy(h.pos).setY(h.pos.y+.05),new THREE.Vector3(.36,.24,.36)); for(let i=0;i<8;i++)pts.push(new THREE.Vector3(i&1?bb.max.x:bb.min.x,i&2?bb.max.y:bb.min.y,i&4?bb.max.z:bb.min.z)) }
        h.corners=pts; h.mid=bb.setFromPoints(pts).getCenter(new THREE.Vector3())
      }
      tmpV.copy(h.mid).applyMatrix4(camera.matrixWorldInverse); if(tmpV.z>-.15)return null
      let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9
      for(const c of h.corners){ tmpV.copy(c).applyMatrix4(camera.matrixWorldInverse); tmpV.z=Math.min(tmpV.z,-.12); tmpV.applyMatrix4(camera.projectionMatrix); x0=Math.min(x0,tmpV.x);x1=Math.max(x1,tmpV.x);y0=Math.min(y0,tmpV.y);y1=Math.max(y1,tmpV.y) }
      const x=((x0+x1)/2+1)/2*W, y=(1-(y0+y1)/2)/2*H, pad=W<H?7:10
      const rx=Math.min(W*.42,Math.max(26,(x1-x0)*W/4*1.16+pad)), ry=Math.min(H*.3,Math.max(22,(y1-y0)*H/4*1.16+pad))
      return {x,y,rx,ry,on:x>W*.06&&x<W*.94, off:x<-4||x>W+4, out:y<H*.03||y>H*.97}
    },
    // first-visit walkthrough: which controls are live yet
    setControls({walk=true,look=true,open=true}={}){ state.allowWalk=walk; state.allowLook=look; state.allowOpen=open; if(!walk){keys.clear();stick.x=stick.y=0} },
    closeSystem(){ exitSystem() },
    // Where the phone's screen is on the page once the camera has settled over it (null until then).
    // Where the close-up surface (phone screen, book pages) is on the page once the camera has
    // settled over it (null until then).
    focusRect(id){
      // (also while panning across the book from one page to the other)
      if(!focus||focus.phase!=='in'||(focus.t<1&&!focus.pan)||focus.to.id!==id)return null
      const spec=FOCUS[id], obj=scene.getObjectByName(spec.name); if(!obj)return null
      // relative to the canvas (the overlay covers it exactly), using its CSS size
      const W=canvas.clientWidth, H=canvas.clientHeight, w=spec.rect.w/2, l=spec.rect.l/2
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
      for(const [x,z] of [[-w,-l],[w,-l],[w,l],[-w,l]]){
        tmpV.set(x,spec.rect.y,z).applyMatrix4(obj.matrixWorld).project(camera)
        const px=(tmpV.x+1)/2*W, py=(1-tmpV.y)/2*H
        x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)
      }
      return {left:x0,top:y0,width:x1-x0,height:y1-y0,radius:(x1-x0)*spec.rect.r/spec.rect.w,rotated:!!focus.to.turn}
    },
    phoneScreenRect(){ return this.focusRect('contact') },
    // the song card: how loud the preview is right now (0–1), and whether one is playing
    setMusic({level=0,playing=false}={}){ musicLevel=level; musicOn=playing },
    setDisco(on){ discoOn=!!on },
    // the phone joystick: x = turn (right +), y = walk (forward +), each -1…1
    setStick(x,y){ if(state.system||state.allowWalk===false){stick.x=stick.y=0;return} stick.x=x; stick.y=y; if(x||y)travel=null },
    // phones: show the left (-1) or right (1) page of the open book
    setBookSide(side){ if(side===bookSide)return; bookSide=side; if(state.system&&focus?.to.id==='about'&&sideways())refocus(focusView('about'),null,true) },
    // achievements: open / step through / leave the certificates
    openCert(id){ if(inAchievements())openCert(id) },
    nextCert(step=1){ if(inAchievements())nextCert(step) },
    hopCert(id){ if(inAchievements())hopCert(id) },
    backToWall(){ backToWall() },
    setCertFull(on){ if(certFull===on)return; certFull=on; reframeCert() },
    setCertPad(px){ if(Math.abs(certPad-px)<2)return; certPad=px; reframeCert() },
    setCertArea(r){ if(certArea&&['l','t','r','b'].every((k)=>Math.abs(certArea[k]-r[k])<2))return; certArea=r; reframeCert() },
    certRatio(id){ const o=certFrame(id)?.userData.outer; return o?o.h/o.w:.8 },
    // the certificate on screen once the camera has settled on it: {id, left, top, width, height} (null until then)
    // the first certificate on the wall, where it is on screen (Nate circles it the first time)
    wallBox(){
      if(!inAchievements()||certSel||!focus||focus.t<1||focus.phase!=='in')return null
      const f=certFrame(certIds()[0]); if(!f)return null
      const o=f.userData.outer, W=canvas.clientWidth, H=canvas.clientHeight, P=[[-1,-1],[1,1]].map(([a,b])=>{ const v=f.localToWorld(new THREE.Vector3(a*o.w/2,b*o.h/2,0)).project(camera); return [(v.x+1)/2*W,(1-v.y)/2*H] })
      return {x:Math.min(P[0][0],P[1][0]),y:Math.min(P[0][1],P[1][1]),w:Math.abs(P[1][0]-P[0][0]),h:Math.abs(P[1][1]-P[0][1])}
    },
    certRect(){
      if(!focus||focus.phase!=='in'||focus.t<1||focus.chain||!String(focus.to.id).startsWith('cert:'))return null
      const id=focus.to.id.slice(5), f=certFrame(id); if(!f)return null
      const art=f.userData.art, W=canvas.clientWidth, H=canvas.clientHeight; art.updateWorldMatrix(true,false)
      const g=art.geometry.parameters; let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        tmpV.set(a*g.width/2,b*g.height/2,0).applyMatrix4(art.matrixWorld).project(camera)
        const px=(tmpV.x+1)/2*W, py=(1-tmpV.y)/2*H
        x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)
      }
      // and the whole frame's bottom edge (the phone's details card starts below it)
      const o=f.userData.outer; f.updateWorldMatrix(true,false)
      tmpV.set(0,-o.h/2,0).applyMatrix4(f.matrixWorld).project(camera)
      return {id,left:x0,top:y0,width:x1-x0,height:y1-y0,frameBottom:(1-tmpV.y)/2*H}
    },
    // The iMac's screen once the camera has settled in front of it (null until then).
    computerScreenRect(){
      if(!focus||focus.phase!=='in'||focus.t<1||focus.to.id!=='projects')return null
      const sc=screenInfo(); if(!sc)return null
      const W=canvas.clientWidth, H=canvas.clientHeight
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
      for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        tmpV.copy(sc.c).addScaledVector(sc.R,a*sc.w/2).addScaledVector(sc.U,b*sc.h/2).project(camera)
        const px=(tmpV.x+1)/2*W, py=(1-tmpV.y)/2*H
        x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)
      }
      return {left:x0,top:y0,width:x1-x0,height:y1-y0,rotated:!!focus.to.turn}
    },
    // The résumé sheet in the open file, once it has settled in front of the visitor (null until then).
    resumeRect(){
      if(!folder||folder.dir<0||folder.u<1)return null
      const s=folder.obj.userData.sheet; s.updateWorldMatrix(true,false)
      const W=canvas.clientWidth, H=canvas.clientHeight
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
      for(const [x,y] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]){
        tmpV.set(x,y,0).applyMatrix4(s.matrixWorld).project(camera)
        const px=(tmpV.x+1)/2*W, py=(1-tmpV.y)/2*H
        x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)
      }
      return {left:x0,top:y0,width:x1-x0,height:y1-y0}
    },
    // The rendered résumé page, laid on the sheet in the file (aspect = height / width).
    setResumeInsets({bottom=null,full=false}={}){ resumeBottom=bottom; resumeFull=full },
    setResumePage(canvas,aspect){ resumePage={canvas,aspect}; folder?.obj.userData.setPage(canvas,aspect) },
    // The camera's rear screen once it has been picked up (null until then).
    cameraScreenRect(){
      if(!hold||hold.phase!=='in'||hold.t<1)return null
      const W=canvas.clientWidth, H=canvas.clientHeight, s=CAMERA_SCREEN
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
      hold.obj.updateMatrixWorld(true)
      for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        tmpV.set(s.x+dx*s.w/2,s.y+dy*s.h/2,s.z).applyMatrix4(hold.obj.matrixWorld).project(camera)
        const px=(tmpV.x+1)/2*W, py=(1-tmpV.y)/2*H
        x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)
      }
      // the camera body's left/right edges on the page, for the buttons either side
      let bx0=Infinity,bx1=-Infinity,by0=Infinity,by1=-Infinity
      for(const dx of [-.0525,.0525]){ tmpV.set(dx,.03,0).applyMatrix4(hold.obj.matrixWorld).project(camera); const px=(tmpV.x+1)/2*W, py=(1-tmpV.y)/2*H; bx0=Math.min(bx0,px); bx1=Math.max(bx1,px); by0=Math.min(by0,py); by1=Math.max(by1,py) }
      return {left:x0,top:y0,width:x1-x0,height:y1-y0,bodyLeft:bx0,bodyRight:bx1,bodyTop:by0,bodyBottom:by1,rotated:sideways()}
    },
    goToSpot(index){if(!spots[index])return;const spot=nearestFree(spots[index].x,spots[index].z);state.x=spot.x;state.z=spot.z;const target=index===3?spots[0]:desk;state.yaw=target?Math.atan2(-(target.x-state.x),-(target.z-state.z)):-Math.PI/2;state.pitch=0},
    dispose(){disposed=true;document.removeEventListener('transitionrun',onCard);document.body.classList.remove('toss-aiming','toss-playing');window.removeEventListener('paper-put-back',onQuit);window.dispatchEvent(new CustomEvent('paper-state',{detail:{playing:false,held:false}}));mgr.itemStart=prevStart;mgr.itemEnd=prevEnd;cancelAnimationFrame(frame);['pointerdown','keydown','wheel','touchmove'].forEach((e)=>window.removeEventListener(e,poke));window.removeEventListener('pointermove',pokeMove);observer.disconnect();window.removeEventListener('keydown',onDown);window.removeEventListener('keyup',onUp);window.removeEventListener('blur',clearKeys);canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointermove',hoverCert);canvas.removeEventListener('pointermove',hoverSpot);canvas.removeEventListener('pointermove',hoverPaper);canvas.removeEventListener('pointerup',pointerUp);canvas.removeEventListener('pointercancel',pointerUp);canvas.removeEventListener('wheel',onWheel);scene.traverse((object)=>{object.geometry?.dispose();if(Array.isArray(object.material))object.material.forEach((m)=>m.dispose());else object.material?.dispose()});groundMaterial?.map?.dispose();wallTexture.dispose();wallSource.dispose();floorTexture.dispose();cabinetTexture.dispose();doorTexture.dispose();desktopTexture.userData.dispose?.();desktopTexture.dispose();exteriorTexture.dispose();renderer.dispose()},
  }
}

export default function OfficeScene({sceneRef,onPosition,onNearby,onHotspot,onSystem,onReady,onProgress,onCert,onSettled}){
  const canvasRef=useRef(null), settledRef=useRef(onSettled); settledRef.current=onSettled
  useEffect(()=>{if(!canvasRef.current)return undefined;const office=createScene(canvasRef.current,{onPosition,onNearby,onHotspot,onSystem,onReady,onProgress,onCert,onSettled:(v)=>settledRef.current?.(v)});sceneRef.current=office;return()=>{office.dispose();if(sceneRef.current===office)sceneRef.current=null}},[sceneRef,onPosition,onNearby,onHotspot,onSystem,onReady,onProgress,onCert])
  return <canvas ref={canvasRef} className="office-canvas" aria-label="First-person walkthrough of the home office. Use arrow keys to move, drag to look, and press Enter at the work desk." />
}
