import { chromium, firefox, webkit } from 'playwright'
import { readFileSync, mkdirSync } from 'node:fs'
import { serve } from './serve.mjs'
const config = process.env.STUDY_URL ? { url: process.env.STUDY_URL } : await serve()
const which = process.env.ENGINE || 'chromium'
const browserType = { chromium, firefox, webkit }[which]
const executablePath = process.env.BROWSER_PATH
const browser = await browserType.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })
const catalog = JSON.parse(readFileSync('src/catalog.generated.json', 'utf8')).catalog
const failures = [],
  counts = {}
function check(value, what, kind = 'journey') {
  if (!value) {
    failures.push(what)
    console.error('FAIL', what)
  } else counts[kind] = (counts[kind] || 0) + 1
}
async function context(width = 1360) {
  const c = await browser.newContext({ viewport: { width, height: 910 }, locale: 'zh-CN' })
  const p = await c.newPage()
  p.setDefaultTimeout(process.env.STUDY_URL ? 35000 : 12000)
  p.on('pageerror', (e) => {
    failures.push(e.message)
    console.error('BROWSER ERROR', e.message.slice(0, 200))
  })
  p.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(config.url)) failures.push([r.status(), r.url()])
  })
  return { c, p }
}
function helpers(p) {
  const el = (s) => p.locator(s).first()
  const btn = (v) => p.getByRole('button', { name: v, exact: true }).first()
  const click = (v) => btn(v).click()
  const visit = async (hash, selector) => {
    await p.evaluate((h) => (location.hash = '/' + h), hash)
    await el(selector).waitFor({ state: 'attached' })
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  }
  const open = async () => {
    await p.goto(config.url, { waitUntil: 'domcontentloaded' })
    await el('.subject-card').waitFor()
  }
  const layout = async (label) => {
    const measurement = await p.evaluate(() => ({
      vw: innerWidth,
      w: document.documentElement.scrollWidth,
      broken: document.querySelector('.katex-error')?.outerHTML?.slice(0, 180),
      err: document.querySelector('main')?.innerText.includes('页面未能加载'),
      missing: document.querySelector('main')?.innerText.includes('找不到此页'),
    }))
    check(
      measurement.w <= measurement.vw + 1 && !measurement.err && !measurement.broken && !measurement.missing,
      label + ' ' + JSON.stringify(measurement),
      'render',
    )
  }
  const snap = async (label) => {
    if (process.env.CAPTURE) {
      mkdirSync(process.env.CAPTURE, { recursive: true })
      await p.screenshot({ path: process.env.CAPTURE + '/' + label + '.png', fullPage: true })
    }
  }
  return { el, btn, click, visit, open, layout, snap }
}
async function cached(p) {
  const healthy = await p.evaluate(async () => {
    const sw = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((r) => setTimeout(() => r(null), 60000)),
    ])
    if (!sw) return false
    const keys = await caches.keys()
    const key = keys.find((n) => n.startsWith('study408-v1:' + sw.scope + ':'))
    return key ? (await (await caches.open(key)).keys()).length : false
  })
  console.log('Service worker assets:', healthy)
  check(healthy >= 50, 'service worker not ready', 'offline')
}
async function sweep() {
  const { p, c } = await context(390)
  const { open, el, visit, layout, snap } = helpers(p)
  await open()
  await cached(p)
  const wide = process.env.QUICK ? [390, 1360] : [320, 390, 768, 1024, 1440]
  for (const w of wide) {
    await p.setViewportSize({ width: w, height: 850 })
    for (const [hash, selector] of [
      ['', '.landscape'],
      ['plan', '.plan-week'],
      ['courses', '.indices'],
      ['courses/cs', '.chapter-list'],
      ['lesson/e06a', '.english-text'],
      ['lesson/m14b', '.lesson-body'],
      ['words', '.word-line'],
      ['quiz/pol', '.builder'],
      ['review/cards', '.record-main'],
      ['report', '.chart'],
      ['reference/math', '.formula'],
      ['reference/pol', '.timeline-date'],
      ['labs', '.lab-cards'],
      ['papers', '.check-line'],
      ['focus', '.clock-time'],
      ['videos', '.video-drop'],
    ]) {
      await visit(hash, selector)
      await layout(w + ' ' + hash)
      if ((w === 390 || w === 1440) && ['', 'courses', 'report', 'labs'].includes(hash))
        await snap((hash || 'home') + w)
    }
    if (process.env.QUICK && w === 1360) continue
    for (let i = 1; i <= 60; i++) {
      const id = 'l' + String(i).padStart(2, '0')
      await visit('lab/' + id, '.lab-shell button')
      await layout(w + ' ' + id)
      if (w === 390 && process.env.LABS) await snap(id)
      const action = p.getByRole('button', { name: /下一步|下一拍|下一个|执行一步|单步/ }).first()
      if ((await action.count()) && (await action.isEnabled()))
        await action.click({ timeout: 1800 }).catch(() => {})
    }
    console.log('Rendered at', w, counts)
  }
  await p.setViewportSize({ width: 360, height: 850 })
  if (!process.env.QUICK) {
    for (const m of catalog) {
      await visit('lesson/' + m.id, '.lesson-body')
      await p.waitForFunction((t) => document.querySelector('.lesson-body h1')?.innerText === t, m.title)
      await layout(m.id)
    }
    console.log('Read complete curriculum', counts)
  }
  // Use a known deep link regardless of which page the viewport sweep visited last.
  await visit('lesson/c03a', '.lesson-body')
  const expected = catalog.find((m) => m.id === 'c03a').title
  await p.waitForFunction((t) => document.querySelector('.lesson-body h1')?.innerText === t, expected)
  await c.setOffline(true)
  await p.reload({ waitUntil: 'domcontentloaded' })
  await el('.lesson-body h1').waitFor()
  check((await el('.lesson-body h1').innerText()) === expected, 'offline deep link', 'offline')
  await visit('lesson/p01a', '.lesson-body')
  check(
    (await el('h1').innerText()) === catalog.find((k) => k.id === 'p01a').title,
    'offline lesson',
    'offline',
  )
  await visit('lab/l12', '.lab-shell button')
  check(
    await el('main')
      .innerText()
      .then((t) => t.includes('FIFO')),
    'offline simulator',
    'offline',
  )
  await visit('words', '.word-line')
  check(
    await el('.word-line')
      .innerText()
      .then((v) => v.includes('abandon')),
    'offline words',
    'offline',
  )
  await visit('setup/m01a', '.builder')
  await helpers(p).click('开始练习')
  await el('.option').waitFor()
  check((await p.locator('.option').count()) === 4, 'offline exercise', 'offline')
  await c.close()
}
async function journey() {
  const { c, p } = await context()
  const { open, btn, click, visit, el, layout, snap } = helpers(p)
  await open()
  check((await p.locator('.subject-card').count()) === 4, 'four subjects')
  await p.locator('.landscape .btn').click()
  await el('.lesson-body').waitFor()
  check((await el('h1').innerText()).includes('函数'), 'start from dashboard')
  await click('收藏')
  await click('写笔记')
  await p.getByLabel('笔记内容').fill('把内层函数的值域与外层定义域取交集。')
  await click('保存笔记')
  await click('标为已学完')
  await p.reload()
  await btn('已经学完').waitFor()
  check((await el('.saved-note').innerText()).includes('交集'), 'note persisted')
  await visit('review/stars', '.record-main')
  check((await el('.record-label').innerText()).includes('函数'), 'course saved')
  await click('偏好与数据')
  await p.locator('dialog').getByRole('button', { name: '数学二', exact: true }).click()
  await p.locator('dialog').getByRole('button', { name: '英语二', exact: true }).click()
  await click('深色')
  await click('关闭')
  await visit('courses/math', '.group-list')
  check(!(await el('.group-list').innerText()).includes('概率'), 'math 2 filter')
  await visit('courses/en/2', '.chapter-list')
  check(!(await el('.chapter-list').innerText()).includes('城市更新'), 'English 2 filter')
  await visit('', '.home')
  await snap('dark')
  await click('切换浅色')
  await p.locator('.dateline button').click()
  const date = await p.evaluate(() => new Date(Date.now() + 240 * 864e5).toISOString().slice(0, 10))
  await p.locator('#date').fill(date)
  for (const field of await p.locator('.times input').all()) await field.fill('50')
  await click('保存并安排任务')
  check((await el('.dateline').innerText()).includes('距考试'), 'countdown')
  await visit('plan', '.tasks-panel')
  check((await el('.plan-caption').innerText()).includes('/ 50 分钟'), 'daily budget')
  await click('添加')
  await p.locator('dialog select').first().selectOption('custom')
  await p.locator('dialog input[maxlength]').fill('检查词汇阅读')
  await click('确定添加')
  await p.getByLabel('完成 检查词汇阅读', { exact: true }).click()
  check((await el('.tasks-panel').innerText()).includes('检查词汇'), 'custom task')
  await click('搜索课程、题目和单词')
  await p.locator('.global-search input').fill('页面置换')
  await p.locator('dialog').getByRole('button', { name: '实验', exact: true }).click()
  await el('.find-line').click()
  await el('.lab-shell button').waitFor()
  check(p.url().endsWith('#/lab/l12') && (await el('.lab-shell').innerText()).includes('FIFO'), 'search labs')
  await visit('lesson/e09a', '.reading')
  await el('button.textword').click()
  await click('生词本')
  await visit('words', '.word-controls')
  await el('.word-controls').getByRole('button', { name: '生词本', exact: true }).click()
  check((await el('.word-list h2').innerText()).includes('1 个'), 'word from passage')
  await click('练习本页')
  await click('显示答案')
  await p.locator('.recall-tools .primary').click()
  check((await el('.deck-end').innerText()).includes('独立记住 1'), 'word review')
  await visit('deck/c01a', '.card-index')
  await click('开始背诵')
  await click('显示答案')
  await p.locator('.recall-tools .btn').first().click()
  const deckPos = await el('.page-head .muted').innerText()
  await p.reload()
  await el('.flash-card').waitFor()
  check((await el('.page-head .muted').innerText()) === deckPos, 'card position restored')
  await visit('setup/c01a', '.builder')
  await p.locator('#how-many').fill('1')
  await click('开始练习')
  await el('.option').click()
  await click('这题靠猜')
  await click('提交答案')
  await el('.explanation').waitFor()
  await click('没有把握')
  await click('查看结果')
  await el('.scores').waitFor()
  const redo = p.getByRole('button', { name: /^重做待巩固/ })
  check(await redo.isVisible(), 'guess or miss enters review')
  await redo.click()
  await el('.option').waitFor()
  check((await p.locator('.explanation').count()) === 0, 'no hint on reattempt')
  await p.locator('.option').nth(2).click()
  await click('提交答案')
  await click('查看结果')
  await visit('setup/p01a', '.builder')
  await p.locator('.filter-grid select').nth(2).selectOption({ label: '多选题' })
  await p.locator('#how-many').fill('1')
  await click('开始练习')
  await el('.option').click()
  await p.locator('.option').nth(1).click()
  check((await p.locator('.option.chosen').count()) === 2, 'multiple choice selection')
  await click('提交答案')
  await el('.explanation').waitFor()
  await click('查看结果')
  await visit('setup/e17a', '.builder')
  await p.locator('.filter-grid select').nth(2).selectOption({ label: '主观题' })
  await p.locator('#how-many').fill('1')
  await click('开始练习')
  await p.getByLabel('主观题作答').fill('Notice: Our department is hosting an event this week.')
  await p.reload()
  await el('textarea.subjective').waitFor()
  check((await el('textarea.subjective').inputValue()).includes('department'), 'draft across reload')
  await click('对照答案')
  await click('已掌握')
  await click('查看结果')
  check((await el('.scores').innerText()).includes('0 / 0'), 'self marking separated')
  await visit('report', '.overall')
  check((await el('.overall').innerText()).includes('4 题'), 'four recorded attempts')
  await snap('stats')
  await click('偏好与数据')
  const dl = p.waitForEvent('download')
  await click('导出备份')
  const file = await (await dl).path()
  const saved = JSON.parse(readFileSync(file, 'utf8'))
  check(
    saved.state.attempts.length === 4 && saved.state.finished.m01a && saved.state.notes.m01a,
    'backup content',
  )
  const { c: second, p: q } = await context(390),
    h = helpers(q)
  await h.open()
  await h.click('偏好与数据')
  await q.locator('input[type=file]').setInputFiles({
    name: 'test.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"app":"study408","state":{}}'),
  })
  await q.waitForTimeout(150)
  check(await h.btn('导入备份').isVisible(), 'bad backup ignored')
  await q
    .locator('input[type=file]')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: readFileSync(file) })
  await h.click('确认覆盖')
  await h.visit('report', '.overall')
  check((await h.el('.overall').innerText()).includes('4 题'), 'import in fresh browser')
  await h.visit('review/notes', '.record-main')
  check((await h.el('.record-main').innerText()).includes('交集'), 'restored note')
  await h.visit('lesson/m01a', '.lesson-body')
  check(await h.btn('已经学完').isVisible(), 'restored completed lesson')
  await h.visit('papers', '.check-line')
  await q.locator('.filter-grid input').first().fill('3')
  await q.locator('.check-line input').check()
  await h.click('开始计时')
  for (const k of ['1 题 A', '2 题 B', '2 题 D', '3 题 A']) await h.click('第 ' + k)
  await q.waitForTimeout(280)
  await q.reload()
  await h.el('.paper-status').waitFor()
  check((await q.locator('.bubble-row .picked').count()) === 4, 'answer sheet saved')
  await h.click('交卷')
  await h.click('确认交卷')
  await h.el('textarea.field').fill('A DB C')
  check((await h.el('main').innerText()).includes('答对 2 / 3 题'), 'custom answer key')
  await h.layout('paper')
  await second.close()
  await c.close()
  console.log('Journey complete', counts)
}
async function clockTest() {
  const { c, p } = await context(390)
  const { open, el, click, visit } = helpers(p)
  await p.clock.install({ time: new Date('2026-05-08T00:01:00Z') })
  await open()
  await visit('quiz/cs', '.builder')
  await p.getByText('模拟考试', { exact: true }).click()
  await el('#how-many').fill('2')
  await el('#duration').fill('1')
  await click('开始考试')
  await el('.option').click()
  await p.waitForTimeout(200)
  await p.reload()
  await el('.option.chosen').waitFor()
  await p.clock.fastForward(64000)
  check((await el('.scores').innerText()).includes('/ 2'), 'timed exam auto submits')
  await visit('quiz/cs', '.builder')
  check(await el('.past').isVisible(), 'exam history')
  await p.getByText('模拟考试', { exact: true }).first().click()
  await el('#how-many').fill('2')
  await el('#duration').fill('1')
  await click('开始考试')
  await el('.option').click()
  await visit('plan', '.plan-week')
  await p.clock.fastForward(62000)
  await visit('quiz/cs', '.builder')
  await p.locator('.past .index-link').nth(1).waitFor()
  check((await p.locator('.past .index-link').count()) === 2, 'timer while viewing other pages')
  await p.clock.fastForward(86400000)
  await visit('review/due', '.review-list')
  check((await el('.review-list').innerText()).includes('重做'), 'wrong items due next day')
  await c.close()
}
try {
  if (!process.env.JOURNEY_ONLY) await sweep()
  if (!process.env.SWEEP_ONLY) {
    await journey()
    await clockTest()
  }
} catch (e) {
  console.error(e)
  failures.push(e.message)
} finally {
  console.log(JSON.stringify({ base: config.url, engine: which, counts, failures }, null, 2))
  await browser.close()
  config.server?.close()
  if (failures.length) process.exitCode = 1
}
