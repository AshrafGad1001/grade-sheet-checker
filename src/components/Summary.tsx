import { useMemo } from 'react'
import { exportReviewToBuffer, type ExportReviewOptions } from '../lib/exportReview.ts'
import { buildSummary, type MatchRow } from '../lib/match.ts'

interface SummaryProps {
  rows: MatchRow[]
  exportOptions: ExportReviewOptions
  onBackToReview: () => void
}

export default function Summary({ rows, exportOptions, onBackToReview }: SummaryProps) {
  const summary = useMemo(() => buildSummary(rows), [rows])

  function handleExport() {
    const buffer = exportReviewToBuffer(rows, exportOptions)
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'grade-review.xlsx'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  function formatGradeForPortal(grade: number): string {
    return grade.toFixed(1).replace(/\.0$/, '')
  }

  function handleExportPortalLines() {
    const lines = rows
      .filter((row) => row.bucket === 'matched' && row.grade !== null)
      .map((row) => `${row.code},${formatGradeForPortal(row.grade as number)}`)
    const content = lines.join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'portal-lines.txt'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="card">
      <h2>ملخص المطابقة وتصدير ملف المراجعة</h2>

      <div className="summary-grid">
        <div className="stat-card">
          <div className="stat-label">إجمالي البوابة</div>
          <div className="stat-value">{summary.totalPortal}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">إجمالي الشيت</div>
          <div className="stat-value">{summary.totalSheet}</div>
        </div>
        <div className="stat-card success">
          <div className="stat-label">مطابق وجاهز للرصد</div>
          <div className="stat-value">{summary.matched}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">على البوابة ومش مرصود</div>
          <div className="stat-value">{summary.notRecorded}</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-label">على البوابة ومش في الشيت</div>
          <div className="stat-value">{summary.portalOnly}</div>
        </div>
        <div className="stat-card primary">
          <div className="stat-label">في الشيت ومش على البوابة</div>
          <div className="stat-value">{summary.sheetOnly}</div>
        </div>
        <div className="stat-card danger">
          <div className="stat-label">محتاج قرار</div>
          <div className="stat-value">{summary.needsDecision}</div>
        </div>
        <div className="stat-card warning">
          <div className="stat-label">التحذيرات</div>
          <div className="stat-value">{summary.warningsCount}</div>
        </div>
      </div>

      {summary.needsDecision > 0 && (
        <div className="alert alert-danger">
          يوجد {summary.needsDecision} صف في خانة «محتاج قرار». يُنصح بمراجعتها قبل التصدير النهائي.
        </div>
      )}

      <div className="alert alert-info">
        ملف المراجعة المصدّر يحتوي على شيت <strong>Summary</strong> وشيت منفصل لكل خانة مع الحفاظ على
        ترتيب أعمدة الإدخال وصف العناوين.
      </div>

      <div className="actions-row">
        <button type="button" className="btn btn-primary" onClick={handleExport}>
          تصدير ملف المراجعة (xlsx)
        </button>
        <button type="button" className="btn btn-secondary" onClick={handleExportPortalLines}>
          تنزيل ملف الرصد
        </button>
        <button type="button" className="btn btn-secondary" onClick={onBackToReview}>
          العودة للمراجعة
        </button>
      </div>
    </section>
  )
}
