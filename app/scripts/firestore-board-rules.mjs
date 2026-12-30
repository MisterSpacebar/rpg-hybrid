import assert from 'node:assert/strict'
import fs from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore'
import { orderPatch } from '../src/campaign/logic/companyOrders.js'
import { createBoard, defaultLayout, applyBoardAction } from '../src/campaign/logic/board.js'

const env = await initializeTestEnvironment({
  projectId: 'demo-rpg-market',
  firestore: { rules: fs.readFileSync('firestore.rules','utf8') },
})
const path = 'campaigns/board-security'
const gm = env.authenticatedContext('gm').firestore()
const pc = env.authenticatedContext('pc').firestore()
const other = env.authenticatedContext('stranger').firestore()
const anonymous = env.unauthenticatedContext().firestore()
const ref = db => doc(db, path + '/board/state')
const state = createBoard({ format:'local',tiles:defaultLayout(['C1','C2','C3'],['N1','N2']),
  affiliate:'Unbound',opposition:'Conclave',founderHex:'C1-H',partyHex:'C1-H' })
const write = (db, data=state, revision=1) => setDoc(ref(db), { state:data, revision, updatedAt:serverTimestamp() })
try {
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(),path), { name:'Board', format:'local', gmUid:'gm', memberUids:['gm','pc'],
      act:1,turn:1,xpTotal:0,bonusXp:0,goldBalance:10,status:'active',patronFactionId:null })
  })
  // Members can detect a missing board before setup. No other account may read or create it.
  await assertSucceeds(getDoc(ref(pc)))
  await assertFails(getDoc(ref(other)))
  await assertFails(getDoc(ref(anonymous)))
  await assertFails(write(pc))
  await assertFails(write(other))
  await assertFails(write(gm,{...state,companyHex:'C1-H'}))
  await assertSucceeds(write(gm))
  assert.equal((await assertSucceeds(getDoc(ref(pc)))).data().state.partyHex,'C1-H')
  const next=applyBoardAction(state,{type:'party',hex:'N1-H'},1)
  await assertFails(write(pc,next,2))
  await assertFails(write(other,next,2))
  await assertFails(write(gm,next,1))
  await assertFails(write(gm,{...next,affiliate:'Wayfarers'},2))
  await assertFails(write(gm,{...next,tiles:next.tiles.map((t,i)=>i===0?{...t,q:20}:t)},2))
  await assertSucceeds(write(gm,next,2))
  assert.equal((await getDoc(ref(pc))).data().state.partyHex,'N1-H')
  // A suggestion shares intent only. Limit all other campaign fields to the GM.
  const shared = doc(pc, path)
  const initial = (await getDoc(shared)).data()
  const suggestion = { number:3, objective:'Retrain', target:'C1-H' }
  const { orderProposal } = orderPatch(initial,'pc',{type:'propose', ...suggestion},next)
  const propose = (patch={}, extra={}) => updateDoc(shared, {
    orderProposal:{...orderProposal, ...patch}, updatedAt:serverTimestamp(), ...extra,
  })
  await assertFails(propose({uid:'gm'}))
  await assertFails(propose({number:8}))
  await assertFails(propose({target:'C4-H'}))
  await assertFails(propose({turn:2}))
  await assertFails(propose({objective:'x'.repeat(161)}))
  await assertFails(propose({}, {xpTotal:10}))
  await assertFails(propose({}, {commerce:[{kind:'income', gold:9}], commerceRevision:1}))
  await assertFails(updateDoc(shared,{dividends:[{act:2,gold:9}], goldBalance:19}))
  await assertFails(propose({}, {orderHistory:[], activeDevelopOrder:'act-1-turn-1'}))
  await assertFails(updateDoc(doc(other,path),{orderProposal, updatedAt:serverTimestamp()}))
  await assertSucceeds(propose())
  await assertFails(propose())
  await assertSucceeds(propose({revision:2, target:null}))
  const commit = orderPatch(initial,'gm',{type:'commit', ...suggestion},next)
  await assertFails(updateDoc(shared,commit))
  await assertSucceeds(updateDoc(doc(gm,path),commit))
  await assertFails(propose())
  const operation = (await getDoc(shared)).data()
  assert.equal(operation.activeDevelopOrder,'act-1-turn-1')
  const resolve = orderPatch(operation,'gm',{type:'resolve'})
  await assertSucceeds(updateDoc(doc(gm,path),resolve))
  await assertFails(propose())
  const finish = orderPatch({...operation,...resolve},'gm',{type:'finish'})
  await assertFails(updateDoc(shared,finish))
  await assertSucceeds(updateDoc(doc(gm,path),finish))
  assert.equal((await getDoc(shared)).data().xpTotal,5)
  await assertFails(propose())
  await assertSucceeds(propose({turn:2,number:2}))
  // Only an active reveal admits a shared player choice. No coupled writes.
  const pick = (card, revision=1, extra={}) => updateDoc(shared, {
    discoveryChoice:{uid:'pc', card, revision}, updatedAt:serverTimestamp(), ...extra,
  })
  await assertFails(pick('G-D1'))
  await assertSucceeds(updateDoc(doc(gm,path),{orderPhase:'operation',
    pendingDiscovery:{hex:'C1-H',options:['G-D1','G-D7']}}))
  await assertFails(pick('G-D2'))
  await assertFails(pick('G-D1',1,{xpTotal:10}))
  await assertFails(pick('G-D1',1,{pendingDiscovery:null}))
  await assertFails(pick('G-D1',1,{explorations:[{card:'G-D1'}]}))
  await assertFails(pick('G-D1',1,{discoveryChoice:{card:'G-D1',uid:'gm',revision:1}}))
  await assertSucceeds(pick('G-D1'))
  await assertFails(pick('G-D7'))
  await assertSucceeds(pick('G-D7',2))
  await assertSucceeds(updateDoc(doc(gm,path),{orderPhase:'preparation',pendingDiscovery:null, discoveryChoice:null}))
  await assertFails(pick('G-D1'))
  await assertFails(deleteDoc(ref(pc)))
  await assertFails(deleteDoc(ref(other)))
  await assertSucceeds(updateDoc(doc(gm,path),{status:'completed'}))
  await assertFails(propose({turn:2,number:2,revision:2}))
  await assertFails(write(gm,state,3))
  await assertSucceeds(getDoc(ref(pc)))
  await assertSucceeds(deleteDoc(ref(gm)))
  console.log('PASS Firestore strategic board: PC proposals; GM-only commits, advancement and map changes; version, immutable setup, and completed-campaign checks')
} finally { await env.cleanup() }
