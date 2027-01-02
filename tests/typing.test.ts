import assert from 'node:assert/strict'
import test from 'node:test'
import { keystrokes, planTyping, toKeystroke, type Keystroke } from '../src/typing/engine.ts'
import { intervalForWpm, keystrokeDelay, pauseBefore, thinkingPause } from '../src/typing/delays.ts'
import { settingsFromProfile } from '../src/profiles/index.ts'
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

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function applyStrokes(strokes: Iterable<Keystroke>): string {
  const editor: string[] = []
  for (const stroke of strokes) {
    if (stroke.key === 'Backspace') editor.pop()
    else editor.push(stroke.char)
  }
  return editor.join('')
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

test('all symbols get extra delay compared with letters', () => {
  const fixed = () => 0.5
  const letter = keystrokeDelay(null, 'a', 60, fixed)
  const punctuation = keystrokeDelay(null, '.', 60, fixed)
  const quote = keystrokeDelay(null, '"', 60, fixed)
  const curly = keystrokeDelay(null, '“', 60, fixed)
  assert.ok(punctuation > letter + 20, `punctuation ${punctuation} vs letter ${letter}`)
  assert.ok(quote > punctuation, `quote ${quote} vs punctuation ${punctuation}`)
  assert.ok(curly > letter + 20, `curly ${curly} vs letter ${letter}`)
  for (const value of [0.01, 0.5, 0.99]) {
    const shifted = keystrokeDelay(null, '!', 60, () => value)
    const unshifted = keystrokeDelay(null, '.', 60, () => value)
    assert.ok(shifted > unshifted, `${value}: shifted ${shifted} vs unshifted ${unshifted}`)
  }
})

test('calibrated char ranges pick a random delay between measured min and max', () => {
  const charTimings = { a: { minMs: 90, maxMs: 190 } }
  assert.equal(keystrokeDelay(null, 'a', 60, () => 0, charTimings), 90)
  assert.equal(keystrokeDelay(null, 'a', 60, () => 0.5, charTimings), 140)
  const nearMax = keystrokeDelay(null, 'a', 60, () => 0.999, charTimings)
  assert.ok(nearMax > 185 && nearMax <= 190, `nearMax ${nearMax}`)
  assert.notEqual(keystrokeDelay(null, 'a', 60, () => 0, charTimings), keystrokeDelay(null, 'a', 60, () => 0.8, charTimings))
  const plan = planTyping(
    'aaa',
    settings({ charTimings }),
    { random: mulberry32(19), wpm: 60 },
  )
  for (const stroke of plan) {
    assert.ok(stroke.delayMs >= 90 && stroke.delayMs <= 190, `delay ${stroke.delayMs}`)
  }
  const uncalibrated = keystrokeDelay(null, 'a', 60, () => 0.5, {})
  assert.equal(uncalibrated, keystrokeDelay(null, 'a', 60, () => 0.5))
  assert.notEqual(uncalibrated, 140)
})

test('thinking pauses stay in a plausible range', () => {
  const random = mulberry32(9)
  for (let i = 0; i < 200; i += 1) {
    const pause = thinkingPause(random)
    assert.ok(pause >= 350 && pause <= 5000, `pause ${pause}`)
  }
})

test('new lines pause for a think before the next line starts', () => {
  const shortest = pauseBefore('\n', 0, () => 0)
  const longest = pauseBefore('\n', 0, () => 0.999)
  assert.ok(shortest >= 900, `newline pause ${shortest}`)
  assert.ok(longest > 2500, `newline pause ${longest}`)
  assert.ok(pauseBefore('\n', 0, () => 0.5) > pauseBefore(' ', 1, () => 0.5))
})

test('effective WPM lands inside the requested range despite pauses and typos', () => {
  const text =
    'The quick brown fox jumps over the lazy dog. This is a second sentence with more words.\n' +
    'A new line begins here and keeps going for a while to see the speed.\n' +
    'Another line with numbers 12345 and symbols!'
  const chars = [...text.replace(/\r/g, '')].length
  const cases: Array<Pick<TypingSettings, 'wpmMin' | 'wpmMax' | 'errorRate' | 'pauseFrequency'>> = [
    settingsFromProfile('natural'),
    { wpmMin: 60, wpmMax: 60, errorRate: 0, pauseFrequency: 0 },
    { wpmMin: 60, wpmMax: 60, errorRate: 0.015, pauseFrequency: 0.3 },
    { wpmMin: 60, wpmMax: 80, errorRate: 0.015, pauseFrequency: 0.3 },
    settingsFromProfile('careless'),
  ]
  for (const config of cases) {
    let total = 0
    const runs = 40
    for (let seed = 1; seed <= runs; seed += 1) {
      const plan = planTyping(
        text,
        settings({ ...config, correctionRate: 1 }),
        { random: mulberry32(seed * 97) },
      )
      const duration = plan.reduce((sum, stroke) => sum + stroke.delayMs, 0)
      total += chars / 5 / (duration / 60_000)
    }
    const average = total / runs
    assert.ok(
      average >= config.wpmMin,
      `${JSON.stringify(config)} average ${average.toFixed(1)} below min ${config.wpmMin}`,
    )
    assert.ok(
      average <= config.wpmMax + 4,
      `${JSON.stringify(config)} average ${average.toFixed(1)} above max ${config.wpmMax}`,
    )
  }
})

test('maps backspace to its key stroke', () => {
  assert.deepEqual(
    { ...toKeystroke('\b', 4) },
    { char: '\b', key: 'Backspace', code: 'Backspace', shift: false, delayMs: 0, index: 4 },
  )
})

test('errorRate 0 keeps the original delay stream and text roles', () => {
  const text = 'Hi!\r\nBye.'
  const plan = planTyping(text, settings(), { random: mulberry32(17), wpm: 60 })
  const referenceRandom = mulberry32(17)
  const reference: Array<{ char: string; delayMs: number }> = []
  let prev: string | null = null
  for (const char of text) {
    if (char === '\r') continue
    reference.push({
      char,
      delayMs:
        keystrokeDelay(prev, char, 60, referenceRandom) +
        pauseBefore(prev, 0, referenceRandom),
    })
    prev = char
  }
  assert.deepEqual(plan.map((stroke) => stroke.char), reference.map((entry) => entry.char))
  assert.deepEqual(plan.map((stroke) => stroke.delayMs), reference.map((entry) => entry.delayMs))
  assert.ok(plan.every((stroke) => stroke.role === 'text' && stroke.mistakeType === undefined))
})

test('mistakes and corrections always restore the exact source text', () => {
  const text = 'The quick, "brown" fox\njumps over the lazy dog! Café 🙂 Naïve? Yes.'
  for (const errorRate of [0, 0.05, 0.3, 1]) {
    for (let seed = 1; seed <= 25; seed += 1) {
      const plan = planTyping(text, settings({ errorRate, correctionRate: 0.6 }), {
        random: mulberry32(seed * 31 + Math.round(errorRate * 100)),
      })
      assert.equal(applyStrokes(plan), text, `seed ${seed} rate ${errorRate}`)
    }
  }
})

test('fastMode emits one zero-delay text keystroke per character and skips typos', () => {
  const text = 'Fast mode: exact text!\r\nSecond line 🙂'
  const plan = planTyping(
    text,
    settings({ fastMode: true, errorRate: 1, pauseFrequency: 1 }),
    { random: mulberry32(11), wpm: 30 },
  )
  const expected = text.replace(/\r/g, '')
  assert.equal(plan.length, [...expected].length)
  assert.equal(applyStrokes(plan), expected)
  assert.equal(plan.map((stroke) => stroke.char).join(''), expected)
  for (const stroke of plan) {
    assert.equal(stroke.delayMs, 0)
    assert.equal(stroke.role, 'text')
    assert.equal(stroke.mistakeType, undefined)
  }
  assert.ok(plan.every((stroke) => stroke.key !== 'Backspace'))
})

test('fastMode stays lazy and deterministic regardless of RNG', () => {
  const stream = keystrokes('a'.repeat(1_000_000), settings({ fastMode: true }), {
    random: () => 0.5,
  })
  const first = stream.next()
  assert.equal(first.done, false)
  assert.equal(first.value?.char, 'a')
  assert.equal(first.value?.delayMs, 0)

  const firstRun = planTyping('Hello', settings({ fastMode: true }), { random: mulberry32(1) })
  const secondRun = planTyping('Hello', settings({ fastMode: true }), { random: mulberry32(2) })
  assert.deepEqual(firstRun, secondRun)
})

test('errorRate 1 emits typo and Backspace strokes with bounded delays', () => {
  const text = 'The Quick Brown Fox Jumps Over The Lazy Dog Again'
  const plan = planTyping(text, settings({ errorRate: 1 }), { random: mulberry32(13), wpm: 60 })
  const mistakes = plan.filter((stroke) => stroke.role === 'mistake')
  const backspaces = plan.filter((stroke) => stroke.key === 'Backspace')
  const retypes = plan.filter((stroke) => stroke.role === 'correction' && stroke.key !== 'Backspace')
  assert.ok(mistakes.length > 0)
  assert.ok(backspaces.length > 0)
  assert.ok(retypes.length > 0)
  assert.ok(mistakes.every((stroke) => stroke.mistakeType !== undefined))
  assert.equal(applyStrokes(plan), text)
  for (const stroke of plan) {
    assert.ok(stroke.delayMs >= 8, `delay ${stroke.delayMs} below floor`)
    assert.ok(stroke.delayMs <= 2700, `delay ${stroke.delayMs} above correction ceiling`)
  }
  for (const stroke of backspaces) {
    assert.equal(stroke.char, '\b')
    assert.equal(stroke.key, 'Backspace')
    assert.equal(stroke.code, 'Backspace')
    assert.equal(stroke.shift, false)
    assert.equal(stroke.role, 'correction')
  }
})
