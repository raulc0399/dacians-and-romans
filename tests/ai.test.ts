import assert from 'node:assert/strict'
import test from 'node:test'
import { initialState, legalMoves, play } from '../src/game/rules'
import { chooseMove } from '../src/game/ai'

test('All difficulty levels return a legal move without changing the state', () => {
  const state = initialState()
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const move = chooseMove(state, difficulty)
    assert.ok(legalMoves(state).some(m => m.id === move?.id && m.x === move.x && m.z === move.z))
  }
  assert.deepEqual(state, initialState())
})

for (const difficulty of ['normal', 'hard'] as const) {
  test(`${difficulty} captures an exposed commander and stops when the game ends`, () => {
    const state = initialState()
    state.turn = 'romani'
    state.pieces.find(p => p.id === 'daci-0')!.x = 4
    const next = play(state, chooseMove(state, difficulty)!)
    assert.equal(next.winner, 'romani')
    assert.equal(next.reason, 'commander')
    assert.equal(chooseMove(next, difficulty), null)
  })

  test(`${difficulty} blocks a sprint to the standard`, () => {
    const state = initialState()
    state.pieces = [
      { id: 'daci-0', side: 'daci', commander: true, x: 0, z: 1 },
      { id: 'daci-1', side: 'daci', commander: false, x: 6, z: 0 },
      { id: 'romani-0', side: 'romani', commander: true, x: 8, z: 4 },
      { id: 'romani-1', side: 'romani', commander: false, x: 2, z: 2 },
    ]
    const next = play(state, chooseMove(state, difficulty)!)
    assert.equal(next.winner, null)
    assert.ok(legalMoves(next).every(m => play(next, m).winner !== 'romani'))
  })
}
