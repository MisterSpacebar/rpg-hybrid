import { useEffect, useState } from 'react'
import { hexGeometry, edgeKey } from '../logic/board.js'
import { calendar, orderState } from '../logic/companyOrders.js'
import { activeContract, contractCost, CONTRACTS, defaultPCs, lastTurn } from '../logic/commerce.js'
import { goldForRecruitment } from '../logic/economy.js'
import { loadRewards } from '../cloud/discoveryCloud.js'
import { RESOURCE_ICON } from './StrategicMap.jsx'

const season = i => `${calendar(i).season} Y${calendar(i).year}`
const gold = n => (n > 0 ? '+' : '') + n + ' Gold'
const valid = n => n !== '' && Number.isSafeInteger(Number(n)) && Number(n) >= 0

export function Count({ label, value, setValue, locked }) {
  return <label>{label} <input className="trade-count" type="number" min="0" step="1" value={value}
    disabled={locked} onChange={e => setValue(e.target.value)}/></label>
}

function Receipt({ entry, index, isGm, locked, onTrade }) {
  const active = activeContract(entry, index)
  return <p>
    <strong>{entry.kind === 'income' ? 'Earn Income' : CONTRACTS[entry.kind]}</strong>
    {entry.kind === 'income' ? ` · ${entry.pcs} PCs${entry.bonus ? ' + 1 Supremacy' : ''}` : <>
      {' '}{entry.hex} {entry.resource} {entry.route?.replace('|', ' ↔ ')} {entry.name} · {entry.terms}
      {' · '}{entry.revoked ? 'Ended by GM' : !active ? 'Expired' : entry.through == null ? 'Permanent' : 'Through ' + season(entry.through)}
    </>}
    {' · '}{entry.external ? 'Existing agreement' : gold(entry.gold)}
    {entry.price > -entry.gold && ' (saved 1)'}
    {entry.standardPrice != null && entry.standardPrice !== entry.price && ` · negotiated ${entry.price} instead of ${entry.standardPrice}`}
    {active && entry.kind !== 'hire' && isGm && <button className="board-link" disabled={locked}
      onClick={() => window.confirm('End this agreement now without a refund?') && onTrade({ type: 'revoke', id: entry.id })}> End agreement</button>}
  </p>
}

