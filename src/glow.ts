import * as T from 'three'

// Cheap light effects: additive quads instead of real lights or a bloom pass.
let sharedTexture: T.CanvasTexture | null = null
let textureUsers = 0

function glowTexture() {
  if (!sharedTexture) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const paint = canvas.getContext('2d')!
    const falloff = paint.createRadialGradient(32, 32, 0, 32, 32, 32)
    falloff.addColorStop(0, '#ffffff')
    falloff.addColorStop(.18, '#ffffffc8')
    falloff.addColorStop(.45, '#ffffff40')
    falloff.addColorStop(1, '#ffffff00')
    paint.fillStyle = falloff
    paint.fillRect(0, 0, 64, 64)
    sharedTexture = new T.CanvasTexture(canvas)
    sharedTexture.colorSpace = T.SRGBColorSpace
  }
  textureUsers++
  return sharedTexture
}

function releaseTexture() {
  if (--textureUsers === 0) {
    sharedTexture?.dispose()
    sharedTexture = null
  }
}

/** Instanced glow sprites, refilled each tick. `facing` is the camera rotation for
 *  billboards, or a flat rotation for light pools painted on the floor. */
export function createGlowLayer(scene: T.Scene, facing: T.Quaternion, capacity: number) {
  const geometry = new T.PlaneGeometry(1, 1)
  const material = new T.MeshBasicMaterial({
    map: glowTexture(), transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  })
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.count = 0
  scene.add(mesh)
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  const scale = new T.Vector3()
  const color = new T.Color()
  let used = 0

  return {
    begin() { used = 0 },
    add(x: number, y: number, z: number, size: number, hex: number, intensity = 1, stretch = 1) {
      if (used >= capacity || intensity <= .002) return
      matrix.compose(position.set(x, y, z), facing, scale.set(size * stretch, size, 1))
      mesh.setMatrixAt(used, matrix)
      mesh.setColorAt(used, color.setHex(hex).multiplyScalar(intensity))
      used++
    },
    end() {
      mesh.count = used
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      releaseTexture()
    },
  }
}
export type GlowLayer = ReturnType<typeof createGlowLayer>

/** Static additive gradients (light shafts, wall wash). Each quad lists four corners
 *  in order and a colour per corner; black corners fade out to nothing. */
export function createLightWash() {
  const positions: number[] = []
  const colors: number[] = []
  const color = new T.Color()
  return {
    quad(corners: [number, number, number][], tints: number[], strength = 1) {
      const order = [0, 1, 2, 0, 2, 3]
      for (const index of order) {
        positions.push(...corners[index])
        color.setHex(tints[index]).multiplyScalar(strength)
        colors.push(color.r, color.g, color.b)
      }
    },
    build(scene: T.Scene) {
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      const material = new T.MeshBasicMaterial({
        vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide,
        blending: T.AdditiveBlending, toneMapped: false,
      })
      const mesh = new T.Mesh(geometry, material)
      mesh.renderOrder = 3
      scene.add(mesh)
      return { mesh, dispose() { geometry.dispose(); material.dispose() } }
    },
  }
}
