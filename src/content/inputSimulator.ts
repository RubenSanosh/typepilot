import type { Keystroke } from '../typing/engine.ts'

export interface InputTarget {
  press(stroke: Keystroke): void
}

const IFRAME_SELECTOR = 'iframe.docs-texteventtarget-iframe'

type KeyEventInit = {
  key: string
  code?: string
  keyCode: number
  charCode?: number
  shiftKey?: boolean
}

interface DocsFrame {
  win: Window & { KeyboardEvent: typeof KeyboardEvent }
  el: Element
}

function findTarget(): DocsFrame | null {
  const frame = document.querySelector<HTMLIFrameElement>(IFRAME_SELECTOR)
  const win = frame?.contentWindow as (Window & { KeyboardEvent: typeof KeyboardEvent }) | null
  const doc = frame?.contentDocument
  if (!win || !doc) return null

  const active = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null
  const el =
    active ??
    doc.querySelector('[contenteditable="true"], textarea, input') ??
    doc.body
  if (!el) return null

  try {
    (el as HTMLElement).focus({ preventScroll: true })
  } catch {
    // focus can throw if the frame is not attached anymore
  }
  return { win, el }
}

function legacyKey(target: DocsFrame, type: string, init: KeyEventInit): void {
  const event = new target.win.KeyboardEvent(type, {
    key: init.key,
    code: init.code ?? '',
    keyCode: init.keyCode,
    charCode: init.charCode ?? 0,
    which: init.charCode ?? init.keyCode,
    shiftKey: Boolean(init.shiftKey),
    bubbles: true,
    cancelable: true,
    composed: true,
    view: target.win,
  } as KeyboardEventInit)
  target.el.dispatchEvent(event)
}

export function createDocsIframeTarget(): InputTarget | null {
  if (!findTarget()) return null
  return {
    press(stroke: Keystroke) {
      const target = findTarget()
      if (!target) return

      if (stroke.key === 'Backspace') {
        const init = { key: 'Backspace', code: 'Backspace', keyCode: 8, shiftKey: false }
        legacyKey(target, 'keydown', init)
        legacyKey(target, 'keyup', init)
        return
      }

      if (stroke.char === '\n' || stroke.char === '\t') {
        const key = stroke.char === '\n' ? 'Enter' : 'Tab'
        const keyCode = stroke.char === '\n' ? 13 : 9
        const init = { key, code: key, keyCode, shiftKey: stroke.shift }
        legacyKey(target, 'keydown', init)
        if (stroke.char === '\n') legacyKey(target, 'keypress', { ...init, charCode: 13 })
        legacyKey(target, 'keyup', init)
        return
      }

      const codePoint = stroke.char.codePointAt(0)
      if (codePoint === undefined) return
      const init = {
        key: stroke.char,
        code: stroke.code ?? '',
        keyCode: codePoint,
        shiftKey: stroke.shift,
      }
      legacyKey(target, 'keydown', init)
      legacyKey(target, 'keypress', { ...init, charCode: codePoint })
      legacyKey(target, 'keyup', init)
    },
  }
}
