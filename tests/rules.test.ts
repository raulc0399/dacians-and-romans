import assert from 'node:assert/strict'
import test from 'node:test'
import { initialState, isWalkable, legalMoves, play } from '../src/game/rules'
import type { State } from '../src/game/rules'

function move(state: State, id: string, x: number, z: number): State {
  return play(state, { id, x, z })
}

test('Both armies start with mirrored positions and one commander', () => {
  const state = initialState()
  assert.equal(state.turn, 'daci')
  assert.equal(state.pieces.length, 8)
  const daci = state.pieces.filter(p => p.side === 'daci')
  const romani = state.pieces.filter(p => p.side === 'romani')
  assert.deepEqual(daci.map(p => [p.x, p.z, p.commander]), [
    [1, 2, true], [2, 0, false], [2, 4, false], [3, 2, false],
  ])
  assert.deepEqual(romani.map(p => [8 - p.x, p.z, p.commander]), daci.map(p => [p.x, p.z, p.commander]))
})

test('Only the bridge and the two fords cross the river', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(z => isWalkable(4, z)), [true, false, true, false, true])
  for (const [x, z] of [[-1, 0], [9, 0], [2, -1], [1, 5], [1.5, 1]]) {
    assert.equal(isWalkable(x, z), false)
  }

  const state = initialState()
  state.pieces.find(p => p.id === 'daci-3')!.z = 1
  assert.throws(() => move(state, 'daci-3', 5, 1))
})

test('Soldiers move straight and sprint only through and onto empty squares', () => {
  const state = initialState()
  assert.throws(() => move(state, 'daci-1', 3, 1))
  assert.throws(() => move(state, 'daci-3', 1, 2))
  assert.throws(() => move(state, 'daci-3', 5, 2))
  assert.throws(() => move(state, 'romani-1', 6, 0))
  assert.throws(() => move(state, 'unknown', 0, 0))

  const next = move(state, 'daci-1', 4, 0)
  assert.equal(next.ply, 1)
  assert.equal(next.turn, 'romani')
  assert.equal(next.pieces.find(p => p.id === 'daci-1')!.x, 4)
  assert.deepEqual(state, initialState())
})

test('Commanders can move diagonally or exchange places with an adjacent soldier', () => {
  const state = initialState()
  state.pieces.find(p => p.id === 'daci-0')!.x = 2
  assert.ok(legalMoves(state).some(m => m.id === 'daci-0' && m.x === 1 && m.z === 1))
  assert.throws(() => move(state, 'daci-0', 2, 4))
  assert.throws(() => move(state, 'daci-3', 2, 2))

  const next = move(state, 'daci-0', 3, 2)
  assert.equal(next.pieces.find(p => p.id === 'daci-0')!.x, 3)
  assert.equal(next.pieces.find(p => p.id === 'daci-3')!.x, 2)
  assert.equal(next.pieces.length, 8)
})

test('Capturing a soldier removes it, capturing a commander ends the game', () => {
  const start = initialState()
  start.pieces.find(p => p.id === 'daci-0')!.x = 2
  let state = move(start, 'daci-3', 4, 2)
  state = move(state, 'romani-3', 4, 2)
  assert.equal(state.pieces.length, 7)
  assert.equal(state.winner, null)
  state = move(state, 'daci-0', 3, 2)
  state = move(state, 'romani-3', 3, 2)
  assert.equal(state.winner, 'romani')
  assert.equal(state.reason, 'commander')
  assert.deepEqual(legalMoves(state), [])
  assert.throws(() => move(state, 'daci-1', 2, 0))
})

test('Reaching the enemy standard wins even by capture on the last ply', () => {
  const state = initialState()
  state.ply = 99
  const attacker = state.pieces.find(p => p.id === 'daci-1')!
  attacker.x = 8
  attacker.z = 1
  state.pieces.find(p => p.id === 'romani-3')!.x = 8
  const next = move(state, 'daci-1', 8, 2)
  assert.equal(next.winner, 'daci')
  assert.equal(next.reason, 'standard')
  assert.equal(next.pieces.length, 7)
})

test('A repeated position draws on its third occurrence even if soldier IDs change', () => {
  let state = initialState()
  for (let n = 0; n < 2; n++) {
    state = move(state, 'daci-0', 2, 1)
    state = move(state, 'romani-0', 6, 1)
    state = move(state, 'daci-0', 1, 2)
    state = move(state, 'romani-0', 7, 2)
    if (n === 0) {
      assert.equal(state.winner, null)
      const a = state.pieces.find(p => p.id === 'daci-1')!
      const b = state.pieces.find(p => p.id === 'daci-2')!
      ;[a.id, b.id] = [b.id, a.id]
    }
  }
  assert.equal(state.winner, 'draw')
})

test('A game without a winner ends at 100 plies or when no move remains', () => {
  const state = initialState()
  state.ply = 99
  assert.equal(move(state, 'daci-0', 2, 1).winner, 'draw')
  state.ply = 0
  state.pieces = state.pieces.filter(p => p.side === 'daci')
  assert.equal(move(state, 'daci-0', 2, 1).winner, 'draw')
})
