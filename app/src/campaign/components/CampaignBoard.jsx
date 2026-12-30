import { useEffect, useRef, useState } from 'react'
import {
  adjacency, BOARD_FORMATS, CAPITALS, controllerNames, createBoard, defaultLayout, edgeKey,
  factionNames, hexGeometry, IMPROVEMENTS, provinceController, provinceCount,
  RECOMMENDED_FRONTIER, rotateTile, swapTiles, TILE_ATLAS,
} from '../logic/board.js'
import { initializeBoard, updateBoard, watchBoard } from '../cloud/boardCloud.js'
import StrategicMap, { controlColor, markersAt, RESOURCE_ICON } from './StrategicMap.jsx'
import { landRoutes, travelMarkers } from '../logic/boardGuide.js'
import { TurnGuide, HexGuide } from './BoardGuide.jsx'
import { DiscoveryDraw, DiscoveryHistory, SiteActions } from './Discoveries.jsx'
import { saveExpedition } from '../cloud/discoveryCloud.js'
import { orderState } from '../logic/companyOrders.js'
import { Supply } from './Commerce.jsx'
import { supplyNetwork } from '../logic/commerce.js'
import { saveCommerce } from '../cloud/commerceCloud.js'
import OrderHand from './OrderHand.jsx'
import { changeOrder } from '../cloud/campaignCloud.js'
import Toast from './Toast.jsx'
import './campaignBoard.css'

const coastLabels = ['East', 'Southeast', 'Southwest', 'West', 'Northwest', 'Northeast']
const hexLabel = id => id ? `${id} · ${TILE_ATLAS[id.slice(0, 2)]?.hexes.find(h => h.hex === id)?.location ?? ''}` : 'Not placed'
const factionRole = (board, name) => name === board.affiliate ? 'PC affiliate' : name === board.opposition ? 'Principal Opposition' : 'Independent power'

