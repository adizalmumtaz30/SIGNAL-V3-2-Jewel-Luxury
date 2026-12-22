import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Database,
  FileCheck2,
  FileText,
  FileWarning,
  Gauge,
  School,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AppState } from '../domain/types';
import {
  aggregateTeacherWorkloadFromEntries,
  aggregateTeacherWorkloadFromRequirements,
  formatVersionDateTime,
  resolveWorkloadSource,
  summarizeAdministrativeAssignments,
  type WorkloadSourceMode,
} from '../domain/scheduleSources';
import { exportScheduleTeacherPDF } from '../utils/pdfExport';
import { MadrasahTeacherAvatar } from './MadrasahTeacherAvatar';
import { KpiAnimatedNumber, KpiMotionCard } from './KpiMotion';
import { UnifiedPagination } from './UnifiedPagination';
import { EditorialPageHeader } from './EditorialPageHeader';
import {
  JewelSegmentedBar,
  JewelSegmentedControl,
} from './ui/JewelSegmentedControl';
import { TableRowActions } from './TableRowActions';
import { ExpandableSearchBar } from './ExpandableSearchBar';
import { TelemetrySpecPill, ViewCounterCapsule } from './ScreenPrimitives';

export interface WorkloadDashboardProps {
  state: AppState;
  initialSourceMode?: WorkloadSourceMode;
  onNavigateToSchedule?: () => void;
  onNavigateToMaster?: () => void;
  onNavigateToRequirements?: () => void;
  onOpenTeacherAssignments?: (teacherId: string) => void;
  onLaunchTeachingSk?: (scheduleVersionId: string) => void;
}

