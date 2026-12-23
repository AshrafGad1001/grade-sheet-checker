import * as XLSX from 'xlsx'
import { checkTotal } from './validate.ts'

export const HEADER_MARKER = 'اسم الطالب'

export interface ParsedSheet {
  sheetName: string
  /** 0-based index of the detected header row */
  headerRowIndex: number
  /** Ordered list of trimmed header names */
  headers: string[]
  /** Data rows keyed by header name, with Excel 1-based row number */
  rows: ParsedDataRow[]
}

export interface ParsedDataRow {
  rowNumber: number
  cells: Record<string, unknown>
}

export interface WorkbookWarning {
  sheetName: string
  message: string
}

export interface ColumnMapping {
  codeColumn: string
  nameColumn: string
  levelColumn?: string
  gradeColumn?: string
  totalColumn?: string
  partColumns?: string[]
}

export interface ExtractedSheetRow {
  sheetName: string
  rowNumber: number
  rawCode: unknown
  name: string
  level: string
  rawGrade: unknown
  total?: unknown
  totalMismatchWarning?: string
  /** Original cells keyed by header name so export can preserve input column order */
  cells: Record<string, unknown>
}

export interface ParsedWorkbook {
  sheets: ParsedSheet[]
  warnings: WorkbookWarning[]
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

function isRowEmpty(cells: unknown[]): boolean {
  return cells.every((c) => c === null || c === undefined || String(c).trim() === '')
}

/**
 * Reads a workbook ArrayBuffer and detects every sheet's header row by finding
 * the cell containing "اسم الطالب". Sheets without a recognisable header are
 * skipped with a warning instead of throwing.
 */
export function inspectWorkbook(data: ArrayBuffer): ParsedWorkbook {
  const workbook = XLSX.read(data, { type: 'array' })
  const sheets: ParsedSheet[] = []
  const warnings: WorkbookWarning[] = []

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName]
    if (!worksheet) {
      warnings.push({ sheetName, message: `Sheet "${sheetName}" could not be read and was skipped.` })
      continue
    }

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: '',
      raw: true,
    })

    const headerRowIndex = matrix.findIndex((row) =>
      row.some((cell) => cellToString(cell).includes(HEADER_MARKER)),
    )

    if (headerRowIndex === -1) {
      warnings.push({
        sheetName,
        message: `Sheet "${sheetName}" skipped: no header row containing "${HEADER_MARKER}" was found.`,
      })
      continue
    }

    const rawHeaders = matrix[headerRowIndex]
    // Keep non-empty header names, deduplicating if a sheet repeats a header
    const seen = new Map<string, number>()
    const headers: string[] = []
    const colIndexes: number[] = []

    rawHeaders.forEach((cell, colIdx) => {
      const base = cellToString(cell)
      if (!base) return
      const count = seen.get(base) ?? 0
      seen.set(base, count + 1)
      const headerName = count === 0 ? base : `${base} (${count + 1})`
      headers.push(headerName)
      colIndexes.push(colIdx)
    })

    const rows: ParsedDataRow[] = []
    for (let r = headerRowIndex + 1; r < matrix.length; r++) {
      const rawRow = matrix[r]
      if (!rawRow || isRowEmpty(rawRow)) continue

      const cells: Record<string, unknown> = {}
      let hasMappedValue = false
      for (let i = 0; i < headers.length; i++) {
        const val = rawRow[colIndexes[i]] ?? ''
        cells[headers[i]] = val
        if (val !== '' && val !== null && val !== undefined) {
          hasMappedValue = true
        }
      }
      if (!hasMappedValue) continue

      rows.push({
        rowNumber: r + 1, // 1-based Excel row number
        cells,
      })
    }

    sheets.push({
      sheetName,
      headerRowIndex,
      headers,
      rows,
    })
  }

  return { sheets, warnings }
}

/**
 * Finds the best-matching header name by keyword(s), returning undefined if none match.
 */
export function findHeaderByKeywords(headers: string[], keywords: string[]): string | undefined {
  for (const kw of keywords) {
    const match = headers.find((h) => h.includes(kw))
    if (match) return match
  }
  return undefined
}

/**
 * Extracts typed rows from a parsed sheet using header-text column mapping.
 */
export function extractSheetRows(
  sheet: ParsedSheet,
  mapping: ColumnMapping,
): ExtractedSheetRow[] {
  const { codeColumn, nameColumn, levelColumn, gradeColumn, totalColumn, partColumns } = mapping

  return sheet.rows.map((row) => {
    const rawCode = row.cells[codeColumn]
    const name = cellToString(row.cells[nameColumn])
    const level = levelColumn ? cellToString(row.cells[levelColumn]) : ''
    const rawGrade = gradeColumn ? row.cells[gradeColumn] : ''
    const total = totalColumn ? row.cells[totalColumn] : undefined

    let totalMismatchWarning: string | undefined
    if (totalColumn && partColumns && partColumns.length > 0) {
      const partValues = partColumns.map((col) => row.cells[col])
      const result = checkTotal(total, partValues)
      if (result && result.mismatch) {
        totalMismatchWarning = `Total mismatch: displayed ${result.totalValue} vs sum of parts ${result.computedSum}`
      }
    }

    return {
      sheetName: sheet.sheetName,
      rowNumber: row.rowNumber,
      rawCode,
      name,
      level,
      rawGrade,
      total,
      totalMismatchWarning,
      cells: row.cells,
    }
  })
}

export interface ParseWorkbookResult {
  sheets: Array<{
    sheetName: string
    headers: string[]
    rows: ExtractedSheetRow[]
  }>
  warnings: WorkbookWarning[]
}

/**
 * Convenience function that reads a multi-sheet workbook ArrayBuffer and maps columns
 * by header text for each sheet that has a recognisable header row.
 */
export function parseWorkbook(
  data: ArrayBuffer,
  options?: {
    mapping?: Partial<ColumnMapping>
    sheetNames?: string[]
  },
): ParseWorkbookResult {
  const inspection = inspectWorkbook(data)
  const selectedNames = options?.sheetNames ? new Set(options.sheetNames) : null

  const sheets = inspection.sheets
    .filter((s) => (selectedNames ? selectedNames.has(s.sheetName) : true))
    .map((sheet) => {
      const codeColumn =
        options?.mapping?.codeColumn ??
        findHeaderByKeywords(sheet.headers, ['كود الطالب', 'الكود', 'كود', 'Code', 'ID']) ??
        ''
      const nameColumn =
        options?.mapping?.nameColumn ??
        findHeaderByKeywords(sheet.headers, [HEADER_MARKER, 'الاسم', 'Name']) ??
        HEADER_MARKER
      const levelColumn =
        options?.mapping?.levelColumn ??
        findHeaderByKeywords(sheet.headers, ['المستوى', 'الفرقة', 'Level'])
      const gradeColumn =
        options?.mapping?.gradeColumn ??
        findHeaderByKeywords(sheet.headers, ['الدرجة', 'درجة', 'Grade', 'Score'])
      const totalColumn = options?.mapping?.totalColumn
      const partColumns = options?.mapping?.partColumns

      return {
        sheetName: sheet.sheetName,
        headers: sheet.headers,
        rows: extractSheetRows(sheet, {
          codeColumn,
          nameColumn,
          levelColumn,
          gradeColumn,
          totalColumn,
          partColumns,
        }),
      }
    })

  return { sheets, warnings: inspection.warnings }
}
