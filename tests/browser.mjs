import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'

test('Offline game supports both variants, throwing tokens, touch, keyboard and computer play', async t => {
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
  const label = coordinate => square(coordinate).getAttribute('aria-label')
  const tap = coordinate => square(coordinate).evaluate(button => button.click())
  const aim = page.locator('#aim')
  const miss = () => aim.click({ position: { x: 8, y: 30 } })
  const localStart = async side => {
    await page.click('#setup button')
    await aim.click()
    await miss()
    await page.click('#pick-' + side)
    await turn(1)
  }

  await square('e13').waitFor({ state: 'attached' })
  assert.equal(await page.locator('#squares button').count(), 78)
  assert.equal(await label('e13'), 'e13 · Comandant dac')
  assert.equal(await label('g1'), 'g1 · Soldat roman')
  await page.click('#rules')
  assert.match(await page.textContent('#guide'), /Dromihete/)
  await page.click('#guide .dismiss')
  await page.click('#sound')
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')

  await page.click('#new')
  await page.click('input[value="local"] + span')
  assert.ok(await page.isHidden('#difficulty'))
  await page.click('#setup button')
  await aim.click()
  await aim.click()
  assert.match(await page.textContent('#prompt'), /Egalitate/)
  await miss()
  await aim.click()
  await page.click('#pick-romani')
  await turn(1)
  assert.match(await page.textContent('#romani-name'), /Jucător 2/)
  assert.equal(await page.textContent('#message'), 'Romanii la mutare')

  // Click the Roman commander and jump two squares toward the centre.
  await page.mouse.click(1125, 380)
  assert.equal(await label('e4'), 'e4 · Mută aici')
  await page.mouse.click(964, 380)
  await turn(2)
  assert.equal(await label('e4'), 'e4 · Comandant roman')
  await page.click('#undo-move')
  await turn(1)
  assert.equal(await label('e2'), 'e2 · Comandant roman')
  assert.ok(await page.isDisabled('#undo-move'))

  // With the Roman player on the left, right means increasing rank.
  await page.click('#new')
  await page.click('input[value="race"] + span')
  await page.click('input[value="i"] + span')
  await localStart('romani')
  assert.match(await page.textContent('#message'), /Podul a/)
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await turn(2)
  assert.equal(await label('e3'), 'e3 · Comandant roman')
  assert.match(await page.textContent('#message'), /Podul i/)

  await page.click('#new')
  await page.click('input[value="battle"] + span')
  await localStart('daci')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.touchscreen.tap(195, 583)
  assert.equal(await label('e12'), 'e12 · Mută aici')
  await page.touchscreen.tap(195, 547)
  await turn(2)
  assert.equal(await label('e12'), 'e12 · Comandant dac')
  await page.click('#undo-move')
  await turn(1)
  await page.setViewportSize({ width: 1360, height: 768 })

  // Starting over mid-animation must leave a fresh position and empty move log.
  await page.evaluate(() => {
    const clickSquare = name => document.querySelector('#squares button[aria-label^="' + name + ' "]').click()
    clickSquare('e13')
    clickSquare('e11')
    document.getElementById('new').click()
    document.querySelector('#setup button').click()
    const aim = document.getElementById('aim')
    const rect = aim.getBoundingClientRect()
    for (const x of [rect.left + rect.width / 2, rect.left + 10]) {
      aim.dispatchEvent(new MouseEvent('click', { clientX: x }))
    }
    document.getElementById('pick-daci').click()
  })
  await turn(1)
  assert.equal(await label('e13'), 'e13 · Comandant dac')
  assert.ok(await page.isHidden('#moves'))

  const moves = async sequence => {
    let n = 1
    for (const pair of sequence.split(' ')) {
      const [from, to] = pair.split('-')
      await tap(from)
      await tap(to)
      await turn(++n)
    }
  }

  // Bring three soldiers to the central bridge and offer both legal cohorts.
  await moves('d14-d13 d1-d2 d13-e12 d2-e3 e12-e11 e3-e4 e11-e10 e4-e5 c14-d13 e5-e6 d13-e12 e6-e7 e12-e11 e7-e8 e13-d13 e8-e9 e14-e13 e2-e3 e13-e12 e3-e2')
  await tap('e10')
  await tap('e9')
  assert.equal(await page.locator('#choices button').count(), 2)
  await page.click('#choices button:has-text("Cohorta mare")')
  await turn(22)
  assert.equal(await label('e9'), 'e9 · Soldat dac')
  assert.equal(await label('e11'), 'e11 · Soldat dac')
  assert.equal(await label('e12'), 'e12 · Căsuță liberă')
  await page.click('#moves')
  assert.match(await page.textContent('#prisoners'), /romani 1/)
  assert.match(await page.textContent('#notation li:last-child'), /S.D.e10 X S.R.e9 · Cohorta mare/)
  await page.click('#record .dismiss')
  await page.click('#undo-move')
  await turn(21)
  assert.equal(await label('e9'), 'e9 · Soldat roman')
  assert.equal(await label('e12'), 'e12 · Soldat dac')

  // Fig. 7 requires a neighbouring soldier to capture the commander.
  await page.click('#new')
  await localStart('daci')
  await moves('d14-d13 e2-e4 d13-e12 e4-e6 e12-e11 e6-e8 e11-e10 e8-e9 e13-e11 c1-c2')
  await tap('e11')
  await tap('e9')
  await page.waitForSelector('#result[open]')
  assert.equal(await page.textContent('#outcome'), 'Dacii au câștigat!')
  assert.equal(await page.textContent('#score'), '1–0')
  await page.click('#again')
  await page.waitForSelector('#opening[open]')
  await page.keyboard.press('Escape')

  await page.click('#new')
  await page.click('input[value="solo"] + span')
  await page.click('input[value="hard"] + span')
  await page.click('#setup button')
  // Throw at the edge so the computer gets first choice, repeating a tie.
  do {
    await aim.evaluate(el => el.dispatchEvent(new MouseEvent('click', { clientX: el.getBoundingClientRect().left })))
  } while (await page.isVisible('#throw'))
  await page.click('#begin')
  await turn(2)
  assert.ok(await page.isDisabled('#undo-move'))
  await page.keyboard.press('Enter')
  assert.equal(await page.textContent('#message'), 'Alege un pătrățel luminat')

  await page.click('#new')
  await page.click('input[value="normal"] + span')
  await page.click('#setup button')
  // An exact hit wins unless the computer ties. In that case both throw again.
  do {
    await aim.click()
  } while (await page.isVisible('#throw'))
  await page.click('#pick-daci')
  await tap('d14')
  await tap('d13')
  await turn(3)
  await page.click('#undo-move')
  await turn(1)
  assert.equal(await label('d14'), 'd14 · Soldat dac')
  assert.ok(await page.isDisabled('#undo-move'))
  assert.deepEqual(errors, [])
})
