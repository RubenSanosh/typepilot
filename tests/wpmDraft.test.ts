import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeSettings } from '../src/profiles/index.ts'
import { commitWpmDraft, draftFromSettings, parseDraftNumber } from '../src/popup/wpmDraft.ts'

test('wpm draft keeps cleared fields empty instead of turning them into zero', () => {
  const settings = normalizeSettings({ profileId: 'natural' })
  assert.deepEqual(draftFromSettings(settings), { wpmMin: '55', wpmMax: '75' })
  assert.equal(parseDraftNumber(''), null)
  assert.equal(parseDraftNumber('   '), null)
  assert.equal(parseDraftNumber('40'), 40)

  const committed = commitWpmDraft(settings, { wpmMin: '', wpmMax: '75' })
  assert.equal(committed.wpmMin, 55)
  assert.equal(committed.profileId, 'natural')
})

test('typing a replacement wpm value commits cleanly without a leading zero', () => {
  const settings = normalizeSettings({ profileId: 'natural' })
  const committed = commitWpmDraft(settings, { wpmMin: '40', wpmMax: '75' })
  assert.equal(committed.wpmMin, 40)
  assert.equal(committed.profileId, 'custom')
  assert.deepEqual(draftFromSettings(committed), { wpmMin: '40', wpmMax: '75' })
})

test('wpm blur clamps out-of-range values and swaps inverted bounds', () => {
  const settings = normalizeSettings({ profileId: 'natural' })
  const clamped = commitWpmDraft(settings, { wpmMin: '300', wpmMax: '40' })
  assert.equal(clamped.wpmMin, 40)
  assert.equal(clamped.wpmMax, 200)
  assert.equal(clamped.profileId, 'custom')
})
