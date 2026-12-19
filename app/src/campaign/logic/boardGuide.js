import { adjacency, edgeKey } from './board.js'

// Compact map labels only. Keep atlas names and permanent references everywhere else.
const mapNames = {
  'C1-H': 'Freehold', 'C1-A': 'Greenward', 'C2-A': 'Laboratories', 'C2-B': 'Provisions',
  'C3-H': 'Oathstone', 'C3-A': 'Trailhead', 'C4-H': 'Legion HQ', 'C4-A': 'Fields',
  'C5-A': 'Stoneward', 'N1-H': 'Stonebridge', 'N2-H': 'Briarwatch', 'N2-A': 'Sunken Camp',
  'N3-H': 'Bluewater', 'N3-B': 'Saltmarsh', 'N4-H': 'Highridge', 'N4-A': 'Standard',
  'N5-H': 'Fenstead', 'N5-B': 'Sanctuary', 'N6-H': 'Ironwood',
}
export const mapLabel = h => mapNames[h.id] ?? h.location

export function travelMarkers(board, act, isGm) {
  const markers = [{ id: 'party', label: 'PC Party', origin: board.partyHex, range: 2 }]
  if (act >= 2 && board.companyHex) {
    markers.push({ id: 'company', label: 'Company Force', origin: board.companyHex, range: 2 })
  }
  if (isGm) for (const [id, origin] of Object.entries(board.forces)) {
    markers.push({ id, label: id + ' Force', origin, range: 1 })
  }
  return markers
}

// Preview possible land routes only. Passage rights, operations, hostile
// occupation, and special crossings are adjudicated at the table (O.10).
export function landRoutes(board, marker) {
  const neighbors = adjacency(board.tiles)
  const routes = {}
  function visit(path, road) {
    const from = path.at(-1)
    for (const to of neighbors[from]) {
      if (!to || path.includes(to)) continue
      const edge = board.edges[edgeKey(from, to)]
      if (edge?.river && !edge.bridge) continue
      const usesRoad = road || !!edge?.road
      const distance = path.length
      if (distance > marker.range + Number(usesRoad)) continue
      const steps = [...path, to]
      if (!routes[to] || routes[to].distance > distance) {
        routes[to] = { path: steps, distance, needsRoad: distance > marker.range }
      }
      // A longer approach may traverse a Road that the shortest path missed.
      if (distance <= marker.range) visit(steps, usesRoad)
    }
  }
  if (neighbors[marker.origin]) visit([marker.origin], false)
  return routes
}

export const moveAction = (id, hex) => id === 'party' || id === 'company'
  ? { type: id, hex } : { type: 'force', faction: id, hex }
