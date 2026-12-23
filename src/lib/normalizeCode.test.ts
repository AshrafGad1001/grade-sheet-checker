import { describe, expect, it } from 'vitest'
import { normalizeCode } from './normalizeCode.ts'

describe('normalizeCode', () => {
  it('trims leading and trailing whitespace', () => {
    expect(normalizeCode('  420240098  ')).toBe('420240098')
  })

  it('strips internal spaces', () => {
    expect(normalizeCode('420 240 098')).toBe('420240098')
    expect(normalizeCode('420\t240\n098')).toBe('420240098')
  })

  it('converts Arabic-Indic digits to Western digits', () => {
    expect(normalizeCode('٤٢٠٢٤٠٠٩٨')).toBe('420240098')
    expect(normalizeCode(' ٤٢٠ ٢٤٠٠٩٨ ')).toBe('420240098')
  })

  it('turns 420240098.0 into 420240098', () => {
    expect(normalizeCode('420240098.0')).toBe('420240098')
    expect(normalizeCode('420240098.00')).toBe('420240098')
    expect(normalizeCode(420240098.0)).toBe('420240098')
  })

  it('leaves clean codes unchanged', () => {
    expect(normalizeCode('420240098')).toBe('420240098')
    expect(normalizeCode(420240098)).toBe('420240098')
  })

  it('returns empty string for null or undefined', () => {
    expect(normalizeCode(null)).toBe('')
    expect(normalizeCode(undefined)).toBe('')
  })
})
