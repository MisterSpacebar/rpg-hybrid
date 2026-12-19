import { landRoutes, mapLabel, moveAction, travelMarkers } from './boardGuide.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  adjacency, applyBoardAction, BOARD_FORMATS, CAPITALS, createBoard, defaultLayout,
  edgeKey, factionNames, hexGeometry, isConnected, provinceController, provinceCount,
  RECOMMENDED_FRONTIER, rotateTile, swapTiles, TILE_ATLAS, validateLayout,
} from './board.js'

const setupFor = (format='standard', options={}) => ({
  format, tiles: defaultLayout(CAPITALS.slice(0,BOARD_FORMATS[format].capital).map(t=>t.id), RECOMMENDED_FRONTIER[format]),
  affiliate:'Unbound', opposition:'Conclave', founderHex:'C1-B', partyHex:'C1-H', ...options,
})
const makeBoard = (format,options) => createBoard(setupFor(format,options))
const action = (b,type,hex,rest={},act=2) => applyBoardAction(b,{type,hex,...rest},act)
const count = (b, predicate) => Object.values(b.hexes).filter(predicate).length
const expected = {
  local: [15,9,2,4,16,5,4],
  standard: [21,12,3,6,22,7,5],
  long: [27,12,5,10,26,11,5],
  grand: [33,15,6,12,32,13,6],
}

for (const format of Object.keys(expected)) {
  test(`${format}: Appendix O atlas starting totals, roads, Sites and connected geometry`,()=>{
    const b = makeBoard(format), factions = factionNames(b.tiles), geometry = hexGeometry(b.tiles)
    assert.deepEqual([geometry.length, count(b,h=>factions.includes(h.controller)), count(b,h=>h.controller!=='Unclaimed'&&!factions.includes(h.controller)),
      count(b,h=>h.controller==='Unclaimed'), geometry.flatMap(h=>h.resources).length, count(b,h=>h.site),Object.keys(b.edges).length],expected[format])
    assert.equal(b.hexes['C1-B'].site,"Founder's Legacy")
    assert.equal(b.companyHex,null)
    assert.equal(Object.keys(b.forces).length,factions.length-1)
    assert.equal(provinceCount(b,'Unbound'),1)
    assert(isConnected(b.tiles))
    const neighbors = adjacency(b.tiles)
    for (const [id, adj] of Object.entries(neighbors)) for (const other of adj.filter(Boolean)) assert(neighbors[other].includes(id))
    for (const key of Object.keys(b.edges)) {
      const [a,c] = key.split('|')
      assert(neighbors[a].includes(c))
      assert.equal(b.edges[key].road,true)
    }
    for (const t of b.tiles.filter(t=>t.id.startsWith('C'))) {
      assert(Object.entries(neighbors).some(([id,adj])=>id.startsWith(t.id+'-')&&adj.some(x=>x?.startsWith('N'))))
    }
  })
}

test('rotation and swapping preserve uniqueness, IDs, connectedness and road adjacency',()=>{
  const setup = setupFor('grand')
  const rotated = rotateTile(rotateTile(setup.tiles,'C1'),'C1')
  const swapped = swapTiles(rotated,'C1','N2')
  const b = createBoard({...setup,tiles:swapped})
  assert(isConnected(b.tiles))
  assert.deepEqual(Object.keys(b.hexes).sort(),Object.keys(createBoard(setup).hexes).sort())
  assert.notDeepEqual(hexGeometry(b.tiles),hexGeometry(setup.tiles))
  assert(adjacency(b.tiles)['C1-H'].includes('C1-A'))
  assert.equal(b.hexes['C1-B'].site,"Founder's Legacy")
  assert.equal(b.edges[edgeKey('C1-H','C1-A')].road,true)
})

test('layout rejects wrong counts, duplicate/overlapping/disconnected tiles, invalid rotations and same side',()=>{
  const s = setupFor(), check = (tiles,affiliate=s.affiliate,opposition=s.opposition) => validateLayout(s.format,tiles,affiliate,opposition)
  assert.throws(()=>check(s.tiles.slice(1)),/number of tiles/)
  assert.throws(()=>check(s.tiles.map((t,i)=>i===1?{...t,id:s.tiles[0].id}:t)),/unique/)
  assert.throws(()=>check(s.tiles.map((t,i)=>i===0?{...t,id:'N4'}:t)),/developed/)
  assert.throws(()=>check(s.tiles.map((t,i)=>i===1?{...t,q:s.tiles[0].q,r:s.tiles[0].r}:t)),/connected/)
  assert.throws(()=>check(s.tiles.map((t,i)=>i===1?{...t,q:30,r:30}:t)),/connected/)
  assert.throws(()=>check(s.tiles.map((t,i)=>i===0?{...t,rotation:3}:t)),/placement/)
  assert.throws(()=>check(s.tiles,'Unbound','Unbound'),/distinct/)
  assert.throws(()=>createBoard({...s,founderHex:'N1-H'}),/affiliated capital/)
})

