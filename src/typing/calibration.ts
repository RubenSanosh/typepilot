import type { TypingSettings } from '../types/index.ts'
import { CALIBRATED_PROFILE_ID, MAX_WPM, MIN_WPM, settingsFromProfile } from '../profiles/index.ts'
import { normalizeCharTimings, type CharTimings } from './charTimings.ts'

export const CALIBRATION_VERSION = 1 as const
export const MIN_CALIBRATION_SAMPLES = 10
export const PAUSE_THRESHOLD_MS = 1500

export interface CalibrationEvent {
  char: string
  at: number
}

export interface CalibrationProfile {
  version: typeof CALIBRATION_VERSION
  capturedAt: number
  samples: number
  medianIntervalMs: number
  p10IntervalMs: number
  p90IntervalMs: number
  wpmMin: number
  wpmMax: number
  errorRate: number
  pauseFrequency: number
  charTimings: CharTimings
}

export type CalibrationTiming = Pick<
  TypingSettings,
  'wpmMin' | 'wpmMax' | 'errorRate' | 'pauseFrequency' | 'charTimings'
>

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function percentile(sorted: readonly number[], fraction: number): number {
  if (sorted.length === 0) return 0
  const position = (sorted.length - 1) * fraction
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  const weight = position - lower
  return sorted[lower] * (1 - weight) + sorted[upper] * weight
}

export function wpmForIntervalMs(intervalMs: number): number {
  const safe = Math.max(1, intervalMs)
  return 60_000 / (safe * 5)
}

export function buildCalibrationProfile(
  events: readonly CalibrationEvent[],
  capturedAt = 0,
): CalibrationProfile | null {
  const intervals: number[] = []
  const charBounds = new Map<string, { minMs: number; maxMs: number }>()
  let pauses = 0
  let gaps = 0
  let keystrokes = 0
  let backspaces = 0

  for (let i = 0; i < events.length; i += 1) {
    const event = events[i]
    const isBackspace = event.char === '\b' || event.char === 'Backspace'
    if (isBackspace) backspaces += 1
    else keystrokes += 1

    if (i === 0) continue
    const previous = events[i - 1]
    const previousBackspace = previous.char === '\b' || previous.char === 'Backspace'
    const delta = event.at - previous.at
    if (!Number.isFinite(delta) || delta <= 0) continue
    gaps += 1
    if (delta >= PAUSE_THRESHOLD_MS) {
      pauses += 1
      continue
    }
    intervals.push(delta)
    if (isBackspace || previousBackspace) continue
    const bounds = charBounds.get(event.char)
    if (bounds) {
      bounds.minMs = Math.min(bounds.minMs, delta)
      bounds.maxMs = Math.max(bounds.maxMs, delta)
    } else {
      charBounds.set(event.char, { minMs: delta, maxMs: delta })
    }
  }

  if (intervals.length < MIN_CALIBRATION_SAMPLES) return null

  const sorted = [...intervals].sort((a, b) => a - b)
  const medianIntervalMs = percentile(sorted, 0.5)
  const p10IntervalMs = percentile(sorted, 0.1)
  const p90IntervalMs = percentile(sorted, 0.9)

  let wpmMin = clamp(Math.round(wpmForIntervalMs(p90IntervalMs)), MIN_WPM, MAX_WPM)
  let wpmMax = clamp(Math.round(wpmForIntervalMs(p10IntervalMs)), MIN_WPM, MAX_WPM)
  if (wpmMin > wpmMax) [wpmMin, wpmMax] = [wpmMax, wpmMin]

  const charTimings: CharTimings = {}
  for (const [char, bounds] of charBounds) {
    charTimings[char] = {
      minMs: round(bounds.minMs, 1),
      maxMs: round(bounds.maxMs, 1),
    }
  }

  return {
    version: CALIBRATION_VERSION,
    capturedAt,
    samples: intervals.length,
    medianIntervalMs: round(medianIntervalMs, 1),
    p10IntervalMs: round(p10IntervalMs, 1),
    p90IntervalMs: round(p90IntervalMs, 1),
    wpmMin,
    wpmMax,
    errorRate: round(clamp(backspaces / Math.max(1, keystrokes), 0, 1), 3),
    pauseFrequency: round(clamp(pauses / Math.max(1, gaps), 0, 1), 3),
    charTimings,
  }
}

export function calibrationTiming(profile: CalibrationProfile): CalibrationTiming {
  return {
    wpmMin: profile.wpmMin,
    wpmMax: profile.wpmMax,
    errorRate: profile.errorRate,
    pauseFrequency: profile.pauseFrequency,
    charTimings: profile.charTimings,
  }
}

