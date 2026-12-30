import { adjacency, edgeKey, hexGeometry, provinceController, TILE_ATLAS } from './board.js'
import { orderState } from './companyOrders.js'
import { goldForRecruitment } from './economy.js'
import { advanceTurn, FORMATS } from './limits.js'

export const CONTRACTS = {
  resource: 'Resource access', passage: 'Land passage', maritime: 'Maritime passage',
  trade: 'Trade or logistics', service: 'Specialist service', recruitment: 'Recruitment right', hire: 'Mercenary formation',
}
export const defaultPCs = c => c.memberUids.filter(uid => uid !== c.gmUid).length
export const lastTurn = c => FORMATS[c.format].reduce((a, b) => a + b) - 1
export const activeContract = (entry, index) => entry.kind !== 'income' && !entry.revoked &&
  entry.index <= index && (entry.through == null || entry.through >= index)
const check = (condition, message) => { if (!condition) throw new Error(message) }
const count = n => Number.isSafeInteger(n) && n >= 0

export function dividend(c, board, pcs, manualCount) {
  const next = advanceTurn(c)
  if (next.act === c.act || c.dividends?.some(d => d.act === next.act)) return null
  const tiles = board ? board.tiles.filter(t => provinceController(board, t.id) === board.affiliate).map(t => t.id) : null
  const provinces = tiles?.length ?? manualCount
  check(count(pcs) && count(provinces) && count(pcs * provinces), 'Check participating PCs and Provinces.')
  return { act: next.act, pcs, provinces, tiles, gold: pcs * provinces }
}

export function contractCost(price, supremacy) {
  check(count(price), 'Enter a whole, nonnegative Gold price.')
  return price === 0 ? 0 : Math.max(1, price - Number(supremacy))
}

// Entries from Politics or existing agreements carry no payment and never
// settle the current Order. A Commerce settlement is unique per absolute Turn.
export function commerce(c, board, uid, action, catalog) {
  check(c.gmUid === uid && c.status === 'active', 'Only the GM can record active campaign business.')
  const { index, phase, current, supremacy } = orderState(c)
  const log = c.commerce ?? []
  const revision = (c.commerceRevision ?? 0) + 1
  const result = entries => ({ patch: { commerce: entries, commerceRevision: revision } })
  if (action.type === 'revoke') {
    const entry = log.find(e => e.id === action.id)
    check(entry && entry.kind !== 'hire' && activeContract(entry, index), 'Agreement no longer active.')
    return result(log.map(e => e === entry ? { ...e, revoked: true } : e))
  }
  const external = action.type === 'agreement'
  const { kind, pcs, through, hex, resource, route } = action
  if (external) {
    check(Object.hasOwn(CONTRACTS, kind) && kind !== 'hire', 'Record an existing right or service.')
  } else {
    check(action.type === 'settle' && phase === 'operation' && current?.number === 2, 'Open a Commerce operation first.')
    check(!log.some(e => !e.external && e.index === index), 'Commerce already settled.')
  }
  check(action.confirmed === true, 'Confirm legal access and terms first.')
  const entry = { id: revision, index, kind, external, gold: 0 }
  let item
  if (kind === 'income') {
    check(count(pcs) && pcs > 0 && count(pcs + Number(supremacy)), 'Enter participating PCs.')
    Object.assign(entry, { pcs, gold: pcs + Number(supremacy), bonus: Number(supremacy) })
  } else {
    check(Object.hasOwn(CONTRACTS, kind), 'Choose a valid contract.')
    check(typeof action.terms === 'string' && action.terms.trim() && action.terms.length <= 160, 'Describe the legal source and terms.')
    check(through === null || (count(through) && through >= index && through <= lastTurn(c)), 'Choose a valid duration.')
    Object.assign(entry, { terms: action.terms.trim(), through })
    let price = external ? 0 : action.price
    if (kind === 'resource' || kind === 'passage') {
      const source = board && hexGeometry(board.tiles).find(h => h.id === hex)
      check(source, 'Select a hex on the published map.')
      entry.hex = hex
      if (kind === 'resource') {
        check(source.resources.includes(resource), 'Choose a printed resource at that hex.')
        entry.resource = resource
      }
    }
    if (kind === 'maritime') {
      check(board?.seaRoutes.includes(route), 'Choose an established sea route.')
      entry.route = route
    }
    if (kind === 'hire') {
      check(c.act >= 2 && c.patronFactionId, 'Military deployment requires a sponsor and Act II.')
      const f = catalog?.formations.find(f => f.key === action.unit && !f.guardian)
      check(f, 'Choose a legal mercenary profile.')
      entry.standardPrice = goldForRecruitment(f.points)
      price = action.negotiated === true ? action.price : entry.standardPrice
      entry.name = f.name
      entry.itemId = 'commerce-' + index
      item = { kind: 'unit', config: f.config, factionId: f.factionId, contractThrough: through }
    }
    entry.price = price
    entry.gold = -contractCost(price, !external && supremacy) || 0
    check((c.goldBalance ?? 0) + entry.gold >= 0, 'Insufficient Company Gold.')
  }
  return { ...result([...log, entry]), entry, item }
}

