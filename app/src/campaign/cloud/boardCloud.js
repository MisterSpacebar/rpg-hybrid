import { doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../../firebase.js'
import { applyBoardAction, createBoard } from '../logic/board.js'

const boardRef = id => doc(db, 'campaigns', id, 'board', 'state')
const campaignRef = id => doc(db, 'campaigns', id)

export const watchBoard = (id, cb, onError) => onSnapshot(boardRef(id), { includeMetadataChanges: true },
  snap => cb(snap.exists() ? snap.data() : null, snap.metadata), onError)

function requireActiveGm(campaign, uid) {
  if (!campaign.exists() || campaign.data().gmUid !== uid) throw new Error('Only the GM can change the board')
  if (campaign.data().status === 'completed') throw new Error('This campaign is completed')
  return campaign.data()
}

export async function initializeBoard(id, uid, setup) {
  await runTransaction(db, async tx => {
    const campaign = requireActiveGm(await tx.get(campaignRef(id)), uid)
    const ref = boardRef(id)
    if ((await tx.get(ref)).exists()) throw new Error('A board already exists. Reload the saved board.')
    const state = createBoard({ ...setup, format: campaign.format, act: campaign.act })
    tx.set(ref, { revision: 1, state, updatedAt: serverTimestamp() })
  })
}

export async function updateBoard(id, uid, revision, action) {
  if (action.type === 'resolveSite') throw new Error('Resolve the expedition through Discoveries.')
  await runTransaction(db, async tx => {
    const campaign = requireActiveGm(await tx.get(campaignRef(id)), uid)
    const ref = boardRef(id)
    const saved = await tx.get(ref)
    if (!saved.exists() || saved.data().revision !== revision) {
      throw new Error('The board changed in another session. Review the latest map and try again.')
    }
    const { state } = saved.data()
    if (state.version !== 1) throw new Error('Unsupported board version')
    tx.set(ref, { revision: revision + 1, state: applyBoardAction(state, action, campaign.act), updatedAt: serverTimestamp() })
  })
}
