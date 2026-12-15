import type { Keystroke } from '../typing/engine.ts'

export type CdpInputAction =
  | { method: 'Input.dispatchKeyEvent'; params: Record<string, unknown> }
  | { method: 'Input.insertText'; params: { text: string } }

interface KeyDescription {
  key: string
  code: string
  keyCode: number
  /** Text passed to Input.dispatchKeyEvent. Omitted for non-printing keys. */
  text?: string
  location?: number
}

const SHIFT_MODIFIER = 8

const SHIFTED_SYMBOLS = '~!@#$%^&*()_+{}|:"<>?'
const UNSHIFTED_SYMBOLS = "`1234567890-=[]\\;',./"

const SYMBOL_CODES: Record<string, KeyDescription> = {
  '`': { key: '`', code: 'Backquote', keyCode: 192, text: '`' },
  '1': { key: '1', code: 'Digit1', keyCode: 49, text: '1' },
  '2': { key: '2', code: 'Digit2', keyCode: 50, text: '2' },
  '3': { key: '3', code: 'Digit3', keyCode: 51, text: '3' },
  '4': { key: '4', code: 'Digit4', keyCode: 52, text: '4' },
  '5': { key: '5', code: 'Digit5', keyCode: 53, text: '5' },
  '6': { key: '6', code: 'Digit6', keyCode: 54, text: '6' },
  '7': { key: '7', code: 'Digit7', keyCode: 55, text: '7' },
  '8': { key: '8', code: 'Digit8', keyCode: 56, text: '8' },
  '9': { key: '9', code: 'Digit9', keyCode: 57, text: '9' },
  '0': { key: '0', code: 'Digit0', keyCode: 48, text: '0' },
  '-': { key: '-', code: 'Minus', keyCode: 189, text: '-' },
  '=': { key: '=', code: 'Equal', keyCode: 187, text: '=' },
  '[': { key: '[', code: 'BracketLeft', keyCode: 219, text: '[' },
  ']': { key: ']', code: 'BracketRight', keyCode: 221, text: ']' },
  '\\': { key: '\\', code: 'Backslash', keyCode: 220, text: '\\' },
  ';': { key: ';', code: 'Semicolon', keyCode: 186, text: ';' },
  "'": { key: "'", code: 'Quote', keyCode: 222, text: "'" },
  ',': { key: ',', code: 'Comma', keyCode: 188, text: ',' },
  '.': { key: '.', code: 'Period', keyCode: 190, text: '.' },
  '/': { key: '/', code: 'Slash', keyCode: 191, text: '/' },
}

const SHIFTED_DESCRIPTIONS: Record<string, KeyDescription> = {}
for (let i = 0; i < SHIFTED_SYMBOLS.length; i += 1) {
  const shifted = SHIFTED_SYMBOLS[i]
  const unshifted = UNSHIFTED_SYMBOLS[i]
  const base = SYMBOL_CODES[unshifted]
  SHIFTED_DESCRIPTIONS[shifted] = {
    key: shifted,
    code: base.code,
    keyCode: base.keyCode,
    text: shifted,
  }
}

const NAMED_KEYS: Record<string, KeyDescription> = {
  '\n': { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' },
  '\t': { key: 'Tab', code: 'Tab', keyCode: 9 },
  ' ': { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
}

export function describeKey(stroke: Keystroke): KeyDescription | null {
  if (stroke.char in NAMED_KEYS) return NAMED_KEYS[stroke.char]

  const lower = stroke.char.toLowerCase()
  if (/^[a-z]$/.test(lower)) {
    const upper = lower.toUpperCase()
    return {
      key: stroke.shift ? upper : lower,
      code: `Key${upper}`,
      keyCode: upper.charCodeAt(0),
      text: stroke.shift ? upper : lower,
    }
  }

  if (/^[0-9a-z]$/.test(stroke.char)) return SYMBOL_CODES[stroke.char]
  if (stroke.char in SHIFTED_DESCRIPTIONS) return SHIFTED_DESCRIPTIONS[stroke.char]
  if (stroke.char in SYMBOL_CODES) return SYMBOL_CODES[stroke.char]
  if (stroke.key === 'Backspace') {
    return { key: 'Backspace', code: 'Backspace', keyCode: 8 }
  }
  return null
}

function keyEventParams(
  type: 'rawKeyDown' | 'keyDown' | 'keyUp',
  description: KeyDescription,
  modifiers: number,
): Record<string, unknown> {
  const params: Record<string, unknown> = {
    type,
    key: description.key,
    code: description.code,
    windowsVirtualKeyCode: description.keyCode,
    nativeVirtualKeyCode: description.keyCode,
    modifiers,
  }
  if (description.location !== undefined) params.location = description.location
  if (type === 'keyDown' && description.text !== undefined) {
    params.text = description.text
    params.unmodifiedText = description.text
  }
  return params
}

function shiftParams(type: 'rawKeyDown' | 'keyUp', modifiers: number): Record<string, unknown> {
  return {
    type,
    key: 'Shift',
    code: 'ShiftLeft',
    windowsVirtualKeyCode: 16,
    nativeVirtualKeyCode: 16,
    location: 1,
    modifiers,
  }
}

export function actionsForStroke(stroke: Keystroke): CdpInputAction[] {
  const description = describeKey(stroke)
  if (!description) {
    return [{ method: 'Input.insertText', params: { text: stroke.char } }]
  }

  const actions: CdpInputAction[] = []

  if (stroke.shift) {
    actions.push({
      method: 'Input.dispatchKeyEvent',
      params: shiftParams('rawKeyDown', SHIFT_MODIFIER),
    })
  }

  const modifiers = stroke.shift ? SHIFT_MODIFIER : 0
  const downType = description.text !== undefined ? 'keyDown' : 'rawKeyDown'
  actions.push({
    method: 'Input.dispatchKeyEvent',
    params: keyEventParams(downType, description, modifiers),
  })
  actions.push({
    method: 'Input.dispatchKeyEvent',
    params: keyEventParams('keyUp', description, modifiers),
  })

  if (stroke.shift) {
    actions.push({
      method: 'Input.dispatchKeyEvent',
      params: shiftParams('keyUp', 0),
    })
  }

  return actions
}

export type { KeyDescription }
