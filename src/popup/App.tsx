import { useState } from 'react'
import type { TypingSettings } from '../types/index.ts'

const DEFAULT_SETTINGS: TypingSettings = {
  profileId: 'default',
  wpmMin: 55,
  wpmMax: 75,
  errorRate: 0,
  pauseFrequency: 0.3,
  correctionRate: 1,
}

export default function App() {
  const [text, setText] = useState('')
  const [status, setStatus] = useState('Idle')

  async function start() {
    if (!text) return
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) {
      setStatus('No active tab')
      return
    }
    try {
      const response = (await chrome.tabs.sendMessage(tab.id, {
        type: 'START_TYPING',
        payload: { text, settings: DEFAULT_SETTINGS },
      })) as { ok?: boolean } | undefined
      setStatus(response?.ok ? 'Typing' : 'Open a Google Doc first')
    } catch {
      setStatus('Open a Google Doc first')
    }
  }

  return (
    <div style={{ width: 360, padding: 16, background: '#0f0f0f', color: '#e5e5e5' }}>
      <h1 style={{ fontSize: 14, margin: 0 }}>TypePilot</h1>
      <p style={{ fontSize: 12, color: '#9ca3af' }}>{status}</p>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={8}
        placeholder="Paste text to type into the open Google Doc"
        style={{
          width: '100%',
          boxSizing: 'border-box',
          marginBottom: 8,
          padding: 8,
          background: '#1a1a1a',
          color: '#e5e5e5',
          border: '1px solid #333',
          fontSize: 12,
        }}
      />
      <button type="button" onClick={start} style={{ fontSize: 12, padding: '6px 12px' }}>
        Start typing
      </button>
    </div>
  )
}
