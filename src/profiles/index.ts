import type { DeliveryMode, TypingProfile, TypingSettings } from '../types/index.ts'

export const BUILT_IN_PROFILES: TypingProfile[] = [
  {
    id: 'natural',
    name: 'Natural',
    wpmMin: 55,
    wpmMax: 75,
    errorRate: 0,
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
    errorRate: 0,
    pauseFrequency: 0.2,
    correctionRate: 1,
  },
]

export const DEFAULT_SETTINGS: TypingSettings = {
  ...settingsFromProfile('natural'),
  deliveryMode: 'auto',
}

export const MIN_WPM = 5
export const MAX_WPM = 200

export function settingsFromProfile(profileId: string): Omit<TypingSettings, 'deliveryMode'> {
  const profile =
    BUILT_IN_PROFILES.find((candidate) => candidate.id === profileId) ?? BUILT_IN_PROFILES[0]
  return {
    profileId: profile.id,
    wpmMin: profile.wpmMin,
    wpmMax: profile.wpmMax,
    errorRate: profile.errorRate,
    pauseFrequency: profile.pauseFrequency,
    correctionRate: profile.correctionRate,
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
  }
}
