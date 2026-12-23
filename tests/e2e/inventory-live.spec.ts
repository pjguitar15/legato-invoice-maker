import { test, expect, type Page } from '@playwright/test'
import { demo, type State } from '../../src/inventory/model'
import type { Command } from '../../src/inventory/api'
const boot=async(page:Page,role='admin')=>{
 await page.addInitScript(()=>localStorage.setItem('legato-inventory-demo-v1',JSON.stringify({items:[{name:'Local demo sentinel'}],events:[],reservations:[],movements:[]})))
 await page.route('**/api/**',route=>route.abort())
 await page.route('**/api/auth/me',route=>route.fulfill({json:{user:{id:'fixture',name:'Test Operator',email:'operator@example.com',role,status:'active'}}}))
}
test('live inventory never falls back to demo when backend is disabled',async({page})=>{
 await boot(page)
 await page.route('**/inventory-api**',route=>route.fulfill({status:503,json:{error:'Live inventory is disabled.'}}))
 await page.goto('/inventory')
 await expect(page.getByText('Live inventory is disabled.')).toBeVisible()
 await expect(page.getByRole('button',{name:'Add equipment'})).toHaveCount(0)
 await expect(page.getByRole('tab',{name:'Event operations'})).toHaveCount(0)
 await expect(page.getByText('Local demo sentinel')).toHaveCount(0)
})
test('live inventory automatically connects and retains registered equipment',async({page})=>{
 await boot(page)
 let state:State={items:[],events:[{...demo.events[0],name:'Actual event fixture'}],reservations:[],movements:[]}
 let version=0
 await page.route('**/inventory-api**',async route=>{
  expect(route.request().headers()['x-inventory-mode']).toBe('live')
  expect(route.request().headers().authorization).toBeUndefined()
  if(route.request().method()==='POST'){
   const command=route.request().postDataJSON() as Command
   expect(command.type).toBe('register')
   if(command.type==='register')state={...state,items:[...state.items,command.payload]}
   version++
  }
  await route.fulfill({json:{state,version}})
 })
 await page.goto('/inventory')
 await expect(page.getByRole('button',{name:'Add equipment'})).toBeVisible()
 await expect(page.getByLabel('Inventory access token')).toHaveCount(0)
 await page.getByRole('button',{name:'Add equipment'}).click()
 await page.getByRole('dialog').getByLabel('Name',{exact:true}).fill('Live speaker fixture')
 await page.getByRole('button',{name:'Register',exact:true}).click()
 await expect(page.getByRole('article',{name:'Live speaker fixture'})).toBeVisible()
 expect(state.items).toHaveLength(1)
 await page.reload()
 await expect(page.getByRole('article',{name:'Live speaker fixture'})).toBeVisible()
 await expect(page.getByText('Local demo sentinel')).toHaveCount(0)
})
test('crew can operate inventory without catalogue controls or spoofing their name',async({page})=>{
 await boot(page,'crew')
 await page.route('**/inventory-api**',route=>route.fulfill({json:{state:demo,version:1}}))
 await page.goto('/inventory')
 await expect(page.getByRole('tab',{name:'Event operations'})).toBeVisible()
 await expect(page.getByRole('button',{name:'Add equipment'})).toHaveCount(0)
 await page.getByRole('tab',{name:'Event operations'}).click()
 await expect(page.getByLabel('Crew member')).toHaveValue('Test Operator')
 await expect(page.getByLabel('Crew member')).toBeDisabled()
 await expect(page.getByRole('button',{name:'Scan QR code'})).toBeDisabled()
 await page.getByRole('combobox',{name:/^Event(?: |$)/}).click()
 await page.getByRole('option',{name:/^Sample wedding/}).click()
 await expect(page.getByRole('button',{name:'Scan QR code'})).toBeEnabled()
})
