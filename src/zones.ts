import { draftAreas, draftPoint, draftRect, type Rect } from './layout'
import workspacePin from './assets/workspace.png'
import dataCenterPin from './assets/computer.png'
import attendancePin from './assets/people.png'
import dashboardPin from './assets/board.png'
import pdaCameraPin from './assets/pda_camera_logo.png'
import toteTrackerPin from './assets/tote_tracker_logo.png'
import containerLoadingPin from './assets/contianer_loading_logo.png'

const toteTrackerUrl = 'https://10.84.185.1:8081/'
const containerLoadingUrl = 'https://10.84.185.1:8080/'
const ticketUrl = 'https://10.84.185.1:8084/'

export type Zone = {
  id: string
  name: string
  description: string
  destination?: string
  url: string
  area: Rect
  marker: [number, number, number]
  floorLabel?: [number, number]

  color: 'blue' | 'orange' | 'teal' | 'purple' | 'red' | 'green' | 'indigo' | 'amber'
}

function marker(x: number, y: number, height = .2): [number, number, number] {
  const [sceneX, sceneZ] = draftPoint(x, y)
  return [sceneX, height, sceneZ]
}

export const zones: Zone[] = [
  { id: '01', name: 'Inbound', description: 'พื้นที่รับสินค้าเข้าคลัง', destination: 'HDC Tote Tracker', url: toteTrackerUrl, area: draftAreas.inbound, marker: marker(874, 456), color: 'blue' },
  { id: '02', name: 'Rack Storage', description: 'พื้นที่จัดเก็บสินค้าบนแร็ก', url: '', area: draftRect(167, 600, 551, 1016), marker: marker(420, 708, 3.65), floorLabel: draftPoint(360, 527), color: 'green' },
  { id: '03', name: 'Outbound', description: 'พื้นที่เตรียมและส่งสินค้าออก', destination: 'HDC Container Loading', url: containerLoadingUrl, area: draftAreas.outbound, marker: marker(1998, 395), color: 'orange' },
  { id: '04', name: 'HDC Ticket', description: 'แจ้งปัญหาและติดตามงาน IT · Office 1', url: ticketUrl, area: draftAreas.office, marker: marker(246, 365), color: 'red' },
  { id: '05', name: 'Inbound OPS', description: 'จุดปฏิบัติการ Inbound', destination: 'HDC Dashboard', url: '', area: draftAreas.inboundOps, marker: marker(698, 594), color: 'teal' },
  { id: '06', name: 'Outbound OPS', description: 'จุดปฏิบัติการ Outbound', url: '', area: draftAreas.outboundOps, marker: marker(1399, 441), color: 'indigo' },
  { id: '07', name: 'Damage Goods', description: 'พื้นที่สินค้าชำรุด', url: '', area: draftAreas.damage, marker: marker(819, 663), color: 'amber' },
  { id: '08', name: 'On Floor', description: 'พื้นที่จัดเก็บสินค้าบนพื้น', url: '', area: draftRect(1172, 2390, 563, 880), marker: marker(1715, 646, 1), floorLabel: draftPoint(1740, 521), color: 'green' },
  { id: '09', name: 'High Values', description: 'พื้นที่สินค้ามูลค่าสูง', url: '', area: draftAreas.highValues, marker: marker(2434, 253), floorLabel: draftPoint(2434, 234), color: 'purple' },
  { id: '10', name: 'Dangerous Goods', description: 'พื้นที่จัดเก็บสินค้าอันตราย', url: '', area: draftAreas.dangerous, marker: marker(2482, 1017, .20), color: 'red' },
  { id: '11', name: 'RT 1', description: 'จุดจอดและชาร์จ Reach Truck ฝั่ง Inbound', url: '', area: draftAreas.rt1, marker: marker(177, 482), floorLabel: draftPoint(223, 510), color: 'teal' },
  { id: '12', name: 'RT 2', description: 'จุดจอดและชาร์จ Reach Truck ฝั่ง Outbound', url: '', area: draftAreas.rt2, marker: marker(2480, 426), floorLabel: draftPoint(2424, 459), color: 'teal' },
]

export const mapLinkGroups = [
  {
    name: 'Outbound',
    links: [
      { name: 'PDA Camera', destination: 'HDC-PDA-Camera', url: 'https://10.84.185.1:8083/', image: pdaCameraPin, description: 'บันทึกภาพหน้างานด้วยอุปกรณ์ PDA', marker: marker(2234, 389, .05) },
      { name: 'Tote Tracker', destination: 'HDC-Tote-tracker', url: toteTrackerUrl, image: toteTrackerPin, description: 'ติดตามตะกร้าและการเคลื่อนย้ายระหว่างจุดงาน', marker: marker(2000, 389, .05) },
      { name: 'Container Loading', destination: 'HDC-Container-loading', url: containerLoadingUrl, image: containerLoadingPin, description: 'จัดการและติดตามงานโหลดสินค้าเข้าตู้', marker: marker(1766, 389, .05) },
    ],
  },
  {
    name: 'Office',
    links: [
      { name: 'HDC Ticket', destination: 'HDC Ticket', url: ticketUrl, image: workspacePin, description: 'แจ้งปัญหาและติดตามงานบริการ IT', marker: marker(268, 350, .05) },
      { name: 'HDC Data Center', destination: 'HDC Data Center', url: 'https://10.84.185.1:8082/', image: dataCenterPin, description: 'เข้าถึงข้อมูลและเครื่องมือส่วนกลางของ HDC', marker: marker(195, 375, .05) },
      { name: 'Time Attendance', destination: 'Time Attendance', url: '', image: attendancePin, description: 'ลงเวลาและดูข้อมูลการเข้างาน', marker: marker(154, 392, .05) },
    ],
  },
  {
    name: 'Inbound OPS',
    links: [
      { name: 'HDC Dashboard', destination: 'HDC Dashboard', url: '', image: dashboardPin, description: 'ดูภาพรวมการปฏิบัติงานในคลังสินค้า', marker: marker(698, 594, .05) },
    ],
  },
]

export function destinationUrl(value: string) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}