export function applyCalibration(
  settings: TypingSettings,
  profile: CalibrationProfile,
): TypingSettings {
  return {
    ...settings,
    ...calibrationTiming(profile),
    profileId: CALIBRATED_PROFILE_ID,
  }
}

export function resolveCalibrationSettings(
  settings: TypingSettings,
  profile: CalibrationProfile | null,
): TypingSettings {
  if (settings.profileId !== CALIBRATED_PROFILE_ID) return settings
  if (profile) return applyCalibration(settings, profile)
  return {
    ...settingsFromProfile('natural'),
    deliveryMode: settings.deliveryMode,
    fastMode: settings.fastMode,
  }
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export const PRACTICE_PASSAGE =
  'Sphinx of "Black Quartz", judge my vow: the five boxing wizards jump quickly past Captain Fox, Henry, Ivy & {Uncle Zed} at 9:45 PM; Agent X-7 (Dr. Kim) paid Jack, Liam, Olivia, Rosa, Tom and Will $36.80 + 12% tax = #1 deal! Email Sam <me@host.io>, then run `cd ~/Games/Vault_02` since isn\'t 2^8 * 5 more than 1,000? [Yes/No]'

export interface PracticeState {
  typed: string
  events: CalibrationEvent[]
  startedAt: number | null
  completed: boolean
}

export const EMPTY_PRACTICE_STATE: PracticeState = {
  typed: '',
  events: [],
  startedAt: null,
  completed: false,
}

export function applyPracticeKey(
  state: PracticeState,
  key: string,
  at: number,
  passage: string = PRACTICE_PASSAGE,
): PracticeState {
  if (state.completed) return state
  if (key === 'Backspace') {
    if (state.typed.length === 0) return state
    return {
      ...state,
      typed: state.typed.slice(0, -1),
      events: [...state.events, { char: '\b', at }],
    }
  }
  if (key.length !== 1 || key === '\n' || key === '\r') return state
  if (state.typed.length >= passage.length) return state
  const typed = state.typed + key
  return {
    typed,
    events: [...state.events, { char: key, at }],
    startedAt: state.startedAt ?? at,
    completed: typed === passage,
  }
}

export function normalizeCalibration(input: unknown): CalibrationProfile | null {
  if (typeof input !== 'object' || input === null) return null
  const source = input as Record<string, unknown>
  if (source.version !== CALIBRATION_VERSION) return null

  const capturedAt = finiteNumber(source.capturedAt)
  const samples = finiteNumber(source.samples)
  const medianIntervalMs = finiteNumber(source.medianIntervalMs)
  const p10IntervalMs = finiteNumber(source.p10IntervalMs)
  const p90IntervalMs = finiteNumber(source.p90IntervalMs)
  const wpmMinInput = finiteNumber(source.wpmMin)
  const wpmMaxInput = finiteNumber(source.wpmMax)
  const errorRate = finiteNumber(source.errorRate)
  const pauseFrequency = finiteNumber(source.pauseFrequency)
  const charTimings = normalizeCharTimings(source.charTimings)

  if (
    capturedAt === null ||
    samples === null ||
    medianIntervalMs === null ||
    p10IntervalMs === null ||
    p90IntervalMs === null ||
    wpmMinInput === null ||
    wpmMaxInput === null ||
    errorRate === null ||
    pauseFrequency === null
  ) {
    return null
  }
  if (samples < MIN_CALIBRATION_SAMPLES || medianIntervalMs <= 0) return null

  let wpmMin = clamp(Math.round(wpmMinInput), MIN_WPM, MAX_WPM)
  let wpmMax = clamp(Math.round(wpmMaxInput), MIN_WPM, MAX_WPM)
  if (wpmMin > wpmMax) [wpmMin, wpmMax] = [wpmMax, wpmMin]

  return {
    version: CALIBRATION_VERSION,
    capturedAt,
    samples: Math.round(samples),
    medianIntervalMs: round(medianIntervalMs, 1),
    p10IntervalMs: round(Math.max(0, p10IntervalMs), 1),
    p90IntervalMs: round(Math.max(0, p90IntervalMs), 1),
    wpmMin,
    wpmMax,
    errorRate: round(clamp(errorRate, 0, 1), 3),
    pauseFrequency: round(clamp(pauseFrequency, 0, 1), 3),
    charTimings,
  }
}
