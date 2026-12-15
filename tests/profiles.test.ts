import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BUILT_IN_PROFILES,
  DEFAULT_SETTINGS,
  MAX_WPM,
  MIN_WPM,
  normalizeSettings,
  settingsFromProfile,
} from '../src/profiles/index.ts'

test('default settings come from the natural profile with auto delivery', () => {
  assert.equal(DEFAULT_SETTINGS.profileId, 'natural')
  assert.equal(DEFAULT_SETTINGS.deliveryMode, 'auto')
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
