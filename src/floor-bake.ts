import { atlasHeight, atlasWidth, floorTile, roadTile, type SurfaceTile } from './floor-atlas'
import { layout, draftAreas, inboundDock, outboundDock, parkedDock, pickupDock, lightTruckDock, type Rect } from './layout'
import { zones } from './zones'
import { agvLanes, agvStations } from './flows'

function canvas(width: number, height: number) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  return surface
}

function surfaceContext(surface: HTMLCanvasElement, tile: SurfaceTile) {
  const ctx = surface.getContext('2d')!
  const sx = surface.width / tile.w
  const sz = surface.height / tile.d
  ctx.setTransform(sx, 0, 0, sz, (tile.w / 2 - tile.x) * sx, (tile.d / 2 - tile.z) * sz)
  return ctx
}

function bounds(context: CanvasRenderingContext2D, rect: Rect) {
  context.fillRect(rect.x - rect.w / 2, rect.z - rect.d / 2, rect.w, rect.d)
}

function dashedBoundary(context: CanvasRenderingContext2D, rect: Rect, color: string) {
  context.strokeStyle = color
  context.lineWidth = .06
  context.setLineDash([.42, .26])
  context.strokeRect(rect.x - rect.w / 2, rect.z - rect.d / 2, rect.w, rect.d)
  context.setLineDash([])
}

// Square facility floor panels with a faint bevel and slight tone drift per panel.
const floorPanel = 3.2
function concrete(surface: HTMLCanvasElement, tile: SurfaceTile) {
  const ctx = surfaceContext(surface, tile)
  ctx.fillStyle = '#e1e6e9'
  bounds(ctx, tile)
  const left = tile.x - tile.w / 2
  const top = tile.z - tile.d / 2
  const tones = ['#e4e9ec', '#dfe4e7', '#e7ebee', '#dce2e6', '#e2e7ea', '#d7dde1']
  for (let x = Math.floor(left / floorPanel) * floorPanel; x < left + tile.w; x += floorPanel) {
    for (let z = Math.floor(top / floorPanel) * floorPanel; z < top + tile.d; z += floorPanel) {
      const seed = Math.abs(Math.round(x / floorPanel) * 7349 + Math.round(z / floorPanel) * 3557) % 9973
      ctx.fillStyle = tones[seed % tones.length]
      ctx.fillRect(x, z, floorPanel, floorPanel)
      ctx.fillStyle = '#ffffff4a'
      ctx.fillRect(x + .06, z + .06, floorPanel - .12, .05)
      ctx.fillRect(x + .06, z + .06, .05, floorPanel - .12)
      ctx.fillStyle = '#8a98a21c'
      ctx.fillRect(x + .06, z + floorPanel - .11, floorPanel - .12, .05)
      ctx.fillRect(x + floorPanel - .11, z + .06, .05, floorPanel - .12)
    }
  }
  ctx.fillStyle = '#a6b2ba'
  for (let x = Math.ceil(left / floorPanel) * floorPanel; x < left + tile.w; x += floorPanel) ctx.fillRect(x - .03, top, .06, tile.d)
  for (let z = Math.ceil(top / floorPanel) * floorPanel; z < top + tile.d; z += floorPanel) ctx.fillRect(left, z - .03, tile.w, .06)
  for (let i = 0; i < 4500; i++) {
    const x = left + ((i * 8121 + Math.floor(i / 7) * 19) % 4093) / 4093 * tile.w
    const z = top + ((i * 2843 + Math.floor(i / 13) * 31) % 2089) / 2089 * tile.d
    ctx.fillStyle = i % 2 ? '#b6c2cb35' : '#ffffff55'
    ctx.fillRect(x, z, .09, .085)
  }
  return ctx
}

function bakeContactShadows(surface: HTMLCanvasElement, tile: SurfaceTile, footprints: Rect[]) {
  const mask = canvas(surface.width, surface.height)
  const shape = surfaceContext(mask, tile)
  shape.fillStyle = '#273949'
  for (const rect of footprints) bounds(shape, { ...rect, w: rect.w + .12, d: rect.d + .12 })

  const ctx = surface.getContext('2d')!
  ctx.save()
  ctx.resetTransform()
  ctx.globalAlpha = .17
  ctx.filter = 'blur(1.25px)'
  ctx.drawImage(mask, 0, 0)
  ctx.restore()
}

function floorFootprints(): Rect[] {
  const rects: Rect[] = [
    ...layout.walls,
    ...layout.racks,
    ...layout.guardRails,
    ...layout.staging.map(({ x, z }) => ({ x, z, w: 2.3, d: .96 })),
    { x: draftAreas.inboundOps.x, z: draftAreas.inboundOps.z + draftAreas.inboundOps.d * .28, w: 2.87, d: .38 },
    ...[draftAreas.rt1, draftAreas.rt2].map(({ x, z }) => ({ x, z: z + .91, w: 1.6, d: 1.23 })),
  ]
  for (const { x, z, width, depth, gap } of layout.floorStock) {
    for (const side of [-1, 1]) rects.push({
      x: x + side * (width + gap) / 2, z, w: width, d: depth,
    })
  }
  return rects
}

