import { useState } from 'react'
import { ORDERS, PHASES, SEASONS, calendar, cardFor, orderState } from '../logic/companyOrders.js'
import { advanceTurn, baseXp, bonusXp, XP_CAP } from '../logic/limits.js'
import { developOrderId } from '../logic/retraining.js'
import { Commerce, Count, TradeHistory } from './Commerce.jsx'
import { defaultPCs, dividend } from '../logic/commerce.js'
import { TILE_ATLAS } from '../logic/board.js'

const location = id => TILE_ATLAS[id.slice(0, 2)]?.hexes.find(h => h.hex === id)?.location
const title = number => `${number} · ${cardFor(number).name}`

function CardText({ card, supremacy, act }) {
  const action = card.normalAction
  const effect = card.supremacy.effect
  return <div className="order-text">
    {card.role}
    {supremacy && <p><strong className="order-star">★ {card.supremacy.name}</strong> · {typeof effect === 'string' ? effect : Object.values(effect).join(' Or ')}</p>}
    {act === 1 && card.number === 7 && <p>{action.note}</p>}
    {act === 1 && card.number === 5 && <p>Seek contacts or future contracts. Patron and Doctrine slots remain locked.</p>}
    <details>
      <summary>How to play {card.name}</summary>
      {action.options ? action.options.map(option => <p key={option.name}><strong>{option.name}</strong> · {option.effect}</p>)
        : <p>{action.effect ?? action.opportunityPool ?? action.allowance}</p>}
      {action.acquisitionCost && <p>{action.acquisitionCost}</p>}
      {card.restrictions && <p>{card.restrictions}</p>}
      {supremacy && [2, 3, 4, 5].includes(card.number) && <p>Apply the discount once to combined eligible spending, with a minimum cost of 1 Gold.</p>}
    </details>
  </div>
}

function Restore({ state, isGm, locked, onOrder }) {
  const { index, legacy } = state
  const start = index - index % 4
  const [numbers, setNumbers] = useState(() => SEASONS.slice(0, index % 4).map((_, i) => legacy === start + i ? 3 : 0))
  if (!isGm) return <p>The GM is setting up this Year’s Order history. No XP or rewards will be replayed.</p>
  return <>
    <p>Resume this Year by recording the Orders already played. This only restores card use and Supremacy. Existing XP, Gold and projects stay in place.</p>
    {legacy !== null && <p>Develop was already recorded for {calendar(legacy).season} and will be preserved.</p>}
    <div className="board-toolbar">
      {numbers.map((number, i) => <label key={i}>{SEASONS[i]} <select value={number} disabled={locked || legacy === start + i}
        onChange={e => setNumbers(numbers.map((n, j) => i === j ? Number(e.target.value) : n))}>
        <option value={0}>Choose…</option>
        {ORDERS.map(card => <option key={card.number} value={card.number}
          disabled={card.number !== number && (numbers.includes(card.number) || (card.number === 3 && legacy !== null))}>
          {title(card.number)}
        </option>)}
      </select></label>)}
      <button className="primary" disabled={locked || numbers.includes(0)} onClick={() => {
        if (window.confirm('Save this Year’s Order history? These choices will be locked.')) onOrder({ type: 'restore', numbers })
      }}>Resume campaign</button>
    </div>
  </>
}

function Target({ id, onSelect }) {
  return id && <button className="board-link" onClick={() => onSelect(id)}>{id} · {location(id)}</button>
}

