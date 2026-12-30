import test from 'node:test'
import assert from 'node:assert/strict'
import { createBoard, defaultLayout } from './board.js'
import { orderPatch } from './companyOrders.js'
import { availableCards, benefitStatus, CARDS, explore, rewardCatalog, rewardFor } from './discoveries.js'
import { resolveUnit } from '../../builder/engine.js'
import { withGuardianProfiles } from './guardians.js'

const hex = 'C1-H'
const map = createBoard({ format:'local', tiles:defaultLayout(['C1','C2','C3'],['N1','N2']),
  affiliate:'Unbound', opposition:'Conclave', founderHex:hex, partyHex:hex })
const start = { gmUid:'gm', memberUids:['gm','pc'], format:'local', act:1, turn:1,
  status:'active', bonusXp:5, xpTotal:5, goldBalance:10 }
const op = (number = 1, initial = start) => ({ ...initial,
  ...orderPatch(initial, 'gm', { type:'commit', number, target:hex }, map) })
const go = (c, type, extra = {}, board = map, uid = 'gm') =>
  explore(c, board, uid, { type, hex, ...extra }, null, () => 0)
const draw = (c = op(), board = map) => ({ ...c, ...go(c, 'success', {}, board).patch })
const pending = card => ({ ...op(), pendingDiscovery:{ index:0, hex, options:[card] } })

test('Supremacy reveals two distinct cards, respects group choice and spends just one', () => {
  const c = draw()
  assert.deepEqual(c.pendingDiscovery.options, ['G-D1','G-D2'])
  assert.equal(availableCards(c).length, 12)
  assert.equal(c.xpTotal, 5)
  assert.throws(() => orderPatch(c,'gm',{type:'resolve'}), /pending/)
  assert.throws(() => go(c,'success'), /pending/)
  assert.throws(() => go(c,'choose',{card:'G-D8'},map,'pc'), /revealed/)
  const shared = { ...c, ...go(c,'choose',{card:'G-D2'},map,'pc').patch }
  assert.throws(() => go(shared,'claim',{card:'G-D1'}), /group/)
  assert.throws(() => go(shared,'claim',{card:'G-D2'},map,'pc'), /GM/)
  const { board, patch, gold } = go(shared,'claim',{card:'G-D2'})
  assert.equal(gold,1)
  assert.equal(patch.xpTotal,10)
  assert.equal(patch.bonusXp,10)
  assert.ok(board.hexes[hex].resolved)
  assert.equal(board.hexes[hex].discovered,'Stone')
  assert.equal(map.hexes[hex].resolved,false)
  const claimed = { ...shared, ...patch }
  assert.equal(availableCards(claimed).length,11)
  assert.ok(availableCards(claimed).includes('G-D1'))
  assert.throws(() => go(claimed,'claim',{card:'G-D2'},board), /resolved/)
  const resolving = { ...claimed, ...orderPatch(claimed,'gm',{type:'resolve'}) }
  assert.equal(orderPatch(resolving,'gm',{type:'finish'}).xpTotal,15)
})

test('last card, depleted pool and fixed Site never duplicate a reward', () => {
  const history = CARDS.map(c => ({card:c.id,index:-1}))
  const last = draw({ ...op(), explorations:history.slice(0,-1) })
  assert.deepEqual(last.pendingDiscovery.options,['G-D12'])
  const depleted = draw({ ...op(), explorations:history })
  assert.equal(go(depleted,'claim',{card:'depleted'}).gold,2)
  const fixed = go(start,'fixed',{label:'Wayfarer treaty',gold:3}).board
  const c = draw(op(),fixed)
  assert.deepEqual(c.pendingDiscovery.options,['fixed'])
  const result = go(c,'claim',{card:'fixed'},fixed)
  assert.equal(result.gold,3)
  assert.equal(availableCards(result.patch).length,12)
  assert.throws(() => go(c,'fixed',{label:'Rewrite',gold:99}), /before/)
})

test('scouting and failure leave Sites available in subsequent Turns without XP', () => {
  for (const type of ['scout','failure']) {
    const result = go(op(),type)
    assert.deepEqual(Object.keys(result.patch), ['explorations'])
    assert.equal(result.board,undefined)
    const c = { ...op(), ...result.patch }
    assert.throws(() => draw(c), /already/)
    assert.throws(() => go(c,'success',{hex:'N1-A'}), /qualifying/)
    assert.ok(go(c,'success',{hex:'N1-A',qualifying:true}).patch.pendingDiscovery)
  }
  assert.throws(() => go(start,'success'), /Order/)
  assert.throws(() => go(op(2),'success'), /qualifying/)
  assert.equal(go(op(2),'success',{qualifying:true}).patch.pendingDiscovery.options.length,1)
  assert.throws(() => go(op(),'success',{hex:'N1-H'}), /Site/)
  assert.throws(() => go(op(),'success',{},map,'pc'), /GM/)
})

test('old Sites can have their card recorded without replaying XP or payouts', () => {
  const imported = go(start,'import',{card:'G-D7'})
  assert.equal(imported.board.hexes[hex].resolved,true)
  assert.deepEqual(Object.keys(imported.patch),['explorations'])
  assert.equal(imported.gold,undefined)
  assert.ok(!availableCards(imported.patch).includes('G-D7'))
  assert.throws(() => go({...start,...imported.patch},'import',{card:'G-D7',hex:'N1-A'}), /unclaimed/)
})

