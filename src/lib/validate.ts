const MIN_GRADE = 0
const MAX_GRADE = 40
const GRADE_STEP = 0.5
const FLOAT_TOLERANCE = 1e-9
const TOTAL_MISMATCH_TOLERANCE = 1e-6

export type GradeErrorReason = 'non_numeric' | 'out_of_range' | 'invalid_step'

type GradeValidationResult =
  | { status: 'empty'; value: null }
  | { status: 'valid'; value: number }
  | { status: 'invalid'; value: null; raw: unknown; reason: GradeErrorReason }

function isBlankGrade(raw: unknown): boolean {
  if (raw === null || raw === undefined) {
    return true
  }
  return typeof raw === 'string' && raw.trim() === ''
}

export function validateGrade(raw: unknown): GradeValidationResult {
  if (isBlankGrade(raw)) {
    return { status: 'empty', value: null }
  }

  if (typeof raw === 'boolean') {
    return { status: 'invalid', value: null, raw, reason: 'non_numeric' }
  }

  let numericValue: number
  if (typeof raw === 'number') {
    numericValue = raw
  } else if (typeof raw === 'string') {
    numericValue = Number(raw.trim())
  } else {
    return { status: 'invalid', value: null, raw, reason: 'non_numeric' }
  }

  if (!Number.isFinite(numericValue)) {
    return { status: 'invalid', value: null, raw, reason: 'non_numeric' }
  }

  if (numericValue < MIN_GRADE || numericValue > MAX_GRADE) {
    return { status: 'invalid', value: null, raw, reason: 'out_of_range' }
  }

  const halfStepCount = numericValue / GRADE_STEP
  if (Math.abs(halfStepCount - Math.round(halfStepCount)) > FLOAT_TOLERANCE) {
    return { status: 'invalid', value: null, raw, reason: 'invalid_step' }
  }

  const normalizedValue = numericValue === 0 ? 0 : numericValue
  return { status: 'valid', value: normalizedValue }
}

interface TotalCheckResult {
  mismatch: boolean
  computedSum: number
  totalValue: number
}

function parseOptionalNumber(raw: unknown): number | null {
  if (isBlankGrade(raw) || typeof raw === 'boolean') {
    return null
  }
  const parsed =
    typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.trim()) : NaN
  return Number.isFinite(parsed) ? parsed : null
}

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
    const parsedPart = parseOptionalNumber(part)
    if (parsedPart !== null) {
      computedSum += parsedPart
    }
  }

  const mismatch = Math.abs(computedSum - totalValue) > TOTAL_MISMATCH_TOLERANCE
  return { mismatch, computedSum, totalValue }
}
