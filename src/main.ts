import './style.css'
import { createBoard, type Cell } from './board'
import { coordinate, initialState, isCitadel, isFortification, isGate, isWalkable, LAST_X, LAST_Z, legalMoves, opponent, play, type Move, type Piece, type Side, type State, type Variant } from './game/rules'
import type { Difficulty } from './game/ai'
import Opponent from './opponent.worker?worker&inline'
import { tap, toggleSound } from './effects'

const byId = (id: string) => document.getElementById(id)!
const canvas = byId('board') as HTMLCanvasElement
const undo = byId('undo-move') as HTMLButtonElement
const settings = byId('settings') as HTMLDialogElement
const opening = byId('opening') as HTMLDialogElement
const choice = byId('choice') as HTMLDialogElement
const guide = byId('guide') as HTMLDialogElement
const record = byId('record') as HTMLDialogElement
const result = byId('result') as HTMLDialogElement
const setup = byId('setup') as HTMLFormElement
const message = byId('message')
const names = { daci: 'Dacii', romani: 'Romanii' }
const historyLimit = 16

if (!canvas.getContext('webgl2', { antialias: true, alpha: false })) {
  document.querySelector('main')!.textContent = 'Jocul necesită WebGL 2. Activează accelerarea grafică în browser și reîncarcă pagina.'
  throw new Error('WebGL 2 unavailable')
}
const board = createBoard(canvas)
const history: { before: State; move: Move }[] = []
let state = initialState()
let started = false
let playerOne: Side = 'daci'
let computer: Side | null = null
let level: Difficulty = 'normal'
let selected: string | null = null
let options: Move[] = []
let animating = false
let worker: Worker | null = null
let focus: Cell = state.pieces[0]
let blocked = false

function same(a: Cell, b: Cell) {
  return a.x === b.x && a.z === b.z
}

function interactive() {
  return started && !animating && !state.winner && !blocked && state.turn !== computer
}

function captureLabel(move: Move) {
  if (!move.cohort) {
    return 'Captură cu sprijin'
  }
  const size = move.cohort.length + 1
  return (size === 2 ? 'Cohorta mică' : 'Cohorta mare') + ' · ' + size + ' soldați'
}

function describe(cell: Cell) {
  const piece = state.pieces.find(p => same(p, cell))
  const moves = options.filter(move => same(move, cell))
  if (piece && moves.length) {
    if (piece.side === state.turn) {
      return maneuver(state.pieces.find(p => p.id === selected)!, piece)
    }
    if (moves.length > 1) {
      return 'Alege tipul capturii'
    }
    return moves[0].cohort ? captureLabel(moves[0]) : 'Capturează piesa'
  }
  if (piece) {
    const unit = piece.commander ? 'Comandant' : 'Soldat'
    return unit + (piece.side === 'daci' ? ' dac' : ' roman')
  }
  if (moves.length) {
    return 'Mută aici'
  }
  const { x, z } = cell
  for (const side of ['daci', 'romani'] as const) {
    if (isGate(side, x, z)) {
      return side === 'daci' ? 'Poarta dacilor' : 'Poarta romanilor'
    }
    if (isCitadel(side, x, z)) {
      return side === 'daci' ? 'Cetatea dacică' : 'Cetatea romană'
    }
    if (isFortification(side, x, z)) {
      return side === 'daci' ? 'Fortificația lui Burebista' : 'Fortificația lui Cezar'
    }
  }
  return 'Căsuță liberă'
}

function maneuver(from: Cell, to: Cell) {
  return Math.max(Math.abs(from.x - to.x), Math.abs(from.z - to.z)) === 1 ? 'Manevra mică' : 'Manevra mare'
}

