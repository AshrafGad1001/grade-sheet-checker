import { useRef, useState, type DragEvent } from 'react'
import {
  extractSheetRows,
  findHeaderByKeywords,
  HEADER_MARKER,
  inspectWorkbook,
  type ExtractedSheetRow,
  type ParsedSheet,
  type ParsedWorkbook,
} from '../lib/parseWorkbook.ts'
import type { PortalEntry, SheetEntry } from '../lib/match.ts'

export interface UploadCompletePayload {
  portalEntries: PortalEntry[]
  sheetEntries: SheetEntry[]
  exportHeaders: string[]
  codeColumn: string
  nameColumn: string
  levelColumn?: string
  gradeColumn: string
}

interface UploadProps {
  onMatch: (payload: UploadCompletePayload) => void
}

function formatCellPreview(val: unknown): string {
  if (val === null || val === undefined) return ''
  return String(val)
}

export default function Upload({ onMatch }: UploadProps) {
  const gradeInputRef = useRef<HTMLInputElement>(null)
  const portalInputRef = useRef<HTMLInputElement>(null)

  const [gradeFileName, setGradeFileName] = useState('')
  const [gradeWorkbook, setGradeWorkbook] = useState<ParsedWorkbook | null>(null)
  const [selectedGradeSheets, setSelectedGradeSheets] = useState<string[]>([])
  const [gradeCodeCol, setGradeCodeCol] = useState('')
  const [gradeNameCol, setGradeNameCol] = useState('')
  const [gradeLevelCol, setGradeLevelCol] = useState('')
  const [gradeValueCol, setGradeValueCol] = useState('')
  const [gradeTotalCol, setGradeTotalCol] = useState('')
  const [gradePartCols, setGradePartCols] = useState<string[]>([])
  const [gradeDragging, setGradeDragging] = useState(false)

  const [useSameFile, setUseSameFile] = useState(false)
  const [portalFileName, setPortalFileName] = useState('')
  const [portalWorkbook, setPortalWorkbook] = useState<ParsedWorkbook | null>(null)
  const [selectedPortalSheet, setSelectedPortalSheet] = useState('')
  const [portalCodeCol, setPortalCodeCol] = useState('')
  const [portalNameCol, setPortalNameCol] = useState('')
  const [portalLevelCol, setPortalLevelCol] = useState('')
  const [portalDragging, setPortalDragging] = useState(false)

  const [fileError, setFileError] = useState('')

  function applyGradeDefaults(wb: ParsedWorkbook) {
    if (wb.sheets.length === 0) {
      setSelectedGradeSheets([])
      setGradeCodeCol('')
      setGradeNameCol('')
      setGradeLevelCol('')
      setGradeValueCol('')
      setGradeTotalCol('')
      setGradePartCols([])
      return
    }
    const first = wb.sheets[0]
    setSelectedGradeSheets(wb.sheets.map((s) => s.sheetName))
    setGradeCodeCol(
      findHeaderByKeywords(first.headers, ['كود الطالب', 'الكود', 'كود', 'Code', 'ID']) ??
        first.headers[0] ??
        '',
    )
    setGradeNameCol(
      findHeaderByKeywords(first.headers, [HEADER_MARKER, 'الاسم', 'Name']) ?? '',
    )
    setGradeLevelCol(
      findHeaderByKeywords(first.headers, ['المستوى', 'الفرقة', 'Level']) ?? '',
    )
    setGradeValueCol(
      findHeaderByKeywords(first.headers, ['الدرجة', 'درجة', 'Grade', 'Score']) ?? '',
    )
    setGradeTotalCol(findHeaderByKeywords(first.headers, ['إجمالي', 'الإجمالي', 'Total']) ?? '')
    setGradePartCols([])
  }

  function applyPortalDefaults(wb: ParsedWorkbook) {
    if (wb.sheets.length === 0) {
      setSelectedPortalSheet('')
      setPortalCodeCol('')
      setPortalNameCol('')
      setPortalLevelCol('')
      return
    }
    const first = wb.sheets[0]
    setSelectedPortalSheet(first.sheetName)
    setPortalCodeCol(
      findHeaderByKeywords(first.headers, ['كود الطالب', 'الكود', 'كود', 'Code', 'ID']) ??
        first.headers[0] ??
        '',
    )
    setPortalNameCol(
      findHeaderByKeywords(first.headers, [HEADER_MARKER, 'الاسم', 'Name']) ?? '',
    )
    setPortalLevelCol(
      findHeaderByKeywords(first.headers, ['المستوى', 'الفرقة', 'Level']) ?? '',
    )
  }

  async function handleFile(file: File, target: 'grade' | 'portal') {
    setFileError('')
    try {
      const buffer = await file.arrayBuffer()
      const parsed = inspectWorkbook(buffer)
      if (target === 'grade') {
        setGradeFileName(file.name)
        setGradeWorkbook(parsed)
        applyGradeDefaults(parsed)
        if (useSameFile) {
          setPortalFileName(file.name)
          setPortalWorkbook(parsed)
          applyPortalDefaults(parsed)
        }
      } else {
        setPortalFileName(file.name)
        setPortalWorkbook(parsed)
        applyPortalDefaults(parsed)
      }
    } catch {
      setFileError('تعذّر قراءة الملف. تأكد أنه بصيغة xls أو xlsx أو csv صالحة.')
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>, target: 'grade' | 'portal') {
    e.preventDefault()
    if (target === 'grade') setGradeDragging(false)
    else setPortalDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) {
      void handleFile(file, target)
    }
  }

  function toggleSameFile(checked: boolean) {
    setUseSameFile(checked)
    if (checked && gradeWorkbook) {
      setPortalFileName(gradeFileName)
      setPortalWorkbook(gradeWorkbook)
      applyPortalDefaults(gradeWorkbook)
    }
  }

  function toggleGradeSheet(sheetName: string) {
    setSelectedGradeSheets((prev) =>
      prev.includes(sheetName) ? prev.filter((s) => s !== sheetName) : [...prev, sheetName],
    )
  }

  function togglePartColumn(col: string) {
    setGradePartCols((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col],
    )
  }

  const activePortalWorkbook = useSameFile ? gradeWorkbook : portalWorkbook
  const gradePreviewSheet: ParsedSheet | undefined = gradeWorkbook?.sheets.find((s) =>
    selectedGradeSheets.includes(s.sheetName),
  )
  const portalPreviewSheet: ParsedSheet | undefined = activePortalWorkbook?.sheets.find(
    (s) => s.sheetName === selectedPortalSheet,
  )

  const gradeHeaders = gradePreviewSheet?.headers ?? []
  const portalHeaders = portalPreviewSheet?.headers ?? []

  const canMatch =
    Boolean(gradeWorkbook) &&
    selectedGradeSheets.length > 0 &&
    Boolean(gradeCodeCol) &&
    Boolean(gradeValueCol) &&
    Boolean(activePortalWorkbook) &&
    Boolean(portalPreviewSheet) &&
    Boolean(portalCodeCol)

  function handleRunMatch() {
    if (!gradeWorkbook || !activePortalWorkbook || !portalPreviewSheet || !canMatch) return

    const sheetEntries: SheetEntry[] = []
    for (const sheetName of selectedGradeSheets) {
      const sheet = gradeWorkbook.sheets.find((s) => s.sheetName === sheetName)
      if (!sheet) continue
      const extracted: ExtractedSheetRow[] = extractSheetRows(sheet, {
        codeColumn: gradeCodeCol,
        nameColumn: gradeNameCol,
        levelColumn: gradeLevelCol || undefined,
        gradeColumn: gradeValueCol,
        totalColumn: gradeTotalCol || undefined,
        partColumns: gradePartCols.length > 0 ? gradePartCols : undefined,
      })
      for (const row of extracted) {
        sheetEntries.push({
          rawCode: row.rawCode as string | number | null | undefined,
          rawGrade: row.rawGrade,
          sheetName: row.sheetName,
          rowNumber: row.rowNumber,
          total: row.total,
          totalMismatchWarning: row.totalMismatchWarning,
        })
      }
    }

    const portalExtracted = extractSheetRows(portalPreviewSheet, {
      codeColumn: portalCodeCol,
      nameColumn: portalNameCol,
      levelColumn: portalLevelCol || undefined,
    })

    const portalEntries: PortalEntry[] = portalExtracted.map((row) => ({
      rawCode: row.rawCode as string | number | null | undefined,
      name: row.name,
      level: row.level,
      rowNumber: row.rowNumber,
    }))

    onMatch({
      portalEntries,
      sheetEntries,
      exportHeaders: gradeHeaders.length > 0 ? gradeHeaders : portalHeaders,
      codeColumn: gradeCodeCol,
      nameColumn: gradeNameCol || HEADER_MARKER,
      levelColumn: gradeLevelCol || undefined,
      gradeColumn: gradeValueCol,
    })
  }

  return (
    <div>
      {fileError && <div className="alert alert-danger">{fileError}</div>}

      <div className="upload-grid">
        {/* Grade Sheet Card */}
        <section className="card">
          <h2>١. شيت الدرجات</h2>
          <div
            className={`dropzone ${gradeDragging ? 'dragging' : ''}`}
            onClick={() => gradeInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setGradeDragging(true)
            }}
            onDragLeave={() => setGradeDragging(false)}
            onDrop={(e) => onDrop(e, 'grade')}
          >
            <strong>اسحب ملف شيت الدرجات هنا أو اضغط للاختيار</strong>
            <span>يدعم ملفات xls و xlsx و csv (يتم القراءة محلياً فقط)</span>
            {gradeFileName && <div className="file-name">{gradeFileName}</div>}
          </div>
          <input
            ref={gradeInputRef}
            type="file"
            accept=".xls,.xlsx,.csv"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleFile(file, 'grade')
            }}
          />

          {gradeWorkbook && (
            <>
              {gradeWorkbook.warnings.length > 0 && (
                <div className="alert alert-warning">
                  <strong>شيتات تم تخطيها (لم يُعثر على صف العناوين "{HEADER_MARKER}"):</strong>
                  <ul className="note-list">
                    {gradeWorkbook.warnings.map((w, idx) => (
                      <li key={idx} className="warn">
                        {w.sheetName}: {w.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {gradeWorkbook.sheets.length > 0 && (
                <>
                  <h3>اختر الشيت/الشيتات</h3>
                  <div className="checkbox-list">
                    {gradeWorkbook.sheets.map((s) => (
                      <label key={s.sheetName} className="checkbox-item">
                        <input
                          type="checkbox"
                          checked={selectedGradeSheets.includes(s.sheetName)}
                          onChange={() => toggleGradeSheet(s.sheetName)}
                        />
                        {s.sheetName} ({s.rows.length} صف)
                      </label>
                    ))}
                  </div>

                  {gradeHeaders.length > 0 && (
                    <>
                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="grade-code-col">عمود الكود *</label>
                          <select
                            id="grade-code-col"
                            value={gradeCodeCol}
                            onChange={(e) => setGradeCodeCol(e.target.value)}
                          >
                            <option value="">-- اختر --</option>
                            {gradeHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="field">
                          <label htmlFor="grade-name-col">عمود الاسم</label>
                          <select
                            id="grade-name-col"
                            value={gradeNameCol}
                            onChange={(e) => setGradeNameCol(e.target.value)}
                          >
                            <option value="">-- بدون --</option>
                            {gradeHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="field">
                          <label htmlFor="grade-value-col">عمود الدرجة للرصد *</label>
                          <select
                            id="grade-value-col"
                            value={gradeValueCol}
                            onChange={(e) => setGradeValueCol(e.target.value)}
                          >
                            <option value="">-- اختر --</option>
                            {gradeHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="field">
                          <label htmlFor="grade-level-col">عمود المستوى</label>
                          <select
                            id="grade-level-col"
                            value={gradeLevelCol}
                            onChange={(e) => setGradeLevelCol(e.target.value)}
                          >
                            <option value="">-- بدون --</option>
                            {gradeHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="field">
                          <label htmlFor="grade-total-col">عمود الإجمالي (للمراجعة)</label>
                          <select
                            id="grade-total-col"
                            value={gradeTotalCol}
                            onChange={(e) => setGradeTotalCol(e.target.value)}
                          >
                            <option value="">-- تخطي المراجعة --</option>
                            {gradeHeaders.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {gradeTotalCol && (
                        <>
                          <h3>أعمدة الأجزاء لمراجعة الإجمالي (اختياري)</h3>
                          <div className="checkbox-list">
                            {gradeHeaders
                              .filter((h) => h !== gradeTotalCol && h !== gradeCodeCol && h !== gradeNameCol)
                              .map((h) => (
                                <label key={h} className="checkbox-item">
                                  <input
                                    type="checkbox"
                                    checked={gradePartCols.includes(h)}
                                    onChange={() => togglePartColumn(h)}
                                  />
                                  {h}
                                </label>
                              ))}
                          </div>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </section>

        {/* Portal List Card */}
        <section className="card">
          <h2>٢. كشف طلاب البوابة</h2>
          <label className="checkbox-item" style={{ marginBottom: 10 }}>
            <input
              type="checkbox"
              checked={useSameFile}
              disabled={!gradeWorkbook}
              onChange={(e) => toggleSameFile(e.target.checked)}
            />
            استخدام نفس ملف شيت الدرجات
          </label>

          {!useSameFile && (
            <>
              <div
                className={`dropzone ${portalDragging ? 'dragging' : ''}`}
                onClick={() => portalInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setPortalDragging(true)
                }}
                onDragLeave={() => setPortalDragging(false)}
                onDrop={(e) => onDrop(e, 'portal')}
              >
                <strong>اسحب كشف البوابة هنا أو اضغط للاختيار</strong>
                <span>يدعم ملفات xls و xlsx و csv (يتم القراءة محلياً فقط)</span>
                {portalFileName && <div className="file-name">{portalFileName}</div>}
              </div>
              <input
                ref={portalInputRef}
                type="file"
                accept=".xls,.xlsx,.csv"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void handleFile(file, 'portal')
                }}
              />
            </>
          )}

          {activePortalWorkbook && (
            <>
              {!useSameFile && activePortalWorkbook.warnings.length > 0 && (
                <div className="alert alert-warning">
                  <strong>شيتات تم تخطيها (لم يُعثر على صف العناوين "{HEADER_MARKER}"):</strong>
                  <ul className="note-list">
                    {activePortalWorkbook.warnings.map((w, idx) => (
                      <li key={idx} className="warn">
                        {w.sheetName}: {w.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activePortalWorkbook.sheets.length > 0 && (
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="portal-sheet">الشيت *</label>
                    <select
                      id="portal-sheet"
                      value={selectedPortalSheet}
                      onChange={(e) => {
                        const name = e.target.value
                        setSelectedPortalSheet(name)
                        const s = activePortalWorkbook.sheets.find((sh) => sh.sheetName === name)
                        if (s) {
                          setPortalCodeCol(
                            findHeaderByKeywords(s.headers, ['كود الطالب', 'الكود', 'كود', 'Code', 'ID']) ??
                              s.headers[0] ??
                              '',
                          )
                          setPortalNameCol(
                            findHeaderByKeywords(s.headers, [HEADER_MARKER, 'الاسم', 'Name']) ?? '',
                          )
                          setPortalLevelCol(
                            findHeaderByKeywords(s.headers, ['المستوى', 'الفرقة', 'Level']) ?? '',
                          )
                        }
                      }}
                    >
                      {activePortalWorkbook.sheets.map((s) => (
                        <option key={s.sheetName} value={s.sheetName}>
                          {s.sheetName} ({s.rows.length} صف)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="portal-code-col">عمود الكود *</label>
                    <select
                      id="portal-code-col"
                      value={portalCodeCol}
                      onChange={(e) => setPortalCodeCol(e.target.value)}
                    >
                      <option value="">-- اختر --</option>
                      {portalHeaders.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="portal-name-col">عمود الاسم</label>
                    <select
                      id="portal-name-col"
                      value={portalNameCol}
                      onChange={(e) => setPortalNameCol(e.target.value)}
                    >
                      <option value="">-- بدون --</option>
                      {portalHeaders.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="portal-level-col">عمود المستوى</label>
                    <select
                      id="portal-level-col"
                      value={portalLevelCol}
                      onChange={(e) => setPortalLevelCol(e.target.value)}
                    >
                      <option value="">-- بدون --</option>
                      {portalHeaders.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Parse Preview */}
      {(gradePreviewSheet || portalPreviewSheet) && (
        <section className="card">
          <h2>معاينة القراءة (أول 5 صفوف)</h2>
          <div className="upload-grid">
            {gradePreviewSheet && (
              <div>
                <p className="preview-note">
                  شيت الدرجات: <strong>{gradePreviewSheet.sheetName}</strong> —{' '}
                  {gradePreviewSheet.rows.length} صف مقروء
                </p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {gradePreviewSheet.headers.map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {gradePreviewSheet.rows.slice(0, 5).map((r) => (
                        <tr key={r.rowNumber}>
                          {gradePreviewSheet.headers.map((h) => (
                            <td key={h}>{formatCellPreview(r.cells[h])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {portalPreviewSheet && (
              <div>
                <p className="preview-note">
                  كشف البوابة: <strong>{portalPreviewSheet.sheetName}</strong> —{' '}
                  {portalPreviewSheet.rows.length} صف مقروء
                </p>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {portalPreviewSheet.headers.map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {portalPreviewSheet.rows.slice(0, 5).map((r) => (
                        <tr key={r.rowNumber}>
                          {portalPreviewSheet.headers.map((h) => (
                            <td key={h}>{formatCellPreview(r.cells[h])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      <div className="actions-row">
        <button type="button" className="btn btn-primary" disabled={!canMatch} onClick={handleRunMatch}>
          مطابقة البيانات والانتقال للمراجعة
        </button>
        {!canMatch && (
          <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            اختر ملف الدرجات وكشف البوابة والأعمدة المطلوبة (*) للمتابعة.
          </span>
        )}
      </div>
    </div>
  )
}
