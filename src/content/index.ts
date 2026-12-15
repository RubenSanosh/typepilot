import type { ExtensionMessage, TypingSettings, TypingStats } from '../types/index.ts'
import { keystrokes } from '../typing/engine.ts'
import { createDocsIframeTarget, type InputTarget } from './inputSimulator.ts'

const DEFAULT_SETTINGS: TypingSettings = {
  profileId: 'default',
  wpmMin: 55,
  wpmMax: 75,
  errorRate: 0,
  pauseFrequency: 0.3,
  correctionRate: 1,
}

let running = false
let stopRequested = false

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function runTyping(
  target: InputTarget,
  text: string,
  settings: TypingSettings,
): Promise<void> {
  const startedAt = performance.now()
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
        chrome.runtime.sendMessage({ type: 'STATS_UPDATE', payload: { stats: stats() } })
      }
    }
    if (!stopRequested && charsTyped > 0) wordsTyped += 1
    chrome.runtime.sendMessage({ type: 'STATS_UPDATE', payload: { stats: stats() } })
  } finally {
    running = false
    stopRequested = false
  }
}

chrome.runtime.onMessage.addListener((rawMessage, _sender, sendResponse) => {
  const message = rawMessage as ExtensionMessage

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
  void runTyping(target, text, message.payload?.settings ?? DEFAULT_SETTINGS)
  sendResponse({ ok: true })
})
