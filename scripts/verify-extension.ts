import http from 'node:http'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const distDir = fileURLToPath(new URL('../dist', import.meta.url))
if (!existsSync(distDir)) {
  throw new Error('dist/ not found. Run `pnpm build` first.')
}

function findChrome(): string {
  const fromEnv = process.env.CHROME_PATH
  if (fromEnv) return fromEnv
  const programFiles = process.env.PROGRAMFILES ?? 'C:\\Program Files'
  const localAppData = process.env.LOCALAPPDATA ?? ''
  const candidates =
    process.platform === 'win32'
      ? [
          join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          join(process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ]
      : process.platform === 'darwin'
        ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
        : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
  const found = candidates.find((candidate) => existsSync(candidate))
  if (!found) throw new Error(`Chrome not found. Set CHROME_PATH. Tried: ${candidates.join(', ')}`)
  return found
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const workDir = mkdtempSync(join(tmpdir(), 'typepilot-e2e-'))
const extensionDir = join(workDir, 'ext')
const profileDir = join(workDir, 'profile')
cpSync(distDir, extensionDir, { recursive: true })

// Point the built URL guard at the local test page; only the guard changes.
const backgroundPath = join(extensionDir, 'background.js')
const guardPrefix = 'https://docs.google.com/document/'
const backgroundSource = readFileSync(backgroundPath, 'utf8')
const guardCount = backgroundSource.split(guardPrefix).length - 1
if (guardCount !== 1) throw new Error(`Expected one docs URL guard in background.js, found ${guardCount}. Run \`pnpm build\` first.`)
writeFileSync(backgroundPath, backgroundSource.replace(guardPrefix, 'http://127.0.0.1'))

// The harness popup locates the test tab through chrome.tabs.query.
const manifestPath = join(extensionDir, 'manifest.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { permissions: string[] }
if (!manifest.permissions.includes('tabs')) manifest.permissions.push('tabs')
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))

const testText = 'Hello, World! 123\nSecond line: "quoted" & (parens) + café — 🙂'
const reports: string[] = []

const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="editor" contenteditable="true" style="min-height:300px;border:1px solid #ccc"></div>
<script>
document.getElementById('editor').focus();
setInterval(() => {
  fetch('/report', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: document.getElementById('editor').innerText }),
  });
}, 100);
</script>
</body></html>`

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/test')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html)
    return
  }
  if (req.method === 'POST' && req.url === '/report') {
    let body = ''
    req.on('data', (chunk) => { body += String(chunk) })
    req.on('end', () => {
      try {
        const text = String((JSON.parse(body) as { text?: unknown }).text ?? '')
        if (reports[reports.length - 1] !== text) reports.push(text)
      } catch {
        // ignore malformed report bodies
      }
      res.writeHead(204)
      res.end()
    })
    return
  }
  res.writeHead(404)
  res.end()
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const pagePort = (server.address() as { port: number }).port
const pageUrl = `http://127.0.0.1:${pagePort}/test`

const chrome = spawn(findChrome(), [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${profileDir}`,
  '--enable-unsafe-extension-debugging',
  '--remote-debugging-port=0',
  pageUrl,
], { stdio: 'ignore' })

interface CdpResponse {
  id?: number
  result?: Record<string, unknown>
  error?: unknown
}

interface CdpConnection {
  close: () => void
  send: (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>
}

async function openCdp(url: string): Promise<CdpConnection> {
  const ws = new WebSocket(url)
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true })
    ws.addEventListener('error', () => reject(new Error('WebSocket connection failed')), { once: true })
  })
  let nextId = 1
  const pending = new Map<number, { resolve: (value: Record<string, unknown>) => void; reject: (reason: Error) => void }>()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data)) as CdpResponse
    if (message.id === undefined) return
    const entry = pending.get(message.id)
    if (!entry) return
    pending.delete(message.id)
    if (message.error !== undefined) entry.reject(new Error(JSON.stringify(message.error)))
    else entry.resolve(message.result ?? {})
  })
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const id = nextId++
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  return { close: () => ws.close(), send }
}

interface TargetInfo {
  type: string
  url: string
  webSocketDebuggerUrl: string
}

async function waitForDebugPort(): Promise<number> {
  const portFile = join(profileDir, 'DevToolsActivePort')
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (existsSync(portFile)) {
      const firstLine = readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0]
      return Number(firstLine)
    }
    await sleep(100)
  }
  throw new Error('Chrome did not write DevToolsActivePort')
}

async function listTargets(port: number): Promise<TargetInfo[]> {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`)
  return (await response.json()) as TargetInfo[]
}

