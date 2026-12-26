import * as THREE from 'three'
import { createTerrain, updateTerrain } from './terrain'
import { createUnit } from './units'
import { initialState, isWalkable, LAST_X, LAST_Z, RIVER_X as centerX, STANDARD_Z as centerZ, type Move, type State, type Side } from './game/rules'

export type Cell = Pick<Move, 'x' | 'z'>
const floor = 0.035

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
  const frame = tileFrame(1, .011)
  const gold = new THREE.MeshBasicMaterial({ color: 0xffeda0, transparent: true, opacity: .65, depthWrite: false })
  for (let x = 0; x <= LAST_X; x++) {
    for (let z = 0; z <= LAST_Z; z++) {
      if (isWalkable(x, z)) {
        const cell = new THREE.Mesh(frame, gold)
        cell.position.set(x - centerX, floor, z - centerZ)
        grid.add(cell)
      }
    }
  }
  return grid
}

function standard(side: Side) {
  const group = new THREE.Group()
  const bronze = new THREE.MeshStandardMaterial({ color: 0xffba39, roughness: .4 })
  const team = new THREE.MeshStandardMaterial({ color: side === 'daci' ? 0x00676e : 0xb01622 })
  const sign = side === 'daci' ? -1 : 1
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.022, .035, 1.15, 8), bronze)
  post.position.y = .575
  const tip = new THREE.Mesh(new THREE.OctahedronGeometry(.075), bronze)
  tip.scale.y = 1.6
  tip.position.y = 1.17
  const flag = new THREE.Mesh(new THREE.BoxGeometry(.47, .32, .045), team)
  flag.position.set(.235, .91, 0)
  const diamond = new THREE.Mesh(new THREE.BoxGeometry(.134, .134, .055), bronze)
  diamond.position.copy(flag.position)
  diamond.rotation.z = Math.PI / 4
  const pole = new THREE.Group().add(post, tip, flag, diamond)
  pole.position.set(sign * .26, 0, -.22)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.36, .42, .082, 8), bronze)
  base.position.y = .023
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .02, 8), team)
  top.position.y = .064
  const seal = new THREE.Mesh(new THREE.OctahedronGeometry(.15), bronze)
  seal.scale.y = .3
  seal.position.y = .08
  group.add(pole, base, top, seal)
  group.position.x = sign * centerX
  group.traverse(child => { child.castShadow = true })
  return { group, pole, sign }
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
  sun.position.set(-5, 9, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: .5, far: 26 })
  sun.shadow.normalBias = .018
  sun.shadow.bias = -.00025
  sun.shadow.radius = 2
  scene.add(sky, sun, rim)
  const standards = [standard('daci'), standard('romani')]
  field.add(createTerrain(), createGrid(), ...standards.map(s => s.group))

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
    field.rotation.y = portrait ? Math.PI / 2 : 0
    for (const { pole, sign } of standards) {
      pole.rotation.y = portrait ? Math.PI / 2 : sign < 0 ? -.3 : Math.PI + .3
    }
    for (const figure of figures.values()) {
      figure.rotation.y = -field.rotation.y
      figure.scale.setScalar(portrait ? .9 : 1)
    }

    const elevation = THREE.MathUtils.degToRad(portrait ? 56 : Math.max(35, 41 - (ratio - 1.7) * 13))
    // Narrow phones stack the move hint above the buttons.
    const stacked = portrait && w <= 610 && h < 755
    const height = portrait ? Math.max(stacked ? 12.9 : 10.9, 6.4 / ratio) : Math.max(5.85, 11.1 / ratio)
    const offset = stacked ? .12 : portrait ? -.42 : -.34
    const distance = portrait ? 36 : 22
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

  function place(group: THREE.Object3D, cell: Cell, y = floor + .01) {
    group.position.set(cell.x - centerX, y, cell.z - centerZ)
  }

  function show(state: State, selected: string | null, moves: Move[], last?: Cell) {
    // A restart replaces the in-flight animation with a fresh position.
    movement = null
    renderer.shadowMap.needsUpdate = true
    for (const [id, figure] of figures) {
      const piece = state.pieces.find(p => p.id === id)
      figure.visible = !!piece
      figure.scale.setScalar(portrait ? .9 : 1)
      if (piece) {
        place(figure, piece, 0)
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
    for (const move of moves) {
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
    const visible = [...figures.values()].filter(unit => unit.visible)
    const hit = ray.intersectObjects(visible).find(entry => entry.object instanceof THREE.Mesh && entry.object.geometry !== shadow.geometry)
    const point = field.worldToLocal(ray.ray.intersectPlane(ground, new THREE.Vector3())!)
    const x = Math.round(point.x + centerX)
    const z = Math.round(point.z + centerZ)
    if (hit) {
      const figure = hit.object.parent!
      // Keep the square behind a tall helmet reachable on crowded ranks.
      const occupied = visible.some(unit => unit.position.x === x - centerX && unit.position.z === z - centerZ)
      const destination = moves.some(m => m.x === x && m.z === z)
      if (!occupied && !destination) {
        return { x: figure.position.x + centerX, z: figure.position.z + centerZ }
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

  function animate(before: State, move: Move): Promise<void> {
    const from = before.pieces.find(p => p.id === move.id)!
    const unit = figures.get(move.id)!
    const target = before.pieces.find(p => p.x === move.x && p.z === move.z)
    const start = performance.now()
    const duration = reduced.matches ? 1 : target ? 400 : 330
    ring.visible = previous.visible = pointer.visible = false
    highlights.clear()
    return new Promise(resolve => {
      movement = now => {
        const t = THREE.MathUtils.clamp((now - start) / duration, 0, 1)
        const step = t * t * (3 - 2 * t)
        const height = Math.sin(t * Math.PI)
        const dx = (move.x - from.x) * step
        const dz = (move.z - from.z) * step
        place(unit, { x: from.x + dx, z: from.z + dz }, height * .32)
        if (target) {
          const other = figures.get(target.id)!
          if (target.side === from.side) {
            place(other, { x: target.x - dx, z: target.z - dz }, 0)
            other.position.x -= (move.z - from.z) * height * .42
            other.position.z += (move.x - from.x) * height * .42
          } else {
            other.scale.setScalar(Math.min(portrait ? .9 : 1, 1.8 * (1 - t)))
          }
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

  return { show, pick, hover, animate, isPortrait: () => portrait }
}
