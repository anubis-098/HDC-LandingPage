import * as T from 'three'
import { dockRoadY, draftAreas, layout } from './layout'
import { createOutbound, dockCycle, inboundHandoff } from './outbound'
import { atlasUv, floorTile, roadTile, unitUv } from './floor-atlas'
import { createFloorLabels } from './floor-labels'
import floorAtlasUrl from './assets/warehouse-floor.webp'
import cartonSkinUrl from './assets/carton-skin.webp'
import { axes, showDevAxes } from './dev-view'
import { mapLinkGroups } from './zones'
import { workerArm, workerBody, workerFoot, workerHead, workerInk, workerLeg } from './worker-silhouette'
import { coordinationPath, dropAt, pickup, pickupAt, route, shelfLoad } from './route'
import { createEcosystem, dressLab, lab } from './ecosystem'
import { createGlowLayer } from './glow'

export function createWarehouse(host: HTMLElement) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  host.append(renderer.domElement)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera()
  camera.position.set(-37, 45, -44).multiplyScalar(1.8)
  camera.lookAt(0, 0, 0)
  const axesGroup = new T.Group()
  if (showDevAxes) {
    const origin = new T.Vector3(0, .07, 0)
    for (const { color, tip } of axes) {
      const vector = new T.Vector3(...tip).sub(origin)
      const arrow = new T.ArrowHelper(vector.clone().normalize(), origin, vector.length(), color, .55, .35)
      for (const material of [arrow.line.material, arrow.cone.material].flat()) {
        material.depthTest = false
      }
      arrow.line.renderOrder = 5
      arrow.cone.renderOrder = 5
      axesGroup.add(arrow)
    }
    scene.add(axesGroup)
  }
  const materials = new Map<number, T.MeshStandardMaterial>()
  const cube = new T.BoxGeometry()
  function box(parent: T.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: .85 }))
    const mesh = new T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>(cube, materials.get(color))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }
  // Unlit boxes for light strips and status lamps; they batch like any other box.
  const glowMaterials = new Map<number, T.MeshBasicMaterial>()
  function glowBox(parent: T.Object3D, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    if (!glowMaterials.has(color)) glowMaterials.set(color, new T.MeshBasicMaterial({ color, toneMapped: false }))
    const mesh = new T.Mesh<T.BufferGeometry, T.Material>(cube, glowMaterials.get(color))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
    return mesh
  }

  scene.add(new T.HemisphereLight(0xf8fbff, 0xa3afbc, 2.55))
  const sunlight = new T.DirectionalLight(0xffefd9, 3.05)
  sunlight.position.set(-20, 34, -15)
  scene.add(sunlight)
  const shadowCanvas = document.createElement("canvas")
  shadowCanvas.width = shadowCanvas.height = 32
  const shadowPaint = shadowCanvas.getContext("2d")!
  const falloff = shadowPaint.createRadialGradient(16, 16, 2, 16, 16, 16)
  falloff.addColorStop(0, "#24384761")
  falloff.addColorStop(.58, "#24384733")
  falloff.addColorStop(1, "#24384700")
  shadowPaint.fillStyle = falloff
  shadowPaint.fillRect(0, 0, 32, 32)
  const shadowTexture = new T.CanvasTexture(shadowCanvas)
  shadowTexture.colorSpace = T.SRGBColorSpace
  const shadowGeometry = new T.PlaneGeometry(2, 2)
  const shadowMaterial = new T.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })
  function shadow(x: number, z: number, w: number, d: number) {
    const mesh = new T.Mesh(shadowGeometry, shadowMaterial)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, .055, z)
    mesh.scale.set(w, d, 1)
    scene.add(mesh)
    return mesh
  }

  const floorAtlas = new T.TextureLoader().load(floorAtlasUrl, schedulePaint)
  floorAtlas.colorSpace = T.SRGBColorSpace
  floorAtlas.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
  const cartonSkin = new T.TextureLoader().load(cartonSkinUrl, schedulePaint)
  cartonSkin.colorSpace = T.SRGBColorSpace
  cartonSkin.anisotropy = floorAtlas.anisotropy
  const stockGeometry = new T.BoxGeometry()
  const stockUV = stockGeometry.attributes.uv
  const faceTiles = [[1, 0], [0, 1], [0, 0], [1, 0], [1, 0], [0, 1]]
  faceTiles.forEach(([tileX, tileY], face) => {
    for (let vertex = face * 4; vertex < face * 4 + 4; vertex++) {
      const u = (tileX + .012 + stockUV.getX(vertex) * .976) / 2
      const v = 1 - (tileY + .012 + (1 - stockUV.getY(vertex)) * .976) / 2
      stockUV.setXY(vertex, u, v)
    }
  })
  const stockMaterials = new Map<number, T.MeshStandardMaterial>()

  function stockCarton(parent: T.Object3D, color: number, x: number, bottom: number, z: number, w: number, h: number, d: number) {
    if (!stockMaterials.has(color)) stockMaterials.set(color, new T.MeshStandardMaterial({ color, map: cartonSkin, roughness: .92 }))
    const mesh = new T.Mesh(stockGeometry, stockMaterials.get(color))
    mesh.position.set(x, bottom + h / 2, z)
    mesh.scale.set(w, h, d)
    parent.add(mesh)
  }

  const floorShape = new T.Shape(layout.perimeter.map(([x, z]) => new T.Vector2(x, -z)))
  floorShape.closePath()
  const slabDepth = 1.10
  const floorGeometry = new T.ExtrudeGeometry(floorShape, { depth: slabDepth, bevelEnabled: false })
  const floorUV = floorGeometry.attributes.uv
  const floorPositions = floorGeometry.attributes.position
  for (let i = 0; i < floorUV.count; i++) {
    floorUV.setXY(i, ...atlasUv(floorTile, ...unitUv(floorTile, floorPositions.getX(i), -floorPositions.getY(i))))
  }
  const floorMaterials = [
    new T.MeshStandardMaterial({ color: 0x95a3ae, map: floorAtlas, roughness: .94 }),
    new T.MeshStandardMaterial({ color: 0x344458 }),
  ]
  const floor = new T.Mesh(floorGeometry, floorMaterials)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -slabDepth
  scene.add(floor)

  const walkwayVertices: number[] = []
  for (const line of layout.walkwayLines) {
    for (let i = 1; i < line.length; i++) {
      const [x1, z1] = line[i - 1]
      const [x2, z2] = line[i]
      const length = Math.hypot(x2 - x1, z2 - z1)
      const dx = (x2 - x1) / length * .1
      const dz = (z2 - z1) / length * .1
      const y = .014
      const a = [x1 - dx - dz, y, z1 - dz + dx]
      const b = [x1 - dx + dz, y, z1 - dz - dx]
      const c = [x2 + dx + dz, y, z2 + dz - dx]
      const d = [x2 + dx - dz, y, z2 + dz + dx]
      walkwayVertices.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  }
  const walkwayGeometry = new T.BufferGeometry()
  walkwayGeometry.setAttribute('position', new T.Float32BufferAttribute(walkwayVertices, 3))
  const walkwayMaterial = new T.MeshBasicMaterial({ color: 0xffe12a, side: T.DoubleSide })
  scene.add(new T.Mesh(walkwayGeometry, walkwayMaterial))
  const floorLabels = createFloorLabels(floorAtlas.anisotropy)
  scene.add(floorLabels.mesh)

  const apron = layout.apron
  box(scene, 0x526570, apron.x, dockRoadY - .29, apron.z, apron.w, .58, apron.d)
  const roadGeometry = new T.PlaneGeometry(apron.w, apron.d)
  const roadUV = roadGeometry.attributes.uv
  for (let i = 0; i < roadUV.count; i++) {
    roadUV.setXY(i, ...atlasUv(roadTile, roadUV.getX(i), roadUV.getY(i)))
  }
  const road = new T.Mesh(roadGeometry, floorMaterials[0])
  road.rotation.x = -Math.PI / 2
  road.position.set(apron.x, dockRoadY + .008, apron.z)
  scene.add(road)

  const rampMaterial = new T.MeshStandardMaterial({ color: 0x9baab5, roughness: .91 })
  const rampGeometries = layout.entryRamps.map(({ at: [x, z], width, run }) => {
    const side = new T.Shape([
      new T.Vector2(0, 0), new T.Vector2(run, 0), new T.Vector2(run, -dockRoadY),
    ])
    side.closePath()
    const geometry = new T.ExtrudeGeometry(side, { depth: width, bevelEnabled: false })
    const ramp = new T.Mesh(geometry, rampMaterial)
    ramp.rotation.y = -Math.PI / 2
    ramp.position.set(x + width / 2, dockRoadY, z - run)
    scene.add(ramp)
    for (const edge of [-1, 1]) {
      const stripe = box(scene, 0xe8b948, x + edge * (width / 2 - .09),
        dockRoadY / 2 + .021, z - run / 2, .065, .022, Math.hypot(run, dockRoadY))
      stripe.rotation.x = Math.atan2(dockRoadY, run)
    }
    return geometry
  })

  for (const wall of layout.walls) {
    box(scene, lab.panel, wall.x, wall.height / 2, wall.z, wall.w, wall.height, wall.d)
    box(scene, lab.trim, wall.x, .37, wall.z, wall.w + .06, .74, wall.d + .06)
    box(scene, lab.orange, wall.x, .79, wall.z, wall.w + .05, .07, wall.d + .05)
    box(scene, lab.graphite, wall.x, wall.height - .34, wall.z, wall.w + .05, .14, wall.d + .05)
    box(scene, 0xd9e0e5, wall.x, wall.height, wall.z, wall.w + .10, .10, wall.d + .10)
  }
  for (const rail of layout.guardRails) {
    box(scene, 0xe0aa29, rail.x, .27, rail.z, rail.w, .13, rail.d)
    const alongX = rail.w > rail.d
    for (const side of [-1, 1]) {
      box(scene, 0x455367, rail.x + (alongX ? side * rail.w * .4 : 0), .12,
        rail.z + (alongX ? 0 : side * rail.d * .4), .09, .24, .09)
    }
  }
  for (const gate of layout.gates) box(scene, 0xd09342, gate.x, .052, gate.z, gate.w, .028, gate.d)
  for (const { at: [x, z], open, width, height } of layout.dockDoors) {
    const gate = new T.Group()
    gate.position.set(x, 0, z)
    gate.scale.set(width / 2.58, height / 3.92, 1)
    scene.add(gate)
    if (open) {
      for (const side of [-1, 1]) {
        box(gate, 0x36475a, 0 + side * 1.26, 1.92, 0, .17, 3.84, .46)
      }
      box(gate, 0x687b89, 0, 3.69, 0 + .04, 2.46, .28, .37)
      box(gate, 0x91aec0, 0, 3.53, 0 + .24, 2.33, .07, .048)
    } else {
      box(gate, 0x36475a, 0, 1.96, 0, 2.58, 3.92, .42)
      box(gate, 0x9baab6, 0, 1.87, 0 + .225, 2.10, 3.43, .075)
      box(gate, 0xa8b7c3, 0, 1.87, 0 - .225, 2.10, 3.43, .055)
      for (let row = 0; row < 10; row++) {
        box(gate, 0x65798a, 0, .31 + row * .33, 0 + .27, 2.1, .035, .021)
        box(gate, 0x718695, 0, .31 + row * .33, 0 - .257, 2.1, .035, .021)
      }
    }
    box(gate, 0x46586a, 0, 3.91, 0 + .06, 2.67, .20, .61)
    box(gate, open ? 0x78d9a6 : 0x4e8ea7, 0, 4.06, 0 + .29, .44, .22, .05)
    for (const side of [-1, 1]) {
      box(gate, 0xe6a82b, 0 + side * 1.3, .39, 0 + .51, .12, .78, .13)
    }
  }

  function carton(parent: T.Object3D, x: number, y: number, z: number, color = 0xb0733b) {
    box(parent, color, x, y + .35, z, .95, .7, .75)
    box(parent, 0xe6c49a, x, y + .704, z, .12, .012, .75)
    box(parent, 0xece8da, x + .23, y + .34, z + .378, .24, .16, .013)
  }

  layout.staging.forEach(({ x, z, w, d, type }, index) => {
    const stripe = type === 'incoming' ? 0x719daf : 0x9db0bc
    for (const side of [-1, 1]) {
      const cornerX = x + side * w / 2
      const cornerZ = z + d / 2
      box(scene, stripe, cornerX, .062, cornerZ - .24, .052, .018, .50)
      box(scene, stripe, cornerX - side * .24, .062, cornerZ, .50, .018, .052)
    }
    const hasFridge = index % 3 !== 1
    for (const side of [-1, 1]) {
      const px = x + side * .68
      const height = hasFridge && side < 0 ? 1.70 : 1.05
      box(scene, 0x713b36, px, .064, z, 1.28, .128, 1.15)
      for (const rail of [-1, 1]) {
        box(scene, 0x542f31, px + rail * .42, .03, z, .18, .06, 1.16)
      }
      stockCarton(scene, height > 1.2 ? 0xc49469 : 0xb9875b, px, .129, z, 1.13, height, 1.04)
    }
  })

  for (const pair of layout.floorStock) {
    const { z, width, depth, tiers, fridge } = pair
    const cartonHeight = fridge ? 3.02 : 1.85
    for (const side of [-1, 1]) {
      const x = pair.x + side * (width + pair.gap) / 2
      box(scene, 0x755c48, x, .107, z, width + .026, .13, depth + .045)
      for (let tier = 0; tier < tiers; tier++) {
        const bottom = .172 + tier * cartonHeight
        const kraft = fridge ? 0xb68e62 : 0xc4a37d
        stockCarton(scene, kraft, x, bottom, z, width, cartonHeight, depth)
      }
    }
  }

  function rackLoad(group: T.Group, x: number, y: number, width: number, depth: number, kind: number) {
    const plank = Math.min(.17, width * .15)
    for (const offset of [-.34, 0, .34]) {
      box(group, 0x62202a, x + offset * width, y + .086, 0, plank, .065, depth)
    }
    box(group, 0x842631, x, y + .135, 0, width, .065, depth)
    const base = y + .168
    if (kind === 0) {
      stockCarton(group, 0xcd9e72, x, base, 0, width * .95, .93, depth * .94)
      return
    }
    if (kind === 2) {
      stockCarton(group, 0xc7a07a, x, base, 0, width * .51, .56, depth * .52)
      return
    }
    for (const sideX of [-1, 1]) {
      for (const sideZ of [-1, 1]) {
        const height = sideX === sideZ ? .68 : .49
        const cartonX = x + sideX * width * .233
        const cartonZ = sideZ * depth * .233
        stockCarton(group, sideX < 0 ? 0xb08158 : 0xd4aa7f, cartonX, base, cartonZ, width * .44, height, depth * .44)
      }
    }
  }

  for (const [rackIndex, rack] of layout.racks.entries()) {
    const emptyRack = !rack.demo && [2, 10].includes(rackIndex)
    const { x, z } = rack
    const rotated = rack.direction === 'z'
    const width = rotated ? rack.d : rack.w
    const depth = rotated ? rack.w : rack.d
    const bays = rack.bays ?? Math.max(1, Math.round(width / 1.5))
    const bayWidth = width / bays
    const palletWidth = Math.min(1.30, bayWidth * .45)
    const palletDepth = Math.min(1.39, depth * .85)
    const fixture = new T.Group()
    fixture.position.set(x, 0, z)
    fixture.rotation.y = rotated ? -Math.PI / 2 : 0
    fixture.scale.y = rack.demo ? 1 : 1.39
    const frameHeight = rack.demo ? 4.08 : 3.34
    scene.add(fixture)
    for (let i = 0; i <= bays; i++) {
      const dx = -width / 2 + i * bayWidth
      for (const side of [-1, 1]) box(fixture, 0x253c53, dx, frameHeight / 2, side * depth / 2, .09, frameHeight, .09)
      const bracingHeight = (frameHeight - .36) / 3
      for (let brace = 0; brace < 3; brace++) {
        const strut = box(fixture, 0x506e84, dx, .18 + (brace + .5) * bracingHeight, 0,
          .065, Math.hypot(bracingHeight, depth), .065)
        strut.rotation.x = Math.atan2(brace % 2 ? -depth : depth, bracingHeight)
      }
      box(fixture, 0x506e84, dx, frameHeight - .16, 0, .06, .07, depth)
    }
    const upperShelf = rack.demo ? 3.89 : 3.22
    for (const y of [.48, 1.88, upperShelf]) {
      const bracket = depth / 2 - palletDepth * .465
      for (const side of [-1, 1]) {
        box(fixture, 0xd7772f, 0, y, side * palletDepth * .465, width, .15, .16)
        for (let i = 0; i <= bays; i++) {
          const dx = -width / 2 + i * bayWidth
          box(fixture, 0x657d90, dx, y, side * (depth / 2 - bracket / 2), .11, .13, bracket + .10)
        }
      }
      for (let i = 0; i < bays; i++) {
        if (emptyRack || (rack.demo && y === 1.88 && i === Math.floor(bays / 2))) continue
        const middle = -width / 2 + (i + .5) * bayWidth
        const level = y === .48 ? 0 : y === 1.88 ? 1 : 2
        const variant = (i * 5 + level * 3 + rackIndex * 2) % 17
        if (variant === 0 || variant === 2 || variant === 8) continue
        if (variant === 4 || variant === 12) {
          rackLoad(fixture, middle, y, palletWidth, palletDepth, 2)
          continue
        }
        for (const side of [-1, 1]) {
          rackLoad(fixture, middle + side * (palletWidth / 2 + .055), y, palletWidth, palletDepth,
            variant === 15 && side > 0 ? 1 : 0)
        }
      }
    }
  }

  const ops = draftAreas.inboundOps
  const boardZ = ops.z + ops.d * .28
  box(scene, 0x4a6171, ops.x, 1.85, boardZ, 2.87, 1.34, .14)
  box(scene, 0xf2f5ef, ops.x, 1.85, boardZ - .079, 2.69, 1.16, .025)
  box(scene, 0x66798b, ops.x, 1.19, boardZ - .13, 2.55, .048, .18)
  for (const side of [-1, 1]) {
    const legX = ops.x + side * 1.18
    box(scene, 0x536576, legX, .63, boardZ, .085, 1.25, .085)
    box(scene, 0x536576, legX, .09, boardZ, .12, .11, .70)
    for (const wheel of [-1, 1]) {
      box(scene, 0x253745, legX, .037, boardZ + wheel * .29, .11, .074, .15)
    }
  }
  box(scene, 0x1c6faf, ops.x + .29, 2.21, boardZ - .098, 1.69, .044, .018)
  for (let line = 0; line < 3; line++) {
    const y = 1.99 - line * .19
    box(scene, 0x7395a7, ops.x + .34, y, boardZ - .098, 1.42 - line * .21, .027, .017)
    box(scene, 0xcea154, ops.x - .94, y, boardZ - .101, .20, .10, .021)
  }

  for (const station of layout.opsStations) {
    const table = new T.Group()
    table.position.set(station.x, 0, station.z)
    table.rotation.y = station.direction === 1 ? 0 : Math.PI
    scene.add(table)
    shadow(station.x, station.z, 1.53, .64)
    const x = 0
    const z = 0
    box(table, 0xf4f6f5, x, .94, z, 2.6, .13, 1.02)
    for (const side of [-1, 1]) {
      const legX = x + side * .94
      for (const tilt of [-1, 1]) {
        const leg = box(table, 0x566779, legX, .45, z, .075, .94, .075)
        leg.rotation.x = tilt * .38
      }
      box(table, 0x293e50, legX, .045, z, .27, .075, .82)
    }
    box(table, 0x4c5c68, x + .18, 1.048, z + .19, .36, .075, .26)
    box(table, 0x4c5c68, x + .18, 1.179, z + .21, .09, .23, .09)
    box(table, 0x263b4c, x + .18, 1.48, z + .21, .77, .52, .095)
    box(table, 0x58889e, x + .18, 1.49, z + .157, .68, .416, .018)
    box(table, 0xb6dae3, x + .12, 1.56, z + .145, .44, .028, .012)
    box(table, 0x99cdd7, x + .07, 1.46, z + .145, .34, .024, .012)
    box(table, 0x465b69, x + .18, 1.026, z - .21, .58, .041, .19)
    box(table, 0x465b69, x + .60, 1.026, z - .20, .109, .042, .135)
    box(table, 0x394a57, x + .91, 1.24, z + .09, .23, .47, .42)
    box(table, 0xf1f6fc, x - .72, 1.027, z - .13, .34, .041, .44)
    box(table, 0x3974a0, x - .72, 1.055, z - .31, .17, .027, .036)
  }

  const highValue = draftAreas.highValues
  const safeX = highValue.x - .75
  const safeZ = highValue.z + .68
  shadow(safeX, safeZ, 2.15, 1.3)
  box(scene, 0x263a4b, safeX, .18, safeZ, 3.72, .36, 2.17)
  box(scene, 0x475c6f, safeX, 1.75, safeZ, 3.5, 3.12, 1.95)
  box(scene, 0x283e50, safeX, 1.76, safeZ - 1.01, 3.22, 2.82, .18)
  box(scene, 0x667c8f, safeX, 1.76, safeZ - 1.12, 2.98, 2.58, .10)
  for (const y of [.8, 2.68]) {
    box(scene, 0x293e4f, safeX - 1.42, y, safeZ - 1.16, .24, .34, .20)
  }
  box(scene, 0x273a49, safeX + .91, 1.93, safeZ - 1.20, .42, .72, .10)
  box(scene, 0x79d5aa, safeX + .91, 2.13, safeZ - 1.26, .23, .10, .018)
  for (const y of [1.83, 1.94, 2.05]) {
    for (const dx of [-.08, 0, .08]) {
      box(scene, 0x8fa4b3, safeX + .91 + dx, y, safeZ - 1.26, .052, .048, .017)
    }
  }
  const wheelGeometry = new T.TorusGeometry(.30, .043, 8, 20)
  const wheelMaterial = new T.MeshStandardMaterial({ color: 0xc0cbd2, metalness: .45, roughness: .45 })
  const wheel = new T.Mesh(wheelGeometry, wheelMaterial)
  wheel.position.set(safeX - .18, 1.70, safeZ - 1.27)
  scene.add(wheel)
  box(scene, 0xa4b3c0, safeX - .18, 1.70, safeZ - 1.27, .56, .066, .07)
  box(scene, 0xa4b3c0, safeX - .18, 1.70, safeZ - 1.27, .066, .56, .07)

  const hazardCanvas = document.createElement('canvas')
  hazardCanvas.width = hazardCanvas.height = 128
  const hazardInk = hazardCanvas.getContext('2d')!
  hazardInk.fillStyle = '#fff'
  hazardInk.strokeStyle = '#df2427'
  hazardInk.lineWidth = 9
  hazardInk.beginPath()
  hazardInk.moveTo(64, 7)
  hazardInk.lineTo(121, 64)
  hazardInk.lineTo(64, 121)
  hazardInk.lineTo(7, 64)
  hazardInk.closePath()
  hazardInk.fill()
  hazardInk.stroke()
  hazardInk.strokeStyle = '#19232b'
  hazardInk.lineCap = 'round'
  hazardInk.lineWidth = 7
  hazardInk.beginPath()
  hazardInk.moveTo(45, 77)
  hazardInk.lineTo(83, 96)
  hazardInk.moveTo(83, 77)
  hazardInk.lineTo(45, 96)
  hazardInk.stroke()
  hazardInk.fillStyle = '#19232b'
  hazardInk.beginPath()
  hazardInk.ellipse(64, 56, 20, 20, 0, 0, Math.PI * 2)
  hazardInk.fill()
  hazardInk.fillRect(54, 63, 20, 16)
  hazardInk.fillStyle = '#fff'
  for (const x of [56, 72]) {
    hazardInk.beginPath()
    hazardInk.arc(x, 55, 4.8, 0, Math.PI * 2)
    hazardInk.fill()
  }
  const hazardTexture = new T.CanvasTexture(hazardCanvas)
  hazardTexture.colorSpace = T.SRGBColorSpace
  const hazardMaterial = new T.MeshBasicMaterial({ map: hazardTexture, alphaTest: .5 })
  const hazardGeometry = new T.PlaneGeometry(1.28, 1.28)
  const hazardZone = draftAreas.dangerous
  for (const [dx, dz, h] of [[-2.9, -.65, 2.2], [0, -.65, 2.65], [2.9, -.65, 2.2], [0, 2.5, 2.4]]) {
    const x = hazardZone.x + dx
    const z = hazardZone.z + dz
    shadow(x, z, 1.38, 1.25)
    box(scene, 0x394859, x, .11, z, 2.53, .22, 2.30)
    box(scene, 0xad763b, x, .22 + h / 2, z, 2.35, h, 2.12)
    for (const edge of [-1, 1]) {
      box(scene, 0x815627, x + edge * .88, .22 + h / 2, z, .14, h + .02, 2.15)
    }
    box(scene, 0xb57f42, x, .25 + h, z, 2.35, .11, 2.12)
    for (const side of ['front', 'left']) {
      const placard = new T.Mesh(hazardGeometry, hazardMaterial)
      placard.position.set(x - (side === 'left' ? 1.18 : 0), .35 + h * .55, z - (side === 'front' ? 1.07 : 0))
      placard.rotation.y = side === 'front' ? Math.PI : -Math.PI / 2
      scene.add(placard)
    }
  }

  for (const pad of [draftAreas.rt1, draftAreas.rt2]) {
    const x = pad === draftAreas.rt1 ? pad.x - pad.w * .42 : pad.x + pad.w * .42
    const z = pad.z - pad.d * .38
    box(scene, 0x283d4b, x, .11, z, .65, .22, .52)
    box(scene, 0x146e78, x, .64, z, .42, 1.05, .30)
    box(scene, 0xa4e5cb, x, .89, z + .16, .19, .18, .022)
    box(scene, 0x284350, x + .21, .57, z + .19, .08, .61, .08)
  }

  const labDressing = dressLab(scene, box, glowBox, floorAtlas.anisotropy)

  // Batch static fixtures while keeping zone highlights and actors separate.
  scene.updateMatrixWorld(true)
  const staticBatches = new Map<T.Material, T.Mesh[]>()
  scene.traverse(object => {
    if (!(object instanceof T.Mesh) || object instanceof T.InstancedMesh) return
    if (object.geometry !== cube && object.geometry !== stockGeometry && object.geometry !== shadowGeometry) return
    if (Array.isArray(object.material)) return
    const batch = staticBatches.get(object.material) ?? []
    batch.push(object)
    staticBatches.set(object.material, batch)
  })
  const batches = Array.from(staticBatches, ([material, meshes]) => {
    const batch = new T.InstancedMesh(meshes[0].geometry, material, meshes.length)
    meshes.forEach((mesh, index) => {
      batch.setMatrixAt(index, mesh.matrixWorld)
      mesh.removeFromParent()
    })
    batch.updateMatrixWorld()
    batch.matrixAutoUpdate = false
    batch.matrixWorldAutoUpdate = false
    scene.add(batch)
    return batch
  })

  function createReachTruck(bodyColor: number) {
    const truck = new T.Group()
    scene.add(truck)
    const truckShadow = shadow(0, 0, .84, 1.13)
    box(truck, bodyColor, 0, .57, -.35, 1.12, .76, 1.18)
    box(truck, 0x223345, 0, 1.02, -.41, .75, .17, .63)
    box(truck, bodyColor, 0, 1.91, -.35, 1.09, .12, .99)
    for (const side of [-1, 1]) {
      box(truck, 0x283a4d, side * .46, 1.42, -.76, .075, .96, .08)
      box(truck, 0x314252, side * .34, 1.13, .37, .1, 2.24, .13)
      for (const z of [-.7, .15]) box(truck, 0x172430, side * .5, .23, z, .22, .46, .44)
    }
    const forks = new T.Group()
    truck.add(forks)
    box(forks, 0x43515d, 0, .13, .45, .78, .28, .12)
    for (const x of [-.26, .26]) box(forks, 0x35475b, x, -.062, 1.2, .11, .04, 1.36)
    return { truck, truckShadow, forks }
  }
  const { truck, truckShadow, forks } = createReachTruck(0xc52536)
  const receivingReach = createReachTruck(0xd63543)
  const waitingReach = createReachTruck(0xb62032)
  const rt1 = draftAreas.rt1
  box(scene, 0x6c8192, rt1.x - rt1.w * .48, .39, rt1.z, .18, .78, rt1.d * .82)
  box(scene, 0xa8b8c3, rt1.x - rt1.w * .48, .79, rt1.z, .23, .08, rt1.d * .83)
  for (const [index, pad] of [rt1, draftAreas.rt2].entries()) {
    const parked = createReachTruck(index ? 0xbc283a : 0xcc3040)
    const x = pad.x + (index ? 1.40 : -.52)
    const z = pad.z + .91
    parked.truck.position.set(x, 0, z)
    parked.truck.rotation.y = index ? -Math.PI / 2 : Math.PI / 2
    parked.forks.position.y = .16
    parked.truckShadow.position.set(x, .055, z)
  }

  const xlift = new T.Group()
  xlift.position.set(rt1.x - .27, 0, rt1.z - 1.36)
  xlift.rotation.y = Math.PI / 2
  scene.add(xlift)
  shadow(xlift.position.x, xlift.position.z, 1.08, .76)
  box(xlift, 0x167ac0, 0, .37, 0, 1.14, .49, 1.86)
  box(xlift, 0x226292, 0, .61, 0, 1.04, .11, 1.72)
  for (const side of [-1, 1]) {
    for (const z of [-.63, .63]) {
      box(xlift, 0x22364a, side * .53, .20, z, .22, .39, .40)
    }
    for (const slope of [-1, 1]) {
      const arm = box(xlift, 0x61b9eb, side * .40, .84, 0, .075, .10, 1.44)
      arm.rotation.x = slope * .38
    }
    for (const z of [-.78, .78]) {
      box(xlift, 0x2998d8, side * .52, 1.52, z, .06, .62, .06)
    }
    box(xlift, 0x2998d8, side * .52, 1.85, 0, .065, .065, 1.63)
    box(xlift, 0x2998d8, 0, 1.85, side * .78, 1.06, .065, .065)
  }
  box(xlift, 0x2b8bc8, 0, 1.22, 0, 1.12, .14, 1.74)
  box(xlift, 0xc0deed, 0, 1.298, 0, 1.01, .018, 1.61)

  const receivingCargo = new T.Group()
  scene.add(receivingCargo)
  box(receivingCargo, 0x7d2931, 0, .077, 0, 1.1, .151, .97)
  carton(receivingCargo, 0, .153, 0, 0xb78654)

  const cargo = new T.Group()
  scene.add(cargo)
  for (const x of [-.46, 0, .46]) box(cargo, 0x62202a, x, .029, 0, .13, .058, 1.39)
  box(cargo, 0x842631, 0, .08, 0, 1.30, .045, 1.39)
  box(cargo, 0xc79861, 0, .64, 0, 1.28, 1.07, 1.36)
  box(cargo, 0xe7c6a0, 0, 1.18, 0, .12, .012, 1.36)
  box(cargo, 0xf1e7d2, .31, .83, .688, .25, .17, .012)

  const cutout = new T.MeshBasicMaterial({ color: workerInk, side: T.DoubleSide })
  const body = new T.Shape(workerBody.map(([x, y]) => new T.Vector2(x, y)))
  body.closePath()
  const head = new T.Shape()
  head.absellipse(0, workerHead.y, workerHead.rx, workerHead.ry, 0, Math.PI * 2)
  const silhouette = new T.ShapeGeometry([body, head])
  function createWorker() {
    const person = new T.Group()
    scene.add(person)
    const torso = new T.Group()
    torso.position.y = .72
    const upperBody = new T.Mesh(silhouette, cutout)
    upperBody.position.y = -.72
    torso.add(upperBody)
    person.add(torso)
    const arms = [-1, 1].map(side => {
      const arm = new T.Group()
      arm.position.set(side * workerArm.x, workerArm.y - torso.position.y, .018)
      torso.add(arm)
      const sleeve = new T.Mesh(cube, cutout)
      sleeve.position.y = .01 - workerArm.length / 2
      sleeve.scale.set(workerArm.width, workerArm.length, .035)
      arm.add(sleeve)
      return arm
    })
    const legs = [-workerLeg.x, workerLeg.x].map(x => {
      const leg = new T.Group()
      leg.position.set(x, .72, 0)
      person.add(leg)
      const shin = new T.Mesh(cube, cutout)
      shin.position.y = workerLeg.top - leg.position.y - workerLeg.length / 2
      shin.scale.set(workerLeg.width, workerLeg.length, .025)
      const foot = new T.Mesh(cube, cutout)
      foot.position.set(workerFoot.offset, workerFoot.bottom + workerFoot.height / 2 - leg.position.y, 0)
      foot.scale.set(workerFoot.width, workerFoot.height, .025)
      leg.add(shin, foot)
      return leg
    })
    return { person, legs, arms, torso, shade: shadow(0, 0, .39, .25) }
  }
  type Worker = ReturnType<typeof createWorker>
  type WorkerAction = 'walk' | 'talk' | 'check' | 'scan' | 'type' | 'haul' | 'door' | 'dock-walk'
  function pose(worker: Worker, action: WorkerAction, t: number, speaking = true) {
    const walk = action === 'walk'
    const stride = Math.sin(t * 9)
    worker.torso.rotation.x = action === 'scan' ? -.20 : action === 'haul' ? -.12 : 0
    worker.torso.rotation.z = action === 'talk' && speaking ? Math.sin(t * 4) * .065 : 0
    worker.legs.forEach((leg, i) => {
      if (action !== 'haul' && action !== 'door' && action !== 'dock-walk') leg.rotation.x = walk ? stride * (i ? -.32 : .32) : 0
    })
    worker.arms.forEach((arm, i) => {
      const side = i ? 1 : -1
      const repeat = Math.sin(t * (action === 'type' ? 13 : 5) + i * Math.PI)
      arm.rotation.z = side * .16
      switch (action) {
        case 'walk': arm.rotation.x = side * stride * .28; break
        case 'talk': arm.rotation.x = speaking && i ? -.85 + repeat * .26 : -.10; break
        case 'check': arm.rotation.x = -.83 + repeat * .08; arm.rotation.z = -side * .30; break
        case 'scan': arm.rotation.x = i ? -1.31 + repeat * .16 : -.29; break
        case 'type': arm.rotation.x = -1.15 + repeat * .085; arm.rotation.z = -side * .15; break
        case 'haul': arm.rotation.x = -1.03; arm.rotation.z = -side * .10; break
        case 'door': arm.rotation.x = i ? -1.12 + repeat * .13 : -.12; break
        case 'dock-walk': arm.rotation.x = side * stride * .19; break
      }
    })
  }

  const coordinators = [
    createWorker(),
    createWorker(),
  ]
  const conversations = { start: 9 + Math.random() * 5, duration: 6.5 }

  function createActivityBubble(kind: 'conversation' | 'work') {
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 80
    const brush = canvas.getContext('2d')!
    brush.fillStyle = '#f7fbff'
    brush.strokeStyle = '#286391'
    brush.lineWidth = 4
    brush.beginPath()
    brush.roundRect(5, 6, 86, 55, 16)
    brush.fill()
    brush.stroke()
    brush.beginPath()
    brush.moveTo(36, 60)
    brush.lineTo(48, 73)
    brush.lineTo(60, 60)
    brush.fill()
    brush.stroke()
    brush.fillStyle = '#1a5e91'
    if (kind === 'conversation') {
      for (const x of [28, 48, 68]) {
        brush.beginPath()
        brush.arc(x, 34, 4.5, 0, Math.PI * 2)
        brush.fill()
      }
    } else {
      brush.strokeRect(34, 21, 28, 29)
      brush.fillRect(42, 16, 12, 8)
      brush.beginPath()
      brush.moveTo(40, 35)
      brush.lineTo(46, 41)
      brush.lineTo(56, 30)
      brush.stroke()
    }
    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    const material = new T.SpriteMaterial({ map: texture, depthWrite: false })
    const sprite = new T.Sprite(material)
    sprite.scale.set(1.8, 1.5, 1)
    sprite.visible = false
    scene.add(sprite)
    return { sprite, texture, material }
  }
  const chatBubble = createActivityBubble('conversation')
  const replyBubble = createActivityBubble('conversation')
  const inspectors = layout.inspections.map((path, index) => {
    const worker = createWorker()
    const scanner = new T.Group()
    worker.arms[1].add(scanner)
    box(scanner, 0x293e50, 0, -.44, .015, .12, .16, .095)
    box(scanner, 0x67c7e3, 0, -.52, .02, .094, .022, .058)
    const checklist = new T.Group()
    worker.arms[0].add(checklist)
    box(checklist, 0x456278, 0, -.43, .04, .21, .26, .04)
    box(checklist, 0xe6f1f6, 0, -.43, .066, .17, .21, .012)
    return { ...worker, path, scanner, checklist, bubble: createActivityBubble('work'), delay: index * 5 }
  })
  const clerks = layout.opsStations.map((station, index) => {
    const worker = createWorker()
    const x = station.x + .18 * station.direction
    const z = station.z - .84 * station.direction
    worker.person.position.set(x, 0, z)
    worker.shade.position.set(x, .055, z)
    return { ...worker, station, delay: index * 7 }
  })
  const activityBubbles = [chatBubble, replyBubble, ...inspectors.map(({ bubble }) => bubble)]

  function showActivity(bubble: T.Sprite, person: T.Group, visible: boolean) {
    bubble.visible = visible
    if (visible) bubble.position.copy(person.position).y += 2.45
  }

  const loader = createWorker()
  const inboundLoader = createWorker()
  const outbound = createOutbound(scene, box, loader, inboundLoader, shadow)
  const ecosystem = createEcosystem({ scene, box, glow: glowBox, shadow, createWorker, pose })
  const billboardGlows = createGlowLayer(scene, camera.quaternion.clone(), 96)
  const floorGlows = createGlowLayer(scene, new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)), 48)
  // Fixed lamps that breathe: dock door status, RT chargers and the high-value vault.
  const lamps = [
    ...layout.dockDoors.map(({ at: [x, z], open, height }, index) => ({
      x, y: 4.06 * height / 3.92, z: z + .34, size: open ? 1.2 : .8, color: open ? lab.green : lab.blue,
      level: open ? .85 : .35, rate: 1.3, phase: index * .7,
    })),
    ...[draftAreas.rt1, draftAreas.rt2].map((pad, index) => ({
      x: index ? pad.x + pad.w * .42 : pad.x - pad.w * .42, y: .89, z: pad.z - pad.d * .38 + .2,
      size: .9, color: lab.green, level: .45, rate: 2.1, phase: index * 2,
    })),
    { x: safeX + .91, y: 2.13, z: safeZ - 1.3, size: .8, color: lab.green, level: .4, rate: 3, phase: 0 },
  ]
  const rtBeacons = [truck, receivingReach.truck, waitingReach.truck].map(entity => ({ entity, last: new T.Vector3(), moving: 0 }))
  const beaconPoint = new T.Vector3()

  // Keep animated transforms on the original nodes, but draw identical meshes together.
  const movingGroups = new Map<string, T.Mesh<T.BufferGeometry, T.Material>[]>()
  scene.traverse(object => {
    if (!(object instanceof T.Mesh) || object instanceof T.InstancedMesh || Array.isArray(object.material)) return
    if (object.geometry !== cube && object.geometry !== shadowGeometry && object.geometry !== silhouette) return
    const key = `${object.geometry.id}:${object.material.id}`
    const group = movingGroups.get(key) ?? []
    group.push(object)
    movingGroups.set(key, group)
  })
  const movingBatches = [...movingGroups.values()].filter(group => group.length > 1).map(group => {
    const mesh = new T.InstancedMesh(group[0].geometry, group[0].material, group.length)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    group.forEach(source => { source.visible = false })
    scene.add(mesh)
    return { mesh, group }
  })
  scene.matrixWorldAutoUpdate = false
  const hiddenInstance = new T.Matrix4().makeScale(0, 0, 0)
  const loadOffset = new T.Vector3()

  function updateMovingBatches() {
    scene.updateMatrixWorld()
    for (const { mesh, group } of movingBatches) {
      group.forEach((source, index) => {
        let parent = source.parent
        while (parent?.visible) parent = parent.parent
        mesh.setMatrixAt(index, parent ? hiddenInstance : source.matrixWorld)
      })
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  let width = 0
  let height = 0
  let outboundTime = 0
  let paintFrame = 0
  let actorsDirty = true
  let disposed = false
  const duration = route[route.length - 1].t
  let time = duration - inboundHandoff
  function draw() {
    const i = route.findIndex(point => point.t > time)
    const a = route[i - 1]
    const b = route[i]
    const progress = (time - a.t) / (b.t - a.t)
    const lerp = T.MathUtils.lerp
    truck.position.set(lerp(a.x, b.x, progress), 0, lerp(a.z, b.z, progress))
    truck.rotation.y = a.a + Math.atan2(Math.sin(b.a - a.a), Math.cos(b.a - a.a)) * progress
    forks.position.y = lerp(a.lift, b.lift, progress)
    forks.position.z = lerp(a.reach ?? 0, b.reach ?? 0, progress)
    truckShadow.position.set(truck.position.x, .055, truck.position.z)
    cargo.visible = time >= pickupAt || outboundTime % dockCycle >= inboundHandoff
    if (time < pickupAt) {
      cargo.position.set(pickup.x, 0, pickup.z)
      cargo.rotation.y = 0
    } else if (time < dropAt) {
      truck.updateMatrixWorld()
      cargo.position.copy(truck.localToWorld(loadOffset.set(0, forks.position.y - .1, 1.25 + forks.position.z)))
      cargo.rotation.y = truck.rotation.y
    } else {
      cargo.position.set(shelfLoad.x, shelfLoad.y - .1, shelfLoad.z)
      cargo.rotation.y = Math.PI / 2
    }
    if (outboundTime > conversations.start + conversations.duration + 3) {
      conversations.start = outboundTime + 14 + Math.random() * 12
    }
    const chatTime = outboundTime - conversations.start
    const approach = T.MathUtils.smoothstep(chatTime, -2.5, 0)
    const leave = T.MathUtils.smoothstep(chatTime, conversations.duration, conversations.duration + 2.5)
    const gathering = approach - leave
    const talking = chatTime >= 0 && chatTime < conversations.duration
    const walking = (chatTime > -2.5 && chatTime < 0) || (leave > 0 && leave < 1)
    const firstSpeaking = Math.floor(chatTime / 1.5) % 2 === 0
    const { start, end } = coordinationPath
    coordinators.forEach((worker, index) => {
      const direction = index === 0 ? 1 : -1
      const progress = index === 0 ? lerp(.17, .41, gathering) : lerp(.83, .59, gathering)
      worker.person.position.set(lerp(start[0], end[0], progress), 0, lerp(start[1], end[1], progress))
      worker.person.rotation.y = walking || talking ? direction * (leave > 0 ? -1 : 1) * Math.PI / 2 : Math.PI - direction * .25
      pose(worker, talking ? 'talk' : walking ? 'walk' : 'check', outboundTime, index === 0 ? firstSpeaking : !firstSpeaking)
      worker.shade.position.set(worker.person.position.x, .055, worker.person.position.z)
      showActivity(index === 0 ? chatBubble.sprite : replyBubble.sprite, worker.person,
        talking && (index === 0 ? firstSpeaking : !firstSpeaking))
    })
    for (const inspector of inspectors) {
      const { path, person, shade, bubble, delay } = inspector
      const cycle = (outboundTime + delay) % 24
      const outboundWalk = T.MathUtils.smoothstep(cycle, 8, 12)
      const returnWalk = T.MathUtils.smoothstep(cycle, 20, 24)
      const progress = outboundWalk - returnWalk
      const checking = cycle < 8 || (cycle >= 12 && cycle < 20)
      person.position.set(lerp(path.start[0], path.end[0], progress), 0, path.start[1])
      // The cartons are on the negative-Z side of the inspection path.
      person.rotation.y = checking ? Math.PI : cycle < 12 ? Math.PI / 2 : -Math.PI / 2
      const checkingTime = cycle < 8 ? cycle : cycle - 12
      inspector.scanner.visible = checking && checkingTime < 3.2
      inspector.checklist.visible = checking && !inspector.scanner.visible
      pose(inspector, inspector.scanner.visible ? 'scan' : inspector.checklist.visible ? 'check' : 'walk', outboundTime)
      shade.position.set(person.position.x, .055, person.position.z)
      showActivity(bubble.sprite, person, checking)
    }
    for (const clerk of clerks) {
      const cycle = (outboundTime + clerk.delay) % 16
      const paperwork = T.MathUtils.smoothstep(cycle, 6, 8) * (1 - T.MathUtils.smoothstep(cycle, 12, 15))
      clerk.person.position.x = clerk.station.x + (.18 - paperwork * .85) * clerk.station.direction
      clerk.person.rotation.y = (clerk.station.direction === 1 ? 0 : Math.PI) - paperwork * .32
      clerk.shade.position.x = clerk.person.position.x
      pose(clerk, paperwork > .55 ? 'check' : 'type', outboundTime)
    }
    const dockTime = outboundTime % dockCycle
    const receivingProgress = T.MathUtils.smoothstep(dockTime, 7, 15)
    const receivingReturn = T.MathUtils.smoothstep(dockTime, 20, 28)
    const receivingX = pickup.x - 5.2
    const receivingZ = pickup.z - 1.1 + receivingProgress * 4.1 - receivingReturn * 4.1
    receivingReach.truck.position.set(receivingX, 0, receivingZ)
    receivingReach.forks.position.y = .13 + .29 * T.MathUtils.smoothstep(dockTime, 7, 8)
      - .29 * T.MathUtils.smoothstep(dockTime, 14, 15)
    receivingReach.truckShadow.position.set(receivingX, .055, receivingZ)
    if (dockTime < 15) {
      receivingCargo.position.set(receivingX, receivingReach.forks.position.y - .13, receivingZ + 1.25)
    } else {
      receivingCargo.position.set(receivingX, 0, pickup.z + 4.25)
    }

    const queueX = pickup.x + 6.2
    const queueZ = pickup.z + 2.75 + .72 * (1 - Math.cos(dockTime * Math.PI / 17)) / 2
    waitingReach.truck.position.set(queueX, 0, queueZ)
    waitingReach.truck.rotation.y = Math.PI
    waitingReach.forks.position.y = .25 + .2 * T.MathUtils.smoothstep(dockTime, 12, 16)
    waitingReach.truckShadow.position.set(queueX, .055, queueZ)

    const { reachingDoor, holdingJack } = outbound.update(outboundTime)
    pose(loader, reachingDoor ? 'door' : holdingJack ? 'haul' : 'dock-walk', outboundTime)
    pose(inboundLoader, 'haul', outboundTime)

    billboardGlows.begin()
    floorGlows.begin()
    ecosystem.update(outboundTime, billboardGlows, floorGlows)
    for (const lamp of lamps) {
      billboardGlows.add(lamp.x, lamp.y, lamp.z, lamp.size, lamp.color,
        lamp.level * (.75 + .25 * Math.sin(outboundTime * lamp.rate + lamp.phase)))
    }
    rtBeacons.forEach((beacon, index) => {
      const { entity } = beacon
      const travelled = beacon.last.distanceTo(entity.position)
      beacon.last.copy(entity.position)
      beacon.moving = T.MathUtils.damp(beacon.moving, travelled > .004 ? 1 : 0, 6, 1 / 30)
      entity.updateMatrixWorld()
      // Forklift blue spot projected ahead of the forks, and an amber roof beacon.
      entity.localToWorld(beaconPoint.set(0, 0, 3.2))
      floorGlows.add(beaconPoint.x, .065, beaconPoint.z, 1.9, 0x2f86ff, .45 + .8 * beacon.moving)
      entity.localToWorld(beaconPoint.set(0, 2.2, -.35))
      const flash = Math.max(0, Math.sin(outboundTime * 10 + index * 2.1))
      billboardGlows.add(beaconPoint.x, beaconPoint.y, beaconPoint.z, 1.1, lab.orange, .3 + beacon.moving * flash * 1.3)
    })
    billboardGlows.end()
    floorGlows.end()
    actorsDirty = true
    schedulePaint()
  }

  function schedulePaint() {
    if (disposed || paintFrame) return
    paintFrame = requestAnimationFrame(() => {
      paintFrame = 0
      if (actorsDirty) {
        updateMovingBatches()
        actorsDirty = false
      }
      renderer.render(scene, camera)
    })
  }

  let targetZoom = camera.zoom
  const panOffset = new T.Vector2()
  const targetPan = new T.Vector2()
  const zoomPointer = new T.Vector2()
  const followPoint = new T.Vector3()
  const followCandidates = [
    { entity: truck, label: 'RT · นำสินค้าเข้าแร็ก', zoom: 3.65, height: 2.0 },
    { entity: inspectors[1].person, label: 'Outbound · ตรวจสินค้าก่อนส่ง', zoom: 4.6, height: 1.25 },
    { entity: receivingReach.truck, label: 'Inbound · เคลื่อนย้ายพาเลท', zoom: 3.85, height: 1.7 },
    { entity: clerks[0].person, label: 'Inbound OPS · บันทึกข้อมูล', zoom: 4.65, height: 1.1 },
    { entity: coordinators[0].person, label: 'ทีมคลัง · ประสานงาน', zoom: 4.5, height: 1.25 },
    { entity: inspectors[0].person, label: 'Inbound · ตรวจรับสินค้า', zoom: 4.6, height: 1.25 },
    { entity: clerks[1].person, label: 'Outbound OPS · ตรวจเอกสาร', zoom: 4.65, height: 1.1 },
    ...ecosystem.tourStops,
  ]
  let followed: typeof followCandidates[number] | undefined
  let nextShot = Math.floor(Math.random() * followCandidates.length)
  let focusedMarker: readonly [number, number, number] | undefined
  const right = new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
  const up = new T.Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
  const initialPosition = camera.position.clone()

  const overviewPoints = [
    ...layout.perimeter.map(([x, z]) => new T.Vector3(x, 0, z)),
    ...[-1, 1].flatMap(xSide => [-1, 1].map(zSide => new T.Vector3(
      layout.apron.x + xSide * layout.apron.w / 2, dockRoadY,
      layout.apron.z + zSide * layout.apron.d / 2,
    ))),
    ...layout.walls.flatMap(wall => [-1, 1].flatMap(xSide => [-1, 1].map(zSide => new T.Vector3(
      wall.x + xSide * wall.w / 2, wall.height, wall.z + zSide * wall.d / 2,
    )))),
  ]
  const overview = new T.Box2().setFromPoints(overviewPoints.map(point => new T.Vector2(point.dot(right), point.dot(up))))
  const overviewSize = overview.getSize(new T.Vector2())
  const overviewCenter = overview.getCenter(new T.Vector2())
  const greetingFeet = new T.Vector3(ops.x - 1.04, .035, ops.z + .22)
  const greetingHead = greetingFeet.clone().add(new T.Vector3(0, 2.05, 0))
  const greetingPoint = greetingFeet.clone().lerp(greetingHead, .68)
  const easeShot = (value: number) => T.MathUtils.smootherstep(value, 0, 1)

  function project(x: number, y: number, z: number) {
    const point = new T.Vector3(x, y, z).project(camera)
    return { x: (point.x + 1) * 50, y: (1 - point.y) * 50 }
  }

  function linkPositions() {
    const compact = width <= 600
    return mapLinkGroups.map(group => ({
      name: group.name,
      links: group.links.map((link, index) => {
        const anchor = project(...link.marker)
        const spread = group.name === 'Office' ? (compact ? 46 : 56) : (compact ? 37 : 29)
        const shiftX = group.links.length > 1 ? (index - 1) * spread : 0
        const shiftY = group.name === 'Inbound OPS' ? -68 : -32
        const left = anchor.x * width / 100
        const top = anchor.y * height / 100
        const inView = left + shiftX > 0 && left + shiftX < width
          && top + shiftY > 0 && top + shiftY < height
        return {
          ...link, left, top, shiftX, shiftY, inView,
          stemLength: Math.hypot(shiftX, shiftY), stemAngle: Math.atan2(shiftY, shiftX),
        }
      }),
    }))
  }

  function refresh() {
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    schedulePaint()
    return {
      mapLinks: linkPositions(),
      axisLabels: showDevAxes ? axes.map(({ tip, name, color }) => {
        const point = project(tip[0], tip[1], tip[2])
        return { name, color, left: `${point.x}%`, top: `${point.y}%` }
      }) : [],
    }
  }

  function aimAt(point: T.Vector3) {
    targetPan.set(
      point.dot(right) - (camera.left + camera.right) / 2,
      point.dot(up) - (camera.top + camera.bottom) / 2,
    )
  }

  function applyPan() {
    camera.position.copy(initialPosition).addScaledVector(right, panOffset.x).addScaledVector(up, panOffset.y)
  }

  function stopCamera() {
    followed = undefined
    focusedMarker = undefined
    targetPan.copy(panOffset)
    targetZoom = camera.zoom
    zoomPointer.set(0, 0)
  }

  draw()
  return {
    greetingFrame(seconds: number) {
      stopCamera()
      const approach = easeShot((seconds - .35) / 1.45)
      const retreat = easeShot((seconds - 4.15) / 1.45)
      const framing = approach * (1 - retreat)
      const wave = easeShot((seconds - 1.45) / .65) * (1 - easeShot((seconds - 3.85) / .65))
      aimAt(greetingPoint)
      panOffset.copy(targetPan).multiplyScalar(framing)
      targetPan.copy(panOffset)
      const closeZoom = (camera.top - camera.bottom) / 8.8
      camera.zoom = targetZoom = Math.pow(Math.max(1, closeZoom), framing)
      applyPan()
      const projection = refresh()
      const feet = project(greetingFeet.x, greetingFeet.y, greetingFeet.z)
      const head = project(greetingHead.x, greetingHead.y, greetingHead.z)
      return {
        ...projection,
        greeter: {
          left: feet.x * width / 100,
          top: feet.y * height / 100,
          size: (feet.y - head.y) * height / 100,
          shoulder: 8 - wave * 83,
          elbow: 10 - wave * (59 + 26 * Math.sin(seconds * 12)),
          opacity: easeShot((seconds - .22) / .5) * (1 - easeShot((seconds - 4.3) / 1.1)),
        },
      }
    },
    endGreeting(overview: boolean) {
      stopCamera()
      if (overview) {
        targetPan.set(0, 0)
        targetZoom = 1
      }
    },
    focusMarker(marker: readonly [number, number, number]) {
      followed = undefined
      focusedMarker = marker
      zoomPointer.set(0, 0)
      targetZoom = 1.5
    },
    followNext() {
      followed = followCandidates[nextShot]
      nextShot = (nextShot + 1) % followCandidates.length
      focusedMarker = undefined
      zoomPointer.set(0, 0)
      targetZoom = followed.zoom
      return followed.label
    },
    stopCamera,
    resize() {
      width = Math.max(1, host.clientWidth)
      height = Math.max(1, host.clientHeight)
      const compact = width <= 1040
      const left = compact ? 14 : Math.min(width * .038, 54)
      const top = width <= 600 ? 65 : 83
      const bottom = 65
      const availableWidth = Math.max(110, width - left * 2)
      const availableHeight = Math.max(105, height - top - bottom)
      const scale = Math.max(overviewSize.x / availableWidth, overviewSize.y / availableHeight)
      const halfWidth = width * scale / 2
      const halfHeight = height * scale / 2
      const centerX = overviewCenter.x
      const centerY = overviewCenter.y + (top - bottom) * scale / 2
      camera.left = centerX - halfWidth
      camera.right = centerX + halfWidth
      camera.top = centerY + halfHeight
      camera.bottom = centerY - halfHeight
      camera.near = .1
      camera.far = 260
      const pixelRatio = Math.min(devicePixelRatio, 1.45, Math.sqrt(1_950_000 / (width * height)))
      renderer.setDrawingBufferSize(width, height, pixelRatio)
      return refresh()
    },
    pan(dx: number, dy: number) {
      stopCamera()
      const scale = (camera.top - camera.bottom) / (height * camera.zoom)
      panOffset.x = T.MathUtils.clamp(panOffset.x - dx * scale, -layout.width * .65, layout.width * .65)
      panOffset.y = T.MathUtils.clamp(panOffset.y + dy * scale, -layout.depth * .65, layout.depth * .65)
      targetPan.copy(panOffset)
      applyPan()
      return refresh()
    },
    queueZoom(delta: number, pointerX: number, pointerY: number) {
      followed = undefined
      focusedMarker = undefined
      targetPan.copy(panOffset)
      zoomPointer.set(pointerX, pointerY)
      targetZoom = T.MathUtils.clamp(targetZoom * Math.exp(-delta * .0012), .75, 5.5)
    },
    cameraStep(elapsed: number, immediate: boolean) {
      if (followed) aimAt(followPoint.copy(followed.entity.position).addScaledVector(up, followed.height))
      if (focusedMarker) aimAt(followPoint.set(...focusedMarker).addScaledVector(up, 2))
      if (camera.zoom === targetZoom && panOffset.equals(targetPan)) return null
      const blend = immediate ? 1 : 1 - Math.exp(-(followed ? 3.2 : 4.5) * elapsed)
      panOffset.lerp(targetPan, blend)
      if (panOffset.distanceToSquared(targetPan) < .0001) panOffset.copy(targetPan)
      const zoom = T.MathUtils.damp(camera.zoom, targetZoom, 7, elapsed)
      const nextZoom = immediate || Math.abs(zoom - targetZoom) < .001 ? targetZoom : zoom
      if (zoomPointer.lengthSq() > 0) {
        const anchorScale = 1 / camera.zoom - 1 / nextZoom
        panOffset.x += zoomPointer.x * (camera.right - camera.left) / 2 * anchorScale
        panOffset.y += zoomPointer.y * (camera.top - camera.bottom) / 2 * anchorScale
        targetPan.copy(panOffset)
      }
      camera.zoom = nextZoom
      applyPan()
      return refresh()
    },
    advance(delta: number) {
      outboundTime += delta
      time = (outboundTime + duration - inboundHandoff) % duration
      draw()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(paintFrame)
      rampGeometries.forEach(geometry => geometry.dispose())
      rampMaterial.dispose()
      for (const material of materials.values()) material.dispose()
      outbound.dispose()
      ecosystem.dispose()
      labDressing.dispose()
      billboardGlows.dispose()
      floorGlows.dispose()
      glowMaterials.forEach(material => material.dispose())
      for (const { material, texture } of activityBubbles) {
        material.dispose()
        texture.dispose()
      }
      movingBatches.forEach(({ mesh }) => mesh.dispose())
      silhouette.dispose()
      cutout.dispose()
      axesGroup.children.forEach(arrow => (arrow as T.ArrowHelper).dispose())
      batches.forEach(batch => batch.dispose())
      floorAtlas.dispose()
      cartonSkin.dispose()
      stockGeometry.dispose()
      stockMaterials.forEach(material => material.dispose())
      roadGeometry.dispose()
      floorGeometry.dispose()
      walkwayGeometry.dispose()
      walkwayMaterial.dispose()
      floorLabels.dispose()
      wheelGeometry.dispose()
      wheelMaterial.dispose()
      hazardGeometry.dispose()
      hazardMaterial.dispose()
      hazardTexture.dispose()
      floorMaterials.forEach(material => material.dispose())
      cube.dispose()
      shadowGeometry.dispose()
      shadowMaterial.dispose()
      shadowTexture.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
