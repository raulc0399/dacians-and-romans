import * as THREE from 'three'

type Point = [number, number, number]
const TAU = Math.PI * 2
const cube = new THREE.BoxGeometry()
const prism = new THREE.CylinderGeometry(1, 1, 1, 7)
const pine = new THREE.ConeGeometry(1, 1, 8)
const boulder = new THREE.DodecahedronGeometry(1)
const shrub = new THREE.IcosahedronGeometry(1)
const glints = new THREE.Group()

// Keep the scenery identical when starting a new match.
let seed = 0
function random(min = 0, max = 1) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return min + seed / 4294967296 * (max - min)
}

function pick(palette: number[]) {
  return palette[Math.floor(random(0, palette.length))]
}

// Bake the terrain and props into flat-shaded batches, without a draw call per leaf.
class Scenery {
  private positions: number[] = []
  private colors: number[] = []
  private color = new THREE.Color()
  private matrix = new THREE.Matrix4()
  private vertex = new THREE.Vector3()

  triangle(tint: number, a: Point, b: Point, c: Point) {
    this.positions.push(...a, ...b, ...c)
    const { r, g, b: blue } = this.color.setHex(tint)
    for (let i = 0; i < 3; i++) {
      this.colors.push(r, g, blue)
    }
  }

  shape(geometry: THREE.BufferGeometry, tint: number, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    const { r, g, b } = this.color.setHex(tint)
    this.matrix.makeRotationFromEuler(new THREE.Euler(...rotation, 'YXZ'))
    this.matrix.scale(new THREE.Vector3(...size)).setPosition(...at)
    const position = geometry.getAttribute('position')
    const index = geometry.index
    const count = index?.count ?? position.count
    for (let i = 0; i < count; i++) {
      const v = this.vertex.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(this.matrix)
      this.positions.push(v.x, v.y, v.z)
      this.colors.push(r, g, b)
    }
  }

  mesh(castShadow = true) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
    mesh.receiveShadow = true
    mesh.castShadow = castShadow
    return mesh
  }
}

const grass = [0xaaba3c, 0xa9b939, 0xafbc40, 0xb5c244, 0xafbd3e, 0xb8c546]
const verge = [0x899f32, 0x829e34, 0x97ad36, 0x9dae37, 0x91aa38]
const woods = [0x558735, 0x69932c, 0x779425, 0x608631]
const track = [0xe6a558, 0xe9ae62, 0xecad58, 0xe6a353, 0xe5a962]
const stones = [0x918392, 0x83788b, 0xb69f96, 0x8c8392, 0xa59089]
const timber = [0xa86536, 0x95512e, 0xac6238, 0xbb7641]
const gold = 0xffc241

function riverWidth(z: number) {
  return 0.6 + Math.max(0, Math.abs(z) - 2.4) * 0.18
}

function bank(z: number) {
  return riverWidth(z) + random(-0.06, 0.06)
}

