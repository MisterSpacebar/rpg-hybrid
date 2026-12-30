import { useEffect, useState } from 'react'
import { availableCards, benefits, benefitStatus, discovery, formationOptions, prompts, rewardFor } from '../logic/discoveries.js'
import { calendar, orderState } from '../logic/companyOrders.js'
import { goldForRecruitment } from '../logic/economy.js'
import { XP_CAP } from '../logic/limits.js'
import { loadRewards } from '../cloud/discoveryCloud.js'

// A landscape and a distinct emblem for each Appendix G card.
const emblems = {
  'G-D1': 'M-10 -12L10 11M-10 11L10 -12M-11 4L-4 11M11 4L4 11',
  'G-D2': 'M-10 -3L0 -13L10 -3L0 13ZM-10 -3H10M0 -13L-4 -3L0 13L4 -3Z',
  'G-D3': 'M-12 -2L-7 -10H7L12 -2ZM-9 -1V10H9V-1M-3 10V3H3V10',
  'G-D4': 'M0 12V-9M0 5Q-9 5 -8 -2Q-2 -2 0 5Q9 5 8 -2Q2 -2 0 5M0 -4L-6 -10M0 -4L6 -10',
  'G-D5': 'M-11 10H11M-9 10V0A9 9 0 0 1 9 0V10M-10 0H10M0 0L10 -11',
  'G-D6': 'M-12 -6H12L7 0H3L5 8H-6L-4 0H-7Z M-8 8H7M1 -11V-9',
  'G-D7': 'M-11 9V-5Q-11 -12 0 -12T11 -5V9ZM-11 -2H11M-2 -3H2V2H-2Z',
  'G-D8': 'M-8 12V-12L10 -9L6 -3L10 3L-8 0',
  'G-D9': 'M0 -12V4M-9 1L-1 -11M2 -8L9 1H2M-11 4H11L6 10H-6Z',
  'G-D10': 'M0 -13L4 -4L12 0L4 4L0 13L-4 4L-12 0L-4 -4ZM0 -12V12M-12 0H12',
  'G-D11': 'M-10 -8L0 -12L10 -8V0Q10 7 0 12Q-10 7 -10 0ZM0 -11V10',
  'G-D12': 'M-8 10L-6 -9L0 -13L6 -9L8 10ZM0 -6L3 -1L0 4L-3 -1Z',
}
function Illustration({ id }) {
  return <svg aria-hidden="true" viewBox="0 0 280 72" className="discovery-art">
    <circle cx="140" cy="37" r="27" fill="#d9ba81"/>
    <path fill="#506c78" d="M0 30L29 11L53 34L78 16L124 58L180 41L208 15L221 28L245 8L280 32V72H0Z"/>
    <path fill="#283f4b" d="M0 21L32 45L77 30L132 64L201 46L236 27L280 43V72H0Z"/>
    <path fill="#141f29" d="M0 36L51 59L83 50L143 68L230 49L280 29V72H0Z"/>
    <g transform="translate(140 36)" strokeLinecap="round" strokeLinejoin="round">
      <circle r="21" fill="#1b2b35" stroke="#ffe0a5" strokeWidth="2"/>
      <path d={emblems[id] ?? emblems['G-D7']} fill="none" stroke="#ffe0a5" strokeWidth="2"/>
    </g>
  </svg>
}

function DiscoveryCard({ id, site, chosen, children }) {
  const card = discovery(id)
  const rewards = card?.reward.chooseOne ?? card?.reward ?? (id === 'fixed'
    ? [site.fixedReward.label, site.fixedReward.gold + ' Gold'] : ['The deck is exhausted. Gain 2 Gold.'])
  return <article className={'discovery-card' + (chosen ? ' chosen' : '')}>
    <Illustration id={id}/>
    <div>
      <small>{card?.discoveryType ?? 'Site reward'}</small>
      <h3>{card?.name ?? (id === 'fixed' ? 'Fixed reward' : 'Last reserves')}</h3>
      {card && <p className="muted"><em>{card.flavor}</em></p>}
      {card?.reward.chooseOne && <strong>Choose one</strong>}
      {[rewards].flat().map((r, i) => <p key={i}>{r}</p>)}
      {card && <details><summary>Conditions</summary>{card.notes.map(n => <p key={n}>{n}</p>)}</details>}
      {children}
    </div>
  </article>
}

