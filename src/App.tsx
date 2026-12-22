import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCog,
  CalendarDays,
  Clock,
  Database,
  FolderArchive,
  History,
  Home,
  IdCard,
  Info,
  ListChecks,
  Search,
  Settings2,
  ShieldCheck,
  UserCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Toaster, toast as sonnerToast } from 'sonner';
import type {
  AppState,
  Day,
  GenerateResult,
  GeneratorStatus,
  Requirement,
  ScheduleEntry,
  ScheduleVersion,
  SchoolClass,
  Subject,
  Teacher,
} from './domain/types';
import { buildTimeSlots, teachingPeriodsForDay } from './domain/time';
import { createDemoState } from './domain/seed';
import { generateSchedule } from './domain/generator';
import {
  buildScheduleFingerprint,
  validateMasterData,
  validateSchedule,
} from './domain/validator';
import {
  buildScheduleLookupIndex,
  evaluateSinglePlacementO1,
  getValidSwapTargets,
} from './domain/swapValidator';
import { exportScheduleXLSX } from './utils/scheduleXlsxExport';
import {
  buildBackupEnvelope,
  migrateAppStateSchema,
  parseBackupFileDetailed,
  validateAppStateStructure,
  type BackupParseResult,
} from './storage/db';
import {
  diffWorkspaceDomains,
  extractWorkspaceSlice,
  fetchWorkspaceFromNeon,
  isTestRuntime,
  pushWorkspaceSliceToNeon,
  pushWorkspaceToNeon,
  type WorkspaceSliceName,
} from './storage/neonSync';
import type { EntityEditTarget } from './components/EntityEditModal';
import type { InspectorTarget } from './components/InspectorSlideDrawer';
import { SlotEditorModal } from './components/SlotEditorModal';
import { NeonConflictModal } from './components/NeonConflictModal';
import { detectTeacherGender } from './components/MadrasahTeacherAvatar';
import { SovereignSidebar, type SovereignSidebarGroup } from './components/SovereignSidebar';
import { MotionPageTransition } from './components/KpiMotion';
import { useLenis } from './components/scroll/LenisProvider';
import { SakalaSplashScreen } from './components/SakalaSplashScreen';
import { LazyRouteErrorBoundary } from './components/LazyRouteErrorBoundary';
import { lazyWithRetry } from './utils/lazyWithRetry';
import {
  ModalSuspenseFallback,
  NeonSyncStatusBanner,
  RouteContentSkeleton,
} from './components/ShellFeedback';

const WorkloadDashboard = lazyWithRetry(() =>
  import('./components/WorkloadDashboard').then((m) => ({ default: m.WorkloadDashboard })),
);
const AttendanceScreen = lazyWithRetry(() =>
  import('./components/AttendanceScreen').then((m) => ({ default: m.AttendanceScreen })),
);
const PersuratanWorkspace = lazyWithRetry(() =>
  import('./components/persuratan/PersuratanWorkspace').then((m) => ({ default: m.PersuratanWorkspace })),
);
const SchoolCardsScreen = lazyWithRetry(() =>
  import('./components/cards/SchoolCardsScreen').then((m) => ({ default: m.SchoolCardsScreen })),
);
const SettingsScreen = lazyWithRetry(() =>
  import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
);
const QuickValidationModal = lazyWithRetry(() =>
  import('./components/QuickValidationModal').then((m) => ({ default: m.QuickValidationModal })),
);
const SchedulePdfExportModal = lazyWithRetry(() =>
  import('./components/SchedulePdfExportModal').then((m) => ({ default: m.SchedulePdfExportModal })),
);
const EntityEditModal = lazyWithRetry(() =>
  import('./components/EntityEditModal').then((m) => ({ default: m.EntityEditModal })),
);
const CommandPaletteModal = lazyWithRetry(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })),
);
const TimeMachineDrawer = lazyWithRetry(() =>
  import('./components/TimeMachineDrawer').then((m) => ({ default: m.TimeMachineDrawer })),
);
const InspectorSlideDrawer = lazyWithRetry(() =>
  import('./components/InspectorSlideDrawer').then((m) => ({ default: m.InspectorSlideDrawer })),
);
const TeacherAssignmentDrawer = lazyWithRetry(() =>
  import('./components/TeacherAssignmentDrawer').then((m) => ({ default: m.TeacherAssignmentDrawer })),
);
import { AppConfirmationModals } from './components/AppConfirmationModals';
import {
  LoadingScreen,
  emptyMasterForm,
  getClass,
  getEntry,
  getSubject,
  getTeacher,
  titleForScreen,
  type AddType,
  type EditSlotContext,
  type MasterTab,
  type ScreenId,
  type ToastData,
} from './components/ScreenPrimitives';
import { OperatorOverviewScreen } from './screens/OperatorOverviewScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { GeneratorScreen } from './screens/GeneratorScreen';
import { MasterScreen } from './screens/MasterScreen';
import { RequirementsScreen } from './screens/RequirementsScreen';
import { ValidationScreen } from './screens/ValidationScreen';
import { HistoryAndBackupScreen } from './screens/HistoryAndBackupScreen';
import type { PersuratanLaunchRequest } from './domain/persuratan/types';
import { buildSkTeachingLaunchPayload } from './domain/persuratan/assignments/teacherIntegration';
import { createSnapshot } from './storage/snapshotEngine';
import { getPersonalOperatorIdentity } from './utils/personalIdentity';

export {
  OperatorOverviewScreen,
  ScheduleScreen,
  GeneratorScreen,
  MasterScreen,
  RequirementsScreen,
  ValidationScreen,
  HistoryAndBackupScreen,
};

const DatabaseIcon: LucideIcon = Database;

interface NavGroup {
  sectionTitle: string;
  items: Array<{ id: ScreenId; label: string; icon: LucideIcon }>;
}

const navGroups: NavGroup[] = [
  {
    sectionTitle: 'PERENCANAAN & MASTER',
    items: [
      { id: 'overview', label: 'Beranda', icon: Home },
      { id: 'master', label: 'Data Master', icon: DatabaseIcon },
      { id: 'requirements', label: 'Kebutuhan & Alokasi', icon: ListChecks },
      { id: 'generator', label: 'Penyusun Jadwal', icon: CalendarCog },
    ],
  },
  {
    sectionTitle: 'OPERASIONAL & VALIDASI',
    items: [
      { id: 'schedule', label: 'Jadwal Pelajaran', icon: CalendarDays },
      { id: 'validation', label: 'Validasi & Konflik', icon: ShieldCheck },
      { id: 'workload', label: 'Beban Guru', icon: BarChart3 },
      { id: 'attendance', label: 'Presensi Guru', icon: UserCheck },
    ],
  },
  {
    sectionTitle: 'TATA NASKAH & SISTEM',
    items: [
      { id: 'persuratan', label: 'Persuratan & Arsip', icon: FolderArchive },
      { id: 'cards', label: 'Kartu Sekolah', icon: IdCard },
      { id: 'history', label: 'Riwayat & Backup', icon: History },
      { id: 'settings', label: 'Pengaturan', icon: Settings2 },
    ],
  },
];

