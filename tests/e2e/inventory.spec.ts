import { test, expect, type Page } from '@playwright/test'
import QRCode from 'qrcode'
import { demo, reserve, transact, type State } from '../../src/inventory/model'
import type { Command } from '../../src/inventory/api'

const select = async (page:Page,label:string,option:string|RegExp) => {
  await page.getByRole('combobox',{name:new RegExp('^'+label+'(?: |$)')}).click()
  await page.getByRole('option',{name:option,exact:typeof option==='string'}).click()
}
const auth = async (page:Page) => {
  // Never let this suite read or mutate the actual Business Manager API.
  await page.route('**/api/**',route=>route.abort())
  await page.route('**/api/auth/me',route=>route.fulfill({json:{user:{id:'admin-fixture',name:'Test Admin',email:'admin@example.com',role:'admin',status:'active'}}}))
  await page.goto('/inventory')
  await expect(page.getByRole('heading',{name:'Inventory',exact:true})).toBeVisible()
}
const operations = async (page:Page) => {
  await page.getByRole('tab',{name:'Event operations'}).click()
  await page.getByLabel('Crew member').fill('Playwright Crew')
}
const capture = async (page:Page,action:string,item:RegExp,quantity:number,vehicle='L300',reason='Test count verified') => {
  await select(page,'Vehicle',vehicle)
  await select(page,'Action',action)
  await select(page,'Or search catalogue',item)
  await page.getByLabel('Quantity',{exact:true}).fill(String(quantity))
  await page.getByLabel('Reason for manual entry (required)').fill(reason)
  await page.getByRole('button',{name:'Confirm '+action.toLowerCase(),exact:true}).click()
}
const saved = async (page:Page,action:string,item:string) => {
  await expect(page.getByText(action+' saved for '+item,{exact:true})).toBeVisible()
}
const card = (page:Page,item:string) => page.getByRole('article',{name:item,exact:true})
const localState = (page:Page):Promise<State> => page.evaluate(()=>JSON.parse(localStorage.getItem('legato-inventory-demo-v1')||'null'))

test('login preserves the requested inventory deep link',async({page})=>{
  await page.route('**/api/**',route=>route.abort())
  await page.route('**/api/auth/me',route=>route.fulfill({status:401,json:{error:'Sign in'}}))
  await page.route('**/api/auth/login',route=>route.fulfill({json:{user:{id:'admin-fixture',name:'Test Admin',email:'admin@example.com',role:'admin',status:'active'}}}))
  await page.goto('/inventory')
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email').fill('admin@example.com')
  await page.getByLabel('Password',{exact:true}).fill('playwright-test-password')
  await page.getByRole('button',{name:'Sign in'}).click()
  await expect(page).toHaveURL(/\/inventory$/)
  await expect(page.getByRole('tab',{name:'Event operations'})).toBeVisible()
})

test('dashboard offers a visible Inventory entry',async({page,isMobile})=>{
  await page.route('**/api/**',route=>route.abort())
  await page.route('**/api/auth/me',route=>route.fulfill({json:{user:{id:'admin-fixture',name:'Test Admin',email:'admin@example.com',role:'admin',status:'active'}}}))
  await page.goto('/')
  if(isMobile) await page.getByRole('button',{name:'Open navigation'}).click()
  const entry=page.getByRole('link',{name:'Open inventory'})
  await expect(entry).toBeVisible()
  await expect(entry).toContainText('Inventory')
  await entry.click()
  await expect(page).toHaveURL(/\/inventory$/)
  await expect(page.getByRole('tab',{name:'Event operations'})).toBeVisible()
})

