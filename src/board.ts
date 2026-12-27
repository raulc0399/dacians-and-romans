import * as THREE from 'three'
import { createTerrain, updateTerrain } from './terrain'
import { createUnit } from './units'
import { coordinate, initialState, isWalkable, isGate, LAST_X, LAST_Z, type Move, type State, type Side } from './game/rules'

export type Cell = Pick<Move, 'x' | 'z'>
const centerX = LAST_X / 2
const centerZ = LAST_Z / 2
const floor = 0.035
const troopSize = .848
const prisonerSize = .566
const stepDuration = 395

function tileFrame(size: number, width: number) {
  const shape = new THREE.Shape()
  const hole = new THREE.Path()
  for (const [path, s] of [[shape, size / 2], [hole, size / 2 - width]] as const) {
    path.moveTo(-s, -s)
    path.lineTo(s, -s)
    path.lineTo(s, s)
    path.lineTo(-s, s)
    path.closePath()
  }
  shape.holes.push(hole)
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)
}

const targetEdge = tileFrame(.95, .03)
const targetFill = new THREE.PlaneGeometry(.92, .92).rotateX(-Math.PI / 2)

function target(color: number, opacity: number) {
  const fill = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  const edge = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .94, depthWrite: false })
  return new THREE.Group().add(new THREE.Mesh(targetFill, fill), new THREE.Mesh(targetEdge, edge))
}

function createGrid() {
  const grid = new THREE.Group()
  const frame = tileFrame(1, .013)
  const gold = new THREE.MeshBasicMaterial({ color: 0xffeda0, transparent: true, opacity: .73, depthWrite: false })
  const gate = new THREE.Mesh(tileFrame(.861, .052), new THREE.MeshBasicMaterial({ color: 0xffdd3e }))
  for (let x = 0; x <= LAST_X; x++) {
    for (let z = 0; z <= LAST_Z; z++) {
      if (!isWalkable(x, z)) {
        continue
      }
      const cell = new THREE.Mesh(frame, gold)
      cell.position.set(x - centerX, floor, centerZ - z)
      if (isGate('daci', x, z) || isGate('romani', x, z)) {
        cell.add(gate.clone())
      }
      grid.add(cell)
    }
  }
  return grid
}

function routeBadge(side: Side, file: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const context = canvas.getContext('2d')!
  for (const [radius, color] of [[63, '#55351c'], [60, '#ffe18a'], [54, side === 'daci' ? '#00656c' : '#9a192b']] as const) {
    context.fillStyle = color
    context.beginPath()
    context.arc(64, 64, radius, 0, Math.PI * 2)
    context.fill()
  }
  const letter = coordinate({ x: 0, z: file })[0]
  context.font = 'bold 98px Georgia, serif'
  context.textAlign = 'center'
  context.fillStyle = '#fff5ce'
  context.fillText(letter, 64, 64 + context.measureText(letter).actualBoundingBoxAscent / 2)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, depthTest: false }))
  badge.scale.setScalar(.66)
  badge.position.set(0, .135, file === 0 ? 2.46 : -2.46)
  badge.visible = false
  return { badge, file, side }
}

type Position = { cell: Cell; prisoner: boolean }

function positions(state: State) {
  const result = new Map<string, Position>()
  for (const piece of state.pieces) {
    result.set(piece.id, { cell: piece, prisoner: false })
  }
  // Captured soldiers stand in the opposite army's enclosure.
  const next = { daci: 0, romani: 0 }
  for (const prisoner of state.prisoners) {
    const sign = prisoner.side === 'daci' ? 1 : -1
    const index = next[prisoner.side]++
    const x = centerX + sign * (3.53 + (index % 3) * .738 + (index >= 3 ? .37 : 0))
    const z = centerZ - sign * (index >= 3 ? 3.92 : 3.143)
    result.set(prisoner.id, { cell: { x, z }, prisoner: true })
  }
  return result
}

function contactShadow() {
  const geometry = new THREE.CircleGeometry(.49, 28).rotateX(-Math.PI / 2)
  const colors = new Float32Array(geometry.getAttribute('position').count * 4)
  colors[3] = .66
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })
  const shadow = new THREE.Mesh(geometry, material)
  shadow.scale.z = .78
  shadow.position.y = .03
  return shadow
}

