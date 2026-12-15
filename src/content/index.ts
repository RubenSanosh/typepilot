import type { ExtensionMessage, TypingSettings, TypingStats } from '../types/index.ts'
import { keystrokes } from '../typing/engine.ts'
import { DEFAULT_SETTINGS, normalizeSettings } from '../profiles/index.ts'
import { createDocsIframeTarget, type InputTarget } from './inputSimulator.ts'

let running = false
let stopRequested = false

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function post(message: ExtensionMessage): void {
  chrome.runtime.sendMessage(message).catch(() => {
    // background or popup is not listening
  })
}

async function runTyping(
  target: InputTarget,
  text: string,
  settings: TypingSettings,
): Promise<void> {
  const startedAt = performance.now()
  const totalChars = [...text].length
  let charsTyped = 0
  let wordsTyped = 0

  const stats = (): TypingStats => {
    const sessionDuration = performance.now() - startedAt
    const minutes = sessionDuration / 60_000
    return {
      sessionDuration,
      charsTyped,
      wordsTyped,
      mistakesGenerated: 0,
      correctionsPerformed: 0,
      effectiveWpm: minutes > 0 ? charsTyped / 5 / minutes : 0,
    }
  }

  try {
    for (const stroke of keystrokes(text, settings)) {
      if (stopRequested) break
      await sleep(stroke.delayMs)
      if (stopRequested) break
      target.press(stroke)
      charsTyped += 1
      if (stroke.char === ' ') wordsTyped += 1
      if (charsTyped % 25 === 0) {
        post({ type: 'STATS_UPDATE', payload: { stats: stats(), totalChars } })
      }
    }
    if (!stopRequested && charsTyped > 0) wordsTyped += 1
    const finalStats = stats()
    post({ type: 'STATS_UPDATE', payload: { stats: finalStats, totalChars } })
    post({
      type: 'TYPING_STATE',
      payload: {
        state: stopRequested ? 'stopped' : 'done',
        message: stopRequested ? 'Stopped' : `Typed ${charsTyped} characters`,
        totalChars,
        deliveryMode: 'iframe',
        stats: finalStats,
      },
    })
  } catch (error) {
    const finalStats = stats()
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
