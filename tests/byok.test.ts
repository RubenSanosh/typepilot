import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_BYOK_SETTINGS,
  buildByokRequest,
  isByokProvider,
  normalizeByokSettings,
  parseByokResponse,
  sendByokRequest,
  type ByokRequest,
} from '../src/ai/byok.ts'
import { loadByokSettings, saveByokSettings } from '../src/storage/api.ts'

const FAKE_KEY = 'test-key-not-real'
const base = { apiKey: FAKE_KEY, model: 'test-model', prompt: 'Hello there' }

test('builds OpenAI chat completions request with optional system message', () => {
  const built = buildByokRequest({ ...base, provider: 'openai' })
  assert.equal(built.url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(built.headers.Authorization, `Bearer ${FAKE_KEY}`)
  assert.equal(built.headers['Content-Type'], 'application/json')
  const body = JSON.parse(built.body) as { model: string; messages: { role: string; content: string }[] }
  assert.equal(body.model, 'test-model')
  assert.deepEqual(body.messages, [{ role: 'user', content: 'Hello there' }])

  const withSystem = buildByokRequest({ ...base, provider: 'openai', system: 'Be brief' })
  const systemBody = JSON.parse(withSystem.body) as { messages: { role: string; content: string }[] }
  assert.deepEqual(systemBody.messages[0], { role: 'system', content: 'Be brief' })
  assert.deepEqual(systemBody.messages[1], { role: 'user', content: 'Hello there' })
})

test('builds Anthropic messages request with browser access headers and top-level system', () => {
  const built = buildByokRequest({ ...base, provider: 'anthropic', system: 'Be brief' })
  assert.equal(built.url, 'https://api.anthropic.com/v1/messages')
  assert.equal(built.headers['x-api-key'], FAKE_KEY)
  assert.equal(built.headers['anthropic-version'], '2023-06-01')
  assert.equal(built.headers['anthropic-dangerous-direct-browser-access'], 'true')
  const body = JSON.parse(built.body) as {
    model: string
    max_tokens: number
    system: string
    messages: { role: string; content: string }[]
  }
  assert.equal(body.model, 'test-model')
  assert.ok(body.max_tokens > 0)
  assert.equal(body.system, 'Be brief')
  assert.deepEqual(body.messages, [{ role: 'user', content: 'Hello there' }])
})

test('builds Gemini request with encoded model in path and key in header only', () => {
  const built = buildByokRequest({
    ...base,
    provider: 'gemini',
    model: 'gemini-test',
    system: 'Be brief',
  })
  assert.equal(
    built.url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent',
  )
  assert.equal(built.url.includes(FAKE_KEY), false)
  assert.equal(built.headers['x-goog-api-key'], FAKE_KEY)
  const body = JSON.parse(built.body) as {
    systemInstruction: { parts: { text: string }[] }
    contents: { role: string; parts: { text: string }[] }[]
  }
  assert.deepEqual(body.systemInstruction, { parts: [{ text: 'Be brief' }] })
  assert.deepEqual(body.contents, [{ role: 'user', parts: [{ text: 'Hello there' }] }])
})

test('rejects missing fields before building or sending', async () => {
  assert.equal(isByokProvider('openai'), true)
  assert.equal(isByokProvider('other'), false)
  assert.throws(() => buildByokRequest({ ...base, provider: 'openai', apiKey: '  ' }), /API key/)
  assert.throws(() => buildByokRequest({ ...base, provider: 'openai', model: '' }), /Model/)
  assert.throws(() => buildByokRequest({ ...base, provider: 'openai', prompt: ' ' }), /Prompt/)

  let called = false
  const fetchStub = (async () => {
    called = true
    return new Response('{}', { status: 200 })
  }) as typeof fetch
  await assert.rejects(
    sendByokRequest({ ...base, provider: 'openai', apiKey: '' }, fetchStub),
    /API key/,
  )
  assert.equal(called, false)
})

test('parses text responses from each provider shape', () => {
  assert.equal(
    parseByokResponse('openai', { choices: [{ message: { content: 'hi' } }] }),
    'hi',
  )
  assert.equal(
    parseByokResponse('anthropic', {
      content: [{ type: 'text', text: 'he' }, { type: 'tool_use' }, { type: 'text', text: 'llo' }],
    }),
    'hello',
  )
  assert.equal(
    parseByokResponse('gemini', {
      candidates: [{ content: { parts: [{ text: 'he' }, { text: 'llo' }] } }],
    }),
    'hello',
  )
  assert.throws(() => parseByokResponse('openai', { choices: [] }), /Unexpected openai response/)
  assert.throws(() => parseByokResponse('anthropic', { content: [] }), /Unexpected anthropic response/)
  assert.throws(() => parseByokResponse('gemini', {}), /Unexpected gemini response/)
})

test('sendByokRequest posts built request and returns parsed text', async () => {
  let seenUrl = ''
  let seenInit: RequestInit | undefined
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seenUrl = String(input)
    seenInit = init
    return new Response(JSON.stringify({ choices: [{ message: { content: 'done' } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch

  const request: ByokRequest = { ...base, provider: 'openai' }
  const result = await sendByokRequest(request, fakeFetch)
  assert.equal(result, 'done')
  assert.equal(seenUrl, 'https://api.openai.com/v1/chat/completions')
  assert.equal(seenInit?.method, 'POST')
  assert.deepEqual(seenInit?.headers, buildByokRequest(request).headers)
  assert.equal(seenInit?.body, buildByokRequest(request).body)
})

test('sendByokRequest surfaces provider errors without leaking the key', async () => {
  const fakeFetch = (async () =>
    new Response(JSON.stringify({ error: { message: 'Invalid credentials' } }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch

  await assert.rejects(sendByokRequest({ ...base, provider: 'anthropic' }, fakeFetch), (error) => {
    const message = error instanceof Error ? error.message : String(error)
    assert.match(message, /anthropic request failed \(401\): Invalid credentials/)
    assert.equal(message.includes(FAKE_KEY), false)
    return true
  })

  const offlineFetch = (async () => {
    throw new Error('network down')
  }) as typeof fetch
  await assert.rejects(
    sendByokRequest({ ...base, provider: 'gemini' }, offlineFetch),
    /Could not reach gemini\./,
  )
})

test('normalizes BYOK settings and falls back for blank or corrupt input', () => {
  assert.deepEqual(normalizeByokSettings(undefined), DEFAULT_BYOK_SETTINGS)
  assert.deepEqual(normalizeByokSettings('bad'), DEFAULT_BYOK_SETTINGS)
  assert.deepEqual(
    normalizeByokSettings({ provider: 'anthropic', model: '  claude-test ', apiKey: '  key ' }),
    { provider: 'anthropic', model: 'claude-test', apiKey: 'key' },
  )
  assert.deepEqual(
    normalizeByokSettings({ provider: 'other', model: 3, apiKey: null }),
    DEFAULT_BYOK_SETTINGS,
  )
})

test('BYOK storage round-trips settings and handles missing or corrupt values', async () => {
  const store: Record<string, unknown> = {}
  const globals = globalThis as { chrome?: unknown }
  const previous = globals.chrome
  globals.chrome = {
    storage: {
      local: {
        get: async (keys: string[]) =>
          Object.fromEntries(keys.map((key) => [key, store[key]])),
        set: async (values: Record<string, unknown>) => {
          Object.assign(store, values)
        },
      },
    },
  }
  try {
    assert.deepEqual(await loadByokSettings(), DEFAULT_BYOK_SETTINGS)

    await saveByokSettings({ provider: 'gemini', model: ' gemini-test ', apiKey: ' key ' })
    assert.deepEqual(store['typepilot.byok'], {
      provider: 'gemini',
      model: 'gemini-test',
      apiKey: 'key',
    })
    assert.deepEqual(await loadByokSettings(), store['typepilot.byok'])

    store['typepilot.byok'] = { provider: 'bad', apiKey: 5 }
    assert.deepEqual(await loadByokSettings(), DEFAULT_BYOK_SETTINGS)

    globals.chrome = {
      storage: {
        local: {
          get: async () => {
            throw new Error('unavailable')
          },
          set: async () => {
            throw new Error('unavailable')
          },
        },
      },
    }
    await saveByokSettings(DEFAULT_BYOK_SETTINGS)
    assert.deepEqual(await loadByokSettings(), DEFAULT_BYOK_SETTINGS)
  } finally {
    globals.chrome = previous
  }
})
