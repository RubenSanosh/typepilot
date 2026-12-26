import assert from 'node:assert/strict'
import test from 'node:test'
import { adjacentKey, chooseMistake, type MistakePlan } from '../src/typing/mistakes.ts'
import { planCorrection } from '../src/typing/corrections.ts'

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('adjacentKey picks a QWERTY neighbor and preserves case', () => {
  assert.ok(['q', 'w', 's', 'z'].includes(adjacentKey('a', () => 0)))
  assert.ok(['W', 'Q', 'S', 'Z'].includes(adjacentKey('A', () => 0)))
  for (let code = 97; code <= 122; code += 1) {
    const letter = String.fromCharCode(code)
    const neighbor = adjacentKey(letter, mulberry32(code))
    assert.notEqual(neighbor, letter)
    assert.match(neighbor, /^[a-z]$/)
  }
})

test('adjacentKey uses top-row digit neighbors only, never numpad neighbors', () => {
  const topRow = '1234567890'
  for (let i = 0; i < topRow.length; i += 1) {
    const digit = topRow[i]
    const allowed = [topRow[i - 1], topRow[i + 1]].filter(Boolean)
    for (let seed = 1; seed <= 20; seed += 1) {
      const neighbor = adjacentKey(digit, mulberry32(seed * 131 + i))
      assert.ok(allowed.includes(neighbor), `${digit} -> ${neighbor}`)
      assert.match(neighbor, /^[0-9]$/)
      assert.notEqual(neighbor, digit)
    }
  }
  assert.equal(adjacentKey('1', () => 0), '2')
  assert.equal(adjacentKey('5', () => 0), '4')
  assert.equal(adjacentKey('0', () => 0.999), '9')
  assert.ok(!['4', '5'].includes(adjacentKey('1', () => 0)))
})

test('chooseMistake never fires on whitespace, punctuation, non-ASCII, edges, or errorRate 0', () => {
  const text = 'a b\nc\td1!é🙂x'
  const always = () => 0
  assert.equal(chooseMistake(text, 2, 0, always), null)
  assert.equal(chooseMistake(text, 0, 1, always), null)
  assert.equal(chooseMistake(text, text.length - 1, 1, always), null)
  for (const index of [1, 3, 5, 8, 9, 10]) {
    assert.equal(chooseMistake(text, index, 1, always), null, `index ${index}`)
  }
  assert.notEqual(chooseMistake(text, 2, 1, always), null)
  assert.notEqual(chooseMistake(text, 7, 1, always), null)
})

test('chooseMistake generates top-row adjacent digit errors on numeric text', () => {
  const topRow = '1234567890'
  const text = 'x 1234567890 9876543210 y'
  let adjacentDigitMistakes = 0
  for (let seed = 1; seed <= 120; seed += 1) {
    for (let index = 1; index < text.length - 1; index += 1) {
      const plan = chooseMistake(text, index, 0.8, mulberry32(seed * 53 + index))
      if (!plan) continue
      if (/^[0-9]$/.test(plan.original)) assert.notEqual(plan.type, 'capitalization')
      if (plan.type === 'adjacent_key' && /^[0-9]$/.test(plan.original)) {
        adjacentDigitMistakes += 1
        const position = topRow.indexOf(plan.original)
        const allowed = [topRow[position - 1], topRow[position + 1]].filter(Boolean)
        assert.ok(allowed.includes(plan.wrong), `${plan.original} -> ${plan.wrong}`)
      }
      if (plan.type === 'extra_letter' && /^[0-9]$/.test(plan.original)) {
        assert.equal(plan.wrong, plan.original + plan.original)
      }
      if (plan.type === 'transposed' && /^[0-9]/.test(plan.original)) {
        assert.equal(plan.wrong, plan.original[1] + plan.original[0])
      }
      assert.equal(plan.original, text.slice(index, index + plan.consumed))
    }
  }
  assert.ok(adjacentDigitMistakes > 0)
})