function Preparation({ campaign, state, isGm, selected, onSelect, onOrder, locked, onPreview }) {
  const [expanded, setExpanded] = useState(!isGm)
  const [number, setNumber] = useState(null)
  const [objective, setObjective] = useState('')
  const [target, setTarget] = useState(null)
  const used = state.annual.map(entry => entry.number)
  const proposal = campaign.orderProposal
  const card = cardFor(number)
  const matchesProposal = proposal && proposal.number === number && proposal.target === target && proposal.objective === objective.trim()
  const preview = n => {
    setNumber(n)
    onPreview?.(n)
  }
  const submit = () => {
    const prompt = isGm ? `Commit ${card.name} for ${state.season}? This locks the Order and starts the operation.`
      : proposal ? 'Replace the shared proposal for everyone?' : null
    if (!prompt || window.confirm(prompt)) onOrder({ type: isGm ? 'commit' : 'propose', number, objective, target })
  }
  return <>
    {isGm && <div className="board-toolbar">
      {!proposal && <span>Waiting for a player proposal.</span>}
      <button aria-expanded={expanded} onClick={() => {
        setExpanded(!expanded)
        if (expanded) preview(null)
      }}>{expanded ? 'Hide hand' : 'Select manually'}</button>
    </div>}
    {expanded && <>
      <p>{isGm ? 'Confirm the group’s choice after agreeing on the Stake and faction Maneuvers.' : 'Choose a card to discuss or propose to the group. The GM confirms the Order.'}
        {' '}<span className="order-star">★ Supremacy</span> {state.highest ? `above ${state.highest}` : 'on the first Order'} · Refresh in Spring</p>
      <div className="order-cards">
        {ORDERS.map(c => <button key={c.number} aria-pressed={number === c.number}
          disabled={used.includes(c.number)} onClick={() => preview(number === c.number ? null : c.number)}>
          <span>{c.number}</span> {c.name}
          {used.includes(c.number) ? <small>Used</small> : c.number > state.highest && <span className="order-star" aria-label="Supremacy">★</span>}
        </button>)}
      </div>
    </>}
    {proposal && !matchesProposal && <div className="board-toolbar">
      <strong>Proposed · {title(proposal.number)}</strong>
      {proposal.objective} <Target id={proposal.target} onSelect={onSelect}/>
      <button disabled={used.includes(proposal.number)} onClick={() => {
        preview(proposal.number); setObjective(proposal.objective); setTarget(proposal.target)
        if (proposal.target) onSelect(proposal.target)
      }}>Review proposal</button>
    </div>}
    {card && <>
      {!expanded && <strong>Review · {title(number)}</strong>}
      {number === 2 && <p>Choose a legal market for income or name one contract and its source in the objective. Target a resource hex for access.</p>}
      {number === 1 && selected && <p>Select a marked Site on the map and choose Target, or describe a reconnaissance objective.</p>}
      <CardText card={card} supremacy={number > state.highest} act={campaign.act}/>
      <div className="board-toolbar">
        <input aria-label="Order objective" placeholder="Objective or Stake (optional)" maxLength={160} value={objective}
          onChange={e => setObjective(e.target.value)}/>
        {target && <><Target id={target} onSelect={onSelect}/><button onClick={() => setTarget(null)}>Clear target</button></>}
        {selected && selected !== target && <button onClick={() => setTarget(selected)}>Target {selected}</button>}
        {matchesProposal && <span className="ok" role="status">{isGm ? 'Group proposal' : 'Shared with the group'}</span>}
        {(isGm || !matchesProposal) && <button className="primary" disabled={locked} onClick={submit}>{isGm ? 'Confirm' : 'Propose'} {card.name}</button>}
      </div>
    </>}
  </>
}

