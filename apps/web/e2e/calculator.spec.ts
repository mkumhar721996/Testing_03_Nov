import { test, expect } from '@playwright/test'

test('calculator journey', async ({ page }) => {
  await page.goto('/#/calculator')
  const tap = async (...labels: string[]) => {
    for (const label of labels) await page.getByRole('button', { name: label, exact: true }).click()
  }

  await tap('(', '2', '+', '3', ')', '×', '4', 'Equals')
  await expect(page.getByRole('status')).toContainText('20')

  await tap('Clear expression')
  await page.getByRole('textbox', { name: 'Expression' }).fill('8 / 0')
  await page.getByRole('textbox', { name: 'Expression' }).press('Enter')
  await expect(page.getByRole('status')).toContainText("Can't divide by zero")
})
