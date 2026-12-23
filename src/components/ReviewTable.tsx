import { useMemo, useState } from 'react'
import { buildSummary, type MatchBucket, type MatchRow } from '../lib/match.ts'

type FilterTab = 'all' | MatchBucket

interface ReviewTableProps {
  rows: MatchRow[]
  onEditGrade: (rowId: string, newRawGrade: string) => void
  onGoToSummary: () => void
}

const BUCKET_LABELS: Record<MatchBucket, string> = {
  matched: 'مطابق وجاهز للرصد',
  not_recorded: 'على البوابة ومش مرصود',
  portal_only: 'على البوابة ومش في الشيت',
  sheet_only: 'في الشيت ومش على البوابة',
  needs_decision: 'محتاج قرار',
}

function getReasonLabel(row: MatchRow): string | null {
  switch (row.reason) {
    case 'portal_duplicate':
      return 'تكرار كود الطالب في كشف البوابة — لا يمكن حله بتعديل الدرجة'
    case 'duplicate_conflict': {
      const vals = (row.duplicateValues ?? [])
        .map((d) => {
          const v = d.value === '' || d.value === null || d.value === undefined ? 'فارغ' : String(d.value)
          const loc = [d.sheetName, d.rowNumber ? `صف ${d.rowNumber}` : ''].filter(Boolean).join(' ')
          return loc ? `${v} (${loc})` : v
        })
        .join(' ، ')
      return vals ? `تكرار بقيم مختلفة: ${vals}` : 'تكرار كود الطالب بقيم مختلفة'
    }
    case 'invalid_grade':
      if (row.error === 'non_numeric') return `قيمة غير رقمية (${String(row.rawGrade ?? '')})`
      if (row.error === 'out_of_range') return `درجة خارج المدى المسموح (0 إلى 40): ${String(row.rawGrade ?? '')}`
      if (row.error === 'invalid_step') return `خطوة غير مسموحة (المسموح 0.5): ${String(row.rawGrade ?? '')}`
      return 'درجة غير صالحة'
    case 'missing_code':
      return 'كود الطالب مفقود'
    default:
      return null
  }
}

function getGradeInputValue(row: MatchRow): string {
  if (row.grade !== null) return String(row.grade)
  if (row.bucket === 'needs_decision') {
    if (Array.isArray(row.rawGrade)) return ''
    return row.rawGrade === null || row.rawGrade === undefined ? '' : String(row.rawGrade)
  }
  return ''
}

export default function ReviewTable({ rows, onEditGrade, onGoToSummary }: ReviewTableProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('all')
  const [search, setSearch] = useState('')

  const summary = useMemo(() => buildSummary(rows), [rows])

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (activeTab !== 'all' && row.bucket !== activeTab) return false
      if (!query) return true
      const codeMatch = row.code.toLowerCase().includes(query)
      const nameMatch = (row.name ?? '').toLowerCase().includes(query)
      return codeMatch || nameMatch
    })
  }, [rows, activeTab, search])

  const tabs: Array<{ id: FilterTab; label: string; count: number; danger?: boolean }> = [
    { id: 'all', label: 'الكل', count: rows.length },
    { id: 'matched', label: BUCKET_LABELS.matched, count: summary.matched },
    { id: 'not_recorded', label: BUCKET_LABELS.not_recorded, count: summary.notRecorded },
    { id: 'portal_only', label: BUCKET_LABELS.portal_only, count: summary.portalOnly },
    { id: 'sheet_only', label: BUCKET_LABELS.sheet_only, count: summary.sheetOnly },
    { id: 'needs_decision', label: BUCKET_LABELS.needs_decision, count: summary.needsDecision, danger: true },
  ]

  return (
    <section className="card">
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>مراجعة المطابقة وتعديل الدرجات</h2>
        <button type="button" className="btn btn-primary" onClick={onGoToSummary}>
          عرض الملخص والتصدير
        </button>
      </div>

      <div className="tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''} ${tab.danger ? 'danger-tab' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span>{tab.label}</span>
            <span className="tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input
          type="text"
          className="search-input"
          placeholder="ابحث بكود الطالب أو الاسم..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          عدد النتائج المعروضة: {filteredRows.length}
        </span>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>كود الطالب</th>
              <th>اسم الطالب</th>
              <th>المستوى</th>
              <th>الشيت</th>
              <th>الدرجة (0–40)</th>
              <th>الإجمالي</th>
              <th>الحالة والملاحظات</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty-state">
                  لا توجد صفوف مطابقة للفلتر أو البحث الحالي.
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => {
                const reasonLabel = getReasonLabel(row)
                const isPortalDup = row.reason === 'portal_duplicate'
                const isInvalid = row.bucket === 'needs_decision' && row.reason === 'invalid_grade'
                return (
                  <tr
                    key={row.id}
                    className={
                      row.bucket === 'needs_decision'
                        ? 'row-needs-decision'
                        : row.bucket === 'not_recorded'
                          ? 'row-not-recorded'
                          : ''
                    }
                  >
                    <td className="col-code">{row.code || '—'}</td>
                    <td className="col-name">{row.name || '—'}</td>
                    <td className="col-level">{row.level || '—'}</td>
                    <td className="col-sheet">
                      {row.sheets.length > 0 ? row.sheets.join('، ') : '—'}
                    </td>
                    <td>
                      <input
                        type="text"
                        inputMode="decimal"
                        className={`grade-input ${isInvalid ? 'invalid' : ''}`}
                        value={getGradeInputValue(row)}
                        placeholder="فارغ"
                        disabled={isPortalDup}
                        aria-label={`درجة الطالب ${row.code}`}
                        onChange={(e) => onEditGrade(row.id, e.target.value)}
                      />
                    </td>
                    <td className="col-total">
                      {row.total !== undefined && row.total !== null && row.total !== ''
                        ? String(row.total)
                        : '—'}
                    </td>
                    <td className="col-status">
                      <span className={`badge badge-${row.bucket}`}>
                        {BUCKET_LABELS[row.bucket]}
                      </span>
                      {(reasonLabel || row.warnings.length > 0) && (
                        <ul className="note-list">
                          {reasonLabel && <li className="error">{reasonLabel}</li>}
                          {row.warnings.map((w, idx) => (
                            <li key={idx} className="warn">
                              {w}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