function landscape(ground: Scenery, water: Scenery) {
  const blues = [0x0095a9, 0x00a3b4, 0x00b8bc, 0x00a9af, 0x00b1bd]
  const shore = [0x009499, 0x009ca3, 0x00a3ad, 0x00919b]
  for (let i = -36; i < 26; i++) {
    const z = i * 0.42
    const center: Point = [random(-0.26, 0.26), -0.16, z + random(0.06, 0.36)]
    for (const sign of [-1, 1]) {
      const edgeA: Point = [sign * (riverWidth(z) + 0.1), -0.16, z]
      const edgeB: Point = [sign * (riverWidth(z + 0.42) + 0.1), -0.16, z + 0.42]
      const midA: Point = [0, -0.16, z]
      const midB: Point = [0, -0.16, z + 0.42]
      water.triangle(pick(shore), edgeA, edgeB, center)
      water.triangle(pick(blues), edgeA, midA, center)
      water.triangle(pick(blues), edgeB, midB, center)
    }
  }

  for (const sign of [-1, 1]) {
    let last: Point[] = []
    for (let row = -52; row <= 36; row++) {
      const stripe: Point[] = []
      const z = row * 0.3
      const edge = bank(z)
      for (let col = -1; col <= 31; col++) {
        const x = col < 0 ? edge - 0.08 : edge + col * 0.49
        const height = col < 0 ? -0.28 : 0
        const offset = col < 1 ? 0 : random(-0.16, 0.16)
        const point: Point = [sign * (x + offset), height, z + (col < 1 ? 0 : random(-0.125, 0.125))]
        stripe.push(point)
        if (!last.length || col < 0) { continue }
        const outer = x > 5 || Math.abs(z) > 2.95
        const palette = col === 0 ? [0x82723f, 0x737032] : outer ? woods :
          x > 4.2 || Math.abs(z) > 2.4 || col === 1 ? verge : grass
        ground.triangle(pick(palette), last[col], stripe[col], point)
        ground.triangle(pick(palette), last[col], point, last[col + 1])
      }
      last = stripe
    }

    // Packed earth is an irregular ribbon on top of the meadow.
    let top: Point = [sign * 0.78, 0.004, -0.32]
    let bottom: Point = [sign * 0.78, 0.004, 0.32]
    for (let i = 1; i < 39; i++) {
      const x = sign * (0.78 + i * 0.21)
      const bend = 0.07 * Math.sin(x * 2) + Math.max(0, i - 21) * 0.054
      const width = Math.min(1, (39 - i) / 8)
      const a: Point = [x, 0.004, bend - random(0.23, 0.37) * width]
      const b: Point = [x, 0.004, bend + random(0.23, 0.37) * width]
      ground.triangle(pick(track), top, bottom, a)
      ground.triangle(pick(track), bottom, a, b)
      const spot = pick([0xe9af63, 0xd89754, 0xf0bc71])
      const z = bend + random(-0.3, 0.3) * width
      ground.triangle(spot, [x, 0.006, z], [x + 0.09, 0.006, z + 0.05], [x - 0.09, 0.006, z + 0.03])
      top = a
      bottom = b
    }
  }
}

function crossings(props: Scenery) {
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.17
    props.shape(cube, pick([0xc37a43, 0xd18750, 0xe49e62, 0xdb925a]), [x, -0.04, 0],
      [0.163, 0.08, random(0.84, 0.9)], [0, random(-0.008, 0.008), 0])
    for (const sign of [-1, 1]) {
      props.shape(prism, 0x6a483d, [x, 0, 0.34 * sign], [0.014, 0.009, 0.014])
    }
  }
  for (const sign of [-1, 1]) {
    const z = 0.445 * sign
    props.shape(cube, 0x80472d, [0, -0.105, z], [1.84, 0.145, 0.105])
    for (let i = -2; i <= 2; i++) {
      props.shape(cube, pick(timber), [i * 0.35, 0.016, z], [0.342, 0.096, 0.079])
    }
    for (const x of [-0.833, 0.833]) {
      props.shape(cube, 0x9a5634, [x, -0.021, z], [0.125, 0.445, 0.125])
      props.shape(cube, 0xd68d55, [x, 0.2, z], [0.125, 0.02, 0.125])
      props.shape(prism, 0xf3bd73, [x, 0.1, z], [0.091, 0.039, 0.091])
    }
    const ford = 2 * sign
    for (const x of [-0.575, 0, 0.575]) {
      const width = x === 0 ? 0.47 : 0.14
      const depth = x === 0 ? 0.45 : 0.257
      const y = x === 0 ? 0.021 : 0.009
      const tint = x === 0 ? 0xdabfa0 : 0xb3a194
      props.shape(prism, 0x8b7b7e, [x, y - 0.15, ford], [width, 0.237, depth])
      props.shape(prism, tint, [x, y - 0.026, ford], [width, 0.052, depth])
    }
    props.triangle(0xb69882, [-0.32, 0.024, ford - 0.17], [-0.3, 0.024, ford - 0.11], [-0.18, 0.024, ford - 0.26])
    props.triangle(0xebd2ad, [0.28, 0.024, ford + 0.2], [0.08, 0.024, ford + 0.3], [0.14, 0.024, ford + 0.11])
  }
}

