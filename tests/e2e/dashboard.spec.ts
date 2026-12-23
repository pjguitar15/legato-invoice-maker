import { expect, test, type Page } from '@playwright/test'

const today = new Date().toISOString().slice(0, 10)
const event = {
  id: 'event-1', name: 'Seaside wedding reception', recordType: 'event',
  clientName: 'Sample Events Co.', eventDate: today, eventEndDate: today, eventTime: '14:00',
  eventType: 'Wedding', packageName: 'Audio and lighting', location: 'Harbour Ballroom',
  agreedAmount: 35000, amountPaid: 17500, status: 'Deposit Paid', notes: 'Main hall production',
  expenses: [{ id:'expense-1', type:'Gas', amount:1500, note:'Transport' }],
  expenseCount: 1, expenseTotal: 1500,
}
type MockEvent = typeof event

async function openDashboard(page: Page, extraRecords: MockEvent[] = [], delay = 0) {
  const records: MockEvent[] = [
    { ...event },
    { ...event, id: 'event-2', name: 'Community concert', clientName: 'Example Productions', eventType: 'Concert', agreedAmount: 40000, amountPaid: 40000, status: 'Completed', notes: 'Outdoor stage' },
  ]
  records.push(...extraRecords)
  const deleted = new Map<string, MockEvent>()
  // All API requests are intercepted. No business data is read or changed.
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    if (delay && method === 'GET') await new Promise(resolve => setTimeout(resolve, delay))
    const json = (body: unknown) => route.fulfill({ json: body })
    if (url.pathname === '/api/auth/me') return json({user:{id:'admin-fixture',name:'Test Admin',email:'admin@example.com',role:'admin',status:'active'}})
    if (url.pathname === '/api/auth/logout') return route.fulfill({status:204})
    if (url.pathname === '/api/events/facets') return json({ data: {
      crews: [], eventTypes: ['Wedding','Concert'], packages: ['Audio and lighting'], statuses: ['Deposit Paid','Completed','Booked'], years: [today.slice(0,4)],
    } })
    if (url.pathname === '/api/events/summary') return json({ data: { totalExpenses: 3000, averageMonthlyRevenue: 75000, completedRevenue: 40000, scheduledCount: 2 } })
    if (url.pathname === '/api/events/analytics/crew') return json({ data: { crews: [], records: [] } })
    if (url.pathname === '/api/events' && method === 'GET') {
      let filtered = records.filter(record => {
        const q = url.searchParams.get('q')?.toLowerCase()
        const status = url.searchParams.get('status')
        return (!q || record.name.toLowerCase().includes(q)) &&
          (!status || record.status === status) &&
          (url.searchParams.get('savedView') !== 'completed' || record.status === 'Completed') &&
          (url.searchParams.get('hideDone') !== 'true' || record.status !== 'Completed')
      })
      if (url.searchParams.get('sortDirection') === 'desc') filtered = [...filtered].reverse()
      const limit = Number(url.searchParams.get('limit') || 20)
      const skip = Number(url.searchParams.get('skip') || 0)
      return json({ data: filtered.slice(skip, skip + limit), meta: { total: filtered.length, limit, skip } })
    }
    if (url.pathname === '/api/events' && method === 'POST') {
      const next = route.request().postDataJSON() as MockEvent
      records.push(next)
      return json({ data: next })
    }
    const match = url.pathname.match(/^\/api\/events\/([^/]+)(\/restore)?$/)
    if (match) {
      const id = decodeURIComponent(match[1])
      if (method === 'PUT') {
        const next = route.request().postDataJSON() as MockEvent
        const index = records.findIndex(record => record.id === id)
        if (index >= 0) records[index] = next
        return json({ data: next })
      }
      if (method === 'DELETE') {
        const index = records.findIndex(record => record.id === id)
        if (index >= 0) deleted.set(id, records.splice(index, 1)[0])
        return json({ success: true })
      }
      if (method === 'POST' && match[2]) {
        const record = deleted.get(id)
        if (record) records.push(record)
        return json({ success: true })
      }
    }
    return route.fulfill({ status: 404, json: { error: 'Unexpected mock API request' } })
  })
  await page.goto('/')
  await expect(page.getByText(event.name, { exact: true })).toBeVisible()
}

