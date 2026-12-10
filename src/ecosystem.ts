import * as T from 'three'
import { layout } from './layout'
import { createTrack, type TrackSample } from './track'
import { agvCharger, crossDockLoop, droneAisles, droneLoop, floorAuditLoop, walkerLoops } from './flows'
import { createLightWash, type GlowLayer } from './glow'

type Box = (
  parent: T.Object3D, color: number, x: number, y: number, z: number,
  width: number, height: number, depth: number,
) => T.Mesh

// Clean test-facility palette: white panels, graphite trim, blue and orange signal light.
export const lab = {
  panel: 0xeef2f4,
  trim: 0x2b343c,
  graphite: 0x3b4650,
  shell: 0xf4f7f9,
  blue: 0x3cbcff,
  orange: 0xff8c26,
  green: 0x52f0a6,
  white: 0xe6f6ff,
  warm: 0xffcf8a,
}

const smooth = (value: number, from: number, to: number) => T.MathUtils.smoothstep(value, from, to)

function wallPanelTexture(anisotropy: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const paint = canvas.getContext('2d')!
  const tones = ['#f3f6f7', '#eceff2', '#f6f8f9', '#e7ebee', '#f1f4f6']
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const x = column * 128
      const y = row * 128
      paint.fillStyle = tones[(row * 7 + column * 3) % tones.length]
      paint.fillRect(x, y, 128, 128)
      const shade = paint.createLinearGradient(x, y, x, y + 128)
      shade.addColorStop(0, '#ffffff80')
      shade.addColorStop(.55, '#ffffff00')
      shade.addColorStop(1, '#9aa6b026')
      paint.fillStyle = shade
      paint.fillRect(x, y, 128, 128)
      paint.fillStyle = '#ffffffb0'
      paint.fillRect(x + 3, y + 3, 122, 2)
      paint.fillRect(x + 3, y + 3, 2, 122)
    }
  }
  paint.fillStyle = '#7f8b95'
  for (let i = 0; i <= 4; i++) {
    paint.fillRect(i * 128 - 2, 0, 4, 512)
    paint.fillRect(0, i * 128 - 2, 512, 4)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = anisotropy
  return texture
}

