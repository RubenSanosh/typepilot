import { useRef, useState, type KeyboardEvent } from 'react'
import { saveCalibration } from '../storage/api.ts'
import {
  EMPTY_PRACTICE_STATE,
  PRACTICE_PASSAGE,
  applyPracticeKey,
  buildCalibrationProfile,
  wpmForIntervalMs,
  type CalibrationProfile,
} from '../typing/calibration.ts'

const MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

export default function PracticeTest({
  onSaved,
}: {
  onSaved: (profile: CalibrationProfile) => void
}) {
  const [state, setState] = useState(EMPTY_PRACTICE_STATE)
  const [result, setResult] = useState<CalibrationProfile | null>(null)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.ctrlKey || event.metaKey || event.altKey || state.completed) return
    const key = event.key
    if (key.length !== 1 && key !== 'Backspace' && key !== 'Enter') return
    event.preventDefault()
    const next = applyPracticeKey(state, key, Date.now(), PRACTICE_PASSAGE)
    if (next === state) return
    setState(next)
    if (!next.completed) return
    const profile = buildCalibrationProfile(next.events, Date.now())
    setResult(profile)
    if (!profile) return
    setSaveState('saving')
    void saveCalibration(profile).then((saved) => {
      if (saved) {
        onSaved(profile)
        setSaveState('saved')
      } else {
        setSaveState('error')
      }
    })
  }

  function reset(): void {
    setState(EMPTY_PRACTICE_STATE)
    setResult(null)
    setSaveState('idle')
    inputRef.current?.focus()
  }

  const timingEntries = result ? Object.values(result.charTimings) : []
  const timedKeys = timingEntries.length
  const fastestKey = timedKeys > 0 ? Math.min(...timingEntries.map((entry) => entry.minMs)) : 0
  const slowestKey = timedKeys > 0 ? Math.max(...timingEntries.map((entry) => entry.maxMs)) : 0

  return (
    <div>
      <p style={{ fontSize: 12, lineHeight: 1.5, color: '#9ca3af', margin: '0 0 8px' }}>
        Type the passage below to measure your own pace. Fix every typo with Backspace as you
        go &mdash; TypePilot uses your corrections to gauge your correction speed. TypePilot saves
        it as My typing.
      </p>

      <div
        onClick={() => inputRef.current?.focus()}
        style={{
          fontFamily: MONO_FONT,
          fontSize: 13,
          lineHeight: 1.7,
          padding: 12,
          marginBottom: 8,
          background: '#141415',
          border: `1px solid ${focused ? '#34d399' : '#2a2a2a'}`,
          borderRadius: 8,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          cursor: 'text',
        }}
      >
        {Array.from(PRACTICE_PASSAGE).map((char, index) => {
          const typedChar = state.typed[index]
          const isCurrent = focused && !state.completed && index === state.typed.length
          const color =
            typedChar === undefined ? '#e5e5e5' : typedChar === char ? '#71717a' : '#f87171'
          return (
            <span
              key={index}
              style={{
                color,
                borderBottom: isCurrent ? '2px solid #34d399' : '2px solid transparent',
              }}
            >
              {char}
            </span>
          )
        })}
      </div>

      <input
        ref={inputRef}
        type="text"
        value=""
        readOnly
        autoFocus
        placeholder={focused ? '' : 'Click here, then type the passage'}
        aria-label="Practice typing input"
        autoComplete="off"
        spellCheck={false}
        onKeyDown={handleKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPaste={(event) => event.preventDefault()}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          padding: '8px 12px',
          marginBottom: 8,
          background: '#1a1a1a',
          color: '#e5e5e5',
          border: `1px solid ${focused ? '#34d399' : '#333'}`,
          borderRadius: 8,
          fontSize: 12,
          outline: 'none',
          cursor: 'text',
        }}
      />

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 11,
          color: '#9ca3af',
          marginBottom: 8,
        }}
      >
        <span>{focused ? 'Typing' : 'Click the field above and type the passage'}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {state.typed.length}/{PRACTICE_PASSAGE.length}
        </span>
      </div>

      {state.completed && (
        <div>
          {result ? (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 4,
                  fontSize: 11,
                  color: '#9ca3af',
                  marginBottom: 8,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <div>
                  Range {result.wpmMin}–{result.wpmMax} wpm
                </div>
                <div>Median {Math.round(wpmForIntervalMs(result.medianIntervalMs))} wpm</div>
                <div>Errors {Math.round(result.errorRate * 100)}%</div>
                <div>{result.samples} samples</div>
                <div>Keys timed {timedKeys}</div>
                <div>
                  {timedKeys > 0 ? `${fastestKey}–${slowestKey} ms` : '—'}
                </div>
              </div>
              {saveState === 'saved' && (
                <p style={{ fontSize: 11, color: '#34d399', margin: '0 0 8px' }}>
                  Saved. Pick My typing in Profile.
                </p>
              )}
              {saveState === 'saving' && (
                <p style={{ fontSize: 11, color: '#9ca3af', margin: '0 0 8px' }}>Saving…</p>
              )}
              {saveState === 'error' && (
                <p style={{ fontSize: 11, color: '#f87171', margin: '0 0 8px' }}>
                  Could not save calibration. Try again.
                </p>
              )}
            </>
          ) : (
            <p style={{ fontSize: 11, color: '#f87171', margin: '0 0 8px' }}>
              Not enough samples. Try again.
            </p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{
              fontSize: 12,
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid #333',
              background: '#1a1a1a',
              color: '#e5e5e5',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
