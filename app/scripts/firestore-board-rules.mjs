import assert from 'node:assert/strict'
import fs from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore'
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
  await assertFails(deleteDoc(ref(pc)))
  await assertFails(deleteDoc(ref(other)))
  await assertSucceeds(updateDoc(doc(gm,path),{status:'completed'}))
  await assertFails(write(gm,state,3))
  await assertSucceeds(getDoc(ref(pc)))
  await assertSucceeds(deleteDoc(ref(gm)))
  console.log('PASS Firestore strategic board: member reads; GM-only changes; version, immutable setup, and completed-campaign checks')
} finally { await env.cleanup() }
