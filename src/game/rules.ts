export type Side = 'daci' | 'romani'
export type Variant = 'battle' | 'race'
type Square = { x: number; z: number }
export type Move = Square & { id: string; cohort?: string[] }
export type Piece = Square & { id: string; side: Side; commander: boolean }
export type State = {
  pieces: Piece[]
  prisoners: Piece[]
  variant: Variant
  raceFile: 0 | 8
  turn: Side
  ply: number
  winner: Side | null
  reason: 'occupation' | 'commander' | 'soldiers' | null
  score: number
}

export const LAST_X = 13
export const LAST_Z = 8
const CENTER = 4
const FILES = 'abcdefghi'
const SOLDIERS = 5
const SIDES = ['daci', 'romani'] as const
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const
const RETURN: Record<Side, Square> = { daci: { x: 3, z: 0 }, romani: { x: 10, z: 8 } }

export function initialState(variant: Variant = 'battle', turn: Side = 'daci', raceFile: 0 | 8 = 0): State {
  const pieces = SIDES.flatMap(side => {
    const x = side === 'daci' ? 0 : LAST_X
    const gate = side === 'daci' ? 1 : LAST_X - 1
    return Array.from({ length: SOLDIERS + 1 }, (_, index) => ({
      id: `${side}-${index}`,
      side,
      commander: index === 0,
      x: index === 0 ? gate : x,
      z: index === 0 ? CENTER : index + 1,
    }))
  })

  return { pieces, prisoners: [], variant, raceFile, turn, ply: 0, winner: null, reason: null, score: 0 }
}

export function coordinate({ x, z }: Square): string {
  return `${FILES[z]}${LAST_X + 1 - x}`
}

export function opponent(side: Side): Side {
  return side === 'daci' ? 'romani' : 'daci'
}

export function isCitadel(side: Side, x: number, z: number): boolean {
  return x === (side === 'daci' ? 0 : LAST_X) && z >= 2 && z <= 6
}

export function isGate(side: Side, x: number, z: number): boolean {
  return x === (side === 'daci' ? 1 : LAST_X - 1) && z === CENTER
}

export function isFortification(side: Side, x: number, z: number): boolean {
  if (side === 'daci') {
    return (x === 0 && z === 1) || (x >= 1 && x <= 3 && z === 0)
  }
  return (x === LAST_X && z === 7) || (x >= 10 && x <= 12 && z === LAST_Z)
}

function onBridge(x: number): boolean {
  return x >= 5 && x <= 8
}

export function isWalkable(x: number, z: number): boolean {
  if (!Number.isInteger(x) || !Number.isInteger(z) || x < 0 || x > LAST_X || z < 0 || z > LAST_Z) {
    return false
  }
  if (onBridge(x)) {
    return z === 0 || z === CENTER || z === LAST_Z
  }
  return x === 4 || x === 9 || (z >= 2 && z <= 6)
    || isFortification('daci', x, z) || isFortification('romani', x, z)
}

function canEnter(state: State, piece: Piece, x: number, z: number): boolean {
  if (!isWalkable(x, z)) {
    return false
  }
  const side = piece.side
  const enemy = opponent(side)
  if (state.variant === 'race' && onBridge(x)) {
    const route = side === 'daci' ? state.raceFile : LAST_Z - state.raceFile
    return z === route || (piece.commander && z === CENTER)
  }
  if (isFortification(enemy, x, z)) {
    return false
  }
  if (piece.commander) {
    return !isFortification(side, x, z) && !isCitadel(side, x, z) && !isCitadel(enemy, x, z)
  }
  if (isCitadel(enemy, piece.x, piece.z)) {
    return isCitadel(enemy, x, z)
  }
  return !isCitadel(side, x, z) || isCitadel(side, piece.x, piece.z)
}

function occupant(state: State, x: number, z: number): Piece | undefined {
  return state.pieces.find(piece => piece.x === x && piece.z === z)
}

function adjacent(a: Square, b: Square): boolean {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) === 1
}

function canCapture(state: State, attacker: Piece, target: Piece): boolean {
  if (isCitadel(attacker.side, target.x, target.z)) {
    return false
  }
  if (target.commander && !attacker.commander) {
    return false
  }
  if (attacker.commander && !target.commander) {
    // An isolated soldier has no adjacent defender of either kind.
    return !state.pieces.some(p => p.side === target.side && adjacent(p, target))
  }
  return state.pieces.some(p => p !== attacker && !p.commander && p.side === attacker.side && adjacent(p, target))
}

// Figs. 8–11. Each consecutive line of two or more soldiers is a choice.
// The leading soldier captures, and each follower advances one square.
function addCohorts(state: State, front: Piece, target: Piece, moves: Move[]) {
  const dx = target.x - front.x
  const dz = target.z - front.z
  if (target.commander || isCitadel(front.side, target.x, target.z)
    || (front.side === 'daci' ? dx < 0 : dx > 0)) {
    return
  }

  const cohort: string[] = []
  let previous = front
  while (true) {
    const follower = occupant(state, previous.x - dx, previous.z - dz)
    if (!follower || follower.side !== front.side || follower.commander
      || !canEnter(state, follower, previous.x, previous.z)) {
      return
    }
    cohort.push(follower.id)
    moves.push({ id: front.id, x: target.x, z: target.z, cohort: [...cohort] })
    previous = follower
  }
}

