// Makes the README pictures: real app screens, filled with made-up study data, in a phone frame with a caption.
// Needs Google Chrome on a Mac. Uses its own empty database, so nobody's progress is shown or changed.
// Run: node scripts/make-screenshots.mjs
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

const root = new URL('..', import.meta.url).pathname
const out = join(root, 'docs/screenshots')
const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

// An iPhone screen, less the clock above the app and the home bar below it.
const SCREEN = { width: 393, height: 852, top: 54, bottom: 30 }
const APP_HEIGHT = SCREEN.height - SCREEN.top - SCREEN.bottom
const PANEL = { width: 430, height: 900 }

const cream = { back: '#ece2d0', text: '#1c2b28', soft: '#6d7a74' }
const red = { back: '#c23b22', text: '#fffaf2', soft: '#f6d5c8' }
const ink = { back: '#1c2b28', text: '#fffaf2', soft: '#a9b8b1' }

const PANELS = [
  { file: '1-home', path: '/', jp: 'お<ruby>復習<rt>さら</rt></ruby>い', title: 'A little Japanese,<br>every day', tone: red, crow: true },
  { file: '2-quiz', path: '/review', jp: 'クイズ', title: 'One tap<br>per question', tone: cream, before: 'quiz', after: 'answer' },
  { file: '3-library', path: '/library', jp: 'ライブラリ', title: 'Kana, kanji<br>and words', tone: ink },
  { file: '4-reading', path: 'entry', jp: '<ruby>読<rt>よ</rt></ruby>み<ruby>方<rt>かた</rt></ruby>', title: 'Furigana when<br>you need it', tone: cream },
  { file: '5-stats', path: '/stats', jp: '<ruby>統計<rt>とうけい</rt></ruby>', title: 'See what’s<br>sticking', tone: ink },
  { file: '6-offline', path: null, jp: 'オフライン', title: 'Works offline,<br>no account', tone: red, offline: true },
]

const QUIZ_KANJI = '水'
const ENTRY_WORD = '映画'

/** Runs inside the app. Plays through four weeks of evening study with the app's own scheduler. */
async function seed({ quizKanji, entryWord }) {
  const [{ db, getSettings }, { importN5Pack }, { applyGrade, serializeFsrs, hydrateFsrs, Rating }] = await Promise.all([
    import('/src/lib/db.ts'), import('/src/lib/seed.ts'), import('/src/lib/srs.ts'),
  ])
  await importN5Pack()
  const settings = await getSettings()
  await db.settings.put({ ...settings, newFrom: ['kana', 'kanji', 'words'], showFurigana: true })

  // The same "random" numbers every time, so the pictures only change when the app does.
  let state = 20
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const cards = new Map((await db.cards.toArray()).map((card) => [card.id, card]))
  const notes = await db.notes.toArray()
  const { KANA } = await import('/src/lib/kana.ts')
  const kana = ['hiragana', 'katakana'].flatMap((script) => KANA.filter((item) => item.script === script).map((item) => `kana_${script}_${item.kana}`))
  const kanji = notes.filter((note) => note.kind === 'kanji').map((note) => note.id)
  const words = notes.filter((note) => note.kind === 'vocab').map((note) => note.id)
  const entry = notes.find((note) => note.expression === entryWord)
  const byNote = Map.groupBy([...cards.values()], (card) => card.noteId)
  const fresh = [
    ...kana.slice(0, 64).flatMap((id) => byNote.get(id)),
    ...[...kanji.slice(0, 18), entry.id, ...words.slice(0, 20)].flatMap((id) => byNote.get(id)),
  ].map((card) => card.id)

  const logs = []
  const skipped = new Set([24, 17, 16, 9])
  for (let day = 27; day >= 1; day -= 1) {
    if (skipped.has(day)) continue
    const start = new Date()
    start.setDate(start.getDate() - day)
    start.setHours(20, 5 + Math.floor(random() * 40), 0, 0)
    const due = [...cards.values()].filter((card) => card.reps > 0 && new Date(card.due) <= start).map((card) => card.id)
    const queue = [...due.slice(0, 26), ...fresh.splice(0, 8)]
    const session = { id: start.toISOString(), title: day % 3 === 0 ? 'Daily review' : 'Smart quiz' }
    let now = start.getTime()
    for (let i = 0; i < queue.length; i += 1) {
      const card = cards.get(queue[i])
      const right = random() < 0.8 + Math.min(card.reps, 4) * 0.04
      const elapsedMs = Math.round(1400 + random() * 3200)
      now += elapsedMs + 600
      const rating = right ? Rating.Good : Rating.Again
      const { next } = applyGrade(card, rating, settings.desiredRetention, new Date(now))
      cards.set(card.id, next)
      logs.push({
        id: `log_demo_${logs.length}`, cardId: card.id, noteId: card.noteId, deckId: card.deckId, rating,
        reviewedAt: new Date(now).toISOString(), elapsedMs, session,
        prev: serializeFsrs(hydrateFsrs(card)), next: serializeFsrs(hydrateFsrs(next)),
      })
      if (!right && queue.length < 45) queue.push(card.id)
    }
  }
  await db.cards.bulkPut([...cards.values()])
  await db.reviewLogs.bulkPut(logs)
  return { entry: `/entry/${encodeURIComponent(entry.id)}`, quizCard: `kanji_${quizKanji}:recognition`, answers: logs.length }
}

