import type { TypingSettings } from '../types/index.ts'
import { normalizeSettings } from '../profiles/index.ts'

export interface WpmDraft {
  wpmMin: string
  wpmMax: string
}

export function draftFromSettings(
  settings: Pick<TypingSettings, 'wpmMin' | 'wpmMax'>,
): WpmDraft {
  return {
    wpmMin: String(settings.wpmMin),
    wpmMax: String(settings.wpmMax),
  }
}

export function parseDraftNumber(raw: string): number | null {
  if (raw.trim() === '') return null
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
}

export function commitWpmDraft(previous: TypingSettings, draft: WpmDraft): TypingSettings {
  const wpmMin = parseDraftNumber(draft.wpmMin)
  const wpmMax = parseDraftNumber(draft.wpmMax)
  if (wpmMin === null && wpmMax === null) return previous

  const next: TypingSettings = { ...previous }
  if (wpmMin !== null) next.wpmMin = wpmMin
  if (wpmMax !== null) next.wpmMax = wpmMax
  const normalized = normalizeSettings(next)
  if (normalized.wpmMin !== previous.wpmMin || normalized.wpmMax !== previous.wpmMax) {
    return { ...normalized, profileId: 'custom' }
  }
  return normalized
}