export function Setup({ campaign, disabled, onInitialize }) {
  const format = campaign.format
  const [tiles, setTiles] = useState(() => defaultLayout(
    CAPITALS.slice(0, BOARD_FORMATS[format].capital).map(t => t.id), RECOMMENDED_FRONTIER[format],
  ))
  const [affiliateChoice, setAffiliate] = useState('')
  const [oppositionChoice, setOpposition] = useState('')
  const [founderChoice, setFounder] = useState('')
  const [partyChoice, setParty] = useState('')
  const [selected, setSelected] = useState('N1-H')
  const [swapChoice, setSwap] = useState('')
  const factions = factionNames(tiles)
  const affiliate = factions.includes(affiliateChoice) ? affiliateChoice : factions[0]
  const opposition = factions.filter(f => f !== affiliate).includes(oppositionChoice) ? oppositionChoice : factions.find(f => f !== affiliate)
  const affiliateTile = tiles.find(t => TILE_ATLAS[t.id].grandFaction === affiliate)
  const founderHex = affiliateTile.id + '-' + (['H','A','B'].includes(founderChoice) ? founderChoice : 'H')
  const geometry = hexGeometry(tiles)
  const partyHex = geometry.some(h => h.id === partyChoice) ? partyChoice : affiliateTile.id + '-H'
  const setup = { format, tiles, affiliate, opposition, founderHex, partyHex, act: campaign.act }
  const preview = createBoard(setup)
  const tileId = geometry.find(h => h.id === selected)?.tileId ?? tiles[0].id
  const selectedTile = tiles.find(t => t.id === tileId)
  const replaceTile = (oldId, newId) => {
    setTiles(prev => prev.map(t => t.id === oldId ? { ...t, id: newId } : t))
    setSelected(newId + '-H')
    setSwap('')
  }

  return <div className="board-layout">
    <section className="panel board-main">
      <h2>Assemble the campaign map</h2>
      <p className="muted small">Preview the {geometry.length} hexes. Select any hex to rotate its Tri-Hex tile or swap its position. The tile layout is fixed once published.</p>
      <StrategicMap board={preview} selected={selected} onSelect={setSelected} />
      <div className="board-toolbar">
        <strong>{selectedTile.id} · {TILE_ATLAS[tileId].name}</strong>
        <button onClick={() => setTiles(prev => rotateTile(prev,tileId))}>Rotate 120°</button>
        <select aria-label="Swap selected tile with" value={swapChoice === tileId ? '' : swapChoice} onChange={e => setSwap(e.target.value)}>
          <option value="">Swap with…</option>{tiles.filter(t => t.id !== tileId).map(t => <option key={t.id} value={t.id}>{t.id} · {TILE_ATLAS[t.id].name}</option>)}
        </select>
        <button disabled={!swapChoice || swapChoice === tileId || !tiles.some(t => t.id === swapChoice)} onClick={() => { setTiles(prev => swapTiles(prev,tileId,swapChoice)); setSwap('') }}>Swap</button>
      </div>
      <BoardLegend board={preview} />
    </section>
    <section className="panel board-inspector">
      <h2>Campaign setup</h2>
      <p className="small">Choose the participating powers and confirm the capital and frontier tiles. Then set the Party’s sponsor, opponent and starting locations. Check that every capital can reach the frontier before publishing.</p>
      <p className="muted small">Grand Factions are campaign powers, distinct from the army-list Patron faction.</p>
      {['capital','developed','wild'].map(type => <fieldset className="board-fieldset" key={type}>
        <legend>{type === 'capital' ? 'Capital tiles' : type === 'developed' ? 'Developed frontier' : 'Wild frontier'}</legend>
        {tiles.filter(t => TILE_ATLAS[t.id].type === type).map(t => <label key={`${t.q},${t.r}`} className="field">Tile {t.id}
          <select value={t.id} onChange={e => replaceTile(t.id,e.target.value)}>{Object.values(TILE_ATLAS).filter(candidate => candidate.type === type && (candidate.id === t.id || !tiles.some(x=>x.id===candidate.id))).map(candidate =>
            <option key={candidate.id} value={candidate.id}>{candidate.id} · {candidate.grandFaction ?? candidate.name}</option>)}</select>
        </label>)}
      </fieldset>)}
      <label className="field">PC-affiliated Grand Faction<select value={affiliate} onChange={e => { setAffiliate(e.target.value); setParty('') }}>{factions.map(f => <option key={f}>{f}</option>)}</select></label>
      <label className="field">Principal Opposition<select value={opposition} onChange={e => setOpposition(e.target.value)}>{factions.filter(f=>f!==affiliate).map(f => <option key={f}>{f}</option>)}</select></label>
      <label className="field">Founder's Legacy Site<select value={founderHex.slice(-1)} onChange={e => setFounder(e.target.value)}>{TILE_ATLAS[affiliateTile.id].hexes.map(h => <option key={h.hex} value={h.hex.slice(-1)}>{h.hex} · {h.location}</option>)}</select></label>
      <label className="field">Starting Party location<select value={partyHex} onChange={e => setParty(e.target.value)}>{geometry.map(h=><option key={h.id} value={h.id}>{h.id} · {h.location}</option>)}</select></label>
      {campaign.act > 1 && <p className="bad small">This campaign is already in Act {campaign.act}. The board will begin with atlas defaults, not reconstruct past events; record existing outcomes after publishing.</p>}
      <p className="small muted">After publishing, record the actual river crossings, coastline and sea routes before using the board for movement.</p>
      <button className="primary" disabled={disabled} onClick={() => {
        if (window.confirm('Publish this map to all campaign members? Tile positions and participating Grand Factions will be fixed.')) onInitialize(setup)
      }}>Publish shared board</button>
    </section>
  </div>
}

function BoardLegend({ board }) {
  return <>
    <div className="board-legend small">
      <span><i className="party-key"/>PC Party</span><span><i className="selection-key"/>Selection</span>
      {Object.entries(RESOURCE_ICON).map(([name,icon])=><span key={name}>{icon} {name}</span>)}
      {Object.values(board.hexes).some(h => h.discovered) && <span className="discovered-key">Blue resource · Discovery</span>}
      <span>✦ Open Site</span><span>✓ Resolved</span>
    </div>
    <details className="board-reference"><summary>Factions, Forces and map symbols</summary>
      <div className="board-legend small">
        {factionNames(board.tiles).map(f => <span key={f}><i style={{ background: controlColor(f) }}/>{f} · {factionRole(board,f)}</span>)}
        <span><i style={{ background: controlColor('Local Authority') }}/>Local Authority</span>
        <span><i style={{ background: controlColor('Unclaimed') }}/>Unclaimed</span>
      </div>
      <p>Hex fill shows political control. Two controlled hexes give a Province majority, shown by a faction-colored ◆ on the primary hex.</p>
      <p>Colored shields locate NPC Forces. The white shield marks the Company Force. Select any hex for the full names and details.</p>
      <div className="board-legend small">
        <span>▣ Improvement</span><span>⚑ Active Task</span><span>● Political Influence</span>
        <span><i className="road-key"/>Road</span><span><i className="river-key"/>River or coast</span><span><i className="bridge-key"/>Bridge</span>
      </div>
    </details>
  </>
}