type Sign = { number: string; lines: string[]; accent: number }
function signAtlas(signs: Sign[], anisotropy: number) {
  const width = 512
  const height = 640
  const canvas = document.createElement('canvas')
  canvas.width = width * signs.length
  canvas.height = height
  const paint = canvas.getContext('2d')!
  signs.forEach(({ number, lines, accent }, index) => {
    const left = index * width
    paint.fillStyle = '#f7f9fa'
    paint.fillRect(left, 0, width, height)
    paint.strokeStyle = '#c3ccd3'
    paint.lineWidth = 6
    paint.strokeRect(left + 3, 3, width - 6, height - 6)
    paint.fillStyle = '#1c2329'
    paint.font = '900 250px Arial, sans-serif'
    paint.textBaseline = 'alphabetic'
    paint.fillText(number, left + 40, 250, width - 80)
    paint.fillRect(left + 44, 292, width - 88, 7)
    paint.font = '700 62px Arial, sans-serif'
    lines.forEach((line, row) => paint.fillText(line, left + 44, 380 + row * 70, width - 88))
    paint.fillStyle = `#${accent.toString(16).padStart(6, '0')}`
    paint.fillRect(left + 44, 540, width - 88, 26)
    paint.fillStyle = '#6b7680'
    paint.font = '700 26px Arial, sans-serif'
    paint.fillText('HDC WANGNOI', left + 44, 610)
  })
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

function controlRoomTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 144
  const paint = canvas.getContext('2d')!
  const room = paint.createLinearGradient(0, 0, 0, 144)
  room.addColorStop(0, '#fff6e2')
  room.addColorStop(.5, '#f3d9a8')
  room.addColorStop(1, '#b98d5a')
  paint.fillStyle = room
  paint.fillRect(0, 0, 512, 144)
  paint.fillStyle = '#fffdf6'
  for (let x = 24; x < 512; x += 96) paint.fillRect(x, 8, 58, 7)
  for (let x = 30; x < 500; x += 120) {
    paint.fillStyle = '#3a3f46'
    paint.fillRect(x, 92, 92, 52)
    paint.fillStyle = '#1e2731'
    paint.fillRect(x + 14, 58, 30, 22)
    paint.fillRect(x + 50, 58, 30, 22)
    paint.fillStyle = '#69d0ff'
    paint.fillRect(x + 16, 60, 26, 18)
    paint.fillRect(x + 52, 60, 26, 18)
  }
  paint.fillStyle = '#2b3036'
  for (const [x, h] of [[96, 66], [252, 70], [392, 64]]) {
    paint.beginPath()
    paint.ellipse(x, 144 - h - 10, 9, 11, 0, 0, Math.PI * 2)
    paint.fill()
    paint.fillRect(x - 13, 144 - h, 26, h)
  }
  const glare = paint.createLinearGradient(0, 0, 512, 144)
  glare.addColorStop(.2, '#ffffff00')
  glare.addColorStop(.3, '#ffffff55')
  glare.addColorStop(.36, '#ffffff00')
  glare.addColorStop(.62, '#ffffff00')
  glare.addColorStop(.66, '#ffffff33')
  glare.addColorStop(.7, '#ffffff00')
  paint.fillStyle = glare
  paint.fillRect(0, 0, 512, 144)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

/** Static set dressing. Call before the scene's static fixtures are batched. */
export function dressLab(scene: T.Scene, box: Box, glow: Box, anisotropy: number) {
  const disposables: { dispose(): void }[] = []
  const panelTexture = wallPanelTexture(anisotropy)
  const panelMaterial = new T.MeshStandardMaterial({ color: 0xffffff, map: panelTexture, roughness: .62 })
  disposables.push(panelTexture, panelMaterial)
  const panelSize = 6.4
  const baseHeight = .74
  // Wall faces that look into the hall, with their inward normal.
  const faces = layout.walls.map(wall => {
    const alongX = wall.w > wall.d
    const length = alongX ? wall.w : wall.d
    const normal = alongX ? -Math.sign(wall.z) : -Math.sign(wall.x)
    const face = alongX ? wall.z + normal * (wall.d / 2 + .006) : wall.x + normal * (wall.w / 2 + .006)
    return { wall, alongX, length, normal, face }
  })
  const at = (face: typeof faces[number], along: number, out = 0): [number, number] => face.alongX
    ? [face.wall.x + along, face.face + face.normal * out]
    : [face.face + face.normal * out, face.wall.z + along]

  for (const face of faces) {
    const height = face.wall.height - baseHeight - .42
    const geometry = new T.PlaneGeometry(face.length, height)
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * face.length / panelSize, uv.getY(i) * height / panelSize)
    disposables.push(geometry)
    const mesh = new T.Mesh(geometry, panelMaterial)
    const [x, z] = at(face, 0)
    mesh.position.set(x, baseHeight + height / 2, z)
    mesh.rotation.y = face.alongX ? (face.normal > 0 ? 0 : Math.PI) : (face.normal > 0 ? Math.PI / 2 : -Math.PI / 2)
    scene.add(mesh)

    // Recessed light channel under the coping, then a row of tall light panels.
    const topY = face.wall.height - .66
    const [cx, cz] = at(face, 0, .03)
    const long = face.length - .6
    box(scene, lab.trim, cx, topY, cz, face.alongX ? long : .05, .26, face.alongX ? .05 : long)
    const [lx, lz] = at(face, 0, .06)
    glow(scene, lab.blue, lx, topY, lz, face.alongX ? long - .2 : .03, .075, face.alongX ? .03 : long - .2)
  }

  const [south, east] = [faces.find(face => face.alongX)!, faces.find(face => !face.alongX)!]
  const signs: (Sign & { face: typeof south; along: number })[] = [
    { face: south, along: -36, number: '02', lines: ['RACK', 'STORAGE'], accent: lab.orange },
    { face: south, along: 35.7, number: '08', lines: ['ON FLOOR', 'STORAGE'], accent: lab.blue },
    { face: east, along: -4.2, number: '03', lines: ['OUTBOUND', 'LOADING'], accent: lab.orange },
  ]
  const windowSpan = { face: east, from: 7.5, to: 16.5 }
  const lightPanels: { face: typeof south; along: number }[] = []
  for (const face of [south, east]) {
    for (let along = -face.length / 2 + 5; along < face.length / 2 - 4; along += 10.5) {
      const busy = signs.some(sign => sign.face === face && Math.abs(sign.along - along) < 3.4)
        || (face === windowSpan.face && along > windowSpan.from - 2 && along < windowSpan.to + 2)
      if (!busy) lightPanels.push({ face, along })
    }
  }
  for (const { face, along } of lightPanels) {
    const [bx, bz] = at(face, along, .03)
    box(scene, lab.trim, bx, 3.55, bz, face.alongX ? .62 : .05, 2.95, face.alongX ? .05 : .62)
    const [gx, gz] = at(face, along, .06)
    glow(scene, 0x9fdcff, gx, 3.55, gz, face.alongX ? .44 : .03, 2.72, face.alongX ? .03 : .44)
  }

  const atlas = signAtlas(signs, anisotropy)
  const signMaterial = new T.MeshBasicMaterial({ map: atlas, color: 0xe9eef1 })
  disposables.push(atlas, signMaterial)
  signs.forEach(({ face, along }, index) => {
    const geometry = new T.PlaneGeometry(2.6, 3.25)
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / signs.length)
    disposables.push(geometry)
    const [bx, bz] = at(face, along, .04)
    box(scene, lab.trim, bx, 4.1, bz, face.alongX ? 2.8 : .08, 3.45, face.alongX ? .08 : 2.8)
    const sign = new T.Mesh(geometry, signMaterial)
    const [sx, sz] = at(face, along, .09)
    sign.position.set(sx, 4.1, sz)
    sign.rotation.y = face.alongX ? (face.normal > 0 ? 0 : Math.PI) : (face.normal > 0 ? Math.PI / 2 : -Math.PI / 2)
    scene.add(sign)
  })

  // A lit control-room window high on the east wall.
  {
    const { face, from, to } = windowSpan
    const span = to - from
    const middle = (from + to) / 2
    const roomTexture = controlRoomTexture()
    const glassMaterial = new T.MeshBasicMaterial({ map: roomTexture })
    const glassGeometry = new T.PlaneGeometry(span, 2.25)
    disposables.push(roomTexture, glassMaterial, glassGeometry)
    const [fx, fz] = at(face, middle, .05)
    box(scene, lab.trim, fx, 4.35, fz, face.alongX ? span + .5 : .1, 2.75, face.alongX ? .1 : span + .5)
    const glass = new T.Mesh(glassGeometry, glassMaterial)
    const [gx, gz] = at(face, middle, .11)
    glass.position.set(gx, 4.35, gz)
    glass.rotation.y = face.normal > 0 ? Math.PI / 2 : -Math.PI / 2
    scene.add(glass)
    for (let along = from; along <= to + .01; along += span / 4) {
      const [mx, mz] = at(face, along, .16)
      box(scene, lab.graphite, mx, 4.35, mz, .12, 2.3, .12)
    }
    const [sx, sz] = at(face, middle, .3)
    box(scene, lab.graphite, sx, 3.17, sz, face.alongX ? span + .7 : .5, .12, face.alongX ? .5 : span + .7)
  }

  // Charging furniture for the robots.
  box(scene, lab.trim, agvCharger.x, .07, agvCharger.z - .05, 1.05, .14, .55)
  box(scene, lab.shell, agvCharger.x, .55, agvCharger.z - .12, .78, .86, .32)
  glow(scene, lab.green, agvCharger.x, .72, agvCharger.z + .05, .34, .16, .02)
  glow(scene, lab.blue, agvCharger.x, .35, agvCharger.z + .05, .56, .04, .02)
  for (const aisle of droneAisles) {
    box(scene, lab.trim, aisle.x, .05, aisle.pad, 1.35, .1, 1.35)
    box(scene, lab.graphite, aisle.x, .105, aisle.pad, 1.05, .02, 1.05)
    for (const side of [-1, 1]) {
      glow(scene, lab.orange, aisle.x + side * .6, .115, aisle.pad, .05, .02, 1.2)
      glow(scene, lab.orange, aisle.x, .115, aisle.pad + side * .6, 1.2, .02, .05)
    }
  }

  // Daylight falling through the open dock doors.
  const wash = createLightWash()
  for (const { at: [x, z], open, width, height } of layout.dockDoors) {
    if (!open) continue
    const half = width / 2
    wash.quad([[x - half, .045, z + .2], [x + half, .045, z + .2], [x + width * 1.05, .045, z + 9.5], [x - width * 1.05, .045, z + 9.5]],
      [0xfff0cf, 0xfff0cf, 0, 0], .13)
    wash.quad([[x - half, 0, z + .22], [x + half, 0, z + .22], [x + half, height * .9, z + .22], [x - half, height * .9, z + .22]],
      [0xffe6b5, 0xffe6b5, 0, 0], .1)
  }
  const shafts = wash.build(scene)
  disposables.push(shafts)

  return { dispose() { disposables.forEach(item => item.dispose()) } }
}

