import { expect, test } from '@playwright/test'

test('fails on every attempt', async ({ page }) => {
  await page.goto('data:text/html,<h1>boom</h1>')
  await expect(page.locator('h1')).toHaveText('not boom', { timeout: 500 })
})