test('chooseMistake produces valid plans for every v1 mistake type', () => {
  const text = 'Abc Def Ghi'
  const seen = new Set<string>()
  for (let seed = 1; seed <= 80; seed += 1) {
    for (let index = 1; index < text.length - 1; index += 1) {
      const plan = chooseMistake(text, index, 1, mulberry32(seed * 97 + index))
      if (!plan) continue
      seen.add(plan.type)
      assert.equal(plan.position, index)
      assert.equal(plan.original, text.slice(index, index + plan.consumed))
      assert.ok(plan.notice === 'immediate' || plan.notice === 'delayed')
      if (plan.type === 'adjacent_key') {
        assert.equal(plan.wrong.length, 1)
        assert.notEqual(plan.wrong.toLowerCase(), plan.original.toLowerCase())
        assert.equal(plan.wrong === plan.wrong.toUpperCase(), plan.original === plan.original.toUpperCase())
      } else if (plan.type === 'extra_letter') {
        assert.equal(plan.wrong, plan.original + plan.original)
        assert.equal(plan.consumed, 1)
      } else if (plan.type === 'capitalization') {
        assert.match(plan.original, /^[A-Z]$/)
        assert.equal(plan.wrong, plan.original.toLowerCase())
      } else if (plan.type === 'transposed') {
        assert.equal(plan.original.length, 2)
        assert.equal(plan.wrong, plan.original[1] + plan.original[0])
        assert.notEqual(plan.original[0].toLowerCase(), plan.original[1].toLowerCase())
      } else {
        assert.fail(`unexpected mistake type ${plan.type}`)
      }
    }
  }
  assert.deepEqual(
    [...seen].sort(),
    ['adjacent_key', 'capitalization', 'extra_letter', 'transposed'],
  )
})

test('chooseMistake is deterministic for a given seed', () => {
  const text = 'Hello World again'
  const first = chooseMistake(text, 6, 0.8, mulberry32(42))
  const second = chooseMistake(text, 6, 0.8, mulberry32(42))
  assert.deepEqual(first, second)
})

test('planCorrection removes the typo and restores the exact source text', () => {
  const mistake: MistakePlan = {
    type: 'transposed',
    position: 3,
    original: 'ab',
    wrong: 'ba',
    consumed: 2,
    notice: 'delayed',
  }
  const correction = planCorrection(mistake, 0.7, mulberry32(11))
  assert.equal(correction.backspaces, 2)
  assert.deepEqual(correction.retype, ['a', 'b'])
  assert.ok(correction.noticeMs >= 120 && correction.noticeMs <= 1200)

  const model = ('xy' + mistake.wrong).split('')
  model.length -= correction.backspaces
  model.push(...correction.retype)
  assert.equal(model.join(''), 'xy' + mistake.original)
})

test('planCorrection notice pauses stay in range and shrink with correctionRate', () => {
  const immediateMistake: MistakePlan = {
    type: 'adjacent_key',
    position: 1,
    original: 'e',
    wrong: 'r',
    consumed: 1,
    notice: 'immediate',
  }
  const delayedMistake: MistakePlan = { ...immediateMistake, notice: 'delayed' }
  for (let seed = 1; seed <= 200; seed += 1) {
    const early = planCorrection(immediateMistake, 1, mulberry32(seed)).noticeMs
    assert.ok(early >= 120 && early <= 450, `early ${early}`)
    const late = planCorrection(delayedMistake, 0, mulberry32(seed)).noticeMs
    assert.ok(late >= 400 && late <= 1200, `late ${late}`)
  }

  const meanAt = (rate: number): number => {
    const random = mulberry32(5)
    let sum = 0
    for (let i = 0; i < 300; i += 1) sum += planCorrection(delayedMistake, rate, random).noticeMs
    return sum / 300
  }
  assert.ok(meanAt(1) < meanAt(0))
})
