import type { MistakeType } from '../types/index.ts'
import type { Rng } from './delays.ts'

const ADJACENT: Record<string, string[]> = {
  a: ['q', 'w', 's', 'z'],
  b: ['v', 'g', 'h', 'n'],
  c: ['x', 'd', 'f', 'v'],
  d: ['w', 'e', 'r', 's', 'f', 'x', 'c'],
  e: ['w', 'r', 's', 'd'],
  f: ['r', 't', 'd', 'g', 'v', 'c'],
  g: ['t', 'y', 'f', 'h', 'b', 'v'],
  h: ['y', 'u', 'g', 'j', 'n', 'b'],
  i: ['u', 'o', 'j', 'k'],
  j: ['u', 'i', 'h', 'k', 'm', 'n'],
  k: ['i', 'o', 'j', 'l', 'm'],
  l: ['o', 'p', 'k'],
  m: ['n', 'j', 'k'],
  n: ['b', 'h', 'j', 'm'],
  o: ['i', 'p', 'k', 'l'],
  p: ['o', 'l'],
  q: ['a', 'w'],
  r: ['e', 't', 'd', 'f'],
  s: ['a', 'd', 'w', 'e', 'z', 'x'],
  t: ['r', 'y', 'f', 'g'],
  u: ['y', 'i', 'h', 'j'],
  v: ['c', 'f', 'g', 'b'],
  w: ['q', 'e', 'a', 's'],
  x: ['z', 's', 'd', 'c'],
  y: ['t', 'u', 'g', 'h'],
  z: ['a', 's', 'x'],
  1: ['2'],
  2: ['1', '3'],
  3: ['2', '4'],
  4: ['3', '5'],
  5: ['4', '6'],
  6: ['5', '7'],
  7: ['6', '8'],
  8: ['7', '9'],
  9: ['8', '0'],
  0: ['9'],
}

export type MistakeNotice = 'immediate' | 'delayed'

export interface MistakePlan {
  type: MistakeType
  position: number
  original: string
  wrong: string
  consumed: number
  notice: MistakeNotice
}

const MISTAKE_TARGET = /^[A-Za-z0-9]$/
const UPPER = /^[A-Z]$/

export function adjacentKey(char: string, random: Rng = Math.random): string {
  const lower = char.toLowerCase()
  const neighbors = ADJACENT[lower]
  if (!neighbors) return char
  const neighbor = neighbors[Math.min(neighbors.length - 1, Math.floor(random() * neighbors.length))]
  return /^[A-Z]$/.test(char) ? neighbor.toUpperCase() : neighbor
}

// index is a UTF-16 code-unit offset, so callers can stream long text without
// slicing the whole document on every character.
export function chooseMistake(
  text: string,
  index: number,
  errorRate: number,
  random: Rng = Math.random,
): MistakePlan | null {
  if (!(errorRate > 0)) return null
  if (index <= 0 || index >= text.length - 1) return null
  if (random() >= errorRate) return null

  const current = text[index]
  if (!MISTAKE_TARGET.test(current)) return null

  const next = index + 1 < text.length ? text[index + 1] : ''
  const canTranspose =
    next !== '' &&
    MISTAKE_TARGET.test(next) &&
    next.toLowerCase() !== current.toLowerCase()
  const isUpper = UPPER.test(current)

  const candidates: Array<{ type: MistakeType; weight: number }> = [
    { type: 'adjacent_key', weight: 45 },
    { type: 'extra_letter', weight: 25 },
  ]
  if (canTranspose) candidates.push({ type: 'transposed', weight: 20 })
  if (isUpper) candidates.push({ type: 'capitalization', weight: 30 })

  let roll = random() * candidates.reduce((sum, candidate) => sum + candidate.weight, 0)
  let chosen = candidates[candidates.length - 1].type
  for (const candidate of candidates) {
    if (roll < candidate.weight) {
      chosen = candidate.type
      break
    }
    roll -= candidate.weight
  }

  const notice: MistakeNotice = random() < 0.65 ? 'immediate' : 'delayed'
  let original = current
  let wrong: string

  if (chosen === 'adjacent_key') {
    wrong = adjacentKey(current, random)
  } else if (chosen === 'extra_letter') {
    wrong = current + current
  } else if (chosen === 'capitalization') {
    wrong = current.toLowerCase()
  } else {
    original = current + next
    wrong = next + current
  }

  return {
    type: chosen,
    position: index,
    original,
    wrong,
    consumed: original.length,
    notice,
  }
}
