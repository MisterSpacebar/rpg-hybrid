import assert from 'node:assert/strict'
import test from 'node:test'
import { applyBoardAction, createBoard, defaultLayout, edgeKey } from './board.js'
import { commerce, contractCost, defaultPCs, dividend, supplyNetwork } from './commerce.js'
import { FORMATS } from './limits.js'

const board = () => createBoard({ format: 'local', tiles: defaultLayout(['C1','C2','C3'], ['N1','N2']),
  affiliate: 'Unbound', opposition: 'Conclave', founderHex: 'C1-H', partyHex: 'C1-H' })
const c = { format: 'local', act: 1, turn: 1, status: 'active', memberUids: ['gm','pc'], gmUid: 'gm',
  goldBalance: 5, orderPhase: 'operation', orderHistory: [{ number: 2, index: 0 }] }
const earn = { type: 'settle', kind: 'income', pcs: 4, confirmed: true }
const deal = { type: 'settle', kind: 'resource', hex: 'N1-A', resource: 'Stone', price: 3,
  terms: 'Quarry charter', through: 0, confirmed: true }

test('Commerce pays once, with one Supremacy Gold across the whole group', () => {
  assert.equal(defaultPCs(c), 1)
  assert.equal(defaultPCs({ ...c, memberUids: ['gm'] }), 0)
  const { patch, entry } = commerce(c, null, 'gm', earn)
  assert.equal(entry.gold, 5)
  const later = { ...c, turn: 2, orderHistory: [{ number: 3, index: 0 }, { number: 2, index: 1 }] }
  assert.equal(commerce(later, null, 'gm', earn).entry.gold, 4)
  for (const action of [earn, deal]) assert.throws(() => commerce({ ...c, ...patch }, board(), 'gm', action), /already/)
  for (const pcs of [-1, 0, 1.5]) assert.throws(() => commerce(c, null, 'gm', { ...earn, pcs }))
  for (const edit of [{ status: 'completed' }, { orderPhase: 'resolution' }, { orderHistory: [] }])
    assert.throws(() => commerce({ ...c, ...edit }, null, 'gm', earn))
  assert.throws(() => commerce(c, null, 'pc', earn))
  assert.throws(() => commerce(c, null, 'gm', { ...earn, confirmed: false }))
})

test('contracts use the floor, enforce the source and budget, and never collect income', () => {
  const b = board()
  const { entry, patch } = commerce(c, b, 'gm', deal)
  assert.equal(entry.gold, -2)
  assert.equal(contractCost(1, true), 1)
  assert.equal(contractCost(0, true), 0)
  assert.equal(contractCost(3, false), 3)
  for (const edit of [{ price: 7 }, { price: -1 }, { resource: 'Influence' }, { through: -1 }, { terms: '' }])
    assert.throws(() => commerce(c, b, 'gm', { ...deal, ...edit }))
  assert.throws(() => commerce({ ...c, ...patch }, b, 'gm', earn))
  assert.equal(supplyNetwork({ ...c, ...patch }, b).ratings.Stone, 2)
  assert.equal(supplyNetwork({ ...c, ...patch, turn: 2 }, b).ratings.Stone, 1)
  const revoked = commerce({ ...c, ...patch }, b, 'gm', { type: 'revoke', id: entry.id })
  assert.equal(supplyNetwork({ ...c, ...revoked.patch }, b).ratings.Stone, 1)
})

test('mercenaries require a sponsor and catalog price, and keep the agreed duration', () => {
  const catalog = { formations: [{ key: 'a', name: 'Guard', points: 76, config: { key: 'a' }, factionId: null }] }
  const action = { ...deal, kind: 'hire', unit: 'a', price: 1, through: 4 }
  assert.throws(() => commerce(c, null, 'gm', action, catalog))
  const later = { ...c, act: 2, patronFactionId: 'sacred-orders', orderHistory: [{ index: 3, number: 2 }] }
  const { entry, item } = commerce(later, null, 'gm', action, catalog)
  assert.equal(entry.gold, -3)
  assert.equal(item.config.key, 'a')
  assert.equal(item.contractThrough, 4)
  const special = commerce(later, null, 'gm', { ...action, negotiated: true, price: 2 }, catalog)
  assert.equal(special.entry.gold, -1)
  assert.equal(special.entry.standardPrice, 4)
  assert.throws(() => commerce(later, null, 'gm', { ...action, unit: 'missing' }, catalog))
})