function Claim({ card, locked, site, campaign, send }) {
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('equipment')
  const [unit, setUnit] = useState('')
  const [gear, setGear] = useState([])
  const [notes, setNotes] = useState([])
  const cache = card === 'G-D9' || (card === 'G-D1' && mode === 'equipment')
  const formation = ['G-D8', 'G-D11'].includes(card) || (card === 'G-D1' && !cache)
  const needsCatalog = cache || formation
  useEffect(() => {
    if (!needsCatalog) return
    let stopped = false
    loadRewards().then(result => { if (!stopped) setCatalog(result) })
      .catch(e => { if (!stopped) setError(e.message) })
    return () => { stopped = true }
  }, [needsCatalog])
  if (needsCatalog && !catalog) return <p>{error || 'Loading eligible profiles…'}</p>
  const input = { mode, unit, gear, notes }
  let warning, reward
  try {
    reward = rewardFor(site, card, input, catalog)
    if ((campaign.goldBalance ?? 0) + reward.gold < 0) warning = 'Insufficient Company Gold.'
  } catch (e) { warning = e.message }
  const points = cache && gear.reduce((sum, key) => sum + catalog.gear.find(g => g.key === key).points, 0)
  return <fieldset className="board-fieldset" disabled={locked}>
    <legend>Confirm {discovery(card)?.name ?? 'Site reward'}</legend>
    {card === 'G-D1' && <label>Reward <select value={mode} onChange={e => setMode(e.target.value)}>
      <option value="equipment">Equipment cache</option><option value="formation">Recruitment credit</option>
    </select></label>}
    {cache && <>
      <p>Select legal profiles for the Company inventory. Unspent Points are lost.</p>
      <label>Add equipment · {points} / 75 pts <select value="" onChange={e => setGear([...gear, e.target.value])}>
        <option value="" disabled>Choose item…</option>
        {catalog.gear.filter(g => card === 'G-D9' || g.ordinary).map(g => <option key={g.key} disabled={points + g.points > 75}
          value={g.key}>{g.name} · {g.points} pts</option>)}
      </select></label>
      <div className="board-toolbar">{gear.map((key, i) => <button key={i} onClick={() => setGear(gear.filter((_, j) => i !== j))}>
        {catalog.gear.find(g => g.key === key).name} ×</button>)}</div>
    </>}
    {formation && <>
      <p>{card === 'G-D8' ? 'Name the non-Core formation now. Pay when legally recruited.' :
        'Choose one base formation for the Owned Roster. Normal deployment slots and Points apply.'}</p>
      <label>Formation <select aria-label="Formation" value={unit} onChange={e => setUnit(e.target.value)}>
        <option value="">Select profile…</option>
        {formationOptions(card, catalog).map(f => <option key={f.key} value={f.key}>
          {f.name} · {f.points} pts · {f.factionId ?? (f.guardian ? 'Asset' : 'Generic')}
        </option>)}
      </select></label>
    </>}
    {prompts[card]?.map((prompt, i) => <label className="field" key={prompt}>{prompt}
      <input maxLength={180} value={notes[i] ?? ''} onChange={e => {
        const next = [...notes]; next[i] = e.target.value; setNotes(next)
      }}/></label>)}
    {card === 'fixed' && <p>Apply any non-Gold part of the named reward at the table.</p>}
    {warning && <p role="status">{warning}</p>}
    <button className="primary" disabled={!!warning} onClick={() => {
      if (window.confirm('Resolve this Site and grant the selected reward once?')) send({ type: 'claim', card, ...input })
    }}>Resolve Site · {Math.min(5, XP_CAP - campaign.xpTotal)} XP per PC{reward?.gold ? ' · ' + (reward.gold > 0 ? '+' : '') + reward.gold + ' Gold' : ''}</button>
  </fieldset>
}

