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
  return 2 + Math.max(0, Math.abs(z) - 4.5) * 0.18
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
        const outer = x > 7.7 || Math.abs(z) > 4.85
        const palette = col === 0 ? [0x82723f, 0x737032] : outer ? woods :
          x > 6.9 || Math.abs(z) > 4.48 || col === 1 ? verge : grass
        ground.triangle(pick(palette), last[col], stripe[col], point)
        ground.triangle(pick(palette), last[col], point, last[col + 1])
      }
      last = stripe
    }

    for (const z of [-4, 0, 4]) {
      const length = z === 0 || z * sign < 0 ? 4 : 1
      let top: Point = [sign * 2.1, 0.004, z - 0.37]
      let bottom: Point = [sign * 2.1, 0.004, z + 0.37]
      for (let i = 1; i <= length * 5; i++) {
        const x = sign * (2.1 + i * 0.194)
        const a: Point = [x, 0.004, z - random(0.33, 0.43)]
        const b: Point = [x, 0.004, z + random(0.33, 0.43)]
        ground.triangle(pick(track), top, bottom, a)
        ground.triangle(pick(track), bottom, a, b)
        const spot = pick([0xe9af63, 0xd89754, 0xf0bc71])
        const dz = z + random(-0.3, 0.3)
        ground.triangle(spot, [x, 0.006, dz], [x + 0.09, 0.006, dz + 0.05], [x - 0.09, 0.006, dz + 0.03])
        top = a
        bottom = b
      }
    }
  }
}

function bridge(props: Scenery, z: number) {
  // Flat-bottomed boats at each joint carry the floating bridge.
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.66
    props.shape(prism, 0x693720, [x, -0.15, z], [0.24, 0.18, 0.89])
    props.shape(prism, 0xc27a40, [x, -0.055, z], [0.225, 0.04, 0.855])
    props.shape(prism, 0x633524, [x, -0.031, z], [0.171, 0.016, 0.768])
    for (const sign of [-1, 1]) {
      props.shape(cube, 0xa9602b, [x, -0.015, z + 0.616 * sign], [0.298, 0.045, 0.064])
    }
  }
  for (let i = -10; i <= 10; i++) {
    const x = i * 0.21
    props.shape(cube, pick([0xc37a43, 0xd18750, 0xe49e62, 0xdb925a]), [x, -0.032, z],
      [0.205, 0.064, random(0.91, 0.965)], [0, random(-0.008, 0.008), 0])
    for (const sign of [-1, 1]) {
      props.shape(prism, 0x6a483d, [x, 0, z + 0.36 * sign], [0.016, 0.009, 0.016])
    }
  }
  for (const sign of [-1, 1]) {
    const edge = z + 0.47 * sign
    props.shape(cube, 0x80472d, [0, -0.062, edge], [4.42, 0.126, 0.083])
    for (let i = -4; i <= 4; i++) {
      props.shape(cube, pick(timber), [i * 0.484, 0.016, edge], [0.476, 0.077, 0.063])
    }
    for (const x of [-2.106, 0, 2.106]) {
      props.shape(cube, 0x9a5634, [x, -0.021, edge], [0.125, 0.4, 0.125])
      props.shape(cube, 0xd68d55, [x, 0.18, edge], [0.125, 0.02, 0.125])
      props.shape(prism, 0xf3bd73, [x, 0.1, edge], [0.091, 0.039, 0.091])
    }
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
    for (const edge of [-1, 1]) {
      for (let i = 0; i < 44; i++) {
        const z = edge * random(7.6, 11)
        const x = sign * random(3, 12.5)
        if (Math.abs(x) > bank(z) + 0.55) {
          tree(group, x, z, random(1.05, 2.75), random() < 0.25)
        }
      }
      for (const x of [3.26, 4.6, 6.1, 7.42]) {
        tree(group, x * sign, edge * random(6.36, 6.92), random(1.31, 1.69), x === (sign === edge ? 3.26 : 6.1))
      }
      for (let i = 0; i < 50; i++) {
        const x = sign * random(2.46, 8.44)
        const z = edge * random(5.12, 6.55)
        const r = random(0.16, 0.49)
        if (i % 3 === 0) {
          rock(group, x, -0.03, z, r)
        } else {
          group.shape(shrub, pick([0x527f21, 0x467527, 0x709a27, 0x8ba72f]),
            [x, -0.059, z], [r, r, r], [0.3, random(0, TAU), 0.2])
        }
      }
    }
    for (let i = 0; i < 85; i++) {
      const x = random(8.76, 13.5)
      const z = random(-6.3, 6.3)
      tree(group, x * sign, z, random(0.94, 2.45), random() < 0.26)
    }
    for (let i = 0; i < 35; i++) {
      const z = random(-5.4, 5.4)
      if (Math.abs(z) < 3.28) { continue }
      const x = sign * random(7.7, 8.9)
      rock(group, x, -0.057, z, random(0.155, 0.43))
      plant(group, x - 0.137 * sign, z, random(0.22, 0.4))
    }
    for (let i = 0; i < 42; i++) {
      const z = random(-6.3, 5.8)
      if (Math.abs(z) < 0.74 || Math.abs(Math.abs(z) - 4) < 0.74) { continue }
      const onBoard = Math.abs(z) < 4.6
      const x = sign * (bank(z) + (onBoard ? -0.11 : 0.13))
      const r = random(0.13, onBoard ? 0.26 : 0.48)
      rock(group, x, -0.087, z, r)
      plant(group, x + sign * 0.034, z + 0.036, r * (onBoard || i % 3 === 0 ? 1.32 : 0.42))
      if (i % 4 === 0) {
        const height = random(0.205, 0.315)
        group.shape(prism, 0x6f8027, [x, height / 2, z], [0.011, height, 0.011])
        group.shape(prism, 0xc07b21, [x, height, z], [0.029, 0.123, 0.029])
      }
    }
    for (let i = 0; i < 68; i++) {
      const z = random(-6, 5)
      const x = sign * random(0.05, 1.99)
      ripples.triangle(pick([0xbff5f5, 0x58e6ed, 0x60d4dd]),
        [x - 0.131, -0.145, z], [x + 0.142, -0.145, z + 0.021], [x + 0.018, -0.145, z - random(0.026, 0.077)])
    }
    for (let i = 0; i < 71; i++) {
      const x = sign * random(2.24, 6.02)
      const z = random(-2.44, 2.42)
      if (Math.abs(z) < 0.38) { continue }
      if (i % 5 === 0) {
        rock(group, x, -0.016, z, random(0.024, 0.051))
      } else {
        plant(group, x, z, random(0.039, 0.099))
      }
    }
    for (let i = 0; i < 18; i++) {
      const x = sign * random(2.15, 7.75)
      const z = pick([-1, 1]) * random(4.79, 5.72)
      const tint = pick([0xfff8de, 0xffde30, 0xd980ff])
      for (let j = 0; j < 3; j++) {
        plant(group, x + j * 0.125, z + random(-0.16, 0.16), random(0.105, 0.214), tint)
      }
    }
    tree(group, sign * 7.91, 4.93, 1.65, sign < 0)
    tree(group, sign * 8.08, -4.58, 1.57, sign > 0)
  }
}

