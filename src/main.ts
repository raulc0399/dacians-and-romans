import './style.css'
import { createBoard, type Cell } from './board'
import { atStandard, initialState, isWalkable, LAST_X, LAST_Z, legalMoves, opponent, play, PLY_LIMIT, type Move, type Side, type State } from './game/rules'
import type { Difficulty } from './game/ai'
import Opponent from './opponent.worker?worker&inline'
import { tap, toggleSound } from './effects'

const byId = (id: string) => document.getElementById(id)!
const canvas = byId('board') as HTMLCanvasElement
const undo = byId('undo-move') as HTMLButtonElement
const settings = byId('settings') as HTMLDialogElement
const guide = byId('guide') as HTMLDialogElement
const result = byId('result') as HTMLDialogElement
const setup = byId('setup') as HTMLFormElement
const message = byId('message')
const names = { daci: 'Dacii', romani: 'Romanii' }

if (!canvas.getContext('webgl2', { antialias: true, alpha: false })) {
  document.querySelector('main')!.textContent = 'Jocul necesită WebGL 2. Activează accelerarea grafică în browser și reîncarcă pagina.'
  throw new Error('WebGL 2 unavailable')
}
const board = createBoard(canvas)
const history: State[] = []
let state = initialState()
let computer: Side | null = 'romani'
let level: Difficulty = 'normal'
let selected: string | null = 'daci-3'
let options: Move[] = []
let animating = false
let worker: Worker | null = null
let focus: Cell = { x: 3, z: 2 }

function same(a: Cell, b: Cell) {
  return a.x === b.x && a.z === b.z
}

function interactive() {
  return !animating && !state.winner && state.turn !== computer
}

function describe(cell: Cell) {
  const piece = state.pieces.find(p => same(p, cell))
  const target = options.some(move => same(move, cell))
  if (piece && target) {
    return piece.side === state.turn ? 'Schimbă locurile' : 'Capturează piesa'
  }
  if (piece) {
    const unit = piece.commander ? 'Comandant' : 'Soldat'
    return unit + (piece.side === 'daci' ? ' dac' : ' roman')
  }
  if (atStandard('daci', cell) || atStandard('romani', cell)) {
    return 'Steag'
  }
  return target ? 'Mută aici' : 'Căsuță liberă'
}

function status() {
  if (state.winner) {
    return state.winner === 'draw' ? 'Remiză' : names[state.winner] + ' au câștigat!'
  }
  if (state.turn === computer) {
    return 'Calculatorul gândește…'
  }
  if (!selected) {
    return computer ? 'Alege o piesă' : names[state.turn] + ' la mutare'
  }
  if (!options.length) {
    return 'Piesă blocată. Alege altă piesă.'
  }
  return 'Alege o căsuță luminată'
}

function refresh() {
  options = legalMoves(state).filter(move => move.id === selected)
  const prior = history.at(-1)
  const moved = prior?.pieces.find(p => state.pieces.some(next => next.id === p.id && !same(next, p)))
  board.show(state, selected, options, moved)
  board.hover(null)
  canvas.style.cursor = 'default'
  for (const side of ['daci', 'romani'] as const) {
    const label = computer ? (side === computer ? 'Calculator' : 'Tu') : (side === 'daci' ? 'Jucător 1' : 'Jucător 2')
    byId(side + '-name').textContent = label
    byId(side).classList.toggle('active', state.winner ? state.winner === side : state.turn === side)
  }
  byId('turn').textContent = 'Tura ' + (state.ply + (state.winner ? 0 : 1))
  message.textContent = status()
  undo.disabled = animating || !history.some(past => past.turn !== computer)
  for (const { cell, button } of squares) {
    button.setAttribute('aria-label', coordinate(cell) + ' · ' + describe(cell))
    button.disabled = !interactive()
  }
}

function showResult() {
  if (!state.winner) {
    return
  }
  byId('outcome').textContent = status()
  byId('reason').textContent = state.reason === 'standard' ? 'Steagul advers a fost cucerit.'
    : state.reason === 'commander' ? 'Comandantul advers a fost capturat.'
    : state.ply >= PLY_LIMIT ? 'S-au jucat ' + PLY_LIMIT + ' de mutări.' : legalMoves({ ...state, winner: null }).length
      ? 'Poziția s-a repetat de trei ori.' : 'Nu mai există mutări legale.'
  result.showModal()
}

async function commit(move: Move) {
  const before = state
  const next = play(before, move)
  animating = true
  undo.disabled = true
  selected = null
  tap('select')
  await board.animate(before, move)
  if (state !== before) {
    return
  }
  animating = false
  history.push(before)
  state = next
  tap(next.pieces.length < before.pieces.length ? 'capture' : 'move')
  refresh()
  if (state.winner) {
    showResult()
  } else if (state.turn === computer) {
    requestReply()
  }
}

