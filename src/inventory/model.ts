export type Kind = 'individual' | 'quantity' | 'kit' | 'consumable'
export type Condition = 'good' | 'damaged' | 'repair' | 'retired'
export type Item = { id: string; code: string; name: string; category: string; kind: Kind; quantity: number; condition: Condition; ownership: 'owned' | 'rented'; supplier?: string; eventId?: string; labelDamaged?: boolean }
export type Event = { id: string; name: string; start: string; end: string; cancelled?: boolean; completed?: boolean }
export type Reservation = { eventId: string; itemId: string; quantity: number }
export type Action = 'load' | 'pack' | 'checkin' | 'supplierReturn' | 'damage' | 'repair' | 'good' | 'labelDamaged' | 'labelReplaced'
export type Movement = { id: string; itemId: string; eventId: string; action: Action; quantity: number; vehicle: string; actor: string; timestamp: string; recordedAt?: string; reason: string; method: 'scan' | 'manual' }
export type State = { items: Item[]; events: Event[]; reservations: Reservation[]; movements: Movement[] }
export const actions: Record<Action,string> = { load:'Load out', pack:'Pack after event', checkin:'Warehouse check-in', supplierReturn:'Return to supplier', damage:'Report damage', repair:'Send for repair', good:'Mark serviceable', labelDamaged:'Report unreadable QR', labelReplaced:'Confirm QR replacement' }
export const count = (s: State, itemId: string, eventId: string, action: Action, vehicle?: string) => s.movements.filter(m=>m.itemId===itemId && m.eventId===eventId && m.action===action && (vehicle===undefined || m.vehicle===vehicle)).reduce((n,m)=>n+m.quantity,0)
export const eventBalance = (s: State, itemId: string, eventId: string) => {
 const loaded=count(s,itemId,eventId,'load'), packed=count(s,itemId,eventId,'pack'), checked=count(s,itemId,eventId,'checkin'), supplierReturned=count(s,itemId,eventId,'supplierReturn')
 return {loaded, packed, checked, supplierReturned, missing: loaded-packed, inReturnTransit:packed-checked, notReturnedToSupplier:checked-supplierReturned}
}
export const stock = (s:State,item:Item) => {
 const out=s.movements.filter(m=>m.itemId===item.id).reduce((sum,m)=>sum+(m.action==='load'?m.quantity:m.action==='checkin'&&item.kind!=='consumable'?-m.quantity:0),0)
 const supplierReturned=s.movements.filter(m=>m.itemId===item.id && m.action==='supplierReturn').reduce((sum,m)=>sum+m.quantity,0)
 return Math.max(0,item.quantity-out-supplierReturned)
}
const overlaps=(a:Event,b:Event)=>a.start<=b.end && b.start<=a.end
export const otherReservations=(s:State,itemId:string,eventId:string)=>{
 const event=s.events.find(e=>e.id===eventId)
 if(!event)return 0
 return s.reservations.filter(r=>r.itemId===itemId&&r.eventId!==eventId&&s.events.some(e=>e.id===r.eventId&&!e.cancelled&&overlaps(event,e))).reduce((n,r)=>{const b=eventBalance(s,itemId,r.eventId);return n+Math.max(0,r.quantity-b.loaded)},0)
}
export function reserve(s:State,r:Reservation):State{
 const item=s.items.find(i=>i.id===r.itemId), event=s.events.find(e=>e.id===r.eventId)
 if(!item||!event)throw Error('Choose an item and event.')
 if(event.cancelled&&r.quantity>0)throw Error('This event is cancelled.')
 if(item.ownership==='rented' && item.eventId!==event.id&&r.quantity>0)throw Error('Rental is scoped to another event.')
 if(!Number.isSafeInteger(r.quantity)||r.quantity<0)throw Error('Enter a valid quantity.')
 const available=item.condition==='good'?stock(s,item)+eventBalance(s,item.id,event.id).loaded-eventBalance(s,item.id,event.id).checked-otherReservations(s,item.id,event.id):0
 if(r.quantity>available)throw Error('Not enough available stock. Check overlapping events or repairs.')
 return {...s,reservations:[...s.reservations.filter(x=>x.eventId!==r.eventId||x.itemId!==r.itemId),...(r.quantity?[r]:[])]}
}
export function transact(s:State,m:Movement):State{
 const prior=s.movements.find(x=>x.id===m.id)
 if(prior){if(JSON.stringify(prior)===JSON.stringify(m))return s;throw Error('Request ID already used.')}
 if(!Object.hasOwn(actions,m.action))throw Error('Invalid movement action.')
 const item=s.items.find(i=>i.id===m.itemId)
 if(!item)throw Error('Equipment not found.')
 if(!['scan','manual'].includes(m.method))throw Error('Invalid capture method.')
 if(!m.actor.trim())throw Error('Enter the crew member.')
 if(!Number.isSafeInteger(m.quantity)||m.quantity<1)throw Error('Enter a positive whole quantity.')
 if(m.quantity>item.quantity)throw Error('Quantity exceeds catalogue stock.')
 if(m.method==='manual'&&!m.reason.trim())throw Error('A manual entry requires a reason.')
 const movement=['load','pack','checkin','supplierReturn'].includes(m.action)
 if(movement && !s.events.some(e=>e.id===m.eventId))throw Error('Choose an event.')
 if(movement && item.ownership==='rented' && item.eventId!==m.eventId)throw Error('Rental is scoped to another event.')
 if(movement && !m.vehicle.trim())throw Error('Choose a vehicle.')
 const b=eventBalance(s,item.id,m.eventId)
 let changed=item
 switch(m.action){
 case 'load':
   if(item.condition!=='good')throw Error('This equipment is unavailable due to its condition.')
   if(s.events.find(e=>e.id===m.eventId)?.cancelled)throw Error('This event is cancelled.')
   if(m.quantity>stock(s,item)-otherReservations(s,item.id,m.eventId))throw Error('Insufficient available stock or reserved for another event.')
   break
 case 'pack':
   if(item.kind==='consumable')throw Error('Consumables are not expected back.')
   if(m.quantity>b.missing)throw Error('More than the outstanding loaded quantity. Check for a duplicate.')
   break
 case 'checkin':
   if(m.quantity>count(s,item.id,m.eventId,'pack',m.vehicle)-count(s,item.id,m.eventId,'checkin',m.vehicle))throw Error('More than the outstanding quantity in this return vehicle.')
   break
 case 'supplierReturn':
   if(item.ownership!=='rented'||m.quantity>b.notReturnedToSupplier)throw Error('No matching rental quantity checked in.')
   break
 case 'damage': case 'repair': case 'good':
   if(m.quantity!==item.quantity)throw Error('Condition updates apply to the entire catalogue entry. Register separately tracked assets for individual repair.')
   if(!m.reason.trim())throw Error('Add a condition note.')
   changed={...item,condition:m.action==='damage'?'damaged':m.action==='repair'?'repair':'good'}
   break
 case 'labelDamaged': if(item.labelDamaged)throw Error('QR replacement is already requested.');changed={...item,labelDamaged:true};break
 case 'labelReplaced': if(!item.labelDamaged)throw Error('No QR replacement is pending.');changed={...item,labelDamaged:false};break
 }
 return {...s,items:s.items.map(i=>i.id===changed.id?changed:i),movements:[...s.movements,m]}
}
export const demo:State={
 items:[
 {id:'sp-1',code:'LGT-SP-001',name:'Powered speaker 01',category:'Audio',kind:'individual',quantity:1,condition:'good',ownership:'owned'},
 {id:'sp-2',code:'LGT-SP-002',name:'Powered speaker 02',category:'Audio',kind:'individual',quantity:1,condition:'good',ownership:'owned'},
 {id:'mic',code:'LGT-MIC-001',name:'Microphone stand',category:'Accessories',kind:'quantity',quantity:12,condition:'good',ownership:'owned'},
 {id:'led',code:'LGT-LED-001',name:'LED wall panel',category:'LED Walls',kind:'quantity',quantity:24,condition:'good',ownership:'owned'},
 {id:'light',code:'LGT-LT-001',name:'Moving head',category:'Lighting',kind:'quantity',quantity:8,condition:'good',ownership:'owned'},
 {id:'kit',code:'LGT-KIT-001',name:'Wireless microphone kit',category:'Audio',kind:'kit',quantity:1,condition:'good',ownership:'owned'},
 {id:'rent',code:'LGT-RENT-001',name:'Digital mixer rental',category:'Audio',kind:'individual',quantity:1,condition:'good',ownership:'rented',supplier:'Example Audio Rentals',eventId:'event-1'},
 ],
 events:[{id:'event-1',name:'Sample wedding',start:'2026-12-23',end:'2026-12-23'},{id:'event-2',name:'Sample corporate event',start:'2026-12-23',end:'2026-12-24'}],
 reservations:[{eventId:'event-1',itemId:'mic',quantity:6},{eventId:'event-2',itemId:'mic',quantity:4},{eventId:'event-1',itemId:'sp-1',quantity:1}],movements:[]
}