function rock(group: Scenery, x: number, y: number, z: number, radius: number) {
  group.shape(boulder, pick(stones), [x, y, z], [radius * 1.15, radius * 0.9, radius],
    [random(-0.25, 0.25), random(0, TAU), 0.19])
}

function plant(group: Scenery, x: number, z: number, height: number, flower?: number) {
  for (let i = 0; i < 5; i++) {
    const angle = i * 1.25
    const dx = Math.cos(angle) * height * 0.62
    const dz = Math.sin(angle) * height * 0.62
    const left: Point = [x - dz * 0.25, 0, z + dx * 0.25]
    const right: Point = [x + dz * 0.25, 0, z - dx * 0.25]
    const tip: Point = [x + dx, height * random(0.55, 1), z + dz]
    const middle: Point = [x + dx * 0.22, height * 0.56, z + dz * 0.22]
    group.triangle(pick([0x78981a, 0x698b1f, 0x537626]), left, middle, tip)
    group.triangle(pick([0xc4d63d, 0xb0cc4d, 0x9abe25]), right, tip, middle)
    group.triangle(0x719125, left, right, middle)
    if (flower) {
      group.shape(shrub, flower, [x + dx * 0.39, height, z + dz * 0.39], [0.042, 0.028, 0.043])
    }
  }
  if (flower) {
    group.shape(prism, 0x638d22, [x, height / 2, z], [0.01, height, 0.01])
    group.shape(shrub, gold, [x, height + 0.02, z], [0.03, 0.03, 0.03])
  }
}

function tree(group: Scenery, x: number, z: number, size: number, autumn: boolean) {
  group.shape(prism, 0x744429, [x, size * 0.36, z], [0.067 * size, size * 0.8, 0.067 * size])
  if (autumn) {
    for (let i = 0; i <= 5; i++) {
      const angle = TAU * i / 5
      const extent = i === 5 ? 0 : size * 0.16
      const r = random(0.18, 0.26) * size
      const y = (i === 5 ? 0.85 : random(0.57, 0.71)) * size
      group.shape(shrub, pick([0xffae0a, 0xf7920f, 0xffcc18, 0xffb515]),
        [x + Math.sin(angle) * extent, y, z + Math.cos(angle) * extent], [r, r, r], [0.4, angle, 0.4])
    }
    return
  }
  const greens = random() < 0.57 ? [0x125641, 0x197047, 0x388849] : [0x396b24, 0x588f2c, 0x80a431]
  for (let i = 0; i < 3; i++) {
    const r = (0.267 - 0.043 * i) * size
    group.shape(pine, greens[i], [x, (0.405 + 0.201 * i) * size, z], [r, 0.514 * size, r], [0, i, 0])
  }
}

