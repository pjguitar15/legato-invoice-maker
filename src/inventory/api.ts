import type { Item, Movement, Reservation, State } from './model'
export type Connection = { mode:'preview'|'live'; session:string; token:string }
export type Command = {id:string;type:'register';payload:Item}|{id:string;type:'reserve';payload:Reservation}|{id:string;type:'move';payload:Movement & {confirmedDuplicate?:boolean}}
export type Snapshot={state:State;version:number;replayed?:boolean}
export class InventoryApiError extends Error {
  status:number
  constructor(message:string,status:number){super(message);this.status=status}
}
const base=(import.meta.env.VITE_INVENTORY_API_URL||'/inventory-api').replace(/\/$/,'')
export async function requestInventory(conn:Connection,command?:Command,signal?:AbortSignal):Promise<Snapshot>{
 const headers:Record<string,string>={'X-Inventory-Mode':conn.mode}
 if(conn.mode==='preview'){
  headers['X-Inventory-Session']=conn.session
  if(conn.token)headers['X-Inventory-Preview-Token']=conn.token
 }else headers.Authorization='Bearer '+conn.token
 if(command)headers['Content-Type']='application/json'
 const response=await fetch(base+(command?'/commands':''),{method:command?'POST':'GET',headers,body:command?JSON.stringify(command):undefined,signal,cache:'no-store'})
 const result=await response.json().catch(()=>null)
 if(!response.ok)throw new InventoryApiError(result?.error||`Inventory API unavailable (${response.status}).`,response.status)
 if(!result?.state||!Array.isArray(result.state.items)||!Array.isArray(result.state.events)||!Number.isInteger(result.version))throw new InventoryApiError('Invalid inventory response. Check the preview backend URL.',502)
 return result
}
