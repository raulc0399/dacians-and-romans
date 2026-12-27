import assert from 'node:assert/strict'
import test from 'node:test'
import {
  coordinate, initialState, isCitadel, isFortification, isGate, isWalkable, legalMoves, play,
} from '../src/game/rules'
import type { Move, Piece, Side, State } from '../src/game/rules'

function square(name: string) {
  return { x: 14 - Number(name.slice(1)), z: 'abcdefghi'.indexOf(name[0]) }
}

// Positions use the manual's notation. The first square in each army is its commander.
function position(daci: string[], romani: string[], turn: Side = 'daci'): State {
  const state = initialState('battle', turn)
  state.pieces = state.pieces.filter(piece => {
    const army = piece.side === 'daci' ? daci : romani
    const name = army[Number(piece.id.split('-')[1])]
    if (!name) {
      return false
    }
    Object.assign(piece, square(name))
    return true
  })
  return state
}

function at(state: State, name: string): Piece {
  const piece = state.pieces.find(p => coordinate(p) === name)
  assert.ok(piece, `Missing piece at ${name}`)
  return piece
}

function destinations(state: State, name: string): string[] {
  const piece = at(state, name)
  return legalMoves(state).filter(move => move.id === piece.id).map(coordinate).sort()
}

function move(state: State, from: string, to: string, followers?: string[]): State {
  const action: Move = { id: at(state, from).id, ...square(to) }
  if (followers) {
    action.cohort = followers.map(name => at(state, name).id)
  }
  return play(state, action)
}

test('Fig. 1 places both armies at their own gates and citadels', () => {
  const state = initialState('race', 'romani', 8)
  assert.equal(state.turn, 'romani')
  assert.equal(state.variant, 'race')
  assert.equal(state.raceFile, 8)
  assert.deepEqual(state.pieces.map(coordinate), [
    'e13', 'c14', 'd14', 'e14', 'f14', 'g14', 'e2', 'c1', 'd1', 'e1', 'f1', 'g1',
  ])
  for (const piece of state.pieces) {
    assert.ok((piece.commander ? isGate : isCitadel)(piece.side, piece.x, piece.z))
  }
  assert.throws(() => move(state, 'e13', 'e12'))
  assert.deepEqual(state.prisoners, [])
})

test('Fig. 1 and the board photo give 78 playable squares, including all of ranks 5 and 10', () => {
  const files = [...'abcdefghi']
  const rows = Array.from({ length: 14 }, (_, x) => files.filter((_, z) => isWalkable(x, z)).join(''))
  assert.deepEqual(rows, [
    'bcdefg', 'acdefg', 'acdefg', 'acdefg', 'abcdefghi', 'aei', 'aei',
    'aei', 'aei', 'abcdefghi', 'cdefgi', 'cdefgi', 'cdefgi', 'cdefgh',
  ])
  for (const [x, z] of [[-1, 0], [14, 0], [4, -1], [4, 9], [1.5, 2]]) {
    assert.equal(isWalkable(x, z), false)
  }
  for (const side of ['daci', 'romani'] as const) {
    const fort = rows.flatMap((_, x) => files.filter((_, z) => isFortification(side, x, z))
      .map(file => file + (14 - x)))
    assert.deepEqual(fort, side === 'daci' ? ['b14', 'a13', 'a12', 'a11'] : ['i4', 'i3', 'i2', 'h1'])
  }
})

test('Fig. 3 soldiers move in eight directions, one square at a time', () => {
  const state = position(['e13', 'e11'], ['e2', 'e10'])
  assert.deepEqual(destinations(state, 'e11'), ['d10', 'd11', 'd12', 'e12', 'f10', 'f11', 'f12'])
  assert.throws(() => move(state, 'e11', 'c11'))
  assert.throws(() => move(state, 'e11', 'e10'))
  const next = move(state, 'e11', 'd10')
  assert.equal(next.ply, 1)
  assert.equal(next.turn, 'romani')
  assert.equal(at(next, 'd10').id, at(state, 'e11').id)
  assert.deepEqual(state, position(['e13', 'e11'], ['e2', 'e10']))
})

test('Citadel side exits lead through the curved fortifications and cannot be used to return', () => {
  let state = move(initialState(), 'c14', 'b14')
  state = move(state, 'g1', 'h1')
  assert.throws(() => move(state, 'b14', 'c14'))
  state = move(state, 'b14', 'a13')
  assert.throws(() => move(state, 'h1', 'g1'))
  state = move(state, 'h1', 'i2')
  assert.equal(at(state, 'a13').side, 'daci')
  assert.equal(at(state, 'i2').side, 'romani')
  assert.throws(() => move(position(['c13', 'i5'], ['e2']), 'i5', 'i4'))
  assert.throws(() => move(position(['b10', 'c13'], ['e2']), 'c13', 'd14'))
})