test('register owned and rented catalogue entries, generate QR, filter and persist',async({page})=>{
  await auth(page)
  await page.getByRole('button',{name:'Add equipment'}).click()
  await page.getByRole('dialog').getByLabel('Name',{exact:true}).fill('Test cable')
  await select(page,'Tracking type','quantity')
  await page.getByRole('dialog').getByLabel('Quantity',{exact:true}).fill('4')
  await page.getByRole('button',{name:'Register',exact:true}).click()
  await expect(card(page,'Test cable')).toContainText('4/4')
  await card(page,'Test cable').getByRole('button',{name:'QR label'}).click()
  const dialog=page.getByRole('dialog',{name:'Equipment QR label'})
  await expect(dialog.getByRole('img',{name:/QR for LGT-/})).toBeVisible()
  await expect(dialog.getByRole('link',{name:'Save QR image'})).toHaveAttribute('download',/\.png$/)
  await dialog.getByRole('button',{name:'Close'}).click()
  await page.getByRole('button',{name:'Add equipment'}).click()
  await page.getByRole('dialog').getByLabel('Name',{exact:true}).fill('Test rental speaker')
  await page.getByRole('dialog').getByRole('combobox',{name:/^Ownership(?: |$)/}).click()
  await page.getByRole('option',{name:'External rental'}).click()
  await page.getByRole('dialog').getByLabel('Supplier').fill('Test Rental Company')
  await select(page,'Rental event','Sample wedding')
  await page.getByRole('button',{name:'Register',exact:true}).click()
  await expect(card(page,'Test rental speaker')).toContainText('Test Rental Company')
  await select(page,'Ownership','rented')
  await expect(card(page,'Test cable')).toHaveCount(0)
  await expect(card(page,'Test rental speaker')).toBeVisible()
  await page.reload()
  await expect(card(page,'Test rental speaker')).toBeVisible()
  await expect(card(page,'Test cable')).toBeVisible()
})

test('reserve, load extra, split return by vehicle, check in and audit all five movements',async({page})=>{
  await auth(page);await operations(page)
  await select(page,'Or search catalogue',/^Microphone stand/)
  await page.getByLabel('Reserve units (0 to release)').fill('6')
  await page.getByRole('button',{name:'Reserve',exact:true}).click()
  await expect(page.getByText('Reservation updated.')).toBeVisible()
  await capture(page,'Load out',/^Microphone stand/,8);await saved(page,'Load out','Microphone stand')
  await expect(page.getByText('Extra loaded',{exact:true})).toBeVisible()
  await capture(page,'Pack after event',/^Microphone stand/,5);await saved(page,'Pack after event','Microphone stand')
  await capture(page,'Pack after event',/^Microphone stand/,3,'Truck 2');await saved(page,'Pack after event','Microphone stand')
  await capture(page,'Warehouse check-in',/^Microphone stand/,5,'L300');await saved(page,'Warehouse check-in','Microphone stand')
  await expect(page.getByText('3 in return transit',{exact:true})).toBeVisible()
  await expect(page.getByText('Truck 2: 3 returning',{exact:true})).toBeVisible()
  await page.getByRole('tab',{name:'Equipment',exact:true}).click()
  await expect(card(page,'Microphone stand')).toContainText('9/12')
  await page.getByRole('tab',{name:'Event operations'}).click()
  await capture(page,'Warehouse check-in',/^Microphone stand/,3,'Truck 2');await saved(page,'Warehouse check-in','Microphone stand')
  await expect(page.getByText(/in return transit/)).toHaveCount(0)
  await page.getByRole('tab',{name:'Equipment',exact:true}).click()
  await expect(card(page,'Microphone stand')).toContainText('12/12')
  await page.getByRole('tab',{name:'Activity',exact:true}).click()
  await expect(page.getByText(/Playwright Crew ·/)).toHaveCount(5)
  expect((await localState(page)).movements).toHaveLength(5)
})

test('reject accidental duplicate, missing reason, conflicting quantity and excessive returns',async({page})=>{
  await auth(page);await operations(page)
  await capture(page,'Load out',/^Powered speaker 01/,1,'L300','')
  await expect(page.getByText('A manual entry requires a reason.')).toBeVisible()
  await capture(page,'Load out',/^Powered speaker 01/,1);await saved(page,'Load out','Powered speaker 01')
  await capture(page,'Load out',/^Powered speaker 01/,1)
  await expect(page.getByText('This matches the last movement. Confirm it is an intentional additional transaction.')).toBeVisible()
  await page.getByRole('checkbox',{name:/I confirm/}).check()
  await page.getByRole('button',{name:'Confirm load out'}).click()
  await expect(page.getByText('Insufficient available stock or reserved for another event.')).toBeVisible()
  await capture(page,'Load out',/^Microphone stand/,9)
  await expect(page.getByText('Insufficient available stock or reserved for another event.')).toBeVisible()
  await capture(page,'Pack after event',/^Powered speaker 01/,1);await saved(page,'Pack after event','Powered speaker 01')
  await capture(page,'Warehouse check-in',/^Powered speaker 01/,1,'Truck 2')
  await expect(page.getByText('More than the outstanding quantity in this return vehicle.')).toBeVisible()
  expect((await localState(page)).movements).toHaveLength(2)
})