function downloadTextFile(text: string, fileName: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
function csvCell(value: string) { return `"${value.replaceAll('"', '""')}"`; }

export default function App() {
  const [workspace, setWorkspace] = useState<AppState | null>(null);
  const [ready, setReady] = useState(false);
  const [showIntroSplash, setShowIntroSplash] = useState<boolean>(false);
  const handleIntroSplashDone = useCallback(() => {
    try {
      window.sessionStorage.setItem('sakala_intro_seen', '1');
    } catch {
      // ignore storage restriction
    }
    setShowIntroSplash(false);
  }, []);
  useEffect(() => {
    if (!ready || !showIntroSplash || typeof window === 'undefined') return;
    const failsafe = window.setTimeout(handleIntroSplashDone, 1200);
    return () => window.clearTimeout(failsafe);
  }, [ready, showIntroSplash, handleIntroSplashDone]);
  const [screen, setScreen] = useState<ScreenId>('overview');
  const { scrollToTop, resize: resizeLenis } = useLenis();
  const prevScreenRef = useRef<ScreenId>(screen);
  useEffect(() => {
    if (prevScreenRef.current === screen) return;
    prevScreenRef.current = screen;
    scrollToTop(true);
    if (typeof window !== 'undefined') {
      const raf = window.requestAnimationFrame(() => resizeLenis());
      return () => window.cancelAnimationFrame(raf);
    }
  }, [screen, scrollToTop, resizeLenis]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [masterTab, setMasterTab] = useState<MasterTab>('classes');
  const [settingsTab, setSettingsTab] = useState<'time' | 'general' | 'ai'>('time');
  const [addType, setAddType] = useState<AddType>(null);
  const [masterForm, setMasterForm] = useState(emptyMasterForm);
  const [masterSearch, setMasterSearch] = useState('');
  const [editingSlot, setEditingSlot] = useState<EditSlotContext | null>(null);
  const [editingSubject, setEditingSubject] = useState('');
  const [editingTeacher, setEditingTeacher] = useState('');
  const [customTeacherName, setCustomTeacherName] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [highlightedSlot, setHighlightedSlot] = useState<{ classId: string; day: Day; jpNo: number } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatorNodesProgress, setGeneratorNodesProgress] = useState(0);
  const generatorWorkerRef = useRef<Worker | null>(null);
  const [lastGeneratorResult, setLastGeneratorResult] = useState<{ status: GeneratorStatus; message: string; nodes: number } | null>(null);
  const [expandedIssue, setExpandedIssue] = useState<string | null>(null);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [persuratanDirty, setPersuratanDirty] = useState(false);
  const [attendanceDirty, setAttendanceDirty] = useState(false);
  const [persuratanDirtySource, setPersuratanDirtySource] = useState<'intake' | 'studio' | null>(null);
  const [pendingNavScreen, setPendingNavScreen] = useState<ScreenId | null>(null);
  const settingsSaveRef = useRef<(() => void) | null>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Quick Validation Modal state
  const [quickValidationOpen, setQuickValidationOpen] = useState(false);

  // PDF Export Modal state
  const [pdfExportOpen, setPdfExportOpen] = useState(false);

  // Entity Edit / Create Modal state
  const [entityModalTarget, setEntityModalTarget] = useState<EntityEditTarget | null>(null);

  // Undo last schedule change
  const [lastMoveHistory, setLastMoveHistory] = useState<{ entries: ScheduleEntry[]; description: string } | null>(null);

  // V5 Sovereign States
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isTimeMachineOpen, setIsTimeMachineOpen] = useState(false);
  const [inspectorTarget, setInspectorTarget] = useState<InspectorTarget | null>(null);
  const [teacherAssignmentTargetId, setTeacherAssignmentTargetId] = useState<string | null>(null);
  const [persuratanLaunch, setPersuratanLaunch] = useState<PersuratanLaunchRequest | null>(null);
  const [cardPreselectedStudentIds, setCardPreselectedStudentIds] = useState<string[]>([]);
  const [pendingBackupRestore, setPendingBackupRestore] = useState<{
    fileName: string;
    result: BackupParseResult;
  } | null>(null);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [pendingMasterDelete, setPendingMasterDelete] = useState<{
    kind: MasterTab;
    id: string;
    label: string;
  } | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [neonConflict, setNeonConflict] = useState<{
    slice?: WorkspaceSliceName;
    serverUpdatedAt: string | null;
    expectedUpdatedAt: string | null;
  } | null>(null);
  const [neonConflictBusy, setNeonConflictBusy] = useState(false);

  // Global Command Palette listener: Ctrl/Cmd+Shift+P everywhere, Ctrl/Cmd+K outside inputs & Document Studio S04
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isShiftP = (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p';
      if (isShiftP) {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      const tag = target?.tagName;
      const isTextControl =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable) ||
        Boolean(target?.closest('[data-doc-editor="true"]'));

      if (isTextControl) return;

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (
          !e.defaultPrevented &&
          document.querySelectorAll('[role="dialog"][aria-modal="true"]').length === 0
        ) {
          setSidebarOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [sidebarOpen]);

  useEffect(() => {
    return () => {
      if (generatorWorkerRef.current) {
        generatorWorkerRef.current.terminate();
        generatorWorkerRef.current = null;
      }
    };
  }, []);

  const skipNextNeonPushRef = useRef(false);
  const neonSyncTimerRef = useRef<number | null>(null);
  const lastKnownNeonUpdatedAtRef = useRef<string | null>(null);
  const lastKnownSliceUpdatedAtRef = useRef<Partial<Record<WorkspaceSliceName, string | null>>>({});
  const lastSyncedWorkspaceRef = useRef<AppState | null>(null);
  const neonWriteQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const neonConflictRef = useRef(false);
  neonConflictRef.current = Boolean(neonConflict);

  useEffect(() => {
    const hasUnsavedWork =
      settingsDirty ||
      persuratanDirty ||
      attendanceDirty ||
      Boolean(editingSlot) ||
      Boolean(neonConflict);
    if (!hasUnsavedWork) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [settingsDirty, persuratanDirty, attendanceDirty, editingSlot, neonConflict]);

  useEffect(() => {
    let mounted = true;
    const applyHydratedState = (nextState: AppState) => {
      const normalized: AppState = {
        ...nextState,
        settings: {
          ...nextState.settings,
          databaseMode: 'neon',
          cloudSyncEnabled: true,
        },
      };
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.figmaPremium = normalized.settings.figmaPremiumEnabled
          ? 'active'
          : 'inactive';
      }
      lastSyncedWorkspaceRef.current = normalized;
      setWorkspace(normalized);
      setSelectedClass(normalized.classes.find((item) => item.isActive)?.id ?? '');
      setReady(true);
    };

    if (isTestRuntime()) {
      const demo = createDemoState();
      applyHydratedState(demo);
      return () => {
        mounted = false;
      };
    }

    (async () => {
      const remote = await fetchWorkspaceFromNeon();
      if (!mounted) return;

      if (!remote || !remote.configured || remote.error) {
        const fallback = createDemoState();
        setStorageError(
          remote?.error ??
            'Koneksi database Neon PostgreSQL belum aktif di server. Data sementara berjalan di memori.'
        );
        applyHydratedState(fallback);
        return;
      }

      if (remote.exists && remote.state) {
        try {
          validateAppStateStructure(remote.state);
          const { state: migratedRemote } = migrateAppStateSchema(remote.state);
          skipNextNeonPushRef.current = true;
          lastKnownNeonUpdatedAtRef.current = remote.updatedAt ?? null;
          lastKnownSliceUpdatedAtRef.current = remote.sliceUpdatedAt ?? {};
          setNeonConflict(null);
          setStorageError(null);
          applyHydratedState(migratedRemote);
          return;
        } catch {
          const fallback = createDemoState();
          setStorageError(
            'Payload workspace dari Neon PostgreSQL tidak valid. Menampilkan dataset awal di memori.'
          );
          applyHydratedState(fallback);
          return;
        }
      }

      const initial = createDemoState();
      skipNextNeonPushRef.current = true;
      applyHydratedState(initial);
      const seedSave = await pushWorkspaceToNeon(initial, { syncSlices: true });
      if (!mounted) return;
      if (!seedSave || !seedSave.ok) {
        setStorageError(
          seedSave?.error ?? 'Gagal menginisialisasi workspace awal pada database Neon PostgreSQL.'
        );
      } else {
        lastKnownNeonUpdatedAtRef.current = seedSave.updatedAt ?? null;
        lastKnownSliceUpdatedAtRef.current = seedSave.sliceUpdatedAt ?? {};
        setNeonConflict(null);
        setStorageError(null);
      }
    })();

    return () => {
      mounted = false;
      if (neonSyncTimerRef.current !== null) {
        window.clearTimeout(neonSyncTimerRef.current);
      }
    };
  }, []);

  const syncStateToNeon = useCallback(
    (nextState: AppState, forceFull = false) => {
      const runSync = async () => {
        const diff = diffWorkspaceDomains(lastSyncedWorkspaceRef.current, nextState);
        if (!forceFull && !diff.coreChanged && !diff.attendanceChanged && !diff.persuratanChanged) {
          lastSyncedWorkspaceRef.current = nextState;
          return { ok: true, configured: true } as const;
        }

        if (!forceFull && !diff.coreChanged && diff.attendanceChanged && !diff.persuratanChanged) {
          const expectedAt = lastKnownSliceUpdatedAtRef.current.attendance ?? null;
          const res = await pushWorkspaceSliceToNeon(
            'attendance',
            extractWorkspaceSlice(nextState, 'attendance'),
            { expectedUpdatedAt: expectedAt },
          );
          if (res?.ok && res.updatedAt) {
            lastKnownSliceUpdatedAtRef.current = {
              ...lastKnownSliceUpdatedAtRef.current,
              attendance: res.updatedAt,
            };
            lastSyncedWorkspaceRef.current = nextState;
          }
          return { ...res, slice: 'attendance' as WorkspaceSliceName, expectedAt };
        }

        if (!forceFull && !diff.coreChanged && diff.persuratanChanged && !diff.attendanceChanged) {
          const expectedAt = lastKnownSliceUpdatedAtRef.current.persuratan ?? null;
          const res = await pushWorkspaceSliceToNeon(
            'persuratan',
            extractWorkspaceSlice(nextState, 'persuratan'),
            { expectedUpdatedAt: expectedAt },
          );
          if (res?.ok && res.updatedAt) {
            lastKnownSliceUpdatedAtRef.current = {
              ...lastKnownSliceUpdatedAtRef.current,
              persuratan: res.updatedAt,
            };
            lastSyncedWorkspaceRef.current = nextState;
          }
          return { ...res, slice: 'persuratan' as WorkspaceSliceName, expectedAt };
        }

        const expectedAt = lastKnownNeonUpdatedAtRef.current;
        const syncSlices = forceFull || diff.attendanceChanged || diff.persuratanChanged;
        const res = await pushWorkspaceToNeon(nextState, {
          expectedUpdatedAt: expectedAt,
          syncSlices,
        });
        if (res?.ok) {
          if (res.updatedAt) {
            lastKnownNeonUpdatedAtRef.current = res.updatedAt;
          }
          if (res.sliceUpdatedAt) {
            lastKnownSliceUpdatedAtRef.current = {
              ...lastKnownSliceUpdatedAtRef.current,
              ...res.sliceUpdatedAt,
            };
          }
          lastSyncedWorkspaceRef.current = nextState;
        }
        return { ...res, expectedAt };
      };
      const queued = neonWriteQueueRef.current.then(runSync, runSync);
      neonWriteQueueRef.current = queued.catch(() => undefined);
      return queued;
    },
    [],
  );

  useEffect(() => {
    if (!ready || !workspace) return;

    if (typeof document !== 'undefined') {
      document.documentElement.dataset.figmaPremium = workspace.settings.figmaPremiumEnabled
        ? 'active'
        : 'inactive';
    }

    if (isTestRuntime()) return;

    if (skipNextNeonPushRef.current) {
      skipNextNeonPushRef.current = false;
      return;
    }

    if (neonConflictRef.current) return;

    if (neonSyncTimerRef.current !== null) {
      window.clearTimeout(neonSyncTimerRef.current);
    }
    neonSyncTimerRef.current = window.setTimeout(async () => {
      neonSyncTimerRef.current = null;
      if (neonConflictRef.current) return;
      const res = await syncStateToNeon(workspace);
      if ('conflict' in res && res.conflict) {
        const msg =
          res.error ??
          'Konflik revisi database Neon terdeteksi. Muat data terbaru atau timpa secara eksplisit.';
        setNeonConflict({
          slice: 'slice' in res ? res.slice : undefined,
          serverUpdatedAt: res.serverUpdatedAt ?? null,
          expectedUpdatedAt: res.expectedAt ?? null,
        });
        setStorageError(msg);
        sonnerToast.warning('Konflik revisi database Neon terdeteksi. Pilih tindakan sinkronisasi.');
        return;
      }
      if (!res || !res.ok) {
        const msg =
          ('error' in res ? res.error : undefined) ??
          'Gagal menyimpan perubahan ke database Neon PostgreSQL. Segera ekspor backup sebelum menutup.';
        setStorageError(msg);
        sonnerToast.warning('Koneksi database Neon PostgreSQL bermasalah. Segera ekspor backup JSON.');
      } else {
        setNeonConflict(null);
        setStorageError(null);
      }
    }, 650);
  }, [workspace, ready, syncStateToNeon]);

  const notify = useCallback((message: string, kind: ToastData['kind'] = 'success') => {
    if (kind === 'error') {
      sonnerToast.error(message);
    } else if (kind === 'warning') {
      sonnerToast.warning(message);
    } else if (kind === 'info') {
      sonnerToast.info(message);
    } else {
      sonnerToast.success(message);
    }
  }, []);

  const retrySaveWorkspace = useCallback(() => {
    if (!workspace) return;
    if (isTestRuntime()) {
      setStorageError(null);
      notify('Koneksi database Neon PostgreSQL berhasil dipulihkan.', 'success');
      return;
    }
    void syncStateToNeon(workspace, true).then((res) => {
      if ('conflict' in res && res.conflict) {
        const msg =
          res.error ??
          'Konflik revisi database Neon terdeteksi. Muat data terbaru atau timpa secara eksplisit.';
        setNeonConflict({
          slice: 'slice' in res ? res.slice : undefined,
          serverUpdatedAt: res.serverUpdatedAt ?? null,
          expectedUpdatedAt: res.expectedAt ?? null,
        });
        setStorageError(msg);
        notify('Konflik revisi Neon terdeteksi. Pilih resolusi pada dialog yang muncul.', 'warning');
        return;
      }
      if (res && res.ok) {
        setNeonConflict(null);
        setStorageError(null);
        notify('Data berhasil disinkronkan ke database Neon PostgreSQL.', 'success');
      } else {
        const msg =
          ('error' in res ? res.error : undefined) ??
          'Database Neon PostgreSQL masih gagal diakses. Segera ekspor backup sebelum menutup.';
        setStorageError(msg);
        notify('Database Neon PostgreSQL masih gagal diakses. Segera ekspor backup.', 'warning');
      }
    });
  }, [workspace, notify, syncStateToNeon]);

  const updateWorkspace = useCallback((updater: (current: AppState) => AppState, markCustom = false) => {
    setWorkspace((current) => {
      if (!current) return current;
      const updated = updater(current);
      return markCustom ? { ...updated, dataMode: 'custom' } : updated;
    });
  }, []);

  const persistWorkspaceNow = useCallback(
    async (nextState: AppState) => {
      const normalized: AppState = {
        ...nextState,
        settings: {
          ...nextState.settings,
          databaseMode: 'neon',
          cloudSyncEnabled: true,
        },
      };
      if (isTestRuntime()) {
        setStorageError(null);
        setWorkspace(normalized);
        return;
      }
      if (neonSyncTimerRef.current !== null) {
        window.clearTimeout(neonSyncTimerRef.current);
        neonSyncTimerRef.current = null;
      }
      skipNextNeonPushRef.current = true;
      const res = await syncStateToNeon(normalized);
      if ('conflict' in res && res.conflict) {
        skipNextNeonPushRef.current = false;
        const msg =
          res.error ??
          'Konflik revisi database Neon terdeteksi. Muat data terbaru atau timpa secara eksplisit.';
        setNeonConflict({
          slice: 'slice' in res ? res.slice : undefined,
          serverUpdatedAt: res.serverUpdatedAt ?? null,
          expectedUpdatedAt: res.expectedAt ?? null,
        });
        setStorageError(msg);
        throw new Error(msg);
      }
      if (!res || !res.ok) {
        skipNextNeonPushRef.current = false;
        const msg =
          ('error' in res ? res.error : undefined) ??
          'Database Neon PostgreSQL gagal diakses. Segera ekspor backup sebelum menutup.';
        setStorageError(msg);
        throw new Error(msg);
      }
      setNeonConflict(null);
      setStorageError(null);
      setWorkspace(normalized);
    },
    [syncStateToNeon],
  );

  const handleResolveNeonConflictReload = useCallback(async () => {
    if (isTestRuntime()) return;
    setNeonConflictBusy(true);
    try {
      const remote = await fetchWorkspaceFromNeon();
      if (!remote || !remote.configured || remote.error || !remote.exists || !remote.state) {
        notify(
          remote?.error ?? 'Gagal memuat data terbaru dari database Neon PostgreSQL.',
          'error',
        );
        return;
      }
      validateAppStateStructure(remote.state);
      const { state: migratedRemote } = migrateAppStateSchema(remote.state);
      const normalized: AppState = {
        ...migratedRemote,
        settings: {
          ...migratedRemote.settings,
          databaseMode: 'neon',
          cloudSyncEnabled: true,
        },
      };
      skipNextNeonPushRef.current = true;
      lastKnownNeonUpdatedAtRef.current = remote.updatedAt ?? null;
      lastKnownSliceUpdatedAtRef.current = remote.sliceUpdatedAt ?? {};
      lastSyncedWorkspaceRef.current = normalized;
      setNeonConflict(null);
      setStorageError(null);
      setWorkspace(normalized);
      setSettingsDirty(false);
      setPersuratanDirty(false);
      setAttendanceDirty(false);
      setEditingSlot(null);
      notify('Data terbaru dari database Neon berhasil dimuat ke tab ini.', 'success');
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Gagal memvalidasi data terbaru dari Neon.',
        'error',
      );
    } finally {
      setNeonConflictBusy(false);
    }
  }, [notify]);

  const handleResolveNeonConflictOverwrite = useCallback(async () => {
    if (!workspace || isTestRuntime()) return;
    setNeonConflictBusy(true);
    try {
      const conflictSlice = neonConflict?.slice;
      if (conflictSlice) {
        const res = await pushWorkspaceSliceToNeon(
          conflictSlice,
          extractWorkspaceSlice(workspace, conflictSlice),
          { forceOverwrite: true },
        );
        if (!res || !res.ok) {
          notify(res?.error ?? 'Gagal menimpa data domain di database Neon PostgreSQL.', 'error');
          return;
        }
        if (res.updatedAt) {
          lastKnownSliceUpdatedAtRef.current = {
            ...lastKnownSliceUpdatedAtRef.current,
            [conflictSlice]: res.updatedAt,
          };
        }
        lastSyncedWorkspaceRef.current = workspace;
        setNeonConflict(null);
        setStorageError(null);
        notify('Data tab ini berhasil disimpan dan menjadi revisi terbaru di Neon.', 'success');
        return;
      }

      const res = await pushWorkspaceToNeon(workspace, { forceOverwrite: true, syncSlices: true });
      if (!res || !res.ok) {
        notify(res?.error ?? 'Gagal menimpa data di database Neon PostgreSQL.', 'error');
        return;
      }
      if (res.updatedAt) {
        lastKnownNeonUpdatedAtRef.current = res.updatedAt;
      }
      if (res.sliceUpdatedAt) {
        lastKnownSliceUpdatedAtRef.current = {
          ...lastKnownSliceUpdatedAtRef.current,
          ...res.sliceUpdatedAt,
        };
      }
      lastSyncedWorkspaceRef.current = workspace;
      setNeonConflict(null);
      setStorageError(null);
      notify('Data tab ini berhasil disimpan dan menjadi revisi terbaru di Neon.', 'success');
    } finally {
      setNeonConflictBusy(false);
    }
  }, [workspace, neonConflict, notify]);

  const currentEntries = useMemo(
    () => workspace?.draft ?? workspace?.activeSchedule ?? [],
    [workspace],
  );
  const report = useMemo(() => (workspace ? validateSchedule(workspace, currentEntries, { strictCoverage: true, includeSoftWarnings: true }) : null), [workspace, currentEntries]);
  const masterIssues = useMemo(() => (workspace ? validateMasterData(workspace) : []), [workspace]);
  const activeClassCount = workspace?.classes.filter((item) => item.isActive).length ?? 0;
  const occupiedSlots = currentEntries.length;
  const totalWeeklyCapacity = workspace
    ? workspace.settings.activeDays.reduce((sum, day) => sum + teachingPeriodsForDay(workspace.slots, day).length, 0) * activeClassCount
    : 0;
  const subjectCounts = workspace?.subjects.filter((item) => item.isActive).length ?? 0;
  const activeTeachersCount = workspace?.teachers.filter((item) => item.isActive).length ?? 0;
  const readiness =
    workspace && activeClassCount > 0 && activeTeachersCount > 0 && subjectCounts > 0 && workspace.requirements.length > 0
      ? Math.max(0, Math.min(100, Math.round(100 - masterIssues.filter((item) => item.severity === 'error').length * 12 - (report?.hardErrorCount ?? 0) * 2)))
      : 0;

  const applyNavigation = useCallback((next: ScreenId) => {
    setScreen(next);
    setSidebarOpen(false);
    setAddType(null);
    if (next !== 'schedule') {
      setHighlightedSlot(null);
    }
  }, []);

  const navigate = (next: ScreenId) => {
    if (screen === 'settings' && settingsDirty && next !== 'settings') {
      setPendingNavScreen(next);
      return;
    }
    if (screen === 'persuratan' && persuratanDirty && next !== 'persuratan') {
      setPendingNavScreen(next);
      return;
    }
    if (screen === 'attendance' && attendanceDirty && next !== 'attendance') {
      setPendingNavScreen(next);
      return;
    }
    applyNavigation(next);
  };

  const launchPersuratan = useCallback(
    (request: PersuratanLaunchRequest) => {
      setPersuratanLaunch(request);
      if (screen !== 'persuratan') {
        if ((screen === 'settings' && settingsDirty) || (screen === 'attendance' && attendanceDirty)) {
          setPendingNavScreen('persuratan');
          return;
        }
        applyNavigation('persuratan');
      }
    },
    [screen, settingsDirty, attendanceDirty, applyNavigation]
  );

  const handleLaunchTeachingSk = useCallback(
    (scheduleVersionId?: string | null) => {
      if (!workspace) return;
      try {
        const req = buildSkTeachingLaunchPayload(workspace, {
          scheduleVersionId: scheduleVersionId ?? null,
        });
        launchPersuratan(req);
      } catch (err) {
        notify(
          err instanceof Error
            ? err.message
            : 'SK Mengajar hanya dapat dibuat dari Jadwal Terbit Resmi terverifikasi.',
          'warning'
        );
      }
    },
    [workspace, launchPersuratan, notify]
  );

  const handlePeriodConfig = (changes: Partial<AppState['settings']>) => {
    updateWorkspace((current) => {
      const settings: AppState['settings'] = {
        ...current.settings,
        ...changes,
        databaseMode: 'neon',
        cloudSyncEnabled: true,
        figmaPremiumEnabled: false,
      };
      return { ...current, settings, slots: buildTimeSlots(settings) };
    }, true);
    setSettingsSaved(true);
    setSettingsDirty(false);
    notify('Struktur waktu, pengaturan sistem, dan Neon PostgreSQL diperbarui.', 'success');
  };

  const handleApplyWeeklyLimitToAllTeachers = (limit: number) => {
    const safeLimit = Math.max(1, Math.min(80, Math.round(limit)));
    updateWorkspace((current) => ({
      ...current,
      settings: { ...current.settings, maxWeeklyJP: safeLimit },
      teachers: current.teachers.map((t) => ({ ...t, maxWeeklyJP: safeLimit })),
    }), true);
    setSettingsSaved(true);
    setSettingsDirty(false);
    notify(`Batas maksimal ${safeLimit} JP/minggu diterapkan ke pengaturan & seluruh dewan guru.`, 'success');
  };

  // Primary Action: Buat Jadwal in 1-Click (runs in dedicated Web Worker when available)
  const handleGenerate = (options?: { seed?: number; overrideLimit?: number; stayOnGenerator?: boolean }) => {
    if (!workspace) return;
    if (generatorWorkerRef.current) {
      generatorWorkerRef.current.terminate();
      generatorWorkerRef.current = null;
    }

    const seed =
      typeof options?.seed === 'number' && Number.isFinite(options.seed)
        ? (options.seed >>> 0)
        : ((Date.now() ^ Math.floor(Math.random() * 0xffff)) >>> 0);

    setIsGenerating(true);
    setGeneratorNodesProgress(0);
    setLastGeneratorResult({ status: 'RUNNING', message: 'Menyiapkan aturan jadwal dan menyusun kombinasi optimal…', nodes: 0 });

    const applyGenerateResult = (result: GenerateResult) => {
      setLastGeneratorResult({ status: result.status, message: result.message, nodes: result.nodes });
      setGeneratorNodesProgress(result.nodes);
      setIsGenerating(false);

      if (result.status === 'SUCCESS' && result.candidate) {
        createSnapshot(workspace, 'Jadwal Baru Berhasil Disusun', 'auto').catch(console.error);
        updateWorkspace((current) => ({
          ...current,
          candidates: [result.candidate!, ...current.candidates.filter((item) => item.seed !== result.candidate!.seed)].slice(0, 6),
          draft: result.candidate!.entries,
          dataMode: 'custom',
        }));
        notify('Jadwal berhasil disusun dan bebas seluruh bentrok wajib.', 'success');
        if (!options?.stayOnGenerator) {
          setScreen('schedule');
        }
      } else if (result.status !== 'CANCELLED') {
        notify(result.message, result.status === 'INVALID_INPUT' ? 'warning' : 'error');
        if (result.status === 'INVALID_INPUT' && screen !== 'generator') {
          setQuickValidationOpen(true);
        }
      }
    };

    if (typeof Worker !== 'undefined') {
      try {
        const worker = new Worker(new URL('./domain/generator.worker.ts', import.meta.url), { type: 'module' });
        generatorWorkerRef.current = worker;
        worker.onmessage = (
          event: MessageEvent<{ type: 'progress'; nodes: number } | { type: 'result'; result: GenerateResult }>,
        ) => {
          if (event.data.type === 'progress') {
            setGeneratorNodesProgress(event.data.nodes);
          } else if (event.data.type === 'result') {
            worker.terminate();
            if (generatorWorkerRef.current === worker) generatorWorkerRef.current = null;
            applyGenerateResult(event.data.result);
          }
        };
        worker.onerror = () => {
          worker.terminate();
          if (generatorWorkerRef.current === worker) generatorWorkerRef.current = null;
          const fallbackResult = generateSchedule(workspace, seed, { overrideLimit: options?.overrideLimit });
          applyGenerateResult(fallbackResult);
        };
        worker.postMessage({ state: workspace, seed, overrideLimit: options?.overrideLimit });
        return;
      } catch {
        // Graceful fallback to main thread timer if worker fails to instantiate
      }
    }

    window.setTimeout(() => {
      const result = generateSchedule(workspace, seed, { overrideLimit: options?.overrideLimit });
      applyGenerateResult(result);
    }, 60);
  };

  const handleCancelGenerate = () => {
    if (generatorWorkerRef.current) {
      generatorWorkerRef.current.terminate();
      generatorWorkerRef.current = null;
    }
    setIsGenerating(false);
    setLastGeneratorResult((prev) => ({
      status: 'CANCELLED',
      message: 'Penyusunan jadwal dibatalkan oleh operator.',
      nodes: generatorNodesProgress || prev?.nodes || 0,
    }));
    notify('Penyusunan jadwal dihentikan.', 'info');
  };

  const handleDeleteCandidate = (candidateId: string) => {
    if (!workspace) return;
    updateWorkspace((current) => ({
      ...current,
      candidates: current.candidates.filter((item) => item.id !== candidateId),
    }), true);
    notify('Kandidat jadwal dihapus dari riwayat.', 'info');
  };

  const chooseCandidate = (candidateId: string) => {
    if (!workspace) return;
    const candidate = workspace.candidates.find((item) => item.id === candidateId);
    if (!candidate) return;
    const check = validateSchedule(workspace, candidate.entries, { strictCoverage: true, includeSoftWarnings: true });
    if (!check.valid) {
      notify('Kandidat tidak lolos validasi terbaru; tidak diterapkan.', 'error');
      return;
    }
    updateWorkspace((current) => ({ ...current, draft: candidate.entries, dataMode: 'custom' }));
    notify('Kandidat diterapkan sebagai draft. Jadwal aktif belum berubah.', 'success');
    setScreen('schedule');
  };

  // Drag and Drop / Click-to-Swap Placement with Deterministic O(1) Anti-Clash Guard
  const handleDropSlot = (source: { classId: string; day: Day; jpNo: number }, target: { day: Day; jpNo: number }) => {
    if (!workspace) return;
    if (source.day === target.day && source.jpNo === target.jpNo) return;

    const currentList = workspace.draft ?? workspace.activeSchedule ?? [];
    const lookupIndex = buildScheduleLookupIndex(workspace, currentList);
    const sourceEntry = lookupIndex.entryByClassDayJp.get(`${source.classId}|${source.day}|${source.jpNo}`);
    if (!sourceEntry) return;

    const targets = getValidSwapTargets(workspace, currentList, source, lookupIndex);
    const evaluation = targets.get(`${source.classId}|${target.day}|${target.jpNo}`);

    if (!evaluation || !evaluation.valid) {
      const fallbackBlocked = !lookupIndex.activeTeachingSlotKeys.has(`${target.day}|${target.jpNo}`);
      notify(
        evaluation?.reason ??
          (fallbackBlocked
            ? `Tidak dapat dipindahkan: Target ${target.day} JP ${target.jpNo} bukan slot KBM aktif.`
            : 'Perpindahan tidak memenuhi aturan wajib jadwal.'),
        'error',
      );
      return;
    }

    const targetEntry = lookupIndex.entryByClassDayJp.get(`${source.classId}|${target.day}|${target.jpNo}`);

    if (targetEntry) {
      setLastMoveHistory({
        entries: [...currentList],
        description: `Menukar pelajaran ${source.day} JP ${source.jpNo} dan ${target.day} JP ${target.jpNo}`,
      });
      const updated = currentList.map((e) => {
        if (e.id === sourceEntry.id) return { ...e, day: target.day, jpNo: target.jpNo };
        if (e.id === targetEntry.id) return { ...e, day: source.day, jpNo: source.jpNo };
        return e;
      });
      updateWorkspace((current) => ({ ...current, draft: updated }), true);
      notify(`Pelajaran ditukar ke ${target.day} JP ${target.jpNo}. Tersimpan.`, 'success');
      return;
    }

    setLastMoveHistory({
      entries: [...currentList],
      description: `Memindahkan pelajaran ke ${target.day} JP ${target.jpNo}`,
    });
    const updated = currentList.map((e) => (e.id === sourceEntry.id ? { ...e, day: target.day, jpNo: target.jpNo } : e));
    updateWorkspace((current) => ({ ...current, draft: updated }), true);
    notify(`Pelajaran dipindahkan ke ${target.day} JP ${target.jpNo}. Tersimpan.`, 'success');
  };

  const handleUndoMove = () => {
    if (!lastMoveHistory || !workspace) return;
    updateWorkspace((current) => ({ ...current, draft: lastMoveHistory.entries }), true);
    notify(`Perubahan dibatalkan: ${lastMoveHistory.description}.`, 'info');
    setLastMoveHistory(null);
  };

  const handleClearSlot = (classId: string, day: Day, jpNo: number) => {
    if (!workspace) return;
    const currentList = workspace.draft ?? workspace.activeSchedule ?? [];
    const targetEntry = currentList.find(
      (e) => e.classId === classId && e.day === day && e.jpNo === jpNo,
    );
    if (!targetEntry) return;

    const sub = getSubject(workspace, targetEntry.subjectId)?.name || 'Pelajaran';
    setLastMoveHistory({
      entries: [...currentList],
      description: `Mengosongkan ${sub} di ${day} JP ${jpNo}`,
    });

    const updated = currentList.filter(
      (e) => !(e.classId === classId && e.day === day && e.jpNo === jpNo),
    );
    updateWorkspace((current) => ({ ...current, draft: updated }), true);
    notify(`${sub} di ${day} JP ${jpNo} telah dikosongkan.`, 'info');
  };

  const handleAssignSlot = (
    classId: string,
    day: Day,
    jpNo: number,
    subjectId: string,
    teacherId: string,
  ) => {
    if (!workspace) return;
    const targetSlot = workspace.slots.find(
      (s) => s.day === day && s.kind === 'TEACHING' && s.active && s.jpNo === jpNo,
    );
    if (!targetSlot) {
      notify(`Slot ${day} JP ${jpNo} bukan slot KBM aktif yang dapat diisi.`, 'warning');
      return;
    }
    const currentList = workspace.draft ?? workspace.activeSchedule ?? [];
    const lookupIndex = buildScheduleLookupIndex(workspace, currentList);
    const placementEval = evaluateSinglePlacementO1(
      lookupIndex,
      { classId, subjectId, teacherId },
      day,
      jpNo,
    );
    if (!placementEval.valid) {
      notify(placementEval.reason, 'error');
      return;
    }

    setLastMoveHistory({
      entries: [...currentList],
      description: `Menempatkan mapel pada ${day} JP ${jpNo}`,
    });

    const without = currentList.filter(
      (e) => !(e.classId === classId && e.day === day && e.jpNo === jpNo),
    );
    const next = [
      ...without,
      {
        id: `MAN-${Date.now().toString(36)}`,
        classId,
        day,
        jpNo,
        subjectId,
        teacherId,
      },
    ];
    updateWorkspace((current) => ({ ...current, draft: next }), true);
    const subName = getSubject(workspace, subjectId)?.name || 'Pelajaran';
    notify(`${subName} berhasil dialokasikan pada ${day} JP ${jpNo}.`, 'success');
  };

  const openSlotEditor = (classId: string, day: Day, jpNo: number) => {
    if (!workspace) return;
    const targetSlot = workspace.slots.find(
      (s) => s.day === day && s.kind === 'TEACHING' && s.active && s.jpNo === jpNo,
    );
    if (!targetSlot) {
      notify(`Slot ${day} JP ${jpNo} bukan slot KBM aktif yang dapat diisi.`, 'warning');
      return;
    }
    const entry = getEntry(workspace, classId, day, jpNo);
    setEditingSlot({ classId, day, jpNo });
    setEditingSubject(entry?.subjectId ?? '');
    setEditingTeacher(entry?.teacherId ?? '');
    setCustomTeacherName('');
  };

  const saveSlotEditor = (event: FormEvent) => {
    event.preventDefault();
    if (!workspace || !editingSlot) return;
    const { classId, day, jpNo } = editingSlot;

    // Defense-in-depth: Re-verify target slot is an active TEACHING slot
    const targetSlot = workspace.slots.find(
      (s) => s.day === day && s.kind === 'TEACHING' && s.active && s.jpNo === jpNo,
    );
    if (!targetSlot) {
      notify(`Slot ${day} JP ${jpNo} bukan slot KBM aktif yang valid. Perubahan dibatalkan.`, 'error');
      setEditingSlot(null);
      return;
    }

    let targetTeacherId = editingTeacher;
    const nextTeachers = [...workspace.teachers];

    if (editingSubject && !targetTeacherId) {
      notify('Pilih guru pengampu untuk mata pelajaran tersebut.', 'warning');
      return;
    }

    if (editingTeacher === '__NEW_CUSTOM__') {
      if (!customTeacherName.trim()) {
        notify('Mohon masukkan nama guru baru atau guru tamu.', 'warning');
        return;
      }
      const newTeacherId = `TCH-EXT-${Date.now().toString(36)}`;
      const initials = customTeacherName
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 4)
        .toUpperCase();

      const newTeacher: Teacher = {
        id: newTeacherId,
        name: customTeacherName.trim(),
        code: initials || 'GT',
        subjectIds: editingSubject ? [editingSubject] : [],
        maxWeeklyJP: workspace.settings.maxWeeklyJP ?? 24,
        isActive: true,
      };
      nextTeachers.push(newTeacher);
      targetTeacherId = newTeacherId;
    } else if (editingTeacher && editingSubject) {
      const tIdx = nextTeachers.findIndex((t) => t.id === editingTeacher);
      if (tIdx >= 0 && !nextTeachers[tIdx].subjectIds.includes(editingSubject)) {
        nextTeachers[tIdx] = {
          ...nextTeachers[tIdx],
          subjectIds: [...nextTeachers[tIdx].subjectIds, editingSubject],
        };
      }
    }

    const previous = workspace.draft ?? workspace.activeSchedule ?? [];
    const without = previous.filter(
      (entry) => !(entry.classId === classId && entry.day === day && entry.jpNo === jpNo),
    );

    if (editingSubject && targetTeacherId) {
      const workspaceForValidation: AppState = {
        ...workspace,
        teachers: nextTeachers,
      };
      const lookupIndex = buildScheduleLookupIndex(workspaceForValidation, without);
      const placementEval = evaluateSinglePlacementO1(
        lookupIndex,
        { classId, subjectId: editingSubject, teacherId: targetTeacherId },
        day,
        jpNo,
      );
      if (!placementEval.valid) {
        notify(placementEval.reason, 'error');
        return;
      }

      const subName = getSubject(workspaceForValidation, editingSubject)?.name || 'Pelajaran';
      setLastMoveHistory({
        entries: [...previous],
        description: `Menempatkan ${subName} di ${day} JP ${jpNo}`,
      });
    } else if (previous.length !== without.length) {
      setLastMoveHistory({
        entries: [...previous],
        description: `Mengosongkan slot ${day} JP ${jpNo}`,
      });
    }

    updateWorkspace((current) => {
      const currPrev = current.draft ?? current.activeSchedule ?? [];
      const currWithout = currPrev.filter(
        (entry) => !(entry.classId === classId && entry.day === day && entry.jpNo === jpNo),
      );
      const next =
        editingSubject && targetTeacherId
          ? [
              ...currWithout,
              {
                id: `MAN-${Date.now().toString(36)}`,
                classId,
                day,
                jpNo,
                subjectId: editingSubject,
                teacherId: targetTeacherId,
              },
            ]
          : currWithout;
      return {
        ...current,
        teachers: nextTeachers,
        draft: next,
        dataMode: 'custom',
      };
    }, true);
    setEditingSlot(null);
    setCustomTeacherName('');
    notify('Perubahan jadwal disimpan sebagai draft. Berhasil.', 'success');
  };

  const publishDraft = () => {
    if (!workspace) return;
    const entries = workspace.draft ?? workspace.activeSchedule ?? [];
    const check = validateSchedule(workspace, entries, { strictCoverage: true, includeSoftWarnings: true });
    if (!check.valid) {
      notify(`Publikasi diblokir: ${check.hardErrorCount} pelanggaran aturan wajib masih ditemukan.`, 'error');
      setQuickValidationOpen(true);
      return;
    }
    const nextVersion = (workspace.history[0]?.version ?? 0) + 1;
    const version: ScheduleVersion = {
      id: `VER-${Date.now().toString(36)}`,
      version: nextVersion,
      createdAt: new Date().toISOString(),
      label: `Jadwal ${workspace.settings.academicYear} · ${workspace.settings.semester} · v${nextVersion}`,
      entryCount: entries.length,
      entries: entries.map((entry) => ({ ...entry })),
      fingerprint: buildScheduleFingerprint(entries),
      validatorVersion: 'SAKALA-validator/1.0.0',
      academicYear: workspace.settings.academicYear,
      semester: workspace.settings.semester,
    };
    updateWorkspace((current) => ({
      ...current,
      activeSchedule: entries.map((entry) => ({ ...entry })),
      draft: null,
      history: [version, ...current.history],
    }));
    notify(`Jadwal diterbitkan sebagai Versi ${nextVersion}. Snapshot tersimpan.`, 'success');
    setScreen('history');
  };

  const restoreVersion = (version: ScheduleVersion) => {
    if (!workspace) return;
    updateWorkspace((current) => ({ ...current, draft: version.entries.map((entry) => ({ ...entry })), dataMode: 'custom' }));
    const check = validateSchedule(workspace, version.entries, { strictCoverage: true, includeSoftWarnings: false });
    notify(check.valid ? `Versi ${version.version} dipulihkan sebagai draft.` : `Versi ${version.version} dimuat ke draft, perlu validasi ulang.`, check.valid ? 'success' : 'warning');
    setScreen('schedule');
  };

  const saveMasterForm = (event: FormEvent) => {
    event.preventDefault();
    if (!workspace || !addType) return;
    if (!masterForm.name.trim()) { notify('Nama tidak boleh kosong.', 'warning'); return; }
    if (addType === 'class') {
      const name = masterForm.name.trim();
      if (workspace.classes.some((item) => item.name.toLowerCase() === name.toLowerCase())) { notify('Nama kelas sudah ada.', 'warning'); return; }
      const newClass = { id: `CLS-${Date.now().toString(36)}`, name, level: masterForm.level, isActive: true };
      updateWorkspace((current) => ({ ...current, classes: [...current.classes, newClass] }), true);
      setSelectedClass(newClass.id);
      notify(`Kelas ${name} ditambahkan.`);
    } else if (addType === 'teacher') {
      if (!masterForm.selectedSubjectIds.length) { notify('Pilih minimal satu kualifikasi mapel.', 'warning'); return; }
      const parsedMaxJP = Number(masterForm.maxWeeklyJP);
      if (!Number.isInteger(parsedMaxJP) || parsedMaxJP < 1 || parsedMaxJP > 80) {
        notify('Batas maksimum mengajar harus antara 1 sampai 80 JP/minggu.', 'warning');
        return;
      }
      const teacher: Teacher = {
        id: `TCH-${Date.now().toString(36)}`,
        code: masterForm.code.trim() || `T-${workspace.teachers.length + 1}`,
        name: masterForm.name.trim(),
        roleTitle: masterForm.roleTitle.trim() || 'Guru Mapel',
        nip: masterForm.nip.trim() || undefined,
        gender: detectTeacherGender(masterForm.name, masterForm.roleTitle, masterForm.gender),
        subjectIds: masterForm.selectedSubjectIds,
        maxWeeklyJP: parsedMaxJP,
        isActive: true,
      };
      updateWorkspace((current) => ({ ...current, teachers: [...current.teachers, teacher] }), true);
      notify(`Guru ${teacher.name} (${teacher.roleTitle}) ditambahkan.`);
    } else {
      const name = masterForm.name.trim();
      if (workspace.subjects.some((item) => item.name.toLowerCase() === name.toLowerCase())) { notify('Nama mapel sudah ada.', 'warning'); return; }
      const subject: Subject = { id: `SUB-${Date.now().toString(36)}`, code: masterForm.code.trim() || `MAP-${workspace.subjects.length + 1}`, name, color: masterForm.color, isActive: true };
      updateWorkspace((current) => ({ ...current, subjects: [...current.subjects, subject] }), true);
      notify(`Mapel ${name} ditambahkan.`);
    }
    setAddType(null); setMasterForm(emptyMasterForm);
  };

  const deleteMaster = (kind: MasterTab, id: string) => {
    if (!workspace) return;
    const label =
      kind === 'classes'
        ? `Kelas ${getClass(workspace, id)?.name ?? id}`
        : kind === 'teachers'
        ? `Guru ${getTeacher(workspace, id)?.name ?? id}`
        : `Mata Pelajaran ${getSubject(workspace, id)?.name ?? id}`;
    setPendingMasterDelete({ kind, id, label });
  };

  const confirmExecuteMasterDelete = () => {
    if (!workspace || !pendingMasterDelete) return;
    const { kind, id, label } = pendingMasterDelete;
    updateWorkspace((current) => {
      if (kind === 'classes') {
        return {
          ...current,
          classes: current.classes.filter((item) => item.id !== id),
          requirements: current.requirements.filter((item) => item.classId !== id),
          draft: (current.draft ?? []).filter((item) => item.classId !== id),
          activeSchedule: (current.activeSchedule ?? []).filter((item) => item.classId !== id),
        };
      }
      if (kind === 'teachers') {
        return {
          ...current,
          teachers: current.teachers.filter((item) => item.id !== id),
          requirements: current.requirements.filter((item) => item.teacherId !== id),
          draft: (current.draft ?? []).filter((item) => item.teacherId !== id),
          activeSchedule: (current.activeSchedule ?? []).filter((item) => item.teacherId !== id),
        };
      }
      return {
        ...current,
        subjects: current.subjects.filter((item) => item.id !== id),
        teachers: current.teachers.map((item) => ({ ...item, subjectIds: item.subjectIds.filter((subjectId) => subjectId !== id) })),
        requirements: current.requirements.filter((item) => item.subjectId !== id),
        draft: (current.draft ?? []).filter((item) => item.subjectId !== id),
        activeSchedule: (current.activeSchedule ?? []).filter((item) => item.subjectId !== id),
      };
    }, true);
    setPendingMasterDelete(null);
    notify(`${label} beserta relasi terkait telah dihapus.`, 'info');
  };

  const bulkDeleteMaster = (kind: MasterTab, ids: string[]) => {
    if (!workspace || ids.length === 0) return;
    const idSet = new Set(ids);
    updateWorkspace((current) => {
      if (kind === 'classes') {
        return {
          ...current,
          classes: current.classes.filter((item) => !idSet.has(item.id)),
          requirements: current.requirements.filter((item) => !idSet.has(item.classId)),
          draft: (current.draft ?? []).filter((item) => !idSet.has(item.classId)),
          activeSchedule: (current.activeSchedule ?? []).filter((item) => !idSet.has(item.classId)),
        };
      }
      if (kind === 'teachers') {
        return {
          ...current,
          teachers: current.teachers.filter((item) => !idSet.has(item.id)),
          requirements: current.requirements.filter((item) => !idSet.has(item.teacherId)),
          draft: (current.draft ?? []).filter((item) => !idSet.has(item.teacherId)),
          activeSchedule: (current.activeSchedule ?? []).filter((item) => !idSet.has(item.teacherId)),
        };
      }
      return {
        ...current,
        subjects: current.subjects.filter((item) => !idSet.has(item.id)),
        teachers: current.teachers.map((item) => ({
          ...item,
          subjectIds: item.subjectIds.filter((subjectId) => !idSet.has(subjectId)),
        })),
        requirements: current.requirements.filter((item) => !idSet.has(item.subjectId)),
        draft: (current.draft ?? []).filter((item) => !idSet.has(item.subjectId)),
        activeSchedule: (current.activeSchedule ?? []).filter((item) => !idSet.has(item.subjectId)),
      };
    }, true);
    const label = kind === 'classes' ? 'kelas' : kind === 'teachers' ? 'guru' : 'mata pelajaran';
    notify(`${ids.length} data ${label} terpilih beserta relasinya berhasil dihapus.`, 'info');
  };

  const bulkExportMaster = (kind: MasterTab, ids: string[]) => {
    if (!workspace || ids.length === 0) return;
    const idSet = new Set(ids);
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (kind === 'classes') {
      const selected = workspace.classes.filter((c) => idSet.has(c.id));
      const rows = [['Nama Kelas', 'Tingkat', 'Total JP Terdaftar', 'Jumlah Mapel', 'Status']];
      for (const c of selected) {
        const reqs = workspace.requirements.filter((r) => r.classId === c.id);
        const totalJP = reqs.reduce((sum, r) => sum + r.requiredJP, 0);
        rows.push([`Kelas ${c.name}`, c.level, String(totalJP), String(reqs.length), c.isActive ? 'Aktif' : 'Nonaktif']);
      }
      downloadTextFile(
        '\uFEFF' + rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n'),
        `SAKALA-master-kelas-terpilih-${dateStamp}.csv`,
        'text/csv;charset=utf-8'
      );
      notify(`${selected.length} data kelas terpilih berhasil diekspor ke CSV.`, 'success');
      return;
    }

    if (kind === 'teachers') {
      const selected = workspace.teachers.filter((t) => idSet.has(t.id));
      const rows = [['Nama Guru', 'Kode', 'NIP/NPK', 'Jabatan', 'Kualifikasi Mapel', 'Beban JP', 'Batas Maksimal JP', 'Status']];
      for (const t of selected) {
        const reqs = workspace.requirements.filter((r) => r.teacherId === t.id);
        const totalJP = reqs.reduce((sum, r) => sum + r.requiredJP, 0);
        const subjectsText = t.subjectIds.map((sid) => getSubject(workspace, sid)?.name ?? sid).join('; ');
        rows.push([
          t.name,
          t.code,
          t.nip ?? '-',
          t.roleTitle ?? 'Guru Mapel',
          subjectsText || '-',
          String(totalJP),
          String(t.maxWeeklyJP && t.maxWeeklyJP > 0 ? t.maxWeeklyJP : (workspace.settings.maxWeeklyJP ?? 24)),
          t.isActive ? 'Aktif' : 'Nonaktif',
        ]);
      }
      downloadTextFile(
        '\uFEFF' + rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n'),
        `SAKALA-master-guru-terpilih-${dateStamp}.csv`,
        'text/csv;charset=utf-8'
      );
      notify(`${selected.length} data dewan guru terpilih berhasil diekspor ke CSV.`, 'success');
      return;
    }

    const selected = workspace.subjects.filter((s) => idSet.has(s.id));
    const rows = [['Nama Mata Pelajaran', 'Kode', 'Jumlah Guru Pengampu', 'Daftar Guru', 'Status']];
    for (const s of selected) {
      const qualified = workspace.teachers.filter((t) => t.isActive && t.subjectIds.includes(s.id));
      rows.push([
        s.name,
        s.code,
        String(qualified.length),
        qualified.map((t) => t.name).join('; ') || '-',
        s.isActive ? 'Aktif' : 'Nonaktif',
      ]);
    }
    downloadTextFile(
      '\uFEFF' + rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n'),
      `SAKALA-master-mapel-terpilih-${dateStamp}.csv`,
      'text/csv;charset=utf-8'
    );
    notify(`${selected.length} data mata pelajaran terpilih berhasil diekspor ke CSV.`, 'success');
  };

  const bulkToggleActiveMaster = (kind: MasterTab, ids: string[], nextActive: boolean) => {
    if (!workspace || ids.length === 0) return;
    const idSet = new Set(ids);
    updateWorkspace((current) => {
      if (kind === 'classes') {
        return {
          ...current,
          classes: current.classes.map((item) =>
            idSet.has(item.id) ? { ...item, isActive: nextActive } : item,
          ),
        };
      }
      if (kind === 'teachers') {
        return {
          ...current,
          teachers: current.teachers.map((item) =>
            idSet.has(item.id) ? { ...item, isActive: nextActive } : item,
          ),
        };
      }
      return {
        ...current,
        subjects: current.subjects.map((item) =>
          idSet.has(item.id) ? { ...item, isActive: nextActive } : item,
        ),
      };
    }, true);
    const label = kind === 'classes' ? 'kelas' : kind === 'teachers' ? 'guru' : 'mata pelajaran';
    notify(
      `${ids.length} data ${label} terpilih berhasil diubah menjadi ${nextActive ? 'Aktif' : 'Nonaktif'}.`,
      'success',
    );
  };

  const handleInlineUpdateRequirementJP = (reqId: string, nextJP: number) => {
    if (!workspace) return;
    const safeJP = Math.max(1, Math.min(50, Math.round(nextJP)));
    updateWorkspace((current) => ({
      ...current,
      requirements: current.requirements.map((item) =>
        item.id === reqId ? { ...item, requiredJP: safeJP } : item,
      ),
      draft: null,
    }), true);
  };

  const deleteRequirement = (requirement: Requirement) => {
    if (!workspace) return;
    updateWorkspace((current) => ({ ...current, requirements: current.requirements.filter((item) => item.id !== requirement.id), draft: null }), true);
    notify('Alokasi dihapus.', 'info');
  };

  const handleBatchCopyRequirements = (sourceClassId: string, targetClassId: string) => {
    if (!workspace) return;
    const sourceReqs = workspace.requirements.filter((r) => r.classId === sourceClassId);
    if (!sourceReqs.length) {
      notify('Rombel asal belum memiliki alokasi JP untuk disalin.', 'warning');
      return;
    }
    const sourceClassName = workspace.classes.find((c) => c.id === sourceClassId)?.name ?? 'Asal';
    const targetClassName = workspace.classes.find((c) => c.id === targetClassId)?.name ?? 'Tujuan';

    updateWorkspace((current) => {
      const filtered = current.requirements.filter((r) => r.classId !== targetClassId);
      const newReqs: Requirement[] = sourceReqs.map((r, idx) => ({
        ...r,
        id: `REQ-${targetClassId}-${r.subjectId}-${Date.now().toString(36)}-${idx}`,
        classId: targetClassId,
      }));
      return {
        ...current,
        requirements: [...filtered, ...newReqs],
        draft: null,
      };
    }, true);
    notify(`Berhasil menyalin ${sourceReqs.length} alokasi mapel dari Kelas ${sourceClassName} ke Kelas ${targetClassName}.`, 'success');
  };

  const handleSaveClass = (cls: SchoolClass, isNew: boolean) => {
    if (!workspace) return;
    updateWorkspace((curr) => {
      const classes = isNew
        ? [...curr.classes, cls]
        : curr.classes.map((c) => (c.id === cls.id ? cls : c));
      return { ...curr, classes };
    }, true);
    if (isNew) setSelectedClass(cls.id);
    notify(isNew ? `Kelas ${cls.name} ditambahkan.` : `Data Kelas ${cls.name} diperbarui.`, 'success');
  };

  const handleSaveTeacher = (tch: Teacher, isNew: boolean) => {
    if (!workspace) return;
    updateWorkspace((curr) => {
      const teachers = isNew
        ? [...curr.teachers, tch]
        : curr.teachers.map((t) => (t.id === tch.id ? tch : t));
      return { ...curr, teachers };
    }, true);
    notify(isNew ? `Guru ${tch.name} ditambahkan.` : `Data Guru ${tch.name} diperbarui.`, 'success');
  };

  const handleSaveSubject = (sub: Subject, isNew: boolean) => {
    if (!workspace) return;
    updateWorkspace((curr) => {
      const subjects = isNew
        ? [...curr.subjects, sub]
        : curr.subjects.map((s) => (s.id === sub.id ? sub : s));
      return { ...curr, subjects };
    }, true);
    notify(isNew ? `Mapel ${sub.name} ditambahkan.` : `Data Mapel ${sub.name} diperbarui.`, 'success');
  };

  const handleSaveRequirementFromModal = (req: Requirement, isNew: boolean) => {
    if (!workspace) return;
    updateWorkspace((curr) => {
      const nextTeachers = curr.teachers.map((t) => {
        if (t.id === req.teacherId && !t.subjectIds.includes(req.subjectId)) {
          return { ...t, subjectIds: [...t.subjectIds, req.subjectId] };
        }
        return t;
      });
      const requirements = isNew
        ? [...curr.requirements, req]
        : curr.requirements.map((r) => (r.id === req.id ? req : r));
      return { ...curr, teachers: nextTeachers, requirements, draft: null };
    }, true);
    notify(isNew ? 'Alokasi kebutuhan JP ditambahkan.' : 'Alokasi kebutuhan JP diperbarui.', 'success');
  };

  const backupNow = async () => {
    if (!workspace) return;
    try {
      const envelope = await buildBackupEnvelope(workspace, { includeBlobs: false });
      downloadTextFile(
        JSON.stringify(envelope, null, 2),
        `SAKALA-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json'
      );
      updateWorkspace((current) => ({ ...current, lastBackupAt: new Date().toISOString() }));
      notify('File backup JSON berhasil dibuat.', 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Backup gagal dibuat.', 'error');
    }
  };

  const importBackup = async (file?: File) => {
    if (!workspace || !file) return;
    try {
      const parsedResult = await parseBackupFileDetailed(file);
      const check = validateMasterData(parsedResult.state);
      const fatal = check.filter((item) => item.severity === 'error');
      if (fatal.length) {
        notify(`Backup tidak diterapkan: ${fatal[0].title}.`, 'error');
        return;
      }
      setPendingBackupRestore({ fileName: file.name, result: parsedResult });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'File backup tidak dapat dibaca.', 'error');
    }
  };

  const confirmApplyBackupRestore = async () => {
    if (!pendingBackupRestore || isRestoringBackup) return;
    setIsRestoringBackup(true);
    const { fileName, result } = pendingBackupRestore;
    try {
      validateAppStateStructure(result.state);
      const { state: migrated } = migrateAppStateSchema({
        ...result.state,
        dataMode: 'custom',
        settings: {
          ...result.state.settings,
          databaseMode: 'neon',
          cloudSyncEnabled: true,
        },
      });
      await persistWorkspaceNow(migrated);
      setPendingBackupRestore(null);
      notify(
        result.verification === 'legacy_unverified'
          ? `Backup lama "${fileName}" dipulihkan ke Neon PostgreSQL tanpa verifikasi checksum SHA-256.`
          : `Backup "${fileName}" berhasil diverifikasi SHA-256 dan disimpan ke Neon PostgreSQL.`,
        result.verification === 'legacy_unverified' ? 'warning' : 'success'
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Gagal menyimpan pemulihan backup ke Neon PostgreSQL.', 'error');
    } finally {
      setIsRestoringBackup(false);
    }
  };

  const exportScheduleXLSXHandler = () => {
    if (!workspace) return;
    exportScheduleXLSX(workspace, currentEntries);
    if (report && report.hardErrorCount > 0) {
      notify(
        `Excel (.xlsx) jadwal berhasil diunduh (catatan: masih terdapat ${report.hardErrorCount} bentrok aturan wajib).`,
        'warning',
      );
    } else {
      notify('Workbook Excel (.xlsx) jadwal & rekap JTM berhasil diunduh.', 'success');
    }
  };

  const exportScheduleCSV = () => {
    if (!workspace) return;
    const rows = [['Kelas', 'Hari', 'JP KBM', 'Jam Mulai', 'Jam Selesai', 'Mata Pelajaran', 'Guru']];
    for (const entry of currentEntries) {
      const slot = workspace.slots.find((item) => item.day === entry.day && item.kind === 'TEACHING' && item.jpNo === entry.jpNo);
      rows.push([
        getClass(workspace, entry.classId)?.name ?? entry.classId, entry.day, String(entry.jpNo), slot?.start ?? '', slot?.end ?? '',
        getSubject(workspace, entry.subjectId)?.name ?? entry.subjectId, getTeacher(workspace, entry.teacherId)?.name ?? entry.teacherId,
      ]);
    }
    downloadTextFile(rows.map((row) => row.map((cell) => csvCell(cell)).join(',')).join('\r\n'), `SAKALA-jadwal-${workspace.settings.academicYear.replace('/', '-')}.csv`);
    if (report && report.hardErrorCount > 0) {
      notify(
        `CSV jadwal berhasil diunduh (catatan: masih terdapat ${report.hardErrorCount} bentrok aturan wajib).`,
        'warning',
      );
    } else {
      notify('CSV jadwal berhasil diunduh.', 'success');
    }
  };

  const exportJSONSchedule = () => {
    if (!workspace) return;
    const content = JSON.stringify({
      format: 'SAKALA-SCHEDULE',
      exportedAt: new Date().toISOString(),
      settings: workspace.settings,
      classes: workspace.classes,
      teachers: workspace.teachers,
      subjects: workspace.subjects,
      entries: currentEntries,
      validation: report,
    }, null, 2);
    downloadTextFile(content, `SAKALA-jadwal-${workspace.settings.academicYear.replace('/', '-')}.json`, 'application/json');
    notify('Ekspor jadwal JSON siap.', 'success');
  };

  const resetWorkspace = () => {
    const fresh = createDemoState();
    skipNextNeonPushRef.current = false;
    setWorkspace(fresh);
    setSelectedClass(fresh.classes[0]?.id ?? '');
    setSettingsDirty(false);
    setPendingNavScreen(null);
    setScreen('overview');
    notify('Workspace dikembalikan ke dataset demo pada database Neon PostgreSQL.', 'success');
  };

  if (!workspace || !ready) return <LoadingScreen />;

  const currentTitle = titleForScreen(screen);
  const selectedClassObj = getClass(workspace, selectedClass) ?? workspace.classes[0];
  const effectiveCollapsed = sidebarCollapsed && !sidebarOpen;
  const documentCount = (workspace.documents ?? []).length;
  const activeScheduleCount = workspace.activeSchedule?.length ?? 0;
  const scheduleReady = Boolean(
    activeScheduleCount > 0 && (!report || report.hardErrorCount === 0)
  );
  const sidebarGroups: SovereignSidebarGroup[] = navGroups.map((group) => ({
    sectionTitle: group.sectionTitle,
    items: group.items.map((item) => ({
      id: item.id,
      label: item.label,
      icon: item.icon,
      badgeCount: item.id === 'validation' ? report?.hardErrorCount ?? 0 : undefined,
      statusHint:
        item.id === 'schedule'
          ? scheduleReady
            ? `${activeScheduleCount} slot aktif`
            : `${activeScheduleCount} slot draft`
          : item.id === 'persuratan'
            ? `${documentCount} dokumen`
            : item.id === 'history'
              ? `${workspace.history.length} versi tersimpan`
              : undefined,
    })),
  }));

  return (
    <div
      className="app-shell"
      data-figma-premium={workspace.settings.figmaPremiumEnabled ? 'active' : 'inactive'}
    >
      <SovereignSidebar
        activeScreen={screen}
        navGroups={sidebarGroups}
        sidebarOpen={sidebarOpen}
        sidebarCollapsed={sidebarCollapsed}
        schoolName={workspace.settings.schoolName || 'Madrasah'}
        academicYear={workspace.settings.academicYear}
        semester={workspace.settings.semester}
        historyCount={workspace.history.length}
        documentCount={documentCount}
        scheduleReady={scheduleReady}
        onNavigate={(id) => navigate(id as ScreenId)}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setSidebarOpen(false)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        mobileTriggerRef={mobileMenuTriggerRef}
        onClickVault={() => {
          navigate('history');
          notify(
            `Arsip & riwayat aktif · ${workspace.history.length} versi jadwal & ${documentCount} dokumen tersinkron di database Neon PostgreSQL.`,
            'success'
          );
        }}
      />

      <main className={`main-shell ${effectiveCollapsed ? 'main-shell-expanded' : ''}`}>
        <header className="sakala-topbar">
          <div className="sakala-header-greeting s5-topbar-left">
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              className={`icon-button mobile-menu-trigger ${sidebarOpen ? 'is-open' : ''}`}
              aria-label={sidebarOpen ? 'Tutup menu' : 'Buka menu'}
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen((prev) => !prev)}
            >
              <span className="s5-morph-burger" aria-hidden="true">
                <span className="s5-morph-line top" />
                <span className="s5-morph-line mid" />
                <span className="s5-morph-line bot" />
              </span>
            </button>
            <div className="s5-topbar-inline-brand">
              <span className="s5-topbar-route-title">
                {screen === 'overview' ? 'Beranda' : currentTitle}
              </span>
              <span className="s5-topbar-sep" aria-hidden="true" />
              <span className="s5-topbar-school-meta" aria-label="Identitas madrasah aktif">
                <strong>{workspace.settings.schoolName}</strong> · TA {workspace.settings.academicYear} ({workspace.settings.semester})
              </span>
            </div>
          </div>

          <div className="sakala-header-controls">
            <button
              type="button"
              className="s5-topbar-search-btn s5-tooltip-bottom"
              onClick={() => setIsCommandPaletteOpen(true)}
              aria-label="Pencarian cepat (Ctrl+K)"
              data-s5-tooltip="Pencarian cepat (Ctrl+K)"
            >
              <Search size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>

            {/* Riwayat Versi & Cadangan Trigger */}
            <button
              className="s5-time-machine-btn is-icon-only s5-tooltip-bottom"
              onClick={() => setIsTimeMachineOpen(true)}
              type="button"
              aria-label="Riwayat versi & pemulihan jadwal"
              data-s5-tooltip="Riwayat versi & pemulihan jadwal"
            >
              <Clock size={15} strokeWidth={1.75} aria-hidden="true" />
              <span className="sr-only">Riwayat Versi</span>
            </button>

            <span className="s5-topbar-divider" aria-hidden="true" />

            {/* Real-time Validation Indicator (Semantic Icon, Zero Decorative Dot) */}
            <button
              type="button"
              className={`s5-heartbeat-pill s5-tooltip-bottom s5-tooltip-end is-icon-compact ${report && report.hardErrorCount > 0 ? 'clash' : 'clean'}`}
              onClick={() => setQuickValidationOpen(true)}
              aria-label={report && report.hardErrorCount > 0 ? `${report.hardErrorCount} Bentrok` : 'Bebas Bentrok'}
              data-s5-tooltip={report?.hardErrorCount ? `Periksa ${report.hardErrorCount} bentrok jadwal KBM` : 'Jadwal terverifikasi bebas bentrok'}
            >
              {report && report.hardErrorCount > 0 ? (
                <>
                  <AlertTriangle size={13} aria-hidden="true" />
                  <span className="s5-tnum">
                    {report.hardErrorCount}
                    <span className="sr-only"> Bentrok</span>
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck size={14} aria-hidden="true" />
                  <span className="sr-only">Bebas Bentrok</span>
                </>
              )}
            </button>

            {/* Personal Operator / School Monogram */}
            {(() => {
              const identity = getPersonalOperatorIdentity(workspace.settings);
              return (
                <button
                  type="button"
                  className="s5-admin-ring s5-tooltip-bottom"
                  onClick={() => navigate('settings')}
                  data-s5-tooltip={identity.tooltip}
                  aria-label={identity.tooltip}
                >
                  {identity.initials}
                </button>
              );
            })()}
          </div>
        </header>

        <div className="content-scroll">
          <div className="page-frame">
            {storageError && (
              <NeonSyncStatusBanner
                message={storageError}
                onRetry={retrySaveWorkspace}
              />
            )}

            {workspace.dataMode === 'demo' && (
              <div className="demo-banner">
                <div className="demo-banner-main">
                  <div className="demo-banner-icon" aria-hidden="true"><BookOpen size={15} /></div>
                  <strong>Data Contoh Madrasah</strong>
                  <button
                    type="button"
                    className="s5-info-icon-trigger s5-tooltip-bottom"
                    aria-label="Informasi data contoh madrasah"
                    data-s5-tooltip="Jadwal dan presensi ini adalah contoh awal. Ganti dengan data madrasah Anda sebelum dicetak."
                  >
                    <Info size={12} aria-hidden="true" />
                  </button>
                </div>
                <div className="demo-banner-actions">
                  <button type="button" onClick={() => navigate('master')}>Sesuaikan Data <ArrowRight size={14} /></button>
                  <button
                    type="button"
                    className="demo-banner-close"
                    onClick={() => updateWorkspace((current) => ({ ...current, dataMode: 'custom' }))}
                    aria-label="Sembunyikan banner"
                    data-s5-tooltip="Sembunyikan info data contoh"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            <LazyRouteErrorBoundary routeKey={screen} onNavigateHome={() => applyNavigation('overview')}>
            <MotionPageTransition screenKey={screen}>
            {/* SCREEN 1: BERANDA RINGKAS (OPERATOR WORKSPACE) */}
            {screen === 'overview' && (
              <OperatorOverviewScreen
                state={workspace}
                report={report!}
                masterIssues={masterIssues}
                readiness={readiness}
                occupiedSlots={occupiedSlots}
                totalWeeklyCapacity={totalWeeklyCapacity}
                onNavigate={navigate}
                onGenerate={() => handleGenerate()}
                isGenerating={isGenerating}
                onOpenPdfModal={() => setPdfExportOpen(true)}
                onOpenValidationModal={() => setQuickValidationOpen(true)}
                onSelectClass={(classId) => {
                  setSelectedClass(classId);
                  navigate('schedule');
                }}
                onLaunchPersuratan={launchPersuratan}
                onLaunchTeachingSk={() => handleLaunchTeachingSk(null)}
              />
            )}

            {/* SCREEN 2: JADWAL PELAJARAN (WITH DRAG & DROP & QUICK VALIDATION) */}
            {screen === 'schedule' && (
              <ScheduleScreen
                state={workspace}
                selectedClass={selectedClassObj?.id ?? ''}
                onSelectClass={setSelectedClass}
                highlightedSlot={highlightedSlot}
                onClearHighlightedSlot={() => setHighlightedSlot(null)}
                onJumpToSlot={(classId, day, jpNo) => {
                  setSelectedClass(classId);
                  setHighlightedSlot({ classId, day, jpNo });
                }}
                onEditSlot={openSlotEditor}
                onClearSlot={handleClearSlot}
                onAssignSlot={handleAssignSlot}
                onDropSlot={handleDropSlot}
                onGenerate={() => handleGenerate()}
                isGenerating={isGenerating}
                onPublish={publishDraft}
                onExportCSV={exportScheduleCSV}
                onExportXLSX={exportScheduleXLSXHandler}
                onOpenPdfModal={() => setPdfExportOpen(true)}
                onOpenValidationModal={() => setQuickValidationOpen(true)}
                onLaunchTeachingSk={handleLaunchTeachingSk}
                onNavigate={navigate}
                report={report!}
                lastMove={lastMoveHistory}
                onUndoMove={handleUndoMove}
              />
            )}

            {/* SCREEN 3: STATISTIK BEBAN GURU (NEW) */}
            {screen === 'workload' && (
              <Suspense fallback={<RouteContentSkeleton />}>
                <WorkloadDashboard
                  state={workspace}
                  onNavigateToSchedule={() => navigate('schedule')}
                  onNavigateToMaster={() => {
                    setMasterTab('teachers');
                    navigate('master');
                  }}
                  onNavigateToRequirements={() => navigate('requirements')}
                  onOpenTeacherAssignments={(teacherId) => setTeacherAssignmentTargetId(teacherId)}
                  onLaunchTeachingSk={(verId) => handleLaunchTeachingSk(verId)}
                />
              </Suspense>
            )}

            {/* SCREEN 4: PRESENSI & ABSENSI GURU (NEW) */}
            {screen === 'attendance' && (
              <Suspense fallback={<RouteContentSkeleton />}>
                <AttendanceScreen
                  state={workspace}
                  onUpdateState={updateWorkspace}
                  onNotify={notify}
                  onDirtyChange={setAttendanceDirty}
                />
              </Suspense>
            )}

            {/* SCREEN S01–S05: PUSAT PERSURATAN & ARSIP + GALERI TEMPLATE + FORM DATA AWAL + DOCUMENT STUDIO + FINALISASI */}
            {screen === 'persuratan' && (
              <Suspense fallback={<RouteContentSkeleton />}>
                <PersuratanWorkspace
                  state={workspace}
                  launchRequest={persuratanLaunch}
                  storageError={storageError}
                  onRetryStorage={retrySaveWorkspace}
                  onUpdateState={updateWorkspace}
                  onPersistState={persistWorkspaceNow}
                  onDirtyChange={(dirty, source) => {
                    setPersuratanDirty(dirty);
                    setPersuratanDirtySource(dirty ? source ?? 'intake' : null);
                  }}
                  onNavigateToSettings={() => {
                    setSettingsTab('general');
                    navigate('settings');
                  }}
                  onNotify={notify}
                />
              </Suspense>
            )}

            {/* STUDIO KARTU SEKOLAH */}
            {screen === 'cards' && (
              <Suspense fallback={<RouteContentSkeleton />}>
                <SchoolCardsScreen
                  state={workspace}
                  preselectedStudentIds={cardPreselectedStudentIds}
                  onClearPreselectedStudents={() => setCardPreselectedStudentIds([])}
                  onOpenStudentDatabase={() => {
                    setMasterTab('students');
                    navigate('master');
                  }}
                  onOpenInstitutionSettings={() => {
                    setSettingsTab('general');
                    navigate('settings');
                  }}
                />
              </Suspense>
            )}

            {/* SCREEN 5: GENERATOR SCREEN */}
            {screen === 'generator' && (
              <GeneratorScreen
                state={workspace}
                isGenerating={isGenerating}
                nodesProgress={generatorNodesProgress}
                result={lastGeneratorResult}
                onGenerate={handleGenerate}
                onCancel={handleCancelGenerate}
                onChoose={chooseCandidate}
                onDeleteCandidate={handleDeleteCandidate}
                onNavigate={navigate}
              />
            )}

            {/* SCREEN 6: DATA MASTER */}
            {screen === 'master' && (
              <MasterScreen
                state={workspace}
                activeTab={masterTab}
                onTabChange={(tab) => { setMasterTab(tab); setAddType(null); }}
                search={masterSearch}
                onSearch={setMasterSearch}
                onAdd={(type) => {
                  setAddType(type);
                  setMasterForm({
                    ...emptyMasterForm,
                    maxWeeklyJP: String(workspace.settings.maxWeeklyJP ?? 24),
                  });
                }}
                addType={addType}
                form={masterForm}
                setForm={setMasterForm}
                onSave={saveMasterForm}
                onCancelAdd={() => setAddType(null)}
                onDelete={deleteMaster}
                onBulkDelete={bulkDeleteMaster}
                onBulkExport={bulkExportMaster}
                onBulkToggleActive={bulkToggleActiveMaster}
                onEditClass={(c) => setEntityModalTarget({ kind: 'class', isNew: false, item: c })}
                onEditTeacher={(t) => setEntityModalTarget({ kind: 'teacher', isNew: false, item: t })}
                onInspectTeacher={(t) => setInspectorTarget({ type: 'teacher', data: t })}
                onOpenTeacherAssignments={(t) => setTeacherAssignmentTargetId(t.id)}
                onEditSubject={(s) => setEntityModalTarget({ kind: 'subject', isNew: false, item: s })}
                onOpenAddModal={(kind) => setEntityModalTarget({ kind, isNew: true })}
                onNavigate={navigate}
                onOpenStudentCardStudio={(studentIds) => {
                  setCardPreselectedStudentIds(studentIds);
                  navigate('cards');
                }}
              />
            )}

            {/* SCREEN 7: KEBUTUHAN & ALOKASI JP */}
            {screen === 'requirements' && (
              <RequirementsScreen
                state={workspace}
                masterIssues={masterIssues}
                onUpdateRequirementJP={handleInlineUpdateRequirementJP}
                onDelete={deleteRequirement}
                onGenerate={() => handleGenerate()}
                onNavigate={navigate}
                onEdit={(r) => setEntityModalTarget({ kind: 'requirement', isNew: false, item: r })}
                onOpenAddModal={() => setEntityModalTarget({ kind: 'requirement', isNew: true })}
                onBatchCopyRequirements={handleBatchCopyRequirements}
              />
            )}

            {/* SCREEN 8: VALIDASI & KONFLIK */}
            {screen === 'validation' && (
              <ValidationScreen
                state={workspace}
                report={report!}
                masterIssues={masterIssues}
                expandedIssue={expandedIssue}
                setExpandedIssue={setExpandedIssue}
                onNavigate={navigate}
                onNavigateToSlot={(classId, day, jpNo) => {
                  setSelectedClass(classId);
                  setHighlightedSlot({ classId, day, jpNo });
                  navigate('schedule');
                }}
                onOpenPdfModal={() => setPdfExportOpen(true)}
                onExportCSV={exportScheduleCSV}
                onValidate={() => {
                  const newReport = validateSchedule(workspace, workspace.draft ?? workspace.activeSchedule ?? [], { strictCoverage: true, includeSoftWarnings: true });
                  notify(newReport.valid ? 'Validasi selesai: jadwal bebas pelanggaran.' : `Validasi selesai: ditemukan ${newReport.hardErrorCount} pelanggaran wajib.`, newReport.valid ? 'success' : 'warning');
                }}
              />
            )}

            {/* SCREEN 9 & 10: RIWAYAT VERSI & CADANGAN */}
            {(screen === 'history' || screen === 'backup') && (
              <HistoryAndBackupScreen
                state={workspace}
                initialTab={screen === 'backup' ? 'backup' : 'versions'}
                onRestore={restoreVersion}
                onNavigate={navigate}
                onOpenTimeMachine={() => setIsTimeMachineOpen(true)}
                onBackup={backupNow}
                onImport={importBackup}
                onExportCSV={exportScheduleCSV}
                onExportJSON={exportJSONSchedule}
              />
            )}

            {/* SCREEN 11: PENGATURAN HARI AKTIF & JAM KEGIATAN */}
            {screen === 'settings' && (
              <Suspense fallback={<RouteContentSkeleton />}>
                <SettingsScreen
                  state={workspace}
                  initialTab={settingsTab}
                  onSettingsChange={handlePeriodConfig}
                  onApplyWeeklyLimitToAllTeachers={handleApplyWeeklyLimitToAllTeachers}
                  onReset={resetWorkspace}
                  onNotify={notify}
                  saved={settingsSaved}
                  onDirtyChange={setSettingsDirty}
                  onRegisterSave={(fn) => {
                    settingsSaveRef.current = fn;
                  }}
                />
              </Suspense>
            )}
            </MotionPageTransition>
            </LazyRouteErrorBoundary>
          </div>

          <footer className="app-footer" aria-label="Kolofon Madrasah">
            <div className="s5-colophon-brand">
              <span className="s5-colophon-wordmark">
                {workspace.settings.schoolName || 'Madrasah Tsanawiyah'}
              </span>
              <span className="s5-colophon-divider" aria-hidden="true" />
              <span className="s5-colophon-school">
                Tahun Pelajaran {workspace.settings.academicYear} · Semester {workspace.settings.semester}
              </span>
              <span className="s5-colophon-divider" aria-hidden="true" />
              <span className="s5-colophon-sub">SAKALA</span>
            </div>
            <div className="s5-colophon-telemetry">
              {storageError ? (
                <span className="s5-live-db-pill is-error" role="status">
                  <span>Penyimpanan tertunda · Mode lokal</span>
                  <button
                    type="button"
                    className="s5-live-retry-btn"
                    onClick={retrySaveWorkspace}
                  >
                    Coba Hubungkan Ulang
                  </button>
                </span>
              ) : (
                <span className="s5-colophon-saved" role="status">
                  Tersimpan otomatis
                </span>
              )}
            </div>
          </footer>
        </div>
      </main>

      {/* Manual Slot Editor Modal */}
      <SlotEditorModal
        workspace={workspace}
        editingSlot={editingSlot}
        editingSubject={editingSubject}
        editingTeacher={editingTeacher}
        customTeacherName={customTeacherName}
        onChangeSubject={setEditingSubject}
        onChangeTeacher={setEditingTeacher}
        onChangeCustomTeacherName={setCustomTeacherName}
        onClearSlot={handleClearSlot}
        onClose={() => setEditingSlot(null)}
        onSubmit={saveSlotEditor}
      />

      {/* Neon Optimistic Concurrency Conflict Modal */}
      <NeonConflictModal
        isOpen={Boolean(neonConflict)}
        busy={neonConflictBusy}
        serverUpdatedAt={neonConflict?.serverUpdatedAt ?? null}
        expectedUpdatedAt={neonConflict?.expectedUpdatedAt ?? null}
        onReloadLatest={handleResolveNeonConflictReload}
        onForceOverwrite={handleResolveNeonConflictOverwrite}
        onClose={() => setNeonConflict(null)}
      />

      <LazyRouteErrorBoundary routeKey={`${screen}-overlays`} compact>
      {/* Quick Validation Report Modal */}
      {quickValidationOpen && (
        <Suspense fallback={<ModalSuspenseFallback />}>
          <QuickValidationModal
            state={workspace}
            report={report!}
            masterIssues={masterIssues}
            isOpen={quickValidationOpen}
            onClose={() => setQuickValidationOpen(false)}
            onNavigateToSlot={(classId, day, jpNo) => {
              setSelectedClass(classId);
              setHighlightedSlot({ classId, day, jpNo });
              navigate('schedule');
            }}
            onNavigateToScreen={(s) => navigate(s as ScreenId)}
            onRevalidate={() => {
              notify('Validasi jadwal selesai diperiksa.', 'info');
            }}
            onOpenPdfModal={() => {
              setQuickValidationOpen(false);
              setPdfExportOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* PDF Export Modal */}
      {pdfExportOpen && (
        <Suspense fallback={<ModalSuspenseFallback />}>
          <SchedulePdfExportModal
            state={workspace}
            selectedClassId={selectedClass}
            isOpen={pdfExportOpen}
            onClose={() => setPdfExportOpen(false)}
            onNotify={notify}
            hardErrorCount={report?.hardErrorCount ?? 0}
            warningCount={report?.warningCount ?? 0}
          />
        </Suspense>
      )}

      {/* Consolidated Entity Edit Modal (Every deletable entity is editable) */}
      {entityModalTarget && (
        <Suspense fallback={<ModalSuspenseFallback />}>
          <EntityEditModal
            isOpen={Boolean(entityModalTarget)}
            target={entityModalTarget}
            state={workspace}
            onClose={() => setEntityModalTarget(null)}
            onSaveClass={handleSaveClass}
            onSaveTeacher={handleSaveTeacher}
            onSaveSubject={handleSaveSubject}
            onSaveRequirement={handleSaveRequirementFromModal}
          />
        </Suspense>
      )}

      {/* V5 Command Palette (Ctrl + K) */}
      {isCommandPaletteOpen && (
        <Suspense fallback={<ModalSuspenseFallback />}>
          <CommandPaletteModal
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            state={workspace}
            onNavigate={(targetScreen) => {
              navigate(targetScreen);
            }}
            onOpenStudentsMaster={() => {
              setMasterTab('students');
              navigate('master');
            }}
            onOpenSubjectsMaster={() => {
              setMasterTab('subjects');
              navigate('master');
            }}
            onLaunchPersuratan={launchPersuratan}
            onLaunchTeachingSk={() => handleLaunchTeachingSk(null)}
            onSelectTeacher={(tch) => {
              setInspectorTarget({ type: 'teacher', data: tch });
            }}
            onSelectClass={(clsId) => {
              setSelectedClass(clsId);
              navigate('schedule');
            }}
            onOpenValidation={() => setQuickValidationOpen(true)}
            onOpenTimeMachine={() => setIsTimeMachineOpen(true)}
            onOpenExportPdf={() => setPdfExportOpen(true)}
          />
        </Suspense>
      )}

      {/* V5 Time Machine Vault Drawer */}
      {isTimeMachineOpen && (
        <Suspense fallback={<ModalSuspenseFallback />}>
          <TimeMachineDrawer
            isOpen={isTimeMachineOpen}
            onClose={() => setIsTimeMachineOpen(false)}
            currentState={workspace}
            onStateRestored={(newState) => {
              setWorkspace({ ...newState, dataMode: 'custom' });
            }}
            onNotify={notify}
          />
        </Suspense>
      )}

      {/* V5 Slide-Over Inspector Drawer */}
      {inspectorTarget && (
        <Suspense fallback={<ModalSuspenseFallback />}>
          <InspectorSlideDrawer
            isOpen={Boolean(inspectorTarget)}
            onClose={() => setInspectorTarget(null)}
            target={inspectorTarget}
            state={workspace}
            onSaveTeacher={(updatedTeacher) => {
              handleSaveTeacher(updatedTeacher, false);
              setInspectorTarget(null);
            }}
            onSaveClass={(updatedClass) => {
              handleSaveClass(updatedClass, false);
              setInspectorTarget(null);
            }}
            onSaveSubject={(updatedSubject) => {
              handleSaveSubject(updatedSubject, false);
              setInspectorTarget(null);
            }}
            onNotify={notify}
          />
        </Suspense>
      )}

      {/* Tahap 9: Teacher Assignments & Linked Correspondence Drawer */}
      {teacherAssignmentTargetId && (
        <Suspense fallback={<ModalSuspenseFallback />}>
          <TeacherAssignmentDrawer
            isOpen={Boolean(teacherAssignmentTargetId)}
            teacher={
              teacherAssignmentTargetId
                ? workspace.teachers.find((t) => t.id === teacherAssignmentTargetId) ?? null
                : null
            }
            state={workspace}
            onClose={() => setTeacherAssignmentTargetId(null)}
            onUpdateState={(updater) => updateWorkspace(updater, true)}
            onLaunchPersuratan={launchPersuratan}
            onNotify={notify}
          />
        </Suspense>
      )}
      </LazyRouteErrorBoundary>

      <AppConfirmationModals
        screen={screen}
        pendingNavScreen={pendingNavScreen}
        persuratanDirtySource={persuratanDirtySource}
        onCancelPendingNav={() => setPendingNavScreen(null)}
        onDiscardAndNavigate={(target) => {
          setSettingsDirty(false);
          setPersuratanDirty(false);
          setAttendanceDirty(false);
          setPersuratanDirtySource(null);
          setPendingNavScreen(null);
          applyNavigation(target);
        }}
        onSaveSettingsAndNavigate={(target) => {
          settingsSaveRef.current?.();
          setSettingsDirty(false);
          setPendingNavScreen(null);
          applyNavigation(target);
        }}
        pendingBackupRestore={pendingBackupRestore}
        isRestoringBackup={isRestoringBackup}
        onCancelBackupRestore={() => setPendingBackupRestore(null)}
        onConfirmBackupRestore={confirmApplyBackupRestore}
        pendingMasterDelete={pendingMasterDelete}
        onCancelMasterDelete={() => setPendingMasterDelete(null)}
        onConfirmMasterDelete={confirmExecuteMasterDelete}
      />

      {/* Sonner Stacked Notification System (Jewel Luxury Theme) */}
      <Toaster
        position="bottom-right"
        expand={false}
        visibleToasts={4}
        closeButton
        duration={4200}
        toastOptions={{
          classNames: {
            toast: 's5-sonner-toast',
            title: 's5-sonner-title',
            description: 's5-sonner-desc',
            closeButton: 's5-sonner-close',
            success: 'is-success',
            error: 'is-error',
            warning: 'is-warning',
            info: 'is-info',
          },
        }}
      />
      {showIntroSplash && (
        <SakalaSplashScreen
          mode="intro"
          onDone={handleIntroSplashDone}
        />
      )}
    </div>
  );
}
