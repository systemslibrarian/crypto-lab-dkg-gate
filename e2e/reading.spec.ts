import { expect, test } from '@playwright/test'

const LINKS = [
  ['doi:10.1109/sfcs.1987.4', 'https://doi.org/10.1109/sfcs.1987.4'],
  ['doi:10.1007/3-540-46416-6_47', 'https://doi.org/10.1007/3-540-46416-6_47'],
  ['doi:10.1007/3-540-46766-1_9', 'https://doi.org/10.1007/3-540-46766-1_9'],
  ['doi:10.1007/s00145-006-0347-3', 'https://doi.org/10.1007/s00145-006-0347-3'],
  ['Official source (no DOI)', 'https://eprint.iacr.org/2026/042'],
  ['Official source (no DOI)', 'https://eprint.iacr.org/2012/377'],
  ['doi:10.1007/978-3-540-30598-9_19', 'https://doi.org/10.1007/978-3-540-30598-9_19'],
  ['Official source (no DOI)', 'https://eprint.iacr.org/2026/2534'],
  ['Official source (no DOI)', 'https://eprint.iacr.org/2025/1946'],
] as const

test('Further reading is visible outside main with pinned matching links', async ({ page }) => {
  await page.goto('.')
  const section = page.locator('#further-reading')
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible()
  expect(await section.evaluate((node) => node.closest('main') === null)).toBe(true)
  const links = section.locator('a')
  await expect(links).toHaveCount(LINKS.length)
  for (let index = 0; index < LINKS.length; index += 1) {
    await expect(links.nth(index)).toHaveText(LINKS[index]![0])
    await expect(links.nth(index)).toHaveAttribute('href', LINKS[index]![1])
  }
  await expect(section.locator('ul > li')).toHaveCount(LINKS.length)
})

test('Further reading remains visible when a Challenge deep link is active', async ({ page }) => {
  await page.goto('./#challenge')
  await expect(page.locator('#student-code')).toBeVisible({ timeout: 180_000 })
  await expect(page.locator('#further-reading')).toBeVisible()
  await expect(page.locator('#further-reading ul > li')).toHaveCount(LINKS.length)
  // The generated list carries no release stamp; the Challenge panel does.
  await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1')
})

test('the page ends with Further reading, Related demos and the verse, and the old reading address still lands', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./#lecture-reading')
  await expect(page).toHaveURL(/#further-reading$/)
  await expect(page.locator('#student-code')).toBeVisible({ timeout: 180_000 })
  await expect(page.locator('#further-reading')).toBeInViewport()
  expect(
    await page.locator('.lab-column').evaluate((node) => [...node.children].map((child) => child.id || child.className)),
  ).toEqual(['app', 'further-reading', 'related-demos', 'scripture-footer'])
})
