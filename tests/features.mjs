import { chromium, webkit, firefox } from 'playwright'
import { serve } from './serve.mjs'
import { readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const site = process.env.PORTABLE
  ? { url: pathToFileURL(resolve(process.env.PORTABLE)).href }
  : process.env.STUDY_URL
    ? { url: process.env.STUDY_URL }
    : await serve()
const agent = { chromium, webkit, firefox }[process.env.ENGINE || 'chromium']
const browser = await agent.launch({
  headless: true,
  ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}),
})
const errors = [],
  done = []
const check = (value, test) => {
  assert.ok(value, test)
  done.push(test)
}
let p
async function setup(width = 1300, clock = false) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width, height: 900 } })
  p = await ctx.newPage()
  p.setDefaultTimeout(22000)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('ERR', e.message)
  })
  p.on('request', (r) => {
    if (
      !['GET', 'HEAD'].includes(r.method()) ||
      r.url().includes('lecture.mp4') ||
      r.url().includes('part2.webm')
    )
      errors.push('Unexpected request ' + r.method() + ' ' + r.url())
  })
  p.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(site.url)) errors.push('Response ' + r.status() + r.url())
  })
  if (clock) await p.clock.install({ time: new Date('2026-05-01T09:00:00+08:00') })
  await p.goto(site.url, { waitUntil: 'domcontentloaded' })
  await el('.landscape').waitFor()
  return ctx
}
const el = (sel) => p.locator(sel).first()
const btn = (name) => p.getByRole('button', { name, exact: true }).first()
const click = async (name) => btn(name).click()
const navigate = async (hash, selector) => {
  await p.evaluate((h) => (location.hash = '/' + h), hash)
  await el(selector).waitFor()
}
const screen = async (label) => {
  if (process.env.CAPTURE) {
    mkdirSync(process.env.CAPTURE, { recursive: true })
    await p.screenshot({ path: process.env.CAPTURE + '/' + label + '.png' })
  }
}
const fit = async (label) =>
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label)
const video = (fn) => el('video').evaluate(fn)
async function media() {
  const ctx = await setup()
  await navigate('lesson/c03a', '.lesson-body')
  await p.getByLabel('关联本机视频').click()
  await el('.video-drop').waitFor()
  await el('[data-video-input]').setInputFiles([process.env.MEDIA_MP4, process.env.MEDIA_WEBM])
  await p.waitForFunction(() => document.querySelector('video')?.duration >= 24)
  check((await p.locator('.queue-item').count()) === 2, 'import two local files')
  check((await el('[aria-label=关联章节]').inputValue()) === 'c03a', 'video links to originating lesson')
  await click('播放视频')
  await p.waitForFunction(() => document.querySelector('video').currentTime > 0.3)
  await click('暂停视频')
  await el('.rate-picker').selectOption('1.5')
  check(await video((v) => v.playbackRate === 1.5), 'playback rate')
  await el('[data-caption-input]').setInputFiles({
    name: 'sub.srt',
    mimeType: 'application/x-subrip',
    buffer: Buffer.from(
      '1\n00:00:00,000 --> 00:00:05,000\n测试第一句\n\n2\n00:00:05,000 --> 00:00:10,000\n计算窗口大小\n\n3\n00:00:10,000 --> 00:00:22,000\n对照重传记录\n',
    ),
  })
  await el('.cue-row').waitFor()
  check((await p.locator('.cue-row').count()) === 3, 'SRT parse')
  await p.getByPlaceholder('搜索字幕').fill('窗口')
  check((await p.locator('.cue-row').count()) === 1, 'subtitle search')
  await el('.cue-row').click()
  check(await video((v) => v.currentTime >= 4.8 && v.currentTime < 5.5), 'caption seek')
  await p.waitForFunction(() => document.querySelector('video').textTracks[0]?.cues?.length === 3)
  await click('记笔记')
  await p.getByLabel('时间点笔记').fill('5 秒处计算窗口大小')
  await click('保存笔记')
  await el('.video-mark').waitFor()
  await screen('media')
  await click('标记循环起点')
  await click('前进 10 秒')
  await click('标记循环终点')
  await video((v) => {
    v.currentTime = 14.9
  })
  await click('播放视频')
  await p.waitForFunction(() => document.querySelector('video').currentTime < 8)
  check(await video((v) => v.currentTime >= 4.9), 'AB repeat')
  await click('退出循环')
  const before = await video((v) => v.currentTime)
  await p.getByRole('link', { name: '打开讲义' }).click()
  await el('.mini-video video').waitFor()
  await p.waitForTimeout(470)
  check(
    (await video((v) => !v.paused && v.currentTime > 0)) && (await video((v) => v.currentTime)) > before,
    'mini player seamless',
  )
  await screen('mini')
  await click('收起视频小窗')
  check(await el('.mini-video video').isHidden(), 'collapse mini player')
  await p.getByLabel('拖动视频小窗').press('ArrowLeft')
  check(await el('.mini-video').evaluate((box) => !!box.style.left), 'move mini player')
  await click('展开视频小窗')
  await click('返回视频自习室')
  await el('.player-controls').waitFor()
  await click('暂停视频')
  await p.locator('.video-mark .text-btn').click()
  check(await video((v) => v.currentTime >= 4.8 && v.currentTime < 5.5), 'timestamp notes')
  await p.setViewportSize({ width: 340, height: 782 })
  await fit('mobile video')
  await screen('media-mobile')
  await el('[data-caption-input]').setInputFiles({
    name: 'extra.vtt',
    mimeType: 'text/vtt',
    buffer: Buffer.from('WEBVTT\n\n00:02.000 --> 00:05.000\nAdditional line\n'),
  })
  await p.getByText('Additional line', { exact: true }).waitFor()
  check((await p.locator('.cue-row').count()) === 1, 'VTT parse')
  await video((v) => {
    v.currentTime = 12.3
  })
  await p.waitForFunction(() => Math.abs(document.querySelector('video').currentTime - 12.3) < 0.5)
  await p.waitForTimeout(250)
  await p.reload()
  await el('.video-drop').waitFor()
  check((await el('.video-drop').innerText()).includes('00:12'), 'persisted playhead')
  await el('[data-video-input]').setInputFiles([process.env.MEDIA_MP4, process.env.MEDIA_WEBM])
  await p.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
  check((await p.locator('.queue-item').count()) === 2, 'file relink deduplicates')
  check(await video((v) => v.currentTime > 11.9 && v.currentTime < 12.9), 'file relink resumes')
  check(await video((v) => v.playbackRate === 1.5), 'speed persists')
  await click('下一个视频')
  await p.waitForFunction(() => document.querySelector('video')?.duration < 20)
  check(await video((v) => v.duration > 12), 'webm metadata and next')
  await click('上一个视频')
  await p.waitForFunction(() => document.querySelector('video')?.duration > 20)
  await video((v) => {
    v.currentTime = v.duration - 0.3
  })
  await click('播放视频')
  await p.waitForFunction(() => document.querySelector('video')?.duration < 20)
  check(await video((v) => v.duration > 12), 'auto advance')
  await click('移除视频 2')
  await click('移除记录')
  check((await p.locator('.queue-item').count()) === 1, 'remove playlist entry')
  await ctx.close()
  console.log('Video passed', done.length)
}
async function timer() {
  const ctx = await setup(390, true)
  await navigate('focus', '.clock-time')
  check((await el('.clock-time').innerText()) === '25:00', 'clock default')
  await click('计时设置')
  const opts = p.locator('dialog input[type=number]')
  for (const [i, n] of [1, 1, 2, 2].entries()) await opts.nth(i).fill(String(n))
  await click('保存设置')
  await el('.focus-task').click()
  await click('开始专注')
  await p.clock.fastForward(10500)
  await click('暂停')
  const before = await el('.clock-time').innerText()
  await p.clock.fastForward(9400)
  check(before === (await el('.clock-time').innerText()), 'pause')
  await click('继续')
  await p.reload()
  await el('.clock-time').waitFor()
  check(!['00:00', '01:00', '25:00'].includes(await el('.clock-time').innerText()), 'running after reload')
  await navigate('lesson/c02a', '.lesson-body')
  await p.clock.fastForward(55000)
  await navigate('focus', '.clock-time')
  await btn('开始短休息').waitFor()
  check((await p.locator('.sessions .focus-task').count()) === 1, 'cross-page completed')
  await click('开始短休息')
  await p.clock.fastForward(63000)
  await click('开始专注')
  await p.clock.fastForward(63000)
  await btn('开始长休息').waitFor()
  check((await p.locator('.sessions .focus-task').count()) === 2, 'long rest every two cycles')
  await click('开始长休息')
  await click('重置计时')
  await click('重新开始')
  check((await el('.clock-time').innerText()) === '02:00', 'reset custom interval')
  await p.setViewportSize({ width: 320, height: 800 })
  await fit('focus mobile')
  await ctx.close()
  console.log('Timer passed', done.length)
}
async function lab() {
  const ctx = await setup(1230)
  await navigate('labs', '.lab-entry')
  check((await p.locator('.lab-entry').count()) === 60, '60 lab cards')
  await p.getByPlaceholder('搜索算法、原理、实验').fill('滑动窗口')
  await el('.lab-entry a').click()
  await el('.l16-panel').waitFor()
  await click('操作指引')
  await el('.lab-guide input').check()
  await click('收藏实验')
  await click('实验记录')
  await el('dialog textarea').fill('重发帧个数的差别')
  await click('保存记录')
  await click('下次丢包')
  await click('自动播放')
  await p.waitForTimeout(1500)
  await click('暂停')
  await screen('sliding')
  check((await p.locator('.l16-panel').count()) === 2, 'both sliding windows')
  await click('原理讲解')
  await click('开始自测')
  const q = JSON.parse(readFileSync('src/labNotes/l16.json', 'utf8')).checks
  for (let i = 0; i < 3; i++) {
    await p.locator('.lab-test .option').nth(q[i].answer).click()
    if (i < 2) await click('下一题')
  }
  check((await el('.lab-test').innerText()).includes('已通过'), 'lab mastery')
  await p.reload()
  await el('.l16-panel').waitFor()
  check((await el('.lab-notes').innerText()).includes('重发帧'), 'lab note saved')
  await click('操作指引')
  check(await el('.lab-guide input').isChecked(), 'step saved')
  await navigate('labs', '.lab-entry')
  await click('已收藏')
  check((await p.locator('.lab-entry').count()) === 1, 'favorite filter')
  await click('已通过')
  check((await p.locator('.lab-entry').count()) === 1, 'mastery filter')
  await ctx.close()
  console.log('Lab passed', done.length)
}
try {
  if (process.env.MEDIA_MP4 && process.env.MEDIA_WEBM && !process.env.NO_MEDIA) await media()
  if (!process.env.MEDIA_ONLY) {
    await timer()
    await lab()
  }
  assert.deepEqual(errors, [])
  console.log('PASSED', done.length, done)
} catch (e) {
  console.log('FAILED at', p?.url(), done.length, errors)
  await screen('failure').catch(() => {})
  console.error(
    String(e).slice(0, 510),
    e.stack
      ?.split('\n')
      .filter((v) => v.includes('features.mjs'))
      .slice(0, 3),
  )
  process.exitCode = 1
} finally {
  await browser.close()
  site.server?.close()
}
