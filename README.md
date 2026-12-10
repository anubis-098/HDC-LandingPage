# HDC Warehouse Portal

พอร์ทัลรวมระบบงานคลังสินค้า CJ Logistics ใช้ React, Vite, TypeScript, Three.js และ Sarabun

## รันเว็บ

ใช้ Node.js 20.19+ หรือ 22.12+ แล้วรันคำสั่งต่อไปนี้

```sh
npm ci
npm run dev
npm run build
npm run preview
```

- เปิด dev หรือ preview ที่ http://127.0.0.1:5178/ โดยรันทีละคำสั่ง
- นำโฟลเดอร์ `dist/` ไปใช้กับ static web server ได้หลัง build

## ตั้งค่าลิงก์

แก้ `src/zones.ts` โดยตั้ง `url` เป็น URL เต็มแบบ HTTP หรือ HTTPS และแก้ชื่อระบบที่ `destination` ตำแหน่งพื้นที่อยู่ใน `area` และตำแหน่งป้ายใช้ `marker` ในลำดับ X, Y, Z ลิงก์เปิดในแท็บใหม่ หาก URL ว่างหรือไม่ผ่านการตรวจ รูปและรายการจะแสดงว่ายังไม่มีลิงก์ ใช้ URL ใน `Ref/Project_Link.txt` ตามโซนที่กำหนด ป้าย Office 1 ใช้ URL ของ HDC Ticket

## ผังเต็มคลังจาก ver1

ฉากใช้ตำแหน่งและขอบเขตที่ดราฟไว้ใน `Ref/ver1.png` เทียบกับ `Ref/warehouse-full-template.png` ซึ่งถอดจาก DWG ฝั่งซ้ายและขวา จุดกำเนิดอยู่กลางกรอบอาคาร +X ไปขวา +Z ลง และ +Y สูงขึ้นจากพื้น ภาพและ DWG อยู่ใน `Ref/` นอกไฟล์ deploy ฉากขยายแกน Z จากสัดส่วนภาพ 28% เพื่อให้เห็นทางเดินและแถวจัดเก็บชัดขึ้น

- ปรับตำแหน่งพื้น ผนัง แร็ก กองบนพื้น ประตู ราวกันชน รวมถึงพิกัดพื้นที่จากภาพที่ `src/layout.ts`
- ปรับชื่อโซน ป้าย และ URL ที่ `src/zones.ts` โดย `floorLabel` ใช้แสดงชื่อบนพื้นแทนป้ายเลขในฉาก URL ของ Tote Tracker และ Container Loading อ้างอิง `Ref/Project_Link.txt`
- ปรับเส้นทางสาธิต จุดจอดสาธิตและตำแหน่งวางพาเลทที่ `src/route.ts` ความสูงและวัสดุโมเดลเป็นค่าประกอบฉาก
- ภาพดราฟเป็นภาพมุมบน จึงยังต้องตรวจยืนยันค่าความสูง ขนาดเฟอร์นิเจอร์ และระยะใช้งานจริงแยกจากเว็บ


## Ecosystem ในฉากและสไตล์ภาพ

ฉากใช้โทนห้องแล็บสะอาดตา คือผนังแผ่นสีขาวมีรอยต่อ พื้นกระเบื้องเทา และไฟสัญญาณสีฟ้าและสีส้ม แสงทั้งหมดเป็น additive quad แทนไฟจริงหรือ bloom pass เพื่อรักษา performance

- `src/flows.ts` กำหนดเส้นทางวนของ AGV, Drone และพนักงานเดินตรวจ แต่ละตัวมีรอบเวลาของตัวเอง
- `src/track.ts` แปลงจุดเส้นทางเป็นลูปที่มีการเคลื่อนที่ เลี้ยวในที่ และจุดหยุด (`wait` + `tag`)
- `src/ecosystem.ts` สร้างของประกอบฉากแบบนิ่ง (ผนังแผ่น ป้ายโซน ห้องควบคุม แสงจากประตู แท่นชาร์จ) และตัวละครที่เคลื่อนไหว
- `src/glow.ts` ใช้วาดไฟกระพริบ ไฟสถานะ และแสงบนพื้นแบบ instanced
- Three.js โหลดแยก chunk หลังหน้าเว็บแสดงผล รายการระบบจึงขึ้นก่อนฉาก 3 มิติ

หลังแก้เส้นทางใน `src/flows.ts` ให้ Bake พื้นใหม่ตามขั้นตอนด้านล่าง เพราะเส้นทาง AGV วาดลงบนพื้น

## รันด้วย Docker Compose

```sh
docker compose up --build -d --wait
docker compose ps
```

เปิด http://127.0.0.1:8088/ ตั้ง `WEB_PORT` และ `WEB_BIND_ADDRESS` ใน environment หรือไฟล์ `.env` ของ Compose เพื่อเปลี่ยนพอร์ตหรือที่อยู่ที่รับการเชื่อมต่อ หลังแก้ config ให้รันคำสั่ง `up --build` อีกครั้ง ใช้ `docker compose down` เมื่อต้องการหยุดเว็บ

## เทมเพลตสำหรับวาดผัง

เปิด `Ref/warehouse-plan-template.png` แล้ววาดผังจากมุมบน กริดในเทมเพลตเปล่ากว้าง 36 × 24 หน่วย จุดกำเนิดอยู่กลางผัง พิกัดใช้ลำดับ X, Y, Z โดย +X ไปขวา +Z ลงด้านล่าง และ +Y พุ่งขึ้นจากพื้นเข้าหาผู้ดู พื้นอยู่ที่ Y = 0 เขียนค่าความสูงกำกับผนัง เสา หรือแร็กได้ในภาพ

## แกน XYZ และกล้อง

ตั้ง `showDevAxes` ใน `src/dev-view.ts` เป็น `false` เพื่อซ่อนแกนและคำอธิบาย แล้ว build ใหม่ คลิกซ้ายลากบนฉากเพื่อเลื่อนกล้อง และใช้ล้อเมาส์เพื่อซูมในช่วง 75–265%

## เท็กซ์เจอร์ที่ Bake ไว้

`src/assets/warehouse-floor.webp` รวมพื้นคลัง ถนน ป้ายบนพื้น เส้น Walkway และเงาสัมผัสใต้โมเดลนิ่ง ส่วน `src/assets/carton-skin.webp` รวมรอยต่อ เทป และฉลากสำหรับกล่องบนพื้นและแร็ก ตัวเว็บโหลดภาพที่ Bake ไว้โดยตรง

หลังแก้พิกัดใน `src/layout.ts` หรือป้ายบนพื้นใน `src/zones.ts` ให้รัน Vite แล้วเรียกคำสั่งนี้ในคอนโซลของหน้าเว็บเพื่อดาวน์โหลดภาพที่อัปเดต จากนั้นนำไฟล์ที่ได้ไปไว้ใน `src/assets/` แล้ว build ใหม่

```js
const { bakeWarehouseFloor, bakeCartonSkin } = await import('/src/floor-bake.ts')
for (const [name, image] of [
  ['warehouse-floor.webp', bakeWarehouseFloor()],
  ['carton-skin.webp', bakeCartonSkin()],
]) {
  const download = document.createElement('a')
  download.href = image.toDataURL('image/webp', 0.91)
  download.download = name
  download.click()
}
```