function status() {
  if (!started) {
    return 'Cucerește cetatea adversă'
  }
  if (state.winner) {
    return names[state.winner] + ' au câștigat! ' + state.score + '–0'
  }
  if (blocked) {
    return 'Ambele armate sunt blocate'
  }
  if (state.turn === computer) {
    return 'Calculatorul gândește…'
  }
  if (!selected) {
    const last = history.at(-1)
    if (last?.before.turn === state.turn) {
      return names[state.turn] + ' mută din nou'
    }
    const turn = computer ? 'Alege o piesă' : names[state.turn] + ' la mutare'
    if (state.variant === 'race') {
      const file = state.turn === 'daci' ? state.raceFile : LAST_Z - state.raceFile
      return turn + ' · Podul ' + (file === 0 ? 'a' : 'i')
    }
    return turn
  }
  if (!options.length) {
    return 'Piesă blocată. Alege altă piesă.'
  }
  return 'Alege un pătrățel luminat'
}

function refresh() {
  const legal = legalMoves(state)
  blocked = !state.winner && !legal.length
  options = legal.filter(move => move.id === selected)
  const prior = history.at(-1)
  const moved = prior?.before.pieces.find(p => p.id === prior.move.id)
  board.show(state, selected, options, moved)
  board.hover(null)
  canvas.style.cursor = 'default'
  for (const side of ['daci', 'romani'] as const) {
    if (started) {
      const label = computer ? (side === computer ? 'Calculator' : 'Tu') : (side === playerOne ? 'Jucător 1' : 'Jucător 2')
      const arrived = state.pieces.filter(p => p.side === side && isCitadel(opponent(side), p.x, p.z)).length
      byId(side + '-name').textContent = label + ' · ' + arrived + '/5'
    }
    byId(side).classList.toggle('active', started && (state.winner ?? state.turn) === side)
  }
  if (started) {
    byId('turn').textContent = 'Tura ' + (state.ply + (state.winner ? 0 : 1))
  }
  message.textContent = status()
  undo.disabled = animating || !history.some(past => past.before.turn !== computer)
  byId('moves').hidden = !history.length
  for (const { cell, button } of squares) {
    button.setAttribute('aria-label', coordinate(cell) + ' · ' + describe(cell))
    button.disabled = !interactive()
  }
}

function showResult() {
  if (!state.winner) {
    return
  }
  byId('outcome').textContent = names[state.winner] + ' au câștigat!'
  byId('score').textContent = state.score + '–0'
  byId('reason').textContent = state.reason === 'occupation' ? 'Toți soldații sunt în cetatea adversă, iar comandantul este la poartă.'
    : state.reason === 'commander' ? 'Comandantul advers a fost capturat.'
    : 'Toți soldații adversarului au fost luați prizonieri.'
  if (!settings.open && !opening.open) {
    result.showModal()
  }
}

function notation(before: State, move: Move, after: State) {
  const from = before.pieces.find(p => p.id === move.id)!
  const target = before.pieces.find(p => same(p, move))
  const prefix = (p: Piece) => (p.commander ? 'C.' : 'S.') + (p.side === 'daci' ? 'D.' : 'R.')
  const capture = target && target.side !== from.side
  const destination = capture ? ' X ' + prefix(target) : ' — '
  let text = prefix(from) + coordinate(from) + destination + coordinate(move)
  if (move.cohort) {
    text += ' · ' + captureLabel(move)
  } else if (target && !capture) {
    text += ' · ' + maneuver(from, move)
  }
  for (const piece of after.pieces) {
    if (!before.pieces.some(p => p.id === piece.id) || (capture && piece.id === target.id)) {
      text += ' · Dromihete ' + prefix(piece) + coordinate(piece)
    }
  }
  if (before.turn === after.turn) {
    text += ' · ' + names[after.turn] + ' mută din nou'
  }
  return text
}

byId('moves').onclick = () => {
  const daci = state.prisoners.filter(p => p.side === 'daci').length
  byId('prisoners').textContent = 'Prizonieri daci ' + daci + ' · Prizonieri romani ' + (state.prisoners.length - daci)
  const log = byId('notation')
  log.replaceChildren(...history.map(({ before, move }, index) => {
    const item = document.createElement('li')
    item.textContent = notation(before, move, history[index + 1]?.before ?? state)
    return item
  }))
  record.showModal()
  log.scrollTop = log.scrollHeight
}

