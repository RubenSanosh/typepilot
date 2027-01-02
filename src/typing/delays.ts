import { timingForChar, type CharTimings } from './charTimings.ts'

const MS_PER_MINUTE = 60_000
const CHARS_PER_WORD = 5

// Keystroke intervals are right-skewed: mostly quick taps, a few slow ones.
const SIGMA = 0.42
const MIN_INTERVAL = 8
const MAX_INTERVAL = 1500
const NEWLINE_PAUSE_MIN = 900
const NEWLINE_PAUSE_SPAN = 1700
const THINKING_PAUSE_MEAN = 0.06 * 3500 + 0.19 * 1350 + 0.75 * 575
const SENTENCE_PAUSE_MEAN = 390
const SOFT_BREAK_PAUSE_MEAN = 170

const FAST_DIGRAPHS = new Set([
  'th', 'he', 'in', 'er', 'an', 're', 'on', 'at', 'en', 'nd', 'ti', 'es', 'or',
  'te', 'of', 'ed', 'is', 'it', 'al', 'ar', 'st', 'to', 'nt', 'ng', 'se', 'ha',
  'as', 'ou', 'io', 'le', 've', 'co', 'me', 'de',
])

const SLOW_DIGRAPHS = new Set([
  'br', 'gr', 'pr', 'bl', 'cl', 'fl', 'cr', 'dr', 'tr', 'pl', 'sp', 'sc', 'sk',
  'sm', 'sn', 'sw', 'tw', 'dw', 'qu', 'wh', 'wr', 'kn', 'gn', 'ph', 'gh', 'ck',
  'mp', 'nk', 'xt',
])

const RARE_LETTERS = 'qzjxvk'
const SHIFTED_SYMBOLS = '~!@#$%^&*()_+{}|:"<>?'
const SYMBOL = /[^\p{L}\p{N}\s]/u
const EMOJI = /\p{Extended_Pictographic}/u
const SENTENCE_END = '.!?'
const SOFT_BREAK = ',;:'

export type Rng = () => number

export function intervalForWpm(wpm: number): number {
  const safeWpm = Math.max(1, wpm)
  return MS_PER_MINUTE / (safeWpm * CHARS_PER_WORD)
}

export function gaussian(random: Rng = Math.random): number {
  let u = 0
  while (u === 0) u = random()
  const v = random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

export function sampleWpm(
  settings: { wpmMin: number; wpmMax: number },
  random: Rng = Math.random,
): number {
  const lo = Math.min(settings.wpmMin, settings.wpmMax)
  const hi = Math.max(settings.wpmMin, settings.wpmMax)
  return lo + random() * (hi - lo)
}

function medianBeforeJitter(
  prev: string | null,
  next: string,
  wpm: number,
  random: Rng,
): number {
  let median = intervalForWpm(wpm)

  if (prev !== null) {
    const pair = (prev + next).toLowerCase()
    if (prev === ' ') {
      median *= 1.3
    } else if (next === ' ') {
      median *= 0.85
    } else if (prev === next) {
      median *= 0.78
    } else if (FAST_DIGRAPHS.has(pair)) {
      median *= 0.82
    } else if (SLOW_DIGRAPHS.has(pair)) {
      median *= 1.25
    }
  }

  if (/[A-Z]/.test(next)) median += 12 + random() * 22
  if (SYMBOL.test(next) && !EMOJI.test(next)) {
    median += SHIFTED_SYMBOLS.includes(next) ? 65 + random() * 75 : 25 + random() * 35
  }
  if (EMOJI.test(next)) median += 180 + random() * 320
  if (RARE_LETTERS.includes(next.toLowerCase())) median *= 1.12

  return median
}

export function expectedKeystrokeDelay(
  prev: string | null,
  next: string,
  wpm: number,
  charTimings?: CharTimings,
): number {
  const timing = timingForChar(charTimings, next)
  if (timing) return (timing.minMs + timing.maxMs) / 2
  return medianBeforeJitter(prev, next, wpm, () => 0.5)
}

export function keystrokeDelay(
  prev: string | null,
  next: string,
  wpm: number,
  random: Rng = Math.random,
  charTimings?: CharTimings,
): number {
  const timing = timingForChar(charTimings, next)
  if (timing) {
    return clamp(timing.minMs + random() * (timing.maxMs - timing.minMs), MIN_INTERVAL, MAX_INTERVAL)
  }
  const median = medianBeforeJitter(prev, next, wpm, random)
  // Without the sigma²/2 shift the lognormal mean overshoots and typing runs slow.
  const jitter = Math.exp(SIGMA * gaussian(random) - (SIGMA * SIGMA) / 2)
  return clamp(median * jitter, MIN_INTERVAL, MAX_INTERVAL)
}

export function expectedPauseBefore(prev: string | null, pauseFrequency: number): number {
  if (prev === null) return 0

  let pause = 0
  if (prev === ' ' && pauseFrequency > 0) pause += pauseFrequency * THINKING_PAUSE_MEAN
  if (prev === '\n') pause += NEWLINE_PAUSE_MIN + NEWLINE_PAUSE_SPAN / 2
  if (SENTENCE_END.includes(prev)) pause += SENTENCE_PAUSE_MEAN
  if (SOFT_BREAK.includes(prev)) pause += SOFT_BREAK_PAUSE_MEAN
  return pause
}

export function pauseBefore(
  prev: string | null,
  pauseFrequency: number,
  random: Rng = Math.random,
): number {
  if (prev === null) return 0

  let pause = 0
  if (prev === ' ' && random() < pauseFrequency) pause += thinkingPause(random)
  if (prev === '\n') pause += NEWLINE_PAUSE_MIN + random() * NEWLINE_PAUSE_SPAN
  if (SENTENCE_END.includes(prev)) pause += sentencePause(random)
  if (SOFT_BREAK.includes(prev)) pause += 80 + random() * 180
  return pause
}

export function thinkingPause(random: Rng = Math.random): number {
  const roll = random()
  if (roll < 0.06) return 2000 + random() * 3000
  if (roll < 0.25) return 900 + random() * 900
  return 350 + random() * 450
}

export function sentencePause(random: Rng = Math.random): number {
  return 180 + random() * 420
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
