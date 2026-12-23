import { describe, expect, it } from 'vitest'
import config from '../playwright.config'

describe('playwright configs pin retries to 0', () => {
  it('the web suite never re-runs a failed test (AC12)', () => {
    expect(config.retries).toBe(0)
  })

  it('the web suite takes its port from WEB_PORT, defaulting to 4173', () => {
    const port = process.env.WEB_PORT ?? '4173'
    expect(config.use?.baseURL).toBe(`http://localhost:${port}`)
  })
})
