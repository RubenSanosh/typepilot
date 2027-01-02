import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CALIBRATED_PROFILE_ID,
  MAX_WPM,
  MIN_WPM,
  normalizeSettings,
  settingsFromProfile,
} from '../src/profiles/index.ts'
import { loadCalibration, saveCalibration } from '../src/storage/api.ts'
import {
  CALIBRATION_VERSION,
  EMPTY_PRACTICE_STATE,
  MIN_CALIBRATION_SAMPLES,
  PAUSE_THRESHOLD_MS,
  PRACTICE_PASSAGE,
  applyCalibration,
  applyPracticeKey,
  buildCalibrationProfile,
  calibrationTiming,
  normalizeCalibration,
  resolveCalibrationSettings,
  wpmForIntervalMs,
  type CalibrationEvent,
} from '../src/typing/calibration.ts'

function eventsFromIntervals(intervals: number[], chars = 'a'): CalibrationEvent[] {
  const events: CalibrationEvent[] = []
  let at = 0
  for (let i = 0; i <= intervals.length; i += 1) {
    events.push({ char: chars[i % chars.length], at })
    if (i < intervals.length) at += intervals[i]
  }
  return events
}

test('wpmForIntervalMs maps 100 ms to 120 WPM and 200 ms to 60 WPM', () => {
  assert.equal(wpmForIntervalMs(100), 120)
  assert.equal(wpmForIntervalMs(200), 60)
})

test('buildCalibrationProfile returns null for too few valid intervals', () => {
  const sparse = eventsFromIntervals(
    Array.from({ length: MIN_CALIBRATION_SAMPLES - 1 }, () => 100),
  )
  assert.equal(buildCalibrationProfile(sparse), null)
  assert.equal(buildCalibrationProfile([]), null)
  assert.equal(buildCalibrationProfile(eventsFromIntervals([0, -5, Number.NaN])), null)
})

test('buildCalibrationProfile derives median, percentiles and WPM bounds deterministically', () => {
  const intervals = [100, 100, 100, 100, 100, 200, 200, 200, 200, 200]
  const events = eventsFromIntervals(intervals)
  const profile = buildCalibrationProfile(events, 1234)
  assert.deepEqual(profile, buildCalibrationProfile(events, 1234))

  assert.ok(profile)
  assert.equal(profile.version, CALIBRATION_VERSION)
  assert.equal(profile.capturedAt, 1234)
  assert.equal(profile.samples, intervals.length)
  assert.equal(profile.medianIntervalMs, 150)
  assert.equal(profile.p10IntervalMs, 100)
  assert.equal(profile.p90IntervalMs, 200)
  assert.equal(profile.wpmMin, 60)
  assert.equal(profile.wpmMax, 120)
  assert.equal(profile.errorRate, 0)
  assert.equal(profile.pauseFrequency, 0)
  assert.deepEqual(profile.charTimings, { a: { minMs: 100, maxMs: 200 } })
})

test('buildCalibrationProfile records per-character min and max intervals', () => {
  const events: CalibrationEvent[] = [
    { char: 'a', at: 0 },
    { char: 'b', at: 100 },
    { char: 'a', at: 250 },
    { char: 'b', at: 450 },
    { char: 'a', at: 570 },
    { char: 'b', at: 750 },
    { char: 'a', at: 910 },
    { char: 'b', at: 1050 },
    { char: 'a', at: 1250 },
    { char: 'b', at: 1400 },
    { char: 'a', at: 1530 },
    { char: '\b', at: 1580 },
    { char: 'a', at: 1780 },
  ]
  const profile = buildCalibrationProfile(events)
  assert.ok(profile)
  assert.equal(profile.samples, 12)
  assert.deepEqual(profile.charTimings.a, { minMs: 120, maxMs: 200 })
  assert.deepEqual(profile.charTimings.b, { minMs: 100, maxMs: 200 })
  assert.equal(profile.charTimings['\b'], undefined)
})

