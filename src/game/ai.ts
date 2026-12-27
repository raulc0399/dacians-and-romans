import { isCitadel, isGate, isWalkable, LAST_X, LAST_Z, legalMoves, opponent, playLegalMove } from './rules'
import type { Move, Side, State } from './rules'

export type Difficulty = 'easy' | 'normal' | 'hard'
const SETTINGS = {
  normal: { depth: 3, milliseconds: 200 },
  hard: { depth: 6, milliseconds: 850 },
}
const WIN = 10_000
const SOLDIER = 300
const ADVANCE = 10
const COMMANDER_ADVANCE = 6
const OCCUPATION = 40
const EASY_VARIATION = 14
const REPEAT_COST = 35
const OBSTACLE_COST = 4
const CELL_COUNT = (LAST_X + 1) * (LAST_Z + 1)

function index(cell: Pick<Move, 'x' | 'z'>) {
  return cell.x * (LAST_Z + 1) + cell.z
}

// Search backwards from each goal. Use legalMoves to respect one-way citadels,
// commander jumps and the assigned crossing without duplicating movement rules.
function distances(state: State, side: Side, commander: boolean) {
  const incoming: number[][] = Array.from({ length: CELL_COUNT }, () => [])
  const distance = Array<number>(CELL_COUNT).fill(Infinity)
  const pending: number[] = []
  const enemy = opponent(side)
  const goal = commander ? isGate : isCitadel
  for (let x = 0; x <= LAST_X; x++) {
    for (let z = 0; z <= LAST_Z; z++) {
      if (!isWalkable(x, z)) {
        continue
      }
      const piece = { id: 'route', x, z, commander, side }
      const cell = index(piece)
      if (goal(enemy, x, z)) {
        distance[cell] = 0
        pending.push(cell)
      }
      for (const move of legalMoves({ ...state, turn: side, pieces: [piece] })) {
        incoming[index(move)].push(cell)
      }
    }
  }
  // Avoid congested bridges and aim for vacant citadel squares in the race.
  const obstacles = new Set(state.pieces
    .filter(piece => piece.side === enemy || (state.variant === 'race' && goal(enemy, piece.x, piece.z)))
    .map(index))
  for (const cell of pending) {
    const cost = distance[cell] + 1 + (obstacles.has(cell) ? OBSTACLE_COST : 0)
    for (const from of incoming[cell]) {
      if (distance[from] > cost) {
        distance[from] = cost
        pending.push(from)
      }
    }
  }
  return distance
}

function planRoutes(state: State) {
  const routes = new Map<string, number[]>()
  for (const side of ['daci', 'romani'] as const) {
    const soldier = distances(state, side, false)
    const commander = distances(state, side, true)
    for (const piece of [...state.pieces, ...state.prisoners]) {
      if (piece.side === side) {
        routes.set(piece.id, piece.commander ? commander : soldier)
      }
    }
  }
  return routes
}

function evaluate(state: State, routes: Map<string, number[]>): number {
  let score = 0
  for (const piece of state.pieces) {
    const distance = routes.get(piece.id)![index(piece)]
    let value = piece.commander ? -distance * COMMANDER_ADVANCE : SOLDIER - distance * ADVANCE
    if (!piece.commander && distance === 0) {
      value += OCCUPATION
    }
    if (state.variant === 'race') {
      // Clear home squares early instead of deliberately blocking the other army.
      if (isCitadel(piece.side, piece.x, piece.z)) {
        value -= 12
      }
      if (isGate(piece.side, piece.x, piece.z)) {
        value -= 8
      }
    }
    if (!piece.commander && state.variant === 'battle') {
      // Neighbours protect soldiers from lone commanders and enable captures.
      for (const ally of state.pieces) {
        if (ally.side === piece.side && ally !== piece && Math.abs(ally.x - piece.x) <= 1 && Math.abs(ally.z - piece.z) <= 1) {
          value += 3
        }
      }
    }
    score += piece.side === state.turn ? value : -value
  }
  return score
}

function orderedMoves(state: State, routes: Map<string, number[]>): Move[] {
  return legalMoves(state).map(move => {
    const piece = state.pieces.find(p => p.id === move.id)!
    const target = state.pieces.find(p => p.x === move.x && p.z === move.z)
    const route = routes.get(piece.id)!
    let score = route[index(piece)] - route[index(move)]
    if (target && target.side !== state.turn) {
      score += target.commander ? WIN : SOLDIER
    } else if (route[index(move)] === 0) {
      score += OCCUPATION
    }
    return { move, score }
  }).sort((a, b) => b.score - a.score).map(entry => entry.move)
}

// Compare our formation alone so a moving opponent cannot keep us in a loop.
function formation(state: State, side: Side) {
  return state.pieces.filter(p => p.side === side)
    .map(p => index(p) + (p.commander ? CELL_COUNT : 0)).sort().join(',')
}

type Search = { routes: Map<string, number[]>; deadline: number }

// Negamax expresses minimax from the side to move. A null result means the
// time budget expired; discard that entire depth instead of favoring early moves.
function search(state: State, depth: number, alpha: number, beta: number, context: Search): number | null {
  if (state.winner) {
    return state.winner === state.turn ? WIN + depth : -WIN - depth
  }
  if (depth === 0) {
    return evaluate(state, context.routes)
  }
  if (performance.now() >= context.deadline) {
    return null
  }

  const moves = orderedMoves(state, context.routes)
  if (moves.length === 0) {
    return 0
  }
  for (const move of moves) {
    const next = playLegalMove(state, move)
    const score = continuation(state.turn, next, depth - 1, alpha, beta, context)
    if (score === null) {
      return null
    }
    alpha = Math.max(alpha, score)
    if (alpha >= beta) {
      break
    }
  }
  return alpha
}

// If the opponent is blocked, play passes straight back to the same side.
function continuation(side: Side, next: State, depth: number, alpha: number, beta: number, context: Search) {
  if (side === next.turn) {
    return search(next, depth, alpha, beta, context)
  }
  const score = search(next, depth, -beta, -alpha, context)
  return score === null ? null : -score
}

export function chooseMove(state: State, difficulty: Difficulty, history: readonly State[] = []): Move | null {
  if (state.winner) {
    return null
  }
  const routes = planRoutes(state)
  const moves = orderedMoves(state, routes)
  if (moves.length === 0) {
    return null
  }

  const previous = history.map(past => formation(past, state.turn))
  const choices = moves.map(move => {
    const next = playLegalMove(state, move)
    const position = formation(next, state.turn)
    const repeats = previous.filter(key => key === position).length
    const noise = difficulty === 'easy' ? Math.random() * EASY_VARIATION : 0
    return { move, next, adjustment: noise - repeats * REPEAT_COST }
  })
  const win = choices.find(choice => choice.next.winner === state.turn)
  if (win) {
    return win.move
  }

  const settings = difficulty === 'easy' ? { depth: 1, milliseconds: 0 } : SETTINGS[difficulty]
  const context = { routes, deadline: performance.now() + settings.milliseconds }
  let best = choices[0]
  for (let depth = 1; depth <= settings.depth; depth++) {
    let candidate = best
    let score = -Infinity
    for (const choice of choices) {
      const result = continuation(state.turn, choice.next, depth - 1, score - choice.adjustment, Infinity, context)
      if (result === null) {
        return best.move
      }
      if (result + choice.adjustment > score) {
        score = result + choice.adjustment
        candidate = choice
      }
    }

    best = candidate
    if (score > WIN / 2) {
      break
    }
    choices.splice(choices.indexOf(best), 1)
    choices.unshift(best)
  }
  return best.move
}