export function WorkloadDashboard({
  state,
  initialSourceMode = 'PUBLISHED',
  onNavigateToSchedule,
  onNavigateToMaster,
  onNavigateToRequirements,
  onOpenTeacherAssignments,
  onLaunchTeachingSk,
}: WorkloadDashboardProps) {
  const [sourceMode, setSourceMode] = useState<WorkloadSourceMode>(initialSourceMode);
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<'name' | 'jp' | 'max' | 'percentage'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [chartViewMode, setChartViewMode] = useState<'daily' | 'teachers'>('daily');

  const activeTeachers = useMemo(() => state.teachers.filter((t) => t.isActive), [state.teachers]);
  const activeClasses = useMemo(() => state.classes.filter((c) => c.isActive), [state.classes]);
  const activeSubjects = useMemo(() => state.subjects.filter((s) => s.isActive), [state.subjects]);
  const activeDays = state.settings.activeDays;
  const periodMinutes = state.settings.periodMinutes ?? 40;
  const defaultMaxWeeklyJP =
    state.settings.maxWeeklyJP && state.settings.maxWeeklyJP > 0 ? state.settings.maxWeeklyJP : 24;

  const sourceResolution = useMemo(
    () => resolveWorkloadSource(state, sourceMode, selectedVersionId || null),
    [state, sourceMode, selectedVersionId]
  );

  const assignmentSummary = useMemo(
    () => summarizeAdministrativeAssignments(state.teacherAssignments),
    [state.teacherAssignments]
  );

  const entries = sourceResolution.entries;

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (selectedTeacherId !== 'all' && e.teacherId !== selectedTeacherId) return false;
      if (selectedClassId !== 'all' && e.classId !== selectedClassId) return false;
      if (selectedSubjectId !== 'all' && e.subjectId !== selectedSubjectId) return false;
      return true;
    });
  }, [entries, selectedTeacherId, selectedClassId, selectedSubjectId]);

  const teacherStats = useMemo(
    () =>
      aggregateTeacherWorkloadFromEntries(
        activeTeachers,
        filteredEntries,
        activeDays,
        periodMinutes,
        defaultMaxWeeklyJP
      ),
    [activeTeachers, filteredEntries, activeDays, periodMinutes, defaultMaxWeeklyJP]
  );

  const requirementStats = useMemo(
    () =>
      aggregateTeacherWorkloadFromRequirements(activeTeachers, state, {
        classId: selectedClassId,
        subjectId: selectedSubjectId,
      }),
    [activeTeachers, state, selectedClassId, selectedSubjectId]
  );

  const totalScheduledJP = useMemo(() => {
    if (sourceMode === 'REQUIREMENTS') {
      return requirementStats.reduce((sum, item) => sum + item.plannedJP, 0);
    }
    return entries.length;
  }, [sourceMode, requirementStats, entries]);

  const totalAstroHours = useMemo(
    () => Math.round(((totalScheduledJP * periodMinutes) / 60) * 10) / 10,
    [totalScheduledJP, periodMinutes]
  );

  const avgJPPerTeacher = useMemo(
    () => (activeTeachers.length > 0 ? Math.round((totalScheduledJP / activeTeachers.length) * 10) / 10 : 0),
    [totalScheduledJP, activeTeachers]
  );

  const overloadedTeachersCount = useMemo(() => {
    if (sourceMode === 'REQUIREMENTS') {
      return requirementStats.filter((t) => t.isOverloaded).length;
    }
    return teacherStats.filter((t) => t.isOverloaded).length;
  }, [sourceMode, requirementStats, teacherStats]);

  const unassignedTeachersCount = useMemo(() => {
    if (sourceMode === 'REQUIREMENTS') {
      return requirementStats.filter((t) => t.isUnplanned).length;
    }
    return teacherStats.filter((t) => t.isUnderloaded).length;
  }, [sourceMode, requirementStats, teacherStats]);

  const standardLoadCount = useMemo(() => {
    if (sourceMode === 'REQUIREMENTS') {
      return requirementStats.filter((t) => t.plannedJP >= defaultMaxWeeklyJP).length;
    }
    return teacherStats.filter((t) => t.totalJP >= defaultMaxWeeklyJP).length;
  }, [sourceMode, requirementStats, teacherStats, defaultMaxWeeklyJP]);

  const dailyDistribution = useMemo(() => {
    const items = activeDays.map((day) => {
      const dayEntries = filteredEntries.filter((e) => e.day === day);
      const totalJP = dayEntries.length;
      const teacherCount = new Set(dayEntries.map((e) => e.teacherId)).size;
      const classCount = new Set(dayEntries.map((e) => e.classId)).size;
      return {
        day,
        shortLabel: day.slice(0, 3),
        totalJP,
        teacherCount,
        classCount,
        astroHours: Math.round(((totalJP * periodMinutes) / 60) * 10) / 10,
      };
    });
    const maxJP = Math.max(1, ...items.map((d) => d.totalJP));
    const totalAll = items.reduce((sum, d) => sum + d.totalJP, 0);
    const nonZero = items.filter((d) => d.totalJP > 0);
    const busiest = items.reduce((best, cur) => (cur.totalJP > best.totalJP ? cur : best), items[0] ?? { day: '—', totalJP: 0, teacherCount: 0, classCount: 0, shortLabel: '—', astroHours: 0 });
    const lightestSource = nonZero.length > 0 ? nonZero : items;
    const lightest = lightestSource.reduce((min, cur) => (cur.totalJP < min.totalJP ? cur : min), lightestSource[0] ?? { day: '—', totalJP: 0, teacherCount: 0, classCount: 0, shortLabel: '—', astroHours: 0 });
    const avgPerDay = items.length > 0 ? Math.round((totalAll / items.length) * 10) / 10 : 0;
    return {
      items,
      maxJP,
      totalAll,
      busiest,
      lightest,
      avgPerDay,
    };
  }, [activeDays, filteredEntries, periodMinutes]);

  const displayScheduleTeachers = useMemo(() => {
    const rows = teacherStats.filter((stat) => {
      if (selectedTeacherId !== 'all' && stat.teacher.id !== selectedTeacherId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          stat.teacher.name.toLowerCase().includes(q) ||
          stat.teacher.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
    rows.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'name') diff = a.teacher.name.localeCompare(b.teacher.name);
      else if (sortKey === 'jp') diff = a.totalJP - b.totalJP;
      else if (sortKey === 'max') diff = a.maxWeeklyJP - b.maxWeeklyJP;
      else if (sortKey === 'percentage') diff = a.percentage - b.percentage;
      return sortOrder === 'asc' ? diff : -diff;
    });
    return rows;
  }, [teacherStats, selectedTeacherId, searchQuery, sortKey, sortOrder]);

  const displayRequirementTeachers = useMemo(() => {
    const rows = requirementStats.filter((stat) => {
      if (selectedTeacherId !== 'all' && stat.teacher.id !== selectedTeacherId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          stat.teacher.name.toLowerCase().includes(q) ||
          stat.teacher.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
    rows.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'name') diff = a.teacher.name.localeCompare(b.teacher.name);
      else if (sortKey === 'jp') diff = a.plannedJP - b.plannedJP;
      else if (sortKey === 'max') diff = a.maxWeeklyJP - b.maxWeeklyJP;
      else if (sortKey === 'percentage') diff = a.percentage - b.percentage;
      return sortOrder === 'asc' ? diff : -diff;
    });
    return rows;
  }, [requirementStats, selectedTeacherId, searchQuery, sortKey, sortOrder]);

  const teacherChartData = useMemo(() => {
    const base =
      sourceMode === 'REQUIREMENTS'
        ? displayRequirementTeachers.map((r) => ({
            code: r.teacher.code,
            name: r.teacher.name,
            jp: r.plannedJP,
            max: r.maxWeeklyJP,
            pct: r.percentage,
            isOverloaded: r.isOverloaded,
          }))
        : displayScheduleTeachers.map((s) => ({
            code: s.teacher.code,
            name: s.teacher.name,
            jp: s.totalJP,
            max: s.maxWeeklyJP,
            pct: s.percentage,
            isOverloaded: s.isOverloaded,
          }));
    return [...base]
      .sort((a, b) => b.jp - a.jp)
      .slice(0, 10)
      .map((item) => ({
        ...item,
        fill:
          item.jp === 0
            ? '#CFDAD4'
            : item.isOverloaded
            ? '#9E3223'
            : item.pct >= 85
            ? '#8C6226'
            : '#124037',
      }));
  }, [sourceMode, displayRequirementTeachers, displayScheduleTeachers]);

  const totalDisplayCount =
    sourceMode === 'REQUIREMENTS' ? displayRequirementTeachers.length : displayScheduleTeachers.length;

  const totalPages = Math.max(1, Math.ceil(totalDisplayCount / (pageSize || 1)));
  const currentPage = Math.min(page, totalPages);

  const paginatedScheduleTeachers = useMemo(() => {
    if (pageSize <= 0) return displayScheduleTeachers;
    const start = (currentPage - 1) * pageSize;
    return displayScheduleTeachers.slice(start, start + pageSize);
  }, [displayScheduleTeachers, currentPage, pageSize]);

  const paginatedRequirementTeachers = useMemo(() => {
    if (pageSize <= 0) return displayRequirementTeachers;
    const start = (currentPage - 1) * pageSize;
    return displayRequirementTeachers.slice(start, start + pageSize);
  }, [displayRequirementTeachers, currentPage, pageSize]);

  const handleModeChange = (nextMode: WorkloadSourceMode) => {
    setSourceMode(nextMode);
    setPage(1);
  };

  const handleTeacherPdfExport = (teacherId: string) => {
    if (!sourceResolution.pdfExportAllowed) return;
    if (sourceResolution.mode === 'PUBLISHED' && sourceResolution.selectedVersion) {
      const sv = sourceResolution.selectedVersion;
      exportScheduleTeacherPDF(state, teacherId, {
        entriesOverride: sv.version.entries,
        sourceMode: 'PUBLISHED',
        versionInfo: {
          id: sv.version.id,
          version: sv.version.version,
          createdAt: sv.version.createdAt,
          fingerprint: sv.version.fingerprint,
          academicYear: sv.version.academicYear,
          semester: sv.version.semester,
        },
      });
      return;
    }

    if (sourceResolution.mode === 'DRAFT') {
      exportScheduleTeacherPDF(state, teacherId, {
        entriesOverride: sourceResolution.entries,
        sourceMode: 'DRAFT',
      });
    }
  };

  const bannerStyles: Record<
    typeof sourceResolution.statusTone,
    { bg: string; border: string; text: string }
  > = {
    official: { bg: '#EDF7F2', border: '#1B5E43', text: '#0B2923' },
    draft: { bg: '#FDF4E7', border: '#C58B2A', text: '#6D430C' },
    planning: { bg: '#EEF4FA', border: '#2D608F', text: '#173754' },
    error: { bg: '#FCECE9', border: '#B43C30', text: '#7A2018' },
    empty: { bg: '#FDF7EB', border: '#D4B06A', text: '#644612' },
  };
  const activeToneStyle = bannerStyles[sourceResolution.statusTone];

  return (
    <div className="workload-dashboard-page">
      {/* Unified Editorial Header */}
      <EditorialPageHeader
        title="Beban Mengajar Guru"
        meta={
          <>
            <TelemetrySpecPill>1 JP = {periodMinutes} menit</TelemetrySpecPill>
            <TelemetrySpecPill>{activeDays.length} hari KBM aktif</TelemetrySpecPill>
            <TelemetrySpecPill showDot tone="emerald">
              {assignmentSummary.totalActive} tugas tambahan aktif
            </TelemetrySpecPill>
          </>
        }
        ruleInfo={{
          title: 'Sumber Data Beban Guru',
          items: [
            'Jadwal Terbit (Resmi) adalah satu-satunya acuan sah untuk SK Pembagian Tugas Mengajar.',
            'Pratinjau Draf dan Rencana JP hanya bersifat simulasi perencanaan sebelum terbit.',
            `Tercatat ${assignmentSummary.totalActive} penugasan administratif terpisah (${assignmentSummary.nonTeachingActiveCount} non-mengajar).`,
          ],
        }}
        secondaryAction={
          onNavigateToMaster
            ? {
                label: 'Data Master',
                icon: <Database size={15} strokeWidth={1.5} />,
                onClick: onNavigateToMaster,
              }
            : undefined
        }
        primaryAction={
          onLaunchTeachingSk && sourceResolution.mode === 'PUBLISHED' && sourceResolution.selectedVersion
            ? {
                label: 'Buat SK Mengajar',
                icon: <FileCheck2 size={15} strokeWidth={1.5} />,
                onClick: () => onLaunchTeachingSk(sourceResolution.selectedVersion!.version.id),
              }
            : onNavigateToSchedule
            ? {
                label: 'Buka Jadwal',
                icon: <CalendarDays size={15} strokeWidth={1.5} />,
                onClick: onNavigateToSchedule,
              }
            : undefined
        }
      />

      {/* Explicit Workload Source Switcher + Version Selector */}
      <JewelSegmentedBar
        role="region"
        ariaLabel="Pemilihan sumber data beban mengajar"
        rightSlot={
          sourceMode === 'PUBLISHED' && sourceResolution.availableVersions.length > 0 ? (
            <div className="s5-workload-version-wrap">
              <label
                htmlFor="workload-version-select"
                className="s5-workload-version-label"
              >
                Versi Terbit:
              </label>
              <select
                id="workload-version-select"
                className="s5-toolbar-select s5-workload-version-select"
                value={sourceResolution.selectedVersion?.version.id ?? ''}
                onChange={(e) => {
                  setSelectedVersionId(e.target.value);
                  setPage(1);
                }}
              >
                {sourceResolution.availableVersions.map((item) => (
                  <option key={item.version.id} value={item.version.id}>
                    v{item.version.version} — {item.version.label}{' '}
                    {item.isValidForOfficialUse ? '(Terverifikasi)' : '(Tidak Valid)'}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <ViewCounterCapsule className="s5-tabs-meta-strip" ariaLabel="Ringkasan beban mengajar tampil">
              <strong>{totalDisplayCount}</strong>
              <span>pendidik dianalisis</span>
              <span className="s5-counter-divider" aria-hidden="true" />
              <span>
                {sourceMode === 'PUBLISHED'
                  ? 'Belum ada terbitan resmi'
                  : sourceMode === 'DRAFT'
                    ? 'Simulasi draf aktif'
                    : 'Basis perencanaan JP'}
              </span>
            </ViewCounterCapsule>
          )
        }
      >
        <JewelSegmentedControl<WorkloadSourceMode>
          ariaLabel="Mode sumber beban guru"
          layoutId="workloadSourcePill"
          className="s5-workload-source-tabs"
          tabClassName="s5-workload-source-tab"
          activeClassName="is-active"
          activeId={sourceMode}
          onChange={handleModeChange}
          items={[
            {
              id: 'PUBLISHED',
              label: 'Jadwal Terbit (Resmi)',
              icon: <ShieldCheck size={15} aria-hidden="true" />,
              className: 'tone-emerald',
            },
            {
              id: 'DRAFT',
              label: 'Pratinjau Draf',
              icon: <FileWarning size={15} aria-hidden="true" />,
              className: 'tone-gold',
            },
            {
              id: 'REQUIREMENTS',
              label: 'Kebutuhan JP (Rencana)',
              icon: <ClipboardList size={15} aria-hidden="true" />,
              className: 'tone-slate',
            },
          ]}
        />
      </JewelSegmentedBar>

      <div className="surface-card s5-workload-source-card">
        {/* Status Banner */}
        <div
          role={sourceResolution.statusTone === 'error' ? 'alert' : 'status'}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px 14px',
            flexWrap: 'wrap',
            padding: '8px 12px',
            borderRadius: '10px',
            background: activeToneStyle.bg,
            border: `1px solid ${activeToneStyle.border}`,
            color: activeToneStyle.text,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 340px', minWidth: 0 }}>
            {sourceResolution.statusTone === 'official' ? (
              <FileCheck2 size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
            ) : sourceResolution.statusTone === 'error' ? (
              <ShieldAlert size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
            ) : (
              <AlertTriangle size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
            )}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px 10px', flexWrap: 'wrap', minWidth: 0 }}>
              <strong style={{ fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                {sourceResolution.statusBannerTitle}
              </strong>
              <span style={{ fontSize: '12px', lineHeight: 1.35, opacity: 0.9 }}>
                {sourceResolution.statusBannerMessage}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onLaunchTeachingSk && (
              <button
                type="button"
                className="button button-sm button-primary"
                disabled={
                  sourceMode !== 'PUBLISHED' ||
                  !sourceResolution.canUseAsOfficialSKBasis ||
                  !sourceResolution.selectedVersion
                }
                title={
                  sourceMode === 'PUBLISHED' &&
                  sourceResolution.canUseAsOfficialSKBasis &&
                  sourceResolution.selectedVersion
                    ? `Buat SK Pembagian Tugas Mengajar dari Jadwal Terbit v${sourceResolution.selectedVersion.version.version}`
                    : 'SK Pembagian Tugas Mengajar wajib berasal dari Jadwal Terbit Resmi terverifikasi.'
                }
                onClick={() => {
                  if (
                    sourceMode === 'PUBLISHED' &&
                    sourceResolution.canUseAsOfficialSKBasis &&
                    sourceResolution.selectedVersion
                  ) {
                    onLaunchTeachingSk(sourceResolution.selectedVersion.version.id);
                  }
                }}
              >
                <FileCheck2 size={13} aria-hidden="true" />
                <span>Buat SK Pembagian Tugas</span>
              </button>
            )}
            {sourceMode === 'REQUIREMENTS' && onNavigateToRequirements && (
              <button type="button" className="button button-sm button-secondary" onClick={onNavigateToRequirements}>
                Kelola Kebutuhan JP <ArrowRight size={13} />
              </button>
            )}
            {(sourceResolution.statusTone === 'empty' || sourceResolution.statusTone === 'error' || sourceMode === 'DRAFT') &&
              onNavigateToSchedule && (
                <button type="button" className="button button-sm button-primary" onClick={onNavigateToSchedule}>
                  Buka Jadwal Pelajaran <ArrowRight size={13} />
                </button>
              )}
          </div>
        </div>

        {/* Official ScheduleVersion Audit Metadata Strip (Compact 1-Row) */}
        {sourceMode === 'PUBLISHED' && sourceResolution.selectedVersion && (
          <dl
            style={{
              margin: 0,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '6px 18px',
              padding: '7px 12px',
              borderRadius: '8px',
              background: '#F7FAF8',
              border: '1px solid #DDE7E1',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: '6px' }}>
              <dt style={{ fontSize: '12px', fontWeight: 600, color: '#5A7069' }}>Versi:</dt>
              <dd className="s5-tnum" style={{ margin: 0, fontSize: '12px', fontWeight: 700, color: '#0B2923' }}>
                v{sourceResolution.selectedVersion.metadata.versionNumber} · {sourceResolution.selectedVersion.metadata.label}
              </dd>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: '6px' }}>
              <dt style={{ fontSize: '12px', fontWeight: 600, color: '#5A7069' }}>Terbit:</dt>
              <dd className="s5-tnum" style={{ margin: 0, fontSize: '12px', fontWeight: 600, color: '#0B2923' }}>
                {formatVersionDateTime(sourceResolution.selectedVersion.metadata.createdAt)}
              </dd>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: '6px' }}>
              <dt style={{ fontSize: '12px', fontWeight: 600, color: '#5A7069' }}>Periode:</dt>
              <dd style={{ margin: 0, fontSize: '12px', fontWeight: 600, color: '#0B2923' }}>
                {sourceResolution.selectedVersion.metadata.isHistoricalPeriodMissing
                  ? 'Tidak tercatat pada versi lama'
                  : `${sourceResolution.selectedVersion.metadata.academicYearText} · ${sourceResolution.selectedVersion.metadata.semesterText}`}
              </dd>
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'baseline', gap: '6px' }}>
              <dt style={{ fontSize: '12px', fontWeight: 600, color: '#5A7069' }}>Validasi:</dt>
              <dd className="s5-tnum" style={{ margin: 0, fontSize: '12px', fontWeight: 600, color: sourceResolution.selectedVersion.isValidForOfficialUse ? '#1B5E43' : '#8F2D24' }}>
                #{sourceResolution.selectedVersion.metadata.fingerprint} ·{' '}
                {sourceResolution.selectedVersion.metadata.actualEntryLength} entri{' '}
                {sourceResolution.selectedVersion.isValidForOfficialUse ? '(Sah)' : '(Tidak Cocok)'}
              </dd>
            </div>
          </dl>
        )}
      </div>

      {/* Metric Cards Grid */}
      <div className="stat-grid">
        <KpiMotionCard className="stat-card tone-teal" index={0}>
          <div className="stat-top">
            <span>
              {sourceMode === 'REQUIREMENTS'
                ? 'Total Rencana JP'
                : sourceMode === 'DRAFT'
                ? 'Total JP (Draft)'
                : 'Total JP Terjadwal (Resmi)'}
            </span>
            <div className="stat-icon" aria-hidden="true">
              <BookOpen size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={totalScheduledJP} />
            </strong>
            <span className="stat-unit">JP</span>
          </div>
          <div className="stat-sub s5-tnum">Setara {totalAstroHours} jam dinding nyata</div>
          <div className="stat-accent" />
        </KpiMotionCard>

        <KpiMotionCard className="stat-card tone-sand" index={1}>
          <div className="stat-top">
            <span>Rata-Rata per Guru</span>
            <div className="stat-icon" aria-hidden="true">
              <TrendingUp size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={avgJPPerTeacher} />
            </strong>
            <span className="stat-unit">JP / guru</span>
          </div>
          <div className="stat-sub s5-tnum">Dari {activeTeachers.length} guru pengampu aktif</div>
          <div className="stat-accent" />
        </KpiMotionCard>

        <KpiMotionCard className="stat-card tone-blue" index={2}>
          <div className="stat-top">
            <span className="s5-tnum">Beban Standar (≥{defaultMaxWeeklyJP} JP)</span>
            <div className="stat-icon" aria-hidden="true">
              <Gauge size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={standardLoadCount} />
            </strong>
            <span className="stat-unit s5-tnum">/ {activeTeachers.length} guru</span>
          </div>
          <div className="stat-sub s5-tnum">
            {activeTeachers.length > 0
              ? `${Math.round((standardLoadCount / activeTeachers.length) * 100)}% capai standar ${defaultMaxWeeklyJP} JP/mgg`
              : 'Standar beban kerja guru'}
          </div>
          <div className="stat-accent" />
        </KpiMotionCard>

        <KpiMotionCard className="stat-card tone-rose" index={3}>
          <div className="stat-top">
            <span>Kesesuaian Beban</span>
            <div className="stat-icon" aria-hidden="true">
              {overloadedTeachersCount > 0 ? <AlertTriangle size={17} /> : <UserCheck size={17} />}
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              {overloadedTeachersCount === 0 ? (
                'Optimal'
              ) : (
                <>
                  <KpiAnimatedNumber value={overloadedTeachersCount} /> Overload
                </>
              )}
            </strong>
          </div>
          <div className="stat-sub s5-tnum">
            {unassignedTeachersCount > 0 ? `${unassignedTeachersCount} guru belum memiliki jam` : 'Seluruh guru dalam batas wajar'}
          </div>
          <div className="stat-accent" />
        </KpiMotionCard>
      </div>

      {/* Filter and Search Bar */}
      <div className="toolbar-card s5-workload-filter-bar">
        <div className="class-selector-wrap">
          <label htmlFor="filter-teacher">Filter Guru</label>
          <div className="select-with-icon">
            <Users size={16} aria-hidden="true" />
            <select id="filter-teacher" value={selectedTeacherId} onChange={(e) => { setSelectedTeacherId(e.target.value); setPage(1); }}>
              <option value="all">Semua Guru ({activeTeachers.length})</option>
              {activeTeachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="toolbar-divider" />

        <div className="class-selector-wrap">
          <label htmlFor="filter-class">Filter Kelas</label>
          <div className="select-with-icon">
            <School size={16} aria-hidden="true" />
            <select id="filter-class" value={selectedClassId} onChange={(e) => { setSelectedClassId(e.target.value); setPage(1); }}>
              <option value="all">Semua Kelas ({activeClasses.length})</option>
              {activeClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="toolbar-divider" />

        <div className="class-selector-wrap">
          <label htmlFor="filter-subject">Filter Mapel</label>
          <div className="select-with-icon">
            <BookOpen size={16} aria-hidden="true" />
            <select id="filter-subject" value={selectedSubjectId} onChange={(e) => { setSelectedSubjectId(e.target.value); setPage(1); }}>
              <option value="all">Semua Mapel ({activeSubjects.length})</option>
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="toolbar-spacer" />

        <ExpandableSearchBar
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val);
            setPage(1);
          }}
          placeholder="Cari nama atau kode guru…"
          ariaLabel="Cari beban mengajar guru"
        />
      </div>

      {/* Filter and Search Bar directly above Main Table for immediate above-the-fold scan */}

      {/* Main Table */}
      <div className="surface-card">
        <div className="card-heading">
          <div>
            <div className="card-eyebrow">
              {sourceMode === 'REQUIREMENTS'
                ? 'Alokasi Perencanaan (Kebutuhan JP)'
                : sourceMode === 'DRAFT'
                ? 'Pratinjau Draf Jadwal Kerja'
                : 'Versi Jadwal Resmi Terbit'}
            </div>
            <h3>
              {sourceMode === 'REQUIREMENTS'
                ? 'Rencana Alokasi Kebutuhan JP per Guru'
                : sourceMode === 'DRAFT'
                ? 'Pratinjau Beban Mengajar Draft'
                : 'Rincian Beban Mengajar Resmi per Guru'}
            </h3>
          </div>
          <span className="s5-table-count-label s5-tnum">
            Menampilkan {totalDisplayCount} dari {activeTeachers.length} guru
          </span>
        </div>

        <div className="data-table-wrap" data-lenis-prevent-horizontal="true">
          {sourceMode === 'REQUIREMENTS' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'name' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      onClick={() => {
                        if (sortKey === 'name') setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        else { setSortKey('name'); setSortOrder('asc'); }
                      }}
                    >
                      <span>Guru &amp; Kode</span>
                      <ArrowUpDown size={12} aria-hidden="true" style={{ opacity: sortKey === 'name' ? 1 : 0.45 }} />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'jp' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      onClick={() => {
                        if (sortKey === 'jp') setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        else { setSortKey('jp'); setSortOrder('desc'); }
                      }}
                    >
                      <span>Target Rencana JP</span>
                      <ArrowUpDown size={12} aria-hidden="true" style={{ opacity: sortKey === 'jp' ? 1 : 0.45 }} />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'percentage' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      onClick={() => {
                        if (sortKey === 'percentage') setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        else { setSortKey('percentage'); setSortOrder('desc'); }
                      }}
                    >
                      <span>Rasio vs Kuota</span>
                      <ArrowUpDown size={12} aria-hidden="true" style={{ opacity: sortKey === 'percentage' ? 1 : 0.45 }} />
                    </button>
                  </th>
                  <th scope="col">Cakupan Rencana</th>
                  <th scope="col">Status Sumber</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRequirementTeachers.map((stat) => (
                  <tr key={stat.teacher.id}>
                    <td>
                      <div className="record-primary" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <MadrasahTeacherAvatar teacher={stat.teacher} size={38} showStatusDot={false} />
                        <div>
                          <strong>{stat.teacher.name}</strong>
                          <span style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                            <span className="code-pill s5-tnum">{stat.teacher.code}</span>
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong className="s5-tnum" style={{ fontSize: '14.5px', color: stat.isOverloaded ? '#9E2A21' : '#173637' }}>
                        {stat.plannedJP}
                      </strong>
                      <span className="s5-tnum" style={{ fontSize: '12px', color: '#526861' }}> / {stat.maxWeeklyJP} JP</span>
                      <small className="s5-tnum" style={{ color: '#526861', fontSize: '12px', display: 'block', marginTop: '2px' }}>
                        {stat.astroHours} Jam Rencana
                      </small>
                    </td>
                    <td>
                      <div style={{ minWidth: '110px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '3px' }}>
                          <span className="s5-tnum" style={{ fontWeight: 700, color: stat.isOverloaded ? '#9E2A21' : '#2D608F' }}>
                            {stat.percentage}%
                          </span>
                        </div>
                        <div className="progress-track" style={{ height: '7px' }}>
                          <span
                            style={{
                              width: `${Math.min(100, stat.percentage)}%`,
                              background: stat.isOverloaded ? '#9E2A21' : '#2D608F',
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="s5-tnum" style={{ fontSize: '12px', color: '#3B504A' }}>
                        {stat.classesPlanned.length} rombel · {stat.subjectsPlanned.length} mapel ({stat.requirementRowsCount} baris rencana)
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '12px', color: '#2D608F', fontWeight: 600 }}>
                        Perencanaan (Bukan SK)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'name' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      title="Urutkan nama guru"
                      onClick={() => {
                        if (sortKey === 'name') setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        else { setSortKey('name'); setSortOrder('asc'); }
                      }}
                    >
                      <span>Guru &amp; Kode</span>
                      <ArrowUpDown size={12} aria-hidden="true" style={{ opacity: sortKey === 'name' ? 1 : 0.45 }} />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'jp' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      title="Urutkan beban JP"
                      onClick={() => {
                        if (sortKey === 'jp') setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        else { setSortKey('jp'); setSortOrder('desc'); }
                      }}
                    >
                      <span>Beban &amp; Batas Mingguan</span>
                      <ArrowUpDown size={12} aria-hidden="true" style={{ opacity: sortKey === 'jp' ? 1 : 0.45 }} />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'percentage' ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      type="button"
                      className="s5-th-sort-btn"
                      title="Urutkan persentase kuota"
                      onClick={() => {
                        if (sortKey === 'percentage') setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
                        else { setSortKey('percentage'); setSortOrder('desc'); }
                      }}
                    >
                      <span>Persentase Kuota</span>
                      <ArrowUpDown size={12} aria-hidden="true" style={{ opacity: sortKey === 'percentage' ? 1 : 0.45 }} />
                    </button>
                  </th>
                  <th scope="col">Distribusi Hari (Sen-Sab)</th>
                  <th scope="col">Total Sesi</th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {paginatedScheduleTeachers.map((stat) => {
                  const isOver = stat.isOverloaded;
                  return (
                    <tr key={stat.teacher.id}>
                      <td>
                        <div className="record-primary" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <MadrasahTeacherAvatar teacher={stat.teacher} size={38} showStatusDot={false} />
                          <div>
                            <strong>{stat.teacher.name}</strong>
                            <span style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                              <span className="code-pill s5-tnum">{stat.teacher.code}</span>
                              {stat.classesTaught.length > 0 && (
                                <small className="s5-tnum" style={{ color: '#526861', fontSize: '12px' }}>
                                  · {stat.classesTaught.length} Kelas
                                </small>
                              )}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                            <strong className="s5-tnum" style={{ fontSize: '14.5px', color: isOver ? '#9E2A21' : '#173637' }}>
                              {stat.totalJP}
                            </strong>
                            <span className="s5-tnum" style={{ fontSize: '12px', color: '#526861' }}>/ {stat.maxWeeklyJP} JP</span>
                          </div>
                          <small className="s5-tnum" style={{ color: '#526861', fontSize: '12px', display: 'block', marginTop: '2px' }}>
                            {stat.astroHours} Jam Efektif {stat.astroMinutes > 0 ? `(${stat.astroMinutes}m)` : ''}
                          </small>
                        </div>
                      </td>

                      <td>
                        <div style={{ minWidth: '110px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '3px' }}>
                            <span className="s5-tnum" style={{ fontWeight: 700, color: isOver ? '#9E2A21' : '#335e58' }}>
                              {stat.percentage}%
                            </span>
                            {isOver && <span style={{ color: '#9E2A21', fontSize: '12px', fontWeight: 700 }}>Lebih</span>}
                          </div>
                          <div className="progress-track" style={{ height: '7px' }}>
                            <span
                              style={{
                                width: `${Math.min(100, stat.percentage)}%`,
                                background: isOver ? '#9E2A21' : stat.percentage >= 80 ? '#387468' : '#bc945e',
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      <td>
                        {(() => {
                          const rowDayMax = Math.max(
                            6,
                            ...activeDays.map((d) => stat.dayDist[d] || 0),
                          );
                          return (
                            <div
                              className="s5-row-day-chart"
                              role="img"
                              aria-label={`Distribusi harian ${stat.teacher.name}: ${activeDays
                                .map((d) => `${d} ${stat.dayDist[d] || 0} JP`)
                                .join(', ')}`}
                              title={activeDays
                                .map((d) => `${d}: ${stat.dayDist[d] || 0} JP`)
                                .join(' · ')}
                            >
                              {activeDays.map((day) => {
                                const count = stat.dayDist[day] || 0;
                                const heightPct =
                                  count === 0
                                    ? 10
                                    : Math.min(100, Math.max(20, Math.round((count / rowDayMax) * 100)));
                                const barColor =
                                  count === 0
                                    ? '#CBD7D1'
                                    : count > 6
                                    ? '#9E2A21'
                                    : count >= 5
                                    ? '#5D8779'
                                    : '#124037';
                                const shortDay =
                                  (
                                    {
                                      Senin: 'Sn',
                                      Selasa: 'Sl',
                                      Rabu: 'Rb',
                                      Kamis: 'Km',
                                      Jumat: 'Jm',
                                      Sabtu: 'Sb',
                                    } as const
                                  )[day];
                                return (
                                  <div key={day} className="s5-row-day-col" title={`${day}: ${count} JP`}>
                                    <span
                                      className="s5-row-day-val s5-tnum"
                                      style={{
                                        color: count === 0 ? '#526861' : count > 6 ? '#9E2A21' : '#124037',
                                      }}
                                    >
                                      {count}
                                    </span>
                                    <div className="s5-row-day-track">
                                      <div
                                        className="s5-row-day-fill"
                                        style={{
                                          height: `${heightPct}%`,
                                          backgroundColor: barColor,
                                        }}
                                      />
                                    </div>
                                    <span className="s5-row-day-lbl">{shortDay}</span>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </td>

                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                          <span className="s5-tnum" style={{ fontSize: '12px', fontWeight: 700, color: '#0B2923' }}>
                            {stat.totalSessions} sesi
                          </span>
                          <small style={{ fontSize: '12px', color: '#556663' }}>
                            {stat.doubleBlocks} blok 2-JP · {stat.singleBlocks} tunggal
                          </small>
                        </div>
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        <TableRowActions
                          primary={{
                            label: sourceMode === 'DRAFT' ? 'PDF Draft' : 'PDF',
                            icon: <FileText size={13} />,
                            disabled: !sourceResolution.pdfExportAllowed,
                            onClick: () => handleTeacherPdfExport(stat.teacher.id),
                            title:
                              sourceResolution.pdfExportBlockedReason ??
                              (sourceMode === 'DRAFT'
                                ? 'Unduh Pratinjau PDF Draft Guru'
                                : 'Unduh Jadwal Resmi Guru PDF'),
                          }}
                          items={
                            onOpenTeacherAssignments
                              ? [
                                  {
                                    id: `assign-${stat.teacher.id}`,
                                    label: 'Atur Penugasan & JP',
                                    icon: <ClipboardList size={13} />,
                                    onClick: () => onOpenTeacherAssignments(stat.teacher.id),
                                  },
                                ]
                              : []
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {totalDisplayCount === 0 && (
            <div className="empty-state">
              <Users size={28} />
              <h3>Guru tidak ditemukan</h3>
              <p>Ubah kata kunci atau filter.</p>
            </div>
          )}
        </div>

        {/* Unified Pagination Controls */}
        <UnifiedPagination
          totalItems={totalDisplayCount}
          page={currentPage}
          pageSize={pageSize}
          pageSizeOptions={[10, 20, 25]}
          allowShowAll
          itemLabel="guru"
          selectAriaLabel="Jumlah guru per halaman"
          navAriaLabel="Navigasi halaman beban mengajar guru"
          onPageChange={(next) => setPage(next)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>

      {/* Aggregate Distribution & Teacher Load Recharts Visualization */}
      {(() => {
        const effectiveChartMode = sourceMode === 'REQUIREMENTS' ? 'teachers' : chartViewMode;
        const topTeacher = teacherChartData[0] ?? null;
        const overloadedInChart = teacherChartData.filter((t) => t.isOverloaded).length;

        return (
          <section
            className="s5-workload-chart-card"
            aria-label="Grafik Distribusi Beban Mengajar"
          >
            <div className="s5-workload-chart-head">
              <div>
                <div className="card-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <BarChart3 size={13} aria-hidden="true" />
                  <span>
                    {effectiveChartMode === 'daily'
                      ? 'GRAFIK DISTRIBUSI HARIAN'
                      : 'GRAFIK BEBAN GURU VS KUOTA'}
                  </span>
                </div>
                <h3 style={{ margin: '2px 0 0', fontSize: '16px', color: '#0B2923' }}>
                  {effectiveChartMode === 'daily'
                    ? `Sebaran Beban Mengajar per Hari (${activeDays[0] ?? 'Senin'}–${activeDays[activeDays.length - 1] ?? 'Sabtu'})`
                    : '10 Guru dengan Beban Mengajar Tertinggi (JP / Minggu)'}
                </h3>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {sourceMode !== 'REQUIREMENTS' && (
                  <JewelSegmentedControl<'daily' | 'teachers'>
                    ariaLabel="Pilih sudut pandang grafik"
                    roleMode="radiogroup"
                    size="sm"
                    tone="slate"
                    activeId={effectiveChartMode}
                    onChange={setChartViewMode}
                    items={[
                      { id: 'daily', label: 'Per Hari' },
                      { id: 'teachers', label: 'Per Guru' },
                    ]}
                  />
                )}

                <div className="s5-workload-chart-legend">
                  {effectiveChartMode === 'daily' ? (
                    <>
                      <span>
                        <span className="s5-legend-dot" style={{ background: '#124037' }} />
                        Beban Reguler
                      </span>
                      <span>
                        <span className="s5-legend-dot" style={{ background: '#4D7368' }} />
                        Hari Puncak
                      </span>
                      <span>
                        <span className="s5-legend-dot" style={{ background: '#CFDAD4' }} />
                        Belum Terisi
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        <span className="s5-legend-dot" style={{ background: '#124037' }} />
                        Normal
                      </span>
                      <span>
                        <span className="s5-legend-dot" style={{ background: '#8C6226' }} />
                        Mendekati Batas
                      </span>
                      <span>
                        <span className="s5-legend-dot" style={{ background: '#9E3223' }} />
                        Melebihi Kuota
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {effectiveChartMode === 'daily' ? (
              <div className="s5-day-chart-grid">
                <div className="s5-day-svg-wrap">
                  {dailyDistribution.items.length === 0 ? (
                    <div className="s5-att-empty-chart">
                      Belum ada hari KBM aktif untuk divisualisasikan.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220} debounce={50} initialDimension={{ width: 560, height: 220 }}>
                      <BarChart
                        data={dailyDistribution.items}
                        margin={{ top: 14, right: 12, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="4 4" stroke="#E3ECE7" vertical={false} />
                        <XAxis
                          dataKey="day"
                          tick={{ fill: '#0B2923', fontSize: 12, fontWeight: 600 }}
                          axisLine={{ stroke: '#BCCBC3' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fill: '#465D56', fontSize: 12, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(18, 64, 55, 0.05)' }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const d = payload[0].payload as (typeof dailyDistribution.items)[number];
                            return (
                              <div className="s5-recharts-tooltip">
                                <div className="s5-recharts-tooltip-title">{d.day}</div>
                                <div className="s5-recharts-tooltip-row">
                                  <span>Total Beban</span>
                                  <strong>{d.totalJP} JP ({d.astroHours} Jam)</strong>
                                </div>
                                <div className="s5-recharts-tooltip-row">
                                  <span>Guru Aktif</span>
                                  <strong>{d.teacherCount} pendidik</strong>
                                </div>
                                <div className="s5-recharts-tooltip-row">
                                  <span>Rombel Terisi</span>
                                  <strong>{d.classCount} kelas</strong>
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Bar dataKey="totalJP" name="Total JP" radius={[6, 6, 0, 0]} maxBarSize={46}>
                          {dailyDistribution.items.map((item) => {
                            const isPeak = item.totalJP > 0 && item.totalJP === dailyDistribution.maxJP;
                            const fill =
                              item.totalJP === 0
                                ? '#CFDAD4'
                                : isPeak
                                ? '#4D7368'
                                : '#124037';
                            return <Cell key={item.day} fill={fill} />;
                          })}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="s5-day-insight-box">
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#465D56', letterSpacing: '0.02em' }}>
                      Sorotan Keseimbangan Harian
                    </div>
                    <div className="s5-tnum" style={{ fontSize: '20px', fontWeight: 700, color: '#0B2923', marginTop: '4px' }}>
                      {dailyDistribution.busiest.totalJP} JP · {dailyDistribution.busiest.astroHours} Jam
                    </div>
                    <div className="s5-tnum" style={{ fontSize: '12px', color: '#465D56', marginTop: '2px' }}>
                      Puncak pada {dailyDistribution.busiest.day}: {dailyDistribution.busiest.teacherCount} guru aktif di {dailyDistribution.busiest.classCount} rombel
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '8px',
                      paddingTop: '10px',
                      borderTop: '1px solid #DCE6E0',
                    }}
                  >
                    <div>
                      <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                        Hari Terpadat
                      </span>
                      <strong className="s5-tnum" style={{ fontSize: '13px', color: '#7B571A' }}>
                        {dailyDistribution.busiest.day} ({dailyDistribution.busiest.totalJP} JP)
                      </strong>
                    </div>
                    <div>
                      <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                        Hari Teringan
                      </span>
                      <strong className="s5-tnum" style={{ fontSize: '13px', color: '#124037' }}>
                        {dailyDistribution.lightest.day} ({dailyDistribution.lightest.totalJP} JP)
                      </strong>
                    </div>
                    <div style={{ gridColumn: 'span 2' }}>
                      <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                        Rata-Rata Beban Terjadwal
                      </span>
                      <strong className="s5-tnum" style={{ fontSize: '13px', color: '#0B2923' }}>
                        {dailyDistribution.avgPerDay} JP / hari ({dailyDistribution.totalAll} JP total sesuai filter)
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="s5-day-chart-grid">
                <div className="s5-day-svg-wrap">
                  {teacherChartData.length === 0 ? (
                    <div className="s5-att-empty-chart">
                      Tidak ada data guru yang sesuai filter saat ini.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={220} debounce={50} initialDimension={{ width: 560, height: 220 }}>
                      <BarChart
                        data={teacherChartData}
                        margin={{ top: 14, right: 12, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="4 4" stroke="#E3ECE7" vertical={false} />
                        <XAxis
                          dataKey="code"
                          tick={{ fill: '#0B2923', fontSize: 12, fontWeight: 600 }}
                          axisLine={{ stroke: '#BCCBC3' }}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fill: '#465D56', fontSize: 12, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(18, 64, 55, 0.05)' }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const t = payload[0].payload as (typeof teacherChartData)[number];
                            return (
                              <div className="s5-recharts-tooltip">
                                <div className="s5-recharts-tooltip-title">{t.name} ({t.code})</div>
                                <div className="s5-recharts-tooltip-row">
                                  <span>Beban Saat Ini</span>
                                  <strong>{t.jp} JP</strong>
                                </div>
                                <div className="s5-recharts-tooltip-row">
                                  <span>Kuota Maksimal</span>
                                  <strong>{t.max} JP</strong>
                                </div>
                                <div className="s5-recharts-tooltip-row">
                                  <span>Rasio Beban</span>
                                  <strong>{t.pct}%</strong>
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Bar dataKey="jp" name="Beban JP" radius={[6, 6, 0, 0]} maxBarSize={40}>
                          {teacherChartData.map((entry) => (
                            <Cell key={entry.code} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="s5-day-insight-box">
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#526861', letterSpacing: '0.02em' }}>
                      Ringkasan Beban Guru Teratas
                    </div>
                    <div className="s5-tnum" style={{ fontSize: '20px', fontWeight: 700, color: '#0B2923', marginTop: '4px' }}>
                      {topTeacher ? `${topTeacher.jp} / ${topTeacher.max} JP` : '0 JP'}
                    </div>
                    <div className="s5-tnum" style={{ fontSize: '12px', color: '#465D56', marginTop: '2px' }}>
                      {topTeacher ? `${topTeacher.name} (${topTeacher.pct}% dari kuota)` : 'Belum ada data beban guru'}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '8px',
                      paddingTop: '10px',
                      borderTop: '1px solid #DCE6E0',
                    }}
                  >
                    <div>
                      <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                        Rata-Rata Nasional/Sekolah
                      </span>
                      <strong className="s5-tnum" style={{ fontSize: '13px', color: '#124037' }}>
                        {avgJPPerTeacher} JP / guru
                      </strong>
                    </div>
                    <div>
                      <span style={{ display: 'block', fontSize: '12px', color: '#526861', fontWeight: 600 }}>
                        Melebihi Kuota (Top 10)
                      </span>
                      <strong className="s5-tnum" style={{ fontSize: '13px', color: overloadedInChart > 0 ? '#9E3223' : '#124037' }}>
                        {overloadedInChart} guru
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {/* Compact Footer Cross-Link */}
      <div
        className="inline-info"
        style={{
          padding: '12px 16px',
          background: '#f8faf7',
          borderRadius: '10px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#405a54' }}>
          <CheckCircle2 size={15} style={{ color: '#1b5e43', flexShrink: 0 }} />
          <span>Dasar SK hanya mengambil jam dari Jadwal Terbit Resmi.</span>
        </div>
        {onNavigateToMaster && (
          <button type="button" className="button button-sm button-secondary" onClick={onNavigateToMaster}>
            Data Guru &amp; Master
          </button>
        )}
      </div>
    </div>
  );
}