function Terms({ campaign, board, state, onTrade, locked, external, selected }) {
  const [kind, setKind] = useState(board ? 'resource' : 'trade')
  const [hex, setHex] = useState(state.current?.target ?? selected)
  const [resource, setResource] = useState('')
  const [route, setRoute] = useState(board?.seaRoutes[0] ?? '')
  const [terms, setTerms] = useState('')
  const [through, setThrough] = useState('')
  const [price, setPrice] = useState('0')
  const [unit, setUnit] = useState('')
  const [negotiated, setNegotiated] = useState(false)
  const [formations, setFormations] = useState([])
  const [error, setError] = useState('')
  const hire = kind === 'hire'
  useEffect(() => {
    if (!hire) return
    let live = true
    loadRewards().then(data => {
      if (live) setFormations(data.formations.filter(f => !f.guardian))
    }).catch(e => { if (live) setError(e.message) })
    return () => { live = false }
  }, [hire])
  const profile = formations.find(f => f.key === unit)
  const normal = profile ? goldForRecruitment(profile.points) : null
  const base = external ? 0 : hire && !negotiated ? normal : valid(price) ? Number(price) : null
  const cost = base === null ? null : contractCost(base, state.supremacy && !external)
  const locations = board ? hexGeometry(board.tiles) : []
  const symbols = locations.find(h => h.id === hex)?.resources ?? []
  const source = symbols.includes(resource) ? resource : symbols[0]
  const balance = campaign.goldBalance ?? 0
  const canHire = campaign.act >= 2 && campaign.patronFactionId
  const submit = () => {
    if (window.confirm(external ? 'Record these existing terms without spending Gold or an Order?'
      : `Confirm legal access${hire ? ', slots and deployment eligibility' : ''} for ${CONTRACTS[kind]}? Pay ${cost} Gold and forgo Commerce income?`)) {
      onTrade({ type: external ? 'agreement' : 'settle', kind, hex, resource: source, route, terms, unit, negotiated, price: base,
        through: through === '' ? null : Number(through), confirmed: true })
    }
  }
  return <>
    <div className="board-toolbar">
      <label>Contract <select value={kind} onChange={e => { setKind(e.target.value); setNegotiated(false); setPrice('0') }}>
        {Object.entries(CONTRACTS).filter(([k]) => (!external || k !== 'hire') &&
          (board || !['resource', 'passage', 'maritime'].includes(k))).map(([k, label]) =>
          <option key={k} value={k} disabled={k === 'hire' && !canHire}>{label}</option>)}
      </select></label>
      {['resource','passage'].includes(kind) && <label>Hex <select value={hex}
        onChange={e => { setHex(e.target.value); setResource('') }}>
        {locations.map(h => <option value={h.id} key={h.id}>{h.id} · {h.location}</option>)}
      </select></label>}
      {kind === 'resource' && (source ? <label>Right <select value={source} onChange={e => setResource(e.target.value)}>
        {symbols.map(r => <option key={r}>{r}</option>)}</select></label> : 'Choose a hex with printed resources.')}
      {kind === 'maritime' && (board.seaRoutes.length ? <label>Sea route <select value={route} onChange={e => setRoute(e.target.value)}>
        <option value="">Select…</option>{board.seaRoutes.map(r => <option key={r} value={r}>{r.replace('|', ' ↔ ')}</option>)}
      </select></label> : 'Establish a sea route under Neighbors first.')}
      {hire && <label>Formation <select value={unit} onChange={e => { setUnit(e.target.value); setNegotiated(false) }}>
        <option value="">{error || 'Select a profile…'}</option>
        {formations.map(f => <option key={f.key} value={f.key}>{f.name} · {f.factionId ?? 'Generic'} · {f.points} pts</option>)}
      </select></label>}
      <label>Duration <select value={through} onChange={e => setThrough(e.target.value)}>
        <option value="">Permanent</option>
        {Array.from({ length: lastTurn(campaign) - state.index + 1 }, (_, i) => state.index + i).map(i =>
          <option key={i} value={i}>Through {season(i)}{i === state.index && ' (this Turn)'}</option>)}
      </select></label>
      {hire && profile && <label className="choice"><input type="checkbox" checked={negotiated}
        onChange={e => { setNegotiated(e.target.checked); setPrice(String(normal)) }}/>Negotiated price (normally {normal} Gold)</label>}
      {!external && (!hire || negotiated) && <Count label="Agreed Gold" value={price} setValue={setPrice}/>}
    </div>
    <p>{kind === 'resource' ? 'Grants the printed symbol only. Supply still needs a route.'
      : kind === 'passage' ? 'Allows supply through this hex. Resource rights are separate.'
      : kind === 'maritime' ? 'Authorizes this sea link and passage at its endpoints.'
      : hire ? 'Check the legal source, slots and deployment limits. Temporary hires leave the roster after the selected Turn.'
      : 'Record the specific benefit here. Apply its effects at the table.'}
      {!external && !canHire && ' Hire formations from Act II with a sponsor.'}</p>
    <div className="board-toolbar">
      <input value={terms} maxLength={160} aria-label="Contract terms" placeholder="Legal source, obligations and terms" onChange={e => setTerms(e.target.value)}/>
      {!external && cost !== null && <span>{base > cost && '★ −1 · '}{cost} Gold · {cost > balance ? 'Insufficient funds' : (balance - cost) + ' left'}</span>}
      <button className="primary" disabled={locked || (hire && !profile) || !terms.trim() || cost === null || cost > balance ||
        (kind === 'resource' && !source) || (kind === 'maritime' && !board.seaRoutes.includes(route))}
        onClick={submit}>{external ? 'Record agreement' : 'Confirm contract'}</button>
    </div>
  </>
}