async function startQuiz(quizCard) {
  const { db } = await import('/src/lib/db.ts')
  const { startSession } = await import('/src/lib/session.ts')
  const others = (await db.cards.where('deckId').equals('deck_kana').limit(20).toArray()).map((card) => card.id)
  await startSession([...others.slice(0, 7), quizCard, ...others.slice(7, 19)], 'practice', 'Smart quiz', 'tap')
  await db.session.update('current', { index: 7 })
}

/** Picks a wrong answer, to show how a miss is explained. */
async function answerQuiz(quizCard) {
  const { db } = await import('/src/lib/db.ts')
  const { answerFor } = await import('/src/lib/cards.ts')
  const card = await db.cards.get(quizCard)
  const answer = answerFor(await db.notes.get(card.noteId), card.cardType)
  const tiles = [...document.querySelectorAll('.tap-tile')]
  tiles.find((tile) => tile.textContent !== answer).click()
  await new Promise((resolve) => setTimeout(resolve, 400))
  document.activeElement?.blur()
}

const appHtml = readFileSync(join(root, 'index.html'), 'utf8')
const splashStyle = appHtml.match(/<style>[\s\S]*?<\/style>/)[0]
const splashMarkup = appHtml.match(/<div id="splash"[\s\S]*?<\/div>/)[0]
const crow = splashMarkup.match(/<svg viewBox="0 0 64 56">[\s\S]*?<\/svg>/)[0]
const fonts = [500, 700, 900].map((weight) => {
  const data = readFileSync(join(root, `node_modules/@fontsource/zen-maru-gothic/files/zen-maru-gothic-latin-${weight}-normal.woff2`), 'base64')
  return `@font-face { font-family: "Zen Maru Gothic Latin"; font-weight: ${weight}; src: url(data:font/woff2;base64,${data}); }`
}).join('\n')

const splashPage = `<!doctype html><html lang="en"><style>${fonts} body { margin: 0; }</style>${splashStyle}
  <style>#splash, #splash * { animation: none !important; }</style>${splashMarkup}</html>`

const battery = '<svg width="25" height="13" viewBox="0 0 25 13"><rect x="0.500" y="0.500" width="21" height="12" rx="3.500" fill="none" stroke="#1c2b28" opacity="0.4"/><rect x="2" y="2" width="18" height="9" rx="2.200" fill="#1c2b28"/><path d="M23 4.500v4c1-.3 1.500-1.100 1.500-2s-.5-1.700-1.500-2z" fill="#1c2b28" opacity="0.5"/></svg>'
const wifi = '<svg width="17" height="13" viewBox="0 0 17 13" fill="none" stroke="#1c2b28" stroke-width="2" stroke-linecap="round"><path d="M1.500 4.700a10 10 0 0 1 14 0M4.200 7.600a6 6 0 0 1 8.600 0"/><circle cx="8.500" cy="10.800" r="0.600" fill="#1c2b28"/></svg>'
const plane = '<svg width="16" height="16" viewBox="0 0 24 24" fill="#1c2b28"><path d="M22 12c0-1-.8-1.800-1.800-1.800H15L9.500 2H7.300l2.700 8.200H5.300L3.600 8H2l1.200 4L2 16h1.600l1.700-2.200H10L7.300 22h2.200l5.500-8.200h5.200c1 0 1.800-.8 1.800-1.800z"/></svg>'

