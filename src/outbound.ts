import * as T from 'three'
import { dockRoadY, inboundDock, outboundDock, parkedDock, pickupDock, lightTruckDock } from './layout'
import { pickup } from './route'

type Box = (
  parent: T.Object3D, color: number, x: number, y: number, z: number,
  width: number, height: number, depth: number,
) => T.Mesh

export const dockCycle = 34
export const inboundHandoff = 16
const loadDeck = -dockRoadY
const rear = 3.12
const threshold = -.77
const parkedOffset = threshold - rear
const blue = 0x0867b5
const arrivalEnd = 5.3
const departureEnd = 33.5

type Worker = { person: T.Group; legs: T.Group[]; shade: T.Mesh }

export function createOutbound(
  scene: T.Scene, box: Box, loader: Worker, inboundLoader: Worker,
  makeShadow: (x: number, z: number, width: number, depth: number) => T.Mesh,
) {
  const [dockX, dockZ] = outboundDock
  const [parkedX, parkedZ] = parkedDock
  const [inboundX, inboundZ] = inboundDock
  const badgeCanvas = document.createElement('canvas')
  badgeCanvas.width = 512
  badgeCanvas.height = 128
  const context = badgeCanvas.getContext('2d')!
  context.fillStyle = '#ffffff'
  context.font = 'bold 70px Arial'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText('CJ LOGISTICS', 256, 64, 490)
  const badgeTexture = new T.CanvasTexture(badgeCanvas)
  badgeTexture.colorSpace = T.SRGBColorSpace
  const badgeMaterial = new T.MeshBasicMaterial({ map: badgeTexture, transparent: true, depthWrite: false })
  const badgeGeometry = new T.PlaneGeometry(3.65, .78)
  const tireGeometry = new T.CylinderGeometry(.42, .42, .40, 14).rotateZ(Math.PI / 2)
  const tireMaterial = new T.MeshStandardMaterial({ color: 0x192631 })
  const hubGeometry = new T.CylinderGeometry(.20, .20, .03, 12).rotateZ(Math.PI / 2)
  const hubMaterial = new T.MeshStandardMaterial({ color: 0x556978, metalness: .3 })

  function truck(x: number, z: number, light: boolean, variant: 'rigid' | 'pickup' | 'light' = 'rigid') {
    const rig = new T.Group()
    rig.name = variant + " dock vehicle"
    rig.position.set(x, dockRoadY, z + parkedOffset)
    scene.add(rig)
    const compact = variant !== 'rigid'
    rig.scale.set(variant === 'pickup' ? .71 : compact ? .84 : 1, 1, variant === 'pickup' ? .61 : compact ? .76 : 1)
    const shadow = makeShadow(x + .36, z + parkedOffset, 1.75, 4.4)
    shadow.position.y = dockRoadY + .021
    box(rig, 0x283a4c, 0, .59, -.19, 2.44, .31, 7.15)
    box(rig, blue, 0, 1.47, -3.42, 2.31, 1.88, 1.94)
    if (variant === 'pickup') {
      box(rig, 0x197ac0, 0, 1.15, -4.75, 2.28, .57, .79)
      box(rig, 0x273e50, 0, .95, -5.15, 1.52, .27, .09)
      box(rig, 0xd7edf1, -.81, 1.10, -5.205, .37, .21, .035)
      box(rig, 0xd7edf1, .81, 1.10, -5.205, .37, .21, .035)
    }
    box(rig, 0x54788d, 0, 2.06, -4.403, 1.88, .65, .035)
    box(rig, 0x1d3144, 0, 1.07, -4.415, 1.38, .29, .032)
    box(rig, 0xc6d6db, 0, .65, -4.42, 2.21, .15, .12)
    const wheels: T.Group[] = []
    const reverseLights = new T.Group()
    const brakeLights = new T.Group()
    rig.add(reverseLights, brakeLights)
    for (const side of [-1, 1]) {
      box(rig, 0xd7edf1, side * .8, 1.03, -4.428, .34, .23, .042)
      box(rig, 0x4c6c84, side * 1.162, 2.03, -3.55, .035, .59, .86)
      box(rig, blue, side * 1.217, 2.25, .42, .10, 2.83, 5.39)
      box(rig, 0x78b8de, side * 1.274, 1.32, .42, .025, .15, 5.35)
      const badge = new T.Mesh(badgeGeometry, badgeMaterial)
      badge.position.set(side * 1.276, 2.54, .45)
      badge.rotation.y = side * Math.PI / 2
      rig.add(badge)
      for (const axle of compact ? [-3.26, 2.02] : [-3.26, 1.68, 2.53]) {
        const wheel = new T.Group()
        wheel.position.set(side * 1.1, .43, axle)
        wheel.add(new T.Mesh(tireGeometry, tireMaterial))
        const hub = new T.Mesh(hubGeometry, hubMaterial)
        hub.position.x = side * .212
        wheel.add(hub)
        for (const bolt of [-1, 1]) {
          box(wheel, 0xa0b5c0, side * .236, bolt * .105, 0, .018, .04, .045)
        }
        rig.add(wheel)
        wheels.push(wheel)
      }
      box(rig, 0x9a2831, side * .91, .69, rear + .055, .26, .17, .09)
      box(brakeLights, 0xff474d, side * .93, .70, rear + .106, .16, .089, .018)
      box(reverseLights, 0xf2faff, side * .75, .69, rear + .106, .11, .087, .018)
    }
    brakeLights.visible = false
    reverseLights.visible = false
    box(rig, 0x4389c2, 0, 3.68, .42, 2.48, .12, 5.45)
    const roofBadge = new T.Mesh(badgeGeometry, badgeMaterial)
    roofBadge.rotation.order = 'YXZ'
    roofBadge.rotation.set(-Math.PI / 2, Math.PI / 2, 0)
    roofBadge.position.set(0, 3.752, .45)
    rig.add(roofBadge)
    box(rig, 0x6b7c87, 0, loadDeck - .055, .45, 2.38, .11, 5.35)
    box(rig, 0x28485d, 0, 2.21, -2.24, 2.39, 2.77, .09)
    if (light) box(rig, 0xe5e4c9, 0, 3.54, rear - .12, .88, .05, .12)
    const doors = [-1, 1].map(side => {
      const hinge = new T.Group()
      hinge.position.set(side * 1.18, 0, rear)
      rig.add(hinge)
      box(hinge, blue, -side * .583, 2.24, 0, 1.16, 2.79, .09)
      box(hinge, 0x94b6ca, -side * .83, 2.19, .05, .055, 2.40, .038)
      box(hinge, 0xd0d7d7, -side * .83, 1.87, .076, .22, .065, .025)
      return { hinge, side }
    })
    return { rig, doors, shadow, wheels, brakeLights, reverseLights }
  }

  const active = truck(dockX, dockZ, true)
  const parked = truck(parkedX, parkedZ, false)
  const arriving = truck(inboundX, inboundZ, true)
  parked.doors.forEach(({ hinge, side }) => { hinge.rotation.y = side * 2.78 })
  box(parked.rig, 0xbb8c5e, -.54, loadDeck + .51, 2.08, .89, 1.02, .83)
  box(parked.rig, 0xc7a174, .43, loadDeck + .45, 1.72, .89, .9, .83)

  function dockPlate(x: number, z: number) {
    box(scene, 0x536673, x, -.031, z - .20, 2.24, .061, 1.20)
    for (const side of [-1, 1]) {
      box(scene, 0xd8a447, x + side * 1.07, .009, z - .20, .065, .02, 1.20)
      box(scene, 0x263845, x + side * 1.15, -.35, z - .52, .20, .36, .17)
    }
  }
  dockPlate(dockX, dockZ)
  dockPlate(parkedX, parkedZ)
  dockPlate(inboundX, inboundZ)
  const auxiliaryTrucks = [
    { dock: pickupDock, model: truck(...pickupDock, false, 'pickup'), delay: 3, cycle: 31 },
    { dock: lightTruckDock, model: truck(...lightTruckDock, false, 'light'), delay: 15, cycle: 39 },
  ]
  for (const { dock } of auxiliaryTrucks) dockPlate(...dock)
  for (const x of [dockX, parkedX]) {
    for (const side of [-1, 1]) {
      box(scene, 0xdce4e7, x + side * 1.72, dockRoadY + .011, dockZ - 4.65, .063, .012, 8)
    }
  }
  for (let segment = 0; segment < 13; segment++) {
    box(scene, 0xd0dde2, parkedX + segment * 2.65, dockRoadY + .011, dockZ - 15.5, 1.55, .012, .068)
  }

  function handjack() {
    const jack = new T.Group()
    scene.add(jack)
    for (const side of [-1, 1]) box(jack, 0xe8a227, side * .26, .095, -.41, .12, .085, 1.45)
    box(jack, 0xd5871c, 0, .15, .22, .77, .22, .25)
    box(jack, 0x344555, 0, .11, .35, .80, .20, .16)
    const tiller = box(jack, 0x364857, 0, .58, .53, .075, .88, .075)
    tiller.rotation.x = .37
    box(jack, 0x263646, 0, 1.01, .69, .44, .075, .10)
    return jack
  }

  function pallet(width: number, depth: number) {
    const pallet = new T.Group()
    scene.add(pallet)
    box(pallet, 0x7d2931, 0, .079, 0, width, .15, depth)
    box(pallet, 0xc28c59, 0, .71, 0, width - .03, 1.11, depth - .03)
    box(pallet, 0xf1d2a6, 0, 1.271, 0, .13, .02, depth - .03)
    box(pallet, 0xf2e8d8, .24, .83, depth / 2, .24, .17, .02)
    return pallet
  }

  const jack = handjack()
  const inboundJack = handjack()
  const payload = pallet(1.03, 1.01)
  const inboundPayload = pallet(1.30, 1.39)
  const fadeSets: ReturnType<typeof fadeMeshes>[] = []
  function fadeMeshes(group: T.Group) {
    const entries = new Map<T.Material, { material: T.Material; transparent: boolean; depthWrite: boolean }>()
    group.traverse(object => {
      if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return
      const original = object.material
      let entry = entries.get(original)
      if (!entry) {
        entry = { material: original.clone(), transparent: original.transparent, depthWrite: original.depthWrite }
        entries.set(original, entry)
      }
      object.material = entry.material
    })
    const materials = [...entries.values()]
    return {
      apply(opacity: number) {
        group.visible = opacity > .001
        for (const { material, transparent, depthWrite } of materials) {
          material.opacity = opacity
          material.transparent = transparent || opacity < 1
          material.depthWrite = depthWrite && opacity === 1
        }
      },
      dispose() { materials.forEach(({ material }) => material.dispose()) },
    }
  }

  const outboundCargoFade = fadeMeshes(payload)
  const inboundCargoFade = fadeMeshes(inboundPayload)
  const inboundVehicleFade = fadeMeshes(arriving.rig)
  const outboundVehicleFade = fadeMeshes(active.rig)
  const auxiliaryFades = auxiliaryTrucks.map(({ model }) => fadeMeshes(model.rig))
  fadeSets.push(outboundCargoFade, inboundCargoFade, inboundVehicleFade, outboundVehicleFade, ...auxiliaryFades)
  const inboundBed = new T.Vector3(0, loadDeck, -2 - parkedOffset)
  const outboundBed = new T.Vector3(0, loadDeck, -2.45 - parkedOffset)

  const interpolate = T.MathUtils.lerp
  const portion = (time: number, start: number, end: number) => T.MathUtils.smoothstep(time, start, end)

  function moveVehicle(
    model: ReturnType<typeof truck>, x: number, dockZ: number, travel: number,
    opacity: number, reversing: boolean, braking: boolean,
  ) {
    const { rig, shadow, wheels, reverseLights, brakeLights } = model
    const atDock = threshold - rear * rig.scale.z
    rig.position.set(x, dockRoadY, dockZ + atDock + travel)
    reverseLights.visible = reversing
    brakeLights.visible = braking
    for (const wheel of wheels) wheel.rotation.x = travel / (.42 * rig.scale.z)
    shadow.position.z = rig.position.z
    shadow.scale.set(1.75 * rig.scale.x * opacity, 4.4 * rig.scale.z * opacity, 1)
  }

  function updateAuxiliary(elapsed: number) {
    auxiliaryTrucks.forEach(({ dock: [x, z], model, delay, cycle }, index) => {
      const t = (elapsed + delay) % cycle
      const departAt = cycle - 12
      const reverse = portion(t, 1, 8)
      const depart = portion(t, departAt, cycle - 1)
      const open = portion(t, 8.4, 10) * (1 - portion(t, departAt - 3, departAt - .9))
      const opacity = portion(t, 1, 3.5) * (1 - portion(t, cycle - 4, cycle - 1))
      moveVehicle(model, x, z, -19 * (1 - reverse + depart), opacity, t > 1 && t < 8, t >= 6.5 && t < departAt)
      auxiliaryFades[index].apply(opacity)
      model.doors.forEach(({ hinge, side }) => { hinge.rotation.y = side * 2.65 * open })
    })
  }

  function updateInbound(time: number) {
    const reverse = portion(time, .25, arrivalEnd)
    const open = portion(time, 5.55, 6.95)
    const enter = portion(time, 6.2, 7.6)
    const unload = portion(time, 7.6, 12)
    const clear = portion(time, 12.1, 15.5)
    const close = portion(time, 19, 21)
    const depart = portion(time, 23, departureEnd)
    const opacity = portion(time, .25, 2.2) * (1 - portion(time, 29, departureEnd))
    moveVehicle(arriving, inboundX, inboundZ, -17 * (1 - reverse + depart), opacity, time < arrivalEnd, time >= 4.4 && time < 23)
    inboundVehicleFade.apply(opacity)
    arriving.doors.forEach(({ hinge, side }) => { hinge.rotation.y = side * 2.78 * open * (1 - close) })

    const deliveryZ = pickup.z - inboundZ
    const loadZ = interpolate(-2.0, deliveryZ, unload)
    const retreatZ = portion(time, 24, 29)
    const retreatX = portion(time, 29, 32)
    const jackZ = interpolate(interpolate(2.7, -1.46, enter) + (deliveryZ + 2) * unload + 1.3 * clear, 2.7, retreatZ)
    const jackX = inboundX - 2.5 * clear * (1 - retreatX)
    inboundJack.position.set(jackX, 0, inboundZ + jackZ)
    if (time < 7.6) {
      inboundPayload.position.copy(arriving.rig.localToWorld(inboundBed.clone()))
    } else {
      inboundPayload.position.set(inboundX, 0, inboundZ + loadZ)
    }
    inboundCargoFade.apply(time < 7.6 ? opacity : time < inboundHandoff ? 1 : 0)
    inboundLoader.person.position.set(jackX - .08, 0, inboundZ + jackZ + 1.06)
    inboundLoader.person.rotation.y = Math.PI
    const walking = (time > 6.2 && time < 15.5) || (time > 24 && time < 32)
    inboundLoader.legs.forEach((leg, index) => {
      leg.rotation.z = walking ? Math.sin(time * 8 + index * Math.PI) * .24 : 0
    })
    inboundLoader.shade.position.copy(inboundLoader.person.position)
    inboundLoader.shade.position.y += .028

  }

  return {
    update(elapsed: number) {
      const time = elapsed % dockCycle
      const departAt = 23
      const reverse = portion(time, .25, arrivalEnd)
      const open = portion(time, 5.55, 7.05)
      const load = portion(time, 7.1, 12.5)
      const withdraw = portion(time, 12.5, 16.7)
      const close = portion(time, 18.4, 21)
      const straight = portion(time, departAt, departureEnd)
      const opacity = portion(time, .25, 2.2) * (1 - portion(time, 29, departureEnd))
      moveVehicle(active, dockX, dockZ, -19 * (1 - reverse + straight), opacity, time < arrivalEnd, time >= 4.4 && time < departAt)
      outboundVehicleFade.apply(opacity)
      active.doors.forEach(({ hinge, side }) => { hinge.rotation.y = side * 2.78 * open * (1 - close) })

      const resetJack = portion(time, 24, 28)
      const jackZ = interpolate(4.60, -1.91, load) + 5.78 * withdraw + .73 * resetJack
      jack.position.set(dockX, 0, dockZ + jackZ)
      const payloadZ = interpolate(4.06, -2.45, load)
      if (time < 12.5) {
        payload.position.set(dockX, 0, dockZ + payloadZ)
        payload.rotation.y = 0
      } else {
        payload.position.copy(active.rig.localToWorld(outboundBed.clone()))
        payload.rotation.y = active.rig.rotation.y
      }
      outboundCargoFade.apply(time < 12.5 ? portion(time, .3, 1.6) : opacity)
      const stepAroundJack = portion(time, 16.55, 17.15)
      const walkToDoor = portion(time, 17.15, 18.4)
      const stepAway = portion(time, 21, 22.7)
      const returnToJack = portion(time, 26, 30)
      const behindHandle = jackZ + 1.06
      const doorSideZ = interpolate(behindHandle, -.25, walkToDoor)
      const loaderZ = interpolate(doorSideZ, behindHandle, stepAway)
      loader.person.position.set(dockX + 1.24 * stepAroundJack * (1 - returnToJack), 0, dockZ + loaderZ)
      loader.person.rotation.y = Math.PI + .42 * walkToDoor * (1 - stepAway)
      const walking = (time > 7.1 && time < 18.4) || (time > 21 && time < 22.7) || (time > 26 && time < 30)
      loader.legs.forEach((leg, index) => {
        leg.rotation.z = walking ? Math.sin(time * 9 + index * Math.PI) * .27 : 0
      })
      loader.shade.position.set(loader.person.position.x, loader.person.position.y + .03, loader.person.position.z)

      updateAuxiliary(elapsed)
      updateInbound(time)
      return {
        reachingDoor: time >= 18.4 && time < 21,
        holdingJack: time < 16.55 || time >= 30,
      }
    },
    dispose() {
      fadeSets.forEach(fade => fade.dispose())
      badgeTexture.dispose()
      badgeMaterial.dispose()
      badgeGeometry.dispose()
      tireGeometry.dispose()
      tireMaterial.dispose()
      hubGeometry.dispose()
      hubMaterial.dispose()
    },
  }
}