function requestReply() {
  const position = state
  const start = performance.now()
  worker = new Opponent()
  worker.onmessage = ({ data }: MessageEvent<Move>) => {
    worker?.terminate()
    worker = null
    window.setTimeout(() => {
      if (state === position) {
        void commit(data)
      }
    }, Math.max(0, 550 - (performance.now() - start)))
  }
  worker.postMessage({ state, level })
}

function select(cell: Cell | null) {
  if (!interactive()) {
    return
  }
  const move = cell && options.find(option => same(option, cell))
  if (move) {
    void commit(move)
    return
  }
  const piece = cell && state.pieces.find(p => same(p, cell))
  if (piece && piece.side === state.turn) {
    selected = selected === piece.id ? null : piece.id
    focus = piece
    tap('select')
  } else {
    selected = null
  }
  refresh()
}

function newGame() {
  worker?.terminate()
  worker = null
  history.length = 0
  state = initialState()
  animating = false
  selected = computer === 'daci' ? null : 'daci-3'
  focus = { x: 3, z: 2 }
  result.close()
  settings.close()
  refresh()
  if (computer === state.turn) {
    requestReply()
  }
}

undo.onclick = () => {
  worker?.terminate()
  worker = null
  // In solo play undo the reply and the human move as one decision.
  do {
    state = history.pop()!
  } while (state.turn === computer && history.length > 0)
  selected = null
  refresh()
  tap('move')
}

const coordinate = (cell: Cell) => String.fromCharCode(65 + cell.x) + (cell.z + 1)
const squares: { cell: Cell; button: HTMLButtonElement }[] = []
for (let x = 0; x <= LAST_X; x++) {
  for (let z = 0; z <= LAST_Z; z++) {
    if (!isWalkable(x, z)) {
      continue
    }
    const cell = { x, z }
    const button = document.createElement('button')
    button.tabIndex = -1
    button.onclick = () => select(cell)
    squares.push({ cell, button })
    byId('squares').append(button)
  }
}

canvas.onclick = e => select(board.pick(e.clientX, e.clientY, options))
canvas.onpointermove = e => {
  if (!interactive() || e.pointerType === 'touch') {
    return
  }
  const cell = board.pick(e.clientX, e.clientY, options)
  const canAct = cell && (options.some(m => same(m, cell)) || state.pieces.some(p => same(p, cell) && p.side === state.turn))
  board.hover(canAct ? cell : null)
  canvas.style.cursor = canAct ? 'pointer' : 'default'
  message.textContent = cell && canAct ? describe(cell) : status()
}
canvas.onpointerleave = () => {
  board.hover(null)
  message.textContent = status()
}
canvas.onkeydown = e => {
  if (!interactive()) {
    return
  }
  const directions: Record<string, [number, number]> = { ArrowRight: [1,0], ArrowLeft: [-1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    select(focus)
  } else if (e.key === 'Escape') {
    select(null)
  } else if (Object.hasOwn(directions, e.key)) {
    e.preventDefault()
    const [dx, dz] = directions[e.key]
    const step = board.isPortrait() ? [-dz, dx] : [dx, dz]
    for (const n of [1,2]) {
      const next = { x: focus.x + n * step[0], z: focus.z + n * step[1] }
      if (isWalkable(next.x, next.z)) {
        focus = next
        break
      }
    }
    board.hover(focus)
    message.textContent = coordinate(focus) + ' · ' + describe(focus)
  }
}

function updateMode() {
  const local = new FormData(setup).get('mode') === 'local'
  byId('difficulty').hidden = local
  byId('side').hidden = local
  byId('local-info').hidden = !local
}

setup.onchange = updateMode
setup.onsubmit = e => {
  e.preventDefault()
  const form = new FormData(setup)
  computer = form.get('mode') === 'solo' ? opponent(form.get('side') as Side) : null
  level = form.get('level') as Difficulty
  newGame()
}
byId('sound').onclick = () => {
  const enabled = toggleSound()
  const sound = byId('sound')
  sound.querySelector('use')!.setAttribute('href', enabled ? '#speaker' : '#silent')
  sound.setAttribute('aria-pressed', String(enabled))
  sound.title = enabled ? 'Oprește sunetul' : 'Pornește sunetul'
  tap('select')
}
byId('rules').onclick = () => guide.showModal()
byId('new').onclick = () => settings.showModal()
byId('again').onclick = newGame
byId('change').onclick = () => {
  result.close()
  settings.showModal()
}
for (const button of document.querySelectorAll<HTMLButtonElement>('.close,.dismiss')) {
  button.onclick = () => button.closest('dialog')!.close()
}
refresh()
