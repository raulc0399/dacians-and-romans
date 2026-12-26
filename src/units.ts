import * as THREE from 'three'

type Point = [number, number, number]
type Outline = [number, number][]
type Side = 'daci' | 'romani'

const gold = 0xffb52b
const gilt = 0xffdf75
const bronze = 0x9a4e19
const iron = 0x465269
const steel = 0x9eacc1
const silver = 0xecf5ff
const leather = 0x4c251c
const hide = 0x864126
const skin = 0xffa464
const hair = 0x43241c
const ink = 0x24171c
const scarlet = 0xd82722
const wine = 0x881524
const teal = 0x008e8f
const pine = 0x005058

const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72 })
const models = new Map<string, THREE.BufferGeometry>()
const waist = 0.415
const elbows: [Point, Point] = [[-0.318, 0.465, 0.018], [0.318, 0.465, 0.018]]

function group(parent: THREE.Group, at: Point, rotation: Point = [0, 0, 0]) {
  const part = new THREE.Group()
  part.position.set(...at)
  part.rotation.set(...rotation, 'YXZ')
  parent.add(part)
  return part
}

function shape(parent: THREE.Group, geo: THREE.BufferGeometry, color: number, at: Point) {
  const part = new THREE.Mesh(geo, material)
  part.position.set(...at)
  part.userData.tint = new THREE.Color(color)
  parent.add(part)
  return part
}

function box(parent: THREE.Group, color: number, at: Point, size: Point, tilt = 0) {
  const part = shape(parent, new THREE.BoxGeometry(...size), color, at)
  part.rotation.z = tilt
  return part
}

function gem(parent: THREE.Group, color: number, at: Point, scale: Point) {
  const part = shape(parent, new THREE.DodecahedronGeometry(1), color, at)
  part.scale.set(...scale)
  return part
}

function band(parent: THREE.Group, color: number, at: Point, top: number, bottom: number, height: number, depth = 1, sides = 8) {
  const geo = new THREE.CylinderGeometry(top, bottom, height, sides)
  geo.rotateY(Math.PI / sides)
  const part = shape(parent, geo, color, at)
  part.scale.z = depth
  return part
}

function rod(parent: THREE.Group, color: number, start: Point, end: Point, radius: number, tip = radius) {
  const from = new THREE.Vector3(...start)
  const delta = new THREE.Vector3(...end).sub(from)
  const center = from.addScaledVector(delta, 0.5)
  const part = band(parent, color, center.toArray(), tip, radius, delta.length())
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
}

function plate(parent: THREE.Group, color: number, at: Point, outline: Outline, thickness = 0.008) {
  const path = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const geo = new THREE.ExtrudeGeometry(path, { depth: thickness, bevelEnabled: false })
  return shape(parent, geo, color, at)
}

function face(head: THREE.Group, dacian: boolean) {
  band(head, skin, [0, -0.02, 0], 0.213, 0.178, 0.291, 0.93)
  band(head, skin, [0, -0.184, 0], 0.178, 0.118, 0.04, 0.93)
  for (const sign of [-1, 1]) {
    gem(head, skin, [sign * 0.189, -0.035, -0.008], [0.04, 0.063, 0.051])
    const eye = group(head, [sign * 0.078, -0.027, 0.165], [0, sign * 0.23, 0])
    box(eye, 0xfff1ce, [0, 0, 0], [0.071, 0.042, 0.014])
    box(eye, ink, [-sign * 0.009, 0.002, 0.008], [0.036, 0.05, 0.014])
    box(eye, ink, [sign * 0.005, 0.034, 0.014], [0.116, 0.032, 0.034], sign * 0.33)
  }
  gem(head, skin, [0, -0.058, 0.184], [0.043, 0.044, 0.056])
  if (!dacian) {
    box(head, leather, [0, -0.134, 0.158], [0.099, 0.016, 0.013], -0.08)
    return
  }

  band(head, hair, [0, -0.195, 0.026], 0.202, 0.131, 0.151, 0.99)
  for (const sign of [-1, 1]) {
    box(head, hair, [sign * 0.16, -0.069, 0.098], [0.064, 0.212, 0.077], sign * -0.1)
    rod(head, hair, [sign * 0.114, -0.153, 0.128], [sign * 0.079, -0.293, 0.156], 0.084, 0.016)
    rod(head, 0x653722, [0, -0.095, 0.189], [sign * 0.15, -0.147, 0.17], 0.041, 0.015)
  }
  rod(head, hair, [0, -0.184, 0.151], [0, -0.317, 0.167], 0.094, 0.019)
}