async function commit(move: Move) {
  const before = state
  const next = play(before, move)
  animating = true
  undo.disabled = true
  selected = null
  tap('select')
  await board.animate(before, move, next)
  if (state !== before) {
    return
  }
  animating = false
  history.push({ before, move })
  state = next
  tap(before.pieces.some(p => p.side !== before.turn && same(p, move)) ? 'capture' : 'move')
  refresh()
  if (state.winner) {
    showResult()
  } else if (state.turn === computer && !blocked) {
    requestReply()
  }
}

function requestReply() {
  const position = state
  const start = performance.now()
  const reply = new Opponent()
  worker = reply
  reply.onmessage = ({ data }: MessageEvent<Move | null>) => {
    reply.terminate()
    if (worker !== reply || !data) {
      return
    }
    window.setTimeout(() => {
      if (worker === reply && state === position) {
        worker = null
        void commit(data)
      }
    }, Math.max(0, 550 - (performance.now() - start)))
  }
  worker.postMessage({ state, level, history: history.slice(-historyLimit).map(entry => entry.before) })
}

function select(cell: Cell | null) {
  if (!started) {
    settings.showModal()
    return
  }
  if (!interactive()) {
    return
  }
  const matches = cell ? options.filter(option => same(option, cell)) : []
  if (matches.length > 1) {
    byId('choices').replaceChildren(...matches.map(move => {
      const button = document.createElement('button')
      button.className = 'plaque'
      button.textContent = captureLabel(move)
      button.onclick = () => {
        choice.close()
        void commit(move)
      }
      return button
    }))
    choice.showModal()
    return
  }
  if (matches.length) {
    void commit(matches[0])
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

function newGame(side: Side) {
  worker?.terminate()
  worker = null
  history.length = 0
  const form = new FormData(setup)
  playerOne = firstWins ? side : opponent(side)
  computer = form.get('mode') === 'solo' ? opponent(playerOne) : null
  level = form.get('level') as Difficulty
  state = initialState(form.get('variant') as Variant, side, form.get('route') === 'a' ? 0 : 8)
  started = true
  animating = false
  selected = null
  const keyboardSide = computer ? playerOne : side
  focus = state.pieces.find(p => p.side === keyboardSide && p.commander)!
  opening.close()
  byId('new').querySelector('span')!.textContent = 'Joc nou'
  document.querySelector('header')!.classList.toggle('flipped', playerOne === 'romani')
  board.setSide(playerOne)
  refresh()
  canvas.focus()
  if (computer === state.turn) {
    requestReply()
  }
}

undo.onclick = () => {
  worker?.terminate()
  worker = null
  // In solo play undo the reply and the human move as one decision.
  do {
    state = history.pop()!.before
  } while (state.turn === computer && history.length > 0)
  selected = null
  refresh()
  tap('move')
}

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
  board.hover(cell)
  const canAct = cell && (options.some(m => same(m, cell)) || state.pieces.some(p => same(p, cell) && p.side === state.turn))
  canvas.style.cursor = canAct ? 'pointer' : 'default'
  message.textContent = cell ? coordinate(cell) + ' · ' + describe(cell) : status()
}
canvas.onpointerleave = () => {
  board.hover(null)
  message.textContent = status()
}
canvas.onkeydown = e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    select(focus)
    return
  }
  if (!interactive()) {
    return
  }
  const directions: Record<string, [number, number]> = { ArrowRight: [1,0], ArrowLeft: [-1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }
  if (e.key === 'Escape') {
    selected = null
    refresh()
  } else if (Object.hasOwn(directions, e.key)) {
    e.preventDefault()
    const [dx, dz] = directions[e.key]
    const step = board.isPortrait() ? [-dz, -dx] : [dx, -dz]
    const sign = playerOne === 'daci' ? 1 : -1
    for (let n = 1; n <= Math.max(LAST_X, LAST_Z); n++) {
      const next = { x: focus.x + sign * n * step[0], z: focus.z + sign * n * step[1] }
      if (isWalkable(next.x, next.z)) {
        focus = next
        break
      }
    }
    board.hover(focus)
    message.textContent = coordinate(focus) + ' · ' + describe(focus)
  }
}

