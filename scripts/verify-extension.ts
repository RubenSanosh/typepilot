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

// The harness popup locates the test tabs through chrome.tabs.query, and the
// content script must run on the local fixtures instead of only docs.google.com.
const manifestPath = join(extensionDir, 'manifest.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
  permissions: string[]
  content_scripts?: Array<{ matches: string[] }>
}
if (!manifest.permissions.includes('tabs')) manifest.permissions.push('tabs')
if (!manifest.content_scripts?.length) throw new Error('manifest has no content_scripts entry')
manifest.content_scripts[0].matches = ['http://127.0.0.1/*']
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))

const testText = 'Hello, World! 123\nSecond line: "quoted" & (parens) + café — 🙂'
const iframeText = 'Iframe fallback: "quoted" & café\nSecond line'
const typoCdpText = 'A typo check!'
const typoIframeText = 'Iframe typos!'
const fastCdpText = 'Fast mode: Dispatch every character as a real key with zero delay and no mistakes, end!'
const fastIframeText = 'Iframe fast mode: every character lands in order with zero delay and no mistakes!'
type Fixture = 'plain' | 'docs' | 'typo-cdp' | 'typo-iframe' | 'fast-cdp' | 'fast-iframe'
const reports: Record<Fixture, string[]> = {
  plain: [],
  docs: [],
  'typo-cdp': [],
  'typo-iframe': [],
  'fast-cdp': [],
  'fast-iframe': [],
}

function recordReport(fixture: string, text: string): void {
  if (!Object.prototype.hasOwnProperty.call(reports, fixture)) return
  const list = reports[fixture as Fixture]
  if (list[list.length - 1] !== text) list.push(text)
}

const plainHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="editor" contenteditable="true" style="min-height:300px;border:1px solid #ccc"></div>
<script>
const editor = document.getElementById('editor');
editor.focus();
setInterval(() => {
  fetch('/report', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fixture: 'plain', text: editor.innerText }),
  });
}, 100);
</script>
</body></html>`

const docsHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<iframe class="docs-texteventtarget-iframe" src="/frame" style="position:absolute;left:-9999px;top:0;width:1px;height:20px;border:0"></iframe>
<div class="kix-page-content-wrapper" style="min-height:300px">Google Docs surface fixture</div>
</body></html>`

const frameHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="target" contenteditable="true" style="min-height:16px;outline:none"></div>
<script>
const target = document.getElementById('target');
const search = window.top.location.search;
const fixture = search.includes('typo-cdp') ? 'typo-cdp' : search.includes('typo-iframe') ? 'typo-iframe' : search.includes('fast-cdp') ? 'fast-cdp' : search.includes('fast-iframe') ? 'fast-iframe' : 'docs';
let synthetic = '';
let syntheticReported = false;
function report() {
  fetch('/report', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fixture, text: synthetic || target.innerText }),
  });
}
function append(ch) {
  synthetic += ch;
  syntheticReported = true;
  report();
}
function erase() {
  synthetic = Array.from(synthetic).slice(0, -1).join('');
  syntheticReported = true;
  report();
}
target.addEventListener('keypress', (event) => {
  if (event.isTrusted) return;
  const code = event.charCode || event.keyCode;
  if (code === 13) append('\\n');
  else if (code) append(String.fromCodePoint(code));
});
target.addEventListener('keydown', (event) => {
  if (event.isTrusted) return;
  if (event.key === 'Backspace') erase();
  else if (event.key === 'Tab') append('\\t');
});
setInterval(() => {
  if (!syntheticReported) report();
}, 100);
</script>
</body></html>`

const server = http.createServer((req, res) => {
  const pathname = (req.url ?? '').split('?')[0]
  if (req.method === 'GET' && (pathname === '/' || pathname === '/test')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(plainHtml)
    return
  }
  if (req.method === 'GET' && pathname === '/docs') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(docsHtml)
    return
  }
  if (req.method === 'GET' && pathname === '/frame') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(frameHtml)
    return
  }
  if (req.method === 'POST' && pathname === '/report') {
    let body = ''
    req.on('data', (chunk) => { body += String(chunk) })
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body) as { fixture?: unknown; text?: unknown }
        recordReport(String(parsed.fixture ?? 'plain'), String(parsed.text ?? ''))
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
const docsUrl = `http://127.0.0.1:${pagePort}/docs`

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

