import type { MistakeType, TypingSettings } from '../types/index.ts'
import {
  expectedKeystrokeDelay,
  expectedPauseBefore,
  intervalForWpm,
  keystrokeDelay,
  pauseBefore,
  sampleWpm,
  type Rng,
} from './delays.ts'
import { chooseMistake } from './mistakes.ts'
import { expectedNoticeMs, planCorrection } from './corrections.ts'

const UNSHIFTED = "`1234567890-=[]\\;',./"
const SHIFTED = '~!@#$%^&*()_+{}|:"<>?'
const MISTAKE_TARGET = /^[A-Za-z0-9]$/
const MAX_BASE_WPM = 400
// Empirical extra strokes per mistake (wrong chars, backspaces, and retyped chars).
const MISTAKE_EXTRA_STROKES = 4.1

export interface Keystroke {
  char: string
  key: string
  code?: string
  shift: boolean
  delayMs: number
  index: number
  role?: 'text' | 'mistake' | 'correction'
  mistakeType?: MistakeType
}

export interface TypingPlanOptions {
  random?: Rng
  wpm?: number
}

function aimWpm(settings: TypingSettings, targetWpm: number): number {
  const lo = Math.min(settings.wpmMin, settings.wpmMax)
  const hi = Math.max(settings.wpmMin, settings.wpmMax)
  // Aim slightly above the sampled target so natural jitter rarely lands under the minimum.
  return Math.min(hi, targetWpm + (hi - lo) * 0.15)
}

function compensatedWpm(text: string, settings: TypingSettings, targetWpm: number): number {
  if (!(targetWpm > 0) || text.length === 0) return targetWpm

  const noticeMs = expectedNoticeMs(settings.correctionRate)
  let totalSlow = 0
  let totalFast = 0
  let chars = 0
  let eligible = 0
  let prev: string | null = null
  let offset = 0
  let strokeIndex = 0

  while (offset < text.length) {
    const codePoint = text.codePointAt(offset)
    if (codePoint === undefined) break
    const char = String.fromCodePoint(codePoint)
    if (char !== '\r') {
      const pause = expectedPauseBefore(prev, settings.pauseFrequency)
      totalSlow += expectedKeystrokeDelay(prev, char, 60, settings.charTimings) + pause
      totalFast += expectedKeystrokeDelay(prev, char, 120, settings.charTimings) + pause
      chars += 1
      if (strokeIndex > 0 && offset + char.length < text.length && MISTAKE_TARGET.test(char)) {
        eligible += 1
      }
      prev = char
      strokeIndex += 1
    }
    offset += char.length
  }
  if (chars === 0) return targetWpm

  const errorRate = Math.min(1, Math.max(0, settings.errorRate))
  if (errorRate > 0) {
    const paid = eligible * errorRate
    totalSlow += paid * (MISTAKE_EXTRA_STROKES * intervalForWpm(60) + noticeMs)
    totalFast += paid * (MISTAKE_EXTRA_STROKES * intervalForWpm(120) + noticeMs)
  }

  const meanSlow = totalSlow / chars
  const meanFast = totalFast / chars
  const slope = (meanSlow - meanFast) * 120
  const constant = meanSlow - slope / 60
  const remaining = intervalForWpm(targetWpm) - constant
  if (!(slope > 0)) return targetWpm
  if (remaining <= 0) return MAX_BASE_WPM
  return Math.min(MAX_BASE_WPM, Math.max(1, slope / remaining))
}

function* fastKeystrokes(text: string): Generator<Keystroke> {
  let index = 0
  let offset = 0

  while (offset < text.length) {
    const codePoint = text.codePointAt(offset)
    if (codePoint === undefined) break
    const char = String.fromCodePoint(codePoint)
    offset += char.length
    if (char === '\r') continue

    const stroke = toKeystroke(char, index)
    stroke.role = 'text'
    stroke.delayMs = 0
    yield stroke
    index += 1
  }
}

