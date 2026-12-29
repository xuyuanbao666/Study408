import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const engine = process.env.ENGINE === 'webkit' ? webkit : chromium
const browser = await engine.launch({
  headless: true,
  ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}),
})
const context = await browser.newContext({
  offline: true,
  locale: 'zh-CN',
  viewport: { width: 1250, height: 858 },
})
const p = await context.newPage()
const file = pathToFileURL(resolve(process.env.PORTABLE || 'dist/Study408.html')).href
p.setDefaultTimeout(12000)
const external = [],
  errors = []
p.on('request', (r) => {
  if (/^https?:/.test(r.url())) external.push(r.url())
})
p.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e.message)
})
async function go(route, selector) {
  await p.evaluate((k) => (location.hash = '/' + k), route)
  await p.locator(selector).first().waitFor({ state: 'visible' })
}
const click = async (name) => p.getByRole('button', { name, exact: true }).first().click()
try {
  await p.goto(file)
  await p.locator('.home').waitFor()
  assert.equal(await p.locator('.subject-card').count(), 4)
  assert(await p.locator('.brand img').evaluate((img) => img.complete && img.naturalWidth > 0))
  assert(
    await p
      .locator('.landscape')
      .evaluate((el) => getComputedStyle(el, '::before').backgroundImage.startsWith('url("data:image/webp')),
  )
  await go('lesson/m02a', '.lesson-body .katex')
  await click('标为已学完')
  await p.reload()
  await p.getByRole('button', { name: '已经学完' }).waitFor()
  await go('lesson/e09a', '.reading .textword')
  await go('lesson/p05a', '.lesson-body')
  await go('words', '.word-line')
  await go('lab/l12', '.lab-shell button')
  await click('下一步')
  await go('setup/c01a', '.builder')
  await click('开始练习')
  await p.locator('.option').first().click()
  await click('提交答案')
  await p.locator('.explanation').waitFor()
  await p.reload()
  await p.locator('.explanation').waitFor()
  await p.setViewportSize({ width: 375, height: 850 })
  for (let i = 1; i <= 60; i++) {
    await go('lab/l' + String(i).padStart(2, '0'), '.lab-shell button')
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  await go('report', '.chart')
  assert.equal(external.length, 0, 'unexpected connections: ' + external.slice(0, 2))
  assert.equal(errors.length, 0, 'page errors: ' + errors)
  console.log(
    'Portable HTML passed: all four subjects, 60 labs, saved progress, quiz, report, zero network requests.',
  )
} finally {
  await browser.close()
}
