import type { Keystroke } from '../typing/engine.ts'

export interface InputTarget {
  press(stroke: Keystroke): void
}

const IFRAME_SELECTOR = 'iframe.docs-texteventtarget-iframe'

type LegacyKeyEvent = Event & {
  key: string
  code: string
  keyCode: number
  which: number
  charCode: number
  shiftKey: boolean
}

interface DocsFrame {
  win: Window & { Event: typeof Event }
  el: Element
}

function findTarget(): DocsFrame | null {
  const frame = document.querySelector<HTMLIFrameElement>(IFRAME_SELECTOR)
  const win = frame?.contentWindow as (Window & { Event: typeof Event }) | null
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

function legacyKey(
  target: DocsFrame,
  type: string,
  init: { key: string; code?: string; keyCode: number; charCode?: number; shiftKey?: boolean },
): void {
  const event = new target.win.Event(type, {
    bubbles: true,
    cancelable: true,
  }) as LegacyKeyEvent
  event.key = init.key
  event.code = init.code ?? ''
  event.keyCode = init.keyCode
  event.which = init.keyCode
  event.charCode = init.charCode ?? 0
  event.shiftKey = Boolean(init.shiftKey)
  target.el.dispatchEvent(event)
}

export function createDocsIframeTarget(): InputTarget | null {
  if (!findTarget()) return null
  return {
    press(stroke: Keystroke) {
      const target = findTarget()
      if (!target) return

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
      legacyKey(target, 'keypress', {
        key: stroke.char,
        code: stroke.code ?? '',
        keyCode: codePoint,
        charCode: codePoint,
        shiftKey: stroke.shift,
      })
    },
  }
}
