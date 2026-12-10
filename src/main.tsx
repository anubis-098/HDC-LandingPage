import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { PortalClock } from './portal-clock'
import { ArrowUpRight, Film, Pause, Play, SkipForward } from 'lucide-react'
import '@fontsource/sarabun/400.css'
import '@fontsource/sarabun/600.css'
import '@fontsource/sarabun/700.css'
import { destinationUrl, mapLinkGroups } from './zones'
import { InboundGreeter } from './inbound-greeter'
import './style.css'

const idleDelay = 10_000
const cardIdleDelay = 8_000
// Three.js and the scene load as a separate chunk so the directory paints first.
type Warehouse = ReturnType<typeof import('./warehouse')['createWarehouse']>
type Projection = ReturnType<Warehouse['resize']> & {
  greeter?: ReturnType<Warehouse['greetingFrame']>['greeter']
}

function App() {
  const viewport = useRef<HTMLDivElement>(null)
  const warehouse = useRef<Warehouse | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ id: number; x: number; y: number; dragging: boolean } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [{ axisLabels, mapLinks, greeter }, setProjection] = useState<Projection>({ axisLabels: [], mapLinks: [] })
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const greetingTime = useRef<number | null>(playing ? 0 : null)
  const [greeting, setGreeting] = useState(playing)
  const [error, setError] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const host = viewport.current!
    let cancelled = false
    let view: Warehouse | undefined
    let observer: ResizeObserver | undefined
    import('./warehouse').then(({ createWarehouse }) => {
      if (cancelled) return
      try {
        view = createWarehouse(host)
      } catch {
        setError(true)
        return
      }
      const scene = view
      warehouse.current = scene
      observer = new ResizeObserver(() => setProjection(scene.resize()))
      observer.observe(host)
      setReady(true)
    }, () => { if (!cancelled) setError(true) })
    return () => {
      cancelled = true
      observer?.disconnect()
      view?.dispose()
      warehouse.current = null
    }
  }, [])

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => setPlaying(!event.matches)
    preference.addEventListener('change', onChange)
    return () => preference.removeEventListener('change', onChange)
  }, [])

  const lastActivity = useRef(performance.now())
  const nextFollow = useRef(0)
  const previewingSystem = useRef(false)
  const [idleShot, setIdleShot] = useState<string | null>(null)

  function endGreeting(overview: boolean) {
    if (greetingTime.current === null) return
    greetingTime.current = null
    setGreeting(false)
    warehouse.current?.endGreeting(overview)
    lastActivity.current = performance.now()
  }

  function toggleGreeting() {
    if (greetingTime.current !== null) {
      endGreeting(true)
      return
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    lastActivity.current = performance.now()
    nextFollow.current = 0
    previewingSystem.current = false
    setIdleShot(null)
    setPlaying(true)
    greetingTime.current = 0
    setGreeting(true)
  }

  useEffect(() => {
    const surface = stage.current!
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let last = 0
    let simulationElapsed = 0
    let onScreen = true
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      simulationElapsed = 0
    })
    visibility.observe(surface)

    function noteActivity(event: Event) {
      lastActivity.current = performance.now()
      if (nextFollow.current) {
        warehouse.current?.stopCamera()
        setIdleShot(null)
      }
      nextFollow.current = 0
      if (event.type !== 'pointermove') previewingSystem.current = false
    }

    function animate(now: number) {
      const view = warehouse.current
      if ((!playing || preference.matches) && greetingTime.current !== null) endGreeting(true)
      if (view && onScreen && !document.hidden) {
        const elapsed = last ? Math.min((now - last) / 1000, .08) : 1 / 60
        simulationElapsed += elapsed
        const tickActors = playing && simulationElapsed >= 1 / 30 - .001
        const delay = previewingSystem.current ? cardIdleDelay : idleDelay
        const followDue = nextFollow.current ? now >= nextFollow.current : now - lastActivity.current >= delay
        if (tickActors) view.advance(simulationElapsed)
        if (greetingTime.current !== null) {
          greetingTime.current = Math.min(greetingTime.current + elapsed, 5.6)
          setProjection(view.greetingFrame(greetingTime.current))
          if (greetingTime.current >= 5.6) endGreeting(true)
        } else if (playing && !preference.matches && followDue) {
          setIdleShot(view.followNext())
          previewingSystem.current = false
          nextFollow.current = now + 14_000
        }
        // Manual camera motion stays on the display refresh rate.
        if (greetingTime.current === null && (!nextFollow.current || tickActors)) {
          const projection = view.cameraStep(nextFollow.current ? simulationElapsed : elapsed, preference.matches)
          if (projection) setProjection(projection)
        }
        if (tickActors || !playing) simulationElapsed = 0
      }
      last = now
      frame = requestAnimationFrame(animate)
    }

    function onWheel(event: WheelEvent) {
      if (!warehouse.current || event.ctrlKey) return
      event.preventDefault()
      endGreeting(false)
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? surface.clientHeight : 1
      const bounds = surface.getBoundingClientRect()
      const pointerX = 2 * (event.clientX - bounds.left) / bounds.width - 1
      const pointerY = 1 - 2 * (event.clientY - bounds.top) / bounds.height
      warehouse.current.queueZoom(event.deltaY * unit, pointerX, pointerY)
    }

    const activityEvents = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'scroll'] as const
    for (const event of activityEvents) window.addEventListener(event, noteActivity, { capture: true, passive: true })
    document.addEventListener('visibilitychange', noteActivity)
    surface.addEventListener('wheel', onWheel, { passive: false })
    frame = requestAnimationFrame(animate)
    return () => {
      for (const event of activityEvents) window.removeEventListener(event, noteActivity, true)
      document.removeEventListener('visibilitychange', noteActivity)
      visibility.disconnect()
      surface.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(frame)
    }
  }, [playing])

  function focusSystem(marker: readonly [number, number, number]) {
    endGreeting(false)
    lastActivity.current = performance.now()
    nextFollow.current = 0
    setIdleShot(null)
    previewingSystem.current = true
    warehouse.current?.focusMarker(marker)
  }

  function startPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !warehouse.current) return
    if (event.target instanceof Element && event.target.closest("[data-map-pin]")) return
    endGreeting(false)
    event.preventDefault()
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false }
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const pointer = gesture.current
    if (!pointer || event.pointerId !== pointer.id) return
    if (!(event.buttons & 1)) {
      finishPan(event)
      return
    }
    const dx = event.clientX - pointer.x
    const dy = event.clientY - pointer.y
    if (!pointer.dragging) {
      if (Math.hypot(dx, dy) < 5) return
      pointer.dragging = true
      event.currentTarget.setPointerCapture(event.pointerId)
      setDragging(true)
    }
    pointer.x = event.clientX
    pointer.y = event.clientY
    if (warehouse.current) setProjection(warehouse.current.pan(dx, dy))
  }

  function finishPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== event.pointerId) return
    gesture.current = null
    setDragging(false)
  }

  return <>
    <header className="topbar">
      <div className="top-inner">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'brand/cj-logistics.svg'} alt="CJ Logistics" />
          <span>Warehouse Portal</span>
        </div>
        <PortalClock />
      </div>
    </header>
    <main className="workspace">
      <div className="portal-directory">
        <div className="portal-heading">
          <p className="portal-site">HDC Wangnoi</p>
          <h1>HDC <span>Portal</span></h1>
          <p className="portal-description">ศูนย์รวมระบบงานคลังสินค้าและบริการภายใน</p>
        </div>
        <section className="service-directory" aria-labelledby="service-directory-title">
          <h2 id="service-directory-title">ระบบงาน</h2>
          <ul className="service-grid">
            {mapLinkGroups.flatMap(group => group.links).map(({ name, destination, url, image, description, marker }, index) => {
              const href = destinationUrl(url)
              return <li className="service-card" key={destination} style={{ animationDelay: `${300 + index * 110}ms` }}
                onPointerEnter={event => { if (event.pointerType === 'mouse' || event.pointerType === 'pen') focusSystem(marker) }}
                onFocus={() => focusSystem(marker)}>
                <div className="service-card-heading">
                  <span className="service-art"><img src={image} alt="" /></span>
                  <h3>{name}</h3>
                </div>
                <p>{description}</p>
                {href
                  ? <a className="service-button" href={href} target="_blank" rel="noopener noreferrer"
                      aria-label={`เปิดระบบ ${destination} (เปิดในแท็บใหม่)`}>เปิดระบบ <ArrowUpRight size={15} aria-hidden="true" /></a>
                  : <span className="service-pending">ยังไม่มีลิงก์</span>}
              </li>
            })}
          </ul>
        </section>
      </div>
      <section className={`map-view ${greeting && !error ? 'map-greeting' : ''}`} aria-label="แผนผังคลังสินค้า">
          <div
            ref={stage}
            className={`stage ${error ? '' : 'navigable'} ${dragging ? 'dragging' : ''}`}
            onPointerDown={startPan}
            onPointerMove={movePan}
            onPointerUp={finishPan}
            onPointerCancel={finishPan}
            onPointerLeave={event => { if (!gesture.current?.dragging) finishPan(event) }}
            onLostPointerCapture={finishPan}
            onDragStart={event => event.preventDefault()}
          >
            <div ref={viewport} className={`canvas ${ready ? 'canvas-ready' : ''}`} aria-hidden="true" />
            {error && <div className="canvas-message">อุปกรณ์นี้เปิดฉาก 3 มิติไม่ได้</div>}
            {!error && !ready && <div className="canvas-message canvas-loading" role="status">กำลังโหลดผังคลังสินค้า…</div>}
            {!error && <>
              {axisLabels.map(({ name, color, left, top }) => <span className="axis-label" key={name} aria-hidden="true" style={{ color, left, top }}>{name}</span>)}
              {mapLinks.map(group => <div role="group" aria-label={`ลิงก์ระบบ ${group.name}`} key={group.name}>
                {group.links.map(({ name, destination, url, image, left, top, shiftX, shiftY, stemLength, stemAngle, inView }) => {
                  const href = destinationUrl(url)
                  const props = { className: `map-link-action ${href ? '' : 'pending'}`, style: { left: shiftX, bottom: -shiftY }, tabIndex: inView ? 0 : -1 }
                  const content = <>
                    <span className="map-link-float">
                      <span className="map-link-art"><img src={image} alt="" draggable={false} /></span>
                      <span className="map-link-label">{name}</span>
                    </span>
                    <span className="map-link-tooltip" aria-hidden="true">
                      <strong>{destination}</strong>
                      <small>{href ? <>เปิดในแท็บใหม่ <ArrowUpRight size={13} /></> : 'ยังไม่มีลิงก์'}</small>
                    </span>
                  </>
                  return <div className="map-link-pin" data-map-pin key={destination} style={{ left, top }}>
                    <span className="map-link-stem" aria-hidden="true" style={{ width: stemLength, transform: `rotate(${stemAngle}rad)` }} />
                    <span className="map-link-dot" aria-hidden="true" />
                    {href
                      ? <a {...props} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${destination} (เปิดในแท็บใหม่)`}>{content}</a>
                      : <div {...props} role="img" aria-label={`${destination} (ยังไม่มีลิงก์)`}>{content}</div>}
                  </div>
                })}
              </div>)}
            </>}
          </div>
          {greeting && !error && <>
            <div className="greeting-overlay" aria-hidden="true">
              <div className="greeting-caption">
                <span>INBOUND OPS</span>
                <strong>ยินดีต้อนรับสู่คลังสินค้า</strong>
              </div>
            </div>
            {greeter && <InboundGreeter {...greeter} />}
          </>}
          {!error && <ul className="map-legend" aria-label="สัญลักษณ์ไฟในฉาก">
            <li><span className="legend-dot blue" />หุ่นยนต์ AGV · Drone</li>
            <li><span className="legend-dot orange" />รถยก · กำลังทำงาน</li>
            <li><span className="legend-dot green" />ชาร์จ · ประตูเปิด</li>
          </ul>}
          {idleShot && playing && <div className="warehouse-tour" aria-hidden="true">
            <div className="warehouse-tour-caption" key={idleShot}>
              <small><span /> ชมการทำงานในคลัง</small>
              <strong>{idleShot}</strong>
            </div>
          </div>}
          <div className="map-toolbar">
            {!error && <button type="button" className="motion greeting-control" onClick={toggleGreeting}>
              {greeting ? <SkipForward size={16} /> : <Film size={16} />}{greeting ? 'ข้ามฉากเปิด' : 'เล่นฉากเปิด'}
            </button>}
            <button type="button" className="motion" onClick={() => setPlaying(value => !value)} disabled={error}>
              {playing ? <Pause size={16} /> : <Play size={16} />}{playing ? 'หยุดแอนิเมชัน' : 'เล่นแอนิเมชัน'}
            </button>
          </div>
        </section>
      <footer className="production-credit">
        <span>CJ Logistics Co., Ltd. · Thailand</span>
        <span>Made by CJ HDC IT · Autthavut</span>
      </footer>
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
