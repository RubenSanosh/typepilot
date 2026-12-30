import type {
  DeliveryMode,
  ExtensionMessage,
  StartTypingResponse,
  StatusResponse,
  TypingSettings,
  TypingState,
  TypingStats,
} from '../types/index.ts'
import { keystrokes } from '../typing/engine.ts'
import { createStrokeCounter, type StrokeCounts } from '../typing/strokeStats.ts'
import { DEFAULT_SETTINGS, normalizeSettings } from '../profiles/index.ts'
import { actionsForStroke, type CdpInputAction } from './cdpKeyboard.ts'

interface RunState {
  tabId: number
  mode: 'cdp' | 'iframe'
  totalChars: number
  stopRequested: boolean
  finished: boolean
  attached: boolean
  errorMessage?: string
}

let activeRun: RunState | null = null
let lastStatus: StatusResponse = { state: 'idle' }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const FAST_CDP_WINDOW = 64

function broadcast(message: ExtensionMessage): void {
  chrome.runtime.sendMessage(message).catch(() => {
    // no popup listening
  })
}

function setStatus(status: StatusResponse, broadcastState = true): void {
  lastStatus = status
  if (!broadcastState) return
  broadcast({
    type: 'TYPING_STATE',
    payload: {
      state: status.state,
      message: status.message,
      totalChars: status.totalChars,
      deliveryMode: status.deliveryMode,
      stats: status.stats,
    },
  })
}

function computeStats(startedAt: number, counts: StrokeCounts): TypingStats {
  const sessionDuration = performance.now() - startedAt
  const minutes = sessionDuration / 60_000
  return {
    sessionDuration,
    charsTyped: counts.charsTyped,
    wordsTyped: counts.wordsTyped,
    mistakesGenerated: counts.mistakesGenerated,
    correctionsPerformed: counts.correctionsPerformed,
    effectiveWpm: minutes > 0 ? counts.charsTyped / 5 / minutes : 0,
  }
}

const FOCUS_EXPRESSION = `(() => {
  try { window.focus(); } catch {}
  try {
    const frame = document.querySelector('iframe.docs-texteventtarget-iframe');
    if (frame && frame.contentDocument) {
      const doc = frame.contentDocument;
      const active = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
      const el = active || doc.querySelector('[contenteditable="true"], textarea, input') || doc.body;
      if (el) {
        try { frame.contentWindow.focus(); } catch {}
        el.focus({ preventScroll: true });
        return true;
      }
    }
  } catch {}
  try {
    const editable = document.querySelector('[contenteditable="true"]');
    if (editable) { editable.focus({ preventScroll: true }); return true; }
  } catch {}
  return false;
})()`

async function focusDocument(tabId: number): Promise<boolean> {
  try {
    const result = (await chrome.debugger.sendCommand({ tabId }, 'Runtime.evaluate', {
      expression: FOCUS_EXPRESSION,
      returnByValue: true,
      awaitPromise: true,
    })) as { result?: { value?: unknown } }
    return result?.result?.value === true
  } catch {
    return false
  }
}

async function activateTab(tabId: number): Promise<void> {
  try {
    const tab = await chrome.tabs.get(tabId)
    await chrome.tabs.update(tabId, { active: true })
    if (typeof tab.windowId === 'number') {
      await chrome.windows.update(tab.windowId, { focused: true })
    }
  } catch {
    // focusDocument can still succeed if activation is unavailable
  }
}

async function attachDebugger(tabId: number): Promise<boolean> {
  try {
    await chrome.debugger.attach({ tabId }, '1.3')
    return true
  } catch {
    return false
  }
}

async function dispatchInput(tabId: number, action: CdpInputAction): Promise<void> {
  await chrome.debugger.sendCommand({ tabId }, action.method, action.params)
}

async function waitUntil(run: RunState, deadline: number): Promise<void> {
  while (!run.stopRequested) {
    const remaining = deadline - performance.now()
    if (remaining <= 0) break
    await sleep(Math.min(remaining, 50))
  }
}