test('Fig. 4 commanders jump over a soldier but never over a commander or a missing square', () => {
  const state = position(['e11', 'f12'], ['d11', 'f11'])
  assert.ok(destinations(state, 'e11').includes('g13'))
  assert.ok(destinations(state, 'e11').includes('g11'))
  assert.throws(() => move(state, 'e11', 'c11'))
  assert.throws(() => move(position(['c10'], ['e2']), 'c10', 'a8'))
  assert.throws(() => move(position(['c13'], ['e2']), 'c13', 'b14'))
  assert.throws(() => move(position(['b10'], ['e2']), 'b10', 'a11'))
  assert.throws(() => move(position(['d2'], ['e2']), 'd2', 'd1'))
  assert.throws(() => move(initialState(), 'e13', 'e14'))
})

test('Both maneuvers swap a commander with a soldier, the large one needs a free middle square', () => {
  for (const name of ['f12', 'g13']) {
    const state = position(['e11', name], ['e2'])
    const next = move(state, 'e11', name)
    assert.equal(at(next, name).commander, true)
    assert.equal(at(next, 'e11').commander, false)
    assert.equal(next.ply, 1)
    assert.equal(next.prisoners.length, 0)
  }
  assert.throws(() => move(position(['e11', 'f12', 'g13'], ['e2']), 'e11', 'g13'))
})

test('The race assigns opposite lateral bridges and lets each commander also use the middle', () => {
  const crossing = position(['e10', 'a10', 'i10', 'd10'], ['e5', 'a5', 'i5', 'd5'])
  for (const raceFile of [0, 8] as const) {
    for (const turn of ['daci', 'romani'] as const) {
      const state: State = { ...crossing, turn, variant: 'race', raceFile }
      const [bank, first] = turn === 'daci' ? [10, 9] : [5, 6]
      const own = (turn === 'daci') === (raceFile === 0) ? 'a' : 'i'
      for (const file of ['a', 'i']) {
        assert.equal(destinations(state, file + bank).includes(file + first), file === own)
        assert.ok(destinations({ ...state, variant: 'battle' }, file + bank).includes(file + first))
      }
      assert.ok(destinations(state, 'e' + bank).includes('e' + first))
      assert.throws(() => move(state, 'd' + bank, 'e' + first))
      assert.ok(destinations({ ...state, variant: 'battle' }, 'd' + bank).includes('e' + first))
    }
  }
})

test('The race allows jumps but excludes captures, cohorts and swaps', () => {
  const state = position(['e11', 'f12', 'd11', 'd12'], ['e2', 'd10', 'f11'])
  state.variant = 'race'
  assert.throws(() => move(state, 'e11', 'f11'))
  assert.throws(() => move(state, 'e11', 'f12'))
  assert.throws(() => move(state, 'd11', 'd10', ['d12']))
  assert.ok(destinations(state, 'e11').includes('g11'))
})

test('Figs. 5 and 6 let either supporting soldier take the enemy using an edge or corner', () => {
  for (const pair of [['f10', 'f11'], ['e10', 'f11'], ['d10', 'f11'], ['d12', 'f10'], ['d11', 'f11']]) {
    const state = position(['e13', ...pair], ['e2', 'e11', 'c1'])
    for (const soldier of pair) {
      const next = move(state, soldier, 'e11')
      assert.equal(at(next, 'e11').id, at(state, soldier).id)
      assert.deepEqual(next.prisoners, [at(state, 'e11')])
      assert.equal(next.winner, null)
      assert.equal(state.prisoners.length, 0)
    }
  }
})

test('A commander may capture an isolated soldier but not one beside a defender', () => {
  const state = position(['e11'], ['e2', 'f11', 'c1'])
  assert.equal(move(state, 'e11', 'f11').prisoners.length, 1)
  assert.throws(() => move(position(['e11'], ['e2', 'f11', 'g11']), 'e11', 'f11'))
  assert.throws(() => move(position(['e11'], ['g11', 'f11']), 'e11', 'f11'))
})

test('Fig. 7 requires a commander supported by a soldier next to the opposing commander', () => {
  const state = position(['d3', 'c5', 'e3'], ['c2', 'g1'], 'romani')
  for (const destination of ['c4', 'd2', 'e2']) {
    const threatened = move(state, 'c2', destination)
    const next = move(threatened, 'd3', destination)
    assert.equal(next.winner, 'daci')
    assert.equal(next.reason, 'commander')
    assert.equal(next.score, 1)
    assert.equal(next.prisoners.length, 0)
    assert.deepEqual(legalMoves(next), [])
    assert.throws(() => move(next, 'g1', 'g2'))
  }
  // Neither c5 nor e3 borders c3, so the adjacent-soldier rule takes precedence.
  assert.throws(() => move(move(state, 'c2', 'c3'), 'd3', 'c3'))
  assert.throws(() => move(move(state, 'c2', 'c4'), 'c5', 'c4'))
})