// A right to draw from one foreign source permits delivery there, never
// transit through its controller's other territory. Keep one shortest path
// per reachable hex so every rating can explain its connection.
export function supplyNetwork(c, board) {
  const { tiles, hexes, edges, affiliate } = board
  const state = orderState(c)
  const index = state.index + Number(state.phase === 'complete')
  const rights = (c.commerce ?? []).filter(e => activeContract(e, index))
  const passage = new Set(rights.filter(e => e.kind === 'passage').map(e => e.hex))
  const maritime = new Set(rights.filter(e => e.kind === 'maritime').map(e => e.route))
  const access = (id, name) => rights.some(e => e.kind === 'resource' && e.hex === id && e.resource === name)
  const geometry = hexGeometry(tiles)
  const neighbors = adjacency(tiles)
  const paths = {}, transit = new Set(), destinations = new Set(), queue = []
  const links = {}, sea = new Set()
  for (const { id, tileId, resources } of geometry) {
    const h = hexes[id]
    if (h.supplyBlocked) continue
    const owned = h.controller === affiliate
    if (owned || h.controller === 'Unclaimed' || passage.has(id)) transit.add(id)
    if (transit.has(id) || resources.some(r => access(id, r)) || (h.discovered && h.connected)) destinations.add(id)
    const home = TILE_ATLAS[tileId].grandFaction === affiliate && id === tileId + '-H'
    if (owned && (home || h.improvement === 'Supply Camp' || h.supplyBase)) {
      paths[id] = [id]
      queue.push(id)
    }
  }
  for (const key of board.seaRoutes) {
    const [a, b] = key.split('|')
    if (!maritime.has(key) && ![a, b].every(id => hexes[id].improvement === 'Port')) continue
    for (const id of [a, b]) {
      if (maritime.has(key) && !hexes[id].supplyBlocked) {
        transit.add(id)
        destinations.add(id)
      }
    }
    sea.add(key)
    neighbors[a].push(b)
    neighbors[b].push(a)
  }
  const roots = [...queue]
  for (const from of queue) {
    for (const to of neighbors[from]) {
      if (!destinations.has(to) || paths[to]) continue
      const key = edgeKey(from, to), edge = edges[key]
      if (sea.has(key)) links[key] = 'Sea'
      else {
        if (edge?.supplyBlocked || (edge?.river && !edge.bridge)) continue
        links[key] = edge?.bridge ? 'Bridge' : edge?.road ? 'Road' : 'Land'
      }
      paths[to] = [...paths[from], to]
      if (transit.has(to)) queue.push(to)
    }
  }
  const ratings = { Stone: 0, Supply: 0, Influence: 0 }
  const sources = []
  for (const { id, location, resources } of geometry) {
    const h = hexes[id]
    function add(name, discovery) {
      const right = discovery ? h.connected && 'Discovery confirmed' :
        h.controller === affiliate ? 'Controlled' : access(id, name) && 'Agreement'
      const reason = !right ? (discovery ? 'Confirm Discovery rights' : 'Needs control or an agreement')
        : h.supplyBlocked ? 'Supply blocked here' : !roots.length ? 'No controlled base'
        : !paths[id] ? 'No legal route' : right
      const available = !!(right && paths[id])
      if (available) ratings[name] = Math.min(3, ratings[name] + 1)
      sources.push({ id, location, name, discovery, available, reason })
    }
    for (const r of resources) add(r, false)
    if (h.discovered) add(h.discovered, true)
  }
  return { paths, links, roots, ratings, sources }
}