test('damage blocks dispatch and QR replacement preserves identity',async({page})=>{
  await auth(page);await operations(page)
  await capture(page,'Report damage',/^Powered speaker 02/,1);await saved(page,'Report damage','Powered speaker 02')
  await capture(page,'Load out',/^Powered speaker 02/,1)
  await expect(page.getByText('This equipment is unavailable due to its condition.')).toBeVisible()
  await capture(page,'Send for repair',/^Powered speaker 02/,1);await saved(page,'Send for repair','Powered speaker 02')
  await capture(page,'Mark serviceable',/^Powered speaker 02/,1);await saved(page,'Mark serviceable','Powered speaker 02')
  await capture(page,'Report unreadable QR',/^Powered speaker 02/,1);await saved(page,'Report unreadable QR','Powered speaker 02')
  await page.getByRole('tab',{name:'Equipment',exact:true}).click()
  await expect(card(page,'Powered speaker 02')).toContainText('Replace QR label')
  await page.getByRole('tab',{name:'Event operations'}).click()
  await capture(page,'Confirm QR replacement',/^Powered speaker 02/,1);await saved(page,'Confirm QR replacement','Powered speaker 02')
  await page.getByRole('tab',{name:'Equipment',exact:true}).click()
  await expect(card(page,'Powered speaker 02')).toContainText('LGT-SP-002')
  await expect(card(page,'Powered speaker 02')).not.toContainText('Replace QR label')
})

test('rental is scoped to its assigned event and can be returned to supplier',async({page})=>{
  await auth(page);await operations(page)
  await select(page,'Event',/^Sample corporate event/)
  await capture(page,'Load out',/^Digital mixer rental/,1)
  await expect(page.getByText('Rental is scoped to another event.')).toBeVisible()
  await select(page,'Event',/^Sample wedding/)
  for(const action of ['Load out','Pack after event','Warehouse check-in','Return to supplier']){
    await capture(page,action,/^Digital mixer rental/,1);await saved(page,action,'Digital mixer rental')
  }
  await page.getByRole('tab',{name:'Equipment',exact:true}).click()
  await expect(card(page,'Digital mixer rental')).toContainText('0/1')
})

test('camera scanner decodes real QR pixels supplied by synthetic video',async({page})=>{
  const image=await QRCode.toDataURL('LGT-SP-002',{width:480,margin:4})
  await page.addInitScript(({image})=>{
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480
      const ctx=canvas.getContext('2d')!
      const img=new Image();img.src=image;await img.decode()
      const draw=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,640,480);ctx.drawImage(img,80,0,480,480)}
      draw();setInterval(draw,100)
      return canvas.captureStream(10)
    }})
  },{image})
  await auth(page);await operations(page)
  await page.getByRole('button',{name:'Scan QR code'}).click()
  await expect(page.getByLabel('Equipment code')).toHaveValue('LGT-SP-002',{timeout:15000})
  await expect(page.getByLabel('Notes / condition details')).toBeVisible()
  await page.getByRole('button',{name:'Confirm load out'}).click()
  await saved(page,'Load out','Powered speaker 02')
  expect((await localState(page)).movements[0].method).toBe('scan')
})

test('shared preview retry preserves command ID after response loss (mock API)',async({page})=>{
  await auth(page)
  let state=structuredClone(demo),version=0
  const commands:Command[]=[]
  await page.route('**/inventory-api**',async route=>{
    if(route.request().method()==='GET')return route.fulfill({json:{state,version}})
    const command=route.request().postDataJSON() as Command;commands.push(command)
    if(commands.length===1){
      if(command.type==='move')state=transact(state,command.payload)
      else if(command.type==='reserve')state=reserve(state,command.payload)
      version++
      // Simulate server commit followed by lost response.
      return route.abort('failed')
    }
    expect(command.id).toBe(commands[0].id)
    return route.fulfill({json:{state,version,replayed:true}})
  })
  await page.getByRole('button',{name:'Connect shared preview'}).click()
  await page.getByRole('button',{name:'Connect',exact:true}).click()
  await expect(page.getByText('Connected to preview inventory.')).toBeVisible()
  await operations(page)
  await capture(page,'Load out',/^Powered speaker 02/,1)
  await expect(page.getByText(/A request is awaiting delivery/)).toBeVisible()
  await page.getByRole('button',{name:'Retry',exact:true}).click()
  await expect(page.getByText('Pending request synchronised.')).toBeVisible()
  await page.getByRole('tab',{name:'Activity'}).click()
  await expect(page.getByText(/Load out · 1 × Powered speaker 02/)).toHaveCount(1)
  expect(commands).toHaveLength(2)
  expect(state.movements).toHaveLength(1)
})
