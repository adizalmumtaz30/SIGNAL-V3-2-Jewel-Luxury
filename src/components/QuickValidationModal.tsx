import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  FileText,
  GraduationCap,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { AppState, Day, ValidationIssue, ValidationReport } from '../domain/types';
import {
  formatValidationCategoryLabel,
  getActionLabelForIssue,
  getTargetScreenForIssue,
  getValidationCategoryGroup,
} from '../domain/validationLabels';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AiConflictHelper } from './AiConflictHelper';
import { MICRO_EASE, MICRO_EASE_OUT, MotionModalDialog } from './KpiMotion';
import { JewelSegmentedControl } from './ui/JewelSegmentedControl';

interface QuickValidationModalProps {
  state: AppState;
  report: ValidationReport;
  masterIssues: ValidationIssue[];
  isOpen: boolean;
  onClose: () => void;
  onNavigateToSlot?: (classId: string, day: Day, jpNo: number) => void;
  onNavigateToScreen: (screen: 'schedule' | 'master' | 'requirements' | 'settings' | 'validation') => void;
  onRevalidate: () => void;
  onOpenPdfModal?: () => void;
}

type IssueCategory = 'all' | 'teacher_clash' | 'class_clash' | 'time_activity' | 'coverage';

export function QuickValidationModal({
  state,
  report,
  masterIssues,
  isOpen,
  onClose,
  onNavigateToSlot,
  onNavigateToScreen,
  onRevalidate,
  onOpenPdfModal,
}: QuickValidationModalProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeCategory, setActiveCategory] = useState<IssueCategory>('all');
  const [expandedIssueId, setExpandedIssueId] = useState<string | null>(null);

  const allIssues = useMemo(() => {
    return [...masterIssues, ...report.issues];
  }, [masterIssues, report.issues]);

  const hardErrors = useMemo(() => allIssues.filter((i) => i.severity === 'error'), [allIssues]);
  const warnings = useMemo(() => allIssues.filter((i) => i.severity === 'warning'), [allIssues]);

  const categorized = useMemo(() => {
    const teacherClash = allIssues.filter((i) => getValidationCategoryGroup(i) === 'teacher');
    const classClash = allIssues.filter((i) => getValidationCategoryGroup(i) === 'class');
    const timeActivity = allIssues.filter((i) => getValidationCategoryGroup(i) === 'time');
    const coverage = allIssues.filter((i) => getValidationCategoryGroup(i) === 'allocation');

    return {
      all: allIssues,
      teacher_clash: teacherClash,
      class_clash: classClash,
      time_activity: timeActivity,
      coverage,
    };
  }, [allIssues]);

  const currentList = categorized[activeCategory] || allIssues;

  // Quick report status
  const statusType: 'PASS' | 'ISSUES' | 'FAIL' =
    hardErrors.length === 0 && warnings.length === 0
      ? 'PASS'
      : hardErrors.length === 0
      ? 'ISSUES'
      : 'FAIL';

  return (
    <MotionModalDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Laporan Pemeriksaan Cepat Jadwal"
      panelStyle={{ maxWidth: '820px', width: '92vw', maxHeight: 'min(88dvh, 88vh)', display: 'flex', flexDirection: 'column' }}
      onBackdropMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
        {/* Modal Head */}
        <div className="modal-head" style={{ borderBottom: '1px solid #e7e5da', paddingBottom: '14px' }}>
          <div className="modal-title-icon" aria-hidden="true" style={{ background: statusType === 'PASS' ? '#e9f5ee' : statusType === 'FAIL' ? '#fdf0ee' : '#fdf8ec' }}>
            {statusType === 'PASS' ? (
              <ShieldCheck size={22} color="#1f6952" aria-hidden="true" />
            ) : statusType === 'FAIL' ? (
              <ShieldAlert size={22} color="#9e2a21" aria-hidden="true" />
            ) : (
              <AlertTriangle size={22} color="#7d5618" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2 style={{ fontSize: '18px', margin: 0, color: '#173637' }}>Ringkasan Pemeriksaan Jadwal</h2>
            <p style={{ margin: 0, fontSize: '12px', color: '#526861' }}>
              Hasil audit otomatis seluruh aturan wajib bebas bentrok dan preferensi jadwal
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup dialog">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Status Highlight Banner */}
        <div
          className={`s5-modal-banner ${statusType === 'PASS' ? '' : statusType === 'FAIL' ? 'is-danger' : 'is-warning'}`}
          style={{
            margin: '16px 20px 0',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '0.03em', color: statusType === 'PASS' ? '#1f6952' : statusType === 'FAIL' ? '#9e2a21' : '#7d5618' }}>
              {statusType === 'PASS' ? 'Status: Lolos Pemeriksaan' : statusType === 'FAIL' ? 'Status: Perlu Tindakan Segera' : 'Status: Lolos dengan Catatan'}
            </div>
            <strong className="s5-tnum" style={{ fontSize: '15px', color: '#173637' }}>
              {statusType === 'PASS'
                ? 'Semua aturan validasi terpenuhi. Jadwal siap diterbitkan.'
                : statusType === 'FAIL'
                ? `Ditemukan ${hardErrors.length} pelanggaran aturan wajib yang harus diperbaiki.`
                : `Tidak ada bentrok keras. Terdapat ${warnings.length} preferensi yang bisa dioptimalkan.`}
            </strong>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="button button-sm button-secondary" onClick={onRevalidate}>
              <RefreshCw size={13} aria-hidden="true" /> Uji Ulang
            </button>
            <button
              type="button"
              className="button button-sm button-secondary"
              onClick={() => {
                onClose();
                onNavigateToScreen('validation');
              }}
            >
              Buka Audit Lengkap <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="s5-jewel-seg-scroll" style={{ padding: '14px 20px 0' }}>
          <JewelSegmentedControl<'all' | 'teacher_clash' | 'class_clash' | 'time_activity' | 'coverage'>
            ariaLabel="Kategori konflik validasi cepat"
            layoutId="quickValidationCategoryPill"
            size="sm"
            activeId={activeCategory}
            onChange={setActiveCategory}
            items={[
              { id: 'all', label: 'Semua', count: allIssues.length },
              {
                id: 'teacher_clash',
                label: 'Guru & Beban',
                icon: <Users size={13} aria-hidden="true" />,
                count: categorized.teacher_clash.length,
              },
              {
                id: 'class_clash',
                label: 'Kelas & Blok',
                icon: <GraduationCap size={13} aria-hidden="true" />,
                count: categorized.class_clash.length,
              },
              {
                id: 'time_activity',
                label: 'Waktu & Hari',
                count: categorized.time_activity.length,
              },
              {
                id: 'coverage',
                label: 'Alokasi & Master',
                count: categorized.coverage.length,
              },
            ]}
          />
        </div>

        {/* AI Explainer Box (Optional) */}
        {state.settings.geminiEnabled && (
          <div style={{ margin: '0 20px' }}>
            <AiConflictHelper
              issues={allIssues}
              geminiEnabledInSettings={state.settings.geminiEnabled}
              onNavigateToScreen={onNavigateToScreen}
              compact
            />
          </div>
        )}

        {/* Scrollable Issue List */}
        <div
          data-lenis-prevent="true"
          style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '14px 20px', minHeight: '180px' }}
        >
          {currentList.length === 0 ? (
            <div className="empty-state" style={{ padding: '30px' }}>
              <CheckCircle2 size={32} color="#1f6952" aria-hidden="true" />
              <h3>Kategori ini bersih dari masalah</h3>
              <p>Tidak ada konflik atau peringatan yang ditemukan pada kelompok ini.</p>
              {activeCategory !== 'all' && allIssues.length > 0 && (
                <button
                  type="button"
                  className="button button-sm button-secondary"
                  onClick={() => setActiveCategory('all')}
                >
                  Tampilkan Semua Temuan (<span className="s5-tnum">{allIssues.length}</span>)
                </button>
              )}
            </div>
          ) : (
            <div className="issue-list">
              {currentList.map((issue) => {
                const isExpanded = expandedIssueId === issue.id;
                const isError = issue.severity === 'error';

                return (
                  <div key={issue.id} className={`issue-item issue-${issue.severity}`}>
                    <button
                      type="button"
                      className="issue-item-main"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedIssueId(isExpanded ? null : issue.id)}
                    >
                      <div className="issue-severity-icon" aria-hidden="true">
                        {isError ? <XCircle size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
                      </div>
                      <div className="issue-copy">
                        <div className="issue-title-row">
                          <strong>{issue.title}</strong>
                          <span className="issue-code">{formatValidationCategoryLabel(issue.code)}</span>
                        </div>
                        <p>{issue.message}</p>
                        {issue.context && <span className="issue-context">{issue.context}</span>}
                      </div>
                      <ChevronDown
                        className={`issue-chevron ${isExpanded ? 'is-open' : ''}`}
                        size={17}
                        aria-hidden="true"
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          key={`issue-exp-${issue.id}`}
                          className="issue-expanded"
                          style={{ borderTop: '1px solid #f0eee6', padding: '12px 16px' }}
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
                          <div>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#526861' }}>
                              Rekomendasi Penyelesaian
                            </span>
                            <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#274744' }}>
                              {issue.action || 'Periksa data terkait dan lakukan validasi ulang.'}
                            </p>
                          </div>
                          <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="button button-secondary s5-quick-action-btn"
                              onClick={() => {
                                onClose();
                                if (issue.targetSlot && onNavigateToSlot) {
                                  onNavigateToSlot(issue.targetSlot.classId, issue.targetSlot.day, issue.targetSlot.jpNo);
                                } else {
                                  onNavigateToScreen(getTargetScreenForIssue(issue));
                                }
                              }}
                            >
                              {getActionLabelForIssue(issue)} <ArrowRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Foot Actions */}
        <div
          className="modal-actions"
          style={{
            borderTop: '1px solid #e7e5da',
            padding: '12px 20px',
            marginTop: 0,
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            background: '#faf8f2',
            borderRadius: '0 0 14px 14px',
          }}
        >
          <span style={{ fontSize: '12px', color: '#526861', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <FileCheck2 size={14} aria-hidden="true" /> Pemeriksaan Terpadu SAKALA · Mengacu Data Aktif
          </span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {onOpenPdfModal && (
              <button
                type="button"
                className="button button-secondary"
                onClick={onOpenPdfModal}
                title="Tetap cetak atau ekspor PDF jadwal walaupun masih ada konflik"
              >
                <FileText size={14} aria-hidden="true" /> Cetak / Ekspor PDF
              </button>
            )}
            <button type="button" className="button button-primary" onClick={onClose}>
              Tutup Laporan
            </button>
          </div>
        </div>
    </MotionModalDialog>
  );
}