test('responsive dashboard, business insights, theme and document navigation', async ({ page, isMobile }, testInfo) => {
  await openDashboard(page)
  const openNavigation = async () => {
    if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  }
  const closeNavigation = async () => {
    if (isMobile) {
      await page.getByRole('button', { name: 'Close navigation' }).click()
      await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0)
    }
  }
  await openNavigation()
  const tools = page.getByRole('navigation', { name: 'Main navigation' })
  await expect(tools.getByRole('link', { name: 'Open invoice maker' })).toHaveText('Invoice')
  await expect(tools.getByRole('link', { name: 'Open acknowledgement receipt maker' })).toHaveText('Receipt')
  await expect(tools.getByRole('link', { name: 'Open inventory' })).toBeVisible()
  await expect(tools.getByRole('link', { name: 'Events', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: 'Log out' })).toHaveText('')
  if (!isMobile) {
    const positions = await Promise.all([
      tools.getByRole('link', { name: 'Open invoice maker' }).boundingBox(),
      tools.getByRole('link', { name: 'Open acknowledgement receipt maker' }).boundingBox(),
    ])
    expect(Math.abs(positions[0]!.x - positions[1]!.x)).toBeLessThan(5)
    expect(positions[1]!.y).toBeGreaterThan(positions[0]!.y)
  } else {
    await page.screenshot({ path: testInfo.outputPath('mobile-drawer.png') })
  }
  await closeNavigation()
  await expect(page.getByRole('button', { name: 'More insights' })).toBeVisible()
  await page.getByRole('button', { name: 'More insights' }).click()
  await expect(page.getByText('Strongest confirmed month', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Show less' }).click()
  await expect(page.getByText('Strongest confirmed month', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /Completed income/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Net')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'Add event' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  const row = page.locator('[data-event-row]').first()
  const table = page.getByRole('table', { name: 'Events list' })
  const order = await row.locator('td[data-field]').evaluateAll(cells => cells.map(cell => cell.getAttribute('data-field')))
  expect(order.slice(0, 4)).toEqual(['complete', 'event', 'status', 'date'])
  expect(order.slice(-3)).toEqual(['type', 'package', 'actions'])
  if (!isMobile) {
    const headers = await table.getByRole('columnheader').allTextContents()
    expect(headers.slice(1, 4)).toEqual(['Event', 'Status', 'Date'])
    expect(headers.slice(-3)).toEqual(['Service', 'Package', 'Actions'])
  }
  if (isMobile) {
    expect(await row.evaluate(el => getComputedStyle(el).display)).toBe('grid')
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await expect(row.getByRole('button', { name: /Actions for Seaside/ })).toBeVisible()
  } else {
    expect(await row.evaluate(el => getComputedStyle(el).display)).toBe('table-row')
    const date = row.locator('[data-field="date"]')
    expect(await date.evaluate(el => getComputedStyle(el).whiteSpace)).toBe('nowrap')
    await expect(row.locator('[data-field="status"]')).toBeInViewport()
    await table.evaluate(el => { el.parentElement!.scrollLeft = el.parentElement!.scrollWidth })
    await expect(row.locator('[data-field="package"]')).toBeInViewport()
    await expect(row.getByRole('button', { name: /Actions for Seaside/ })).toBeInViewport()
    await table.evaluate(el => { el.parentElement!.scrollLeft = 0 })
  }
  await page.screenshot({ path: testInfo.outputPath('dashboard-dark.png'), fullPage: true })
  await openNavigation()
  const toggle = page.getByRole('switch', { name: 'Dark mode' })
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  await expect(page.locator('[data-color-mode]')).toHaveAttribute('data-color-mode', 'light')
  await closeNavigation()
  await page.screenshot({ path: testInfo.outputPath('dashboard-light.png'), fullPage: true })
  await openNavigation()
  await tools.getByRole('link', { name: 'Open invoice maker' }).click()
  await expect(page).toHaveURL(/\/invoice-templates$/)
  await expect(page).toHaveTitle('Invoice | Legato Sounds & Lights')
  await expect(page.locator('[data-color-mode]')).toHaveAttribute('data-color-mode', 'light')
  await page.reload()
  await openNavigation()
  await expect(toggle).not.toBeChecked()
  await expect(tools.getByRole('link', { name: 'Open invoice maker' })).toHaveAttribute('aria-current', 'page')
  await tools.getByRole('link', { name: 'Open acknowledgement receipt maker' }).click()
  await expect(page).toHaveURL(/documentType=acknowledgement-receipt/)
  await expect(page).toHaveTitle('Receipt | Legato Sounds & Lights')
  await expect(page.getByText('Select a receipt type')).toBeVisible()
  await openNavigation()
  await expect(tools.getByRole('link', { name: 'Open acknowledgement receipt maker' })).toHaveAttribute('aria-current', 'page')
  await closeNavigation()
  await page.getByRole('button', { name: 'Sounds and Lights', exact: true }).click()
  await expect(page).toHaveURL(/\/package\/.*documentType=acknowledgement-receipt/)
  await expect(page.locator('[data-color-mode]')).toHaveAttribute('data-color-mode', 'light')
  await openNavigation()
  await expect(tools.getByRole('link', { name: 'Open acknowledgement receipt maker' })).toHaveAttribute('aria-current', 'page')
  await tools.getByRole('link', { name: 'Open inventory' }).click()
  await expect(page).toHaveURL(/\/inventory$/)
  await expect(page).toHaveTitle('Inventory | Legato Sounds & Lights')
  await expect(page.getByRole('heading', { name: 'Inventory' })).toBeVisible()
  await openNavigation()
  await expect(tools.getByRole('link', { name: 'Open inventory' })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page).toHaveTitle('Sign in | Legato Sounds & Lights')
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0)

})

test('search, filters, event editor and dashboard views remain operational', async ({ page, isMobile }) => {
  await openDashboard(page)
  const includeCompleted = page.getByRole('checkbox', { name: 'Include completed' })
  await expect(includeCompleted).not.toBeChecked()
  await expect(page.getByText('Community concert', { exact: true })).toHaveCount(0)
  await includeCompleted.check()
  await expect(page.getByText('Community concert', { exact: true })).toBeVisible()
  await includeCompleted.uncheck()
  await expect(page.getByText('Community concert', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(includeCompleted).toBeDisabled()
  await expect(page.getByText('Community concert', { exact: true })).toBeVisible()
  await expect(page.getByText(event.name, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'All scheduled', exact: true }).click()
  await expect(includeCompleted).not.toBeChecked()
  await expect(page.getByText(event.name, { exact: true })).toBeVisible()
  const search = page.getByPlaceholder('Search events')
  await search.fill('nonexistent event')
  await expect(page.getByText('No events match this view.')).toBeVisible()
  await search.fill('')
  await expect(page.getByText(event.name, { exact: true })).toBeVisible()
  if (isMobile) await page.getByRole('button', { name: 'Show filters' }).click()
  await page.getByRole('combobox', { name: 'Status' }).click()
  await page.getByRole('option', { name: 'Booked', exact: true }).click()
  await expect(page.getByText('No events match this view.')).toBeVisible()
  await page.getByRole('combobox', { name: 'Status' }).click()
  await page.getByRole('option', { name: 'All', exact: true }).click()
  await expect(page.getByText(event.name, { exact: true })).toBeVisible()
  if (isMobile) await page.getByRole('button', { name: 'Hide filters' }).click()
  await page.getByRole('button', { name: 'Properties' }).click()
  await expect(page.getByRole('checkbox', { name: 'Location' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Location' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Harbour Ballroom', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Actions for Seaside wedding reception' }).click()
  await expect(page.getByRole('menuitem', { name: 'Copy crew-safe brief' })).toBeVisible()
  // Browser sandbox does not expose the host clipboard. Assert the actual text passed to its API.
  await page.evaluate(() => {
    let clipboard = ''
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: async (text: string) => { clipboard = text }, readText: async () => clipboard,
    } })
  })
  await page.getByRole('menuitem', { name: 'Copy crew-safe brief' }).click()
  await expect(page.getByText('Crew-safe brief copied', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Event: Seaside wedding reception')
  await page.getByRole('button', { name: 'Actions for Seaside wedding reception' }).click()
  await page.getByRole('menuitem', { name: 'View expenses' }).click()
  await expect(page.getByRole('dialog').getByText('Gas', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Actions for Seaside wedding reception' }).click()
  await page.getByRole('menuitem', { name: 'Edit event' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Event name')).toHaveValue(event.name)
  await dialog.getByLabel('Event name').fill('Updated wedding reception')
  await dialog.getByRole('button', { name: 'Save event' }).click()
  await expect(page.getByText('Updated wedding reception', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Add event' }).click()
  await page.getByRole('button', { name: /Normal event/ }).click()
  await dialog.getByLabel('Event name').fill('New test booking')
  await dialog.getByRole('button', { name: 'Save event' }).click()
  await expect(page.getByText('New test booking', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Actions for New test booking' }).click()
  await page.getByRole('menuitem', { name: 'Delete event' }).click()
  await dialog.getByRole('button', { name: 'Delete event', exact: true }).click()
  await expect(page.getByText('New test booking', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo delete' }).click()
  await expect(page.getByText('New test booking', { exact: true })).toBeVisible()
  const views = page.getByRole('navigation', { name: 'Main navigation' })
  for (const name of ['Calendar', 'Analytics', 'Clients', 'Venues', 'Events']) {
    if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click()
    const link = views.getByRole('link', { name, exact: true })
    await link.click()
    await expect(page).toHaveURL(name === 'Events' ? /\/$/ : new RegExp('view=' + name.toLowerCase()))
    await expect(page).toHaveTitle(name + ' | Legato Sounds & Lights')
    if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click()
    await expect(link).toHaveAttribute('aria-current', 'page')
    if (isMobile) await page.getByRole('button', { name: 'Close navigation' }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  }
  await page.goBack()
  await expect(page).toHaveURL(/view=venues/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Venues', exact: true })).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('Updated wedding reception', { exact: true })).toBeVisible()
})


test('calendar today, skeletons, favicon and complete analytics totals', async ({ page, isMobile }, testInfo) => {
  const extra = Array.from({length: 24}, (_, i) => ({...event, id: 'extra-' + i, name: 'Extra booking ' + i, agreedAmount: 1000, amountPaid: 0}))
  await openDashboard(page, extra, 350)
  let release: () => void = () => {}
  let gate = Promise.resolve()
  const holdEvents = () => { gate = new Promise<void>(resolve => { release = resolve }) }
  await page.route('**/api/events?*', async route => { await gate; await route.fallback() })
  const navigate = async (name: string) => {
    if (isMobile) await page.getByRole('button', {name: 'Open navigation'}).click()
    await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('link', {name, exact: true}).click()
  }
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', '/favicon.svg')
  const favicon = await page.request.get('/favicon.svg')
  expect(await favicon.text()).toContain('<circle')
  holdEvents()
  await navigate('Calendar')
  const current = page.locator('[data-calendar-date][aria-current=date]')
  await expect(current).toHaveCount(1)
  const currentDate = await current.getAttribute('data-calendar-date')
  try { await expect(page.locator('.MuiSkeleton-root').first()).toBeVisible() } finally { release() }
  await expect(page.getByText('26 events scheduled')).toBeVisible()
  await page.getByRole('button', {name: 'Go to previous month'}).click()
  await expect(current).toHaveCount(0)
  await page.getByRole('button', {name: 'Today', exact: true}).click()
  await expect(current).toHaveAttribute('data-calendar-date', currentDate!)
  await expect(page.getByText('26 events scheduled')).toBeVisible()
  await page.screenshot({path:testInfo.outputPath('calendar.png'), fullPage:true})
  holdEvents()
  await navigate('Analytics')
  try { await expect(page.locator('[aria-busy=true] .MuiSkeleton-root').first()).toBeVisible() } finally { release() }
  await expect(page.getByText('Non-cancelled booked value')).toBeVisible()
  await expect(page.getByText('₱99,000', {exact:true}).first()).toBeVisible()
  await expect(page.getByText('Completed net income')).toBeVisible()
  await expect(page.getByText('Monthly booked value')).toBeVisible()
  await expect(page.getByText(/Loading[.…]/)).toHaveCount(0)
  await page.screenshot({path:testInfo.outputPath('analytics.png'), fullPage:true})
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
})