const panelPage = ({ jp, title, tone, crow: withCrow, offline }, shot) => `<!doctype html><html lang="en"><style>${fonts}
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${PANEL.width}px; height: ${PANEL.height}px; overflow: hidden; position: relative; text-align: center;
    background: ${tone.back}; color: ${tone.text}; font-family: "Zen Maru Gothic Latin", "Hiragino Sans", sans-serif;
  }
  .jp { margin-top: 44px; height: 24px; font-size: 17px; font-weight: 600; line-height: 24px; color: ${tone.soft}; }
  .jp rt { font-size: 10px; font-weight: 500; }
  h1 { margin-top: 8px; font-size: 37px; font-weight: 900; line-height: 1.16; }
  .phone { position: absolute; left: 50%; top: 200px; width: 340px; margin-left: -170px; padding: 9px; border-radius: 52px; background: #0f1716; box-shadow: 0 24px 50px rgb(0 0 0 / 0.28), 0 0 0 1.500px rgb(255 255 255 / 0.14); }
  .screen { position: relative; overflow: hidden; border-radius: 43px; background: #f6f1e7; aspect-ratio: ${SCREEN.width} / ${SCREEN.height}; }
  .screen img { position: absolute; left: 0; width: 100%; top: ${(SCREEN.top / SCREEN.height) * 100}%; }
  .clock { position: absolute; left: 38px; top: 14px; font: 600 14px "Hiragino Sans", sans-serif; color: #1c2b28; }
  .signs { position: absolute; right: 30px; top: 14px; height: 18px; display: flex; align-items: center; gap: 6px; }
  .island { position: absolute; left: 50%; top: 10px; width: 96px; height: 27px; margin-left: -48px; border-radius: 14px; background: #0f1716; }
  .crow { position: absolute; right: 52px; top: -58px; width: 72px; height: 63px; }
  .crow svg { width: 100%; height: 100%; overflow: visible; }
  .crow .wing { display: none; }
  .crow .rest[fill="none"] { stroke: #141b21; }
</style>
<p class="jp" lang="ja">${jp}</p>
<h1>${title}</h1>
<div class="phone">
  ${withCrow ? `<span class="crow">${crow}</span>` : ''}
  <div class="screen"><span class="clock">9:41</span><span class="island"></span><span class="signs">${offline ? plane : wifi}${battery}</span><img src="data:image/png;base64,${shot}"></div>
</div></html>`

/** The README header, laid out like an App Store listing. Drawn as a picture because GitHub removes custom styles,
    once for each GitHub theme because the text has no background. */
const HEADER = { width: 400, height: 124 }
const HEADER_THEMES = { light: { text: '#1c2b28', soft: '#66736d' }, dark: { text: '#f0f6fc', soft: '#9aa5ad' } }
const icon = readFileSync(join(root, 'public/icon-512.png'), 'base64')
const headerPage = ({ text, soft }) => `<!doctype html><html lang="en"><style>${fonts}
  * { box-sizing: border-box; margin: 0; }
  body { width: ${HEADER.width}px; height: ${HEADER.height}px; padding: 2px 0; display: flex; gap: 20px; color: ${text}; font-family: "Zen Maru Gothic Latin", "Hiragino Sans", sans-serif; }
  img { flex: none; width: 120px; height: 120px; }
  div { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start; }
  h1 { font-size: 31px; font-weight: 900; line-height: 40px; white-space: nowrap; }
  h1 span { margin-left: 5px; font-size: 18px; font-weight: 600; color: ${soft}; }
  rt { font-size: 10px; font-weight: 500; }
  h1 + p { font-size: 17px; font-weight: 500; line-height: 22px; color: ${soft}; }
  .get { display: flex; align-items: center; gap: 10px; font-size: 11px; font-weight: 500; line-height: 13px; color: ${soft}; }
  b { padding: 0 24px; border-radius: 17px; background: #c23b22; color: #fffaf2; font-size: 17px; font-weight: 700; line-height: 34px; }
</style><img src="data:image/png;base64,${icon}"><div>
  <section><h1>Osarai<span lang="ja">お<ruby>復習<rt>さら</rt></ruby>い</span></h1><p>A little Japanese, every day</p></section>
  <p class="get"><b>Open</b><span>No In-App<br>Purchases</span></p>
</div></html>`