type Worker = { person: T.Group; shade: T.Mesh }

export function createEcosystem<W extends Worker>(options: {
  scene: T.Scene
  box: Box
  glow: Box
  shadow: (x: number, z: number, width: number, depth: number) => T.Mesh
  createWorker: () => W
  pose: (worker: W, action: 'walk' | 'check', time: number) => void
}) {
  const { scene, box, glow, shadow, createWorker, pose } = options
  const world = new T.Vector3()
  const toWorld = (sample: TrackSample, x: number, y: number, z: number) => {
    const sin = Math.sin(sample.heading)
    const cos = Math.cos(sample.heading)
    return world.set(sample.x + x * cos + z * sin, sample.y + y, sample.z - x * sin + z * cos)
  }

  function createAgv(variant: 'carrier' | 'auditor') {
    const root = new T.Group()
    root.scale.setScalar(1.25)
    scene.add(root)
    const shade = shadow(0, 0, .9, 1.15)
    box(root, lab.trim, 0, .085, 0, .9, .11, 1.2)
    box(root, lab.shell, 0, .25, 0, .84, .24, 1.12)
    box(root, lab.graphite, 0, .382, 0, .7, .035, .96)
    box(root, 0x12171c, 0, .26, .565, .38, .12, .02)
    for (const end of [-1, 1]) glow(root, lab.blue, 0, .17, end * .567, .64, .045, .02)
    for (const side of [-1, 1]) glow(root, lab.blue, side * .425, .17, 0, .02, .045, .96)
    const cargo = new T.Group()
    cargo.position.y = .4
    root.add(cargo)
    if (variant === 'carrier') {
      box(cargo, 0x1f6fc0, 0, .2, 0, .66, .4, .84)
      box(cargo, 0x175894, 0, .41, 0, .7, .04, .88)
      box(cargo, 0xf0f4f7, .335, .22, .12, .012, .12, .24)
    } else {
      box(cargo, lab.graphite, 0, .55, -.3, .07, 1.1, .07)
      box(cargo, lab.trim, 0, 1.12, -.26, .26, .14, .16)
      glow(cargo, lab.blue, 0, 1.12, -.175, .18, .05, .012)
    }
    return { root, cargo, shade }
  }

  const carrier = { ...createAgv('carrier'), track: createTrack(crossDockLoop, 2.3), sample: undefined as unknown as TrackSample, phase: 11 }
  carrier.sample = carrier.track.newSample()
  const auditor = { ...createAgv('auditor'), track: createTrack(floorAuditLoop, 1.6), sample: undefined as unknown as TrackSample, phase: 4 }
  auditor.sample = auditor.track.newSample()

  const beamGeometry = new T.BufferGeometry()
  {
    const positions: number[] = []
    const colors: number[] = []
    for (const side of [-1, 1]) {
      positions.push(0, -.05, 0, side * .93, -1.05, 0, side * .93, .55, 0)
      colors.push(.18, .55, 1, .02, .16, .34, .02, .16, .34)
    }
    beamGeometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    beamGeometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  }
  const drones = droneAisles.map((aisle, index) => {
    const root = new T.Group()
    root.rotation.order = 'YXZ'
    // Drawn larger than life so the drones read at the overview zoom.
    root.scale.setScalar(1.75)
    scene.add(root)
    const shade = shadow(0, 0, .5, .5)
    box(root, lab.shell, 0, 0, 0, .46, .13, .46)
    box(root, lab.trim, 0, .085, 0, .28, .05, .28)
    box(root, 0x12171c, 0, -.09, .16, .12, .07, .1)
    for (const angle of [Math.PI / 4, -Math.PI / 4]) {
      const arm = box(root, lab.graphite, 0, .02, 0, 1.0, .035, .06)
      arm.rotation.y = angle
    }
    for (const side of [-1, 1]) box(root, lab.graphite, side * .17, -.15, 0, .03, .03, .44)
    const rotors = [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => {
      const rotor = new T.Group()
      rotor.position.set(sx * .354, .065, sz * .354)
      root.add(rotor)
      box(rotor, 0x6d7a85, 0, 0, 0, .4, .012, .05)
      box(rotor, lab.trim, 0, -.02, 0, .07, .04, .07)
      return rotor
    })
    glow(root, lab.blue, 0, -.067, -.232, .2, .03, .01)
    const beamMaterial = new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide,
      blending: T.AdditiveBlending, toneMapped: false,
    })
    const beam = new T.Mesh(beamGeometry, beamMaterial)
    beam.scale.setScalar(1 / 1.75)
    beam.renderOrder = 3
    root.add(beam)
    const track = createTrack(droneLoop(aisle), 3.1, { turnRate: 3 })
    return { root, shade, rotors, beam, beamMaterial, track, sample: track.newSample(), phase: index * 17 + 6 }
  })

  const walkers = walkerLoops.map((loop, index) => {
    const worker = createWorker()
    const track = createTrack(loop, 1.3, { eased: false, turnRate: 4.5 })
    return { worker, track, sample: track.newSample(), phase: index * 23 }
  })

  function update(time: number, billboard: GlowLayer, floor: GlowLayer) {
    for (const [agv, kind] of [[carrier, 'carrier'], [auditor, 'auditor']] as const) {
      const s = agv.track.sample(time + agv.phase, agv.sample)
      agv.root.position.set(s.x, 0, s.z)
      agv.root.rotation.y = s.heading
      agv.shade.position.set(s.x, .055, s.z)
      agv.shade.rotation.z = -s.heading
      if (kind === 'carrier') {
        // Totes slide on from the inbound buffer (local +X) and off at the outbound drop.
        let reveal = 0
        let slide = 0
        if (s.tag === 'load') {
          reveal = smooth(s.progress, .1, .55)
          slide = 1 - smooth(s.progress, .15, .7)
        } else if (s.tag === 'unload') {
          reveal = 1 - smooth(s.progress, .45, .85)
          slide = smooth(s.progress, .2, .75)
        } else {
          reveal = s.leg === 0 ? 1 : 0
        }
        agv.cargo.visible = reveal > .01
        agv.cargo.scale.setScalar(Math.max(.01, reveal))
        agv.cargo.position.x = slide * .95
      } else {
        agv.cargo.rotation.y = s.tag === 'scan' ? Math.sin(s.progress * Math.PI * 2) * .9 : 0
      }
      const charging = s.tag === 'charge'
      const busy = s.tag === 'load' || s.tag === 'unload' || s.tag === 'scan'
      const status = charging ? lab.green : busy ? lab.orange : lab.blue
      const pulse = .55 + .45 * Math.sin(time * (charging ? 2.4 : 6.5))
      const [fx, fy, fz] = toWorld(s, 0, .38, .78).toArray()
      billboard.add(fx, fy, fz, .8, status, .8 + pulse * .5)
      floor.add(s.x, .06, s.z, 2.8, lab.blue, s.moving ? 1 : .6)
      if (s.moving) {
        const [ax, , az] = toWorld(s, 0, 0, 2).toArray()
        floor.add(ax, .06, az, 1.5, lab.blue, .6)
      }
      if (charging) billboard.add(agvCharger.x, .72, agvCharger.z + .1, 1.6, lab.green, .5 + .5 * pulse)
      if (kind === 'auditor' && s.tag === 'scan') {
        const [sx, sy, sz] = toWorld(s, 0, 1.9, -.2).toArray()
        billboard.add(sx, sy, sz, 1, lab.blue, 1 + .4 * Math.sin(time * 18))
      }
    }

    for (const drone of drones) {
      const s = drone.track.sample(time + drone.phase, drone.sample)
      const scanning = s.tag === 'scan'
      const dip = scanning ? Math.sin(Math.PI * s.progress) : 0
      const airborne = smooth(s.y, .4, 1.2)
      const y = s.y - dip * 3.25 + Math.sin(time * 2.3 + drone.phase) * .05 * airborne
      drone.root.position.set(s.x, y, s.z)
      drone.root.rotation.y = s.heading
      drone.root.rotation.x = s.moving && s.y > 5.5 ? .16 * Math.sin(Math.PI * s.progress) : 0
      const spin = airborne > .01 || s.tag !== 'charge' ? time * 31 : 0
      drone.rotors.forEach((rotor, index) => { rotor.rotation.y = spin * (index % 2 ? 1 : -1) + index })
      drone.beam.visible = dip > .12
      if (drone.beam.visible) {
        const flicker = .75 + .25 * Math.sin(time * 23 + drone.phase)
        drone.beamMaterial.color.setScalar(dip * flicker)
      }
      drone.shade.position.set(s.x, .055, s.z)
      drone.shade.scale.setScalar(Math.max(.25, 1 - y * .11) * .5)
      if (airborne > .05) {
        billboard.add(s.x, y - .2, s.z, 1.1, lab.blue, .9 * airborne)
        const blink = Math.sin(time * 9 + drone.phase) > .55 ? 1.4 : .2
        billboard.add(s.x, y + .25, s.z, .7, lab.orange, blink)
      } else {
        const pulse = .5 + .5 * Math.sin(time * 2)
        billboard.add(s.x, .55, s.z, 1.8, lab.green, .4 + .4 * pulse)
      }
      floor.add(s.x, .06, s.z, 2.2, lab.blue, scanning ? .55 * dip : .18 * airborne)
    }

    for (const walker of walkers) {
      const s = walker.track.sample(time + walker.phase, walker.sample)
      walker.worker.person.position.set(s.x, 0, s.z)
      walker.worker.person.rotation.y = s.heading
      walker.worker.shade.position.set(s.x, .055, s.z)
      pose(walker.worker, s.tag === 'check' && !s.moving && !s.turning ? 'check' : 'walk', time)
    }
  }

  return {
    update,
    tourStops: [
      { entity: carrier.root, label: 'AGV · ส่งต่อสินค้าจาก Inbound ไป Outbound', zoom: 4.2, height: .8 },
      { entity: drones[0].root, label: 'Drone · สแกนนับสต็อกบนแร็ก', zoom: 3.9, height: .5 },
      { entity: auditor.root, label: 'AGV · ตรวจนับสต็อกบนพื้น', zoom: 4.1, height: .9 },
      { entity: walkers[0].worker.person, label: 'Safety Walk · ตรวจความปลอดภัย', zoom: 4.6, height: 1.2 },
    ],
    dispose() {
      beamGeometry.dispose()
      drones.forEach(drone => drone.beamMaterial.dispose())
    },
  }
}
