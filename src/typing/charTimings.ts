export interface CharTiming {
  minMs: number
  maxMs: number
}

export type CharTimings = Record<string, CharTiming>

export const MIN_CHAR_DELAY_MS = 8
export const MAX_CHAR_DELAY_MS = 1500
const MAX_TIMED_CHARS = 256

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function normalizeCharTimings(input: unknown): CharTimings {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return {}
  const result: CharTimings = {}
  let count = 0
  for (const [char, raw] of Object.entries(input as Record<string, unknown>)) {
    if (count >= MAX_TIMED_CHARS) break
    if (char.length === 0 || [...char].length !== 1) continue
    if (typeof raw !== 'object' || raw === null) continue
    const source = raw as Record<string, unknown>
    const minInput = finiteNumber(source.minMs)
    const maxInput = finiteNumber(source.maxMs)
    if (minInput === null || maxInput === null) continue
    let minMs = clamp(minInput, MIN_CHAR_DELAY_MS, MAX_CHAR_DELAY_MS)
    let maxMs = clamp(maxInput, MIN_CHAR_DELAY_MS, MAX_CHAR_DELAY_MS)
    if (minMs > maxMs) [minMs, maxMs] = [maxMs, minMs]
    result[char] = { minMs: round(minMs, 1), maxMs: round(maxMs, 1) }
    count += 1
  }
  return result
}

export function timingForChar(
  timings: CharTimings | undefined,
  char: string,
): CharTiming | null {
  if (!timings) return null
  return timings[char] ?? null
}
