import { useEffect, useState } from 'react'
import eulaText from '../../legal/EULA.md?raw'
import privacyPolicyText from '../../legal/Privacy-Policy.md?raw'
import websiteDisclaimerText from '../../legal/Website-Disclaimer.md?raw'
import type {
  DeliveryMode,
  ExtensionMessage,
  StartTypingResponse,
  StatusResponse,
  TypingSettings,
  TypingState,
  TypingStats,
} from '../types/index.ts'
import {
  BUILT_IN_PROFILES,
  CALIBRATED_PROFILE_ID,
  DEFAULT_SETTINGS,
  MAX_WPM,
  MIN_WPM,
  normalizeSettings,
  settingsFromProfile,
} from '../profiles/index.ts'
import { loadCalibration, loadDraft, loadSettings, saveDraft, saveSettings } from '../storage/api.ts'
import { isKillSwitchEvent } from '../content/killSwitch.ts'
import PracticeTest from './PracticeTest.tsx'
import {
  commitWpmDraft,
  draftFromSettings,
  parseDraftNumber,
  type WpmDraft,
} from './wpmDraft.ts'
import {
  applyCalibration,
  resolveCalibrationSettings,
  type CalibrationProfile,
} from '../typing/calibration.ts'

const STATE_LABELS: Record<TypingState, string> = {
  idle: 'Idle',
  running: 'Typing',
  done: 'Done',
  stopped: 'Stopped',
  error: 'Error',
}

function formatNumber(value: number, digits = 0): string {
  return value.toFixed(digits)
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`
}

function formatPercent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`
}

const TYPO_MAX_PERCENT = 25

function displayLegalText(markdown: string): string {
  return markdown.replace(/ ?\[REVIEW\][^\n]*/g, '')
}

const LEGAL_DOCUMENTS = [
  { label: 'End User License Agreement (EULA)', text: displayLegalText(eulaText) },
  { label: 'Privacy Policy', text: displayLegalText(privacyPolicyText) },
  { label: 'Website Disclaimer', text: displayLegalText(websiteDisclaimerText) },
]

function TermsNotice({ onAgree }: { onAgree: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-notice-title"
      aria-describedby="terms-notice-body"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        boxSizing: 'border-box',
        background: 'rgba(0, 0, 0, 0.72)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxHeight: 'calc(100vh - 32px)',
          overflowY: 'auto',
          boxSizing: 'border-box',
          padding: 16,
          background: '#18181b',
          border: '1px solid #3f3f46',
          borderRadius: 10,
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
        }}
      >
        <h2 id="terms-notice-title" style={{ fontSize: 14, margin: '0 0 8px' }}>
          Terms, Disclaimer &amp; Licensing
        </h2>
        <p id="terms-notice-body" style={{ fontSize: 12, lineHeight: 1.5, color: '#d4d4d8', margin: '0 0 8px' }}>
          By clicking &apos;I Agree&apos; below the user accepts these terms. Using TypePilot means you
          agree to the End User License Agreement (EULA), Privacy Policy, Website Disclaimer, and
          licensing terms.
        </p>
        <p style={{ fontSize: 11, lineHeight: 1.5, color: '#9ca3af', margin: '0 0 12px' }}>
          Do not use TypePilot for academic dishonesty or to violate any institution, employer, or platform
          policy. If you do not agree, close this popup and uninstall TypePilot.
        </p>
        <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
          {LEGAL_DOCUMENTS.map((document) => (
            <details
              key={document.label}
              style={{
                background: '#111113',
                border: '1px solid #2f2f36',
                borderRadius: 6,
                padding: '6px 8px',
              }}
            >
              <summary style={{ fontSize: 11, fontWeight: 600, color: '#d4d4d8', cursor: 'pointer' }}>
                {document.label}
              </summary>
              <pre
                style={{
                  margin: '8px 0 0',
                  maxHeight: 150,
                  overflowY: 'auto',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  fontSize: 10,
                  lineHeight: 1.5,
                  color: '#a1a1aa',
                  fontFamily: 'inherit',
                }}
              >
                {document.text}
              </pre>
            </details>
          ))}
        </div>
        <button
          type="button"
          autoFocus
          onClick={onAgree}
          style={{
            width: '100%',
            padding: '8px 12px',
            border: 0,
            borderRadius: 6,
            background: '#34d399',
            color: '#0f0f0f',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          I Agree
        </button>
      </div>
    </div>
  )
}