test('province derives solely from political control; local ownership and influence are independent',()=>{
  let b = makeBoard()
  b = action(b,'control','N1-A',{value:'Unbound'})
  assert.equal(provinceController(b,'N1'),null)
  b = action(b,'influence','N1-H',{faction:'Unbound'})
  assert.equal(provinceController(b,'N1'),null)
  b = action(b,'control','N1-B',{value:'Unbound'})
  assert.equal(provinceController(b,'N1'),'Unbound')
  assert.equal(b.hexes['N1-H'].controller,'Stonebridge Council')
  assert.equal(provinceCount(b,'Unbound'),2)
  b = action(b,'control','N1-B',{value:'Legions'})
  assert.equal(provinceCount(b,'Unbound'),1)
  assert.throws(()=>action(b,'control','N1-B',{value:'Stonebridge Council'}),/starting hex/)
})
test('influence is limited per faction, not per hex, and removable without changing control',()=>{
  let b=makeBoard()
  b=action(b,'influence','N1-H',{faction:'Unbound'})
  b=action(b,'influence','N1-A',{faction:'Unbound'})
  assert.throws(()=>action(b,'influence','N1-B',{faction:'Unbound'}),/at most two/)
  b=action(b,'influence','N1-A',{faction:'Unbound'})
  b=action(b,'influence','N1-B',{faction:'Unbound'})
  b=action(b,'influence','N1-H',{faction:'Conclave'})
  assert.deepEqual(b.hexes['N1-H'].influence,['Unbound','Conclave'])
  assert.equal(b.hexes['N1-H'].controller,'Stonebridge Council')
})
test('Party, Company, NPC Forces and active Task record positions without claiming territories',()=>{
  let b=makeBoard(), old=structuredClone(b)
  assert.throws(()=>action(b,'company','N1-A',{},1),/Act II/)
  b=action(b,'party','N1-A')
  b=action(b,'company','N1-A')
  b=action(b,'force','N1-A',{faction:'Conclave'})
  b=action(b,'task','N1-A')
  assert.equal(b.partyHex,'N1-A');assert.equal(b.companyHex,'N1-A')
  assert.equal(b.forces.Conclave,'N1-A');assert.equal(b.taskHex,'N1-A')
  assert.deepEqual(b.hexes,old.hexes)
  assert.deepEqual(old,makeBoard())
  assert.throws(()=>action(b,'force','N1-A',{faction:'Unbound'}),/non-PC/)
  assert.equal(action(b,'task','N1-A').taskHex,null)
  assert.equal(makeBoard('standard',{act:2}).companyHex,'C1-H')
})
test('exploration state is explicit, persistent, and not resolved by occupying or improving a Site',()=>{
  let b=makeBoard()
  b=action(b,'control','N1-A',{value:'Unbound'})
  b=action(b,'improvement','N1-A',{value:'Watchtower'})
  assert.equal(b.hexes['N1-A'].resolved,false)
  b=action(b,'resolveSite','N1-A')
  assert.equal(b.hexes['N1-A'].resolved,true)
  assert.throws(()=>action(b,'resolveSite','N1-A'),/No unresolved Site/)
  assert.throws(()=>action(b,'resolveSite','N1-H'),/No unresolved Site/)
})
test('road/river/bridge records are shared between both sides of a real edge',()=>{
  let b=makeBoard()
  assert.throws(()=>action(b,'edge','C1-H',{other:'C2-A',value:'road'}),/adjacent/)
  const hex='N1-H', other='N1-A', key=edgeKey(hex,other)
  assert.throws(()=>action(b,'edge',hex,{other,value:'bridge'}),/river/)
  b=action(b,'edge',hex,{other,value:'river'})
  b=action(b,'edge',other,{other:hex,value:'bridge'})
  assert.deepEqual(b.edges[key],{road:true,river:true,bridge:true})
  b=action(b,'edge',hex,{other,value:'river'})
  assert.deepEqual(b.edges[key],{road:true,river:false,bridge:false})
})
test('coast and sea route records refer to actual outer edges and distinct coastal endpoints',()=>{
  let b=makeBoard()
  const neighbors=adjacency(b.tiles)
  const coast=Object.entries(neighbors).filter(([,adj])=>adj.includes(null)).slice(0,2)
  const [[a,aa],[c,ca]]=coast
  assert.throws(()=>action(b,'improvement',a,{value:'Port'}),/coastal edge/)
  assert.throws(()=>action(b,'coast',a,{side:aa.findIndex(Boolean)}),/outside/)
  b=action(b,'coast',a,{side:aa.indexOf(null)})
  b=action(b,'coast',c,{side:ca.indexOf(null)})
  b=action(b,'seaRoute',a,{other:c})
  assert.deepEqual(b.seaRoutes,[edgeKey(a,c)])
  b=action(b,'improvement',a,{value:'Port'})
  assert.throws(()=>action(b,'coast',a,{side:aa.indexOf(null)}),/Remove/)
  b=action(b,'seaRoute',c,{other:a})
  assert.equal(b.seaRoutes.length,0)
})
test('all atlas tiles can be used; recommended frontier may be substituted without changing format',()=>{
  const layout=defaultLayout(['C2','C4','C5'],['N6','N5'])
  const b=createBoard({format:'local',tiles:layout,affiliate:'Conclave',opposition:'Concord',founderHex:'C2-A',partyHex:'N5-B'})
  assert.equal(b.hexes['N6-H'].controller,TILE_ATLAS.N6.localAuthority)
  assert.equal(b.hexes['C2-A'].site,"Founder's Legacy")
  assert.equal(b.partyHex,'N5-B')
  assert.equal(Object.keys(b.edges).length,3)
})

