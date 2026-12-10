import * as T from 'three'
import { layout } from './layout'
import { zones } from './zones'

export function createFloorLabels(anisotropy: number) {
  const labels = [
    ...layout.signs,
    ...zones.flatMap(zone => zone.floorLabel
      ? [{ text: zone.name.toUpperCase(), at: zone.floorLabel }]
      : []),
  ]
  const rowHeight = 128
  const atlas = document.createElement('canvas')
  atlas.width = 1024
  atlas.height = rowHeight * labels.length
  const painter = atlas.getContext('2d')!
  painter.font = '900 96px Arial'
  painter.textAlign = 'center'
  painter.textBaseline = 'middle'
  painter.lineJoin = 'round'
  painter.lineWidth = 11
  painter.strokeStyle = '#f4f8fa'
  painter.fillStyle = '#142c3d'

  const vertices: number[] = []
  const uv: number[] = []
  const triangles: number[] = []
  const labelY = .035
  labels.forEach(({ text, at: [x, z] }, row) => {
    const inkWidth = Math.min(painter.measureText(text).width, atlas.width - 32)
    const rowMiddle = (row + .5) * rowHeight
    const leftPixel = (atlas.width - inkWidth) / 2 - 8
    const rightPixel = atlas.width - leftPixel
    painter.strokeText(text, atlas.width / 2, rowMiddle, inkWidth)
    painter.fillText(text, atlas.width / 2, rowMiddle, inkWidth)

    const halfWidth = (text.length * .8 + .26) / 2
    const halfDepth = 1.98 / 2
    // The floor text faces the portal's default camera.
    vertices.push(x + halfWidth, labelY, z + halfDepth, x - halfWidth, labelY, z + halfDepth,
      x - halfWidth, labelY, z - halfDepth, x + halfWidth, labelY, z - halfDepth)
    const u0 = leftPixel / atlas.width
    const u1 = rightPixel / atlas.width
    const v0 = 1 - row * rowHeight / atlas.height
    const v1 = 1 - (row + 1) * rowHeight / atlas.height
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1)
    const start = row * 4
    triangles.push(start, start + 2, start + 1, start, start + 3, start + 2)
  })

  const texture = new T.CanvasTexture(atlas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = anisotropy
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(triangles)
  const material = new T.MeshBasicMaterial({ map: texture, alphaTest: .35 })
  return { mesh: new T.Mesh(geometry, material), dispose() {
    geometry.dispose()
    material.dispose()
    texture.dispose()
  } }
}
