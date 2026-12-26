export type Side = 'daci' | 'romani'
export type Move = { id: string; x: number; z: number }
export type Piece = Move & { side: Side; commander: boolean }
export type State = {
  pieces: Piece[]
  turn: Side
  ply: number
  winner: Side | 'draw' | null
  reason: 'standard' | 'commander' | 'draw' | null
  history: string[]
}

export const LAST_X = 8
export const LAST_Z = 4
export const RIVER_X = 4
export const STANDARD_Z = 2
export const PLY_LIMIT = 100
const REPETITIONS = 3
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const ADJACENT = [...STRAIGHT, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const

export function initialState(): State {
  const positions = [[1, 2], [2, 0], [2, 4], [3, 2]] as const
  const sides = ['daci', 'romani'] as const
  const pieces = sides.flatMap(side => positions.map(([x, z], index) => ({
    id: `${side}-${index}`,
    side,
    commander: index === 0,
    x: side === 'daci' ? x : LAST_X - x,
    z,
  })))

  return { pieces, turn: 'daci', ply: 0, winner: null, reason: null, history: [] }
}

export function isWalkable(x: number, z: number): boolean {
  return Number.isInteger(x) && Number.isInteger(z)
    && x >= 0 && x <= LAST_X && z >= 0 && z <= LAST_Z
    && (x !== RIVER_X || z % 2 === 0)
}

export function atStandard(side: Side, { x, z }: Pick<Move, 'x' | 'z'>): boolean {
  return z === STANDARD_Z && x === (side === 'daci' ? 0 : LAST_X)
}

export function opponent(side: Side): Side {
  return side === 'daci' ? 'romani' : 'daci'
}

function occupant(state: State, x: number, z: number): Piece | undefined {
  return state.pieces.find(piece => piece.x === x && piece.z === z)
}

function movesForPiece(state: State, piece: Piece): Move[] {
  const moves: Move[] = []
  const directions = piece.commander ? ADJACENT : STRAIGHT
  for (const [dx, dz] of directions) {
    const x = piece.x + dx
    const z = piece.z + dz
    if (!isWalkable(x, z)) {
      continue
    }

    const target = occupant(state, x, z)
    if (!target || target.side !== piece.side || piece.commander) {
      moves.push({ id: piece.id, x, z })
    }

    if (!piece.commander && !target && isWalkable(x + dx, z + dz) && !occupant(state, x + dx, z + dz)) {
      moves.push({ id: piece.id, x: x + dx, z: z + dz })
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

// Soldiers of the same side are interchangeable when checking repetition.
function positionKey(state: State): string {
  const pieces = state.pieces.map(p => `${p.side[0]}${p.commander ? 'C' : 'S'}${p.x}${p.z}`)
  return state.turn + pieces.sort().join('')
}

export function play(state: State, move: Move): State {
  const piece = state.pieces.find(p => p.id === move.id)
  if (state.winner || !piece || piece.side !== state.turn
    || !movesForPiece(state, piece).some(m => m.x === move.x && m.z === move.z)) {
    throw new Error('Illegal move')
  }

  const target = occupant(state, move.x, move.z)
  const capture = target && target.side !== piece.side
  const pieces = state.pieces.filter(p => !capture || p !== target).map(p => {
    if (p === piece) {
      return { ...p, x: move.x, z: move.z }
    }
    if (p === target) {
      return { ...p, x: piece.x, z: piece.z }
    }
    return p
  })

  const next: State = {
    pieces,
    turn: opponent(state.turn),
    ply: state.ply + 1,
    winner: null,
    reason: null,
    // A captured piece cannot return, so older positions cannot recur.
    history: capture ? [] : [...state.history, positionKey(state)],
  }

  if (atStandard(next.turn, move)) {
    return { ...next, winner: state.turn, reason: 'standard' }
  }
  if (capture && target.commander) {
    return { ...next, winner: state.turn, reason: 'commander' }
  }

  const key = positionKey(next)
  if (next.ply >= PLY_LIMIT || next.history.filter(old => old === key).length >= REPETITIONS - 1
    || !next.pieces.some(p => p.side === next.turn && movesForPiece(next, p).length)) {
    return { ...next, winner: 'draw', reason: 'draw' }
  }
  return next
}