function cap(head: THREE.Group, commander: boolean) {
  const wool = commander ? 0x6a4631 : 0x6f4a39
  band(head, hair, [0, -0.015, -0.1], 0.201, 0.166, 0.24, 0.6)
  band(head, wool, [0, 0.159, 0], 0.14, 0.23, 0.14)
  gem(head, wool, [-0.034, 0.213, -0.007], [0.171, 0.075, 0.138])
  band(head, 0x3d2927, [0, 0.091, 0], 0.219, 0.239, 0.065)
  if (commander) {
    band(head, gold, [0, 0.095, 0], 0.232, 0.238, 0.028)
    box(head, gilt, [0, 0.091, 0.222], [0.064, 0.064, 0.023], Math.PI / 4)
    gem(head, teal, [0, 0.091, 0.234], [0.026, 0.03, 0.019])
  }
}

function helmet(head: THREE.Group, commander: boolean) {
  band(head, iron, [0, 0.075, -0.014], 0.229, 0.224, 0.095, 1, 10)
  band(head, steel, [0, 0.158, -0.014], 0.162, 0.23, 0.122, 1, 10)
  band(head, silver, [0, 0.232, -0.014], 0.075, 0.163, 0.038, 1, 10)
  band(head, gold, [0, 0.074, -0.002], 0.244, 0.244, 0.043, 1, 10)
  box(head, commander ? gilt : steel, [0, 0.087, 0.199], [0.354, 0.047, 0.089])
  box(head, iron, [0, -0.069, -0.155], [0.407, 0.072, 0.194]).rotation.x = -0.28
  for (const sign of [-1, 1]) {
    const guard = group(head, [sign * 0.164, -0.056, 0.111], [0, sign * 0.74, 0])
    plate(guard, commander ? gold : steel, [0, 0, 0], [[-0.056, 0.109], [0.054, 0.11], [0.054, -0.066], [0, -0.135], [-0.056, -0.083]], 0.034)
    gem(guard, gold, [0, 0.06, 0.033], [0.036, 0.034, 0.018])
  }
  if (!commander) { return }

  const crest = group(head, [0, 0.17, 0], [0, Math.PI / 2, 0])
  for (let i = -5; i <= 5; i++) {
    const vane = group(crest, [0, 0, 0], [0, 0, i * 0.216])
    box(vane, gold, [0, 0.126, 0], [0.039, 0.068, 0.083])
    plate(vane, [0xc60e22, 0xf02a29, 0xe31920][(i + 5) % 3], [0, 0, -0.042],
      [[-0.017, 0.154], [0.017, 0.154], [0.035, 0.325], [-0.035, 0.325]], 0.084)
  }
}

