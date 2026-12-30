import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../../firebase.js'
import { commerce, CONTRACTS, dividend } from '../logic/commerce.js'
import { orderState } from '../logic/companyOrders.js'
import { loadRewards } from './discoveryCloud.js'

function postGold(tx, ref, c, patch, kind, key, delta, reason) {
  if (!delta) return
  const balanceAfter = (c.goldBalance ?? 0) + delta
  if (!Number.isSafeInteger(balanceAfter) || balanceAfter < 0) throw new Error('Check the Company balance.')
  patch.goldBalance = balanceAfter
  tx.set(doc(ref, 'goldLedger', kind + '-' + key), {
    kind, reason, delta, balanceAfter, actorUid: c.gmUid, createdAt: serverTimestamp(),
  })
}

export async function saveCommerce(expected, uid, revision, action) {
  const ref = doc(db, 'campaigns', expected.id)
  const catalog = action.kind === 'hire' ? await loadRewards() : null
  await runTransaction(db, async tx => {
    const [snap, map] = await Promise.all([tx.get(ref), tx.get(doc(ref, 'board', 'state'))])
    const c = snap.data()
    if (!c || c.act !== expected.act || c.turn !== expected.turn || c.orderPhase !== expected.orderPhase ||
        c.commerceRevision !== expected.commerceRevision || map.data()?.revision !== revision ||
        c.memberUids.length !== expected.memberUids.length) {
      throw new Error('The map, members or terms changed. Review the current Turn.')
    }
    const { patch, entry, item } = commerce(c, map.data()?.state, uid, action, catalog)
    if (entry) {
      const label = entry.kind === 'income' ? 'Income · ' + entry.pcs + ' PCs' : CONTRACTS[entry.kind] + ' · ' + entry.terms
      postGold(tx, ref, c, patch, 'commerce', entry.index, entry.gold, 'Commerce · ' + label)
      if (item) tx.set(doc(ref, 'inventory', entry.itemId), { ...item, createdAt: serverTimestamp() })
    }
    tx.update(ref, { ...patch, updatedAt: serverTimestamp() })
  })
}

// Called inside the existing GM-only finish transaction, after orderPatch
// has validated the calendar transition. Never replay on settings edits.
export function finishEconomy(tx, ref, c, patch, map, action) {
  const { index } = orderState(c)
  for (const e of c.commerce ?? []) {
    if (e.kind === 'hire' && e.through === index) tx.delete(doc(ref, 'inventory', e.itemId))
  }
  if (patch.act === c.act) return
  if (map?.revision !== action.revision) throw new Error('Review the revised board before awarding dividends.')
  const receipt = dividend(c, map?.state, action.pcs, action.provinces)
  if (!receipt) return
  patch.dividends = [...(c.dividends ?? []), receipt]
  postGold(tx, ref, c, patch, 'dividend', receipt.act, receipt.gold,
    `Act ${receipt.act} Provincial Dividend · ${receipt.pcs} PCs × ${receipt.provinces} Provinces`)
}
