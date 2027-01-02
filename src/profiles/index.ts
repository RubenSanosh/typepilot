import type { DeliveryMode, TypingProfile, TypingSettings } from '../types/index.ts'
import { normalizeCharTimings } from '../typing/charTimings.ts'

export const BUILT_IN_PROFILES: TypingProfile[] = [
  {
    id: 'natural',
    name: 'Natural',
    wpmMin: 55,
    wpmMax: 75,
    errorRate: 0.015,
    pauseFrequency: 0.3,
    correctionRate: 1,
  },
  {
    id: 'careful',
    name: 'Careful',
    wpmMin: 35,
    wpmMax: 50,
    errorRate: 0,
    pauseFrequency: 0.45,
    correctionRate: 1,
  },
  {
    id: 'brisk',
    name: 'Brisk',
    wpmMin: 80,
    wpmMax: 110,
    errorRate: 0.005,
    pauseFrequency: 0.2,
    correctionRate: 1,
  },
  {
    id: 'careless',
    name: 'Careless',
    wpmMin: 50,
    wpmMax: 75,
    errorRate: 0.05,
    pauseFrequency: 0.35,
    correctionRate: 0.5,
  },
]

export const TYPO_LEVELS = [
  { id: 'off', label: 'Off', errorRate: 0 },
  { id: 'few', label: 'Few', errorRate: 0.005 },
  { id: 'natural', label: 'Natural', errorRate: 0.015 },
  { id: 'many', label: 'Many', errorRate: 0.05 },
] as const

export type TypoLevelId = (typeof TYPO_LEVELS)[number]['id']

export function typoLevelFor(errorRate: number): TypoLevelId {
  let closest: (typeof TYPO_LEVELS)[number] = TYPO_LEVELS[0]
  for (const level of TYPO_LEVELS) {
    if (Math.abs(level.errorRate - errorRate) < Math.abs(closest.errorRate - errorRate)) {
      closest = level
    }
  }
  return closest.id
}

export const DEFAULT_SETTINGS: TypingSettings = {
  ...settingsFromProfile('natural'),
  deliveryMode: 'auto',
  fastMode: false,
}

export const CALIBRATED_PROFILE_ID = 'calibrated'
export const MIN_WPM = 5
export const MAX_WPM = 200

export function settingsFromProfile(profileId: string): Omit<TypingSettings, 'deliveryMode' | 'fastMode'> {
  const profile =
    BUILT_IN_PROFILES.find((candidate) => candidate.id === profileId) ?? BUILT_IN_PROFILES[0]
  return {
    profileId: profile.id,
    wpmMin: profile.wpmMin,
    wpmMax: profile.wpmMax,
    errorRate: profile.errorRate,
    pauseFrequency: profile.pauseFrequency,
    correctionRate: profile.correctionRate,
    charTimings: {},
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, numeric))
}

export function normalizeSettings(input: Partial<TypingSettings> | undefined | null): TypingSettings {
  const source = input ?? {}
  const base = settingsFromProfile(source.profileId ?? DEFAULT_SETTINGS.profileId)

  let wpmMin = clampNumber(source.wpmMin, MIN_WPM, MAX_WPM, base.wpmMin)
  let wpmMax = clampNumber(source.wpmMax, MIN_WPM, MAX_WPM, base.wpmMax)
  if (wpmMin > wpmMax) [wpmMin, wpmMax] = [wpmMax, wpmMin]

  const deliveryMode: DeliveryMode =
    source.deliveryMode === 'cdp' || source.deliveryMode === 'iframe' || source.deliveryMode === 'auto'
      ? source.deliveryMode
      : DEFAULT_SETTINGS.deliveryMode

  const requestedProfileId = source.profileId
  const profileId =
    requestedProfileId &&
    (requestedProfileId === 'custom' ||
      requestedProfileId === CALIBRATED_PROFILE_ID ||
      BUILT_IN_PROFILES.some((profile) => profile.id === requestedProfileId))
      ? requestedProfileId
      : base.profileId

  return {
    profileId,
    wpmMin,
    wpmMax,
    errorRate: clampNumber(source.errorRate, 0, 1, base.errorRate),
    pauseFrequency: clampNumber(source.pauseFrequency, 0, 1, base.pauseFrequency),
    correctionRate: clampNumber(source.correctionRate, 0, 1, base.correctionRate),
    deliveryMode,
    fastMode: source.fastMode === true,
    charTimings: normalizeCharTimings(source.charTimings),
  }
}