async function waitUnlessStopped(run: RunState, durationMs: number): Promise<void> {
  await waitUntil(run, performance.now() + durationMs)
}

async function runCdp(
  run: RunState,
  text: string,
  settings: TypingSettings,
): Promise<void> {
  let startedAt = performance.now()
  const counter = createStrokeCounter()
  let broadcastAt = 0
  let plannedAt: number | null = null
  const fast = settings.fastMode
  const pending: Promise<void>[] = []
  let dispatchError: unknown = null

  try {
    await activateTab(run.tabId)
    const focused = await focusDocument(run.tabId)
    if (!focused) {
      throw new Error('Could not find the Google Doc editor. Click inside the document and try again.')
    }

    // Let the page settle after focusing the hidden input target.
    await waitUnlessStopped(run, 150)

    for (const stroke of keystrokes(text, settings)) {
      if (plannedAt === null) {
        startedAt = performance.now()
        plannedAt = startedAt
      }
      plannedAt += stroke.delayMs
      if (run.stopRequested) break
      if (!fast) {
        await waitUntil(run, plannedAt)
        if (run.stopRequested) break
      }

      for (const action of actionsForStroke(stroke)) {
        if (!fast) {
          await dispatchInput(run.tabId, action)
          continue
        }
        pending.push(
          dispatchInput(run.tabId, action).catch((error: unknown) => {
            if (dispatchError === null) dispatchError = error
          }),
        )
        if (pending.length >= FAST_CDP_WINDOW) await pending.shift()
      }
      if (fast && dispatchError !== null) break

      const counts = counter.record(stroke)
      if (counts.charsTyped >= broadcastAt + 25) {
        broadcastAt = counts.charsTyped
        const stats = computeStats(startedAt, counts)
        lastStatus = { ...lastStatus, stats }
        broadcast({ type: 'STATS_UPDATE', payload: { stats, totalChars: run.totalChars } })
      }
    }

    if (fast) {
      await Promise.all(pending)
      if (dispatchError !== null) throw dispatchError
    }

    const finalCounts = counter.finish(!run.stopRequested)
    const stats = computeStats(startedAt, finalCounts)
    broadcast({ type: 'STATS_UPDATE', payload: { stats, totalChars: run.totalChars } })

    if (run.errorMessage) {
      setStatus({
        state: 'error',
        message: run.errorMessage,
        totalChars: run.totalChars,
        deliveryMode: 'cdp',
        stats,
      })
    } else {
      const state: TypingState = run.stopRequested ? 'stopped' : 'done'
      setStatus({
        state,
        message: run.stopRequested ? 'Stopped' : `Typed ${finalCounts.charsTyped} characters`,
        totalChars: run.totalChars,
        deliveryMode: 'cdp',
        stats,
      })
    }
  } catch (error) {
    const stats = computeStats(startedAt, counter.counts())
    const message = error instanceof Error ? error.message : 'Typing failed'
    setStatus({
      state: 'error',
      message,
      totalChars: run.totalChars,
      deliveryMode: 'cdp',
      stats,
    })
  } finally {
    run.finished = true
    if (run.attached) {
      run.attached = false
      try {
        await chrome.debugger.detach({ tabId: run.tabId })
      } catch {
        // tab may already be closed
      }
    }
    if (activeRun === run) activeRun = null
  }
}