export function createBoard(canvas: HTMLCanvasElement) {
  const scene = new THREE.Scene()
  const field = new THREE.Group()
  scene.add(field)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setClearColor(0x56722f)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = THREE.PCFShadowMap
  const camera = new THREE.PerspectiveCamera(18, 1, .5, 65)
  const sky = new THREE.HemisphereLight(0xe4f6ff, 0xdbbed9, 1.63)
  const sun = new THREE.DirectionalLight(0xffefcf, 2.38)
  const rim = new THREE.DirectionalLight(0xfff0cc, .68)
  rim.position.set(2, 1, -5)
  sun.position.set(-7, 12.6, 5.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: .5, far: 31 })
  sun.shadow.normalBias = .018
  sun.shadow.bias = -.00025
  sun.shadow.radius = 2
  scene.add(sky, sun, rim)
  const routes = [0, LAST_Z].flatMap(file => [routeBadge('daci', file), routeBadge('romani', file)])
  field.add(createTerrain(), createGrid(), ...routes.map(route => route.badge))

  const figures = new Map<string, THREE.Group>()
  const shadow = contactShadow()
  const units = initialState().pieces.map((piece, index) => {
    const unit = createUnit(piece.side, piece.commander, index)
    const { figure } = unit
    figure.add(shadow.clone())
    figures.set(piece.id, figure)
    field.add(figure)
    return unit
  })

  const ring = new THREE.Group()
  for (const [inner, outer, color, opacity] of [[.38,.55,0xffac00,.44],[.423,.475,0xffd600,1],[.435,.46,0xfffee1,1]]) {
    const geometry = new THREE.RingGeometry(inner, outer, 56).rotateX(-Math.PI / 2)
    const band = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent:true, opacity, depthWrite:false }))
    band.renderOrder = ring.children.length + 2
    ring.add(band)
  }

  const highlights = new THREE.Group()
  const types = { move: target(0x54f7ed, .49), attack: target(0xff3d39, .55), swap: target(0xffc43d, .52) }
  const pointer = target(0xffffff, .18)
  const previous = target(0xffe491, .13)
  pointer.visible = previous.visible = false
  field.add(ring, highlights, pointer, previous)
  let portrait = false
  let side: Side = 'daci'
  let active: THREE.Group[] = []
  let dirty = true
  let movement: ((now: number) => void) | null = null
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduced.addEventListener('change', () => {
    renderer.shadowMap.needsUpdate = true
    dirty = true
  })

  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    const ratio = w / h
    portrait = ratio < .91
    field.rotation.y = (portrait ? Math.PI / 2 : 0) + (side === 'romani' ? Math.PI : 0)
    for (const figure of figures.values()) {
      figure.rotation.set(portrait ? -.12 : 0, -field.rotation.y, 0, 'YXZ')
      figure.scale.x = (side === 'romani' ? -1 : 1) * figure.scale.y
    }

    const elevation = THREE.MathUtils.degToRad(portrait ? 57 : THREE.MathUtils.clamp(49 - (ratio - 1.6) * 18, 44, 56))
    const distance = portrait ? 54 : 39
    // Allow room for the HUD and for the heads of pieces on the back rank.
    const short = h <= 490 || w <= 750
    const top = short ? 67 : Math.max(100, h * .133)
    const bottom = portrait && w <= 610 ? 107 : short ? 57 : Math.max(85, h * .115)
    const available = Math.max(.54, 1 - (top + bottom) / h)
    const depth = portrait ? LAST_X + 1 : LAST_Z + 1
    const width = portrait ? 9.91 : 15.92
    const height = Math.max((depth * Math.sin(elevation) + .64) / available, width / ratio)
    const offset = (bottom - top) / h * height * .5 / Math.sin(elevation) + (portrait ? .175 : .105)
    camera.position.set(0, distance * Math.sin(elevation), distance * Math.cos(elevation) + offset)
    camera.lookAt(0, 0, offset)
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / (2 * distance)))
    camera.aspect = ratio
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    field.updateMatrixWorld()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt(4200000 / (w*h))))
    renderer.setSize(w, h, false)
    renderer.shadowMap.needsUpdate = true
    dirty = true
  }
  window.addEventListener('resize', resize)
  resize()

  function setSide(player: Side) {
    side = player
    resize()
  }

  function place(group: THREE.Object3D, cell: Cell, y = floor + .01) {
    group.position.set(cell.x - centerX, y, centerZ - cell.z)
  }

  function scale(figure: THREE.Group, size: number) {
    figure.scale.set(side === 'romani' ? -size : size, size, size)
  }

  function show(state: State, selected: string | null, moves: Move[], last?: Cell) {
    // A restart replaces the in-flight animation with a fresh position.
    movement = null
    renderer.shadowMap.needsUpdate = true
    for (const route of routes) {
      const owner = state.raceFile === route.file ? 'daci' : 'romani'
      route.badge.visible = state.variant === 'race' && owner === route.side
    }
    const layout = positions(state)
    active = []
    for (const [id, figure] of figures) {
      const position = layout.get(id)
      figure.visible = !!position
      if (position) {
        scale(figure, position.prisoner ? prisonerSize : troopSize)
        place(figure, position.cell, position.prisoner ? .014 : .016)
        if (!position.prisoner) {
          active.push(figure)
        }
      }
    }
    const unit = state.pieces.find(p => p.id === selected)
    ring.visible = !!unit
    if (unit) {
      place(ring, unit, .08)
    }
    previous.visible = !!last
    if (last) {
      place(previous, last)
    }
    highlights.clear()
    const destinations = new Set<number>()
    for (const move of moves) {
      // Several cohorts can attack the same square.
      const cell = move.x + move.z * (LAST_X + 1)
      if (destinations.has(cell)) {
        continue
      }
      destinations.add(cell)
      const other = state.pieces.find(p => p.x === move.x && p.z === move.z)
      const marker = (!other ? types.move : other.side === state.turn ? types.swap : types.attack).clone()
      place(marker, move, .09)
      highlights.add(marker)
    }
    dirty = true
  }

  const ray = new THREE.Raycaster()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  function pick(clientX: number, clientY: number, moves: Move[]): Cell | null {
    const ndc = new THREE.Vector2(clientX / canvas.clientWidth * 2 - 1, 1 - clientY / canvas.clientHeight * 2)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(active).find(entry => entry.object instanceof THREE.Mesh && entry.object.geometry !== shadow.geometry)
    const point = field.worldToLocal(ray.ray.intersectPlane(ground, new THREE.Vector3())!)
    const x = Math.round(point.x + centerX)
    const z = Math.round(centerZ - point.z)
    if (hit) {
      const figure = hit.object.parent!
      // Keep the square behind a tall helmet reachable on crowded ranks.
      const occupied = active.some(unit => unit.position.x === x - centerX && unit.position.z === centerZ - z)
      const destination = moves.some(m => m.x === x && m.z === z)
      const centered = Math.abs(point.x + centerX - x) < .31 && Math.abs(centerZ - point.z - z) < .29
      if ((!occupied && !destination) || !centered) {
        return { x: figure.position.x + centerX, z: centerZ - figure.position.z }
      }
    }
    return isWalkable(x, z) ? { x, z } : null
  }

  function hover(cell: Cell | null) {
    pointer.visible = !!cell
    if (cell) {
      place(pointer, cell, .092)
    }
    dirty = true
  }

  function animate(before: State, move: Move, after: State): Promise<void> {
    const start = performance.now()
    const old = positions(before)
    const next = positions(after)
    const swap = before.pieces.some(piece => piece.side === before.turn && piece.x === move.x && piece.z === move.z)
    const changes = [...old].flatMap(([id, from]) => {
      const to = next.get(id)
      const dx = (to?.cell.x ?? from.cell.x) - from.cell.x
      const dz = (to?.cell.z ?? from.cell.z) - from.cell.z
      if (to && dx === 0 && dz === 0) {
        return []
      }
      const transfer = to && from.prisoner !== to.prisoner
      const distance = Math.hypot(dx, dz)
      const bend = swap && distance && !from.prisoner ? .421 / distance : 0
      const lift = transfer ? 1.44 : distance > 1.5 && !swap ? 1.24 : .27
      return [{ figure: figures.get(id)!, from, to, dx, dz, bend, lift, transfer }]
    })
    const duration = reduced.matches ? 1 : changes.some(c => c.transfer) ? 665 : stepDuration
    ring.visible = previous.visible = pointer.visible = false
    highlights.clear()
    return new Promise(resolve => {
      movement = now => {
        const t = THREE.MathUtils.clamp((now - start) / duration, 0, 1)
        for (const { figure, from, to, dx, dz, bend, lift, transfer } of changes) {
          const progress = transfer ? Math.max(0, (t - .22) / .78) : Math.min(1, t * duration / Math.min(stepDuration, duration))
          const step = progress * progress * (3 - 2 * progress)
          const arc = Math.sin(progress * Math.PI)
          const x = from.cell.x + dx * step - dz * arc * bend
          const z = from.cell.z + dz * step + dx * arc * bend
          const origin = from.prisoner ? prisonerSize : troopSize
          const size = !to ? 0 : to.prisoner ? prisonerSize : troopSize
          scale(figure, THREE.MathUtils.lerp(origin, size, step))
          place(figure, { x, z }, .016 + arc * lift)
        }
        if (t >= 1) {
          movement = null
          resolve()
        }
      }
    })
  }

  let lastFrame = 0
  renderer.setAnimationLoop(now => {
    if (!dirty && !movement && (reduced.matches || now - lastFrame < 40)) {
      return
    }
    lastFrame = now
    dirty = false
    const seconds = reduced.matches ? null : now / 1000
    updateTerrain(seconds ?? 0)
    ring.scale.setScalar(1 + .026 * Math.sin((seconds ?? 0) / .32))
    for (const unit of units) {
      if (unit.figure.visible) {
        unit.updateIdle(seconds)
      }
    }
    if (movement || !reduced.matches) {
      renderer.shadowMap.needsUpdate = true
    }
    movement?.(now)
    renderer.render(scene, camera)
  })

  return { show, pick, hover, animate, setSide, isPortrait: () => portrait }
}