const labelStyle = { fontSize: 11, color: '#9ca3af', display: 'block', marginBottom: 2 } as const
const inputStyle = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '6px 8px',
  background: '#1a1a1a',
  color: '#e5e5e5',
  border: '1px solid #333',
  borderRadius: 4,
  fontSize: 12,
} as const

export default function App() {
  const [showTermsNotice, setShowTermsNotice] = useState(true)
  const [text, setText] = useState('')
  const [settings, setSettings] = useState<TypingSettings>(DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const [state, setState] = useState<TypingState>('idle')
  const [statusText, setStatusText] = useState('Idle')
  const [stats, setStats] = useState<TypingStats | null>(null)
  const [totalChars, setTotalChars] = useState(0)
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode | undefined>()
  const [calibration, setCalibration] = useState<CalibrationProfile | null>(null)
  const [wpmDraft, setWpmDraft] = useState<WpmDraft>(() => draftFromSettings(DEFAULT_SETTINGS))
  const [view, setView] = useState<'typing' | 'practice'>('typing')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [storedSettings, storedDraft, storedCalibration] = await Promise.all([
        loadSettings(),
        loadDraft(),
        loadCalibration(),
      ])
      if (cancelled) return
      const resolvedSettings = resolveCalibrationSettings(storedSettings, storedCalibration)
      if (resolvedSettings !== storedSettings) void saveSettings(resolvedSettings)
      setSettings(resolvedSettings)
      setWpmDraft(draftFromSettings(resolvedSettings))
      setCalibration(storedCalibration)
      setText(storedDraft)
      setLoaded(true)
      try {
        const status = (await chrome.runtime.sendMessage({ type: 'GET_STATUS' })) as
          | StatusResponse
          | undefined
        if (cancelled || !status || status.state === 'idle') return
        setState(status.state)
        setStatusText(status.message ?? STATE_LABELS[status.state])
        setTotalChars(status.totalChars ?? 0)
        setDeliveryMode(status.deliveryMode)
        setStats(status.stats ?? null)
      } catch {
        // background not ready yet
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!loaded) return
    const timer = setTimeout(() => {
      void saveDraft(text)
    }, 250)
    return () => clearTimeout(timer)
  }, [text, loaded])

  useEffect(() => {
    const listener = (raw: unknown) => {
      const message = raw as ExtensionMessage
      if (message.type === 'TYPING_STATE') {
        const payload = message.payload
        if (payload?.state) {
          setState(payload.state)
          setStatusText(payload.message ?? STATE_LABELS[payload.state])
        }
        if (payload?.totalChars !== undefined) setTotalChars(payload.totalChars)
        if (payload?.deliveryMode) setDeliveryMode(payload.deliveryMode)
        if (payload?.stats) setStats(payload.stats)
        return
      }
      if (message.type === 'STATS_UPDATE') {
        if (message.payload?.stats) setStats(message.payload.stats)
        if (message.payload?.totalChars !== undefined) setTotalChars(message.payload.totalChars)
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }, [])

  useEffect(() => {
    const killSwitch = (event: KeyboardEvent) => {
      if (!isKillSwitchEvent(event)) return
      event.preventDefault()
      void chrome.runtime.sendMessage({ type: 'STOP_TYPING' }).catch(() => {})
    }
    window.addEventListener('keydown', killSwitch, true)
    return () => window.removeEventListener('keydown', killSwitch, true)
  }, [])

  function updateSettings(patch: Partial<TypingSettings>): void {
    setSettings((previous) => {
      const next = { ...previous, ...patch }
      void saveSettings(next)
      return next
    })
  }

  function chooseProfile(profileId: string): void {
    if (profileId === 'custom') {
      updateSettings({ profileId: 'custom' })
      return
    }
    if (profileId === CALIBRATED_PROFILE_ID) {
      if (calibration) {
        const next = applyCalibration(settings, calibration)
        updateSettings(next)
        setWpmDraft(draftFromSettings(next))
      }
      return
    }
    const base = settingsFromProfile(profileId)
    const next = { ...base, profileId }
    updateSettings(next)
    setWpmDraft(draftFromSettings(next))
  }

  function updateWpmDraft(field: 'wpmMin' | 'wpmMax', raw: string): void {
    setWpmDraft((previous) => ({ ...previous, [field]: raw }))
    const value = parseDraftNumber(raw)
    if (value === null || value < MIN_WPM || value > MAX_WPM) return
    updateSettings({ [field]: value, profileId: 'custom' } as Partial<TypingSettings>)
  }

  function clampWpm(): void {
    const next = commitWpmDraft(settings, wpmDraft)
    if (next !== settings) updateSettings(next)
    setWpmDraft(draftFromSettings(next))
  }

  async function start(): Promise<void> {
    if (!text || state === 'running') return
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) {
      setState('error')
      setStatusText('No active tab')
      return
    }
    const normalized = normalizeSettings(settings)
    setSettings(normalized)
    setWpmDraft(draftFromSettings(normalized))
    void saveSettings(normalized)
    try {
      const response = (await chrome.runtime.sendMessage({
        type: 'START_TYPING',
        payload: {
          text,
          settings: normalized,
          tabId: tab.id,
          deliveryMode: normalized.deliveryMode,
        },
      })) as StartTypingResponse | undefined
      if (response?.ok) {
        setState('running')
        setStats(null)
        setTotalChars([...text].length)
        setDeliveryMode(response.deliveryMode)
        setStatusText(response.deliveryMode === 'cdp' ? 'Typing (DevTools protocol)' : 'Typing (iframe fallback)')
      } else {
        setState('error')
        setStatusText(response?.error ?? 'Could not start')
      }
    } catch {
      setState('error')
      setStatusText('Open a Google Doc first')
    }
  }

  async function stop(): Promise<void> {
    try {
      await chrome.runtime.sendMessage({ type: 'STOP_TYPING' })
    } catch {
      // ignore
    }
  }

  const running = state === 'running'
  const progress = totalChars > 0 && stats ? Math.min(100, (stats.charsTyped / totalChars) * 100) : 0
  const profileValue =
    settings.profileId === CALIBRATED_PROFILE_ID && calibration
      ? CALIBRATED_PROFILE_ID
      : BUILT_IN_PROFILES.some((profile) => profile.id === settings.profileId)
        ? settings.profileId
        : 'custom'

  return (
    <div
      style={{
        width: 360,
        padding: 16,
        background: '#0f0f0f',
        color: '#e5e5e5',
        fontFamily: 'system-ui, sans-serif',
        borderRadius: 12,
        boxShadow: 'inset 0 0 0 1px #2a2a2a',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h1 style={{ fontSize: 14, margin: 0 }}>TypePilot</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            aria-pressed={view === 'practice'}
            onClick={() => setView(view === 'practice' ? 'typing' : 'practice')}
            style={{
              fontSize: 11,
              padding: '4px 8px',
              borderRadius: 6,
              border: '1px solid #333',
              background: view === 'practice' ? '#232325' : '#1a1a1a',
              color: '#d4d4d8',
              cursor: 'pointer',
            }}
          >
            {view === 'practice' ? 'Back to typing' : 'Practice typing'}
          </button>
          <span style={{ fontSize: 11, color: state === 'error' ? '#f87171' : '#9ca3af' }}>
            {deliveryMode === 'cdp' ? 'CDP' : deliveryMode === 'iframe' ? 'iframe' : ''}
          </span>
        </div>
      </div>

      {view === 'practice' ? (
        <PracticeTest onSaved={setCalibration} />
      ) : (
        <>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={7}
        placeholder="Paste text to type into the open Google Doc"
        style={{ ...inputStyle, marginBottom: 8, resize: 'vertical' }}
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
        <div>
          <label style={labelStyle} htmlFor="profile">Profile</label>
          <select
            id="profile"
            value={profileValue}
            onChange={(event) => chooseProfile(event.target.value)}
            style={inputStyle}
          >
            {BUILT_IN_PROFILES.map((profile) => (
              <option key={profile.id} value={profile.id}>{profile.name}</option>
            ))}
            {calibration && (
              <option value={CALIBRATED_PROFILE_ID}>My typing</option>
            )}
            <option value="custom">Custom</option>
          </select>
        </div>
        <div>
          <label style={labelStyle} htmlFor="delivery">Delivery</label>
          <select
            id="delivery"
            value={settings.deliveryMode}
            onChange={(event) => updateSettings({ deliveryMode: event.target.value as DeliveryMode })}
            style={inputStyle}
          >
            <option value="auto">Auto (CDP, then iframe)</option>
            <option value="cdp">DevTools protocol</option>
            <option value="iframe">Iframe fallback</option>
          </select>
        </div>
      </div>

      <label
        htmlFor="fastMode"
        style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, fontSize: 11, color: '#9ca3af', cursor: 'pointer' }}
      >
        <input
          id="fastMode"
          type="checkbox"
          checked={settings.fastMode}
          onChange={(event) => updateSettings({ fastMode: event.target.checked })}
          style={{ accentColor: '#34d399', margin: 0 }}
        />
        Fast mode (real keys, no pauses or typos)
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
        <div>
          <label style={labelStyle} htmlFor="wpmMin">Min WPM ({MIN_WPM}–{MAX_WPM})</label>
          <input
            id="wpmMin"
            type="number"
            min={MIN_WPM}
            max={MAX_WPM}
            value={wpmDraft.wpmMin}
            onChange={(event) => updateWpmDraft('wpmMin', event.target.value)}
            onBlur={clampWpm}
            style={inputStyle}
          />
        </div>
        <div>
          <label style={labelStyle} htmlFor="wpmMax">Max WPM</label>
          <input
            id="wpmMax"
            type="number"
            min={MIN_WPM}
            max={MAX_WPM}
            value={wpmDraft.wpmMax}
            onChange={(event) => updateWpmDraft('wpmMax', event.target.value)}
            onBlur={clampWpm}
            style={inputStyle}
          />
        </div>
      </div>

      <div style={{ marginBottom: 10 }}>
        <label style={labelStyle} htmlFor="pause">
          Pause frequency: {Math.round(settings.pauseFrequency * 100)}%
        </label>
        <input
          id="pause"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.pauseFrequency}
          onChange={(event) => updateSettings({ pauseFrequency: Number(event.target.value), profileId: 'custom' })}
          style={{ width: '100%' }}
        />
      </div>

      <div style={{ marginBottom: 10 }}>
        <label style={labelStyle} htmlFor="typos">Typo rate: {formatPercent(settings.errorRate)}</label>
        <input
          id="typos"
          type="range"
          min={0}
          max={TYPO_MAX_PERCENT}
          step={0.5}
          value={Math.min(TYPO_MAX_PERCENT, settings.errorRate * 100)}
          onChange={(event) =>
            updateSettings({ errorRate: Number(event.target.value) / 100, profileId: 'custom' })
          }
          style={{ width: '100%' }}
        />
      </div>

      <div style={{ marginBottom: 10 }}>
        <label style={labelStyle} htmlFor="correction">
          Correction speed: {Math.round(settings.correctionRate * 100)}%
        </label>
        <input
          id="correction"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.correctionRate}
          onChange={(event) => updateSettings({ correctionRate: Number(event.target.value), profileId: 'custom' })}
          style={{ width: '100%' }}
        />
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button
          type="button"
          onClick={() => void start()}
          disabled={running || !text}
          style={{
            fontSize: 12,
            padding: '8px 12px',
            borderRadius: 6,
            border: 0,
            fontWeight: 600,
            background: '#34d399',
            color: '#0f0f0f',
            cursor: running || !text ? 'default' : 'pointer',
            opacity: running || !text ? 0.5 : 1,
          }}
        >
          Start typing
        </button>
        <button
          type="button"
          onClick={() => void stop()}
          disabled={!running}
          style={{
            fontSize: 12,
            padding: '8px 12px',
            borderRadius: 6,
            border: 0,
            fontWeight: 600,
            background: '#dc2626',
            color: '#ffffff',
            cursor: running ? 'pointer' : 'default',
            opacity: running ? 1 : 0.5,
          }}
        >
          Stop
        </button>
      </div>

      <div style={{ fontSize: 12, color: state === 'error' ? '#f87171' : '#9ca3af', marginBottom: 6 }}>
        {statusText}
      </div>

      {totalChars > 0 && (
        <div style={{ height: 4, background: '#262626', borderRadius: 2, marginBottom: 8 }}>
          <div style={{ height: 4, width: `${progress}%`, background: '#34d399', borderRadius: 2 }} />
        </div>
      )}

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, fontSize: 11, color: '#9ca3af' }}>
          <div>{stats.charsTyped}{totalChars > 0 ? `/${totalChars}` : ''} chars</div>
          <div>{stats.wordsTyped} words</div>
          <div>{formatNumber(stats.effectiveWpm, 1)} wpm</div>
          <div>{formatSeconds(stats.sessionDuration)}</div>
        </div>
      )}

      {stats && (stats.mistakesGenerated > 0 || stats.correctionsPerformed > 0) && (
        <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>
          {stats.mistakesGenerated} typos, {stats.correctionsPerformed} corrected
        </div>
      )}

      <p style={{ fontSize: 10, color: '#6b7280', marginBottom: 0, marginTop: 10 }}>
        Click inside the document before starting. Chrome shows a debugging notice while typing.
        <br />
        Kill switch: Alt+Shift+X (works while typing, popup closed)
      </p>
        </>
      )}

      {showTermsNotice && <TermsNotice onAgree={() => setShowTermsNotice(false)} />}
    </div>
  )
}
