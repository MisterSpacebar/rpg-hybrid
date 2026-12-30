import assert from 'node:assert/strict'
import test from 'node:test'
import { orderPatch, orderState, progressPatch, retrainingPrice } from './companyOrders.js'
import { baseXp, FORMATS } from './limits.js'

const start = {
  gmUid: 'gm', memberUids: ['gm', 'pc'], format: 'local', act: 1, turn: 1,
  xpTotal: 5, bonusXp: 5, status: 'active', patronFactionId: 'free-realms', goldBalance: 7,
}
const act = (c, type, fields = {}) => ({ ...c, ...orderPatch(c, 'gm', { type, ...fields }) })
const commit = (c, number) => act(c, 'commit', { number })
const finish = c => act(act(c, 'resolve'), 'finish')

test('a PC can share a proposal with an actual target but cannot commit, resolve or advance', () => {
  const board = { hexes: { 'C2-A': {} } }
  const proposal = { type: 'propose', number: 1, objective: '  Scout  ', target: 'C2-A' }
  const patch = orderPatch(start, 'pc', proposal, board)
  assert.deepEqual(Object.keys(patch), ['orderProposal'])
  assert.equal(patch.orderProposal.objective, 'Scout')
  assert.throws(() => orderPatch(start, 'stranger', proposal, board), /membership/)
  for (const type of ['commit', 'resolve', 'finish', 'restore']) {
    assert.throws(() => orderPatch(start, 'pc', { ...proposal, type }, board), /GM/)
  }
  assert.throws(() => orderPatch(start, 'pc', proposal), /published/)
  assert.throws(() => commit(start, 8), /available/)
  assert.throws(() => act(start, 'commit', { number: 1, objective: 'x'.repeat(161) }), /160/)
  const saved = orderPatch({ ...start, ...patch }, 'gm', { ...proposal, type: 'commit' }, board)
  assert.equal(saved.orderProposal, null)
  assert.equal(saved.orderHistory[0].target, 'C2-A')
})

test('Supremacy compares against the annual maximum and cards cross Act boundaries', () => {
  let c = commit(start, 4)
  assert.ok(orderState(c).supremacy)
  c = commit(finish(c), 1)
  assert.equal(orderState(c).supremacy, false)
  c = commit(finish(c), 3)
  assert.equal(orderState(c).supremacy, false)
  assert.equal(retrainingPrice(c), 2)
  c = finish(c)
  assert.equal(c.act, 2)
  assert.equal(orderState(c).season, 'Winter')
  assert.equal(c.xpTotal, 25)
  assert.throws(() => commit(c, 4), /available/)
  c = commit(c, 5)
  assert.ok(orderState(c).supremacy)
  c = finish(c)
  assert.equal(orderState(c).year, 2)
  assert.equal(orderState(c).season, 'Spring')
  assert.ok(orderState(commit(c, 1)).supremacy)
  assert.equal(orderState(c).history.length, 4)
})

test('Develop opens once, discounts Retraining to 1 Gold and closes before advancement', () => {
  assert.throws(() => act(start, 'finish'), /phase/)
  const c = commit(start, 3)
  assert.equal(c.activeDevelopOrder, 'act-1-turn-1')
  assert.equal(retrainingPrice(c), 1)
  assert.throws(() => commit(c, 2), /phase/)
  assert.throws(() => act(c, 'finish'), /phase/)
  const resolution = act(c, 'resolve')
  assert.equal(resolution.activeDevelopOrder, null)
  assert.throws(() => act(resolution, 'resolve'), /phase/)
  const next = act(resolution, 'finish')
  assert.equal(next.xpTotal, 10)
  assert.throws(() => act(next, 'finish'), /phase/)
  assert.throws(() => commit(next, 3), /available/)
})

test('old campaigns restore only this Year, including a paid or active Develop across Acts', () => {
  const old = { ...start, act: 2, turn: 1, xpTotal: 25, retrainOrderUsed: 'act-1-turn-2' }
  assert.equal(orderState(old).legacy, 1)
  assert.throws(() => commit(old, 5), /earlier/)
  for (const numbers of [[1, 3], [1, 3, 1], [1, 2, 3], [1, 3, 9]]) {
    assert.throws(() => act(old, 'restore', { numbers }), /different/)
  }
  const restored = act(old, 'restore', { numbers: [1, 3, 2] })
  assert.equal(restored.xpTotal, 25)
  assert.equal(restored.goldBalance, 7)
  assert.equal(orderState(restored).highest, 3)
  assert.throws(() => act(restored, 'restore', { numbers: [2, 3, 1] }), /different/)
  const active = { ...start, turn: 2, activeDevelopOrder: 'act-1-turn-2', retrainOrderUsed: 'act-1-turn-2' }
  assert.throws(() => act(active, 'restore', { numbers: [3] }), /different/)
  const adopted = act(active, 'restore', { numbers: [1] })
  assert.equal(orderState(adopted).current.number, 3)
  assert.equal(adopted.retrainOrderUsed, active.retrainOrderUsed)
  assert.equal(finish(adopted).turn, 3)
})

test('GM settings cannot bypass the Order or founding requirements', () => {
  const c = { ...start, patronFactionId: null, turn: 3, xpTotal: 15 }
  const settings = progressPatch(c, { turn: 4, act: 2, status: 'completed', bonusXp: 10 })
  assert.deepEqual(settings, { patronFactionId: null, xpTotal: 20, bonusXp: 10 })
  assert.throws(() => finish(commit(act(c, 'restore', { numbers: [2, 3] }), 1)), /sponsoring/)
  assert.equal(progressPatch({ ...c, ...settings }, { bonusXp: 300 }).xpTotal, 250)
})

for (const [format, lengths] of Object.entries(FORMATS)) {
  test(`${format} plays every season through final XP and locks the completed campaign`, () => {
    let c = { ...start, format }
    const count = lengths.reduce((a, b) => a + b)
    for (let i = 0; i < count; i++) {
      assert.equal(orderState(c).index, i)
      assert.equal(orderState(c).needsSetup, false)
      c = finish(commit(c, 1 + i % 4))
      assert.equal(c.xpTotal, baseXp(format, c.act, c.turn) + 5)
    }
    assert.equal(orderState(c).index, count - 1)
    assert.equal(orderState(c).phase, 'complete')
    assert.throws(() => commit(c, 1), /complete/)
  })
}
