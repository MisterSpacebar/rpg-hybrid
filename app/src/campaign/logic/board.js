// Strategic map rules, independent of React and Firebase. Axial coordinates
// describe real hex adjacency; tile IDs are stable even when rotated.
import atlas from '../../../../rules_data_json/campaign/12_tri_hex_atlas_and_territorial_development.json' with { type: 'json' }

const sizes = atlas.O2_campaignMapSizes
export const BOARD_FORMATS = Object.fromEntries(sizes.tileCountsByFormat.map(s => [s.format.toLowerCase(), s]))
export const TILE_ATLAS = Object.fromEntries([
  ...atlas.O3_capitalTiles.tiles.map(t => ({ ...t, type: 'capital' })),
  ...atlas.O4_developedFrontierTiles.tiles.map(t => ({ ...t, type: 'developed' })),
  ...atlas.O5_wildFrontierTiles.tiles.map(t => ({ ...t, type: 'wild' })),
].map(t => [t.id, t]))
export const CAPITALS = Object.values(TILE_ATLAS).filter(t => t.type === 'capital')
export const RECOMMENDED_FRONTIER = Object.fromEntries(sizes.O2_1_recommendedFrontierSelection.table.map(
  row => [row.format.toLowerCase(), row.frontierTiles.split(', ')]))
export const IMPROVEMENTS = ['Watchtower', 'Supply Camp', 'Frontier Outpost', 'Fortress', 'Workshop', 'Trade Hub', 'Port']
export const DIRECTIONS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]
const OFFSETS = [[0, 0], [1, 0], [0, 1]]
const coordinateKey = (q, r) => `${q},${r}`
export const edgeKey = (a, b) => [a, b].sort().join('|')
const includes = (list, value) => list.includes(value)
const ensure = (condition, message) => { if (!condition) throw new Error(message) }

export function hexGeometry(tiles) {
  return tiles.flatMap(tile => TILE_ATLAS[tile.id].hexes.map((hex, i) => {
    const [dq, dr] = OFFSETS[(i + tile.rotation) % 3]
    return { id: hex.hex, tileId: tile.id, q: tile.q + dq, r: tile.r + dr, location: hex.location,
      resources: hex.resources === 'None' ? [] : hex.resources.split(', '), startingController: hex.startingControl,
      printedSite: hex.explorationSite ?? null }
  }))
}

export function adjacency(tiles) {
  const geometry = hexGeometry(tiles)
  const coordinates = new Map(geometry.map(h => [coordinateKey(h.q, h.r), h.id]))
  return Object.fromEntries(geometry.map(h => [h.id, DIRECTIONS.map(([dq, dr]) =>
    coordinates.get(coordinateKey(h.q + dq, h.r + dr)) ?? null)]))
}

export function isConnected(tiles) {
  const geometry = hexGeometry(tiles)
  if (!geometry.length || new Set(geometry.map(h => coordinateKey(h.q, h.r))).size !== geometry.length) return false
  const neighbors = adjacency(tiles)
  const seen = new Set([geometry[0].id])
  const queue = [geometry[0].id]
  for (const id of queue) for (const next of neighbors[id].filter(Boolean)) {
    if (!seen.has(next)) { seen.add(next); queue.push(next) }
  }
  return seen.size === geometry.length
}

// Disjoint triangular footprints on an index-three axial sublattice. Frontiers
// occupy the center first; capitals occupy surrounding positions. Each slot can
// be swapped and H/A/B rotated in 120-degree steps without breaking topology.
const MACRO_SLOTS = [[0,0], [1,0], [0,1], [-1,1], [-1,0], [0,-1], [1,-1], [2,-1], [1,1], [-1,2], [-2,1]]
export function defaultLayout(capitals, frontier) {
  return [...frontier, ...capitals].map((id, i) => {
    const [u, v] = MACRO_SLOTS[i]
    return { id, q: u - v, r: u + 2*v, rotation: 0 }
  })
}
export function swapTiles(tiles, a, b) {
  const first = tiles.find(t => t.id === a), second = tiles.find(t => t.id === b)
  ensure(first && second, 'Select two map tiles')
  return tiles.map(t => t.id === a ? { ...t, q: second.q, r: second.r }
    : t.id === b ? { ...t, q: first.q, r: first.r } : t)
}
export function rotateTile(tiles, id) {
  return tiles.map(t => t.id === id ? { ...t, rotation: (t.rotation + 1) % 3 } : t)
}
export const factionNames = tiles => tiles.filter(t => TILE_ATLAS[t.id].type === 'capital').map(t => TILE_ATLAS[t.id].grandFaction)
export const controllerNames = tiles => [...factionNames(tiles), ...tiles.map(t => TILE_ATLAS[t.id].localAuthority).filter(Boolean), 'Unclaimed']

export function validateLayout(format, tiles, affiliate, opposition) {
  const size = BOARD_FORMATS[format]
  ensure(size && Array.isArray(tiles) && tiles.length === size.totalTiles, 'Wrong number of tiles for this campaign format')
  ensure(new Set(tiles.map(t => t.id)).size === tiles.length, 'Tiles must be unique')
  ensure(tiles.every(t => Object.hasOwn(TILE_ATLAS, t.id) && Number.isInteger(t.q) && Number.isInteger(t.r)
    && Math.abs(t.q) <= 40 && Math.abs(t.r) <= 40 && [0, 1, 2].includes(t.rotation)), 'Invalid tile placement')
  for (const [type, count] of [['capital', size.capital], ['developed', size.developedFrontier], ['wild', size.wildFrontier]]) {
    ensure(tiles.filter(t => TILE_ATLAS[t.id].type === type).length === count, `Select ${count} ${type} tiles`)
  }
  const factions = factionNames(tiles)
  ensure(factions.includes(affiliate) && factions.includes(opposition) && affiliate !== opposition, 'Select distinct participating affiliate and opposition')
  ensure(isConnected(tiles), 'All hexes must form one connected map without overlaps')
}