export function Inspector({ board, selected, campaign, editable, locked = false, onAction, onSelect, children }) {
  const geometry = hexGeometry(board.tiles)
  const h = geometry.find(h=>h.id===selected)
  const r = board.hexes[selected], neighbors = adjacency(board.tiles)[selected]
  const province = provinceController(board,h.tileId)
  const [move, setMove] = useState('party')
  const [sea, setSea] = useState('')
  const act = (type, extra = {}) => onAction({ type, hex: selected, ...extra })
  const controllers = controllerNames(board.tiles).filter(c => c === 'Unclaimed' || factionNames(board.tiles).includes(c) || c === h.startingController)
  const seaChoices = geometry.filter(g => g.id !== selected && board.hexes[g.id].coast.length)
  const routes = board.seaRoutes.filter(key=>key.split('|').includes(selected)).map(key=>key.split('|').find(id=>id!==selected))
  const placements = markersAt(board,selected)
  return <section className="panel board-inspector">
    <div className="board-inspector-head"><span className="tag">{selected}</span><h2>{h.location}</h2><span className="muted small">{TILE_ATLAS[h.tileId].name}</span></div>
    {children}
    <dl className="board-details">
      <dt>Political control</dt><dd style={{color:controlColor(r.controller)}}>{r.controller}</dd>
      <dt>Province</dt><dd>{province ?? 'No Grand Faction majority'}</dd>
      <dt>Printed resources</dt><dd>{h.resources.join(', ') || 'None'}</dd>
      {r.discovered && <><dt>Discovered source</dt><dd>{r.discovered} · {r.connected ? 'Rights confirmed' : 'Access unconfirmed'}</dd></>}
      {r.fixedReward && <><dt>Fixed reward</dt><dd>{r.fixedReward.label} · {r.fixedReward.gold} Gold</dd></>}
      {r.supplyBlocked && <><dt>Supply</dt><dd>Blocked</dd></>}
      <dt>Influence</dt><dd>{r.influence.join(', ') || 'None'}</dd>
      <dt>Exploration Site</dt><dd>{r.site ? `${r.site} · ${r.resolved ? 'Resolved' : 'Unresolved'}` : 'None'}</dd>
      <dt>Improvement</dt><dd>{r.improvement ?? 'None'}</dd>
      <dt>Strategic markers</dt><dd>{placements.join(', ') || 'None'}{board.taskHex === selected ? ' · Active Task' : ''}</dd>
    </dl>
    {editable && <details className="board-reference">
      <summary>GM controls · Outcomes and markers</summary>
      <fieldset className="board-fieldset" disabled={locked}>
      <legend>GM controls</legend>
      <p>Changes save immediately. Only record extra rewards manually.</p>
      <label className="field">Political control<select value={r.controller} onChange={e=>act('control',{value:e.target.value})}>{controllers.map(c=><option key={c}>{c}</option>)}</select></label>
      <p className="small muted">Influence markers (maximum two per faction, across the map)</p>
      <div className="board-influence">{factionNames(board.tiles).map(f=><label className="choice small" key={f}><input type="checkbox" checked={r.influence.includes(f)} onChange={()=>act('influence',{faction:f})}/>{f}</label>)}</div>
      <label className="field">Principal Improvement<select value={r.improvement ?? ''} onChange={e=>act('improvement',{value:e.target.value||null})}><option value="">None</option>{IMPROVEMENTS.map(i=><option key={i} disabled={i==='Port'&&!r.coast.length}>{i}</option>)}</select></label>
      <label className="choice small"><input type="checkbox" checked={!!r.supplyBlocked} onChange={()=>act('supplyBlocked')}/>Block supply here (occupation or terrain)</label>
      {(r.controller === board.affiliate || r.supplyBase) && <label className="choice small"><input type="checkbox" checked={!!r.supplyBase} onChange={()=>act('supplyBase')}/>Additional supply base while controlled</label>}
      <p>Use manual placement for setup, corrections or special travel. This bypasses the travel preview.</p>
      <label className="field">Place or move strategic marker<select value={move} onChange={e=>setMove(e.target.value)}>
        <option value="party">PC Party</option>{campaign.act>=2&&<option value="company">Company Force</option>}{Object.keys(board.forces).map(f=><option key={f} value={f}>{f} Force</option>)}
      </select></label>
      <div className="board-toolbar"><button onClick={()=>act(move==='party'||move==='company'?move:'force',{faction:move})}>Place here</button><button onClick={()=>act('task')}>{board.taskHex===selected?'Clear Task marker':'Set Task here'}</button></div>
    </fieldset></details>}
    <details className="board-reference">
      <summary>Neighbors, crossings and sea routes</summary>
      <fieldset className="board-fieldset" disabled={editable && locked}>
      <legend>Edges and geography</legend>
      {editable && <p>Mark a river before adding a Bridge. Mark two coastal hexes to connect a sea route.</p>}
      {neighbors.map((id,i) => {
        const edge = id && board.edges[edgeKey(selected,id)]
        return <div className="board-edge" key={i}>
          <div className="small"><span className="muted">{coastLabels[i]} · </span>{id ? <button className="board-link" onClick={()=>onSelect(id)}>{id}</button> : 'Map boundary'}</div>
          {id ? editable ? <div className="board-edge-controls">{['road','river','bridge','supplyBlocked'].map(kind=><label className="choice small" key={kind}><input type="checkbox" disabled={kind==='bridge'&&!edge?.river} checked={edge?.[kind]===true} onChange={()=>act('edge',{other:id,value:kind})}/>{kind==='supplyBlocked'?'block supply':kind}</label>)}</div>
            : <span className="muted small">{['road','river','bridge','supplyBlocked'].filter(kind=>edge?.[kind]).map(kind=>kind==='supplyBlocked'?'supply blocked':kind).join(', ')||'Ordinary edge'}</span>
            : editable ? <label className="choice small"><input type="checkbox" checked={r.coast.includes(i)} onChange={()=>act('coast',{side:i})}/>Coast</label>
            : r.coast.includes(i) ? <span className="small">Coast</span> : null}
        </div>
      })}
      <h3>Sea routes</h3>
      {routes.length ? routes.map(id=><div className="board-toolbar small" key={id}><button className="board-link" onClick={()=>onSelect(id)}>{hexLabel(id)}</button>{editable&&<button onClick={()=>act('seaRoute',{other:id})}>Remove</button>}</div>) : <p className="muted small">None recorded</p>}
      {editable&&r.coast.length>0&&<div className="board-toolbar"><select aria-label="Connect sea route" value={sea} onChange={e=>setSea(e.target.value)}><option value="">Connect to…</option>{seaChoices.filter(g=>!routes.includes(g.id)).map(g=><option key={g.id} value={g.id}>{g.id} · {g.location}</option>)}</select><button disabled={!sea||routes.includes(sea)} onClick={()=>{act('seaRoute',{other:sea});setSea('')}}>Add</button></div>}
    </fieldset></details>
  </section>
}