function woodsAndBanks(group: Scenery, ripples: Scenery) {
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 84; i++) {
      const x = sign * random(1.7, 11)
      const z = random(-9, -4.25)
      if (Math.abs(x) > bank(z) + 0.45) {
        tree(group, x, z, random(1.15, 2.64), random() < 0.25)
      }
    }
    for (const x of [1.74, 2.4, 3.08, 3.8, 5.2]) {
      tree(group, x * sign, random(-4.35, -3.69), random(1.16, 1.87), x === (sign === 1 ? 1.74 : 2.4))
    }
    for (let i = 0; i < 49; i++) {
      const x = random(5.62, 10.6)
      const z = random(-4, 5)
      tree(group, x * sign, z, random(0.8, 2.15), random() < 0.25)
    }
    for (let i = 0; i < 81; i++) {
      const x = sign * random(1.1, 6.7)
      const z = pick([-1, 1]) * random(2.97, 4.78)
      if (i % 3 === 0) {
        rock(group, x, -0.03, z, random(0.12, 0.43))
      } else {
        const r = random(0.18, 0.46)
        group.shape(shrub, pick([0x527f21, 0x467527, 0x709a27, 0x8ba72f]),
          [x, -0.059, z], [r, r, r], [0.3, random(0, TAU), 0.2])
      }
    }
    for (let i = 0; i < 42; i++) {
      const z = random(-6.3, 5.8)
      if (Math.abs(z) < 0.55 || Math.abs(Math.abs(z) - 2) < 0.4) { continue }
      const onBoard = Math.abs(z) < 2.5
      const x = sign * (bank(z) + (onBoard ? -0.11 : 0.13))
      const r = random(0.13, onBoard ? 0.18 : 0.35)
      rock(group, x, -0.087, z, r)
      plant(group, x + sign * 0.034, z + 0.036, r * (onBoard || i % 3 === 0 ? 1.32 : 0.42))
      if (i % 4 === 0) {
        const height = random(0.205, 0.315)
        group.shape(prism, 0x6f8027, [x, height / 2, z], [0.011, height, 0.011])
        group.shape(prism, 0xc07b21, [x, height, z], [0.029, 0.123, 0.029])
      }
    }
    for (let i = 0; i < 31; i++) {
      const z = random(-6, 5)
      const x = sign * random(0.03, 0.58)
      ripples.triangle(pick([0xbff5f5, 0x58e6ed, 0x60d4dd]),
        [x - 0.094, -0.145, z], [x + 0.086, -0.145, z + 0.021], [x + 0.018, -0.145, z - random(0.026, 0.077)])
    }
    for (let i = 0; i < 71; i++) {
      const x = sign * random(0.92, 4.98)
      const z = random(-2.44, 2.42)
      if (Math.abs(z) < 0.38) { continue }
      if (i % 5 === 0) {
        rock(group, x, -0.016, z, random(0.024, 0.051))
      } else {
        plant(group, x, z, random(0.039, 0.099))
      }
    }
    for (let i = 0; i < 18; i++) {
      const x = sign * random(1.02, 5.1)
      const z = pick([-1, 1]) * random(2.68, 3.32)
      const tint = pick([0xfff8de, 0xffde30, 0xd980ff])
      for (let j = 0; j < 3; j++) {
        plant(group, x + j * 0.125, z + random(-0.16, 0.16), random(0.105, 0.214), tint)
      }
    }
    tree(group, sign < 0 ? -4.13 : 3.91, 4.22, sign < 0 ? 1.62 : 1.36, sign < 0)
    tree(group, 5.01 * sign, 3.44, 1.57, sign > 0)
  }
}

function watchtower(group: Scenery) {
  function post(x: number, z: number) {
    const h = random(0.47, 0.62)
    group.shape(cube, pick(timber), [x, h / 2, z], [0.144, h, 0.145])
    group.shape(pine, 0xe9a869, [x, h + 0.071, z], [0.087, 0.161, 0.087])
  }
  for (let i = 0; i < 10; i++) {
    post(-4.84, -1.91 + 0.157 * i)
  }
  for (let i = 0; i < 13; i++) {
    post(-4.89 + 0.158 * i, -3.09)
  }
  const x = -4.92
  const z = -2.37
  for (const sign of [-1, 1]) {
    const offset = sign * 0.353
    for (const side of [-1, 1]) {
      group.shape(cube, 0x824227, [x + offset, 0.77, z + 0.353 * side], [0.105, 1.54, 0.105])
    }
    group.shape(cube, 0xb57540, [x, 0.365, z + 0.36], [0.07, 0.94, 0.07], [0, 0, sign * 0.757])
    group.shape(cube, 0xa96638, [x + 0.36, 0.365, z], [0.07, 0.94, 0.07], [sign * 0.757, 0, 0])
    group.shape(cube, 0x8c4c2b, [x, 1.018, z + offset], [0.74, 0.24, 0.067])
    group.shape(cube, 0x94502c, [x + offset, 1.018, z], [0.067, 0.24, 0.74])
    group.shape(cube, 0xc37948, [x, 1.142, z + offset], [0.8, 0.046, 0.095])
    group.shape(cube, 0xc37948, [x + offset, 1.142, z], [0.095, 0.046, 0.8])
  }
  group.shape(cube, 0xb46937, [x, 0.81, z], [0.96, 0.127, 0.96])
  group.shape(cube, 0x91482d, [x, 1.474, z], [1.035, 0.1, 1.035])
  const roof = new THREE.ConeGeometry(1, 1, 4)
  group.shape(roof, 0xb85b30, [x, 1.73, z], [0.81, 0.471, 0.81], [0, Math.PI / 4, 0])
  group.shape(roof, 0xd47e40, [x, 1.812, z], [0.587, 0.36, 0.587], [0, Math.PI / 4, 0])
  roof.dispose()
}