test('buildCalibrationProfile excludes thinking pauses and counts backspaces and pauses', () => {
  const intervals = [
    ...Array.from({ length: 12 }, () => 100),
    PAUSE_THRESHOLD_MS,
    150,
  ]
  const events = eventsFromIntervals(intervals, 'abcdef')
  events.push({ char: '\b', at: events[events.length - 1].at + 120 })
  events.push({ char: 'Backspace', at: events[events.length - 1].at + 120 })

  const profile = buildCalibrationProfile(events)
  assert.ok(profile)
  assert.equal(profile.samples, intervals.length + 1)
  assert.equal(profile.medianIntervalMs, 100)
  assert.equal(profile.p90IntervalMs, 120)
  assert.equal(profile.pauseFrequency, 0.063)
  assert.equal(profile.errorRate, 0.133)
})

test('buildCalibrationProfile clamps extreme intervals into WPM bounds', () => {
  const fast = buildCalibrationProfile(eventsFromIntervals(Array.from({ length: 20 }, () => 1)))
  assert.ok(fast)
  assert.equal(fast.wpmMax, MAX_WPM)
  assert.equal(fast.wpmMin, MAX_WPM)

  const slow = buildCalibrationProfile(
    eventsFromIntervals(Array.from({ length: 20 }, () => PAUSE_THRESHOLD_MS - 1)),
  )
  assert.ok(slow)
  assert.equal(slow.wpmMin, 8)
  assert.equal(slow.wpmMax, 8)
})

test('normalizeCalibration validates, clamps and repairs stored profiles', () => {
  assert.equal(normalizeCalibration(null), null)
  assert.equal(normalizeCalibration({}), null)
  assert.equal(normalizeCalibration({ version: 2, samples: 20 }), null)
  assert.equal(
    normalizeCalibration({
      version: CALIBRATION_VERSION,
      capturedAt: 0,
      samples: 3,
      medianIntervalMs: 100,
      p10IntervalMs: 80,
      p90IntervalMs: 150,
      wpmMin: 80,
      wpmMax: 150,
      errorRate: 0,
      pauseFrequency: 0,
    }),
    null,
  )

  const repaired = normalizeCalibration({
    version: CALIBRATION_VERSION,
    capturedAt: 99,
    samples: 25,
    medianIntervalMs: 100,
    p10IntervalMs: -4,
    p90IntervalMs: 400,
    wpmMin: 900,
    wpmMax: 2,
    errorRate: 5,
    pauseFrequency: -1,
  })
  assert.ok(repaired)
  assert.equal(repaired.wpmMin, MIN_WPM)
  assert.equal(repaired.wpmMax, MAX_WPM)
  assert.equal(repaired.errorRate, 1)
  assert.equal(repaired.pauseFrequency, 0)
  assert.equal(repaired.p10IntervalMs, 0)
  assert.deepEqual(repaired.charTimings, {})
  assert.deepEqual(
    normalizeCalibration({ ...repaired, charTimings: { a: { minMs: 500, maxMs: 100 } } })
      ?.charTimings,
    { a: { minMs: 100, maxMs: 500 } },
  )
})

test('calibrationTiming exposes only the typing timing fields', () => {
  const events = eventsFromIntervals(Array.from({ length: 20 }, () => 150))
  const profile = buildCalibrationProfile(events)
  assert.ok(profile)
  assert.deepEqual(calibrationTiming(profile), {
    wpmMin: 80,
    wpmMax: 80,
    errorRate: 0,
    pauseFrequency: 0,
    charTimings: { a: { minMs: 150, maxMs: 150 } },
  })
})

test('applyCalibration swaps in calibrated timing and keeps the other settings', () => {
  const events = eventsFromIntervals(Array.from({ length: 10 }, () => 100), 'abcdef')
  events.push({ char: '\b', at: events[events.length - 1].at + 120 })
  const profile = buildCalibrationProfile(events)
  assert.ok(profile)

  const applied = applyCalibration(
    normalizeSettings({ profileId: 'careful', correctionRate: 0.4, deliveryMode: 'cdp' }),
    profile,
  )
  assert.equal(applied.profileId, CALIBRATED_PROFILE_ID)
  assert.equal(applied.wpmMin, profile.wpmMin)
  assert.equal(applied.wpmMax, profile.wpmMax)
  assert.equal(applied.errorRate, profile.errorRate)
  assert.equal(applied.pauseFrequency, profile.pauseFrequency)
  assert.deepEqual(applied.charTimings, profile.charTimings)
  assert.equal(applied.correctionRate, 0.4)
  assert.equal(applied.deliveryMode, 'cdp')

  const stored = normalizeSettings(applied)
  assert.deepEqual(stored, applied)
})