async function sendStart(
  connection: CdpConnection,
  tabId: number,
  text: string,
  deliveryMode: 'cdp' | 'iframe',
  errorRate = 0,
  fastMode = false,
): Promise<string> {
  const settings = {
    profileId: 'verify',
    wpmMin: 150,
    wpmMax: 150,
    errorRate,
    pauseFrequency: 0,
    correctionRate: 1,
    deliveryMode,
    fastMode,
  }
  return String(
    (await evaluate(connection, `(async () => JSON.stringify(await chrome.runtime.sendMessage({
      type: 'START_TYPING',
      payload: {
        text: ${JSON.stringify(text)},
        settings: ${JSON.stringify(settings)},
        tabId: ${tabId},
        deliveryMode: ${JSON.stringify(deliveryMode)},
      },
    })))()`)) ?? '',
  )
}

async function waitForReport(fixture: Fixture, expected: string): Promise<boolean> {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    const list = reports[fixture]
    if (list[list.length - 1] === expected) return true
    await sleep(100)
  }
  return false
}

async function waitForStatus(connection: CdpConnection): Promise<string> {
  let statusRaw = ''
  for (let attempt = 0; attempt < 100; attempt += 1) {
    statusRaw = String(
      (await evaluate(connection, `(async () => JSON.stringify(await chrome.runtime.sendMessage({ type: 'GET_STATUS' })))()`)) ?? '',
    )
    const state = (JSON.parse(statusRaw || '{}') as { state?: string }).state
    if (state && state !== 'running') break
    await sleep(100)
  }
  return statusRaw
}

async function waitForTypedChars(connection: CdpConnection, atLeast: number): Promise<boolean> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const raw = String(
      (await evaluate(connection, `(async () => JSON.stringify(await chrome.runtime.sendMessage({ type: 'GET_STATUS' })))()`)) ?? '',
    )
    try {
      const status = JSON.parse(raw || '{}') as { state?: string; stats?: { charsTyped?: number } }
      if ((status.stats?.charsTyped ?? 0) >= atLeast) return true
      if (status.state && status.state !== 'running') return false
    } catch {
      // status not ready yet
    }
    await sleep(50)
  }
  return false
}

async function runScenario(
  connection: CdpConnection,
  label: string,
  fixture: Fixture,
  tabId: number,
  text: string,
  deliveryMode: 'cdp' | 'iframe',
  errorRate = 0,
  fastMode = false,
): Promise<boolean> {
  await evaluate(
    connection,
    `(async () => { await chrome.tabs.update(${tabId}, { active: true }); })()`,
  )
  await sleep(100)
  const startResponse = await sendStart(connection, tabId, text, deliveryMode, errorRate, fastMode)
  console.log(`[${label}] start:`, startResponse)
  const typed = await waitForReport(fixture, text)
  const statusRaw = await waitForStatus(connection)
  const status = JSON.parse(statusRaw || '{}') as {
    state?: string
    stats?: {
      charsTyped?: number
      mistakesGenerated?: number
      correctionsPerformed?: number
      sessionDuration?: number
      effectiveWpm?: number
    }
  }
  const state = status.state
  const stats = status.stats
  const expectedChars = [...text].length
  const expectMistakes = errorRate > 0 && !fastMode
  const statsOk =
    stats?.charsTyped === expectedChars &&
    (expectMistakes
      ? (stats.mistakesGenerated ?? 0) > 0 && stats.correctionsPerformed === stats.mistakesGenerated
      : stats?.mistakesGenerated === 0 && stats?.correctionsPerformed === 0)
  const fastSpeedOk = !fastMode || (stats?.effectiveWpm ?? 0) > 150
  if (fastMode) {
    const duration = stats?.sessionDuration ?? 0
    console.log(
      `[${label}] benchmark: ${duration.toFixed(0)} ms, ${(stats?.effectiveWpm ?? 0).toFixed(0)} wpm, ` +
        `${(duration / expectedChars).toFixed(2)} ms/char`,
    )
  }
  const list = reports[fixture]
  console.log(`[${label}] expected:`, JSON.stringify(text))
  console.log(`[${label}] actual  :`, JSON.stringify(list[list.length - 1] ?? ''))
  console.log(`[${label}] status  :`, statusRaw)
  const passed = typed && state === 'done' && statsOk && fastSpeedOk
  console.log(`[${label}] ${passed ? 'PASS' : 'FAIL'}`)
  await sleep(150)
  return passed
}