function Operation(props) {
  const { campaign, state, isGm, onSelect, onOrder, onNavigate, locked, unsaved, board, revision } = props
  const [count, setCount] = useState(null)
  const [manual, setManual] = useState('0')
  const participants = count ?? defaultPCs(campaign)
  const pcs = Number(participants), provinces = Number(manual)
  const valid = participants !== '' && manual !== '' && [pcs, provinces, pcs * (board?.tiles.length ?? provinces)].every(n => Number.isSafeInteger(n) && n >= 0)
  const receipt = valid ? dividend(campaign, board, pcs, provinces) : null
  const { current, phase, supremacy } = state
  const card = cardFor(current.number)
  const results = (campaign.explorations ?? []).filter(e => e.index === state.index && e.outcome !== 'prior')
  const next = advanceTurn(campaign)
  const xp = Math.min(XP_CAP, baseXp(campaign.format, next.act, next.turn) + bonusXp(campaign)) - campaign.xpTotal
  const needPatron = next.act > 1 && !campaign.patronFactionId
  const finish = next.status === 'completed' ? 'End campaign' : next.act !== campaign.act ? `Begin Act ${next.act}` : 'Complete Turn'
  return <>
    <div className="board-toolbar">
      <strong>{title(card.number)}</strong>
      {supremacy && <span className="order-star">★ Supremacy</span>}
      {current.objective} <Target id={current.target} onSelect={onSelect}/>
    </div>
    <CardText card={card} supremacy={supremacy} act={campaign.act}/>
    {card.number === 2 && <Commerce {...props}/>}
    {campaign.retrainDiscountOrder === developOrderId(campaign) && <p>Retraining saved 1 Gold. Apply at most 1 more Gold of Supremacy to other eligible projects at upkeep.</p>}
    {phase === 'operation' ? <>
      <p>{isGm ? 'Play the mission. Check access and costs, then record moves and outcomes. Stay here across sessions as needed.'
        : 'Plan your route and play the mission. The GM records results and opens Resolution Council.'}</p>
      {card.number === 3 && <p><button className="board-link" onClick={() => onNavigate('develop')}>Open Talent Retraining</button>
        {' '}· {campaign.retrainOrderUsed === developOrderId(campaign) ? 'Already used this Turn.' :
          isGm ? 'Review requests before closing this operation.' : 'Make a request before the operation closes.'}</p>}
      {card.number === 1 && !results.length && !campaign.pendingDiscovery && <p>{isGm ? 'Select the expedition hex to record success, failure or reconnaissance.' : 'The GM records the outcome. Choose a reward if two cards appear.'} Only a newly completed Site grants 5 XP per PC.</p>}
      {results.map(e => <p key={e.hex} role="status">{e.site} · {e.card ? 'Resolved · +' + e.xp + ' XP per PC' : e.outcome === 'scout' ? 'Scouted' : 'Expedition failed'}</p>)}
      {campaign.pendingDiscovery && <p>Finish the Discovery below before opening Resolution Council.</p>}
      {isGm && <button disabled={locked || !!campaign.pendingDiscovery} onClick={() => {
        if (window.confirm(card.number === 3 ? 'Open Resolution Council? Pending Retraining requests can no longer be approved.'
          : card.number === 2 && !campaign.commerce?.some(e => !e.external && e.index === state.index) ? 'Close Commerce without any income or contract?'
          : card.number === 1 && !results.length ? 'No expedition recorded. Close Explore without a reward?'
          : 'Finish the operation and open Resolution Council?')) onOrder({ type: 'resolve' })
      }}>Open Resolution Council</button>}
    </> : isGm ? <>
      <p>Record the political result, one Act marker and NPC actions. Settle rewards and upkeep, then pass Council Influence.</p>
      {next.act !== campaign.act && <div className="board-toolbar">
        <strong>Provincial Dividend</strong>
        <Count label="Participating PCs" value={participants} setValue={setCount} locked={locked}/>
        {!board && <Count label="Provinces at the table" value={manual} setValue={setManual} locked={locked}/>}
        <span role="status">{receipt ? `${receipt.provinces} Provinces × ${pcs} PCs · +${receipt.gold} Company Gold` : valid ? 'Already awarded' : 'Enter whole counts.'}</span>
      </div>}
      <div className="board-toolbar">
        <button onClick={() => onNavigate('company')}>Gold &amp; projects</button>
        <button onClick={() => onNavigate('gm')}>Bonus XP &amp; sponsor</button>
        <button className="primary" disabled={locked || needPatron || unsaved || !valid} onClick={() => {
          if (window.confirm(`Upkeep complete? ${finish} and grant ${xp} XP to each PC?${receipt ? ' Pay ' + receipt.gold + ' Company Gold in dividends.' : ''} This cannot be undone.`)) onOrder({ type: 'finish', pcs, provinces, revision })
        }}>{finish} (+{xp} XP)</button>
      </div>
      {needPatron && <p>Save a sponsoring faction in GM Controls to enter Act II.</p>}
      {unsaved && <p>Save or discard your edits in GM Controls before advancing.</p>}
    </> : <p>Review the map and Company rewards. The GM completes upkeep and advances the calendar for everyone.
      {receipt && board && ` Your faction holds ${receipt.provinces} Provinces. Each participating PC adds ${receipt.provinces} Gold to the treasury when Act ${next.act} begins. The GM confirms attendance.`}</p>}
  </>
}

function History({ state, onSelect }) {
  const { history, annual, phase } = state
  let high = 0, year = 0
  return <details className="order-history">
    <summary>Order history · {history.length}</summary>
    {phase !== 'complete' && <p>Unused this Year · {ORDERS.filter(c => !annual.some(entry => entry.number === c.number)).map(c => c.name).join(', ')}</p>}
    {history.map(entry => {
      const date = calendar(entry.index)
      if (date.year !== year) { year = date.year; high = 0 }
      const supremacy = entry.number > high
      high = Math.max(high, entry.number)
      return <p key={entry.index}>Year {year} · {date.season} · {title(entry.number)}
        {supremacy && <span className="order-star"> ★ Supremacy</span>} {entry.objective} <Target id={entry.target} onSelect={onSelect}/></p>
    })}
  </details>
}

export default function OrderHand(props) {
  const state = orderState(props.campaign)
  return <section className="panel order-hand small">
    <div className="board-title">
      <h2>Company Orders</h2>
      <strong aria-live="polite">{state.season} · Year {state.year} · {PHASES[state.phase]}</strong>
      {!!state.history.length && <History state={state} onSelect={props.onSelect}/>}
    </div>
    {state.needsSetup ? <Restore {...props} state={state}/> :
      state.phase === 'preparation' ? <Preparation key={state.index} {...props} state={state}/> :
      state.phase !== 'complete' && <Operation key={state.index} {...props} state={state}/>}
    <TradeHistory {...props}/>
  </section>
}
