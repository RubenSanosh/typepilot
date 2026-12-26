import type { Rng } from './delays.ts'
import type { MistakePlan } from './mistakes.ts'

export interface CorrectionPlan {
  backspaces: number
  retype: string[]
  noticeMs: number
}

const IMMEDIATE_MIN_MS = 120
const IMMEDIATE_MAX_MS = 450
const DELAYED_MIN_MS = 400
const DELAYED_MAX_MS = 1200

export function expectedNoticeMs(correctionRate: number): number {
  const skill = Math.min(1, Math.max(0, correctionRate))
  const immediateChance = 0.3575 + 0.45 * skill
  const immediateMean = IMMEDIATE_MIN_MS + ((IMMEDIATE_MAX_MS - IMMEDIATE_MIN_MS) * (1 - 0.4 * skill)) / 2
  const delayedMean = DELAYED_MIN_MS + ((DELAYED_MAX_MS - DELAYED_MIN_MS) * (1 - 0.3 * skill)) / 2
  return immediateChance * immediateMean + (1 - immediateChance) * delayedMean
}

// correctionRate is a speed/consistency knob: higher catches mistakes sooner
// and shortens the pause before Backspace.
export function planCorrection(
  mistake: MistakePlan,
  correctionRate: number,
  random: Rng = Math.random,
): CorrectionPlan {
  const skill = Math.min(1, Math.max(0, correctionRate))
  const immediateChance =
    mistake.notice === 'immediate' ? 0.55 + 0.45 * skill : 0.45 * skill
  const immediate = random() < immediateChance

  const min = immediate ? IMMEDIATE_MIN_MS : DELAYED_MIN_MS
  const fullSpan = immediate ? IMMEDIATE_MAX_MS - IMMEDIATE_MIN_MS : DELAYED_MAX_MS - DELAYED_MIN_MS
  const span = fullSpan * (immediate ? 1 - 0.4 * skill : 1 - 0.3 * skill)
  const noticeMs = min + random() * span

  return {
    backspaces: [...mistake.wrong].length,
    retype: [...mistake.original],
    noticeMs,
  }
}
