// A looping route made of moves, in-place turns and timed stops. Every actor owns one,
// so each actor keeps its own rhythm instead of following a shared global cycle.
export type Waypoint = { x: number; z: number; y?: number; wait?: number; tag?: string }

type Segment = {
  start: number
  end: number
  kind: 'move' | 'turn' | 'wait'
  from: Waypoint
  to: Waypoint
  h0: number
  h1: number
  tag?: string
  leg: number
}

export type TrackSample = {
  x: number
  y: number
  z: number
  heading: number
  moving: boolean
  turning: boolean
  tag?: string
  /** Index of the waypoint this segment starts from. */
  leg: number
  /** 0–1 within the current move, turn or stop. */
  progress: number
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const ease = (value: number) => value * value * (3 - 2 * value)

export function createTrack(points: Waypoint[], speed: number, options: { turnRate?: number; eased?: boolean } = {}) {
  const { turnRate = 2.4, eased = true } = options
  const segments: Segment[] = []
  const count = points.length
  const direction = (a: Waypoint, b: Waypoint, fallback: number) =>
    Math.hypot(b.x - a.x, b.z - a.z) < 1e-3 ? fallback : Math.atan2(b.x - a.x, b.z - a.z)

  let heading = 0
  // Start facing the way the loop's closing leg arrives, so the cycle joins without a snap.
  for (let i = 1; i <= count; i++) heading = direction(points[i - 1], points[i % count], heading)
  let time = 0
  let leg = 0
  const push = (kind: Segment['kind'], duration: number, from: Waypoint, to: Waypoint, h1: number, tag?: string) => {
    segments.push({ start: time, end: time + duration, kind, from, to, h0: heading, h1, tag, leg })
    time += duration
    heading = h1
  }
  for (let i = 0; i < count; i++) {
    const a = points[i]
    const b = points[(i + 1) % count]
    leg = i
    if (a.wait) push('wait', a.wait, a, a, heading, a.tag)
    const target = direction(a, b, heading)
    const delta = wrap(target - heading)
    if (Math.abs(delta) > .01) push('turn', Math.abs(delta) / turnRate, a, a, heading + delta)
    const distance = Math.hypot(b.x - a.x, (b.y ?? 0) - (a.y ?? 0), b.z - a.z)
    if (distance > 1e-3) push('move', distance / speed, a, b, heading)
  }
  const period = time

  function sample(at: number, out: TrackSample) {
    const t = ((at % period) + period) % period
    let low = 0
    let high = segments.length - 1
    while (low < high) {
      const middle = (low + high) >> 1
      if (segments[middle].end <= t) low = middle + 1
      else high = middle
    }
    const segment = segments[low]
    const progress = Math.min(1, Math.max(0, (t - segment.start) / (segment.end - segment.start || 1)))
    const blend = segment.kind === 'move' && !eased ? progress : ease(progress)
    out.x = segment.from.x + (segment.to.x - segment.from.x) * blend
    out.y = (segment.from.y ?? 0) + ((segment.to.y ?? 0) - (segment.from.y ?? 0)) * blend
    out.z = segment.from.z + (segment.to.z - segment.from.z) * blend
    out.heading = segment.h0 + (segment.h1 - segment.h0) * blend
    out.moving = segment.kind === 'move'
    out.turning = segment.kind === 'turn'
    out.tag = segment.tag
    out.leg = segment.leg
    out.progress = progress
    return out
  }

  return { period, sample, newSample: (): TrackSample => ({ x: 0, y: 0, z: 0, heading: 0, moving: false, turning: false, leg: 0, progress: 0 }) }
}
