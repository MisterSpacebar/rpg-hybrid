import { useState } from 'react'
import { adjacency, hexGeometry, provinceController } from '../logic/board.js'

export const FACTION_COLORS = {
  Unbound: '#75b59a', Conclave: '#b5a2e2', Wayfarers: '#d9aa65',
  Legions: '#dc8581', Concord: '#7db7dc', Unclaimed: '#89939d',
}
export const controlColor = name => FACTION_COLORS[name] ?? '#c7b996'
const R = 66
const center = ({ q, r }) => [Math.sqrt(3) * R * (q + r/2), 1.5 * R * r]
const vertices = (x, y) => Array.from({ length: 6 }, (_, i) => {
  const a = (i * 60 - 90) * Math.PI / 180
  return [x + R * Math.cos(a), y + R * Math.sin(a)]
})
const point = p => p.join(',')
const shortResource = { Stone: 'ST', Supply: 'SU', Influence: 'IN' }
export const RESOURCE_ICON = { Stone: '▲', Supply: '✚', Influence: '♛' }
function wrapName(name) {
  const result = ['']
  for (const word of name.split(' ')) {
    if (result.at(-1).length + word.length > 17 && result.at(-1)) result.push(word)
    else result[result.length - 1] += (result.at(-1) ? ' ' : '') + word
  }
  return result
}
export const markersAt = (board, id) => [
  ...(board.partyHex === id ? ['Party'] : []),
  ...(board.companyHex === id ? ['Company'] : []),
  ...Object.entries(board.forces).filter(([, loc]) => loc === id).map(([faction]) => faction),
]

export default function StrategicMap({ board, selected, onSelect }) {
  const [fit, setFit] = useState(false)
  const geometry = hexGeometry(board.tiles)
  const locations = Object.fromEntries(geometry.map(h => [h.id, center(h)]))
  const neighbors = adjacency(board.tiles)
  const xs = Object.values(locations).map(p => p[0]), ys = Object.values(locations).map(p => p[1])
  const x0 = Math.min(...xs) - R - 8, y0 = Math.min(...ys) - R - 8
  const width = Math.max(...xs) + R + 8 - x0, height = Math.max(...ys) + R + 8 - y0
  return <div>
    <div className="board-map-tools small"><button onClick={()=>setFit(v=>!v)}>{fit?'Detailed map':'Fit whole map'}</button><span className="muted">{fit?'Select a hex to inspect it':'Scroll horizontally if needed'}</span></div>
    <div className="strategic-map-scroll">
    <svg className="strategic-map" viewBox={`${x0} ${y0} ${width} ${height}`} style={{ minWidth: fit ? 0 : Math.max(520, width * .9) }} aria-label="Campaign Tri-Hex strategic map">
      {geometry.map(h => {
        const record = board.hexes[h.id], [x,y] = locations[h.id]
        const color = controlColor(record.controller)
        return <polygon key={h.id} points={vertices(x,y).map(point).join(' ')} fill={color} fillOpacity={record.controller === 'Unclaimed' ? .10 : .28} />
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
          {edge.road && <line x1={mx-dx*17} y1={my-dy*17} x2={mx+dx*17} y2={my+dy*17} stroke="#f0c77d" strokeWidth="5" strokeLinecap="round" />}
          {edge.bridge && <line x1={mx-dx*12} y1={my-dy*12} x2={mx+dx*12} y2={my+dy*12} stroke="#f6f0df" strokeWidth="8" strokeLinecap="round" />}
        </g>
      })}
      {geometry.map(h => {
        const [x,y] = locations[h.id], r = board.hexes[h.id], marker = markersAt(board,h.id)
        const name = wrapName(h.location), province = provinceController(board, h.tileId)
        return <g key={h.id} role="button" tabIndex={0} aria-pressed={selected === h.id}
          aria-label={`${h.id} ${h.location}, ${r.controller}${r.site && !r.resolved ? ', unresolved Site' : ''}`}
          onClick={() => onSelect(h.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(h.id) } }}
          className="strategic-hex">
          <title>{h.id} · {h.location} — {r.controller}{r.site && !r.resolved ? ` · Site: ${r.site}` : ''}{marker.length ? ` · ${marker.join(', ')}` : ''}</title>
          <polygon points={vertices(x,y).map(point).join(' ')} fill="transparent" stroke={selected === h.id ? '#f2c674' : 'transparent'} strokeWidth="4" />
          <text x={x} y={y-37} className="hex-code" fill={controlColor(r.controller)}>{h.id}{h.id.endsWith('-H') && province ? ' ◆' : ''}</text>
          <text x={x} y={y-17} className="hex-name">{name.map((line,i) => <tspan key={i} x={x} dy={i ? 12 : 0}>{line}</tspan>)}</text>
          <text x={x} y={y+15} className="hex-resources">{h.resources.map(s=>`${RESOURCE_ICON[s]??''} ${shortResource[s]??s}`).join(' · ') || '—'}</text>
          <text x={x} y={y+31} className="hex-flags">{[r.site ? (r.resolved ? '✓ Site' : '✦ Site') : '', r.improvement ? '▣' : '', board.taskHex === h.id ? '⚑' : '', r.influence.length ? `I${r.influence.length}` : ''].filter(Boolean).join('  ')}</text>
          {marker.length > 0 && <g>
            <rect x={x-29} y={y+35} width={58} height={12} rx="5" fill="#10161b" stroke="#ad9a72" />
            <text x={x} y={y+44} className="hex-markers">{marker.length > 1 ? `${marker.length} markers` : marker[0]}</text>
          </g>}
        </g>
      })}
    </svg>
    </div>
  </div>
}