test('resolveCalibrationSettings applies the stored profile or falls back to Natural', () => {
  const profile = buildCalibrationProfile(
    eventsFromIntervals(Array.from({ length: 20 }, () => 120), 'abcdef'),
    55,
  )
  assert.ok(profile)

  const calibrated = resolveCalibrationSettings(
    normalizeSettings({ profileId: CALIBRATED_PROFILE_ID, deliveryMode: 'iframe' }),
    profile,
  )
  assert.equal(calibrated.profileId, CALIBRATED_PROFILE_ID)
  assert.equal(calibrated.wpmMin, profile.wpmMin)
  assert.equal(calibrated.wpmMax, profile.wpmMax)
  assert.equal(calibrated.errorRate, profile.errorRate)
  assert.deepEqual(calibrated.charTimings, profile.charTimings)
  assert.equal(calibrated.deliveryMode, 'iframe')

  const missing = resolveCalibrationSettings(
    normalizeSettings({ profileId: CALIBRATED_PROFILE_ID, deliveryMode: 'cdp', wpmMin: 12, wpmMax: 13 }),
    null,
  )
  const natural = settingsFromProfile('natural')
  assert.equal(missing.profileId, 'natural')
  assert.equal(missing.wpmMin, natural.wpmMin)
  assert.equal(missing.wpmMax, natural.wpmMax)
  assert.equal(missing.errorRate, natural.errorRate)
  assert.equal(missing.correctionRate, natural.correctionRate)
  assert.equal(missing.deliveryMode, 'cdp')

  const untouched = normalizeSettings({ profileId: 'careful' })
  assert.equal(resolveCalibrationSettings(untouched, null), untouched)
})

test('applyPracticeKey records keystrokes, backspaces and completes the passage', () => {
  const passage = 'ab cd'
  let state = EMPTY_PRACTICE_STATE
  assert.equal(applyPracticeKey(state, 'Shift', 10, passage), state)
  assert.equal(applyPracticeKey(state, 'Backspace', 20, passage), state)

  state = applyPracticeKey(state, 'a', 100, passage)
  state = applyPracticeKey(state, 'b', 200, passage)
  state = applyPracticeKey(state, 'Backspace', 260, passage)
  state = applyPracticeKey(state, 'Enter', 300, passage)
  assert.equal(state.startedAt, 100)
  assert.equal(state.typed, 'a')
  assert.deepEqual(state.events, [
    { char: 'a', at: 100 },
    { char: 'b', at: 200 },
    { char: '\b', at: 260 },
  ])

  for (const [index, char] of ['b', ' ', 'c', 'd'].entries()) {
    state = applyPracticeKey(state, char, 400 + index * 100, passage)
  }
  assert.equal(state.completed, true)
  assert.equal(state.typed, 'ab cd')
  assert.equal(applyPracticeKey(state, 'x', 900, passage), state)
})

test('applyPracticeKey ignores extra characters past the passage length', () => {
  let state = applyPracticeKey(EMPTY_PRACTICE_STATE, 'a', 1, 'ab')
  state = applyPracticeKey(state, 'x', 2, 'ab')
  state = applyPracticeKey(state, 'y', 3, 'ab')
  assert.equal(state.typed, 'ax')
  assert.equal(state.completed, false)
  state = applyPracticeKey(state, 'Backspace', 4, 'ab')
  assert.equal(state.typed, 'a')
})

