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

test('a winning spin must be collected before spinning again', async ({ page }) => {
  const grid = [0, 1, 2].map(() => ['S1', 'S1', 'S1', 'S1', 'S1'])
  await page.route('**/spin', (route) =>
    route.fulfill({
      json: { spinId: 'spin-1', grid, bet: 1, evaluation: { totalWin: 10 }, jackpotTrigger: false },
    }),
  )
  await page.route('**/spin/spin-1/collect', (route) =>
    route.fulfill({ json: { credited: 10, balance: 130, alreadyCollected: false } }),
  )
  await page.goto('/#/slot')
  await page.getByRole('button', { name: 'Spin', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Collect 10.00' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Collect 10.00' }).click()
  await expect(page.getByText('10.00 added to your balance.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Collect/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled()
})