export function createBoard({ format, tiles, affiliate, opposition, founderHex, partyHex, act = 1 }) {
  validateLayout(format, tiles, affiliate, opposition)
  const capital = tiles.find(t => TILE_ATLAS[t.id].grandFaction === affiliate)
  const geometry = hexGeometry(tiles)
  ensure(geometry.some(h => h.id === founderHex && h.tileId === capital.id), "Founder's Legacy must be in the affiliated capital")
  ensure(geometry.some(h => h.id === partyHex), 'Choose a starting Party location')
  const hexes = Object.fromEntries(geometry.map(h => [h.id, {
    controller: h.startingController, influence: [], improvement: null, coast: [],
    site: h.id === founderHex ? "Founder's Legacy" : h.printedSite, resolved: false,
  }]))
  const edges = {}
  for (const t of tiles) if (TILE_ATLAS[t.id].startingInfrastructure?.startsWith('Road between')) {
    edges[edgeKey(t.id + '-H', t.id + '-A')] = { road: true, river: false, bridge: false }
  }
  const forces = Object.fromEntries(tiles.filter(t => TILE_ATLAS[t.id].grandFaction && TILE_ATLAS[t.id].grandFaction !== affiliate)
    .map(t => [TILE_ATLAS[t.id].grandFaction, t.id + '-H']))
  return { version: 1, format, tiles, affiliate, opposition, hexes, edges, seaRoutes: [],
    forces, partyHex, companyHex: act >= 2 ? partyHex : null, taskHex: null }
}

export function provinceController(board, tileId) {
  return factionNames(board.tiles).find(f => ['H','A','B'].filter(s => board.hexes[tileId + '-' + s]?.controller === f).length >= 2) ?? null
}
export function provinceCount(board, faction) {
  return board.tiles.filter(t => provinceController(board, t.id) === faction).length
}

// A record of adjudicated campaign outcomes, not a substitute for Orders,
// missions, legal passage, costs, or the separate XP and Gold ledgers.
export function applyBoardAction(board, action, act) {
  const next = structuredClone(board)
  const { hex, faction, value, other, side } = action
  const record = next.hexes[hex]
  const factions = factionNames(next.tiles)
  const neighbors = adjacency(next.tiles)
  ensure(record, 'Select a valid hex')
  switch (action.type) {
    case 'supplyBlocked':
    case 'supplyBase':
      record[action.type] = !record[action.type]
      break
    case 'control':
      ensure(controllerNames(next.tiles).includes(value), 'Invalid political controller')
      // A Local Authority is specific to its home settlement.
      ensure(value === 'Unclaimed' || factions.includes(value) || TILE_ATLAS[hex.slice(0, 2)]?.hexes.some(h => h.hex === hex && h.startingControl === value),
        'A Local Authority can only control its own starting hex')
      record.controller = value
      break
    case 'influence':
      ensure(factions.includes(faction), 'Invalid Grand Faction')
      if (record.influence.includes(faction)) record.influence = record.influence.filter(f => f !== faction)
      else {
        ensure(Object.values(next.hexes).filter(h => h.influence.includes(faction)).length < 2, 'Each Grand Faction may maintain at most two Influence markers')
        record.influence.push(faction)
      }
      break
    case 'resolveSite':
      ensure(record.site && !record.resolved, 'No unresolved Site here')
      record.resolved = true
      break
    case 'improvement':
      ensure(value === null || IMPROVEMENTS.includes(value), 'Invalid Improvement')
      ensure(value !== 'Port' || record.coast.length > 0, 'Record a coastal edge before placing a Port')
      record.improvement = value
      break
    case 'party': next.partyHex = hex; break
    case 'company':
      ensure(act >= 2, 'The Company Force is not available before Act II')
      next.companyHex = hex
      break
    case 'force':
      ensure(Object.hasOwn(next.forces, faction), 'Only participating non-PC factions have a Force')
      next.forces[faction] = hex
      break
    case 'task': next.taskHex = next.taskHex === hex ? null : hex; break
    case 'edge': {
      ensure(neighbors[hex].includes(other) && ['road','river','bridge','supplyBlocked'].includes(value), 'Select a valid adjacent crossing')
      const key = edgeKey(hex, other)
      const edge = next.edges[key] ?? { road: false, river: false, bridge: false }
      if (value === 'bridge') ensure(edge.river, 'Record a river crossing before placing a Bridge')
      edge[value] = !edge[value]
      if (!edge.river) edge.bridge = false
      if (edge.road || edge.river || edge.bridge || edge.supplyBlocked) next.edges[key] = edge
      else delete next.edges[key]
      break
    }
    case 'coast':
      ensure(Number.isInteger(side) && side >= 0 && side < 6 && neighbors[hex][side] === null, 'Coastal edges must border the outside of the map')
      if (record.coast.includes(side)) {
        ensure(record.coast.length > 1 || (record.improvement !== 'Port' && !next.seaRoutes.some(r => r.split('|').includes(hex))), 'Remove the Port and sea routes first')
        record.coast = record.coast.filter(s => s !== side)
      } else record.coast.push(side)
      break
    case 'seaRoute': {
      ensure(hex !== other && record.coast.length && next.hexes[other]?.coast.length, 'Sea routes require two distinct coastal hexes')
      const key = edgeKey(hex, other)
      next.seaRoutes = next.seaRoutes.includes(key) ? next.seaRoutes.filter(r => r !== key) : [...next.seaRoutes, key]
      break
    }
    default: throw new Error('Unknown board action')
  }
  return next
}