async function waitForTermsNotice(connection: CdpConnection): Promise<boolean> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const visible = Boolean(
        (await evaluate(connection, `(() => {
          const dialog = document.querySelector('[role="dialog"]');
          if (!dialog) return false;
          const text = dialog.textContent ?? '';
          return (
            text.includes("By clicking 'I Agree' below the user accepts these terms") &&
            text.includes('End User License Agreement (EULA)') &&
            text.includes('Privacy Policy') &&
            text.includes('Website Disclaimer') &&
            text.includes('licensing terms')
          );
        })()`)) ?? false,
      )
      if (visible) return true
    } catch {
      // popup is between navigations
    }
    await sleep(100)
  }
  return false
}

async function dismissTermsNotice(connection: CdpConnection): Promise<boolean> {
  const result = await evaluate(connection, `(async () => {
    const button = Array.from(document.querySelectorAll('button')).find((candidate) => candidate.textContent?.trim() === 'I Agree');
    if (!button) return false;
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    return !document.querySelector('[role="dialog"]');
  })()`)
  return Boolean(result)
}

async function checkPopupControls(connection: CdpConnection): Promise<boolean> {
  const raw = String(
    (await evaluate(connection, `(() => {
      const typos = document.querySelector('input#typos');
      const button = (label) => Array.from(document.querySelectorAll('button')).find((candidate) => candidate.textContent?.trim() === label);
      const start = button('Start typing');
      const stop = button('Stop');
      return JSON.stringify({
        typosRange: Boolean(typos && typos.type === 'range'),
        typosMin: typos?.min ?? '',
        typosMax: typos?.max ?? '',
        typosStep: typos?.step ?? '',
        startColor: start ? getComputedStyle(start).backgroundColor : '',
        stopColor: stop ? getComputedStyle(stop).backgroundColor : '',
        fastModeToggle: Boolean(document.querySelector('input#fastMode[type="checkbox"]')),
        killSwitchText: document.body.innerText.includes('Alt+Shift+X'),
      });
    })()`)) ?? '',
  )
  const controls = JSON.parse(raw || '{}') as {
    typosRange?: boolean
    typosMin?: string
    typosMax?: string
    typosStep?: string
    startColor?: string
    stopColor?: string
    fastModeToggle?: boolean
    killSwitchText?: boolean
  }
  const ok =
    controls.typosRange === true &&
    controls.typosMin === '0' &&
    Number(controls.typosMax) > 5 &&
    controls.typosStep !== '' &&
    controls.startColor === 'rgb(52, 211, 153)' &&
    controls.stopColor === 'rgb(220, 38, 38)' &&
    controls.fastModeToggle === true &&
    controls.killSwitchText === true
  console.log('[popup controls]', raw, ok ? 'PASS' : 'FAIL')
  return ok
}