export function bakeWarehouseFloor() {
  const atlas = canvas(atlasWidth, atlasHeight)
  const ground = canvas(floorTile.pixelsWide, floorTile.pixelsHigh)
  const floor = concrete(ground, floorTile)
  floor.fillStyle = '#e9d9af'
  layout.aisles.forEach(aisle => bounds(floor, aisle))

  layout.storageBlocks.forEach(rect => dashedBoundary(floor, rect, '#9aabb6'))
  zones.forEach(({ area }) => dashedBoundary(floor, area, '#8297a5'))
  // Robot lanes: a soft blue band with a dashed centre line, plus docking squares.
  floor.lineJoin = 'round'
  for (const lane of agvLanes) {
    floor.beginPath()
    lane.forEach(([x, z], index) => index ? floor.lineTo(x, z) : floor.moveTo(x, z))
    floor.closePath()
    floor.strokeStyle = '#4fa8e026'
    floor.lineWidth = 1.05
    floor.stroke()
    floor.strokeStyle = '#3a95d2b0'
    floor.lineWidth = .06
    floor.setLineDash([.5, .35])
    floor.stroke()
    floor.setLineDash([])
  }
  for (const { x, z, kind } of agvStations) {
    floor.strokeStyle = kind === 'load' ? '#2f8fd2' : '#e67d1c'
    floor.lineWidth = .08
    floor.strokeRect(x - .75, z - .85, 1.5, 1.7)
  }
  // Hazard chevrons just inside every dock door.
  for (const { at: [x, z], width } of layout.dockDoors) {
    floor.save()
    floor.beginPath()
    floor.rect(x - width / 2, z + .3, width, .42)
    floor.clip()
    floor.fillStyle = '#1f262c'
    floor.fillRect(x - width / 2, z + .3, width, .42)
    floor.fillStyle = '#f2a22a'
    for (let stripe = x - width / 2 - .5; stripe < x + width / 2; stripe += .5) {
      floor.beginPath()
      floor.moveTo(stripe, z + .72)
      floor.lineTo(stripe + .25, z + .72)
      floor.lineTo(stripe + .67, z + .3)
      floor.lineTo(stripe + .42, z + .3)
      floor.fill()
    }
    floor.restore()
  }
  for (const { x, z, w, d, type } of layout.staging) {
    floor.strokeStyle = type === 'incoming' ? '#82acbb' : '#d4b87a'
    floor.lineWidth = .047
    floor.strokeRect(x - w / 2, z - d / 2, w, d)
  }
  bakeContactShadows(ground, floorTile, floorFootprints())
  const roadway = canvas(roadTile.pixelsWide, roadTile.pixelsHigh)
  const road = surfaceContext(roadway, roadTile)
  road.fillStyle = '#a0adb6'
  bounds(road, roadTile)
  const line = layout.roadMarking
  road.fillStyle = '#e5e8ea'
  for (let x = line.x - line.w / 2; x < line.x + line.w / 2; x += 3.4) {
    bounds(road, { x, z: line.z, w: 1.6, d: line.d })
  }
  for (const [x, z] of [inboundDock, outboundDock, parkedDock, pickupDock, lightTruckDock]) {
    road.strokeStyle = '#d9e2e6'
    road.lineWidth = .065
    road.strokeRect(x - 1.72, z - 8.65, 3.44, 7.85)
  }
  bakeContactShadows(roadway, roadTile, [
    ...layout.entryRamps.map(({ at: [x, z], width, run }) => ({ x, z: z - run / 2, w: width, d: run })),
  ])
  const ctx = atlas.getContext('2d')!
  ctx.fillStyle = '#c1ccd3'
  ctx.fillRect(0, 0, atlas.width, atlas.height)
  ctx.drawImage(ground, floorTile.left, floorTile.top)
  ctx.drawImage(roadway, roadTile.left, roadTile.top)
  return atlas
}

export function bakeCartonSkin() {
  const atlas = canvas(256, 256)
  const context = atlas.getContext('2d')!
  context.fillStyle = '#e8d6bc'
  context.fillRect(0, 0, 256, 256)
  context.fillStyle = '#c7a78d'
  context.fillRect(1, 1, 126, 2)
  context.fillRect(1, 125, 126, 2)
  context.fillRect(61, 0, 6, 128)
  context.fillStyle = '#fff0cf'
  context.fillRect(55, 0, 17, 128)
  context.fillStyle = '#b99475'
  context.fillRect(63, 0, 1, 128)
  context.fillStyle = '#d4b89c'
  context.fillRect(128, 2, 128, 2)
  context.fillRect(128, 124, 128, 2)
  context.fillRect(0, 131, 128, 2)
  context.fillRect(0, 251, 128, 2)
  context.fillStyle = '#fff5e1'
  context.fillRect(76, 145, 37, 25)
  context.fillStyle = '#725940'
  context.fillRect(80, 150, 17, 2)
  for (let i = 0; i < 10; i++) context.fillRect(80 + i * 2.65, 156, i % 3 ? 1.4 : 2.1, 7)
  return atlas
}
