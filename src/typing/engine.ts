import type { MistakeType, TypingSettings } from '../types/index.ts'
import { keystrokeDelay, pauseBefore, sampleWpm, type Rng } from './delays.ts'
import { chooseMistake } from './mistakes.ts'
import { planCorrection } from './corrections.ts'

const UNSHIFTED = "`1234567890-=[]\\;',./"
const SHIFTED = '~!@#$%^&*()_+{}|:"<>?'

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

export function* keystrokes(
  text: string,
  settings: TypingSettings,
  options: TypingPlanOptions = {},
): Generator<Keystroke> {
  const random = options.random ?? Math.random
  const wpm = options.wpm ?? sampleWpm(settings, random)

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
            keystrokeDelay(prev, wrongChar, wpm, random) +
            pauseBefore(prev, settings.pauseFrequency, random)
          yield stroke
          prev = wrongChar
        }

        const correction = planCorrection(mistake, settings.correctionRate, random)
        for (let i = 0; i < correction.backspaces; i += 1) {
          const stroke = toKeystroke('\b', index)
          stroke.role = 'correction'
          stroke.delayMs =
            keystrokeDelay(prev, '\b', wpm, random) +
            (i === 0 ? correction.noticeMs : 0)
          yield stroke
          prev = '\b'
        }

        for (let i = 0; i < correction.retype.length; i += 1) {
          const retypeChar = correction.retype[i]
          const stroke = toKeystroke(retypeChar, index + i)
          stroke.role = 'correction'
          stroke.delayMs = keystrokeDelay(prev, retypeChar, wpm, random)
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
      keystrokeDelay(prev, char, wpm, random) +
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
