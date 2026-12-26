import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'

test('Offline game supports pointer, keyboard, touch and computer play', async t => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
  })
  t.after(() => browser.close())
  const page = await browser.newPage({
    viewport: { width: 1360, height: 768 }, hasTouch: true, reducedMotion: 'reduce', offline: true
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(7500)
  await page.goto(new URL('../dist/index.html', import.meta.url).href)
  const turn = n => page.waitForFunction(number => document.getElementById('turn').textContent === 'Tura ' + number, n)
  const square = coordinate => page.locator('#squares button[aria-label^="' + coordinate + ' "]')
  const board = page.locator('#board')
  const next = async (x, y, n) => {
    await page.mouse.click(x, y)
    await turn(n)
  }
  await square('D3').waitFor({ state: 'attached' })
  assert.equal(await square('D2').getAttribute('aria-label'), 'D2 · Mută aici')

  // Starting over mid-animation must leave the bridge clear.
  await page.evaluate(() => {
    document.getElementById('board').dispatchEvent(new MouseEvent('click', { clientX: 680, clientY: 404 }))
    document.getElementById('new').click()
    document.querySelector('#setup button').click()
  })
  await page.waitForTimeout(500)
  await page.mouse.move(680, 325)
  assert.equal(await page.textContent('#message'), 'Alege o căsuță luminată')

  // The selected soldier's head projects over the square just behind him.
  await next(550, 325, 2)
  await turn(3)
  assert.equal(await square('D2').getAttribute('aria-label'), 'D2 · Soldat dac')
  await page.click('#undo-move')
  await turn(1)
  assert.equal(await square('D3').getAttribute('aria-label'), 'D3 · Soldat dac')
  assert.ok(await page.isDisabled('#undo-move'))

  await page.click('#rules')
  await page.click('#guide .dismiss')
  await page.click('#sound')
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  await page.click('#new')
  await page.click('input[value="romani"] + span')
  await page.click('input[value="hard"] + span')
  await page.click('#setup button')
  await turn(2)
  assert.equal(await page.textContent('#romani-name'), 'Tu')
  assert.ok(await page.isDisabled('#undo-move'))

  await page.click('#new')
  await page.click('input[value="local"] + span')
  assert.ok(await page.isHidden('#side'))
  await page.click('#setup button')
  await turn(1)
  await next(680, 404, 2)
  await page.mouse.click(810, 390)
  await next(680, 404, 3)
  assert.equal(await square('E3').getAttribute('aria-label'), 'E3 · Soldat roman')
  await page.mouse.click(300, 385)
  await next(430, 403, 4)
  await page.mouse.click(680, 395)
  await next(555, 404, 5)
  await page.mouse.click(430, 390)
  await next(435, 330, 6)
  await page.mouse.click(555, 390)
  await next(430, 404, 7)
  await page.mouse.click(417, 250)
  await next(535, 250, 8)
  await page.mouse.click(430, 404)
  await page.mouse.click(435, 330)
  await page.waitForSelector('#result[open]')
  assert.equal(await page.textContent('#outcome'), 'Romanii au câștigat!')
  await page.click('#again')
  await turn(1)

  await board.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await turn(2)
  await page.click('#undo-move')
  await turn(1)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await page.touchscreen.tap(195, 484)
  await page.touchscreen.tap(195, 430)
  await turn(2)
  assert.equal(await square('E3').getAttribute('aria-label'), 'E3 · Soldat dac')
  assert.deepEqual(errors, [])
})
