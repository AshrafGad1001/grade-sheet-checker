import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { exportReviewToBuffer, BUCKET_SHEET_NAMES } from './exportReview.ts'
import { matchRecords } from './match.ts'
import { normalizeCode } from './normalizeCode.ts'
import { parseWorkbook } from './parseWorkbook.ts'

function workbookToArrayBuffer(wb: XLSX.WorkBook): ArrayBuffer {
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array
  if (out instanceof ArrayBuffer) return out
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer
}

function makeSyntheticWorkbook(): ArrayBuffer {
  const wb = XLSX.utils.book_new()

  // Sheet 1: standard columns with a title row above the header row
  const s1 = XLSX.utils.aoa_to_sheet([
    ['Synthetic Course Report'],
    ['كود الطالب', 'اسم الطالب', 'المستوى', 'الدرجة'],
    [420240001, 'Synthetic Student One', 'Level 1', 35],
    ['٤٢٠٢٤٠٠٠٢', 'Synthetic Student Two', 'Level 1', 28.5],
    ['420240003', 'Synthetic Blank Grade', 'Level 2', ''],
  ])
  XLSX.utils.book_append_sheet(wb, s1, 'Grades A')

  // Sheet 2: different column order + duplicate row with same code
  const s2 = XLSX.utils.aoa_to_sheet([
    ['المستوى', 'الدرجة', 'اسم الطالب', 'كود الطالب'],
    ['Level 1', 35, 'Synthetic Student One Dup', '420240001'],
    ['Level 3', 39, 'Synthetic Student Four', '420240004'],
  ])
  XLSX.utils.book_append_sheet(wb, s2, 'Grades B')

  // Sheet 3: no recognisable header (no "اسم الطالب")
  const s3 = XLSX.utils.aoa_to_sheet([
    ['Notes'],
    ['Just some metadata row without student name column'],
  ])
  XLSX.utils.book_append_sheet(wb, s3, 'Notes')

  return workbookToArrayBuffer(wb)
}

describe('parseWorkbook', () => {
  it('reads a synthetic 3-sheet workbook, maps columns by header text, and skips headerless sheet with a warning', () => {
    const buffer = makeSyntheticWorkbook()
    const result = parseWorkbook(buffer)

    expect(result.sheets).toHaveLength(2)
    expect(result.sheets.map((s) => s.sheetName)).toEqual(['Grades A', 'Grades B'])

    // Headerless sheet skipped with warning
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0].sheetName).toBe('Notes')

    // Sheet 1 rows (mapped by header text)
    expect(result.sheets[0].rows).toHaveLength(3)
    expect(result.sheets[0].rows[0]).toMatchObject({
      sheetName: 'Grades A',
      rawCode: 420240001,
      name: 'Synthetic Student One',
      level: 'Level 1',
      rawGrade: 35,
    })

    // Arabic-Indic code preserved from parsing and normalizes cleanly
    expect(result.sheets[0].rows[1].rawCode).toBe('٤٢٠٢٤٠٠٠٢')
    expect(normalizeCode(result.sheets[0].rows[1].rawCode as string)).toBe('420240002')

    // Blank grade preserved as blank (not 0)
    expect(result.sheets[0].rows[2].rawGrade).toBe('')

    // Sheet 2 rows (different column order mapped by header text) + duplicate row
    expect(result.sheets[1].rows).toHaveLength(2)
    expect(result.sheets[1].rows[0]).toMatchObject({
      sheetName: 'Grades B',
      rawCode: '420240001',
      name: 'Synthetic Student One Dup',
      level: 'Level 1',
      rawGrade: 35,
    })
  })
})

describe('exportReview', () => {
  it('exports one sheet per bucket plus Summary, and round-trips through parseWorkbook', () => {
    const headers = ['المستوى', 'كود الطالب', 'اسم الطالب', 'الدرجة']

    const portal = [
      { rawCode: '420240001', name: 'Synthetic One', level: 'Level 1' },
      { rawCode: '420240002', name: 'Synthetic Two', level: 'Level 2' },
      { rawCode: '420240003', name: 'Synthetic Three', level: 'Level 2' },
    ]
    const sheet = [
      { rawCode: '420240001', rawGrade: 34.5, sheetName: 'Grades A' },
      { rawCode: '420240002', rawGrade: '', sheetName: 'Grades A' },
      { rawCode: '420240099', rawGrade: 20, sheetName: 'Grades A' },
    ]

    const matchResult = matchRecords(portal, sheet)
    const buffer = exportReviewToBuffer(matchResult.rows, {
      headers,
      codeColumn: 'كود الطالب',
      nameColumn: 'اسم الطالب',
      levelColumn: 'المستوى',
      gradeColumn: 'الدرجة',
    })

    // Verify all expected sheet names exist
    const wb = XLSX.read(buffer, { type: 'array' })
    expect(wb.SheetNames).toEqual([
      'Summary',
      BUCKET_SHEET_NAMES.matched,
      BUCKET_SHEET_NAMES.not_recorded,
      BUCKET_SHEET_NAMES.portal_only,
      BUCKET_SHEET_NAMES.sheet_only,
      BUCKET_SHEET_NAMES.needs_decision,
    ])

    // Round-trip: re-parse the exported workbook with parseWorkbook
    const reparsed = parseWorkbook(buffer)
    // Summary has no "اسم الطالب" so it's skipped cleanly with 1 warning; the 5 bucket sheets are parsed
    expect(reparsed.warnings).toHaveLength(1)
    expect(reparsed.warnings[0].sheetName).toBe('Summary')
    expect(reparsed.sheets).toHaveLength(5)

    // Verify input column order is preserved on Matched sheet
    const matchedSheet = reparsed.sheets.find((s) => s.sheetName === BUCKET_SHEET_NAMES.matched)!
    expect(matchedSheet.headers).toEqual(headers)
    expect(matchedSheet.rows).toHaveLength(1)
    expect(matchedSheet.rows[0]).toMatchObject({
      rawCode: '420240001',
      name: 'Synthetic One',
      level: 'Level 1',
      rawGrade: 34.5,
    })

    // Verify Not Recorded keeps blank grade (never 0)
    const notRecordedSheet = reparsed.sheets.find(
      (s) => s.sheetName === BUCKET_SHEET_NAMES.not_recorded,
    )!
    expect(notRecordedSheet.rows).toHaveLength(1)
    expect(notRecordedSheet.rows[0]).toMatchObject({
      rawCode: '420240002',
      rawGrade: '',
    })

    // Verify Portal Only and Sheet Only round-trip accurately
    const portalOnlySheet = reparsed.sheets.find(
      (s) => s.sheetName === BUCKET_SHEET_NAMES.portal_only,
    )!
    expect(portalOnlySheet.rows).toHaveLength(1)
    expect(portalOnlySheet.rows[0].rawCode).toBe('420240003')

    const sheetOnlySheet = reparsed.sheets.find(
      (s) => s.sheetName === BUCKET_SHEET_NAMES.sheet_only,
    )!
    expect(sheetOnlySheet.rows).toHaveLength(1)
    expect(sheetOnlySheet.rows[0]).toMatchObject({
      rawCode: '420240099',
      rawGrade: 20,
    })
  })
})