function camp(group: Scenery) {
  const x = 4.42
  const z = -3.22
  const front = z + 0.624
  const red = 0xc62421
  group.shape(cube, 0xe7be8a, [x, 0.32, z], [1.53, 0.64, 1.23])
  group.triangle(0xfde0af, [x - 0.78, 0.62, front], [x, 1.22, front], [x + 0.78, 0.62, front])
  group.triangle(0x482d29, [x - 0.27, 0, front], [x, 0.75, front + 0.015], [x + 0.267, 0, front])
  for (const side of [-1, 1]) {
    const angle: Point = [0, 0, -side * 0.614]
    group.shape(cube, 0xffe6af, [x + side * 0.424, 0.937, z], [1.084, 0.06, 1.367], angle)
    group.shape(cube, red, [x + side * 0.814, 0.64, z], [0.144, 0.118, 1.394], angle)
    group.shape(cube, red, [x + side * 0.741, 0.32, front], [0.078, 0.662, 0.058])
    group.shape(cube, 0xa66c3f, [x + 0.147 * side, 0.363, front + 0.02], [0.049, 0.786, 0.045], [0, 0, side * 0.366])
  }
  group.shape(cube, red, [x, 1.24, z], [0.123, 0.076, 1.398])
  for (const dz of [0, 0.47, 1.6]) {
    const bx = 4.93
    const bz = -2.25 + dz
    group.shape(cube, 0xb7773e, [bx, 0.223, bz], [0.44, 0.44, 0.44])
    group.shape(cube, 0x63361b, [bx, 0.3, bz], [0.447, 0.016, 0.447])
    for (const sign of [-1, 1]) {
      group.shape(cube, 0x77412b, [bx + sign * 0.16, 0.22, bz], [0.05, 0.468, 0.463])
      group.shape(cube, 0x884a28, [bx, 0.218, bz + sign * 0.219], [0.04, 0.46, 0.029], [0, 0, sign * 0.605])
    }
  }
}

function banner(group: Scenery, sign: number) {
  const x = 3.28 * sign
  const z = -2.73
  const dye = sign > 0 ? 0xc82820 : 0x007e87
  group.shape(prism, 0x864221, [x, 0.64, z], [0.025, 1.28, 0.025])
  group.shape(pine, gold, [x, 1.376, z], [0.049, 0.148, 0.049])
  group.shape(cube, gold, [x, 1.232, z], [0.64, 0.036, 0.036])
  group.shape(cube, dye, [x, 0.96, z + 0.03], [0.522, 0.561, 0.034])
  for (const dir of [-1, 1]) {
    const offset = dir * 0.26
    group.triangle(dye, [x + offset, 0.695, z + 0.042], [x, 0.695, z + 0.042], [x + offset, 0.555, z + 0.042])
    for (let i = 0; i < 4; i++) {
      const px = x + dir * (0.064 + i * 0.039)
      const py = 0.803 + i * 0.078
      group.shape(shrub, gold, [px, py, z + 0.053], [0.062, 0.023, 0.009], [0, 0, dir * (0.4 + i * 0.34)])
    }
  }
  group.shape(cube, gold, [x, 0.967, z + 0.052], [0.087, 0.087, 0.01], [0, 0, Math.PI / 4])
}

export function createTerrain(): THREE.Group {
  seed = 14
  const scene = new THREE.Group()
  const ground = new Scenery()
  const water = new Scenery()
  const props = new Scenery()
  const ripples = new Scenery()
  landscape(ground, water)
  crossings(props)
  woodsAndBanks(props, ripples)
  watchtower(props)
  camp(props)
  banner(props, -1)
  banner(props, 1)
  glints.clear()
  glints.add(ripples.mesh(false))
  scene.add(ground.mesh(false), water.mesh(false), props.mesh(), glints)
  return scene
}

export function updateTerrain(time: number) {
  glints.position.z = Math.sin(time * 1.35) * 0.108
  glints.scale.x = 1 + Math.cos(time * 1.67) * 0.085
}
