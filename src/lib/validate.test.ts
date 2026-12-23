import { describe, expect, it } from 'vitest'
import { checkTotal, validateGrade } from './validate.ts'

describe('validateGrade', () => {
  it('accepts 0, 0.5, and 40', () => {
    expect(validateGrade(0)).toEqual({ status: 'valid', value: 0 })
    expect(validateGrade('0')).toEqual({ status: 'valid', value: 0 })
    expect(validateGrade(0.5)).toEqual({ status: 'valid', value: 0.5 })
    expect(validateGrade('0.5')).toEqual({ status: 'valid', value: 0.5 })
    expect(validateGrade(40)).toEqual({ status: 'valid', value: 40 })
    expect(validateGrade('40')).toEqual({ status: 'valid', value: 40 })
  })

  it('rejects 41 and -1 as out_of_range', () => {
    expect(validateGrade(41)).toMatchObject({ status: 'invalid', reason: 'out_of_range' })
    expect(validateGrade('41')).toMatchObject({ status: 'invalid', reason: 'out_of_range' })
    expect(validateGrade(-1)).toMatchObject({ status: 'invalid', reason: 'out_of_range' })
    expect(validateGrade('-1')).toMatchObject({ status: 'invalid', reason: 'out_of_range' })
  })

  it('rejects 12.25 as invalid_step', () => {
    expect(validateGrade(12.25)).toMatchObject({ status: 'invalid', reason: 'invalid_step' })
    expect(validateGrade('12.25')).toMatchObject({ status: 'invalid', reason: 'invalid_step' })
  })

  it('rejects non-numeric value like "غ"', () => {
    expect(validateGrade('غ')).toMatchObject({ status: 'invalid', reason: 'non_numeric' })
    expect(validateGrade('ABS')).toMatchObject({ status: 'invalid', reason: 'non_numeric' })
  })

  it('treats blank as empty (not recorded) and never as 0', () => {
    expect(validateGrade('')).toEqual({ status: 'empty', value: null })
    expect(validateGrade('   ')).toEqual({ status: 'empty', value: null })
    expect(validateGrade(null)).toEqual({ status: 'empty', value: null })
    expect(validateGrade(undefined)).toEqual({ status: 'empty', value: null })
  })
})

describe('checkTotal', () => {
  it('skips check when no part columns are selected', () => {
    expect(checkTotal(30, [])).toBeNull()
  })

  it('detects a mismatch without modifying values', () => {
    expect(checkTotal(35, [10, 10, 12])).toEqual({
      mismatch: true,
      computedSum: 32,
      totalValue: 35,
    })
  })

  it('reports no mismatch when total equals sum of parts', () => {
    expect(checkTotal(32.5, [10, 12.5, 10])).toEqual({
      mismatch: false,
      computedSum: 32.5,
      totalValue: 32.5,
    })
  })
})