function shield(body: THREE.Group, dacian: boolean) {
  const panel = group(body, [0.311, 0.433, 0.245], [-0.21, dacian ? 0.08 : 0.49, -0.08])
  if (dacian) {
    for (const [radius, z, tint] of [[0.232, 0, gold], [0.214, 0.019, pine], [0.199, 0.026, teal]]) {
      const disc = band(panel, tint, [0, 0, z], radius, radius, 0.033, 1, 16)
      disc.rotation.x = Math.PI / 2
      disc.scale.z = 1.43
    }
    const sun = group(panel, [0, 0, 0.045])
    sun.scale.y = 1.3
    for (let i = 0; i < 12; i++) {
      const ray = group(sun, [0, 0, 0], [0, 0, i * Math.PI / 6])
      plate(ray, gilt, [0, 0, 0], [[-0.021, 0.077], [0, i % 2 ? 0.14 : 0.188], [0.021, 0.077]])
    }
  } else {
    const rim: Outline = [[-0.19, 0.32], [0.19, 0.32], [0.226, 0.277], [0.226, -0.277], [0.19, -0.32], [-0.19, -0.32], [-0.226, -0.277], [-0.226, 0.277]]
    plate(panel, gold, [0, 0, -0.025], rim, 0.053)
    plate(panel, 0xc01821, [0, 0, 0.028], rim).scale.set(0.91, 0.935, 1)
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        plate(panel, gilt, [0, 0, 0.039], [[0.043, 0.05], [0.084, 0.185], [0.114, 0.153], [0.18, 0.273], [0.149, 0.09], [0.109, 0.115]]).scale.set(x, y, 1)
      }
    }
    box(panel, gold, [0, 0, 0.049], [0.148, 0.156, 0.022])
  }
  gem(panel, bronze, [0, 0, 0.052], [0.085, 0.091, 0.052])
  gem(panel, gold, [0, 0, 0.064], [0.067, 0.073, 0.06])
}

function weapon(body: THREE.Group, dacian: boolean, commander: boolean) {
  const grip = group(body, [-0.321, 0.447, 0.247], dacian ? [0.38, -0.51, commander ? -0.79 : -0.66] : [-0.15, -0.36, 0.95])
  if (dacian && !commander) {
    rod(grip, hide, [0, -0.455, 0], [0, 0.68, 0], 0.024)
    rod(grip, bronze, [0, 0.629, 0], [0, 0.704, 0], 0.038)
    rod(grip, steel, [0, 0.689, 0], [0, 0.776, 0], 0.026, 0.068)
    rod(grip, silver, [0, 0.776, 0], [0, 0.973, 0], 0.068, 0)
    return
  }

  rod(grip, leather, [0, -0.152, 0], [0, 0.095, 0], 0.029)
  gem(grip, gold, [0, -0.143, 0], [0.054, 0.046, 0.045])
  box(grip, gold, [0, 0.094, 0], [0.19, 0.045, 0.077])
  if (dacian) {
    plate(grip, silver, [0, 0.095, -0.019], [[-0.038, 0], [-0.084, 0.185], [-0.088, 0.296], [-0.037, 0.435], [0.032, 0.51], [0.136, 0.567], [0.067, 0.433], [0.027, 0.313], [0.018, 0.193], [0.033, 0]], 0.044)
    return
  }
  plate(grip, silver, [0, 0.103, -0.026], [[-0.057, 0], [-0.061, 0.33], [0, 0.477], [0.061, 0.33], [0.057, 0]], 0.052)
  plate(grip, steel, [0, 0.103, 0.026], [[0, 0], [0, 0.477], [0.061, 0.33], [0.057, 0]])
}

function cloak(body: THREE.Group, dacian: boolean, commander: boolean) {
  const hem = dacian ? pine : wine
  const mantle = dacian ? teal : scarlet
  const cape = group(body, [0, 0.665, -0.116], [-0.39, 0, -0.1])
  plate(cape, hem, [0, 0, 0], [[-0.234, 0], [0.24, 0], [0.338, -0.443], [0.074, -0.52], [-0.371, -0.479]], 0.046)
  for (const sign of [-1, 0, 1]) {
    rod(cape, mantle, [sign * 0.211, -0.464, 0.053], [sign * 0.129, 0, 0.04], 0.071, 0.035)
  }
  if (dacian && commander) {
    for (let i = 0; i < 13; i++) {
      const angle = i * Math.PI * 2 / 13
      const x = Math.sin(angle)
      const z = Math.cos(angle)
      const tint = i % 2 ? 0xf3d7ab : 0xffefcf
      gem(body, tint, [x * 0.238, 0.668, z * 0.165], [0.128, 0.084, 0.098])
      rod(body, tint, [x * 0.248, 0.664, z * 0.165], [x * 0.401, 0.53, z * 0.228], 0.092, 0.009)
    }
  } else {
    band(body, mantle, [0, 0.661, -0.021], 0.203, 0.309, 0.085, 0.76)
  }
  gem(body, gold, [-0.155, 0.636, 0.151], [0.05, 0.05, 0.027])
}

