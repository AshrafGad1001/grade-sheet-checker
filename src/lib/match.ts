import { normalizeCode } from './normalizeCode.ts'
import { validateGrade, type GradeErrorReason } from './validate.ts'

export type MatchBucket =
  | 'matched'
  | 'not_recorded'
  | 'portal_only'
  | 'sheet_only'
  | 'needs_decision'

type DecisionReason =
  | 'portal_duplicate'
  | 'duplicate_conflict'
  | 'invalid_grade'
  | 'missing_code'

export interface PortalEntry {
  rawCode: string | number | null | undefined
  name?: string
  level?: string
  rowNumber?: number
}

export interface SheetEntry {
  rawCode: string | number | null | undefined
  rawGrade: unknown
  sheetName?: string
  rowNumber?: number
  total?: unknown
  totalMismatchWarning?: string
}

export interface MatchRow {
  id: string
  code: string
  name?: string
  level?: string
  bucket: MatchBucket
  inPortal: boolean
  inSheet: boolean
  grade: number | null
  rawGrade: unknown
  reason?: DecisionReason
  error?: GradeErrorReason
  duplicateValues?: Array<{
    value: unknown
    sheetName?: string
    rowNumber?: number
  }>
  warnings: string[]
  total?: unknown
  sheets: string[]
}

interface MatchSummary {
  totalPortal: number
  totalSheet: number
  matched: number
  notRecorded: number
  portalOnly: number
  sheetOnly: number
  needsDecision: number
  warningsCount: number
}

interface MatchResult {
  rows: MatchRow[]
  summary: MatchSummary
}

function gradeSignature(rawGrade: unknown): string {
  const result = validateGrade(rawGrade)
  if (result.status === 'valid') {
    return `valid:${result.value}`
  }
  if (result.status === 'empty') {
    return 'empty'
  }
  return `invalid:${String(rawGrade).trim()}`
}

export function buildSummary(rows: MatchRow[]): MatchSummary {
  let matched = 0
  let notRecorded = 0
  let portalOnly = 0
  let sheetOnly = 0
  let needsDecision = 0
  let warningsCount = 0
  let totalPortal = 0
  let totalSheet = 0

  for (const row of rows) {
    if (row.inPortal) totalPortal++
    if (row.inSheet) totalSheet++
    if (row.warnings.length > 0) warningsCount += row.warnings.length

    switch (row.bucket) {
      case 'matched':
        matched++
        break
      case 'not_recorded':
        notRecorded++
        break
      case 'portal_only':
        portalOnly++
        break
      case 'sheet_only':
        sheetOnly++
        break
      case 'needs_decision':
        needsDecision++
        break
    }
  }

  return {
    totalPortal,
    totalSheet,
    matched,
    notRecorded,
    portalOnly,
    sheetOnly,
    needsDecision,
    warningsCount,
  }
}