async function startTyping(message: ExtensionMessage): Promise<StartTypingResponse> {
  if (activeRun) return { ok: false, error: 'TypePilot is already typing.' }

  const tabId = message.payload?.tabId
  const text = message.payload?.text ?? ''
  if (typeof tabId !== 'number') return { ok: false, error: 'No active tab.' }
  if (!text) return { ok: false, error: 'Nothing to type.' }

  let tab: ChromeTab
  try {
    tab = await chrome.tabs.get(tabId)
  } catch {
    return { ok: false, error: 'Tab not found.' }
  }
  if (!(tab.url ?? '').startsWith('https://docs.google.com/document/')) {
    return { ok: false, error: 'Open a Google Doc first.' }
  }

  const settings = normalizeSettings(message.payload?.settings ?? DEFAULT_SETTINGS)
  const requestedMode: DeliveryMode =
    message.payload?.deliveryMode ?? settings.deliveryMode ?? 'auto'
  const totalChars = [...text].length

  if (requestedMode !== 'iframe') {
    const attached = await attachDebugger(tabId)
    if (attached) {
      const run: RunState = {
        tabId,
        mode: 'cdp',
        totalChars,
        stopRequested: false,
        finished: false,
        attached: true,
      }
      activeRun = run
      setStatus({ state: 'running', totalChars, deliveryMode: 'cdp' })
      void runCdp(run, text, settings)
      return { ok: true, deliveryMode: 'cdp' }
    }
    if (requestedMode === 'cdp') {
      return {
        ok: false,
        error: 'Could not attach the DevTools protocol. Close DevTools for this tab and try again.',
      }
    }
  }

  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      type: 'START_TYPING',
      payload: { text, settings },
    })) as { ok?: boolean } | undefined
    if (!response?.ok) {
      return { ok: false, error: 'Open a Google Doc and click inside the document first.' }
    }
  } catch {
    return { ok: false, error: 'Open a Google Doc and click inside the document first.' }
  }

  activeRun = {
    tabId,
    mode: 'iframe',
    totalChars,
    stopRequested: false,
    finished: false,
    attached: false,
  }
  return { ok: true, deliveryMode: 'iframe' }
}

function stopTyping(): void {
  const run = activeRun
  if (!run) return
  run.stopRequested = true
  if (run.mode === 'iframe') {
    chrome.tabs.sendMessage(run.tabId, { type: 'STOP_TYPING' }).catch(() => {})
  }
}

function forwardStopToActiveTab(): void {
  chrome.tabs
    .query({ active: true, currentWindow: true })
    .then(([tab]) => {
      if (typeof tab?.id === 'number') {
        return chrome.tabs.sendMessage(tab.id, { type: 'STOP_TYPING' }).catch(() => {})
      }
    })
    .catch(() => {})
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'stop-typing') return
  stopTyping()
  if (typeof tab?.id === 'number') {
    chrome.tabs.sendMessage(tab.id, { type: 'STOP_TYPING' }).catch(() => {})
  } else {
    forwardStopToActiveTab()
  }
})

chrome.debugger.onDetach.addListener((source, reason) => {
  const run = activeRun
  if (!run || run.mode !== 'cdp' || source.tabId !== run.tabId) return
  if (run.finished) return
  run.attached = false
  run.stopRequested = true
  run.errorMessage = `Debugger detached (${reason}). Typing stopped.`
})

chrome.runtime.onMessage.addListener((rawMessage, _sender, sendResponse) => {
  const message = rawMessage as ExtensionMessage

  if (message.type === 'TYPING_STATE') {
    const payload = message.payload
    const state = payload?.state
    if (state) {
      lastStatus = {
        state,
        message: payload?.message,
        totalChars: payload?.totalChars,
        deliveryMode: payload?.deliveryMode,
        stats: payload?.stats,
      }
    }
    if (activeRun?.mode === 'iframe' && (state === 'done' || state === 'stopped' || state === 'error')) {
      activeRun = null
    }
    return
  }

  if (message.type === 'STATS_UPDATE') {
    if (message.payload?.stats && activeRun?.mode === 'iframe') {
      lastStatus = {
        ...lastStatus,
        stats: message.payload.stats,
        totalChars: message.payload.totalChars ?? lastStatus.totalChars,
      }
    }
    return
  }

  if (message.type === 'STOP_TYPING') {
    stopTyping()
    forwardStopToActiveTab()
    sendResponse({ ok: true })
    return
  }

  if (message.type === 'GET_STATUS') {
    sendResponse(lastStatus)
    return
  }

  if (message.type === 'START_TYPING') {
    void startTyping(message).then(sendResponse)
    return true
  }
})
