export type Rect = { x: number; z: number; w: number; d: number }
type Rack = Rect & { direction: 'x' | 'z'; bays?: number; demo?: boolean }
type DraftBox = [left: number, right: number, top: number, bottom: number]

// ver1.png overlays the full tracing template (9 px/drawing unit).
const centerX = 1330
const centerY = 631
const unitsPerPixel = .48 / 9
const depthPerPixel = unitsPerPixel * 1.28
export function draftPoint(x: number, y: number): [number, number] {
  return [(x - centerX) * unitsPerPixel, (y - centerY) * depthPerPixel]
}

export function draftRect(left: number, right: number, top: number, bottom: number): Rect {
  const [x, z] = draftPoint((left + right) / 2, (top + bottom) / 2)
  return { x, z, w: (right - left) * unitsPerPixel, d: (bottom - top) * depthPerPixel }
}

const rectangles = (boxes: DraftBox[]) => boxes.map(box => draftRect(...box))
const leftRows = [
  [176, 209], [247, 281], [318, 353], [389, 424], [460, 495], [535, 572],
]
const lowerRows = [[654, 688], [748, 784], [843, 880]]
const mainRows = [[951, 988], [1026, 1063], [1102, 1141]]
const rackRect = (left: number, right: number, top: number, bottom: number): Rack => ({
  ...draftRect(left, right, top, bottom), direction: 'z',
  bays: Math.max(1, Math.round((bottom - top) / 43)),
})

export const demoRack = { ...rackRect(951, 988, 557, 1016), bays: 11, demo: true }
const floorBlocks = [[1172, 1294], [1330, 1572], [1598, 1842], [1879, 2122], [2147, 2390]]
export const draftAreas = {
  office: draftRect(144, 321, 335, 401),
  officeAccent: draftRect(144, 160, 320, 401),
  inbound: draftRect(442, 1330, 415, 502),
  outbound: draftRect(1660, 2347, 303, 475),
  inboundOps: draftRect(652, 743, 555, 639),
  outboundOps: draftRect(1358, 1441, 407, 478),
  rt1: draftRect(147, 207, 432, 539),
  rt2: draftRect(2450, 2510, 372, 479),
  damage: draftRect(759, 879, 558, 760),
  highValues: draftRect(2350, 2517, 228, 291),
  dangerous: draftRect(2305, 2517, 883, 1037),
}

const outline: [number, number][] = [
  [127, 1045], [127, 325], [136, 316], [325, 316], [325, 399],
  [1440, 399], [1440, 298], [2340, 298], [2340, 211],
  [2524, 211], [2533, 220], [2533, 1045], [2524, 1054], [136, 1054],
]
const northGateBoxes: DraftBox[] = [
  ...Array.from({ length: 18 }, (_, index): DraftBox => [396 + index * 54.4, 427 + index * 54.4, 401, 407]),
  ...Array.from({ length: 12 }, (_, index): DraftBox => [1674 + index * 54.2, 1705 + index * 54.2, 291, 297]),
]

const inboundDoorX = 911.375
const inboundDoors = [498, 604, 710, 816, inboundDoorX, 1028, 1134, 1240]
const outboundDoors = [1712, 1818, 1924, 2030, 2136, 2242, 2320]
const openInbound = [710, inboundDoorX]
const openOutbound = [1924, 2136, 2242]
const loadingDoorWidth = 3.50
const loadingDoorHeight = 4.80
export const dockRoadY = -.83
export const inboundDock = draftPoint(inboundDoorX, 404)
export const outboundDock = draftPoint(2136, 303)
export const parkedDock = draftPoint(1924, 303)
export const pickupDock = draftPoint(710, 404)
export const lightTruckDock = draftPoint(2242, 303)

const storageBlocks = floorBlocks.flatMap(([left, right], index) =>
  [[563, 719], [724, 880], ...(index < 4 ? [[885, 1040]] : [])]
    .map(([top, bottom]) => draftRect(left, right, top, bottom)))

const emptyFloorBlocks = new Set([3, 7, 11])
const clampAisle = 2.65
const pairSeam = .045
const floorStock = storageBlocks.flatMap((rect, block) => {
  if (emptyFloorBlocks.has(block)) return []
  const fridge = block % 3 !== 1
  const width = fridge ? 1.96 : 1.82
  const depth = fridge ? 2.13 : 1.96
  const pairWidth = width * 2 + pairSeam
  const pairPitch = pairWidth + clampAisle
  const pairs = Math.max(1, Math.floor((rect.w + clampAisle) / pairPitch))
  const rowPitch = depth + .22
  const rows = Math.max(1, Math.floor((rect.d - 1.9) / rowPitch))
  return Array.from({ length: pairs }, (_, lane) => {
    const pairX = rect.x + (lane - (pairs - 1) / 2) * pairPitch
    const tiers = fridge ? (block < 8 ? 2 : 1) : (block < 9 ? 3 : 2)
    return Array.from({ length: rows }, (_, row) => ({
      x: pairX,
      z: rect.z + (row - (rows - 1) / 2) * rowPitch,
      width,
      depth,
      gap: pairSeam,
      tiers,
      fridge,
      block,
      lane,
    }))
  }).flat()
})

