import { describe, expect, it } from 'vitest'
import { applyInlineEdit, matchRecords } from './match.ts'

describe('matchRecords', () => {
  it('produces a clean match when numeric and string codes match', () => {
    const result = matchRecords(
      [{ rawCode: '420240098', name: 'Synthetic Student A', level: '1' }],
      [{ rawCode: 420240098, rawGrade: 35.5, sheetName: 'Grades' }],
    )

    expect(result.summary.matched).toBe(1)
    expect(result.rows[0]).toMatchObject({
      code: '420240098',
      bucket: 'matched',
      grade: 35.5,
      inPortal: true,
      inSheet: true,
    })
  })

  it('matches Arabic-Indic code in the sheet with Western digits code on the portal', () => {
    const result = matchRecords(
      [{ rawCode: '420240765', name: 'Synthetic Student Arabic Code', level: '1' }],
      [{ rawCode: '٤٢٠٢٤٠٧٦٥', rawGrade: 33, sheetName: 'Grades' }],
    )

    expect(result.summary.matched).toBe(1)
    expect(result.summary.portalOnly).toBe(0)
    expect(result.summary.sheetOnly).toBe(0)
    expect(result.rows[0]).toMatchObject({
      code: '420240765',
      bucket: 'matched',
      grade: 33,
      inPortal: true,
      inSheet: true,
    })
  })

  it('classifies portal-only students', () => {
    const result = matchRecords(
      [{ rawCode: '100000001', name: 'Synthetic Portal Only', level: '2' }],
      [],
    )

    expect(result.summary.portalOnly).toBe(1)
    expect(result.rows[0]).toMatchObject({
      code: '100000001',
      bucket: 'portal_only',
      grade: null,
      inPortal: true,
      inSheet: false,
    })
  })

  it('classifies sheet-only students', () => {
    const result = matchRecords(
      [],
      [{ rawCode: '200000001', rawGrade: 28, sheetName: 'Grades' }],
    )

    expect(result.summary.sheetOnly).toBe(1)
    expect(result.rows[0]).toMatchObject({
      code: '200000001',
      bucket: 'sheet_only',
      grade: 28,
      inPortal: false,
      inSheet: true,
    })
  })

  it('classifies on-portal students with empty grade as grade-not-recorded (not 0)', () => {
    const result = matchRecords(
      [{ rawCode: '300000001', name: 'Synthetic Blank Grade', level: '1' }],
      [{ rawCode: '300000001', rawGrade: '', sheetName: 'Grades' }],
    )

    expect(result.summary.notRecorded).toBe(1)
    expect(result.summary.matched).toBe(0)
    expect(result.rows[0]).toMatchObject({
      code: '300000001',
      bucket: 'not_recorded',
      grade: null,
    })
  })

  it('merges duplicate codes with the same grade and adds a warning', () => {
    const result = matchRecords(
      [{ rawCode: '400000001', name: 'Synthetic Same Dup', level: '3' }],
      [
        { rawCode: '400000001', rawGrade: 30, sheetName: 'Sheet1', rowNumber: 2 },
        { rawCode: '٤٠٠٠٠٠٠٠١', rawGrade: '30', sheetName: 'Sheet2', rowNumber: 5 },
      ],
    )

    expect(result.summary.matched).toBe(1)
    expect(result.summary.needsDecision).toBe(0)
    expect(result.rows[0].bucket).toBe('matched')
    expect(result.rows[0].grade).toBe(30)
    expect(result.rows[0].warnings.length).toBeGreaterThan(0)
  })

  it('flags duplicate codes with different grades as needs-decision', () => {
    const result = matchRecords(
      [{ rawCode: '500000001', name: 'Synthetic Conflict', level: '2' }],
      [
        { rawCode: '500000001', rawGrade: 25, sheetName: 'Sheet1', rowNumber: 3 },
        { rawCode: '500000001', rawGrade: 32, sheetName: 'Sheet2', rowNumber: 4 },
      ],
    )

    expect(result.summary.needsDecision).toBe(1)
    expect(result.rows[0]).toMatchObject({
      code: '500000001',
      bucket: 'needs_decision',
      reason: 'duplicate_conflict',
      grade: null,
    })
    expect(result.rows[0].duplicateValues).toHaveLength(2)
  })

  it('flags duplicate codes in the portal list as needs-decision', () => {
    const result = matchRecords(
      [
        { rawCode: '600000001', name: 'Synthetic Portal A', level: '1', rowNumber: 2 },
        { rawCode: '600000001', name: 'Synthetic Portal B', level: '1', rowNumber: 3 },
      ],
      [{ rawCode: '600000001', rawGrade: 34, sheetName: 'Grades' }],
    )

    expect(result.summary.needsDecision).toBe(1)
    expect(result.rows[0]).toMatchObject({
      code: '600000001',
      bucket: 'needs_decision',
      reason: 'portal_duplicate',
    })
  })

  it('flags non-numeric grade "غ" as needs-decision and never converts to 0', () => {
    const result = matchRecords(
      [{ rawCode: '700000001', name: 'Synthetic Absent', level: '1' }],
      [{ rawCode: '700000001', rawGrade: 'غ', sheetName: 'Grades' }],
    )

    expect(result.summary.needsDecision).toBe(1)
    expect(result.rows[0]).toMatchObject({
      code: '700000001',
      bucket: 'needs_decision',
      reason: 'invalid_grade',
      error: 'non_numeric',
      grade: null,
    })
  })

  it('handles acceptance scenario: 200 portal students, 199 matched and 1 portal-only', () => {
    const portal = Array.from({ length: 200 }, (_, i) => ({
      rawCode: String(420240000 + i),
      name: `Synthetic Student ${i}`,
      level: '1',
    }))
    const sheet = Array.from({ length: 199 }, (_, i) => ({
      rawCode: 420240000 + i,
      rawGrade: 20 + (i % 20) * 0.5,
      sheetName: 'Grades',
    }))

    const result = matchRecords(portal, sheet)
    expect(result.summary.matched).toBe(199)
    expect(result.summary.portalOnly).toBe(1)
    expect(result.summary.sheetOnly).toBe(0)
    expect(result.summary.needsDecision).toBe(0)
  })
})

describe('applyInlineEdit', () => {
  it('resolves a non-portal-duplicate needs-decision row when given a valid grade', () => {
    const result = matchRecords(
      [{ rawCode: '800000001', name: 'Synthetic Edit', level: '2' }],
      [{ rawCode: '800000001', rawGrade: 'غ', sheetName: 'Grades' }],
    )
    const updated = applyInlineEdit(result.rows[0], '31.5')
    expect(updated).toMatchObject({
      bucket: 'matched',
      grade: 31.5,
      reason: undefined,
      error: undefined,
    })
  })

  it('does not resolve a portal_duplicate row on inline edit', () => {
    const result = matchRecords(
      [
        { rawCode: '900000001', name: 'Dup A', level: '1' },
        { rawCode: '900000001', name: 'Dup B', level: '1' },
      ],
      [{ rawCode: '900000001', rawGrade: 25, sheetName: 'Grades' }],
    )
    const updated = applyInlineEdit(result.rows[0], 30)
    expect(updated).toMatchObject({
      bucket: 'needs_decision',
      reason: 'portal_duplicate',
    })
  })
})
