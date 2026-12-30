import { useEffect, useRef, useState } from 'react'
import { adjacency, hexGeometry, provinceController } from '../logic/board.js'
import { mapLabel } from '../logic/boardGuide.js'

export const FACTION_COLORS = {
  Unbound: '#75b59a', Conclave: '#b5a2e2', Wayfarers: '#d9aa65',
  Legions: '#dc8581', Concord: '#7db7dc', Unclaimed: '#89939d',
}
export const controlColor = name => FACTION_COLORS[name] ?? '#c7b996'
const R = 66
const center = ({ q, r }) => [Math.sqrt(3) * R * (q + r/2), 1.5 * R * r]
const vertices = (x, y, radius = R) => Array.from({ length: 6 }, (_, i) => {
  const a = (i * 60 - 90) * Math.PI / 180
  return [x + radius * Math.cos(a), y + radius * Math.sin(a)]
})
const points = (x, y, radius) => vertices(x,y,radius).map(p=>p.join(',')).join(' ')
export const RESOURCE_ICON = { Stone: '▲', Supply: '✚', Influence: '♛' }
export const markersAt = (board, id) => [
  ...(board.partyHex === id ? ['Party'] : []),
  ...(board.companyHex === id ? ['Company'] : []),
  ...Object.entries(board.forces).filter(([, loc]) => loc === id).map(([faction]) => faction),
]

function Hex({ board, h, x, y, selected, onSelect, routes, origin, partyRoutes, showResources, network }) {
  const record = board.hexes[h.id]
  const markers = markersAt(board, h.id)
  const forces = markers.filter(name => name !== 'Party')
  const party = board.partyHex === h.id
  const province = h.id.endsWith('-H') && provinceController(board,h.tileId)
  const route = routes?.[h.id]
  const icons = [
    ...(showResources ? h.resources.map(name => RESOURCE_ICON[name]) : []),
    showResources && record.discovered && RESOURCE_ICON[record.discovered],
    record.site && (record.resolved ? '✓' : '✦'), record.improvement && '▣',
    board.taskHex === h.id && '⚑', record.influence.length ? '●' : '',
  ].filter(Boolean)
  const reachable = partyRoutes && record.site && !record.resolved && (party || partyRoutes[h.id])
  const description = [
    network && (network.paths[h.id] ? 'Supply connected' : 'Outside supply network'),
    reachable && 'Open Site in Party range', record.discovered && 'Discovered ' + record.discovered,
    h.id + ' ' + h.location, record.controller, ...h.resources, ...markers,
    province && 'Province held by ' + province,
    record.site && (record.resolved ? 'Resolved' : 'Unresolved') + ' Site: ' + record.site,
    record.improvement, board.taskHex === h.id && 'Active Task',
    record.influence.length > 0 && 'Political Influence: ' + record.influence.join(', '),
    route && route.distance + ' steps' + (route.needsRoad ? ' using a Road' : ''),
    origin === h.id && 'Travel origin',
  ].filter(Boolean).join(', ')
  return <g role="button" tabIndex={0} aria-pressed={selected === h.id} aria-label={description}
    onClick={() => onSelect(h.id)} onKeyDown={e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(h.id) }
    }} className="strategic-hex">
    <title>{description}</title>
    <polygon className="hex-hit" points={points(x,y,R-3)} fill="transparent"
      stroke={selected === h.id ? '#ffcf71' : 'transparent'} strokeWidth="2.8" />
    {reachable && <polygon className="reachable-site" points={points(x,y,R-6)} stroke="#93d5ff" strokeWidth="2"
      strokeDasharray="4 3" fill="#79bdf51a" pointerEvents="none"/>}
    {party && <g className="party-ring">
      <polygon points={points(x,y,R-9)} fill="none" stroke="#89f7e6" strokeWidth="2.5" />
      <path transform={`translate(${x} ${y-53})`} d="M0 9 Q-7 2 -7 -2 A7 7 0 1 1 7 -2 Q7 2 0 9Z" fill="#89f7e6" stroke="#112c30"/>
      <circle cx={x} cy={y-55} r="2.6" fill="#112c30"/>
    </g>}
    <text x={x} y={y-28} className="hex-code">{h.id}</text>
    {province && <path transform={`translate(${x+21} ${y-32})`} d="M0 -4L4 0L0 4L-4 0Z" fill={controlColor(province)}/>}
    <text x={x} y={y-8} className="hex-name">{mapLabel(h)}</text>
    {icons.map((icon,i) => <text key={i} className="hex-symbol"
      x={x+(i-(icons.length-1)/2)*Math.min(15, 87/icons.length)} y={y+13}
      fill={showResources && record.discovered && i === h.resources.length ? '#8edaff' : icon==='✦' ? '#ffd06f' : icon==='✓' ? '#92c4ac' : '#ede6ce'}>{icon}</text>)}
    {forces.map((name,i) => <g key={name} transform={`translate(${x+(i-(forces.length-1)/2)*14} ${y+29})`}>
      <path d="M-6 -6H6V1Q5 6 0 8Q-5 6 -6 1Z" fill={name==='Company' ? '#f7f1d8' : controlColor(name)} stroke="#15242e" />
      {name==='Company' && <path d="M-3 -2L0 2L3 -2" fill="none" stroke="#15242e" strokeWidth="2"/>}
    </g>)}
    {(route || h.id===origin) && <g transform={`translate(${x-32} ${y-29})`} className="hex-distance">
      <circle r="8" fill={route?.needsRoad ? '#ffcf71' : '#b1dcff'} stroke="#162535"/>
      <text y="4">{route?.distance ?? 0}</text>
    </g>}
  </g>
}

