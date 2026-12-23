import { test, expect, type Page } from '@playwright/test'

async function calculate(page: Page, expression: string) {
  await page.getByLabel('Type an expression').fill(expression)
  await page.getByRole('button', { name: 'Calculate' }).click()
}

test('session history lists, reuses and caps calculations without sign-in', async ({ page, browser }) => {
  await page.goto('/#/calculator')
  await expect(page.getByText('No calculations in this session')).toBeVisible()
  await expect(page.getByText(/sign in/i)).toHaveCount(0)

  await calculate(page, '2 * (7 + 13) - 5')
  const list = page.getByRole('list', { name: 'Calculations in this session' })
  await expect(list.getByText('= 35')).toBeVisible()

  await page.getByRole('button', { name: 'Reuse 2 * (7 + 13) - 5' }).click()
  await expect(page.getByLabel('Type an expression')).toHaveValue('2 * (7 + 13) - 5')
  await expect(list.getByRole('listitem')).toHaveCount(1)

  for (let i = 1; i <= 20; i++) await calculate(page, `${i} + 1`)
  await expect(page.getByRole('list').last().getByRole('listitem')).toHaveCount(20)
  await expect(page.getByText('20 of 20 kept')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reuse 2 * (7 + 13) - 5' })).toHaveCount(0)

  const fresh = await browser.newContext()
  const other = await fresh.newPage()
  await other.goto('/#/calculator')
  await expect(other.getByText('No calculations in this session')).toBeVisible()
  await fresh.close()
})
