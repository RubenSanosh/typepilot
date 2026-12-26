export interface KillSwitchKeyEvent {
  altKey: boolean
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  key: string
  code?: string
}

export const KILL_SWITCH_SHORTCUT = 'Alt+Shift+X'

export function isKillSwitchEvent(event: KillSwitchKeyEvent): boolean {
  if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return false
  return event.code === 'KeyX' || event.key.toLowerCase() === 'x'
}