test('map aliases fit one line and keep the original atlas addresses and names', () => {
  const all = hexGeometry(makeBoard('grand').tiles)
  assert.equal(new Set(all.map(mapLabel)).size,33)
  assert(all.every(h=>mapLabel(h).length <= 13 && !mapLabel(h).includes('\n')))
  const h = all.find(h=>h.id==='C4-H')
  assert.equal(mapLabel(h),'Legion HQ')
  assert.equal(h.location,'Legion Headquarters')
})

test('travel options respect role, Company founding and an unplaced Company Force', () => {
  const board = makeBoard('standard',{act:2})
  assert.deepEqual(travelMarkers(board,1,false).map(m=>m.id),['party'])
  assert.deepEqual(travelMarkers(board,2,false).map(m=>m.id),['party','company'])
  assert.equal(travelMarkers({...board,companyHex:null},2,false).length,1)
  const markers = travelMarkers(board,2,true)
  assert.deepEqual(markers.slice(2).map(m=>m.id), Object.keys(board.forces))
  for (const m of markers) {
    const result = applyBoardAction(board,moveAction(m.id,'N1-H'),2)
    assert.equal(travelMarkers(result,2,true).find(x=>x.id===m.id).origin,'N1-H')
    assert.deepEqual(result.hexes,board.hexes)
  }
})

test('range is a read-only shortest land preview with at most one Road bonus', () => {
  const board = makeBoard('standard',{act:2})
  const original = structuredClone(board)
  const [party,company,npc] = travelMarkers(board,2,true)
  const routes = landRoutes(board,party)
  assert.equal(routes[party.origin], undefined)
  assert.equal(routes['C1-A'].distance,1)
  assert.equal(routes['N1-A'].distance,3)
  assert.equal(routes['N1-A'].needsRoad,true)
  assert.deepEqual(routes,landRoutes(board,company))
  assert.deepEqual(board,original)
  const bare = {...board,edges:{}}
  assert.equal(landRoutes(bare,party)['N1-A'],undefined)
  assert.equal(Math.max(...Object.values(landRoutes(bare,npc)).map(r=>r.distance)),1)
  const allRoads = {}
  for (const [id,neighbors] of Object.entries(adjacency(board.tiles))) {
    for (const next of neighbors.filter(Boolean)) allRoads[edgeKey(id,next)]={road:true}
  }
  for (const m of [party,company,npc]) {
    const reach = landRoutes({...board,edges:allRoads},m)
    assert.equal(Math.max(...Object.values(reach).map(r=>r.distance)),m.range+1)
    assert(Object.values(reach).every(r=>new Set(r.path).size===r.path.length))
  }
})

test('River and sea shortcuts are excluded, Bridge restores access without increasing range', () => {
  const board = makeBoard()
  const [party] = travelMarkers(board,1,false)
  const dest = 'C1-A'
  const key = edgeKey(party.origin,dest)
  const blocked = {...board, edges:{[key]:{river:true,road:true}}, seaRoutes:[key]}
  assert.equal(landRoutes(blocked,party)[dest].distance,2)
  const bridged = {...board,edges:{[key]:{river:true,bridge:true}}}
  assert.equal(landRoutes(bridged,party)[dest].distance,1)
  assert.equal(Math.max(...Object.values(landRoutes(bridged,party)).map(r=>r.distance)),2)
  const isolated = {...board,edges:{},seaRoutes:[edgeKey(party.origin,'N3-B')]}
  for (const next of adjacency(board.tiles)[party.origin].filter(Boolean)) {
    isolated.edges[edgeKey(party.origin,next)]={river:true}
  }
  assert.deepEqual(landRoutes(isolated,party),{})
})