// Pixel coordinates of the blue marks in Ref/warehouse-ramp-template.png.
// The template grid uses 15 pixels per scene unit.
function walkwayTemplatePoint(x: number, y: number): [number, number] {
  return [(x - 1082.4) / 15, (y - 988.112) / 15]
}
function rampFromTemplate(left: number, right: number, top: number, lip: number) {
  const at = walkwayTemplatePoint((left + right) / 2, lip)
  return { at, width: (right - left) / 15, run: (lip - top) / 15 }
}
const officeRamp = rampFromTemplate(279, 325, 665, 750)
const highValueRamp = rampFromTemplate(1851, 1897, 565, 651)

export const layout = {
  label: 'ผังคลัง · อ้างอิง ver1',
  width: (2533 - 127) * unitsPerPixel,
  depth: (1054 - 104) * depthPerPixel,
  perimeter: outline.map(([x, y]) => draftPoint(x, y)),
  walls: rectangles([
    [2524, 2533, 220, 1048],
    [130, 2529, 1046, 1054],
  ]).map(rect => ({ ...rect, height: 6.55 })),
  racks: [
    ...leftRows.flatMap(([left, right]) => [
      rackRect(left, right, 551, 788), rackRect(left, right, 817, 1016),
    ]),
    ...lowerRows.map(([left, right]) => rackRect(left, right, 817, 1016)),
    demoRack,
    ...mainRows.slice(1).map(([left, right]) => rackRect(left, right, 557, 1016)),
  ],
  storageBlocks,
  floorStock,
  guardRails: rectangles([
    ...leftRows.map(([left, right]): DraftBox => [left - 1, right + 1, 546, 550]),
    ...mainRows.map(([left, right]): DraftBox => [left - 1, right + 1, 552, 556]),
    [652, 656, 556, 638], [739, 743, 556, 638], [652, 743, 635, 639],
    [1358, 1362, 408, 478], [1437, 1441, 408, 478],
  ]),
  gates: rectangles(northGateBoxes),
  dockDoors: [
    { at: officeRamp.at, open: true, width: officeRamp.width, height: loadingDoorHeight },
    ...inboundDoors.map(x => ({
      at: draftPoint(x, 404), open: openInbound.includes(x), width: loadingDoorWidth, height: loadingDoorHeight,
    })),
    ...outboundDoors.map(x => ({
      at: draftPoint(x, 303), open: openOutbound.includes(x), width: loadingDoorWidth, height: loadingDoorHeight,
    })),
  ],
  apron: draftRect(132, 2528, -82, 401),
  entryRamps: [officeRamp, highValueRamp],
  walkwayLines: [
    [[221, 757], [221, 781], [277, 781], [277, 877], [193, 877]],
    [[235, 757], [235, 772], [291, 772], [291, 877], [510, 877], [538, 890], [1916, 890], [1916, 837]],
    [[193, 891], [507, 891], [538, 903], [1931, 903], [1931, 837]],
  ].map(line => line.map(([x, y]) => walkwayTemplatePoint(x, y))),
  roadMarking: draftRect(382, 2284, 153, 155),
  staging: [
    ...[502, 613, 1140, 1247].map(x => ({
      ...draftRect(x - 28, x + 28, 427, 460), type: 'incoming' as const,
    })),
    ...[1754, 1844, 2004, 2078, 2298].map(x => ({
      ...draftRect(x - 28, x + 28, 386, 421), type: 'outgoing' as const,
    })),
    ...[1754, 1844, 2004, 2078, 2298].map(x => ({
      ...draftRect(x - 28, x + 28, 338, 373), type: 'outgoing' as const,
    })),
  ],
  opsStations: [
    { x: draftAreas.inboundOps.x, z: draftAreas.inboundOps.z - draftAreas.inboundOps.d * .24, direction: 1 },
    { x: draftAreas.outboundOps.x, z: draftAreas.outboundOps.z + draftAreas.outboundOps.d * .24, direction: -1 },
  ],
  inspections: [
    { start: draftPoint(501, 478), end: draftPoint(620, 478) },
    { start: draftPoint(2004, 440), end: draftPoint(2080, 440) },
  ],
  signs: [
    { text: 'INBOUND', at: draftPoint(885, 475) },
    { text: 'OUTBOUND', at: draftPoint(1980, 449) },
    { text: 'DANGEROUS GOODS', at: draftPoint(2410, 901) },

  ],
  traffic: rectangles([[170, 884, 796, 798], [1152, 2330, 506, 509],
    [1152, 2330, 536, 539]]),
  aisles: rectangles([[164, 881, 801, 802], [1174, 2390, 721, 722]]),
}
