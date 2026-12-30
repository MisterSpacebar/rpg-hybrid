import appendix from '../../../../rules_data_json/campaign/07_exploration_and_discoveries.json' with { type: 'json' }
import { newUnitConfig, resolveUnit } from '../../builder/engine.js'
import { equipmentCatalog, goldForRecruitment } from './economy.js'
import { orderState, progressPatch } from './companyOrders.js'
import { applyBoardAction, hexGeometry } from './board.js'
import { bonusXp } from './limits.js'
import { guardians } from './guardians.js'

export const CARDS = appendix.discoveryCards.cards
export const discovery = id => CARDS.find(card => card.id === id)
const resources = { 'G-D2': 'Stone', 'G-D3': 'Influence', 'G-D4': 'Supply' }
const payouts = { 'G-D2': 1, 'G-D4': 1, 'G-D7': 4, depleted: 2 }
export const benefits = {
  'G-D6': '2 Gold toward a legal Workshop at this Site',
  'G-D8': 'One recruitment at −1 Gold',
  'G-D12': 'One assisted passage on the recorded route',
}
export const prompts = {
  'G-D3': ['Contact or agreement at this Site'],
  'G-D5': ['First revelation', 'Second revelation'],
  'G-D10': ['Revealed feature', 'Route or access lead'],
  'G-D12': ['Connection and its restrictions'],
}
const check = (ok, message) => { if (!ok) throw new Error(message) }
const short = input => {
  check(typeof input === 'string' && input.trim() && input.length <= 180, 'Enter a description of up to 180 characters.')
  return input.trim()
}

export function availableCards(c) {
  const spent = new Set((c.explorations ?? []).map(e => e.card))
  return CARDS.map(card => card.id).filter(id => !spent.has(id))
}

// Sampling from the remaining pool each time automatically returns the
// unchosen Supremacy card without ever reshuffling spent cards back in.
function reveal(c, site, state, random) {
  if (site.fixedReward) return ['fixed']
  const pool = availableCards(c)
  if (!pool.length) return ['depleted']
  const count = state.current.number === 1 && state.supremacy ? 2 : 1
  const options = []
  while (pool.length && options.length < count) {
    options.push(...pool.splice(Math.floor(random() * pool.length), 1))
  }
  return options
}

export function rewardCatalog(data, catalog) {
  const gear = equipmentCatalog(data).filter(g => Number.isInteger(g.points) && g.points >= 0 && g.points <= 75)
    .map(g => ({ ...g, key: g.kind + ':' + g.name, ordinary: ['melee', 'ranged', 'shield', 'armor'].includes(g.kind) }))
  const formations = [...catalog.generic, ...catalog.factions.flatMap(f => f.units), ...guardians]
    .filter(e => !e.isLeader && !e.isHero && e.slots.some(slot => slot !== 'H'))
    .flatMap(entry => {
      const config = newUnitConfig(entry, entry.slots.find(slot => slot !== 'H'))
      const factionId = entry.factionId ?? null
      const unit = resolveUnit(entry, config, factionId)
      if (unit.pointsVary || unit.missingTags.length || unit.loadoutConflicts.length ||
          !Number.isInteger(unit.points) || unit.points <= 0) return []
      return [{ key: entry.key, name: entry.name, points: unit.points, config, factionId,
        guardian: entry.source === 'guardian', core: !!entry.isCore, regular: !entry.isLargeAsset && !entry.unique && !unit.tags.includes('Elite') && entry.category !== 'Artillery' }]
    })
  return { gear, formations }
}

export function formationOptions(card, catalog) {
  return catalog.formations.filter(f => {
    if (card === 'G-D11') return f.guardian && f.points <= 75
    if (card === 'G-D1') return !f.guardian && (f.core || f.regular)
    return card === 'G-D8' && !f.guardian && !f.core
  })
}

export function benefitStatus(c, entry) {
  if (!benefits[entry.card] || entry.outcome !== 'success') return null
  if (entry.used) return 'Used'
  if (c.status === 'completed' || c.act > entry.expires) return 'Expired'
  return 'Available'
}

const unitItem = f => ({ kind: 'unit', config: f.config, factionId: f.factionId })

// Inventory and costs come from the loaded rule catalogs, never form prices.
export function rewardFor(site, card, input, catalog) {
  const items = [], notes = []
  let gold = payouts[card] ?? 0
  const effect = {}
  if (card === 'fixed') {
    gold = site.fixedReward.gold
    notes.push(site.fixedReward.label)
  }
  if (resources[card]) effect.resource = resources[card]
  for (const [i] of (prompts[card] ?? []).entries()) notes.push(short(input.notes?.[i]))
  check(new Set(notes.map(n => n.toLowerCase())).size === notes.length, 'Record two distinct findings.')
  if (card === 'G-D9' || (card === 'G-D1' && input.mode !== 'formation')) {
    const keys = input.gear
    check(Array.isArray(keys) && keys.length, 'Choose equipment for the cache.')
    let points = 0
    for (const key of keys) {
      const gear = catalog.gear.find(g => g.key === key)
      check(gear && (card === 'G-D9' || gear.ordinary), 'Select eligible equipment.')
      points += gear.points
      check(points <= 75, 'Equipment exceeds 75 Points.')
      items.push({ kind: 'equipment', item: { kind: gear.kind, name: gear.name }, ownerUid: null })
      notes.push(gear.name)
    }
    notes.push(points + ' / 75 Points')
  } else if (['G-D1', 'G-D8', 'G-D11'].includes(card)) {
    const f = formationOptions(card, catalog).find(f => f.key === input.unit)
    check(f, 'Select an eligible formation.')
    notes.push(f.name + ' · ' + f.points + ' pts')
    if (card === 'G-D8') effect.formation = f
    else items.push(unitItem(f))
    if (card === 'G-D1') gold = -Math.max(0, goldForRecruitment(f.points) - 3)
  }
  return { items, gold, effect, notes }
}

