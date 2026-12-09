import { test, expect } from '@playwright/test'

test('home page shows the health dashboard', async ({ page }) => {
  await page.route('**/patients/me', (route) =>
    route.fulfill({
      json: { name: 'Jordan Davies', consultancy: 'Northside Heart Clinic', condition: 'Hypertension' },
    }),
  )
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(page.getByText('Jordan Davies')).toBeVisible()
})

// Needs the real API (with migrations applied) behind the web app's VITE_API_BASE_URL; set
// E2E_REAL_API=1 to run it.
test.describe('slot game against the real API', () => {
  test.skip(!process.env.E2E_REAL_API, 'set E2E_REAL_API=1 with the API running')

  test('a new guest bets 5, sees the balance drop while spinning and a 5 x 3 result', async ({ page }) => {
    // Hold the spin response briefly so the optimistic balance is observable; the request is real.
    await page.route('**/spin', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      await new Promise((r) => setTimeout(r, 750))
      return route.continue()
    })
    await page.goto('/#/slot')
    await expect(page.getByRole('heading', { name: 'Slot game' })).toBeVisible()
    await expect(page.getByText('Play money only')).toBeVisible()
    await expect(page.getByRole('button', { name: /deposit|withdraw/i })).toHaveCount(0)

    const balance = page.getByLabel('Balance (play money)')
    await expect(balance).toHaveText('100 credits')
    await page.getByRole('group', { name: /Bet steps offered/ }).getByRole('button', { name: '5', exact: true }).click()
    await page.getByRole('button', { name: 'Spin' }).click()
    await expect(balance).toHaveText('95 credits')

    await expect(page.getByRole('group', { name: /Result grid/ })).toBeVisible()
    await expect(page.getByRole('img', { name: /^Reel \d, row \d/ })).toHaveCount(15)
    await expect(page.getByRole('table')).toBeVisible()
  })
})
