import type { Waypoint } from './track'

// Robot and pedestrian loops. Scene units, +X east, +Z south (see layout.ts).
// Lanes sit between the painted traffic lines (z -8.3 … -6.5) and the inbound/outbound fronts.
const eastLane = -9.55
const westLane = -7.35

export const crossDockLoop: Waypoint[] = [
  { x: -4.4, z: eastLane, wait: 3.6, tag: 'load' },
  { x: 39.9, z: eastLane, wait: 3.6, tag: 'unload' },
  { x: 42.4, z: eastLane },
  { x: 42.4, z: westLane },
  { x: -6.6, z: westLane },
  { x: -6.6, z: eastLane },
]

export const agvCharger = { x: 6.5, z: 4.55 }
// Cycle count between the On Floor blocks, with a charge stop beside the empty block.
export const floorAuditLoop: Waypoint[] = [
  { x: agvCharger.x, z: 5.76, wait: 6.5, tag: 'charge' },
  { x: 28.3, z: 5.76, wait: 2.4, tag: 'scan' },
  { x: 28.3, z: 17.57, wait: 2.4, tag: 'scan' },
  { x: -1, z: 17.57, wait: 2.4, tag: 'scan' },
  { x: -1, z: 5.76 },
]

export const agvLanes: [number, number][][] = [
  crossDockLoop.map(({ x, z }) => [x, z]),
  floorAuditLoop.map(({ x, z }) => [x, z]),
]
export const agvStations = [
  { x: -4.4, z: eastLane, kind: 'load' as const },
  { x: 39.9, z: eastLane, kind: 'unload' as const },
]

// Inventory drones scan both rack faces of one aisle, then return to a pad by the south wall.
const cruise = 5.6
export const droneAisles = [
  { x: -54.96, stops: [24.2, 18.5, 8.6, 2.6, -3.2], pad: 27.35, charge: 6 },
  { x: -13.2, stops: [23.6, 15.2, 6.8, -1.6], pad: 27.35, charge: 9.5 },
]
export function droneLoop({ x, stops, pad, charge }: typeof droneAisles[number]): Waypoint[] {
  return [
    { x, z: pad, y: .32, wait: charge, tag: 'charge' },
    { x, z: pad, y: cruise },
    ...stops.map(z => ({ x, z, y: cruise, wait: 3.4, tag: 'scan' })),
    { x, z: pad, y: cruise },
  ]
}

// Floor staff walking the yellow walkway between the lanes and the On Floor blocks.
export const walkerLoops: Waypoint[][] = [
  [
    { x: -33.4, z: -6.1, wait: 3.2, tag: 'check' },
    { x: 17.8, z: -6.1, wait: 2.6, tag: 'check' },
  ],
  [
    { x: 23.5, z: -6.1, wait: 2.2, tag: 'check' },
    { x: 56.07, z: -6.1 },
    { x: 56.07, z: -10.2, wait: 3.6, tag: 'check' },
    { x: 56.07, z: -6.1 },
  ],
]
