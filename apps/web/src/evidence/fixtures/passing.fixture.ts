import { expect, test } from '@playwright/test'

test('passes first time', async ({ page }) => {
  await page.goto('data:text/html,<h1>fine</h1>')
  await expect(page.locator('h1')).toHaveText('fine')
})
