import { DirectionalLight, NeutralToneMapping, PMREMGenerator, Scene, WebGLRenderer } from 'three'
import type { Camera, Group, Texture } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const models = new Map<string, Promise<Group>>()

/** A copy of the model that shares its geometry and textures with the others from this URL */
export async function loadModel(src: string) {
  let model = models.get(src)
  if (!model) {
    model = loader.loadAsync(src).then(gltf => gltf.scene)
    models.set(src, model)
    // So that a next avatar tries again
    model.catch(() => models.delete(src))
  }
  return (await model).clone()
}

// Browsers allow only a few WebGL contexts, so all avatars are drawn in one and copied to their own canvas
let renderer: WebGLRenderer | undefined
let room: Texture | undefined
let users = 0

function open() {
  renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 0.9
  renderer.setScissorTest(true)
  const pmrem = new PMREMGenerator(renderer)
  const scene = new RoomEnvironment()
  room = pmrem.fromScene(scene, 0.04).texture
  scene.dispose()
  pmrem.dispose()
}

export interface Stage {
  scene: Scene
  key: DirectionalLight
  /** Draws the scene over the whole canvas, at the canvas's own resolution */
  draw: (camera: Camera, canvas: HTMLCanvasElement) => void
  close: () => void
}

export function openStage(): Stage {
  if (!renderer) open()
  users++
  const scene = new Scene()
  scene.environment = room!
  scene.environmentIntensity = 0.45
  const key = new DirectionalLight(0xffffff, 1.6)
  key.position.set(0.4, 0.8, 1)
  const fill = new DirectionalLight(0xffffff, 0.4)
  fill.position.set(-1, 0.2, 0.5)
  scene.add(key, fill)

  return {
    scene,
    key,
    draw(camera, canvas) {
      const ctx = canvas.getContext('2d')
      const { width, height } = canvas
      if (!ctx || !renderer || !width || !height) return
      const gl = renderer.domElement
      if (gl.width < width || gl.height < height) renderer.setSize(Math.max(gl.width, width), Math.max(gl.height, height), false)
      renderer.setViewport(0, 0, width, height)
      renderer.setScissor(0, 0, width, height)
      renderer.render(scene, camera)
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(gl, 0, gl.height - height, width, height, 0, 0, width, height)
    },
    close() {
      if (--users) return
      room?.dispose()
      renderer?.dispose()
      renderer?.forceContextLoss()
      renderer = room = undefined
    },
  }
}