async function evaluate(connection: CdpConnection, expression: string): Promise<unknown> {
  const result = await connection.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
  return (result.result as { value?: unknown } | undefined)?.value
}

let browser: CdpConnection | undefined
let popup: CdpConnection | undefined
let failed = false

try {
  const debugPort = await waitForDebugPort()
  const portFile = readFileSync(join(profileDir, 'DevToolsActivePort'), 'utf8').trim().split(/\r?\n/)
  const browserWsPath = portFile[1] ?? ''
  browser = await openCdp(`ws://127.0.0.1:${debugPort}${browserWsPath}`)

  const loaded = await browser.send('Extensions.loadUnpacked', { path: extensionDir })
  const extensionId = String(loaded.id ?? '')
  if (!extensionId) throw new Error(`Extension failed to load: ${JSON.stringify(loaded)}`)

  const popupUrl = `chrome-extension://${extensionId}/src/popup/index.html`
  await browser.send('Target.createTarget', { url: popupUrl })
  let popupTarget: TargetInfo | undefined
  for (let attempt = 0; attempt < 50 && !popupTarget; attempt += 1) {
    popupTarget = (await listTargets(debugPort)).find((target) => target.type === 'page' && target.url === popupUrl)
    if (!popupTarget) await sleep(100)
  }
  if (!popupTarget) throw new Error('Popup target not found')
  popup = await openCdp(popupTarget.webSocketDebuggerUrl)

  let testTab: { id: number; url?: string } | undefined
  let seenTabs = ''
  for (let attempt = 0; attempt < 100 && !testTab; attempt += 1) {
    seenTabs = String(
      (await evaluate(popup, `(async () => {
        if (typeof chrome === 'undefined' || !chrome.tabs) return '';
        const tabs = await chrome.tabs.query({});
        return JSON.stringify(tabs.map((tab) => ({ id: tab.id, url: tab.url })));
      })()`)) ?? '',
    )
    const tabs = JSON.parse(seenTabs || '[]') as Array<{ id: number; url?: string }>
    testTab = tabs.find((tab) => (tab.url ?? '').startsWith(pageUrl))
    if (!testTab) await sleep(100)
  }
  if (!testTab) throw new Error(`Test tab not found: ${seenTabs}`)

  const settings = {
    profileId: 'verify',
    wpmMin: 150,
    wpmMax: 150,
    errorRate: 0,
    pauseFrequency: 0,
    correctionRate: 1,
    deliveryMode: 'cdp',
  }
  const startResponse = String(
    (await evaluate(popup, `(async () => JSON.stringify(await chrome.runtime.sendMessage({
      type: 'START_TYPING',
      payload: {
        text: ${JSON.stringify(testText)},
        settings: ${JSON.stringify(settings)},
        tabId: ${testTab.id},
        deliveryMode: 'cdp',
      },
    })))()`)) ?? '',
  )
  console.log('start:', startResponse)

  const deadline = Date.now() + 30_000
  let passed = false
  while (Date.now() < deadline) {
    if (reports[reports.length - 1] === testText) {
      passed = true
      break
    }
    await sleep(100)
  }

  let statusRaw = ''
  for (let attempt = 0; attempt < 50; attempt += 1) {
    statusRaw = String(
      (await evaluate(popup, `(async () => JSON.stringify(await chrome.runtime.sendMessage({ type: 'GET_STATUS' })))()`)) ?? '',
    )
    const state = (JSON.parse(statusRaw || '{}') as { state?: string }).state
    if (state && state !== 'running') break
    await sleep(100)
  }

  console.log('expected:', JSON.stringify(testText))
  console.log('actual  :', JSON.stringify(reports[reports.length - 1] ?? ''))
  console.log('status  :', statusRaw)
  console.log(passed ? 'PASS' : 'FAIL')
  if (!passed) failed = true
} catch (error) {
  console.error('ERROR:', error)
  failed = true
} finally {
  popup?.close()
  browser?.close()
  try { chrome.kill() } catch {
    // already exited
  }
  await sleep(500)
  try { rmSync(workDir, { recursive: true, force: true }) } catch {
    // temp profile still locked by Chrome on Windows; OS cleans it up
  }
  server.close()
  if (failed) process.exitCode = 1
}