test('the practice passage reads like sentences instead of character dumps', () => {
  assert.match(PRACTICE_PASSAGE, /9:45 PM/)
  assert.match(PRACTICE_PASSAGE, /\$36\.80 \+ 12% tax = #1 deal!/)
  assert.match(PRACTICE_PASSAGE, /1,000\? \[Yes\/No\]/)
  assert.ok(!PRACTICE_PASSAGE.includes('\\'))
  assert.ok(!PRACTICE_PASSAGE.includes('|'))
  assert.ok(!/\d{5,}/.test(PRACTICE_PASSAGE))
  assert.ok(!PRACTICE_PASSAGE.toLowerCase().includes('abcdefghijklmnopqrstuvwxyz'))
  assert.ok(!PRACTICE_PASSAGE.includes('ABCDEFGHIJKLMNOPQRSTUVWXYZ'))
  assert.ok(!PRACTICE_PASSAGE.includes('0123456789'))

  const chars = Array.from(PRACTICE_PASSAGE)
  for (let index = 0; index + 3 <= chars.length; index += 1) {
    const codes = chars.slice(index, index + 3).map((char) => char.codePointAt(0) ?? 0)
    const ascending = codes[1] === codes[0] + 1 && codes[2] === codes[1] + 1
    const descending = codes[1] === codes[0] - 1 && codes[2] === codes[1] - 1
    assert.ok(
      !ascending && !descending,
      `unexpected sequential run: ${JSON.stringify(chars.slice(index, index + 3).join(''))}`,
    )
  }

  const symbolRuns = PRACTICE_PASSAGE.match(/[^\p{L}\p{N}\s]+/gu) ?? []
  assert.ok(
    symbolRuns.every((run) => Array.from(run).length <= 2),
    `unexpected symbol run: ${JSON.stringify(symbolRuns.find((run) => Array.from(run).length > 2))}`,
  )
  assert.ok((PRACTICE_PASSAGE.match(/[.!?](?:\s|$)/g) ?? []).length >= 2)
  assert.ok(PRACTICE_PASSAGE.split(/\s+/).length >= 50)
  assert.ok(PRACTICE_PASSAGE.length <= 400)
})

test('the practice passage covers printable ASCII except backslash and pipe and produces a profile', () => {
  const counts = new Map<string, number>()
  for (const char of PRACTICE_PASSAGE) {
    counts.set(char, (counts.get(char) ?? 0) + 1)
  }
  const printable = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index))
    .filter((char) => char !== '\\' && char !== '|')
  for (const char of printable) {
    assert.ok((counts.get(char) ?? 0) >= 1, `missing ${JSON.stringify(char)}`)
  }
  assert.equal(printable.length, 93)

  let state = EMPTY_PRACTICE_STATE
  let at = 0
  for (const char of PRACTICE_PASSAGE) {
    state = applyPracticeKey(state, char, at)
    at += 150
  }
  assert.equal(state.completed, true)
  const profile = buildCalibrationProfile(state.events, 99)
  assert.ok(profile)
  assert.equal(profile.wpmMin, 80)
  assert.equal(profile.wpmMax, 80)
  assert.equal(profile.samples, PRACTICE_PASSAGE.length - 1)
  assert.equal(Object.keys(profile.charTimings).length, 93)
  for (const timing of Object.values(profile.charTimings)) {
    assert.deepEqual(timing, { minMs: 150, maxMs: 150 })
  }
})

test('calibration storage round-trips profiles and ignores corrupt values', async () => {
  const store: Record<string, unknown> = {}
  const globals = globalThis as { chrome?: unknown }
  const previous = globals.chrome
  globals.chrome = {
    storage: {
      local: {
        get: async (keys: string[]) =>
          Object.fromEntries(keys.map((key) => [key, store[key]])),
        set: async (values: Record<string, unknown>) => {
          Object.assign(store, values)
        },
      },
    },
  }
  try {
    assert.equal(await loadCalibration(), null)

    const profile = buildCalibrationProfile(
      eventsFromIntervals(Array.from({ length: 20 }, () => 150)),
      77,
    )
    assert.ok(profile)
    await saveCalibration(profile)
    assert.deepEqual(store['typepilot.calibration'], profile)
    assert.deepEqual(await loadCalibration(), profile)

    store['typepilot.calibration'] = { version: CALIBRATION_VERSION, samples: 1 }
    assert.equal(await loadCalibration(), null)

    await saveCalibration({ ...profile, samples: 2 })
    assert.deepEqual(store['typepilot.calibration'], { version: CALIBRATION_VERSION, samples: 1 })

    await saveCalibration(profile)
    assert.deepEqual(await loadCalibration(), profile)
  } finally {
    globals.chrome = previous
  }
})