async function checkWpmInputs(connection: CdpConnection): Promise<boolean> {
  const readField = async (selector: string): Promise<string> =>
    String(
      (await evaluate(connection, `document.querySelector(${JSON.stringify(selector)})?.value ?? ''`)) ?? '',
    )
  const clearField = async (selector: string): Promise<string> => {
    await evaluate(
      connection,
      `(() => {
        const input = document.querySelector(${JSON.stringify(selector)});
        if (!input) return;
        input.focus();
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, '');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`,
    )
    await sleep(50)
    return readField(selector)
  }
  const typeDigits = async (selector: string, digits: string): Promise<string> => {
    await evaluate(connection, `document.querySelector(${JSON.stringify(selector)})?.focus()`)
    for (const char of digits) {
      await connection.send('Input.dispatchKeyEvent', { type: 'keyDown', key: char, text: char })
      await connection.send('Input.dispatchKeyEvent', { type: 'keyUp', key: char })
      await sleep(15)
    }
    await sleep(100)
    return readField(selector)
  }

  const initialMin = await readField('input#wpmMin')
  const initialMax = await readField('input#wpmMax')
  const clearedMin = await clearField('input#wpmMin')
  const typedMin = await typeDigits('input#wpmMin', '40')
  const clearedMax = await clearField('input#wpmMax')
  const typedMax = await typeDigits('input#wpmMax', '80')
  await sleep(100)
  const storedRaw = String(
    (await evaluate(connection, `(async () => {
      const stored = await chrome.storage.local.get(['typepilot.settings']);
      const settings = stored['typepilot.settings'];
      return JSON.stringify({
        wpmMin: settings?.wpmMin,
        wpmMax: settings?.wpmMax,
        profileId: settings?.profileId,
      });
    })()`)) ?? '',
  )
  const stored = JSON.parse(storedRaw || '{}') as {
    wpmMin?: number
    wpmMax?: number
    profileId?: string
  }
  const result = {
    initialMin,
    initialMax,
    clearedMin,
    typedMin,
    clearedMax,
    typedMax,
    ...stored,
  }
  const ok =
    initialMin === '55' &&
    initialMax === '75' &&
    clearedMin === '' &&
    typedMin === '40' &&
    clearedMax === '' &&
    typedMax === '80' &&
    stored.wpmMin === 40 &&
    stored.wpmMax === 80 &&
    stored.profileId === 'custom'
  console.log('[wpm inputs]', JSON.stringify(result), ok ? 'PASS' : 'FAIL')
  return ok
}

