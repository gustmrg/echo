import { expect, test } from '@playwright/test'

test('serves a valid PWA manifest, icons, and service worker', async ({ page }) => {
  await page.goto('/')

  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(manifestHref).toBe('/manifest.webmanifest')

  const manifestRes = await page.request.get('/manifest.webmanifest')
  expect(manifestRes.ok()).toBe(true)
  const manifest = await manifestRes.json()
  expect(manifest.display).toBe('standalone')
  expect(manifest.short_name).toBe('Echo')
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3)

  const swRes = await page.request.get('/sw.js')
  expect(swRes.ok()).toBe(true)

  const iconRes = await page.request.get('/icon-192.png')
  expect(iconRes.ok()).toBe(true)
})