export default function CampaignBoard({ campaign, user, isGm, onNavigate, unsaved, offline }) {
  const [snapshot, setSnapshot] = useState(null)
  const [ready, setReady] = useState(false)
  const [cached, setCached] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => watchBoard(campaign.id, (data,meta) => {
    setSnapshot(data); setReady(true); setCached(meta.fromCache || meta.hasPendingWrites)
  }, e => { setError(e.message); setReady(false) }), [campaign.id])
  const board = snapshot?.state
  const editable = isGm && campaign.status !== 'completed'
  const locked = cached || busy || offline
  const run = async fn => {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const orders = { campaign, isGm, locked, onNavigate, unsaved, board, revision: snapshot?.revision,
    onTrade: action => run(() => saveCommerce(campaign, user.uid, snapshot?.revision, action)),
    onOrder: action => run(() => changeOrder(campaign, user.uid, action)) }
  return <div className="campaign-board">
    {ready && !board && !cached && <OrderHand {...orders}/>}
    <Toast message={error} kind="bad" />
    {!ready ? <p role="status">{error || 'Loading strategic board…'}</p> : !board ? cached ? <p role="status">Waiting for the server to confirm board setup.</p>
      : isGm && campaign.status !== 'completed' ? <Setup campaign={campaign} disabled={!editable || locked} onInitialize={setup=>run(()=>initializeBoard(campaign.id,user.uid,setup))}/>
      : <section className="panel"><h2>No strategic board yet</h2><p>{campaign.status === 'completed' ? 'This campaign ended without a published map.' : 'The GM publishes the map after setup. While you wait, prepare your Hero in My Character.'}</p></section>
      : board.version !== 1 ? <p className="bad">This board requires a newer app version.</p>
      : <>
        {cached&&<p role="status" className="small bad">Showing cached or synchronizing board data. Editing is disabled until connected.</p>}
        {busy&&<p role="status" className="small muted">Saving board change…</p>}
        <PublishedBoard onExplore={action => run(() => saveExpedition(campaign, user.uid, snapshot.revision, action))}
          orders={orders} board={board} campaign={campaign} isGm={isGm} locked={locked}
          onAction={action=>run(()=>updateBoard(campaign.id,user.uid,snapshot.revision,action))}/>
      </>}
  </div>
}

