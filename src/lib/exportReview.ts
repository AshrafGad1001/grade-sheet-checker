import * as XLSX from 'xlsx'
import { buildSummary, type MatchBucket, type MatchRow } from './match.ts'

export const BUCKET_SHEET_NAMES: Record<MatchBucket, string> = {
  matched: 'Matched',
  not_recorded: 'Not Recorded',
  portal_only: 'Portal Only',
  sheet_only: 'Sheet Only',
  needs_decision: 'Needs Decision',
}

export const DEFAULT_EXPORT_HEADERS = ['كود الطالب', 'اسم الطالب', 'المستوى', 'الدرجة']

export interface ExportReviewOptions {
  /** Input header row to preserve in exact column order */
  headers?: string[]
  /** Header name of the student code column */
  codeColumn?: string
  /** Header name of the student name column */
  nameColumn?: string
  /** Header name of the level column */
  levelColumn?: string
  /** Header name of the selected grade column */
  gradeColumn?: string
  /** Optional map of row.id -> original row cells keyed by header name */
  rawCellsByRowId?: Map<string, Record<string, unknown>>
}

function getBucketRows(rows: MatchRow[], bucket: MatchBucket): MatchRow[] {
  return rows.filter((r) => r.bucket === bucket)
}

function buildRowArray(row: MatchRow, headers: string[], options: ExportReviewOptions): unknown[] {
  const codeCol = options.codeColumn ?? 'كود الطالب'
  const nameCol = options.nameColumn ?? 'اسم الطالب'
  const levelCol = options.levelColumn ?? 'المستوى'
  const gradeCol = options.gradeColumn ?? 'الدرجة'
  const rawCells = options.rawCellsByRowId?.get(row.id)

  const base = headers.map((header) => {
    if (header === codeCol) {
      return row.code
    }
    if (header === nameCol) {
      return row.name ?? (rawCells ? rawCells[header] ?? '' : '')
    }
    if (header === levelCol) {
      return row.level ?? (rawCells ? rawCells[header] ?? '' : '')
    }
    if (header === gradeCol) {
      // Keep blank grades blank (never convert to 0)
      if (row.grade !== null) {
        return row.grade
      }
      if (row.bucket === 'needs_decision') {
        return Array.isArray(row.rawGrade)
          ? row.rawGrade.map((v) => String(v ?? '')).join(' | ')
          : row.rawGrade ?? ''
      }
      return ''
    }
    return rawCells ? rawCells[header] ?? '' : ''
  })

  return base
}

/**
 * Builds a SheetJS Workbook containing:
 * - Summary sheet with counts per bucket and warnings count
 * - One sheet per bucket, keeping the input column order and header row
 */
export function buildReviewWorkbook(
  rows: MatchRow[],
  options: ExportReviewOptions = {},
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new()
  const summary = buildSummary(rows)

  // Summary sheet
  const summaryData: unknown[][] = [
    ['Metric', 'Count'],
    ['Total Portal', summary.totalPortal],
    ['Total Sheet', summary.totalSheet],
    ['Matched (Ready)', summary.matched],
    ['Not Recorded (Empty Grade)', summary.notRecorded],
    ['Portal Only (Missing from Sheet)', summary.portalOnly],
    ['Sheet Only (Not on Portal)', summary.sheetOnly],
    ['Needs Decision', summary.needsDecision],
    ['Warnings', summary.warningsCount],
  ]
  const summaryWs = XLSX.utils.aoa_to_sheet(summaryData)
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary')

  const baseHeaders =
    options.headers && options.headers.length > 0 ? options.headers : DEFAULT_EXPORT_HEADERS
  const needsExtraCols = ['Reason', 'Warnings']

  const bucketOrder: MatchBucket[] = [
    'matched',
    'not_recorded',
    'portal_only',
    'sheet_only',
    'needs_decision',
  ]

  for (const bucket of bucketOrder) {
    const bucketRows = getBucketRows(rows, bucket)
    const sheetHeaders =
      bucket === 'needs_decision' ? [...baseHeaders, ...needsExtraCols] : baseHeaders

    const aoa: unknown[][] = [sheetHeaders]
    for (const row of bucketRows) {
      const values = buildRowArray(row, baseHeaders, options)
      if (bucket === 'needs_decision') {
        values.push(row.reason ?? '')
        values.push(row.warnings.join('; '))
      }
      aoa.push(values)
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    XLSX.utils.book_append_sheet(wb, ws, BUCKET_SHEET_NAMES[bucket])
  }

  return wb
}

/**
 * Exports the review workbook to an ArrayBuffer (for testing or browser download).
 */
export function exportReviewToBuffer(
  rows: MatchRow[],
  options: ExportReviewOptions = {},
): ArrayBuffer {
  const wb = buildReviewWorkbook(rows, options)
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array
  if (out instanceof ArrayBuffer) {
    return out
  }
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer
}

/**
 * Triggers a browser download of the generated review .xlsx file.
 */
export function downloadReviewWorkbook(
  rows: MatchRow[],
  filename = 'grade-review.xlsx',
  options: ExportReviewOptions = {},
): void {
  const wb = buildReviewWorkbook(rows, options)
  XLSX.writeFile(wb, filename)
}
