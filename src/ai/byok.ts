export type ByokProvider = 'openai' | 'anthropic' | 'gemini'

export interface ByokRequest {
  provider: ByokProvider
  apiKey: string
  model: string
  prompt: string
  system?: string
}

export interface BuiltByokRequest {
  url: string
  headers: Record<string, string>
  body: string
}

export interface ByokSettings {
  provider: ByokProvider
  model: string
  apiKey: string
}

export const DEFAULT_BYOK_SETTINGS: ByokSettings = {
  provider: 'openai',
  model: '',
  apiKey: '',
}

const ANTHROPIC_VERSION = '2023-06-01'
const ANTHROPIC_MAX_TOKENS = 2048

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function normalizeByokSettings(input: unknown): ByokSettings {
  if (!isRecord(input)) return { ...DEFAULT_BYOK_SETTINGS }
  return {
    provider: isByokProvider(input.provider) ? input.provider : DEFAULT_BYOK_SETTINGS.provider,
    model: typeof input.model === 'string' ? input.model.trim() : '',
    apiKey: typeof input.apiKey === 'string' ? input.apiKey.trim() : '',
  }
}

function requireText(name: string, value: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new Error(`${name} is required.`)
  return trimmed
}

export function isByokProvider(value: unknown): value is ByokProvider {
  return value === 'openai' || value === 'anthropic' || value === 'gemini'
}

export function buildByokRequest(request: ByokRequest): BuiltByokRequest {
  const apiKey = requireText('API key', request.apiKey)
  const model = requireText('Model', request.model)
  const prompt = requireText('Prompt', request.prompt)
  const system = request.system?.trim() || undefined

  if (request.provider === 'openai') {
    return {
      url: 'https://api.openai.com/v1/chat/completions',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
      }),
    }
  }

  if (request.provider === 'anthropic') {
    return {
      url: 'https://api.anthropic.com/v1/messages',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: ANTHROPIC_MAX_TOKENS,
        ...(system ? { system } : {}),
        messages: [{ role: 'user', content: prompt }],
      }),
    }
  }

  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
    }),
  }
}

export function parseByokResponse(provider: ByokProvider, payload: unknown): string {
  const text = extractText(provider, payload)
  if (!text) throw new Error(`Unexpected ${provider} response.`)
  return text
}

function extractText(provider: ByokProvider, payload: unknown): string | null {
  if (!isRecord(payload)) return null

  if (provider === 'openai') {
    const choices = payload.choices
    if (!Array.isArray(choices) || !isRecord(choices[0])) return null
    const message = choices[0].message
    if (!isRecord(message) || typeof message.content !== 'string') return null
    return message.content
  }

  if (provider === 'anthropic') {
    const content = payload.content
    if (!Array.isArray(content)) return null
    const text = content
      .filter((block): block is Record<string, unknown> => isRecord(block) && block.type === 'text')
      .map((block) => (typeof block.text === 'string' ? block.text : ''))
      .join('')
    return text || null
  }

  const candidates = payload.candidates
  if (!Array.isArray(candidates) || !isRecord(candidates[0])) return null
  const content = candidates[0].content
  if (!isRecord(content) || !Array.isArray(content.parts)) return null
  const text = content.parts
    .filter(isRecord)
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('')
  return text || null
}

function errorDetail(payload: unknown): string | null {
  if (!isRecord(payload) || !isRecord(payload.error)) return null
  return typeof payload.error.message === 'string' ? payload.error.message : null
}

export async function sendByokRequest(
  request: ByokRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const built = buildByokRequest(request)
  let response: Response
  try {
    response = await fetchImpl(built.url, {
      method: 'POST',
      headers: built.headers,
      body: built.body,
    })
  } catch {
    throw new Error(`Could not reach ${request.provider}.`)
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const detail = errorDetail(payload)
    throw new Error(
      `${request.provider} request failed (${response.status})${detail ? `: ${detail}` : ''}`,
    )
  }
  return parseByokResponse(request.provider, payload)
}