setup.onchange = () => {
  const form = new FormData(setup)
  byId('difficulty').hidden = form.get('mode') === 'local'
  byId('route').hidden = form.get('variant') !== 'race'
}

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const aim = byId('aim')
const firstToken = byId('first-token')
const token = byId('token')
const throwButton = byId('throw')
const prompt = byId('prompt')
let firstScore: number | null = null
let firstWins = false

function resetThrows() {
  firstScore = null
  firstToken.hidden = true
  token.textContent = '1'
  token.style.left = ''
  const solo = new FormData(setup).get('mode') === 'solo'
  byId('first').textContent = solo ? 'Tu' : 'Jucătorul 1'
  byId('second').textContent = solo ? 'Calculator' : 'Jucătorul 2'
}

function beginThrows() {
  result.close()
  settings.close()
  resetThrows()
  byId('side').hidden = true
  byId('begin').hidden = true
  throwButton.hidden = false
  prompt.textContent = reduced.matches ? 'Atinge centrul porții aurii sau folosește butonul pentru o aruncare automată.'
    : 'Aruncă atunci când jetonul trece prin centrul porții aurii.'
  aim.classList.add('aiming')
  opening.showModal()
  throwButton.focus()
}

// 100% is the centre of the gate. Equal precision means both players throw again.
function precision(position: number) {
  return Math.round(100 - Math.abs(position - .5) * 200)
}

function throwToken(position: number) {
  if (throwButton.hidden) {
    return
  }
  tap('move')
  const solo = new FormData(setup).get('mode') === 'solo'
  if (firstScore === null) {
    firstScore = precision(position)
    firstToken.hidden = false
    firstToken.style.left = (position * 100) + '%'
    token.textContent = '2'
    byId('first').textContent += ' · ' + firstScore + '%'
    if (!solo) {
      prompt.textContent = 'Jucătorul 2, țintește poarta.'
      return
    }
  }

  const secondPosition = solo ? Math.random() : position
  const secondScore = precision(secondPosition)
  byId('second').textContent += ' · ' + secondScore + '%'
  if (firstScore === secondScore) {
    prompt.textContent = 'Egalitate la ' + firstScore + '%! Repetați aruncările în aceeași ordine.'
    resetThrows()
    return
  }

  firstWins = firstScore > secondScore
  aim.classList.remove('aiming')
  token.style.left = (secondPosition * 100) + '%'
  throwButton.hidden = true
  if (solo && !firstWins) {
    const army = Math.random() < .5 ? 'daci' : 'romani'
    prompt.textContent = 'Calculatorul a ales ' + (army === 'daci' ? 'dacii' : 'romanii') + ' și mută primul.'
    const begin = byId('begin')
    begin.hidden = false
    begin.onclick = () => newGame(army)
    begin.focus()
  } else {
    prompt.textContent = (solo ? 'Ai câștigat' : 'Jucătorul ' + (firstWins ? '1' : '2') + ' a câștigat') + ' aruncarea. Alege armata și mută primul.'
    byId('side').hidden = false
    byId('pick-daci').focus()
  }
}

throwButton.onclick = () => {
  const bounds = aim.getBoundingClientRect()
  const marker = token.getBoundingClientRect()
  throwToken(reduced.matches ? Math.random() : (marker.left + marker.width / 2 - bounds.left) / bounds.width)
}
aim.onclick = e => {
  if (reduced.matches) {
    const bounds = aim.getBoundingClientRect()
    throwToken((e.clientX - bounds.left) / bounds.width)
  } else {
    throwButton.click()
  }
}
byId('pick-daci').onclick = () => newGame('daci')
byId('pick-romani').onclick = () => newGame('romani')
setup.onsubmit = e => {
  e.preventDefault()
  beginThrows()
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
byId('again').onclick = beginThrows
byId('change').onclick = () => {
  result.close()
  settings.showModal()
}
for (const button of document.querySelectorAll<HTMLButtonElement>('.close,.dismiss')) {
  button.onclick = () => button.closest('dialog')!.close()
}
refresh()
