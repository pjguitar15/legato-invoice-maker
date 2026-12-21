import { test, expect, type Page } from '@playwright/test'
import { demo, type State } from '../../src/inventory/model'
import type { Command } from '../../src/inventory/api'

const token='test-only-inventory-credential'
const boot=async(page:Page)=>{
 await page.addInitScript(()=>{localStorage.setItem('legato-auth','true');localStorage.setItem('legato-inventory-demo-v1',JSON.stringify({items:[{name:'Local demo sentinel'}],events:[],reservations:[],movements:[]}))})
 await page.route('**/api/**',route=>route.abort())
 await page.goto('/inventory')
 await expect(page.getByRole('heading',{name:'Inventory',exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:'Connect live inventory'})).toBeVisible()
 await expect(page.getByRole('button',{name:'Add equipment'})).toHaveCount(0)
 await expect(page.getByText('Local demo sentinel')).toHaveCount(0)
}
const connect=async(page:Page)=>{
 await page.getByRole('button',{name:'Connect live inventory'}).click()
 await page.getByLabel('Inventory access token').fill(token)
 await page.getByRole('button',{name:'Connect',exact:true}).click()
}
test('live inventory never falls back to demo when backend is disabled',async({page})=>{
 await boot(page)
 await page.route('**/inventory-api**',route=>route.fulfill({status:503,json:{error:'Live inventory is disabled.'}}))
 await connect(page)
 await expect(page.getByRole('dialog').getByText('Live inventory is disabled.')).toBeVisible()
 await page.getByRole('button',{name:'Cancel',exact:true}).click()
 await expect(page.getByRole('button',{name:'Add equipment'})).toHaveCount(0)
 await expect(page.getByRole('tab',{name:'Event operations'})).toHaveCount(0)
})
test('live mode uses server records, persists registration across reload, and disconnects without demo fallback',async({page})=>{
 await boot(page)
 let state:State={items:[],events:[{...demo.events[0],name:'Actual event fixture'}],reservations:[],movements:[]}
 let version=0
 await page.route('**/inventory-api**',async route=>{
  expect(route.request().headers()['x-inventory-mode']).toBe('live')
  expect(route.request().headers().authorization).toBe('Bearer '+token)
  if(route.request().method()==='POST'){
   const command=route.request().postDataJSON() as Command
   expect(command.type).toBe('register')
   if(command.type==='register')state={...state,items:[...state.items,command.payload]}
   version++
  }
  await route.fulfill({json:{state,version}})
 })
 await connect(page)
 await expect(page.getByText('Connected to live inventory.')).toBeVisible()
 await expect(page.getByText('No equipment registered yet. Add your first asset.')).toBeVisible()
 await page.getByRole('button',{name:'Add equipment'}).click()
 await page.getByRole('dialog').getByLabel('Name',{exact:true}).fill('Live speaker fixture')
 await page.getByRole('button',{name:'Register',exact:true}).click()
 await expect(page.getByRole('article',{name:'Live speaker fixture'})).toBeVisible()
 expect(state.items).toHaveLength(1)
 await page.reload()
 await expect(page.getByRole('button',{name:'Add equipment'})).toHaveCount(0)
 await connect(page)
 await expect(page.getByRole('article',{name:'Live speaker fixture'})).toBeVisible()
 await page.getByRole('button',{name:'Disconnect'}).click()
 await expect(page.getByRole('article',{name:'Live speaker fixture'})).toHaveCount(0)
 await expect(page.getByRole('button',{name:'Add equipment'})).toHaveCount(0)
 await expect(page.getByText('Local demo sentinel')).toHaveCount(0)
 expect(await page.evaluate(()=>localStorage.getItem('legato-inventory-demo-v1'))).toContain('Local demo sentinel')
})
