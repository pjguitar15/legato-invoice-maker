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

async function openDashboard(page: Page) {
  const records: MockEvent[] = [
    { ...event },
    { ...event, id: 'event-2', name: 'Community concert', clientName: 'Example Productions', eventType: 'Concert', agreedAmount: 40000, amountPaid: 40000, status: 'Completed', notes: 'Outdoor stage' },
  ]
  const deleted = new Map<string, MockEvent>()
  await page.addInitScript(() => localStorage.setItem('legato-auth', 'true'))
  // All API requests are intercepted. No business data is read or changed.
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    const json = (body: unknown) => route.fulfill({ json: body })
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
      return json({ data: filtered, meta: { total: filtered.length, limit: 20, skip: 0 } })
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
  const tools = page.getByRole('navigation', { name: 'Business tools' })
  await expect(tools.getByRole('link', { name: 'Open invoice maker' })).toHaveText('Invoice')
  await expect(tools.getByRole('link', { name: 'Open acknowledgement receipt maker' })).toHaveText('Receipt')
  await expect(tools.getByRole('link', { name: 'Open inventory' })).toBeVisible()
  if (!isMobile) {
    const header = page.locator('header')
    const positions = await Promise.all([
      tools.getByRole('link', { name: 'Open invoice maker' }).boundingBox(),
      tools.getByRole('link', { name: 'Open acknowledgement receipt maker' }).boundingBox(),
      header.getByRole('button', { name: 'Log out' }).boundingBox(),
    ])
    expect(Math.max(...positions.map(p => p!.y)) - Math.min(...positions.map(p => p!.y))).toBeLessThan(5)
  }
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
  if (isMobile) {
    expect(await row.evaluate(el => getComputedStyle(el).display)).toBe('grid')
    expect(await table.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await expect(row.getByRole('button', { name: /Edit Seaside/ })).toBeVisible()
  } else {
    expect(await row.evaluate(el => getComputedStyle(el).display)).toBe('table-row')
    const date = row.locator('[data-field="date"]')
    expect(await date.evaluate(el => getComputedStyle(el).whiteSpace)).toBe('nowrap')
    await table.evaluate(el => { el.parentElement!.scrollLeft = el.parentElement!.scrollWidth })
    await expect(row.locator('[data-field="status"]')).toBeInViewport()
    await expect(row.getByRole('button', { name: /Edit Seaside/ })).toBeInViewport()
    await table.evaluate(el => { el.parentElement!.scrollLeft = 0 })
  }
  await page.screenshot({ path: testInfo.outputPath('dashboard-dark.png'), fullPage: true })
  await page.getByRole('button', { name: 'Switch to light mode' }).click()
  await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('dashboard-light.png'), fullPage: true })
  await tools.getByRole('link', { name: 'Open invoice maker' }).click()
  await expect(page).toHaveURL(/\/invoice-templates$/)
  await page.goBack()
  await tools.getByRole('link', { name: 'Open acknowledgement receipt maker' }).click()
  await expect(page).toHaveURL(/documentType=acknowledgement-receipt/)
})

test('search, filters, event editor and dashboard views remain operational', async ({ page, isMobile }) => {
  await openDashboard(page)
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
  await page.getByRole('button', { name: 'Edit Seaside wedding reception' }).click()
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
  await page.getByRole('button', { name: 'Delete New test booking' }).click()
  await dialog.getByRole('button', { name: 'Delete event', exact: true }).click()
  await expect(page.getByText('New test booking', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo delete' }).click()
  await expect(page.getByText('New test booking', { exact: true })).toBeVisible()
  const views = page.getByRole('navigation', { name: 'Dashboard views' })
  for (const name of ['Calendar', 'Analytics', 'Clients', 'Venues', 'Events']) {
    const button = views.getByRole('button', { name, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  }
  await expect(page.getByText('Updated wedding reception', { exact: true })).toBeVisible()
})