export default function StrategicMap({ board, selected, onSelect, onFindParty, routes, origin, partyRoutes, network, children }) {
  const [fit, setFit] = useState(() => window.matchMedia('(min-width: 901px)').matches)
  const [showResources, setShowResources] = useState(true)
  const scroller = useRef(null)
  const geometry = hexGeometry(board.tiles)
  const locations = Object.fromEntries(geometry.map(h => [h.id, center(h)]))
  const neighbors = adjacency(board.tiles)
  const xs = Object.values(locations).map(p => p[0]), ys = Object.values(locations).map(p => p[1])
  const x0 = Math.min(...xs) - R - 8, y0 = Math.min(...ys) - R - 8
  const width = Math.max(...xs) + R + 8 - x0, height = Math.max(...ys) + R + 8 - y0
  function revealSelected() {
    const box = scroller.current
    const chosen = box.querySelector('[aria-pressed="true"]')
    if (!chosen) return
    const bounds = chosen.getBoundingClientRect(), viewport = box.getBoundingClientRect()
    box.scrollLeft += bounds.left + bounds.width/2 - viewport.left - viewport.width/2
    if (box.scrollHeight > box.clientHeight) box.scrollTop += bounds.top + bounds.height/2 - viewport.top - viewport.height/2
  }
  useEffect(revealSelected, [selected, fit, board.tiles])
  return <div>
    <div className="board-map-tools small">
      <button onClick={()=>{ onFindParty?.(); onSelect(board.partyHex); if (selected===board.partyHex) revealSelected() }}>Find Party</button>
      {children}
      <label className="choice"><input type="checkbox" checked={showResources} onChange={e=>setShowResources(e.target.checked)}/>Resources</label>
      <button onClick={()=>setFit(v=>!v)}>{fit?'Detailed map':'Fit whole map'}</button>
    </div>
    <div className="strategic-map-scroll" ref={scroller}>
    <svg className={fit ? 'strategic-map map-fit' : 'strategic-map'} viewBox={`${x0} ${y0} ${width} ${height}`} style={{ minWidth: fit ? 0 : Math.max(520, width * 1.26) }} aria-label="Campaign Tri-Hex strategic map">
      {geometry.map(h => {
        const record = board.hexes[h.id], [x,y] = locations[h.id]
        const color = controlColor(record.controller)
        return <polygon key={h.id} points={points(x,y)} fill={color} fillOpacity={record.controller === 'Unclaimed' ? .10 : .28} />
      })}
      {geometry.map(h => {
        const [x,y] = locations[h.id], vs = vertices(x,y), record = board.hexes[h.id]
        return <g key={h.id}>
          {neighbors[h.id].map((other, i) => {
            const a = vs[(i + 1) % 6], b = vs[(i + 2) % 6]
            const internal = other?.startsWith(h.tileId + '-')
            return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={record.coast.includes(i) ? '#65c7ee' : internal ? '#66727b' : '#b49966'} strokeWidth={record.coast.includes(i) ? 4 : internal ? 1 : 2.8} />
          })}
        </g>
      })}
      {Object.entries(board.edges).map(([key, edge]) => {
        const [a,b] = key.split('|'), [ax,ay] = locations[a], [bx,by] = locations[b]
        const mx = (ax+bx)/2, my = (ay+by)/2, dx = (bx-ax)/Math.hypot(bx-ax,by-ay), dy = (by-ay)/Math.hypot(bx-ax,by-ay)
        return <g key={key} aria-hidden="true">
          {edge.river && <line x1={mx-dy*28} y1={my+dx*28} x2={mx+dy*28} y2={my-dx*28} stroke="#65c7ee" strokeWidth="4" />}
          {edge.road && <line x1={mx-dx*14} y1={my-dy*14} x2={mx+dx*14} y2={my+dy*14} stroke="#f0c77d" strokeWidth="4" strokeLinecap="round" />}
          {edge.bridge && <line x1={mx-dx*12} y1={my-dy*12} x2={mx+dx*12} y2={my+dy*12} stroke="#f6f0df" strokeWidth="7" strokeLinecap="butt" />}
        </g>
      })}
      {network && <g pointerEvents="none" aria-hidden="true">
        {Object.keys(network.paths).map(id => {
          const [x,y] = locations[id]
          const traced = network.paths[selected]?.includes(id)
          return <polygon key={id} points={points(x,y,R-4)} fill={traced ? '#77faac24' : 'none'}
            stroke={traced ? '#adffb5' : '#70c992'} strokeWidth={traced ? 3 : 1.6} strokeDasharray={traced ? undefined : '5 4'}/>
        })}
      </g>}
      {geometry.map(h => {
        const [x,y] = locations[h.id]
        return <Hex key={h.id} {...{board,h,x,y,selected,onSelect,routes,origin,partyRoutes,showResources,network}} />
      })}
    </svg>
    </div>
  </div>
}