async function smokePracticeView(connection: CdpConnection): Promise<boolean> {
  const openedRaw = String(
    (await evaluate(connection, `(async () => {
      const button = Array.from(document.querySelectorAll('button')).find((candidate) => candidate.textContent?.trim() === 'Practice typing');
      if (!button) return JSON.stringify({ error: 'missing practice button' });
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
      const input = document.querySelector('input[aria-label="Practice typing input"]');
      if (!input) return JSON.stringify({ error: 'missing practice input' });
      const passageEl = input.previousElementSibling;
      const firstSpan = passageEl?.querySelector('span');
      const underline = () => (firstSpan ? getComputedStyle(firstSpan).borderBottomColor : '');
      const autoFocused = document.activeElement === input;
      const focusedUnderline = underline();
      input.blur();
      await new Promise((resolve) => setTimeout(resolve, 50));
      const blurredFocused = document.activeElement === input;
      const blurredUnderline = underline();
      const blurredPlaceholder = input.getAttribute('placeholder') ?? '';
      input.focus();
      await new Promise((resolve) => setTimeout(resolve, 50));
      const refocusedUnderline = underline();
      const bodyText = document.body.innerText;
      return JSON.stringify({
        passage: passageEl?.textContent ?? '',
        noteOk:
          bodyText.includes('Fix every typo with Backspace') &&
          bodyText.includes('correction speed'),
        autoFocused,
        focusedUnderline,
        blurredFocused,
        blurredUnderline,
        blurredPlaceholder,
        refocusedUnderline,
      });
    })()`)) ?? '',
  )
  const opened = JSON.parse(openedRaw || '{}') as {
    passage?: string
    noteOk?: boolean
    autoFocused?: boolean
    focusedUnderline?: string
    blurredFocused?: boolean
    blurredUnderline?: string
    blurredPlaceholder?: string
    refocusedUnderline?: string
  }
  const guidanceOk =
    opened.noteOk === true &&
    opened.autoFocused === true &&
    opened.focusedUnderline === 'rgb(52, 211, 153)' &&
    opened.blurredFocused === false &&
    opened.blurredUnderline !== opened.focusedUnderline &&
    (opened.blurredPlaceholder ?? '').length > 0 &&
    opened.refocusedUnderline === opened.focusedUnderline
  console.log('[practice guidance]', openedRaw, guidanceOk ? 'PASS' : 'FAIL')
  const passage = opened.passage ?? ''
  if (!guidanceOk || !passage) return false
  for (const char of passage) {
    await connection.send('Input.dispatchKeyEvent', { type: 'keyDown', key: char, text: char })
    await connection.send('Input.dispatchKeyEvent', { type: 'keyUp', key: char })
    await sleep(15)
  }
  let savedReady = false
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const status = String(
      (await evaluate(connection, `(async () => {
        const text = document.body.innerText;
        const stored = await chrome.storage.local.get(['typepilot.calibration']);
        const calibration = stored['typepilot.calibration'];
        return JSON.stringify({
          saved: text.includes('Saved. Pick My typing in Profile.'),
          error: text.includes('Could not save calibration'),
          stored: Boolean(calibration),
          charTimings: Object.keys(calibration?.charTimings ?? {}).length,
        });
      })()`)) ?? '',
    )
    const parsed = JSON.parse(status || '{}') as {
      saved?: boolean
      error?: boolean
      stored?: boolean
      charTimings?: number
    }
    if (parsed.error) break
    if (parsed.saved && parsed.stored && parsed.charTimings === 93) {
      savedReady = true
      break
    }
    await sleep(100)
  }
  const raw = String(
    (await evaluate(connection, `(async () => {
      const text = document.body.innerText;
      const stored = await chrome.storage.local.get(['typepilot.calibration']);
      const back = Array.from(document.querySelectorAll('button')).find((candidate) => candidate.textContent?.trim() === 'Back to typing');
      back?.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
      const profile = document.querySelector('select#profile');
      const hasMyTyping = Array.from(profile?.options ?? []).some((option) => option.textContent === 'My typing');
      return JSON.stringify({
        saved: text.includes('Saved. Pick My typing in Profile.'),
        stored: Boolean(stored['typepilot.calibration']),
        charTimings: Object.keys(stored['typepilot.calibration']?.charTimings ?? {}).length,
        hasMyTyping,
      });
    })()`)) ?? '',
  )
  const result = JSON.parse(raw || '{}') as {
    saved?: boolean
    stored?: boolean
    charTimings?: number
    hasMyTyping?: boolean
  }
  const ok =
    savedReady &&
    result.saved === true &&
    result.stored === true &&
    result.charTimings === 93 &&
    result.hasMyTyping === true
  console.log('[practice view]', raw, ok ? 'PASS' : 'FAIL')
  return ok
}

async function checkMyTypingOption(connection: CdpConnection): Promise<boolean> {
  const raw = String(
    (await evaluate(connection, `(() => {
      const profile = document.querySelector('select#profile');
      const hasMyTyping = Array.from(profile?.options ?? []).some((option) => option.textContent === 'My typing');
      return JSON.stringify({ hasMyTyping });
    })()`)) ?? '',
  )
  const result = JSON.parse(raw || '{}') as { hasMyTyping?: boolean }
  const ok = result.hasMyTyping === true
  console.log('[practice reopen]', raw, ok ? 'PASS' : 'FAIL')
  return ok
}

