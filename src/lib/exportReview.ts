import * as XLSX from 'xlsx'
import { buildSummary, type MatchBucket, type MatchRow } from './match.ts'

export const BUCKET_SHEET_NAMES: Record<MatchBucket, string> = {
  matched: 'Matched',
  not_recorded: 'Not Recorded',
  portal_only: 'Portal Only',
  sheet_only: 'Sheet Only',
  needs_decision: 'Needs Decision',
}

const DEFAULT_EXPORT_HEADERS = ['كود الطالب', 'اسم الطالب', 'المستوى', 'الدرجة']

export interface ExportReviewOptions {
  headers?: string[]
  codeColumn?: string
  nameColumn?: string
  levelColumn?: string
  gradeColumn?: string
  rawCellsByRowId?: Map<string, Record<string, unknown>>
}

function getBucketRows(rows: MatchRow[], bucket: MatchBucket): MatchRow[] {
  return rows.filter((row) => row.bucket === bucket)
}

function buildRowArray(row: MatchRow, headers: string[], options: ExportReviewOptions): unknown[] {
  const codeColumn = options.codeColumn ?? 'كود الطالب'
  const nameColumn = options.nameColumn ?? 'اسم الطالب'
  const levelColumn = options.levelColumn ?? 'المستوى'
  const gradeColumn = options.gradeColumn ?? 'الدرجة'
  const rawCells = options.rawCellsByRowId?.get(row.id)

  return headers.map((header) => {
    if (header === codeColumn) {
      return row.code
    }
    if (header === nameColumn) {
      return row.name ?? (rawCells ? rawCells[header] ?? '' : '')
    }
    if (header === levelColumn) {
      return row.level ?? (rawCells ? rawCells[header] ?? '' : '')
    }
    if (header === gradeColumn) {
      if (row.grade !== null) {
        return row.grade
      }
      if (row.bucket === 'needs_decision') {
        return Array.isArray(row.rawGrade)
          ? row.rawGrade.map((value) => String(value ?? '')).join(' | ')
          : row.rawGrade ?? ''
      }
      return ''
    }
    return rawCells ? rawCells[header] ?? '' : ''
  })
}

function buildReviewWorkbook(
  rows: MatchRow[],
  options: ExportReviewOptions = {},
): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new()
  const summary = buildSummary(rows)

  const summaryRows: unknown[][] = [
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
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows)
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary')

  const baseHeaders =
    options.headers && options.headers.length > 0 ? options.headers : DEFAULT_EXPORT_HEADERS
  const needsDecisionExtraColumns = ['Reason', 'Warnings']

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
      bucket === 'needs_decision' ? [...baseHeaders, ...needsDecisionExtraColumns] : baseHeaders

    const sheetMatrix: unknown[][] = [sheetHeaders]
    for (const row of bucketRows) {
      const rowValues = buildRowArray(row, baseHeaders, options)
      if (bucket === 'needs_decision') {
        rowValues.push(row.reason ?? '')
        rowValues.push(row.warnings.join('; '))
      }
      sheetMatrix.push(rowValues)
    }

    const bucketSheet = XLSX.utils.aoa_to_sheet(sheetMatrix)
    XLSX.utils.book_append_sheet(workbook, bucketSheet, BUCKET_SHEET_NAMES[bucket])
  }

  return workbook
}

export function exportReviewToBuffer(
  rows: MatchRow[],
  options: ExportReviewOptions = {},
): ArrayBuffer {
  const workbook = buildReviewWorkbook(rows, options)
  const output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as
    | ArrayBuffer
    | Uint8Array
  if (output instanceof ArrayBuffer) {
    return output
  }
  return output.buffer.slice(output.byteOffset, output.byteOffset + output.byteLength) as ArrayBuffer
}
