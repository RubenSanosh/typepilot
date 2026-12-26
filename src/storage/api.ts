import type { TypingSettings } from '../types/index.ts'
import type { CalibrationProfile } from '../typing/calibration.ts'
import { DEFAULT_SETTINGS, normalizeSettings } from '../profiles/index.ts'
import { normalizeCalibration } from '../typing/calibration.ts'

const SETTINGS_KEY = 'typepilot.settings'
const DRAFT_KEY = 'typepilot.draft'
const CALIBRATION_KEY = 'typepilot.calibration'

export async function loadSettings(): Promise<TypingSettings> {
  try {
    const stored = await chrome.storage.local.get([SETTINGS_KEY])
    return normalizeSettings(stored[SETTINGS_KEY] as Partial<TypingSettings> | undefined)
  } catch {
    return DEFAULT_SETTINGS
  }
}

export async function saveSettings(settings: TypingSettings): Promise<void> {
  try {
    await chrome.storage.local.set({ [SETTINGS_KEY]: normalizeSettings(settings) })
  } catch {
    // storage can be unavailable in tests or restricted contexts
  }
}

export async function loadDraft(): Promise<string> {
  try {
    const stored = await chrome.storage.local.get([DRAFT_KEY])
    const value = stored[DRAFT_KEY]
    return typeof value === 'string' ? value : ''
  } catch {
    return ''
  }
}

export async function saveDraft(text: string): Promise<void> {
  try {
    await chrome.storage.local.set({ [DRAFT_KEY]: text })
  } catch {
    // ignore
  }
}

export async function loadCalibration(): Promise<CalibrationProfile | null> {
  try {
    const stored = await chrome.storage.local.get([CALIBRATION_KEY])
    return normalizeCalibration(stored[CALIBRATION_KEY])
  } catch {
    return null
  }
}

export async function saveCalibration(profile: CalibrationProfile): Promise<void> {
  const normalized = normalizeCalibration(profile)
  if (!normalized) return
  try {
    await chrome.storage.local.set({ [CALIBRATION_KEY]: normalized })
  } catch {
    // ignore
  }
}