test('resource rights can lapse without removing the source or changing political control', () => {
  for (const [card, resource, gold] of [['G-D2','Stone',1],['G-D3','Influence',0],['G-D4','Supply',1]]) {
    const result = go(pending(card),'claim',{card,notes:['Council envoy']})
    assert.equal(result.gold,gold)
    const active = go(op(),'access',{},result.board).board
    assert.ok(active.hexes[hex].connected)
    const suspended = go(op(),'access',{},active).board
    assert.equal(suspended.hexes[hex].discovered,resource)
    assert.equal(suspended.hexes[hex].controller,map.hexes[hex].controller)
    assert.deepEqual(suspended.hexes[hex].influence,[])
  }
  assert.equal(go(pending('G-D7'),'claim',{card:'G-D7'}).gold,4)
})

const catalog = {
  gear:[{key:'bow',kind:'ranged',name:'Bow',points:25,ordinary:true},{key:'orb',kind:'artifact',name:'Orb',points:50}],
  formations:[{key:'core',name:'Core',core:true,points:100,config:{key:'core'},factionId:null},
    {key:'special',name:'Special',points:125,config:{key:'special'},factionId:null},
    {key:'giant',guardian:true,points:76}],
}

test('equipment uses actual profiles and combined cap, Arsenal credit is spent immediately', () => {
  const gear = ['bow','orb']
  assert.equal(rewardFor({},'G-D9',{gear},catalog).items.length,2)
  assert.throws(() => rewardFor({},'G-D1',{gear},catalog), /eligible/)
  assert.throws(() => rewardFor({},'G-D9',{gear:[...gear,'bow']},catalog), /75/)
  const credit = rewardFor({},'G-D1',{mode:'formation',unit:'core'},catalog)
  assert.equal(credit.gold,-1)
  assert.equal(credit.items[0].config.key,'core')
  assert.throws(() => rewardFor({},'G-D1',{mode:'formation',unit:'special'},catalog), /eligible/)
})

test('Guardian’s Rest stays within 75 points and creates a resolvable roster unit', () => {
  const profiles = rewardCatalog({melee:[],ranged:[],armor:[],shield:{},magic:{items:{}}},{generic:[],factions:[]})
  assert.throws(() => rewardFor({},'G-D11',{unit:'giant'},catalog), /eligible/)
  const reward = rewardFor({},'G-D11',{unit:'guardian:wolves'},profiles)
  const { config } = reward.items[0]
  const normal = { unitsByKey: {}, generic: [] }
  const campaign = withGuardianProfiles(normal)
  assert.equal(normal.unitsByKey[config.key],undefined)
  assert.equal(campaign.generic.length,0)
  const unit = resolveUnit(campaign.unitsByKey[config.key],config)
  assert.equal(unit.points,75)
  assert.equal(reward.gold,0)
  assert.deepEqual(unit.eligibleSlots,['A'])
})

test('contacts and intelligence need substantive distinct records', () => {
  for (const card of ['G-D5','G-D10']) {
    assert.throws(() => go(pending(card),'claim',{card,notes:['Pass','pass']}), /distinct/)
    const notes = ['Mountain pass','Ask the local guide']
    assert.deepEqual(go(pending(card),'claim',{card,notes}).patch.explorations[0].notes,notes)
  }
  assert.throws(() => go(pending('G-D3'),'claim',{card:'G-D3'}), /description/)
})

test('delayed rights are named, single-use, and expire at the correct Act', () => {
  for (const card of ['G-D6','G-D8','G-D12']) {
    const result = explore(pending(card),map,'gm',{type:'claim',hex,card,unit:'special',notes:['North pass']},catalog)
    const c = {...op(),...result.patch,act:2,patronFactionId:'free-realms'}
    const { board } = result
    if (card === 'G-D6') {
      assert.throws(() => go(c,'use',{},board), /Workshop/)
      board.hexes[hex].improvement = 'Workshop'
    }
    const entry = c.explorations[0]
    assert.equal(benefitStatus({...c,act:3},entry),card === 'G-D12' ? 'Available' : 'Expired')
    if (card === 'G-D8') assert.throws(() => go(c,'use',{},board), /agreement/)
    const used = go(c,'use',{agreement:true},board)
    assert.equal(used.gold,card === 'G-D8' ? -4 : 0)
    assert.equal(used.items.length,card === 'G-D8' ? 1 : 0)
    assert.throws(() => go({...c,...used.patch},'use',{},board), /unavailable/)
  }
})

test('reconnaissance away from Sites can be logged, and the existing XP cap remains binding', () => {
  const c = op()
  const recon = go(c,'scout',{hex:'C1-A',qualifying:true})
  assert.equal(recon.patch.explorations[0].outcome,'scout')
  assert.equal(recon.patch.xpTotal,undefined)
  const capped = go({...pending('G-D7'),bonusXp:250,xpTotal:250},'claim',{card:'G-D7'})
  assert.equal(capped.patch.xpTotal,250)
  assert.equal(capped.patch.explorations[0].xp,0)
})
