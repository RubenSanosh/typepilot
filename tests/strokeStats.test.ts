import assert from 'node:assert/strict'
import test from 'node:test'
import { keystrokes, type Keystroke } from '../src/typing/engine.ts'
import { createStrokeCounter } from '../src/typing/strokeStats.ts'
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
    fastMode: false,
    charTimings: {},
    ...overrides,
  }
}

test('counts final characters and words, adding the last word only on completion', () => {
  const text = 'Hi there!'
  const counter = createStrokeCounter()
  let counts = counter.counts()
  for (const stroke of keystrokes(text, settings(), { random: mulberry32(1), wpm: 60 })) {
    counts = counter.record(stroke)
  }
  assert.equal(counts.charsTyped, [...text].length)
  assert.equal(counts.wordsTyped, 1)
  assert.equal(counts.mistakesGenerated, 0)
  assert.equal(counts.correctionsPerformed, 0)
  assert.deepEqual(counter.counts(), counts)
  assert.equal(counter.finish(true).wordsTyped, 2)
  assert.equal(counter.finish(false).wordsTyped, 1)
  assert.equal(createStrokeCounter().finish(true).wordsTyped, 0)
})

test('counts mistakes and corrections once per run and excludes wrong strokes', () => {
  const text = 'The Quick Brown Fox Jumps!'
  for (const errorRate of [0.3, 1]) {
    for (let seed = 1; seed <= 10; seed += 1) {
      const counter = createStrokeCounter()
      let previousRole: Keystroke['role']
      let mistakeRuns = 0
      let correctionRuns = 0
      for (const stroke of keystrokes(text, settings({ errorRate }), {
        random: mulberry32(seed),
        wpm: 60,
      })) {
        counter.record(stroke)
        if (stroke.role === 'mistake' && previousRole !== 'mistake') mistakeRuns += 1
        if (stroke.role === 'correction' && previousRole !== 'correction') correctionRuns += 1
        previousRole = stroke.role
      }
      const counts = counter.finish(true)
      assert.equal(counts.charsTyped, [...text].length, `seed ${seed} rate ${errorRate}`)
      assert.equal(counts.wordsTyped, 5, `seed ${seed} rate ${errorRate}`)
      assert.equal(counts.mistakesGenerated, mistakeRuns, `seed ${seed} rate ${errorRate}`)
      assert.equal(counts.correctionsPerformed, correctionRuns, `seed ${seed} rate ${errorRate}`)
      if (errorRate === 1) {
        assert.ok(counts.mistakesGenerated > 0, `seed ${seed}`)
        assert.equal(counts.correctionsPerformed, counts.mistakesGenerated, `seed ${seed}`)
      }
    }
  }
})
