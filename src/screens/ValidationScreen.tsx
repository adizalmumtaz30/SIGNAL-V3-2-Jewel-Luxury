import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { AppState, Day, ValidationIssue } from '../domain/types';
import type { validateSchedule } from '../domain/validator';
import {
  formatValidationCategoryLabel,
  getActionLabelForIssue,
  getTargetScreenForIssue,
  getValidationCategoryGroup,
} from '../domain/validationLabels';
import { AiConflictHelper } from '../components/AiConflictHelper';
import { EditorialPageHeader } from '../components/EditorialPageHeader';
import { KpiAnimatedNumber, KpiMotionCard, MICRO_EASE, MICRO_EASE_OUT, MotionStaggerItem } from '../components/KpiMotion';
import { ExpandableSearchBar } from '../components/ExpandableSearchBar';
import { JewelSegmentedControl } from '../components/ui/JewelSegmentedControl';
import { Button, TelemetrySpecPill, ViewCounterCapsule, type ScreenId } from '../components/ScreenPrimitives';

export function ValidationScreen({
  state,
  report,
  masterIssues,
  expandedIssue,
  setExpandedIssue,
  onNavigate,
  onNavigateToSlot,
  onValidate,
  onOpenPdfModal,
  onExportCSV,
}: {
  state: AppState;
  report: ReturnType<typeof validateSchedule>;
  masterIssues: ValidationIssue[];
  expandedIssue: string | null;
  setExpandedIssue: (id: string | null) => void;
  onNavigate?: (screen: ScreenId) => void;
  onNavigateToSlot?: (classId: string, day: Day, jpNo: number) => void;
  onValidate: () => void;
  onOpenPdfModal?: () => void;
  onExportCSV?: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'teacher' | 'class' | 'time' | 'allocation'>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const combined = useMemo(() => [...masterIssues, ...report.issues], [masterIssues, report.issues]);
  const hardErrors = useMemo(() => combined.filter((i) => i.severity === 'error'), [combined]);
  const warningCount = combined.length - hardErrors.length;
  const complianceScore = Math.max(0, 100 - hardErrors.length * 20 - Math.min(15, warningCount * 2));

  const categoryCounts = useMemo(() => {
    const counts = { all: combined.length, teacher: 0, class: 0, time: 0, allocation: 0 };
    for (const issue of combined) {
      counts[getValidationCategoryGroup(issue)] += 1;
    }
    return counts;
  }, [combined]);

  const visibleIssues = useMemo(() => {
    const filtered = combined.filter((issue) => {
      if (categoryFilter !== 'all' && getValidationCategoryGroup(issue) !== categoryFilter) return false;
      if (severityFilter !== 'all' && issue.severity !== severityFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const label = formatValidationCategoryLabel(issue.code).toLowerCase();
        const hay = `${issue.title} ${issue.message} ${issue.context ?? ''} ${label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (a.severity === b.severity) return 0;
      return a.severity === 'error' ? -1 : 1;
    });
  }, [combined, categoryFilter, severityFilter, searchQuery]);

  const hasActiveValidationFilters =
    categoryFilter !== 'all' || severityFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <>
      <EditorialPageHeader
        kicker="KEPATUHAN ATURAN JADWAL"
        title="Validasi & Konflik Jadwal"
        subtitle="Periksa kepatuhan aturan sebelum jadwal diterbitkan."
        meta={
          <>
            <TelemetrySpecPill showDot tone={hardErrors.length === 0 ? 'emerald' : 'rose'}>
              {hardErrors.length === 0 ? '0 bentrok wajib' : `${hardErrors.length} bentrok wajib`}
            </TelemetrySpecPill>
            <TelemetrySpecPill tone={warningCount > 0 ? 'amber' : 'neutral'}>
              {warningCount} saran optimalisasi
            </TelemetrySpecPill>
            <TelemetrySpecPill>Kepatuhan {complianceScore}%</TelemetrySpecPill>
          </>
        }
        ruleInfo={{
          title: 'Aturan Validasi Jadwal',
          items: [
            'Bentrok wajib mencakup jadwal ganda guru/kelas, slot non-KBM, dan kuota JP belum tepat.',
            'Jadwal resmi baru dapat diterbitkan bila bentrok wajib berjumlah 0.',
            'Draf jadwal tetap dapat dicetak ke PDF/CSV untuk peninjauan internal.',
          ],
        }}
        overflowLabel={onExportCSV || onOpenPdfModal ? 'Ekspor' : undefined}
        overflowIcon={<Download size={15} strokeWidth={1.5} aria-hidden="true" />}
        overflowActions={[
          ...(onOpenPdfModal
            ? [
                {
                  id: 'val-pdf',
                  label: 'Cetak & Ekspor PDF',
                  icon: <FileText size={15} strokeWidth={1.5} aria-hidden="true" />,
                  onClick: onOpenPdfModal,
                },
              ]
            : []),
          ...(onExportCSV
            ? [
                {
                  id: 'val-csv',
                  label: 'Ekspor CSV',
                  icon: <FileSpreadsheet size={15} strokeWidth={1.5} aria-hidden="true" />,
                  onClick: onExportCSV,
                },
              ]
            : []),
        ]}
        primaryAction={{
          label: 'Uji Ulang Jadwal',
          icon: <RefreshCw size={15} strokeWidth={1.5} aria-hidden="true" />,
          onClick: onValidate,
        }}
      />

      {combined.length > 0 && (
        <div className={`validation-banner ${hardErrors.length ? 'validation-banner-warning' : 'validation-banner-good'}`}>
          <div className="validation-banner-mark" aria-hidden="true">
            {hardErrors.length ? <AlertTriangle size={24} aria-hidden="true" /> : <ShieldCheck size={24} aria-hidden="true" />}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h2>{hardErrors.length ? 'Terdapat Pelanggaran Aturan Wajib' : 'Jadwal Lolos Aturan Wajib dengan Catatan'}</h2>
            <span
              className="s5-info-icon-trigger s5-tooltip-bottom"
              tabIndex={0}
              role="img"
              aria-label="Penjelasan status validasi jadwal"
              data-s5-tooltip={
                hardErrors.length
                  ? 'Selesaikan bentrok aturan wajib sebelum menerbitkan versi resmi. Pencetakan & ekspor PDF/CSV draf tetap tersedia tanpa hambatan.'
                  : `Tidak ada bentrok wajib. Tersedia ${warningCount} saran optimalisasi opsional yang dapat Anda tinjau di bawah.`
              }
            >
              <Info size={12} aria-hidden="true" />
            </span>
          </div>
          <div className="validation-banner-count">
            <strong className="s5-tnum">{hardErrors.length}</strong>
            <span>Bentrok Wajib</span>
          </div>
        </div>
      )}

      <div className="stat-grid">
        <KpiMotionCard index={0} className="stat-card tone-teal">
          <div className="stat-top">
            <span>Skor Kepatuhan</span>
            <div className="stat-icon" aria-hidden="true">
              <ShieldCheck size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={complianceScore} suffix="%" />
            </strong>
            <span className="stat-unit">kepatuhan</span>
          </div>
          <div className="stat-sub s5-tnum">
            {hardErrors.length === 0 ? 'Lolos semua aturan wajib' : `${hardErrors.length} pelanggaran wajib`}
          </div>
        </KpiMotionCard>

        <KpiMotionCard index={1} className="stat-card tone-sand">
          <div className="stat-top">
            <span>Bentrok Wajib</span>
            <div className="stat-icon" aria-hidden="true">
              <XCircle size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={hardErrors.length} />
            </strong>
            <span className="stat-unit">temuan</span>
          </div>
          <div className="stat-sub">
            {hardErrors.length === 0 ? 'Nihil bentrok aturan wajib' : 'Wajib diselesaikan sebelum terbit'}
          </div>
        </KpiMotionCard>

        <KpiMotionCard index={2} className="stat-card tone-blue">
          <div className="stat-top">
            <span>Saran Optimalisasi</span>
            <div className="stat-icon" aria-hidden="true">
              <AlertTriangle size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={warningCount} />
            </strong>
            <span className="stat-unit">saran</span>
          </div>
          <div className="stat-sub s5-tnum">Preferensi blok 2 JP &amp; beban</div>
        </KpiMotionCard>

        <KpiMotionCard index={3} className="stat-card tone-rose">
          <div className="stat-top">
            <span>Status Kelayakan</span>
            <div className="stat-icon" aria-hidden="true">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>{hardErrors.length === 0 ? 'Siap Terbit' : 'Ditahan'}</strong>
          </div>
          <div className="stat-sub">
            {hardErrors.length === 0 ? 'Jadwal siap edar resmi' : 'Selesaikan bentrok wajib terlebih dahulu'}
          </div>
        </KpiMotionCard>
      </div>

      {state.settings.geminiEnabled && (
        <AiConflictHelper
          issues={combined}
          geminiEnabledInSettings={state.settings.geminiEnabled}
          onNavigateToScreen={onNavigate as ((screen: string) => void) | undefined}
        />
      )}

      {combined.length > 0 && (
        <div className="toolbar-card" style={{ gap: '10px', flexWrap: 'wrap' }}>
          <div className="s5-jewel-seg-scroll">
            <JewelSegmentedControl<'all' | 'teacher' | 'class' | 'time' | 'allocation'>
              ariaLabel="Kategori masalah validasi"
              layoutId="validationCategoryPill"
              size="sm"
              activeId={categoryFilter}
              onChange={setCategoryFilter}
              items={[
                { id: 'all', label: 'Semua', count: categoryCounts.all },
                { id: 'teacher', label: 'Guru & Beban', count: categoryCounts.teacher },
                { id: 'class', label: 'Kelas & Blok', count: categoryCounts.class },
                { id: 'time', label: 'Waktu & Hari', count: categoryCounts.time },
                { id: 'allocation', label: 'Alokasi & Master', count: categoryCounts.allocation },
              ]}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto', flexWrap: 'wrap' }}>
            <select
              aria-label="Saring tingkat keparahan masalah"
              className="s5-toolbar-select"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | 'error' | 'warning')}
              style={{ minWidth: '150px' }}
            >
              <option value="all">Semua Tingkat</option>
              <option value="error">Wajib Diperbaiki ({hardErrors.length})</option>
              <option value="warning">Saran Optimalisasi ({warningCount})</option>
            </select>

            <ExpandableSearchBar
              ariaLabel="Cari konflik atau rekomendasi"
              placeholder="Cari konflik, kelas, guru…"
              value={searchQuery}
              onChange={setSearchQuery}
            />

            <ViewCounterCapsule ariaLabel="Jumlah temuan validasi tampil">
              <strong>{visibleIssues.length}</strong>
              <span>/ {combined.length} temuan</span>
            </ViewCounterCapsule>

            {hasActiveValidationFilters && (
              <button
                type="button"
                className="button matrix-reset-filter-btn is-icon-only s5-tooltip-end"
                aria-label="Reset seluruh filter validasi"
                data-s5-tooltip="Reset filter"
                onClick={() => {
                  setCategoryFilter('all');
                  setSeverityFilter('all');
                  setSearchQuery('');
                }}
              >
                <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {combined.length === 0 ? (
        <div className="surface-card" style={{ padding: '32px 24px', textAlign: 'center', background: '#f5faf7', border: '1.5px solid #c3e5d0' }}>
          <div aria-hidden="true" style={{ width: '48px', height: '48px', borderRadius: '50%', background: '#d1fae5', color: '#065f46', display: 'grid', placeItems: 'center', margin: '0 auto 12px' }}>
            <CheckCircle2 size={26} aria-hidden="true" />
          </div>
          <h3 style={{ margin: '0 0 6px', fontSize: '17px', color: '#065f46', fontWeight: 700 }}>
            Audit Kepatuhan: 100% Bebas Bentrok
          </h3>
          <p style={{ margin: '0 0 16px', color: '#16483f', fontSize: '13px', maxWidth: '520px', marginLeft: 'auto', marginRight: 'auto' }}>
            Seluruh jadwal KBM, kuota rombel &amp; beban guru terverifikasi bebas konflik.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
            {onNavigate && (
              <Button onClick={() => onNavigate('schedule')} icon={CalendarDays}>
                Buka Matriks Jadwal
              </Button>
            )}
          </div>
        </div>
      ) : visibleIssues.length === 0 ? (
        <div className="surface-card" style={{ padding: '28px', textAlign: 'center', color: '#526861', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <span>Tidak ada temuan yang cocok dengan filter yang diterapkan.</span>
          {hasActiveValidationFilters && (
            <button
              type="button"
              className="button button-sm button-secondary"
              onClick={() => {
                setCategoryFilter('all');
                setSeverityFilter('all');
                setSearchQuery('');
              }}
            >
              <RotateCcw size={13} aria-hidden="true" /> Reset Semua Filter
            </button>
          )}
        </div>
      ) : (
        <div className="issue-list">
          {visibleIssues.map((issue, idx) => {
            const isExpanded = expandedIssue === issue.id;
            const isError = issue.severity === 'error';
            const categoryLabel = formatValidationCategoryLabel(issue.code);
            const targetScreen = getTargetScreenForIssue(issue);
            const prevIssue = idx > 0 ? visibleIssues[idx - 1] : null;
            const showGroupHeading =
              severityFilter === 'all' && (!prevIssue || prevIssue.severity !== issue.severity);

            return (
              <div key={issue.id} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {showGroupHeading && (
                  <div className="s5-issue-group-heading">
                    <span>{isError ? 'Prioritas 1 · Wajib Diperbaiki Sebelum Terbit' : 'Prioritas 2 · Saran Optimalisasi Opsional'}</span>
                  </div>
                )}
                <MotionStaggerItem
                  index={idx}
                  className={`s5-validation-issue-card ${isError ? 'is-error' : 'is-warning'}`}
                >
                <div className="s5-validation-issue-main">
                  <button
                    type="button"
                    className="s5-validation-issue-toggle"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedIssue(isExpanded ? null : issue.id)}
                  >
                    <div
                      aria-hidden="true"
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        background: isError ? '#FDE8E5' : '#FEF3C7',
                        color: isError ? '#9E2A21' : '#92400E',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                        marginTop: '2px',
                      }}
                    >
                      {isError ? <XCircle size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '13.5px', color: '#0B2923' }}>{issue.title}</strong>
                        <span className="s5-issue-code-label">· {categoryLabel}</span>
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#465B54', lineHeight: 1.45 }}>
                        {issue.message}
                      </p>
                      {issue.context && (
                        <span style={{ display: 'inline-block', marginTop: '4px', fontSize: '12px', color: isError ? '#9E2A21' : '#92400E', fontWeight: 600 }}>
                          Konteks: {issue.context}
                        </span>
                      )}
                    </div>
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                    {(issue.targetSlot || onNavigate) && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          if (issue.targetSlot && onNavigateToSlot) {
                            onNavigateToSlot(issue.targetSlot.classId, issue.targetSlot.day, issue.targetSlot.jpNo);
                          } else if (onNavigate) {
                            onNavigate(targetScreen);
                          }
                        }}
                      >
                        {getActionLabelForIssue(issue)} <ArrowRight size={13} aria-hidden="true" />
                      </Button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? 'Tutup detail rekomendasi' : 'Lihat rekomendasi penyelesaian'}
                      onClick={() => setExpandedIssue(isExpanded ? null : issue.id)}
                    >
                      <ChevronDown className={`issue-chevron ${isExpanded ? 'is-open' : ''}`} size={17} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      key={`val-exp-${issue.id}`}
                      className="s5-validation-expanded"
                      initial={shouldReduceMotion ? false : { opacity: 0, y: -4 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: shouldReduceMotion ? { duration: 0 } : { duration: 0.18, ease: MICRO_EASE },
                      }}
                      exit={{
                        opacity: 0,
                        y: -3,
                        transition: shouldReduceMotion ? { duration: 0 } : { duration: 0.15, ease: MICRO_EASE_OUT },
                      }}
                    >
                      <div style={{ flex: 1, minWidth: '240px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '0.02em', color: '#526861', display: 'block' }}>
                          Rekomendasi Penyelesaian
                        </span>
                        <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#0B2923', lineHeight: 1.45 }}>
                          {issue.action || 'Periksa data terkait pada area sumber dan jalankan Uji Ulang Jadwal.'}
                        </p>
                      </div>
                      <span style={{ fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                        Prioritas: {isError ? 'Wajib diperbaiki sebelum terbit' : 'Optimalisasi opsional'}
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </MotionStaggerItem>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
