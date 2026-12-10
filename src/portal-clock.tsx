import { useEffect, useState } from 'react'

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

const dateFormat = new Intl.DateTimeFormat('th-TH-u-ca-buddhist-nu-latn', {
  timeZone: 'Asia/Bangkok',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function PortalClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timer: number
    function tick() {
      const instant = new Date()
      setNow(instant)
      timer = window.setTimeout(tick, 1000 - instant.getMilliseconds())
    }
    tick()
    return () => window.clearTimeout(timer)
  }, [])

  const [hours, minutes] = timeFormat.format(now).split(':')
  const date = dateFormat.format(now)

  return <time className="portal-clock" dateTime={now.toISOString()} aria-label={`${hours}:${minutes} น. วันที่ ${date} เวลาไทย`}>
    <span className="clock-digits" aria-hidden="true">{hours}<span className={now.getSeconds() % 2 ? "clock-separator clock-separator-dim" : "clock-separator"}>:</span>{minutes}</span>
    <span className="clock-date" aria-hidden="true">{date}</span>
  </time>
}