export function Commerce(props) {
  const { campaign, state, isGm, locked, onTrade } = props
  const [income, setIncome] = useState(true)
  const [count, setCount] = useState(null)
  const pcs = count ?? defaultPCs(campaign)
  const amount = Number(pcs) + Number(state.supremacy)
  const entry = campaign.commerce?.find(e => !e.external && e.index === state.index)
  if (entry) return <div role="status"><Receipt entry={entry} index={state.index}/></div>
  if (state.phase !== 'operation') return <p>Closed without a Commerce payout.</p>
  if (!isGm) return <p>Agree on a legal market for {state.supremacy ? '1 Gold per PC plus 1 for the Company' : '1 Gold per PC'}, or propose a single contract instead. {props.board && 'Check regional access below. '}The GM confirms the outcome.</p>
  return <div className="trade-mode">
    <div className="board-toolbar">
      <button aria-pressed={income} onClick={() => setIncome(true)}>Earn Income</button>
      <button aria-pressed={!income} onClick={() => setIncome(false)}>Secure Contract</button>
      <span>Choose one · {campaign.goldBalance ?? 0} Company Gold</span>
    </div>
    {income ? <>
      <p>Confirm a legal market, settlement or institution. Your affiliated Capital normally qualifies. Adjust for absences or solo play.</p>
      <div className="board-toolbar">
        <Count label="Participating PCs" value={pcs} setValue={setCount} locked={locked}/>
        {state.supremacy && '★ +1 Company Gold'}
        <button className="primary" disabled={locked || !valid(pcs) || !Number(pcs)} onClick={() => {
          if (window.confirm(`Confirm legal market access and collect ${amount} Gold instead of a contract?`))
            onTrade({ type: 'settle', kind: 'income', pcs: Number(pcs), confirmed: true })
        }}>Collect {Number(pcs) ? amount : 0} Gold</button>
      </div>
    </> : <Terms {...props}/>}
  </div>
}

export function TradeHistory(props) {
  const { campaign, isGm, board, selected, locked, onTrade } = props
  const state = orderState(campaign)
  const entries = campaign.commerce ?? [], dividends = campaign.dividends ?? []
  const index = state.index + Number(state.phase === 'complete')
  const active = entries.filter(e => activeContract(e, index))
  const editable = isGm && state.phase !== 'complete'
  if (!entries.length && !dividends.length && !(editable && board)) return null
  return <details className="board-reference">
    <summary>Trade &amp; dividends · {active.length} active contracts</summary>
    {dividends.map(d => <p key={d.act}>Act {d.act} · {d.pcs} PCs × {d.provinces} Provinces ({d.tiles?.join(', ') || (d.tiles ? 'none' : 'table count')}) · {gold(d.gold)}</p>)}
    {entries.slice().reverse().map(entry => <div key={entry.id}><small>{season(entry.index)}</small>
      <Receipt {...{ entry, index, isGm: editable, locked, onTrade }}/></div>)}
    {editable && board && <details><summary>Record rights from Politics or an existing agreement</summary>
      <p>Only use this for rights already earned outside Commerce. This does not spend an Order or Gold.</p>
      <Terms key={campaign.commerceRevision ?? 0} {...{ campaign, state, selected, board, onTrade, locked }} external/>
    </details>}
  </details>
}

export function Supply({ network, onSelect, overlay, selected }) {
  const { paths, ratings, sources, links, roots } = network
  const path = paths[selected]
  return <>
    <details className="board-reference regional">
      <summary>Regional access {Object.entries(ratings).map(([name, rating]) =>
        <span key={name}>{RESOURCE_ICON[name]} {name} {rating}/3</span>)}</summary>
      <p>Each connected source counts once, up to 3. Projects reuse access. Political Influence markers grant no resources.</p>
      <div className="source-list">{Object.keys(ratings).map(name => <div key={name}>
        <strong>{name} · {sources.filter(s => s.available && s.name === name).length} connected</strong>
        {sources.filter(s => s.name === name).sort((a,b) => b.available - a.available).map(s =>
          <div key={s.id + s.discovery}><button className="board-link" onClick={event => {
            event.currentTarget.closest('details').open = false
            onSelect(s.id)
          }}>
            {s.id} · {s.location}{s.discovery && ' (Discovery)'}</button>
            <div className={s.available ? 'ok' : 'muted'}>{s.available ? '✓ ' : ''}{s.reason}</div></div>)}
      </div>)}</div>
    </details>
    {overlay && <div className="small board-travel">
      <strong>Supply Network · {roots.length ? 'Bases at ' + roots.join(', ') : 'No controlled base'}</strong>
      <p>Green rings show reachable hexes. Select one to trace supply. A connected hex still needs resource rights.</p>
      <span role="status">{path ? path.map((id, i) => i ? ' — ' + links[edgeKey(path[i-1], id)] + ' → ' + id : id).join('') : selected + ' · No legal route. Check passage, crossings and blockades.'}</span>
    </div>}
  </>
}