export function DiscoveryDraw({ campaign, board, isGm, locked, onExplore }) {
  const draw = campaign.pendingDiscovery
  const [choice, setChoice] = useState(null)
  const shared = campaign.discoveryChoice?.card
  const selected = draw.options.length === 1 ? draw.options[0] : shared ?? choice
  const send = action => onExplore({ ...action, hex: draw.hex })
  return <section className="panel discovery-panel small">
    <h2>{draw.site} · {draw.hex}</h2>
    <p>{draw.options.length === 2 ? 'Explore Supremacy · Choose one reward. The other returns to the deck.' :
      'The expedition succeeded. The GM confirms the reward.'} This reveal is saved for everyone.</p>
    <div className="discovery-grid">
      {draw.options.map(id => <DiscoveryCard key={id} id={id} site={board.hexes[draw.hex]} chosen={selected === id}>
        {draw.options.length === 2 && (shared === id ? <strong role="status">✓ Group choice</strong> :
          isGm && shared ? null : <button disabled={locked} aria-pressed={selected === id} onClick={() => {
            if (isGm) setChoice(id)
            else if (!shared || window.confirm('Change the shared choice for the group?')) send({ type: 'choose', card: id })
          }}>{isGm ? 'Select for group' : 'Choose this reward'}</button>)}
      </DiscoveryCard>)}
    </div>
    {isGm && selected && <Claim key={selected} card={selected} locked={locked} campaign={campaign}
      site={board.hexes[draw.hex]} send={send}/>}
  </section>
}

function SiteSetup({ site, remaining, onSubmit, locked }) {
  const [label, setLabel] = useState(site.fixedReward?.label ?? '')
  const [gold, setGold] = useState(site.fixedReward?.gold ?? 0)
  const [previous, setPrevious] = useState('')
  return <details className="board-reference">
    <summary>GM · Site setup and past rewards</summary>
    <fieldset disabled={locked} className="board-fieldset">
      {!site.resolved && <>
        <label className="field">Fixed reward instead of a draw
          <input placeholder="Leave blank for a random Discovery" maxLength={180} value={label} onChange={e => setLabel(e.target.value)}/></label>
        <label className="field">Gold included<input type="number" min="0" value={gold} onChange={e => setGold(Number(e.target.value))}/></label>
        <button onClick={() => onSubmit({ type: 'fixed', label: label.trim(), gold })}>{label.trim() ? 'Set fixed reward' : 'Use random draw'}</button>
      </>}
      <p>Already resolved at the table? Record the previous result without granting XP, inventory or Gold.</p>
      <label>Past reward <select value={previous} onChange={e => setPrevious(e.target.value)}>
        <option value="">Choose…</option><option value="fixed">Fixed or unknown</option>
        {remaining.map(id => <option key={id} value={id}>{discovery(id).name}</option>)}
      </select></label>
      <button disabled={!previous} onClick={() => {
        if (window.confirm('Mark this Site resolved without paying any rewards?')) onSubmit({ type: 'import', card: previous })
      }}>Record past result</button>
    </fieldset>
  </details>
}

const outcomes = { success: 'Resolved', scout: 'Scouted', failure: 'Failed', prior: 'Previously resolved' }

export function SiteActions({ campaign, selected, board, isGm, locked, onExplore }) {
  const [qualifying, setQualifying] = useState(false)
  const site = board.hexes[selected]
  const state = orderState(campaign)
  const history = campaign.explorations ?? []
  const thisTurn = history.filter(e => e.index === state.index && e.outcome !== 'prior')
  const recorded = thisTurn.find(e => e.hex === selected)
  const send = action => onExplore({ ...action, hex: selected })
  if ((!site.site || site.resolved) && state.phase === 'operation' && state.current.number === 1 &&
      !campaign.pendingDiscovery && !thisTurn.length && (!state.current.target || state.current.target === selected)) {
    return isGm && <div className="board-toolbar small">
      <span>No new Site reward here.</span>
      <button disabled={locked} onClick={() => window.confirm('Record reconnaissance without XP or rewards?') && send({type:'scout'})}>Scout only</button>
      <button disabled={locked} onClick={() => window.confirm('Record an unsuccessful expedition?') && send({type:'failure'})}>Failure</button>
    </div>
  }
  if (!site.site && !recorded) return null
  if (isGm && state.phase === 'preparation' && !history.some(e => e.hex === selected && e.card)) {
    return <SiteSetup site={site} remaining={availableCards(campaign)} onSubmit={send} locked={locked}/>
  }
  if (recorded) return <p className="small">{outcomes[recorded.outcome]} this Turn · {recorded.card ? 'See Discovery history.' : 'No XP or reward.'}</p>
  if (site.resolved || campaign.pendingDiscovery || state.phase !== 'operation' || !isGm) return null
  const extra = state.current.number !== 1 || thisTurn.length > 0 || (state.current.target && state.current.target !== selected)
  return <fieldset className="board-fieldset small" disabled={locked}>
    <legend>Expedition · {selected}</legend>
    <p>Confirm access, travel and the narrative result first. A failed attempt or scouting leaves the Site open.</p>
    {extra && <label className="choice"><input type="checkbox" checked={qualifying} onChange={e => setQualifying(e.target.checked)}/>
      A separate qualifying mission allows this Site</label>}
    <div className="board-toolbar">{['success', 'failure', 'scout'].map((type, i) =>
      <button key={type} className={i === 0 ? 'primary' : ''} disabled={!!extra && !qualifying} onClick={() => {
        if (window.confirm(['Confirm success and reveal the reward?', 'Record a failed expedition?', 'Record reconnaissance only?'][i])) {
          send({ type, qualifying })
        }
      }}>{['Success', 'Failure', 'Scout only'][i]}</button>)}</div>
  </fieldset>
}