test('access is per symbol, disconnected rights do not count and transit never grants a resource', () => {
  const b = board()
  assert.deepEqual(supplyNetwork(c, b).ratings, { Stone: 1, Supply: 2, Influence: 1 })
  b.hexes['C2-H'].controller = b.affiliate
  b.hexes['C2-A'].influence = [b.affiliate]
  b.edges[edgeKey('C1-H','C2-A')] = { road: true }
  const right = commerce(c, b, 'gm', { ...deal, type: 'agreement', hex: 'C2-A' })
  assert.equal(right.entry.gold, 0)
  const campaign = { ...c, ...right.patch }
  assert.equal(supplyNetwork(campaign, b).ratings.Stone, 2)
  assert.equal(supplyNetwork(campaign, b).paths['C2-H'], undefined)
  const passage = commerce(c, b, 'gm', { ...deal, type: 'agreement', kind: 'passage', hex: 'C2-A' })
  const network = supplyNetwork({ ...c, ...passage.patch }, b)
  assert.deepEqual(network.paths['C2-H'], ['C1-H','C2-A','C2-H'])
  assert.equal(network.ratings.Stone, 2)
  assert.equal(network.ratings.Influence, 2)
  assert.equal(commerce(campaign, b, 'gm', earn).entry.gold, 5)
})

test('bridges, blockades, established bases, Discovery rights and the rating cap', () => {
  let b = board()
  const edge = value => { b = applyBoardAction(b, { type: 'edge', hex: 'C1-A', other: 'C1-B', value }, 1) }
  const supply = () => supplyNetwork(c, b).ratings.Supply
  b.hexes['C1-H'].supplyBlocked = true
  assert.equal(supply(), 0)
  b.hexes['C1-A'].improvement = 'Supply Camp'
  assert.equal(supply(), 1)
  edge('river'); edge('road')
  assert.equal(supply(), 0)
  edge('bridge')
  assert.equal(supply(), 1)
  edge('supplyBlocked')
  assert.equal(supply(), 0)
  edge('supplyBlocked')
  b.hexes['N1-B'].discovered = 'Supply'
  assert.equal(supply(), 1)
  b.hexes['N1-B'].connected = true
  assert.equal(supply(), 2)
  b.hexes['C1-H'].supplyBlocked = false
  b.hexes['N2-H'].controller = b.affiliate
  assert.equal(supply(), 3)
  assert.equal(supplyNetwork(c,b).sources.filter(s => s.available && s.name === 'Supply').length, 4)
})

test('two Ports need an explicit route, or a negotiated voyage can open the route', () => {
  const b = board()
  const from = 'C1-B', to = 'C3-H', route = edgeKey(from, to)
  b.hexes[to].controller = b.affiliate
  for (const id of [from, to]) b.hexes[id].improvement = 'Port'
  assert.equal(supplyNetwork(c, b).paths[to], undefined)
  b.seaRoutes = [route]
  assert.deepEqual(supplyNetwork(c, b).paths[to], ['C1-H', from, to])
  b.hexes[to].improvement = null
  assert.equal(supplyNetwork(c, b).paths[to], undefined)
  const { patch } = commerce(c, b, 'gm', { ...deal, kind: 'maritime', route })
  assert.equal(supplyNetwork({ ...c, ...patch }, b).links[route], 'Sea')
  b.hexes[to].supplyBlocked = true
  assert.equal(supplyNetwork({ ...c, ...patch }, b).paths[to], undefined)
})

test('dividends count majorities once at all three boundaries and never at campaign end', () => {
  const b = board()
  b.hexes['N1-H'].controller = b.affiliate
  b.hexes['N1-B'].controller = b.affiliate
  b.hexes['N1-H'].supplyBlocked = true
  for (const [format, acts] of Object.entries(FORMATS)) {
    acts.forEach((turn, i) => {
      const campaign = { ...c, format, act: i + 1, turn }
      assert.equal(dividend({ ...campaign, turn: turn - 1 }, b, 5), null)
      const receipt = dividend(campaign, b, 5)
      if (i === 3) return assert.equal(receipt, null)
      assert.equal(receipt.gold, 10)
      assert.equal(receipt.act, i + 2)
      assert.equal(dividend({ ...campaign, dividends: [receipt] }, b, 5), null)
      assert.equal(dividend(campaign, null, 2, 3).gold, 6)
      assert.equal(dividend(campaign, b, 0).gold, 0)
    })
  }
})