export function* keystrokes(
  text: string,
  settings: TypingSettings,
  options: TypingPlanOptions = {},
): Generator<Keystroke> {
  if (settings.fastMode) {
    yield* fastKeystrokes(text)
    return
  }

  const random = options.random ?? Math.random
  const targetWpm = options.wpm ?? sampleWpm(settings, random)
  const wpm =
    options.wpm !== undefined
      ? options.wpm
      : compensatedWpm(text, settings, aimWpm(settings, targetWpm))

  let prev: string | null = null
  let index = 0
  let offset = 0

  while (offset < text.length) {
    const codePoint = text.codePointAt(offset)
    if (codePoint === undefined) break
    const char = String.fromCodePoint(codePoint)

    if (char === '\r') {
      offset += char.length
      continue
    }

    if (settings.errorRate > 0) {
      const mistake = chooseMistake(text, offset, settings.errorRate, random)
      if (mistake) {
        for (const wrongChar of mistake.wrong) {
          const stroke = toKeystroke(wrongChar, index)
          stroke.role = 'mistake'
          stroke.mistakeType = mistake.type
          stroke.delayMs =
            keystrokeDelay(prev, wrongChar, wpm, random, settings.charTimings) +
            pauseBefore(prev, settings.pauseFrequency, random)
          yield stroke
          prev = wrongChar
        }

        const correction = planCorrection(mistake, settings.correctionRate, random)
        for (let i = 0; i < correction.backspaces; i += 1) {
          const stroke = toKeystroke('\b', index)
          stroke.role = 'correction'
          stroke.delayMs =
            keystrokeDelay(prev, '\b', wpm, random, settings.charTimings) +
            (i === 0 ? correction.noticeMs : 0)
          yield stroke
          prev = '\b'
        }

        for (let i = 0; i < correction.retype.length; i += 1) {
          const retypeChar = correction.retype[i]
          const stroke = toKeystroke(retypeChar, index + i)
          stroke.role = 'correction'
          stroke.delayMs = keystrokeDelay(prev, retypeChar, wpm, random, settings.charTimings)
          yield stroke
          prev = retypeChar
        }

        index += correction.retype.length
        offset += mistake.consumed
        continue
      }
    }

    const stroke = toKeystroke(char, index)
    stroke.role = 'text'
    stroke.delayMs =
      keystrokeDelay(prev, char, wpm, random, settings.charTimings) +
      pauseBefore(prev, settings.pauseFrequency, random)

    yield stroke

    prev = char
    index += 1
    offset += char.length
  }
}

export function planTyping(
  text: string,
  settings: TypingSettings,
  options: TypingPlanOptions = {},
): Keystroke[] {
  return [...keystrokes(text, settings, options)]
}

export function toKeystroke(char: string, index: number): Keystroke {
  if (char === '\n') return { char, key: 'Enter', code: 'Enter', shift: false, delayMs: 0, index }
  if (char === '\t') return { char, key: 'Tab', code: 'Tab', shift: false, delayMs: 0, index }
  if (char === '\b') {
    return { char, key: 'Backspace', code: 'Backspace', shift: false, delayMs: 0, index }
  }
  if (/^[a-z]$/.test(char)) {
    return { char, key: char, code: `Key${char.toUpperCase()}`, shift: false, delayMs: 0, index }
  }
  if (/^[A-Z]$/.test(char)) {
    return { char, key: char.toLowerCase(), code: `Key${char}`, shift: true, delayMs: 0, index }
  }
  if (/^[0-9]$/.test(char)) {
    return { char, key: char, code: `Digit${char}`, shift: false, delayMs: 0, index }
  }

  const shiftedAt = SHIFTED.indexOf(char)
  if (shiftedAt !== -1) {
    return { char, key: UNSHIFTED[shiftedAt], shift: true, delayMs: 0, index }
  }
  if (UNSHIFTED.includes(char)) {
    return { char, key: char, shift: false, delayMs: 0, index }
  }
  // Accents, emoji, CJK: no key event can produce these.
  return { char, key: char, shift: false, delayMs: 0, index }
}
