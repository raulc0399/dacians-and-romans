import { atStandard, LAST_X, legalMoves, opponent, play, STANDARD_Z } from './rules'
import type { Move, Piece, State } from './rules'

export type Difficulty = 'easy' | 'normal' | 'hard'
const SETTINGS = {
  normal: { depth: 3, milliseconds: 200 },
  hard: { depth: 6, milliseconds: 850 },
}
const WIN = 10_000
const SOLDIER = 100
const ADVANCE = 10
const THREAT = 35
const EASY_VARIATION = 45

// Reward advancing on the enemy standard, especially a threat just one move away.
function progress(piece: Piece, destination: Move): number {
  const horizontal = piece.side === 'daci' ? LAST_X - destination.x : destination.x
  const vertical = Math.abs(STANDARD_Z - destination.z)
  const distance = piece.commander
    ? Math.max(horizontal, vertical)
    : Math.ceil(horizontal / 2) + Math.ceil(vertical / 2)
  return 60 - distance * ADVANCE + (distance === 1 ? THREAT : 0)
}

function evaluate(state: State): number {
  let score = 0
  for (const piece of state.pieces) {
    const value = (piece.commander ? 0 : SOLDIER) + progress(piece, piece)
    score += piece.side === state.turn ? value : -value
  }
  return score
}

function orderedMoves(state: State): Move[] {
  return legalMoves(state).map(move => {
    const piece = state.pieces.find(p => p.id === move.id)!
    const target = state.pieces.find(p => p.x === move.x && p.z === move.z)
    let score = progress(piece, move) - progress(piece, piece)
    if (atStandard(opponent(state.turn), move)) {
      score = WIN
    } else if (target && target.side !== state.turn) {
      score += target.commander ? WIN : SOLDIER
    }
    return { move, score }
  }).sort((a, b) => b.score - a.score).map(entry => entry.move)
}

// Negamax expresses minimax from the side to move. A null result means the
// time budget expired; discard that entire depth instead of favoring early moves.
function search(state: State, depth: number, alpha: number, beta: number, deadline: number): number | null {
  if (state.winner) {
    return state.winner === 'draw' ? 0 : -WIN + state.ply
  }
  if (depth === 0) {
    return evaluate(state)
  }
  if (performance.now() >= deadline) {
    return null
  }

  for (const move of orderedMoves(state)) {
    const result = search(play(state, move), depth - 1, -beta, -alpha, deadline)
    if (result === null) {
      return null
    }
    alpha = Math.max(alpha, -result)
    if (alpha >= beta) {
      break
    }
  }
  return alpha
}

export function chooseMove(state: State, difficulty: Difficulty): Move | null {
  const moves = orderedMoves(state)
  if (moves.length === 0) {
    return null
  }

  // The easy opponent occasionally favors a different promising attack.
  if (difficulty === 'easy') {
    const choices = moves.map(move => {
      const next = play(state, move)
      const score = next.winner === state.turn ? WIN : next.winner ? 0 : -evaluate(next)
      return { move, score: score + Math.random() * EASY_VARIATION }
    })
    return choices.sort((a, b) => b.score - a.score)[0].move
  }

  const settings = SETTINGS[difficulty]
  const deadline = performance.now() + settings.milliseconds
  let best = moves[0]
  for (let depth = 1; depth <= settings.depth; depth++) {
    let candidate = best
    let score = -Infinity
    for (const move of moves) {
      const result = search(play(state, move), depth - 1, -Infinity, -score, deadline)
      if (result === null) {
        return best
      }
      if (-result > score) {
        score = -result
        candidate = move
      }
    }

    best = candidate
    if (score > WIN / 2) {
      break
    }
    moves.splice(moves.indexOf(best), 1)
    moves.unshift(best)
  }
  return best
}
