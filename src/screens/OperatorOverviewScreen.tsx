import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  FileCheck2,
  FileText,
  GraduationCap,
  Info,
  LockKeyhole,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { AppState, ValidationIssue } from '../domain/types';
import type { validateSchedule } from '../domain/validator';
import type { PersuratanLaunchRequest } from '../domain/persuratan/types';
import { getOfficialScheduleBasisStatus } from '../domain/persuratan/assignments/teacherIntegration';
import { EditorialPageHeader } from '../components/EditorialPageHeader';
import { KpiAnimatedNumber, KpiMotionCard } from '../components/KpiMotion';
import { Button, TelemetrySpecPill, type ScreenId } from '../components/ScreenPrimitives';
import {
  formatIndonesianFullDate,
  getIndonesianTimeGreeting,
  getPersonalOperatorIdentity,
} from '../utils/personalIdentity';

export function OperatorOverviewScreen({
  state,
  report,
  masterIssues,
  readiness,
  occupiedSlots,
  totalWeeklyCapacity,
  onNavigate,
  onGenerate,
  isGenerating,
  onOpenPdfModal,
  onOpenValidationModal,
  onSelectClass,
  onLaunchPersuratan,
  onLaunchTeachingSk,
}: {
  state: AppState;
  report: ReturnType<typeof validateSchedule>;
  masterIssues: ValidationIssue[];
  readiness: number;
  occupiedSlots: number;
  totalWeeklyCapacity: number;
  onNavigate: (screen: ScreenId) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  onOpenPdfModal: () => void;
  onOpenValidationModal: () => void;
  onSelectClass?: (classId: string) => void;
  onLaunchPersuratan?: (request: PersuratanLaunchRequest) => void;
  onLaunchTeachingSk?: () => void;
}) {
  const shouldReduceMotion = useReducedMotion();
  const activeClasses = state.classes.filter((c) => c.isActive);
  const activeTeachers = state.teachers.filter((t) => t.isActive);
  const classCount = activeClasses.length;
  const teacherCount = activeTeachers.length;
  const totalErrors = masterIssues.filter((i) => i.severity === 'error').length + report.hardErrorCount;
  const capacityPercent = totalWeeklyCapacity > 0 ? Math.round((occupiedSlots / totalWeeklyCapacity) * 100) : 0;

  const { reqJpByClassMap, entriesCountByClassMap } = useMemo(() => {
    const entries = state.draft ?? state.activeSchedule ?? [];
    const reqMap = new Map<string, number>();
    for (const r of state.requirements) {
      reqMap.set(r.classId, (reqMap.get(r.classId) ?? 0) + r.requiredJP);
    }
    const entryMap = new Map<string, number>();
    for (const e of entries) {
      entryMap.set(e.classId, (entryMap.get(e.classId) ?? 0) + 1);
    }
    return { reqJpByClassMap: reqMap, entriesCountByClassMap: entryMap };
  }, [state.draft, state.activeSchedule, state.requirements]);

  const missingReqClassCount = activeClasses.filter(
    (c) => (reqJpByClassMap.get(c.id) ?? 0) === 0,
  ).length;
  const allocationStepDone = classCount > 0 && missingReqClassCount === 0;
  const validationStepDone = totalErrors === 0 && occupiedSlots > 0;
  const publishedReady = !state.draft && !!state.activeSchedule?.length;
  const avgTeacherJP = teacherCount > 0 ? (occupiedSlots / teacherCount).toFixed(1) : '0';

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayPresentCount = (state.attendance ?? []).filter(
    (a) => a.date === todayIso && a.status === 'HADIR',
  ).length;
  const todayRecordedCount = (state.attendance ?? []).filter((a) => a.date === todayIso).length;

  const documents = state.documents ?? [];
  const draftDocsCount = documents.filter((d) => d.status === 'DRAFT' || d.status === 'IN_REVIEW').length;
  const finalDocsCount = documents.filter((d) => d.status === 'FINAL' || d.status === 'REVISED').length;
  const archivedDocsCount = documents.filter((d) => d.status === 'ARCHIVED').length;
  const customTemplatesCount = (state.customTemplates ?? []).filter((t) => t.status !== 'ARCHIVED').length;
  const attachmentsCount = (state.documentAttachments ?? []).length;
  const skBasis = getOfficialScheduleBasisStatus(state);
  const recentDocuments = [...documents]
    .sort((a, b) => (b.updatedAt || b.documentDate || '').localeCompare(a.updatedAt || a.documentDate || ''))
    .slice(0, 3);

  const openPersuratanView = (request: PersuratanLaunchRequest) => {
    if (onLaunchPersuratan) {
      onLaunchPersuratan(request);
    } else {
      onNavigate('persuratan');
    }
  };

  const openClassEditor = (classId: string) => {
    if (onSelectClass) onSelectClass(classId);
    else onNavigate('schedule');
  };

  const operatorIdentity = getPersonalOperatorIdentity(state.settings);
  const timeGreeting = getIndonesianTimeGreeting(now);
  const fullDateLabel = formatIndonesianFullDate(now);
  const schoolDisplay = state.settings.schoolName?.trim() || 'Madrasah';

  const overviewKicker = operatorIdentity.displayName
    ? `${timeGreeting}, ${operatorIdentity.displayName} · ${fullDateLabel}`
    : `${timeGreeting} · ${fullDateLabel}`;

  const overviewHeroTitle =
    report.valid && occupiedSlots > 0
      ? 'Jadwal sudah rapi dan siap diterbitkan'
      : totalErrors > 0
      ? `Ada ${totalErrors} bentrok yang perlu dirapikan`
      : 'Lengkapi alokasi JP untuk menyusun jadwal';

  const overviewHeroSubtitle =
    report.valid && occupiedSlots > 0
      ? `${schoolDisplay} · Semester ${state.settings.semester} ${state.settings.academicYear}. Seluruh jam pelajaran sudah tertata tanpa bentrok.`
      : totalErrors > 0
      ? `${schoolDisplay} · Semester ${state.settings.semester} ${state.settings.academicYear}. Periksa jadwal guru atau kelas yang bertumpuk sebelum dicetak.`
      : `${schoolDisplay} · Semester ${state.settings.semester} ${state.settings.academicYear}. Pastikan target JP tiap rombel terisi lalu jalankan penyusunan.`;

  return (
    <div className="overview-page-wrapper">
      <EditorialPageHeader
        variant="featured"
        kicker={overviewKicker}
        title={overviewHeroTitle}
        subtitle={overviewHeroSubtitle}
        meta={
          <>
            <TelemetrySpecPill tone={totalErrors === 0 ? 'emerald' : 'rose'}>
              {totalErrors === 0 ? 'Bebas bentrok wajib' : `${totalErrors} bentrok wajib`}
            </TelemetrySpecPill>
            <TelemetrySpecPill>{teacherCount} guru aktif</TelemetrySpecPill>
            <TelemetrySpecPill>{documents.length} arsip surat</TelemetrySpecPill>
          </>
        }
        primaryAction={
          totalErrors > 0
            ? {
                label: 'Periksa Konflik',
                icon: <AlertTriangle size={15} strokeWidth={1.5} aria-hidden="true" />,
                onClick: () => onNavigate('validation'),
              }
            : occupiedSlots === 0
            ? {
                label: 'Susun Jadwal',
                loadingLabel: 'Menyusun…',
                loading: isGenerating,
                icon: <SlidersHorizontal size={15} strokeWidth={1.5} aria-hidden="true" />,
                onClick: onGenerate,
                disabled: isGenerating,
              }
            : {
                label: 'Buka Matriks Jadwal',
                icon: <CalendarDays size={15} strokeWidth={1.5} aria-hidden="true" />,
                onClick: () => onNavigate('schedule'),
              }
        }
        secondaryAction={{
          label: 'Cetak PDF',
          icon: <FileText size={15} strokeWidth={1.5} aria-hidden="true" />,
          onClick: onOpenPdfModal,
        }}
        rightSlot={
          <div className="s5-header-readiness-box">
            <div className="s5-header-readiness-ring">
              <svg width="52" height="52" className="s5-dial-svg" viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="40" stroke="#CCD8D2" strokeWidth="10" fill="transparent" opacity="0.28" />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke={readiness >= 90 ? '#A8C8BA' : readiness >= 70 ? '#529E72' : '#E05D52'}
                  strokeWidth="10"
                  fill="transparent"
                  strokeDasharray={251.2}
                  strokeDashoffset={251.2 - (Math.max(0, Math.min(100, readiness)) / 100) * 251.2}
                  strokeLinecap="round"
                  style={{
                    transition: shouldReduceMotion
                      ? 'none'
                      : 'stroke-dashoffset 0.7s cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                />
              </svg>
              <span className="s5-header-readiness-pct s5-tnum">{readiness}%</span>
            </div>
            <div className="s5-header-readiness-copy">
              <small>Kesiapan Jadwal</small>
              <strong className="s5-tnum">{totalErrors === 0 ? 'Lolos Aturan' : `${totalErrors} Konflik`}</strong>
              <span className="s5-tnum">{occupiedSlots} / {totalWeeklyCapacity} JP · {classCount} rombel</span>
            </div>
          </div>
        }
      />

      <div className="stat-grid">
        <KpiMotionCard
          as="button"
          type="button"
          className="stat-card stat-card-interactive tone-teal"
          index={0}
          onClick={() => onNavigate('master')}
        >
          <div className="stat-top">
            <span>Rombel Aktif</span>
            <div className="stat-icon" aria-hidden="true">
              <GraduationCap size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={classCount} />
            </strong>
            <span className="stat-unit">Rombel</span>
          </div>
          <div className="stat-sub">Tingkat VII–IX aktif</div>
        </KpiMotionCard>

        <KpiMotionCard
          as="button"
          type="button"
          className="stat-card stat-card-interactive tone-sand"
          index={1}
          onClick={() => onNavigate('schedule')}
        >
          <div className="stat-top">
            <span>Alokasi KBM</span>
            <div className="stat-icon" aria-hidden="true">
              <BookOpen size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={capacityPercent} suffix="%" />
            </strong>
            <span className="stat-unit">terisi</span>
          </div>
          <div className="stat-sub s5-tnum">{occupiedSlots} / {totalWeeklyCapacity} JP terjadwal</div>
        </KpiMotionCard>

        <KpiMotionCard
          as="button"
          type="button"
          className="stat-card stat-card-interactive tone-blue"
          index={2}
          onClick={() => onOpenValidationModal()}
        >
          <div className="stat-top">
            <span>Bentrok Wajib</span>
            <div className="stat-icon" aria-hidden="true">
              {totalErrors > 0 ? <AlertTriangle size={17} /> : <ShieldCheck size={17} />}
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={totalErrors} />
            </strong>
            <span className="stat-unit">temuan</span>
          </div>
          <div className="stat-sub">{totalErrors === 0 ? 'Aman untuk diterbitkan' : 'Perlu diperiksa'}</div>
        </KpiMotionCard>

        <KpiMotionCard
          as="button"
          type="button"
          className="stat-card stat-card-interactive tone-rose"
          index={3}
          onClick={() => onNavigate('workload')}
        >
          <div className="stat-top">
            <span>Dewan Guru Aktif</span>
            <div className="stat-icon" aria-hidden="true">
              <Users size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={teacherCount} />
            </strong>
            <span className="stat-unit">Guru</span>
          </div>
          <div className="stat-sub s5-tnum">Rata-rata {avgTeacherJP} JP / guru</div>
        </KpiMotionCard>
      </div>

      <div className="s5-overview-split">
        <div className="panel s5-overview-rombel-panel">
          <div>
            <div className="panel-head" style={{ marginBottom: '14px' }}>
              <div>
                <div className="s5-panel-kicker">Kesiapan Rombel</div>
                <div className="panel-title">Jadwal per Kelas</div>
              </div>
              <Button variant="secondary" size="sm" icon={CalendarDays} onClick={() => onNavigate('schedule')}>
                Lihat Semua Kelas
              </Button>
            </div>

            <div className="s5-rombel-table-wrap">
              <table className="s5-rombel-table">
                <thead>
                  <tr>
                    <th style={{ width: '44px' }}>No</th>
                    <th>Kelas &amp; Tingkat</th>
                    <th>Alokasi JP</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Buka</th>
                  </tr>
                </thead>
                <tbody>
                  {activeClasses.map((cls, idx) => {
                    const totalReq = reqJpByClassMap.get(cls.id) ?? 0;
                    const classEntriesCount = entriesCountByClassMap.get(cls.id) ?? 0;
                    const fillPct = totalReq > 0 ? Math.min(100, Math.round((classEntriesCount / totalReq) * 100)) : 0;
                    const isComplete = totalReq > 0 && classEntriesCount >= totalReq;

                    return (
                      <tr
                        key={cls.id}
                        onClick={() => openClassEditor(cls.id)}
                        title={`Buka jadwal Kelas ${cls.name}`}
                      >
                        <td className="s5-tnum" style={{ color: 'var(--s5-ink-tertiary)', fontWeight: 600 }}>
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td>
                          <div className="s5-rombel-name-cell">
                            <strong>Kelas {cls.name}</strong>
                            <span className="s5-rombel-level-meta">· Tingkat {cls.level}</span>
                          </div>
                        </td>
                        <td>
                          <div className="s5-jp-progress-cell">
                            <div className="s5-jp-meter-track" aria-hidden="true">
                              <div
                                className={`s5-jp-meter-fill ${isComplete ? 'is-done' : 'is-partial'}`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                            <span className="s5-tnum" style={{ fontWeight: 600, fontSize: '12.5px', color: 'var(--s5-ink-primary)', whiteSpace: 'nowrap' }}>
                              {classEntriesCount} / {totalReq || '—'} JP
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={`s5-status-inline ${isComplete ? 'is-good' : 'is-warn'}`}>
                            {isComplete ? 'Lengkap' : totalReq === 0 ? 'Belum dialokasi' : 'Perlu cek'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="s5-row-launch-link s5-tooltip-end"
                            aria-label={`Buka jadwal Kelas ${cls.name}`}
                            data-s5-tooltip={`Buka jadwal Kelas ${cls.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openClassEditor(cls.id);
                            }}
                          >
                            <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="s5-pulse-footer">
            <button type="button" className="s5-pulse-item" onClick={() => onNavigate('attendance')}>
              <div>
                <small>Presensi Guru Hari Ini</small>
                <strong className="s5-tnum">
                  {todayRecordedCount > 0 ? `${todayPresentCount} / ${teacherCount} Hadir` : 'Belum dicatat hari ini'}
                </strong>
              </div>
              <ArrowRight size={14} aria-hidden="true" style={{ color: 'var(--s5-ink-tertiary)', flexShrink: 0 }} />
            </button>

            <button type="button" className="s5-pulse-item" onClick={() => onNavigate('workload')}>
              <div>
                <small>Distribusi Beban Guru</small>
                <strong className="s5-tnum">{avgTeacherJP} JP rata-rata</strong>
              </div>
              <ArrowRight size={14} aria-hidden="true" style={{ color: 'var(--s5-ink-tertiary)', flexShrink: 0 }} />
            </button>

            <button type="button" className="s5-pulse-item" onClick={() => onNavigate('history')}>
              <div>
                <small>Riwayat Versi</small>
                <strong className="s5-tnum">{state.history.length} versi tersimpan</strong>
              </div>
              <ArrowRight size={14} aria-hidden="true" style={{ color: 'var(--s5-ink-tertiary)', flexShrink: 0 }} />
            </button>
          </div>
        </div>

        <div className="panel s5-priority-panel">
          <div>
            <div className="panel-head" style={{ marginBottom: '14px' }}>
              <div>
                <div className="s5-panel-kicker">Alur Penyusunan</div>
                <div className="panel-title">Catatan Langkah Kerja</div>
              </div>
              <span className="s5-priority-badge s5-tnum">3 langkah</span>
            </div>

            <div className="s5-priority-list">
              <button type="button" className="s5-priority-step" onClick={() => onNavigate('requirements')}>
                <span className={`s5-priority-num s5-tnum ${allocationStepDone ? 'is-done' : 'is-pending'}`}>
                  {allocationStepDone ? <Check size={14} aria-hidden="true" /> : '01'}
                </span>
                <span className="s5-priority-copy">
                  <strong>Lengkapi Alokasi JP</strong>
                  <small className="s5-tnum">
                    {missingReqClassCount > 0
                      ? `${missingReqClassCount} rombel belum terisi target JP`
                      : `${classCount} rombel aktif sudah lengkap`}
                  </small>
                </span>
                <ChevronRight size={15} aria-hidden="true" className="s5-priority-chevron" />
              </button>

              <button type="button" className="s5-priority-step" onClick={() => onNavigate('validation')}>
                <span className={`s5-priority-num s5-tnum ${validationStepDone ? 'is-done' : 'is-pending'}`}>
                  {validationStepDone ? <Check size={14} aria-hidden="true" /> : '02'}
                </span>
                <span className="s5-priority-copy">
                  <strong>Periksa Validasi Aturan</strong>
                  <small className="s5-tnum">
                    {totalErrors === 0
                      ? 'Tidak ada bentrok aturan wajib'
                      : `${totalErrors} bentrok wajib perlu diselesaikan`}
                  </small>
                </span>
                <ChevronRight size={15} aria-hidden="true" className="s5-priority-chevron" />
              </button>

              <button type="button" className="s5-priority-step" onClick={() => (publishedReady ? onOpenPdfModal() : onNavigate('schedule'))}>
                <span className={`s5-priority-num s5-tnum ${publishedReady ? 'is-done' : 'is-pending'}`}>
                  {publishedReady ? <Check size={14} aria-hidden="true" /> : '03'}
                </span>
                <span className="s5-priority-copy">
                  <strong>Terbitkan &amp; Cetak Resmi</strong>
                  <small>
                    {publishedReady ? 'Jadwal aktif siap dicetak ke PDF' : 'Terbitkan draf lalu ekspor PDF resmi'}
                  </small>
                </span>
                <ChevronRight size={15} aria-hidden="true" className="s5-priority-chevron" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <section
        className="panel s5-admin-persuratan-panel"
        aria-label="Ringkasan Persuratan dan Arsip Madrasah"
      >
        <div className="s5-admin-persuratan-head">
          <div>
            <div className="s5-panel-kicker">Tata Naskah &amp; Arsip</div>
            <div className="panel-title">Ringkasan Persuratan &amp; Arsip</div>
          </div>
          <div className="s5-admin-persuratan-actions">
            <button
              type="button"
              className="text-link"
              onClick={() => openPersuratanView({ view: 'center', nonce: Date.now() })}
            >
              Pusat Arsip <ArrowRight size={13} aria-hidden="true" />
            </button>
            <Button
              variant="secondary"
              size="sm"
              icon={SlidersHorizontal}
              onClick={() => openPersuratanView({ view: 'template-manager', nonce: Date.now() })}
            >
              Kelola Template
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => openPersuratanView({ view: 'templates', nonce: Date.now() })}
            >
              Buat Surat Baru
            </Button>
          </div>
        </div>

        <div className="s5-editorial-summary-bar" role="region" aria-label="Statistik Persuratan Madrasah">
          <button
            type="button"
            className="s5-editorial-stat"
            onClick={() => openPersuratanView({ view: 'center', nonce: Date.now() })}
          >
            <span className="s5-editorial-stat-label">Draft Aktif</span>
            <div className="s5-editorial-stat-num-row">
              <strong className="s5-editorial-stat-num s5-tnum">{draftDocsCount}</strong>
              <span className="s5-editorial-stat-unit">draf</span>
            </div>
            <span className="s5-editorial-stat-hint">
              {draftDocsCount > 0 ? 'Siap dilanjutkan di Editor Naskah' : 'Belum ada draf berjalan'}
            </span>
          </button>

          <button
            type="button"
            className="s5-editorial-stat"
            onClick={() => openPersuratanView({ view: 'center', nonce: Date.now() })}
          >
            <span className="s5-editorial-stat-label">Dokumen Final</span>
            <div className="s5-editorial-stat-num-row">
              <strong className="s5-editorial-stat-num s5-tnum">{finalDocsCount}</strong>
              <span className="s5-editorial-stat-unit">naskah</span>
            </div>
            <span className="s5-editorial-stat-hint">
              {finalDocsCount > 0 ? 'Bernomor resmi & salinan terkunci' : 'Belum ada dokumen disahkan'}
            </span>
          </button>

          <button
            type="button"
            className="s5-editorial-stat"
            onClick={() => openPersuratanView({ view: 'center', nonce: Date.now() })}
          >
            <span className="s5-editorial-stat-label">Arsip &amp; Lampiran</span>
            <div className="s5-editorial-stat-num-row">
              <strong className="s5-editorial-stat-num s5-tnum">{archivedDocsCount}</strong>
              <span className="s5-editorial-stat-unit">arsip</span>
            </div>
            <span className="s5-editorial-stat-hint s5-tnum">
              {attachmentsCount} lampiran terverifikasi tersimpan
            </span>
          </button>

          <button
            type="button"
            className="s5-editorial-stat"
            onClick={() => openPersuratanView({ view: 'template-manager', nonce: Date.now() })}
          >
            <span className="s5-editorial-stat-label">Template Madrasah</span>
            <div className="s5-editorial-stat-num-row">
              <strong className="s5-editorial-stat-num s5-tnum">{customTemplatesCount}</strong>
              <span className="s5-editorial-stat-unit">kustom</span>
            </div>
            <span className="s5-editorial-stat-hint s5-tnum">+ 30 template resmi bawaan SAKALA</span>
          </button>
        </div>

        <div className={`s5-admin-sk-strip ${skBasis.allowed ? '' : 'is-locked'}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            {skBasis.allowed ? (
              <Award size={18} color="#124037" aria-hidden="true" style={{ flexShrink: 0 }} />
            ) : (
              <LockKeyhole size={18} color="#855318" aria-hidden="true" style={{ flexShrink: 0 }} />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', fontWeight: 700, color: '#0B2923' }}>
                  SK Pembagian Tugas Mengajar
                </span>
                <span
                  className="s5-info-icon-trigger"
                  tabIndex={0}
                  role="img"
                  aria-label="Informasi sumber SK Pembagian Tugas Mengajar"
                  data-s5-tooltip={
                    skBasis.allowed
                      ? `Sumber resmi aktif: ${skBasis.selectedVersion?.version.label ?? skBasis.selectedVersion?.version.id} · ${skBasis.validVersionsCount} versi jadwal terverifikasi.`
                      : skBasis.blockedReason ?? 'Terbitkan dan verifikasi jadwal terlebih dahulu agar SK Mengajar bersumber dari data resmi.'
                  }
                >
                  <Info size={12} aria-hidden="true" />
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#4B635D' }}>
                {skBasis.allowed
                  ? `Aktif: ${skBasis.selectedVersion?.version.label ?? skBasis.selectedVersion?.version.id}`
                  : 'Butuh jadwal resmi terverifikasi'}
              </div>
            </div>
          </div>
          {skBasis.allowed ? (
            <Button
              variant="secondary"
              size="sm"
              icon={FileCheck2}
              onClick={() => {
                if (onLaunchTeachingSk) {
                  onLaunchTeachingSk();
                } else {
                  openPersuratanView({ view: 'templates', nonce: Date.now() });
                }
              }}
            >
              Buat SK Mengajar
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              icon={CalendarDays}
              onClick={() => onNavigate('schedule')}
            >
              Terbitkan Jadwal
            </Button>
          )}
        </div>

        {recentDocuments.length > 0 ? (
          <div className="s5-admin-recent-list">
            {recentDocuments.map((doc) => {
              const isDraft = doc.status === 'DRAFT' && Boolean(doc.intakeDraftId);
              return (
                <button
                  key={doc.id}
                  type="button"
                  className="s5-admin-recent-row"
                  onClick={() => {
                    if (isDraft && doc.intakeDraftId) {
                      openPersuratanView({
                        view: 'studio',
                        draftId: doc.intakeDraftId,
                        documentId: doc.id,
                        templateId: doc.templateId ?? null,
                        nonce: Date.now(),
                      });
                    } else {
                      openPersuratanView({
                        view: 'detail',
                        documentId: doc.id,
                        versionId: doc.currentVersionId ?? null,
                        nonce: Date.now(),
                      });
                    }
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '12.5px',
                        fontWeight: 700,
                        color: '#0B2923',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {doc.title}
                    </div>
                    <div
                      className="s5-tnum"
                      style={{
                        fontSize: '12px',
                        color: '#4B635D',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {doc.documentNumber ?? 'Draft Belum Bernomor'} · {doc.status}
                    </div>
                  </div>
                  <ArrowRight size={14} color="#4B635D" aria-hidden="true" style={{ flexShrink: 0 }} />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="s5-admin-empty-callout" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileText size={14} aria-hidden="true" />
            <span>Belum ada dokumen persuratan.</span>
            <span className="sr-only">Belum ada dokumen persuratan tersimpan pada workspace ini.</span>
          </div>
        )}
      </section>
    </div>
  );
}
