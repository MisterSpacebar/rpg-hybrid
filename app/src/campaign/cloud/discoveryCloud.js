import { doc, collection, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../../firebase.js'
import { loadCharacterData } from '../../character/data.js'
import { loadCatalog } from '../../builder/catalog.js'
import { explore, rewardCatalog } from '../logic/discoveries.js'

export async function loadRewards() {
  const [data, catalog] = await Promise.all([loadCharacterData(), loadCatalog()])
  return rewardCatalog(data, catalog)
}

export async function saveExpedition(expected, uid, revision, action) {
  const ref = doc(db, 'campaigns', expected.id)
  const map = doc(ref, 'board', 'state')
  const catalog = action.type === 'claim' && ['G-D1', 'G-D8', 'G-D9', 'G-D11'].includes(action.card)
    ? await loadRewards() : null
  await runTransaction(db, async tx => {
    const [campaign, snapshot] = await Promise.all([tx.get(ref), tx.get(map)])
    const c = campaign.data()
    if (!c || !snapshot.exists() || snapshot.data().revision !== revision ||
        c.act !== expected.act || c.turn !== expected.turn || c.orderPhase !== expected.orderPhase ||
        c.pendingDiscovery?.hex !== expected.pendingDiscovery?.hex ||
        c.discoveryChoice?.revision !== expected.discoveryChoice?.revision ||
        (c.explorationRevision ?? 0) !== (expected.explorationRevision ?? 0)) {
      throw new Error('The expedition or map changed. Review the latest result and try again.')
    }
    const { state } = snapshot.data()
    const { board, patch, items = [], gold = 0 } = explore(c, state, uid, action, catalog)
    if (gold) {
      const balanceAfter = (c.goldBalance ?? 0) + gold
      if (balanceAfter < 0) throw new Error('Insufficient Company Gold for this formation.')
      patch.goldBalance = balanceAfter
      tx.set(doc(collection(ref, 'goldLedger')), {
        kind: 'discovery', actorUid: uid, createdAt: serverTimestamp(), delta: gold, balanceAfter,
        reason: 'Discovery · ' + state.hexes[action.hex].site + ' · ' + action.hex,
      })
    }
    for (const item of items) tx.set(doc(collection(ref, 'inventory')), {
      ...item, discoveryHex: action.hex, createdAt: serverTimestamp(),
    })
    if (board) tx.set(map, { state: board, revision: revision + 1, updatedAt: serverTimestamp() })
    if (action.type !== 'choose') patch.explorationRevision = (c.explorationRevision ?? 0) + 1
    tx.update(ref, { ...patch, updatedAt: serverTimestamp() })
  })
}
