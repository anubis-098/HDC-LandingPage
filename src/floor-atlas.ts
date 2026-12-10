import { layout, type Rect } from './layout'

export const atlasWidth = 3072
export const atlasHeight = 2304

const xs = layout.perimeter.map(([x]) => x)
const zs = layout.perimeter.map(([, z]) => z)
const floorWidth = Math.max(...xs) - Math.min(...xs)
const floorDepth = Math.max(...zs) - Math.min(...zs)

export const floorTile = {
  left: 6, top: 6, pixelsWide: 3060, pixelsHigh: 1428,
  x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2,
  w: floorWidth, d: floorDepth,
}
export const roadTile = { ...layout.apron, left: 6, top: 1452, pixelsWide: 3060, pixelsHigh: 846 }
export type SurfaceTile = typeof floorTile

export function atlasUv(tile: SurfaceTile, u: number, v: number): [number, number] {
  return [
    (tile.left + .5 + u * (tile.pixelsWide - 1)) / atlasWidth,
    1 - (tile.top + .5 + (1 - v) * (tile.pixelsHigh - 1)) / atlasHeight,
  ]
}

export function unitUv(tile: Rect, x: number, z: number): [number, number] {
  return [(x - tile.x) / tile.w + .5, .5 - (z - tile.z) / tile.d]
}
