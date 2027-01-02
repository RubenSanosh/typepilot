import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BUILT_IN_PROFILES,
  DEFAULT_SETTINGS,
  MAX_WPM,
  MIN_WPM,
  TYPO_LEVELS,
  normalizeSettings,
  settingsFromProfile,
  typoLevelFor,
} from '../src/profiles/index.ts'

test('default settings come from the natural profile with auto delivery', () => {
  assert.equal(DEFAULT_SETTINGS.profileId, 'natural')
  assert.equal(DEFAULT_SETTINGS.deliveryMode, 'auto')
  assert.equal(DEFAULT_SETTINGS.fastMode, false)
  assert.ok(DEFAULT_SETTINGS.wpmMin <= DEFAULT_SETTINGS.wpmMax)
})

test('normalizeSettings clamps numbers and swaps inverted WPM bounds', () => {
  const normalized = normalizeSettings({
    profileId: 'natural',
    wpmMin: 500,
    wpmMax: -10,
    pauseFrequency: 5,
    errorRate: -1,
    correctionRate: 2,
    deliveryMode: 'cdp',
  })
  assert.equal(normalized.wpmMin, MIN_WPM)
  assert.equal(normalized.wpmMax, MAX_WPM)
  assert.equal(normalized.pauseFrequency, 1)
  assert.equal(normalized.errorRate, 0)
  assert.equal(normalized.correctionRate, 1)
  assert.equal(normalized.deliveryMode, 'cdp')
})

test('normalizeSettings fills missing fields from the chosen profile', () => {
  const careful = settingsFromProfile('careful')
  const normalized = normalizeSettings({ profileId: 'careful' })
  assert.equal(normalized.wpmMin, careful.wpmMin)
  assert.equal(normalized.wpmMax, careful.wpmMax)
  assert.equal(normalized.pauseFrequency, careful.pauseFrequency)
  assert.equal(normalized.deliveryMode, 'auto')
})

test('unknown profiles and delivery modes fall back safely', () => {
  const normalized = normalizeSettings({ profileId: 'does-not-exist', deliveryMode: 'nope' as never })
  assert.equal(normalized.profileId, BUILT_IN_PROFILES[0].id)
  assert.equal(normalized.wpmMin, BUILT_IN_PROFILES[0].wpmMin)
  assert.equal(normalized.deliveryMode, 'auto')
})

test('normalizeSettings preserves fastMode only when explicitly true', () => {
  assert.equal(normalizeSettings({ fastMode: true }).fastMode, true)
  assert.equal(normalizeSettings({ fastMode: false }).fastMode, false)
  assert.equal(normalizeSettings({ fastMode: 'yes' as never }).fastMode, false)
  assert.equal(normalizeSettings({ profileId: 'careful', fastMode: true }).fastMode, true)
})

test('normalizeSettings keeps valid char timings and drops corrupt entries', () => {
  const normalized = normalizeSettings({
    profileId: 'calibrated',
    charTimings: {
      a: { minMs: 120, maxMs: 80 },
      '': { minMs: 50, maxMs: 60 },
      ab: { minMs: 50, maxMs: 60 },
      '🙂': { minMs: 1, maxMs: 9999 },
      bad: { minMs: 'fast', maxMs: 100 },
    } as never,
  })
  assert.deepEqual(normalized.charTimings, {
    a: { minMs: 80, maxMs: 120 },
    '🙂': { minMs: 8, maxMs: 1500 },
  })
})

test('typo levels map to error rates and profiles span clean to careless', () => {
  assert.deepEqual(
    TYPO_LEVELS.map((level) => [level.id, level.errorRate]),
    [['off', 0], ['few', 0.005], ['natural', 0.015], ['many', 0.05]],
  )
  for (const level of TYPO_LEVELS) assert.equal(typoLevelFor(level.errorRate), level.id)
  assert.equal(typoLevelFor(0.049), 'many')
  assert.equal(typoLevelFor(0.003), 'few')

  const clean = BUILT_IN_PROFILES.filter((profile) => profile.errorRate === 0)
  const typo = BUILT_IN_PROFILES.filter((profile) => profile.errorRate > 0)
  assert.ok(clean.length > 0)
  assert.ok(typo.length > 0)
  assert.equal(DEFAULT_SETTINGS.errorRate, settingsFromProfile('natural').errorRate)
  assert.ok(DEFAULT_SETTINGS.errorRate > 0)
  assert.equal(settingsFromProfile('careless').errorRate, 0.05)
})