test('Figs. 8–10 allow frontal, diagonal and lateral cohorts, never backwards', () => {
  for (const [back, front, target] of [['e9', 'e8', 'e7'], ['d5', 'e4', 'f3'], ['d5', 'e5', 'f5']]) {
    const state = position(['e13', back, front], ['e2', target, 'g1'])
    assert.throws(() => move(state, front, target))
    const next = move(state, front, target, [back])
    assert.equal(at(next, front).id, at(state, back).id)
    assert.equal(at(next, target).id, at(state, front).id)
    assert.deepEqual(next.prisoners, [at(state, target)])
  }
  const state = position(['e13', 'e7', 'e8'], ['e2', 'e9'])
  assert.throws(() => move(state, 'e8', 'e9', ['e7']))
})

test('Fig. 11 offers several cohort sizes and captures only one soldier inside the citadel', () => {
  const state = position(['e13', 'c1', 'd1', 'e1'], ['e2', 'f1', 'g1'])
  const small = move(state, 'e1', 'f1', ['d1'])
  assert.equal(at(small, 'c1').id, at(state, 'c1').id)
  const large = move(state, 'e1', 'f1', ['d1', 'c1'])
  assert.deepEqual(large.pieces.map(coordinate), ['e13', 'd1', 'e1', 'f1', 'e2', 'g1'])
  assert.equal(large.prisoners.length, 1)
  assert.ok(destinations(large, 'g1').includes('h1'))
  assert.throws(() => move(state, 'e1', 'f1', ['c1', 'd1']))
  assert.throws(() => move(state, 'c1', 'c2'))
})

test('A normal supported attack can coexist with a cohort, but occupants of the enemy citadel are safe', () => {
  const state = position(['e13', 'e12', 'e11', 'd11'], ['e2', 'e10', 'g1'])
  assert.equal(move(state, 'e11', 'e10').prisoners.length, 1)
  assert.equal(move(state, 'e11', 'e10', ['e12']).prisoners.length, 1)
  const occupied = position(['e13', 'd14', 'c14', 'd13'], ['e2', 'e14'])
  assert.throws(() => move(occupied, 'd14', 'e14'))
  assert.throws(() => move(occupied, 'd14', 'e14', ['c14']))
})

test('Capturing the last enemy soldier wins by one point', () => {
  const state = position(['e13', 'd11', 'f11'], ['e2', 'e11'])
  const next = move(state, 'd11', 'e11')
  assert.equal(next.winner, 'daci')
  assert.equal(next.reason, 'soldiers')
  assert.equal(next.score, 1)
})

test('Dromihete returns one prisoner at i4 and another only after the previous soldier arrives', () => {
  const state = position(['c11', 'c12'], ['e12', 'c14', 'd14', 'e14'], 'romani')
  state.prisoners = initialState().pieces.filter(p => p.id === 'romani-4' || p.id === 'romani-5')
  const first = move(state, 'e12', 'e13')
  assert.equal(at(first, 'i4').id, 'romani-4')
  assert.equal(first.prisoners.length, 1)
  assert.equal(first.turn, 'daci')
  assert.equal(first.winner, null)

  const waiting = move(first, 'c11', 'd11')
  const advancing = move(waiting, 'i4', 'i5')
  assert.equal(advancing.prisoners.length, 1)
  const arrived = move(advancing, 'd11', 'c11')
  Object.assign(at(arrived, 'i5'), square('f13'))
  const second = move(arrived, 'f13', 'f14')
  assert.equal(at(second, 'i4').id, 'romani-5')
  assert.equal(second.prisoners.length, 0)
  assert.equal(second.winner, null)
})

test('Dromihete returns Dacians at a11 only once all free soldiers arrive and their commander is at e2', () => {
  const state = position(['e3', 'c1', 'd1', 'e1', 'f2'], ['e12', 'c13'])
  state.prisoners = initialState().pieces.filter(p => p.id === 'daci-5')
  assert.equal(move(state, 'f2', 'f1').prisoners.length, 1)
  let next = move(state, 'e3', 'e2')
  assert.equal(next.prisoners.length, 1)
  next = move(next, 'c13', 'd13')
  next = move(next, 'f2', 'f1')
  assert.equal(at(next, 'a11').id, 'daci-5')
  assert.equal(next.prisoners.length, 0)
})

test('Occupation requires all five soldiers and the commander at the gate and scores held prisoners', () => {
  for (const variant of ['race', 'battle'] as const) {
    const state = position(['e3', 'c1', 'd1', 'e1', 'f1', 'g1'], ['e13', 'd13', 'c11', 'g11'])
    state.variant = variant
    state.ply = 145
    if (variant === 'battle') {
      state.prisoners = initialState().pieces.filter(p => p.id === 'romani-4' || p.id === 'romani-5')
    }
    const next = move(state, 'e3', 'e2')
    assert.equal(next.winner, 'daci')
    assert.equal(next.reason, 'occupation')
    assert.equal(next.score, variant === 'battle' ? 3 : 1)
  }
})

test('A blocked army automatically passes only if its opponent can still move', () => {
  const state = position(['e10', 'e7', 'e6'], ['e8', 'c14', 'd14', 'e14', 'f14', 'g14'])
  const next = move(state, 'e10', 'e9')
  assert.equal(next.turn, 'daci')
  assert.equal(next.winner, null)
  assert.ok(legalMoves(next).length > 0)
})
