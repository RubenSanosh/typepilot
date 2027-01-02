import type { ExtensionMessage, TypingSettings, TypingStats } from '../types/index.ts'
import { keystrokes } from '../typing/engine.ts'
import { createStrokeCounter, type StrokeCounts } from '../typing/strokeStats.ts'
import { DEFAULT_SETTINGS, normalizeSettings } from '../profiles/index.ts'
import { createDocsIframeTarget, type InputTarget } from './inputSimulator.ts'
import { isKillSwitchEvent } from './killSwitch.ts'

let running = false
let stopRequested = false

const IFRAME_SELECTOR = 'iframe.docs-texteventtarget-iframe'
const killSwitchTargets = new WeakSet<Window>()

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function handleKillSwitch(event: KeyboardEvent): void {
  if (!isKillSwitchEvent(event)) return
  event.preventDefault()
  event.stopPropagation()
  stopRequested = true
  post({ type: 'STOP_TYPING' })
}

function attachKillSwitch(target: Window): void {
  if (killSwitchTargets.has(target)) return
  try {
    target.addEventListener('keydown', handleKillSwitch, true)
    killSwitchTargets.add(target)
  } catch {
    // cross-origin frames cannot receive listeners from this world
  }
}

function attachDocsFrameKillSwitch(): void {
  try {
    const frame = document.querySelector<HTMLIFrameElement>(IFRAME_SELECTOR)
    const win = frame?.contentWindow
    if (win) attachKillSwitch(win)
  } catch {
    // frame may be mid-navigation
  }
}

async function waitUntil(deadline: number): Promise<void> {
  while (!stopRequested) {
    attachDocsFrameKillSwitch()
    const remaining = deadline - performance.now()
    if (remaining <= 0) break
    await sleep(Math.min(remaining, 50))
  }
}

function post(message: ExtensionMessage): void {
  chrome.runtime.sendMessage(message).catch(() => {
    // background or popup is not listening
  })
}

attachKillSwitch(window)
attachDocsFrameKillSwitch()
new MutationObserver(attachDocsFrameKillSwitch).observe(document.documentElement, {
  childList: true,
  subtree: true,
})

async function runTyping(
  target: InputTarget,
  text: string,
  settings: TypingSettings,
): Promise<void> {
  let startedAt = performance.now()
  const totalChars = [...text].length
  const counter = createStrokeCounter()
  let broadcastAt = 0
  let plannedAt: number | null = null
  attachDocsFrameKillSwitch()

  const stats = (counts: StrokeCounts): TypingStats => {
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

  try {
    for (const stroke of keystrokes(text, settings)) {
      if (plannedAt === null) {
        startedAt = performance.now()
        plannedAt = startedAt
      }
      plannedAt += stroke.delayMs
      if (stopRequested) break
      await waitUntil(plannedAt)
      if (stopRequested) break
      target.press(stroke)
      const counts = counter.record(stroke)
      if (counts.charsTyped >= broadcastAt + 25) {
        broadcastAt = counts.charsTyped
        post({ type: 'STATS_UPDATE', payload: { stats: stats(counts), totalChars } })
      }
    }
    const finalCounts = counter.finish(!stopRequested)
    const finalStats = stats(finalCounts)
    post({ type: 'STATS_UPDATE', payload: { stats: finalStats, totalChars } })
    post({
      type: 'TYPING_STATE',
      payload: {
        state: stopRequested ? 'stopped' : 'done',
        message: stopRequested ? 'Stopped' : `Typed ${finalCounts.charsTyped} characters`,
        totalChars,
        deliveryMode: 'iframe',
        stats: finalStats,
      },
    })
  } catch (error) {
    const finalStats = stats(counter.counts())
    post({
      type: 'TYPING_STATE',
      payload: {
        state: 'error',
        message: error instanceof Error ? error.message : 'Typing failed',
        totalChars,
        deliveryMode: 'iframe',
        stats: finalStats,
      },
    })
  } finally {
    running = false
    stopRequested = false
  }
}

chrome.runtime.onMessage.addListener((rawMessage, _sender, sendResponse) => {
  const message = rawMessage as ExtensionMessage

  if (message.type === 'PING') {
    sendResponse({ ok: true })
    return
  }

  if (message.type === 'STOP_TYPING') {
    stopRequested = true
    sendResponse({ ok: true })
    return
  }

  if (message.type !== 'START_TYPING' || running) {
    sendResponse({ ok: false })
    return
  }

  const text = message.payload?.text ?? ''
  const target = text ? createDocsIframeTarget() : null
  if (!target) {
    sendResponse({ ok: false })
    return
  }

  running = true
  stopRequested = false
  const settings = normalizeSettings(message.payload?.settings ?? DEFAULT_SETTINGS)
  const totalChars = [...text].length
  post({
    type: 'TYPING_STATE',
    payload: { state: 'running', totalChars, deliveryMode: 'iframe' },
  })
  void runTyping(target, text, settings)
  sendResponse({ ok: true })
})
