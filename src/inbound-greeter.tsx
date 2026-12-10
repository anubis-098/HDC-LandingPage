type GreeterProps = {
  left: number
  top: number
  size: number
  shoulder: number
  elbow: number
  opacity: number
}

const bodyPoints = workerBody.map(([x, y]) => `${x},${-y}`).join(' ')
const ink = `#${workerInk.toString(16)}`
const armSegment = workerArm.length / 2

export function InboundGreeter({ left, top, size, shoulder, elbow, opacity }: GreeterProps) {
  return <svg className="inbound-greeter" viewBox="-1 -1.8 2 2"
    style={{ left, top, width: size, height: size, opacity }} aria-hidden="true">
    <ellipse cx="0" cy="0" rx=".35" ry=".085" fill={ink} opacity=".19" />
    <g fill={ink}>
      <ellipse cx="0" cy={-workerHead.y} rx={workerHead.rx} ry={workerHead.ry} />
      <polygon points={bodyPoints} />
      {[-workerLeg.x, workerLeg.x].map(x => <g key={x} transform={`translate(${x} 0)`}>
        <rect x={-workerLeg.width / 2} y={-workerLeg.top} width={workerLeg.width} height={workerLeg.length} />
        <rect x={workerFoot.offset - workerFoot.width / 2} y={-workerFoot.bottom - workerFoot.height}
          width={workerFoot.width} height={workerFoot.height} />
      </g>)}
      <rect x={-workerArm.x - workerArm.width / 2} y="-.01" width={workerArm.width} height={workerArm.length}
        transform={`translate(0 ${-workerArm.y})`} />
      <g transform={`translate(${workerArm.x} ${-workerArm.y}) rotate(${shoulder})`}
        fill="none" stroke={ink} strokeWidth={workerArm.width} strokeLinecap="round">
        <path d={`M0 0v${armSegment}`} />
        <path d={`M0 0v${armSegment}`} transform={`translate(0 ${armSegment}) rotate(${elbow})`} />
      </g>
    </g>
  </svg>
}
import { workerArm, workerBody, workerFoot, workerHead, workerInk, workerLeg } from './worker-silhouette'