function outfit(legs: THREE.Group, body: THREE.Group, arms: THREE.Group[], dacian: boolean, commander: boolean) {
  const cloth = dacian ? pine : wine
  const trim = commander ? gold : bronze
  for (const sign of [-1, 1]) {
    const foot = group(legs, [sign * 0.153, 0, sign * 0.084], [0, sign * 0.25, 0])
    rod(foot, dacian ? 0x75503a : skin, [0, 0.109, 0], [-sign * 0.061, 0.372, 0], 0.071, 0.093)
    band(foot, leather, [0, 0.106, 0], 0.088, 0.079, 0.134)
    band(foot, hide, [0, 0.173, 0], 0.092, 0.092, 0.044)
    band(foot, leather, [0, 0.055, 0.036], 0.081, 0.104, 0.11, 1.53)
    band(foot, ink, [0, 0.015, 0.04], 0.106, 0.106, 0.03, 1.51)

    const wrist: Point = [sign * 0.321, 0.447, 0.247]
    const index = sign < 0 ? 0 : 1
    const elbow = elbows[index]
    const arm = arms[index]
    rod(body, skin, [sign * 0.21, 0.643, 0], elbow, 0.091, 0.064)
    rod(arm, skin, elbow, wrist, 0.074, 0.064)
    gem(arm, skin, wrist, [0.084, 0.084, 0.084])
    rod(arm, leather, [sign * 0.32, 0.459, 0.109], [sign * 0.32, 0.455, 0.188], 0.079)
    rod(arm, trim, [sign * 0.32, 0.455, 0.155], [sign * 0.32, 0.455, 0.175], 0.081)
    gem(body, dacian ? teal : iron, [sign * 0.231, 0.603, 0], [0.125, 0.106, 0.132])
    if (!dacian) {
      band(body, commander ? gold : steel, [sign * 0.235, 0.582, 0], 0.113, 0.124, 0.032)
    }
  }
  band(legs, cloth, [0, 0.34, 0], 0.195, 0.266, 0.161, 0.83)
  band(legs, trim, [0, 0.285, 0], 0.263, 0.268, 0.019, 0.83)
  band(body, dacian ? teal : iron, [0, 0.537, 0], 0.263, 0.192, 0.266, 0.8)
  if (dacian) {
    box(body, hide, [0, 0.548, 0.168], [0.058, 0.379, 0.03], 0.929)
  } else {
    for (const i of [-1, 0, 1]) {
      const tab = group(legs, [i * 0.053, 0.391, 0.183], [-0.16, 0, i * 0.065])
      box(tab, hide, [0, -0.071, 0], [0.042, 0.142, 0.02])
      box(tab, gold, [0, -0.122, 0.012], [0.027, 0.026, 0.007])
    }
    for (const y of [0.477, 0.546, 0.615]) {
      const radius = 0.232 + (y - 0.48) * 0.26
      band(body, commander ? bronze : steel, [0, y, 0], radius, radius + 0.011, 0.047, 0.824)
      band(body, commander ? gold : iron, [0, y - 0.026, 0], radius + 0.014, radius + 0.012, 0.011, 0.827)
    }
  }
  band(legs, leather, [0, waist, 0], 0.223, 0.217, 0.074, 0.85)
  box(legs, gold, [0, waist, 0.182], [0.097, 0.072, 0.022])
  box(legs, hide, [0, waist, 0.198], [0.052, 0.036, 0.011])
  cloak(body, dacian, commander)
}

