export const MIN_GRADE = 0
export const MAX_GRADE = 40
export const GRADE_STEP = 0.5

export type GradeErrorReason = 'non_numeric' | 'out_of_range' | 'invalid_step'

export type GradeValidationResult =
  | { status: 'empty'; value: null }
  | { status: 'valid'; value: number }
  | { status: 'invalid'; value: null; raw: unknown; reason: GradeErrorReason }

export function isBlankGrade(raw: unknown): boolean {
  if (raw === null || raw === undefined) {
    return true
  }
  if (typeof raw === 'string' && raw.trim() === '') {
    return true
  }
  return false
}

/**
 * Validates a grade cell value against v1 rules:
 * - Blank/null/undefined/whitespace-only => 'empty' (NOT recorded, never 0)
 * - Valid numbers must be in [0, 40] in steps of 0.5
 * - Anything else (including "غ", 41, -1, 12.25) => 'invalid'
 */
export function validateGrade(raw: unknown): GradeValidationResult {
  if (isBlankGrade(raw)) {
    return { status: 'empty', value: null }
  }

  if (typeof raw === 'boolean') {
    return { status: 'invalid', value: null, raw, reason: 'non_numeric' }
  }

  let num: number
  if (typeof raw === 'number') {
    num = raw
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim()
    num = Number(trimmed)
  } else {
    return { status: 'invalid', value: null, raw, reason: 'non_numeric' }
  }

  if (!Number.isFinite(num)) {
    return { status: 'invalid', value: null, raw, reason: 'non_numeric' }
  }

  if (num < MIN_GRADE || num > MAX_GRADE) {
    return { status: 'invalid', value: null, raw, reason: 'out_of_range' }
  }

  const doubled = num / GRADE_STEP
  if (Math.abs(doubled - Math.round(doubled)) > 1e-9) {
    return { status: 'invalid', value: null, raw, reason: 'invalid_step' }
  }

  // Normalize -0 to 0
  const cleanValue = num === 0 ? 0 : num
  return { status: 'valid', value: cleanValue }
}

export interface TotalCheckResult {
  mismatch: boolean
  computedSum: number
  totalValue: number
}

function parseOptionalNumber(raw: unknown): number | null {
  if (isBlankGrade(raw) || typeof raw === 'boolean') {
    return null
  }
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN
  return Number.isFinite(num) ? num : null
}

/**
 * Checks whether the displayed total column matches the sum of selected part columns.
 * If no part columns are provided (empty array), skips the check and returns null.
 * Never modifies values; only reports whether there is a mismatch.
 */
export function checkTotal(total: unknown, parts: unknown[]): TotalCheckResult | null {
  if (parts.length === 0) {
    return null
  }

  const totalValue = parseOptionalNumber(total)
  if (totalValue === null) {
    return null
  }

  let computedSum = 0
  for (const part of parts) {
    const parsed = parseOptionalNumber(part)
    if (parsed !== null) {
      computedSum += parsed
    }
  }

  const mismatch = Math.abs(computedSum - totalValue) > 1e-6
  return { mismatch, computedSum, totalValue }
}
