import cards from '../../../../rules_data_json/campaign/01_company_order_cards.json' with { type: 'json' }
import { FORMATS, advanceTurn, baseXp, bonusXp, XP_CAP } from './limits.js'
import { developOrderId, RETRAINING_GOLD } from './retraining.js'

export const ORDERS = cards.orders
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter']
export const cardFor = number => ORDERS.find(card => card.number === number)
export const PHASES = {
  preparation: 'Preparation Council', operation: 'Company Operation',
  resolution: 'Resolution Council', complete: 'Campaign complete',
}

// Zero-based absolute Turns keep Spring independent of Act boundaries.
// A completed campaign stores a sentinel one Turn past the last operation.
function calendarIndex({ format, act, turn, status }) {
  return FORMATS[format].slice(0, act - 1).reduce((sum, count) => sum + count, 0)
    + turn - 1 - Number(status === 'completed')
}

export function calendar(index) {
  return { year: 1 + Math.floor(index / 4), season: SEASONS[index % 4] }
}

function legacyDevelop(campaign, index) {
  // Older lobbies may already have opened or paid for Develop. Preserve that
  // season even if an Act boundary falls in the middle of this Year.
  let { act, turn } = campaign
  for (let i = index; i >= index - index % 4; i--) {
    const key = developOrderId({ act, turn })
    if ([campaign.activeDevelopOrder, campaign.retrainOrderUsed].includes(key)) return i
    turn -= 1
    if (turn === 0 && act > 1) {
      act -= 1
      turn = FORMATS[campaign.format][act - 1]
    }
  }
  return null
}

export function orderState(campaign) {
  const index = calendarIndex(campaign)
  const { year, season } = calendar(index)
  const complete = campaign.status === 'completed'
  const history = campaign.orderHistory ?? []
  const annual = history.filter(entry => calendar(entry.index).year === year)
  const current = annual.find(entry => entry.index === index)
  const previous = annual.filter(entry => entry.index < index)
  const highest = Math.max(0, ...previous.map(entry => entry.number))
  const legacy = campaign.orderHistory == null && !complete ? legacyDevelop(campaign, index) : null
  const needsSetup = !complete && !current && (previous.length < index % 4 || legacy === index)
  const phase = complete ? 'complete' : current ? campaign.orderPhase : 'preparation'
  return { index, year, season, phase, history, annual, current, highest, legacy, needsSetup,
    supremacy: !!current && current.number > highest }
}

export function retrainingPrice(campaign) {
  const { current, supremacy, phase } = orderState(campaign)
  // Apply the floor to Retraining by itself. The GM can reconcile the remaining
  // 1 Gold against other eligible projects in the shared ledger at upkeep.
  return phase === 'operation' && current?.number === 3 && supremacy ? Math.max(1, RETRAINING_GOLD - 2) : RETRAINING_GOLD
}

export function progressPatch(campaign, settings = {}, position = {}) {
  const next = { ...campaign, ...position }
  const patronFactionId = (settings.patronFactionId ?? campaign.patronFactionId) || null
  if (next.act >= 2 && !patronFactionId) throw new Error('Save a sponsoring faction in GM Controls before beginning Act II.')
  const bonus = settings.bonusXp ?? bonusXp(campaign)
  if (!Number.isInteger(bonus) || bonus < 0) throw new Error('Enter nonnegative whole bonus XP.')
  const xpTotal = Math.min(XP_CAP, baseXp(next.format, next.act, next.turn) + bonus)
  if (xpTotal < campaign.xpTotal) throw new Error('Campaign XP cannot decrease.')
  return { ...position, patronFactionId, bonusXp: bonus, xpTotal }
}

function restoreHistory(campaign, state, numbers) {
  const { index, legacy } = state
  const start = index - index % 4
  if (!state.needsSetup || campaign.orderHistory != null || !Array.isArray(numbers) ||
      numbers.length !== index % 4 || numbers.some(n => !cardFor(n)) ||
      new Set(numbers).size !== numbers.length ||
      (legacy !== null && numbers.indexOf(3) !== (legacy === index ? -1 : legacy - start))) {
    throw new Error('Choose a different Order for each earlier season and preserve any recorded Develop.')
  }
  const history = numbers.map((number, offset) => ({ index: start + offset, number }))
  if (legacy === index) history.push({ index, number: 3 })
  return { orderHistory: history, orderProposal: null, orderPhase: legacy === index ? 'operation' : 'preparation' }
}

// The caller reads the latest campaign and, for a target, its board in the
// same transaction. A proposal never spends a card or opens a project.
export function orderPatch(campaign, uid, action, board) {
  const state = orderState(campaign)
  const { index, phase, history, annual } = state
  if (campaign.pendingDiscovery) throw new Error('Finish the pending Discovery before continuing.')
  if (phase === 'complete') throw new Error('This campaign is complete.')
  if (!campaign.memberUids.includes(uid)) throw new Error('Campaign membership required.')
  const gm = campaign.gmUid === uid
  if (!gm && action.type !== 'propose') throw new Error('Only the GM can confirm or advance an Order.')
  if (action.type === 'restore') return restoreHistory(campaign, state, action.numbers)
  if (state.needsSetup) throw new Error('Record earlier Orders for this Year first.')
  if (phase === 'preparation' && ['propose', 'commit'].includes(action.type)) {
    const { number, target = null, objective = '' } = action
    if (!cardFor(number) || annual.some(entry => entry.number === number)) throw new Error('Choose an available Order.')
    if (typeof objective !== 'string' || objective.length > 160) throw new Error('Use up to 160 characters for the objective.')
    if (target !== null && (typeof target !== 'string' || !Object.hasOwn(board?.hexes ?? {}, target))) {
      throw new Error('Select a hex on the published board.')
    }
    const entry = { number, objective: objective.trim(), target }
    if (action.type === 'propose') {
      if (gm) throw new Error('Players propose Orders. The GM confirms them.')
      return { orderProposal: { ...entry, uid, act: campaign.act, turn: campaign.turn,
        revision: (campaign.orderProposal?.revision ?? 0) + 1 } }
    }
    return { orderHistory: [...history, { index, ...entry }], orderPhase: 'operation', orderProposal: null,
      activeDevelopOrder: number === 3 ? developOrderId(campaign) : null }
  }
  if (phase === 'operation' && action.type === 'resolve') {
    return { orderPhase: 'resolution', activeDevelopOrder: null }
  }
  if (phase === 'resolution' && action.type === 'finish') {
    const next = advanceTurn(campaign)
    return { ...progressPatch(campaign, {}, next), orderPhase: next.status === 'completed' ? 'complete' : 'preparation',
      activeDevelopOrder: null }
  }
  throw new Error('This action is unavailable in the current phase.')
}
