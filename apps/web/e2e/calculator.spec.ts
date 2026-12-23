import { test, expect, type Page } from '@playwright/test'

async function calculate(page: Page, expression: string) {
  await page.getByLabel('Expression').fill(expression)
  await page.getByRole('button', { name: 'Calculate' }).click()
}

test.describe('calculator scientific functions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/calculator')
  })

  test('power and root give 12 (AC1, AC2)', async ({ page }) => {
    await calculate(page, '2^(1+2)+sqrt(16)')
    await expect(page.getByText('= 12')).toBeVisible()
  })

  test('invalid input names the function and range (AC3, AC4)', async ({ page }) => {
    await calculate(page, 'log(0)')
    await expect(page.getByRole('alert')).toContainText('log')
    await expect(page.getByRole('alert')).toContainText('greater than 0')
    await calculate(page, 'sqrt(-4)')
    await expect(page.getByRole('alert')).toContainText('sqrt')
    await expect(page.getByRole('alert')).toContainText('0 or greater')
  })

  test('sin(90) is about 0.894 in radians and 1 in degrees (AC5, AC6)', async ({ page }) => {
    await calculate(page, 'sin(90)')
    await expect(page.getByText(/^= 0\.8939/)).toBeVisible()
    await page.getByRole('button', { name: 'Degrees' }).click()
    await expect(page.getByText('= 1', { exact: true })).toBeVisible()
  })
})
