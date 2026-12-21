import assert from 'node:assert/strict'
import test from 'node:test'
import { toKeystroke } from '../src/typing/engine.ts'
import { actionsForStroke, describeKey } from '../src/background/cdpKeyboard.ts'

function mainEvent(char: string, index = 0) {
  const stroke = toKeystroke(char, index)
  const actions = actionsForStroke(stroke)
  const keyActions = actions.filter(
    (action) => action.method === 'Input.dispatchKeyEvent' && action.params.type !== 'keyUp',
  )
  return { stroke, actions, main: keyActions[keyActions.length - 1] }
}

test('lowercase letters dispatch a single keyDown with text and keyUp', () => {
  const { actions, main } = mainEvent('a')
  assert.equal(actions.length, 2)
  assert.equal(main?.method, 'Input.dispatchKeyEvent')
  assert.equal(main?.params.type, 'keyDown')
  assert.equal(main?.params.key, 'a')
  assert.equal(main?.params.code, 'KeyA')
  assert.equal(main?.params.windowsVirtualKeyCode, 65)
  assert.equal(main?.params.text, 'a')
  assert.equal(main?.params.modifiers, 0)
  assert.equal(actions[1].method, 'Input.dispatchKeyEvent')
  assert.equal(actions[1].params.type, 'keyUp')
  assert.equal(actions[1].params.key, 'a')
})

test('uppercase and shifted symbols wrap the key in Shift down/up', () => {
  for (const [char, expected] of [
    ['A', { key: 'A', code: 'KeyA', keyCode: 65 }],
    ['!', { key: '!', code: 'Digit1', keyCode: 49 }],
    [':', { key: ':', code: 'Semicolon', keyCode: 186 }],
    ['?', { key: '?', code: 'Slash', keyCode: 191 }],
  ] as const) {
    const { actions, main } = mainEvent(char)
    assert.equal(actions.length, 4, char)
    assert.equal(actions[0].params.key, 'Shift')
    assert.equal(actions[0].params.type, 'rawKeyDown')
    assert.equal(actions[0].params.modifiers, 8)
    assert.equal(main?.params.key, expected.key)
    assert.equal(main?.params.code, expected.code)
    assert.equal(main?.params.windowsVirtualKeyCode, expected.keyCode)
    assert.equal(main?.params.text, char)
    assert.equal(main?.params.modifiers, 8)
    assert.equal(actions[3].params.key, 'Shift')
    assert.equal(actions[3].params.type, 'keyUp')
    assert.equal(actions[3].params.modifiers, 0)
  }
})

test('space, Enter and Tab map to their physical keys', () => {
  const space = mainEvent(' ')
  assert.equal(space.main?.params.code, 'Space')
  assert.equal(space.main?.params.windowsVirtualKeyCode, 32)
  assert.equal(space.main?.params.text, ' ')

  const enter = mainEvent('\n')
  assert.equal(enter.actions.length, 2)
  assert.equal(enter.main?.params.type, 'keyDown')
  assert.equal(enter.main?.params.code, 'Enter')
  assert.equal(enter.main?.params.windowsVirtualKeyCode, 13)
  assert.equal(enter.main?.params.text, '\r')

  const tab = mainEvent('\t')
  assert.equal(tab.actions.length, 2)
  assert.equal(tab.main?.params.type, 'rawKeyDown')
  assert.equal(tab.main?.params.code, 'Tab')
  assert.equal(tab.main?.params.windowsVirtualKeyCode, 9)
  assert.equal(tab.main?.params.text, undefined)
})

test('non-ASCII characters fall back to Input.insertText', () => {
  const actions = actionsForStroke(toKeystroke('é', 0))
  assert.deepEqual(actions, [{ method: 'Input.insertText', params: { text: 'é' } }])

  const emoji = actionsForStroke(toKeystroke('🙂', 0))
  assert.deepEqual(emoji, [{ method: 'Input.insertText', params: { text: '🙂' } }])
})

test('describeKey never returns a description for unknown accents', () => {
  assert.equal(describeKey(toKeystroke('ø', 0)), null)
})

test('Backspace dispatches rawKeyDown and keyUp with no text', () => {
  const actions = actionsForStroke(toKeystroke('\b', 0))
  assert.equal(actions.length, 2)
  const down = actions[0]
  const up = actions[1]
  assert.equal(down.method, 'Input.dispatchKeyEvent')
  assert.equal(up.method, 'Input.dispatchKeyEvent')
  if (down.method !== 'Input.dispatchKeyEvent' || up.method !== 'Input.dispatchKeyEvent') return
  assert.equal(down.params.type, 'rawKeyDown')
  assert.equal(down.params.key, 'Backspace')
  assert.equal(down.params.code, 'Backspace')
  assert.equal(down.params.windowsVirtualKeyCode, 8)
  assert.equal(down.params.text, undefined)
  assert.equal(up.params.type, 'keyUp')
  assert.equal(up.params.key, 'Backspace')
})
