import test from 'node:test'
import assert from 'node:assert/strict'
import {demo,transact,reserve,eventBalance,stock} from '../src/inventory/model.ts'
const start=()=>structuredClone(demo)
let id=0
const movement=(x={})=>({id:'request-'+(++id),itemId:'mic',eventId:'event-1',action:'load',quantity:1,vehicle:'L300',actor:'Test crew',timestamp:'2026-12-23T08:00:00Z',reason:'Test confirmation',method:'manual',...x})
test('load extra against actual stock; preserve other event allocation',()=>{
 let s=start();s=transact(s,movement({quantity:8}));assert.equal(stock(s,s.items.find(i=>i.id==='mic')),4);assert.throws(()=>transact(s,movement({quantity:1})),/reserved/)
 assert.equal(eventBalance(s,'mic','event-1').loaded,8)
})
test('idempotent request and rejection of conflicting request ID',()=>{
 let s=start();const m=movement();s=transact(s,m);assert.strictEqual(transact(s,m),s);assert.throws(()=>transact(s,{...m,quantity:2}),/already used/)
})
test('individual cannot load twice',()=>{
 let s=start();s=transact(s,movement({itemId:'sp-1'}));assert.throws(()=>transact(s,movement({itemId:'sp-1'})),/Insufficient/)
})
test('multiple return vehicles, partial checkin, over-return blocked',()=>{
 let s=start();s=transact(s,movement({quantity:6}));s=transact(s,movement({action:'pack',quantity:2}));s=transact(s,movement({action:'pack',quantity:4,vehicle:'Truck 2'}))
 assert.throws(()=>transact(s,movement({action:'pack'})),/duplicate/)
 assert.throws(()=>transact(s,movement({action:'checkin',quantity:3})),/return vehicle/)
 s=transact(s,movement({action:'checkin',quantity:2}));s=transact(s,movement({action:'checkin',quantity:4,vehicle:'Truck 2'}))
 assert.equal(eventBalance(s,'mic','event-1').inReturnTransit,0)
 assert.equal(stock(s,s.items.find(i=>i.id==='mic')),12)
})
test('rental scoped to event; supplier return permanently reduces rental stock',()=>{
 let s=start();assert.throws(()=>transact(s,movement({itemId:'rent',eventId:'event-2'})),/scoped/)
 for(const action of ['load','pack','checkin','supplierReturn'])s=transact(s,movement({itemId:'rent',action}))
 assert.equal(stock(s,s.items.find(i=>i.id==='rent')),0)
 assert.throws(()=>transact(s,movement({itemId:'rent',action:'supplierReturn'})),/No matching/)
})
test('unreadable label stays flagged until same asset label replaced',()=>{
 let s=start();s=transact(s,movement({action:'labelDamaged'}));assert.equal(s.items.find(i=>i.id==='mic').labelDamaged,true);s=transact(s,movement({action:'labelReplaced'}));assert.equal(s.items.find(i=>i.id==='mic').labelDamaged,false)
})
test('manual reconciliation requires a reason; damages block loading',()=>{
 let s=start();assert.throws(()=>transact(s,movement({reason:''})),/reason/)
 s=transact(s,movement({action:'damage',quantity:12}));assert.throws(()=>transact(s,movement()),/unavailable/)
})
test('reservation conflicts and zero releases reservation',()=>{
 let s=start();assert.throws(()=>reserve(s,{eventId:'event-1',itemId:'mic',quantity:9}),/available/)
 s=reserve(s,{eventId:'event-2',itemId:'mic',quantity:0});s=reserve(s,{eventId:'event-1',itemId:'mic',quantity:12});assert.equal(s.reservations.find(r=>r.eventId==='event-1'&&r.itemId==='mic').quantity,12)
})