function spendBenefit(c, board, action, history) {
  const entry = history.find(e => e.hex === action.hex && e.outcome === 'success')
  check(entry && benefitStatus(c, entry) === 'Available', 'This benefit is unavailable.')
  const items = []
  let gold = 0
  if (entry.card === 'G-D8') {
    check(c.act >= 2 && c.patronFactionId && c.orderPhase === 'operation', 'Use during a legal acquisition operation from Act II.')
    check(orderState(c).current?.number === 5 || action.agreement, 'Confirm a qualifying military agreement or play Recruit.')
    gold = -Math.max(1, goldForRecruitment(entry.formation.points) - 1)
    items.push(unitItem(entry.formation))
  } else if (entry.card === 'G-D6') {
    check(board.hexes[entry.hex].improvement === 'Workshop', 'Record the legal Workshop here first.')
  } else {
    check(c.orderPhase === 'operation', 'Use the passage during a movement operation.')
  }
  const used = { act: c.act, turn: c.turn, gold }
  return { patch: { explorations: history.map(e => e === entry ? { ...e, used } : e) }, items, gold }
}

// Return one write plan for the shared campaign, map and existing Company ledgers.
export function explore(c, board, uid, action, catalog, random = Math.random) {
  const { hex, type, card } = action
  const state = orderState(c)
  const draw = c.pendingDiscovery
  const site = board.hexes[hex]
  const history = c.explorations ?? []
  check(c.status === 'active' && c.memberUids.includes(uid) && site, 'An active campaign and a valid hex are required.')
  if (type === 'choose') {
    check(uid !== c.gmUid && draw?.hex === hex && draw.options.length === 2 && draw.options.includes(card),
      'Choose one of the revealed cards.')
    return { patch: { discoveryChoice: { uid, card, revision: (c.discoveryChoice?.revision ?? 0) + 1 } } }
  }
  check(uid === c.gmUid, 'Only the GM can record an expedition.')
  if (type === 'use') return spendBenefit(c, board, action, history)
  if (type === 'access') {
    check(site.discovered, 'No discovered source here.')
    const next = structuredClone(board)
    next.hexes[hex].connected = !site.connected
    return { board: next, patch: {} }
  }
  // Reconnaissance does not require an exploration Site.
  const recon = state.current?.number === 1 && ['scout', 'failure'].includes(type)
  check(site.site || recon, 'Select an exploration Site.')
  const name = site.site ?? hexGeometry(board.tiles).find(h => h.id === hex).location
  const record = { hex, site: name, index: state.index, act: c.act, turn: c.turn }
  if (type === 'import') {
    check(state.phase === 'preparation' && !history.some(e => e.hex === hex && e.card), 'Already recorded or outside preparation.')
    check(card === 'fixed' || availableCards(c).includes(card), 'Select an unclaimed Discovery.')
    const next = structuredClone(board)
    next.hexes[hex].resolved = true
    if (resources[card]) next.hexes[hex].discovered = resources[card]
    return { board: next, patch: { explorations: [...history, { ...record, outcome: 'prior', card }] } }
  }
  check(!site.resolved || recon, 'This Site has already been resolved.')
  if (type === 'fixed') {
    check(state.phase === 'preparation', 'Set fixed rewards before the expedition.')
    check(Number.isInteger(action.gold) && action.gold >= 0, 'Enter nonnegative whole Gold.')
    const next = structuredClone(board)
    next.hexes[hex].fixedReward = action.label ? { label: short(action.label), gold: action.gold } : null
    return { board: next, patch: {} }
  }
  check(state.phase === 'operation' && state.current, 'Confirm a Company Order first.')
  if (type === 'claim') {
    check(draw?.hex === hex && draw.index === state.index && draw.options.includes(card), 'Select a currently revealed Discovery.')
    check(!c.discoveryChoice || c.discoveryChoice.card === card, 'Review the group’s latest choice.')
    const { items, gold, effect, notes } = rewardFor(site, card, action, catalog)
    const next = applyBoardAction(board, { type: 'resolveSite', hex }, c.act)
    if (effect.resource) next.hexes[hex].discovered = effect.resource
    if (['G-D6', 'G-D8'].includes(card)) effect.expires = Math.min(4, c.act + 1)
    const xp = progressPatch(c, { bonusXp: bonusXp(c) + 5 })
    const result = { ...record, outcome: 'success', card, gold, notes, ...effect, xp: xp.xpTotal - c.xpTotal }
    return { board: next, gold, items, patch: { ...xp, explorations: [...history, result],
      pendingDiscovery: null, discoveryChoice: null } }
  }
  check(!draw, 'Finish the pending Discovery first.')
  check(['success', 'failure', 'scout'].includes(type), 'Choose an expedition outcome.')
  const prior = history.filter(e => e.index === state.index && e.outcome !== 'prior')
  check(!prior.some(e => e.hex === hex), 'An outcome is already recorded here this Turn.')
  check(action.qualifying || (state.current.number === 1 && !prior.length &&
    (!state.current.target || state.current.target === hex)), 'Confirm a separate qualifying mission for this Site.')
  if (type !== 'success') return { patch: { explorations: [...history, { ...record, outcome: type }] } }
  return { patch: { pendingDiscovery: { ...record, options: reveal(c, site, state, random) }, discoveryChoice: null } }
}