function Benefit({ campaign, board, entry, onExplore, isGm, locked }) {
  const status = benefitStatus(campaign, entry)
  const source = board.hexes[entry.hex]
  if (entry.card && source.discovered) return <p>{source.discovered} · {source.connected ? 'Rights confirmed · check Regional access for supply' : 'Check access and supply'}
    {isGm && campaign.status !== 'completed' && <button disabled={locked} onClick={() => onExplore({ hex: entry.hex, type: 'access' })}>
      {source.connected ? 'Suspend access' : 'Confirm rights and supply'}</button>}</p>
  if (!status) return null
  const recruit = entry.card === 'G-D8'
  const workshop = entry.card === 'G-D6'
  const cost = recruit && Math.max(1, goldForRecruitment(entry.formation.points) - 1)
  const ready = workshop ? source.improvement === 'Workshop' : campaign.orderPhase === 'operation' && (!recruit || campaign.act >= 2)
  const agreement = recruit && orderState(campaign).current?.number !== 5
  return <p>{benefits[entry.card]} · {status}{entry.expires && ' · Through Act ' + entry.expires}
    {entry.used && ' · Act ' + entry.used.act + ', Turn ' + entry.used.turn}
    {entry.used?.gold < 0 && ' · ' + entry.used.gold + ' Gold'}
    {isGm && status === 'Available' && <button disabled={locked || !ready} onClick={() => {
      if (window.confirm(recruit ? (agreement ? 'Confirm a valid military agreement and purchase this unit?' : 'Purchase the named unit using Recruit?') :
        workshop ? 'Confirm you applied the Workshop discount in your construction payment?' : 'Record the assisted passage as spent? Record the actual move separately.')) {
        onExplore({ type: 'use', hex: entry.hex, agreement })
      }
    }}>{recruit ? 'Recruit for ' + cost + ' Gold' : workshop ? 'Mark discount used' : 'Mark passage used'}</button>}</p>
}

export function DiscoveryHistory({ campaign, board, onSelect, ...props }) {
  const history = campaign.explorations ?? []
  return <details className="board-reference discovery-history">
    <summary>Discovery history · {availableCards(campaign).length} of 12 cards left</summary>
    {!history.length && <p>No expeditions recorded yet. Select an open Site to plan one.</p>}
    {[...history].reverse().map(e => {
      const date = calendar(e.index)
      const card = discovery(e.card)
      return <div className="discovery-record" key={e.index + e.hex + e.outcome}>
        <button className="board-link" onClick={() => onSelect(e.hex)}>{e.hex} · {e.site}</button>
        <span> · {e.outcome !== 'prior' && date.season + ' Y' + date.year + ' · '}{outcomes[e.outcome]}</span>
        <p><strong>{card?.name ?? (e.card === 'fixed' ? 'Fixed reward' : e.card === 'depleted' ? 'Depleted deck' : '')}</strong>
          {e.xp != null && ' · +' + e.xp + ' XP per PC'}{!!e.gold && ' · ' + (e.gold > 0 ? '+' : '') + e.gold + ' Gold'}</p>
        {e.notes?.map((note, i) => <p key={i}>{note}</p>)}
        {card && <details><summary>Reward conditions</summary>{card.notes.map(n => <p key={n}>{n}</p>)}</details>}
        <Benefit {...props} campaign={campaign} board={board} entry={e}/>
      </div>
    })}
  </details>
}