mkdirSync(out, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'osarai-screenshots-'))
// Its own cache folder, so a dev server that is already running is left alone.
const server = await createServer({ root, cacheDir: join(temp, 'vite'), server: { port: 5199, host: 'localhost' }, logLevel: 'warn' })
await server.listen()
const base = server.resolvedUrls.local[0].replace(/\/$/, '')
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(temp, 'chrome')}`, '--no-first-run', '--hide-scrollbars', 'about:blank'])

try {
  const browserUrl = await new Promise((resolve, reject) => {
    let log = ''
    chrome.stderr.on('data', (chunk) => {
      log += chunk
      const match = log.match(/DevTools listening on (ws:\/\/\S+)/)
      if (match) resolve(match[1])
    })
    chrome.on('error', reject)
    chrome.on('exit', () => reject(new Error(`Chrome closed early\n${log}`)))
  })
  const targets = await (await fetch(`http://${new URL(browserUrl).host}/json/list`)).json()
  const socket = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve) => { socket.onopen = resolve })

  let id = 0
  const waiting = new Map()
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    const call = waiting.get(message.id)
    if (!call) return
    waiting.delete(message.id)
    if (message.error) call.reject(new Error(message.error.message))
    else call.resolve(message.result)
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const run = (fn, ...args) => evaluate(`(${fn})(...${JSON.stringify(args)})`)
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  /** Opens a page of the app and waits until its launch screen is gone. */
  async function open(path) {
    await send('Page.navigate', { url: base + path })
    for (let tries = 0; tries < 150; tries += 1) {
      await pause(100)
      const ready = await evaluate(`location.href !== 'about:blank' && !document.getElementById('splash') && !!document.querySelector('.app-shell main')`).catch(() => false)
      if (ready) return pause(300)
    }
    throw new Error(`${path} did not open`)
  }
  async function draw(html, width, height, scale) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
    const { frameTree } = await send('Page.getFrameTree')
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html })
    await evaluate(`Promise.all([500, 700, 900].map((w) => document.fonts.load(w + ' 24px "Zen Maru Gothic Latin"')))
      .then(() => Promise.all([...document.images].map((image) => image.decode())))
      .then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))`)
    return (await send('Page.captureScreenshot', { format: 'png' })).data
  }
  const phone = () => send('Emulation.setDeviceMetricsOverride', { width: SCREEN.width, height: APP_HEIGHT, deviceScaleFactor: 2, mobile: true })

  await phone()
  await open('/')
  const demo = await run(seed, { quizKanji: QUIZ_KANJI, entryWord: ENTRY_WORD })
  console.log(`${demo.answers} made-up answers`)

  for (const panel of PANELS) {
    let shot
    if (panel.path) {
      await phone()
      if (panel.before === 'quiz') {
        await open('/')
        await run(startQuiz, demo.quizCard)
      }
      await open(panel.path === 'entry' ? demo.entry : panel.path)
      if (panel.after === 'answer') await run(answerQuiz, demo.quizCard)
      shot = (await send('Page.captureScreenshot', { format: 'png' })).data
    } else {
      shot = await draw(splashPage, SCREEN.width, APP_HEIGHT, 2)
    }
    const picture = await draw(panelPage(panel, shot), PANEL.width, PANEL.height, 2)
    writeFileSync(join(out, `${panel.file}.png`), Buffer.from(picture, 'base64'))
    console.log(`docs/screenshots/${panel.file}.png`)
  }

  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
  for (const [theme, colours] of Object.entries(HEADER_THEMES)) {
    const picture = await draw(headerPage(colours), HEADER.width, HEADER.height, 3)
    writeFileSync(join(root, `docs/header-${theme}.png`), Buffer.from(picture, 'base64'))
    console.log(`docs/header-${theme}.png`)
  }
  socket.close()
} finally {
  const closed = new Promise((resolve) => chrome.once('close', resolve))
  if (chrome.exitCode === null && chrome.kill()) await closed
  await server.close()
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
