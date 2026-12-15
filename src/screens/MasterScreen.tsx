import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Database,
  Download,
  Edit2,
  FileCheck2,
  GraduationCap,
  LayoutGrid,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  ToggleRight,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { AppState, SchoolClass, Subject, Teacher } from '../domain/types';
import { COMMON_TEACHER_POSITIONS } from '../utils/madrasahLogo';
import { EditorialPageHeader } from '../components/EditorialPageHeader';
import { KpiAnimatedNumber, KpiMotionCard } from '../components/KpiMotion';
import { MadrasahTeacherAvatar } from '../components/MadrasahTeacherAvatar';
import { TeacherGenderToggle } from '../components/TeacherGenderToggle';
import { TableRowActions } from '../components/TableRowActions';
import { UnifiedPagination } from '../components/UnifiedPagination';
import {
  JewelSegmentedBar,
  JewelSegmentedControl,
} from '../components/ui/JewelSegmentedControl';
import { ExpandableSearchBar } from '../components/ExpandableSearchBar';
import { StudentNeonPanel } from '../components/students/StudentNeonPanel';
import {
  Button,
  Card,
  Modal,
  StatusPill,
  TelemetrySpecPill,
  ViewCounterCapsule,
  emptyMasterForm,
  type AddType,
  type MasterTab,
  type ScreenId,
} from '../components/ScreenPrimitives';

function getRoleBadgeVariant(roleTitle?: string): 'curriculum' | 'bk' | 'wali' | 'regular' {
  if (!roleTitle) return 'regular';
  const lower = roleTitle.toLowerCase();
  if (lower.includes('kurikulum') || lower.includes('kepala') || lower.includes('waka')) return 'curriculum';
  if (lower.includes('bk') || lower.includes('konseling')) return 'bk';
  if (lower.includes('wali')) return 'wali';
  return 'regular';
}

