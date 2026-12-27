import assert from 'node:assert/strict'
import test from 'node:test'
import { initialState, legalMoves, play, type State } from '../src/game/rules'
import { chooseMove } from '../src/game/ai'

function place(state: State, id: string, x: number, z: number) {
  Object.assign(state.pieces.find(p => p.id === id)!, { x, z })
}

test('All difficulty levels return a legal move without changing the state', () => {
  for (const variant of ['battle', 'race'] as const) {
    const state = initialState(variant)
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const move = chooseMove(state, difficulty)
      assert.ok(move)
      assert.doesNotThrow(() => play(state, move))
    }
    assert.deepEqual(state, initialState(variant))
  }
})

function exposedCommander(): State {
  const state = initialState()
  place(state, 'daci-0', 11, 4)
  place(state, 'daci-1', 11, 3)
  return state
}

for (const difficulty of ['normal', 'hard'] as const) {
  test(`${difficulty} captures an exposed commander and stops when the game ends`, () => {
    const state = exposedCommander()
    const next = play(state, chooseMove(state, difficulty)!)
    assert.equal(next.winner, 'daci')
    assert.equal(next.reason, 'commander')
    assert.equal(chooseMove(next, difficulty), null)
  })

  test(`${difficulty} protects its commander from an immediate loss`, () => {
    const state = exposedCommander()
    state.turn = 'romani'
    const next = play(state, chooseMove(state, difficulty)!)
    assert.ok(legalMoves(next).every(m => play(next, m).winner !== 'daci'))
  })
}

function racePosition(file: 0 | 8) {
  const state = initialState('race', 'daci', file)
  for (const piece of state.pieces) {
    piece.x = 13 - piece.x
  }
  place(state, 'romani-1', 2, 4)
  place(state, 'daci-1', 4, 4)
  return state
}

test('The last soldier heads to the chosen side bridge, even when the middle is closer', () => {
  for (const file of [0, 8] as const) {
    const state = racePosition(file)
    const move = chooseMove(state, 'normal')!
    assert.equal(move.id, 'daci-1')
    assert.equal(move.z, file === 0 ? 3 : 5)
  }
})

test('All difficulties occupy the last citadel square when the commander is at the gate', () => {
  const state = racePosition(0)
  place(state, 'daci-1', 12, 2)
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const next = play(state, chooseMove(state, difficulty)!)
    assert.equal(next.winner, 'daci')
    assert.equal(next.reason, 'occupation')
  }
})

test('A protected column takes the bridge as a cohort', () => {
  const state = initialState()
  place(state, 'daci-1', 6, 4)
  place(state, 'daci-2', 5, 4)
  place(state, 'daci-3', 4, 4)
  place(state, 'romani-1', 7, 4)
  const move = chooseMove(state, 'normal')!
  assert.deepEqual(move.cohort, ['daci-2', 'daci-3'])
  assert.equal(play(state, move).prisoners[0].id, 'romani-1')
})

test('The commander goes to the enemy gate to free a prisoner', () => {
  const state = racePosition(0)
  state.variant = 'battle'
  const prisoner = state.pieces.find(p => p.id === 'daci-1')!
  state.prisoners.push(prisoner)
  state.pieces = state.pieces.filter(piece => piece !== prisoner)
  place(state, 'daci-0', 11, 4)
  const next = play(state, chooseMove(state, 'normal')!)
  assert.equal(next.prisoners.length, 0)
  assert.ok(next.pieces.some(p => p.id === 'daci-1' && p.x === 3 && p.z === 0))
})

for (const variant of ['race', 'battle'] as const) {
  test(`Normal opponents complete a ${variant} match without cycling on a bridge`, () => {
    let state = initialState(variant)
    const history: State[] = []
    while (!state.winner && state.ply < 250) {
      const move = chooseMove(state, 'normal', history.slice(-16))
      assert.ok(move)
      history.push(state)
      state = play(state, move)
    }
    assert.ok(state.winner)
  })
}
