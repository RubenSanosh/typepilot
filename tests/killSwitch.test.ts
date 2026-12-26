import assert from 'node:assert/strict'
import test from 'node:test'
import { KILL_SWITCH_SHORTCUT, isKillSwitchEvent } from '../src/content/killSwitch.ts'

test('kill switch matches Alt+Shift+X without ctrl or meta modifiers', () => {
  assert.equal(KILL_SWITCH_SHORTCUT, 'Alt+Shift+X')
  assert.equal(
    isKillSwitchEvent({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, key: 'X', code: 'KeyX' }),
    true,
  )
  assert.equal(
    isKillSwitchEvent({ altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, key: 'x' }),
    true,
  )
  for (const event of [
    { altKey: false, shiftKey: true, ctrlKey: false, metaKey: false, key: 'X', code: 'KeyX' },
    { altKey: true, shiftKey: false, ctrlKey: false, metaKey: false, key: 'X', code: 'KeyX' },
    { altKey: true, shiftKey: true, ctrlKey: true, metaKey: false, key: 'X', code: 'KeyX' },
    { altKey: true, shiftKey: true, ctrlKey: false, metaKey: true, key: 'X', code: 'KeyX' },
    { altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, key: 'C', code: 'KeyC' },
  ]) {
    assert.equal(isKillSwitchEvent(event), false)
  }
})
