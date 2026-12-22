import type { Keystroke } from './engine.ts'

export interface StrokeCounts {
  charsTyped: number
  wordsTyped: number
  mistakesGenerated: number
  correctionsPerformed: number
}

export interface StrokeCounter {
  record(stroke: Keystroke): StrokeCounts
  counts(): StrokeCounts
  finish(completed: boolean): StrokeCounts
}

export function createStrokeCounter(): StrokeCounter {
  let charsTyped = 0
  let wordsTyped = 0
  let mistakesGenerated = 0
  let correctionsPerformed = 0
  let previousRole: Keystroke['role']

  const countChar = (stroke: Keystroke): void => {
    if (stroke.key === 'Backspace') return
    charsTyped += 1
    if (stroke.char === ' ') wordsTyped += 1
  }

  const snapshot = (extraWord = 0): StrokeCounts => ({
    charsTyped,
    wordsTyped: wordsTyped + extraWord,
    mistakesGenerated,
    correctionsPerformed,
  })

  return {
    record(stroke) {
      if (stroke.role === 'mistake') {
        if (previousRole !== 'mistake') mistakesGenerated += 1
      } else {
        if (stroke.role === 'correction' && previousRole !== 'correction') correctionsPerformed += 1
        countChar(stroke)
      }
      previousRole = stroke.role
      return snapshot()
    },
    counts() {
      return snapshot()
    },
    finish(completed) {
      return snapshot(completed && charsTyped > 0 ? 1 : 0)
    },
  }
}
