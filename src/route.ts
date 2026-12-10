import { demoRack, draftPoint } from './layout'

const east = Math.PI / 2
const north = Math.PI
const shelfX = demoRack.x
const shelfZ = demoRack.z
const alignedX = shelfX - 3.1
const [, pickupZ] = draftPoint(908, 480)
export const pickup = { x: alignedX, z: pickupZ }
const standbyZ = pickupZ + 4.8
export const shelfLoad = { x: shelfX, z: shelfZ, y: 2.04 }

export const route = [
  { t: 0, x: alignedX, z: standbyZ, a: north, lift: .22, phase: 'เข้าจุดรับสินค้าที่ Inbound' },
  { t: 1.6, x: alignedX, z: pickupZ + 3.1, a: north, lift: .22, phase: 'จัดแนวรถ' },
  { t: 3, x: alignedX, z: pickupZ + 3.1, a: north, lift: .10, phase: 'ลดงา' },
  { t: 4.5, x: alignedX, z: pickupZ + 1.25, a: north, lift: .10, phase: 'สอดงาใต้พาเลท' },
  { t: 5.7, x: alignedX, z: pickupZ + 1.25, a: north, lift: .48, phase: 'ยกพาเลท' },
  { t: 13, x: alignedX, z: shelfZ, a: north, lift: .48, phase: 'ขนสินค้าจาก Inbound ไปที่แร็ก' },
  { t: 14.5, x: alignedX, z: shelfZ, a: east, lift: .48, phase: 'ยกงาขึ้นระดับชั้น' },
  { t: 16.5, x: alignedX, z: shelfZ, a: east, lift: 2.12, phase: 'เข้าวางพาเลท' },
  { t: 18.5, x: shelfX - 1.55, z: shelfZ, a: east, reach: .30, lift: 2.12, phase: 'วางพาเลทบนชั้น' },
  { t: 19, x: shelfX - 1.55, z: shelfZ, a: east, reach: .30, lift: 2.04, phase: 'วางพาเลทบนชั้น' },
  { t: 19.7, x: shelfX - 1.55, z: shelfZ, a: east, reach: .30, lift: 1.82, phase: 'ถอนงา' },
  { t: 21.7, x: alignedX, z: shelfZ, a: east, lift: 1.82, phase: 'ลดงาและขับออก' },
  { t: 23.7, x: alignedX, z: shelfZ, a: north, lift: .22, phase: 'กลับไปที่ Inbound' },
  { t: 32, x: alignedX, z: standbyZ, a: north, lift: .22, phase: 'จัดแนวรอบถัดไป' },
  { t: 34, x: alignedX, z: standbyZ, a: north, lift: .22, phase: 'เข้าจุดรับสินค้าที่ Inbound' },
]
export const pickupAt = 4.5
export const dropAt = 19

export const coordinationPath = {
  start: draftPoint(396, 530),
  end: draftPoint(557, 530),
}