function movesForPiece(state: State, piece: Piece): Move[] {
  const moves: Move[] = []
  const reach = piece.commander ? 2 : 1
  for (const [dx, dz] of DIRECTIONS) {
    for (let distance = 1; distance <= reach; distance++) {
      const x = piece.x + dx * distance
      const z = piece.z + dz * distance
      if (!canEnter(state, piece, x, z)) {
        break
      }

      const target = occupant(state, x, z)
      if (!target) {
        moves.push({ id: piece.id, x, z })
        continue
      }

      if (state.variant === 'battle' && target.side !== piece.side) {
        if (canCapture(state, piece, target)) {
          moves.push({ id: piece.id, x, z })
        }
        if (!piece.commander) {
          addCohorts(state, piece, target, moves)
        }
      } else if (state.variant === 'battle' && piece.commander) {
        // A large maneuver requires an empty intervening square.
        if (distance === 1 || !occupant(state, piece.x + dx, piece.z + dz)) {
          moves.push({ id: piece.id, x, z })
        }
      }

      if (target.commander) {
        break
      }
    }
  }
  return moves
}

export function legalMoves(state: State): Move[] {
  if (state.winner) {
    return []
  }
  return state.pieces.flatMap(piece => piece.side === state.turn ? movesForPiece(state, piece) : [])
}

function hasMove(state: State, side: Side): boolean {
  return state.pieces.some(piece => piece.side === side && movesForPiece(state, piece).length > 0)
}

function finish(state: State, winner: Side, reason: NonNullable<State['reason']>) {
  state.winner = winner
  state.reason = reason
  state.score = 1
  if (reason === 'occupation') {
    state.score += state.prisoners.filter(piece => piece.side !== winner).length
  }
}

function resolveOccupation(state: State, side: Side) {
  const enemy = opponent(side)
  const army = state.pieces.filter(p => p.side === side)
  if (!army.some(p => p.commander && isGate(enemy, p.x, p.z))) {
    return
  }
  const soldiers = army.filter(piece => !piece.commander)
  if (!soldiers.length || !soldiers.every(p => isCitadel(enemy, p.x, p.z))) {
    return
  }
  if (soldiers.length === SOLDIERS) {
    finish(state, side, 'occupation')
    return
  }

  // Dromihete returns one prisoner whenever all free soldiers have arrived.
  const prisoner = state.prisoners.find(p => p.side === side)
  const { x, z } = RETURN[side]
  if (prisoner && !occupant(state, x, z)) {
    state.prisoners = state.prisoners.filter(p => p !== prisoner)
    state.pieces.push({ ...prisoner, x, z })
  }
}

// Search uses moves already produced by legalMoves, so it can skip revalidation.
export function playLegalMove(state: State, move: Move): State {
  const piece = state.pieces.find(p => p.id === move.id)!
  const target = occupant(state, move.x, move.z)
  const capture = target && target.side !== piece.side
  const pieces = state.pieces.filter(p => !capture || p !== target).map(p => {
    if (p === piece) {
      return { ...p, x: move.x, z: move.z }
    }
    if (p === target) {
      return { ...p, x: piece.x, z: piece.z }
    }
    if (move.cohort?.includes(p.id)) {
      return { ...p, x: p.x + move.x - piece.x, z: p.z + move.z - piece.z }
    }
    return p
  })

  const next: State = {
    ...state,
    pieces,
    prisoners: capture && !target.commander ? [...state.prisoners, target] : state.prisoners,
    turn: opponent(state.turn),
    ply: state.ply + 1,
  }

  if (capture && target.commander) {
    finish(next, state.turn, 'commander')
  } else if (capture && !pieces.some(p => p.side === next.turn && !p.commander)) {
    finish(next, state.turn, 'soldiers')
  } else {
    resolveOccupation(next, state.turn)
    if (capture && !next.winner) {
      resolveOccupation(next, next.turn)
    }
  }

  if (!next.winner && !hasMove(next, next.turn) && hasMove(next, state.turn)) {
    next.turn = state.turn
  }
  return next
}

function sameMove(candidate: Move, move: Move): boolean {
  const followers = candidate.cohort ?? []
  return candidate.x === move.x && candidate.z === move.z && followers.length === (move.cohort?.length ?? 0)
    && followers.every((id, index) => move.cohort?.[index] === id)
}

export function play(state: State, move: Move): State {
  const piece = state.pieces.find(p => p.id === move.id)
  if (state.winner || !piece || piece.side !== state.turn
    || !movesForPiece(state, piece).some(m => sameMove(m, move))) {
    throw new Error('Illegal move')
  }

  return playLegalMove(state, move)
}
