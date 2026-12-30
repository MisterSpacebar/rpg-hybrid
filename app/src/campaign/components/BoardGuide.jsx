import { edgeKey } from '../logic/board.js'
import { moveAction } from '../logic/boardGuide.js'

export function TurnGuide({ campaign, isGm }) {
  if (campaign.status === 'completed') return <p className="small">Campaign complete. Select a hex to review its final state.</p>
  return <details className="board-reference">
    <summary>{isGm ? 'GM turn guide' : 'Player turn guide'}</summary>
    {isGm ? <ol>
      <li>Reveal Tasks and opportunities. Have the Council Influence holder choose the Stake. Select its target and use <strong>Set Task here</strong>.</li>
      <li>Commit one Maneuver per NPC faction. Ask the players for one Order and objective. Check the route, passage rights and opposition.</li>
      <li>Resolve the mission, award one Act marker and apply NPC actions. Record movement, Sites and political changes separately.</li>
      <li>Record any additional Gold in Company &amp; Projects and bonus XP in GM Controls. Complete the Turn on the board after upkeep and pass Council Influence.</li>
    </ol> : <ol>
      <li>Use <strong>Find Party</strong> to locate your group. Select a hex to check its Sites, resources and controller.</li>
      <li>Review the Stake and agree on one unused Order and objective together. Use <strong>Travel range</strong> to propose a route to the GM.</li>
      <li>Prepare your Hero in My Character and projects in Company &amp; Projects.{campaign.act>=2 && ' Choose eligible formations in Deployment.'}</li>
      <li>Resolve the operation together. The GM updates positions, rewards and the Turn for everyone.</li>
    </ol>}
    <h3>Company Orders</h3>
    <p>Select a card above the map to see its action and bonus. Each can be played once per Year and refreshes in Spring. The first Order of the Year gains Supremacy, as does any Order higher than all previous ones that Year.</p>
    {campaign.act===1 && <p>Act I uses the adventuring party. Military and construction options require their usual rights. The Company Force arrives in Act II.</p>}
    <p>Open Regional access for reusable resources. Select a source to trace supply from the affiliated Capital, a controlled Supply Camp or another established base. Roads do not grant passage. Rivers need Bridges. Sea links need two Ports or a maritime agreement.</p>
    <p>Commerce settles once. At each new Act, every Province with an affiliated majority pays 1 Gold per participating PC into the treasury.</p>
    <p>Discovery claims record Site XP, Gold and inventory automatically. Check Discovery history before applying other benefits.</p>
  </details>
}

export function HexGuide({ board, selected, campaign, isGm, marker, routes, locked, onAction, preview }) {
  if (campaign.status === 'completed') return null
  const r = board.hexes[selected]
  const route = routes[selected]
  const here = selected === marker.origin
  const foreign = route?.path.slice(1).filter(id => {
    const owner = board.hexes[id].controller
    return owner !== 'Unclaimed' && owner !== (marker.range === 1 ? marker.id : board.affiliate)
  })
  const atTask = board.taskHex === selected
  return <div className="board-advice small" aria-live="polite">
    <strong>{marker.label} · {here ? 'Here' : route ? route.distance + (route.distance===1?' step':' steps') : 'Outside ordinary land range'}</strong>
    {route && <>
      <div className="board-path">{route.path.map((id,i)=>{
        const edge = i && board.edges[edgeKey(route.path[i-1],id)]
        return <span key={id}>{i>0 && <span className="muted"> → </span>}{id}
          {edge?.road && ' (Road)'}{edge?.bridge && ' (Bridge)'}</span>
      })}</div>
      {route.needsRoad && <p>Requires a qualifying Road for the extra step.</p>}
      <p>{foreign.length ? 'Check passage through ' + foreign.join(', ') + '.' : isGm ? 'Check access and hostile occupation along the route.' : 'Ask the GM to confirm passage.'}</p>
      {isGm && preview && <button disabled={locked} onClick={()=>{
        if (window.confirm('Record ' + marker.label + ' movement along ' + route.path.join(' → ') + '? Confirm the operation, terrain and passage rights first.')) {
          onAction(moveAction(marker.id,selected))
        }
      }}>Record {marker.label} move</button>}
      {!preview && <p>Open <strong>Travel range</strong> to compare destinations{isGm ? ' and record a move' : ''}.</p>}
    </>}
    {!route && !here && <p>Check for a sea route, special passage or a later Turn. Unbridged rivers are excluded from this preview.</p>}
    {here && <p>{preview ? 'Select a numbered hex to review the route.' : isGm ? 'Select a destination and open Travel range to review and record a move.' : 'Choose a destination to see a possible route. The GM records movement.'}</p>}
    {atTask && <p>This is the active Task. Check its objective and the declared Stake before resolving the mission.</p>}
    {marker.range===2 && r.site && !r.resolved && <p><strong>Explore</strong> · {isGm ? 'During the operation, confirm the expedition outcome here. Claim a reward once for automatic Site XP.' : 'Ask about investigating ' + r.site + ' with Explore or another eligible mission.'}</p>}
    {r.site && r.resolved && <p>Site resolved. Revisiting earns no further exploration XP.</p>}
    {marker.range===2 && r.controller !== board.affiliate && r.controller !== 'Unclaimed' && <p><strong>Politics</strong> · Consider negotiating passage or resource rights with {r.controller}.</p>}
    {marker.range===2 && r.controller === 'Unclaimed' && !r.improvement && campaign.act>=2 &&
      <p><strong>Construct</strong> · A Frontier Outpost needs adjacency to affiliated territory or a supplied occupying Force. Check rights, 2 Gold, Stone 1 and Supply 1.</p>}
  </div>
}