// Bake each pose once so every animated miniature needs just one draw call.
function bake(parts: THREE.Group[]) {
  const positions: number[] = []
  const colors: number[] = []
  const joints: number[] = []
  const weights: number[] = []
  const p = new THREE.Vector3()
  function append(part: THREE.Object3D, joint: number) {
    if (!(part instanceof THREE.Mesh)) { return }
    const geo = part.geometry
    const vertices = geo.getAttribute('position')
    const tint: THREE.Color = part.userData.tint
    const count = geo.index ? geo.index.count : vertices.count
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(vertices, geo.index ? geo.index.getX(i) : i).applyMatrix4(part.matrixWorld)
      positions.push(p.x, p.y, p.z)
      colors.push(tint.r, tint.g, tint.b)
      // One rigid joint per vertex keeps the armor and weapons solid.
      joints.push(joint, 0, 0, 0)
      weights.push(1, 0, 0, 0)
    }
    geo.dispose()
  }
  parts.forEach((root, joint) => {
    root.updateMatrixWorld()
    root.traverse(part => append(part, joint))
  })

  const result = new THREE.BufferGeometry()
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  result.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  result.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joints, 4))
  result.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4))
  result.computeVertexNormals()
  return result
}

function buildUnit(dacian: boolean, commander: boolean) {
  const legs = new THREE.Group()
  const body = new THREE.Group()
  const arms = [new THREE.Group(), new THREE.Group()]
  outfit(legs, body, arms, dacian, commander)
  const head = new THREE.Group()
  head.position.set(0, 0.897, 0.032)
  head.rotation.set(-0.386, dacian ? 0.254 : -0.312, 0, 'YXZ')
  face(head, dacian)
  if (dacian) {
    cap(head, commander)
  } else {
    helmet(head, commander)
  }
  shield(arms[1], dacian)
  weapon(arms[0], dacian, commander)
  return bake([legs, body, head, ...arms])
}

export function createUnit(side: Side, commander: boolean, index: number) {
  const key = side + (commander ? '-commander' : '')
  let model = models.get(key)
  if (!model) {
    model = buildUnit(side === 'daci', commander)
    models.set(key, model)
  }
  const mesh = new THREE.SkinnedMesh(model, material)
  const legs = new THREE.Bone()
  const torso = new THREE.Bone()
  const neck = new THREE.Bone()
  const arms = elbows.map(([x, y, z]) => {
    const arm = new THREE.Bone()
    arm.position.set(x, y - waist, z)
    return arm
  })
  torso.position.y = waist
  neck.position.set(0, 0.69 - waist, 0.032)
  mesh.add(legs)
  legs.add(torso)
  torso.add(neck, ...arms)
  mesh.bind(new THREE.Skeleton([legs, torso, neck, ...arms]))
  mesh.rotation.y = side === 'daci' ? 0.4 : -0.37
  if (commander && side === 'daci') { mesh.scale.setScalar(1.09) }
  mesh.castShadow = true
  mesh.receiveShadow = true

  const speed = 1 + 0.105 * Math.sin(index * 2.4)
  const phase = index * 2.3
  function updateIdle(seconds: number | null) {
    const t = seconds === null ? 0 : seconds * speed + phase
    const breath = Math.sin(t * 1.94)
    const shift = Math.sin(t * 0.82)
    // Narrow peaks leave a pause between glances and changes of grip.
    const glance = Math.sin(t * 0.56) ** 11
    const lift = Math.max(0, Math.sin(t * 0.97)) ** 6
    const brace = Math.max(0, Math.sin(t * 0.73)) ** 8
    torso.position.y = waist + 0.014 * breath
    torso.rotation.set(-0.024 * breath, 0.045 * shift, 0.047 * shift)
    neck.rotation.set(0.018 * breath - 0.04 * glance, 0.26 * glance, -0.032 * shift)
    arms[0].rotation.set(-0.16 * lift + 0.04 * breath, 0, 0.055 * Math.sin(t * 1.29))
    arms[1].rotation.set(-0.19 * brace + 0.025 * breath, -0.09 * brace, 0)
  }
  return { figure: new THREE.Group().add(mesh), updateIdle }
}
