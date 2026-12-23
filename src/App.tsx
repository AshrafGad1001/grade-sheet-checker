import { useState } from 'react'
import ReviewTable from './components/ReviewTable.tsx'
import Summary from './components/Summary.tsx'
import Upload, { type UploadCompletePayload } from './components/Upload.tsx'
import type { ExportReviewOptions } from './lib/exportReview.ts'
import { applyInlineEdit, matchRecords, type MatchRow } from './lib/match.ts'

type Screen = 'upload' | 'review' | 'export'

export default function App() {
  const [screen, setScreen] = useState<Screen>('upload')
  const [rows, setRows] = useState<MatchRow[]>([])
  const [hasMatched, setHasMatched] = useState(false)
  const [exportOptions, setExportOptions] = useState<ExportReviewOptions>({})

  function handleMatch(payload: UploadCompletePayload) {
    const result = matchRecords(payload.portalEntries, payload.sheetEntries)
    setRows(result.rows)
    setExportOptions({
      headers: payload.exportHeaders,
      codeColumn: payload.codeColumn,
      nameColumn: payload.nameColumn,
      levelColumn: payload.levelColumn,
      gradeColumn: payload.gradeColumn,
    })
    setHasMatched(true)
    setScreen('review')
  }

  function handleEditGrade(rowId: string, newRawGrade: string) {
    setRows((prev) => prev.map((row) => (row.id === rowId ? applyInlineEdit(row, newRawGrade) : row)))
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-title-group">
          <h1>مدقق شيتات الدرجات</h1>
          <p>مطابقة شيت الدرجات مع كشف طلاب البوابة بكود الطالب فقط</p>
        </div>
        <span className="privacy-badge">يعمل محلياً في المتصفح فقط</span>
      </header>

      <nav className="stepper" aria-label="خطوات العمل">
        <button
          type="button"
          className={`step-btn ${screen === 'upload' ? 'active' : ''}`}
          onClick={() => setScreen('upload')}
        >
          ١. رفع الملفات
        </button>
        <button
          type="button"
          className={`step-btn ${screen === 'review' ? 'active' : ''}`}
          disabled={!hasMatched}
          onClick={() => setScreen('review')}
        >
          ٢. المراجعة والتعديل
        </button>
        <button
          type="button"
          className={`step-btn ${screen === 'export' ? 'active' : ''}`}
          disabled={!hasMatched}
          onClick={() => setScreen('export')}
        >
          ٣. الملخص والتصدير
        </button>
      </nav>

      <main>
        {screen === 'upload' && <Upload onMatch={handleMatch} />}
        {screen === 'review' && (
          <ReviewTable
            rows={rows}
            onEditGrade={handleEditGrade}
            onGoToSummary={() => setScreen('export')}
          />
        )}
        {screen === 'export' && (
          <Summary
            rows={rows}
            exportOptions={exportOptions}
            onBackToReview={() => setScreen('review')}
          />
        )}
      </main>

      <footer className="app-footer">
        تتم معالجة جميع الملفات محلياً داخل المتصفح ولا يتم إرسال أو تخزين أي بيانات خارج جهازك.
      </footer>
    </div>
  )
}
