import { expect, test } from '@playwright/test'

const admin={id:'a',name:'Test Admin',email:'admin@example.com',role:'admin',status:'active'}
const crew={id:'c',name:'Test Crew',email:'crew@example.com',role:'crew',status:'active'}
const raw='a'.repeat(43)
test('invitation form, password setup, crew sign in and role restricted navigation',async({page,isMobile})=>{
 let current:typeof admin|null=admin
 let invited=false,activated=false
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname
  if(path==='/api/auth/me')return route.fulfill(current?{json:{user:current}}:{status:401,json:{error:'Sign in'}})
  if(path==='/api/auth/users'&&route.request().method()==='GET')return route.fulfill({json:{users:invited?[admin,{...crew,status:activated?'active':'invited'}]:[admin]}})
  if(path==='/api/auth/users'&&route.request().method()==='POST'){expect(route.request().postDataJSON()).toEqual({name:crew.name,email:crew.email,role:'crew'});invited=true;return route.fulfill({status:201,json:{user:crew}})}
  if(path==='/api/auth/logout'){current=null;return route.fulfill({status:204})}
  if(path==='/api/auth/set-password'){expect(route.request().postDataJSON()).toEqual({token:raw,password:'Crew password 1234'});activated=true;return route.fulfill({status:204})}
  if(path==='/api/auth/login'){expect(activated).toBeTruthy();current=crew;return route.fulfill({json:{user:crew}})}
  if(path==='/api/schedule')return route.fulfill({json:{data:[{id:'e',name:'Test wedding',eventDate:'2027-01-01',location:'Test venue'}]}})
  return route.fulfill({status:403,json:{error:'Denied'}})
 })
 await page.goto('/team')
 await page.getByRole('button',{name:'Invite member',exact:true}).click()
 await expect(page.getByRole('dialog',{name:'Invite a team member'})).toBeVisible()
 await page.getByRole('textbox',{name:'Name'}).fill(crew.name)
 await page.getByRole('textbox',{name:'Email'}).fill(crew.email)
 await page.getByRole('button',{name:'Send invitation'}).click()
 await expect(page.getByText('Invitation sent.')).toBeVisible()
 await expect(page.getByText(crew.email,{exact:true})).toBeVisible()
 await page.getByRole('textbox',{name:'Search team'}).fill('Test Crew')
 await expect(page.getByText(admin.email,{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'Clear search'}).click()
 await page.getByRole('button',{name:/Invited 1/}).click()
 await expect(page.getByText(crew.email,{exact:true})).toBeVisible()
 await expect(page.getByText(admin.email,{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:/All members/}).click()
 if(isMobile)await page.getByRole('button',{name:'Open navigation'}).click()
 await page.getByRole('button',{name:'Log out'}).click()
 await expect(page).toHaveURL(/\/login$/)
 await page.goto('/set-password#'+raw)
 await page.getByLabel(/New password/).fill('Crew password 1234')
 await page.getByLabel(/Confirm password/).fill('Crew password 1234')
 await page.getByRole('button',{name:'Save password'}).click()
 await expect(page.getByText(/Your password has been saved/)).toBeVisible()
 await page.getByRole('link',{name:'Back to sign in'}).click()
 await page.getByLabel('Email').fill(crew.email)
 await page.getByLabel('Password',{exact:true}).fill('Crew password 1234')
 await page.getByRole('button',{name:'Show password',exact:true}).click()
 await expect(page.getByLabel('Password',{exact:true})).toHaveAttribute('type','text')
 await page.getByRole('button',{name:'Hide password',exact:true}).click()
 await page.getByRole('button',{name:'Sign in'}).click()
 await expect(page.getByText('Test wedding')).toBeVisible()
 await expect(page.getByRole('button',{name:'Add event'})).toHaveCount(0)
 if(isMobile)await page.getByRole('button',{name:'Open navigation'}).click()
 await expect(page.getByRole('link',{name:'Open invoice maker'})).toHaveCount(0)
 await expect(page.getByRole('link',{name:'Manage team'})).toHaveCount(0)
 await page.goto('/team')
 await expect(page).toHaveURL(/\/$/)
 await page.goto('/invoice-templates')
 await expect(page).toHaveURL(/\/$/)
})

test('team member actions and password recovery remain usable', async ({ page }) => {
  let members = [admin, { ...crew, status: 'invited' }]
  let signedIn = true
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me') return route.fulfill(signedIn ? { json: { user: admin } } : { status: 401, json: { error: 'Sign in' } })
    if (path === '/api/auth/users') return route.fulfill({ json: { users: members } })
    if (path === '/api/auth/users/c/resend') return route.fulfill({ status: 204 })
    if (path === '/api/auth/users/c/deactivate') {
      members = [admin, { ...crew, status: 'disabled' }]
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/auth/forgot-password') {
      expect(route.request().postDataJSON()).toEqual({ email: crew.email })
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ status: 403, json: { error: 'Denied' } })
  })
  await page.goto('/team')
  await expect(page.getByRole('button', { name: 'Actions for Test Admin' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Actions for Test Crew' }).click()
  await page.getByRole('menuitem', { name: 'Resend invitation' }).click()
  await expect(page.getByText('Invitation sent.')).toBeVisible()
  await page.getByRole('button', { name: 'Actions for Test Crew' }).click()
  await page.getByRole('menuitem', { name: 'Deactivate' }).click()
  await expect(page.getByRole('dialog', { name: 'Deactivate account?' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Actions for Test Crew' })).toBeVisible()
  await page.getByRole('button', { name: 'Actions for Test Crew' }).click()
  await page.getByRole('menuitem', { name: 'Deactivate' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate', exact: true }).click()
  await expect(page.getByText('Account deactivated.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Actions for Test Crew' })).toHaveCount(0)
  signedIn = false
  await page.goto('/login')
  await page.getByRole('button', { name: 'Switch to light mode' }).click()
  await expect(page.locator('.account-screen')).toHaveAttribute('data-account-mode', 'light')
  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await expect(page.locator('.account-screen')).toHaveAttribute('data-account-mode', 'light')
  await page.getByLabel('Email', { exact: true }).fill(crew.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByText('Check your inbox')).toBeVisible()
})