async function runKillSwitchScenario(
  connection: CdpConnection,
  pageConnection: CdpConnection,
  tabId: number,
  text: string,
  mode: 'cdp' | 'iframe',
  eventTarget: 'window' | 'iframe' = 'iframe',
): Promise<boolean> {
  await evaluate(connection, `(async () => { await chrome.tabs.update(${tabId}, { active: true }); })()`)
  await sleep(100)
  const settings = {
    profileId: 'verify',
    wpmMin: 30,
    wpmMax: 30,
    errorRate: 0,
    pauseFrequency: 0,
    correctionRate: 1,
    deliveryMode: mode,
  }
  const startRaw = String(
    (await evaluate(connection, `(async () => JSON.stringify(await chrome.runtime.sendMessage({
      type: 'START_TYPING',
      payload: {
        text: ${JSON.stringify(text)},
        settings: ${JSON.stringify(settings)},
        tabId: ${tabId},
        deliveryMode: ${JSON.stringify(mode)},
      },
    })))()`)) ?? '',
  )
  await waitForTypedChars(connection, 1)
  const pageResult = String(
    (await evaluate(pageConnection, `(() => {
      const frame = document.querySelector('iframe.docs-texteventtarget-iframe');
      const frameWindow = frame?.contentWindow ?? null;
      const target = ${JSON.stringify(eventTarget)} === 'iframe' && frameWindow ? frameWindow : window;
      const EventCtor = target.KeyboardEvent ?? KeyboardEvent;
      const event = new EventCtor('keydown', {
        key: 'X',
        code: 'KeyX',
        altKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      return JSON.stringify({
        prevented: event.defaultPrevented,
        target: target === window ? 'window' : 'iframe',
      });
    })()`)) ?? '',
  )
  const page = JSON.parse(pageResult || '{}') as { prevented?: boolean; target?: string }
  const statusRaw = await waitForStatus(connection)
  const status = JSON.parse(statusRaw || '{}') as {
    state?: string
    stats?: { charsTyped?: number }
  }
  const expectedChars = [...text].length
  const typed = status.stats?.charsTyped ?? 0
  const passed =
    startRaw.includes('"ok":true') &&
    page.target === eventTarget &&
    page.prevented === true &&
    status.state === 'stopped' &&
    typed > 0 &&
    typed < expectedChars
  console.log(`[kill switch ${mode} via ${eventTarget}] start :`, startRaw)
  console.log(`[kill switch ${mode} via ${eventTarget}] event :`, pageResult)
  console.log(`[kill switch ${mode} via ${eventTarget}] status:`, statusRaw)
  console.log(`[kill switch ${mode} via ${eventTarget}]`, passed ? 'PASS' : 'FAIL')
  await sleep(150)
  return passed
}

