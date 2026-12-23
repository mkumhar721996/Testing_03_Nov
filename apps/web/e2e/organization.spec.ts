import { test, expect } from '@playwright/test'

const id = '0b1c2d3e-0000-4000-8000-000000000001'
const longName = 'Alain Leroy Locke College Preparatory Academy and Community Learning Center Foundation for Southeast Los Angeles Families'
const longAddress = '325 East 111th Street, Building C, Suite 204, Watts Community Education Campus, Los Angeles, California 90061, United States'

test('a long organization name and address wrap inside the card', async ({ page }) => {
  await page.route(`**/organizations/${id}`, (route) =>
    route.fulfill({
      json: {
        id,
        name: longName,
        address: longAddress,
        admin: { name: 'Karishmah', email: 'karishmah@gmail.com' },
        createdBy: 'Daniel Gonzalez Bermudez',
        financeContact: { role: 'Fundraising Consultant', name: 'Morgan Gould', email: null, phone: null },
      },
    }),
  )
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`/#/organizations/${id}`)
  await expect(page.getByRole('heading', { name: longName })).toBeVisible()
  await expect(page.getByText(longAddress)).toBeVisible()
  const card = page.locator('.card')
  const fits = await card.evaluate((el) => el.scrollWidth <= el.clientWidth)
  expect(fits).toBe(true)
})
