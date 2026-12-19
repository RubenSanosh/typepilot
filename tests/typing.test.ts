import assert from 'node:assert/strict'
import test from 'node:test'
import { keystrokes, planTyping, toKeystroke } from '../src/typing/engine.ts'
import { intervalForWpm, keystrokeDelay, thinkingPause } from '../src/typing/delays.ts'
import type { TypingSettings } from '../src/types/index.ts'

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function settings(overrides: Partial<TypingSettings> = {}): TypingSettings {
  return {
    profileId: 'test',
    wpmMin: 60,
    wpmMax: 60,
    errorRate: 0,
    pauseFrequency: 0,
    correctionRate: 1,
    deliveryMode: 'auto',
    ...overrides,
  }
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

test('emits exactly one keystroke per character, indexed', () => {
  const plan = planTyping('Héllo, wörld', settings(), { random: mulberry32(1) })
  assert.equal(plan.length, [...'Héllo, wörld'].length)
  assert.deepEqual(
    plan.map((stroke) => stroke.index),
    plan.map((_, index) => index),
  )
  assert.equal(plan.map((stroke) => stroke.char).join(''), 'Héllo, wörld')
})

test('skips CR so CRLF input does not type raw carriage returns', () => {
  const plan = planTyping('a\r\nb', settings(), { random: mulberry32(2) })
  assert.deepEqual(plan.map((stroke) => stroke.key), ['a', 'Enter', 'b'])
})

test('maps capitals and shifted symbols to the unshifted key plus Shift', () => {
  assert.deepEqual(
    { ...toKeystroke('G', 0) },
    { char: 'G', key: 'g', code: 'KeyG', shift: true, delayMs: 0, index: 0 },
  )
  assert.equal(toKeystroke(':', 0).key, ';')
  assert.equal(toKeystroke(':', 0).shift, true)
  assert.equal(toKeystroke(';', 0).shift, false)
  assert.equal(toKeystroke('\n', 0).key, 'Enter')
})

test('is reproducible for a given seed and clamps every delay', () => {
  const text = 'The quick brown fox jumps over the lazy dog.\nAgain!\n'
  const first = planTyping(text, settings(), { random: mulberry32(7) })
  const second = planTyping(text, settings(), { random: mulberry32(7) })
  assert.deepEqual(first.map((stroke) => stroke.delayMs), second.map((stroke) => stroke.delayMs))
  for (const stroke of first) {
    assert.ok(stroke.delayMs >= 8, `delay ${stroke.delayMs} below floor`)
    assert.ok(stroke.delayMs < 10_000, `delay ${stroke.delayMs} above ceiling`)
  }
})

test('average delay tracks the requested WPM', () => {
  const text = 'the quick brown fox jumps over the lazy dog anent '
  const plan = planTyping(text, settings(), { random: mulberry32(3), wpm: 60 })
  const average = mean(plan.map((stroke) => stroke.delayMs))
  const target = intervalForWpm(60)
  assert.ok(average > target * 0.6 && average < target * 1.6, `average ${average} vs target ${target}`)
})

test('doubling WPM roughly halves the average interval', () => {
  const text = 'the quick brown fox jumps over the lazy dog anent '
  const slow = planTyping(text, settings(), { random: mulberry32(4), wpm: 40 })
  const fast = planTyping(text, settings(), { random: mulberry32(4), wpm: 80 })
  const ratio = mean(slow.map((stroke) => stroke.delayMs)) / mean(fast.map((stroke) => stroke.delayMs))
  assert.ok(ratio > 1.6 && ratio < 2.6, `ratio ${ratio}`)
})

test('pauseFrequency adds hesitation at word boundaries', () => {
  const text = 'a b c d e f g h i j k l '
  const calm = planTyping(text, settings({ pauseFrequency: 0 }), { random: mulberry32(5) })
  const hesitant = planTyping(text, settings({ pauseFrequency: 1 }), { random: mulberry32(5) })
  assert.ok(
    mean(hesitant.map((stroke) => stroke.delayMs)) >
      mean(calm.map((stroke) => stroke.delayMs)) + 200,
  )
})

test('streams without materialising the document', () => {
  const stream = keystrokes('a'.repeat(1_000_000), settings(), { random: mulberry32(6) })
  const first = stream.next()
  assert.equal(first.done, false)
  assert.equal(first.value?.char, 'a')
})

test('shifted symbols and emoji get extra keystroke time', () => {
  const fixed = () => 0.5
  const letter = keystrokeDelay(null, 'a', 60, fixed)
  const shifted = keystrokeDelay(null, '!', 60, fixed)
  const emoji = keystrokeDelay(null, '🙂', 60, fixed)
  assert.ok(shifted > letter, `shifted ${shifted} vs letter ${letter}`)
  assert.ok(emoji > shifted, `emoji ${emoji} vs shifted ${shifted}`)
})

test('thinking pauses stay in a plausible range', () => {
  const random = mulberry32(9)
  for (let i = 0; i < 200; i += 1) {
    const pause = thinkingPause(random)
    assert.ok(pause >= 350 && pause <= 5000, `pause ${pause}`)
  }
})