export function matchRecords(
  portalEntries: PortalEntry[],
  sheetEntries: SheetEntry[],
): MatchResult {
  const rows: MatchRow[] = []

  const portalByCode = new Map<string, PortalEntry[]>()
  portalEntries.forEach((entry, index) => {
    const code = normalizeCode(entry.rawCode)
    if (!code) {
      rows.push({
        id: `portal-missing-${index}`,
        code: '',
        name: entry.name,
        level: entry.level,
        bucket: 'needs_decision',
        inPortal: true,
        inSheet: false,
        grade: null,
        rawGrade: null,
        reason: 'missing_code',
        warnings: ['Missing student code in portal list'],
        sheets: [],
      })
      return
    }
    const existingGroup = portalByCode.get(code) ?? []
    existingGroup.push(entry)
    portalByCode.set(code, existingGroup)
  })

  const sheetByCode = new Map<string, SheetEntry[]>()
  sheetEntries.forEach((entry, index) => {
    const code = normalizeCode(entry.rawCode)
    if (!code) {
      rows.push({
        id: `sheet-missing-${index}`,
        code: '',
        bucket: 'needs_decision',
        inPortal: false,
        inSheet: true,
        grade: null,
        rawGrade: entry.rawGrade,
        reason: 'missing_code',
        warnings: ['Missing student code in grade sheet'],
        total: entry.total,
        sheets: entry.sheetName ? [entry.sheetName] : [],
      })
      return
    }
    const existingGroup = sheetByCode.get(code) ?? []
    existingGroup.push(entry)
    sheetByCode.set(code, existingGroup)
  })

  const allCodes = new Set<string>([...portalByCode.keys(), ...sheetByCode.keys()])

  for (const code of allCodes) {
    const portalGroup = portalByCode.get(code) ?? []
    const sheetGroup = sheetByCode.get(code) ?? []
    const inPortal = portalGroup.length > 0
    const inSheet = sheetGroup.length > 0

    const portalPrimary = portalGroup[0]
    const sheets = Array.from(
      new Set(sheetGroup.map((entry) => entry.sheetName).filter((name): name is string => Boolean(name))),
    )
    const warnings: string[] = []
    for (const entry of sheetGroup) {
      if (entry.totalMismatchWarning) {
        warnings.push(entry.totalMismatchWarning)
      }
    }

    if (portalGroup.length > 1) {
      rows.push({
        id: `code-${code}`,
        code,
        name: portalPrimary?.name,
        level: portalPrimary?.level,
        bucket: 'needs_decision',
        inPortal: true,
        inSheet,
        grade: null,
        rawGrade: sheetGroup.length > 0 ? sheetGroup[0].rawGrade : null,
        reason: 'portal_duplicate',
        duplicateValues: portalGroup.map((portalItem) => ({
          value: portalItem.name ?? portalItem.rawCode,
          rowNumber: portalItem.rowNumber,
        })),
        warnings: [
          ...warnings,
          `Duplicate code in portal list (${portalGroup.length} occurrences)`,
        ],
        total: sheetGroup[0]?.total,
        sheets,
      })
      continue
    }

    if (inPortal && !inSheet) {
      rows.push({
        id: `code-${code}`,
        code,
        name: portalPrimary?.name,
        level: portalPrimary?.level,
        bucket: 'portal_only',
        inPortal: true,
        inSheet: false,
        grade: null,
        rawGrade: null,
        warnings,
        sheets: [],
      })
      continue
    }

    const uniqueGradeSignatures = new Set(sheetGroup.map((entry) => gradeSignature(entry.rawGrade)))

    if (sheetGroup.length > 1 && uniqueGradeSignatures.size > 1) {
      rows.push({
        id: `code-${code}`,
        code,
        name: portalPrimary?.name,
        level: portalPrimary?.level,
        bucket: 'needs_decision',
        inPortal,
        inSheet: true,
        grade: null,
        rawGrade: sheetGroup.map((entry) => entry.rawGrade),
        reason: 'duplicate_conflict',
        duplicateValues: sheetGroup.map((entry) => ({
          value: entry.rawGrade,
          sheetName: entry.sheetName,
          rowNumber: entry.rowNumber,
        })),
        warnings: [
          ...warnings,
          `Duplicate code with conflicting grades (${sheetGroup.length} occurrences)`,
        ],
        total: sheetGroup[0]?.total,
        sheets,
      })
      continue
    }

    if (sheetGroup.length > 1 && uniqueGradeSignatures.size === 1) {
      warnings.push(
        `Duplicate code with same grade merged (${sheetGroup.length} occurrences)`,
      )
    }

    const representative = sheetGroup[0]
    const validation = validateGrade(representative.rawGrade)

    if (validation.status === 'invalid') {
      rows.push({
        id: `code-${code}`,
        code,
        name: portalPrimary?.name,
        level: portalPrimary?.level,
        bucket: 'needs_decision',
        inPortal,
        inSheet: true,
        grade: null,
        rawGrade: representative.rawGrade,
        reason: 'invalid_grade',
        error: validation.reason,
        warnings,
        total: representative.total,
        sheets,
      })
      continue
    }

    if (!inPortal && inSheet) {
      rows.push({
        id: `code-${code}`,
        code,
        bucket: 'sheet_only',
        inPortal: false,
        inSheet: true,
        grade: validation.value,
        rawGrade: representative.rawGrade,
        warnings,
        total: representative.total,
        sheets,
      })
      continue
    }

    if (validation.status === 'empty') {
      rows.push({
        id: `code-${code}`,
        code,
        name: portalPrimary?.name,
        level: portalPrimary?.level,
        bucket: 'not_recorded',
        inPortal: true,
        inSheet: true,
        grade: null,
        rawGrade: representative.rawGrade,
        warnings,
        total: representative.total,
        sheets,
      })
      continue
    }

    rows.push({
      id: `code-${code}`,
      code,
      name: portalPrimary?.name,
      level: portalPrimary?.level,
      bucket: 'matched',
      inPortal: true,
      inSheet: true,
      grade: validation.value,
      rawGrade: representative.rawGrade,
      warnings,
      total: representative.total,
      sheets,
    })
  }

  return {
    rows,
    summary: buildSummary(rows),
  }
}

export function applyInlineEdit(row: MatchRow, newRawGrade: unknown): MatchRow {
  if (row.reason === 'portal_duplicate') {
    return row
  }

  const validation = validateGrade(newRawGrade)

  if (validation.status === 'invalid') {
    return {
      ...row,
      bucket: 'needs_decision',
      grade: null,
      rawGrade: newRawGrade,
      reason: 'invalid_grade',
      error: validation.reason,
    }
  }

  if (validation.status === 'empty') {
    if (!row.inPortal) {
      return {
        ...row,
        bucket: 'sheet_only',
        grade: null,
        rawGrade: newRawGrade,
        reason: undefined,
        error: undefined,
        duplicateValues: undefined,
      }
    }
    return {
      ...row,
      bucket: row.inSheet ? 'not_recorded' : 'portal_only',
      grade: null,
      rawGrade: newRawGrade,
      reason: undefined,
      error: undefined,
      duplicateValues: undefined,
    }
  }

  return {
    ...row,
    bucket: row.inPortal ? 'matched' : 'sheet_only',
    grade: validation.value,
    rawGrade: newRawGrade,
    reason: undefined,
    error: undefined,
    duplicateValues: undefined,
  }
}
