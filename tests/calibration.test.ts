import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_WPM, MIN_WPM } from '../src/profiles/index.ts'
import {
  CALIBRATION_VERSION,
  MIN_CALIBRATION_SAMPLES,
  PAUSE_THRESHOLD_MS,
  buildCalibrationProfile,
  calibrationTiming,
  normalizeCalibration,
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
  })
})
