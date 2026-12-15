import type { TypingSettings } from '../types/index.ts'
import { keystrokeDelay, pauseBefore, sampleWpm, type Rng } from './delays.ts'

const UNSHIFTED = "`1234567890-=[]\\;',./"
const SHIFTED = '~!@#$%^&*()_+{}|:"<>?'

export interface Keystroke {
  char: string
  key: string
  code?: string
  shift: boolean
  delayMs: number
  index: number
}

export interface TypingPlanOptions {
  random?: Rng
  wpm?: number
}

export function* keystrokes(
  text: string,
  settings: TypingSettings,
  options: TypingPlanOptions = {},
): Generator<Keystroke> {
  const random = options.random ?? Math.random
  const wpm = options.wpm ?? sampleWpm(settings, random)

  let prev: string | null = null
  let index = 0

  for (const char of text) {
    if (char === '\r') continue

    const stroke = toKeystroke(char, index)
    stroke.delayMs =
      keystrokeDelay(prev, char, wpm, random) +
      pauseBefore(prev, settings.pauseFrequency, random)

    yield stroke

    prev = char
    index += 1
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
