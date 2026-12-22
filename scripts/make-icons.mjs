// Draws the app icons and iPhone launch pictures from the same seal used in Settings.
// Needs Google Chrome on a Mac, so the character is drawn in Hiragino. Run: node scripts/make-icons.mjs
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const out = join(root, 'public')
const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

// Keep in step with the startup image links in index.html.
const IPHONES = [
  [320, 568, 2], [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3],
  [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3], [420, 912, 3], [440, 956, 3],
]

const font = readFileSync(join(root, 'node_modules/@fontsource/zen-maru-gothic/files/zen-maru-gothic-latin-700-normal.woff2'), 'base64')

const page = (body) => `<!doctype html><html lang="ja"><style>
  @font-face { font-family: "Zen Maru Gothic Latin"; font-weight: 700; src: url(data:font/woff2;base64,${font}); }
  * { box-sizing: border-box; margin: 0; }
  body { height: 100vh; display: grid; place-items: center; font-family: "Zen Maru Gothic Latin", "Hiragino Sans", sans-serif; font-weight: 700; line-height: 1.45; }
  .seal { display: grid; place-items: center; background: #c23b22; color: white; }
</style>${body}</html>`

const icon = (size, radius) => page(
  `<span class="seal" style="width:${size}px;height:${size}px;border-radius:${size * radius}px;font-size:${size * 0.5333}px">お</span>`,
)

// The launch pictures use the real launch screen from index.html, with the crow sitting still.
const appHtml = readFileSync(join(root, 'index.html'), 'utf8')
const splashStyle = appHtml.match(/<style>[\s\S]*?<\/style>/)[0]
const splashMarkup = appHtml.match(/<div id="splash"[\s\S]*?<\/div>/)[0]
const splash = page(`${splashStyle}<style>#splash, #splash * { animation: none !important; }</style>${splashMarkup}`)

const images = [
  { file: 'favicon.png', html: icon(64, 0.25), size: [64, 64, 1] },
  { file: 'icon-192.png', html: icon(192, 0.25), size: [192, 192, 1] },
  { file: 'icon-512.png', html: icon(512, 0.25), size: [512, 512, 1] },
  // Phones cut these two to their own shape, so the red runs to the edges.
  { file: 'icon-maskable-512.png', html: icon(512, 0), size: [512, 512, 1] },
  { file: 'apple-touch-icon.png', html: icon(180, 0), size: [180, 180, 1] },
  ...IPHONES.map(([w, h, dpr]) => ({ file: `splash/${w * dpr}x${h * dpr}.png`, html: splash, size: [w, h, dpr] })),
]

mkdirSync(join(out, 'splash'), { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'osarai-icons-'))
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'])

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

  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
  const { frameTree } = await send('Page.getFrameTree')
  for (const { file, html, size: [width, height, deviceScaleFactor] } of images) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false })
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html })
    await send('Runtime.evaluate', {
      expression: `document.fonts.load('700 24px "Zen Maru Gothic Latin"').then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))`,
      awaitPromise: true,
    })
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(out, file), Buffer.from(data, 'base64'))
    console.log(file)
  }
  socket.close()
} finally {
  const closed = new Promise((resolve) => chrome.once('close', resolve))
  if (chrome.exitCode === null && chrome.kill()) await closed
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