export function MasterScreen({
  state,
  activeTab,
  onTabChange,
  search,
  onSearch,
  onAdd,
  addType,
  form,
  setForm,
  onSave,
  onCancelAdd,
  onDelete,
  onBulkDelete,
  onBulkExport,
  onBulkToggleActive,
  onEditClass,
  onEditTeacher,
  onEditSubject,
  onInspectTeacher,
  onOpenTeacherAssignments,
  onOpenAddModal,
  onNavigate,
  onOpenStudentCardStudio,
}: {
  state: AppState;
  activeTab: MasterTab;
  onTabChange: (tab: MasterTab) => void;
  search: string;
  onSearch: (value: string) => void;
  onAdd: (type: Exclude<AddType, null>) => void;
  addType: AddType;
  form: typeof emptyMasterForm;
  setForm: (value: typeof emptyMasterForm) => void;
  onSave: (event: FormEvent) => void;
  onCancelAdd: () => void;
  onDelete: (kind: MasterTab, id: string) => void;
  onBulkDelete?: (kind: MasterTab, ids: string[]) => void;
  onBulkExport?: (kind: MasterTab, ids: string[]) => void;
  onBulkToggleActive?: (kind: MasterTab, ids: string[], nextActive: boolean) => void;
  onEditClass: (c: SchoolClass) => void;
  onEditTeacher: (t: Teacher) => void;
  onEditSubject: (s: Subject) => void;
  onInspectTeacher?: (t: Teacher) => void;
  onOpenTeacherAssignments?: (t: Teacher) => void;
  onOpenAddModal?: (kind: 'class' | 'teacher' | 'subject') => void;
  onNavigate?: (screen: ScreenId) => void;
  onOpenStudentCardStudio?: (studentIds: string[]) => void;
}) {
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [filterPreset, setFilterPreset] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkConfirmMode, setBulkConfirmMode] = useState<'delete' | 'toggle-active' | null>(null);
  const [bulkTargetActive, setBulkTargetActive] = useState<boolean>(true);
  const [submittingAdd, setSubmittingAdd] = useState<boolean>(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSubmittingAdd(false);
  }, [addType]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, search, filterPreset]);

  useEffect(() => {
    setFilterPreset('all');
    setSelectedIds([]);
    setBulkConfirmMode(null);
  }, [activeTab]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        bulkConfirmMode !== null ||
        document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 0
      ) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      const isInput =
        activeEl?.tagName === 'INPUT' ||
        activeEl?.tagName === 'TEXTAREA' ||
        activeEl?.tagName === 'SELECT' ||
        Boolean(activeEl?.isContentEditable);

      if (!isInput && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (!isInput && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'n' || e.key === 'N')) {
        if (activeTab === 'students') return;
        e.preventDefault();
        if (onOpenAddModal) {
          onOpenAddModal(activeTab === 'classes' ? 'class' : activeTab === 'teachers' ? 'teacher' : 'subject');
        } else {
          onAdd(activeTab === 'classes' ? 'class' : activeTab === 'teachers' ? 'teacher' : 'subject');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, bulkConfirmMode, onOpenAddModal, onAdd]);

  const activeClasses = useMemo(() => state.classes.filter((c) => c.isActive), [state.classes]);
  const activeTeachers = useMemo(() => state.teachers.filter((t) => t.isActive), [state.teachers]);
  const activeSubjects = useMemo(() => state.subjects.filter((s) => s.isActive), [state.subjects]);

  const {
    subjectMap,
    classReqCountMap,
    classReqJpMap,
    teacherReqJpMap,
    qualifiedTeachersBySubjectMap,
    totalAssignedJP,
  } = useMemo(() => {
    const sMap = new Map<string, Subject>();
    for (const s of state.subjects) sMap.set(s.id, s);

    const cCount = new Map<string, number>();
    const cJp = new Map<string, number>();
    const tJp = new Map<string, number>();
    let totalJp = 0;

    for (const r of state.requirements) {
      cCount.set(r.classId, (cCount.get(r.classId) ?? 0) + 1);
      cJp.set(r.classId, (cJp.get(r.classId) ?? 0) + r.requiredJP);
      tJp.set(r.teacherId, (tJp.get(r.teacherId) ?? 0) + r.requiredJP);
      totalJp += r.requiredJP;
    }

    const qMap = new Map<string, Teacher[]>();
    for (const t of activeTeachers) {
      for (const sid of t.subjectIds) {
        const list = qMap.get(sid);
        if (list) list.push(t);
        else qMap.set(sid, [t]);
      }
    }

    return {
      subjectMap: sMap,
      classReqCountMap: cCount,
      classReqJpMap: cJp,
      teacherReqJpMap: tJp,
      qualifiedTeachersBySubjectMap: qMap,
      totalAssignedJP: totalJp,
    };
  }, [state.subjects, state.requirements, activeTeachers]);

  const avgTeacherJP = activeTeachers.length > 0 ? (totalAssignedJP / activeTeachers.length).toFixed(1) : '0';
  const teacherClassRatio = activeClasses.length > 0 ? (activeTeachers.length / activeClasses.length).toFixed(1) : '0';
  const classesVII = useMemo(() => state.classes.filter((c) => c.level === 'VII').length, [state.classes]);
  const classesVIII = useMemo(() => state.classes.filter((c) => c.level === 'VIII').length, [state.classes]);
  const classesIX = useMemo(() => state.classes.filter((c) => c.level === 'IX').length, [state.classes]);
  const missingTeachersInSubjects = useMemo(
    () => state.subjects.filter((s) => (qualifiedTeachersBySubjectMap.get(s.id)?.length ?? 0) === 0).length,
    [state.subjects, qualifiedTeachersBySubjectMap]
  );
  const classesWithoutRequirements = useMemo(
    () => state.classes.filter((c) => (classReqCountMap.get(c.id) ?? 0) === 0).length,
    [state.classes, classReqCountMap]
  );

  const integrityScore = useMemo(() => {
    if (state.classes.length === 0 || state.teachers.length === 0 || state.subjects.length === 0) return 0;
    if (missingTeachersInSubjects === 0 && classesWithoutRequirements === 0) return 100;
    return Math.max(70, 100 - missingTeachersInSubjects * 6 - classesWithoutRequirements * 4);
  }, [state.classes, state.teachers, state.subjects, missingTeachersInSubjects, classesWithoutRequirements]);

  const filteredClasses = useMemo(() => {
    const q = search.toLowerCase();
    return state.classes.filter((item) => {
      const matchSearch = `${item.name} ${item.level}`.toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (filterPreset === 'active') return item.isActive;
      if (filterPreset === 'inactive') return !item.isActive;
      if (filterPreset === 'vii') return item.level === 'VII';
      if (filterPreset === 'viii') return item.level === 'VIII';
      if (filterPreset === 'ix') return item.level === 'IX';
      return true;
    });
  }, [state.classes, search, filterPreset]);

  const globalMaxJP =
    state.settings.maxWeeklyJP && state.settings.maxWeeklyJP > 0 ? state.settings.maxWeeklyJP : 24;
  const globalOptimalMin = Math.max(1, Math.round(globalMaxJP * 0.8));

  const filteredTeachers = useMemo(() => {
    const q = search.toLowerCase();
    return state.teachers.filter((item) => {
      const matchSearch = `${item.name} ${item.code} ${item.nip || ''} ${item.roleTitle || ''}`.toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (filterPreset === 'active') return item.isActive;
      if (filterPreset === 'inactive') return !item.isActive;

      const assignedJP = teacherReqJpMap.get(item.id) ?? 0;
      const maxJP = item.maxWeeklyJP && item.maxWeeklyJP > 0 ? item.maxWeeklyJP : globalMaxJP;
      const optimalMin = Math.max(1, Math.round(maxJP * 0.8));

      if (filterPreset === 'overload') return assignedJP > maxJP;
      if (filterPreset === 'optimal') return assignedJP >= optimalMin && assignedJP <= maxJP;
      if (filterPreset === 'zero') return assignedJP === 0;
      return true;
    });
  }, [state.teachers, teacherReqJpMap, search, filterPreset, globalMaxJP]);

  const filteredSubjects = useMemo(() => {
    const q = search.toLowerCase();
    return state.subjects.filter((item) => {
      const matchSearch = `${item.name} ${item.code}`.toLowerCase().includes(q);
      if (!matchSearch) return false;
      if (filterPreset === 'active') return item.isActive;
      if (filterPreset === 'inactive') return !item.isActive;

      const hasTeacher = (qualifiedTeachersBySubjectMap.get(item.id)?.length ?? 0) > 0;
      if (filterPreset === 'has-teacher') return hasTeacher;
      if (filterPreset === 'no-teacher') return !hasTeacher;
      return true;
    });
  }, [state.subjects, qualifiedTeachersBySubjectMap, search, filterPreset]);

  const currentList = activeTab === 'classes' ? filteredClasses : activeTab === 'teachers' ? filteredTeachers : filteredSubjects;
  const paginatedList = pageSize === 0 ? currentList : currentList.slice((page - 1) * pageSize, page * pageSize);

  const allTabIdsSet = useMemo(() => {
    if (activeTab === 'classes') return new Set(state.classes.map((c) => c.id));
    if (activeTab === 'teachers') return new Set(state.teachers.map((t) => t.id));
    return new Set(state.subjects.map((s) => s.id));
  }, [activeTab, state.classes, state.teachers, state.subjects]);

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => allTabIdsSet.has(id)),
    [selectedIds, allTabIdsSet]
  );
  const selectedSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);

  const pageIds = useMemo(() => paginatedList.map((item) => item.id), [paginatedList]);
  const selectedOnPageCount = useMemo(
    () => pageIds.filter((id) => selectedSet.has(id)).length,
    [pageIds, selectedSet]
  );
  const isAllPageSelected = pageIds.length > 0 && selectedOnPageCount === pageIds.length;
  const isSomePageSelected = selectedOnPageCount > 0 && selectedOnPageCount < pageIds.length;

  const selectedItemsMeta = useMemo(() => {
    if (validSelectedIds.length === 0) return [];
    const lookup = new Set(validSelectedIds);
    if (activeTab === 'classes') {
      return state.classes
        .filter((item) => lookup.has(item.id))
        .map((item) => ({
          id: item.id,
          label: `Kelas ${item.name} (${item.level})`,
          isActive: item.isActive,
        }));
    }
    if (activeTab === 'teachers') {
      return state.teachers
        .filter((item) => lookup.has(item.id))
        .map((item) => ({
          id: item.id,
          label: `${item.name} (${item.code})`,
          isActive: item.isActive,
        }));
    }
    return state.subjects
      .filter((item) => lookup.has(item.id))
      .map((item) => ({
        id: item.id,
        label: `${item.name} (${item.code})`,
        isActive: item.isActive,
      }));
  }, [activeTab, state.classes, state.teachers, state.subjects, validSelectedIds]);

  const activeSelectedCount = useMemo(
    () => selectedItemsMeta.filter((item) => item.isActive).length,
    [selectedItemsMeta]
  );
  const inactiveSelectedCount = selectedItemsMeta.length - activeSelectedCount;

  const toggleSelectOne = (id: string) => {
    setBulkConfirmMode(null);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleSelectPage = () => {
    setBulkConfirmMode(null);
    if (isAllPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const selectAllFiltered = () => {
    setBulkConfirmMode(null);
    setSelectedIds(currentList.map((item) => item.id));
  };

  const clearSelection = () => {
    setBulkConfirmMode(null);
    setSelectedIds([]);
  };

  const openBulkStatusConfirmModal = () => {
    setBulkTargetActive(inactiveSelectedCount > 0);
    setBulkConfirmMode('toggle-active');
  };

  const openBulkDeleteConfirmModal = () => {
    setBulkConfirmMode('delete');
  };

  const handleConfirmBulkDelete = () => {
    if (validSelectedIds.length === 0) return;
    onBulkDelete?.(activeTab, validSelectedIds);
    clearSelection();
  };

  const handleConfirmBulkToggleActive = () => {
    if (validSelectedIds.length === 0) return;
    onBulkToggleActive?.(activeTab, validSelectedIds, bulkTargetActive);
    clearSelection();
  };

  const tabEntityLabel = activeTab === 'classes' ? 'Kelas' : activeTab === 'teachers' ? 'Guru' : 'Mapel';
  const tabEntityLower = tabEntityLabel.toLowerCase();
  const previewItems = selectedItemsMeta.slice(0, 6);
  const remainingPreviewCount = Math.max(0, selectedItemsMeta.length - previewItems.length);

  return (
    <>
      <EditorialPageHeader
        kicker="BASIS DATA MASTER"
        title="Data Master Madrasah"
        subtitle="Kelola kelas, dewan guru, mata pelajaran, dan data siswa (Neon)."
        meta={
          <>
            <TelemetrySpecPill>
              T.A. {state.settings.academicYear} ({state.settings.semester})
            </TelemetrySpecPill>
            <TelemetrySpecPill>{activeClasses.length} Rombel</TelemetrySpecPill>
            <TelemetrySpecPill>{activeTeachers.length} Guru</TelemetrySpecPill>
            <TelemetrySpecPill showDot tone={integrityScore === 100 ? 'emerald' : 'amber'}>
              Kesiapan {integrityScore}%
            </TelemetrySpecPill>
          </>
        }
        overflowLabel={onNavigate ? 'Lainnya' : undefined}
        overflowActions={
          onNavigate
            ? [
                {
                  id: 'nav-workload',
                  label: 'Matriks Beban Guru',
                  description: 'Tinjau distribusi JP per pendidik',
                  icon: <Activity size={15} strokeWidth={1.5} />,
                  onClick: () => onNavigate('workload'),
                },
                {
                  id: 'nav-validation',
                  label: 'Validasi & Konflik',
                  description: 'Periksa kelengkapan dan kepatuhan data',
                  icon: <FileCheck2 size={15} strokeWidth={1.5} />,
                  onClick: () => onNavigate('validation'),
                },
                {
                  id: 'nav-cards',
                  label: 'Studio Kartu Sekolah',
                  description: 'Terbitkan Kartu Pelajar, Guru & Panitia',
                  icon: <GraduationCap size={15} strokeWidth={1.5} />,
                  onClick: () => onNavigate('cards'),
                },
              ]
            : undefined
        }
        primaryAction={
          activeTab === 'students'
            ? undefined
            : {
                label: `Tambah ${tabEntityLabel}`,
                icon: <Plus size={15} strokeWidth={1.5} />,
                shortcut: 'N',
                title: `Tambah ${tabEntityLabel} baru`,
                onClick: () =>
                  onOpenAddModal
                    ? onOpenAddModal(activeTab === 'classes' ? 'class' : activeTab === 'teachers' ? 'teacher' : 'subject')
                    : onAdd(activeTab === 'classes' ? 'class' : activeTab === 'teachers' ? 'teacher' : 'subject'),
              }
        }
      />

      <div className="stat-grid" role="region" aria-label="Ringkasan Statistik Master">
        <KpiMotionCard className="stat-card tone-teal" index={0}>
          <div className="stat-top">
            <span>Dewan Asatidz &amp; Guru</span>
            <div className="stat-icon" aria-hidden="true">
              <Users size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={activeTeachers.length} />
            </strong>
            <span className="stat-unit">/ {state.teachers.length} terdata</span>
          </div>
          <div className="stat-sub">
            Rata-rata {avgTeacherJP} JP/mgg · {teacherClassRatio}x rasio kelas (maks {globalMaxJP} JP)
          </div>
        </KpiMotionCard>

        <KpiMotionCard className="stat-card tone-sand" index={1}>
          <div className="stat-top">
            <span>Rombongan Belajar</span>
            <div className="stat-icon" aria-hidden="true">
              <GraduationCap size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={activeClasses.length} />
            </strong>
            <span className="stat-unit s5-tnum">Rombel · {totalAssignedJP} JP</span>
          </div>
          <div className="stat-sub s5-tnum">
            VII: {classesVII} · VIII: {classesVIII} · IX: {classesIX}
          </div>
        </KpiMotionCard>

        <KpiMotionCard className="stat-card tone-blue" index={2}>
          <div className="stat-top">
            <span>Struktur Kurikulum</span>
            <div className="stat-icon" aria-hidden="true">
              <BookOpen size={17} />
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={activeSubjects.length} />
            </strong>
            <span className="stat-unit">Mapel Aktif</span>
          </div>
          <div className="stat-sub s5-tnum">
            {missingTeachersInSubjects === 0
              ? 'Semua mata pelajaran terampu'
              : `${missingTeachersInSubjects} mapel belum ada guru`}
          </div>
        </KpiMotionCard>

        <KpiMotionCard className="stat-card tone-rose" index={3}>
          <div className="stat-top">
            <span>Integritas Basis Data</span>
            <div className="stat-icon" aria-hidden="true">
              {integrityScore === 100 ? <ShieldCheck size={17} /> : <AlertTriangle size={17} />}
            </div>
          </div>
          <div className="stat-value-row">
            <strong>
              <KpiAnimatedNumber value={integrityScore} suffix="%" />
            </strong>
            <span className="stat-unit">{integrityScore === 100 ? 'Valid' : 'Perlu Lengkapi'}</span>
          </div>
          <div className="stat-sub s5-tnum">
            {integrityScore === 100
              ? 'Validasi master terpenuhi'
              : `${missingTeachersInSubjects + classesWithoutRequirements} catatan kelengkapan`}
          </div>
        </KpiMotionCard>
      </div>

      <JewelSegmentedBar
        rightSlot={
          <ViewCounterCapsule className="s5-tabs-meta-strip" ariaLabel="Ringkasan data master">
            {activeTab === 'students' ? (
              <span>Database eksklusif Neon PostgreSQL</span>
            ) : (
              <>
                <strong>{currentList.length}</strong>
                <span>ditampilkan</span>
                <span className="s5-counter-divider" aria-hidden="true" />
                <span>
                  {activeTab === 'classes'
                    ? `${activeClasses.length} rombel aktif`
                    : activeTab === 'teachers'
                      ? `${activeTeachers.length} pendidik aktif`
                      : `${activeSubjects.length} mapel aktif`}
                </span>
              </>
            )}
          </ViewCounterCapsule>
        }
      >
        <JewelSegmentedControl<MasterTab>
          ariaLabel="Kategori Data Master"
          layoutId="masterTabPill"
          className="segmented-tabs"
          countClassName="tab-count"
          activeClassName="active"
          activeId={activeTab}
          onChange={onTabChange}
          items={[
            {
              id: 'classes',
              label: 'Kelas',
              icon: <GraduationCap size={15} className="master-tab-icon" />,
              count: state.classes.length,
            },
            {
              id: 'teachers',
              label: 'Dewan Guru',
              icon: <Users size={15} className="master-tab-icon" />,
              count: state.teachers.length,
            },
            {
              id: 'subjects',
              label: 'Mata Pelajaran',
              icon: <BookOpen size={15} className="master-tab-icon" />,
              count: state.subjects.length,
            },
            {
              id: 'students',
              label: 'Siswa (Neon)',
              icon: <Database size={15} className="master-tab-icon" />,
            },
          ]}
        />
      </JewelSegmentedBar>

      {activeTab === 'students' ? (
        <StudentNeonPanel
          classes={state.classes}
          academicYear={state.settings.academicYear}
          onOpenCardStudio={onOpenStudentCardStudio}
        />
      ) : (
      <>
      <Card className="master-data-card">
        <div className="master-unified-controls" role="region" aria-label="Filter dan Pencarian Data Master">
          <div className="master-unified-chips" role="group" aria-label="Filter Preset Data Master">
            <span className="master-filter-label">Filter:</span>
            <button
              type="button"
              aria-pressed={filterPreset === 'all'}
              className={`master-filter-chip s5-tnum ${filterPreset === 'all' ? 'active' : ''}`}
              onClick={() => setFilterPreset('all')}
            >
              Semua ({activeTab === 'classes' ? state.classes.length : activeTab === 'teachers' ? state.teachers.length : state.subjects.length})
            </button>
            <button
              type="button"
              aria-pressed={filterPreset === 'active'}
              className={`master-filter-chip ${filterPreset === 'active' ? 'active' : ''}`}
              onClick={() => setFilterPreset('active')}
            >
              Hanya Aktif
            </button>

            {activeTab === 'classes' && (
              <>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'vii'}
                  className={`master-filter-chip s5-tnum ${filterPreset === 'vii' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'vii' ? 'all' : 'vii')}
                >
                  Kelas VII ({classesVII})
                </button>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'viii'}
                  className={`master-filter-chip s5-tnum ${filterPreset === 'viii' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'viii' ? 'all' : 'viii')}
                >
                  Kelas VIII ({classesVIII})
                </button>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'ix'}
                  className={`master-filter-chip s5-tnum ${filterPreset === 'ix' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'ix' ? 'all' : 'ix')}
                >
                  Kelas IX ({classesIX})
                </button>
              </>
            )}

            {activeTab === 'teachers' && (
              <>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'optimal'}
                  className={`master-filter-chip s5-tnum ${filterPreset === 'optimal' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'optimal' ? 'all' : 'optimal')}
                >
                  Beban Optimal ({globalOptimalMin}–{globalMaxJP} JP)
                </button>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'overload'}
                  className={`master-filter-chip ${filterPreset === 'overload' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'overload' ? 'all' : 'overload')}
                >
                  Beban Berlebih (&gt; Batas Guru)
                </button>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'zero'}
                  className={`master-filter-chip s5-tnum ${filterPreset === 'zero' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'zero' ? 'all' : 'zero')}
                >
                  Belum Ada JP (0 JP)
                </button>
              </>
            )}

            {activeTab === 'subjects' && (
              <>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'has-teacher'}
                  className={`master-filter-chip ${filterPreset === 'has-teacher' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'has-teacher' ? 'all' : 'has-teacher')}
                >
                  Ada Guru Pengampu
                </button>
                <button
                  type="button"
                  aria-pressed={filterPreset === 'no-teacher'}
                  className={`master-filter-chip s5-tnum ${filterPreset === 'no-teacher' ? 'active' : ''}`}
                  onClick={() => setFilterPreset(filterPreset === 'no-teacher' ? 'all' : 'no-teacher')}
                >
                  Belum Ada Guru ({missingTeachersInSubjects})
                </button>
              </>
            )}
          </div>

          <div className="master-unified-search">
            <ExpandableSearchBar
              value={search}
              onChange={onSearch}
              inputRef={searchInputRef}
              ariaLabel="Cari data master madrasah"
              placeholder={`Cari ${activeTab === 'classes' ? 'nama kelas' : activeTab === 'teachers' ? 'guru / NIP / kode' : 'mata pelajaran'}…`}
              enableSlashShortcut
              fullWidthWhenExpanded
            />
          </div>
        </div>

        {addType && (
          <form
            className="inline-create-form"
            onSubmit={(e) => {
              if (submittingAdd) {
                e.preventDefault();
                return;
              }
              setSubmittingAdd(true);
              onSave(e);
              window.setTimeout(() => setSubmittingAdd(false), 450);
            }}
          >
            <div className="inline-create-title">
              <div className="inline-create-icon" aria-hidden="true"><Plus size={17} /></div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                <strong>Tambah {addType === 'class' ? 'Kelas Baru' : addType === 'teacher' ? 'Guru Baru' : 'Mapel Baru'}</strong>
                <button
                  type="button"
                  className="s5-master-db-badge"
                  data-s5-tooltip="Data disimpan terpusat ke database Neon PostgreSQL."
                  aria-label="Informasi penyimpanan database Neon PostgreSQL"
                  onClick={(e) => {
                    if (document.activeElement === e.currentTarget) e.currentTarget.blur();
                    else e.currentTarget.focus();
                  }}
                >
                  <Database size={12} aria-hidden="true" />
                  <span>Database Neon</span>
                </button>
              </div>
              <button className="icon-button" type="button" onClick={onCancelAdd} aria-label="Tutup form tambah">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="form-grid-two">
              <div className="field-group">
                <label htmlFor="master-add-name">{addType === 'class' ? 'Nama Kelas' : addType === 'teacher' ? 'Nama Guru' : 'Nama Mapel'}</label>
                <input id="master-add-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Masukkan nama..." />
              </div>
              {addType === 'class' ? (
                <div className="field-group">
                  <label htmlFor="master-add-level">Tingkat</label>
                  <select id="master-add-level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                    <option>VII</option><option>VIII</option><option>IX</option>
                  </select>
                </div>
              ) : (
                <div className="field-group">
                  <label htmlFor="master-add-code">Kode</label>
                  <input id="master-add-code" className="s5-tnum" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Contoh: T-10 atau MAT" />
                </div>
              )}
            </div>

            {addType === 'teacher' && (
              <>
                <div className="form-grid-two">
                  <div className="field-group">
                    <label htmlFor="master-add-role">Jabatan Guru (Isi Manual / Rekomendasi)</label>
                    <input
                      id="master-add-role"
                      value={form.roleTitle}
                      onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                      placeholder="Misal: Waka Kurikulum, Guru Mapel, Guru BK..."
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                      {COMMON_TEACHER_POSITIONS.slice(0, 7).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          aria-pressed={form.roleTitle === pos}
                          onClick={() => setForm({ ...form, roleTitle: pos })}
                          className={`s5-inline-chip ${form.roleTitle === pos ? 'is-active' : ''}`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="field-group">
                    <label htmlFor="master-add-nip">NIP / NPK / NUPTK</label>
                    <input
                      id="master-add-nip"
                      className="s5-tnum"
                      value={form.nip}
                      onChange={(e) => setForm({ ...form, nip: e.target.value })}
                      placeholder="Contoh: 19820514 200801 1 005 atau tanda (-)"
                    />
                    <small>Dicantumkan di bawah nama guru pada seluruh berkas resmi.</small>
                  </div>
                </div>

                <div className="field-group">
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#0B2923', marginBottom: '4px', display: 'block' }}>
                    Identitas &amp; Profil Avatar Madrasah
                  </span>
                  <TeacherGenderToggle
                    value={form.gender}
                    onChange={(gender) => setForm({ ...form, gender })}
                  />
                </div>

                <div className="field-group">
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#0B2923', marginBottom: '4px', display: 'block' }}>
                    Kualifikasi Mapel yang Diampu
                  </span>
                  <div className="qualification-check-grid">
                    {state.subjects.map((sub) => (
                      <label key={sub.id} className={`qualification-check ${form.selectedSubjectIds.includes(sub.id) ? 'checked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={form.selectedSubjectIds.includes(sub.id)}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              selectedSubjectIds: e.target.checked
                                ? [...form.selectedSubjectIds, sub.id]
                                : form.selectedSubjectIds.filter((id) => id !== sub.id),
                            })
                          }
                        />
                        <span className="tiny-subject-dot" aria-hidden="true" style={{ background: sub.color }} />
                        {sub.name}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="field-group narrow-field">
                  <label htmlFor="master-add-maxjp">Batas Maksimum Mengajar (JP/minggu)</label>
                  <input id="master-add-maxjp" className="s5-tnum" type="number" min="1" max="80" value={form.maxWeeklyJP} onChange={(e) => setForm({ ...form, maxWeeklyJP: e.target.value })} />
                </div>
              </>
            )}
            <div className="inline-form-actions">
              <Button variant="secondary" onClick={onCancelAdd} disabled={submittingAdd}>Batal</Button>
              <Button type="submit" icon={Save} disabled={submittingAdd}>
                {submittingAdd ? 'Menyimpan…' : 'Simpan'}
              </Button>
            </div>
          </form>
        )}

        {activeTab === 'classes' && paginatedList.length > 0 && (
          <div className="data-table-wrap" data-lenis-prevent-horizontal="true">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="s5-checkbox-col">
                    <label className="s5-checkbox-label" title={isAllPageSelected ? 'Batal pilih halaman ini' : 'Pilih semua di halaman ini'}>
                      <input
                        type="checkbox"
                        className="s5-checkbox-input"
                        checked={isAllPageSelected}
                        onChange={toggleSelectPage}
                        aria-label="Pilih semua kelas di halaman ini"
                      />
                      <span className={`s5-checkbox-box ${isSomePageSelected ? 'indeterminate' : ''}`}>
                        {isAllPageSelected ? <Check size={12} strokeWidth={3} /> : isSomePageSelected ? <Minus size={12} strokeWidth={3} /> : null}
                      </span>
                    </label>
                  </th>
                  <th scope="col">Rombongan Belajar</th>
                  <th scope="col">Tingkat</th>
                  <th scope="col">Alokasi Kebutuhan JP</th>
                  <th scope="col">Status</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {(paginatedList as SchoolClass[]).map((c) => {
                  const reqCount = classReqCountMap.get(c.id) ?? 0;
                  const total = classReqJpMap.get(c.id) ?? 0;
                  const lvlClass = c.level.toLowerCase() as 'vii' | 'viii' | 'ix';
                  const isSelected = selectedSet.has(c.id);
                  return (
                    <tr key={c.id} className={isSelected ? 's5-row-selected' : undefined}>
                      <td className="s5-checkbox-col">
                        <label className="s5-checkbox-label" onClick={(e) => e.stopPropagation()} title={`Pilih Kelas ${c.name}`}>
                          <input
                            type="checkbox"
                            className="s5-checkbox-input"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(c.id)}
                            aria-label={`Pilih Kelas ${c.name}`}
                          />
                          <span className="s5-checkbox-box">
                            {isSelected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                          </span>
                        </label>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <GraduationCap size={16} aria-hidden="true" style={{ color: '#0e5f47', flexShrink: 0 }} />
                          <strong style={{ color: '#0e2b24', fontSize: '13px' }}>Kelas {c.name}</strong>
                        </div>
                      </td>
                      <td>
                        <span className={`class-level-badge ${lvlClass || 'vii'}`}>
                          {c.level}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <strong className="s5-tnum" style={{ color: '#0e2e26' }}>{total} JP</strong>
                          <span className="s5-tnum" style={{ fontSize: '12px', color: '#526861' }}>({reqCount} mapel)</span>
                        </div>
                      </td>
                      <td>
                        <StatusPill status={c.isActive ? 'success' : 'neutral'}>
                          {c.isActive ? 'Aktif' : 'Nonaktif'}
                        </StatusPill>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <TableRowActions
                          ariaLabel={`Opsi Kelas ${c.name}`}
                          primary={{
                            label: 'Edit',
                            icon: <Edit2 size={13} strokeWidth={1.75} />,
                            iconOnly: true,
                            onClick: () => onEditClass(c),
                            title: 'Edit data kelas',
                          }}
                          items={[
                            {
                              id: 'delete-class',
                              label: 'Hapus Kelas',
                              icon: <Trash2 size={13} />,
                              tone: 'danger',
                              onClick: () => onDelete('classes', c.id),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'teachers' && paginatedList.length > 0 && (
          <div className="data-table-wrap" data-lenis-prevent-horizontal="true">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="s5-checkbox-col">
                    <label className="s5-checkbox-label" title={isAllPageSelected ? 'Batal pilih halaman ini' : 'Pilih semua di halaman ini'}>
                      <input
                        type="checkbox"
                        className="s5-checkbox-input"
                        checked={isAllPageSelected}
                        onChange={toggleSelectPage}
                        aria-label="Pilih semua guru di halaman ini"
                      />
                      <span className={`s5-checkbox-box ${isSomePageSelected ? 'indeterminate' : ''}`}>
                        {isAllPageSelected ? <Check size={12} strokeWidth={3} /> : isSomePageSelected ? <Minus size={12} strokeWidth={3} /> : null}
                      </span>
                    </label>
                  </th>
                  <th scope="col">Dewan Asatidz &amp; Guru</th>
                  <th scope="col">Jabatan</th>
                  <th scope="col">Kode</th>
                  <th scope="col">Kualifikasi Mapel</th>
                  <th scope="col">Beban Jam Mengajar (JP)</th>
                  <th scope="col">Status</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {(paginatedList as Teacher[]).map((t) => {
                  const totalAssignedJP = teacherReqJpMap.get(t.id) ?? 0;
                  const maxJP = t.maxWeeklyJP && t.maxWeeklyJP > 0 ? t.maxWeeklyJP : globalMaxJP;
                  const pct = Math.round((totalAssignedJP / maxJP) * 100);
                  const isOverload = totalAssignedJP > maxJP;
                  const optimalMin = Math.max(1, Math.round(maxJP * 0.8));
                  const isOptimal = totalAssignedJP >= optimalMin && totalAssignedJP <= maxJP;
                  const roleVariant = getRoleBadgeVariant(t.roleTitle);
                  const isSelected = selectedSet.has(t.id);

                  return (
                    <tr key={t.id} className={isSelected ? 's5-row-selected' : undefined}>
                      <td className="s5-checkbox-col">
                        <label className="s5-checkbox-label" onClick={(e) => e.stopPropagation()} title={`Pilih ${t.name}`}>
                          <input
                            type="checkbox"
                            className="s5-checkbox-input"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(t.id)}
                            aria-label={`Pilih ${t.name}`}
                          />
                          <span className="s5-checkbox-box">
                            {isSelected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                          </span>
                        </label>
                      </td>
                      <td>
                        <div className="teacher-avatar-cell">
                          <MadrasahTeacherAvatar teacher={t} size={42} showStatusDot={true} />
                          <div className="teacher-meta-col">
                            <strong className="teacher-name-text">{t.name}</strong>
                            <span className="teacher-nip-text s5-tnum">
                              {t.nip ? `NIP. ${t.nip}` : `Kode ${t.code}`}
                              {(t.unavailableSlots?.length ?? 0) > 0
                                ? ` · ${t.unavailableSlots!.length} slot berhalangan`
                                : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`prestige-role-tag ${roleVariant}`}>
                          {t.roleTitle || 'Guru Mapel'}
                        </span>
                      </td>
                      <td><span className="code-pill s5-tnum">{t.code}</span></td>
                      <td>
                        <div className="tag-list">
                          {t.subjectIds.slice(0, 3).map((sid) => {
                            const sub = subjectMap.get(sid);
                            return sub ? (
                              <span key={sid} className="subject-tag s5-tnum" title={sub.name}>
                                <i aria-hidden="true" style={{ background: sub.color }} />
                                {sub.code}
                              </span>
                            ) : null;
                          })}
                          {t.subjectIds.length > 3 && (
                            <span
                              className="subject-tag-more s5-tnum"
                              title={t.subjectIds
                                .slice(3)
                                .map((sid) => subjectMap.get(sid)?.name)
                                .filter(Boolean)
                                .join(', ')}
                            >
                              +{t.subjectIds.length - 3}
                            </span>
                          )}
                          {t.subjectIds.length === 0 && (
                            <span style={{ fontSize: '12px', color: '#526861', fontStyle: 'italic' }}>
                              Belum diatur
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div
                          className="prestige-workload-cell"
                          role={onNavigate ? 'button' : undefined}
                          tabIndex={onNavigate ? 0 : undefined}
                          aria-label={onNavigate ? `Analisis beban kerja ${t.name}: ${totalAssignedJP} dari ${maxJP} JP` : undefined}
                          onClick={() => onNavigate && onNavigate('workload')}
                          onKeyDown={(e) => {
                            if (onNavigate && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              onNavigate('workload');
                            }
                          }}
                          title={onNavigate ? 'Klik untuk analisis beban kerja mengajar' : undefined}
                        >
                          <div className="workload-gauge-top">
                            <span className="workload-jp-val s5-tnum" style={{ color: isOverload ? '#9E2A21' : '#14382f' }}>
                              <strong>{totalAssignedJP}</strong>/{maxJP}{' '}
                              <small style={{ color: '#526861', fontSize: '12px' }}>JP</small>
                            </span>
                            <span className={`workload-pct-badge s5-tnum ${isOverload ? 'overload' : isOptimal ? 'optimal' : 'normal'}`}>
                              {pct}%
                            </span>
                          </div>
                          <div className="workload-gauge-bar">
                            <div
                              className="workload-gauge-fill"
                              style={{
                                width: `${Math.min(100, pct)}%`,
                                background: isOverload ? '#dc2626' : isOptimal ? '#166534' : '#1f6a5b',
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td>
                        <StatusPill status={t.isActive ? 'success' : 'neutral'}>
                          {t.isActive ? 'Aktif' : 'Nonaktif'}
                        </StatusPill>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <TableRowActions
                          ariaLabel={`Opsi ${t.name}`}
                          primary={{
                            label: 'Inspeksi',
                            icon: <Pencil size={13} strokeWidth={1.75} />,
                            iconOnly: true,
                            onClick: () => (onInspectTeacher ? onInspectTeacher(t) : onEditTeacher(t)),
                            title: 'Lihat rincian data & jadwal guru',
                          }}
                          items={[
                            ...(onOpenTeacherAssignments
                              ? [
                                  {
                                    id: 'assignments',
                                    label: 'Penugasan & Dokumen',
                                    icon: <Award size={13} />,
                                    onClick: () => onOpenTeacherAssignments(t),
                                  },
                                ]
                              : []),
                            {
                              id: 'edit-teacher',
                              label: 'Edit Data Lengkap',
                              icon: <Edit2 size={13} />,
                              onClick: () => onEditTeacher(t),
                            },
                            ...(onNavigate
                              ? [
                                  {
                                    id: 'workload',
                                    label: 'Analisis Beban JP',
                                    icon: <LayoutGrid size={13} />,
                                    onClick: () => onNavigate('workload'),
                                  },
                                ]
                              : []),
                            {
                              id: 'delete-teacher',
                              label: 'Hapus Guru',
                              icon: <Trash2 size={13} />,
                              tone: 'danger',
                              onClick: () => onDelete('teachers', t.id),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'subjects' && paginatedList.length > 0 && (
          <div className="data-table-wrap" data-lenis-prevent-horizontal="true">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="s5-checkbox-col">
                    <label className="s5-checkbox-label" title={isAllPageSelected ? 'Batal pilih halaman ini' : 'Pilih semua di halaman ini'}>
                      <input
                        type="checkbox"
                        className="s5-checkbox-input"
                        checked={isAllPageSelected}
                        onChange={toggleSelectPage}
                        aria-label="Pilih semua mapel di halaman ini"
                      />
                      <span className={`s5-checkbox-box ${isSomePageSelected ? 'indeterminate' : ''}`}>
                        {isAllPageSelected ? <Check size={12} strokeWidth={3} /> : isSomePageSelected ? <Minus size={12} strokeWidth={3} /> : null}
                      </span>
                    </label>
                  </th>
                  <th scope="col">Mata Pelajaran</th>
                  <th scope="col">Kode</th>
                  <th scope="col">Guru Pengampu Berkualifikasi</th>
                  <th scope="col">Status</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {(paginatedList as Subject[]).map((s) => {
                  const teachers = qualifiedTeachersBySubjectMap.get(s.id) ?? [];
                  const isSelected = selectedSet.has(s.id);
                  return (
                    <tr key={s.id} className={isSelected ? 's5-row-selected' : undefined}>
                      <td className="s5-checkbox-col">
                        <label className="s5-checkbox-label" onClick={(e) => e.stopPropagation()} title={`Pilih ${s.name}`}>
                          <input
                            type="checkbox"
                            className="s5-checkbox-input"
                            checked={isSelected}
                            onChange={() => toggleSelectOne(s.id)}
                            aria-label={`Pilih ${s.name}`}
                          />
                          <span className="s5-checkbox-box">
                            {isSelected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                          </span>
                        </label>
                      </td>
                      <td>
                        <div className="subject-jewel-cell">
                          <span className="subject-jewel-swatch" aria-hidden="true" style={{ background: s.color }} />
                          <div style={{ minWidth: 0 }}>
                            <strong className="subject-jewel-name">{s.name}</strong>
                            {(s.specialRoom || s.preferredBlockJP) && (
                              <div className="s5-tnum" style={{ fontSize: '12px', color: '#526861', marginTop: '1px' }}>
                                {[
                                  s.specialRoom ? s.specialRoom : null,
                                  s.preferredBlockJP ? `Blok ${s.preferredBlockJP} JP` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td><span className="code-pill s5-tnum">{s.code}</span></td>
                      <td>
                        <span
                          className="s5-tnum"
                          style={{
                            fontSize: '12px',
                            fontWeight: 600,
                            color: teachers.length > 0 ? '#16483f' : '#854D0E',
                          }}
                          title={teachers.map((t) => t.name).join(', ') || 'Belum ada guru yang mengampu mapel ini'}
                        >
                          {teachers.length > 0 ? `${teachers.length} Guru Pengampu` : 'Belum Ada Guru'}
                        </span>
                      </td>
                      <td>
                        <StatusPill status={s.isActive ? 'success' : 'neutral'}>
                          {s.isActive ? 'Aktif' : 'Nonaktif'}
                        </StatusPill>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <TableRowActions
                          ariaLabel={`Opsi ${s.name}`}
                          primary={{
                            label: 'Edit',
                            icon: <Edit2 size={13} strokeWidth={1.75} />,
                            iconOnly: true,
                            onClick: () => onEditSubject(s),
                            title: 'Edit mata pelajaran',
                          }}
                          items={[
                            {
                              id: 'delete-subject',
                              label: 'Hapus Mapel',
                              icon: <Trash2 size={13} />,
                              tone: 'danger',
                              onClick: () => onDelete('subjects', s.id),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {paginatedList.length === 0 && (
          <div className="master-empty-state" role="status" aria-live="polite">
            <svg className="master-empty-illustration" viewBox="0 0 160 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <rect x="25" y="15" width="110" height="90" rx="8" fill="#f0f7f3" stroke="#bce0ce" strokeWidth="1.5" />
              <path d="M40 35H120M40 50H100M40 65H110M40 80H80" stroke="#a3c9b7" strokeWidth="2" strokeLinecap="round" />
              <circle cx="108" cy="78" r="18" fill="#ffffff" stroke="#16a34a" strokeWidth="2" />
              <path d="M121 91L135 105" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" />
              <path d="M102 78L106 82L115 73" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <polygon points="80,10 83,16 90,16 85,20 87,26 80,22 73,26 75,20 70,16 77,16" fill="#f1cf68" />
            </svg>
            <h3 className="master-empty-title">
              {search || filterPreset !== 'all'
                ? 'Tidak Ada Data yang Cocok'
                : `Belum Ada Data ${activeTab === 'classes' ? 'Kelas' : activeTab === 'teachers' ? 'Guru' : 'Mapel'}`}
            </h3>
            <p className="master-empty-desc">
              {search || filterPreset !== 'all'
                ? `Pencarian "${search}" atau filter yang diterapkan tidak menemukan entitas ${activeTab === 'classes' ? 'kelas' : activeTab === 'teachers' ? 'guru' : 'mapel'}.`
                : `Mulai dengan menambahkan data master ${activeTab === 'classes' ? 'kelas' : activeTab === 'teachers' ? 'guru' : 'mapel'} pertama untuk madrasah Anda.`}
            </p>
            {search || filterPreset !== 'all' ? (
              <button
                type="button"
                className="master-empty-reset-btn"
                onClick={() => {
                  onSearch('');
                  setFilterPreset('all');
                }}
              >
                <RotateCcw size={14} />
                <span>Reset Filter &amp; Pencarian</span>
              </button>
            ) : (
              <Button
                icon={Plus}
                onClick={() =>
                  onOpenAddModal
                    ? onOpenAddModal(activeTab === 'classes' ? 'class' : activeTab === 'teachers' ? 'teacher' : 'subject')
                    : onAdd(activeTab === 'classes' ? 'class' : activeTab === 'teachers' ? 'teacher' : 'subject')
                }
              >
                Tambah {activeTab === 'classes' ? 'Kelas' : activeTab === 'teachers' ? 'Guru' : 'Mapel'}
              </Button>
            )}
          </div>
        )}

        {currentList.length > 0 && (
          <UnifiedPagination
            totalItems={currentList.length}
            page={page}
            pageSize={pageSize}
            pageSizeOptions={[10, 20, 25, 50]}
            allowShowAll
            itemLabel={activeTab === 'classes' ? 'rombel' : activeTab === 'teachers' ? 'guru' : 'mapel'}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </Card>

      {validSelectedIds.length > 0 && (
        <div className="s5-bulk-floating-bar" role="region" aria-label="Toolbar Tindakan Massal Data Master">
          <div className="s5-bulk-selection-meta">
            <span className="s5-bulk-count-badge s5-tnum">{validSelectedIds.length}</span>
            <span className="s5-bulk-label">{tabEntityLabel} Terpilih</span>
            {currentList.length > validSelectedIds.length && (
              <button
                type="button"
                className="s5-bulk-select-all-link"
                onClick={selectAllFiltered}
              >
                Pilih Semua ({currentList.length})
              </button>
            )}
          </div>

          <div className="s5-bulk-divider" aria-hidden="true" />

          <div className="s5-bulk-actions">
            {onBulkToggleActive && (
              <button
                type="button"
                className="s5-bulk-btn status"
                onClick={openBulkStatusConfirmModal}
                title={`Ubah status aktif ${validSelectedIds.length} ${tabEntityLabel} terpilih`}
              >
                <ToggleRight size={14} />
                <span>Ubah Status Aktif</span>
              </button>
            )}
            {onBulkExport && (
              <button
                type="button"
                className="s5-bulk-btn export"
                onClick={() => onBulkExport(activeTab, validSelectedIds)}
                title={`Ekspor ${validSelectedIds.length} ${tabEntityLabel} terpilih ke CSV`}
              >
                <Download size={14} />
                <span>Ekspor CSV Terpilih</span>
              </button>
            )}
            {onBulkDelete && (
              <button
                type="button"
                className="s5-bulk-btn danger"
                onClick={openBulkDeleteConfirmModal}
                title={`Hapus ${validSelectedIds.length} ${tabEntityLabel} terpilih`}
              >
                <Trash2 size={14} />
                <span>Hapus Terpilih</span>
              </button>
            )}
          </div>

          <button
            type="button"
            className="s5-bulk-close"
            onClick={clearSelection}
            title="Batalkan semua pilihan"
            aria-label="Batalkan pilihan"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {validSelectedIds.length > 0 && bulkConfirmMode === 'delete' && (
        <Modal
          title={`Konfirmasi Hapus ${validSelectedIds.length} ${tabEntityLabel} Terpilih`}
          subtitle="Tindakan penghapusan massal ini permanen dan membersihkan relasi terkait."
          icon={AlertTriangle}
          onClose={() => setBulkConfirmMode(null)}
        >
          <div className="s5-bulk-confirm-body">
            <div className="s5-bulk-confirm-callout is-danger" role="alert">
              <div className="s5-bulk-confirm-callout-icon" aria-hidden="true">
                <AlertTriangle size={16} />
              </div>
              <div className="s5-bulk-confirm-callout-copy">
                <strong>
                  Anda akan menghapus {validSelectedIds.length} data {tabEntityLower} secara permanen.
                </strong>
                <p>
                  {activeTab === 'classes'
                    ? 'Seluruh alokasi kebutuhan JP dan penempatan jadwal (draf maupun terbit) milik kelas terpilih akan ikut dibersihkan otomatis.'
                    : activeTab === 'teachers'
                    ? 'Seluruh alokasi kebutuhan JP dan slot mengajar (draf maupun terbit) milik guru terpilih akan ikut dibersihkan otomatis.'
                    : 'Kualifikasi mata pelajaran pada profil guru, alokasi kebutuhan JP, dan slot jadwal terkait akan ikut dibersihkan otomatis.'}
                </p>
              </div>
            </div>

            <div className="s5-bulk-confirm-preview">
              <span className="s5-bulk-confirm-preview-title">
                Pratinjau Data yang Akan Dihapus ({selectedItemsMeta.length})
              </span>
              <div className="s5-bulk-confirm-chips">
                {previewItems.map((item) => (
                  <span key={item.id} className="s5-bulk-confirm-chip">
                    <span
                      className={`s5-bulk-confirm-dot ${item.isActive ? '' : 'is-inactive'}`.trim()}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                ))}
                {remainingPreviewCount > 0 && (
                  <span className="s5-bulk-confirm-chip is-more">+{remainingPreviewCount} lainnya</span>
                )}
              </div>
            </div>

            <div className="modal-actions">
              <Button variant="quiet" onClick={() => setBulkConfirmMode(null)}>
                Batal
              </Button>
              <Button variant="danger" icon={Trash2} onClick={handleConfirmBulkDelete}>
                Ya, Hapus {validSelectedIds.length} {tabEntityLabel}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {validSelectedIds.length > 0 && bulkConfirmMode === 'toggle-active' && (
        <Modal
          title={`Konfirmasi Ubah Status Aktif (${validSelectedIds.length} ${tabEntityLabel})`}
          subtitle="Tentukan status keaktifan baru sebelum diterapkan secara massal."
          icon={ToggleRight}
          onClose={() => setBulkConfirmMode(null)}
        >
          <div className="s5-bulk-confirm-body">
            <div className="s5-bulk-confirm-target-block">
              <div className="s5-bulk-confirm-target-head">
                <span>Pilih Status Baru</span>
                <span className="s5-bulk-confirm-state-summary">
                  Saat ini: {activeSelectedCount} aktif · {inactiveSelectedCount} nonaktif
                </span>
              </div>
              <JewelSegmentedControl
                ariaLabel="Pilih status aktif massal"
                layoutId="masterBulkStatusPill"
                roleMode="radiogroup"
                size="sm"
                fullWidth
                activeId={bulkTargetActive ? 'activate' : 'deactivate'}
                onChange={(val) => setBulkTargetActive(val === 'activate')}
                items={[
                  {
                    id: 'activate',
                    label: 'Aktifkan Terpilih',
                    icon: <CheckCircle2 size={14} />,
                  },
                  {
                    id: 'deactivate',
                    label: 'Nonaktifkan Terpilih',
                    icon: <XCircle size={14} />,
                  },
                ]}
              />
            </div>

            <div
              className={`s5-bulk-confirm-callout ${bulkTargetActive ? '' : 'is-warning'}`.trim()}
              role="note"
            >
              <div className="s5-bulk-confirm-callout-icon" aria-hidden="true">
                {bulkTargetActive ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
              </div>
              <div className="s5-bulk-confirm-callout-copy">
                <strong>
                  {bulkTargetActive
                    ? `Aktifkan ${validSelectedIds.length} ${tabEntityLower} terpilih?`
                    : `Nonaktifkan ${validSelectedIds.length} ${tabEntityLower} terpilih?`}
                </strong>
                <p>
                  {bulkTargetActive
                    ? `Data ${tabEntityLower} yang diaktifkan kembali tersedia dalam alokasi kebutuhan JP dan penyusunan jadwal otomatis.`
                    : `Data ${tabEntityLower} nonaktif tidak akan diikutsertakan dalam penyusunan jadwal baru maupun perhitungan target aktif.`}
                </p>
              </div>
            </div>

            <div className="s5-bulk-confirm-preview">
              <span className="s5-bulk-confirm-preview-title">
                Daftar {tabEntityLabel} Terdampak ({selectedItemsMeta.length})
              </span>
              <div className="s5-bulk-confirm-chips">
                {previewItems.map((item) => (
                  <span key={item.id} className="s5-bulk-confirm-chip">
                    <span
                      className={`s5-bulk-confirm-dot ${item.isActive ? '' : 'is-inactive'}`.trim()}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                ))}
                {remainingPreviewCount > 0 && (
                  <span className="s5-bulk-confirm-chip is-more">+{remainingPreviewCount} lainnya</span>
                )}
              </div>
            </div>

            <div className="modal-actions">
              <Button variant="quiet" onClick={() => setBulkConfirmMode(null)}>
                Batal
              </Button>
              <Button
                variant={bulkTargetActive ? 'primary' : 'danger'}
                icon={bulkTargetActive ? CheckCircle2 : XCircle}
                onClick={handleConfirmBulkToggleActive}
              >
                Ya, {bulkTargetActive ? 'Aktifkan' : 'Nonaktifkan'} {validSelectedIds.length} {tabEntityLabel}
              </Button>
            </div>
          </div>
        </Modal>
      )}
      </>
      )}
    </>
  );
}