let browser: CdpConnection | undefined
let popup: CdpConnection | undefined
let killPage: CdpConnection | undefined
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
  const typoCdpUrl = `${docsUrl}?case=typo-cdp`
  const typoIframeUrl = `${docsUrl}?case=typo-iframe`
  const fastCdpUrl = `${docsUrl}?case=fast-cdp`
  const fastIframeUrl = `${docsUrl}?case=fast-iframe`
  const killUrl = `${docsUrl}?case=kill`
  await browser.send('Target.createTarget', { url: popupUrl })
  await browser.send('Target.createTarget', { url: docsUrl })
  await browser.send('Target.createTarget', { url: typoCdpUrl })
  await browser.send('Target.createTarget', { url: typoIframeUrl })
  await browser.send('Target.createTarget', { url: fastCdpUrl })
  await browser.send('Target.createTarget', { url: fastIframeUrl })
  await browser.send('Target.createTarget', { url: killUrl })
  let popupTarget: TargetInfo | undefined
  for (let attempt = 0; attempt < 50 && !popupTarget; attempt += 1) {
    popupTarget = (await listTargets(debugPort)).find((target) => target.type === 'page' && target.url === popupUrl)
    if (!popupTarget) await sleep(100)
  }
  if (!popupTarget) throw new Error('Popup target not found')
  popup = await openCdp(popupTarget.webSocketDebuggerUrl)

  if (!(await waitForTermsNotice(popup)) || !(await dismissTermsNotice(popup))) {
    throw new Error('Terms notice did not appear and close in the popup')
  }
  if (!(await checkPopupControls(popup))) {
    throw new Error('Popup controls did not match expected typo slider, button colors, and kill switch text')
  }
  if (!(await checkWpmInputs(popup))) {
    throw new Error('WPM inputs did not clear and accept replacement values cleanly')
  }
  if (!(await smokePracticeView(popup))) {
    throw new Error('Practice typing view did not record and save calibration')
  }
  await popup.send('Page.reload')
  if (!(await waitForTermsNotice(popup)) || !(await dismissTermsNotice(popup))) {
    throw new Error('Terms notice did not appear again after reopening the popup')
  }
  console.log('[popup notice] PASS')
  if (!(await checkMyTypingOption(popup))) {
    throw new Error('My typing option did not persist after reopening the popup')
  }

  let killTarget: TargetInfo | undefined
  for (let attempt = 0; attempt < 50 && !killTarget; attempt += 1) {
    killTarget = (await listTargets(debugPort)).find((target) => target.type === 'page' && target.url === killUrl)
    if (!killTarget) await sleep(100)
  }
  if (!killTarget) throw new Error('Kill switch fixture target not found')
  killPage = await openCdp(killTarget.webSocketDebuggerUrl)

  let plainTab: { id: number; url?: string } | undefined
  let docsTab: { id: number; url?: string } | undefined
  let typoCdpTab: { id: number; url?: string } | undefined
  let typoIframeTab: { id: number; url?: string } | undefined
  let fastCdpTab: { id: number; url?: string } | undefined
  let fastIframeTab: { id: number; url?: string } | undefined
  let killTab: { id: number; url?: string } | undefined
  let seenTabs = ''
  for (
    let attempt = 0;
    attempt < 100 &&
    !(plainTab && docsTab && typoCdpTab && typoIframeTab && fastCdpTab && fastIframeTab && killTab);
    attempt += 1
  ) {
    seenTabs = String(
      (await evaluate(popup, `(async () => {
        if (typeof chrome === 'undefined' || !chrome.tabs) return '';
        const tabs = await chrome.tabs.query({});
        return JSON.stringify(tabs.map((tab) => ({ id: tab.id, url: tab.url })));
      })()`)) ?? '',
    )
    const tabs = JSON.parse(seenTabs || '[]') as Array<{ id: number; url?: string }>
    plainTab = tabs.find((tab) => (tab.url ?? '').startsWith(pageUrl))
    docsTab = tabs.find((tab) => tab.url === docsUrl)
    typoCdpTab = tabs.find((tab) => tab.url === typoCdpUrl)
    typoIframeTab = tabs.find((tab) => tab.url === typoIframeUrl)
    fastCdpTab = tabs.find((tab) => tab.url === fastCdpUrl)
    fastIframeTab = tabs.find((tab) => tab.url === fastIframeUrl)
    killTab = tabs.find((tab) => tab.url === killUrl)
    if (!(plainTab && docsTab && typoCdpTab && typoIframeTab && fastCdpTab && fastIframeTab && killTab)) {
      await sleep(100)
    }
  }
  if (!plainTab || !docsTab || !typoCdpTab || !typoIframeTab || !fastCdpTab || !fastIframeTab || !killTab) {
    throw new Error(`Test tabs not found: ${seenTabs}`)
  }

  const killText = 'Kill switch test line with enough words to keep typing going. '.repeat(4)
  const results = [
    await runScenario(popup, 'plain CDP', 'plain', plainTab.id, testText, 'cdp'),
    await runScenario(popup, 'docs-like CDP', 'docs', docsTab.id, testText, 'cdp'),
    await runScenario(popup, 'docs-like iframe fallback', 'docs', docsTab.id, iframeText, 'iframe'),
    await runScenario(popup, 'docs-like CDP forced typos', 'typo-cdp', typoCdpTab.id, typoCdpText, 'cdp', 1),
    await runScenario(popup, 'docs-like iframe forced typos', 'typo-iframe', typoIframeTab.id, typoIframeText, 'iframe', 1),
    await runScenario(popup, 'docs-like CDP fast mode', 'fast-cdp', fastCdpTab.id, fastCdpText, 'cdp', 1, true),
    await runScenario(popup, 'docs-like iframe fast mode', 'fast-iframe', fastIframeTab.id, fastIframeText, 'iframe', 1, true),
    await runKillSwitchScenario(popup, killPage, killTab.id, killText, 'cdp', 'window'),
    await runKillSwitchScenario(popup, killPage, killTab.id, killText, 'cdp', 'iframe'),
    await runKillSwitchScenario(popup, killPage, killTab.id, killText, 'iframe', 'iframe'),
  ]
  if (results.includes(false)) failed = true
} catch (error) {
  console.error('ERROR:', error)
  failed = true
} finally {
  killPage?.close()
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