function watchtower(group: Scenery, x: number, z: number) {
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

function tent(group: Scenery, x: number, z: number) {
  const front = z + 0.624
  const red = 0xc62421
  group.shape(cube, 0xe7be8a, [x, 0.32, z], [1.53, 0.64, 1.23])
  group.triangle(0xfde0af, [x - 0.78, 0.62, z - .62], [x, 1.22, z - .62], [x + 0.78, 0.62, z - .62])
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
}

function banner(group: Scenery, sign: number, x: number, z: number) {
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

function fortress(props: Scenery, sign: number) {
  const dye = sign > 0 ? 0xb21d26 : 0x008083
  const dark = sign > 0 ? 0x84202a : 0x0b585a
  const wall = sign > 0 ? 0xd89066 : 0x995630
  const stone = sign > 0 ? 0xd8a17e : 0xc88650
  // Five garrison squares, a low parapet and an open central gate.
  for (let z = -2; z <= 2; z++) {
    props.shape(cube, dark, [6.5 * sign, -0.045, z], [1, 0.112, 0.991])
    props.shape(cube, dye, [6.5 * sign, 0.01, z], [0.9, 0.009, 0.9])
    props.shape(cube, wall, [7.132 * sign, 0.12, z], [0.24, 0.24, 1])
    for (const offset of [-0.3, 0, 0.3]) {
      props.shape(cube, stone, [7.132 * sign, 0.295, z + offset], [0.25, 0.128, 0.168])
    }
    if (z !== 0) {
      props.shape(cube, wall, [6 * sign, 0.055, z], [0.09, 0.116, 0.991])
      for (const offset of [-0.35, 0, 0.35]) {
        props.shape(cube, stone, [6 * sign, 0.158, z + offset], [0.106, 0.104, 0.204])
      }
    }
  }
  for (const direction of [-1, 1]) {
    props.shape(cube, wall, [6 * sign, 0.175, 0.5 * direction], [0.143, 0.353, 0.139])
    props.shape(pine, gold, [6 * sign, 0.423, 0.5 * direction], [0.091, 0.15, 0.091])
  }
  // The fortified bend links the end of the citadel to the side road.
  const outer = -4 * sign
  for (const x of [3.5, 4.5, 5.5]) {
    props.shape(cube, dye, [x * sign, 0.008, outer], [0.991, 0.018, 0.96])
  }
  props.shape(cube, dye, [6.5 * sign, 0.008, -3 * sign], [0.96, 0.018, 0.991])
  const pivot: Point = [6 * sign, .015, -3.5 * sign]
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 12
    const end = angle + Math.PI / 12
    props.triangle(dye, pivot,
      [pivot[0] + sign * Math.cos(angle), .015, pivot[2] - sign * Math.sin(angle)],
      [pivot[0] + sign * Math.cos(end), .015, pivot[2] - sign * Math.sin(end)])
    props.shape(cube, gold, [sign * (6 + .974 * Math.cos((angle + end) / 2)), .016,
      -sign * (3.5 + .974 * Math.sin((angle + end) / 2))], [.036, .01, .268], [0, (angle + end) / 2, 0])
  }
  props.shape(cube, gold, [6.35 * sign, .02, -3.85 * sign], [.45, .012, .04], [0, Math.PI / 4, 0])
  props.shape(cube, gold, [3.5 * sign, .019, outer], [.182, .013, .182], [0, Math.PI / 4, 0])
  for (let i = 0; i < 9; i++) {
    const x = (3.17 + i * 0.33) * sign
    props.shape(cube, i % 2 === 0 ? stone : wall, [x, 0.09, -3 * sign], [0.323, 0.18, 0.89])
    for (const dz of [-0.37, 0.37]) {
      props.shape(cube, dark, [x, 0.196, -3 * sign + dz], [0.31, 0.12, 0.119])
      props.shape(cube, dye, [x, 0.29, -3 * sign + dz], [0.159, 0.099, 0.133])
    }
  }
  // A low enclosure leaves room for two staggered rows of prisoners.
  const camp = 3.5 * sign
  for (let i = 0; i < 15; i++) {
    const x = (3.15 + i * .264) * sign
    props.shape(cube, pick([0xb87943, 0xb67441, 0xae6e41]), [x, 0, camp], [.262, .026, 1.948])
  }
  for (const end of [-1, 1]) {
    const z = camp + 0.94 * end
    props.shape(cube, 0x673824, [5 * sign, 0.18, z], [3.98, 0.078, 0.077])
    props.shape(cube, dark, [5 * sign, 0.089, z], [3.98, 0.069, 0.078])
    for (let i = 0; i < 10; i++) {
      const x = sign * (3.061 + i * 0.431)
      props.shape(cube, pick(timber), [x, 0.149, z], [0.099, 0.304, 0.099])
      props.shape(pine, 0xf1ba71, [x, 0.349, z], [0.062, 0.1, 0.062])
    }
    const x = (5 + end * 1.956) * sign
    props.shape(cube, 0x673824, [x, 0.18, camp], [0.078, 0.077, 1.88])
  }
  // Keep the supplies low so neither camera direction hides a garrison.
  for (const [dx, dz, y] of [[6.51, 0, .246], [6.45, .54, .246], [6.1, .24, .246], [6.42, .24, .714]]) {
    const x = dx * sign
    const z = camp + dz * sign
    props.shape(cube, 0xb7773e, [x, y, z], [0.44, 0.44, 0.44])
    props.shape(cube, 0x63361b, [x, y + .08, z], [0.447, 0.016, 0.447])
    for (const dir of [-1, 1]) {
      props.shape(cube, 0x77412b, [x + dir * 0.16, y, z], [0.05, 0.468, 0.463])
      props.shape(cube, 0x884a28, [x, y, z + dir * 0.219], [0.04, 0.46, 0.029], [0, 0, dir * 0.605])
    }
  }
  banner(props, sign, 5.62 * sign, camp + .36 * sign)
}

export function createTerrain(): THREE.Group {
  seed = 14
  const scene = new THREE.Group()
  const ground = new Scenery()
  const water = new Scenery()
  const props = new Scenery()
  const ripples = new Scenery()
  landscape(ground, water)
  for (const z of [-4, 0, 4]) {
    bridge(props, z)
  }
  woodsAndBanks(props, ripples)
  watchtower(props, -8.19, -1.7)
  watchtower(props, -8.19, 1.7)
  tent(props, 7.96, -1.56)
  tent(props, 7.96, 0)
  tent(props, 7.96, 1.56)
  fortress(props, -1)
  fortress(props, 1)
  glints.clear()
  glints.add(ripples.mesh(false))
  scene.add(ground.mesh(false), water.mesh(false), props.mesh(), glints)
  return scene
}

export function updateTerrain(time: number) {
  glints.position.z = Math.sin(time * 1.35) * 0.108
  glints.scale.x = 1 + Math.cos(time * 1.67) * 0.085
}