export function PublishedBoard({ board, campaign, isGm, locked, onAction, orders, onExplore }) {
  const [selected, setSelected] = useState('')
  const [preview, setPreview] = useState(false)
  const [overlay, setOverlay] = useState(false)
  const network = supplyNetwork(campaign, board)
  const inspector = useRef(null)
  const map = useRef(null)
  const [previewOrder, setPreviewOrder] = useState(null)
  const turn = orderState(campaign)
  const exploring = (turn.phase === 'preparation' && previewOrder === turn.index) ||
    (turn.phase === 'operation' && turn.current.number === 1 && !campaign.pendingDiscovery)
  const discoveryProps = { campaign, board, isGm, locked, onExplore }
  const [markerId, setMarkerId] = useState('party')
  const active = campaign.status !== 'completed'
  const editable = active && isGm
  const markers = travelMarkers(board,campaign.act,isGm)
  const marker = (active && preview && markers.find(m=>m.id===markerId)) || markers[0]
  const routes = landRoutes(board,marker)
  const current = board.hexes[selected] ? selected : turn.current?.target ?? board.partyHex
  const partyRoutes = exploring ? landRoutes(board, markers[0]) : null
  const nearby = exploring ? Object.entries(board.hexes)
    .filter(([id, h]) => h.site && !h.resolved && (id === board.partyHex || partyRoutes[id]))
    .sort(([a], [b]) => (partyRoutes[a]?.distance ?? 0) - (partyRoutes[b]?.distance ?? 0)) : []
  const range = active && preview
  const positions = [
    ['PC Party',board.partyHex], ['Company Force',board.companyHex],
    ...Object.entries(board.forces).map(([f,h])=>[f+' Force',h]), ['Active Task',board.taskHex],
  ]
  return <>
    {orders && <OrderHand {...orders} selected={current} onSelect={setSelected}
      onPreview={n => setPreviewOrder(n === 1 ? turn.index : null)}/>}
    {campaign.pendingDiscovery && <DiscoveryDraw key={campaign.pendingDiscovery.hex} {...discoveryProps}/>}
    <DiscoveryHistory {...discoveryProps} onSelect={setSelected}/>
    <div className="board-layout">
    <section className="panel board-main" ref={map} tabIndex={-1}>
      <div className="board-title"><h2>Strategic map</h2>
        <span className="small">Party · {hexLabel(board.partyHex)}</span>
      </div>
      <p className="board-hint small">{active ? (isGm
        ? 'Select a hex to inspect it. Preview travel or open GM controls to record the outcome.'
        : 'Select a hex to inspect it. Preview a route to discuss with your group. The GM saves changes.')
        : 'Select a hex to inspect the final map.'}</p>
      <Supply network={network} selected={current} overlay={overlay} onSelect={id => {
        setSelected(id); setPreview(false); setOverlay(true)
        map.current.focus()
      }}/>
      {exploring && !overlay && <div className="expedition-routes small">
        <strong>{nearby.length ? 'Open Sites in Party range' : 'No open Sites in Party range'}</strong>
        {!!nearby.length && <select aria-label="Open Sites in Party range" value={nearby.some(([id]) => id === current) ? current : ''}
          onChange={e => setSelected(e.target.value)}>
          <option disabled value="">Inspect a Site…</option>
          {nearby.map(([id, h]) => {
            const route = partyRoutes[id]
            return <option key={id} value={id}>{h.site} · {route ? route.distance + (route.distance === 1 ? ' step' : ' steps') : 'Here'}
              {route?.needsRoad ? ' via Road' : ''}</option>
          })}
        </select>}
        <span>{nearby.length ? 'Blue rings show land reach. ' : ''}Confirm passage or special access with the GM.</span>
      </div>}
      {range && <div className="board-travel small">
        <label>Preview from <select value={marker.id} onChange={e=>{
          const next = markers.find(m=>m.id===e.target.value)
          setMarkerId(next.id)
          setSelected(next.origin)
        }}>{markers.map(m=><option key={m.id} value={m.id}>{m.label} · {m.origin}</option>)}</select></label>
        <p>{marker.range===1 ? 'Warfare allows 1 step.' : marker.id==='company' ? 'Mobilize allows 2 steps.' : 'Party travel allows 2 steps during an appropriate operation.'} Numbers show distance by land. Gold circles require a qualifying Road for one extra step. The GM checks passage, terrain and occupation.</p>
      </div>}
      <StrategicMap board={board} network={overlay ? network : null} partyRoutes={overlay ? null : partyRoutes} selected={current} onSelect={setSelected} onFindParty={()=>setMarkerId('party')}
        routes={range ? routes : null} origin={range ? marker.origin : null}>
        <button aria-pressed={overlay} onClick={() => {
          setOverlay(v => !v); setPreview(false); setMarkerId('party')
        }}>Supply Network</button>
        {active && <button aria-pressed={range} onClick={()=>{
          setOverlay(false)
          if (range) setMarkerId('party')
          setPreview(v=>!v)
        }}>Travel range</button>}
      </StrategicMap>
      <button className="board-jump small" onClick={()=>inspector.current.focus()}>Inspect {hexLabel(current)} ↓</button>
      <BoardLegend board={board}/>
      <details className="board-reference"><summary>Strategic positions and Provinces · {Object.values(board.hexes).filter(h=>h.site&&!h.resolved).length} open Sites</summary>
        <div className="board-marker-list small">
          {positions.map(([label,loc])=><div key={label}>{label} · {loc ? <button className="board-link" onClick={()=>setSelected(loc)}>{hexLabel(loc)}</button>
            : label==='Company Force' && campaign.act===1 ? 'Unlocks in Act II' : 'Not placed'}</div>)}
        </div>
        <div className="board-summary">{factionNames(board.tiles).map(f=><span className="board-stat" key={f}>
          <i style={{background:controlColor(f)}}/>{f} · {provinceCount(board,f)}</span>)}</div>
      </details>
    </section>
    <div className="board-sidebar" ref={inspector} tabIndex={-1}>
      <button className="board-jump small" onClick={()=>map.current.focus()}>↑ Back to map</button>
      <section className="panel board-guide"><TurnGuide campaign={campaign} isGm={isGm}/></section>
      <Inspector board={board} selected={current} key={current} campaign={campaign}
        editable={editable} locked={locked} onSelect={setSelected} onAction={onAction}>
        <SiteActions key={turn.index} {...discoveryProps} selected={current}/>
        {editable && campaign.act>=2 && !board.companyHex && <button disabled={locked}
          onClick={()=>onAction({type:'company',hex:board.partyHex})}>Place Company Force with Party</button>}
        <HexGuide {...{board, campaign, isGm, locked, onAction}} selected={current}
          marker={marker} routes={routes} preview={range}/>
      </Inspector>
    </div>
    </div>
  </>
}
